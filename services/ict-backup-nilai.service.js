import * as backupRepo from "@/repositories/ict-backup-nilai.repository";
import * as raporPrintService from "@/services/ict-rapor-print.service";
import * as tahfizhService from "@/services/tahfizh.service";
import * as tahfizhRepository from "@/repositories/tahfizh.repository";
import { tahunAjaranIdDariUjian, jenisRaporDariUjian } from "@/lib/raporJenis";
import { normalisasiKategori } from "@/lib/tahfizh-kategori";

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

    // Semua periode ditampilkan, jadi template rapor ikut di label supaya
    // beda antara akademik / tahfizh / kombinasi langsung terlihat.
    const periodeList = periode.map((u) => {
      const jenis = String(u.jenis_ujian || "").toUpperCase();
      const tpl = String(u.template_rapor || "").toLowerCase();
      const tplLabel =
        tpl === "tahfiz" ? "Tahfizh" : tpl === "kombinasi" ? "Kombinasi" : "";
      return {
        id: u.id,
        nama: u.nama_ujian,
        jenis: u.jenis_ujian,
        label: `${u.nama_ujian} (${[jenis, tplLabel].filter(Boolean).join(" · ")})`,
        tahun: u.expand?.tahun_ajaran_id
          ? `${u.expand.tahun_ajaran_id.tahun} semester ${u.expand.tahun_ajaran_id.semester}`
          : "",
        tahunAjaranId: ids(u.tahun_ajaran_id)[0] || "",
        ujian: u,
      };
    });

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

// Leger periode akademik = nilai akhir mapel (formatif + sumatif + AHB + ASAS),
// rumus yang sama dengan halaman leger walikelas dan cetak rapor. Sebelumnya
// fungsi ini memakai nilai mentah ujian periode terpilih saja, sehingga angkanya
// berbeda dengan leger dan rapor.
//
// Leger tahfizh: kolom = komponen tahfizh tingkat kelas itu, dikelompokkan per
// kategori; isi sel = predikat siswa (A/B/C/D). Tidak ada kolom jumlah/rata-rata
// karena predikat bukan angka.
async function getLegerTahfizh({ kelasId, ujian, tingkat }) {
  const siswa = await backupRepo.findSiswaByKelasIds([kelasId]);
  const tahunAjaranId = tahunAjaranIdDariUjian(ujian);
  const { mapel: mapelTahfizh } = await tahfizhService.getMapelTahfizh();

  const tahfizh = mapelTahfizh
    ? await tahfizhService.getRaporTahfizhKelas({
        kelasId,
        tahunAjaranId,
        mapelTahfizhId: mapelTahfizh.id,
        siswaIds: siswa.map((s) => s.id),
      })
    : { komponen: [], dataPerSiswa: {}, error: null };
  if (tahfizh.error) return { error: tahfizh.error };

  const kategori = await tahfizhRepository.findKategoriByTingkat(
    String(tingkat || ""),
  );
  const kategoriList = normalisasiKategori(kategori, { cetak: true });

  const labelKategori = new Map(
    kategoriList.map((k) => [k.key, `${k.label} (${k.item_label})`]),
  );

  const komponen = tahfizh.komponen || [];
  const kolom = [];
  kategoriList.forEach((k) => {
    komponen
      .filter((c) => (c.kategori || "") === k.key)
      .forEach((c) => {
        kolom.push({
          key: c.id,
          label: c.komponen || "-",
          grup: labelKategori.get(k.key) || k.label,
        });
      });
  });
  // Kategori yang tidak terdaftar di tahfizh_kategori tetap ditampilkan.
  komponen
    .filter((c) => !kategoriList.some((k) => k.key === (c.kategori || "")))
    .forEach((c) => {
      kolom.push({
        key: c.id,
        label: c.komponen || "-",
        grup: c.kategori || "LAINNYA",
      });
    });

  if (!kolom.length) {
    return {
      siswaList: siswa,
      mapelList: [],
      kolom: [],
      nilaiMap: {},
      ringkasan: false,
      error: null,
    };
  }

  const nilaiMap = {};
  kolom.forEach((k) => {
    nilaiMap[k.key] = {};
    siswa.forEach((s) => {
      const perSiswa = tahfizh.dataPerSiswa?.[s.id];
      const kategoriKomponen = komponen.find((c) => c.id === k.key)?.kategori;
      nilaiMap[k.key][s.id] =
        perSiswa?.predikat?.[kategoriKomponen]?.[k.key] || "";
    });
  });

  return {
    siswaList: siswa,
    mapelList: [],
    kolom,
    nilaiMap,
    ringkasan: false,
    error: null,
  };
}

export async function getLegerPeriode({ kelasId, ujian, tingkat, namaKelas }) {
  try {
    // Rapor bertemplate tahfizh tidak memakai mapel akademik: kolomnya diganti
    // komponen tahfizh kelas itu, isinya predikat per siswa.
    if (jenisRaporDariUjian(ujian) === "tahfiz") {
      return await getLegerTahfizh({ kelasId, ujian, tingkat, namaKelas });
    }

    const siswa = await backupRepo.findSiswaByKelasIds([kelasId]);

    const hasilKelas = await getKelasRaporData({
      kelas: { id: kelasId, tingkat: String(tingkat || ""), nama_kelas: namaKelas || "-" },
      ujian,
    });
    if (hasilKelas.error) return { error: hasilKelas.error };

    const mapelList = [...(hasilKelas.mapelList || [])].sort((a, b) =>
      mapelTitle(a).localeCompare(mapelTitle(b), "id"),
    );
    const nilaiAkhirMap = {};
    mapelList.forEach((m) => {
      nilaiAkhirMap[m.id] = {};
      siswa.forEach((s) => {
        const v = hasilKelas.nilaiAkhir?.[m.id]?.[s.id];
        nilaiAkhirMap[m.id][s.id] = typeof v === "number" ? v : null;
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
    const pengaturan = await raporPrintService.getPengaturanRapor(ujian);
    const hasil = await raporPrintService.getRaporPrintKelasData({
      kelas,
      ujianId: ujian.id,
      tahunAjaranId: tahunAjaranIdDariUjian(ujian),
      jenisRapor: jenisRaporDariUjian(ujian),
      tanggalMax: pengaturan.data?.tanggal_rapor || null,
    });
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
