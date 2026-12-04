import "server-only";

import { describeError } from "@/lib/app-error";
import { getCurrentUserServer } from "@/lib/pocketbase.server";
import * as nilaiLogRepository from "@/repositories/nilai-log.repository";
import { writeLog } from "@/services/systemLog.service";

// Riwayat perubahan nilai formatif & sumatif.
//
// Dipanggil dari klien setelah nilai berhasil diubah/dihapus. Kegagalan
// mencatat riwayat tidak boleh menggagalkan penyimpanan nilai itu sendiri,
// jadi service ini selalu mengembalikan { success, error } dan pemanggil boleh
// mengabaikannya.

const KOLEKSI = {
  formatif: "nilai_formatif",
  sumatif: "nilai_sumatif",
  ujian: "nilai_ujian",
};

const FIELD_NILAI = {
  formatif: ["k1", "k2", "k3", "k4"],
  sumatif: ["nilai"],
  ujian: ["nilai", "nilai_nyata"],
};

export async function catatPerubahan(entries) {
  try {
    const user = await getCurrentUserServer();
    const rows = (Array.isArray(entries) ? entries : [entries])
      .filter((e) => e && e.tipe && e.siswa_id && e.aksi)
      .map((e) => ({
        tipe: e.tipe,
        aksi: e.aksi,
        siswa_id: e.siswa_id,
        kelas_id: e.kelas_id || "",
        mapel_id: e.mapel_id || "",
        tahun_ajaran_id: e.tahun_ajaran_id || "",
        kolom_id: e.kolom_id || "",
        kolom_nama: e.kolom_nama || "",
        field: e.field || "",
        nilai_lama: typeof e.nilai_lama === "number" ? e.nilai_lama : null,
        nilai_baru: typeof e.nilai_baru === "number" ? e.nilai_baru : null,
        record_id: e.record_id || "",
        diubah_oleh: e.diubah_oleh || user?.id || "",
      }));

    if (rows.length === 0) return { success: true, error: null };
    await nilaiLogRepository.insertLogMany(rows);
    return { success: true, error: null };
  } catch (error) {
    return { success: false, error: describeError(error) };
  }
}

export async function getRiwayatPerubahan(params) {
  try {
    const list = await nilaiLogRepository.findRiwayatPerubahan(params || {});
    return { data: list, error: null };
  } catch (error) {
    return { data: [], error: describeError(error) };
  }
}

// Kembalikan satu nilai ke keadaan sebelumnya: nilai lama ditulis ulang ke
// record aslinya, lalu aksi pemulihan dicatat sebagai perubahan baru supaya
// jejaknya tetap ada.
export async function pulihkanPerubahan({ logId }) {
  try {
    if (!logId) return { success: false, error: "Log tidak dipilih." };
    const user = await getCurrentUserServer();
    const diubahOleh = user?.id || "";

    const log = await nilaiLogRepository.findLogById(logId);
    if (!log) return { success: false, error: "Log tidak ditemukan." };
    if (log.aksi !== "ubah") {
      return {
        success: false,
        error: "Hanya perubahan nilai yang bisa dipulihkan otomatis.",
      };
    }
    if (!log.record_id) {
      return { success: false, error: "Record nilai sudah tidak ada." };
    }

    const koleksi = KOLEKSI[log.tipe];
    const fieldNilai = FIELD_NILAI[log.tipe];
    if (!koleksi || !fieldNilai) {
      return { success: false, error: "Jenis nilai tidak dikenali." };
    }

    const record = await nilaiLogRepository
      .findNilaiById(koleksi, log.record_id)
      .catch(() => null);
    if (!record) {
      return {
        success: false,
        error: "Nilai aslinya sudah dihapus, tidak bisa dipulihkan.",
      };
    }

    const payload = {};
    if (log.tipe === "formatif") {
      fieldNilai.forEach((f) => {
        payload[f] = record[f];
      });
      payload[log.field] =
        typeof log.nilai_lama === "number" ? log.nilai_lama : -1;
    } else if (log.tipe === "ujian") {
      // Nilai ujian punya dua kolom; hanya kolom yang tercatat di log yang
      // dikembalikan, kolom lain dibiarkan apa adanya.
      fieldNilai.forEach((f) => {
        if (typeof record[f] === "number") payload[f] = record[f];
      });
      const field = log.field === "nilai_nyata" ? "nilai_nyata" : "nilai";
      payload[field] =
        typeof log.nilai_lama === "number" ? log.nilai_lama : -1;
    } else {
      payload.nilai =
        typeof log.nilai_lama === "number" ? log.nilai_lama : -1;
    }

    const fieldPulih = log.tipe === "formatif" ? log.field : log.field === "nilai_nyata" ? "nilai_nyata" : "nilai";
    const sebelum = record[fieldPulih];
    const sesudah = payload[fieldPulih];

    await nilaiLogRepository.updateNilai(koleksi, log.record_id, payload);

    if (sebelum !== sesudah) {
      await nilaiLogRepository.insertLogMany([
        {
          tipe: log.tipe,
          aksi: "ubah",
          siswa_id: log.siswa_id,
          kelas_id: log.kelas_id || "",
          mapel_id: log.mapel_id || "",
          tahun_ajaran_id: log.tahun_ajaran_id || "",
          kolom_id: log.kolom_id || "",
          kolom_nama: log.kolom_nama || "",
          field: log.field || "",
          nilai_lama: typeof sebelum === "number" ? sebelum : null,
          nilai_baru: typeof sesudah === "number" ? sesudah : null,
          record_id: log.record_id,
          diubah_oleh: diubahOleh || "",
        },
      ]);
    }

    await writeLog({
      type: "info",
      msg: `memulihkan nilai '${log.tipe}' ${log.kolom_nama || ""} siswa ${log.siswa_id}.`,
      endpoint: "-",
      statusCode: 200,
      payload: { aksi: "pulihkan", tipe: log.tipe, logId },
    });

    return {
      success: true,
      error: null,
      record: { tipe: log.tipe, field: log.field, nilai: sesudah },
    };
  } catch (error) {
    return { success: false, error: describeError(error) };
  }
}
