# RentalPlus

Aplikasi manajemen rental smartphone privat untuk admin tunggal berbasis **Next.js 16 (App Router, TypeScript)**, **Drizzle ORM + MySQL**, **Tailwind CSS v4 + React Aria Components**, **QRIS Dinamis**, **Gemini AI (10-Key Failover + Function Calling + Knowledge `.md`)**, serta **WhatsApp Bot Self-Hosted (`@whiskeysockets/baileys`)**.

## Modul Utama
- `/dashboard` — Ringkasan KPI cabang, unit siap, transaksi, penyewa, promo aktif, pesan WA belum dibaca, dan arus kas bersih.
- `/monitoring` — Kalender bulanan, timeline 7 hari per unit, dan panel Business Process (Validasi Pembayaran, Serah Terima, Pengembalian & Denda Telat, Pembatalan).
- `/orders` & `/orders/[id]/invoice` — Manajemen order penuh, edit jadwal/unit, snapshot voucher `promo_usages`, audit trail `order_histories`, serta invoice siap cetak dengan **QRIS Dinamis** (DP & Pelunasan).
- `/units` — Manajemen Cabang & Lokasi, Kategori, Model & Paket Harga, Unit Fisik, dan Jadwal Maintenance.
- `/customers` — CRM Penyewa wajib Nama sesuai KTP, Alamat lengkap, Email valid, dan Nomor telepon `08...`.
- `/promos` — Voucher promo relasional (diskon `%` / `Rp`, kuota, minimal order/durasi, scope cabang/model).
- `/finance` — Buku kas per cabang otomatis dari pembayaran order, pencatatan mutasi manual, dan ekspor CSV.
- `/ai` — Editor, Import, dan Export dokumen Knowledge & Rules `.md`, panel Uji Respons AI (termasuk Function Calling cek stok/promo/booking), serta log failover 10 kunci API Gemini.
- `/chat` — Live Chat WhatsApp dua arah, mode AI Otomatis vs Ambil Alih Admin, kirim Invoice + QRIS Dinamis langsung ke chat, dan modal QR pairing `wa-bot`.
- `/settings/*` — Pengaturan terkelompok per halaman (`/settings/general`, `/settings/rental`, `/settings/payments` + upload QRIS statis, `/settings/reminders`, `/settings/ai` + pool 10 Gemini API Key).

## Menjalankan Lokal
1. Salin `.env.example` menjadi `.env` dan isi `DATABASE_URL`, `SESSION_SECRET`, `APP_ENCRYPTION_KEY`, `WA_BOT_URL`, `WA_BOT_SECRET`, dan `CRON_BEARER_TOKEN`.
2. Jalankan migrasi & seed database:
   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   ```
3. Jalankan aplikasi web Next.js:
   ```bash
   npm run dev
   ```
4. Konfigurasi & jalankan service WhatsApp Bot self-hosted:
   ```bash
   cp wa-bot/.env.example wa-bot/.env
   # samakan WA_BOT_SECRET dengan .env utama
   cd wa-bot && npm install && cd ..
   npm run wa-bot
   ```
5. Buka `http://localhost:3000/setup` untuk membuat akun admin pertama (jika belum ada), lalu scan QR WhatsApp melalui menu `/chat` → **Koneksi & QR Bot**.

## Cron Pengingat Otomatis
Panggil endpoint berikut secara berkala (misalnya setiap 5 menit melalui crontab server atau cPanel Cron Jobs):
```bash
curl -X POST https://domain-anda.com/api/cron/reminders \
  -H "Authorization: Bearer <CRON_BEARER_TOKEN>"
```

## Build & Deploy Produksi (`output: "standalone"`)
```bash
npm run lint
npm run typecheck
npm run test
npm run build
```
Jalankan server standalone produksi dari `.next/standalone/server.js` (salin `.next/static` ke `.next/standalone/.next/static` dan `public/` ke `.next/standalone/public`) bersama service `wa-bot/index.js` menggunakan PM2 atau systemd.
