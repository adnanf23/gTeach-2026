import * as capaianKompetensiRepository from "@/repositories/walikelas-capaian-kompetensi.repository";
import { jenisRaporDariUjian } from "@/lib/raporJenis";

const JENIS_CAPAIAN = ["ahb", "asas"];

function pbQuote(str) {
  return String(str).replace(/"/g, '\\"');
}

const semesterLabel = (s) => {
  const n = Number(s);
  return n === 1 ? "Ganjil" : n === 2 ? "Genap" : String(s ?? "-");
};

// Daftar periode (AHB/ASAS) yang bisa dipilih sebagai filter capaian.
export async function getCapaianKompetensiBase() {
  try {
    const ujianData =
      await capaianKompetensiRepository.findUjianAksesRapor();
    const ujianList = ujianData
      .filter((u) => JENIS_CAPAIAN.includes(jenisRaporDariUjian(u)))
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
          title: `${jenis.toUpperCase()} — ${ta?.tahun ?? "-"} · Smt ${semesterLabel(ta?.semester)}`,
        };
      });

    return { ujianList, defaultUjianId: ujianList[0]?.id || "", error: null };
  } catch (err) {
    console.error(err);
    return { ujianList: [], defaultUjianId: "", error: "Gagal memuat periode." };
  }
}

// Baca + agregasi data halaman Capaian Kompetensi walikelas:
// kelas guru -> mapel yang cocok -> capaian_kompetensi (difilter per ujian).
export async function getCapaianKompetensiData({ userId, ujianId }) {
  try {
    const kelasGuru = await capaianKompetensiRepository.findKelasGuru(
      `walikelas_id = "${pbQuote(userId)}" || pendamping_id = "${pbQuote(userId)}"`,
    );

    if (kelasGuru.length === 0) {
      return { guruKelasList: [], myMapelList: [], list: [], error: null };
    }

    const myKelasIds = kelasGuru.map((k) => k.id);
    const myTingkat = Array.from(
      new Set(kelasGuru.map((k) => String(k.tingkat || ""))),
    );

    const orParts = [
      ...myKelasIds.map((id) => `spesifik_kelas_id ~ "${pbQuote(id)}"`),
      ...myTingkat.map((t) => `target_tingkat ~ "${pbQuote(t)}"`),
    ];
    const mapelFilter = orParts.length > 0 ? orParts.join(" || ") : "";

    const mapelRes = await capaianKompetensiRepository.findMapel(mapelFilter);

    const myKelasSet = new Set(myKelasIds);
    const myTingkatSet = new Set(myTingkat);
    const filteredMapel = mapelRes.filter((m) => {
      const spesifik = Array.isArray(m.spesifik_kelas_id)
        ? m.spesifik_kelas_id
        : m.spesifik_kelas_id
          ? [m.spesifik_kelas_id]
          : [];
      if (spesifik.length > 0) {
        return spesifik.some((id) => myKelasSet.has(id));
      }
      const target = Array.isArray(m.target_tingkat)
        ? m.target_tingkat
        : m.target_tingkat
          ? [m.target_tingkat]
          : [];
      if (target.length === 0) return true;
      return target.some((t) => myTingkatSet.has(String(t)));
    });

    const mapelIds = filteredMapel.map((m) => m.id);
    if (mapelIds.length === 0) {
      return {
        guruKelasList: kelasGuru,
        myMapelList: filteredMapel,
        list: [],
        error: null,
      };
    }

    const ckFilter =
      `(${myKelasIds.map((id) => `kelas_id = "${pbQuote(id)}"`).join(" || ")})` +
      ` && ` +
      `(${mapelIds.map((id) => `mapel_id = "${pbQuote(id)}"`).join(" || ")})` +
      (ujianId ? ` && ujian_id = "${pbQuote(ujianId)}"` : "");

    const ck =
      await capaianKompetensiRepository.findCapaianKompetensi(ckFilter);

    return {
      guruKelasList: kelasGuru,
      myMapelList: filteredMapel,
      list: ck,
      error: null,
    };
  } catch (err) {
    console.error(err);
    return {
      guruKelasList: [],
      myMapelList: [],
      list: [],
      error:
        "Gagal memuat data. Pastikan PocketBase berjalan dan kamu sudah login.",
    };
  }
}
