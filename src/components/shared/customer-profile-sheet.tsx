"use client";

import {
  Bot,
  Check,
  Download,
  ExternalLink,
  FileText,
  ImageIcon,
  Link2,
  MailWarning,
  MessageCircle,
  Mic,
  Pencil,
  Pin,
  PinOff,
  Star,
  Tag,
  UserCheck,
  UserPlus,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Button } from "react-aria-components";
import {
  getLabelDotClass,
  getLabelToneClass,
} from "@/components/chat/chat-label-utils";
import { ChatImageLightbox } from "@/components/chat/chat-media-content";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { CustomerFullProfileView } from "@/services/customer-profile.service";

interface CustomerProfileSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  customerId?: number | null;
  conversationId?: number | null;
  context: "chat" | "crm";
  onJumpToMessage?: (messageId: number) => void;
  onOpenLabelsManager?: () => void;
  onDataChanged?: () => void;
}

type ProfileTab = "profile" | "media" | "starred" | "orders";
type MediaSubTab = "visual" | "audio" | "document" | "links";

const CRM_STATUS_LABEL: Record<string, string> = {
  active: "Aktif",
  vip: "VIP",
  blacklisted: "Blacklist",
};

function getInitial(name: string): string {
  const char = name.trim().charAt(0).toUpperCase();
  return char || "P";
}

function formatSenderName(senderType: string, contactName: string): string {
  if (senderType === "customer") {
    return contactName;
  }
  if (senderType === "ai") {
    return "Gemini AI";
  }
  if (senderType === "system") {
    return "Sistem";
  }
  return "Admin";
}

export function CustomerProfileSheet({
  isOpen,
  onOpenChange,
  customerId,
  conversationId,
  context,
  onJumpToMessage,
  onOpenLabelsManager,
  onDataChanged,
}: CustomerProfileSheetProps) {
  const [profile, setProfile] = useState<CustomerFullProfileView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [mediaSubTab, setMediaSubTab] = useState<MediaSubTab>("visual");
  const [chatNotes, setChatNotes] = useState("");
  const [editingChatNotes, setEditingChatNotes] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [editingCrm, setEditingCrm] = useState(false);
  const [crmName, setCrmName] = useState("");
  const [crmPhone, setCrmPhone] = useState("");
  const [crmEmail, setCrmEmail] = useState("");
  const [crmAddress, setCrmAddress] = useState("");
  const [crmNik, setCrmNik] = useState("");
  const [crmStatus, setCrmStatus] = useState<"active" | "vip" | "blacklisted">(
    "active"
  );
  const [crmNotes, setCrmNotes] = useState("");
  const [savingCrm, setSavingCrm] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    caption: string;
  } | null>(null);

  const hydrateForms = useCallback((next: CustomerFullProfileView) => {
    setChatNotes(next.conversation?.adminNotes ?? "");
    if (next.customer) {
      setCrmName(next.customer.fullNameKtp);
      setCrmPhone(next.customer.phone);
      setCrmEmail(next.customer.email);
      setCrmAddress(next.customer.address);
      setCrmNik(next.customer.nik ?? "");
      setCrmStatus(next.customer.status);
      setCrmNotes(next.customer.notes ?? "");
    } else if (next.conversation) {
      setCrmName(next.conversation.displayName ?? "");
      setCrmPhone(
        next.conversation.phone.startsWith("08") ? next.conversation.phone : ""
      );
      setCrmEmail("");
      setCrmAddress("");
      setCrmNik("");
      setCrmStatus("active");
      setCrmNotes("");
    }
  }, []);

  const loadProfile = useCallback(async () => {
    if (!customerId && !conversationId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = conversationId
        ? `conversationId=${conversationId}`
        : `customerId=${customerId}`;
      const response = await fetch(`/api/customers/profile?${qs}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        profile?: CustomerFullProfileView;
        error?: string;
      };
      if (!response.ok || !payload.profile) {
        setError(payload.error ?? "Gagal memuat profil pelanggan.");
        return;
      }
      setProfile(payload.profile);
      hydrateForms(payload.profile);
    } finally {
      setLoading(false);
    }
  }, [customerId, conversationId, hydrateForms]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let cancelled = false;
    async function run() {
      if (!customerId && !conversationId) {
        return;
      }
      setLoading(true);
      setError(null);
      setFeedback(null);
      setEditingCrm(false);
      setEditingChatNotes(false);
      try {
        const qs = conversationId
          ? `conversationId=${conversationId}`
          : `customerId=${customerId}`;
        const response = await fetch(`/api/customers/profile?${qs}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as {
          profile?: CustomerFullProfileView;
          error?: string;
        };
        if (cancelled) {
          return;
        }
        if (!response.ok || !payload.profile) {
          setError(payload.error ?? "Gagal memuat profil pelanggan.");
          return;
        }
        setProfile(payload.profile);
        hydrateForms(payload.profile);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [isOpen, customerId, conversationId, hydrateForms]);

  async function patchConversationField(
    patch: Record<string, unknown>,
    okText: string
  ) {
    if (!profile?.conversation) {
      return;
    }
    setBusyAction(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${profile.conversation.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal memperbarui percakapan.",
        });
        return;
      }
      await loadProfile();
      onDataChanged?.();
      setFeedback({ type: "ok", text: okText });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleLabel(labelId: number) {
    if (!profile?.conversation) {
      return;
    }
    const current = new Set(profile.conversation.labels.map((item) => item.id));
    if (current.has(labelId)) {
      current.delete(labelId);
    } else {
      current.add(labelId);
    }
    await patchConversationField(
      { labelIds: Array.from(current) },
      "Grup pelanggan diperbarui."
    );
  }

  async function handleSaveChatNotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile?.conversation) {
      return;
    }
    setSavingNotes(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${profile.conversation.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ adminNotes: chatNotes }),
        }
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal menyimpan catatan chat.",
        });
        return;
      }
      await loadProfile();
      onDataChanged?.();
      setEditingChatNotes(false);
      setFeedback({ type: "ok", text: "Catatan internal chat disimpan." });
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleSaveCrm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingCrm(true);
    setFeedback(null);
    try {
      const isEdit = Boolean(profile?.customer);
      const response = await fetch("/api/customers", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: profile?.customer?.id,
          conversationId: !isEdit ? profile?.conversation?.id : undefined,
          fullNameKtp: crmName,
          phone: crmPhone,
          email: crmEmail,
          address: crmAddress,
          nik: crmNik,
          notes: crmNotes,
          status: crmStatus,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal menyimpan data CRM.",
        });
        return;
      }
      setEditingCrm(false);
      await loadProfile();
      onDataChanged?.();
      setFeedback({
        type: "ok",
        text: isEdit
          ? "Data CRM penyewa diperbarui."
          : "Kontak tersimpan ke CRM Penyewa.",
      });
    } finally {
      setSavingCrm(false);
    }
  }

  async function handleUnstarMessage(messageId: number) {
    setBusyAction(true);
    try {
      const response = await fetch(`/api/whatsapp/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isStarred: false }),
      });
      if (response.ok) {
        await loadProfile();
        onDataChanged?.();
      }
    } finally {
      setBusyAction(false);
    }
  }

  const displayName =
    profile?.customer?.fullNameKtp ??
    profile?.conversation?.displayName ??
    profile?.conversation?.phone ??
    "Profil Pelanggan";

  const displayPhone =
    profile?.customer?.phone ?? profile?.conversation?.phone ?? "-";

  const assignedLabelIds = new Set(
    (profile?.conversation?.labels ?? []).map((item) => item.id)
  );

  const visualMedia = (profile?.mediaItems ?? []).filter(
    (item) => item.messageType === "image" || item.messageType === "video"
  );
  const audioMedia = (profile?.mediaItems ?? []).filter(
    (item) => item.messageType === "audio"
  );
  const docMedia = (profile?.mediaItems ?? []).filter(
    (item) => item.messageType === "document"
  );

  return (
    <>
      <FormSheet
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        title="Profil & Data Pelanggan"
        subtitle="Informasi kontak, CRM, marking grup, media, pesan berbintang, dan riwayat sewa."
        size="lg"
      >
        {loading && !profile ? (
          <div className="py-12 text-center text-xs text-zinc-500">
            Memuat profil pelanggan...
          </div>
        ) : error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            {error}
          </p>
        ) : profile ? (
          <div className="space-y-4">
            {feedback && (
              <p
                className={
                  feedback.type === "error"
                    ? "rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                    : "rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                }
              >
                {feedback.text}
              </p>
            )}

            <div className="rounded-2xl border border-zinc-200 bg-[#f5f5f7] p-3.5 dark:border-zinc-800 dark:bg-black">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-base font-semibold text-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100">
                    {getInitial(displayName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-semibold">
                        {displayName}
                      </p>
                      {profile.customer && (
                        <span
                          className={
                            profile.customer.status === "vip"
                              ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300"
                              : profile.customer.status === "blacklisted"
                                ? "rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400"
                                : "rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400"
                          }
                        >
                          {CRM_STATUS_LABEL[profile.customer.status]}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {displayPhone}
                    </p>
                  </div>
                </div>

                {profile.conversation && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      isDisabled={busyAction}
                      onPress={() => {
                        const nextPin = !profile.conversation!.isPinned;
                        void patchConversationField(
                          { isPinned: nextPin },
                          nextPin ? "Chat disematkan." : "Pin dilepas."
                        );
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
                    >
                      {profile.conversation.isPinned ? (
                        <PinOff className="h-3.5 w-3.5 text-[#007aff] dark:text-[#0a84ff]" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {profile.conversation.isPinned ? "Lepas Pin" : "Pin"}
                      </span>
                    </Button>

                    <Button
                      type="button"
                      isDisabled={busyAction}
                      onPress={() => {
                        const nextMode =
                          profile.conversation!.mode === "ai_auto"
                            ? "human_takeover"
                            : "ai_auto";
                        void patchConversationField(
                          { mode: nextMode },
                          nextMode === "ai_auto"
                            ? "AI Auto diaktifkan."
                            : "Diambil alih Admin."
                        );
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
                    >
                      {profile.conversation.mode === "ai_auto" ? (
                        <UserCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Bot className="h-3.5 w-3.5 text-[#007aff] dark:text-[#0a84ff]" />
                      )}
                      <span>
                        {profile.conversation.mode === "ai_auto"
                          ? "Ambil Alih"
                          : "AI Auto"}
                      </span>
                    </Button>

                    <Button
                      type="button"
                      isDisabled={busyAction}
                      onPress={() => {
                        void patchConversationField(
                          { isMarkedUnread: true },
                          "Ditandai belum dibaca."
                        );
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
                    >
                      <MailWarning className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Belum Dibaca</span>
                    </Button>

                    {context === "crm" && (
                      <Link
                        href={`/chat?conversationId=${profile.conversation.id}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#007aff] px-2.5 py-1.5 text-[11px] font-medium text-white dark:bg-[#0a84ff]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Buka Chat</span>
                      </Link>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <p className="text-[10px] text-zinc-500">Total Order</p>
                  <p className="text-xs font-semibold tabular-nums">
                    {profile.stats.totalOrders} ({profile.stats.completedOrders}{" "}
                    selesai)
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Total Belanja</p>
                  <p className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatRupiah(profile.stats.totalSpent)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Sisa Tagihan</p>
                  <p className="text-xs font-semibold tabular-nums">
                    {formatRupiah(profile.stats.unpaidTotal)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: "profile", label: "Profil & Catatan" },
                  {
                    id: "media",
                    label: `Media & Link (${profile.mediaItems.length + profile.links.length})`,
                  },
                  {
                    id: "starred",
                    label: `Berbintang (${profile.starredMessages.length})`,
                  },
                  {
                    id: "orders",
                    label: `Transaksi (${profile.orders.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={
                    activeTab === tab.id
                      ? "shrink-0 cursor-pointer whitespace-nowrap rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                  }
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === "profile" && (
              <div className="space-y-4">
                {profile.conversation && (
                  <div className="space-y-2 rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Tag className="h-3.5 w-3.5" />
                        <span>Marking Grup & Label</span>
                      </p>
                      {onOpenLabelsManager && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenChange(false);
                            onOpenLabelsManager();
                          }}
                          className="cursor-pointer text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                        >
                          Kelola Grup
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {profile.availableLabels.map((lbl) => {
                        const selected = assignedLabelIds.has(lbl.id);
                        return (
                          <button
                            key={lbl.id}
                            type="button"
                            disabled={busyAction}
                            onClick={() => {
                              void handleToggleLabel(lbl.id);
                            }}
                            className={
                              selected
                                ? `inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getLabelToneClass(lbl.colorTone)}`
                                : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                            }
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${getLabelDotClass(lbl.colorTone)}`}
                            />
                            <span>{lbl.name}</span>
                            {selected && <Check className="h-3 w-3" />}
                          </button>
                        );
                      })}
                      {profile.availableLabels.length === 0 && (
                        <p className="text-[11px] text-zinc-500">
                          Belum ada grup pelanggan.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {profile.conversation && (
                  <div className="space-y-2 rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">
                        Catatan Internal Chat
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setChatNotes(profile.conversation?.adminNotes ?? "");
                          setEditingChatNotes((prev) => !prev);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>
                          {editingChatNotes
                            ? "Batal"
                            : profile.conversation.adminNotes
                              ? "Edit Catatan"
                              : "Tambah Catatan"}
                        </span>
                      </button>
                    </div>

                    {editingChatNotes ? (
                      <form onSubmit={handleSaveChatNotes} className="space-y-2">
                        <textarea
                          rows={3}
                          value={chatNotes}
                          onChange={(event) => setChatNotes(event.target.value)}
                          placeholder="Catatan khusus admin (jaminan, kebiasaan sewa, preferensi unit)..."
                          className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            onPress={() => setEditingChatNotes(false)}
                            className="cursor-pointer rounded-xl border border-zinc-300 px-3 py-1.5 text-xs dark:border-zinc-700"
                          >
                            Batal
                          </Button>
                          <Button
                            type="submit"
                            isDisabled={savingNotes}
                            className="cursor-pointer rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                          >
                            {savingNotes ? "Menyimpan..." : "Simpan"}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <p className="whitespace-pre-wrap text-xs text-zinc-600 dark:text-zinc-300">
                        {profile.conversation.adminNotes ??
                          "Belum ada catatan internal."}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-3 rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold">Data CRM Penyewa</p>
                    {profile.customer ? (
                      <button
                        type="button"
                        onClick={() => setEditingCrm((prev) => !prev)}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>{editingCrm ? "Batal Edit" : "Edit CRM"}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingCrm((prev) => !prev)}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                      >
                        <UserPlus className="h-3 w-3" />
                        <span>
                          {editingCrm ? "Batal" : "Simpan ke CRM"}
                        </span>
                      </button>
                    )}
                  </div>

                  {editingCrm ? (
                    <form onSubmit={handleSaveCrm} className="space-y-2.5">
                      <input
                        type="text"
                        required
                        value={crmName}
                        onChange={(event) => setCrmName(event.target.value)}
                        placeholder="Nama Lengkap sesuai KTP"
                        className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                      />
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          type="tel"
                          required
                          pattern="^08[0-9]{8,13}$"
                          value={crmPhone}
                          onChange={(event) => setCrmPhone(event.target.value)}
                          placeholder="Nomor WA (08...)"
                          className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs font-mono dark:border-zinc-700 dark:bg-black"
                        />
                        <input
                          type="email"
                          required
                          value={crmEmail}
                          onChange={(event) => setCrmEmail(event.target.value)}
                          placeholder="Email valid"
                          className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                        />
                      </div>
                      <textarea
                        rows={2}
                        required
                        value={crmAddress}
                        onChange={(event) => setCrmAddress(event.target.value)}
                        placeholder="Alamat lengkap sesuai KTP"
                        className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={crmNik}
                          onChange={(event) => setCrmNik(event.target.value)}
                          placeholder="NIK (Opsional)"
                          className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs font-mono dark:border-zinc-700 dark:bg-black"
                        />
                        <select
                          value={crmStatus}
                          onChange={(event) =>
                            setCrmStatus(
                              event.target.value as
                                | "active"
                                | "vip"
                                | "blacklisted"
                            )
                          }
                          className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                        >
                          <option value="active">Aktif</option>
                          <option value="vip">VIP</option>
                          <option value="blacklisted">Blacklist</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={crmNotes}
                        onChange={(event) => setCrmNotes(event.target.value)}
                        placeholder="Catatan CRM penyewa"
                        className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          onPress={() => setEditingCrm(false)}
                          className="cursor-pointer rounded-xl border border-zinc-300 px-3 py-1.5 text-xs dark:border-zinc-700"
                        >
                          Batal
                        </Button>
                        <Button
                          type="submit"
                          isDisabled={savingCrm}
                          className="cursor-pointer rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                        >
                          {savingCrm ? "Menyimpan..." : "Simpan CRM"}
                        </Button>
                      </div>
                    </form>
                  ) : profile.customer ? (
                    <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-[10px] text-zinc-500">Nama KTP</dt>
                        <dd className="font-medium">
                          {profile.customer.fullNameKtp}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-zinc-500">Telepon</dt>
                        <dd className="font-mono">{profile.customer.phone}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-zinc-500">Email</dt>
                        <dd className="break-all">{profile.customer.email}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-zinc-500">NIK</dt>
                        <dd className="font-mono">
                          {profile.customer.nik ?? "-"}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-[10px] text-zinc-500">Alamat</dt>
                        <dd>{profile.customer.address}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-[10px] text-zinc-500">
                          Catatan CRM
                        </dt>
                        <dd>{profile.customer.notes ?? "-"}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-[10px] text-zinc-500">Terdaftar</dt>
                        <dd>{formatDateTimeId(profile.customer.createdAt)}</dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="text-xs text-zinc-500">
                      Kontak WhatsApp ini belum terdaftar di CRM. Klik{" "}
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        Simpan ke CRM
                      </span>{" "}
                      untuk menyimpan data KTP dan melacak riwayat bisnisnya.
                    </p>
                  )}
                </div>
              </div>
            )}

            {activeTab === "media" && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      {
                        id: "visual",
                        label: `Foto & Video (${visualMedia.length})`,
                      },
                      { id: "audio", label: `VN (${audioMedia.length})` },
                      {
                        id: "document",
                        label: `Dokumen (${docMedia.length})`,
                      },
                      {
                        id: "links",
                        label: `Tautan (${profile.links.length})`,
                      },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setMediaSubTab(sub.id)}
                      className={
                        mediaSubTab === sub.id
                          ? "shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                          : "shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      }
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>

                {mediaSubTab === "visual" &&
                  (visualMedia.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {visualMedia.map((item) =>
                        item.messageType === "image" ? (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              setLightboxMedia({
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
                    <div className="flex flex-col items-center py-10 text-xs text-zinc-500">
                      <ImageIcon className="mb-1.5 h-5 w-5 opacity-40" />
                      <p>Belum ada foto atau video tersimpan.</p>
                    </div>
                  ))}

                {mediaSubTab === "audio" &&
                  (audioMedia.length > 0 ? (
                    <div className="space-y-2">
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
                    <p className="py-10 text-center text-xs text-zinc-500">
                      Belum ada voice note di percakapan ini.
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
                          className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900"
                        >
                          <div className="flex min-w-0 items-center gap-2">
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
                    <p className="py-10 text-center text-xs text-zinc-500">
                      Belum ada dokumen tersimpan.
                    </p>
                  ))}

                {mediaSubTab === "links" &&
                  (profile.links.length > 0 ? (
                    <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                      {profile.links.map((linkItem, idx) => (
                        <a
                          key={`${linkItem.messageId}-${idx}`}
                          href={linkItem.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start justify-between gap-2 px-3 py-2.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 break-all font-medium text-[#007aff] dark:text-[#0a84ff]">
                              <Link2 className="h-3.5 w-3.5 shrink-0" />
                              <span>{linkItem.url}</span>
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-[10px] text-zinc-500">
                              {formatDateTimeId(linkItem.createdAt)} ·{" "}
                              {linkItem.context}
                            </p>
                          </div>
                          <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="py-10 text-center text-xs text-zinc-500">
                      Belum ada tautan yang dikirim di percakapan ini.
                    </p>
                  ))}
              </div>
            )}

            {activeTab === "starred" &&
              (profile.starredMessages.length > 0 ? (
                <div className="space-y-2">
                  {profile.starredMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-2xl border border-zinc-200 p-3 text-xs dark:border-zinc-800"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                          {formatSenderName(msg.senderType, displayName)}
                        </span>
                        <span>{formatDateTimeId(msg.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-xs">
                        {msg.body.trim() ||
                          msg.mediaFileName ||
                          `[${msg.messageType}]`}
                      </p>
                      <div className="mt-2 flex items-center justify-end gap-2">
                        {context === "chat" && onJumpToMessage && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenChange(false);
                              onJumpToMessage(msg.id);
                            }}
                            className="cursor-pointer text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                          >
                            Lihat di Chat
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => {
                            void handleUnstarMessage(msg.id);
                          }}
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
                <p className="py-10 text-center text-xs text-zinc-500">
                  Belum ada pesan berbintang.
                </p>
              ))}

            {activeTab === "orders" &&
              (profile.orders.length > 0 ? (
                <div className="space-y-2">
                  {profile.orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-zinc-200 p-3 text-xs dark:border-zinc-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold">
                            {ord.bookingCode}
                          </span>
                          <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {ord.statusLabel}
                          </span>
                        </div>
                        <Link
                          href={`/orders/${ord.id}/invoice`}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          <FileText className="h-3 w-3" />
                          <span>Invoice</span>
                        </Link>
                      </div>
                      <p className="mt-1 font-medium">{ord.unitSummary}</p>
                      <p className="text-[11px] text-zinc-500">
                        {ord.branchName} · {formatDateTimeId(ord.startAt)} s/d{" "}
                        {formatDateTimeId(ord.endAt)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
                        <span>
                          Total: <strong>{formatRupiah(ord.totalAmount)}</strong>
                        </span>
                        <span>
                          Bayar: <strong>{formatRupiah(ord.paidAmount)}</strong>
                        </span>
                        {ord.remainingAmount > 0 && (
                          <span className="text-amber-600 dark:text-amber-400">
                            Sisa:{" "}
                            <strong>{formatRupiah(ord.remainingAmount)}</strong>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-10 text-center text-xs text-zinc-500">
                  Belum ada riwayat transaksi.
                </p>
              ))}
          </div>
        ) : null}
      </FormSheet>

      <ChatImageLightbox
        media={lightboxMedia}
        onClose={() => setLightboxMedia(null)}
      />
    </>
  );
}
