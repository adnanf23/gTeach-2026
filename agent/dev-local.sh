#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Jalankan monitor agent di laptop ini untuk DEVELOPMENT.
#
# Data yang tampil adalah metrik laptop sendiri (bukan server EC2), tapi cukup
# untuk menguji halaman /ict/server-monitoring tanpa perlu agent di server.
#
# Pemakaian:
#   bash agent/dev-local.sh
#
# Skrip menulis MONITOR_AGENT_* ke .env.local (kalau belum ada / belum cocok),
# lalu menjalankan agent. Setelah itu restart `pnpm dev` sekali agar env terbaca.
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

PORT="${MONITOR_PORT:-9101}"
ENV_FILE=".env.local"

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 tidak ditemukan. Pasang dulu: sudo apt install python3" >&2
  exit 1
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl tidak ditemukan. Pasang dulu: sudo apt install openssl" >&2
  exit 1
fi

# Token disimpan di .env.local supaya stabil antar-restart agent. Kalau agent
# memakai token baru setiap kali, env di Next.js jadi tidak cocok dan halaman
# menampilkan "Token monitor agent ditolak".
TOKEN="$(sed -n 's/^MONITOR_AGENT_TOKEN=//p' "$ENV_FILE" 2>/dev/null | head -1)"
if [ -z "$TOKEN" ] || [ "$TOKEN" = "__FILL_FROM_dev_local__" ]; then
  TOKEN="$(openssl rand -hex 32)"
  if [ -f "$ENV_FILE" ]; then
    if grep -q '^MONITOR_AGENT_TOKEN=' "$ENV_FILE"; then
      # Ganti nilai lama tanpa menyentuh baris lain.
      python3 - "$ENV_FILE" "$TOKEN" <<'PY'
import pathlib, sys
path, token = pathlib.Path(sys.argv[1]), sys.argv[2]
lines = path.read_text().splitlines()
out = [f"MONITOR_AGENT_TOKEN={token}" if l.startswith("MONITOR_AGENT_TOKEN=") else l
       for l in lines]
path.write_text("\n".join(out) + "\n")
PY
    else
      printf '\n# Monitor agent (development lokal)\nMONITOR_AGENT_URL=http://127.0.0.1:%s\nMONITOR_AGENT_TOKEN=%s\nMONITOR_AGENT_HOST=laptop-dev\n' \
        "$PORT" "$TOKEN" >> "$ENV_FILE"
    fi
    echo "MONITOR_AGENT_* ditulis ke $ENV_FILE"
  else
    printf 'MONITOR_AGENT_URL=http://127.0.0.1:%s\nMONITOR_AGENT_TOKEN=%s\nMONITOR_AGENT_HOST=laptop-dev\n' \
      "$PORT" "$TOKEN" > "$ENV_FILE"
    echo "$ENV_FILE dibuat"
  fi
  NEED_RESTART=1
else
  NEED_RESTART=0
fi

# Pastikan URL/port sesuai.
if ! grep -q "^MONITOR_AGENT_URL=http://127.0.0.1:${PORT}$" "$ENV_FILE" 2>/dev/null; then
  python3 - "$ENV_FILE" "$PORT" <<'PY'
import pathlib, sys
path, port = pathlib.Path(sys.argv[1]), sys.argv[2]
want = f"MONITOR_AGENT_URL=http://127.0.0.1:{port}"
lines = path.read_text().splitlines()
if any(l.startswith("MONITOR_AGENT_URL=") for l in lines):
    lines = [want if l.startswith("MONITOR_AGENT_URL=") else l for l in lines]
else:
    lines.append(want)
path.write_text("\n".join(lines) + "\n")
PY
  NEED_RESTART=1
fi

if [ "$NEED_RESTART" = "1" ]; then
  echo
  echo "! Restart 'pnpm dev' sekali agar .env.local terbaca."
  echo
fi

echo "Agent jalan di http://127.0.0.1:${PORT} — Ctrl+C untuk berhenti."
echo

MONITOR_TOKEN="$TOKEN" MONITOR_PORT="$PORT" \
  exec python3 "$(dirname "$0")/monitor-agent.py"
