import type { ChatFontSize } from "@/services/admin-preference.service";
import type { WaMessageView } from "@/services/whatsapp.service";

export const CHAT_FONT_SIZE_OPTIONS: Array<{
  id: ChatFontSize;
  label: string;
  bubbleClass: string;
  inputClass: string;
}> = [
  {
    id: "xs",
    label: "Kecil",
    bubbleClass: "text-[11px] leading-relaxed",
    inputClass: "text-xs",
  },
  {
    id: "sm",
    label: "Standar",
    bubbleClass: "text-[13px] leading-relaxed",
    inputClass: "text-xs sm:text-sm",
  },
  {
    id: "md",
    label: "Besar",
    bubbleClass: "text-[15px] leading-relaxed",
    inputClass: "text-sm sm:text-base",
  },
  {
    id: "lg",
    label: "Ekstra",
    bubbleClass: "text-[17px] leading-relaxed",
    inputClass: "text-base",
  },
];

export const SENDER_BADGE: Record<string, string> = {
  ai: "AI",
  admin: "Admin",
  system: "Sistem",
};

export function formatChatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function stripPreviewMarkup(text: string): string {
  return text.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();
}

export function getSenderDisplayName(
  senderType: WaMessageView["senderType"],
  customerName: string
): string {
  if (senderType === "customer") {
    return customerName;
  }
  return SENDER_BADGE[senderType] ?? "Admin";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDurationSeconds(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function pickAudioRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }
  const candidates = [
    "audio/ogg;codecs=opus",
    "audio/mp4",
    "audio/webm;codecs=opus",
    "audio/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}
