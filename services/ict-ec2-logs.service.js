import { describeError } from "@/lib/app-error";
import { cached } from "@/lib/cache";
import { getCurrentUserServer } from "@/lib/pocketbase.server";
import * as ec2 from "@/repositories/ict-ec2-logs.repository";

// ---------------------------------------------------------------------------
// Otorisasi
// Halaman /ict sudah dijaga proxy.js, tapi server action bisa dipanggil dari
// luar halaman itu — dan action ini menjalankan SSH ke server. Setiap service
// di bawah wajib melewati pengecekan ini.
// ---------------------------------------------------------------------------
const DENIED = "Akses ditolak.";

async function isAllowed() {
  const user = await getCurrentUserServer();
  return user?.role === "ict" || user?.role === "admin";
}

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

// "2026-12-04T06:18:53+00:00 host pocketbase[49432]: pesan"
const JOURNAL_RE =
  /^(\d{4}-\d{2}-\d{2}T[0-9:.+-]+)\s+(\S+)\s+(\S+?):\s?(.*)$/;

function parseJournal(raw) {
  return String(raw)
    .split("\n")
    .filter((l) => l.trim())
    .map((line) => {
      const m = line.match(JOURNAL_RE);
      const message = m ? m[4] : line;
      const lower = message.toLowerCase();
      let level = "info";
      if (/panic|fatal/.test(lower)) level = "error";
      else if (/\[error\]|error|failed|refused|timed out/.test(lower)) level = "error";
      else if (/warn/.test(lower)) level = "warning";
      return {
        time: m ? m[1] : "",
        unit: m ? m[3] : "pocketbase",
        level,
        message,
      };
    })
    .reverse();
}

// Combined log format:
// ip - - [04/Dec/2026:12:39:00 +0000] "GET /path HTTP/1.1" 200 1372 "-" "ua"
const ACCESS_RE =
  /^(\S+)\s+\S+\s+\S+\s+\[([^\]]+)\]\s+"(\S+)\s+(\S+)[^"]*"\s+(\d{3})\s+(\d+|-)\s+"([^"]*)"\s+"([^"]*)"/;

// Access log (combined), dipotong sesuai kebutuhan UI:
// ip, waktu, method, path, status, bytes. `referer` dan `userAgent` dibuang:
// user agent mayoritas hanya "node"/"-" dan referer hampir selalu "-",
// sementara keduanya menambah ~3 KB per 200 baris pada payload JSON.
function parseAccess(raw) {
  return String(raw)
    .split("\n")
    .filter((l) => l.trim())
    .map((line) => {
      const m = line.match(ACCESS_RE);
      if (!m) return null;
      return {
        ip: m[1],
        time: m[2],
        method: m[3],
        path: m[4],
        status: Number(m[5]),
        bytes: m[6] === "-" ? 0 : Number(m[6]),
      };
    })
    .filter(Boolean)
    .reverse();
}

// Error log nginx:
// 2026/12/04 06:18:48 [error] 684#684: *285477 connect() failed ... client: 1.2.3.4, ...
function parseNginxError(raw) {
  const RE = /^(\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}) \[(\w+)\] ([^:]+):\s*(.*)$/;
  return String(raw)
    .split("\n")
    .filter((l) => l.trim())
    .map((line) => {
      const m = line.match(RE);
      if (!m) return null;
      const detail = m[4];
      const client = detail.match(/client:\s*([^,]+)/)?.[1] || "-";
      const request = detail.match(/request:\s*"([^"]+)"/)?.[1] || "";
      // Buang bagian yang menduplikasi kolom client/request agar baris tetap ringkas.
      const message = detail
        .replace(/,?\s*client:\s*[^,]+/g, "")
        .replace(/,?\s*request:\s*"[^"]*"/g, "")
        .replace(/,?\s*upstream:\s*"[^"]*"/g, "")
        .replace(/,?\s*host:\s*"[^"]*"/g, "")
        .replace(/,?\s*referrer:\s*"[^"]*"/g, "")
        .replace(/,?\s*server:\s*[^,]+/g, "")
        .trim();
      return {
        time: m[1],
        client,
        request,
        message: message || detail,
      };
    })
    .filter(Boolean)
    .reverse();
}

// ---------------------------------------------------------------------------
// API service
// ---------------------------------------------------------------------------

export function getEc2Status() {
  return {
    configured: ec2.isServerConfigured(),
    host: ec2.serverLabel(),
    user: "monitor-agent",
  };
}

// ---------------------------------------------------------------------------
// Semua log EC2 (journal + access + error) untuk satu refresh halaman.
// Ketiganya dijalankan PARALEL: dengan SSH multiplexing (lihat repository)
// koneksi kedua dan ketiga menumpang sesi master, sehingga paralel lebih
// cepat daripada satu perintah gabungan yang menanggung total byte serial.
// Hasilnya di-cache 2 detik agar beberapa komponen yang meminta bersamaan
// tidak memicu SSH berulang.
// ---------------------------------------------------------------------------
const LOG_BUNDLE_TTL_MS = 2000;

export async function getEc2LogBundle({ journalLines = 300, nginxLines = 200 } = {}) {
  if (!(await isAllowed())) {
    return emptyBundle(DENIED);
  }

  try {
    const data = await cached(
      `ec2:log-bundle:${journalLines}:${nginxLines}`,
      LOG_BUNDLE_TTL_MS,
      async () => {
        const [journalRaw, accessRaw, errorRaw] = await Promise.all([
          ec2.findJournalLogs({ lines: journalLines }),
          ec2.findNginxAccess({ lines: nginxLines }),
          ec2.findNginxError({ lines: nginxLines }),
        ]);
        return buildBundle(journalRaw, accessRaw, errorRaw);
      },
    );
    return { ...data, error: null };
  } catch (error) {
    return emptyBundle(error.message || describeError(error));
  }
}

function emptyBundle(error) {
  return {
    journal: { entries: [], counts: { total: 0, error: 0, warning: 0 } },
    access: { rows: [], counts: { total: 0, failed: 0, serverError: 0 } },
    nginxError: { rows: [] },
    error,
  };
}

function buildBundle(journalRaw, accessRaw, errorRaw) {
  const journalEntries = parseJournal(journalRaw);
  const accessRows = parseAccess(accessRaw);
  const errorRows = parseNginxError(errorRaw);

  return {
    journal: {
      entries: journalEntries,
      counts: {
        total: journalEntries.length,
        error: journalEntries.filter((e) => e.level === "error").length,
        warning: journalEntries.filter((e) => e.level === "warning").length,
      },
    },
    access: {
      rows: accessRows,
      counts: {
        total: accessRows.length,
        failed: accessRows.filter((r) => r.status >= 400).length,
        serverError: accessRows.filter((r) => r.status >= 500).length,
      },
    },
    nginxError: { rows: errorRows },
  };
}

// ---------------------------------------------------------------------------
// Sumber daya server EC2
// ---------------------------------------------------------------------------

// Baris "cpu..." dari /proc/stat -> { total, idle }
function parseStatBlock(block) {
  const out = {};
  for (const line of block.split("\n")) {
    if (!line.startsWith("cpu")) continue;
    const parts = line.trim().split(/\s+/);
    const nums = parts.slice(1).map(Number);
    if (nums.length < 4) continue;
    out[parts[0]] = {
      total: nums.reduce((a, b) => a + b, 0),
      idle: nums[3] + (nums[4] || 0),
    };
  }
  return out;
}

function usageBetween(before, after) {
  const out = {};
  for (const key of Object.keys(after)) {
    const a = after[key];
    const b = before[key];
    if (!b) continue;
    const dTotal = a.total - b.total;
    const dIdle = a.idle - b.idle;
    out[key] =
      dTotal > 0 ? Math.max(0, Math.min(100, (1 - dIdle / dTotal) * 100)) : 0;
  }
  return out;
}

function section(raw, name) {
  const re = new RegExp(`@@${name}\\n([\\s\\S]*?)(?=\\n@@|$)`);
  return (raw.match(re)?.[1] || "").trim();
}

function parseResources(raw) {
  const cpuUsage = usageBetween(
    parseStatBlock(section(raw, "STAT1")),
    parseStatBlock(section(raw, "STAT2")),
  );
  const perCore = Object.keys(cpuUsage)
    .filter((k) => /^cpu\d+$/.test(k))
    .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)))
    .map((k) => cpuUsage[k]);

  // free -b: baris Mem: total used free shared buff/cache available
  const memLine = section(raw, "MEM")
    .split("\n")
    .find((l) => l.startsWith("Mem:"));
  const mem = (memLine || "").trim().split(/\s+/).slice(1).map(Number);
  const [memTotal, memUsed, , , , memAvailable] = mem;
  const memUsedReal = memTotal ? memTotal - (memAvailable || 0) : memUsed || 0;

  // df -B1 /: Filesystem 1B-blocks Used Available Use% Mounted
  const diskLine = section(raw, "DISK")
    .split("\n")
    .filter((l) => l.trim())
    .pop();
  const disk = (diskLine || "").trim().split(/\s+/);
  const diskTotal = Number(disk[1]) || 0;
  const diskUsed = Number(disk[2]) || 0;
  const diskFree = Number(disk[3]) || 0;

  const cpuModel = section(raw, "CPUINFO").replace(/^model name\s*:\s*/, "").trim();

  const hostLines = section(raw, "HOST").split("\n").map((l) => l.trim());
  const [hostname, kernel, uptimePretty, uptimeSince, nproc, loadavg] = hostLines;
  const [load1, load5, load15] = (loadavg || "").split(/\s+/).map(Number);

  const services = section(raw, "SERVICES").split("\n").map((l) => l.trim());

  const processes = section(raw, "PROC")
    .split("\n")
    .slice(1)
    .map((line) => {
      const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.+)$/);
      if (!m) return null;
      return { pid: Number(m[1]), rss: Number(m[2]) * 1024, etime: m[3], name: m[4] };
    })
    .filter(Boolean);

  return {
    host: {
      hostname: hostname || "",
      kernel: kernel || "",
      uptimePretty: uptimePretty || "",
      bootedAt: uptimeSince || "",
      cores: Number(nproc) || perCore.length || 0,
      cpuModel,
      loadavg: [load1 || 0, load5 || 0, load15 || 0],
      services: {
        pocketbase: services[0] === "active",
        nginx: services[1] === "active",
      },
    },
    cpu: {
      usage: cpuUsage.cpu || 0,
      perCore,
    },
    memory: {
      total: memTotal || 0,
      used: memUsedReal,
      available: memAvailable || 0,
      usedPercent: memTotal ? (memUsedReal / memTotal) * 100 : 0,
    },
    disk: {
      total: diskTotal,
      used: diskUsed,
      free: diskFree,
      usedPercent: diskTotal ? (diskUsed / diskTotal) * 100 : 0,
    },
    processes,
    ports: parsePorts(section(raw, "PORTS")),
    units: parseUnits(section(raw, "UNITS")),
    nginxServers: parseNginxServers(section(raw, "NGINX")),
    ec2: parseEc2Meta(section(raw, "EC2")),
  };
}

// Metadata instance AWS (IMDSv2), urutan baris:
// instance-id, instance-type, public-ipv4, local-ipv4, AZ, region.
// Agent di luar EC2 mengisi "none", jadi nilai kosong/"none" -> null.
function parseEc2Meta(raw) {
  const clean = (v) => {
    const s = String(v || "").trim();
    return !s || s === "none" ? null : s;
  };
  const lines = String(raw || "")
    .split("\n")
    .map((l) => l.trim());

  return {
    instanceId: clean(lines[0]),
    instanceType: clean(lines[1]),
    publicIp: clean(lines[2]),
    privateIp: clean(lines[3]),
    availabilityZone: clean(lines[4]),
    region: clean(lines[5]),
    // true kalau agent benar-benar berjalan di EC2.
    detected: Boolean(clean(lines[0])),
  };
}

// ss -ltnpH:
// LISTEN 0 4096 127.0.0.1:8090 0.0.0.0:* users:(("pocketbase",pid=49432,fd=14))
// Tanpa hak root, bagian `users:(...)` tidak ada — parsing harus tetap jalan.
const SS_RE = /^LISTEN\s+\d+\s+\d+\s+(\S+)\s+\S+/;
const SS_USER_RE = /users:\(\("([^"]+)",pid=(\d+)/;

function parsePorts(raw) {
  // Kunci berdasarkan port saja, supaya baris IPv4 dan IPv6 untuk port yang
  // sama tergabung walau nama proses tidak tersedia.
  const byPort = new Map();

  for (const line of raw.split("\n")) {
    const m = line.trim().match(SS_RE);
    if (!m) continue;

    const address = m[1];
    if (!address) continue;

    const idx = address.lastIndexOf(":");
    if (idx < 0) continue;
    const host = address.slice(0, idx);
    const port = Number(address.slice(idx + 1));
    if (!Number.isFinite(port)) continue;

    const owner = line.match(SS_USER_RE);
    const processName = owner ? owner[1] : "-";
    const pid = owner ? Number(owner[2]) : 0;

    const existing = byPort.get(port);
    if (existing) {
      if (!existing.bindings.includes(host)) existing.bindings.push(host);
      // Lengkapi nama proses kalau baris berikutnya punya info pemilik.
      if (existing.processName === "-" && processName !== "-") {
        existing.processName = processName;
        existing.pid = pid;
      }
      continue;
    }

    byPort.set(port, { port, processName, pid, bindings: [host] });
  }

  return Array.from(byPort.values()).sort((a, b) => a.port - b.port);
}

// ---------------------------------------------------------------------------
// Daftar service systemd
// systemctl list-units --no-legend: "UNIT LOAD ACTIVE SUB DESCRIPTION"
// ---------------------------------------------------------------------------
const UNIT_RE = /^(\S+\.service)\s+(\S+)\s+(\S+)\s+(\S+)\s*(.*)$/;

function parseUnits(raw) {
  return String(raw)
    .split("\n")
    .map((line) => line.replace(/^[●✗×*!]\s*/, "").trim())
    .map((line) => line.match(UNIT_RE))
    .filter(Boolean)
    .map((m) => ({
      name: m[1],
      load: m[2],
      active: m[3],
      sub: m[4],
      description: m[5].trim(),
    }))
    .sort((a, b) => {
      if (a.active !== b.active) return a.active === "active" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

// ---------------------------------------------------------------------------
// nginx -T: seluruh konfigurasi yang dimuat, dengan header
// "# configuration file /etc/nginx/sites-enabled/xxx:"
// Diambil server block → listen, server_name, proxy_pass, root.
// ---------------------------------------------------------------------------
function splitConfigFiles(raw) {
  const parts = String(raw).split(/^# configuration file (.+?):\s*$/m);
  if (parts.length < 3) {
    return [{ file: "nginx.conf", content: String(raw) }];
  }
  const out = [];
  for (let i = 1; i < parts.length; i += 2) {
    out.push({ file: parts[i].trim(), content: parts[i + 1] || "" });
  }
  return out;
}

function listenPort(rest) {
  const token = rest.split(/[\s;]/).filter(Boolean)[0] || "";
  const port = token.match(/(\d+)$/);
  return port ? Number(port[1]) : null;
}

function parseNginxServers(raw) {
  const servers = [];

  for (const { file, content } of splitConfigFiles(raw)) {
    let cur = null;
    let depth = 0;

    for (const rawLine of content.split("\n")) {
      const line = rawLine.replace(/#.*$/, "").trim();
      if (!line) continue;

      if (!cur) {
        if (/^server\s*\{/.test(line)) {
          cur = {
            file,
            serverName: "",
            listen: [],
            proxyPass: [],
            returns: [],
            root: "",
            ssl: false,
            aliases: [],
          };
          depth = 1;
        }
        continue;
      }

      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;

      if (depth === 1) {
        if (line.startsWith("server_name")) {
          const names = line
            .replace(/^server_name\s*/, "")
            .replace(/;$/, "")
            .split(/\s+/)
            .filter(Boolean);
          cur.serverName = names[0] || "";
          cur.aliases = names.slice(1);
        } else if (line.startsWith("listen")) {
          const port = listenPort(line.replace(/^listen\s*/, ""));
          if (port != null) cur.listen.push(port);
          if (/\bssl\b/.test(line)) cur.ssl = true;
        } else if (line.startsWith("root")) {
          cur.root = line.replace(/^root\s*/, "").replace(/;$/, "");
        } else if (line.startsWith("ssl_certificate")) {
          cur.ssl = true;
        }
      }

      // proxy_pass bisa berada di baris sendiri atau menempel di baris
      // `location / { proxy_pass ...; }`, jadi dicari di seluruh baris.
      for (const pass of line.matchAll(/proxy_pass\s+(\S+?)\s*;/g)) {
        cur.proxyPass.push(pass[1]);
      }
      // return 301 https://...;  |  return 404;
      const ret = line.match(/^return\s+(\d{3})(?:\s+(\S+?))?\s*;/);
      if (ret) cur.returns.push(ret[2] ? `${ret[1]} ${ret[2]}` : ret[1]);

      depth += opens - closes;
      if (depth <= 0) {
        cur.listen = Array.from(new Set(cur.listen)).sort((a, b) => a - b);
        cur.proxyPass = Array.from(new Set(cur.proxyPass));
        cur.returns = Array.from(new Set(cur.returns));
        if (cur.serverName || cur.listen.length) servers.push(cur);
        cur = null;
        depth = 0;
      }
    }
  }

  return servers.sort((a, b) => {
    const na = a.serverName || "";
    const nb = b.serverName || "";
    return na.localeCompare(nb);
  });
}

const RESOURCES_TTL_MS = 5000;
export async function getEc2Resources() {
  if (!(await isAllowed())) {
    return { error: DENIED };
  }
  try {
    const data = await cached("ec2:resources", RESOURCES_TTL_MS, async () =>
      parseResources(await ec2.findServerResources()),
    );
    return { ...data, error: null };
  } catch (error) {
    return { error: error.message || describeError(error) };
  }
}

// Status ringan khusus header halaman log. Berbeda dari getEc2Resources yang
// sengaja mengukur 2 sampel CPU dan membaca daftar unit + konfigurasi nginx;
// di sini cukup service, uptime, RAM, dan disk.
const HEALTH_TTL_MS = 5000;

export async function getEc2Health() {
  if (!(await isAllowed())) {
    return { error: DENIED };
  }
  try {
    const data = await cached("ec2:health", HEALTH_TTL_MS, async () => {
      const raw = await ec2.findServerHealth();
      const [pbStatus, nginxStatus, uptime, mem, disk, loadavg, nproc] = raw
        .split("---\n")
        .map((s) => s.trim());

      const [memTotal, memUsed, memAvail] = (mem || "").split(/\s+/).map(Number);
      const [diskTotal, diskUsed, diskFree] = (disk || "").split(/\s+/).map(Number);
      const [load1, load5, load15] = (loadavg || "").split(/\s+/).map(Number);

      return {
        services: {
          pocketbase: pbStatus === "active",
          nginx: nginxStatus === "active",
        },
        uptime,
        loadavg: [load1 || 0, load5 || 0, load15 || 0],
        cores: Number(nproc) || 0,
        memory: {
          total: memTotal || 0,
          used: memUsed || 0,
          available: memAvail || 0,
          usedPercent: memTotal ? ((memTotal - memAvail) / memTotal) * 100 : 0,
        },
        disk: {
          total: diskTotal || 0,
          used: diskUsed || 0,
          free: diskFree || 0,
          usedPercent: diskTotal ? (diskUsed / diskTotal) * 100 : 0,
        },
      };
    });

    return { ...data, error: null };
  } catch (error) {
    return { error: error.message || describeError(error) };
  }
}
