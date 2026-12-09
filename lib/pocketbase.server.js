import "server-only";
import PocketBase from "pocketbase";
import { cookies } from "next/headers";
import { cache } from "react";

const BASE_URL =
  process.env.POCKETBASE_URL ||
  process.env.NEXT_PUBLIC_POCKETBASE_URL ||
  "http://127.0.0.1:8090";

// Koleksi yang boleh diakses dari server action (client -> server).
// `_superusers` sengaja tidak ada di sini.
const ALLOWED_COLLECTIONS = new Set([
  "users",
  "wali_murid",
  "siswa",
  "kelas",
  "mata_pelajaran",
  "ploting_guru",
  "tahun_ajaran",
  "jadwal_pelajaran",
  "hari_libur",
  "agenda_mengajar",
  "absensi",
  "kehadiran_manual",
  "presentase_penilaian",
  "pengaturan_ujian",
  "pengaturan_rapor",
  "tujuan_pembelajaran",
  "lingkup_materi",
  "nilai_formatif",
  "nilai_sumatif",
  "nilai_ujian",
  "nilai_ahb_snapshot",
  "nilai_log",
  "nilai_harian",
  "ekskul",
  "ekskul_siswa",
  "capaian_kompetensi",
  "catatan_siswa",
  "catatan_kokurikuler",
  "catatan_kasus",
  "system_log",
]);

export function assertAllowedCollection(collection) {
  if (!ALLOWED_COLLECTIONS.has(collection)) {
    throw new Error(`Koleksi tidak diizinkan: ${collection}`);
  }
}

// ---------- Ketahanan jaringan ----------
// Host PocketBase bisa mengalami packet loss / connect timeout sesaat
// (mis. UND_ERR_CONNECT_TIMEOUT). Alih-alih langsung gagal, kita coba ulang
// beberapa kali dengan timeout per-percobaan yang lebih pendek.
const MAX_ATTEMPTS = 5;
const PER_ATTEMPT_TIMEOUT_MS = 6000;

const RETRIABLE_CODES = [
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_SOCKET",
  "ECONNRESET",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "ENOTFOUND",
];

function isRetriableError(err) {
  if (!err) return false;
  if (err.name === "TimeoutError" || err.name === "AbortError") return true;
  const code = err?.cause?.code || err?.code || "";
  if (RETRIABLE_CODES.includes(code)) return true;
  // AggregateError (DNS multi-address) menyimpan kode di tiap sub-error.
  const sub = err?.cause?.errors;
  if (Array.isArray(sub) && sub.some((e) => RETRIABLE_CODES.includes(e?.code))) {
    return true;
  }
  // undici membungkus kegagalan transport sebagai TypeError("fetch failed")
  return err instanceof TypeError || err?.name === "AggregateError";
}

async function fetchWithRetry(url, options = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await fetch(url, {
        ...options,
        signal: options.signal ?? AbortSignal.timeout(PER_ATTEMPT_TIMEOUT_MS),
      });
    } catch (err) {
      lastErr = err;
      if (!isRetriableError(err) || attempt === MAX_ATTEMPTS) break;
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(2000, 300 * 2 ** (attempt - 1))),
      );
    }
  }
  throw lastErr;
}

// Pasang fetch tahan-gangguan ke instance PocketBase (dipakai SDK lewat beforeSend).
function withRetry(pb) {
  pb.beforeSend = (url, options) => ({
    url,
    options: { ...options, fetch: fetchWithRetry },
  });
  return pb;
}

// Instance PocketBase yang terautentikasi sebagai user pemanggil
// (token diambil dari cookie pb_auth), sehingga aturan (rules) koleksi
// PocketBase tetap berlaku sama seperti akses dari browser sebelumnya.
// Di-cache per request: satu halaman bisa memanggil puluhan query, dan tiap
// query sebelumnya membuat instance baru + parse cookie lagi.
export const getServerPb = cache(async () => {
  const pb = withRetry(new PocketBase(BASE_URL));
  pb.autoCancellation(false);

  const cookieStore = await cookies();
  const raw = cookieStore.get("pb_auth")?.value;

  if (raw) {
    try {
      const parsed = JSON.parse(decodeURIComponent(raw));
      const token = parsed?.token;
      const record = parsed?.record || parsed?.model || null;
      if (token) pb.authStore.save(token, record);
    } catch {
      // cookie rusak -> biarkan tidak terautentikasi
    }
  }

  return pb;
});

// Ambil record user yang sedang login dari cookie pb_auth (server-side).
export async function getCurrentUserServer() {
  const cookieStore = await cookies();
  const raw = cookieStore.get("pb_auth")?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    return parsed?.record || parsed?.model || null;
  } catch {
    return null;
  }
}

// Instance PocketBase dengan hak superuser, hanya untuk operasi istimewa
// yang memang butuh bypass rules (mis. update profil user oleh dirinya sendiri).
// Instance-nya di-cache: sebelumnya setiap pemanggilan melakukan login ulang
// ke /api/collections/_superusers/auth-with-password, sehingga satu ringkasan
// log (5 hitungan) menghasilkan 10 request. Selama token masih valid, instance
// yang sama dipakai ulang.
let adminPbPromise = null;

async function createAdminPb() {
  // Tanpa kredensial, PocketBase membalas "Cannot be blank." (validasi field
  // identity) sehingga penyebab aslinya tidak terlihat. Gagal lebih awal dengan
  // pesan yang menyebut env mana yang kosong di runtime ini.
  const email =
    process.env.POCKETBASE_ADMIN_EMAIL ||
    process.env.NEXT_PUBLIC_POCKETBASE_ADMIN_EMAIL;
  const password =
    process.env.POCKETBASE_ADMIN_PASSWORD ||
    process.env.NEXT_PUBLIC_POCKETBASE_ADMIN_PASSWORD;
  const missing = [];
  if (!email) {
    missing.push("POCKETBASE_ADMIN_EMAIL/NEXT_PUBLIC_POCKETBASE_ADMIN_EMAIL");
  }
  if (!password) {
    missing.push(
      "POCKETBASE_ADMIN_PASSWORD/NEXT_PUBLIC_POCKETBASE_ADMIN_PASSWORD",
    );
  }
  if (missing.length) {
    throw new Error(
      `Konfigurasi server belum lengkap: ${missing.join(
        ", ",
      )} kosong pada runtime ini. Isi Environment Variables di dashboard hosting lalu redeploy.`,
    );
  }

  const pb = withRetry(new PocketBase(BASE_URL));
  pb.autoCancellation(false);
  await pb.collection("_superusers").authWithPassword(email, password);
  return pb;
}

export async function getAdminPb() {
  if (adminPbPromise) {
    try {
      const cached = await adminPbPromise;
      if (cached.authStore.isValid) return cached;
    } catch {
      // login sebelumnya gagal -> coba lagi di bawah
    }
    adminPbPromise = null;
  }

  adminPbPromise = createAdminPb();
  try {
    return await adminPbPromise;
  } catch (error) {
    adminPbPromise = null;
    throw error;
  }
}
