import assert from "node:assert/strict";
import { nilaiAkhirRapor } from "../lib/nilai-akhir.js";

// AHB: rata-rata formatif + sumatif + AHB, nilai ASAS diabaikan.
assert.equal(
  nilaiAkhirRapor({ jenisRapor: "ahb", formatif: 80, sumatif: 90, ahb: 70, asas: 10 }),
  80,
);

// ASAS: seluruh komponen ikut.
assert.equal(
  nilaiAkhirRapor({ jenisRapor: "asas", formatif: 80, sumatif: 90, ahb: 70, asas: 60 }),
  75,
);

// ASAS tanpa nilai ASAS tidak boleh jadi 0 — komponen kosong dilewati.
assert.equal(
  nilaiAkhirRapor({ jenisRapor: "asas", formatif: 80, sumatif: 90, ahb: 70, asas: -1 }),
  80,
);

// Semua kosong.
assert.equal(
  nilaiAkhirRapor({ jenisRapor: "ahb", formatif: null, sumatif: -1, ahb: null }),
  null,
);

console.log("nilai-akhir ok");
