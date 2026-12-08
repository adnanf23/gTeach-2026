import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Riwayat perubahan nilai formatif & sumatif. Hanya mencatat nilai yang
// diubah atau dihapus — nilai baru tidak dicatat.

function rel(value) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export async function findRiwayatPerubahan({
  kelasId,
  mapelId,
  tipe,
  tahunAjaranId,
  limit = 200,
}) {
  const pb = await getServerPb();
  const filter = [
    kelasId ? `kelas_id = "${kelasId}"` : "",
    mapelId ? `mapel_id = "${mapelId}"` : "",
    tipe ? `tipe = "${tipe}"` : "",
    tahunAjaranId ? `tahun_ajaran_id = "${tahunAjaranId}"` : "",
  ]
    .filter(Boolean)
    .join(" && ");

  const res = await pb.collection("nilai_log").getList(1, limit, {
    filter: filter || undefined,
    sort: "-created",
    expand: "siswa_id",
    requestKey: null,
  });

  return res.items.map((r) => ({
    id: r.id,
    tipe: r.tipe,
    aksi: r.aksi,
    field: r.field,
    kolom_id: rel(r.kolom_id),
    kolom_nama: r.kolom_nama || "",
    nilai_lama: r.nilai_lama,
    nilai_baru: r.nilai_baru,
    record_id: r.record_id || "",
    created: r.created,
    siswa_id: rel(r.siswa_id),
    siswa_nama: r.expand?.siswa_id?.nama_siswa || "",
    kelas_id: rel(r.kelas_id),
    mapel_id: rel(r.mapel_id),
  }));
}

export async function insertLogMany(rows) {
  if (rows.length === 0) return;
  const pb = await getServerPb();
  // PocketBase di server ini menolak batch request (403 "Batch requests are
  // not allowed"), sehingga log dibuat satu per satu. Kegagalan satu baris
  // tidak menggagalkan baris lain; error pertama dilempar di akhir agar
  // pemanggil tetap tahu bila semuanya gagal.
  let lastError = null;
  for (const row of rows) {
    try {
      await pb.collection("nilai_log").create(row, { requestKey: null });
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
}

export async function findLogById(id) {
  const pb = await getServerPb();
  return pb.collection("nilai_log").getOne(id, { requestKey: null });
}

export async function findNilaiById(koleksi, id) {
  const pb = await getServerPb();
  return pb.collection(koleksi).getOne(id, { requestKey: null });
}

export async function updateNilai(koleksi, id, data) {
  const pb = await getServerPb();
  return pb.collection(koleksi).update(id, data, { requestKey: null });
}
