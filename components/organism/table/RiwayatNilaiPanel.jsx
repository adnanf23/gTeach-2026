"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getRiwayatPerubahanNilai,
  pulihkanPerubahanNilai,
} from "@/actions/nilai-log.action";
import ConfirmDuaLangkah from "@/components/organism/table/confirm-dua-langkah";
import { formatGrade } from "@/components/organism/table/penilaian-tables";

// Riwayat perubahan & penghapusan nilai formatif, sumatif, dan ujian untuk
// satu kelas + mapel. Nilai baru tidak tercatat — hanya yang berubah atau
// terhapus, supaya kesalahan ketik atau salah impor bisa dikembalikan.

const TIPE_LABEL = { formatif: "Formatif", sumatif: "Sumatif", ujian: "Ujian" };

const FIELD_LABEL = { nilai_nyata: "nilai nyata", nilai: "nilai rapor" };

function tanggalJam(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function RiwayatNilaiPanel({
  kelasId,
  mapelId,
  tahunAjaranId,
  mapelNama,
  kelasNama,
  refreshKey = 0,
  onDipulihkan,
}) {
  const [tipe, setTipe] = useState("");
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [diminta, setDiminta] = useState(null);
  const [sedangPulih, setSedangPulih] = useState(false);

  const muat = useCallback(async () => {
    if (!kelasId || !mapelId) return;
    setLoading(true);
    setError("");
    try {
      const res = await getRiwayatPerubahanNilai({
        kelasId,
        mapelId,
        tipe: tipe || undefined,
        tahunAjaranId: tahunAjaranId || undefined,
      });
      if (res.error) {
        setError(res.error);
        setList([]);
        return;
      }
      setList(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [kelasId, mapelId, tipe, tahunAjaranId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    muat();
  }, [muat, refreshKey]);

  async function pulihkan(log) {
    setSedangPulih(true);
    try {
      const res = await pulihkanPerubahanNilai({ logId: log.id });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setDiminta(null);
      onDipulihkan?.(res.record, log);
      await muat();
    } finally {
      setSedangPulih(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5">
          {[
            ["", "Semua"],
            ["formatif", "Formatif"],
            ["sumatif", "Sumatif"],
            ["ujian", "Ujian"],
          ].map(([nilai, label]) => (
            <button
              key={nilai}
              type="button"
              onClick={() => setTipe(nilai)}
              className={`h-8 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                tipe === nilai
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={muat}
          disabled={loading}
          className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? "Memuat..." : "Muat ulang"}
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
          {error}
        </p>
      )}

      {!loading && list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
          Belum ada perubahan nilai tercatat untuk kelas ini.
        </p>
      ) : (
        <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-widest text-slate-400">
              <tr>
                <th className="px-3 py-2">Waktu</th>
                <th className="px-3 py-2">Siswa</th>
                <th className="px-3 py-2">Jenis</th>
                <th className="px-3 py-2">Kolom</th>
                <th className="px-3 py-2 text-center">Sebelum</th>
                <th className="px-3 py-2 text-center">Sesudah</th>
                <th className="px-3 py-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.map((log) => {
                const bisaPulih =
                  log.aksi === "ubah" &&
                  typeof log.nilai_lama === "number" &&
                  log.record_id;
                return (
                  <tr
                    key={log.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                      {tanggalJam(log.created)}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-700">
                      {log.siswa_nama || "-"}
                    </td>
                    <td className="px-3 py-2">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">
                        {TIPE_LABEL[log.tipe] || log.tipe}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {log.kolom_nama || "-"}
                      {log.field ? (
                        <span className="ml-1 text-[10px] uppercase text-slate-400">
                          {FIELD_LABEL[log.field] || log.field}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-center tabular-nums text-slate-500">
                      {typeof log.nilai_lama === "number"
                        ? formatGrade(log.nilai_lama)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-center tabular-nums font-semibold text-slate-800">
                      {log.aksi === "hapus"
                        ? "dihapus"
                        : typeof log.nilai_baru === "number"
                          ? formatGrade(log.nilai_baru)
                          : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {bisaPulih ? (
                        <button
                          type="button"
                          onClick={() => setDiminta(log)}
                          className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Pulihkan
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-300">
                          tidak bisa
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDuaLangkah
        open={Boolean(diminta)}
        judul="Pulihkan nilai sebelumnya?"
        pesan="Nilai yang sekarang akan ditimpa dengan nilai sebelum perubahan. Aksi ini tercatat di riwayat."
        tone="red"
        tombolLabel="Pulihkan"
        sedangProses={sedangPulih}
        ringkasan={
          diminta
            ? [
                `Siswa: ${diminta.siswa_nama || "-"}`,
                `Jenis: ${TIPE_LABEL[diminta.tipe] || diminta.tipe}`,
                `Kolom: ${diminta.kolom_nama || "-"} ${diminta.field || ""}`,
                `Nilai sekarang: ${
                  typeof diminta.nilai_baru === "number"
                    ? formatGrade(diminta.nilai_baru)
                    : "—"
                }`,
                `Dikembalikan ke: ${
                  typeof diminta.nilai_lama === "number"
                    ? formatGrade(diminta.nilai_lama)
                    : "—"
                }`,
                `Kelas: ${kelasNama || "-"} · Mapel: ${mapelNama || "-"}`,
              ]
            : []
        }
        onBatal={() => setDiminta(null)}
        onKonfirmasi={() => pulihkan(diminta)}
      />
    </div>
  );
}
