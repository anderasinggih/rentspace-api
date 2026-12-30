import type { PaymentProofForensicsInput } from "@/lib/payment-fraud-scorer";

export interface WaLabelView {
  id: number;
  name: string;
  slug: string;
  colorTone: string;
}

export interface WaMessageReplyView {
  id: number;
  senderType: "customer" | "ai" | "admin" | "system";
  body: string;
}

export interface WaConversationSummaryView {
  id: number;
  waJid: string;
  isGroup: boolean;
  phone: string;
  displayName: string | null;
  avatarUrl: string | null;
  customerId: number | null;
  customerName: string | null;
  branchId: number | null;
  branchName: string | null;
  mode: "ai_auto" | "human_takeover";
  humanTakeoverUntil: string | null;
  isPinned: boolean;
  isMarkedUnread: boolean;
  adminNotes: string | null;
  aiMemoryNotes: string | null;
  aiMemoryUpdatedAt: string | null;
  labels: WaLabelView[];
  lastMessageAt: string;
  unreadCount: number;
  lastMessagePreview: string | null;
}

export interface WaMessageView {
  id: number;
  conversationId: number;
  externalId: string | null;
  replyToMessageId: number | null;
  replyTo: WaMessageReplyView | null;
  direction: "inbound" | "outbound";
  senderType: "customer" | "ai" | "admin" | "system";
  messageType: "text" | "image" | "video" | "audio" | "document";
  body: string;
  mediaUrl: string | null;
  mediaMimeType: string | null;
  mediaFileName: string | null;
  isStarred: boolean;
  deliveryStatus: "queued" | "sent" | "delivered" | "failed";
  errorMessage: string | null;
  createdAt: string;
}

export interface WaConversationDetailView {
  conversation: WaConversationSummaryView;
  messages: WaMessageView[];
  customerProfile: {
    id: number;
    fullNameKtp: string;
    phone: string;
    email: string;
    address: string;
    status: string;
  } | null;
  customerOrders: Array<{
    id: number;
    bookingCode: string;
    statusLabel: string;
    totalAmount: number;
    paidAmount: number;
  }>;
}

export interface InboundWebhookMedia {
  type: "image" | "video" | "audio" | "document";
  mimeType?: string | null;
  fileName?: string | null;
  base64: string;
}

export interface InboundWebhookBatchItem {
  body: string;
  externalId?: string | null;
  quotedExternalId?: string | null;
  media?: InboundWebhookMedia | null;
  ocrText?: string | null;
  ocrConfidence?: number | null;
  forensics?: PaymentProofForensicsInput | null;
}

export interface WaHistoryChatInput {
  waJid: string;
  phone?: string | null;
  displayName?: string | null;
  unreadCount?: number;
  lastMessageAtMs?: number | null;
}

export interface WaHistoryMessageInput {
  waJid: string;
  senderPn?: string | null;
  externalId?: string | null;
  fromMe: boolean;
  timestampMs: number;
  messageType: "text" | "image" | "video" | "audio" | "document";
  body: string;
  quotedExternalId?: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  pushName?: string | null;
}
