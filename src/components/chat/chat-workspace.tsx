"use client";

import {
  FileText,
  ImageIcon,
  MessageCircle,
  Mic,
  Paperclip,
  QrCode,
  Send,
  Trash2,
  Video,
  X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChangeEvent,
  ClipboardEvent,
  FormEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
} from "react-aria-components";
import { IosSpinner } from "@/components/ui/ios-spinner";
import { getChatProfileHref, getChatThreadHref } from "@/lib/route-slugs";
import type { ChatFontSize } from "@/services/admin-preference.service";
import type { WaBotStatusView } from "@/services/wa-gateway.service";
import type {
  WaConversationDetailView,
  WaConversationSummaryView,
  WaLabelView,
  WaMessageView,
} from "@/services/whatsapp.service";
import {
  ChatDeleteMessageSheet,
  ChatInvoiceSheet,
} from "./chat-action-sheets";
import {
  CHAT_FONT_SIZE_OPTIONS,
  formatDurationSeconds,
  formatFileSize,
  getSenderDisplayName,
  pickAudioRecorderMime,
  stripPreviewMarkup,
} from "./chat-helpers";
import { ChatLabelsSheet } from "./chat-labels-sheet";
import { ChatMemorySheet } from "./chat-memory-sheet";
import { ChatImageLightbox } from "./chat-media-content";
import { ChatMessageBubble } from "./chat-message-bubble";
import { ChatSidebar } from "./chat-sidebar";
import { ChatThreadHeader } from "./chat-thread-header";
import {
  QuickRepliesSheet,
  type QuickReplyItem,
} from "./quick-replies-sheet";
import { WaConnectionSheet } from "./wa-connection-sheet";

interface ChatWorkspaceProps {
  initialBotStatus: WaBotStatusView;
  initialConversations: WaConversationSummaryView[];
  initialDetail: WaConversationDetailView | null;
  initialLabels: WaLabelView[];
  initialQuickReplies: QuickReplyItem[];
  initialChatFontSize: ChatFontSize;
  initialOpenThread?: boolean;
  initialHighlightMessageId?: number | null;
  canReply?: boolean;
}

export function ChatWorkspace({
  initialBotStatus,
  initialConversations,
  initialDetail,
  initialLabels,
  initialQuickReplies,
  initialChatFontSize,
  initialOpenThread = false,
  initialHighlightMessageId = null,
  canReply = true,
}: ChatWorkspaceProps) {
  const router = useRouter();
  const [botStatus, setBotStatus] = useState(initialBotStatus);
  const [conversations, setConversations] = useState(initialConversations);
  const [labels, setLabels] = useState(initialLabels);
  const [quickReplies, setQuickReplies] = useState(initialQuickReplies);
  const [quickRepliesSheetOpen, setQuickRepliesSheetOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(
    initialDetail?.conversation.id ?? initialConversations[0]?.id ?? null
  );
  const [mobileShowThread, setMobileShowThread] = useState(initialOpenThread);
  const [detail, setDetail] = useState<WaConversationDetailView | null>(
    initialDetail
  );
  const [loadingThread, setLoadingThread] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [replyTarget, setReplyTarget] = useState<WaMessageView | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WaMessageView | null>(null);
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [pendingAttachment, setPendingAttachmentState] = useState<{
    file: File;
    previewUrl: string | null;
  } | null>(null);
  const pendingFile = pendingAttachment?.file ?? null;
  const pendingPreviewUrl = pendingAttachment?.previewUrl ?? null;
  const [isRecordingVn, setIsRecordingVn] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    caption: string;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [syncingOlder, setSyncingOlder] = useState(false);
  const [togglingMode, setTogglingMode] = useState(false);
  const [connectionSheetOpen, setConnectionSheetOpen] = useState(false);
  const [invoiceSheetOpen, setInvoiceSheetOpen] = useState(false);
  const [labelsSheetOpen, setLabelsSheetOpen] = useState(false);
  const [memorySheetOpen, setMemorySheetOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    initialDetail?.customerOrders[0]
      ? String(initialDetail.customerOrders[0].id)
      : ""
  );
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const [notice, setNotice] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const threadScrollRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const recorderShouldSendRef = useRef(false);
  const prevViewKeyRef = useRef<string>("");
  const prevMsgCountRef = useRef<number>(0);

  const pendingPreviewRef = useRef<string | null>(null);

  function setPendingFile(file: File | null) {
    if (pendingPreviewRef.current) {
      URL.revokeObjectURL(pendingPreviewRef.current);
      pendingPreviewRef.current = null;
    }
    if (!file) {
      setPendingAttachmentState(null);
      return;
    }
    const nextUrl = file.type.startsWith("image/")
      ? URL.createObjectURL(file)
      : null;
    pendingPreviewRef.current = nextUrl;
    setPendingAttachmentState({ file, previewUrl: nextUrl });
  }

  useEffect(() => {
    if (!initialHighlightMessageId) {
      return;
    }
    const timer = setTimeout(() => {
      const target = document.getElementById(
        `wa-msg-${initialHighlightMessageId}`
      );
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [initialHighlightMessageId]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("rp:chat-thread", { detail: { open: mobileShowThread } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("rp:chat-thread", { detail: { open: false } })
      );
    };
  }, [mobileShowThread]);

  useEffect(() => {
    if (!isRecordingVn) {
      return;
    }
    const timer = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecordingVn]);

  useEffect(() => {
    return () => {
      if (pendingPreviewRef.current) {
        URL.revokeObjectURL(pendingPreviewRef.current);
        pendingPreviewRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderShouldSendRef.current = false;
        recorderRef.current.stop();
      }
      recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useLayoutEffect(() => {
    const container = threadScrollRef.current;
    if (!container || !detail || loadingThread) {
      return;
    }

    const viewKey = `${detail.conversation.id}:${mobileShowThread ? "1" : "0"}:${showStarredOnly ? "s" : "a"}`;
    const msgCount = detail.messages.length;
    const isSwitch = prevViewKeyRef.current !== viewKey;
    const isNewMessage = msgCount > prevMsgCountRef.current;

    if (isSwitch) {
      container.scrollTop = container.scrollHeight;
    } else if (isNewMessage) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    }

    prevViewKeyRef.current = viewKey;
    prevMsgCountRef.current = msgCount;
  }, [detail, loadingThread, mobileShowThread, showStarredOnly]);

  async function selectConversation(conversationId: number) {
    const isDifferent = detail?.conversation.id !== conversationId;
    setSelectedId(conversationId);
    setMobileShowThread(true);
    setReplyTarget(null);
    setPendingFile(null);
    setShowStarredOnly(false);

    if (isDifferent) {
      setLoadingThread(true);
    }

    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${conversationId}`,
        { cache: "no-store" }
      );
      const payload = (await response.json()) as
        | WaConversationDetailView
        | { error?: string };
      if ("conversation" in payload) {
        setDetail(payload);
        if (typeof window !== "undefined") {
          window.history.replaceState(
            null,
            "",
            getChatThreadHref(payload.conversation)
          );
        }
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId
              ? { ...c, unreadCount: 0, isMarkedUnread: false }
              : c
          )
        );
        if (payload.customerOrders[0]) {
          setSelectedOrderId(String(payload.customerOrders[0].id));
        } else {
          setSelectedOrderId("");
        }
      }
    } finally {
      setLoadingThread(false);
    }
  }

  async function handleLoadOlderFromWa() {
    if (!detail) {
      return;
    }
    setSyncingOlder(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${detail.conversation.id}/sync-history`,
        { method: "POST" }
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setNotice({
          type: "error",
          text: payload.error ?? "Gagal meminta pesan lebih lama dari WhatsApp.",
        });
        return;
      }
      setNotice({
        type: "ok",
        text: "Permintaan riwayat lama dikirim ke WhatsApp. Pesan akan muncul otomatis beberapa detik lagi.",
      });
    } finally {
      setSyncingOlder(false);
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
            labels?: WaLabelView[];
          };
          if (listData.conversations) {
            setConversations(listData.conversations);
          }
          if (listData.labels) {
            setLabels(listData.labels);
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
        if (
          botStatus.status === "connecting" ||
          botStatus.historySync?.status === "syncing"
        ) {
          const statusRes = await fetch("/api/whatsapp/status", {
            cache: "no-store",
          });
          if (statusRes.ok) {
            const statusPayload = (await statusRes.json()) as {
              bot?: WaBotStatusView;
            };
            if (statusPayload.bot) {
              setBotStatus(statusPayload.bot);
            }
          }
        }
      } catch {
        return;
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [selectedId, botStatus.status, botStatus.historySync?.status]);

  async function patchConversation(
    conversationId: number,
    patch: Record<string, unknown>,
    successMessage?: string
  ) {
    setTogglingMode(true);
    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${conversationId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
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
          text: payload.error ?? "Gagal memperbarui percakapan.",
        });
        return false;
      }
      setDetail(payload.detail);
      if (payload.conversations) {
        setConversations(payload.conversations);
      }
      if (successMessage) {
        setNotice({ type: "ok", text: successMessage });
      }
      return true;
    } finally {
      setTogglingMode(false);
    }
  }

  async function handleToggleStar(msg: WaMessageView) {
    const response = await fetch(`/api/whatsapp/messages/${msg.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isStarred: !msg.isStarred }),
    });
    const payload = (await response.json()) as {
      error?: string;
      detail?: WaConversationDetailView;
    };
    if (!response.ok || !payload.detail) {
      setNotice({
        type: "error",
        text: payload.error ?? "Gagal memperbarui bintang pesan.",
      });
      return;
    }
    setDetail(payload.detail);
  }

  async function handleDeleteMessage(scope: "me" | "everyone") {
    if (!deleteTarget) {
      return;
    }
    setDeletingMessage(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/whatsapp/messages/${deleteTarget.id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope }),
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
          text: payload.error ?? "Gagal menghapus pesan.",
        });
        return;
      }
      if (replyTarget?.id === deleteTarget.id) {
        setReplyTarget(null);
      }
      setDetail(payload.detail);
      if (payload.conversations) {
        setConversations(payload.conversations);
      }
      setDeleteTarget(null);
      setNotice({
        type: "ok",
        text:
          scope === "everyone"
            ? "Pesan dihapus untuk semua orang."
            : "Pesan dihapus dari dashboard.",
      });
    } finally {
      setDeletingMessage(false);
    }
  }

  async function uploadMediaMessage(input: {
    file: File;
    caption: string;
    ptt: boolean;
  }) {
    if (!detail) {
      return;
    }
    setSending(true);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("conversationId", String(detail.conversation.id));
      formData.append("file", input.file);
      formData.append("caption", input.caption);
      if (input.ptt) {
        formData.append("ptt", "1");
      }
      if (replyTarget) {
        formData.append("replyToMessageId", String(replyTarget.id));
      }

      const response = await fetch("/api/whatsapp/messages", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as {
        error?: string;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!response.ok || !payload.detail) {
        setNotice({
          type: "error",
          text: payload.error ?? "Gagal mengirim media WhatsApp.",
        });
        return;
      }
      setDraftText("");
      setPendingFile(null);
      setReplyTarget(null);
      setDetail(payload.detail);
      if (payload.conversations) {
        setConversations(payload.conversations);
      }
    } finally {
      setSending(false);
    }
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) {
      return;
    }

    if (pendingFile) {
      await uploadMediaMessage({
        file: pendingFile,
        caption: draftText.trim(),
        ptt: pendingFile.type.startsWith("audio/"),
      });
      return;
    }

    if (!draftText.trim()) {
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
          replyToMessageId: replyTarget?.id ?? null,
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
      setReplyTarget(null);
      setDetail(payload.detail);
      if (payload.conversations) {
        setConversations(payload.conversations);
      }
    } finally {
      setSending(false);
    }
  }

  function handleFilePicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setNotice({
        type: "error",
        text: "Ukuran file melebihi batas maksimal 25 MB.",
      });
      return;
    }
    setPendingFile(file);
    composerInputRef.current?.focus();
  }

  function handleComposerPaste(event: ClipboardEvent<HTMLInputElement>) {
    const items = event.clipboardData?.items;
    if (!items) {
      return;
    }
    for (const item of Array.from(items)) {
      if (item.kind === "file") {
        const pastedFile = item.getAsFile();
        if (pastedFile) {
          event.preventDefault();
          setPendingFile(pastedFile);
          return;
        }
      }
    }
  }

  async function handleStartVoiceNote() {
    if (!detail || sending || isRecordingVn) {
      return;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setNotice({
        type: "error",
        text: "Rekam mic langsung hanya diizinkan browser lewat HTTPS/localhost. Untuk IP Wi-Fi lokal, kirim VN lewat tombol lampiran (📎 → Audio / VN).",
      });
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setNotice({
        type: "error",
        text: "Browser ini belum mendukung perekaman langsung. Kirim lewat tombol lampiran (📎 → Audio / VN).",
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickAudioRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorderStreamRef.current = stream;
      recorderRef.current = recorder;
      recorderChunksRef.current = [];
      recorderShouldSendRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recorderChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldSend = recorderShouldSendRef.current;
        const chunks = recorderChunksRef.current;
        const resolvedMime =
          recorder.mimeType || mimeType || "audio/webm";
        recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
        recorderStreamRef.current = null;
        recorderRef.current = null;
        setIsRecordingVn(false);
        setRecordingSeconds(0);

        if (shouldSend && chunks.length > 0) {
          const ext = resolvedMime.includes("ogg")
            ? "ogg"
            : resolvedMime.includes("mp4")
              ? "m4a"
              : "webm";
          const blob = new Blob(chunks, { type: resolvedMime });
          const vnFile = new File([blob], `voice-note-${Date.now()}.${ext}`, {
            type: resolvedMime,
          });
          void uploadMediaMessage({ file: vnFile, caption: "", ptt: true });
        }
      };

      recorder.start();
      setRecordingSeconds(0);
      setIsRecordingVn(true);
    } catch {
      setNotice({
        type: "error",
        text: "Izin mikrofon ditolak atau perangkat audio tidak tersedia.",
      });
    }
  }

  function handleStopVoiceNote(shouldSend: boolean) {
    recorderShouldSendRef.current = shouldSend;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
      setIsRecordingVn(false);
      setRecordingSeconds(0);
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

  function scrollToMessage(messageId: number) {
    const el = document.getElementById(`wa-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  const filteredConversations = conversations.filter((conv) => {
    if (
      activeFilter === "unread" &&
      conv.unreadCount === 0 &&
      !conv.isMarkedUnread
    ) {
      return false;
    }
    if (activeFilter === "pinned" && !conv.isPinned) {
      return false;
    }
    if (activeFilter === "personal" && conv.isGroup) {
      return false;
    }
    if (activeFilter === "groups" && !conv.isGroup) {
      return false;
    }
    if (activeFilter === "ai" && conv.mode !== "ai_auto") {
      return false;
    }
    if (activeFilter === "admin" && conv.mode !== "human_takeover") {
      return false;
    }
    if (activeFilter.startsWith("label:")) {
      const labelId = Number(activeFilter.slice(6));
      if (!conv.labels.some((item) => item.id === labelId)) {
        return false;
      }
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return (
      conv.phone.toLowerCase().includes(q) ||
      (conv.displayName ?? "").toLowerCase().includes(q) ||
      (conv.customerName ?? "").toLowerCase().includes(q) ||
      (conv.adminNotes ?? "").toLowerCase().includes(q) ||
      conv.labels.some((item) => item.name.toLowerCase().includes(q))
    );
  });

  const activeName = detail
    ? (detail.conversation.customerName ??
      detail.conversation.displayName ??
      detail.conversation.phone)
    : "";

  const visibleMessages = detail
    ? showStarredOnly
      ? detail.messages.filter((msg) => msg.isStarred)
      : detail.messages
    : [];

  const starredCount = detail
    ? detail.messages.filter((msg) => msg.isStarred).length
    : 0;

  const activeFontPreset =
    CHAT_FONT_SIZE_OPTIONS.find((item) => item.id === initialChatFontSize) ??
    CHAT_FONT_SIZE_OPTIONS[1];

  const canSendCurrent = Boolean(pendingFile || draftText.trim());
  const slashQuery =
    draftText.startsWith("/") && !draftText.includes(" ")
      ? draftText.slice(1).toLowerCase()
      : null;
  const slashSuggestions =
    slashQuery !== null
      ? [
          ...("validate".startsWith(slashQuery)
            ? [
                {
                  id: -1,
                  shortcut: "validate",
                  title: "Validasi Pembayaran Order",
                  content: "/validate ",
                },
              ]
            : []),
          ...quickReplies.filter(
            (item) =>
              item.shortcut.toLowerCase().includes(slashQuery) ||
              item.title.toLowerCase().includes(slashQuery)
          ),
        ]
      : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f5f5f7] dark:bg-black">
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
        <ChatSidebar
          mobileShowThread={mobileShowThread}
          botStatus={botStatus}
          labels={labels}
          conversations={filteredConversations}
          selectedId={selectedId}
          searchQuery={searchQuery}
          activeFilter={activeFilter}
          onSearchChange={setSearchQuery}
          onFilterChange={setActiveFilter}
          onSelectConversation={(id) => void selectConversation(id)}
          onOpenLabels={() => setLabelsSheetOpen(true)}
          onOpenConnection={() => setConnectionSheetOpen(true)}
        />

        <section
          className={
            mobileShowThread
              ? "relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#f5f5f7] dark:bg-black"
              : "relative hidden h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#f5f5f7] dark:bg-black md:flex"
          }
        >
          {detail ? (
            <>
              <ChatThreadHeader
                detail={detail}
                activeName={activeName}
                togglingMode={togglingMode}
                showStarredOnly={showStarredOnly}
                starredCount={starredCount}
                onBackToList={() => {
                  setMobileShowThread(false);
                  if (typeof window !== "undefined") {
                    window.history.replaceState(null, "", "/chat");
                  }
                }}
                onAvatarClick={() => {
                  if (detail.conversation.avatarUrl) {
                    setLightboxMedia({
                      url: detail.conversation.avatarUrl,
                      caption: activeName,
                    });
                    return;
                  }
                  router.push(getChatProfileHref(detail.conversation));
                }}
                onToggleMode={(nextMode) =>
                  void patchConversation(
                    detail.conversation.id,
                    { mode: nextMode },
                    nextMode === "ai_auto"
                      ? "AI Auto aktif untuk chat ini."
                      : "Chat diambil alih Admin. AI aktif kembali otomatis jika idle."
                  )
                }
                onMenuAction={(action) => {
                  if (action === "pin") {
                    const nextPin = !detail.conversation.isPinned;
                    void patchConversation(
                      detail.conversation.id,
                      { isPinned: nextPin },
                      nextPin ? "Chat disematkan." : "Pin dilepas."
                    );
                  } else if (action === "labels") {
                    setLabelsSheetOpen(true);
                  } else if (action === "notes") {
                    router.push(getChatProfileHref(detail.conversation));
                  } else if (action === "memory") {
                    setMemorySheetOpen(true);
                  } else if (action === "starred") {
                    setShowStarredOnly((prev) => !prev);
                  } else if (action === "invoice") {
                    if (detail.customerOrders[0]) {
                      setSelectedOrderId(String(detail.customerOrders[0].id));
                    }
                    setInvoiceSheetOpen(true);
                  } else if (action === "validate") {
                    setDraftText("/validate");
                    composerInputRef.current?.focus();
                  } else if (action === "unread") {
                    void patchConversation(
                      detail.conversation.id,
                      { isMarkedUnread: true },
                      "Ditandai belum dibaca."
                    ).then((ok) => {
                      if (ok) {
                        setMobileShowThread(false);
                      }
                    });
                  }
                }}
                onClearStarredFilter={() => setShowStarredOnly(false)}
              />

              <div
                ref={threadScrollRef}
                className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y px-3 pt-3 pb-20 sm:px-5 sm:pt-4 sm:pb-20"
              >
                {loadingThread ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400">
                    <IosSpinner size="md" label="Memuat percakapan" />
                    <span>Memuat percakapan...</span>
                  </div>
                ) : visibleMessages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                    {showStarredOnly
                      ? "Belum ada pesan berbintang di chat ini."
                      : "Belum ada pesan."}
                  </div>
                ) : (
                  <div className="flex w-full flex-col gap-2">
                    {!showStarredOnly &&
                      canReply &&
                      botStatus.status === "open" &&
                      visibleMessages.length > 0 && (
                        <div className="mb-1 flex justify-center">
                          <Button
                            type="button"
                            isDisabled={syncingOlder}
                            onPress={() => void handleLoadOlderFromWa()}
                            className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 data-[disabled]:opacity-50 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-300 dark:hover:bg-zinc-900"
                          >
                            {syncingOlder
                              ? "Meminta riwayat dari WA..."
                              : "Muat pesan lebih lama dari WA"}
                          </Button>
                        </div>
                      )}
                    {visibleMessages.map((msg) => (
                      <ChatMessageBubble
                        key={msg.id}
                        msg={msg}
                        activeName={activeName}
                        bubbleFontClass={activeFontPreset.bubbleClass}
                        canReply={canReply}
                        onReply={(target) => {
                          setReplyTarget(target);
                          composerInputRef.current?.focus();
                        }}
                        onToggleStar={(target) => void handleToggleStar(target)}
                        onDelete={setDeleteTarget}
                        onScrollToMessage={scrollToMessage}
                        onPreviewImage={setLightboxMedia}
                      />
                    ))}
                  </div>
                )}
              </div>

              {canReply ? (
              <form
                onSubmit={handleSendMessage}
                className="rp-safe-chat-composer pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3.5 pt-2 sm:px-5"
              >
                <input
                  ref={mediaFileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFilePicked}
                  className="hidden"
                />
                <input
                  ref={audioFileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleFilePicked}
                  className="hidden"
                />
                <input
                  ref={docFileInputRef}
                  type="file"
                  onChange={handleFilePicked}
                  className="hidden"
                />

                {slashSuggestions.length > 0 && !isRecordingVn && (
                  <div className="pointer-events-auto rp-chrome-glass mb-2 max-h-52 w-full divide-y divide-zinc-200/70 overflow-y-auto rounded-2xl border border-zinc-200/80 shadow-lg dark:divide-zinc-800 dark:border-zinc-700/70">
                    {slashSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setDraftText(item.content);
                          composerInputRef.current?.focus();
                        }}
                        className="flex w-full cursor-pointer items-start justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[#007aff] dark:text-[#0a84ff]">
                              /{item.shortcut}
                            </span>
                            <span className="truncate text-xs font-medium">
                              {item.title}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.content}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {replyTarget && (
                  <div className="pointer-events-auto rp-chrome-glass mb-2 flex w-full items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 border-l-2 border-l-[#007aff] px-3.5 py-2 text-xs shadow-md dark:border-zinc-700/70 dark:border-l-[#0a84ff]">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#007aff] dark:text-[#0a84ff]">
                        Membalas{" "}
                        {getSenderDisplayName(
                          replyTarget.senderType,
                          activeName
                        )}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {replyTarget.body.trim()
                          ? stripPreviewMarkup(replyTarget.body)
                          : replyTarget.mediaFileName ?? replyTarget.messageType}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      aria-label="Batalkan balasan"
                      className="shrink-0 cursor-pointer rounded-full p-1 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {pendingFile && (
                  <div className="pointer-events-auto rp-chrome-glass mb-2 flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 p-2 text-xs shadow-md dark:border-zinc-700/70">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {pendingPreviewUrl ? (
                        <Image
                          src={pendingPreviewUrl}
                          alt={pendingFile.name}
                          width={44}
                          height={44}
                          unoptimized
                          className="h-11 w-11 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-200 text-zinc-700 dark:bg-black dark:text-zinc-200">
                          {pendingFile.type.startsWith("video/") ? (
                            <Video className="h-4 w-4" />
                          ) : pendingFile.type.startsWith("audio/") ? (
                            <Mic className="h-4 w-4" />
                          ) : (
                            <FileText className="h-4 w-4" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">
                          {pendingFile.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {formatFileSize(pendingFile.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingFile(null)}
                      aria-label="Hapus lampiran"
                      className="shrink-0 cursor-pointer rounded-full p-1.5 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {isRecordingVn ? (
                  <div className="pointer-events-auto rp-chrome-glass flex w-full items-center justify-between gap-2 rounded-full border border-red-500/40 px-3 py-1.5 shadow-lg">
                    <button
                      type="button"
                      onClick={() => handleStopVoiceNote(false)}
                      aria-label="Batal rekam voice note"
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-red-500 hover:bg-red-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <div className="flex items-center gap-2 text-xs font-medium text-red-600 dark:text-red-400">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                      <span>Merekam VN</span>
                      <span className="font-mono">
                        {formatDurationSeconds(recordingSeconds)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStopVoiceNote(true)}
                      aria-label="Kirim voice note"
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#007aff] px-3.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Kirim VN</span>
                    </button>
                  </div>
                ) : (
                  <div className="pointer-events-auto flex w-full items-center gap-2">
                    <MenuTrigger>
                      <Button
                        aria-label="Lampirkan foto, video, atau dokumen"
                        isDisabled={sending}
                        className="rp-chrome-glass inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200/80 text-zinc-700 shadow-md hover:bg-zinc-100 focus:outline-none dark:border-zinc-700/70 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Paperclip className="h-4 w-4" />
                      </Button>
                      <Popover
                        placement="top start"
                        offset={10}
                        className="z-50 w-52 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl outline-none dark:border-zinc-800 dark:bg-[#1c1c1e]"
                      >
                        <Menu
                          onAction={(key) => {
                            const action = String(key);
                            if (action === "media") {
                              mediaFileInputRef.current?.click();
                            } else if (action === "audio") {
                              audioFileInputRef.current?.click();
                            } else if (action === "document") {
                              docFileInputRef.current?.click();
                            } else if (action === "quick-replies") {
                              setQuickRepliesSheetOpen(true);
                            } else if (action === "invoice") {
                              if (detail.customerOrders[0]) {
                                setSelectedOrderId(
                                  String(detail.customerOrders[0].id)
                                );
                              }
                              setInvoiceSheetOpen(true);
                            }
                          }}
                          className="outline-none"
                        >
                          <MenuItem
                            id="media"
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                          >
                            <ImageIcon className="h-4 w-4 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                            <span>Foto & Video</span>
                          </MenuItem>
                          <MenuItem
                            id="audio"
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                          >
                            <Mic className="h-4 w-4 shrink-0 text-emerald-500" />
                            <span>Audio / Voice Note</span>
                          </MenuItem>
                          <MenuItem
                            id="document"
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                          >
                            <FileText className="h-4 w-4 shrink-0 text-amber-500" />
                            <span>Dokumen / File</span>
                          </MenuItem>
                          <MenuItem
                            id="quick-replies"
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                          >
                            <FileText className="h-4 w-4 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                            <span>Kelola Balasan Cepat (/)</span>
                          </MenuItem>
                          {detail.customerOrders.length > 0 && (
                            <MenuItem
                              id="invoice"
                              className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                            >
                              <QrCode className="h-4 w-4 shrink-0 text-emerald-500" />
                              <span>Kirim Invoice & QRIS</span>
                            </MenuItem>
                          )}
                        </Menu>
                      </Popover>
                    </MenuTrigger>

                    <input
                      ref={composerInputRef}
                      type="text"
                      value={draftText}
                      onChange={(event) => setDraftText(event.target.value)}
                      onPaste={handleComposerPaste}
                      onFocus={() => {
                        window.setTimeout(() => {
                          const el = threadScrollRef.current;
                          if (el) {
                            el.scrollTop = el.scrollHeight;
                          }
                        }, 250);
                      }}
                      placeholder={
                        pendingFile
                          ? "Tambah keterangan (opsional)..."
                          : "Tulis pesan, paste gambar, atau /validate..."
                      }
                      className={`rp-chrome-glass min-w-0 flex-1 rounded-full border border-zinc-200/80 px-4 py-2.5 shadow-md focus:border-[#007aff] focus:outline-none dark:border-zinc-700/70 dark:focus:border-[#0a84ff] ${activeFontPreset.inputClass}`}
                    />

                    {canSendCurrent ? (
                      <Button
                        type="submit"
                        isDisabled={sending}
                        className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#007aff] px-4 text-xs font-medium text-white shadow-md data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                      >
                        <Send className="h-4 w-4" />
                        <span className="hidden sm:inline">
                          {sending ? "..." : "Kirim"}
                        </span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        isDisabled={sending}
                        onPress={() => {
                          void handleStartVoiceNote();
                        }}
                        aria-label="Rekam voice note"
                        className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#007aff] text-white shadow-md data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                      >
                        <Mic className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )}
              </form>
              ) : (
                <div className="rp-safe-chat-composer absolute inset-x-0 bottom-0 z-20 px-3.5 pt-2 sm:px-5">
                  <div className="rp-chrome-glass rounded-full border border-zinc-200/80 px-4 py-2.5 text-center text-xs text-zinc-500 shadow-md dark:border-zinc-700/70 dark:text-zinc-400">
                    Mode hanya baca — peran Anda tidak memiliki izin membalas chat.
                  </div>
                </div>
              )}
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

      <ChatImageLightbox
        media={lightboxMedia}
        onClose={() => setLightboxMedia(null)}
      />

      <WaConnectionSheet
        isOpen={connectionSheetOpen}
        onOpenChange={setConnectionSheetOpen}
        botStatus={botStatus}
        onBotStatusChange={setBotStatus}
        onNotify={(type, text) => setNotice({ type, text })}
      />

      <ChatLabelsSheet
        isOpen={labelsSheetOpen}
        onOpenChange={setLabelsSheetOpen}
        labels={labels}
        activeConversation={detail?.conversation ?? null}
        onLabelsChange={setLabels}
        onConversationUpdated={(nextDetail, nextConversations) => {
          setConversations(nextConversations);
          if (nextDetail) {
            setDetail(nextDetail);
          } else if (detail) {
            const refreshed = nextConversations.find(
              (c) => c.id === detail.conversation.id
            );
            if (refreshed) {
              setDetail({ ...detail, conversation: refreshed });
            }
          }
        }}
        onNotify={(type, text) => setNotice({ type, text })}
      />

      <QuickRepliesSheet
        isOpen={quickRepliesSheetOpen}
        onOpenChange={setQuickRepliesSheetOpen}
        items={quickReplies}
        onUpdated={setQuickReplies}
      />

      <ChatInvoiceSheet
        isOpen={invoiceSheetOpen}
        onOpenChange={setInvoiceSheetOpen}
        orders={detail?.customerOrders ?? []}
        selectedOrderId={selectedOrderId}
        sendingInvoice={sendingInvoice}
        onSelectOrder={setSelectedOrderId}
        onSubmit={handleSendInvoice}
      />

      <ChatMemorySheet
        isOpen={memorySheetOpen}
        onOpenChange={setMemorySheetOpen}
        conversation={detail?.conversation ?? null}
        onConversationUpdated={(nextDetail, nextConversations) => {
          setConversations(nextConversations);
          setDetail(nextDetail);
        }}
        onNotify={(type, text) => setNotice({ type, text })}
      />

      <ChatDeleteMessageSheet
        target={deleteTarget}
        deleting={deletingMessage}
        onClose={() => setDeleteTarget(null)}
        onDelete={(scope) => void handleDeleteMessage(scope)}
      />
    </div>
  );
}
