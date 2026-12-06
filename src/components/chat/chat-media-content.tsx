"use client";

import {
  Download,
  FileText,
  ImageIcon,
  Mic,
  Video,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { WaMessageView } from "@/services/whatsapp.service";

interface ChatMediaContentProps {
  msg: WaMessageView;
  isOutbound: boolean;
  onPreviewImage: (media: { url: string; caption: string }) => void;
}

export function ChatMediaContent({
  msg,
  isOutbound,
  onPreviewImage,
}: ChatMediaContentProps) {
  if (msg.messageType === "text") {
    return null;
  }

  const hasStoredMedia = Boolean(
    msg.mediaUrl && msg.mediaUrl.startsWith("/api/whatsapp/media/")
  );

  if (msg.messageType === "image") {
    if (hasStoredMedia && msg.mediaUrl) {
      return (
        <button
          type="button"
          onClick={() =>
            onPreviewImage({
              url: msg.mediaUrl!,
              caption: msg.body,
            })
          }
          className="mb-1.5 block cursor-pointer overflow-hidden rounded-xl bg-black/15"
        >
          <Image
            src={msg.mediaUrl}
            alt={msg.mediaFileName ?? "Foto WhatsApp"}
            width={640}
            height={640}
            unoptimized
            className="max-h-72 w-auto max-w-full object-contain"
          />
        </button>
      );
    }

    return (
      <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg bg-black/15 px-2.5 py-1 text-[11px] font-medium">
        <ImageIcon className="h-3.5 w-3.5 shrink-0" />
        {msg.mediaUrl ? (
          <Link href={msg.mediaUrl} className="underline">
            Lihat Gambar / Invoice
          </Link>
        ) : (
          <span>Gambar QRIS / Media</span>
        )}
      </div>
    );
  }

  if (msg.messageType === "video") {
    if (hasStoredMedia && msg.mediaUrl) {
      return (
        <div className="mb-1.5 overflow-hidden rounded-xl bg-black">
          <video
            src={msg.mediaUrl}
            controls
            playsInline
            preload="metadata"
            className="max-h-72 w-full rounded-xl"
          />
        </div>
      );
    }
    return (
      <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg bg-black/15 px-2.5 py-1 text-[11px] font-medium">
        <Video className="h-3.5 w-3.5 shrink-0" />
        <span>Video</span>
      </div>
    );
  }

  if (msg.messageType === "audio") {
    if (hasStoredMedia && msg.mediaUrl) {
      return (
        <div className="mb-1.5 space-y-1">
          <div className="inline-flex items-center gap-1 text-[10px] font-medium opacity-80">
            <Mic className="h-3 w-3" />
            <span>Voice Note</span>
          </div>
          <audio
            src={msg.mediaUrl}
            controls
            preload="metadata"
            className="block h-9 w-56 max-w-full sm:w-64"
          />
        </div>
      );
    }
    return (
      <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg bg-black/15 px-2.5 py-1 text-[11px] font-medium">
        <Mic className="h-3.5 w-3.5 shrink-0" />
        <span>Voice Note</span>
      </div>
    );
  }

  if (msg.messageType === "document") {
    const fileName = msg.mediaFileName ?? "Dokumen";
    if (hasStoredMedia && msg.mediaUrl) {
      return (
        <a
          href={msg.mediaUrl}
          download={fileName}
          target="_blank"
          rel="noopener noreferrer"
          className={
            isOutbound
              ? "mb-1.5 flex items-center justify-between gap-2.5 rounded-xl bg-black/15 px-3 py-2 text-xs text-white hover:bg-black/25"
              : "mb-1.5 flex items-center justify-between gap-2.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs text-zinc-900 hover:bg-zinc-200 dark:bg-black/60 dark:text-zinc-100 dark:hover:bg-black"
          }
        >
          <span className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0" />
            <span className="truncate font-medium">{fileName}</span>
          </span>
          <Download className="h-3.5 w-3.5 shrink-0 opacity-80" />
        </a>
      );
    }
    return (
      <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg bg-black/15 px-2.5 py-1 text-[11px] font-medium">
        <FileText className="h-3.5 w-3.5 shrink-0" />
        <span>{fileName}</span>
      </div>
    );
  }

  return null;
}

export function ChatImageLightbox({
  media,
  onClose,
}: {
  media: { url: string; caption: string } | null;
  onClose: () => void;
}) {
  if (!media) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col bg-black/95 p-4 text-white"
    >
      <div className="flex items-center justify-between gap-3 pb-3">
        <a
          href={media.url}
          download
          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Unduh</span>
        </a>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pratinjau foto"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        onClick={onClose}
        className="flex min-h-0 flex-1 items-center justify-center overflow-hidden"
      >
        <Image
          src={media.url}
          alt={media.caption || "Pratinjau foto"}
          width={1400}
          height={1400}
          unoptimized
          onClick={(event) => event.stopPropagation()}
          className="max-h-full max-w-full rounded-xl object-contain"
        />
      </div>

      {media.caption && (
        <p className="mx-auto mt-3 max-w-2xl text-center text-xs text-zinc-300">
          {media.caption}
        </p>
      )}
    </div>
  );
}
