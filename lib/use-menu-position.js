"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

// Menu dropdown yang tidak terpotong layar: mengukur tombol pemicu lalu
// menempelkan panel ke tepi kanan (atau kiri) viewport bila ruang di sisi
// tombol tidak cukup. Dipakai menu Excel (template/import/export) yang
// tombolnya sering berada di ujung kanan header sempit di HP.
export default function useMenuPosition(open, { gap = 8, width = 224 } = {}) {
  const anchorRef = useRef(null);
  const panelRef = useRef(null);
  const [pos, setPos] = useState(null);

  const ukur = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const lebar = Math.min(width, window.innerWidth - gap * 2);

    // Panel menempel ke tombol, tapi digeser agar tetap di dalam viewport.
    let kiri = r.right - lebar;
    if (kiri < gap) kiri = Math.min(r.left, window.innerWidth - lebar - gap);
    kiri = Math.max(gap, Math.min(kiri, window.innerWidth - lebar - gap));

    const ruangBawah = window.innerHeight - r.bottom - gap;
    const bukaKeAtas = ruangBawah < 200 && r.top > ruangBawah;

    setPos({
      left: kiri,
      width: lebar,
      ...(bukaKeAtas
        ? { bottom: window.innerHeight - r.top + 6 }
        : { top: r.bottom + 6 }),
      maxHeight: Math.max(160, bukaKeAtas ? r.top - gap : ruangBawah),
    });
  }, [gap, width]);

  useLayoutEffect(() => {
    // Saat tertutup panel tidak dirender; posisi basi diabaikan karena
    // ukur() selalu mengukur ulang sebelum paint ketika dibuka lagi.
    if (!open) return;
    ukur();
    const onMove = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      ukur();
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, ukur]);

  return { anchorRef, panelRef, pos, ukur };
}
