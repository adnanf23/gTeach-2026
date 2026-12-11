// Aturan tampilan & pemilihan mata pelajaran di lembar rapor AHB/ASAS.

const normMapel = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const namaMapel = (mapel) =>
  mapel?.Label || mapel?.nama_mapel || mapel?.nama || "";

// Mapel yang tidak dimasukkan ke lembar rapor (mis. "Science" kelas IICP).
const MAPEL_TIDAK_TAMPIL = ["science", "sains"];

export function mapelTampilDiRapor(mapel) {
  const n = normMapel(namaMapel(mapel));
  if (!n) return true;
  return !MAPEL_TIDAK_TAMPIL.includes(n);
}

// "Math" / "Mathematics" dicetak sebagai "Matematika".
const MAPEL_MATH = ["math", "mathematics", "mtk", "matematika"];

export function labelMapelRapor(mapel) {
  const nama = namaMapel(mapel);
  const n = normMapel(nama);
  if (n && MAPEL_MATH.includes(n)) return "Matematika";
  return nama || "-";
}
