import "server-only";
import type { FunctionDeclaration } from "@google/genai";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  customers,
  orders,
  promos,
  promoScopes,
  units,
  waConversations,
} from "@/db/schema";
import { formatRupiah } from "@/lib/format";
import { evaluatePromoDiscount } from "@/lib/promo-engine";
import {
  assertNonEmpty,
  assertPhone08,
  assertPositiveInt,
  assertValidEmail,
} from "@/lib/validation";
import { findBusyUnitIds } from "./availability.service";
import { getOrderInvoiceData } from "./invoice.service";
import { calculateTierPriceForHours, createOrder } from "./order.service";

export const RENTAL_AI_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "check_unit_availability",
    description:
      "Mengecek ketersediaan unit fisik dan estimasi tarif sewa secara real-time untuk cabang, jadwal mulai, dan durasi tertentu.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        branchQuery: {
          type: "string",
          description: "Kode atau nama cabang, misalnya PWT atau Purwokerto.",
        },
        modelQuery: {
          type: "string",
          description:
            "Opsional kata kunci model HP, misalnya iPhone 15 Pro atau Samsung S24.",
        },
        startAtIso: {
          type: "string",
          description:
            "Waktu mulai sewa format ISO 8601 lengkap dengan zona waktu, misal 2026-12-08T10:00:00+07:00.",
        },
        durationHours: {
          type: "number",
          description: "Durasi sewa dalam jam (bilangan bulat positif, misal 24).",
        },
      },
      required: ["branchQuery", "startAtIso", "durationHours"],
    },
  },
  {
    name: "validate_promo_code",
    description:
      "Memvalidasi kode voucher promo aktif dari database dan menghitung potongan diskonnya.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        promoCode: {
          type: "string",
          description: "Kode voucher promo dari pelanggan.",
        },
        branchQuery: {
          type: "string",
          description: "Kode atau nama cabang tempat menyewa.",
        },
        subtotalAmount: {
          type: "number",
          description: "Subtotal harga sewa sebelum diskon dalam Rupiah.",
        },
        durationHours: {
          type: "number",
          description: "Durasi sewa dalam jam.",
        },
      },
      required: ["promoCode", "branchQuery", "subtotalAmount", "durationHours"],
    },
  },
  {
    name: "create_rental_booking",
    description:
      "Membuat booking sewa resmi di database setelah seluruh data wajib penyewa (Nama lengkap sesuai KTP, Alamat lengkap, Email valid, Nomor telepon 08...), cabang, unit, dan jadwal terkonfirmasi oleh pelanggan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        fullNameKtp: {
          type: "string",
          description: "Nama lengkap penyewa sesuai KTP.",
        },
        address: {
          type: "string",
          description: "Alamat lengkap penyewa.",
        },
        email: {
          type: "string",
          description: "Alamat email valid penyewa.",
        },
        phone: {
          type: "string",
          description: "Nomor HP/WhatsApp penyewa wajib diawali 08 (10-15 digit).",
        },
        branchQuery: {
          type: "string",
          description: "Kode atau nama cabang.",
        },
        unitCode: {
          type: "string",
          description:
            "Kode unit fisik dari hasil check_unit_availability, misalnya PWT-IP15P-01.",
        },
        startAtIso: {
          type: "string",
          description:
            "Waktu mulai sewa ISO 8601 dengan offset zona waktu, misal 2026-12-08T10:00:00+07:00.",
        },
        durationHours: {
          type: "number",
          description: "Durasi sewa dalam jam.",
        },
        promoCode: {
          type: "string",
          description: "Opsional kode voucher promo bila pelanggan memakainya.",
        },
        notes: {
          type: "string",
          description: "Opsional catatan tambahan dari pelanggan.",
        },
      },
      required: [
        "fullNameKtp",
        "address",
        "email",
        "phone",
        "branchQuery",
        "unitCode",
        "startAtIso",
        "durationHours",
      ],
    },
  },
  {
    name: "send_order_qris",
    description:
      "Menghasilkan dan mengirim gambar QRIS Dinamis sesuai nominal tagihan order (DP minimal atau lunas) ke WhatsApp pelanggan. Wajib dipanggil setiap kali pelanggan ingin membayar via QRIS atau meminta kode QRIS.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking/invoice (misal RP-20261207-B842). Jika kosong, sistem otomatis mengambil order terbaru milik pelanggan di chat ini.",
        },
        paymentMode: {
          type: "string",
          enum: ["dp", "full"],
          description:
            "Pilih 'dp' jika pelanggan minta bayar DP minimal, atau 'full' untuk bayar lunas / sisa tagihan.",
        },
      },
    },
  },
];

export interface QrisAttachment {
  orderId: number;
  imageDataUrl: string;
  caption: string;
}

async function findActiveBranch(branchQuery: string) {
  const cleaned = assertNonEmpty(branchQuery, "Cabang").toLowerCase();
  const branchRows = await db
    .select()
    .from(branches)
    .where(eq(branches.isActive, true))
    .orderBy(asc(branches.id));

  const matched = branchRows.find(
    (b) =>
      b.code.toLowerCase() === cleaned ||
      b.name.toLowerCase() === cleaned ||
      b.name.toLowerCase().includes(cleaned)
  );

  if (!matched) {
    throw new Error(
      `Cabang "${branchQuery}" tidak ditemukan. Cabang tersedia: ${branchRows.map((b) => `${b.name} (${b.code})`).join(", ")}.`
    );
  }
  return matched;
}

function parseScheduleRange(
  startAtIso: string,
  durationHoursRaw: unknown
): { startAt: Date; endAt: Date; durationHours: number } {
  const startAt = new Date(assertNonEmpty(startAtIso, "Waktu mulai sewa"));
  if (Number.isNaN(startAt.getTime())) {
    throw new Error("Format waktu mulai sewa tidak valid.");
  }
  const durationHours = assertPositiveInt(durationHoursRaw, "Durasi jam sewa");
  const endAt = new Date(startAt.getTime() + durationHours * 3_600_000);
  return { startAt, endAt, durationHours };
}

export async function executeRentalAiTool(input: {
  name: string;
  args: Record<string, unknown>;
  conversationId?: number | null;
  requestOrigin?: string | null;
  onOrderCreated?: (orderId: number) => void;
  onQrisAttachment?: (attachment: QrisAttachment) => void;
}): Promise<Record<string, unknown>> {
  try {
    if (input.name === "check_unit_availability") {
      const branch = await findActiveBranch(String(input.args.branchQuery ?? ""));
      const { startAt, endAt, durationHours } = parseScheduleRange(
        String(input.args.startAtIso ?? ""),
        input.args.durationHours
      );
      const modelQuery =
        typeof input.args.modelQuery === "string"
          ? input.args.modelQuery.trim().toLowerCase()
          : "";

      const candidateUnits = await db.query.units.findMany({
        where: and(
          eq(units.branchId, branch.id),
          eq(units.operationalStatus, "available")
        ),
        with: {
          unitModel: {
            with: { pricingTiers: true },
          },
        },
        orderBy: [asc(units.unitCode)],
      });

      const filteredUnits = modelQuery
        ? candidateUnits.filter((unit) =>
            unit.unitModel.name.toLowerCase().includes(modelQuery)
          )
        : candidateUnits;

      const busyIds = await findBusyUnitIds(db, {
        unitIds: filteredUnits.map((u) => u.id),
        startAt,
        endAt,
      });

      const available = filteredUnits
        .filter((unit) => !busyIds.has(unit.id))
        .map((unit) => {
          const pricing = calculateTierPriceForHours(
            unit.unitModel.pricingTiers,
            branch.id,
            durationHours
          );
          return {
            unitCode: unit.unitCode,
            modelName: unit.unitModel.name,
            storageSpec: unit.unitModel.storageSpec,
            color: unit.color,
            batteryHealth: unit.batteryHealth,
            estimatedPrice: pricing.unitPrice,
            estimatedPriceFormatted: formatRupiah(pricing.unitPrice),
          };
        });

      return {
        ok: true,
        branchName: branch.name,
        branchCode: branch.code,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        durationHours,
        availableCount: available.length,
        availableUnits: available,
      };
    }

    if (input.name === "validate_promo_code") {
      const code = assertNonEmpty(input.args.promoCode, "Kode promo").toUpperCase();
      const branch = await findActiveBranch(String(input.args.branchQuery ?? ""));
      const subtotalAmount = assertPositiveInt(
        input.args.subtotalAmount,
        "Subtotal"
      );
      const durationHours = assertPositiveInt(
        input.args.durationHours,
        "Durasi jam"
      );

      const [promo] = await db
        .select()
        .from(promos)
        .where(eq(promos.code, code))
        .limit(1);

      if (!promo) {
        return {
          ok: false,
          error: `Kode promo "${code}" tidak ditemukan.`,
        };
      }

      const scopes = await db
        .select({
          branchId: promoScopes.branchId,
          unitModelId: promoScopes.unitModelId,
        })
        .from(promoScopes)
        .where(eq(promoScopes.promoId, promo.id));

      const snapshot = evaluatePromoDiscount(promo, scopes, {
        subtotalAmount,
        durationHours,
        branchId: branch.id,
        unitModelIds: [],
      });

      return {
        ok: true,
        promoCode: snapshot.promoCodeSnapshot,
        promoName: snapshot.promoNameSnapshot,
        discountAmount: snapshot.discountAmount,
        discountFormatted: formatRupiah(snapshot.discountAmount),
        finalTotal: Math.max(0, subtotalAmount - snapshot.discountAmount),
        finalTotalFormatted: formatRupiah(
          Math.max(0, subtotalAmount - snapshot.discountAmount)
        ),
      };
    }

    if (input.name === "create_rental_booking") {
      const fullNameKtp = assertNonEmpty(
        input.args.fullNameKtp,
        "Nama lengkap sesuai KTP"
      );
      const address = assertNonEmpty(input.args.address, "Alamat lengkap");
      const email = assertValidEmail(input.args.email, "Email");
      const phone = assertPhone08(input.args.phone, "Nomor telepon");
      const branch = await findActiveBranch(String(input.args.branchQuery ?? ""));
      const unitCode = assertNonEmpty(
        input.args.unitCode,
        "Kode unit"
      ).toUpperCase();
      const { startAt, endAt } = parseScheduleRange(
        String(input.args.startAtIso ?? ""),
        input.args.durationHours
      );

      const [unit] = await db
        .select()
        .from(units)
        .where(eq(units.unitCode, unitCode))
        .limit(1);

      if (!unit) {
        return {
          ok: false,
          error: `Kode unit "${unitCode}" tidak ditemukan.`,
        };
      }

      const now = new Date();
      let [customer] = await db
        .select()
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);

      if (!customer) {
        const [createdCustomer] = await db
          .insert(customers)
          .values({
            fullNameKtp,
            address,
            email,
            phone,
            notes: "Terdaftar otomatis melalui WhatsApp AI",
            status: "active",
            createdAt: now,
            updatedAt: now,
          })
          .$returningId();

        const [loaded] = await db
          .select()
          .from(customers)
          .where(eq(customers.id, createdCustomer.id))
          .limit(1);
        customer = loaded;
      } else {
        await db
          .update(customers)
          .set({
            fullNameKtp,
            address,
            email,
            updatedAt: now,
          })
          .where(eq(customers.id, customer.id));
      }

      if (!customer) {
        throw new Error("Gagal menyimpan data penyewa.");
      }
      if (customer.status === "blacklisted") {
        return {
          ok: false,
          error:
            "Akun penyewa sedang dibatasi (blacklist). Silakan hubungi Admin secara langsung.",
        };
      }

      if (input.conversationId) {
        await db
          .update(waConversations)
          .set({
            customerId: customer.id,
            updatedAt: now,
          })
          .where(eq(waConversations.id, input.conversationId));
      }

      const promoCode =
        typeof input.args.promoCode === "string" &&
        input.args.promoCode.trim().length > 0
          ? input.args.promoCode.trim().toUpperCase()
          : null;

      const created = await createOrder({
        customerId: customer.id,
        branchId: branch.id,
        unitIds: [unit.id],
        startAt,
        endAt,
        source: "whatsapp",
        promoCode,
        notes:
          typeof input.args.notes === "string" ? input.args.notes.trim() : null,
        actorType: "ai",
        actorName: "Gemini AI WhatsApp",
      });

      if (input.onOrderCreated) {
        input.onOrderCreated(created.id);
      }

      const invoice = await getOrderInvoiceData(
        created.id,
        input.requestOrigin
      );
      const defaultQris =
        invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ?? null;

      if (defaultQris && input.onQrisAttachment) {
        input.onQrisAttachment({
          orderId: created.id,
          imageDataUrl: defaultQris.dataUrl,
          caption: `QRIS Dinamis ${invoice.order.bookingCode} (${defaultQris.label}) - ${formatRupiah(defaultQris.amount)} (${defaultQris.merchantName})`,
        });
      }

      return {
        ok: true,
        orderId: created.id,
        bookingCode: created.bookingCode,
        totalAmount: invoice.order.totalAmount,
        totalFormatted: formatRupiah(invoice.order.totalAmount),
        hasDynamicQris: Boolean(defaultQris),
        qrisStatusMessage: defaultQris
          ? "Gambar QRIS Dinamis otomatis ikut terkirim setelah balasan ini."
          : (invoice.qrisError ?? "QRIS Statis belum diupload admin."),
        activePaymentMethods: invoice.activePaymentMethods.map(
          (m) => `${m.name}: ${m.accountInfo}`
        ),
        publicInvoiceUrl: invoice.publicUrl,
        waInvoiceText: invoice.waInvoiceText,
      };
    }

    if (input.name === "send_order_qris") {
      const rawCode =
        typeof input.args.bookingCode === "string"
          ? input.args.bookingCode.trim().toUpperCase()
          : "";
      const paymentMode = input.args.paymentMode === "dp" ? "dp" : "full";

      let conversationCustomerId: number | null = null;
      if (input.conversationId) {
        const [conv] = await db
          .select({
            customerId: waConversations.customerId,
            phone: waConversations.phone,
          })
          .from(waConversations)
          .where(eq(waConversations.id, input.conversationId))
          .limit(1);

        conversationCustomerId = conv?.customerId ?? null;
        if (!conversationCustomerId && conv?.phone) {
          const [matchedCustomer] = await db
            .select({ id: customers.id })
            .from(customers)
            .where(eq(customers.phone, conv.phone))
            .limit(1);
          conversationCustomerId = matchedCustomer?.id ?? null;
        }
      }

      let targetOrderId: number | null = null;

      if (rawCode) {
        const [matched] = await db
          .select({ id: orders.id, customerId: orders.customerId })
          .from(orders)
          .where(eq(orders.bookingCode, rawCode))
          .limit(1);

        if (
          matched &&
          input.conversationId &&
          matched.customerId !== conversationCustomerId
        ) {
          return {
            ok: false,
            error:
              "Pesanan tersebut bukan milik nomor WhatsApp ini. Demi keamanan, setiap nomor hanya dapat mengakses pesanannya sendiri.",
          };
        }
        targetOrderId = matched?.id ?? null;
      } else if (conversationCustomerId) {
        const [latestOrder] = await db
          .select({ id: orders.id })
          .from(orders)
          .where(eq(orders.customerId, conversationCustomerId))
          .orderBy(desc(orders.id))
          .limit(1);
        targetOrderId = latestOrder?.id ?? null;
      }

      if (!targetOrderId) {
        return {
          ok: false,
          error:
            "Belum ada pesanan atas nomor WhatsApp ini. Pastikan pesanan dibuat dari nomor ini terlebih dahulu.",
        };
      }

      const invoice = await getOrderInvoiceData(
        targetOrderId,
        input.requestOrigin
      );
      if (invoice.order.remainingAmount <= 0) {
        return {
          ok: true,
          bookingCode: invoice.order.bookingCode,
          alreadyPaid: true,
          message: `Order ${invoice.order.bookingCode} sudah lunas.`,
        };
      }

      const selectedQris =
        paymentMode === "dp"
          ? invoice.qrisOptions[0] ?? null
          : invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ??
            null;

      if (!selectedQris) {
        return {
          ok: false,
          bookingCode: invoice.order.bookingCode,
          remainingFormatted: formatRupiah(invoice.order.remainingAmount),
          error:
            invoice.qrisError ??
            "QRIS Statis belum diupload admin di Pengaturan Pembayaran.",
          activePaymentMethods: invoice.activePaymentMethods.map(
            (m) => `${m.name}: ${m.accountInfo}`
          ),
        };
      }

      if (input.onQrisAttachment) {
        input.onQrisAttachment({
          orderId: targetOrderId,
          imageDataUrl: selectedQris.dataUrl,
          caption: `QRIS Dinamis ${invoice.order.bookingCode} (${selectedQris.label}) - ${formatRupiah(selectedQris.amount)} (${selectedQris.merchantName})`,
        });
      }

      return {
        ok: true,
        bookingCode: invoice.order.bookingCode,
        paymentLabel: selectedQris.label,
        amountFormatted: formatRupiah(selectedQris.amount),
        merchantName: selectedQris.merchantName,
        publicInvoiceUrl: invoice.publicUrl,
        qrisSent: true,
      };
    }

    return {
      ok: false,
      error: `Tool "${input.name}" tidak dikenal.`,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal mengeksekusi tool AI.",
    };
  }
}
