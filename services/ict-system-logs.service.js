import { describeError } from "@/lib/app-error";
import { cached } from "@/lib/cache";
import * as ictSystemLogsRepository from "@/repositories/ict-system-logs.repository";

// Tipe log yang dihitung pada ringkasan (sama dengan yang dipakai halaman).
const COUNT_TYPES = ["succes", "warning", "info", "error"];

// ---------------------------------------------------------------------------
// Daftar log dengan paginasi + filter + urutan.
// Filter dirakit di halaman (bergantung state interaktif) lalu diteruskan.
// ---------------------------------------------------------------------------
export async function getSystemLogs({ page, perPage, filter, sort }) {
  try {
    const result = await ictSystemLogsRepository.findLogs({
      page,
      perPage,
      filter,
      sort,
      expand: "user_id",
    });

    return {
      logs: result.items,
      totalItems: result.totalItems,
      error: null,
    };
  } catch (error) {
    return { logs: [], totalItems: 0, error: describeError(error) };
  }
}

// ---------------------------------------------------------------------------
// Semua log (untuk export Excel).
// ---------------------------------------------------------------------------
export async function getAllSystemLogs({ filter, sort }) {
  try {
    const logs = await ictSystemLogsRepository.findAllLogs({
      filter,
      sort,
      expand: "user_id",
    });
    return { logs, error: null };
  } catch (error) {
    return { logs: [], error: describeError(error) };
  }
}

// ---------------------------------------------------------------------------
// Statistik global per tipe (bukan hanya halaman yang sedang tampil)
// ---------------------------------------------------------------------------
export async function getSystemLogCounts() {
  try {
    const [all, ...perType] = await Promise.all([
      ictSystemLogsRepository.countLogs({ fields: "id" }),
      ...COUNT_TYPES.map((t) =>
        ictSystemLogsRepository.countLogs({
          fields: "id",
          filter: `type = "${t}"`,
        }),
      ),
    ]);

    return {
      totalAll: all.totalItems,
      typeCounts: Object.fromEntries(
        COUNT_TYPES.map((t, i) => [t, perType[i].totalItems]),
      ),
      error: null,
    };
  } catch (error) {
    return { error: describeError(error) };
  }
}

// ---------------------------------------------------------------------------
// Statistik log per bucket (hari) untuk periode ini & pembanding.
//
// Pendekatan "ambil semua record lalu hitung di Node" TERBUKTI TIDAK LAYAK:
// 60.000 record butuh ~22 detik, dan satu pemanggilan nyata memakan 83 detik
// sehingga halaman menggantung di "Memuat data…".
//
// Sebaliknya, query hitungan (perPage=1, fields=id) terukur cepat di server
// ini: 35-48 ms per hari. Jadi yang dilakukan: hitung per bucket secara
// berurutan dalam gelombang kecil (COUNT_CONCURRENCY), plus hitungan total &
// per tipe untuk kedua periode.
// ---------------------------------------------------------------------------
const STATS_TTL_MS = 300000; // 5 menit
const STATS_TYPES = ["succes", "warning", "info", "error"];
// Server produksi hanya 1 GB RAM: jangan pernah menembak banyak query sekaligus.
// Dua query paralel sudah cukup cepat dan jauh lebih aman.
const STATS_CONCURRENCY = 2;
const STATS_RETRIES = 2;

function isoToPb(iso) {
  // PocketBase menyimpan created sebagai "YYYY-MM-DD HH:MM:SS.sssZ".
  return String(iso).replace("T", " ");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function countRange(startIso, endIso, type) {
  const filter =
    `created >= "${isoToPb(startIso)}" && created < "${isoToPb(endIso)}"` +
    (type ? ` && type = "${type}"` : "");

  // PocketBase bisa sesaat menolak koneksi (restart akibat OOM) atau menjawab
  // HTML 502 dari nginx. Ulangi beberapa kali sebelum menyerah, supaya satu
  // kegagalan sesaat tidak membuat seluruh halaman error.
  let lastError;
  for (let attempt = 0; attempt <= STATS_RETRIES; attempt += 1) {
    try {
      const res = await ictSystemLogsRepository.countLogs({
        fields: "id",
        filter,
      });
      return res.totalItems;
    } catch (error) {
      lastError = error;
      if (attempt === STATS_RETRIES) break;
      await sleep(300 * 2 ** attempt);
    }
  }
  throw lastError;
}

async function runBatched(tasks) {
  const out = new Array(tasks.length);
  let partial = false;

  for (let i = 0; i < tasks.length; i += STATS_CONCURRENCY) {
    const batch = tasks.slice(i, i + STATS_CONCURRENCY);
    // allSettled: satu bucket gagal tidak boleh menjatuhkan seluruh halaman.
    const res = await Promise.allSettled(batch.map((t) => t()));
    res.forEach((r, k) => {
      if (r.status === "fulfilled") {
        out[i + k] = r.value;
      } else {
        out[i + k] = 0;
        partial = true;
      }
    });
  }

  return { values: out, partial };
}

export async function getLogComparison({
  curStart,
  curEnd,
  prevStart,
  prevEnd,
}) {
  const key = `syslog:compare2:${curStart}:${curEnd}:${prevStart}:${prevEnd}`;

  const run = async () => {
    // Bucket dibentuk dari rentang periode ini; periode pembanding punya
    // jumlah bucket sama (dipetakan per indeks).
    const startMs = new Date(curStart).getTime();
    const endMs = new Date(curEnd).getTime();
    const prevMs = new Date(prevStart).getTime();
    const slotMs = Math.max(1, Math.round((endMs - startMs) / 1000)) * 1000;
    const count = Math.max(1, Math.ceil((endMs - startMs) / slotMs));

    const buckets = [];
    for (let i = 0; i < count; i += 1) {
      const s = startMs + i * slotMs;
      const e = Math.min(s + slotMs, endMs);
      buckets.push({
        start: new Date(s).toISOString(),
        end: new Date(e).toISOString(),
        cur: 0,
        prev: 0,
      });
    }

    // Tugas: [cur bucket, prev bucket, total cur, total prev, tipe cur×4, tipe prev×4]
    const tasks = [];
    const labels = [];
    buckets.forEach((b, i) => {
      const ps = new Date(prevMs + i * slotMs).toISOString();
      const pe = new Date(Math.min(prevMs + (i + 1) * slotMs, new Date(prevEnd).getTime())).toISOString();
      labels.push({ kind: "cur", i });
      tasks.push(() => countRange(b.start, b.end));
      labels.push({ kind: "prev", i });
      tasks.push(() => countRange(ps, pe));
    });

    // Total & per tipe. WAJIB dibatasi concurrency: menembak 10 query paralel
    // terbukti membuat PocketBase/nginx menjawab HTML (bukan JSON) sehingga
    // halaman menampilkan error. Diukur: 10 paralel = gagal, 2 paralel = aman.
    const { values: totalValues, partial: totalsPartial } = await runBatched([
      () => countRange(curStart, curEnd),
      () => countRange(prevStart, prevEnd),
      ...STATS_TYPES.map((t) => () => countRange(curStart, curEnd, t)),
      ...STATS_TYPES.map((t) => () => countRange(prevStart, prevEnd, t)),
    ]);

    const { values: bucketValues, partial: bucketsPartial } = await runBatched(tasks);
    bucketValues.forEach((v, k) => {
      const { kind, i } = labels[k];
      buckets[i][kind] = v;
    });

    const [totalCur, totalPrev, ...typeCounts] = totalValues;
    const partial = totalsPartial || bucketsPartial;
    const typesCur = {};
    const typesPrev = {};
    STATS_TYPES.forEach((t, i) => {
      typesCur[t] = typeCounts[i] || 0;
      typesPrev[t] = typeCounts[STATS_TYPES.length + i] || 0;
    });

    return {
      buckets: buckets.map((b) => ({
        start: b.start,
        end: b.end,
        cur: b.cur,
        prev: b.prev,
      })),
      totalCur,
      totalPrev,
      typesCur,
      typesPrev,
      truncated: false,
      // true kalau sebagian bucket gagal dihitung (server sedang sibuk).
      // Halaman tetap menampilkan angka, dengan catatan agar tidak menyesatkan.
      partial,
    };
  };

  try {
    const data = await cached(key, STATS_TTL_MS, run);
    return { ...data, error: null };
  } catch (error) {
    // Jangan menampilkan "Something went wrong" yang tidak informatif.
    const raw = describeError(error);
    const message =
      /something went wrong|failed to fetch|fetch failed|ECONNREFUSED|502|504/i.test(
        String(raw),
      )
        ? "Server log sedang tidak dapat dihubungi (PocketBase kemungkinan restart). Coba muat ulang beberapa saat lagi."
        : raw;
    return { error: message };
  }
}

// ---------------------------------------------------------------------------
// Jumlah log pada beberapa rentang waktu sekaligus.
// Dibatasi 6 query paralel per gelombang: PocketBase di server produksi
// menggantung bila menerima lebih dari itu sekaligus.
// ---------------------------------------------------------------------------
const COUNT_CONCURRENCY = 6;
const PAST_BUCKET_TTL_MS = 600000;

function rangeFilter({ start, end, type }) {
  const range = `created >= "${start}" && created < "${end}"`;
  return type ? `${range} && type = "${type}"` : range;
}

// Rentang yang sudah lewat sepenuhnya tidak akan berubah lagi (created
// diisi otomatis oleh PocketBase), jadi aman di-cache. Rentang yang masih
// berjalan — hari ini, minggu ini, bulan ini — selalu diambil live.
function isPastRange({ end }) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  return new Date(end).getTime() <= todayStart.getTime();
}

function countOne(range) {
  const run = () =>
    ictSystemLogsRepository
      .countLogs({ fields: "id", filter: rangeFilter(range) })
      .then((res) => res.totalItems);

  if (!isPastRange(range)) return run();
  return cached(`syslog:count:${JSON.stringify(range)}`, PAST_BUCKET_TTL_MS, run);
}

async function countInBatches(ranges) {
  const results = new Array(ranges.length);

  for (let i = 0; i < ranges.length; i += COUNT_CONCURRENCY) {
    const batch = ranges.slice(i, i + COUNT_CONCURRENCY);
    const res = await Promise.all(batch.map(countOne));
    res.forEach((v, k) => {
      results[i + k] = v;
    });
  }

  return results;
}

export async function getLogCounts(ranges = []) {
  try {
    const results = await countInBatches(ranges);

    return {
      counts: Object.fromEntries(ranges.map((r, i) => [r.key, results[i]])),
      error: null,
    };
  } catch (error) {
    return { counts: {}, error: describeError(error) };
  }
}

// ---------------------------------------------------------------------------
// User relasi untuk log yang masuk lewat realtime (expand manual di halaman).
// ---------------------------------------------------------------------------
export async function getSystemLogUser(userId) {
  try {
    const user = await ictSystemLogsRepository.findUserById(userId);
    return { user, error: null };
  } catch (error) {
    return { user: null, error: describeError(error) };
  }
}
