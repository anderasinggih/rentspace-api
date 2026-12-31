"use client";

import jsQR from "jsqr";
import { Plus, QrCode, ScanText, Trash2, Upload } from "lucide-react";
import { ChangeEvent, FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";

interface PaymentMethodRow {
  id: number;
  code: string;
  name: string;
  accountInfo: string;
  isActive: boolean;
  sortOrder: number;
}

interface StaticQrisInfo {
  payload: string;
  merchantName: string;
  merchantCity: string;
}

interface PaymentsSettingsPanelProps {
  initialMethods: PaymentMethodRow[];
  initialStaticQris: StaticQrisInfo | null;
  initialStaticQrisError?: string | null;
  initialOcrAutoValidate: boolean;
  initialOcrMaxAutoAmount: number;
}

async function decodeQrFileToString(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Gambar QRIS gagal dibaca."));
      element.src = objectUrl;
    });

    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas tidak tersedia pada browser ini.");
    }

    context.drawImage(img, 0, 0, width, height);
    const imageData = context.getImageData(0, 0, width, height);
    const decoded = jsQR(imageData.data, width, height, {
      inversionAttempts: "attemptBoth",
    });

    if (!decoded || !decoded.data.trim()) {
      throw new Error(
        "QR code tidak terbaca dari gambar. Pastikan gambar jelas atau tempel string QRIS secara manual."
      );
    }

    return decoded.data.trim();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function PaymentsSettingsPanel({
  initialMethods,
  initialStaticQris,
  initialStaticQrisError = null,
  initialOcrAutoValidate,
  initialOcrMaxAutoAmount,
}: PaymentsSettingsPanelProps) {
  const [methods, setMethods] = useState(initialMethods);
  const [ocrAutoValidate, setOcrAutoValidate] = useState(
    initialOcrAutoValidate
  );
  const [savingOcrToggle, setSavingOcrToggle] = useState(false);
  const [ocrMaxAutoAmount, setOcrMaxAutoAmount] = useState(
    String(initialOcrMaxAutoAmount)
  );
  const [savingMaxAuto, setSavingMaxAuto] = useState(false);
  const [staticQris, setStaticQris] = useState<StaticQrisInfo | null>(
    initialStaticQris
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [qrisSheetOpen, setQrisSheetOpen] = useState(false);
  const [qrisPayloadInput, setQrisPayloadInput] = useState(
    initialStaticQris?.payload ?? ""
  );
  const [decodingImage, setDecodingImage] = useState(false);
  const [savingQris, setSavingQris] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAccountInfo, setNewAccountInfo] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialStaticQrisError);

  async function handleSave(method: PaymentMethodRow) {
    setError(null);
    setFeedback(null);
    setSavingId(method.id);

    try {
      const response = await fetch("/api/settings/dictionaries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: method.id,
          name: method.name,
          accountInfo: method.accountInfo,
          isActive: method.isActive,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        methods?: PaymentMethodRow[];
      };
      if (!response.ok) {
        setError(data.error ?? "Gagal memperbarui metode pembayaran.");
        return;
      }
      if (data.methods) {
        setMethods(data.methods);
      }
      setFeedback(`Metode "${method.name}" diperbarui.`);
    } finally {
      setSavingId(null);
    }
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setAdding(true);

    try {
      const response = await fetch("/api/settings/dictionaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          accountInfo: newAccountInfo,
          isActive: true,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        methods?: PaymentMethodRow[];
      };
      if (!response.ok) {
        setError(data.error ?? "Gagal menambah metode pembayaran.");
        return;
      }
      if (data.methods) {
        setMethods(data.methods);
      }
      setNewName("");
      setNewAccountInfo("");
      setSheetOpen(false);
      setFeedback("Metode pembayaran baru ditambahkan.");
    } finally {
      setAdding(false);
    }
  }

  async function handleQrisFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setError(null);
    setFeedback(null);
    setDecodingImage(true);
    try {
      const decoded = await decodeQrFileToString(file);
      setQrisPayloadInput(decoded);
      setFeedback("Gambar QRIS berhasil didecode. Klik Simpan untuk mengaktifkan.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membaca gambar QRIS."
      );
    } finally {
      setDecodingImage(false);
      event.target.value = "";
    }
  }

  async function handleSaveStaticQris(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingQris(true);

    try {
      const response = await fetch("/api/settings/qris", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: qrisPayloadInput }),
      });
      const data = (await response.json()) as {
        error?: string;
        qris?: StaticQrisInfo;
      };
      if (!response.ok || !data.qris) {
        setError(data.error ?? "Gagal menyimpan QRIS statis.");
        return;
      }
      setStaticQris(data.qris);
      setQrisPayloadInput(data.qris.payload);
      setQrisSheetOpen(false);
      setFeedback(
        `QRIS Statis (${data.qris.merchantName}) aktif dan siap dipakai untuk QRIS Dinamis.`
      );
    } finally {
      setSavingQris(false);
    }
  }

  async function handleToggleOcrAutoValidate(nextValue: boolean) {
    setError(null);
    setFeedback(null);
    setOcrAutoValidate(nextValue);
    setSavingOcrToggle(true);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settingKey: "ocr_auto_validate_payment",
          value: nextValue ? "1" : "0",
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setOcrAutoValidate(!nextValue);
        setError(data.error ?? "Gagal mengubah pengaturan OCR.");
        return;
      }
      setFeedback(
        nextValue
          ? "Mode Auto-Validasi OCR aktif (order otomatis lunas/DP jika 4 field bukti cocok)."
          : "Mode Semi-Otomatis OCR aktif (AI cek 4 field & lapor Grup Admin untuk /validate)."
      );
    } finally {
      setSavingOcrToggle(false);
    }
  }

  async function handleSaveOcrMaxAutoAmount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);

    const parsed = Number.parseInt(ocrMaxAutoAmount.trim(), 10);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setError("Batas maksimal auto-validasi harus berupa angka bulat >= 0.");
      return;
    }

    setSavingMaxAuto(true);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settingKey: "ocr_auto_validate_max_amount",
          value: String(parsed),
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Gagal menyimpan batas maksimal auto-validasi.");
        return;
      }
      setOcrMaxAutoAmount(String(parsed));
      setFeedback(
        parsed === 0
          ? "Batas nominal auto-validasi dihapus (tanpa batas, forensik anti-edit tetap aktif)."
          : `Batas maksimal auto-validasi disimpan: Rp ${parsed.toLocaleString("id-ID")}.`
      );
    } finally {
      setSavingMaxAuto(false);
    }
  }

  async function handleDeleteStaticQris() {
    setError(null);
    setFeedback(null);
    setSavingQris(true);
    try {
      const response = await fetch("/api/settings/qris", { method: "DELETE" });
      if (!response.ok) {
        setError("Gagal menghapus QRIS statis.");
        return;
      }
      setStaticQris(null);
      setQrisPayloadInput("");
      setFeedback("QRIS statis dihapus.");
    } finally {
      setSavingQris(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}
      {feedback && (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {feedback}
        </p>
      )}

      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            <QrCode className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold">
                QRIS Statis (Sumber QRIS Dinamis)
              </h2>
              <span
                className={
                  staticQris
                    ? "rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                    : "rounded-full bg-zinc-200 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                }
              >
                {staticQris ? "Aktif" : "Belum Diatur"}
              </span>
            </div>
            {staticQris ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Merchant:{" "}
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {staticQris.merchantName}
                </span>{" "}
                ({staticQris.merchantCity}) — siap dikonversi ke nominal order secara otomatis.
              </p>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Upload gambar QRIS statis toko Anda agar invoice & WhatsApp Bot dapat menghasilkan QRIS Dinamis sesuai nominal tagihan.
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {staticQris && (
            <Button
              type="button"
              isDisabled={savingQris}
              onPress={handleDeleteStaticQris}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus</span>
            </Button>
          )}
          <Button
            type="button"
            onPress={() => {
              setQrisPayloadInput(staticQris?.payload ?? "");
              setQrisSheetOpen(true);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{staticQris ? "Ubah QRIS" : "Upload QRIS"}</span>
          </Button>
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
              <ScanText className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold">
                  OCR Lokal & Forensik Bukti Transfer
                </h2>
                <span
                  className={
                    ocrAutoValidate
                      ? "rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                      : "rounded-full bg-zinc-200 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                  }
                >
                  {ocrAutoValidate ? "Auto-Validasi Aktif" : "Semi-Otomatis"}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Bot membaca ID, Timestamp, Nominal, Merchant, serta skor forensik anti-edit (dHash duplikat, metadata editor, anomali warna latar) secara lokal. Bukti berisiko otomatis ditahan untuk /validate Admin.
              </p>
            </div>
          </div>

          <Switch
            isDisabled={savingOcrToggle}
            isSelected={ocrAutoValidate}
            onChange={(selected) => {
              void handleToggleOcrAutoValidate(selected);
            }}
            className="group inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium"
          >
            <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
              <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
            </div>
            <span>{ocrAutoValidate ? "Auto" : "Semi"}</span>
          </Switch>
        </div>

        <form
          onSubmit={handleSaveOcrMaxAutoAmount}
          className="flex flex-col gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-1">
            <label
              htmlFor="ocr-max-auto-amount"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-200"
            >
              Batas Maksimal Auto-Validasi (Rp)
            </label>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Isi 0 untuk tanpa batas. Pembayaran di atas batas ini otomatis ditahan untuk cek mutasi & /validate Admin.
            </p>
          </div>
          <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
            <input
              id="ocr-max-auto-amount"
              type="number"
              min={0}
              step={10000}
              required
              value={ocrMaxAutoAmount}
              onChange={(event) => setOcrMaxAutoAmount(event.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black sm:w-40 sm:flex-none"
            />
            <Button
              type="submit"
              isDisabled={savingMaxAuto}
              className="shrink-0 cursor-pointer rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
            >
              {savingMaxAuto ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      </div>

      <div className="flex justify-end">
        <Button
          type="button"
          onPress={() => setSheetOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Metode</span>
        </Button>
      </div>

      <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        {methods.map((method) => (
          <div
            key={method.id}
            className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center"
          >
            <div className="sm:w-52">
              <input
                type="text"
                value={method.name}
                onChange={(event) =>
                  setMethods((prev) =>
                    prev.map((m) =>
                      m.id === method.id
                        ? { ...m, name: event.target.value }
                        : m
                    )
                  )
                }
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm font-medium focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
              />
            </div>

            <input
              type="text"
              value={method.accountInfo}
              onChange={(event) =>
                setMethods((prev) =>
                  prev.map((m) =>
                    m.id === method.id
                      ? { ...m, accountInfo: event.target.value }
                      : m
                  )
                )
              }
              className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
            />

            <Switch
              isSelected={method.isActive}
              onChange={(selected) =>
                setMethods((prev) =>
                  prev.map((m) =>
                    m.id === method.id ? { ...m, isActive: selected } : m
                  )
                )
              }
              className="group inline-flex cursor-pointer items-center gap-2 text-xs font-medium"
            >
              <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
                <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
              </div>
              <span>{method.isActive ? "Aktif" : "Nonaktif"}</span>
            </Switch>

            <Button
              type="button"
              isDisabled={savingId === method.id}
              onPress={() => handleSave(method)}
              className="shrink-0 cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {savingId === method.id ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        ))}
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Tambah Metode Pembayaran"
        subtitle="Tambahkan kanal pembayaran baru untuk invoice dan kasir."
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Nama Metode
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Mis. Transfer Mandiri"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Informasi Rekening / Instruksi
            </label>
            <input
              type="text"
              required
              value={newAccountInfo}
              onChange={(event) => setNewAccountInfo(event.target.value)}
              placeholder="Nomor rekening atau instruksi pembayaran"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setSheetOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={adding}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {adding ? "Menambah..." : "Simpan Metode"}
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={qrisSheetOpen}
        onOpenChange={setQrisSheetOpen}
        title="Atur QRIS Statis"
        subtitle="Upload gambar QRIS statis (PNG/JPG/WEBP) atau tempel payload string EMVCo."
      >
        <form onSubmit={handleSaveStaticQris} className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Upload Gambar QRIS
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-[#f5f5f7] px-4 py-6 text-center transition-colors hover:border-[#007aff] dark:border-zinc-700 dark:bg-black">
              <Upload className="h-5 w-5 text-zinc-500" />
              <span className="text-xs font-medium">
                {decodingImage
                  ? "Membaca QR code dari gambar..."
                  : "Pilih file gambar QRIS dari perangkat"}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Decode dilakukan lokal di browser tanpa mengirim gambar ke pihak ketiga.
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleQrisFileChange}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Payload String QRIS Statis
            </label>
            <textarea
              rows={4}
              required
              value={qrisPayloadInput}
              onChange={(event) => setQrisPayloadInput(event.target.value)}
              placeholder="00020101021126..."
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 font-mono text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setQrisSheetOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={savingQris || decodingImage}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {savingQris ? "Memvalidasi & Menyimpan..." : "Simpan QRIS Statis"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
