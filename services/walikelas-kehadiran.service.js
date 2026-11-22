import * as kehadiranRepository from "@/repositories/walikelas-kehadiran.repository";
import { jenisRaporDariUjian } from "@/lib/raporJenis";

const JENIS_KEHADIRAN = ["ahb", "asas"];

const semesterLabel = (s) => {
  const n = Number(s);
  return n === 1 ? "Ganjil" : n === 2 ? "Genap" : String(s ?? "-");
};

// Daftar periode (AHB/ASAS) yang bisa dipilih di halaman ketidakhadiran.
export async function getKehadiranBase({ userId }) {
  try {
    const [kelasAll, ujianData] = await Promise.all([
      kehadiranRepository.findKelasGuru(
        `walikelas_id = "${userId}" || pendamping_id = "${userId}"`,
      ),
      kehadiranRepository.findUjianAksesRapor(),
    ]);

    const ujianList = ujianData
      .filter((u) => JENIS_KEHADIRAN.includes(jenisRaporDariUjian(u)))
      .sort((a, b) => {
        const ta = (x) => x.expand?.tahun_ajaran_id;
        const ka = `${ta(a)?.tahun ?? ""}-${ta(a)?.semester ?? ""}`;
        const kb = `${ta(b)?.tahun ?? ""}-${ta(b)?.semester ?? ""}`;
        return kb.localeCompare(ka);
      })
      .map((u) => {
        const ta = u.expand?.tahun_ajaran_id;
        const jenis = jenisRaporDariUjian(u);
        return {
          id: u.id,
          jenis,
          tahunAjaranId: u.tahun_ajaran_id || "",
          title: `${jenis.toUpperCase()} — ${ta?.tahun ?? "-"} · Smt ${semesterLabel(ta?.semester)}`,
        };
      });

    return {
      kelasList: kelasAll,
      ujianList,
      defaultUjianId: ujianList[0]?.id || "",
      error: null,
    };
  } catch (e) {
    console.error(e);
    return {
      kelasList: [],
      ujianList: [],
      defaultUjianId: "",
      error: "Gagal memuat daftar periode.",
    };
  }
}

// Baca data halaman Ketidakhadiran Manual walikelas:
// kelas walikelas -> siswa kelas -> kehadiran_manual per ujian.
export async function getKehadiranData({ userId, ujianId }) {
  try {
    const kelasAll = await kehadiranRepository.findKelasGuru(
      `walikelas_id = "${userId}" || pendamping_id = "${userId}"`,
    );
    if (kelasAll.length === 0) {
      return {
        kelas: null,
        siswaList: [],
        values: {},
        saved: {},
        recordIds: {},
        error: null,
      };
    }

    const ujianData = (
      await kehadiranRepository.findUjianAksesRapor()
    ).filter((u) => JENIS_KEHADIRAN.includes(jenisRaporDariUjian(u)));
    const ujian = ujianData.find((u) => u.id === ujianId) || ujianData[0];
    if (!ujian) {
      return {
        kelas: null,
        siswaList: [],
        values: {},
        saved: {},
        recordIds: {},
        error: "Belum ada periode rapor yang dibuka.",
      };
    }

    // Utamakan kelas pada tahun ajaran periode terpilih.
    const kelasData =
      kelasAll.find((k) => k.tahun_ajaran_id === ujian.tahun_ajaran_id) ||
      kelasAll[0];

    const [siswaData, kehadiranData] = await Promise.all([
      kehadiranRepository.findSiswaByKelas(`kelas_id = "${kelasData.id}"`),
      kehadiranRepository
        .findKehadiranByKelas(
          `kelas_id = "${kelasData.id}" && ujian_id = "${ujian.id}"`,
        )
        .catch((err) => {
          console.warn("kehadiran_manual tidak bisa dibaca:", err?.status);
          return [];
        }),
    ]);

    const initValues = {};
    const initIds = {};

    siswaData.forEach((s) => {
      const rec = kehadiranData.find((k) => k.siswa_id === s.id);
      // Mapping UI ↔ DB:
      //   UI alpha  ↔  DB `hadir`
      initValues[s.id] = {
        sakit: Number(rec?.sakit ?? 0),
        izin: Number(rec?.izin ?? 0),
        alpha: Number(rec?.hadir ?? 0),
      };
      if (rec) initIds[s.id] = rec.id;
    });

    return {
      kelas: kelasData,
      ujian: { id: ujian.id, title: ujian.nama_ujian },
      siswaList: siswaData,
      values: initValues,
      saved: JSON.parse(JSON.stringify(initValues)),
      recordIds: initIds,
      error: null,
    };
  } catch (e) {
    if (e?.status !== 404 && !e?.isAbort) {
      console.error(e);
      return {
        kelas: null,
        siswaList: [],
        values: {},
        saved: {},
        recordIds: {},
        error: "Gagal memuat data kelas / kehadiran.",
      };
    }
    // 404: akun belum terdaftar sebagai walikelas/pendamping kelas mana pun.
    return {
      kelas: null,
      siswaList: [],
      values: {},
      saved: {},
      recordIds: {},
      error: null,
    };
  }
}
