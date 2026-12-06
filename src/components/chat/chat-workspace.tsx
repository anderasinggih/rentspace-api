"use client";

import {
  Bot,
  FileText,
  QrCode,
  Search,
  Send,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { WaBotStatusView } from "@/services/wa-gateway.service";
import type {
  WaConversationDetailView,
  WaConversationSummaryView,
} from "@/services/whatsapp.service";
import { WaConnectionSheet } from "./wa-connection-sheet";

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

  async function selectConversation(conversationId: number) {
    setSelectedId(conversationId);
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
            const detailData = (await detailRes.json()) as WaConversationDetailView;
            if ("conversation" in detailData) {
              setDetail(detailData);
            }
          }
        }
      } catch {
        return;
      }
    }, 5000);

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
            ? "Mode AI Otomatis diaktifkan kembali untuk percakapan ini."
            : "Percakapan diambil alih oleh Admin (AI dijeda).",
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
          text: payload.error ?? "Gagal mengirim invoice ke WhatsApp.",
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
          ? "Invoice teks dan gambar QRIS Dinamis berhasil dikirim ke WhatsApp pelanggan."
          : "Invoice teks berhasil dikirim ke WhatsApp pelanggan.",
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

  return (
    <div className="space-y-4">
      {notice && (
        <p
          className={
            notice.type === "error"
              ? "rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              : "rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {notice.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex items-center gap-2.5 text-xs">
          {botStatus.status === "open" ? (
            <Wifi className="h-4 w-4 text-emerald-500" />
          ) : (
            <WifiOff className="h-4 w-4 text-amber-500" />
          )}
          <span className="font-medium">
            {botStatus.status === "open"
              ? `WhatsApp Terhubung (${botStatus.phone ?? "Aktif"})`
              : botStatus.status === "connecting"
                ? "Menunggu Scan QR WhatsApp Bot"
                : "WhatsApp Bot Belum Terhubung"}
          </span>
        </div>

        <Button
          type="button"
          onPress={() => setConnectionSheetOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
        >
          <QrCode className="h-3.5 w-3.5" />
          <span>Koneksi & QR Bot</span>
        </Button>
      </div>

      <div className="grid min-h-[540px] grid-cols-1 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e] lg:grid-cols-12">
        <aside className="flex flex-col border-b border-zinc-200 dark:border-zinc-800 lg:col-span-4 lg:border-r lg:border-b-0">
          <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
            <div className="flex items-center gap-2 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 dark:border-zinc-700 dark:bg-black">
              <Search className="h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari nama atau nomor 08..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[480px] flex-1 divide-y divide-zinc-200 overflow-y-auto dark:divide-zinc-800">
            {filteredConversations.map((conv) => {
              const active = conv.id === selectedId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    void selectConversation(conv.id);
                  }}
                  className={
                    active
                      ? "w-full cursor-pointer bg-zinc-100 px-4 py-3.5 text-left dark:bg-zinc-800/80"
                      : "w-full cursor-pointer px-4 py-3.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold">
                      {conv.customerName ?? conv.displayName ?? conv.phone}
                    </p>
                    <span className="shrink-0 text-[10px] text-zinc-500">
                      {conv.mode === "ai_auto" ? "AI" : "Admin"}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {conv.phone}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="truncate text-[11px] text-zinc-600 dark:text-zinc-300">
                      {conv.lastMessagePreview ?? "Belum ada pesan"}
                    </p>
                    {conv.unreadCount > 0 && (
                      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#007aff] px-1.5 text-[10px] font-semibold text-white dark:bg-[#0a84ff]">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            {filteredConversations.length === 0 && (
              <p className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Belum ada percakapan WhatsApp masuk.
              </p>
            )}
          </div>
        </aside>

        <section className="flex flex-col lg:col-span-8">
          {detail ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
                <div>
                  <p className="text-sm font-semibold">
                    {detail.conversation.customerName ??
                      detail.conversation.displayName ??
                      detail.conversation.phone}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {detail.conversation.phone}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {detail.customerOrders.length > 0 && (
                    <Button
                      type="button"
                      onPress={() => {
                        setSelectedOrderId(String(detail.customerOrders[0].id));
                        setInvoiceSheetOpen(true);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Kirim Invoice & QRIS</span>
                    </Button>
                  )}

                  {detail.conversation.mode === "ai_auto" ? (
                    <Button
                      type="button"
                      isDisabled={togglingMode}
                      onPress={() => {
                        void handleToggleMode("human_takeover");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Ambil Alih Admin</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      isDisabled={togglingMode}
                      onPress={() => {
                        void handleToggleMode("ai_auto");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>Aktifkan AI Auto</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="max-h-[420px] flex-1 space-y-3 overflow-y-auto bg-[#f5f5f7] p-5 dark:bg-black">
                {detail.messages.map((msg) => {
                  const isOutbound = msg.direction === "outbound";
                  return (
                    <div
                      key={msg.id}
                      className={
                        isOutbound
                          ? "ml-auto max-w-lg rounded-2xl bg-[#007aff] px-4 py-2.5 text-xs text-white dark:bg-[#0a84ff]"
                          : "mr-auto max-w-lg rounded-2xl border border-zinc-200 bg-white px-4 py-2.5 text-xs text-zinc-900 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100"
                      }
                    >
                      {isOutbound && SENDER_BADGE[msg.senderType] && (
                        <p className="mb-1 text-[10px] font-semibold opacity-80">
                          {SENDER_BADGE[msg.senderType]}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {msg.body}
                      </p>
                      <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] opacity-75">
                        <span>{formatDateTimeId(msg.createdAt)}</span>
                        {isOutbound && msg.deliveryStatus === "failed" && (
                          <span className="font-semibold text-red-200">
                            Gagal kirim
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="flex gap-2 border-t border-zinc-200 p-3.5 dark:border-zinc-800"
              >
                <input
                  type="text"
                  required
                  value={draftText}
                  onChange={(event) => setDraftText(event.target.value)}
                  placeholder="Tulis balasan manual (otomatis mengaktifkan mode Ambil Alih Admin)..."
                  className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
                />
                <Button
                  type="submit"
                  isDisabled={sending}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2.5 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sending ? "Mengirim..." : "Kirim"}</span>
                </Button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                Pilih percakapan WhatsApp di sebelah kiri
              </p>
              <p className="mt-1 max-w-sm">
                Pesan masuk dari pelanggan melalui service wa-bot otomatis muncul di sini lengkap dengan balasan Gemini AI.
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
        title="Kirim Invoice & QRIS Dinamis via WhatsApp"
        subtitle="Pilih transaksi pelanggan untuk mengirim ringkasan tagihan beserta QRIS Dinamis sesuai sisa bayar."
      >
        <form onSubmit={handleSendInvoice} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Pilih Transaksi
            </label>
            <select
              required
              value={selectedOrderId}
              onChange={(event) => setSelectedOrderId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {(detail?.customerOrders ?? []).map((order) => (
                <option key={order.id} value={order.id}>
                  {order.bookingCode} · {order.statusLabel} · Total{" "}
                  {formatRupiah(order.totalAmount)} (Sisa{" "}
                  {formatRupiah(Math.max(0, order.totalAmount - order.paidAmount))}
                  )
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
              {sendingInvoice ? "Mengirim..." : "Kirim ke WhatsApp"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
