# gTeach monitor agent

Agent kecil yang berjalan **di server EC2** (bersama PocketBase + nginx) dan
melayani halaman *Server Monitoring* di dashboard ICT.

Ditulis dengan **Python 3 standard library saja** (tanpa `pip install`), karena
server EC2 tidak menyediakan Node.js.

## Kenapa ada agent ini

Sebelumnya frontend membaca metrik server dengan memanggil binary `ssh`
(`execFile("ssh", ...)`). Itu tidak mungkin di Vercel: image Node Vercel tidak
menyertakan `ssh`, tidak ada filesystem persisten untuk private key, dan cache
in-memory tidak dibagi antar-invocation.

Sekarang frontend hanya melakukan `fetch` HTTP ke agent ini. Tidak ada private
key di Vercel, tidak ada binary tambahan, dan satu permintaan menggantikan satu
sesi SSH.

## Arsitektur

```
Browser ─▶ Vercel (Next.js server action) ─▶ https://monitor.<domain> ─▶ agent
                                                                         │
                                                        journalctl / tail nginx /
                                                        nginx -T / ss / systemctl
```

Agent **tidak** menerima shell bebas. Request hanya menyebut nama perintah dari
daftar putih (`journal`, `nginx-access`, `nginx-error`, `nginx-config`, `ports`,
`resources`, `health`) plus parameter angka yang divalidasi ulang di agent.

## Instalasi di EC2

```bash
# 1. Salin agent
sudo mkdir -p /opt/gteach/agent
sudo cp monitor-agent.py /opt/gteach/agent/
sudo chown -R ubuntu:ubuntu /opt/gteach/agent

# 2. Token rahasia
TOKEN=$(openssl rand -hex 32)
echo "MONITOR_TOKEN=$TOKEN" | sudo tee /etc/gteach-monitor.env
sudo chmod 600 /etc/gteach-monitor.env
# simpan $TOKEN: nilai yang sama dipakai di Vercel

# 3. Service
sudo cp gteach-monitor.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gteach-monitor
sudo systemctl status gteach-monitor --no-pager

# 4. Uji cepat: 401 berarti agent hidup dan menolak request tanpa token
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://127.0.0.1:9101/run -d '{}'
```

Tentang sudo: agent memanggil `sudo -n` untuk `journalctl`, `tail` dua log
nginx, dan `nginx -T`. Di image Ubuntu EC2, user `ubuntu` **sudah** punya
`(ALL) NOPASSWD: ALL`, jadi tidak perlu aturan tambahan. Cek dengan
`sudo -l`. Kalau nanti hak itu dicabut, tambahkan aturan sempit berikut
(jangan memberi `tail` tanpa batas — itu sama dengan bisa membaca file apa
pun sebagai root):

```
ubuntu ALL=(root) NOPASSWD: /usr/bin/journalctl -u pocketbase --no-pager -o short-iso -n *
ubuntu ALL=(root) NOPASSWD: /usr/bin/tail -n * /var/log/nginx/access.log
ubuntu ALL=(root) NOPASSWD: /usr/bin/tail -n * /var/log/nginx/error.log
ubuntu ALL=(root) NOPASSWD: /usr/sbin/nginx -T
```

## Ekspos ke internet

Agent hanya listen di `127.0.0.1:9101`. Di produksi dipakai reverse proxy
nginx dengan domain **`server-info-cloud.ggans.my.id`**. Konfigurasinya sudah
tersedia di repo:

```bash
sudo cp agent/nginx-server-info-cloud.conf \
  /etc/nginx/sites-available/server-info-cloud.ggans.my.id
sudo ln -s /etc/nginx/sites-available/server-info-cloud.ggans.my.id \
  /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d server-info-cloud.ggans.my.id
```

Prasyarat DNS: **A record `server-info-cloud.ggans.my.id` → `16.79.50.87`**
(IP publik EC2).

Status terpasang (6 Des 2026):

- Sertifikat Let's Encrypt sudah diterbitkan lewat Certbot (`--nginx`),
  berlaku sampai **6 Mar 2027**, perpanjangan otomatis oleh `certbot.timer`.
- HTTP otomatis dialihkan ke HTTPS (301).
- Uji dari internet: `POST https://server-info-cloud.ggans.my.id/run` →
  `401` tanpa token, `200` dengan token. Tujuh perintah paralel ≈ 1,1 detik.

> Catatan kapasitas: server ini hanya 909 MB RAM tanpa swap. **Jangan
> menjalankan `certbot renew --dry-run` di sini** — proses itu pernah
> mendorong PocketBase ke OOM (tercatat 21 restart). Perpanjangan normal
> (otomatis) jauh lebih ringan dan aman.

Token (`Authorization: Bearer ...`) adalah pengaman utama — jangan pernah
mengekspos agent tanpa HTTPS.

## Env di Vercel

| Nama | Contoh | Keterangan |
|---|---|---|
| `MONITOR_AGENT_URL` | `https://server-info-cloud.ggans.my.id` | Tanpa trailing slash |
| `MONITOR_AGENT_TOKEN` | hasil `openssl rand -hex 32` | Sama dengan `MONITOR_TOKEN` di agent |
| `MONITOR_AGENT_HOST` | `16.79.50.87` | Opsional, hanya label yang tampil di UI |

`EC2_HOST` / `EC2_USER` / `EC2_KEY_PATH` sudah **tidak dipakai** halaman
monitoring. Hapus dari Vercel (jangan simpan private key di sana).

## Perintah yang tersedia

| `cmd` | Params | Sumber data |
|---|---|---|
| `journal` | `lines` (1–2000) | `journalctl -u pocketbase` |
| `nginx-access` | `lines` (1–2000) | `/var/log/nginx/access.log` |
| `nginx-error` | `lines` (1–2000) | `/var/log/nginx/error.log` |
| `nginx-config` | – | `nginx -T` |
| `ports` | – | `ss -ltnpH` |
| `resources` | – | CPU/RAM/disk/host/proses/unit/nginx/port |
| `health` | – | Service, uptime, RAM, disk, load, core |

## Uji manual di server

```bash
TOKEN=$(sudo sed -n 's/^MONITOR_TOKEN=//p' /etc/gteach-monitor.env)

curl -s -X POST http://127.0.0.1:9101/run \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"cmd":"health"}'
```

## Uji di lokal (development)

Agent yang sama bisa dijalankan di laptop untuk menguji halaman monitoring
tanpa menyentuh server. Datanya metrik laptop sendiri.

```bash
bash agent/dev-local.sh
```

Skrip itu menulis `MONITOR_AGENT_URL`, `MONITOR_AGENT_TOKEN`, dan
`MONITOR_AGENT_HOST` ke `.env.local` (token dibuat sekali lalu dipakai ulang),
lalu menjalankan agent di `http://127.0.0.1:9101`. Setelah itu **restart
`pnpm dev` sekali** agar env terbaca Next.js.

Kalau halaman menampilkan `Monitor agent belum dikonfigurasi`, berarti
`MONITOR_AGENT_*` belum ada di `.env.local` atau dev server belum di-restart
(env hanya dibaca saat proses Next.js mulai).

## Catatan keamanan

- Agent hanya mengembalikan `stdout`; `stderr` tidak pernah dikirim agar path
  atau host internal tidak bocor ke browser.
- Parameter `lines` di-clamp (1–2000), tidak bisa dipakai membebani disk.
- Token dibandingkan dengan `hmac.compare_digest` (timing-safe).
- Body request dibatasi 4 KB; hanya `POST /run` yang dilayani.
