import * as capaianRepository from "@/repositories/guru-mapel-capaian-kompetensi.repository";
import { jenisRaporDariUjian } from "@/lib/raporJenis";

const JENIS_CAPAIAN = ["ahb", "asas"];

function pbQuote(str) {
  return String(str).replace(/"/g, '\\"');
}

const semesterLabel = (s) => {
  const n = Number(s);
  return n === 1 ? "Ganjil" : n === 2 ? "Genap" : String(s ?? "-");
};

const firstOf = (v) => (Array.isArray(v) ? v[0] : v);

const comboKey = (mapelId, kelasId) => `${mapelId}|${kelasId}`;

// Daftar periode (AHB/ASAS) yang bisa dipilih sebagai filter capaian.
export async function getCapaianKompetensiBase() {
  try {
    const ujianData = await capaianRepository.findUjianAksesRapor();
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

// Baca data halaman Capaian Kompetensi guru mapel:
// ploting guru -> pasangan kelas+mapel yang diampu -> capaian_kompetensi.
export async function getCapaianKompetensiData({ userId, ujianId }) {
  try {
    const ploting = await capaianRepository.findPlotingGuru(pbQuote(userId));

    // Pasangan mapel x kelas yang benar-benar diampu guru ini.
    const combos = [];
    const seen = new Set();
    ploting.forEach((p) => {
      const mapelArr = Array.isArray(p.expand?.mapel_id)
        ? p.expand.mapel_id
        : p.expand?.mapel_id
          ? [p.expand.mapel_id]
          : [];
      const kelasArr = Array.isArray(p.expand?.kelas_id)
        ? p.expand.kelas_id
        : p.expand?.kelas_id
          ? [p.expand.kelas_id]
          : [];
      mapelArr.forEach((mapel) => {
        kelasArr.forEach((kelas) => {
          const key = comboKey(mapel.id, kelas.id);
          if (seen.has(key)) return;
          seen.add(key);
          combos.push({
            key,
            mapel_id: mapel.id,
            kelas_id: kelas.id,
            nama_mapel: mapel.nama_mapel || "",
            kode_mapel: mapel.kode_mapel || "",
            nama_kelas: kelas.nama_kelas || "",
            tingkat: kelas.tingkat || "",
            label: `${kelas.nama_kelas || "-"} — ${mapel.nama_mapel || "-"}`,
          });
        });
      });
    });

    combos.sort(
      (a, b) =>
        String(a.tingkat).localeCompare(String(b.tingkat), "id", {
          numeric: true,
        }) ||
        a.nama_kelas.localeCompare(b.nama_kelas, "id") ||
        a.nama_mapel.localeCompare(b.nama_mapel, "id"),
    );

    // Daftar mapel unik untuk dropdown filter.
    const mapelMap = new Map();
    combos.forEach((c) => {
      if (!mapelMap.has(c.mapel_id)) {
        mapelMap.set(c.mapel_id, {
          id: c.mapel_id,
          nama_mapel: c.nama_mapel,
          kode_mapel: c.kode_mapel,
        });
      }
    });
    const myMapelList = Array.from(mapelMap.values()).sort((a, b) =>
      a.nama_mapel.localeCompare(b.nama_mapel, "id"),
    );

    if (combos.length === 0) {
      return {
        combos,
        myMapelList,
        myKelasList: [],
        list: [],
        error: null,
      };
    }

    const kelasIds = Array.from(new Set(combos.map((c) => c.kelas_id)));
    const mapelIds = Array.from(new Set(combos.map((c) => c.mapel_id)));

    const ckFilter =
      `(${kelasIds.map((id) => `kelas_id = "${pbQuote(id)}"`).join(" || ")})` +
      ` && ` +
      `(${mapelIds.map((id) => `mapel_id = "${pbQuote(id)}"`).join(" || ")})` +
      (ujianId ? ` && ujian_id = "${pbQuote(ujianId)}"` : "");

    const ck = await capaianRepository.findCapaianKompetensi(ckFilter);

    // Buang capaian yang pasangan kelas+mapel-nya bukan milik guru ini.
    const list = ck.filter((c) =>
      seen.has(comboKey(firstOf(c.mapel_id), firstOf(c.kelas_id))),
    );

    const kelasMap = new Map();
    combos.forEach((c) => {
      if (!kelasMap.has(c.kelas_id)) {
        kelasMap.set(c.kelas_id, {
          id: c.kelas_id,
          nama_kelas: c.nama_kelas,
          tingkat: c.tingkat,
        });
      }
    });

    return {
      combos,
      myMapelList,
      myKelasList: Array.from(kelasMap.values()),
      list,
      error: null,
    };
  } catch (err) {
    console.error(err);
    return {
      combos: [],
      myMapelList: [],
      myKelasList: [],
      list: [],
      error:
        "Gagal memuat data. Pastikan PocketBase berjalan dan kamu sudah login.",
    };
  }
}
