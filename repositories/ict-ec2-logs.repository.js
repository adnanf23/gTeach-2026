import "server-only";

// ---------------------------------------------------------------------------
// Akses ke server EC2 (PocketBase + nginx) melalui monitor agent HTTP.
//
// Sebelumnya layer ini memanggil binary `ssh` lewat execFile. Itu tidak bisa
// jalan di Vercel: image Node milik Vercel tidak menyertakan `ssh`, dan tidak
// ada filesystem persisten untuk private key. Sekarang frontend menghubungi
// agent kecil yang berjalan DI server EC2 (lihat agent/monitor-agent.js).
//
// Agent hanya menerima nama perintah dari daftar putih + parameter angka,
// jadi tidak ada shell bebas dari sisi frontend.
//
// Env:
//   MONITOR_AGENT_URL    mis. https://monitor.ggans.my.id
//   MONITOR_AGENT_TOKEN  token rahasia, sama dengan MONITOR_TOKEN di agent
// ---------------------------------------------------------------------------

const AGENT_URL = (process.env.MONITOR_AGENT_URL || "").replace(/\/+$/, "");
const AGENT_TOKEN = process.env.MONITOR_AGENT_TOKEN || "";

const REQUEST_TIMEOUT_MS = 15000;

export function isServerConfigured() {
  return Boolean(AGENT_URL && AGENT_TOKEN);
}

// Host yang ditampilkan di UI (bukan kredensial):
// MONITOR_AGENT_HOST > EC2_HOST > host dari URL agent.
export function serverLabel() {
  if (process.env.MONITOR_AGENT_HOST) return process.env.MONITOR_AGENT_HOST;
  if (process.env.EC2_HOST) return process.env.EC2_HOST;
  try {
    return new URL(AGENT_URL).hostname;
  } catch {
    return AGENT_URL || "";
  }
}

async function run(cmd, params = {}) {
  if (!isServerConfigured()) {
    throw new Error(
      "Monitor agent belum dikonfigurasi (MONITOR_AGENT_URL/MONITOR_AGENT_TOKEN).",
    );
  }

  let response;
  try {
    response = await fetch(`${AGENT_URL}/run`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${AGENT_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ cmd, params }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    // Jangan bocorkan token/URL ke UI.
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new Error("Monitor agent tidak merespons (timeout).");
    }
    throw new Error("Tidak bisa menghubungi monitor agent.");
  }

  if (response.status === 401) {
    throw new Error("Token monitor agent ditolak.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Respons monitor agent tidak valid.");
  }

  if (!response.ok) {
    throw new Error(payload?.error || "Monitor agent menolak permintaan.");
  }

  // Agent sengaja tidak mengembalikan stderr. Perintah yang gagal tetap
  // menghasilkan string kosong supaya parser menganggap "tidak ada data",
  // sama seperti perilaku `2>/dev/null || true` sebelumnya.
  if (!payload.ok && payload.error === "timeout") {
    throw new Error("Perintah di server melewati batas waktu.");
  }

  return String(payload.out || "");
}

// Perintah tetap — nama perintah dipetakan ke perintah nyata di sisi agent.
export async function findJournalLogs({ lines = 300 } = {}) {
  return run("journal", { lines });
}

export async function findNginxAccess({ lines = 200 } = {}) {
  return run("nginx-access", { lines });
}

export async function findNginxError({ lines = 200 } = {}) {
  return run("nginx-error", { lines });
}

// Status ringan untuk header halaman log.
export async function findServerHealth() {
  return run("health");
}

// CPU, RAM, disk, info host, service, proses, unit systemd, config nginx,
// dan port — semuanya dalam satu permintaan.
export async function findServerResources() {
  return run("resources");
}
