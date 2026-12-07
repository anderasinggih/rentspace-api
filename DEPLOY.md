# Panduan Produksi 24/7 RentalPlus (PM2 + HTTPS + Auto Backup)

Panduan ringkas untuk menjalankan **RentalPlus** secara persisten 24/7 dengan HTTPS agar dapat diakses dari mana saja (termasuk PWA iPhone & rekam Voice Note langsung dari mikrofon HP).

## 1. Build & Jalankan dengan PM2
```bash
npm install
npm run build
cd wa-bot && npm install && cd ..

npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Pantau status & log kapan saja:
```bash
pm2 status
pm2 logs rentalplus-wa-bot --lines 50
pm2 logs rentalplus-web --lines 50
```

## 2. Aktifkan HTTPS Gratis via Cloudflare Tunnel
Agar mikrofon Voice Note di iPhone/Android berjalan penuh dan dashboard aman diakses di luar Wi-Fi rumah tanpa membuka port router:

1. Pasang `cloudflared` (macOS: `brew install cloudflared`, Linux: ikuti paket resmi Cloudflare).
2. Login dan buat tunnel:
   ```bash
   cloudflared tunnel login
   cloudflared tunnel create rentalplus
   cloudflared tunnel route dns rentalplus rental.domainkamu.com
   ```
3. Arahkan traffic tunnel ke `http://127.0.0.1:3000`:
   ```bash
   cloudflared tunnel run --url http://127.0.0.1:3000 rentalplus
   ```
4. Buka menu **Pengaturan → Profil** (`/settings/general`), lalu isi **URL Publik Aplikasi** dengan `https://rental.domainkamu.com` agar link invoice & QRIS yang dikirim bot WhatsApp otomatis memakai domain HTTPS kamu.

## 3. Backup Otomatis MySQL Harian (Retensi 14 Hari)
Uji jalankan manual sekali:
```bash
chmod +x scripts/backup-db.sh
bash scripts/backup-db.sh
```

Pasang cron harian jam `03:00` di mesin server (`crontab -e`):
```cron
0 3 * * * /bin/bash "/Volumes/LVNPC/RENTAL PLUS/WEB/rentalplus-api/scripts/backup-db.sh" >> "/Volumes/LVNPC/RENTAL PLUS/WEB/rentalplus-api/storage/backups/backup.log" 2>&1
```

File backup `.sql.gz` otomatis tersimpan di `storage/backups/` (ter-gitignore) dan file lebih lama dari 14 hari dibersihkan otomatis.
