import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Data mentah untuk fitur "Download All Nilai" (backup per periode rapor).
// Semua query memakai token pemanggil supaya rules PocketBase tetap berlaku.

/* ───────────── periode & kelas ───────────── */

export async function findPeriodeRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    batch: 500,
    filter: `(jenis_ujian = "ahb" || jenis_ujian = "asas")`,
    expand: "tahun_ajaran_id",
    requestKey: null,
  });
}

export async function findKelasSemua() {
  const pb = await getServerPb();
  return pb.collection("kelas").getFullList({
    batch: 500,
    expand: "walikelas_id,tahun_ajaran_id",
    sort: "nama_kelas",
    requestKey: null,
  });
}

/* ───────────── nilai per periode ───────────── */

export async function findSiswaByKelasIds(kelasIds) {
  if (!kelasIds.length) return [];
  const pb = await getServerPb();
  const kf = kelasIds.map((id) => `kelas_id = "${id}"`).join(" || ");
  return pb.collection("siswa").getFullList({
    batch: 500,
    filter: `(${kf})`,
    sort: "nama_siswa",
    fields: "id,nama_siswa,nis,nisn,kelas_id",
    requestKey: null,
  });
}

export async function findNilaiUjianPeriode(ujianId) {
  const pb = await getServerPb();
  return pb.collection("nilai_ujian").getFullList({
    batch: 500,
    filter: `pengaturan_ujian_id ~ "${ujianId}"`,
    fields: "id,siswa_id,mapel_id,nilai",
    requestKey: null,
  });
}

export async function findMapelByIds(mapelIds) {
  if (!mapelIds.length) return [];
  const pb = await getServerPb();
  const kf = mapelIds.map((id) => `id = "${id}"`).join(" || ");
  return pb.collection("mata_pelajaran").getFullList({
    batch: 500,
    filter: `(${kf})`,
    fields: "id,nama_mapel,Label",
    requestKey: null,
  });
}
