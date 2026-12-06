import { describeError } from "@/lib/app-error";
import { cached } from "@/lib/cache";
import * as ictServerLogsRepository from "@/repositories/ict-server-logs.repository";

// Level log PocketBase: -4 debug, 0 info, 4 warning, 8 error.
export const LEVEL_DEBUG = -4;
export const LEVEL_INFO = 0;
export const LEVEL_WARNING = 4;
export const LEVEL_ERROR = 8;

function escapeFilter(value) {
  return String(value).replace(/["\\]/g, "\\$&");
}

function levelFilter(level) {
  if (level === "warning") return `level = ${LEVEL_WARNING}`;
  if (level === "error") return `level = ${LEVEL_ERROR}`;
  if (level === "debug") return `level = ${LEVEL_DEBUG}`;
  return "";
}

function buildFilter({ level, search, onlyErrors }) {
  const parts = [];
  const lvl = levelFilter(level);
  if (lvl) parts.push(lvl);
  if (onlyErrors) parts.push(`level >= ${LEVEL_WARNING}`);

  const q = String(search || "").trim();
  if (q) {
    const e = escapeFilter(q);
    parts.push(`(message ~ "${e}" || data.url ~ "${e}")`);
  }

  return parts.length ? parts.join(" && ") : undefined;
}

export async function getServerLogs({ page = 1, perPage = 25, level, search, sort = "-created" }) {
  try {
    const filter = buildFilter({ level, search });
    const result = await ictServerLogsRepository.findServerLogs({
      page,
      perPage,
      filter,
      sort,
    });

    return { logs: result.items, totalItems: result.totalItems, error: null };
  } catch (error) {
    return { logs: [], totalItems: 0, error: describeError(error) };
  }
}

// ---------------------------------------------------------------------------
// Ringkasan log.
//
// PENTING (server produksi hanya 1 GB RAM): jangan pernah menjalankan
// `pb.logs.getStats()` tanpa rentang waktu atau filter `data.status` — di
// server ini keduanya membuat PocketBase kehabisan memori dan di-OOM-kill.
// Yang dipakai hanya hitungan `fields=id` pada jendela 24 jam, hasilnya
// di-cache lama karena angka agregat tidak perlu real-time.
// ---------------------------------------------------------------------------
const SUMMARY_WINDOW_HOURS = 24;
const LOG_SUMMARY_TTL_MS = 300000; // 5 menit

function windowSince(hours) {
  return new Date(Date.now() - hours * 3600 * 1000)
    .toISOString()
    .replace("T", " ");
}

export async function getServerLogSummary({ hours = SUMMARY_WINDOW_HOURS } = {}) {
  const since = windowSince(hours);

  const run = async () => {
    const [all, warnings, errors] = await Promise.all([
      ictServerLogsRepository.countServerLogs({
        filter: `created >= "${since}"`,
      }),
      ictServerLogsRepository.countServerLogs({
        filter: `created >= "${since}" && level = ${LEVEL_WARNING}`,
      }),
      ictServerLogsRepository.countServerLogs({
        filter: `created >= "${since}" && level = ${LEVEL_ERROR}`,
      }),
    ]);

    return {
      total: all.totalItems,
      warning: warnings.totalItems,
      errorCount: errors.totalItems,
      windowHours: hours,
    };
  };

  try {
    const data = await cached(
      `server-logs:summary:${hours}`,
      LOG_SUMMARY_TTL_MS,
      run,
    );
    return { ...data, error: null };
  } catch (error) {
    return { error: describeError(error) };
  }
}

// ---------------------------------------------------------------------------
// Satu paket untuk halaman Log Server: daftar + ringkasan.
// Grafik volume per jam sengaja dihapus: satu-satunya sumbernya adalah
// `pb.logs.getStats()` yang tidak didukung di server produksi (400/504 dan
// memicu OOM). Kartu ringkasan sudah memberi gambaran volume.
// ---------------------------------------------------------------------------
export async function getServerLogsBoard({
  page = 1,
  perPage = 25,
  level,
  search,
  sort = "-created",
} = {}) {
  try {
    const [list, summary] = await Promise.all([
      getServerLogs({ page, perPage, level, search, sort }),
      getServerLogSummary(),
    ]);

    return {
      logs: list.logs,
      totalItems: list.totalItems,
      summary: summary.error ? null : summary,
      error: list.error || summary.error || null,
    };
  } catch (error) {
    return { logs: [], totalItems: 0, summary: null, error: describeError(error) };
  }
}
