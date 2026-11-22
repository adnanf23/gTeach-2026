// Penyusun satu sheet leger (Excel) dari data getLegerPeriode().
// Dipakai halaman Download All Nilai (ZIP) dan Export Leger (satu xlsx).
// Gaya visual disamakan dengan template/export nilai mapel umum:
// judul bold 14, header hijau, sel nilai cyan, kolom hasil kuning,
// border hitam tipis, dan panel dibekukan (frozen panes).

const GREEN = "FFD9EAD3";
const CYAN = "FFE0FFFF";
const YELLOW = "FFFFFF00";

const angka = (v) => (typeof v === "number" && !isNaN(v) ? Math.round(v) : null);

const BORDER = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } },
};

const fill = (argb) => ({
  type: "pattern",
  pattern: "solid",
  fgColor: { argb },
});

function styleTitle(sheet, text, totalCols) {
  sheet.mergeCells(1, 1, 1, totalCols);
  const cell = sheet.getCell(1, 1);
  cell.value = text;
  cell.font = { bold: true, size: 14 };
  cell.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(1).height = 26;
}

function styleHeader(cell, horizontal = "center", color = GREEN) {
  cell.fill = fill(color);
  cell.font = { bold: true, color: { argb: "FF000000" }, size: 11 };
  cell.alignment = { horizontal, vertical: "middle", wrapText: true };
  cell.border = BORDER;
}

function styleBody(cell, horizontal = "center") {
  cell.alignment = { horizontal, vertical: "middle" };
  cell.border = BORDER;
}

function styleNilai(cell) {
  cell.fill = fill(CYAN);
  cell.alignment = { horizontal: "center", vertical: "middle" };
  cell.border = BORDER;
}

function styleResult(cell) {
  cell.fill = fill(YELLOW);
  cell.font = { bold: true };
  cell.alignment = { horizontal: "center", vertical: "middle" };
  cell.border = BORDER;
}

// Excel membatasi nama sheet 31 karakter dan harus unik.
function namaSheet(wb, namaKelas) {
  const dasar = `LEGER ${namaKelas}`;
  let nama = dasar.slice(0, 31);
  let n = 2;
  while (wb.getWorksheet(nama)) {
    nama = `${dasar.slice(0, 28)} ${n++}`;
  }
  return nama;
}

export function tambahSheetLeger(wb, { judul, namaKelas, tahun, data }) {
  const {
    siswaList = [],
    mapelList = [],
    nilaiAkhirMap = {},
    jumlahMap = {},
    rataRataMap = {},
    rankMap = {},
  } = data || {};

  const sheet = wb.addWorksheet(namaSheet(wb, namaKelas), {
    properties: { tabColor: { argb: GREEN } },
  });

  const COL_NO = 1;
  const COL_NAMA = 2;
  const COL_NIS = 3;
  const COL_MAPEL = 4;
  const colJumlah = COL_MAPEL + mapelList.length;
  const colRata = colJumlah + 1;
  const colRank = colRata + 1;
  const totalCols = colRank;

  styleTitle(
    sheet,
    `${judul} - ${namaKelas} TAHUN AJARAN ${tahun}`,
    totalCols,
  );
  sheet.addRow([]);

  // ── Header ──
  const head = sheet.getRow(3);
  head.getCell(COL_NO).value = "NO";
  head.getCell(COL_NAMA).value = "NAMA SISWA";
  head.getCell(COL_NIS).value = "NIS";
  mapelList.forEach((m, i) => {
    head.getCell(COL_MAPEL + i).value = m.Label || m.nama_mapel || "-";
  });
  head.getCell(colJumlah).value = "JUMLAH";
  head.getCell(colRata).value = "RATA RATA";
  head.getCell(colRank).value = "RANK";

  for (let c = 1; c <= totalCols; c++) {
    styleHeader(sheet.getCell(3, c), c === COL_NAMA ? "left" : "center");
  }
  styleHeader(sheet.getCell(3, colJumlah), "center", YELLOW);
  styleHeader(sheet.getCell(3, colRata), "center", YELLOW);
  styleHeader(sheet.getCell(3, colRank), "center", YELLOW);
  head.height = 36;

  // ── Isi ──
  siswaList.forEach((s, idx) => {
    const r = sheet.getRow(4 + idx);
    r.getCell(COL_NO).value = idx + 1;
    r.getCell(COL_NAMA).value = s.nama_siswa;
    r.getCell(COL_NIS).value = s.nis || "";
    mapelList.forEach((m, i) => {
      r.getCell(COL_MAPEL + i).value = angka(nilaiAkhirMap[m.id]?.[s.id]);
    });
    r.getCell(colJumlah).value = angka(jumlahMap[s.id]);
    r.getCell(colRata).value = angka(rataRataMap[s.id]);
    r.getCell(colRank).value = rankMap[s.id] ?? 0;

    styleBody(r.getCell(COL_NO));
    styleBody(r.getCell(COL_NAMA), "left");
    styleBody(r.getCell(COL_NIS));
    mapelList.forEach((_, i) => styleNilai(r.getCell(COL_MAPEL + i)));
    styleResult(r.getCell(colJumlah));
    styleResult(r.getCell(colRata));
    styleResult(r.getCell(colRank));
    r.height = 18;
  });

  // ── Lebar kolom ──
  sheet.getColumn(COL_NO).width = 6;
  sheet.getColumn(COL_NAMA).width = 28;
  sheet.getColumn(COL_NIS).width = 14;
  for (let c = COL_MAPEL; c <= totalCols; c++) sheet.getColumn(c).width = 9;

  sheet.views = [{ state: "frozen", xSplit: 3, ySplit: 3 }];

  return sheet;
}
