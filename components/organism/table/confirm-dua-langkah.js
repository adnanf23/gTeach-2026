"use client";

import { useState } from "react";

// Konfirmasi dua langkah untuk aksi yang bisa mengubah atau menghapus nilai.
//
// Langkah 1 menjelaskan apa yang akan terjadi, langkah 2 meminta persetujuan
// terakhir. Tombol konfirmasi baru aktif di langkah 2 supaya satu klik tak
// sengaja tidak langsung menimpa data.
export default function ConfirmDuaLangkah({
  open,
  judul,
  pesan,
  ringkasan = [],
  tombolLabel = "Lanjut",
  tone = "blue",
  sedangProses = false,
  onBatal,
  onKonfirmasi,
}) {
  const [langkah, setLangkah] = useState(1);

  if (!open) return null;

  const tones = {
    blue: "bg-blue-600 hover:bg-blue-700",
    red: "bg-red-600 hover:bg-red-700",
  };

  const tutup = () => {
    setLangkah(1);
    onBatal?.();
  };

  const akhirkan = async () => {
    await onKonfirmasi?.();
    setLangkah(1);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => !sedangProses && tutup()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="konfirmasi-judul"
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-start gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
              langkah === 1
                ? "bg-amber-100 text-amber-700"
                : "bg-red-100 text-red-600"
            }`}
          >
            {langkah}
          </div>
          <div className="min-w-0">
            <h3
              id="konfirmasi-judul"
              className="text-base font-bold text-slate-800"
            >
              {langkah === 1 ? judul : "Konfirmasi terakhir"}
            </h3>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              Langkah {langkah} dari 2
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          <p className="text-sm text-slate-600">
            {langkah === 1 ? pesan : "Yakin melanjutkan? Periksa ringkasan berikut sekali lagi."}
          </p>
          {ringkasan.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
              {ringkasan.map((baris, i) => (
                <li key={i}>• {baris}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={tutup}
            disabled={sedangProses}
            className="inline-flex h-9 flex-1 items-center justify-center rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 sm:flex-none"
          >
            Batal
          </button>
          {langkah === 1 ? (
            <button
              type="button"
              onClick={() => setLangkah(2)}
              className={`inline-flex h-9 flex-1 items-center justify-center rounded-lg px-4 text-xs font-semibold text-white sm:flex-none ${tones[tone] || tones.blue}`}
            >
              {tombolLabel}
            </button>
          ) : (
            <button
              type="button"
              onClick={akhirkan}
              disabled={sedangProses}
              className={`inline-flex h-9 flex-1 items-center justify-center rounded-lg px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none ${tones[tone] || tones.blue}`}
            >
              {sedangProses ? "Memproses..." : "Ya, lanjutkan"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
