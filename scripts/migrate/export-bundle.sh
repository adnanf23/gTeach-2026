#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Buat paket migrasi gTeach dari server lama.
#
# Dijalankan DI SERVER LAMA (tempat PocketBase berjalan):
#   bash scripts/migrate/export-bundle.sh [OPSI]
#
# Opsi:
#   --with-logs      ikutkan auxiliary.db (log request, bisa 1,6 GB)
#   --out DIR        direktori keluaran (default /home/ubuntu/gteach-migrate)
#
# Yang dikemas:
#   pb_data/data.db     database utama (konsisten, tanpa WAL)
#   pocketbase          binary v0.39.x
#   litestream          binary + config R2
#   nginx/              site config + certbot renewal
#   systemd/            3 unit service
#   monitor-agent/      agent + env token
#   MANIFEST.txt        versi, ukuran, sha256
#
# Sengaja TIDAK menyertakan private key Let's Encrypt (itu ada di
# /etc/letsencrypt/archive). Sertifikat bisa diterbitkan ulang dengan Certbot.
# ---------------------------------------------------------------------------
set -euo pipefail

WITH_LOGS=0
OUT="/home/ubuntu/gteach-migrate"

while [ $# -gt 0 ]; do
  case "$1" in
    --with-logs) WITH_LOGS=1; shift ;;
    --out) OUT="$2"; shift 2 ;;
    *) echo "Opsi tidak dikenal: $1" >&2; exit 1 ;;
  esac
done

PB_DIR="/home/ubuntu/database/gteach"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
STAMP="$(date +%Y%m%d-%H%M%S)"

log() { printf '[export] %s\n' "$*"; }

# ---------------------------------------------------------------------------
# 1. Database — pakai .backup supaya konsisten walau PocketBase sedang jalan
# ---------------------------------------------------------------------------
# Dependensi (sqlite3) dipasang sementara untuk perintah .backup
if ! command -v sqlite3 >/dev/null 2>&1; then
  log "sqlite3 belum ada, memasang sementara..."
  sudo -n apt-get install -y -qq sqlite3 >/dev/null 2>&1 || {
    echo "Gagal memasang sqlite3. Pasang manual lalu ulangi." >&2; exit 1; }
fi

mkdir -p "$STAGE/pb_data"
log "backup data.db (konsisten walau service berjalan)..."
sudo -n sqlite3 "$PB_DIR/pb_data/data.db" ".backup '$STAGE/pb_data/data.db'"

if [ "$WITH_LOGS" = "1" ]; then
  log "backup auxiliary.db (log request)..."
  sudo -n sqlite3 "$PB_DIR/pb_data/auxiliary.db" ".backup '$STAGE/pb_data/auxiliary.db'"
fi

sudo -n chown -R "$(id -u):$(id -g)" "$STAGE/pb_data"

# ---------------------------------------------------------------------------
# 2. Binary & konfigurasi
# ---------------------------------------------------------------------------
log "menyalin binary & konfigurasi..."
mkdir -p "$STAGE/bin" "$STAGE/nginx/sites-available" \
         "$STAGE/systemd" "$STAGE/letsencrypt" "$STAGE/monitor-agent"

cp "$PB_DIR/pocketbase" "$STAGE/bin/pocketbase"
cp /usr/local/bin/litestream "$STAGE/bin/litestream" 2>/dev/null || log "Peringatan: litestream tidak ditemukan"

# systemd units
for u in pocketbase litestream gteach-monitor; do
  sudo -n cp "/etc/systemd/system/$u.service" "$STAGE/systemd/" 2>/dev/null || log "Unit $u tidak ada"
done
sudo -n chown "$(id -u):$(id -g)" "$STAGE/systemd"/* 2>/dev/null || true

# nginx: salin SEMUA file site (nama file tidak selalu sama dengan server_name,
# mis. site cloud.ggans.my.id tersimpan sebagai "pocketbase")
for f in /etc/nginx/sites-available/*; do
  [ -f "$f" ] || continue
  sudo -n cp "$f" "$STAGE/nginx/sites-available/"
done
sudo -n chown -R "$(id -u):$(id -g)" "$STAGE/nginx" 2>/dev/null || true

# catat symlink mana yang aktif
ls -1 /etc/nginx/sites-enabled/ > "$STAGE/nginx/enabled.txt" 2>/dev/null || true

# Let's Encrypt: hanya renewal config, TANPA private key
for d in /etc/letsencrypt/renewal; do
  sudo -n cp -a "$d" "$STAGE/letsencrypt/" 2>/dev/null || true
done
sudo -n chown -R "$(id -u):$(id -g)" "$STAGE/letsencrypt" 2>/dev/null || true

# Monitor agent
sudo -n cp -a /opt/gteach/agent/. "$STAGE/monitor-agent/" 2>/dev/null || true
sudo -n chown -R "$(id -u):$(id -g)" "$STAGE/monitor-agent" 2>/dev/null || true
# Token TIDAK disalin mentah; nilainya ditulis di MANIFEST terpisah saat restore.
sudo -n test -f /etc/gteach-monitor.env && \
  sudo -n sed 's/=.*/=<REDACTED>/' /etc/gteach-monitor.env > "$STAGE/monitor-agent/env.template"

# ---------------------------------------------------------------------------
# 3. Arsip + manifest
# ---------------------------------------------------------------------------
ARCHIVE="$OUT/gteach-bundle-$STAMP.tar.zst"
log "membuat arsip $ARCHIVE ..."
tar -C "$STAGE" -cf - . | zstd -19 -T0 -q -o "$ARCHIVE"

{
  echo "gTeach migration bundle"
  echo "dibuat      : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "host        : $(uname -n) ($(hostname -I | awk '{print $1}'))"
  echo "os          : $(. /etc/os-release && echo "$PRETTY_NAME") $(uname -m)"
  echo "pocketbase  : $(cd "$PB_DIR" && ./pocketbase --version 2>/dev/null || echo '?')"
  echo "litestream  : $(/usr/local/bin/litestream version 2>/dev/null | head -1 || echo '?')"
  echo "with_logs   : $WITH_LOGS"
  echo "arsip       : $(basename "$ARCHIVE")"
  echo "ukuran      : $(du -h "$ARCHIVE" | cut -f1)"
  echo "sha256      : $(sha256sum "$ARCHIVE" | cut -d' ' -f1)"
  echo
  echo "is_di_dalam:"
  (cd "$STAGE" && find . -type f -printf '%10s  %p\n' | sort -k2)
} > "$OUT/MANIFEST-$STAMP.txt"

log "selesai."
log "arsip  : $ARCHIVE"
log "manifest: $OUT/MANIFEST-$STAMP.txt"
echo
echo "Langkah berikutnya (dari mesinmu):"
echo "  scp -i KEY ubuntu@SERVER_LAMA:$ARCHIVE ./"
echo "  scp -i KEY ubuntu@SERVER_LAMA:$OUT/MANIFEST-$STAMP.txt ./"
echo "  scp -i KEY gteach-bundle-$STAMP.tar.zst ubuntu@SERVER_BARU:/tmp/"
