// Aturan nilai akhir rapor — dipakai rapor AHB, rapor ASAS, dan leger supaya
// angkanya konsisten di semua jalur.
//
// - Rapor AHB : rata-rata formatif + sumatif + nilai AHB. Nilai ASAS tidak
//   ikut karena rapor AHB dicetak sebelum ASAS berjalan.
// - Rapor ASAS: rata-rata formatif + sumatif + AHB + ASAS (semua komponen).
//
// Komponen yang kosong (-1 / null / NaN) dilewati, bukan dihitung sebagai 0.

export const JENIS_UTS = "ahb";
export const JENIS_UAS = "asas";

const ada = (v) => typeof v === "number" && !isNaN(v) && v !== -1;

/**
 * @param {{jenisRapor?: string, formatif?: number|null, sumatif?: number|null,
 *          ahb?: number|null, asas?: number|null}} komponen
 * @returns {number|null}
 */
export function nilaiAkhirRapor({
  jenisRapor,
  formatif,
  sumatif,
  ahb,
  asas,
}) {
  const dasar = [formatif, sumatif, ahb].filter(ada);
  const dipakai =
    String(jenisRapor || "").toLowerCase() === JENIS_UAS
      ? [...dasar, asas].filter(ada)
      : dasar;

  if (dipakai.length === 0) return null;
  return dipakai.reduce((a, b) => a + b, 0) / dipakai.length;
}
