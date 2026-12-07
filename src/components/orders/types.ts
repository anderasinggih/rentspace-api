import type { CrmStatusTone } from "@/lib/crm-level";

export interface OrderStatusDto {
  id: number;
  code: string;
  label: string;
  sortOrder: number;
  isFinal: boolean;
  blocksSchedule: boolean;
}

export interface PaymentMethodDto {
  id: number;
  code: string;
  name: string;
  accountInfo: string;
  isActive: boolean;
  sortOrder: number;
}

export interface OrderItemDto {
  id: number;
  orderId: number;
  unitId: number;
  pricingTierId: number | null;
  unitPrice: number;
  quantityHours: number;
  subtotal: number;
  unit: {
    id: number;
    unitCode: string;
    color: string;
    unitModel: {
      id: number;
      brand: string;
      name: string;
      storageSpec: string;
    };
  };
}

export interface OrderHistoryDto {
  id: number;
  actorType: "admin" | "ai" | "system";
  actorName: string;
  action: string;
  diffJson: string;
  createdAt: string | Date;
}

export interface OrderPaymentDto {
  id: number;
  paymentType: "dp" | "settlement" | "penalty" | "refund";
  amount: number;
  referenceNumber: string | null;
  notes: string | null;
  paidAt: string | Date;
  paymentMethod: { id: number; name: string };
}

export interface PromoUsageDto {
  id: number;
  promoCodeSnapshot: string;
  promoNameSnapshot: string;
  discountTypeSnapshot: "percent" | "fixed";
  discountValueSnapshot: number;
  discountAmount: number;
}

export interface OrderRowDto {
  id: number;
  bookingCode: string;
  customerId: number;
  branchId: number;
  statusId: number;
  promoId: number | null;
  source: "whatsapp" | "admin";
  startAt: string | Date;
  endAt: string | Date;
  subtotalAmount: number;
  discountAmount: number;
  penaltyAmount: number;
  extraFeeAmount: number;
  totalAmount: number;
  paidAmount: number;
  notes: string | null;
  rentalPurposeCode: string | null;
  rentalPurposeDetail: string | null;
  handedOverAt: string | Date | null;
  returnedAt: string | Date | null;
  customer: {
    id: number;
    fullNameKtp: string;
    phone: string;
    email: string;
    address: string;
  };
  branch: { id: number; code: string; name: string };
  status: OrderStatusDto;
  rentalPurpose?: {
    code: string;
    label: string;
    colorTone: CrmStatusTone | string;
  } | null;
  agreement?: {
    id: number;
    documentNumber: string;
    signerName: string;
    signedAt: string | Date;
    waSentAt: string | Date | null;
    pdfFileName: string;
  } | null;
  promo: { id: number; code: string; name: string } | null;
  promoUsages: PromoUsageDto[];
  items: OrderItemDto[];
  payments: OrderPaymentDto[];
  histories: OrderHistoryDto[];
}

export const ORDER_STATUS_TONE: Record<string, string> = {
  pending:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  paid: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  rent: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  completed:
    "border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300",
  cancel: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
};
