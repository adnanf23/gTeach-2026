"use client";

// Panel "Download Leger": satu file xlsx, satu sheet per kelas,
// untuk periode ujian AHB atau ASAS yang dipilih.

import { useEffect, useMemo, useState } from "react";
import { saveAs } from "file-saver";
import { loadExcelJS } from "@/lib/lazy-libs";
import {
  getBackupLegerKelas,
  getBackupNilaiInit,
} from "@/actions/ict-backup-nilai.action";
import { tambahSheetLeger } from "@/lib/leger-sheet";

const slug = (s) =>
  String(s || "leger")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim();

export default function ExportLegerPanel() {
  const [init, setInit] = useState(null);
  const [periodeId, setPeriodeId] = useState("");
  const [loading, setLoading] = useState(true);
  const [proses, setProses] = useState(null);
  const [pesan, setPesan] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const res = await getBackupNilaiInit();
        if (off) return;
        if (res.error) {
          setError(res.error);
          return;
        }
        const daftar = res.periodeList || [];
        setInit({ ...res, periodeList: daftar });
        const pertama = daftar.find((p) => p.jenis === "asas") || daftar[0];
        if (pertama) setPeriodeId(pertama.id);
      } catch (e) {
        if (!off) setError(e?.message || "Gagal memuat periode");
      } finally {
        if (!off) setLoading(false);
      }
    })();
    return () => {
      off = true;
    };
  }, []);

  const periode = useMemo(
    () => init?.periodeList.find((p) => p.id === periodeId) || null,
    [init, periodeId],
  );

  const kelasPeriode = useMemo(() => {
    if (!init || !periode) return [];
    return (init.kelasList || []).filter(
      (k) => !periode.tahunAjaranId || k.tahunAjaranId === periode.tahunAjaranId,
    );
  }, [init, periode]);

  async function handleDownload() {
    if (!periode || !kelasPeriode.length || proses) return;
    setError("");
    setPesan("");

    try {
      const label = String(periode.jenis || "").toUpperCase();
      const judul = `LEGER NILAI ${periode.nama}`;
      const ExcelJS = await loadExcelJS();
      const wb = new ExcelJS.Workbook();
      let terisi = 0;
      let gagal = 0;

      for (let i = 0; i < kelasPeriode.length; i++) {
        const k = kelasPeriode[i];
        setProses({
          tahap: `${k.nama} (${i + 1}/${kelasPeriode.length})`,
          persen: Math.round(((i + 1) / kelasPeriode.length) * 100),
        });

        const leger = await getBackupLegerKelas({
          kelasId: k.id,
          ujian: periode.ujian,
          tingkat: k.tingkat,
          namaKelas: k.nama,
        });
        if (leger.error) {
          gagal++;
          continue;
        }
        if (!leger.mapelList?.length) continue;

        tambahSheetLeger(wb, {
          judul,
          namaKelas: k.nama,
          tahun: periode.tahun || "-",
          data: leger,
        });
        terisi++;
      }

      if (!terisi) {
        setError("Tidak ada nilai pada periode ini.");
        return;
      }

      setProses({ tahap: "Menyusun file…", persen: 99 });
      const buf = await wb.xlsx.writeBuffer();
      saveAs(
        new Blob([buf], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        `LEGER_${label}_${slug(periode.tahun || "semua-kelas")}.xlsx`,
      );

      setPesan(
        `${terisi} kelas diekspor${gagal ? `, ${gagal} kelas gagal` : ""}.`,
      );
    } catch (e) {
      console.error(e);
      setError(e?.message || "Gagal membuat file leger.");
    } finally {
      setProses(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 text-sm text-neutral-500 shadow-sm">
        Memuat periode…
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-neutral-900">
            Download Leger Nilai
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Satu file Excel, satu sheet per kelas. Pilih periode AHB atau ASAS.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor="periode-leger">
            Periode ujian
          </label>
          <select
            id="periode-leger"
            value={periodeId}
            onChange={(e) => setPeriodeId(e.target.value)}
            disabled={!!proses || !init?.periodeList.length}
            className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 focus:border-accent-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-600/20 disabled:opacity-50"
          >
            {!init?.periodeList.length && (
              <option value="">Belum ada periode AHB/ASAS</option>
            )}
            {init?.periodeList.map((p) => (
              <option key={p.id} value={p.id}>
                {String(p.jenis).toUpperCase()} — {p.nama}
                {p.tahun ? ` · ${p.tahun}` : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!periode || !kelasPeriode.length || !!proses}
            className="accent-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition disabled:opacity-50"
          >
            {proses ? "Memproses…" : "⬇ Download Leger"}
          </button>
        </div>
      </div>

      {periode && (
        <p className="mt-2 text-[11px] text-neutral-500">
          {kelasPeriode.length} kelas pada periode ini.
        </p>
      )}

      {proses && (
        <div className="mt-3 space-y-1.5">
          <div className="flex justify-between text-xs text-neutral-600">
            <span>{proses.tahap}</span>
            <span className="tabular-nums">
              {Math.min(proses.persen, 100)}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
            <div
              className="h-full rounded-full bg-accent-600 transition-all"
              style={{ width: `${Math.min(proses.persen, 100)}%` }}
            />
          </div>
        </div>
      )}

      {pesan && <p className="mt-2 text-sm text-emerald-600">{pesan}</p>}
      {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
    </div>
  );
}
