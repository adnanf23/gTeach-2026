import { describeError } from "@/lib/app-error";
import * as ekskulRepository from "@/repositories/ekskul.repository";
import { writeLog } from "@/services/systemLog.service";
import { LABEL_JENIS_RAPOR, jenisRaporDariUjian, tahunAjaranIdDariUjian } from "@/lib/raporJenis";

const MAX_EKSKUL_PER_SISWA = 2;

const firstOf = (v) => (Array.isArray(v) ? v[0] : v);

// Catatan disimpan per rapor: { [ujian_id]: "catatan" }.
const catatanDari = (peta, ujianId) => {
  if (!peta || typeof peta !== "object" || !ujianId) return "";
  return String(peta[ujianId] ?? "");
};
const bolehSemuaKelas = (role) => role === "admin" || role === "ict";
const bolehKelolaMaster = (role) => role === "admin" || role === "ict";

async function resolveKelas({ userId, role }) {
  if (bolehSemuaKelas(role)) return ekskulRepository.findKelasAll();
  return ekskulRepository.findKelasByGuru(userId);
}

// Daftar periode rapor untuk pemilih: satu ujian per (semester, jenis rapor).
// Plotting disimpan per semester; catatan disimpan per ujian.
async function ujianRaporTersedia() {
  const list = await ekskulRepository.findUjianRapor();
  const terpilih = new Map();

  list.forEach((u) => {
    const jenis = jenisRaporDariUjian(u);
    if (!jenis) return;
    const ta = u.expand?.tahun_ajaran_id;
    const kunci = `${tahunAjaranIdDariUjian(u)}|${jenis}`;
    if (!terpilih.has(kunci)) terpilih.set(kunci, { ujian: u, ta, jenis });
  });

  return [...terpilih.values()]
    .map(({ ujian, ta, jenis }) => ({
      id: ujian.id,
      jenis,
      tahun_ajaran_id: tahunAjaranIdDariUjian(ujian),
      label: `${ta?.tahun ?? "-"} Smt ${
        Number(ta?.semester) === 2 ? "Genap" : "Ganjil"
      } · ${LABEL_JENIS_RAPOR[jenis] ?? jenis}`,
      urut: `${ta?.tahun ?? ""}-${ta?.semester ?? ""}-${jenis}`,
    }))
    .sort((a, b) => b.urut.localeCompare(a.urut));
}

/* ───────────── master ekskul ───────────── */

export async function getEkskulBase({ userId, role } = {}) {
  try {
    const [ekskulList, kelasList, ujianList] = await Promise.all([
      ekskulRepository.findEkskulAll(),
      resolveKelas({ userId, role }),
      ujianRaporTersedia(),
    ]);

    return {
      ekskulList,
      kelasList,
      ujianList,
      defaultUjianId: ujianList[0]?.id || "",
      canManageMaster: bolehKelolaMaster(role),
      maxEkskul: MAX_EKSKUL_PER_SISWA,
      error: null,
    };
  } catch (error) {
    console.error("[getEkskulBase]", error);
    return {
      ekskulList: [],
      kelasList: [],
      ujianList: [],
      defaultUjianId: "",
      canManageMaster: false,
      maxEkskul: MAX_EKSKUL_PER_SISWA,
      error: describeError(error),
    };
  }
}

export async function addEkskulMaster({ nama, role } = {}) {
  try {
    if (!bolehKelolaMaster(role)) {
      return { error: "Hanya admin dan ICT yang bisa menambah ekskul." };
    }
    const bersih = String(nama || "").trim();
    if (!bersih) return { error: "Nama ekskul wajib diisi." };

    const semua = await ekskulRepository.findEkskulAll();
    const kembar = semua.find(
      (e) => String(e.nama || "").toLowerCase() === bersih.toLowerCase(),
    );
    if (kembar) return { error: `Ekskul "${bersih}" sudah ada.` };

    const rec = await ekskulRepository.createEkskul({
      nama: bersih,
      urutan: semua.length,
    });

    await writeLog({
      type: "info",
      msg: `Menambah master ekskul '${bersih}'.`,
      endpoint: "-",
      statusCode: 200,
      payload: { aksi: "create", collection: "ekskul", id: rec?.id },
    }).catch(() => {});

    return { record: rec, error: null };
  } catch (error) {
    console.error("[addEkskulMaster]", error);
    return { error: describeError(error) };
  }
}

export async function renameEkskulMaster({ id, nama, role } = {}) {
  try {
    if (!bolehKelolaMaster(role)) {
      return { error: "Hanya admin dan ICT yang bisa mengubah ekskul." };
    }
    if (!id) return { error: "Ekskul belum dipilih." };
    const bersih = String(nama || "").trim();
    if (!bersih) return { error: "Nama ekskul wajib diisi." };

    const semua = await ekskulRepository.findEkskulAll();
    const kembar = semua.find(
      (e) => e.id !== id && String(e.nama || "").toLowerCase() === bersih.toLowerCase(),
    );
    if (kembar) return { error: `Ekskul "${bersih}" sudah ada.` };

    await ekskulRepository.updateEkskul(id, { nama: bersih });

    await writeLog({
      type: "info",
      msg: `Mengubah master ekskul [${id}] menjadi '${bersih}'.`,
      endpoint: "-",
      statusCode: 200,
      payload: { aksi: "update", collection: "ekskul", id, nama: bersih },
    }).catch(() => {});

    return { error: null };
  } catch (error) {
    console.error("[renameEkskulMaster]", error);
    return { error: describeError(error) };
  }
}

export async function removeEkskulMaster({ id, role } = {}) {
  try {
    if (!bolehKelolaMaster(role)) {
      return { error: "Hanya admin dan ICT yang bisa menghapus ekskul." };
    }
    if (!id) return { error: "Ekskul belum dipilih." };

    const dipakai = await ekskulRepository.countPlotingByEkskul(id);
    if (dipakai.totalItems > 0) {
      return {
        error: `Ekskul ini masih dipakai di ${dipakai.totalItems} ploting siswa. Hapus plotingnya dulu.`,
      };
    }

    await ekskulRepository.deleteEkskul(id);

    await writeLog({
      type: "warning",
      msg: `Menghapus master ekskul [${id}].`,
      endpoint: "-",
      statusCode: 200,
      payload: { aksi: "delete", collection: "ekskul", id },
    }).catch(() => {});

    return { error: null };
  } catch (error) {
    console.error("[removeEkskulMaster]", error);
    return { error: describeError(error) };
  }
}

/* ───────────── ploting siswa ───────────── */

// Data satu kelas: siswa + ploting ekskul semester + catatan rapor terpilih.
export async function getEkskulKelasData({
  kelasId,
  tahunAjaranId,
  ujianId,
  userId,
  role,
} = {}) {
  try {
    const kelasList = await resolveKelas({ userId, role });
    const kelas = kelasList.find((k) => k.id === kelasId) || null;

    if (!kelas) {
      return {
        kelasList,
        kelas: null,
        siswaList: [],
        plotingList: [],
        error: null,
      };
    }

    const siswaList = await ekskulRepository.findSiswaByKelas(kelas.id);
    const plotingList = await ekskulRepository.findPlotingBySiswaIds(
      siswaList.map((s) => s.id),
      tahunAjaranId,
    );

    return {
      kelasList,
      kelas,
      siswaList,
      plotingList: plotingList.map((p) => ({
        id: p.id,
        siswa_id: firstOf(p.siswa_id),
        ekskul_id: firstOf(p.ekskul_id),
        nama_ekskul: p.expand?.ekskul_id?.nama || "",
        tahun_ajaran_id: firstOf(p.tahun_ajaran_id),
        catatan: catatanDari(p.catatan_ujian, ujianId),
      })),
      error: null,
    };
  } catch (error) {
    console.error("[getEkskulKelasData]", error);
    return {
      kelasList: [],
      kelas: null,
      siswaList: [],
      plotingList: [],
      error: describeError(error),
    };
  }
}

// Simpan ploting ekskul satu siswa pada satu semester: maksimal 2 ekskul.
// Baris yang sudah ada dipertahankan agar catatan rapornya tidak hilang.
export async function savePlottingEkskul({
  siswaId,
  tahunAjaranId,
  ekskulIds = [],
} = {}) {
  try {
    if (!siswaId) return { error: "Siswa belum dipilih." };
    if (!tahunAjaranId) return { error: "Semester belum dipilih." };

    const ids = [...new Set(ekskulIds.filter(Boolean))];
    if (ids.length > MAX_EKSKUL_PER_SISWA) {
      return { error: `Maksimal ${MAX_EKSKUL_PER_SISWA} ekskul per siswa.` };
    }

    const existing = await ekskulRepository.findPlotingBySiswaRange(
      siswaId,
      tahunAjaranId,
    );

    const terpakai = new Set(existing.map((p) => firstOf(p.ekskul_id)));
    const dihapus = existing.filter((p) => !ids.includes(firstOf(p.ekskul_id)));
    const ditambah = ids.filter((id) => !terpakai.has(id));

    await Promise.all(dihapus.map((p) => ekskulRepository.deletePloting(p.id)));
    await Promise.all(
      ditambah.map((ekskulId) =>
        ekskulRepository.createPloting({
          siswa_id: siswaId,
          ekskul_id: ekskulId,
          tahun_ajaran_id: tahunAjaranId,
        }),
      ),
    );

    if (dihapus.length || ditambah.length) {
      await writeLog({
        type: dihapus.length ? "warning" : "info",
        msg: `Menyimpan ploting ekskul siswa [${siswaId}] semester [${tahunAjaranId}].`,
        endpoint: "-",
        statusCode: 200,
        payload: {
          aksi: "ploting-ekskul",
          collection: "ekskul_siswa",
          siswaId,
          tahunAjaranId,
          ekskulIds: ids,
        },
      }).catch(() => {});
    }

    return { error: null };
  } catch (error) {
    console.error("[savePlottingEkskul]", error);
    return { error: describeError(error) };
  }
}

// Simpan catatan satu baris ploting untuk satu rapor. Hanya kunci ujian itu
// yang diganti, catatan rapor lain pada baris yang sama tetap utuh.
export async function saveCatatanEkskul({ id, ujianId, catatan = "" } = {}) {
  try {
    if (!id) return { error: "Data ekskul belum dipilih." };
    if (!ujianId) return { error: "Periode rapor belum dipilih." };

    const baris = await ekskulRepository.findPlotingById(id);
    if (!baris) return { error: "Data ekskul tidak ditemukan." };

    const peta = { ...(baris.catatan_ujian || {}) };
    const teks = String(catatan).trim();
    if (teks) peta[ujianId] = teks;
    else delete peta[ujianId];

    await ekskulRepository.updatePloting(id, { catatan_ujian: peta });

    await writeLog({
      type: "info",
      msg: `Memperbarui catatan ekskul [${id}] rapor [${ujianId}].`,
      endpoint: "-",
      statusCode: 200,
      payload: {
        aksi: "update-catatan-ekskul",
        collection: "ekskul_siswa",
        id,
        ujianId,
      },
    }).catch(() => {});

    return { error: null };
  } catch (error) {
    console.error("[saveCatatanEkskul]", error);
    return { error: describeError(error) };
  }
}

/* ───────────── impor dari Excel ───────────── */

// Simpan hasil impor Excel. Ploting: daftar ekskul per siswa (nama dipisah
// koma). Catatan: satu teks panjang per ekskul per siswa pada rapor terpilih.
// Baris yang tidak ada di file dibiarkan, bukan dihapus.
export async function imporEkskul({
  mode,
  rows = [],
  tahunAjaranId,
  ujianId,
  userId,
  role,
} = {}) {
  try {
    if (!["ploting", "catatan"].includes(mode)) {
      return { error: "Mode impor tidak dikenal." };
    }
    if (mode === "ploting" && !tahunAjaranId) {
      return { error: "Semester belum dipilih." };
    }
    if (mode === "catatan" && !ujianId) {
      return { error: "Periode rapor belum dipilih." };
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      return { error: "Tidak ada baris untuk diimpor." };
    }

    // Mode ploting terbatas pada kelas yang diampu; catatan hanya wali kelas.
    const kelasList = await resolveKelas({ userId, role });
    const kelasIds = new Set(kelasList.map((k) => k.id));
    const siswaByNama = new Map();
    for (const kelas of kelasList) {
      const siswa = await ekskulRepository.findSiswaByKelas(kelas.id);
      siswa.forEach((s) =>
        siswaByNama.set(String(s.nama_siswa || "").trim().toLowerCase(), s),
      );
    }

    const ekskulByName = new Map();
    for (const e of await ekskulRepository.findEkskulAll()) {
      ekskulByName.set(String(e.nama || "").trim().toLowerCase(), e);
    }

    const gagal = [];
    let success = 0;

    if (mode === "ploting") {
      for (const row of rows) {
        const kunci = String(row.nama || "").trim().toLowerCase();
        const siswa = siswaByNama.get(kunci);
        if (!siswa || !kelasIds.has(firstOf(siswa.kelas_id))) {
          gagal.push({ nama: row.nama, ket: "Siswa tidak ditemukan di kelas Anda." });
          continue;
        }

        const namaEkskul = String(row.ekskul || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

        const ids = [];
        let adaYangAsing = false;
        for (const nama of namaEkskul) {
          const e = ekskulByName.get(nama.toLowerCase());
          if (!e) {
            adaYangAsing = true;
            continue;
          }
          ids.push(e.id);
        }
        if (adaYangAsing) {
          gagal.push({
            nama: row.nama,
            ket: "Ada nama ekskul yang belum terdaftar di Master Ekskul.",
          });
          continue;
        }
        if (ids.length > MAX_EKSKUL_PER_SISWA) {
          gagal.push({
            nama: row.nama,
            ket: `Maksimal ${MAX_EKSKUL_PER_SISWA} ekskul per siswa.`,
          });
          continue;
        }
        if (ids.length === 0) continue;

        const res = await savePlottingEkskul({
          siswaId: siswa.id,
          tahunAjaranId,
          ekskulIds: ids,
        });
        if (res.error) gagal.push({ nama: row.nama, ket: res.error });
        else success += 1;
      }
    } else {
      for (const row of rows) {
        const kunci = String(row.nama || "").trim().toLowerCase();
        const siswa = siswaByNama.get(kunci);
        if (!siswa) {
          gagal.push({ nama: row.nama, ket: "Siswa tidak ditemukan di kelas Anda." });
          continue;
        }

        const namaEkskul = String(row.ekskul || "").trim();
        const ekskul = ekskulByName.get(namaEkskul.toLowerCase());
        if (!ekskul) {
          gagal.push({
            nama: row.nama,
            ket: `Ekskul "${namaEkskul}" belum terdaftar.`,
          });
          continue;
        }

        const ploting = await ekskulRepository.findPlotingBySiswaRange(
          siswa.id,
          tahunAjaranId,
        );
        const baris = ploting.find((p) => firstOf(p.ekskul_id) === ekskul.id);
        if (!baris) {
          gagal.push({
            nama: row.nama,
            ket: `Siswa belum diploting di ${namaEkskul}.`,
          });
          continue;
        }

        const res = await saveCatatanEkskul({
          id: baris.id,
          ujianId,
          catatan: row.catatan || "",
        });
        if (res.error) gagal.push({ nama: row.nama, ket: res.error });
        else success += 1;
      }
    }

    if (success > 0) {
      await writeLog({
        type: "info",
        msg: `Impor ekskul (${mode}) ${success} baris.`,
        endpoint: "-",
        statusCode: 200,
        payload: {
          aksi: `impor-ekskul-${mode}`,
          collection: "ekskul_siswa",
          success,
          gagal: gagal.length,
          tahunAjaranId,
          ujianId,
        },
      }).catch(() => {});
    }

    return { success, gagal, error: null };
  } catch (error) {
    console.error("[imporEkskul]", error);
    return { error: describeError(error) };
  }
}
