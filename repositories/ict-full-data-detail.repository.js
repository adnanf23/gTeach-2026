import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Satu-satunya lapisan yang menyentuh PocketBase untuk fitur full data nilai
// siswa ICT (per kelas & mapel).

export async function findKelasById(kelasId) {
  const pb = await getServerPb();
  return pb.collection("kelas").getOne(kelasId, { requestKey: null });
}

export async function findMapelById(mapelId) {
  const pb = await getServerPb();
  return pb
    .collection("mata_pelajaran")
    .getOne(mapelId, { requestKey: null });
}

export async function findSiswaByKelas(kelasId) {
  const pb = await getServerPb();
  return pb.collection("siswa").getFullList({
    filter: `kelas_id = "${kelasId}"`,
    sort: "nama_siswa",
    requestKey: null,
  });
}

// TP & LM dimiliki per semester. Tanpa filter tahun ajaran, materi semester
// lain ikut terbawa saat pindah semester walau nilainya sudah kosong.
const filterMateri = (base, tahunAjaranId) =>
  [base, tahunAjaranId ? `tahun_ajaran_id = "${tahunAjaranId}"` : ""]
    .filter(Boolean)
    .join(" && ");

export async function findTpByMapelKelas(mapelId, kelasId, tahunAjaranId) {
  const pb = await getServerPb();
  return pb.collection("tujuan_pembelajaran").getFullList({
    filter: filterMateri(
      `mapel_id ~ "${mapelId}" && kelas_id ~ "${kelasId}"`,
      tahunAjaranId,
    ),
    requestKey: null,
  });
}

export async function findLmByMapelKelas(mapelId, kelasId, tahunAjaranId) {
  const pb = await getServerPb();
  return pb.collection("lingkup_materi").getFullList({
    filter: filterMateri(
      `mapel_id ~ "${mapelId}" && kelas_id ~ "${kelasId}"`,
      tahunAjaranId,
    ),
    requestKey: null,
  });
}

export async function findUjianAktifByKelas(kelasId, tingkat) {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `status_akses = "buka" && (target_kelas_id ~ "${kelasId}" || target_tingkat ~ "${String(tingkat)}")`,
    requestKey: null,
  });
}

// Semua ujian semester ini, termasuk yang sudah ditutup — dipakai menghitung
// nilai rapor. Status `tutup` hanya mengunci input, bukan perhitungan.
export async function findUjianNilaiByKelas(kelasId, tingkat, tahunAjaranId) {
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

export async function findAbsensiByKelas(kelasId) {
  const pb = await getServerPb();
  return pb.collection("absensi").getFullList({
    filter: `kelas_id ~ "${kelasId}"`,
    requestKey: null,
  });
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

export async function findNilaiFormatifByTpIds(kelasId, tpIds) {
  const pb = await getServerPb();
  const tpFilter = tpIds.map((id) => `tp_id ~ "${id}"`).join(" || ");
  return pb.collection("nilai_formatif").getFullList({
    filter: `kelas_id ~ "${kelasId}" && (${tpFilter})`,
    requestKey: null,
  });
}

export async function findNilaiSumatifByLmIds(kelasId, lmIds) {
  const pb = await getServerPb();
  const lpFilter = lmIds.map((id) => `lm_id ~ "${id}"`).join(" || ");
  return pb.collection("nilai_sumatif").getFullList({
    filter: `kelas_id ~ "${kelasId}" && (${lpFilter})`,
    requestKey: null,
  });
}

export async function findNilaiUjianByMapelSiswa(mapelId, ujianIds, siswaIds) {
  const pb = await getServerPb();
  const ujianFilter = ujianIds
    .map((id) => `pengaturan_ujian_id = "${id}"`)
    .join(" || ");
  const siswaFilter = siswaIds.length
    ? siswaIds.map((id) => `siswa_id = "${id}"`).join(" || ")
    : `id = ""`;
  return pb.collection("nilai_ujian").getFullList({
    filter: `mapel_id = "${mapelId}" && (${ujianFilter}) && (${siswaFilter})`,
    requestKey: null,
  });
}

// Dipakai saat menghapus TP/LP: ambil nilai terkait sebelum dihapus.
export async function findNilaiFormatifByTpId(tpId) {
  const pb = await getServerPb();
  return pb.collection("nilai_formatif").getFullList({
    filter: `tp_id = "${tpId}"`,
    requestKey: null,
  });
}

export async function findNilaiSumatifByLmId(lmId) {
  const pb = await getServerPb();
  return pb.collection("nilai_sumatif").getFullList({
    filter: `lm_id = "${lmId}"`,
    requestKey: null,
  });
}
