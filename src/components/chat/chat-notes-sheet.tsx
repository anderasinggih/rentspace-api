"use client";

import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatRupiah } from "@/lib/format";
import type {
  WaConversationDetailView,
  WaConversationSummaryView,
} from "@/services/whatsapp.service";

interface ChatNotesSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  detail: WaConversationDetailView | null;
  onSaved: (
    detail: WaConversationDetailView,
    conversations: WaConversationSummaryView[]
  ) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

function NotesForm({
  detail,
  onSaved,
  onNotify,
  onClose,
}: {
  detail: WaConversationDetailView;
  onSaved: (
    detail: WaConversationDetailView,
    conversations: WaConversationSummaryView[]
  ) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState(detail.conversation.adminNotes ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(
        `/api/whatsapp/conversations/${detail.conversation.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ adminNotes: notes }),
        }
      );
      const payload = (await response.json()) as {
        error?: string;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!response.ok || !payload.detail || !payload.conversations) {
        onNotify("error", payload.error ?? "Gagal menyimpan catatan admin.");
        return;
      }
      onSaved(payload.detail, payload.conversations);
      onNotify("ok", "Catatan admin disimpan.");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Catatan Internal Admin (tidak terlihat pelanggan)
          </label>
          <textarea
            rows={4}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Tulis catatan khusus, preferensi unit, riwayat jaminan, dll..."
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2.5 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            onPress={onClose}
            className="cursor-pointer rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium dark:border-zinc-700"
          >
            Tutup
          </Button>
          <Button
            type="submit"
            isDisabled={saving}
            className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {saving ? "Menyimpan..." : "Simpan Catatan"}
          </Button>
        </div>
      </form>

      {detail.customerProfile && (
        <div className="space-y-2 rounded-2xl border border-zinc-200 bg-[#f5f5f7] p-3.5 text-xs dark:border-zinc-800 dark:bg-black">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">Data CRM Penyewa</p>
            <Link
              href="/customers"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
            >
              <span>Buka CRM</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
          <dl className="grid grid-cols-1 gap-1.5 text-[11px]">
            <div>
              <dt className="text-zinc-500">Nama KTP</dt>
              <dd className="font-medium">{detail.customerProfile.fullNameKtp}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Nomor HP & Email</dt>
              <dd className="font-mono">
                {detail.customerProfile.phone} · {detail.customerProfile.email}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Alamat</dt>
              <dd>{detail.customerProfile.address}</dd>
            </div>
          </dl>
        </div>
      )}

      {detail.customerOrders.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold">Riwayat Pesanan</p>
          <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {detail.customerOrders.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-mono font-semibold">{order.bookingCode}</p>
                  <p className="text-[11px] text-zinc-500">
                    {order.statusLabel} · Total {formatRupiah(order.totalAmount)}
                  </p>
                </div>
                <Link
                  href={`/orders/${order.id}/invoice`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
                >
                  <FileText className="h-3 w-3" />
                  <span>Invoice</span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ChatNotesSheet({
  isOpen,
  onOpenChange,
  detail,
  onSaved,
  onNotify,
}: ChatNotesSheetProps) {
  return (
    <FormSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Catatan & Info Pelanggan"
      subtitle="Simpan catatan internal chat dan pantau data CRM."
    >
      {detail && (
        <NotesForm
          key={`${detail.conversation.id}:${detail.conversation.adminNotes ?? ""}`}
          detail={detail}
          onSaved={onSaved}
          onNotify={onNotify}
          onClose={() => onOpenChange(false)}
        />
      )}
    </FormSheet>
  );
}
