import * as backupRepo from "@/repositories/ict-backup-nilai.repository";
import * as raporPrintService from "@/services/ict-rapor-print.service";

/* ------------------------------------------------------------------ */
/* Util murni                                                          */
/* ------------------------------------------------------------------ */

const ids = (v) => (Array.isArray(v) ? v : v ? [v] : []);

const mapelTitle = (m) =>
  (m?.Label && String(m.Label).trim()) || m?.nama_mapel || "-";

// Nama folder/file aman untuk ZIP.
const slug = (s) =>
  String(s || "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

/* ------------------------------------------------------------------ */
/* Periode & kelas                                                     */
/* ------------------------------------------------------------------ */

export async function getBackupNilaiInit() {
  try {
    const [periode, kelasAll] = await Promise.all([
      backupRepo.findPeriodeRapor(),
      backupRepo.findKelasSemua(),
    ]);

    const periodeList = periode.map((u) => ({
      id: u.id,
      nama: u.nama_ujian,
      jenis: u.jenis_ujian,
      label: `${u.nama_ujian} (${String(u.jenis_ujian || "").toUpperCase()})`,
      tahun: u.expand?.tahun_ajaran_id
        ? `${u.expand.tahun_ajaran_id.tahun} semester ${u.expand.tahun_ajaran_id.semester}`
        : "",
      tahunAjaranId: ids(u.tahun_ajaran_id)[0] || "",
      ujian: u,
    }));

    const kelasList = kelasAll
      .map((k) => ({
        id: k.id,
        nama: k.nama_kelas || "(tanpa nama)",
        tingkat: k.tingkat,
        tahunAjaranId: ids(k.tahun_ajaran_id)[0] || "",
        walikelas: k.expand?.walikelas_id?.nama_lengkap || "-",
      }))
      .sort((a, b) => a.nama.localeCompare(b.nama, "id", { numeric: true }));

    return { periodeList, kelasList, error: null };
  } catch (e) {
    console.error("[getBackupNilaiInit]", e);
    return { error: e?.message || "Gagal memuat periode rapor" };
  }
}

/* ------------------------------------------------------------------ */
/* Leger satu kelas untuk satu periode                                 */
/* ------------------------------------------------------------------ */

// Leger periode = nilai ujian periode itu. Kolom mapel diambil dari mapel yang
// benar-benar punya nilai di kelas tersebut, supaya tidak ada kolom kosong.
export async function getLegerPeriode({ kelasId, ujianId }) {
  try {
    const [siswa, nilaiUjian] = await Promise.all([
      backupRepo.findSiswaByKelasIds([kelasId]),
      backupRepo.findNilaiUjianPeriode(ujianId),
    ]);

    const siswaIds = new Set(siswa.map((s) => s.id));
    const rows = nilaiUjian.filter((n) =>
      siswaIds.has(ids(n.siswa_id)[0]),
    );

    const mapelIds = Array.from(
      new Set(rows.map((n) => ids(n.mapel_id)[0]).filter(Boolean)),
    );

    const mapelSemua = mapelIds.length
      ? await backupRepo.findMapelByIds(mapelIds)
      : [];
    const mapelById = new Map(mapelSemua.map((m) => [m.id, m]));

    const mapelList = mapelIds
      .map((id) => mapelById.get(id) || { id, nama_mapel: "-" })
      .sort((a, b) => mapelTitle(a).localeCompare(mapelTitle(b), "id"));

    const nilaiBySiswaMapel = new Map();
    rows.forEach((n) => {
      const sid = ids(n.siswa_id)[0];
      const mid = ids(n.mapel_id)[0];
      const v = Number(n.nilai);
      if (!sid || !mid || isNaN(v) || v === -1) return;
      nilaiBySiswaMapel.set(`${sid}|${mid}`, v);
    });

    const nilaiAkhirMap = {};
    mapelList.forEach((m) => {
      nilaiAkhirMap[m.id] = {};
      siswa.forEach((s) => {
        const v = nilaiBySiswaMapel.get(`${s.id}|${m.id}`);
        nilaiAkhirMap[m.id][s.id] = v === undefined ? null : v;
      });
    });

    const jumlahMap = {};
    const rataRataMap = {};
    siswa.forEach((s) => {
      const vals = mapelList
        .map((m) => nilaiAkhirMap[m.id][s.id])
        .filter((v) => typeof v === "number" && !isNaN(v));
      jumlahMap[s.id] = vals.reduce((a, b) => a + b, 0);
      rataRataMap[s.id] = vals.length
        ? vals.reduce((a, b) => a + b, 0) / vals.length
        : null;
    });

    const rankMap = {};
    [...siswa]
      .sort((a, b) => (rataRataMap[b.id] ?? -1) - (rataRataMap[a.id] ?? -1))
      .forEach((s, i) => {
        rankMap[s.id] = i + 1;
      });

    return {
      siswaList: siswa,
      mapelList,
      nilaiAkhirMap,
      jumlahMap,
      rataRataMap,
      rankMap,
      error: null,
    };
  } catch (e) {
    console.error("[getLegerPeriode]", e);
    return { error: e?.message || "Gagal memuat leger" };
  }
}

/* ------------------------------------------------------------------ */
/* Data rapor satu kelas (untuk PDF per siswa)                          */
/* ------------------------------------------------------------------ */

export async function getKelasRaporData({ kelas, ujian }) {
  try {
    const [pengaturan, hasil] = await Promise.all([
      raporPrintService.getPengaturanRapor(ujian),
      raporPrintService.getRaporPrintKelasData({ kelas, ujianId: ujian.id }),
    ]);
    if (hasil.error) return { error: hasil.error };

    return {
      ...hasil,
      pengaturanRapor: pengaturan.data || null,
      error: null,
    };
  } catch (e) {
    console.error("[getKelasRaporData]", e);
    return { error: e?.message || "Gagal memuat data rapor" };
  }
}

export async function getRaporSiswa(params) {
  return raporPrintService.getRaporPrintSiswa(params);
}

export { slug };
