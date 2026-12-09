export const tanggalFile = (d = new Date()) => {
  const t = new Date(d);
  const p = (n) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
};

export const slugFile = (v) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const namaFile = (jenis, { siswa, kelas, tanggal, ext = "xlsx" } = {}) =>
  (
    [
      "gtech",
      slugFile(jenis),
      slugFile(siswa),
      slugFile(kelas),
      tanggalFile(tanggal),
    ]
      .filter(Boolean)
      .join("_") + `.${ext}`
  ).toUpperCase();

export const namaFileRapor = (kelas, tanggal, siswa) =>
  namaFile("rapor", { siswa, kelas, tanggal, ext: "pdf" });
