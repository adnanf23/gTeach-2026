"use client";

// Popup konfirmasi sebelum impor nilai/catatan dari Excel.
// Menampilkan ringkasan jumlah perubahan + tabel detail lama -> baru,
// supaya data yang sudah ada tidak tertimpa tanpa sepengetahuan guru.
// Baris: { nama, kolom, lama, baru, status } dengan status salah satu dari
// "baru" | "ubah" | "tetap" | "tolak".

const STATUS = {
  baru: { label: "Baru", cls: "bg-blue-50 text-blue-700 ring-blue-100" },
  ubah: { label: "Diubah", cls: "bg-amber-50 text-amber-700 ring-amber-100" },
  tetap: { label: "Tetap", cls: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  tolak: { label: "Dilewati", cls: "bg-rose-50 text-rose-700 ring-rose-100" },
};

export default function KonfirmasiImpor({
  judul = "Konfirmasi impor",
  subjudul = "Periksa dulu data yang akan diperbarui. Data yang selnya kosong tidak dihapus.",
  baris = [],
  errors = [],
  onBatal,
  onKonfirmasi,
  memproses = false,
  labelKonfirmasi = "Impor sekarang",
  z = "z-[95]",
}) {
  const hitung = (s) => baris.filter((b) => b.status === s).length;
  const jumlah = {
    baru: hitung("baru"),
    ubah: hitung("ubah"),
    tetap: hitung("tetap"),
    tolak: hitung("tolak"),
  };
  const akanDitulis = jumlah.baru + jumlah.ubah;
  const tampil = baris.filter((b) => b.status !== "tetap");
  const semuaError = [...errors, ...baris.filter((b) => b.status === "tolak" && b.ket).map((b) => `${b.nama} · ${b.kolom}: ${b.ket}`)];

  return (
    <div
      className={`fixed inset-0 ${z} flex items-end justify-center bg-stone-900/60 backdrop-blur-sm sm:items-center sm:p-4`}
      onClick={() => !memproses && onBatal?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={judul}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]"
      >
        <div className="flex flex-shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-stone-900 sm:text-base">{judul}</h3>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500 sm:text-xs">
              {subjudul}
            </p>
          </div>
          <button
            type="button"
            onClick={onBatal}
            disabled={memproses}
            aria-label="Tutup"
            className="-mr-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 disabled:opacity-40"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="h-4 w-4"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="grid flex-shrink-0 grid-cols-2 gap-2 px-4 pt-3 sm:grid-cols-4 sm:px-5 sm:pt-0">
          <Kotak tone="blue" value={jumlah.baru} label="Data baru" />
          <Kotak tone="amber" value={jumlah.ubah} label="Diperbarui" />
          <Kotak tone="green" value={jumlah.tetap} label="Tidak berubah" />
          <Kotak tone="rose" value={jumlah.tolak} label="Dilewati" />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 sm:px-5">
          {tampil.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
              Tidak ada data baru atau perubahan. Semua baris sama dengan data
              saat ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-stone-400">
                    <th className="border-b border-stone-200 pb-2 pr-2 font-semibold">
                      Nama
                    </th>
                    <th className="border-b border-stone-200 px-2 pb-2 font-semibold">
                      Kolom
                    </th>
                    <th className="border-b border-stone-200 px-2 pb-2 font-semibold">
                      Sebelumnya
                    </th>
                    <th className="border-b border-stone-200 px-2 pb-2 font-semibold">
                      Menjadi
                    </th>
                    <th className="border-b border-stone-200 pl-2 pb-2 font-semibold">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tampil.map((b, i) => {
                    const st = STATUS[b.status] || STATUS.tetap;
                    return (
                      <tr key={`${b.nama}-${b.kolom}-${i}`} className="align-top">
                        <td className="border-b border-stone-100 py-2 pr-2 font-medium text-stone-800">
                          {b.nama}
                        </td>
                        <td className="border-b border-stone-100 px-2 py-2 text-stone-600">
                          {b.kolom}
                        </td>
                        <td className="border-b border-stone-100 px-2 py-2 text-stone-500">
                          {b.lama ? (
                            <span className={b.status === "ubah" ? "line-through decoration-rose-400" : ""}>
                              {b.lama}
                            </span>
                          ) : (
                            <span className="text-stone-300">—</span>
                          )}
                        </td>
                        <td className="border-b border-stone-100 px-2 py-2 font-semibold text-stone-900">
                          {b.baru || <span className="text-stone-300">—</span>}
                        </td>
                        <td className="border-b border-stone-100 pl-2 py-2">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {semuaError.length > 0 && (
            <div className="mt-4 rounded-2xl bg-rose-50 p-3 ring-1 ring-rose-100">
              <p className="mb-1 text-xs font-bold text-rose-700">
                Catatan ({semuaError.length})
              </p>
              <ul className="max-h-32 space-y-0.5 overflow-y-auto text-[11.5px] text-rose-600">
                {semuaError.map((e, i) => (
                  <li key={i}>• {e}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex flex-shrink-0 flex-col gap-2.5 border-t border-stone-100 bg-stone-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <p className="text-xs text-stone-500">
            {akanDitulis > 0
              ? `${akanDitulis} data akan disimpan.`
              : "Tidak ada data yang akan disimpan."}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onBatal}
              disabled={memproses}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-full px-4 text-[13px] font-semibold text-stone-600 transition hover:bg-stone-200/60 disabled:opacity-50 sm:flex-none"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onKonfirmasi}
              disabled={memproses || akanDitulis === 0}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-blue-600 px-5 text-[13px] font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
            >
              {memproses && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              )}
              {memproses ? "Menyimpan…" : labelKonfirmasi}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Kotak({ value, label, tone }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
  };
  return (
    <div className={`rounded-2xl px-3 py-2.5 text-center ${tones[tone]}`}>
      <div className="text-lg font-bold tabular-nums">{value}</div>
      <div className="mt-0.5 text-[11px] font-medium leading-tight">{label}</div>
    </div>
  );
}
