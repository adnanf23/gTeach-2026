import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Akses data murni halaman ICT > Rapor > Cek & Print Rapor.
// Fungsi di sini hanya membungkus query PocketBase dan melempar error apa
// adanya; seluruh agregasi (penyusunan nilai akhir, rapor per siswa, dsb.)
// ditangani di layer services.

/* ───────────── kelas, siswa & periode rapor ───────────── */

// Seluruh kelas (expand wali kelas) untuk kartu pemilihan kelas.
export async function findKelasDenganWali() {
  const pb = await getServerPb();
  return pb.collection("kelas").getFullList({
    expand: "walikelas_id",
    requestKey: null,
  });
}

// Periode rapor yang bisa dicetak (akses_rapor atau akses_guru_rapor) + tahun ajaran.
export async function findUjianAksesRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `akses_rapor = true || akses_guru_rapor = true`,
    expand: "tahun_ajaran_id",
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

export async function findCapaianByKelas(kelasId, ujianId) {
  const pb = await getServerPb();
  return pb.collection("capaian_kompetensi").getFullList({
    filter:
      `kelas_id = "${kelasId}"` + (ujianId ? ` && ujian_id = "${ujianId}"` : ""),
    requestKey: null,
  });
}

// Pengaturan rapor dikunci (tahun ajaran, jenis rapor) — satu per semester.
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

/* ───────────── sumber nilai akhir per mapel ───────────── */

export async function findMapelSpesifikKelas(kelasId) {
  const pb = await getServerPb();
  return pb.collection("mata_pelajaran").getFullList({
    filter: `spesifik_kelas_id ~ "${kelasId}"`,
    requestKey: null,
  });
}

export async function findMapelTargetTingkat(tingkat) {
  const pb = await getServerPb();
  return pb.collection("mata_pelajaran").getFullList({
    filter: `target_tingkat ~ "${tingkat}"`,
    requestKey: null,
  });
}

export async function findPlotingByKelas(kelasId) {
  const pb = await getServerPb();
  return pb.collection("ploting_guru").getFullList({
    filter: `kelas_id ~ "${kelasId}"`,
    requestKey: null,
  });
}

// Semua ujian kelas/tingkat pada satu semester, termasuk yang `status_akses`-nya
// "tutup". Nilai AHB harus tetap masuk hitungan rapor walau ujiannya sudah
// ditutup; `tahun_ajaran_id` tetap wajib supaya nilai semester lain tidak ikut.
export async function findUjianByKelasOrTingkat({
  kelasId,
  tingkat,
  tahunAjaranId,
}) {
  const pb = await getServerPb();
  const filter = [
    `(target_kelas_id ~ "${kelasId}" || target_tingkat ~ "${tingkat}")`,
    tahunAjaranId ? `tahun_ajaran_id = "${tahunAjaranId}"` : "",
  ]
    .filter(Boolean)
    .join(" && ");
  return pb.collection("pengaturan_ujian").getFullList({
    filter,
    requestKey: null,
  });
}

// Filter `created` tidak didukung PocketBase -> disaring di kode.
function sampaiTanggal(rows, createdMax) {
  return createdMax ? rows.filter((r) => r.created <= createdMax) : rows;
}

export async function findNilaiUjianByPengaturanIds(ujianIds, createdMax) {
  const pb = await getServerPb();
  const rows = await pb.collection("nilai_ujian").getFullList({
    filter: ujianIds.map((id) => `pengaturan_ujian_id = "${id}"`).join(" || "),
    requestKey: null,
  });
  return sampaiTanggal(rows, createdMax);
}

export async function findTpByMapelIds(mapelIds) {
  const pb = await getServerPb();
  return pb.collection("tujuan_pembelajaran").getFullList({
    filter: mapelIds.map((id) => `mapel_id ~ "${id}"`).join(" || "),
    requestKey: null,
  });
}

export async function findLmByMapelIds(mapelIds) {
  const pb = await getServerPb();
  return pb.collection("lingkup_materi").getFullList({
    filter: mapelIds.map((id) => `mapel_id ~ "${id}"`).join(" || "),
    requestKey: null,
  });
}

export async function findNilaiFormatifByKelas(kelasId, createdMax) {
  const pb = await getServerPb();
  const rows = await pb.collection("nilai_formatif").getFullList({
    filter: `kelas_id = "${kelasId}"`,
    requestKey: null,
  });
  return sampaiTanggal(rows, createdMax);
}

export async function findNilaiSumatifByKelas(kelasId, createdMax) {
  const pb = await getServerPb();
  const rows = await pb.collection("nilai_sumatif").getFullList({
    filter: `kelas_id = "${kelasId}"`,
    requestKey: null,
  });
  return sampaiTanggal(rows, createdMax);
}

/* ───────────── lampiran rapor per siswa ───────────── */

export async function findAbsensiBySiswaRange({ siswaId, mulai, akhir }) {
  const pb = await getServerPb();
  return pb.collection("absensi").getFullList({
    filter: `siswa_id = "${siswaId}" && tanggal >= "${mulai}" && tanggal <= "${akhir}"`,
    requestKey: null,
  });
}

// Ploting ekskul siswa untuk satu semester. Catatannya per rapor, dipilih
// pemanggil lewat `catatan_ujian[ujian.id]`.
export async function findEkskulSiswa(siswaId, tahunAjaranId) {
  const pb = await getServerPb();
  return pb.collection("ekskul_siswa").getFullList({
    filter:
      `siswa_id = "${siswaId}"` +
      (tahunAjaranId ? ` && tahun_ajaran_id = "${tahunAjaranId}"` : ""),
    expand: "ekskul_id",
    requestKey: null,
  });
}

export async function findCatatanBySiswaKelas({ siswaId, kelasId, ujianId }) {
  const pb = await getServerPb();
  return pb.collection("catatan_siswa").getFullList({
    filter:
      `siswa_id = "${siswaId}" && kelas_id = "${kelasId}"` +
      (ujianId ? ` && ujian_id = "${ujianId}"` : ""),
    sort: "-created",
    requestKey: null,
  });
}

export async function findKokurikulerBySiswaKelas({ siswaId, kelasId, ujianId }) {
  const pb = await getServerPb();
  return pb.collection("catatan_kokurikuler").getFullList({
    filter:
      `siswa_id = "${siswaId}" && kelas_id = "${kelasId}"` +
      (ujianId ? ` && ujian_id = "${ujianId}"` : ""),
    sort: "-created",
    requestKey: null,
  });
}

export async function findKehadiranManualBySiswaKelas({
  siswaId,
  kelasId,
  ujianId,
}) {
  const pb = await getServerPb();
  return pb.collection("kehadiran_manual").getFullList({
    filter:
      `siswa_id = "${siswaId}" && kelas_id = "${kelasId}"` +
      (ujianId ? ` && ujian_id = "${ujianId}"` : ""),
    requestKey: null,
  });
}

// URL file publik (mis. tanda tangan wali kelas) dari sebuah record.
export async function getRecordFileUrl(record, filename) {
  const pb = await getServerPb();
  return pb.files.getURL(record, filename);
}

// TTD wali kelas dibaca langsung dari kelas, bukan dari objek `kelas` yang
// dikirim pemanggil. Jalur backup/download membangun objek kelas ringkas
// ({ id, tingkat, nama_kelas }) tanpa expand, sehingga `kelas.expand` kosong
// dan tanda tangan selalu "-".
export async function findTtdWalikelasByKelas(kelasId) {
  if (!kelasId) return null;
  const pb = await getServerPb();
  try {
    const kelas = await pb.collection("kelas").getOne(kelasId, {
      expand: "walikelas_id",
      requestKey: null,
    });
    const wali = kelas?.expand?.walikelas_id;
    const nama = wali?.nama_lengkap || "";
    const ttd = wali?.ttd ? pb.files.getURL(wali, wali.ttd) : null;
    return { nama, ttd };
  } catch {
    return null;
  }
}
