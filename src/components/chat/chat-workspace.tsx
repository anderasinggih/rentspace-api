"use client";

import {
  ArrowLeft,
  Bot,
  FileText,
  ImageIcon,
  MessageCircle,
  QrCode,
  Search,
  Send,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { WaBotStatusView } from "@/services/wa-gateway.service";
import type {
  WaConversationDetailView,
  WaConversationSummaryView,
} from "@/services/whatsapp.service";
import { WaConnectionSheet } from "./wa-connection-sheet";
import { WaFormattedText } from "./wa-formatted-text";

interface ChatWorkspaceProps {
  initialBotStatus: WaBotStatusView;
  initialConversations: WaConversationSummaryView[];
  initialDetail: WaConversationDetailView | null;
}

const SENDER_BADGE: Record<string, string> = {
  ai: "Gemini AI",
  admin: "Admin",
  system: "Sistem",
};

function stripPreviewMarkup(text: string): string {
  return text.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();
}

function getInitial(label: string): string {
  const char = label.trim().charAt(0).toUpperCase();
  return char || "W";
}

export function ChatWorkspace({
  initialBotStatus,
  initialConversations,
  initialDetail,
}: ChatWorkspaceProps) {
  const [botStatus, setBotStatus] = useState(initialBotStatus);
  const [conversations, setConversations] = useState(initialConversations);
  const [selectedId, setSelectedId] = useState<number | null>(
    initialDetail?.conversation.id ?? initialConversations[0]?.id ?? null
  );
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [detail, setDetail] = useState<WaConversationDetailView | null>(
    initialDetail
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);
  const [togglingMode, setTogglingMode] = useState(false);
  const [connectionSheetOpen, setConnectionSheetOpen] = useState(false);
  const [invoiceSheetOpen, setInvoiceSheetOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const [notice, setNotice] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const lastMsgCount = detail?.messages.length ?? 0;

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedId, lastMsgCount]);

  async function selectConversation(conversationId: number) {
    setSelectedId(conversationId);
    setMobileShowThread(true);
    const response = await fetch(
      `/api/whatsapp/conversations/${conversationId}`,
      { cache: "no-store" }
    );
    const payload = (await response.json()) as
      | WaConversationDetailView
      | { error?: string };
    if ("conversation" in payload) {
      setDetail(payload);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId ? { ...c, unreadCount: 0 } : c
        )
      );
      if (payload.customerOrders[0]) {
        setSelectedOrderId(String(payload.customerOrders[0].id));
      } else {
        setSelectedOrderId("");
      }
    }
  }

  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      try {
        const listRes = await fetch("/api/whatsapp/conversations", {
          cache: "no-store",
        });
        if (listRes.ok) {
          const listData = (await listRes.json()) as {
            conversations?: WaConversationSummaryView[];
          };
          if (listData.conversations) {
            setConversations(listData.conversations);
          }
        }
        if (selectedId) {
          const detailRes = await fetch(
            `/api/whatsapp/conversations/${selectedId}`,
            { cache: "no-store" }
          );
          if (detailRes.ok) {
            const detailData =
              (await detailRes.json()) as WaConversationDetailView;
            if ("conversation" in detailData) {
              setDetail(detailData);
            }
          }
        }
      } catch {
        return;
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [selectedId]);

  async function handleToggleMode(nextMode: "ai_auto" | "human_takeover") {
    if (!detail) {
      return;
    }
    setTogglingMode(true);
    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${detail.conversation.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: nextMode }),
        }
      );
      const payload = (await response.json()) as {
        error?: string;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!response.ok || !payload.detail) {
        setNotice({
          type: "error",
          text: payload.error ?? "Gagal mengubah mode chat.",
        });
        return;
      }
      setDetail(payload.detail);
      if (payload.conversations) {
        setConversations(payload.conversations);
      }
      setNotice({
        type: "ok",
        text:
          nextMode === "ai_auto"
            ? "AI Auto aktif untuk chat ini."
            : "Chat diambil alih Admin.",
      });
    } finally {
      setTogglingMode(false);
    }
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !draftText.trim()) {
      return;
    }

    setSending(true);
    setNotice(null);
    try {
      const response = await fetch("/api/whatsapp/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "text",
          conversationId: detail.conversation.id,
          text: draftText.trim(),
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!response.ok || !payload.detail) {
        setNotice({
          type: "error",
          text: payload.error ?? "Gagal mengirim pesan WhatsApp.",
        });
        return;
      }
      setDraftText("");
      setDetail(payload.detail);
      if (payload.conversations) {
        setConversations(payload.conversations);
      }
    } finally {
      setSending(false);
    }
  }

  async function handleSendInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !selectedOrderId) {
      return;
    }

    setSendingInvoice(true);
    setNotice(null);
    try {
      const response = await fetch("/api/whatsapp/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "invoice",
          conversationId: detail.conversation.id,
          orderId: Number(selectedOrderId),
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        sentQris?: boolean;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!response.ok || !payload.detail) {
        setNotice({
          type: "error",
          text: payload.error ?? "Gagal mengirim invoice.",
        });
        return;
      }
      setDetail(payload.detail);
      if (payload.conversations) {
        setConversations(payload.conversations);
      }
      setInvoiceSheetOpen(false);
      setNotice({
        type: "ok",
        text: payload.sentQris
          ? "Invoice + QRIS Dinamis terkirim."
          : "Invoice teks terkirim.",
      });
    } finally {
      setSendingInvoice(false);
    }
  }

  const filteredConversations = conversations.filter((conv) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return (
      conv.phone.toLowerCase().includes(q) ||
      (conv.displayName ?? "").toLowerCase().includes(q) ||
      (conv.customerName ?? "").toLowerCase().includes(q)
    );
  });

  const activeName = detail
    ? (detail.conversation.customerName ??
      detail.conversation.displayName ??
      detail.conversation.phone)
    : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {notice && (
        <div
          className={
            notice.type === "error"
              ? "flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/70 dark:text-red-300"
              : "flex items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
          }
        >
          <span className="truncate">{notice.text}</span>
          <Button
            type="button"
            onPress={() => setNotice(null)}
            aria-label="Tutup notifikasi"
            className="shrink-0 cursor-pointer p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={
            mobileShowThread
              ? "hidden h-full w-full shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] md:flex md:w-80 lg:w-96"
              : "flex h-full w-full shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] md:w-80 lg:w-96"
          }
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-3 dark:border-zinc-800">
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight">Live Chat</p>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {botStatus.status === "open" ? (
                  <Wifi className="h-3 w-3 shrink-0 text-emerald-500" />
                ) : (
                  <WifiOff className="h-3 w-3 shrink-0 text-amber-500" />
                )}
                <span className="truncate">
                  {botStatus.status === "open"
                    ? (botStatus.phone ?? "WA Online")
                    : botStatus.status === "connecting"
                      ? "Scan QR"
                      : "Bot Offline"}
                </span>
              </div>
            </div>

            <Button
              type="button"
              onPress={() => setConnectionSheetOpen(true)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>QR Bot</span>
            </Button>
          </div>

          <div className="border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3 py-1.5 dark:border-zinc-800 dark:bg-black">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari pelanggan atau nomor..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 divide-y divide-zinc-200/80 overflow-y-auto dark:divide-zinc-800/80">
            {filteredConversations.map((conv) => {
              const active = conv.id === selectedId;
              const label = conv.customerName ?? conv.displayName ?? conv.phone;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    void selectConversation(conv.id);
                  }}
                  className={
                    active
                      ? "flex w-full cursor-pointer items-center gap-3 bg-zinc-100 px-3.5 py-3 text-left transition-colors dark:bg-zinc-800/80"
                      : "flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/70"
                  }
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    {getInitial(label)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold">{label}</p>
                      <span
                        className={
                          conv.mode === "ai_auto"
                            ? "shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
                            : "shrink-0 rounded-md bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                        }
                      >
                        {conv.mode === "ai_auto" ? "AI" : "Admin"}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {conv.lastMessagePreview
                          ? stripPreviewMarkup(conv.lastMessagePreview)
                          : conv.phone}
                      </p>
                      {conv.unreadCount > 0 && (
                        <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[#007aff] px-1 text-[10px] font-semibold text-white dark:bg-[#0a84ff]">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}

            {filteredConversations.length === 0 && (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center text-xs text-zinc-500 dark:text-zinc-400">
                <MessageCircle className="mb-2 h-6 w-6 opacity-40" />
                <p>Belum ada percakapan masuk.</p>
              </div>
            )}
          </div>
        </aside>

        <section
          className={
            mobileShowThread
              ? "flex h-full min-w-0 flex-1 flex-col bg-[#f5f5f7] dark:bg-[#09090b]"
              : "hidden h-full min-w-0 flex-1 flex-col bg-[#f5f5f7] dark:bg-[#09090b] md:flex"
          }
        >
          {detail ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-[#141416] sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Button
                    type="button"
                    onPress={() => setMobileShowThread(false)}
                    aria-label="Kembali ke daftar chat"
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 md:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    {getInitial(activeName)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {activeName}
                    </p>
                    <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {detail.conversation.phone}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {detail.customerOrders.length > 0 && (
                    <Button
                      type="button"
                      onPress={() => {
                        setSelectedOrderId(String(detail.customerOrders[0].id));
                        setInvoiceSheetOpen(true);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Invoice</span>
                    </Button>
                  )}

                  {detail.conversation.mode === "ai_auto" ? (
                    <Button
                      type="button"
                      isDisabled={togglingMode}
                      onPress={() => {
                        void handleToggleMode("human_takeover");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Ambil Alih</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      isDisabled={togglingMode}
                      onPress={() => {
                        void handleToggleMode("ai_auto");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-2.5 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>AI Auto</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6 sm:py-4">
                <div className="mx-auto flex max-w-4xl flex-col gap-2">
                  {detail.messages.map((msg) => {
                    const isOutbound = msg.direction === "outbound";
                    return (
                      <div
                        key={msg.id}
                        className={
                          isOutbound
                            ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#007aff] px-3.5 py-2.5 text-[13px] text-white shadow-xs dark:bg-[#0a84ff] sm:max-w-lg"
                            : "mr-auto max-w-[85%] rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-3.5 py-2.5 text-[13px] text-zinc-900 shadow-xs dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100 sm:max-w-lg"
                        }
                      >
                        {isOutbound && SENDER_BADGE[msg.senderType] && (
                          <p className="mb-1 text-[10px] font-semibold opacity-80">
                            {SENDER_BADGE[msg.senderType]}
                          </p>
                        )}
                        {msg.messageType === "image" && (
                          <div className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-black/15 px-2 py-0.5 text-[10px] font-medium">
                            <ImageIcon className="h-3 w-3" />
                            <span>Gambar QRIS / Media</span>
                          </div>
                        )}
                        <WaFormattedText
                          text={msg.body}
                          isOutbound={isOutbound}
                        />
                        <div className="mt-1 flex items-center justify-end gap-2 text-[10px] opacity-75">
                          <span>{formatDateTimeId(msg.createdAt)}</span>
                          {isOutbound && msg.deliveryStatus === "failed" && (
                            <span className="font-semibold text-red-200">
                              Gagal
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>
              </div>

              <form
                onSubmit={handleSendMessage}
                className="border-t border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-[#141416] sm:px-5 sm:py-3"
              >
                <div className="mx-auto flex max-w-4xl items-center gap-2">
                  <input
                    type="text"
                    required
                    value={draftText}
                    onChange={(event) => setDraftText(event.target.value)}
                    placeholder="Tulis pesan atau /validate..."
                    className="flex-1 rounded-full border border-zinc-300 bg-[#f5f5f7] px-4 py-2 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black sm:text-sm"
                  />
                  <Button
                    type="submit"
                    isDisabled={sending}
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#007aff] px-4 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {sending ? "..." : "Kirim"}
                    </span>
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              <MessageCircle className="mb-2 h-8 w-8 opacity-30" />
              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                Pilih percakapan di panel kiri
              </p>
            </div>
          )}
        </section>
      </div>

      <WaConnectionSheet
        isOpen={connectionSheetOpen}
        onOpenChange={setConnectionSheetOpen}
        botStatus={botStatus}
        onBotStatusChange={setBotStatus}
        onNotify={(type, text) => setNotice({ type, text })}
      />

      <FormSheet
        isOpen={invoiceSheetOpen}
        onOpenChange={setInvoiceSheetOpen}
        title="Kirim Invoice & QRIS"
        subtitle="Pilih order untuk mengirim ringkasan tagihan + gambar QRIS Dinamis."
      >
        <form onSubmit={handleSendInvoice} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Transaksi
            </label>
            <select
              required
              value={selectedOrderId}
              onChange={(event) => setSelectedOrderId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {(detail?.customerOrders ?? []).map((order) => (
                <option key={order.id} value={order.id}>
                  {order.bookingCode} · {order.statusLabel} · Sisa{" "}
                  {formatRupiah(Math.max(0, order.totalAmount - order.paidAmount))}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setInvoiceSheetOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={sendingInvoice || !selectedOrderId}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {sendingInvoice ? "Mengirim..." : "Kirim"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
