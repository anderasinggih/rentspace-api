import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, orders, paymentMethods } from "@/db/schema";
import {
  buildAgreementDocumentNumber,
  parseAgreementClauses,
  type AgreementSummaryView,
} from "@/lib/agreement";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  buildPublicInvoicePath,
  createInvoiceShareToken,
  verifyInvoiceShareToken,
} from "@/lib/invoice-token";
import { generateDynamicQrisDataUrl } from "@/lib/qris";
import { getOrderInvoiceHref, isLegacyNumericId } from "@/lib/route-slugs";
import { getStaticQrisInfo } from "./qris-settings.service";

export interface DynamicQrisOption {
  label: string;
  amount: number;
  dataUrl: string;
  dynamicPayload: string;
  merchantName: string;
}

export interface OrderInvoiceData {
  order: {
    id: number;
    bookingCode: string;
    startAt: string;
    endAt: string;
    subtotalAmount: number;
    discountAmount: number;
    penaltyAmount: number;
    extraFeeAmount: number;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
    status: { code: string; label: string };
    customer: {
      fullNameKtp: string;
      phone: string;
      email: string;
      address: string;
    };
    branch: {
      id: number;
      name: string;
      code: string;
      phone: string;
      address: string | null;
      city: string | null;
    };
    voucherSnapshot: {
      promoCodeSnapshot: string;
      promoNameSnapshot: string;
      discountAmount: number;
    } | null;
    items: Array<{
      id: number;
      unitCode: string;
      modelName: string;
      storageSpec: string;
      color: string;
      imei: string | null;
      serialNumber: string | null;
      quantityHours: number;
      unitPrice: number;
      subtotal: number;
    }>;
    payments: Array<{
      id: number;
      paymentType: string;
      amount: number;
      referenceNumber: string | null;
      paidAt: string;
      methodName: string;
    }>;
  };
  business: {
    name: string;
    address: string;
    phone: string;
    termsConditions: string;
    minDpPercent: number;
  };
  activePaymentMethods: Array<{
    id: number;
    code: string;
    name: string;
    accountInfo: string;
  }>;
  qrisOptions: DynamicQrisOption[];
  qrisError: string | null;
  agreement: AgreementSummaryView | null;
  agreementDocumentNumber: string;
  agreementClauses: string[];
  shareToken: string;
  publicPath: string;
  publicUrl: string | null;
  waInvoiceText: string;
}

export async function getOrderInvoiceData(
  orderId: number,
  requestOrigin?: string | null
): Promise<OrderInvoiceData> {
  const [order, settingRows, activeMethods] = await Promise.all([
    db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: {
        customer: true,
        branch: { with: { location: true } },
        status: true,
        agreement: true,
        promoUsages: true,
        items: {
          with: {
            unit: { with: { unitModel: true } },
          },
        },
        payments: {
          with: { paymentMethod: true },
        },
      },
    }),
    db
      .select()
      .from(appSettings)
      .where(
        inArray(appSettings.settingKey, [
          "business_name",
          "business_address",
          "business_phone",
          "terms_conditions",
          "agreement_clauses",
          "min_dp_percent",
          "public_app_url",
        ])
      ),
    db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.isActive, true))
      .orderBy(asc(paymentMethods.sortOrder)),
  ]);

  if (!order) {
    throw new Error("Transaksi tidak ditemukan.");
  }

  const settingMap = new Map(settingRows.map((row) => [row.settingKey, row.value]));
  const requireBusinessSetting = (key: string, label: string): string => {
    const val = settingMap.get(key)?.trim();
    if (!val) {
      throw new Error(`Pengaturan "${label}" belum dikonfigurasi.`);
    }
    return val;
  };

  const businessName = requireBusinessSetting("business_name", "Nama Usaha");
  const businessAddress = requireBusinessSetting(
    "business_address",
    "Alamat Utama"
  );
  const businessPhone = requireBusinessSetting(
    "business_phone",
    "Nomor WhatsApp Admin"
  );
  const termsConditions = requireBusinessSetting(
    "terms_conditions",
    "Syarat & Ketentuan Sewa"
  );
  const rawAgreementClauses = settingMap.get("agreement_clauses")?.trim() ?? "";
  const agreementClauses = parseAgreementClauses(rawAgreementClauses);
  const minDpPercent = Number.parseInt(
    requireBusinessSetting("min_dp_percent", "Minimal DP (%)"),
    10
  );
  if (!Number.isInteger(minDpPercent) || minDpPercent < 0 || minDpPercent > 100) {
    throw new Error("Pengaturan Minimal DP (%) tidak valid.");
  }

  const remainingAmount = Math.max(0, order.totalAmount - order.paidAmount);
  const qrisOptions: DynamicQrisOption[] = [];
  let qrisError: string | null = null;

  if (remainingAmount > 0 && order.status.code !== "cancel") {
    try {
      const staticQris = await getStaticQrisInfo();
      if (!staticQris) {
        qrisError =
          "QRIS Statis belum diupload di Pengaturan Pembayaran sehingga QRIS Dinamis belum tersedia.";
      } else {
        if (
          order.paidAmount === 0 &&
          minDpPercent > 0 &&
          minDpPercent < 100
        ) {
          const dpAmount = Math.ceil((order.totalAmount * minDpPercent) / 100);
          if (dpAmount > 0 && dpAmount < remainingAmount) {
            const dpGenerated = await generateDynamicQrisDataUrl(
              staticQris.payload,
              dpAmount
            );
            qrisOptions.push({
              label: `DP ${minDpPercent}%`,
              amount: dpAmount,
              dataUrl: dpGenerated.dataUrl,
              dynamicPayload: dpGenerated.dynamicPayload,
              merchantName: dpGenerated.merchantName,
            });
          }
        }

        const fullGenerated = await generateDynamicQrisDataUrl(
          staticQris.payload,
          remainingAmount
        );
        qrisOptions.push({
          label: order.paidAmount > 0 ? "Sisa Tagihan" : "Lunas",
          amount: remainingAmount,
          dataUrl: fullGenerated.dataUrl,
          dynamicPayload: fullGenerated.dynamicPayload,
          merchantName: fullGenerated.merchantName,
        });
      }
    } catch (error) {
      qrisError =
        error instanceof Error
          ? error.message
          : "Gagal membuat QRIS Dinamis untuk transaksi ini.";
    }
  }

  const voucherSnapshot = order.promoUsages[0]
    ? {
        promoCodeSnapshot: order.promoUsages[0].promoCodeSnapshot,
        promoNameSnapshot: order.promoUsages[0].promoNameSnapshot,
        discountAmount: order.promoUsages[0].discountAmount,
      }
    : null;

  const lines: string[] = [
    `*INVOICE ${businessName.toUpperCase()}*`,
    `Kode: *${order.bookingCode}*`,
    `Status: *${order.status.label}*`,
    `Cabang: ${order.branch.name}`,
    "",
    `Penyewa: *${order.customer.fullNameKtp}* (${order.customer.phone})`,
    `Jadwal: ${formatDateTimeId(order.startAt)} s/d ${formatDateTimeId(order.endAt)}`,
    "",
    "*Rincian Unit*",
    ...order.items.map(
      (item) =>
        `• ${item.unit.unitModel.name} (\`${item.unit.unitCode}\`) · ${item.quantityHours} jam — *${formatRupiah(item.subtotal)}*`
    ),
  ];

  if (voucherSnapshot) {
    lines.push(
      `• Voucher *${voucherSnapshot.promoCodeSnapshot}*: -${formatRupiah(voucherSnapshot.discountAmount)}`
    );
  }
  if (order.extraFeeAmount > 0) {
    lines.push(`• Biaya Tambahan: ${formatRupiah(order.extraFeeAmount)}`);
  }
  if (order.penaltyAmount > 0) {
    lines.push(`• Denda Telat: ${formatRupiah(order.penaltyAmount)}`);
  }

  lines.push(
    "",
    `Total: *${formatRupiah(order.totalAmount)}*`,
    `Dibayar: ${formatRupiah(order.paidAmount)}`,
    `Sisa Tagihan: *${formatRupiah(remainingAmount)}*`
  );

  const shareToken = createInvoiceShareToken(order.bookingCode);
  const publicPath = buildPublicInvoicePath(order.bookingCode, shareToken);
  const rawConfiguredUrl = settingMap.get("public_app_url")?.trim() ?? "";
  let configuredBaseUrl = "";
  if (rawConfiguredUrl) {
    try {
      const parsed = new URL(rawConfiguredUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        configuredBaseUrl = parsed.origin;
      }
    } catch {
      configuredBaseUrl = rawConfiguredUrl.replace(/\/+$/, "");
    }
  }
  const dynamicOrigin =
    requestOrigin && /^https?:\/\//i.test(requestOrigin)
      ? requestOrigin.trim().replace(/\/+$/, "")
      : "";
  const resolvedBaseUrl = configuredBaseUrl || dynamicOrigin;
  const publicUrl = resolvedBaseUrl ? `${resolvedBaseUrl}${publicPath}` : null;

  if (remainingAmount > 0 && activeMethods.length > 0) {
    lines.push("", "*Metode Pembayaran:*");
    for (const method of activeMethods) {
      lines.push(`- ${method.name}: ${method.accountInfo}`);
    }
  }

  if (publicUrl) {
    lines.push("", `*Link Invoice:*`, publicUrl);
  }

  return {
    order: {
      id: order.id,
      bookingCode: order.bookingCode,
      startAt: order.startAt.toISOString(),
      endAt: order.endAt.toISOString(),
      subtotalAmount: order.subtotalAmount,
      discountAmount: order.discountAmount,
      penaltyAmount: order.penaltyAmount,
      extraFeeAmount: order.extraFeeAmount,
      totalAmount: order.totalAmount,
      paidAmount: order.paidAmount,
      remainingAmount,
      notes: order.notes,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      status: { code: order.status.code, label: order.status.label },
      customer: {
        fullNameKtp: order.customer.fullNameKtp,
        phone: order.customer.phone,
        email: order.customer.email,
        address: order.customer.address,
      },
      branch: {
        id: order.branch.id,
        name: order.branch.name,
        code: order.branch.code,
        phone: order.branch.phone,
        address: order.branch.location?.address ?? null,
        city: order.branch.location?.city ?? null,
      },
      voucherSnapshot,
      items: order.items.map((item) => ({
        id: item.id,
        unitCode: item.unit.unitCode,
        modelName: item.unit.unitModel.name,
        storageSpec: item.unit.unitModel.storageSpec,
        color: item.unit.color,
        imei: item.unit.imei ?? null,
        serialNumber: item.unit.serialNumber ?? null,
        quantityHours: item.quantityHours,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal,
      })),
      payments: order.payments.map((p) => ({
        id: p.id,
        paymentType: p.paymentType,
        amount: p.amount,
        referenceNumber: p.referenceNumber,
        paidAt: p.paidAt.toISOString(),
        methodName: p.paymentMethod.name,
      })),
    },
    business: {
      name: businessName,
      address: businessAddress,
      phone: businessPhone,
      termsConditions,
      minDpPercent,
    },
    activePaymentMethods: activeMethods.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      accountInfo: m.accountInfo,
    })),
    qrisOptions,
    qrisError,
    agreement: order.agreement
      ? {
          id: order.agreement.id,
          documentNumber: order.agreement.documentNumber,
          signerName: order.agreement.signerName,
          signedAt: order.agreement.signedAt.toISOString(),
          verificationHash: order.agreement.verificationHash,
          waSentAt: order.agreement.waSentAt
            ? order.agreement.waSentAt.toISOString()
            : null,
          waSendError: order.agreement.waSendError ?? null,
          pdfFileName: order.agreement.pdfFileName,
        }
      : null,
    agreementDocumentNumber: buildAgreementDocumentNumber(order.bookingCode),
    agreementClauses,
    shareToken,
    publicPath,
    publicUrl,
    waInvoiceText: lines.join("\n"),
  };
}

export async function getPublicOrderInvoiceByCode(
  bookingCode: string,
  token: string
): Promise<OrderInvoiceData> {
  const normalizedCode = bookingCode.trim().toUpperCase();
  if (!normalizedCode || !verifyInvoiceShareToken(normalizedCode, token)) {
    throw new Error("Tautan invoice tidak valid atau tidak memiliki izin akses.");
  }

  const [matched] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.bookingCode, normalizedCode))
    .limit(1);

  if (!matched) {
    throw new Error("Invoice transaksi tidak ditemukan.");
  }

  return getOrderInvoiceData(matched.id);
}

export async function resolveOrderInvoiceByRouteSegment(
  rawSegment: string
): Promise<{
  orderId: number;
  bookingCode: string;
  redirectTo: string | null;
} | null> {
  const segment = decodeURIComponent(rawSegment).trim();
  if (!segment) {
    return null;
  }

  if (isLegacyNumericId(segment)) {
    const id = Number.parseInt(segment, 10);
    const [matched] = await db
      .select({ id: orders.id, bookingCode: orders.bookingCode })
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);
    if (!matched) {
      return null;
    }
    return {
      orderId: matched.id,
      bookingCode: matched.bookingCode,
      redirectTo: getOrderInvoiceHref(matched.bookingCode),
    };
  }

  const normalizedCode = segment.toUpperCase();
  const [matched] = await db
    .select({ id: orders.id, bookingCode: orders.bookingCode })
    .from(orders)
    .where(eq(orders.bookingCode, normalizedCode))
    .limit(1);

  if (!matched) {
    return null;
  }

  return {
    orderId: matched.id,
    bookingCode: matched.bookingCode,
    redirectTo:
      segment !== matched.bookingCode
        ? getOrderInvoiceHref(matched.bookingCode)
        : null,
  };
}
