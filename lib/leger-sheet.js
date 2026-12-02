// Penyusun satu sheet leger (Excel) dari data getLegerPeriode().
// Dipakai halaman Download All Nilai (ZIP) dan Export Leger (satu xlsx).
// Gaya visual disamakan dengan template/export nilai mapel umum:
// judul bold 14, header hijau, sel nilai cyan, kolom hasil kuning,
// border hitam tipis, dan panel dibekukan (frozen panes).

const GREEN = "FFD9EAD3";
const CYAN = "FFE0FFFF";
const YELLOW = "FFFFFF00";

// Nilai sel: angka dibulatkan, teks (predikat A/B/C/D) dipakai apa adanya,
// sel kosong dibiarkan kosong supaya tidak ada string "" di file Excel.
const angka = (v) => {
  if (typeof v === "number" && !isNaN(v)) return Math.round(v);
  if (typeof v === "string" && v.trim()) return v;
  return null;
};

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
    kolom: kolomKustom = null,
    nilaiMap = null,
    ringkasan = true,
  } = data || {};

  // Dua bentuk kolom:
  //  - leger mapel   : dari mapelList, nilai di nilaiAkhirMap[mapel.id][siswa]
  //  - leger tahfizh : dari data.kolom (komponen), nilai di nilaiMap[key][siswa]
  const kolom =
    Array.isArray(kolomKustom) && kolomKustom.length
      ? kolomKustom.map((k) => ({
          label: k.label,
          grup: k.grup || "",
          nilai: (sid) => nilaiMap?.[k.key]?.[sid],
        }))
      : mapelList.map((m) => ({
          label: m.Label || m.nama_mapel || "-",
          grup: "",
          nilai: (sid) => nilaiAkhirMap[m.id]?.[sid],
        }));

  const sheet = wb.addWorksheet(namaSheet(wb, namaKelas), {
    properties: { tabColor: { argb: GREEN } },
  });

  const COL_NO = 1;
  const COL_NAMA = 2;
  const COL_NIS = 3;
  const COL_MAPEL = 4;
  const colJumlah = COL_MAPEL + kolom.length;
  const colRata = colJumlah + 1;
  const colRank = colRata + 1;
  const totalCols = ringkasan ? colRank : colJumlah - 1;

  // Baris header bergeser satu kalau ada baris grup.
  const adaGrup = kolom.some((k) => k.grup);
  const rowGrup = 3;
  const rowHead = adaGrup ? 4 : 3;
  const rowIsi = rowHead + 1;

  styleTitle(
    sheet,
    `${judul} - ${namaKelas} TAHUN AJARAN ${tahun}`,
    totalCols,
  );
  sheet.addRow([]);

  // ── Baris grup (mis. kategori tahfizh) ──
  if (adaGrup) {
    const g = sheet.getRow(rowGrup);
    let mulai = COL_MAPEL;
    for (let i = 0; i <= kolom.length; i++) {
      const grup = i < kolom.length ? kolom[i].grup : null;
      const sebelumnya = i > 0 ? kolom[i - 1].grup : null;
      if (i > 0 && grup !== sebelumnya) {
        const akhir = COL_MAPEL + i - 1;
        if (akhir > mulai) sheet.mergeCells(rowGrup, mulai, rowGrup, akhir);
        g.getCell(mulai).value = sebelumnya;
        styleHeader(g.getCell(mulai), "center", "FFF3F4F6");
        for (let c = mulai; c <= akhir; c++) {
          g.getCell(c).border = BORDER;
          if (c !== mulai) g.getCell(c).fill = fill("FFF3F4F6");
        }
        mulai = COL_MAPEL + i;
      }
    }
    g.height = 22;
  }

  // ── Header ──
  const head = sheet.getRow(rowHead);
  head.getCell(COL_NO).value = "NO";
  head.getCell(COL_NAMA).value = "NAMA SISWA";
  head.getCell(COL_NIS).value = "NIS";
  kolom.forEach((k, i) => {
    head.getCell(COL_MAPEL + i).value = k.label;
  });
  if (ringkasan) {
    head.getCell(colJumlah).value = "JUMLAH";
    head.getCell(colRata).value = "RATA RATA";
    head.getCell(colRank).value = "RANK";
  }

  for (let c = 1; c <= totalCols; c++) {
    styleHeader(sheet.getCell(rowHead, c), c === COL_NAMA ? "left" : "center");
  }
  if (ringkasan) {
    styleHeader(sheet.getCell(rowHead, colJumlah), "center", YELLOW);
    styleHeader(sheet.getCell(rowHead, colRata), "center", YELLOW);
    styleHeader(sheet.getCell(rowHead, colRank), "center", YELLOW);
  }
  head.height = 36;

  // ── Isi ──
  siswaList.forEach((s, idx) => {
    const r = sheet.getRow(rowIsi + idx);
    r.getCell(COL_NO).value = idx + 1;
    r.getCell(COL_NAMA).value = s.nama_siswa;
    r.getCell(COL_NIS).value = s.nis || "";
    kolom.forEach((k, i) => {
      r.getCell(COL_MAPEL + i).value = angka(k.nilai(s.id));
    });
    if (ringkasan) {
      r.getCell(colJumlah).value = angka(jumlahMap[s.id]);
      r.getCell(colRata).value = angka(rataRataMap[s.id]);
      r.getCell(colRank).value = rankMap[s.id] ?? 0;
    }

    styleBody(r.getCell(COL_NO));
    styleBody(r.getCell(COL_NAMA), "left");
    styleBody(r.getCell(COL_NIS));
    kolom.forEach((_, i) => styleNilai(r.getCell(COL_MAPEL + i)));
    if (ringkasan) {
      styleResult(r.getCell(colJumlah));
      styleResult(r.getCell(colRata));
      styleResult(r.getCell(colRank));
    }
    r.height = 18;
  });

  // ── Lebar kolom ──
  sheet.getColumn(COL_NO).width = 6;
  sheet.getColumn(COL_NAMA).width = 28;
  sheet.getColumn(COL_NIS).width = 14;
  for (let c = COL_MAPEL; c <= totalCols; c++) sheet.getColumn(c).width = 9;

  sheet.views = [
    { state: "frozen", xSplit: 3, ySplit: rowHead },
  ];

  return sheet;
}
