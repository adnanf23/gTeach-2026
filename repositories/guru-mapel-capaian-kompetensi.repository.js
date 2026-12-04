import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Kelas + mapel yang diampu guru mapel (sumber combo kelas/mapel).
export async function findPlotingGuru(guruId) {
  const pb = await getServerPb();
  return pb.collection("ploting_guru").getFullList({
    filter: `guru_id = "${guruId}"`,
    expand: "mapel_id,kelas_id",
    requestKey: null,
  });
}

// Capaian kompetensi sesuai filter kelas + mapel (+ ujian).
export async function findCapaianKompetensi(filter) {
  const pb = await getServerPb();
  return pb.collection("capaian_kompetensi").getFullList({
    filter,
    sort: "-created",
    expand: "mapel_id,kelas_id",
    requestKey: null,
  });
}

// Periode capaian: AHB & ASAS.
export async function findUjianAksesRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `akses_rapor = true || akses_guru_rapor = true`,
    expand: "tahun_ajaran_id",
    requestKey: null,
  });
}
