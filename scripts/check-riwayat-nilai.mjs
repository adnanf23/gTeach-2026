import assert from "node:assert/strict";

// Self-check ringan untuk aturan pencatatan riwayat nilai. Fungsi ini bukan
// salinan penuh komponen, hanya menjaga agar aturan inti tidak berubah:
// - nilai baru (belum ada nilai lama) TIDAK dicatat
// - nilai lama yang berubah TIDAK dicatat kalau angkanya sama

function perluDicatat(nilaiLama, nilaiBaru) {
  const adaLama =
    typeof nilaiLama === "number" && nilaiLama !== -1 && !isNaN(nilaiLama);
  return adaLama && nilaiLama !== nilaiBaru;
}

assert.equal(perluDicatat(undefined, 80), false, "nilai baru tidak dicatat");
assert.equal(perluDicatat(-1, 80), false, "sel kosong diisi bukan perubahan");
assert.equal(perluDicatat(80, 80), false, "nilai sama tidak dicatat");
assert.equal(perluDicatat(80, 90), true, "nilai berubah harus dicatat");
assert.equal(perluDicatat(80, -1), true, "nilai dikosongkan harus dicatat");

// Salinan aturan dua kolom ASAS dari handleSaveUjian: nilai rapor menyalin
// nilai nyata saat pertama diisi, dan tidak menurunkan nilai yang sudah di-up.
function bangunPayload(field, nilaiValue, existing = {}) {
  const payload = { [field]: nilaiValue };
  const nyataLama =
    typeof existing.nilai_nyata === "number" ? existing.nilai_nyata : null;
  const raporLama =
    typeof existing.nilai === "number" ? existing.nilai : null;

  if (field === "nilai_nyata") {
    if (raporLama === null || raporLama === -1 || raporLama === nyataLama) {
      payload.nilai = nilaiValue;
    }
  } else if (nyataLama === null || nyataLama === -1) {
    payload.nilai_nyata = nilaiValue;
  }
  return payload;
}

assert.deepEqual(
  bangunPayload("nilai_nyata", 70, {}),
  { nilai_nyata: 70, nilai: 70 },
  "isi nilai nyata pertama kali ikut mengisi nilai rapor",
);

assert.deepEqual(
  bangunPayload("nilai_nyata", 65, { nilai_nyata: 70, nilai: 85 }),
  { nilai_nyata: 65 },
  "nilai rapor yang sudah di-up tidak diturunkan saat nilai nyata dikoreksi",
);

assert.deepEqual(
  bangunPayload("nilai_nyata", 75, { nilai_nyata: 70, nilai: 70 }),
  { nilai_nyata: 75, nilai: 75 },
  "nilai rapor yang belum di-up ikut mengikuti nilai nyata",
);

assert.deepEqual(
  bangunPayload("nilai", 90, {}),
  { nilai: 90, nilai_nyata: 90 },
  "isi nilai rapor lebih dulu juga mengisi nilai nyata",
);

assert.deepEqual(
  bangunPayload("nilai", 90, { nilai_nyata: 70, nilai: 70 }),
  { nilai: 90 },
  "menaikkan nilai rapor tidak mengubah nilai nyata",
);

console.log("riwayat-nilai ok");
