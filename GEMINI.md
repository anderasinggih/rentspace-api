# RentalPlus Project Rules

## Identitas Proyek
- Nama Aplikasi: **RentalPlus** (aplikasi privat admin tunggal untuk manajemen rental HP, terintegrasi penuh dengan WhatsApp API, kalender/timeline ala RentSpace, CRM, promo, keuangan, dan Gemini AI).
- Bahasa utama aplikasi: **Bahasa Indonesia** (istilah teknis antarmuka umum dalam bahasa Inggris diperbolehkan bila natural; **URL routing memakai bahasa Inggris**, misal `/monitoring`, `/orders`, `/chat`, `/units`, `/customers`, `/promos`, `/finance`, `/ai`, `/settings`).
- Repository remote: `https://github.com/anderasinggih/rentspace-api.git`.

## Prinsip Engineering Wajib
- Patuhi skill **Andrej Karpathy (`karpathy-guidelines`)**: pikirkan tradeoff sebelum coding, kesederhanaan utama, perubahan bedah/terukur hanya pada bagian terkait, dan verifikasi berbasis hasil nyata.
- Patuhi skill **Ponytail (`ponytail`)**: solusi terkecil yang menyelesaikan kebutuhan secara utuh tanpa over-engineering atau abstraksi spekulatif.
- Gunakan **Next.js 16 (App Router, TypeScript)**, **Drizzle ORM + `mysql2`**, dan **MySQL** dalam arsitektur modular satu repository.
- Gunakan **Tailwind CSS v4 + React Aria Components** (dilarang menggunakan `shadcn`).

## Aturan Ketat Penulisan Kode
1. **Zero Comments**: Dilarang keras menulis komentar apa pun di dalam kode (`//`, `/* */`, `{/* */}`, `#` di file kode/config yang mendukung tanpa komentar). Kode harus cukup jelas, sederhana, dan manusiawi tanpa komentar.
2. **Zero Inline Style**: Dilarang menggunakan atribut `style={...}` atau `style="..."` pada JSX/HTML. Semua styling harus melalui class utility/stylesheet eksternal.
3. **Zero Hardcode**: Dilarang menaruh data bisnis secara hardcoded (harga, durasi, promo, cabang, lokasi, status, model AI, template pesan, atau kredensial). Semua konfigurasi harus tersimpan dan dapat diubah melalui MySQL.
4. **Zero Fallback**: Dilarang membuat silent fallback, nilai default diam-diam yang menutupi error/config kosong, atau data dummy palsu. Validasi harus ketat dan gagal secara eksplisit.
   - *Pengecualian tunggal*: Mekanisme failover **10 Gemini API Key** yang dirotasi otomatis hanya saat error transien (rate limit/quota/5xx), dengan logging status eksplisit ke database.
5. **Anti AI Slop UI**: Antarmuka mengikuti desain resmi yang sederhana, modular, dan bersih ala Apple (`apple-design` + `anti-ai-ui-design`). Dilarang memakai efek glow neon, gradient berlebihan, glassmorphism norak, atau badge warna-warni khas AI slop.
   - Tema mendukung **Dark Mode & Light Mode** dengan default **Dark Mode**.
   - Mendukung **Save to Homescreen (PWA)** dan menggunakan **floating bottom navbar khas iOS terbaru** untuk navigasi dashboard.

## Aturan Domain & Validasi
- Data penyewa wajib memiliki: **Nama lengkap sesuai KTP**, **Alamat lengkap**, **Email valid**, dan **Nomor telepon wajib berformat `08...`** (`^08[0-9]{8,13}$`).
- Seluruh alur pemesanan pelanggan berjalan melalui WhatsApp API (pemilihan unit/branch/promo, pengumpulan data, invoice, pengingat otomatis, dan follow-up AI), dengan menu Live Chat di dashboard web untuk pembalasan manual oleh admin.
- Model Gemini AI diinput manual oleh admin melalui dashboard, dan knowledge/rules AI dikelola dalam format Markdown (`.md`) yang mendukung import dan export langsung dari dashboard.

## Aturan Git Workflow
- Kerjakan fitur secara **bertahap** sesuai rencana per fase.
- Setiap fitur/fase yang selesai dan terverifikasi (`lint`, `typecheck`, `build`, test) wajib langsung di-`git commit` dan di-`git push` ke `origin main`.
