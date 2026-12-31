"use client";

import {
  MessageCircle,
  Pin,
  QrCode,
  Search,
  StickyNote,
  Tag,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { Button } from "react-aria-components";
import { CustomerAvatar } from "@/components/shared/customer-avatar";
import type { WaBotStatusView } from "@/services/wa-gateway.service";
import type {
  WaConversationSummaryView,
  WaLabelView,
} from "@/services/whatsapp.service";
import { stripPreviewMarkup } from "./chat-helpers";
import { getLabelDotClass, getLabelToneClass } from "./chat-label-utils";

const FILTER_PILLS = [
  { id: "all", label: "Semua" },
  { id: "personal", label: "Pribadi" },
  { id: "groups", label: "Grup WA" },
  { id: "unread", label: "Belum Dibaca" },
  { id: "pinned", label: "Pin" },
  { id: "ai", label: "AI" },
  { id: "admin", label: "Admin" },
];

interface ChatSidebarProps {
  mobileShowThread: boolean;
  botStatus: WaBotStatusView;
  labels: WaLabelView[];
  conversations: WaConversationSummaryView[];
  selectedId: number | null;
  searchQuery: string;
  activeFilter: string;
  onSearchChange: (value: string) => void;
  onFilterChange: (filterId: string) => void;
  onSelectConversation: (conversationId: number) => void;
  onOpenLabels: () => void;
  onOpenConnection: () => void;
}

export function ChatSidebar({
  mobileShowThread,
  botStatus,
  labels,
  conversations,
  selectedId,
  searchQuery,
  activeFilter,
  onSearchChange,
  onFilterChange,
  onSelectConversation,
  onOpenLabels,
  onOpenConnection,
}: ChatSidebarProps) {
  return (
    <aside
      className={
        mobileShowThread
          ? "hidden h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-r border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-black md:flex md:w-80 lg:w-96"
          : "flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-r border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-black md:w-80 lg:w-96"
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800/80">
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

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            onPress={onOpenLabels}
            aria-label="Kelola grup dan label"
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl bg-zinc-200 px-2.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <Tag className="h-3.5 w-3.5" />
            <span>Grup</span>
          </Button>

          <Button
            type="button"
            onPress={onOpenConnection}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-2.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>QR</span>
          </Button>
        </div>
      </div>

      <div className="space-y-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800/80">
        <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3 py-1.5 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Cari nama, nomor, catatan, grup..."
            className="w-full bg-transparent text-xs focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Hapus pencarian"
              className="cursor-pointer text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_PILLS.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => onFilterChange(pill.id)}
              className={
                activeFilter === pill.id
                  ? "shrink-0 cursor-pointer whitespace-nowrap rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "shrink-0 cursor-pointer whitespace-nowrap rounded-full bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              }
            >
              {pill.label}
            </button>
          ))}

          {labels.map((label) => {
            const filterId = `label:${label.id}`;
            const active = activeFilter === filterId;
            return (
              <button
                key={label.id}
                type="button"
                onClick={() => onFilterChange(filterId)}
                className={
                  active
                    ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${getLabelDotClass(label.colorTone)}`}
                />
                <span>{label.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {botStatus.historySync?.status === "syncing" && (
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-sky-500/10 px-3.5 py-2 text-[11px] font-medium text-sky-700 dark:border-zinc-800 dark:text-sky-300">
          <span>Menyinkronkan riwayat WhatsApp...</span>
          <span className="tabular-nums">
            {botStatus.historySync.progress !== null
              ? `${botStatus.historySync.progress}%`
              : `${botStatus.historySync.totalChatsSynced} chat`}
          </span>
        </div>
      )}

      <div className="rp-safe-chat-list min-h-0 flex-1 divide-y divide-zinc-200/70 overflow-y-auto overscroll-y-contain touch-pan-y dark:divide-zinc-900">
        {conversations.map((conv) => {
          const active = conv.id === selectedId;
          const label = conv.customerName ?? conv.displayName ?? conv.phone;
          const hasUnread = conv.unreadCount > 0 || conv.isMarkedUnread;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => onSelectConversation(conv.id)}
              className={
                active
                  ? "flex w-full cursor-pointer items-start gap-3 bg-zinc-100 px-3.5 py-3 text-left transition-colors dark:bg-[#1c1c1e]"
                  : "flex w-full cursor-pointer items-start gap-3 px-3.5 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
              }
            >
              <CustomerAvatar
                name={label}
                avatarUrl={conv.avatarUrl}
                size="md"
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1">
                    {conv.isPinned && (
                      <Pin className="h-3 w-3 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                    )}
                    <p className="truncate text-xs font-semibold">{label}</p>
                    {conv.adminNotes && (
                      <StickyNote className="h-3 w-3 shrink-0 text-amber-500" />
                    )}
                  </div>
                  <span
                    className={
                      conv.isGroup
                        ? "shrink-0 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                        : conv.mode === "ai_auto"
                          ? "shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
                          : "shrink-0 rounded-md bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                    }
                  >
                    {conv.isGroup
                      ? "Grup"
                      : conv.mode === "ai_auto"
                        ? "AI"
                        : "Admin"}
                  </span>
                </div>

                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {conv.lastMessagePreview
                      ? stripPreviewMarkup(conv.lastMessagePreview)
                      : conv.phone}
                  </p>
                  {conv.unreadCount > 0 ? (
                    <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[#007aff] px-1 text-[10px] font-semibold text-white dark:bg-[#0a84ff]">
                      {conv.unreadCount}
                    </span>
                  ) : hasUnread ? (
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#007aff] dark:bg-[#0a84ff]" />
                  ) : null}
                </div>

                {conv.labels.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {conv.labels.slice(0, 2).map((tag) => (
                      <span
                        key={tag.id}
                        className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${getLabelToneClass(tag.colorTone)}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${getLabelDotClass(tag.colorTone)}`}
                        />
                        <span>{tag.name}</span>
                      </span>
                    ))}
                    {conv.labels.length > 2 && (
                      <span className="text-[9px] text-zinc-500">
                        +{conv.labels.length - 2}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </button>
          );
        })}

        {conversations.length === 0 && (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center text-xs text-zinc-500 dark:text-zinc-400">
            <MessageCircle className="mb-2 h-6 w-6 opacity-40" />
            <p>Tidak ada percakapan yang cocok.</p>
          </div>
        )}
      </div>
    </aside>
  );
}
