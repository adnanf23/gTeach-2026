export const tanggalFile = (d = new Date()) => {
  const t = new Date(d);
  const p = (n) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
};

export const namaFileRapor = (kelas, tanggal) => {
  const k =
    String(kelas?.nama_kelas ?? kelas?.tingkat ?? "-")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "-";
  return `RAPOR_${k}_${tanggalFile(tanggal)}`;
};
