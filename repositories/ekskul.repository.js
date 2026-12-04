import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

const q = (str) => String(str).replace(/"/g, '\\"');

/* ───────────── master ekskul ───────────── */

export async function findEkskulAll() {
  const pb = await getServerPb();
  return pb.collection("ekskul").getFullList({
    sort: "urutan,nama",
    requestKey: null,
  });
}

export async function findEkskulByNama(nama) {
  const pb = await getServerPb();
  return pb.collection("ekskul").getFirstListItem(`nama = "${q(nama)}"`, {
    requestKey: null,
  });
}

export async function createEkskul(data) {
  const pb = await getServerPb();
  return pb.collection("ekskul").create(data, { requestKey: null });
}

export async function updateEkskul(id, data) {
  const pb = await getServerPb();
  return pb.collection("ekskul").update(id, data, { requestKey: null });
}

export async function deleteEkskul(id) {
  const pb = await getServerPb();
  return pb.collection("ekskul").delete(id, { requestKey: null });
}

export async function countPlotingByEkskul(ekskulId) {
  const pb = await getServerPb();
  return pb.collection("ekskul_siswa").getList(1, 1, {
    filter: `ekskul_id = "${q(ekskulId)}"`,
    requestKey: null,
  });
}

/* ───────────── kelas & siswa ───────────── */

export async function findKelasAll() {
  const pb = await getServerPb();
  return pb.collection("kelas").getFullList({
    sort: "tingkat,nama_kelas",
    requestKey: null,
  });
}

export async function findKelasByGuru(userId) {
  if (!userId) return [];
  const pb = await getServerPb();
  const id = q(userId);
  return pb.collection("kelas").getFullList({
    filter: `walikelas_id = "${id}" || pendamping_id = "${id}"`,
    sort: "tingkat,nama_kelas",
    requestKey: null,
  });
}

export async function findSiswaByKelas(kelasId) {
  if (!kelasId) return [];
  const pb = await getServerPb();
  return pb.collection("siswa").getFullList({
    filter: `kelas_id = "${q(kelasId)}"`,
    sort: "nama_siswa",
    requestKey: null,
  });
}

/* ───────────── ploting ───────────── */

export async function findPlotingBySiswaIds(siswaIds, tahunAjaranId) {
  if (!siswaIds?.length) return [];
  const pb = await getServerPb();
  const filter =
    `(${siswaIds.map((id) => `siswa_id = "${q(id)}"`).join(" || ")})` +
    (tahunAjaranId ? ` && tahun_ajaran_id = "${q(tahunAjaranId)}"` : "");
  return pb.collection("ekskul_siswa").getFullList({
    filter,
    expand: "ekskul_id",
    requestKey: null,
  });
}

export async function findPlotingBySiswaRange(siswaId, tahunAjaranId) {
  const pb = await getServerPb();
  return pb.collection("ekskul_siswa").getFullList({
    filter:
      `siswa_id = "${q(siswaId)}"` +
      (tahunAjaranId ? ` && tahun_ajaran_id = "${q(tahunAjaranId)}"` : ""),
    expand: "ekskul_id",
    requestKey: null,
  });
}

export async function createPloting(data) {
  const pb = await getServerPb();
  return pb.collection("ekskul_siswa").create(data, { requestKey: null });
}

export async function findPlotingById(id) {
  if (!id) return null;
  const pb = await getServerPb();
  try {
    return await pb.collection("ekskul_siswa").getOne(id, { requestKey: null });
  } catch {
    return null;
  }
}

export async function updatePloting(id, data) {
  const pb = await getServerPb();
  return pb.collection("ekskul_siswa").update(id, data, { requestKey: null });
}

export async function deletePloting(id) {
  const pb = await getServerPb();
  return pb.collection("ekskul_siswa").delete(id, { requestKey: null });
}

/* ───────────── ujian (periode rapor) ───────────── */

// Periode yang punya rapor: AHB & ASAS dianggap satu rapor per jenis per
// semester, jadi pilih satu ujian per jenis (yang terbaru).
export async function findUjianRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `akses_guru_rapor = true`,
    expand: "tahun_ajaran_id",
    sort: "-id",
    requestKey: null,
  });
}

/* ───────────── tahun ajaran ───────────── */

export async function findSemesterAktif() {
  const pb = await getServerPb();
  try {
    return await pb.collection("tahun_ajaran").getFirstListItem("is_aktif = true", {
      requestKey: null,
    });
  } catch {
    return null;
  }
}
