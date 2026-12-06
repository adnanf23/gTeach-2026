# Migrasi gTeach ke server baru

Panduan memindahkan seluruh isi server produksi (PocketBase, nginx, sertifikat,
litestream, monitor agent) ke server baru. Ditulis berdasarkan inventaris nyata
server lama per 6 Des 2026.

## Isi yang dipindahkan

| Komponen | Lokasi lama | Ukuran | Ikut paket? |
|---|---|---|---|
| PocketBase binary v0.39.6 | `~/database/gteach/pocketbase` | 31 MB | ya |
| `data.db` (database utama) | `~/database/gteach/pb_data/` | 84 MB | ya |
| `auxiliary.db` (log request) | sama | **1,6 GB** | opsional |
| Litestream v0.3.13 | `/usr/local/bin/litestream` | 29 MB | ya |
| systemd: `pocketbase`, `litestream`, `gteach-monitor` | `/etc/systemd/system/` | kecil | ya |
| nginx sites | `/etc/nginx/sites-available/` | kecil | ya |
| Certbot renewal config | `/etc/letsencrypt/renewal/` | kecil | ya (tanpa private key) |
| Monitor agent | `/opt/gteach/agent/` | kecil | ya (token di-redact) |
| `/etc/litestream.yml` | memuat kredensial R2 | kecil | **tidak** (salin manual) |

## Langkah 1 — Buat paket di server lama

```bash
scp -i ~/.ssh/gteach_key scripts/migrate/export-bundle.sh ubuntu@16.79.50.87:/tmp/
ssh -i ~/.ssh/gteach_key ubuntu@16.79.50.87 \
  "bash /tmp/export-bundle.sh --out /home/ubuntu/gteach-migrate"
```

Butuh ± 40 detik. Hasilnya:

```
/home/ubuntu/gteach-migrate/gteach-bundle-YYYYmmdd-HHMMSS.tar.zst   (± 33 MB)
/home/ubuntu/gteach-migrate/MANIFEST-YYYYmmdd-HHMMSS.txt
```

`sqlite3` akan dipasang sementara bila belum ada. Database disalin dengan
`.backup` sehingga **aman dijalankan saat PocketBase hidup** (konsisten, tanpa
perlu mematikan service).

Ingin ikutkan log 1,6 GB? tambahkan `--with-logs`. Tidak disarankan: itu
penyebab OOM di server lama.

## Langkah 2 — Kirim ke server baru

```bash
scp -i ~/.ssh/KEY ubuntu@16.79.50.87:/home/ubuntu/gteach-migrate/gteach-bundle-*.tar.zst ./
scp -i ~/.ssh/KEY gteach-bundle-*.tar.zst ubuntu@IP_BARU:/tmp/
```

Prasyarat server baru: Ubuntu 24.04 x86_64, akses `sudo`, port 80 & 443
terbuka di security group / firewall.

## Langkah 3 — Restore di server baru

```bash
scp -i ~/.ssh/KEY scripts/migrate/restore-bundle.sh ubuntu@IP_BARU:/tmp/
ssh -i ~/.ssh/KEY ubuntu@IP_BARU \
  "sudo bash /tmp/restore-bundle.sh /tmp/gteach-bundle-XXXX.tar.zst"
```

Skrip akan: memasang nginx/certbot/sqlite3/zstd, memulihkan `pb_data`,
memasang unit systemd, menyalakan PocketBase, memasang monitor agent, lalu
memasang site nginx dalam mode HTTP saja (blok SSL dibuang karena sertifikat
belum ada).

Opsi: `--with-litestream` (butuh `/etc/litestream.yml` sudah disalin manual),
`--skip-monitor`.

## Langkah 4 — Litestream (opsional, kalau replikasi R2 dipakai)

```bash
# dari server lama
sudo cat /etc/litestream.yml          # ⚠ memuat access-key R2
# di server baru
sudo nano /etc/litestream.yml         # tempel isinya
ssh ... "sudo bash /tmp/restore-bundle.sh ... --with-litestream"
```

## Langkah 5 — DNS & sertifikat

1. Ubah A record `cloud.ggans.my.id` dan `server-info-cloud.ggans.my.id`
   ke IP server baru.
2. Verifikasi dari dua resolver publik:
   ```bash
   curl -s "https://dns.google/resolve?name=cloud.ggans.my.id&type=A" | grep -o '"data":"[^"]*"'
   ```
3. Terbitkan sertifikat di server baru:
   ```bash
   sudo certbot --nginx -d cloud.ggans.my.id -d server-info-cloud.ggans.my.id \
     --non-interactive --agree-tos -m EMAIL --redirect
   ```
4. Perbarui `MONITOR_AGENT_TOKEN` di Vercel dengan isi
   `/etc/gteach-monitor.env` di server baru.

## Langkah 6 — Verifikasi sebelum mematikan server lama

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://cloud.ggans.my.id/api/health
# 200

curl -s -X POST https://server-info-cloud.ggans.my.id/run \
  -H "Authorization: Bearer TOKEN" -H 'content-type: application/json' \
  -d '{"cmd":"health"}'
# {"ok": true, ...}
```

Baru setelah keduanya hijau, matikan server lama:

```bash
ssh ubuntu@16.79.50.87 "sudo systemctl stop pocketbase gteach-monitor"
```

Jangan biarkan dua PocketBase hidup bersamaan dalam waktu lama — keduanya bisa
menulis ke database yang sama-sama aktif via replikasi.

## Yang TIDAK dibawa paket

- **Private key Let's Encrypt** — sengaja tidak disalin. Terbitkan ulang
  dengan Certbot (gratis, ± 20 detik).
- **`/etc/litestream.yml`** — memuat kredensial R2; salin manual.
- **Token monitor agent** — di-redact jadi `<REDACTED>`; token baru dibuat
  otomatis saat restore.
- **`backup-final.zip` / `bckup.zip`** (287 MB arsip lama di `pb_data`).
  Salin manual kalau masih diperlukan.
- **`auxiliary.db`** (1,6 GB) kecuali memakai `--with-logs`.
