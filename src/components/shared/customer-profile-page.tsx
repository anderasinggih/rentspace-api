"use client";

import {
  ArrowLeft,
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
  RefreshCw,
  Search,
  Star,
  Tag,
  Type,
  UserCheck,
  UserPlus,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import {
  getLabelDotClass,
  getLabelToneClass,
} from "@/components/chat/chat-label-utils";
import { ChatImageLightbox } from "@/components/chat/chat-media-content";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { ChatFontSize } from "@/services/admin-preference.service";
import type { CustomerFullProfileView } from "@/services/customer-profile.service";
import { CustomerAvatar } from "./customer-avatar";

interface CustomerProfilePageProps {
  initialProfile: CustomerFullProfileView;
  initialChatFontSize: ChatFontSize;
  backHref: string;
  backLabel: string;
}

const CHAT_FONT_SIZE_CHOICES: Array<{ id: ChatFontSize; label: string }> = [
  { id: "xs", label: "Kecil" },
  { id: "sm", label: "Standar" },
  { id: "md", label: "Besar" },
  { id: "lg", label: "Ekstra" },
];

type SectionTab = "orders" | "media" | "starred";
type MediaSubTab = "visual" | "audio" | "document" | "links";

const CRM_STATUS_LABEL: Record<string, string> = {
  active: "Aktif",
  vip: "VIP",
  blacklisted: "Blacklist",
};

const CRM_STATUS_CLASS: Record<string, string> = {
  active:
    "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  vip: "bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  blacklisted:
    "bg-red-500/12 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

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

export function CustomerProfilePage({
  initialProfile,
  initialChatFontSize,
  backHref,
  backLabel,
}: CustomerProfilePageProps) {
  const [profile, setProfile] = useState(initialProfile);
  const [chatFontSize, setChatFontSize] =
    useState<ChatFontSize>(initialChatFontSize);
  const [savingFontSize, setSavingFontSize] = useState(false);
  const [activeTab, setActiveTab] = useState<SectionTab>("orders");
  const [mediaSubTab, setMediaSubTab] = useState<MediaSubTab>("visual");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [busyAction, setBusyAction] = useState(false);
  const [syncingAvatar, setSyncingAvatar] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const [editingChatNotes, setEditingChatNotes] = useState(false);
  const [chatNotes, setChatNotes] = useState(
    initialProfile.conversation?.adminNotes ?? ""
  );
  const [savingNotes, setSavingNotes] = useState(false);

  const [editingCrm, setEditingCrm] = useState(false);
  const [crmName, setCrmName] = useState(
    initialProfile.customer?.fullNameKtp ??
      initialProfile.conversation?.displayName ??
      ""
  );
  const [crmPhone, setCrmPhone] = useState(
    initialProfile.customer?.phone ??
      (initialProfile.conversation?.phone.startsWith("08")
        ? initialProfile.conversation.phone
        : "")
  );
  const [crmEmail, setCrmEmail] = useState(
    initialProfile.customer?.email ?? ""
  );
  const [crmAddress, setCrmAddress] = useState(
    initialProfile.customer?.address ?? ""
  );
  const [crmStatus, setCrmStatus] = useState<"active" | "vip" | "blacklisted">(
    initialProfile.customer?.status ?? "active"
  );
  const [crmNotes, setCrmNotes] = useState(
    initialProfile.customer?.notes ?? ""
  );
  const [savingCrm, setSavingCrm] = useState(false);

  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    caption: string;
  } | null>(null);

  async function reloadProfile() {
    const qs = profile.conversation
      ? `conversationId=${profile.conversation.id}`
      : profile.customer
        ? `customerId=${profile.customer.id}`
        : "";
    if (!qs) {
      return;
    }
    const response = await fetch(`/api/customers/profile?${qs}`, {
      cache: "no-store",
    });
    const payload = (await response.json()) as {
      profile?: CustomerFullProfileView;
    };
    if (response.ok && payload.profile) {
      setProfile(payload.profile);
      setChatNotes(payload.profile.conversation?.adminNotes ?? "");
      if (payload.profile.customer) {
        setCrmName(payload.profile.customer.fullNameKtp);
        setCrmPhone(payload.profile.customer.phone);
        setCrmEmail(payload.profile.customer.email);
        setCrmAddress(payload.profile.customer.address);
        setCrmStatus(payload.profile.customer.status);
        setCrmNotes(payload.profile.customer.notes ?? "");
      }
    }
  }

  async function patchConversation(
    patch: Record<string, unknown>,
    okText: string
  ) {
    if (!profile.conversation) {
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
      await reloadProfile();
      setFeedback({ type: "ok", text: okText });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSyncAvatar() {
    if (!profile.conversation) {
      return;
    }
    setSyncingAvatar(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${profile.conversation.id}/avatar`,
        { method: "POST" }
      );
      const payload = (await response.json()) as {
        avatarUrl?: string | null;
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal menyinkronkan foto profil WA.",
        });
        return;
      }
      await reloadProfile();
      setFeedback({
        type: "ok",
        text: payload.avatarUrl
          ? "Foto profil WhatsApp berhasil disinkronkan."
          : "Foto profil disembunyikan oleh pengaturan privasi kontak.",
      });
    } finally {
      setSyncingAvatar(false);
    }
  }

  async function handleToggleLabel(labelId: number) {
    if (!profile.conversation) {
      return;
    }
    const next = new Set(profile.conversation.labels.map((item) => item.id));
    if (next.has(labelId)) {
      next.delete(labelId);
    } else {
      next.add(labelId);
    }
    await patchConversation(
      { labelIds: Array.from(next) },
      "Grup pelanggan diperbarui."
    );
  }

  async function handleSaveChatNotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile.conversation) {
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
          text: payload.error ?? "Gagal menyimpan catatan.",
        });
        return;
      }
      setEditingChatNotes(false);
      await reloadProfile();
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
      const isEdit = Boolean(profile.customer);
      const response = await fetch("/api/customers", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: profile.customer?.id,
          conversationId: !isEdit ? profile.conversation?.id : undefined,
          fullNameKtp: crmName,
          phone: crmPhone,
          email: crmEmail,
          address: crmAddress,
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
      await reloadProfile();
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

  async function handleUnstar(messageId: number) {
    setBusyAction(true);
    try {
      const response = await fetch(`/api/whatsapp/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isStarred: false }),
      });
      if (response.ok) {
        await reloadProfile();
      }
    } finally {
      setBusyAction(false);
    }
  }

  const displayName =
    profile.customer?.fullNameKtp ??
    profile.conversation?.displayName ??
    profile.conversation?.phone ??
    "Profil Pelanggan";

  const displayPhone =
    profile.customer?.phone ?? profile.conversation?.phone ?? "-";

  const assignedLabelIds = new Set(
    (profile.conversation?.labels ?? []).map((item) => item.id)
  );

  const filteredOrders = profile.orders.filter((ord) => {
    if (orderStatusFilter === "active") {
      if (ord.statusCode === "completed" || ord.statusCode === "cancel") {
        return false;
      }
    } else if (
      orderStatusFilter !== "all" &&
      ord.statusCode !== orderStatusFilter
    ) {
      return false;
    }
    const q = orderSearch.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return (
      ord.bookingCode.toLowerCase().includes(q) ||
      ord.unitSummary.toLowerCase().includes(q) ||
      ord.branchName.toLowerCase().includes(q) ||
      ord.statusLabel.toLowerCase().includes(q)
    );
  });

  const visualMedia = profile.mediaItems.filter(
    (item) => item.messageType === "image" || item.messageType === "video"
  );
  const audioMedia = profile.mediaItems.filter(
    (item) => item.messageType === "audio"
  );
  const docMedia = profile.mediaItems.filter(
    (item) => item.messageType === "document"
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{backLabel}</span>
        </Link>

        {profile.conversation && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              isDisabled={syncingAvatar}
              onPress={() => {
                void handleSyncAvatar();
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
            >
              <RefreshCw
                className={
                  syncingAvatar
                    ? "h-3.5 w-3.5 animate-spin"
                    : "h-3.5 w-3.5"
                }
              />
              <span>Foto WA</span>
            </Button>

            <Button
              type="button"
              isDisabled={busyAction}
              onPress={() => {
                const nextPin = !profile.conversation!.isPinned;
                void patchConversation(
                  { isPinned: nextPin },
                  nextPin ? "Chat disematkan." : "Pin dilepas."
                );
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
            >
              {profile.conversation.isPinned ? (
                <PinOff className="h-3.5 w-3.5 text-[#007aff] dark:text-[#0a84ff]" />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
              <span>
                {profile.conversation.isPinned ? "Lepas Pin" : "Pin Chat"}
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
                void patchConversation(
                  { mode: nextMode },
                  nextMode === "ai_auto"
                    ? "AI Auto diaktifkan."
                    : "Chat diambil alih Admin."
                );
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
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
                void patchConversation(
                  { isMarkedUnread: true },
                  "Ditandai belum dibaca."
                );
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:bg-zinc-800"
            >
              <MailWarning className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Belum Dibaca</span>
            </Button>

            <Link
              href={`/chat?conversationId=${profile.conversation.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Buka Chat</span>
            </Link>
          </div>
        )}
      </div>

      {feedback && (
        <p
          className={
            feedback.type === "error"
              ? "rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              : "rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {feedback.text}
        </p>
      )}

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            {profile.conversation?.avatarUrl ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxMedia({
                    url: profile.conversation!.avatarUrl!,
                    caption: displayName,
                  })
                }
                aria-label={`Lihat foto profil ${displayName}`}
                className="shrink-0 cursor-pointer rounded-full transition-opacity hover:opacity-85"
              >
                <CustomerAvatar
                  name={displayName}
                  avatarUrl={profile.conversation.avatarUrl}
                  size="lg"
                />
              </button>
            ) : (
              <CustomerAvatar
                name={displayName}
                avatarUrl={profile.conversation?.avatarUrl}
                size="lg"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight">
                  {displayName}
                </h2>
                {profile.customer && profile.customer.status !== "active" && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${CRM_STATUS_CLASS[profile.customer.status]}`}
                  >
                    {CRM_STATUS_LABEL[profile.customer.status]}
                  </span>
                )}
              </div>
              <p className="mt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                {displayPhone}
                {profile.customer?.email ? ` · ${profile.customer.email}` : ""}
              </p>
              {profile.customer?.address && (
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {profile.customer.address}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-black">
              <p className="text-[10px] text-zinc-500">Total Order</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums">
                {profile.stats.totalOrders}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-black">
              <p className="text-[10px] text-zinc-500">Selesai / Aktif</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums">
                {profile.stats.completedOrders} / {profile.stats.activeOrders}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-black">
              <p className="text-[10px] text-zinc-500">Total Belanja</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatRupiah(profile.stats.totalSpent)}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-black">
              <p className="text-[10px] text-zinc-500">Sisa Tagihan</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums">
                {formatRupiah(profile.stats.unpaidTotal)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold">Data CRM Penyewa</p>
              <button
                type="button"
                onClick={() => setEditingCrm((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
              >
                {profile.customer ? (
                  <Pencil className="h-3.5 w-3.5" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>
                  {editingCrm
                    ? "Batal"
                    : profile.customer
                      ? "Edit CRM"
                      : "Simpan ke CRM"}
                </span>
              </button>
            </div>

            {editingCrm ? (
              <form onSubmit={handleSaveCrm} className="space-y-3">
                <input
                  type="text"
                  required
                  value={crmName}
                  onChange={(event) => setCrmName(event.target.value)}
                  placeholder="Nama Lengkap sesuai KTP"
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="tel"
                    required
                    pattern="^08[0-9]{8,13}$"
                    value={crmPhone}
                    onChange={(event) => setCrmPhone(event.target.value)}
                    placeholder="Nomor WA (08...)"
                    className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-black"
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
                <select
                  value={crmStatus}
                  onChange={(event) =>
                    setCrmStatus(
                      event.target.value as "active" | "vip" | "blacklisted"
                    )
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                >
                  <option value="active">Aktif</option>
                  <option value="vip">VIP</option>
                  <option value="blacklisted">Blacklist</option>
                </select>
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
                    className="cursor-pointer rounded-xl border border-zinc-300 px-3.5 py-1.5 text-xs dark:border-zinc-700"
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    isDisabled={savingCrm}
                    className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-1.5 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                  >
                    {savingCrm ? "Menyimpan..." : "Simpan CRM"}
                  </Button>
                </div>
              </form>
            ) : profile.customer ? (
              <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-[10px] text-zinc-500">Nama KTP</dt>
                  <dd className="mt-0.5 font-medium">
                    {profile.customer.fullNameKtp}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-zinc-500">Nomor Telepon</dt>
                  <dd className="mt-0.5 font-mono">{profile.customer.phone}</dd>
                </div>
                <div>
                  <dt className="text-[10px] text-zinc-500">Email</dt>
                  <dd className="mt-0.5 break-all">{profile.customer.email}</dd>
                </div>
                <div className="sm:col-span-3">
                  <dt className="text-[10px] text-zinc-500">Alamat Lengkap</dt>
                  <dd className="mt-0.5">{profile.customer.address}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[10px] text-zinc-500">Catatan CRM</dt>
                  <dd className="mt-0.5">{profile.customer.notes ?? "-"}</dd>
                </div>
                <div>
                  <dt className="text-[10px] text-zinc-500">Bergabung Sejak</dt>
                  <dd className="mt-0.5">
                    {formatDateTimeId(profile.customer.createdAt)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-zinc-500">
                Kontak WhatsApp ini belum terdaftar di CRM. Klik{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  Simpan ke CRM
                </strong>{" "}
                untuk menyimpan data KTP penyewa.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {profile.conversation && (
            <>
              <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
                <p className="mb-2.5 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Tag className="h-3.5 w-3.5" />
                  <span>Marking Grup & Label</span>
                </p>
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
                    <p className="text-xs text-zinc-500">
                      Belum ada grup pelanggan.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold">Catatan Internal Chat</p>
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
                          ? "Edit"
                          : "Tambah"}
                    </span>
                  </button>
                </div>

                {editingChatNotes ? (
                  <form onSubmit={handleSaveChatNotes} className="space-y-2">
                    <textarea
                      rows={3}
                      value={chatNotes}
                      onChange={(event) => setChatNotes(event.target.value)}
                      placeholder="Catatan khusus admin..."
                      className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        onPress={() => setEditingChatNotes(false)}
                        className="cursor-pointer rounded-xl border border-zinc-300 px-3 py-1 text-xs dark:border-zinc-700"
                      >
                        Batal
                      </Button>
                      <Button
                        type="submit"
                        isDisabled={savingNotes}
                        className="cursor-pointer rounded-xl bg-[#007aff] px-3.5 py-1 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
                      >
                        {savingNotes ? "..." : "Simpan"}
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

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Type className="h-3.5 w-3.5 text-zinc-500" />
                    <span>Ukuran Teks Chat</span>
                  </p>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    Akun ini
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {CHAT_FONT_SIZE_CHOICES.map((opt) => {
                    const active = chatFontSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={savingFontSize}
                        onClick={() => {
                          setChatFontSize(opt.id);
                          setSavingFontSize(true);
                          setFeedback(null);
                          void fetch("/api/admin/preferences", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ chatFontSize: opt.id }),
                          })
                            .then(async (res) => {
                              if (!res.ok) {
                                const payload = (await res
                                  .json()
                                  .catch(() => ({}))) as { error?: string };
                                setFeedback({
                                  type: "error",
                                  text:
                                    payload.error ??
                                    "Gagal menyimpan ukuran teks chat.",
                                });
                                return;
                              }
                              setFeedback({
                                type: "ok",
                                text: `Ukuran teks chat diatur ke ${opt.label}.`,
                              });
                            })
                            .finally(() => {
                              setSavingFontSize(false);
                            });
                        }}
                        className={
                          active
                            ? "cursor-pointer rounded-xl bg-zinc-900 px-2 py-2 text-[11px] font-semibold text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950"
                            : "cursor-pointer rounded-xl border border-zinc-200 px-2 py-2 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        }
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                {
                  id: "orders",
                  label: `Riwayat Transaksi (${profile.orders.length})`,
                },
                {
                  id: "media",
                  label: `Media, VN & Link (${profile.mediaItems.length + profile.links.length})`,
                },
                {
                  id: "starred",
                  label: `Pesan Berbintang (${profile.starredMessages.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={
                  activeTab === tab.id
                    ? "shrink-0 cursor-pointer whitespace-nowrap rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "orders" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-1.5 dark:border-zinc-700 dark:bg-black">
                <Search className="h-3.5 w-3.5 text-zinc-400" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(event) => setOrderSearch(event.target.value)}
                  placeholder="Cari kode / unit..."
                  className="w-36 bg-transparent text-xs focus:outline-none sm:w-44"
                />
              </div>
              <select
                value={orderStatusFilter}
                onChange={(event) => setOrderStatusFilter(event.target.value)}
                className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="all">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="completed">Selesai</option>
                <option value="cancel">Dibatalkan</option>
              </select>
            </div>
          )}
        </div>

        {activeTab === "orders" && (
          <>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 md:hidden">
              {filteredOrders.map((ord) => (
                <div key={ord.id} className="space-y-2 px-4 py-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono font-semibold">
                        {ord.bookingCode}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {ord.statusLabel}
                      </span>
                    </div>
                    <Link
                      href={`/orders/${ord.id}/invoice`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      <FileText className="h-3 w-3" />
                      <span>Invoice</span>
                    </Link>
                  </div>

                  <p className="font-medium text-zinc-800 dark:text-zinc-200">
                    {ord.unitSummary} · {ord.branchName}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {formatDateTimeId(ord.startAt)} — {formatDateTimeId(ord.endAt)}
                  </p>
                  <div className="flex items-center justify-between pt-0.5 tabular-nums">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Total {formatRupiah(ord.totalAmount)} · Masuk{" "}
                      {formatRupiah(ord.paidAmount)}
                    </span>
                    {ord.remainingAmount > 0 ? (
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        Sisa {formatRupiah(ord.remainingAmount)}
                      </span>
                    ) : (
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        Lunas
                      </span>
                    )}
                  </div>
                </div>
              ))}
              {filteredOrders.length === 0 && (
                <p className="px-4 py-10 text-center text-xs text-zinc-500">
                  Belum ada riwayat transaksi yang cocok.
                </p>
              )}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#f5f5f7] text-[11px] font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-black/60 dark:text-zinc-400">
                    <th className="px-4 py-3">Kode Booking</th>
                    <th className="px-4 py-3">Unit & Cabang</th>
                    <th className="px-4 py-3">Jadwal Sewa</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total & Bayar</th>
                    <th className="px-4 py-3 text-right">Sisa</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {filteredOrders.map((ord) => (
                    <tr
                      key={ord.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                    >
                      <td className="px-4 py-3 align-top">
                        <p className="font-mono font-semibold">
                          {ord.bookingCode}
                        </p>
                        <p className="mt-0.5 text-[10px] text-zinc-500">
                          {ord.source === "whatsapp" ? "WhatsApp AI" : "Admin Web"}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium">{ord.unitSummary}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {ord.branchName}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-[11px] text-zinc-600 dark:text-zinc-300">
                        <p>{formatDateTimeId(ord.startAt)}</p>
                        <p className="text-zinc-500">
                          s/d {formatDateTimeId(ord.endAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                        {ord.statusLabel}
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums">
                        <p className="font-semibold">
                          {formatRupiah(ord.totalAmount)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                          Bayar {formatRupiah(ord.paidAmount)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums">
                        {ord.remainingAmount > 0 ? (
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            {formatRupiah(ord.remainingAmount)}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            Lunas
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <Link
                          href={`/orders/${ord.id}/invoice`}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Invoice</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {filteredOrders.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-12 text-center text-xs text-zinc-500"
                      >
                        Belum ada riwayat transaksi yang cocok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === "media" && (
          <div className="space-y-4 p-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  {
                    id: "visual",
                    label: `Foto & Video (${visualMedia.length})`,
                  },
                  { id: "audio", label: `Voice Note (${audioMedia.length})` },
                  { id: "document", label: `Dokumen (${docMedia.length})` },
                  { id: "links", label: `Tautan (${profile.links.length})` },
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
              (profile.links.length > 0 ? (
                <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                  {profile.links.map((linkItem, idx) => (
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
                          {formatDateTimeId(linkItem.createdAt)} ·{" "}
                          {linkItem.context}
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
        )}

        {activeTab === "starred" && (
          <div className="p-4">
            {profile.starredMessages.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {profile.starredMessages.map((msg) => (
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
                      {msg.body.trim() ||
                        msg.mediaFileName ||
                        `[${msg.messageType}]`}
                    </p>
                    <div className="mt-2.5 flex items-center justify-end gap-3">
                      {profile.conversation && (
                        <Link
                          href={`/chat?conversationId=${profile.conversation.id}&messageId=${msg.id}`}
                          className="text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                        >
                          Lihat di Chat
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => {
                          void handleUnstar(msg.id);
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
              <p className="py-12 text-center text-xs text-zinc-500">
                Belum ada pesan berbintang.
              </p>
            )}
          </div>
        )}
      </div>

      <ChatImageLightbox
        media={lightboxMedia}
        onClose={() => setLightboxMedia(null)}
      />
    </div>
  );
}
