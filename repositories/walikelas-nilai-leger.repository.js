import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Satu-satunya lapisan yang menyentuh PocketBase untuk fitur leger walikelas.
// Fungsi di sini HANYA mengakses data (query), tanpa logika bisnis.

// Wali kelas bisa punya lebih dari satu kelas (mis. kelas tahun ajaran lama
// masih tersimpan). getFirstListItem akan melempar error kalau hasilnya >1,
// jadi daftar diambil utuh lalu dipilih di service.
export async function findKelasByWalikelas(userId) {
  const pb = await getServerPb();
  return pb.collection("kelas").getFullList({
    filter: `walikelas_id = "${userId}" || pendamping_id = "${userId}"`,
    sort: "tingkat,nama_kelas",
    requestKey: null,
  });
}

export async function findSiswaByKelas(kelasId) {
  const pb = await getServerPb();
  return pb.collection("siswa").getFullList({
    filter: `kelas_id = "${kelasId}"`,
    sort: "nama_siswa",
    requestKey: null,
  });
}

// Periode rapor yang bisa dipilih di leger — sama dengan daftar di halaman
// rapor ICT/walikelas supaya angka yang dibandingkan adalah periode yang sama.
export async function findUjianAksesRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `akses_rapor = true || akses_guru_rapor = true`,
    expand: "tahun_ajaran_id",
    requestKey: null,
  });
}

// Pengaturan rapor dikunci (tahun ajaran, jenis rapor) — sumber tanggal_rapor
// yang dipakai sebagai batas nilai, persis seperti halaman cetak rapor.
export async function findPengaturanRapor(tahunAjaranId, jenisRapor) {
  if (!tahunAjaranId || !jenisRapor) return null;
  const pb = await getServerPb();
  try {
    return await pb
      .collection("pengaturan_rapor")
      .getFirstListItem(
        `tahun_ajaran_id = "${tahunAjaranId}" && jenis_rapor = "${jenisRapor}"`,
        { requestKey: null },
      );
  } catch {
    return null;
  }
}

export async function findMapelSpesifikKelas(kelasId) {
  const pb = await getServerPb();
  return pb.collection("mata_pelajaran").getFullList({
    filter: `spesifik_kelas_id ~ "${kelasId}"`,
    requestKey: null,
  });
}

export async function findMapelByTingkat(tingkat) {
  const pb = await getServerPb();
  return pb.collection("mata_pelajaran").getFullList({
    filter: `target_tingkat ~ "${String(tingkat)}"`,
    requestKey: null,
  });
}

export async function findPlotingGuruByKelas(kelasId) {
  const pb = await getServerPb();
  return pb.collection("ploting_guru").getFullList({
    filter: `kelas_id ~ "${kelasId}"`,
    expand: "guru_id",
    requestKey: null,
  });
}

// Semua ujian kelas/tingkat pada satu semester, termasuk yang `status_akses`-nya
// "tutup" — nilai AHB yang sudah diinput tetap masuk hitungan leger.
export async function findUjianByKelas(kelasId, tingkat, tahunAjaranId) {
  const pb = await getServerPb();
  const filter = [
    `(target_kelas_id ~ "${kelasId}" || target_tingkat ~ "${String(tingkat)}")`,
    tahunAjaranId ? `tahun_ajaran_id = "${tahunAjaranId}"` : "",
  ]
    .filter(Boolean)
    .join(" && ");
  return pb.collection("pengaturan_ujian").getFullList({
    filter,
    requestKey: null,
  });
}

// Batas tanggal rapor: hanya nilai yang dibuat sampai tanggal itu yang masuk
// hitungan. PocketBase mendukung filter `created`, jadi penyaringan dilakukan
// di server (record di luar rentang tidak perlu diunduh).
const batasCreated = (createdMax) => (createdMax ? `created <= "${createdMax}"` : "");

// `nilai_ujian` tidak punya field kelas, tapi relasi balik `siswa_id.kelas_id`
// bisa difilter (terbukti: 12.235 -> 506 baris untuk satu kelas).
export async function findNilaiUjianByUjianIds(ujianIds, { kelasId, createdMax } = {}) {
  if (ujianIds.length === 0) return [];
  const pb = await getServerPb();
  const filter = [
    `(${ujianIds.map((id) => `pengaturan_ujian_id = "${id}"`).join(" || ")})`,
    kelasId ? `siswa_id.kelas_id = "${kelasId}"` : "",
    batasCreated(createdMax),
  ]
    .filter(Boolean)
    .join(" && ");
  return pb.collection("nilai_ujian").getFullList({
    filter,
    requestKey: null,
  });
}

export async function findTpByMapelIds(mapelIds) {
  const pb = await getServerPb();
  const filter = mapelIds.map((id) => `mapel_id ~ "${id}"`).join(" || ");
  return pb.collection("tujuan_pembelajaran").getFullList({
    filter,
    requestKey: null,
  });
}

export async function findLmByMapelIds(mapelIds) {
  const pb = await getServerPb();
  const filter = mapelIds.map((id) => `mapel_id ~ "${id}"`).join(" || ");
  return pb.collection("lingkup_materi").getFullList({
    filter,
    requestKey: null,
  });
}

const filterKelasBatas = (kelasId, createdMax) =>
  [`kelas_id = "${kelasId}"`, batasCreated(createdMax)].filter(Boolean).join(" && ");

export async function findNilaiFormatifByKelas(kelasId, createdMax) {
  const pb = await getServerPb();
  return pb.collection("nilai_formatif").getFullList({
    filter: filterKelasBatas(kelasId, createdMax),
    requestKey: null,
  });
}

export async function findNilaiSumatifByKelas(kelasId, createdMax) {
  const pb = await getServerPb();
  return pb.collection("nilai_sumatif").getFullList({
    filter: filterKelasBatas(kelasId, createdMax),
    requestKey: null,
  });
}
