#!/usr/bin/env python3
# ---------------------------------------------------------------------------
# gTeach monitor agent
#
# Dijalankan DI SERVER EC2 (bersama PocketBase + nginx), bukan di Vercel.
# Tugasnya satu: menjalankan perintah baca yang sudah ditetapkan, lalu
# mengembalikan stdout-nya sebagai JSON.
#
# Hanya memakai standard library Python 3 (tanpa pip install), karena server
# EC2 tidak menyediakan Node.js.
#
# Tidak ada shell bebas: request hanya boleh meminta `cmd` dari daftar ALLOWED.
# Semua parameter divalidasi ulang di sini, jadi walaupun frontend disusupi,
# agent ini tidak bisa dipakai menjalankan perintah sembarangan.
#
# Env:
#   MONITOR_TOKEN  (wajib)  token rahasia; harus sama dengan di Vercel
#   MONITOR_PORT   (opsi)   default 9101
#   MONITOR_BIND   (opsi)   default 127.0.0.1
#
# Jalankan: python3 monitor-agent.py
# ---------------------------------------------------------------------------

import hmac
import json
import os
import shlex
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = os.environ.get("MONITOR_TOKEN", "")
PORT = int(os.environ.get("MONITOR_PORT") or 9101)
BIND = os.environ.get("MONITOR_BIND") or "127.0.0.1"

EXEC_TIMEOUT_S = 15
MAX_BODY_BYTES = 4096
MAX_OUTPUT_BYTES = 16 * 1024 * 1024

if len(TOKEN) < 24:
    sys.stderr.write(
        "MONITOR_TOKEN wajib diisi dan minimal 24 karakter. "
        "Contoh: openssl rand -hex 32\n"
    )
    sys.exit(1)

# Shell non-interaktif sering tanpa /usr/sbin, padahal nginx/ss/systemctl
# ada di sana. Tanpa ini perintah bisa "command not found".
SAFE_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"


def clamp_int(value, fallback, low, high):
    try:
        n = int(value)
    except (TypeError, ValueError):
        return fallback
    return max(low, min(high, n))


def bash_script(lines):
    """Jalankan beberapa baris sebagai satu skrip bash (tanpa input pengguna)."""
    script = "export PATH=" + SAFE_PATH + "\n" + "\n".join(lines)
    return ["/bin/bash", "-c", script]


# ---------------------------------------------------------------------------
# Daftar perintah yang diizinkan. Setiap entri mengembalikan argv (list), jadi
# tidak ada string shell berisi input pengguna.
# ---------------------------------------------------------------------------
def cmd_journal(params):
    n = clamp_int(params.get("lines"), 300, 1, 2000)
    return ["sudo", "-n", "journalctl", "-u", "pocketbase",
            "--no-pager", "-o", "short-iso", "-n", str(n)]


def cmd_nginx_access(params):
    n = clamp_int(params.get("lines"), 200, 1, 2000)
    return ["sudo", "-n", "tail", "-n", str(n), "/var/log/nginx/access.log"]


def cmd_nginx_error(params):
    n = clamp_int(params.get("lines"), 200, 1, 2000)
    return ["sudo", "-n", "tail", "-n", str(n), "/var/log/nginx/error.log"]


def cmd_nginx_config(params):
    return ["sudo", "-n", "nginx", "-T"]


def cmd_ports(params):
    # Tanpa sudo: `ss -l` tetap bisa membaca daftar port. Nama proses hanya
    # muncul kalau diizinkan; itu cukup, dan menghindari aturan sudoers untuk
    # `ss` yang bisa dipakai membaca proses milik user lain.
    return bash_script(["ss -ltnpH 2>/dev/null || ss -ltnH 2>/dev/null || true"])


def cmd_resources(params):
    # Identitas instance diambil dari metadata AWS (IMDSv2). Token diambil
    # sekali, lalu tiap field dicetak dengan `echo` agar selalu diakhiri
    # newline (tanpa itu nilainya menempel dan parser salah membaca).
    # Di luar EC2, tiap field berisi "none" dan UI menampilkan "-".
    imds_helper = [
        "IMDS_TOK=$(curl -s -m 2 -X PUT "
        '"http://169.254.169.254/latest/api/token" '
        '-H "X-aws-ec2-metadata-token-ttl-seconds: 60" 2>/dev/null)',
        "imds() {",
        '  if [ -z "$IMDS_TOK" ]; then echo none; return; fi',
        '  _v=$(curl -s -m 2 -H "X-aws-ec2-metadata-token: $IMDS_TOK" '
        '"http://169.254.169.254/latest/meta-data/$1" 2>/dev/null)',
        '  if [ -n "$_v" ]; then echo "$_v"; else echo none; fi',
        "}",
    ]
    return bash_script([
        *imds_helper,
        "echo '@@STAT1'",
        "cat /proc/stat",
        "sleep 0.4",
        "echo '@@STAT2'",
        "cat /proc/stat",
        "echo '@@MEM'",
        "free -b",
        "echo '@@DISK'",
        "df -B1 /",
        "echo '@@CPUINFO'",
        "grep -m1 'model name' /proc/cpuinfo",
        "echo '@@HOST'",
        # Parser memakai urutan baris, jadi tidak boleh ada baris kosong.
        "(uname -n 2>/dev/null || cat /proc/sys/kernel/hostname 2>/dev/null || echo '-')",
        "uname -srm",
        "uptime -p",
        "uptime -s",
        "nproc",
        "cat /proc/loadavg",
        "echo '@@EC2'",
        "imds instance-id",
        "imds instance-type",
        "imds public-ipv4",
        "imds local-ipv4",
        "imds placement/availability-zone",
        "imds placement/region",
        "echo '@@SERVICES'",
        "systemctl is-active pocketbase 2>/dev/null",
        "systemctl is-active nginx 2>/dev/null",
        "echo '@@PROC'",
        "ps -eo pid,rss,etime,comm --sort=-rss | head -6",
        "echo '@@UNITS'",
        "LC_ALL=C systemctl list-units --type=service --all "
        "--no-legend --no-pager --plain 2>/dev/null",
        "echo '@@NGINX'",
        "sudo -n nginx -T 2>/dev/null",
        "echo '@@PORTS'",
        # Tanpa sudo seperti di cmd_ports: daftar port tetap terbaca, nama
        # proses muncul bila diizinkan.
        "ss -ltnpH 2>/dev/null || ss -ltnH 2>/dev/null || true",
    ])


def cmd_health(params):
    return bash_script([
        "systemctl is-active pocketbase 2>/dev/null",
        "echo '---'",
        "systemctl is-active nginx 2>/dev/null",
        "echo '---'",
        "uptime -p 2>/dev/null",
        "echo '---'",
        "free -b | awk 'NR==2{print $2,$3,$7}'",
        "echo '---'",
        "df -B1 / | awk 'NR==2{print $2,$3,$4}'",
        "echo '---'",
        "cat /proc/loadavg",
        "echo '---'",
        "nproc",
    ])


ALLOWED = {
    "journal": cmd_journal,
    "nginx-access": cmd_nginx_access,
    "nginx-error": cmd_nginx_error,
    "nginx-config": cmd_nginx_config,
    "ports": cmd_ports,
    "resources": cmd_resources,
    "health": cmd_health,
}


# ---------------------------------------------------------------------------
# Eksekusi
# ---------------------------------------------------------------------------
def run_argv(argv):
    try:
        proc = subprocess.run(
            argv,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=EXEC_TIMEOUT_S,
        )
        out = proc.stdout[:MAX_OUTPUT_BYTES].decode("utf-8", "replace")
        return {
            "ok": proc.returncode == 0,
            # stderr sengaja tidak pernah dikirim agar path/host internal
            # tidak bocor ke browser.
            "out": out,
            "error": None if proc.returncode == 0 else "exit_%d" % proc.returncode,
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "out": "", "error": "timeout"}
    except FileNotFoundError:
        return {"ok": False, "out": "", "error": "not_installed"}
    except OSError:
        return {"ok": False, "out": "", "error": "exec_error"}


class Handler(BaseHTTPRequestHandler):
    server_version = "gteach-monitor"
    sys_version = ""

    def log_message(self, fmt, *args):
        # Log ringkas saja; jangan mencatat header (bisa memuat token).
        sys.stderr.write("%s %s\n" % (self.command, self.path))

    def _send(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("cache-control", "no-store")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send(404, {"error": "not_found"})

    def do_POST(self):
        if self.path != "/run":
            return self._send(404, {"error": "not_found"})

        auth = self.headers.get("authorization", "")
        token = auth[7:] if auth.startswith("Bearer ") else ""
        if not hmac.compare_digest(token.encode(), TOKEN.encode()):
            return self._send(401, {"error": "unauthorized"})

        try:
            length = int(self.headers.get("content-length") or 0)
        except ValueError:
            return self._send(400, {"error": "content-length tidak valid"})
        if length > MAX_BODY_BYTES:
            return self._send(413, {"error": "body terlalu besar"})

        raw = self.rfile.read(length) if length else b""
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except (ValueError, UnicodeDecodeError):
            return self._send(400, {"error": "body bukan JSON valid"})
        if not isinstance(body, dict):
            return self._send(400, {"error": "body harus objek JSON"})

        cmd = str(body.get("cmd") or "")
        builder = ALLOWED.get(cmd)
        if builder is None:
            return self._send(400, {"error": "cmd tidak diizinkan"})

        params = body.get("params")
        if not isinstance(params, dict):
            params = {}

        argv = builder(params)
        result = run_argv(argv)
        self._send(200, result)


def main():
    server = ThreadingHTTPServer((BIND, PORT), Handler)
    server.daemon_threads = True
    sys.stderr.write(
        "monitor-agent listening on http://%s:%d\n" % (BIND, PORT)
    )
    sys.stderr.write("perintah tersedia: %s\n" % ", ".join(sorted(ALLOWED)))
    sys.stderr.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
