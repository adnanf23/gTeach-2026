#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Pasang gTeach di server baru dari paket migrasi.
#
# Dijalankan DI SERVER BARU (Ubuntu 24.04, akses sudo):
#   sudo bash restore-bundle.sh /tmp/gteach-bundle-XXXX.tar.zst
#
# Opsi:
#   --with-litestream   aktifkan litestream (butuh /etc/litestream.yml sudah ada)
#   --skip-monitor      jangan pasang monitor agent
#
# Yang dilakukan:
#   1. pasang paket sistem (nginx, certbot, sqlite3, zstd)
#   2. ekstrak arsip ke /home/ubuntu/database/gteach & /opt/gteach/agent
#   3. pulihkan data.db (+ auxiliary.db bila ada)
#   4. pasang 3 unit systemd
#   5. pasang site nginx (cloud.ggans.my.id + server-info-cloud...)
#   6. TIDAK menerbitkan sertifikat — jalankan certbot setelah DNS mengarah
# ---------------------------------------------------------------------------
set -euo pipefail

ARCHIVE="${1:-}"
ENABLE_LITESTREAM=0
SKIP_MONITOR=0
shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --with-litestream) ENABLE_LITESTREAM=1; shift ;;
    --skip-monitor) SKIP_MONITOR=1; shift ;;
    *) echo "Opsi tidak dikenal: $1" >&2; exit 1 ;;
  esac
done

[ -n "$ARCHIVE" ] || { echo "Pemakaian: sudo bash restore-bundle.sh ARSIP.tar.zst" >&2; exit 1; }
[ -f "$ARCHIVE" ] || { echo "Arsip tidak ditemukan: $ARCHIVE" >&2; exit 1; }

if [ "$(id -u)" -ne 0 ]; then
  echo "Jalankan dengan sudo." >&2; exit 1
fi

PB_DIR="/home/ubuntu/database/gteach"
APP_USER="ubuntu"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

log() { printf '[restore] %s\n' "$*"; }

log "memasang paket sistem..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx sqlite3 zstd rsync >/dev/null

log "mengekstrak arsip..."
zstd -dc "$ARCHIVE" | tar -C "$STAGE" -xf -

# ---------------------------------------------------------------------------
# Direktori aplikasi
# ---------------------------------------------------------------------------
log "menyalin PocketBase..."
mkdir -p "$PB_DIR/pb_data"
install -m 755 "$STAGE/bin/pocketbase" "$PB_DIR/pocketbase"
install -m 644 "$STAGE/pb_data/data.db" "$PB_DIR/pb_data/data.db"
if [ -f "$STAGE/pb_data/auxiliary.db" ]; then
  install -m 644 "$STAGE/pb_data/auxiliary.db" "$PB_DIR/pb_data/auxiliary.db"
  log "auxiliary.db (log request) ikut dipulihkan"
else
  log "auxiliary.db tidak ada di paket — log request mulai kosong"
fi
chown -R "$APP_USER:$APP_USER" "$PB_DIR"

# ---------------------------------------------------------------------------
# systemd
# ---------------------------------------------------------------------------
log "memasang unit systemd..."
for u in pocketbase gteach-monitor; do
  if [ -f "$STAGE/systemd/$u.service" ]; then
    install -m 644 "$STAGE/systemd/$u.service" "/etc/systemd/system/$u.service"
  fi
done

if [ "$ENABLE_LITESTREAM" = "1" ] && [ -f "$STAGE/systemd/litestream.service" ]; then
  install -m 755 "$STAGE/bin/litestream" /usr/local/bin/litestream
  install -m 644 "$STAGE/systemd/litestream.service" /etc/systemd/system/litestream.service
  log "litestream dipasang — pastikan /etc/litestream.yml sudah ada (tidak ikut paket karena memuat kredensial)"
fi

systemctl daemon-reload
systemctl enable --now pocketbase
log "pocketbase: $(systemctl is-active pocketbase)"

# ---------------------------------------------------------------------------
# Monitor agent
# ---------------------------------------------------------------------------
if [ "$SKIP_MONITOR" = "0" ] && [ -d "$STAGE/monitor-agent" ]; then
  log "memasang monitor agent..."
  mkdir -p /opt/gteach/agent
  cp -a "$STAGE/monitor-agent/." /opt/gteach/agent/
  rm -f /opt/gteach/agent/env.template
  chown -R "$APP_USER:$APP_USER" /opt/gteach/agent

  if [ ! -f /etc/gteach-monitor.env ]; then
    echo "MONITOR_TOKEN=$(openssl rand -hex 32)" > /etc/gteach-monitor.env
    chmod 600 /etc/gteach-monitor.env
    log "token agent baru dibuat di /etc/gteach-monitor.env — salin nilainya ke Vercel"
  fi
  systemctl enable --now gteach-monitor || true
  log "gteach-monitor: $(systemctl is-active gteach-monitor || echo gagal)"
fi

# ---------------------------------------------------------------------------
# nginx
# ---------------------------------------------------------------------------
log "memasang site nginx..."
# Pasang semua site yang ada di paket, lalu aktifkan hanya yang tercatat aktif
# di server lama (nginx/enabled.txt). Nama file bisa berbeda dari server_name.
if [ -d "$STAGE/nginx/sites-available" ]; then
  for f in "$STAGE"/nginx/sites-available/*; do
    [ -f "$f" ] || continue
    name="$(basename "$f")"
    install -m 644 "$f" "/etc/nginx/sites-available/$name"
    # Buang direktif ssl: sertifikat belum ada di server baru. Certbot akan
    # menambahkan blok 443-nya lagi setelah DNS mengarah ke sini.
    python3 - "$name" <<'PY'
import re, sys, pathlib
name = sys.argv[1]
p = pathlib.Path(f"/etc/nginx/sites-available/{name}")
s = p.read_text()
s = "\n".join(l for l in s.splitlines()
              if "ssl_certificate" not in l and "ssl_dhparam" not in l
              and "managed by Certbot" not in l and "options-ssl-nginx" not in l)
s = re.sub(r"^server \{\s*if \(\$host = .*?\n\}\n?", "", s, flags=re.S | re.M)
s = s.replace("listen 443 ssl ipv6only=on;", "listen [::]:80;")
s = s.replace("listen 443 ssl;", "listen 80;")
p.write_text(s)
PY
  done

  if [ -f "$STAGE/nginx/enabled.txt" ]; then
    while read -r name; do
      [ -n "$name" ] || continue
      [ -f "/etc/nginx/sites-available/$name" ] || continue
      ln -sfn "/etc/nginx/sites-available/$name" "/etc/nginx/sites-enabled/$name"
      log "site aktif: $name"
    done < "$STAGE/nginx/enabled.txt"
  fi
fi

if nginx -t 2>/dev/null; then
  systemctl reload nginx
  log "nginx: ok"
else
  log "PERINGATAN: nginx -t gagal. Periksa /etc/nginx/sites-available/"
  nginx -t || true
fi

log "selesai."
cat <<'NEXT'

Langkah manual yang tersisa:
  1. Arahkan DNS (A record) cloud.ggans.my.id dan
     server-info-cloud.ggans.my.id ke IP server baru.
  2. Terbitkan sertifikat:
       sudo certbot --nginx -d cloud.ggans.my.id -d server-info-cloud.ggans.my.id
  3. Perbarui MONITOR_AGENT_TOKEN di Vercel dengan isi /etc/gteach-monitor.env.
  4. Pastikan firewall/security group membuka 80 & 443.
  5. Setelah semua hijau, matikan PocketBase di server lama agar tidak ada
     dua instance menulis ke database yang sama.
NEXT
