"use client";

import {
  Download,
  ExternalLink,
  FileText,
  ImageIcon,
  Link2,
  Mic,
  Star,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { formatDateTimeId } from "@/lib/format";
import { getChatThreadHref } from "@/lib/route-slugs";
import type { CustomerFullProfileView } from "@/services/customer-profile.service";

type MediaSubTab = "visual" | "audio" | "document" | "links";

function formatSenderName(senderType: string, contactName: string): string {
  if (senderType === "customer") return contactName;
  if (senderType === "ai") return "Gemini AI";
  if (senderType === "system") return "Sistem";
  return "Admin";
}

interface CustomerProfileMediaTabProps {
  mediaItems: CustomerFullProfileView["mediaItems"];
  links: CustomerFullProfileView["links"];
  displayName: string;
  onPreviewImage: (media: { url: string; caption: string }) => void;
}

export function CustomerProfileMediaTab({
  mediaItems,
  links,
  displayName,
  onPreviewImage,
}: CustomerProfileMediaTabProps) {
  const [mediaSubTab, setMediaSubTab] = useState<MediaSubTab>("visual");

  const visualMedia = mediaItems.filter(
    (item) => item.messageType === "image" || item.messageType === "video"
  );
  const audioMedia = mediaItems.filter((item) => item.messageType === "audio");
  const docMedia = mediaItems.filter((item) => item.messageType === "document");

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {(
          [
            { id: "visual", label: `Foto & Video (${visualMedia.length})` },
            { id: "audio", label: `Voice Note (${audioMedia.length})` },
            { id: "document", label: `Dokumen (${docMedia.length})` },
            { id: "links", label: `Tautan (${links.length})` },
          ] as const
        ).map((sub) => (
          <button
            key={sub.id}
            type="button"
            onClick={() => setMediaSubTab(sub.id)}
            className={
              mediaSubTab === sub.id
                ? "shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-zinc-200 px-3 py-1 text-xs font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                : "shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            }
          >
            {sub.label}
          </button>
        ))}
      </div>

      {mediaSubTab === "visual" &&
        (visualMedia.length > 0 ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {visualMedia.map((item) =>
              item.messageType === "image" ? (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onPreviewImage({
                      url: item.mediaUrl,
                      caption: item.body,
                    })
                  }
                  className="group relative aspect-square cursor-pointer overflow-hidden rounded-xl border border-zinc-200 bg-black dark:border-zinc-800"
                >
                  <Image
                    src={item.mediaUrl}
                    alt={item.mediaFileName ?? "Foto"}
                    fill
                    unoptimized
                    className="object-cover transition-transform group-hover:scale-105"
                  />
                </button>
              ) : (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-zinc-200 bg-black dark:border-zinc-800"
                >
                  <video
                    src={item.mediaUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="aspect-square w-full object-cover"
                  />
                </div>
              )
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center py-12 text-xs text-zinc-500">
            <ImageIcon className="mb-1.5 h-5 w-5 opacity-40" />
            <p>Belum ada foto atau video tersimpan.</p>
          </div>
        ))}

      {mediaSubTab === "audio" &&
        (audioMedia.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {audioMedia.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"
              >
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1 font-medium text-zinc-800 dark:text-zinc-200">
                    <Mic className="h-3 w-3" />
                    <span>
                      {formatSenderName(item.senderType, displayName)}
                    </span>
                  </span>
                  <span>{formatDateTimeId(item.createdAt)}</span>
                </div>
                <audio
                  src={item.mediaUrl}
                  controls
                  preload="metadata"
                  className="h-9 w-full"
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="py-12 text-center text-xs text-zinc-500">
            Belum ada voice note.
          </p>
        ))}

      {mediaSubTab === "document" &&
        (docMedia.length > 0 ? (
          <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {docMedia.map((item) => (
              <a
                key={item.id}
                href={item.mediaUrl}
                download={item.mediaFileName ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-4 py-3 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-amber-500" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {item.mediaFileName ?? "Dokumen"}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      {formatDateTimeId(item.createdAt)}
                    </p>
                  </div>
                </div>
                <Download className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              </a>
            ))}
          </div>
        ) : (
          <p className="py-12 text-center text-xs text-zinc-500">
            Belum ada dokumen tersimpan.
          </p>
        ))}

      {mediaSubTab === "links" &&
        (links.length > 0 ? (
          <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {links.map((linkItem, idx) => (
              <a
                key={`${linkItem.messageId}-${idx}`}
                href={linkItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-2 px-4 py-3 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 break-all font-medium text-[#007aff] dark:text-[#0a84ff]">
                    <Link2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{linkItem.url}</span>
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-[10px] text-zinc-500">
                    {formatDateTimeId(linkItem.createdAt)} · {linkItem.context}
                  </p>
                </div>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
              </a>
            ))}
          </div>
        ) : (
          <p className="py-12 text-center text-xs text-zinc-500">
            Belum ada tautan yang dikirim di percakapan ini.
          </p>
        ))}
    </div>
  );
}

interface CustomerProfileStarredTabProps {
  messages: CustomerFullProfileView["starredMessages"];
  conversation: CustomerFullProfileView["conversation"];
  displayName: string;
  busy: boolean;
  onUnstar: (messageId: number) => void;
}

export function CustomerProfileStarredTab({
  messages,
  conversation,
  displayName,
  busy,
  onUnstar,
}: CustomerProfileStarredTabProps) {
  return (
    <div className="p-4">
      {messages.length > 0 ? (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className="rounded-2xl border border-zinc-200 p-3.5 text-xs dark:border-zinc-800"
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  {formatSenderName(msg.senderType, displayName)}
                </span>
                <span>{formatDateTimeId(msg.createdAt)}</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-xs">
                {msg.body.trim() || msg.mediaFileName || `[${msg.messageType}]`}
              </p>
              <div className="mt-2.5 flex items-center justify-end gap-3">
                {conversation && (
                  <Link
                    href={getChatThreadHref(conversation, msg.id)}
                    className="text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                  >
                    Lihat di Chat
                  </Link>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onUnstar(msg.id)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-amber-500 hover:underline"
                >
                  <Star className="h-3 w-3 fill-amber-400" />
                  <span>Lepas Bintang</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="py-12 text-center text-xs text-zinc-500">
          Belum ada pesan berbintang.
        </p>
      )}
    </div>
  );
}
