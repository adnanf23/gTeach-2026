// Loader lazy untuk library ekspor/impor berat (exceljs, xlsx-js-style,
// jspdf, jszip, html-to-image). Library ini hanya dipakai saat user menekan
// tombol Ekspor/Impor/Cetak, jadi tidak perlu ikut di bundle awal halaman.
// Promise di-cache supaya klik kedua tidak memuat ulang chunk.

let exceljsP;
let xlsxP;
let xlsxPkgP;
let jspdfP;
let jszipP;
let toJpegP;

export function loadExcelJS() {
  exceljsP ||= import("exceljs").then((m) => m.default ?? m);
  return exceljsP;
}

export function loadXLSX() {
  xlsxP ||= import("xlsx-js-style").then((m) => m.default ?? m);
  return xlsxP;
}

// Paket "xlsx" polos (bukan xlsx-js-style) — dipakai untuk baca file di onboarding.
export function loadXLSXPkg() {
  xlsxPkgP ||= import("xlsx").then((m) => m.default ?? m);
  return xlsxPkgP;
}

export function loadJsPDF() {
  jspdfP ||= import("jspdf").then((m) => m.jsPDF);
  return jspdfP;
}

export function loadJSZip() {
  jszipP ||= import("jszip").then((m) => m.default ?? m);
  return jszipP;
}

export function loadToJpeg() {
  toJpegP ||= import("html-to-image").then((m) => m.toJpeg);
  return toJpegP;
}
