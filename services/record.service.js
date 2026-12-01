import { describeError } from "@/lib/app-error";
import { semesterAktif, semesterUntukTanggal } from "@/lib/semester";
import * as recordRepository from "@/repositories/record.repository";
import { findAllTahunAjaran } from "@/repositories/tahun-ajaran.repository";
import { writeLog } from "@/services/systemLog.service";

// Koleksi yang menyimpan tahun_ajaran_id (sesuai skema PocketBase).
const TAHUN_AJARAN_COLLECTIONS = new Set([
  "nilai_formatif",
  "nilai_sumatif",
  "nilai_ujian",
  "tujuan_pembelajaran",
  "lingkup_materi",
  "pengaturan_ujian",
  "catatan_kasus",
  "agenda_mengajar",
  "absensi",
]);

// Koleksi yang semesternya ditentukan tanggal record itu sendiri, bukan
// semester yang sedang aktif. Guru bisa mengisi agenda/absensi untuk tanggal
// lampau (mis. mengisi susulan), dan record itu harus masuk semester tanggalnya.
const KEPEMILIKAN_PER_TANGGAL = {
  agenda_mengajar: "date",
  absensi: "tanggal",
};

let taCache = { list: null, at: 0 };

async function getTahunAjaranList() {
  const now = Date.now();
  if (taCache.list && now - taCache.at < 60_000) return taCache.list;
  try {
    const list = await findAllTahunAjaran();
    taCache = { list, at: now };
    return list;
  } catch {
    return [];
  }
}

// TP & LM adalah milik semester kelasnya, bukan semester yang kebetulan aktif
// di pengaturan. Tanpa ini, materi yang dibuat saat membuka semester lama
// tercatat di semester aktif lalu muncul di sana.
async function tahunAjaranDariKelas(kelasId) {
  if (!kelasId) return null;
  try {
    const rec = await recordRepository.findOne("kelas", kelasId);
    const rel = rec?.tahun_ajaran_id;
    const id = Array.isArray(rel) ? rel[0] || "" : rel || "";
    return id || null;
  } catch {
    return null;
  }
}

const SEMESTER_DARI_KELAS = new Set([
  "tujuan_pembelajaran",
  "lingkup_materi",
  "nilai_formatif",
  "nilai_sumatif",
]);

// Isi otomatis tahun_ajaran_id bila belum diisi.
async function withActiveTahunAjaran(collection, data) {
  if (!TAHUN_AJARAN_COLLECTIONS.has(collection)) return data;
  if (!data || typeof data !== "object") return data;
  if (typeof FormData !== "undefined" && data instanceof FormData) return data;
  if (data.tahun_ajaran_id) return data;

  if (SEMESTER_DARI_KELAS.has(collection)) {
    const kelasId = Array.isArray(data.kelas_id)
      ? data.kelas_id[0]
      : data.kelas_id;
    const taId = await tahunAjaranDariKelas(kelasId);
    if (taId) return { ...data, tahun_ajaran_id: taId };
  }

  const list = await getTahunAjaranList();
  if (list.length === 0) return data;

  const fieldTanggal = KEPEMILIKAN_PER_TANGGAL[collection];
  const ta = fieldTanggal
    ? semesterUntukTanggal(data[fieldTanggal], list)
    : semesterAktif(list);

  if (!ta?.id) return data;
  return { ...data, tahun_ajaran_id: ta.id };
}

// Saat tanggal record dipindah, semesternya harus ikut pindah. Hanya
// menyentuh record yang tanggalnya benar-benar berubah; kalau tanggal tidak
// dikirim, `tahun_ajaran_id` yang sudah ada dibiarkan.
async function withTahunAjaranSaatPindahTanggal(collection, data) {
  const fieldTanggal = KEPEMILIKAN_PER_TANGGAL[collection];
  if (!fieldTanggal) return data;
  if (!data || typeof data !== "object") return data;
  if (typeof FormData !== "undefined" && data instanceof FormData) return data;
  if (!data[fieldTanggal]) return data;

  const list = await getTahunAjaranList();
  if (list.length === 0) return data;

  const ta = semesterUntukTanggal(data[fieldTanggal], list);
  if (!ta?.id) return data;
  return { ...data, tahun_ajaran_id: ta.id };
}

// Catat aksi CRUD ke system_log. Kegagalan logging tidak boleh menggagalkan
// operasi utama, dan menulis ke system_log sendiri tidak perlu dicatat lagi.
async function logCrud(verb, collection, id) {
  if (collection === "system_log") return;
  try {
    await writeLog({
      type: verb === "menghapus" ? "warning" : "info",
      msg: `${verb} data '${collection}'${id ? ` [${id}]` : ""}.`,
      endpoint: "-",
      statusCode: 200,
      payload: { aksi: verb, collection, recordId: id || null },
    });
  } catch {
    /* abaikan error logging */
  }
}

// Service generik: membungkus tiap operasi agar mengembalikan { data, error }
// (objek polos), sehingga action cukup meneruskan hasilnya.
async function run(operation) {
  try {
    return { data: await operation(), error: null };
  } catch (error) {
    return { data: null, error: describeError(error) };
  }
}

export async function getFullList(collection, options) {
  return run(() => recordRepository.findFullList(collection, options));
}

export async function getList(collection, page, perPage, options) {
  return run(() =>
    recordRepository.findList(collection, page, perPage, options),
  );
}

export async function getOne(collection, id, options) {
  return run(() => recordRepository.findOne(collection, id, options));
}

export async function getFirstListItem(collection, filter, options) {
  return run(() => recordRepository.findFirst(collection, filter, options));
}

// Nilai ujian AHB hanya boleh dibuat sampai `tanggal_rapor` di pengaturan rapor
// semester tersebut. Tanpa batas ini, nilai bisa terus masuk setelah rapor
// ditutup dan ikut mengubah angka rapor yang sudah dicetak.
//
// Import Excel membuat ratusan record sekaligus, jadi hasil lookup di-cache
// singkat (kunci: ujian id -> jenis + semester, semester -> batas tanggal).
const CACHE_TTL_MS = 60_000;
let ujianCache = new Map();
let batasAhbCache = new Map();

async function getUjianRingkas(ujianId) {
  const hit = ujianCache.get(ujianId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  let value = null;
  try {
    const u = await recordRepository.findFirst(
      "pengaturan_ujian",
      `id = "${ujianId}"`,
    );
    const rel = u?.tahun_ajaran_id;
    value = {
      jenis: u?.jenis_ujian || "",
      tahunAjaranId: Array.isArray(rel) ? rel[0] || "" : rel || "",
    };
  } catch {
    value = null;
  }
  ujianCache.set(ujianId, { value, at: Date.now() });
  return value;
}

async function getBatasAhb(tahunAjaranId) {
  const hit = batasAhbCache.get(tahunAjaranId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  let value = null;
  try {
    const pr = await recordRepository.findFirst(
      "pengaturan_rapor",
      `tahun_ajaran_id = "${tahunAjaranId}" && jenis_rapor = "ahb"`,
    );
    value = pr?.tanggal_rapor ? String(pr.tanggal_rapor).slice(0, 10) : null;
  } catch {
    value = null;
  }
  batasAhbCache.set(tahunAjaranId, { value, at: Date.now() });
  return value;
}

// Perbandingan tanggal harus memakai kalender lokal (server berjalan di WIB),
// bukan UTC — toISOString() bisa mundur sehari sebelum pukul 07.00 WIB.
function tanggalLokalHariIni() {
  const d = new Date();
  const bulan = String(d.getMonth() + 1).padStart(2, "0");
  const tanggal = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${bulan}-${tanggal}`;
}

async function assertNilaiAhbSebelumTanggalRapor(data) {
  const ujianId = Array.isArray(data?.pengaturan_ujian_id)
    ? data.pengaturan_ujian_id[0]
    : data?.pengaturan_ujian_id;
  if (!ujianId) return;

  const ujian = await getUjianRingkas(ujianId);
  if (!ujian || ujian.jenis !== "ahb") return;
  if (!ujian.tahunAjaranId) return;

  const batas = await getBatasAhb(ujian.tahunAjaranId);
  if (!batas) return;

  const hariIni = tanggalLokalHariIni();
  if (hariIni > batas) {
    throw new Error(`Nilai AHB sudah ditutup. Batas input tanggal ${batas}.`);
  }
}

export async function create(collection, data, options) {
  return run(async () => {
    if (collection === "nilai_ujian") await assertNilaiAhbSebelumTanggalRapor(data);
    const payload = await withActiveTahunAjaran(collection, data);
    const result = await recordRepository.insert(collection, payload, options);
    if (!options?.skipLog) await logCrud("menambah", collection, result?.id);
    return result;
  });
}

export async function update(collection, id, data, options) {
  return run(async () => {
    const payload = await withTahunAjaranSaatPindahTanggal(
      collection,
      data,
      options,
    );
    const result = await recordRepository.modify(
      collection,
      id,
      payload,
      options,
    );
    if (!options?.skipLog) await logCrud("memperbarui", collection, id);
    return result;
  });
}

export async function remove(collection, id) {
  return run(async () => {
    const result = await recordRepository.remove(collection, id);
    await logCrud("menghapus", collection, id);
    return result;
  });
}
