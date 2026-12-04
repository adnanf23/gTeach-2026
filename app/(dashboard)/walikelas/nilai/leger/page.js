"use client";

import {
  getWalikelasLegerBase,
  getWalikelasLegerData,
} from "@/actions/walikelas-nilai-leger.action";
import { getCurrentUser } from "@/lib/pocketbase";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { saveAs } from "file-saver";
import { loadExcelJS } from "@/lib/lazy-libs";

// ================================================================
// UTIL
// ================================================================
function formatGrade(value) {
  if (value === null || value === undefined || isNaN(Number(value))) return "0";
  return Math.round(Number(value)).toString();
}

function getGradeColor(value) {
  if (value === null || value === undefined || isNaN(Number(value)))
    return "text-slate-400";
  return Number(value) < 70 ? "text-red-600" : "text-emerald-700";
}

const formatTanggal = (d) =>
  d
    ? new Date(String(d).replace(" ", "T")).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "-";

export default function LegerPage() {
  const router = useRouter();
  const user = getCurrentUser();

  const [loadingBase, setLoadingBase] = useState(true);
  const [loading, setLoading] = useState(false);

  const [ujianList, setUjianList] = useState([]);
  const [ujianId, setUjianId] = useState("");

  const [kelas, setKelas] = useState(null);
  const [periode, setPeriode] = useState(null);
  const [siswaList, setSiswaList] = useState([]);
  const [mapelList, setMapelList] = useState([]);
  const [nilaiAkhirMap, setNilaiAkhirMap] = useState({});
  const [jumlahMap, setJumlahMap] = useState({});
  const [rataRataMap, setRataRataMap] = useState({});
  const [rankMap, setRankMap] = useState({});
  const [mapelStats, setMapelStats] = useState({});
  const [errorMsg, setErrorMsg] = useState("");
  const [exporting, setExporting] = useState(false);

  // ================= LOAD PERIODE =================
  useEffect(() => {
    async function loadBase() {
      if (!user) {
        setLoadingBase(false);
        return;
      }
      try {
        const res = await getWalikelasLegerBase({ userId: user.id });
        if (res.error) setErrorMsg(res.error);
        setUjianList(res.ujianList);
        setUjianId(res.defaultUjianId);
      } catch (error) {
        if (!error?.isAbort) console.error("Gagal memuat periode:", error);
        setErrorMsg("Gagal memuat daftar periode rapor.");
      } finally {
        setLoadingBase(false);
      }
    }
    loadBase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ================= LOAD DATA PER PERIODE =================
  const loadData = useCallback(async () => {
    if (!user || !ujianId) return;
    try {
      setLoading(true);
      setErrorMsg("");

      // Fetch + filter + map + sort + agregasi nilai dilakukan di server action.
      const res = await getWalikelasLegerData({ userId: user.id, ujianId });

      if (res.error) {
        setErrorMsg(res.error);
        return;
      }

      setKelas(res.kelas);
      setPeriode(res.periode);
      setSiswaList(res.siswaList);
      setMapelList(res.mapelList);
      setNilaiAkhirMap(res.nilaiAkhirMap);
      setJumlahMap(res.jumlahMap);
      setRataRataMap(res.rataRataMap);
      setRankMap(res.rankMap);
      setMapelStats(res.mapelStats);
    } catch (error) {
      if (!error?.isAbort) console.error("Gagal memuat data leger:", error);
      setErrorMsg("Gagal memuat data leger.");
    } finally {
      setLoading(false);
    }
  }, [user, ujianId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const ujianAktif = useMemo(
    () => ujianList.find((u) => u.id === ujianId) || null,
    [ujianList, ujianId],
  );

  // ================= EXPORT EXCEL =================
  async function handleExportLeger() {
    if (!kelas) return;
    try {
      setExporting(true);

      const ExcelJS = await loadExcelJS();
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Sistem Penilaian";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet(`LEGER ${kelas.nama_kelas}`, {
        properties: { tabColor: { argb: "FF2E7D32" } },
      });

      const GREEN = "FFD9EAD3";
      const YELLOW = "FFFFFF00";
      const CYAN = "FF7FFFD4";

      function addBorder(cell) {
        cell.border = {
          top: { style: "thin", color: { argb: "FF000000" } },
          left: { style: "thin", color: { argb: "FF000000" } },
          bottom: { style: "thin", color: { argb: "FF000000" } },
          right: { style: "thin", color: { argb: "FF000000" } },
        };
      }
      function fillCell(cell, argb) {
        if (!argb) return;
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
      }
      function styleHeader(cell, argb, horizontal = "center") {
        fillCell(cell, argb);
        cell.font = { bold: true, size: 10 };
        cell.alignment = {
          horizontal: horizontal,
          vertical: "middle",
          wrapText: true,
        };
        addBorder(cell);
      }
      function styleBody(cell, argb, horizontal = "center") {
        fillCell(cell, argb);
        cell.alignment = {
          horizontal: horizontal,
          vertical: "middle",
        };
        addBorder(cell);
      }

      const totalCols = 2 + mapelList.length + 3;
      const colJumlah = 3 + mapelList.length;
      const colRata = colJumlah + 1;
      const colRank = colRata + 1;

      function fillForColumn(colNumber) {
        if (colNumber >= 3 && colNumber < colJumlah) return GREEN;
        if (colNumber === colJumlah || colNumber === colRata) return YELLOW;
        return null;
      }

      // Judul
      sheet.mergeCells(1, 1, 1, totalCols);
      const title = sheet.getCell(1, 1);
      title.value = `LEGER NILAI ${ujianAktif?.title || "RAPOR"} - ${kelas.nama_kelas} TAHUN AJARAN ${periode?.tahun || "-"}`;
      title.font = { bold: true, size: 14 };
      title.alignment = { horizontal: "center", vertical: "middle" };
      sheet.getRow(1).height = 26;

      sheet.addRow([]);

      // Header
      const headerRow = sheet.addRow([]);
      headerRow.getCell(1).value = "No";
      headerRow.getCell(2).value = "NAMA";
      let col = 3;
      mapelList.forEach((m) => {
        headerRow.getCell(col).value = `${m.nama_mapel || m.nama}`;
        col++;
      });
      headerRow.getCell(colJumlah).value = "JUMLAH";
      headerRow.getCell(colRata).value = "RATA RATA";
      headerRow.getCell(colRank).value = "RANK";

      headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const horiz = colNumber === 2 ? "left" : "center";
        styleHeader(cell, fillForColumn(colNumber), horiz);
      });
      headerRow.height = 40;

      // Data siswa
      siswaList.forEach((siswa, idx) => {
        const row = sheet.addRow([]);
        row.getCell(1).value = idx + 1;
        row.getCell(2).value = siswa.nama_siswa;

        let c = 3;
        mapelList.forEach((m) => {
          const v = nilaiAkhirMap[m.id]?.[siswa.id];
          row.getCell(c).value =
            typeof v === "number" && !isNaN(v) ? Math.round(v) : 0;
          c++;
        });

        const jml = jumlahMap[siswa.id];
        const rata = rataRataMap[siswa.id];
        row.getCell(colJumlah).value = jml !== null ? Math.round(jml) : 0;
        row.getCell(colRata).value = rata !== null ? Math.round(rata) : 0;
        row.getCell(colRank).value = rankMap[siswa.id] ?? 0;

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const horiz = colNumber === 2 ? "left" : "center";
          styleBody(cell, fillForColumn(colNumber), horiz);
        });
      });

      // Baris ringkasan
      function addSummaryRow(label, valueFn) {
        const row = sheet.addRow([]);
        sheet.mergeCells(row.number, 1, row.number, 2);
        row.getCell(1).value = label;

        let c = 3;
        mapelList.forEach((m) => {
          const v = valueFn(m);
          row.getCell(c).value =
            v !== null && v !== undefined ? Math.round(v) : 0;
          c++;
        });

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          styleBody(cell, CYAN);
          if (colNumber === 1) cell.font = { bold: true };
        });
      }
      addSummaryRow("Nilai Rata-Rata", (m) => mapelStats[m.id]?.rata);
      addSummaryRow("Nilai Tertinggi", (m) => mapelStats[m.id]?.tertinggi);
      addSummaryRow("Nilai Terendah", (m) => mapelStats[m.id]?.terendah);

      // Lebar kolom
      sheet.getColumn(1).width = 6;
      sheet.getColumn(2).width = 28;
      for (let i = 3; i < colJumlah; i++) sheet.getColumn(i).width = 10;
      sheet.getColumn(colJumlah).width = 8;
      sheet.getColumn(colRata).width = 8;
      sheet.getColumn(colRank).width = 6;

      sheet.views = [{ state: "frozen", xSplit: 2, ySplit: 4 }];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const labelPeriode = (ujianAktif?.title || "rapor").replace(/\s+/g, "_");
      saveAs(
        blob,
        `Leger_${kelas.nama_kelas}_${labelPeriode}.xlsx`.replace(/\s+/g, "_"),
      );
    } catch (error) {
      console.error("Gagal export leger:", error);
      alert(
        "Gagal export. Pastikan package 'exceljs' dan 'file-saver' sudah terinstall.",
      );
    } finally {
      setExporting(false);
    }
  }

  // ================= RENDER =================
  if (loadingBase) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-500">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
          <p className="mt-3 text-sm">Memuat periode rapor...</p>
        </div>
      </div>
    );
  }

  if (ujianList.length === 0) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <h1 className="text-base font-semibold text-amber-900">
            Belum ada periode rapor
          </h1>
          <p className="mt-1.5 text-sm text-amber-800">
            Leger mengikuti periode rapor. Minta admin/ICT membuka akses rapor
            untuk AHB atau ASAS terlebih dahulu.
          </p>
        </div>
      </section>
    );
  }

  if (!kelas) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <h1 className="text-lg font-semibold text-red-700">Akses Ditolak</h1>
        <p className="mt-2 text-sm text-red-600">
          Anda belum terdaftar sebagai wali kelas atau pendamping di kelas
          manapun.
        </p>
      </div>
    );
  }

  return (
    <section className="py-8 lg:p-10 space-y-6 max-w-full mx-auto px-4">
      {/* Header */}
      <div>
        <button
          onClick={() => router.back()}
          className="text-sm font-semibold text-slate-600 hover:text-indigo-600 mb-4 inline-flex items-center gap-1"
        >
          ← Kembali
        </button>
        <div className="relative overflow-hidden bg-gradient-to-r from-indigo-600 via-indigo-600 to-indigo-700 text-white rounded-3xl p-6 md:p-8 shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="absolute right-0 bottom-0 w-80 h-80 bg-white/5 rounded-full translate-x-10 translate-y-20 pointer-events-none" />
          <div className="relative z-10 space-y-1">
            <span className="text-xs uppercase tracking-widest text-indigo-200 font-semibold block">
              Tingkat {kelas.tingkat}
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-wide uppercase">
              Leger Nilai — {kelas.nama_kelas}
            </h1>
            <p className="text-sm text-indigo-100">
              Rekap nilai akhir rapor untuk mata pelajaran yang diampu di kelas
              ini (rata-rata komponen formatif, sumatif, UTS, dan UAS yang
              tersedia).
            </p>
          </div>
        </div>

        {/* Pemilih periode + info batas nilai */}
        <div className="mt-4 bg-white rounded-lg shadow-md p-4 md:p-6 border border-slate-100">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div className="space-y-1.5 w-full md:max-w-sm">
              <label
                htmlFor="periode-leger"
                className="text-xs font-semibold text-slate-500"
              >
                Periode rapor
              </label>
              <select
                id="periode-leger"
                value={ujianId}
                onChange={(e) => setUjianId(e.target.value)}
                disabled={loading}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-sm transition focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-50"
              >
                {ujianList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">
                {periode?.tanggalRapor
                  ? `Nilai dihitung sampai tanggal rapor: ${formatTanggal(periode.tanggalRapor)}`
                  : "Tanggal rapor belum diatur — seluruh nilai yang ada ikut dihitung."}
              </p>
            </div>

            <button
              onClick={handleExportLeger}
              disabled={exporting || loading || mapelList.length === 0}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-lg whitespace-nowrap inline-flex items-center gap-2 self-start md:self-center"
            >
              {exporting ? "Mengexport..." : "⬇ Export Excel"}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-100 bg-white py-12 text-sm text-slate-400">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-transparent" />
          Memuat nilai periode terpilih…
        </div>
      )}

      {/* Tabel Leger */}
      {!loading && (
        <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-x-auto">
          {mapelList.length === 0 ? (
            <div className="p-8 text-center text-slate-400 font-medium text-sm">
              Belum ada mata pelajaran yang diampu untuk kelas ini.
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="text-slate-700 uppercase tracking-wider">
                  <th className="px-2 py-2 font-bold sticky left-0 z-20 bg-slate-50 border border-slate-200 min-w-[36px]">
                    No
                  </th>
                  <th className="px-3 py-2 font-bold sticky left-[36px] z-20 bg-slate-50 border border-slate-200 min-w-[160px] text-left">
                    Nama
                  </th>
                  {mapelList.map((m) => (
                    <th
                      key={m.id}
                      className="px-2 py-2 font-bold border border-slate-200 bg-emerald-50 min-w-[80px]"
                    >
                      <div>{m.nama_mapel || m.nama}</div>
                      <div className="text-[10px] font-normal normal-case text-slate-500">
                        {m.guru_pengampu}
                      </div>
                    </th>
                  ))}
                  <th className="px-2 py-2 font-bold border border-slate-200 bg-yellow-100 min-w-[70px]">
                    Jumlah
                  </th>
                  <th className="px-2 py-2 font-bold border border-slate-200 bg-yellow-100 min-w-[70px]">
                    Rata Rata
                  </th>
                  <th className="px-2 py-2 font-bold border border-slate-200 bg-slate-100 min-w-[50px]">
                    Rank
                  </th>
                </tr>
              </thead>
              <tbody>
                {siswaList.map((siswa, idx) => {
                  const rowBg = idx % 2 === 0 ? "bg-white" : "bg-slate-50";
                  const rata = rataRataMap[siswa.id];
                  return (
                    <tr key={siswa.id} className={rowBg}>
                      <td
                        className={`px-2 py-1.5 text-center border border-slate-100 sticky left-0 z-10 ${rowBg}`}
                      >
                        {idx + 1}
                      </td>
                      <td
                        className={`px-3 py-1.5 font-semibold text-slate-800 border border-slate-100 sticky left-[36px] z-10 ${rowBg}`}
                      >
                        {siswa.nama_siswa}
                      </td>
                      {mapelList.map((m) => {
                        const v = nilaiAkhirMap[m.id]?.[siswa.id];
                        return (
                          <td
                            key={m.id}
                            className={`px-2 py-1.5 text-center border border-slate-100 font-mono font-semibold ${getGradeColor(v)}`}
                          >
                            {formatGrade(v)}
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5 text-center border border-slate-100 font-mono font-bold bg-yellow-50">
                        {formatGrade(jumlahMap[siswa.id])}
                      </td>
                      <td className="px-2 py-1.5 text-center border border-slate-100 font-mono font-bold bg-yellow-50">
                        {formatGrade(rata)}
                      </td>
                      <td className="px-2 py-1.5 text-center border border-slate-100 font-bold">
                        {rankMap[siswa.id] ?? "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-cyan-100 font-bold">
                  <td
                    colSpan={2}
                    className="px-3 py-1.5 border border-slate-100 sticky left-0 z-10 bg-cyan-100"
                  >
                    Nilai Rata-Rata
                  </td>
                  {mapelList.map((m) => (
                    <td
                      key={m.id}
                      className="px-2 py-1.5 text-center border border-slate-100"
                    >
                      {formatGrade(mapelStats[m.id]?.rata)}
                    </td>
                  ))}
                  <td colSpan={3} className="border border-slate-100" />
                </tr>
                <tr className="bg-cyan-100 font-bold">
                  <td
                    colSpan={2}
                    className="px-3 py-1.5 border border-slate-100 sticky left-0 z-10 bg-cyan-100"
                  >
                    Nilai Tertinggi
                  </td>
                  {mapelList.map((m) => (
                    <td
                      key={m.id}
                      className="px-2 py-1.5 text-center border border-slate-100"
                    >
                      {formatGrade(mapelStats[m.id]?.tertinggi)}
                    </td>
                  ))}
                  <td colSpan={3} className="border border-slate-100" />
                </tr>
                <tr className="bg-cyan-100 font-bold">
                  <td
                    colSpan={2}
                    className="px-3 py-1.5 border border-slate-100 sticky left-0 z-10 bg-cyan-100"
                  >
                    Nilai Terendah
                  </td>
                  {mapelList.map((m) => (
                    <td
                      key={m.id}
                      className="px-2 py-1.5 text-center border border-slate-100"
                    >
                      {formatGrade(mapelStats[m.id]?.terendah)}
                    </td>
                  ))}
                  <td colSpan={3} className="border border-slate-100" />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
