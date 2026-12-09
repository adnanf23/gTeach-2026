"use client";

import {
  getWalikelasLegerBase,
  getWalikelasLegerData,
} from "@/actions/walikelas-nilai-leger.action";
import { getCurrentUser } from "@/lib/pocketbase";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveAs } from "file-saver";
import { loadExcelJS } from "@/lib/lazy-libs";
import Select from "@/components/atoms/select/component";
import { namaFile } from "@/lib/nama-file";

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

// ================================================================
// IKON
// ================================================================
const Icon = ({ children, size = 20, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    {children}
  </svg>
);

const IconBack = () => (
  <Icon size={18}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Icon>
);
const IconUsers = () => (
  <Icon size={24}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </Icon>
);
const IconLayers = () => (
  <Icon size={24}>
    <path d="M12 2 2 7l10 5 10-5-10-5Z" />
    <path d="m2 17 10 5 10-5M2 12l10 5 10-5" />
  </Icon>
);
const IconChart = () => (
  <Icon size={24}>
    <path d="M3 3v18h18" />
    <path d="M7 15l4-4 3 3 5-6" />
  </Icon>
);
const IconAlert = () => (
  <Icon size={24}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4M12 17h.01" />
  </Icon>
);
const IconDownload = () => (
  <Icon size={16}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
  </Icon>
);
const IconCalendar = () => (
  <Icon size={16}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </Icon>
);

const IconTrophy = ({ size = 20 }) => (
  <Icon size={size}>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </Icon>
);

// ================================================================
// KARTU JUARA
// ================================================================
const JUARA_STYLE = {
  1: {
    card: "bg-gradient-to-br from-indigo-600 to-indigo-500 text-white shadow-[0_10px_24px_rgba(79,70,229,0.28)]",
    badge: "bg-amber-300 text-amber-900",
    name: "text-white",
    sub: "text-indigo-100",
    val: "text-white",
  },
  2: {
    card: "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
    badge: "bg-slate-200 text-slate-700",
    name: "text-slate-800",
    sub: "text-slate-500",
    val: "text-slate-800",
  },
  3: {
    card: "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
    badge: "bg-orange-100 text-orange-700",
    name: "text-slate-800",
    sub: "text-slate-500",
    val: "text-slate-800",
  },
  default: {
    card: "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
    badge: "bg-indigo-50 text-indigo-600",
    name: "text-slate-800",
    sub: "text-slate-500",
    val: "text-slate-800",
  },
};

// Kartu ringkas vertikal (persegi) di semua ukuran layar.
const JuaraCard = ({ rank, nama, rata, jumlah }) => {
  const s = JUARA_STYLE[rank] || JUARA_STYLE.default;
  return (
    <div
      className={`flex w-[44%] shrink-0 snap-start flex-col gap-2.5 rounded-2xl p-4 sm:w-auto sm:shrink sm:snap-align-none ${s.card}`}
    >
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.badge}`}
      >
        {rank === 1 ? (
          <IconTrophy size={20} />
        ) : (
          <span className="text-[15px] font-bold tabular-nums">{rank}</span>
        )}
      </div>
      <div className="min-w-0">
        <p className={`truncate text-[14px] font-semibold ${s.name}`}>{nama}</p>
        <p className={`mt-0.5 text-[12px] tabular-nums ${s.sub}`}>
          Jumlah {formatGrade(jumlah)}
        </p>
      </div>
      <div>
        <p className={`text-[11px] ${s.sub}`}>Rata-rata</p>
        <p className={`text-xl font-bold leading-tight tabular-nums ${s.val}`}>
          {formatGrade(rata)}
        </p>
      </div>
    </div>
  );
};

// Slider di mobile. Tombol panah ada di baris judul (tidak menimpa kartu),
// dan nonaktif jika tidak ada kartu lagi di sisi itu. Di layar lebar berupa
// grid 5 kolom tanpa panah.
const JuaraSlider = ({ judul, children }) => {
  const ref = useRef(null);
  const [kiri, setKiri] = useState(false);
  const [kanan, setKanan] = useState(false);

  const ukur = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setKiri(el.scrollLeft > 4);
    setKanan(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    ukur();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(ukur);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ukur, children]);

  const geser = (arah) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: arah * el.clientWidth * 0.5, behavior: "smooth" });
  };

  const panah =
    "flex h-8 w-8 items-center justify-center rounded-full bg-white text-indigo-600 ring-1 ring-slate-200 transition active:bg-slate-100 disabled:text-slate-300 disabled:active:bg-white";

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[16px] font-semibold text-slate-800">{judul}</h2>
        <div className="flex items-center gap-1.5 sm:hidden">
          <button
            type="button"
            onClick={() => geser(-1)}
            disabled={!kiri}
            aria-label="Geser ke kiri"
            className={panah}
          >
            <Icon size={18}>
              <path d="M15 6l-6 6 6 6" />
            </Icon>
          </button>
          <button
            type="button"
            onClick={() => geser(1)}
            disabled={!kanan}
            aria-label="Geser ke kanan"
            className={panah}
          >
            <Icon size={18}>
              <path d="M9 6l6 6-6 6" />
            </Icon>
          </button>
        </div>
      </div>
      <div
        ref={ref}
        onScroll={ukur}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0"
      >
        {children}
      </div>
    </div>
  );
};

// ================================================================
// KARTU STATISTIK
// ================================================================
const StatCard = ({ icon, label, value, badge, primary = false }) => (
  <div
    className={`rounded-3xl p-5 sm:p-6 ${
      primary
        ? "bg-gradient-to-br from-indigo-600 to-indigo-500 text-white shadow-[0_10px_24px_rgba(79,70,229,0.28)]"
        : "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]"
    }`}
  >
    <div className="flex items-start justify-between gap-2">
      <div
        className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
          primary ? "bg-white text-indigo-600" : "bg-slate-100 text-slate-500"
        }`}
      >
        {icon}
      </div>
      {badge && (
        <span className="max-w-[60%] truncate rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white">
          {badge}
        </span>
      )}
    </div>
    <p
      className={`mt-5 text-[13px] ${
        primary ? "text-indigo-100" : "text-slate-500"
      }`}
    >
      {label}
    </p>
    <p
      className={`mt-0.5 text-3xl font-bold tabular-nums ${
        primary ? "text-white" : "text-slate-800"
      }`}
    >
      {value}
    </p>
  </div>
);

export default function LegerPage() {
  const router = useRouter();
  const user = getCurrentUser();

  const [loadingBase, setLoadingBase] = useState(true);
  const [loading, setLoading] = useState(true);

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

  // ================= RINGKASAN UNTUK KARTU STATISTIK =================
  const ringkasan = useMemo(() => {
    const rataList = siswaList
      .map((s) => Number(rataRataMap[s.id]))
      .filter((n) => !isNaN(n));
    const rataKelas = rataList.length
      ? rataList.reduce((a, b) => a + b, 0) / rataList.length
      : null;

    let dibawahKkm = 0;
    siswaList.forEach((s) => {
      mapelList.forEach((m) => {
        const v = nilaiAkhirMap[m.id]?.[s.id];
        if (
          v !== null &&
          v !== undefined &&
          !isNaN(Number(v)) &&
          Number(v) < 70
        )
          dibawahKkm++;
      });
    });

    return { rataKelas, dibawahKkm };
  }, [siswaList, mapelList, nilaiAkhirMap, rataRataMap]);

  // ================= PERINGKAT 5 BESAR (dari rankMap yang sudah ada) =================
  // Jika ada nilai kembar, semua siswa dengan peringkat <= 5 ikut tampil.
  const juaraList = useMemo(
    () =>
      siswaList
        .filter((s) => {
          const r = Number(rankMap[s.id]);
          return r >= 1 && r <= 5;
        })
        .sort((a, b) => Number(rankMap[a.id]) - Number(rankMap[b.id])),
    [siswaList, rankMap],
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
      saveAs(
        blob,
        namaFile("leger", { kelas: kelas.nama_kelas, tanggal: new Date() }),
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
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" />
          <p className="mt-3 text-sm">Memuat periode rapor...</p>
        </div>
      </div>
    );
  }

  if (ujianList.length === 0) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-3xl bg-amber-50 p-6 text-center ring-1 ring-amber-200">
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

  if (!kelas && loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-500">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" />
          <p className="mt-3 text-sm">Memuat data leger...</p>
        </div>
      </div>
    );
  }

  if (!kelas) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-3xl bg-red-50 p-6 text-center ring-1 ring-red-200">
        <h1 className="text-lg font-semibold text-red-700">Akses Ditolak</h1>
        <p className="mt-2 text-sm text-red-600">
          Anda belum terdaftar sebagai wali kelas atau pendamping di kelas
          manapun.
        </p>
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-full space-y-4 px-4 py-6 lg:p-10">
      {/* Kembali */}
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 text-[14px] font-medium text-slate-600 transition hover:text-indigo-600"
      >
        <IconBack />
        Kembali
      </button>

      {/* Hero */}
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-500 to-indigo-500 px-6 py-6 text-white shadow-[0_12px_30px_rgba(79,70,229,0.28)] sm:px-9 sm:py-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/5" />
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[15px] text-indigo-100">
              {kelas.nama_kelas}, tingkat {kelas.tingkat}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              Leger nilai
            </h1>
          </div>
          <div className="inline-flex max-w-full items-center gap-2 self-start rounded-2xl bg-white/15 px-4 py-2.5 text-[14px] font-semibold backdrop-blur sm:self-center">
            <IconCalendar />
            <span className="truncate">{ujianAktif?.title || "Rapor"}</span>
          </div>
        </div>
      </div>

      {/* Kartu statistik */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          primary
          icon={<IconUsers />}
          label="Total siswa"
          value={siswaList.length}
          badge={kelas.nama_kelas}
        />
        <StatCard
          icon={<IconLayers />}
          label="Mata pelajaran"
          value={mapelList.length}
        />
        <StatCard
          icon={<IconChart />}
          label="Rata-rata kelas"
          value={loading ? "-" : formatGrade(ringkasan.rataKelas)}
        />
        <StatCard
          icon={<IconAlert />}
          label="Nilai di bawah 70"
          value={loading ? "-" : ringkasan.dibawahKkm}
        />
      </div>

      {/* Bar periode */}
      <div className="flex flex-col gap-3 rounded-3xl bg-white px-4 py-3 shadow-[0_4px_14px_rgba(79,70,229,0.08)] sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <label
            htmlFor="periode-leger"
            className="text-[12px] font-semibold uppercase tracking-widest text-slate-400"
          >
            Periode
          </label>
          <Select
            id="periode-leger"
            value={ujianId}
            onChange={(e) => setUjianId(e.target.value)}
            disabled={loading}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-[15px] font-medium text-slate-800 transition focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-50 sm:min-w-[260px]"
          >
            {ujianList.map((u) => (
              <option key={u.id} value={u.id}>
                {u.title}
              </option>
            ))}
          </Select>
        </div>
        <p className="text-[12px] leading-relaxed text-slate-500 sm:max-w-sm sm:text-right">
          {periode?.tanggalRapor
            ? `Nilai dihitung sampai tanggal rapor: ${formatTanggal(periode.tanggalRapor)}`
            : "Tanggal rapor belum diatur — seluruh nilai yang ada ikut dihitung."}
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {/* Peringkat 5 besar */}
      {!loading && juaraList.length > 0 && (
        <JuaraSlider judul="Peringkat 5 besar">
          {juaraList.map((s) => (
            <JuaraCard
              key={s.id}
              rank={Number(rankMap[s.id])}
              nama={s.nama_siswa}
              rata={rataRataMap[s.id]}
              jumlah={jumlahMap[s.id]}
            />
          ))}
        </JuaraSlider>
      )}

      {/* Kartu judul tabel + aksi */}
      <div className="flex flex-col gap-3 rounded-3xl bg-white px-5 py-4 shadow-[0_4px_14px_rgba(79,70,229,0.08)] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold text-slate-800">
            Nilai akhir per siswa
          </h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">
            Rata-rata komponen formatif, sumatif, UTS, dan UAS yang tersedia.
            Nilai di bawah 70 ditandai merah.
          </p>
        </div>
        <button
          onClick={handleExportLeger}
          disabled={exporting || loading || mapelList.length === 0}
          className="inline-flex h-11 items-center justify-center gap-2 self-start whitespace-nowrap rounded-xl bg-indigo-600 px-5 text-[14px] font-semibold text-white shadow-[0_8px_18px_rgba(79,70,229,0.30)] transition hover:bg-indigo-700 active:bg-indigo-700 disabled:opacity-50 disabled:shadow-none sm:self-center"
        >
          <IconDownload />
          {exporting ? "Mengekspor…" : "Ekspor Excel"}
        </button>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 rounded-3xl bg-white py-12 text-sm text-slate-400 shadow-[0_4px_14px_rgba(79,70,229,0.08)]">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-transparent" />
          Memuat nilai periode terpilih…
        </div>
      )}

      {/* Tabel Leger */}
      {!loading && (
        <div className="overflow-hidden rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]">
          {mapelList.length === 0 ? (
            <div className="p-10 text-center text-sm font-medium text-slate-400">
              Belum ada mata pelajaran yang diampu untuk kelas ini.
            </div>
          ) : (
            <div className="max-h-[70vh] overflow-auto overscroll-contain">
              <table className="w-full border-separate border-spacing-0 text-[12px] sm:text-[13px]">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-30 w-10 min-w-[40px] border-b border-slate-200 bg-slate-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      No
                    </th>
                    <th className="sticky left-10 top-0 z-30 min-w-[150px] border-b border-r border-slate-200 bg-slate-100 px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600 sm:min-w-[200px]">
                      Nama
                    </th>
                    {mapelList.map((m) => (
                      <th
                        key={m.id}
                        className="sticky top-0 z-20 min-w-[92px] border-b border-slate-200 bg-slate-100 px-2 py-3 text-center align-bottom"
                      >
                        <div className="text-[11px] font-semibold uppercase leading-tight tracking-wide text-slate-700">
                          {m.nama_mapel || m.nama}
                        </div>
                        {m.guru_pengampu && (
                          <div className="mt-0.5 text-[10px] font-normal normal-case leading-tight text-slate-400">
                            {m.guru_pengampu}
                          </div>
                        )}
                      </th>
                    ))}
                    <th className="sticky top-0 z-20 min-w-[76px] border-b border-l border-indigo-200 bg-indigo-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-indigo-800">
                      Jumlah
                    </th>
                    <th className="sticky top-0 z-20 min-w-[76px] border-b border-indigo-200 bg-indigo-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-indigo-800">
                      Rata-rata
                    </th>
                    <th className="sticky top-0 z-20 min-w-[64px] border-b border-slate-200 bg-slate-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      Rank
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {siswaList.length === 0 && (
                    <tr>
                      <td
                        colSpan={mapelList.length + 5}
                        className="py-10 text-center text-[13px] text-slate-400"
                      >
                        Belum ada data siswa.
                      </td>
                    </tr>
                  )}
                  {siswaList.map((siswa, idx) => {
                    const rowBg = idx % 2 === 0 ? "bg-white" : "bg-slate-50";
                    const rata = rataRataMap[siswa.id];
                    const rank = rankMap[siswa.id];
                    const rankCls =
                      rank === 1
                        ? "bg-amber-100 text-amber-800 ring-amber-300"
                        : rank === 2
                          ? "bg-slate-200 text-slate-700 ring-slate-300"
                          : rank === 3
                            ? "bg-orange-100 text-orange-800 ring-orange-300"
                            : "bg-transparent text-slate-500 ring-transparent";
                    return (
                      <tr key={siswa.id} className="group">
                        <td
                          className={`sticky left-0 z-10 w-10 min-w-[40px] border-b border-slate-100 px-2 py-2 text-center text-slate-500 transition-colors group-hover:bg-indigo-50 ${rowBg}`}
                        >
                          {idx + 1}
                        </td>
                        <td
                          className={`sticky left-10 z-10 min-w-[150px] border-b border-r border-slate-100 px-3 py-2 font-medium text-slate-800 transition-colors group-hover:bg-indigo-50 sm:min-w-[200px] ${rowBg}`}
                        >
                          {siswa.nama_siswa}
                        </td>
                        {mapelList.map((m) => {
                          const v = nilaiAkhirMap[m.id]?.[siswa.id];
                          return (
                            <td
                              key={m.id}
                              className={`border-b border-slate-100 px-2 py-2 text-center transition-colors group-hover:bg-indigo-50 ${rowBg}`}
                            >
                              <span
                                className={`inline-flex min-w-[2.5rem] items-center justify-center rounded-md px-1.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums ${getGradeColor(v)}`}
                              >
                                {formatGrade(v)}
                              </span>
                            </td>
                          );
                        })}
                        <td className="border-b border-l border-indigo-100 bg-indigo-50/60 px-2 py-2 text-center font-mono font-semibold tabular-nums text-indigo-900 transition-colors group-hover:bg-indigo-100">
                          {formatGrade(jumlahMap[siswa.id])}
                        </td>
                        <td className="border-b border-indigo-100 bg-indigo-50/60 px-2 py-2 text-center font-mono font-bold tabular-nums text-indigo-900 transition-colors group-hover:bg-indigo-100">
                          {formatGrade(rata)}
                        </td>
                        <td
                          className={`border-b border-slate-100 px-2 py-2 text-center transition-colors group-hover:bg-indigo-50 ${rowBg}`}
                        >
                          <span
                            className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-[12px] font-bold tabular-nums ring-1 ${rankCls}`}
                          >
                            {rank ?? "-"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot>
                  {[
                    {
                      label: "Nilai Rata-Rata",
                      key: "rata",
                      tone: "text-indigo-800",
                    },
                    {
                      label: "Nilai Tertinggi",
                      key: "tertinggi",
                      tone: "text-emerald-700",
                    },
                    {
                      label: "Nilai Terendah",
                      key: "terendah",
                      tone: "text-rose-700",
                    },
                  ].map((row) => (
                    <tr key={row.key}>
                      <td
                        colSpan={2}
                        className="sticky left-0 z-10 border-r border-t border-slate-200 bg-slate-100 px-3 py-2 text-[12px] font-semibold text-slate-700"
                      >
                        {row.label}
                      </td>
                      {mapelList.map((m) => (
                        <td
                          key={m.id}
                          className={`border-t border-slate-200 bg-slate-100 px-2 py-2 text-center font-mono font-semibold tabular-nums ${row.tone}`}
                        >
                          {formatGrade(mapelStats[m.id]?.[row.key])}
                        </td>
                      ))}
                      <td
                        colSpan={3}
                        className="border-t border-slate-200 bg-slate-100"
                      />
                    </tr>
                  ))}
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
