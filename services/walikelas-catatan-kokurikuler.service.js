import * as catatanKokurikulerRepository from "@/repositories/walikelas-catatan-kokurikuler.repository";
import { jenisRaporDariUjian } from "@/lib/raporJenis";

const JENIS_CATATAN = ["ahb", "asas"];

function pbQuote(str) {
  return String(str).replace(/"/g, '\\"');
}

const semesterLabel = (s) => {
  const n = Number(s);
  return n === 1 ? "Ganjil" : n === 2 ? "Genap" : String(s ?? "-");
};

// Daftar periode (AHB/ASAS) yang bisa dipilih sebagai filter catatan.
export async function getCatatanKokurikulerBase() {
  try {
    const ujianData = await catatanKokurikulerRepository.findUjianAksesRapor();
    const ujianList = ujianData
      .filter((u) => JENIS_CATATAN.includes(jenisRaporDariUjian(u)))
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
          status_akses: u.status_akses,
          title: `${jenis.toUpperCase()} — ${ta?.tahun ?? "-"} · Smt ${semesterLabel(ta?.semester)}`,
        };
      });

    // Default = periode yang sedang dibuka; kalau tidak ada, periode terbaru.
    const aktif = ujianList.find((u) => u.status_akses === "buka");
    return {
      ujianList,
      defaultUjianId: aktif?.id || ujianList[0]?.id || "",
      error: null,
    };
  } catch (err) {
    console.error(err);
    return { ujianList: [], defaultUjianId: "", error: "Gagal memuat periode." };
  }
}

// Baca + agregasi data halaman Catatan Kokurikuler walikelas:
// kelas guru -> siswa -> catatan_kokurikuler (difilter per ujian).
export async function getCatatanKokurikulerData({ userId }) {
  try {
    const kelasGuru = await catatanKokurikulerRepository.findKelasGuru(
      `walikelas_id = "${pbQuote(userId)}" || pendamping_id = "${pbQuote(userId)}"`,
    );

    if (kelasGuru.length === 0) {
      return { guruKelasList: [], siswaList: [], list: [], error: null };
    }

    const myKelasIds = kelasGuru.map((k) => k.id);

    const siswaRes = await catatanKokurikulerRepository.findSiswa(
      myKelasIds.map((id) => `kelas_id = "${pbQuote(id)}"`).join(" || "),
    );

    if (siswaRes.length === 0) {
      return {
        guruKelasList: kelasGuru,
        siswaList: [],
        list: [],
        error: null,
      };
    }

    const mySiswaIds = siswaRes.map((s) => s.id);

    const filterCatatan =
      `(${mySiswaIds.map((id) => `siswa_id = "${pbQuote(id)}"`).join(" || ")})` +
      ` && ` +
      `(${myKelasIds.map((id) => `kelas_id = "${pbQuote(id)}"`).join(" || ")})`;

    const catatanRes =
      await catatanKokurikulerRepository.findCatatanKokurikuler(filterCatatan);

    return {
      guruKelasList: kelasGuru,
      siswaList: siswaRes,
      list: catatanRes,
      error: null,
    };
  } catch (err) {
    console.error(err);
    return {
      guruKelasList: [],
      siswaList: [],
      list: [],
      error:
        "Gagal memuat data. Pastikan PocketBase berjalan dan kamu sudah login.",
    };
  }
}
