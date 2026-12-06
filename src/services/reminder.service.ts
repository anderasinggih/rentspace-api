import "server-only";
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  orders,
  orderStatuses,
  waConversations,
  waMessages,
  waScheduledReminders,
} from "@/db/schema";
import { formatDateTimeId } from "@/lib/format";
import {
  phone08ToWaJid,
  renderReminderTemplate,
} from "@/lib/whatsapp-format";
import { sendWaTextMessage } from "./wa-gateway.service";

export interface ReminderRunSummary {
  queued: number;
  sent: number;
  failed: number;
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

  const [settingRows, rentStatusRows] = await Promise.all([
    db
      .select()
      .from(appSettings)
      .where(
        inArray(appSettings.settingKey, [
          "is_reminder_active",
          "reminder_hours_before",
          "reminder_template_before",
          "is_overdue_active",
          "reminder_template_overdue",
        ])
      ),
    db
      .select({ id: orderStatuses.id })
      .from(orderStatuses)
      .where(eq(orderStatuses.code, "rent"))
      .limit(1),
  ]);

  const settings = new Map(
    settingRows.map((row) => [row.settingKey, row.value])
  );
  const isBeforeActive = settings.get("is_reminder_active") === "1";
  const isOverdueActive = settings.get("is_overdue_active") === "1";
  const hoursBefore = Number.parseInt(
    settings.get("reminder_hours_before") ?? "",
    10
  );
  const templateBefore = settings.get("reminder_template_before")?.trim() ?? "";
  const templateOverdue =
    settings.get("reminder_template_overdue")?.trim() ?? "";

  let queued = 0;
  const rentStatusId = rentStatusRows[0]?.id;

  if (rentStatusId && (isBeforeActive || isOverdueActive)) {
    const activeRentOrders = await db.query.orders.findMany({
      where: eq(orders.statusId, rentStatusId),
      with: {
        customer: true,
        branch: true,
        items: {
          with: { unit: { with: { unitModel: true } } },
        },
      },
    });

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

  const pendingReminders = await db.query.waScheduledReminders.findMany({
    where: and(
      eq(waScheduledReminders.status, "pending"),
      lte(waScheduledReminders.scheduledFor, now)
    ),
    with: {
      order: {
        with: {
          customer: true,
          branch: true,
          items: {
            with: { unit: { with: { unitModel: true } } },
          },
        },
      },
    },
  });

  let sent = 0;
  let failed = 0;
  const details: ReminderRunSummary["details"] = [];

  for (const reminder of pendingReminders) {
    const order = reminder.order;
    const unitSummary = order.items
      .map((item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`)
      .join(", ");

    const rawTemplate =
      reminder.reminderType === "overdue" ? templateOverdue : templateBefore;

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

    const messageText = renderReminderTemplate(rawTemplate, {
      nama: order.customer.fullNameKtp,
      unit: unitSummary,
      kode: order.bookingCode,
      selesai: formatDateTimeId(order.endAt),
      cabang: order.branch.name,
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

  return { queued, sent, failed, details };
}
