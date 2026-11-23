// Cek cepat: loader di lib/lazy-libs.js mengembalikan modul yang benar-benar
// bisa dipakai (bukan sekadar resolve). Jalankan: node scripts/check-lazy-libs.mjs

import {
  loadExcelJS,
  loadXLSX,
  loadXLSXPkg,
  loadJsPDF,
  loadJSZip,
  loadToJpeg,
} from "../lib/lazy-libs.js";

const assert = (cond, msg) => {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exitCode = 1;
  }
};

const ExcelJS = await loadExcelJS();
const wb = new ExcelJS.Workbook();
wb.addWorksheet("t").addRow(["a", 1]);
assert((await wb.xlsx.writeBuffer()).byteLength > 0, "exceljs writeBuffer");

const XLSX = await loadXLSX();
assert(typeof XLSX.utils?.aoa_to_sheet === "function", "xlsx-js-style utils");
const wb2 = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(
  wb2,
  XLSX.utils.aoa_to_sheet([["n"], ["x"]]),
  "S",
);
assert(
  XLSX.write(wb2, { type: "buffer", bookType: "xlsx" }).byteLength > 0,
  "xlsx-js-style write",
);

assert(typeof (await loadXLSXPkg()).read === "function", "xlsx read");

const jsPDF = await loadJsPDF();
assert(typeof new jsPDF().text === "function", "jsPDF instance");

const JSZip = await loadJSZip();
assert(new JSZip() instanceof JSZip, "JSZip instance");

assert(typeof (await loadToJpeg()) === "function", "html-to-image toJpeg");

const again = await loadExcelJS();
assert(again === ExcelJS, "promise di-cache (tidak memuat ulang)");

if (!process.exitCode) console.log("lazy-libs ok");
