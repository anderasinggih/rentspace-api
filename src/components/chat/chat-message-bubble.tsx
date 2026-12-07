"use client";

import { Reply, Star, Trash2 } from "lucide-react";
import type { WaMessageView } from "@/services/whatsapp.service";
import {
  formatChatTime,
  getSenderDisplayName,
  SENDER_BADGE,
  stripPreviewMarkup,
} from "./chat-helpers";
import { ChatMediaContent } from "./chat-media-content";
import { WaFormattedText } from "./wa-formatted-text";

interface ChatMessageBubbleProps {
  msg: WaMessageView;
  activeName: string;
  bubbleFontClass: string;
  canReply: boolean;
  onReply: (msg: WaMessageView) => void;
  onToggleStar: (msg: WaMessageView) => void;
  onDelete: (msg: WaMessageView) => void;
  onScrollToMessage: (messageId: number) => void;
  onPreviewImage: (media: { url: string; caption: string }) => void;
}

export function ChatMessageBubble({
  msg,
  activeName,
  bubbleFontClass,
  canReply,
  onReply,
  onToggleStar,
  onDelete,
  onScrollToMessage,
  onPreviewImage,
}: ChatMessageBubbleProps) {
  const isOutbound = msg.direction === "outbound";
  const hasStoredImage =
    msg.messageType === "image" &&
    Boolean(msg.mediaUrl && msg.mediaUrl.startsWith("/api/whatsapp/media/"));
  const isFramelessImage =
    hasStoredImage && msg.body.trim().length === 0 && !msg.replyTo;
  const senderLabel = isOutbound ? SENDER_BADGE[msg.senderType] ?? null : null;

  const actionsBar = (
    <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 sm:opacity-0">
      <button
        type="button"
        onClick={() => onReply(msg)}
        aria-label="Balas pesan"
        className="cursor-pointer rounded-full p-1.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
      >
        <Reply className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onToggleStar(msg)}
        aria-label={msg.isStarred ? "Hapus bintang" : "Bintangi pesan"}
        className="cursor-pointer rounded-full p-1.5 text-zinc-400 hover:bg-zinc-200 hover:text-amber-500 dark:hover:bg-zinc-900"
      >
        <Star
          className={
            msg.isStarred
              ? "h-3.5 w-3.5 fill-amber-400 text-amber-400"
              : "h-3.5 w-3.5"
          }
        />
      </button>
      {canReply && (
        <button
          type="button"
          onClick={() => onDelete(msg)}
          aria-label="Hapus pesan"
          className="cursor-pointer rounded-full p-1.5 text-zinc-400 hover:bg-zinc-200 hover:text-red-500 dark:hover:bg-zinc-900 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <div
      id={`wa-msg-${msg.id}`}
      className={
        isOutbound
          ? "group flex items-end justify-end gap-1.5"
          : "group flex items-end justify-start gap-1.5"
      }
    >
      {isOutbound && actionsBar}

      {isFramelessImage ? (
        <div className="max-w-[78vw] sm:max-w-sm">
          <ChatMediaContent
            msg={msg}
            isOutbound={isOutbound}
            frameless
            onPreviewImage={onPreviewImage}
          />
          <div
            className={
              isOutbound
                ? "mt-1 flex items-center justify-end gap-1.5 px-1 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400"
                : "mt-1 flex items-center justify-start gap-1.5 px-1 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400"
            }
          >
            {msg.isStarred && (
              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
            )}
            <span>{formatChatTime(msg.createdAt)}</span>
            {senderLabel && <span>· {senderLabel}</span>}
            {isOutbound && msg.deliveryStatus === "failed" && (
              <span className="font-semibold text-red-500">Gagal</span>
            )}
          </div>
        </div>
      ) : (
        <div
          className={
            isOutbound
              ? `max-w-[82%] rounded-2xl rounded-br-sm bg-[#1d4078] text-[#f5f8fc] dark:bg-[#19355c] dark:text-[#eef4fc] sm:max-w-xl ${hasStoredImage ? "p-1.5" : "px-3.5 py-2"} ${bubbleFontClass}`
              : `max-w-[82%] rounded-2xl rounded-bl-sm border border-zinc-200/90 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100 sm:max-w-xl ${hasStoredImage ? "p-1.5" : "px-3.5 py-2"} ${bubbleFontClass}`
          }
        >
          {msg.replyTo && (
            <button
              type="button"
              onClick={() => onScrollToMessage(msg.replyTo!.id)}
              className={
                isOutbound
                  ? "mb-1.5 block w-full cursor-pointer rounded-lg border-l-2 border-blue-200/80 bg-black/20 px-2.5 py-1.5 text-left text-[11px]"
                  : "mb-1.5 block w-full cursor-pointer rounded-lg border-l-2 border-[#1d4078] bg-zinc-100 px-2.5 py-1.5 text-left text-[11px] dark:border-blue-400 dark:bg-black/60"
              }
            >
              <p className="font-semibold opacity-90">
                {getSenderDisplayName(msg.replyTo.senderType, activeName)}
              </p>
              <p className="line-clamp-2 opacity-80">
                {stripPreviewMarkup(msg.replyTo.body)}
              </p>
            </button>
          )}

          <ChatMediaContent
            msg={msg}
            isOutbound={isOutbound}
            onPreviewImage={onPreviewImage}
          />

          <div className={hasStoredImage ? "px-2 pt-1.5 pb-0.5" : ""}>
            {msg.body.trim().length > 0 && (
              <WaFormattedText text={msg.body} isOutbound={isOutbound} />
            )}

            <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] tabular-nums opacity-70">
              {msg.isStarred && <Star className="h-2.5 w-2.5 fill-current" />}
              <span>{formatChatTime(msg.createdAt)}</span>
              {senderLabel && <span>· {senderLabel}</span>}
              {isOutbound && msg.deliveryStatus === "failed" && (
                <span className="font-semibold text-red-200">Gagal</span>
              )}
            </div>
          </div>
        </div>
      )}

      {!isOutbound && actionsBar}
    </div>
  );
}
