import "server-only";
import type { FunctionDeclaration } from "@google/genai";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  crmStatuses,
  customers,
  orders,
  promos,
  promoScopes,
  rentalPurposes,
  units,
  waConversationLabels,
  waConversations,
  waLabels,
} from "@/db/schema";
import {
  matchChatGroupLabels,
  mergeChatGroupLabelIds,
  type ChatGroupAssignMode,
} from "@/lib/chat-grouping";
import { formatRupiah } from "@/lib/format";
import { evaluatePromoDiscount } from "@/lib/promo-engine";
import { matchRentalPurposeCode } from "@/lib/rental-purpose";
import {
  assertNonEmpty,
  assertPhone08,
  assertPositiveInt,
  assertValidEmail,
} from "@/lib/validation";
import { findBusyUnitIds } from "./availability.service";
import { getOrderInvoiceData } from "./invoice.service";
import {
  cancelOrderProcess,
  reopenOrderProcess,
} from "./order-process.service";
import {
  calculateTierPriceForHours,
  createOrder,
  updateOrder,
} from "./order.service";
import {
  syncCustomerPrimaryPurpose,
  updateCustomerPersonalization,
} from "./personalization.service";
import { notifyOrderLifecycleEvent } from "./wa-notification.service";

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
          description:
            "Nomor HP/WhatsApp penyewa wajib diawali 08 (10-15 digit). Gunakan nomor WA aktif pengirim dari INFO SESI CHAT bila pelanggan mengonfirmasi pakai nomor WA yang sedang dipakai.",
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
        payOnPickup: {
          type: "boolean",
          description:
            "Set true jika penyewa memilih bayar saat pengambilan unit / di tempat, agar bot tidak mengirim QRIS terlebih dahulu.",
        },
        rentalPurposeCode: {
          type: "string",
          description:
            "Opsional kode tujuan sewa dari Daftar Tujuan Sewa (Database), misal konser, konten, liburan, event, backup_kerja, wisuda, wedding, atau lainnya.",
        },
        rentalPurposeDetail: {
          type: "string",
          description:
            "Opsional detail singkat keperluan sewa yang disebut pelanggan, misal Konser Sheila on 7 atau Wisuda UNSOED.",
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
  {
    name: "reschedule_my_booking",
    description:
      "Mengubah jadwal mulai dan durasi (atau unit) pada pesanan aktif milik pelanggan ini (status pending atau paid) tanpa perlu membatalkan order.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking. Jika kosong, otomatis memakai order aktif terbaru milik nomor WA ini.",
        },
        newStartAtIso: {
          type: "string",
          description:
            "Waktu mulai jadwal baru format ISO 8601 dengan offset zona waktu, misal 2026-12-10T10:00:00+07:00.",
        },
        newDurationHours: {
          type: "number",
          description: "Durasi sewa baru dalam jam (bilangan bulat positif).",
        },
        newUnitCode: {
          type: "string",
          description:
            "Opsional kode unit baru jika pelanggan sekalian ingin ganti unit.",
        },
      },
      required: ["newStartAtIso", "newDurationHours"],
    },
  },
  {
    name: "cancel_my_booking",
    description:
      "Membatalkan pesanan milik pelanggan ini secara langsung di database (hanya untuk status pending/belum bayar). WAJIB dipanggil HANYA SETELAH AI menanyakan alasan/menawarkan ubah jadwal terlebih dahulu dan pelanggan tetap mengonfirmasi ingin batal.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking. Jika kosong, otomatis memakai order pending terbaru milik nomor WA ini.",
        },
        reason: {
          type: "string",
          description: "Alasan pembatalan dari pelanggan.",
        },
        confirmedByCustomer: {
          type: "boolean",
          description:
            "Wajib bernilai true jika pelanggan sudah mengonfirmasi tetap ingin membatalkan setelah ditanya.",
        },
      },
      required: ["reason", "confirmedByCustomer"],
    },
  },
  {
    name: "reopen_my_booking",
    description:
      "Mengaktifkan kembali pesanan yang sebelumnya berstatus Dibatalkan (cancel) milik pelanggan ini agar bisa dilanjutkan tanpa membuat pesanan duplikat baru. WAJIB dipanggil jika pelanggan bilang gajadi batal / jadi sewa lagi untuk pesanan sebelumnya.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking yang sebelumnya dibatalkan. Jika kosong, otomatis mengambil pesanan Dibatalkan terbaru milik nomor WA ini.",
        },
        reason: {
          type: "string",
          description: "Catatan singkat, misal pelanggan tidak jadi batal.",
        },
      },
    },
  },
  {
    name: "extend_my_booking",
    description:
      "Memperpanjang durasi sewa pada pesanan aktif (status pending, paid, atau sedang disewa/rent) milik pelanggan ini dengan menambah jumlah jam sewa. Mengecek bentrok unit secara otomatis dan menghitung selisih biaya tambahan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking. Jika kosong, otomatis memakai pesanan aktif terbaru milik nomor WA ini.",
        },
        extraHours: {
          type: "number",
          description:
            "Jumlah jam tambahan perpanjangan sewa (bilangan bulat positif, misal 24 untuk tambah 1 hari).",
        },
        payOnPickup: {
          type: "boolean",
          description:
            "Set true jika penyewa memilih bayar selisih tambahan saat pengembalian/di tempat, agar tidak perlu kirim QRIS.",
        },
      },
      required: ["extraHours"],
    },
  },
  {
    name: "assign_chat_groups",
    description:
      "Mengelompokkan percakapan WhatsApp ini ke satu atau beberapa grup/label chat yang tersedia di database (bagian Grup / Label Chat Tersedia) agar admin mudah memfilter dan memantau percakapan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        groupSlugs: {
          type: "array",
          items: { type: "string" },
          description:
            "Daftar slug atau nama grup dari bagian 'Grup / Label Chat Tersedia (Database)' yang paling cocok untuk kondisi chat saat ini.",
        },
        mode: {
          type: "string",
          enum: ["replace", "add", "remove"],
          description:
            "Gunakan 'replace' (default) untuk menyetel grup aktif chat ini agar selalu bersih dan tidak bertumpuk, 'add' untuk menambah grup tanpa menghapus grup lama, atau 'remove' untuk melepas grup tertentu.",
        },
        reason: {
          type: "string",
          description: "Alasan singkat pemilihan grup untuk log internal.",
        },
      },
      required: ["groupSlugs"],
    },
  },
  {
    name: "update_customer_personalization",
    description:
      "Menyimpan hasil auto-grouping tujuan sewa dan profil personalisasi individu penyewa ke CRM (dan opsional menandai tujuan sewa pada order terbaru) berdasarkan percakapan pelanggan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        primaryPurposeCode: {
          type: "string",
          description:
            "Kode tujuan sewa utama dari Daftar Tujuan Sewa (Database), misal konser, konten, liburan, event, backup_kerja, wisuda, wedding, lainnya.",
        },
        preferredCommunicationStyle: {
          type: "string",
          enum: ["santai", "ringkas", "formal", "detail"],
          description: "Gaya bahasa yang paling cocok untuk pelanggan ini.",
        },
        preferredModelHint: {
          type: "string",
          description:
            "Preferensi tipe/fitur HP pelanggan, misal Suka iPhone seri Pro untuk kamera zoom konser.",
        },
        personalizationSummary: {
          type: "string",
          description:
            "Ringkasan singkat profil individu pelanggan untuk memori CS & pemasaran.",
        },
        marketingAngle: {
          type: "string",
          description:
            "Pendekatan penawaran/marketing paling pas untuk individu ini di masa depan.",
        },
        orderBookingCode: {
          type: "string",
          description:
            "Opsional kode booking jika sekaligus ingin menandai tujuan sewa pada transaksi tersebut.",
        },
        orderPurposeDetail: {
          type: "string",
          description:
            "Opsional detail singkat keperluan pada transaksi, misal Foto wisuda atau Konten cafe.",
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

async function resolveConversationCustomerId(
  conversationId?: number | null
): Promise<number | null> {
  if (!conversationId) {
    return null;
  }

  const [conv] = await db
    .select({
      customerId: waConversations.customerId,
      phone: waConversations.phone,
    })
    .from(waConversations)
    .where(eq(waConversations.id, conversationId))
    .limit(1);

  if (conv?.customerId) {
    return conv.customerId;
  }
  if (!conv?.phone) {
    return null;
  }

  const [matchedCustomer] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.phone, conv.phone))
    .limit(1);

  return matchedCustomer?.id ?? null;
}

async function resolveOwnedOrder(input: {
  bookingCode?: string;
  conversationId?: number | null;
}) {
  const conversationCustomerId = await resolveConversationCustomerId(
    input.conversationId
  );
  const rawCode = (input.bookingCode ?? "").trim().toUpperCase();

  if (rawCode) {
    const matched = await db.query.orders.findFirst({
      where: eq(orders.bookingCode, rawCode),
      with: { status: true, items: true },
    });
    if (
      matched &&
      input.conversationId &&
      matched.customerId !== conversationCustomerId
    ) {
      throw new Error(
        "Pesanan tersebut bukan milik nomor WhatsApp ini. Setiap nomor hanya dapat mengakses pesanannya sendiri."
      );
    }
    return matched ?? null;
  }

  if (!conversationCustomerId) {
    return null;
  }

  const customerOrders = await db.query.orders.findMany({
    where: eq(orders.customerId, conversationCustomerId),
    with: { status: true, items: true },
    orderBy: [desc(orders.id)],
    limit: 5,
  });

  return (
    customerOrders.find(
      (ord) => ord.status.code !== "cancel" && ord.status.code !== "completed"
    ) ?? null
  );
}

export async function executeRentalAiTool(input: {
  name: string;
  args: Record<string, unknown>;
  conversationId?: number | null;
  senderPhone?: string | null;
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
      const rawPhoneArg =
        typeof input.args.phone === "string" ? input.args.phone.trim() : "";
      const phone = assertPhone08(
        rawPhoneArg.length > 0 ? rawPhoneArg : (input.senderPhone ?? ""),
        "Nomor telepon"
      );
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
      const [statusRow] = await db
        .select({
          label: crmStatuses.label,
          blocksBooking: crmStatuses.blocksBooking,
        })
        .from(crmStatuses)
        .where(eq(crmStatuses.code, customer.status))
        .limit(1);

      if (statusRow?.blocksBooking) {
        return {
          ok: false,
          error: `Akun penyewa berstatus ${statusRow.label} sehingga dibatasi untuk booking otomatis. Silakan hubungi Admin secara langsung.`,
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

      const payOnPickup = input.args.payOnPickup === true;
      const rawNotes =
        typeof input.args.notes === "string" ? input.args.notes.trim() : "";
      const finalNotes = payOnPickup
        ? rawNotes
          ? `${rawNotes} · Bayar saat pengambilan unit`
          : "Bayar saat pengambilan unit"
        : rawNotes || null;

      const activePurposes = await db
        .select({
          code: rentalPurposes.code,
          label: rentalPurposes.label,
          isActive: rentalPurposes.isActive,
        })
        .from(rentalPurposes)
        .where(eq(rentalPurposes.isActive, true));

      const rawPurpose =
        typeof input.args.rentalPurposeCode === "string"
          ? input.args.rentalPurposeCode
          : null;
      const matchedPurposeCode = matchRentalPurposeCode(
        rawPurpose,
        activePurposes
      );
      const rentalPurposeDetail =
        typeof input.args.rentalPurposeDetail === "string" &&
        input.args.rentalPurposeDetail.trim().length > 0
          ? input.args.rentalPurposeDetail.trim().slice(0, 200)
          : null;

      const created = await createOrder({
        customerId: customer.id,
        branchId: branch.id,
        unitIds: [unit.id],
        startAt,
        endAt,
        source: "whatsapp",
        promoCode,
        rentalPurposeCode: matchedPurposeCode,
        rentalPurposeDetail,
        notes: finalNotes,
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
      const defaultQris = payOnPickup
        ? null
        : (invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ??
          null);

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
        payOnPickup,
        hasDynamicQris: Boolean(defaultQris),
        qrisStatusMessage: payOnPickup
          ? "Penyewa memilih bayar saat pengambilan unit. QRIS tidak dikirim otomatis; jangan panggil send_order_qris kecuali penyewa minta."
          : defaultQris
            ? "Gambar QRIS Dinamis sudah otomatis ikut terkirim setelah balasan ini. JANGAN memanggil send_order_qris lagi kecuali pelanggan secara khusus meminta nominal DP saja."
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

    if (input.name === "reschedule_my_booking") {
      const targetOrder = await resolveOwnedOrder({
        bookingCode:
          typeof input.args.bookingCode === "string"
            ? input.args.bookingCode
            : undefined,
        conversationId: input.conversationId,
      });

      if (!targetOrder) {
        return {
          ok: false,
          error: "Belum ada pesanan aktif yang dapat diubah jadwalnya.",
        };
      }
      if (
        targetOrder.status.code !== "pending" &&
        targetOrder.status.code !== "paid"
      ) {
        return {
          ok: false,
          error: `Pesanan ${targetOrder.bookingCode} berstatus ${targetOrder.status.label} sehingga jadwal tidak dapat diubah otomatis. Silakan hubungi Admin.`,
        };
      }

      const { startAt, endAt } = parseScheduleRange(
        String(input.args.newStartAtIso ?? ""),
        input.args.newDurationHours
      );

      let unitIds = targetOrder.items.map((item) => item.unitId);
      const newUnitCode =
        typeof input.args.newUnitCode === "string"
          ? input.args.newUnitCode.trim().toUpperCase()
          : "";
      if (newUnitCode) {
        const [matchedUnit] = await db
          .select({ id: units.id })
          .from(units)
          .where(eq(units.unitCode, newUnitCode))
          .limit(1);
        if (!matchedUnit) {
          return {
            ok: false,
            error: `Kode unit "${newUnitCode}" tidak ditemukan.`,
          };
        }
        unitIds = [matchedUnit.id];
      }

      await updateOrder({
        orderId: targetOrder.id,
        customerId: targetOrder.customerId,
        branchId: targetOrder.branchId,
        unitIds,
        startAt,
        endAt,
        promoAction: "keep",
        extraFeeAmount: targetOrder.extraFeeAmount,
        penaltyAmount: targetOrder.penaltyAmount,
        notes: targetOrder.notes,
        actorName: "Gemini AI WhatsApp",
      });

      void notifyOrderLifecycleEvent({
        orderId: targetOrder.id,
        event: "order_rescheduled",
        actorName: "Gemini AI WhatsApp",
      });

      const invoice = await getOrderInvoiceData(
        targetOrder.id,
        input.requestOrigin
      );

      return {
        ok: true,
        bookingCode: invoice.order.bookingCode,
        statusLabel: invoice.order.status.label,
        totalFormatted: formatRupiah(invoice.order.totalAmount),
        remainingFormatted: formatRupiah(invoice.order.remainingAmount),
        publicInvoiceUrl: invoice.publicUrl,
        waInvoiceText: invoice.waInvoiceText,
      };
    }

    if (input.name === "cancel_my_booking") {
      if (input.args.confirmedByCustomer !== true) {
        return {
          ok: false,
          error:
            "Konfirmasi pelanggan diperlukan terlebih dahulu sebelum membatalkan pesanan.",
        };
      }

      const reason = assertNonEmpty(input.args.reason, "Alasan pembatalan");
      const targetOrder = await resolveOwnedOrder({
        bookingCode:
          typeof input.args.bookingCode === "string"
            ? input.args.bookingCode
            : undefined,
        conversationId: input.conversationId,
      });

      if (!targetOrder) {
        return {
          ok: false,
          error: "Belum ada pesanan aktif atas nomor WhatsApp ini.",
        };
      }

      if (targetOrder.status.code === "cancel") {
        return {
          ok: true,
          bookingCode: targetOrder.bookingCode,
          alreadyCancelled: true,
          message: `Pesanan ${targetOrder.bookingCode} sudah berstatus Dibatalkan.`,
        };
      }

      if (targetOrder.status.code !== "pending") {
        return {
          ok: false,
          needsAdminForRefund: true,
          bookingCode: targetOrder.bookingCode,
          statusLabel: targetOrder.status.label,
          error: `Pesanan ${targetOrder.bookingCode} sudah berstatus ${targetOrder.status.label} sehingga pembatalan/refund perlu diproses langsung oleh Admin.`,
        };
      }

      await cancelOrderProcess({
        orderId: targetOrder.id,
        reason,
        actorName: "Gemini AI WhatsApp",
      });

      const invoice = await getOrderInvoiceData(
        targetOrder.id,
        input.requestOrigin
      );

      return {
        ok: true,
        bookingCode: targetOrder.bookingCode,
        statusLabel: "Dibatalkan",
        reason,
        publicInvoiceUrl: invoice.publicUrl,
      };
    }

    if (input.name === "reopen_my_booking") {
      const conversationCustomerId = await resolveConversationCustomerId(
        input.conversationId
      );
      const rawCode =
        typeof input.args.bookingCode === "string"
          ? input.args.bookingCode.trim().toUpperCase()
          : "";

      let targetOrder:
        | (typeof orders.$inferSelect & {
            status: { code: string; label: string };
          })
        | null = null;

      if (rawCode) {
        const matched = await db.query.orders.findFirst({
          where: eq(orders.bookingCode, rawCode),
          with: { status: true },
        });
        if (
          matched &&
          input.conversationId &&
          matched.customerId !== conversationCustomerId
        ) {
          return {
            ok: false,
            error:
              "Pesanan tersebut bukan milik nomor WhatsApp ini. Setiap nomor hanya dapat mengakses pesanannya sendiri.",
          };
        }
        targetOrder = matched ?? null;
      } else if (conversationCustomerId) {
        const recentOrders = await db.query.orders.findMany({
          where: eq(orders.customerId, conversationCustomerId),
          with: { status: true },
          orderBy: [desc(orders.id)],
          limit: 5,
        });
        targetOrder =
          recentOrders.find((ord) => ord.status.code === "cancel") ?? null;
      }

      if (!targetOrder) {
        return {
          ok: false,
          error:
            "Tidak ditemukan pesanan yang dibatalkan atas nomor WhatsApp ini.",
        };
      }

      if (targetOrder.status.code !== "cancel") {
        const invoice = await getOrderInvoiceData(
          targetOrder.id,
          input.requestOrigin
        );
        return {
          ok: true,
          alreadyActive: true,
          bookingCode: targetOrder.bookingCode,
          statusLabel: targetOrder.status.label,
          totalFormatted: formatRupiah(invoice.order.totalAmount),
          remainingFormatted: formatRupiah(invoice.order.remainingAmount),
          publicInvoiceUrl: invoice.publicUrl,
        };
      }

      const reopened = await reopenOrderProcess({
        orderId: targetOrder.id,
        reason:
          typeof input.args.reason === "string" ? input.args.reason : null,
        actorName: "Gemini AI WhatsApp",
      });

      const invoice = await getOrderInvoiceData(
        targetOrder.id,
        input.requestOrigin
      );
      const defaultQris =
        invoice.order.remainingAmount > 0
          ? invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ??
            null
          : null;

      if (defaultQris && input.onQrisAttachment) {
        input.onQrisAttachment({
          orderId: targetOrder.id,
          imageDataUrl: defaultQris.dataUrl,
          caption: `QRIS Dinamis ${invoice.order.bookingCode} (${defaultQris.label}) - ${formatRupiah(defaultQris.amount)} (${defaultQris.merchantName})`,
        });
      }

      return {
        ok: true,
        reopened: true,
        bookingCode: invoice.order.bookingCode,
        statusLabel: reopened.newStatusLabel,
        totalFormatted: formatRupiah(invoice.order.totalAmount),
        remainingFormatted: formatRupiah(invoice.order.remainingAmount),
        hasDynamicQris: Boolean(defaultQris),
        qrisStatusMessage: defaultQris
          ? "Gambar QRIS Dinamis sudah otomatis ikut terkirim setelah balasan ini. JANGAN memanggil send_order_qris lagi kecuali pelanggan secara khusus meminta nominal DP saja."
          : null,
        publicInvoiceUrl: invoice.publicUrl,
        waInvoiceText: invoice.waInvoiceText,
      };
    }

    if (input.name === "extend_my_booking") {
      const targetOrder = await resolveOwnedOrder({
        bookingCode:
          typeof input.args.bookingCode === "string"
            ? input.args.bookingCode
            : undefined,
        conversationId: input.conversationId,
      });

      if (!targetOrder) {
        return {
          ok: false,
          error:
            "Tidak ditemukan pesanan aktif yang bisa diperpanjang untuk nomor WhatsApp ini.",
        };
      }

      if (
        targetOrder.status.code !== "pending" &&
        targetOrder.status.code !== "paid" &&
        targetOrder.status.code !== "rent"
      ) {
        return {
          ok: false,
          error: `Pesanan ${targetOrder.bookingCode} berstatus ${targetOrder.status.label} sehingga tidak dapat diperpanjang.`,
        };
      }

      const extraHours = assertPositiveInt(
        input.args.extraHours,
        "Tambahan jam sewa"
      );
      const previousTotal = targetOrder.totalAmount;
      const newEndAt = new Date(
        targetOrder.endAt.getTime() + extraHours * 3_600_000
      );

      await updateOrder({
        orderId: targetOrder.id,
        customerId: targetOrder.customerId,
        branchId: targetOrder.branchId,
        unitIds: targetOrder.items.map((item) => item.unitId),
        startAt: targetOrder.startAt,
        endAt: newEndAt,
        promoAction: "keep",
        extraFeeAmount: targetOrder.extraFeeAmount,
        penaltyAmount: targetOrder.penaltyAmount,
        notes: targetOrder.notes,
        actorName: "Gemini AI (Perpanjang Sewa)",
      });

      void notifyOrderLifecycleEvent({
        orderId: targetOrder.id,
        event: "order_rescheduled",
        actorName: "Gemini AI (Perpanjang Sewa)",
      });

      const invoice = await getOrderInvoiceData(
        targetOrder.id,
        input.requestOrigin
      );
      const additionalCost = Math.max(
        0,
        invoice.order.totalAmount - previousTotal
      );
      const payOnPickup = input.args.payOnPickup === true;
      const defaultQris =
        !payOnPickup && invoice.order.remainingAmount > 0
          ? invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ??
            null
          : null;

      if (defaultQris && input.onQrisAttachment) {
        input.onQrisAttachment({
          orderId: targetOrder.id,
          imageDataUrl: defaultQris.dataUrl,
          caption: `QRIS Dinamis ${invoice.order.bookingCode} (Perpanjang +${extraHours} jam) - ${formatRupiah(defaultQris.amount)} (${defaultQris.merchantName})`,
        });
      }

      return {
        ok: true,
        bookingCode: invoice.order.bookingCode,
        extraHours,
        newEndAtIso: newEndAt.toISOString(),
        previousTotalFormatted: formatRupiah(previousTotal),
        newTotalFormatted: formatRupiah(invoice.order.totalAmount),
        additionalCostFormatted: formatRupiah(additionalCost),
        remainingFormatted: formatRupiah(invoice.order.remainingAmount),
        hasDynamicQris: Boolean(defaultQris),
        qrisStatusMessage: defaultQris
          ? "QRIS Dinamis selisih perpanjangan sudah otomatis ikut terkirim. Jangan panggil send_order_qris lagi."
          : "Tidak ada QRIS tambahan yang dikirim.",
        publicInvoiceUrl: invoice.publicUrl,
      };
    }

    if (input.name === "assign_chat_groups") {
      if (!input.conversationId) {
        return {
          ok: false,
          error: "Percakapan WhatsApp tidak teridentifikasi untuk auto-grouping.",
        };
      }

      const rawSlugs = Array.isArray(input.args.groupSlugs)
        ? input.args.groupSlugs
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
        : [];

      const rawMode =
        typeof input.args.mode === "string"
          ? input.args.mode.trim().toLowerCase()
          : "replace";
      const mode: ChatGroupAssignMode =
        rawMode === "add" || rawMode === "remove" ? rawMode : "replace";

      const allLabels = await db
        .select({
          id: waLabels.id,
          name: waLabels.name,
          slug: waLabels.slug,
        })
        .from(waLabels)
        .orderBy(asc(waLabels.name), asc(waLabels.id));

      if (allLabels.length === 0) {
        return {
          ok: false,
          error: "Belum ada grup/label chat yang terdaftar di database.",
        };
      }

      const { matched, unmatched } = matchChatGroupLabels(allLabels, rawSlugs);
      if (matched.length === 0) {
        return {
          ok: false,
          error: `Tidak ada grup yang cocok. Grup tersedia: ${allLabels.map((item) => `${item.slug} (${item.name})`).join(", ")}.`,
          unmatched,
        };
      }

      const convId = input.conversationId;
      const now = new Date();
      const nextIds = await db.transaction(async (tx) => {
        const currentRows = await tx
          .select({ labelId: waConversationLabels.labelId })
          .from(waConversationLabels)
          .where(eq(waConversationLabels.conversationId, convId));

        const merged = mergeChatGroupLabelIds(
          currentRows.map((row) => row.labelId),
          matched.map((item) => item.id),
          mode
        );

        await tx
          .delete(waConversationLabels)
          .where(eq(waConversationLabels.conversationId, convId));

        if (merged.length > 0) {
          await tx.insert(waConversationLabels).values(
            merged.map((labelId) => ({
              conversationId: convId,
              labelId,
              createdAt: now,
            }))
          );
        }

        await tx
          .update(waConversations)
          .set({ updatedAt: now })
          .where(eq(waConversations.id, convId));

        return merged;
      });

      const labelById = new Map(allLabels.map((item) => [item.id, item]));
      return {
        ok: true,
        mode,
        assignedGroups: nextIds
          .map((id) => labelById.get(id))
          .filter((item): item is { id: number; name: string; slug: string } =>
            Boolean(item)
          )
          .map((item) => ({ slug: item.slug, name: item.name })),
        unmatched,
      };
    }

    if (input.name === "update_customer_personalization") {
      if (!input.conversationId) {
        return {
          ok: false,
          error:
            "Personalisasi penyewa hanya dapat dijalankan dari sesi percakapan WhatsApp aktif.",
        };
      }

      const [conv] = await db
        .select({
          customerId: waConversations.customerId,
          phone: waConversations.phone,
        })
        .from(waConversations)
        .where(eq(waConversations.id, input.conversationId))
        .limit(1);

      let targetCustomerId = conv?.customerId ?? null;
      if (!targetCustomerId && conv?.phone) {
        const [matched] = await db
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.phone, conv.phone))
          .limit(1);
        targetCustomerId = matched?.id ?? null;
      }

      if (!targetCustomerId) {
        return {
          ok: false,
          error:
            "Penyewa belum terdaftar di CRM. Catat tujuan sewa saat memanggil create_rental_booking.",
        };
      }

      const activePurposes = await db
        .select({
          code: rentalPurposes.code,
          label: rentalPurposes.label,
          isActive: rentalPurposes.isActive,
        })
        .from(rentalPurposes)
        .where(eq(rentalPurposes.isActive, true));

      const rawPurpose =
        typeof input.args.primaryPurposeCode === "string"
          ? input.args.primaryPurposeCode
          : undefined;
      const matchedPurposeCode =
        rawPurpose !== undefined
          ? matchRentalPurposeCode(rawPurpose, activePurposes)
          : undefined;

      const updatedProfile = await updateCustomerPersonalization(
        targetCustomerId,
        {
          primaryPurposeCode:
            matchedPurposeCode !== undefined ? matchedPurposeCode : undefined,
          preferredCommunicationStyle:
            input.args.preferredCommunicationStyle !== undefined
              ? input.args.preferredCommunicationStyle
              : undefined,
          preferredModelHint:
            input.args.preferredModelHint !== undefined
              ? input.args.preferredModelHint
              : undefined,
          personalizationSummary:
            input.args.personalizationSummary !== undefined
              ? input.args.personalizationSummary
              : undefined,
          marketingAngle:
            input.args.marketingAngle !== undefined
              ? input.args.marketingAngle
              : undefined,
        }
      );

      if (matchedPurposeCode) {
        const bookingCodeArg =
          typeof input.args.orderBookingCode === "string" &&
          input.args.orderBookingCode.trim().length > 0
            ? input.args.orderBookingCode.trim().toUpperCase()
            : null;
        const orderPurposeDetail =
          typeof input.args.orderPurposeDetail === "string" &&
          input.args.orderPurposeDetail.trim().length > 0
            ? input.args.orderPurposeDetail.trim().slice(0, 200)
            : undefined;

        const targetOrder = bookingCodeArg
          ? await db.query.orders.findFirst({
              where: and(
                eq(orders.customerId, targetCustomerId),
                eq(orders.bookingCode, bookingCodeArg)
              ),
            })
          : await db.query.orders.findFirst({
              where: eq(orders.customerId, targetCustomerId),
              orderBy: [desc(orders.id)],
            });

        if (targetOrder && (!targetOrder.rentalPurposeCode || bookingCodeArg)) {
          await db
            .update(orders)
            .set({
              rentalPurposeCode: matchedPurposeCode,
              ...(orderPurposeDetail !== undefined
                ? { rentalPurposeDetail: orderPurposeDetail }
                : {}),
              updatedAt: new Date(),
            })
            .where(eq(orders.id, targetOrder.id));
          await syncCustomerPrimaryPurpose(targetCustomerId);
        }
      }

      return {
        ok: true,
        personalization: updatedProfile,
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
