"use client";

import {
  ArrowLeft,
  Bot,
  Brain,
  CheckCircle2,
  FileText,
  MailWarning,
  MoreVertical,
  Pin,
  PinOff,
  Star,
  StickyNote,
  Tag,
  UserCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Separator,
} from "react-aria-components";
import { CustomerAvatar } from "@/components/shared/customer-avatar";
import { getChatProfileHref } from "@/lib/route-slugs";
import type { WaConversationDetailView } from "@/services/whatsapp.service";

interface ChatThreadHeaderProps {
  detail: WaConversationDetailView;
  activeName: string;
  togglingMode: boolean;
  showStarredOnly: boolean;
  starredCount: number;
  onBackToList: () => void;
  onAvatarClick: () => void;
  onToggleMode: (nextMode: "ai_auto" | "human_takeover") => void;
  onMenuAction: (action: string) => void;
  onClearStarredFilter: () => void;
}

export function ChatThreadHeader({
  detail,
  activeName,
  togglingMode,
  showStarredOnly,
  starredCount,
  onBackToList,
  onAvatarClick,
  onToggleMode,
  onMenuAction,
  onClearStarredFilter,
}: ChatThreadHeaderProps) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-white px-2.5 py-2 dark:border-zinc-800/80 dark:bg-black sm:px-5 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            onPress={onBackToList}
            aria-label="Kembali ke daftar chat"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-900 md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onAvatarClick}
              aria-label={`Lihat foto profil ${activeName}`}
              className="shrink-0 cursor-pointer rounded-full transition-opacity hover:opacity-85"
            >
              <CustomerAvatar
                name={activeName}
                avatarUrl={detail.conversation.avatarUrl}
                size="sm"
              />
            </button>
            <Link
              href={getChatProfileHref(detail.conversation)}
              className="min-w-0 rounded-xl px-1 py-0.5 text-left transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-semibold">{activeName}</p>
                {detail.conversation.isGroup && (
                  <span className="shrink-0 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                    Grup
                  </span>
                )}
                {detail.conversation.isPinned && (
                  <Pin className="h-3 w-3 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                )}
              </div>
              <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {detail.conversation.isGroup
                  ? "Grup WhatsApp · Mode Manual"
                  : detail.conversation.phone}
              </p>
            </Link>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!detail.conversation.isGroup &&
            (detail.conversation.mode === "ai_auto" ? (
              <Button
                type="button"
                isDisabled={togglingMode}
                onPress={() => onToggleMode("human_takeover")}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl bg-zinc-900 px-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ambil Alih</span>
              </Button>
            ) : (
              <Button
                type="button"
                isDisabled={togglingMode}
                onPress={() => onToggleMode("ai_auto")}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-2.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
              >
                <Bot className="h-3.5 w-3.5" />
                <span>AI Auto</span>
              </Button>
            ))}

          <MenuTrigger>
            <Button
              aria-label="Menu opsi percakapan"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-zinc-200 text-zinc-900 transition-colors hover:bg-zinc-300 focus:outline-none dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
            <Popover
              placement="bottom end"
              offset={8}
              className="z-50 w-56 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl outline-none dark:border-zinc-800 dark:bg-[#1c1c1e]"
            >
              <Menu
                onAction={(key) => onMenuAction(String(key))}
                className="outline-none"
              >
                <MenuItem
                  id="pin"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                >
                  {detail.conversation.isPinned ? (
                    <PinOff className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Pin className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {detail.conversation.isPinned
                      ? "Lepas Pin Chat"
                      : "Pin Chat ke Atas"}
                  </span>
                </MenuItem>

                <MenuItem
                  id="labels"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                >
                  <Tag className="h-3.5 w-3.5 shrink-0" />
                  <span>Grup & Label Pelanggan</span>
                </MenuItem>

                <MenuItem
                  id="notes"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                >
                  <UserRound className="h-3.5 w-3.5 shrink-0" />
                  <span>Profil, Media & CRM</span>
                </MenuItem>

                {!detail.conversation.isGroup && (
                  <MenuItem
                    id="memory"
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                  >
                    <Brain className="h-3.5 w-3.5 shrink-0" />
                    <span>Memori Konteks AI</span>
                  </MenuItem>
                )}

                <MenuItem
                  id="starred"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                >
                  <Star className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {showStarredOnly
                      ? "Tampilkan Semua Pesan"
                      : `Pesan Berbintang (${starredCount})`}
                  </span>
                </MenuItem>

                <Separator className="my-1 h-px bg-zinc-200 dark:bg-zinc-800" />

                {detail.customerOrders.length > 0 && (
                  <MenuItem
                    id="invoice"
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>Kirim Invoice & QRIS</span>
                  </MenuItem>
                )}

                <MenuItem
                  id="validate"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-emerald-700 outline-none data-[focused]:bg-emerald-50 dark:text-emerald-400 dark:data-[focused]:bg-emerald-950/50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Validasi Bayar (/validate)</span>
                </MenuItem>

                <MenuItem
                  id="unread"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                >
                  <MailWarning className="h-3.5 w-3.5 shrink-0" />
                  <span>Tandai Belum Dibaca</span>
                </MenuItem>
              </Menu>
            </Popover>
          </MenuTrigger>
        </div>
      </div>

      {detail.conversation.adminNotes && (
        <Link
          href={getChatProfileHref(detail.conversation)}
          className="flex w-full items-center gap-2 border-b border-zinc-200 bg-amber-500/8 px-3.5 py-1.5 text-left text-[11px] text-amber-800 transition-colors hover:bg-amber-500/12 dark:border-zinc-800/80 dark:bg-[#1c1c1e] dark:text-amber-300 sm:px-5"
        >
          <StickyNote className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{detail.conversation.adminNotes}</span>
        </Link>
      )}

      {showStarredOnly && (
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-100 px-3.5 py-1.5 text-[11px] dark:border-zinc-800/80 dark:bg-[#1c1c1e] sm:px-5">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            <span>Pesan berbintang ({starredCount})</span>
          </span>
          <button
            type="button"
            onClick={onClearStarredFilter}
            className="cursor-pointer font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
          >
            Tampilkan semua
          </button>
        </div>
      )}
    </>
  );
}
