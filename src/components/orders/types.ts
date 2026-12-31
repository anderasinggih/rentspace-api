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
