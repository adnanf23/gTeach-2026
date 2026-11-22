import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Kelas tempat user menjadi walikelas / pendamping.
export async function findKelasGuru(filter) {
  const pb = await getServerPb();
  return pb.collection("kelas").getFullList({
    filter,
    sort: "tingkat,nama_kelas",
    requestKey: null,
  });
}

// Mata pelajaran yang cocok dengan filter kelas/tingkat.
export async function findMapel(filter) {
  const pb = await getServerPb();
  return pb.collection("mata_pelajaran").getFullList({
    filter,
    sort: "nama_mapel",
    requestKey: null,
  });
}

// Capaian kompetensi sesuai filter kelas + mapel.
export async function findCapaianKompetensi(filter) {
  const pb = await getServerPb();
  return pb.collection("capaian_kompetensi").getFullList({
    filter,
    sort: "-created",
    expand: "mapel_id,kelas_id",
    requestKey: null,
  });
}

// Periode capaian: AHB & ASAS (satu capaian per mapel per kelas per ujian).
export async function findUjianAksesRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `akses_rapor = true || akses_guru_rapor = true`,
    expand: "tahun_ajaran_id",
    requestKey: null,
  });
}
