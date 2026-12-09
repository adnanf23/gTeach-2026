"use client";

import { db } from "@/lib/db";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser, isAuthenticated } from "@/lib/pocketbase";

const ALLOWED_ROLES = ["admin", "ict"];

// ---------------------------------------------------------------------------
// Helper tanggal
// ---------------------------------------------------------------------------
const fmt = (d) => d.toISOString().slice(0, 19).replace("T", " ");
const pad = (n) => String(n).padStart(2, "0");
const toISODate = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const getKelasId = (a) =>
  Array.isArray(a.kelas_id) ? a.kelas_id[0] : a.kelas_id;

function todayRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { start: fmt(start), end: fmt(end) };
}

function monthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return { start: fmt(start), end: fmt(end) };
}

function getGreetingByTime() {
  const hours = new Date().getHours();
  if (hours >= 4 && hours < 11) return "Selamat Pagi";
  if (hours >= 11 && hours < 15) return "Selamat Siang";
  if (hours >= 15 && hours < 18) return "Selamat Sore";
  return "Selamat Malam";
}

// 7 hari terakhir
function last7Days() {
  const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    const key = toISODate(d);
    days.push({
      key,
      label: HARI[d.getDay()],
      dateLabel: `${d.getDate()}/${d.getMonth() + 1}`,
      start: `${key} 00:00:00`,
      end: `${toISODate(end)} 00:00:00`,
    });
  }
  return days;
}

// Tanggal 1 s/d akhir bulan berjalan
function monthBuckets() {
  const BULAN_SHORT = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const days = [];
  for (let i = 1; i <= lastDay; i++) {
    const d = new Date(year, month, i);
    const next = new Date(year, month, i + 1);
    const key = toISODate(d);
    days.push({
      key,
      label: String(i),
      dateLabel: BULAN_SHORT[month],
      start: `${key} 00:00:00`,
      end: `${toISODate(next)} 00:00:00`,
    });
  }
  return days;
}

function hariIndo() {
  const hari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const bulan = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];
  const now = new Date();
  return `${hari[now.getDay()]}, ${now.getDate()} ${
    bulan[now.getMonth()]
  } ${now.getFullYear()}`;
}

// ---------------------------------------------------------------------------
// Komponen UI kecil
// ---------------------------------------------------------------------------
function Card({ title, subtitle, action, children, className = "" }) {
  return (
    <section
      className={`rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)] ${className}`}
    >
      {title && (
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

function StatCard({ label, value, total, accent = "bg-slate-300", primary = false }) {
  return (
    <div
      className={`rounded-3xl p-5 sm:p-6 ${
        primary
          ? "bg-gradient-to-br from-indigo-600 to-indigo-500 text-white shadow-[0_10px_24px_rgba(79,70,229,0.28)]"
          : "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${primary ? "bg-white" : accent}`} />
        <p
          className={`text-xs font-medium ${primary ? "text-indigo-100" : "text-slate-500"}`}
        >
          {label}
        </p>
      </div>
      <p
        className={`mt-3 text-3xl font-bold tracking-tight ${primary ? "text-white" : "text-slate-900"}`}
      >
        {value}
        {total !== undefined && (
          <span
            className={`ml-1.5 text-sm font-medium ${primary ? "text-indigo-100" : "text-slate-400"}`}
          >
            / {total}
          </span>
        )}
      </p>
    </div>
  );
}

// Donut chart SVG: bagian berwarna = sudah, track = belum
function DonutChart({ done, total, color, size = 140, stroke = 16 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? done / total : 0;
  const dash = c * pct;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        {/* Track (belum) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#fecdd3"
          strokeWidth={stroke}
        />
        {/* Progress (sudah) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap={pct > 0 && pct < 1 ? "round" : "butt"}
          strokeDasharray={`${dash} ${c - dash}`}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-2xl font-bold leading-none text-slate-900">
          {Math.round(pct * 100)}%
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          {done} / {total}
        </p>
      </div>
    </div>
  );
}

function StatusDonut({ items, doneCount, color }) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-400">Belum ada data kelas.</p>;
  }

  const belum = items.filter((s) => !s.sudah);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <DonutChart done={doneCount} total={items.length} color={color} />

      <div className="min-w-0 flex-1 space-y-3">
        {/* Legend */}
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: color }}
            />
            Sudah <b className="text-slate-900">{doneCount}</b>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-200" />
            Belum <b className="text-slate-900">{belum.length}</b>
          </span>
        </div>

        {belum.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Semua kelas sudah selesai
          </div>
        ) : (
          <ul className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
            {belum.map((s) => (
              <li
                key={s.kelas.id}
                className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 ring-1 ring-rose-200"
              >
                {s.kelas.nama_kelas}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ClassHighlight({ title, data, tone }) {
  const styles = {
    good: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    bad: "bg-rose-50 text-rose-700 ring-rose-200",
  };
  return (
    <div className="p-5">
      <p className="text-xs font-medium text-slate-500">{title}</p>
      {data ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-lg font-bold text-slate-900">
              {data.kelas.nama_kelas}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {data.hadir}/{data.total} kehadiran tercatat
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1.5 text-base font-bold ring-1 ${styles[tone]}`}
          >
            {data.persen}%
          </span>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-400">
          Belum ada data absensi bulan ini.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chart produktivitas (toggle minggu / bulan)
// ---------------------------------------------------------------------------
function ViewToggle({ value, onChange }) {
  const options = [
    { id: "weekly", label: "Minggu Ini" },
    { id: "monthly", label: "Bulan Ini" },
  ];
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`rounded-md px-3 py-1 text-xs font-medium transition ${
            value === o.id
              ? "bg-indigo-500 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SummaryItem({ label, value, hint, valueClass = "text-slate-800" }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <p className="truncate text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold leading-tight ${valueClass}`}>
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
}

function TrendBarChart({ weeklyData, monthlyData, viewMode }) {
  const data = viewMode === "weekly" ? weeklyData : monthlyData;
  const isMonthly = viewMode === "monthly";

  if (!data || data.length === 0) {
    return <p className="text-sm text-slate-400">Belum ada data.</p>;
  }

  const withData = data.filter((d) => d.totalAbsensi > 0);
  const n = withData.length || 1;
  const avgKehadiran = withData.reduce((s, d) => s + d.kehadiranPersen, 0) / n;
  const withAgenda = data.filter((d) => d.totalKelas > 0);
  const nAgenda = withAgenda.length || 1;
  const avgAgenda =
    withAgenda.reduce((s, d) => s + d.agendaPersen, 0) / nAgenda;

  const barMinWidth = isMonthly ? 26 : 38;
  const barHeight = (pct) => `${Math.max(pct, pct > 0 ? 3 : 0)}%`;

  return (
    <div className="space-y-5">
      {/* Ringkasan */}
      <div className="grid grid-cols-2 divide-slate-100 overflow-hidden rounded-xl border border-slate-100 bg-slate-50/60 sm:grid-cols-4 sm:divide-x">
        <SummaryItem
          label="Kehadiran"
          value={`${avgKehadiran.toFixed(1)}%`}
          hint={isMonthly ? "bulan ini" : "7 hari terakhir"}
          valueClass="text-indigo-600"
        />
        <SummaryItem
          label="Agenda Terisi"
          value={`${avgAgenda.toFixed(1)}%`}
          hint="kelas / hari"
          valueClass="text-emerald-600"
        />
        <SummaryItem
          label="Hari Absensi"
          value={withData.length}
          hint="hari tercatat"
        />
        <SummaryItem
          label="Hari Agenda"
          value={data.filter((d) => d.kelasAgenda > 0).length}
          hint="hari tercatat"
        />
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />
          Rata-rata kehadiran siswa
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
          Kelas sudah isi agenda
        </span>
      </div>

      {/* Chart */}
      <div className="flex gap-2">
        {/* Sumbu Y */}
        <div className="flex h-40 flex-col justify-between text-right text-[10px] leading-none text-slate-400">
          <span>100%</span>
          <span>50%</span>
          <span>0%</span>
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div style={{ minWidth: `${data.length * barMinWidth}px` }}>
            <div className="relative h-40">
              {/* Garis bantu */}
              <div className="absolute inset-0 flex flex-col justify-between">
                <div className="border-t border-slate-100" />
                <div className="border-t border-dashed border-slate-100" />
                <div className="border-t border-slate-200" />
              </div>

              {/* Batang */}
              <div className="relative flex h-full items-end gap-1.5 sm:gap-3">
                {data.map((d) => (
                  <div
                    key={d.key}
                    className="flex h-full flex-1 items-end justify-center gap-0.5"
                  >
                    <div
                      className="w-1/2 max-w-[14px] rounded-t bg-indigo-500 transition-all"
                      style={{ height: barHeight(d.kehadiranPersen) }}
                      title={
                        d.totalAbsensi > 0
                          ? `Kehadiran ${d.label}: ${d.kehadiranPersen}% (${d.hadir}/${d.totalAbsensi})`
                          : `Kehadiran ${d.label}: belum ada data`
                      }
                    />
                    <div
                      className="w-1/2 max-w-[14px] rounded-t bg-emerald-400 transition-all"
                      style={{ height: barHeight(d.agendaPersen) }}
                      title={
                        d.totalKelas > 0
                          ? `Agenda ${d.label}: ${d.agendaPersen}% (${d.kelasAgenda}/${d.totalKelas} kelas)`
                          : `Agenda ${d.label}: belum ada data`
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Label sumbu X */}
            <div className="mt-2 flex gap-1.5 sm:gap-3">
              {data.map((d) => (
                <div key={d.key} className="flex-1 text-center leading-tight">
                  <p className="text-[10px] font-medium text-slate-500">
                    {d.label}
                  </p>
                  {!isMonthly && (
                    <p className="text-[9px] text-slate-400">{d.dateLabel}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CenteredMessage({ children, tone = "neutral" }) {
  const tones = {
    neutral: "",
    warning: "rounded-2xl border border-amber-200 bg-amber-50 p-6",
    error: "rounded-2xl border border-rose-200 bg-rose-50 p-6",
  };
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-slate-50 px-4">
      <div className={`max-w-md text-center ${tones[tone]}`}>{children}</div>
    </div>
  );
}

const Spinner = () => (
  <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
);

// ---------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------
export default function OverviewAdminPage() {
  const router = useRouter();

  const [authChecked, setAuthChecked] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [admin, setAdmin] = useState(null);
  const [totalSiswa, setTotalSiswa] = useState(0);
  const [totalKelas, setTotalKelas] = useState(0);

  const [statusAbsensiPerKelas, setStatusAbsensiPerKelas] = useState([]);
  const [statusAgendaPerKelas, setStatusAgendaPerKelas] = useState([]);
  const [rankingKehadiran, setRankingKehadiran] = useState([]);

  const [weeklyTrend, setWeeklyTrend] = useState([]);
  const [monthlyTrend, setMonthlyTrend] = useState([]);
  const [trendView, setTrendView] = useState("weekly");

  // Cek autentikasi & role
  useEffect(() => {
    const currentUser = getCurrentUser();

    if (!isAuthenticated() || !currentUser) {
      router.push("/login");
      return;
    }

    if (!ALLOWED_ROLES.includes(currentUser.role)) {
      setUnauthorized(true);
      setAuthChecked(true);
      setLoading(false);
      return;
    }

    setAdmin(currentUser);
    setAuthChecked(true);
  }, [router]);

  // Ambil data dashboard
  useEffect(() => {
    if (!authChecked || unauthorized || !admin) return;

    let isMounted = true;

    async function loadDashboard() {
      try {
        setLoading(true);
        setErrorMsg("");

        const { start: todayStart, end: todayEnd } = todayRange();
        const { start: monthStart, end: monthEnd } = monthRange();

        const weekly = last7Days();
        const monthly = monthBuckets();

        // Rentang gabungan (supaya 1x query saja)
        const rangeStart =
          weekly[0].start < monthly[0].start
            ? weekly[0].start
            : monthly[0].start;
        const rangeEnd =
          weekly[weekly.length - 1].end > monthly[monthly.length - 1].end
            ? weekly[weekly.length - 1].end
            : monthly[monthly.length - 1].end;

        // Semua query saling independen -> jalankan paralel
        const [
          semuaKelas,
          semuaSiswa,
          absensiHariIni,
          agendaHariIni,
          absensiBulanIni,
          absensiRange,
          agendaRange,
        ] = await Promise.all([
          db.getFullList("kelas"),
          db.getFullList("siswa", { fields: "id" }),
          db.getFullList("absensi", {
            filter: `tanggal>="${todayStart}" && tanggal<"${todayEnd}"`,
            fields: "id,kelas_id,status,tanggal",
          }),
          db.getFullList("agenda_mengajar", {
            filter: `date>="${todayStart}" && date<"${todayEnd}"`,
            fields: "id,kelas_id,date",
          }),
          db.getFullList("absensi", {
            filter: `tanggal>="${monthStart}" && tanggal<"${monthEnd}"`,
            fields: "id,kelas_id,status,tanggal",
          }),
          db.getFullList("absensi", {
            filter: `tanggal>="${rangeStart}" && tanggal<"${rangeEnd}"`,
            fields: "id,status,tanggal",
          }),
          db.getFullList("agenda_mengajar", {
            filter: `date>="${rangeStart}" && date<"${rangeEnd}"`,
            fields: "id,kelas_id,date",
          }),
        ]);

        if (isMounted) {
          setTotalKelas(semuaKelas.length);
          setTotalSiswa(semuaSiswa.length);
        }

        const buildStatus = (rows) => {
          const sudahSet = new Set(rows.map(getKelasId));
          return semuaKelas
            .map((k) => ({ kelas: k, sudah: sudahSet.has(k.id) }))
            .sort((a, b) => Number(a.sudah) - Number(b.sudah));
        };

        if (isMounted) {
          setStatusAbsensiPerKelas(buildStatus(absensiHariIni));
          setStatusAgendaPerKelas(buildStatus(agendaHariIni));
        }

        // Rekap kehadiran bulan ini
        const rekapPerKelas = {};
        semuaKelas.forEach((k) => {
          rekapPerKelas[k.id] = { kelas: k, hadir: 0, total: 0 };
        });
        absensiBulanIni.forEach((a) => {
          const kid = getKelasId(a);
          if (!rekapPerKelas[kid]) return;
          rekapPerKelas[kid].total += 1;
          if (a.status === "hadir") rekapPerKelas[kid].hadir += 1;
        });
        const rankingHitung = Object.values(rekapPerKelas)
          .map((r) => ({
            ...r,
            persen: r.total > 0 ? Math.round((r.hadir / r.total) * 100) : 0,
          }))
          .sort((a, b) => b.persen - a.persen);
        if (isMounted) setRankingKehadiran(rankingHitung);

        const totalKelasAktif = semuaKelas.length || 1;

        // Bucket absensi per tanggal: { hadir, total }
        const absensiByDate = {};
        absensiRange.forEach((a) => {
          const key = (a.tanggal || "").slice(0, 10);
          if (!key) return;
          if (!absensiByDate[key]) absensiByDate[key] = { hadir: 0, total: 0 };
          absensiByDate[key].total += 1;
          if (a.status === "hadir") absensiByDate[key].hadir += 1;
        });

        // Bucket agenda per tanggal: Set(kelas_id)
        const agendaByDate = {};
        agendaRange.forEach((a) => {
          const key = (a.date || "").slice(0, 10);
          const kid = getKelasId(a);
          if (!key || !kid) return;
          if (!agendaByDate[key]) agendaByDate[key] = new Set();
          agendaByDate[key].add(kid);
        });

        const buildTrend = (buckets) =>
          buckets.map((b) => {
            const abs = absensiByDate[b.key] || { hadir: 0, total: 0 };
            const agendaSet = agendaByDate[b.key] || new Set();
            return {
              key: b.key,
              label: b.label,
              dateLabel: b.dateLabel,
              hadir: abs.hadir,
              totalAbsensi: abs.total,
              kehadiranPersen:
                abs.total > 0 ? Math.round((abs.hadir / abs.total) * 100) : 0,
              kelasAgenda: agendaSet.size,
              totalKelas: totalKelasAktif,
              agendaPersen: Math.round(
                (agendaSet.size / totalKelasAktif) * 100,
              ),
            };
          });

        if (isMounted) {
          setWeeklyTrend(buildTrend(weekly));
          setMonthlyTrend(buildTrend(monthly));
          setLoading(false);
        }
      } catch (err) {
        console.error(err);
        if (isMounted) {
          setErrorMsg(
            "Terjadi kesalahan saat memuat data dashboard. Coba muat ulang halaman.",
          );
          setLoading(false);
        }
      }
    }

    loadDashboard();
    return () => {
      isMounted = false;
    };
  }, [authChecked, unauthorized, admin]);

  const jumlahSudahAbsensi = statusAbsensiPerKelas.filter(
    (s) => s.sudah,
  ).length;
  const jumlahSudahAgenda = statusAgendaPerKelas.filter((s) => s.sudah).length;

  const rankingValid = rankingKehadiran.filter((r) => r.total > 0);
  const kelasTerbaik = rankingValid[0] || null;
  const kelasTerendah = rankingValid[rankingValid.length - 1] || null;

  // ---------------------------------------------------------------------
  if (!authChecked) {
    return (
      <CenteredMessage>
        <Spinner />
      </CenteredMessage>
    );
  }

  if (unauthorized) {
    return (
      <CenteredMessage tone="warning">
        <p className="text-sm font-medium text-amber-700">
          Anda tidak memiliki akses ke halaman ini.
        </p>
      </CenteredMessage>
    );
  }

  if (loading) {
    return (
      <CenteredMessage>
        <div className="flex flex-col items-center gap-3">
          <Spinner />
          <p className="text-sm text-slate-500">Memuat data sekolah...</p>
        </div>
      </CenteredMessage>
    );
  }

  if (errorMsg) {
    return (
      <CenteredMessage tone="error">
        <p className="text-sm font-medium text-rose-700">{errorMsg}</p>
      </CenteredMessage>
    );
  }

  // ---------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Header */}
        <header>
          <p className="text-sm font-medium text-indigo-500">{hariIndo()}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {getGreetingByTime()}, {admin?.nama_lengkap || "Guru"} 👋
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ringkasan aktivitas sekolah hari ini
          </p>
        </header>

        {/* Ringkasan angka */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            primary
            label="Total Siswa"
            value={totalSiswa}
            accent="bg-indigo-500"
          />
          <StatCard
            label="Total Kelas"
            value={totalKelas}
            accent="bg-slate-400"
          />
          <StatCard
            label="Sudah Absensi"
            value={jumlahSudahAbsensi}
            total={totalKelas}
            accent="bg-indigo-500"
          />
          <StatCard
            label="Sudah Isi Agenda"
            value={jumlahSudahAgenda}
            total={totalKelas}
            accent="bg-emerald-400"
          />
        </div>

        {/* Statistik Produktivitas */}
        <Card
          title="Statistik Produktivitas"
          subtitle="Rata-rata kehadiran siswa dibandingkan kelas yang sudah mengisi agenda"
          action={<ViewToggle value={trendView} onChange={setTrendView} />}
        >
          {weeklyTrend.length === 0 ? (
            <p className="text-sm text-slate-400">Belum ada data.</p>
          ) : (
            <TrendBarChart
              weeklyData={weeklyTrend}
              monthlyData={monthlyTrend}
              viewMode={trendView}
            />
          )}
        </Card>

        {/* Status per kelas (donut) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card
            title="Status Absensi Hari Ini"
            subtitle="Kelas yang sudah dan belum mengisi absensi"
          >
            <StatusDonut
              items={statusAbsensiPerKelas}
              doneCount={jumlahSudahAbsensi}
              color="#6366f1"
            />
          </Card>

          <Card
            title="Status Agenda Mengajar Hari Ini"
            subtitle="Kelas yang sudah dan belum mengisi agenda"
          >
            <StatusDonut
              items={statusAgendaPerKelas}
              doneCount={jumlahSudahAgenda}
              color="#34d399"
            />
          </Card>
        </div>

        {/* Kelas terbaik & terendah */}
        <Card
          title="Kehadiran Antar Kelas"
          subtitle="Persentase hadir bulan ini"
          className="[&>div]:p-0"
        >
          <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <ClassHighlight
              title="Kehadiran terbaik"
              data={kelasTerbaik}
              tone="good"
            />
            <ClassHighlight
              title="Kehadiran terendah"
              data={kelasTerendah}
              tone="bad"
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
