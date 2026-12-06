"use client";

import { useEffect, useRef } from "react";

// Menjalankan `fn` sekali lalu berulang setiap `intervalMs`, TETAPI berhenti
// saat tab tidak aktif (document.hidden). Halaman server monitoring melakukan
// SSH ke EC2; sebelum ini polling tetap jalan di background sehingga server
// terus dibebani walaupun halamannya ditinggal.
//
// Saat tab kembali aktif, `fn` langsung dijalankan lagi agar data tidak basi.
export function useVisibleInterval(fn, intervalMs, enabled = true) {
  const saved = useRef(fn);

  // Callback terbaru disimpan lewat effect (bukan saat render) agar interval
  // tidak perlu dibuat ulang setiap kali identitas fungsi berubah.
  useEffect(() => {
    saved.current = fn;
  }, [fn]);

  useEffect(() => {
    if (!enabled || !intervalMs) return;

    let timer = null;

    const run = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      saved.current();
    };

    const start = () => {
      if (timer) return;
      run();
      timer = setInterval(run, intervalMs);
    };

    const stop = () => {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    // Run awal ditunda satu tick agar tidak memblokir mount.
    const initial = setTimeout(start, 0);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearTimeout(initial);
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs, enabled]);
}
