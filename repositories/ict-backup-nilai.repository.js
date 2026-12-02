import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Data mentah untuk fitur "Download All Nilai" (backup per periode rapor).
// Semua query memakai token pemanggil supaya rules PocketBase tetap berlaku.

/* ───────────── periode & kelas ───────────── */

// Periode yang dicetak/di-backup: AHB, ASAS, dan rapor tahfizh/kombinasi.
// Tidak bergantung pada akses_rapor maupun status_akses, karena ini arsip
// nilai, bukan halaman rapor. Periode "lainnya" bertemplate akademik (mis.
// mapel Koding) tidak punya rapor, jadi tidak ditampilkan.
export async function findPeriodeRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    batch: 500,
    expand: "tahun_ajaran_id",
    filter: `(jenis_ujian = "ahb" || jenis_ujian = "asas" || template_rapor = "tahfiz" || template_rapor = "kombinasi")`,
    // Jangan sort `created`: PocketBase menolaknya dengan HTTP 400.
    // Urutan terbaru dulu tetap didapat dari `-id` (id berbasis timestamp).
    sort: "-id",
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
