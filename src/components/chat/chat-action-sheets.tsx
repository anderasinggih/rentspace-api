"use client";

import { FormEvent } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatRupiah } from "@/lib/format";
import type {
  WaConversationDetailView,
  WaMessageView,
} from "@/services/whatsapp.service";
import { stripPreviewMarkup } from "./chat-helpers";

interface ChatInvoiceSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  orders: WaConversationDetailView["customerOrders"];
  selectedOrderId: string;
  sendingInvoice: boolean;
  onSelectOrder: (orderId: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function ChatInvoiceSheet({
  isOpen,
  onOpenChange,
  orders,
  selectedOrderId,
  sendingInvoice,
  onSelectOrder,
  onSubmit,
}: ChatInvoiceSheetProps) {
  return (
    <FormSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Kirim Invoice & QRIS"
      subtitle="Pilih order untuk mengirim ringkasan tagihan + gambar QRIS Dinamis."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="text-xs text-zinc-500 dark:text-zinc-400">
            Transaksi
          </label>
          <select
            required
            value={selectedOrderId}
            onChange={(event) => onSelectOrder(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
          >
            {orders.map((order) => (
              <option key={order.id} value={order.id}>
                {order.bookingCode} · {order.statusLabel} · Sisa{" "}
                {formatRupiah(
                  Math.max(0, order.totalAmount - order.paidAmount)
                )}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            onPress={() => onOpenChange(false)}
            className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            Batal
          </Button>
          <Button
            type="submit"
            isDisabled={sendingInvoice || !selectedOrderId}
            className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {sendingInvoice ? "Mengirim..." : "Kirim"}
          </Button>
        </div>
      </form>
    </FormSheet>
  );
}

interface ChatDeleteMessageSheetProps {
  target: WaMessageView | null;
  deleting: boolean;
  onClose: () => void;
  onDelete: (scope: "me" | "everyone") => void;
}

export function ChatDeleteMessageSheet({
  target,
  deleting,
  onClose,
  onDelete,
}: ChatDeleteMessageSheetProps) {
  return (
    <FormSheet
      isOpen={target !== null}
      onOpenChange={(open) => {
        if (!open && !deleting) {
          onClose();
        }
      }}
      title="Hapus Pesan"
      subtitle="Pilih apakah pesan hanya dihapus di dashboard atau juga ditarik dari WhatsApp pelanggan."
    >
      {target && (
        <div className="space-y-4">
          <div className="rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3.5 py-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-black dark:text-zinc-300">
            <p className="line-clamp-3 break-words">
              {target.body.trim()
                ? stripPreviewMarkup(target.body)
                : target.mediaFileName ?? `[${target.messageType}]`}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {target.direction === "outbound" && Boolean(target.externalId) && (
              <Button
                type="button"
                isDisabled={deleting}
                onPress={() => onDelete("everyone")}
                className="w-full cursor-pointer rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-red-600"
              >
                {deleting ? "Menghapus..." : "Hapus untuk Semua Orang"}
              </Button>
            )}

            <Button
              type="button"
              isDisabled={deleting}
              onPress={() => onDelete("me")}
              className="w-full cursor-pointer rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 data-[disabled]:opacity-50 dark:bg-red-500 dark:hover:bg-red-600"
            >
              {deleting ? "Menghapus..." : "Hapus untuk Saya"}
            </Button>

            {!(
              target.direction === "outbound" && Boolean(target.externalId)
            ) && (
              <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
                Hapus untuk semua orang hanya tersedia untuk pesan keluar yang
                sudah terkirim ke WhatsApp.
              </p>
            )}

            <Button
              type="button"
              isDisabled={deleting}
              onPress={onClose}
              className="w-full cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
          </div>
        </div>
      )}
    </FormSheet>
  );
}
