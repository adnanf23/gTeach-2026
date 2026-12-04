"use client";

// Footer tipis di dasar halaman rapor akademik (AHB & ASAS).
// Kiri: "Kelas <tingkat romawi> / <nama lengkap siswa>", kanan: "Halaman : n".

const ROMAWI = { 1: "I", 2: "II", 3: "III", 4: "IV", 5: "V", 6: "VI" };
const NBSP = "\u00A0";

export function labelKelasFooter(kelas, namaSiswa) {
  const m = String(kelas ?? "").match(/\d+/);
  const romawi = m && ROMAWI[m[0]] ? ROMAWI[m[0]] : String(kelas ?? "-");
  const nama = String(namaSiswa || "").trim();
  return `Kelas ${romawi} / ${nama || "-"}`;
}

export default function RaporFooter({ kelas, namaSiswa, halaman }) {
  return (
    <div className="page-footer">
      <span>{labelKelasFooter(kelas, namaSiswa)}</span>
      <span>{`Halaman${NBSP}${NBSP}${NBSP}:${NBSP}${NBSP}${NBSP}${halaman}`}</span>
    </div>
  );
}
