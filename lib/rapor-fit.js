"use client";

// Auto-fit isi halaman rapor supaya tidak melewati batas kertas F4.
// `.page` memakai overflow:hidden, jadi luapan tak terlihat di layar tapi
// terpotong saat dicetak. Luapan dideteksi dari posisi elemen terakhir
// karena scrollHeight ikut terpotong overflow.
import { useEffect, useRef } from "react";

const MM_PER_PX = 25.4 / 96;
const MIN_FS = 10.5; // di bawah ini teks rapor tak layak cetak
const MIN_ROW_H = 10; // mm

export function fitHalaman(page) {
  if (!page) return;
  // Wadah tersembunyi (mis. .print-root saat display:none) punya tinggi 0;
  // mengukur di sana akan mengecilkan font tanpa alasan.
  if (!page.clientHeight || !page.offsetWidth) return;

  const sheet = page.closest(".rapor-sheet") || page.parentElement;
  const baseFs =
    parseFloat(getComputedStyle(sheet).getPropertyValue("--fs-isi")) || 13.5;
  const nilaiTables = Array.from(page.querySelectorAll(".nilai-table"));
  const rowH = nilaiTables.map(
    (t) => parseFloat(t.style.getPropertyValue("--row-h")) || 0
  );

  // Cache padding & daftar elemen sekali. Loop fitting memanggil pengukuran
  // berkali-kali; hindari querySelectorAll/getComputedStyle berulang di sana
  // (bottleneck saat mencetak banyak rapor sekaligus).
  const cs = getComputedStyle(page);
  const padT = parseFloat(cs.paddingTop) || 0;
  const padB = parseFloat(cs.paddingBottom) || 0;
  const elems = Array.from(
    page.querySelectorAll(".rapor-title, .rapor-plain, .rapor-table, .ttd")
  );

  const isiTerbawahLebih = () => {
    const kotak = page.getBoundingClientRect();
    const atas = kotak.top + padT;
    let bawah = atas;
    for (const el of elems) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.bottom > bawah) bawah = r.bottom;
    }
    return (bawah - (kotak.bottom - padB)) * MM_PER_PX;
  };

  const terapkanFs = (fs) => {
    page.style.setProperty("--fs-isi", `${fs}px`);
    page.style.setProperty("--fs-cap", `${fs}px`);
  };

  let fs = baseFs;
  terapkanFs(fs);
  while (isiTerbawahLebih() > 0.2 && fs > MIN_FS) {
    fs = Math.max(MIN_FS, +(fs - 0.25).toFixed(2));
    terapkanFs(fs);
  }

  // Masih lebih: rapatkan tinggi baris tabel nilai.
  let sisa = isiTerbawahLebih();
  while (sisa > 0.2) {
    let berubah = false;
    nilaiTables.forEach((t, i) => {
      if (rowH[i] > MIN_ROW_H) {
        rowH[i] = Math.max(MIN_ROW_H, +(rowH[i] - 0.5).toFixed(1));
        t.style.setProperty("--row-h", `${rowH[i]}mm`);
        berubah = true;
      }
    });
    if (!berubah) break;
    sisa = isiTerbawahLebih();
  }
}

export function fitSemuaHalaman(root) {
  root?.querySelectorAll?.(".page").forEach(fitHalaman);
}

/** Pasang auto-fit pada lembar rapor; ref dipasang ke `.rapor-sheet`. */
export function useRaporFit(deps = []) {
  const ref = useRef(null);
  useEffect(() => {
    let batal = false;
    const jalan = () => {
      if (!batal) fitSemuaHalaman(ref.current);
    };
    jalan();
    // Ulangi setelah font & gambar TTD selesai dimuat (tinggi berubah).
    const t = setTimeout(jalan, 300);
    document.fonts?.ready.then(jalan);
    return () => {
      batal = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
