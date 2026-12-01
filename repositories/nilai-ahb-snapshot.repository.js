import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Satu-satunya lapisan yang menyentuh PocketBase untuk snapshot nilai AHB.

export async function findPengaturanRaporAhb(tahunAjaranId) {
  const pb = await getServerPb();
  try {
    return await pb
      .collection("pengaturan_rapor")
      .getFirstListItem(
        `tahun_ajaran_id = "${tahunAjaranId}" && jenis_rapor = "ahb"`,
        { requestKey: null },
      );
  } catch {
    return null;
  }
}

export async function findUjianAhbBySemester(tahunAjaranId) {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `tahun_ajaran_id = "${tahunAjaranId}" && jenis_ujian = "ahb"`,
    requestKey: null,
  });
}

export async function findNilaiUjianByUjianIds(ujianIds) {
  if (ujianIds.length === 0) return [];
  const pb = await getServerPb();
  return pb.collection("nilai_ujian").getFullList({
    filter: ujianIds
      .map((id) => `pengaturan_ujian_id = "${id}"`)
      .join(" || "),
    requestKey: null,
  });
}

export async function findSnapshotByUjianIds(ujianIds, tahunAjaranId) {
  if (ujianIds.length === 0) return [];
  const pb = await getServerPb();
  return pb.collection("nilai_ahb_snapshot").getFullList({
    filter: [
      tahunAjaranId ? `tahun_ajaran_id = "${tahunAjaranId}"` : "",
      `(${ujianIds.map((id) => `ujian_id = "${id}"`).join(" || ")})`,
    ]
      .filter(Boolean)
      .join(" && "),
    requestKey: null,
  });
}

// Satu semester bisa punya ribuan nilai AHB (satu baris per siswa x mapel).
// Kirim per batch supaya bukan satu request per baris.
const BATCH_SIZE = 500;

export async function insertSnapshotMany(rows) {
  if (rows.length === 0) return;
  const pb = await getServerPb();

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = pb.createBatch();
    for (const row of rows.slice(i, i + BATCH_SIZE)) {
      batch.collection("nilai_ahb_snapshot").create(row, {
        requestKey: null,
      });
    }
    try {
      await batch.send();
    } catch (error) {
      // Sebagian baris bisa sudah ada (unique index). Jalankan ulang satu per
      // satu supaya baris baru tetap masuk.
      console.warn(
        "[nilai_ahb_snapshot] batch gagal, ulang per baris:",
        error?.status,
      );
      for (const row of rows.slice(i, i + BATCH_SIZE)) {
        try {
          await pb.collection("nilai_ahb_snapshot").create(row, {
            requestKey: null,
          });
        } catch {
          // baris duplikat dilewati
        }
      }
    }
  }
}

export async function markSnapshotDone(pengaturanId) {
  const pb = await getServerPb();
  const d = new Date();
  const bulan = String(d.getMonth() + 1).padStart(2, "0");
  const tanggal = String(d.getDate()).padStart(2, "0");
  const hariIni = `${d.getFullYear()}-${bulan}-${tanggal} 00:00:00.000Z`;
  try {
    await pb
      .collection("pengaturan_rapor")
      .update(pengaturanId, { ahb_snapshot_at: hariIni }, { requestKey: null });
  } catch (error) {
    console.warn("[pengaturan_rapor] gagal tandai snapshot:", error?.status);
  }
}
