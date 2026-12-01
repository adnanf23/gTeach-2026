import "server-only";

import * as snapshotRepository from "@/repositories/nilai-ahb-snapshot.repository";

// Nilai AHB dibekukan untuk dashboard wali murid begitu `tanggal_rapor` rapor
// AHB terlewat. Selama rapor AHB masih berjalan, nilai tetap dibaca live
// supaya perbaikan nilai langsung terlihat orang tua.
//
// Dashboard lain (walikelas, ICT, admin, leger) tetap membaca nilai live.

function tanggalLokalHariIni() {
  const d = new Date();
  const bulan = String(d.getMonth() + 1).padStart(2, "0");
  const tanggal = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${bulan}-${tanggal}`;
}

const relId = (v) => (Array.isArray(v) ? v[0] || "" : v || "");

// Kembalian: { beku: false } bila pemanggil harus pakai nilai live, atau
// { beku: true, rows: [{ ujian_id, siswa_id, mapel_id, nilai }] }.
export async function getNilaiAhbTerbeku({ tahunAjaranId }) {
  if (!tahunAjaranId) return { beku: false, rows: [] };

  const pengaturan =
    await snapshotRepository.findPengaturanRaporAhb(tahunAjaranId);
  if (!pengaturan?.tanggal_rapor) return { beku: false, rows: [] };

  const batas = String(pengaturan.tanggal_rapor).slice(0, 10);
  if (tanggalLokalHariIni() <= batas) return { beku: false, rows: [] };

  const ujianList =
    await snapshotRepository.findUjianAhbBySemester(tahunAjaranId);
  const ujianIds = ujianList.map((u) => u.id);

  // Sudah pernah disalin: langsung baca salinan.
  if (pengaturan.ahb_snapshot_at) {
    const rows = await snapshotRepository.findSnapshotByUjianIds(
      ujianIds,
      tahunAjaranId,
    );
    if (rows.length > 0) {
      return {
        beku: true,
        rows: rows.map((r) => ({
          ujian_id: relId(r.ujian_id),
          siswa_id: relId(r.siswa_id),
          mapel_id: relId(r.mapel_id),
          nilai: r.nilai,
        })),
      };
    }
  }

  // Salin sekali: hanya nilai yang sudah ada sampai tanggal rapor.
  const createdMax = `${batas} 23:59:59.999Z`;
  const nilaiRows = await snapshotRepository.findNilaiUjianByUjianIds(
    ujianIds,
  );
  const rows = nilaiRows
    .filter((n) => n.created <= createdMax)
    .map((n) => ({
      ujian_id: relId(n.pengaturan_ujian_id),
      tahun_ajaran_id: tahunAjaranId,
      siswa_id: relId(n.siswa_id),
      mapel_id: relId(n.mapel_id),
      nilai: n.nilai,
    }))
    .filter((r) => r.siswa_id && r.mapel_id);

  await snapshotRepository.insertSnapshotMany(rows);
  await snapshotRepository.markSnapshotDone(pengaturan.id);

  return { beku: true, rows };
}
