import "server-only";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  financialTransactions,
  orders,
  orderStatuses,
  waConversations,
  waMessages,
  waScheduledReminders,
} from "@/db/schema";
import {
  shouldAutoCancelPendingOrder,
  shouldTriggerDailyRecap,
} from "@/lib/automation-rules";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  phone08ToWaJid,
  renderReminderTemplate,
} from "@/lib/whatsapp-format";
import { hydrateOrders } from "./db-hydrate.service";
import { cancelOrderProcess } from "./order-process.service";
import { sendWaTextMessage } from "./wa-gateway.service";
import { sendGroupNotification } from "./wa-notification.service";
import { expireStaleHumanTakeovers } from "./whatsapp.service";

export interface ReminderRunSummary {
  queued: number;
  sent: number;
  failed: number;
  autoCancelled: number;
  dailyRecapSent: boolean;
  details: Array<{
    reminderId: number;
    bookingCode: string;
    reminderType: string;
    status: "sent" | "failed";
    error?: string;
  }>;
}

export async function processDueReminders(): Promise<ReminderRunSummary> {
  const now = new Date();
  await expireStaleHumanTakeovers(now);

  const [settingRows, statusRows] = await Promise.all([
    db
      .select()
      .from(appSettings)
      .where(
        inArray(appSettings.settingKey, [
          "timezone",
          "is_reminder_active",
          "reminder_hours_before",
          "reminder_template_before",
          "is_overdue_active",
          "reminder_template_overdue",
          "is_pickup_reminder_active",
          "pickup_reminder_hours_before",
          "reminder_template_pickup",
          "is_daily_recap_active",
          "daily_recap_hour",
          "last_daily_recap_date",
          "auto_cancel_unpaid_hours",
        ])
      ),
    db
      .select({ id: orderStatuses.id, code: orderStatuses.code })
      .from(orderStatuses)
      .where(inArray(orderStatuses.code, ["pending", "paid", "rent"])),
  ]);

  const settings = new Map(
    settingRows.map((row) => [row.settingKey, row.value])
  );
  const statusIdByCode = new Map(
    statusRows.map((row) => [row.code, row.id])
  );

  const timeZone = settings.get("timezone")?.trim() || "Asia/Jakarta";
  const isBeforeActive = settings.get("is_reminder_active") === "1";
  const isOverdueActive = settings.get("is_overdue_active") === "1";
  const isPickupActive = settings.get("is_pickup_reminder_active") === "1";
  const isDailyRecapActive = settings.get("is_daily_recap_active") === "1";

  const hoursBefore = Number.parseInt(
    settings.get("reminder_hours_before") ?? "",
    10
  );
  const pickupHoursBefore = Number.parseInt(
    settings.get("pickup_reminder_hours_before") ?? "",
    10
  );
  const dailyRecapHour = Number.parseInt(
    settings.get("daily_recap_hour") ?? "21",
    10
  );
  const autoCancelHours = Number.parseInt(
    settings.get("auto_cancel_unpaid_hours") ?? "0",
    10
  );

  const templateBefore = settings.get("reminder_template_before")?.trim() ?? "";
  const templateOverdue =
    settings.get("reminder_template_overdue")?.trim() ?? "";
  const templatePickup = settings.get("reminder_template_pickup")?.trim() ?? "";

  let queued = 0;
  let autoCancelled = 0;

  const pendingStatusId = statusIdByCode.get("pending");
  const paidStatusId = statusIdByCode.get("paid");
  const rentStatusId = statusIdByCode.get("rent");

  if (
    pendingStatusId &&
    Number.isInteger(autoCancelHours) &&
    autoCancelHours > 0
  ) {
    const pendingOrders = await db
      .select({
        id: orders.id,
        createdAt: orders.createdAt,
        paidAmount: orders.paidAmount,
        notes: orders.notes,
      })
      .from(orders)
      .where(eq(orders.statusId, pendingStatusId));

    for (const ord of pendingOrders) {
      if (
        shouldAutoCancelPendingOrder({
          createdAt: ord.createdAt,
          now,
          timeoutHours: autoCancelHours,
          paidAmount: ord.paidAmount,
          notes: ord.notes,
        })
      ) {
        try {
          await cancelOrderProcess({
            orderId: ord.id,
            reason: `Otomatis dibatalkan karena belum ada pembayaran setelah ${autoCancelHours} jam.`,
            actorName: "Sistem Auto-Expire",
          });
          autoCancelled += 1;
        } catch (error) {
          console.error(
            "[RentalPlus Cron] Gagal auto-cancel order:",
            error instanceof Error ? error.message : String(error)
          );
        }
      }
    }
  }

  const pickupCandidateStatusIds = [pendingStatusId, paidStatusId].filter(
    (id): id is number => typeof id === "number"
  );
  if (
    isPickupActive &&
    Number.isInteger(pickupHoursBefore) &&
    pickupHoursBefore > 0 &&
    pickupCandidateStatusIds.length > 0
  ) {
    const upcomingOrders = await db
      .select()
      .from(orders)
      .where(inArray(orders.statusId, pickupCandidateStatusIds));

    for (const order of upcomingOrders) {
      const msUntilStart = order.startAt.getTime() - now.getTime();
      if (msUntilStart <= 0 || msUntilStart > pickupHoursBefore * 3_600_000) {
        continue;
      }

      const existingPickup = await db
        .select({
          status: waScheduledReminders.status,
        })
        .from(waScheduledReminders)
        .where(
          and(
            eq(waScheduledReminders.orderId, order.id),
            eq(waScheduledReminders.reminderType, "pickup")
          )
        );

      const alreadyScheduled = existingPickup.some(
        (r) => r.status === "pending" || r.status === "sent"
      );
      if (!alreadyScheduled) {
        await db.insert(waScheduledReminders).values({
          orderId: order.id,
          conversationId: null,
          reminderType: "pickup",
          scheduledFor: now,
          status: "pending",
          attempts: 0,
          lastError: null,
          sentAt: null,
          createdAt: now,
        });
        queued += 1;
      }
    }
  }

  if (rentStatusId && (isBeforeActive || isOverdueActive)) {
    const activeRentOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.statusId, rentStatusId))
      .then(hydrateOrders);

    for (const order of activeRentOrders) {
      const existingReminders = await db
        .select({
          reminderType: waScheduledReminders.reminderType,
          status: waScheduledReminders.status,
        })
        .from(waScheduledReminders)
        .where(eq(waScheduledReminders.orderId, order.id));

      const hasType = (type: "return_soon" | "overdue") =>
        existingReminders.some(
          (r) =>
            r.reminderType === type &&
            (r.status === "pending" || r.status === "sent")
        );

      const msUntilEnd = order.endAt.getTime() - now.getTime();

      if (
        isBeforeActive &&
        Number.isInteger(hoursBefore) &&
        hoursBefore > 0 &&
        msUntilEnd > 0 &&
        msUntilEnd <= hoursBefore * 3_600_000 &&
        !hasType("return_soon")
      ) {
        await db.insert(waScheduledReminders).values({
          orderId: order.id,
          conversationId: null,
          reminderType: "return_soon",
          scheduledFor: now,
          status: "pending",
          attempts: 0,
          lastError: null,
          sentAt: null,
          createdAt: now,
        });
        queued += 1;
      }

      if (isOverdueActive && msUntilEnd < 0 && !hasType("overdue")) {
        await db.insert(waScheduledReminders).values({
          orderId: order.id,
          conversationId: null,
          reminderType: "overdue",
          scheduledFor: now,
          status: "pending",
          attempts: 0,
          lastError: null,
          sentAt: null,
          createdAt: now,
        });
        queued += 1;
      }
    }
  }

  const pendingRows = await db
    .select()
    .from(waScheduledReminders)
    .where(
      and(
        eq(waScheduledReminders.status, "pending"),
        lte(waScheduledReminders.scheduledFor, now)
      )
    );

  const pendingOrderIds = Array.from(
    new Set(pendingRows.map((r) => r.orderId))
  );
  const pendingOrderList =
    pendingOrderIds.length > 0
      ? await db
          .select()
          .from(orders)
          .where(inArray(orders.id, pendingOrderIds))
          .then(hydrateOrders)
      : [];
  const pendingOrderMap = new Map(pendingOrderList.map((o) => [o.id, o]));
  const pendingReminders = pendingRows
    .map((r) => ({ ...r, order: pendingOrderMap.get(r.orderId)! }))
    .filter((r) => Boolean(r.order));

  let sent = 0;
  let failed = 0;
  const details: ReminderRunSummary["details"] = [];

  for (const reminder of pendingReminders) {
    const order = reminder.order;
    const unitSummary = order.items
      .map((item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`)
      .join(", ");

    const rawTemplate =
      reminder.reminderType === "overdue"
        ? templateOverdue
        : reminder.reminderType === "pickup"
          ? templatePickup
          : templateBefore;

    if (!rawTemplate) {
      const errMsg = `Template pengingat "${reminder.reminderType}" belum diatur di Pengaturan.`;
      await db
        .update(waScheduledReminders)
        .set({
          status: "failed",
          attempts: sql`${waScheduledReminders.attempts} + 1`,
          lastError: errMsg,
        })
        .where(eq(waScheduledReminders.id, reminder.id));
      failed += 1;
      details.push({
        reminderId: reminder.id,
        bookingCode: order.bookingCode,
        reminderType: reminder.reminderType,
        status: "failed",
        error: errMsg,
      });
      continue;
    }

    const branchAddressParts = [
      order.branch.location?.address,
      order.branch.location?.mapsUrl,
    ].filter((part): part is string => Boolean(part && part.trim()));
    const alamatText =
      branchAddressParts.length > 0
        ? branchAddressParts.join(" — ")
        : order.branch.name;

    const messageText = renderReminderTemplate(rawTemplate, {
      nama: order.customer.fullNameKtp,
      unit: unitSummary,
      kode: order.bookingCode,
      mulai: formatDateTimeId(order.startAt),
      selesai: formatDateTimeId(order.endAt),
      cabang: order.branch.name,
      alamat: alamatText,
    });

    try {
      const targetJid = phone08ToWaJid(order.customer.phone);
      const sentRes = await sendWaTextMessage({
        target: targetJid,
        text: messageText,
      });

      const [conv] = await db
        .select({ id: waConversations.id })
        .from(waConversations)
        .where(eq(waConversations.waJid, targetJid))
        .limit(1);

      const sentAt = new Date();
      if (conv) {
        await db.insert(waMessages).values({
          conversationId: conv.id,
          externalId: sentRes.externalId,
          direction: "outbound",
          senderType: "system",
          messageType: "text",
          body: messageText,
          mediaUrl: null,
          deliveryStatus: "sent",
          errorMessage: null,
          createdAt: sentAt,
        });
      }

      await db
        .update(waScheduledReminders)
        .set({
          conversationId: conv?.id ?? null,
          status: "sent",
          attempts: sql`${waScheduledReminders.attempts} + 1`,
          lastError: null,
          sentAt,
        })
        .where(eq(waScheduledReminders.id, reminder.id));

      if (reminder.reminderType === "overdue") {
        void sendGroupNotification(
          [
            `⏰ *Unit Lewat Jadwal Kembali* — \`${order.bookingCode}\``,
            `${order.customer.fullNameKtp} (${order.customer.phone})`,
            `${unitSummary} · ${order.branch.name}`,
            `Jadwal kembali: ${formatDateTimeId(order.endAt)}`,
          ].join("\n")
        );
      }

      sent += 1;
      details.push({
        reminderId: reminder.id,
        bookingCode: order.bookingCode,
        reminderType: reminder.reminderType,
        status: "sent",
      });
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : "Gagal mengirim pengingat WA.";
      await db
        .update(waScheduledReminders)
        .set({
          status: "failed",
          attempts: sql`${waScheduledReminders.attempts} + 1`,
          lastError: errMsg,
        })
        .where(eq(waScheduledReminders.id, reminder.id));
      failed += 1;
      details.push({
        reminderId: reminder.id,
        bookingCode: order.bookingCode,
        reminderType: reminder.reminderType,
        status: "failed",
        error: errMsg,
      });
    }
  }

  let dailyRecapSent = false;
  if (isDailyRecapActive) {
    const recapCheck = shouldTriggerDailyRecap({
      now,
      recapHour: dailyRecapHour,
      lastSentDateKey: settings.get("last_daily_recap_date") ?? null,
      timeZone,
    });

    if (recapCheck.shouldSend) {
      const todayStart = new Date(`${recapCheck.todayDateKey}T00:00:00+07:00`);
      const todayEnd = new Date(`${recapCheck.todayDateKey}T23:59:59+07:00`);
      const tomorrowStart = new Date(todayStart.getTime() + 86_400_000);
      const tomorrowEnd = new Date(todayEnd.getTime() + 86_400_000);

      const [todayOrders, activeRentRows, tomorrowReturnRows, todayCashRows] =
        await Promise.all([
          db
            .select({ id: orders.id })
            .from(orders)
            .where(
              and(
                gte(orders.createdAt, todayStart),
                lte(orders.createdAt, todayEnd)
              )
            ),
          rentStatusId
            ? db
                .select({ id: orders.id })
                .from(orders)
                .where(eq(orders.statusId, rentStatusId))
            : Promise.resolve([]),
          rentStatusId
            ? db
                .select({ id: orders.id })
                .from(orders)
                .where(
                  and(
                    eq(orders.statusId, rentStatusId),
                    gte(orders.endAt, tomorrowStart),
                    lte(orders.endAt, tomorrowEnd)
                  )
                )
            : Promise.resolve([]),
          db
            .select({
              direction: financialTransactions.direction,
              amount: financialTransactions.amount,
            })
            .from(financialTransactions)
            .where(
              and(
                gte(financialTransactions.transactionDate, todayStart),
                lte(financialTransactions.transactionDate, todayEnd)
              )
            ),
        ]);

      let incomeToday = 0;
      let expenseToday = 0;
      for (const tx of todayCashRows) {
        if (tx.direction === "income") {
          incomeToday += tx.amount;
        } else {
          expenseToday += tx.amount;
        }
      }
      const netToday = incomeToday - expenseToday;

      const recapText = [
        `📊 *Rekap Harian* — ${recapCheck.todayDateKey}`,
        `Order baru hari ini: *${todayOrders.length}*`,
        `Unit sedang disewa: *${activeRentRows.length}* · Kembali besok: *${tomorrowReturnRows.length}*`,
        `Masuk: *${formatRupiah(incomeToday)}* · Keluar: *${formatRupiah(expenseToday)}*`,
        `Kas bersih hari ini: *${formatRupiah(netToday)}*`,
      ].join("\n");

      const sentOk = await sendGroupNotification(recapText);
      if (sentOk) {
        dailyRecapSent = true;
        await db
          .insert(appSettings)
          .values({
            settingKey: "last_daily_recap_date",
            settingGroup: "reminders",
            label: "Tanggal Rekap Harian Terakhir",
            value: recapCheck.todayDateKey,
            valueType: "string",
            isEncrypted: false,
            updatedAt: now,
          })
          .onDuplicateKeyUpdate({
            set: {
              value: recapCheck.todayDateKey,
              updatedAt: now,
            },
          });
      }
    }
  }

  return {
    queued,
    sent,
    failed,
    autoCancelled,
    dailyRecapSent,
    details,
  };
}
