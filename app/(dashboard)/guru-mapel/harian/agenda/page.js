"use client";

import { db } from "@/lib/db";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated, getCurrentUser } from "@/lib/pocketbase";
import { createSystemLog } from "@/lib/logger";
import {
  getPlotingGuru,
  getKelasOptions,
  getAgendaBulan,
  getAgendaDetail,
  getAgendaById,
  checkAgendaConflict,
} from "@/actions/guru-mapel-harian-agenda.action";
import { getTahunAjaranList } from "@/actions/tahun-ajaran.action";
import Select from "@/components/atoms/select/component";

// =========================================================
// Helper tanggal
// =========================================================
function pad(n) {
  return String(n).padStart(2, "0");
}

function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isSameDate(a, b) {
  return a && b && toISODate(a) === toISODate(b);
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function formatLong(d) {
  const date = new Date(d);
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
  return `${hari[date.getDay()]}, ${date.getDate()} ${bulan[date.getMonth()]} ${date.getFullYear()}`;
}

const HARI_PENDEK = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const BULAN = [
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

// Konstanta Metode Pembelajaran
const METODE_PEMBELAJARAN = {
  praktikum: "Praktikum",
  diskusi: "Diskusi",
  presentasi: "Presentasi",
  "student centered": "Student Centered",
  "teacher centered": "Teacher Centered",
  assesmen: "Asesmen",
  refleksi: "Refleksi",
  ceramah: "Ceramah",
};

// Daftar jam pelajaran sesuai dengan skema database
const JAM_PELAJARAN = [
  { value: "1 dan 2", label: "Jam ke-1 & 2" },
  { value: "3 dan 4", label: "Jam ke-3 & 4" },
  { value: "5 dan 6", label: "Jam ke-5 & 6" },
  { value: "7 dan 8", label: "Jam ke-7 & 8" },
  { value: "9 dan 10", label: "Jam ke-9 & 10" },
  { value: "11 dan 12", label: "Jam ke-11 & 12" },
];

// Urutan jam untuk sorting
const JAM_ORDER = [
  "1 dan 2",
  "3 dan 4",
  "5 dan 6",
  "7 dan 8",
  "9 dan 10",
  "11 dan 12",
];

// =========================================================
// Toast Notifikasi
// =========================================================
function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  const isSuccess = toast.type === "success";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div
        role="alert"
        className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 shadow-lg animate-[toast-in_0.2s_ease-out] ${
          isSuccess
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : "border-rose-200 bg-rose-50 text-rose-800"
        }`}
      >
        <span
          className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
            isSuccess ? "bg-emerald-500" : "bg-rose-500"
          }`}
        >
          {isSuccess ? "✓" : "!"}
        </span>
        <p className="flex-1 text-sm font-medium">{toast.text}</p>
        <button
          onClick={onClose}
          className="text-lg leading-none text-current opacity-50 hover:opacity-100"
          aria-label="Tutup notifikasi"
        >
          ×
        </button>
      </div>
    </div>
  );
}

// =========================================================
// Custom Dropdown: Pindah Kelas Cepat
// =========================================================
function KelasDropdown({ kelasList, selectedKelas, onSelect }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  // Tutup saat klik di luar
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setSearch("");
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  // Fokuskan input pencarian saat dropdown dibuka
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [open]);

  const sorted = useMemo(
    () =>
      kelasList
        .slice()
        .sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas)),
    [kelasList],
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return sorted;
    const q = search.toLowerCase();
    return sorted.filter((k) => k.nama_kelas.toLowerCase().includes(q));
  }, [sorted, search]);

  const handleChoose = (k) => {
    onSelect(k.id);
    setOpen(false);
    setSearch("");
  };

  return (
    <div ref={wrapRef} className="relative">
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`group flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
          open
            ? "border-indigo-400 bg-indigo-100 text-indigo-800 ring-1 ring-indigo-400"
            : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
        }`}
        title="Pindah kelas cepat"
      >
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19 21v-2a4 4 0 00-4-4H9a4 4 0 00-4 4v2"
          />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span className="max-w-[100px] truncate sm:max-w-[140px]">
          {selectedKelas?.nama_kelas || "Pilih Kelas"}
        </span>
        <svg
          className={`h-3 w-3 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={3}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Popover */}
      {open && (
        <div className="absolute left-0 z-40 mt-2 w-64 origin-top-left overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl animate-[dropdown-in_0.15s_ease-out]">
          {/* Search bar */}
          {sorted.length > 5 && (
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <svg
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                  />
                </svg>
                <input
                  ref={inputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kelas..."
                  className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2 text-xs outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-1 focus:ring-indigo-400"
                />
              </div>
            </div>
          )}

          {/* List kelas */}
          <div className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">
                Tidak ada kelas yang cocok
              </p>
            ) : (
              filtered.map((k) => {
                const isActive = selectedKelas?.id === k.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => handleChoose(k)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition ${
                      isActive
                        ? "bg-indigo-50 font-semibold text-indigo-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate">{k.nama_kelas}</span>
                      {typeof k.siswaCount === "number" && (
                        <span
                          className={`text-[10px] ${
                            isActive ? "text-indigo-500" : "text-slate-400"
                          }`}
                        >
                          {k.siswaCount} siswa · Tingkat {k.tingkat || "—"}
                        </span>
                      )}
                    </div>
                    {isActive && (
                      <svg
                        className="h-4 w-4 flex-shrink-0 text-indigo-600"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={3}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================
// Modal Form Agenda (Lengkap sesuai database)
// =========================================================
function AgendaModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  defaultDate,
  mapelNama,
  kelasNama,
}) {
  const [loading, setLoading] = useState(false);

  const [deskripsi, setDeskripsi] = useState("");
  const [topik, setTopik] = useState("");
  const [jamMapel, setJamMapel] = useState("");
  const [metode, setMetode] = useState("");
  const [siswaTidakHadir, setSiswaTidakHadir] = useState("");
  const [date, setDate] = useState(defaultDate || toISODate(new Date()));

  useEffect(() => {
    if (!isOpen) return;

    if (initialData) {
      setDeskripsi(initialData.deskripsi || "");
      setTopik(initialData.topik || "");
      setJamMapel(initialData.jam_mapel || "");
      setMetode(initialData.metode || "");
      setSiswaTidakHadir(initialData.siswa_tidak_hadir || "");
      setDate(initialData.date || defaultDate || toISODate(new Date()));
    } else {
      setDeskripsi("");
      setTopik("");
      setJamMapel("");
      setMetode("");
      setSiswaTidakHadir("");
      setDate(defaultDate || toISODate(new Date()));
    }
  }, [initialData, isOpen, defaultDate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!deskripsi.trim() || !jamMapel) {
      return;
    }

    setLoading(true);
    try {
      const data = {
        deskripsi: deskripsi.trim(),
        topik: topik.trim(),
        jam_mapel: jamMapel,
        metode: metode || null,
        siswa_tidak_hadir: siswaTidakHadir.trim(),
        date: date,
      };

      if (initialData) data.id = initialData.id;

      await onSubmit(data);
      onClose();
    } catch (err) {
      console.error("Error submitting agenda:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:px-4">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 className="min-w-0 truncate text-base font-bold text-slate-800 sm:text-lg">
            {initialData ? "Edit Agenda Mengajar" : "Tambah Agenda Mengajar"}
          </h2>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            ×
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
        >
          <div className="flex-1 space-y-4 px-4 py-4 sm:px-6 sm:py-5">
          <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-800">{mapelNama}</span>
              <span className="text-slate-300">·</span>
              <span>{kelasNama}</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="topik"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Topik Pembelajaran
            </label>
            <input
              id="topik"
              type="text"
              value={topik}
              onChange={(e) => setTopik(e.target.value)}
              placeholder="Masukkan topik pembelajaran..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="deskripsi"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Deskripsi Kegiatan <span className="text-red-500">*</span>
            </label>
            <textarea
              id="deskripsi"
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder="Masukkan deskripsi kegiatan pembelajaran..."
              rows={3}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              required
            />
          </div>

          <div>
            <label
              htmlFor="jam_mapel"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Jam Pelajaran <span className="text-red-500">*</span>
            </label>
            <Select
              id="jam_mapel"
              value={jamMapel}
              onChange={(e) => setJamMapel(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              required
            >
              <option value="" disabled>
                Pilih Jam Pelajaran
              </option>
              {JAM_PELAJARAN.map((jam) => (
                <option key={jam.value} value={jam.value}>
                  {jam.label}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-[10px] text-slate-400">
              Pilih sesi jam pelajaran (1-2, 3-4, 5-6, atau 7-8)
            </p>
          </div>

          <div>
            <label
              htmlFor="metode"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Metode Pembelajaran
            </label>
            <Select
              id="metode"
              value={metode}
              onChange={(e) => setMetode(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Pilih Metode</option>
              {Object.entries(METODE_PEMBELAJARAN)
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
            </Select>
          </div>

          <div>
            <label
              htmlFor="siswa_tidak_hadir"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Siswa Tidak Hadir
            </label>
            <input
              id="siswa_tidak_hadir"
              type="text"
              value={siswaTidakHadir}
              onChange={(e) => setSiswaTidakHadir(e.target.value)}
              placeholder="Nama siswa yang tidak hadir (pisahkan dengan koma)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Tanggal <span className="text-red-500">*</span>
            </label>
            <input
              id="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              required
            />
          </div>

          </div>

          <div className="flex flex-shrink-0 gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 sm:flex-none sm:px-5"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50 sm:flex-none sm:px-6"
            >
              {loading ? "Menyimpan..." : initialData ? "Update" : "Simpan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =========================================================
// Step 1: Pilih Mapel
// =========================================================
function PilihMapelStep({ mapelOptions, onPilih }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-2xl font-bold text-slate-900">
        Pilih Mata Pelajaran
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        Pilih mata pelajaran untuk mengelola agenda mengajar Anda.
      </p>

      {mapelOptions.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
          <p className="text-sm text-slate-400">
            Anda belum diploting mengajar mata pelajaran apa pun. Hubungi
            admin/ICT.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {mapelOptions
            .sort((a, b) => a.nama_mapel.localeCompare(b.nama_mapel))
            .map((m) => (
              <button
                key={m.id}
                onClick={() => onPilih(m)}
                className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-300 hover:border-indigo-600 hover:shadow-lg hover:shadow-indigo-200 hover:bg-indigo-600 active:scale-[0.98]"
              >
                <div className="absolute top-3 right-12 text-[10px] font-medium text-slate-400 group-hover:text-indigo-200 transition-colors duration-300">
                  {m.kode_mapel || "MPL"}
                </div>

                <h3 className="text-base font-semibold text-slate-900 group-hover:text-white transition-colors duration-300">
                  {m.nama_mapel}
                </h3>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 group-hover:text-indigo-100 transition-colors duration-300">
                  <span className="flex items-center gap-1">
                    <svg
                      className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-200 transition-colors duration-300"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 21v-2a4 4 0 00-4-4H9a4 4 0 00-4 4v2"
                      />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    {m.jumlahKelas || 0} kelas
                  </span>
                </div>

                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 group-hover:text-white group-hover:translate-x-1.5 transition-all duration-300">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </div>

                <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/15 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 pointer-events-none" />
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

// =========================================================
// Step 2: Pilih Kelas
// =========================================================
function PilihKelasStep({ mapel, kelasOptions, loading, onPilih, onBack }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6">
        <button
          onClick={onBack}
          className="mb-2 flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-700 transition-colors"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M10 19l-7-7m0 0l7-7m-7 7h18"
            />
          </svg>
          Ganti mata pelajaran
        </button>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pilih Kelas</h1>
          <p className="mt-1 text-sm text-slate-500">
            Pilih kelas untuk mengelola agenda mengajar mata pelajaran{" "}
            <span className="font-medium text-slate-700">
              {mapel.nama_mapel}
            </span>
            .
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl bg-slate-100"
            />
          ))}
        </div>
      ) : kelasOptions.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
          <p className="text-sm text-slate-400">
            Belum ada kelas yang diploting untuk mapel ini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {kelasOptions
            .sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas))
            .map((k) => (
              <button
                key={k.id}
                onClick={() => onPilih(k)}
                className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-300 hover:border-indigo-600 hover:shadow-lg hover:shadow-indigo-200 hover:bg-indigo-600 active:scale-[0.98]"
              >
                <div className="absolute top-3 right-12 text-[10px] font-medium text-slate-400 group-hover:text-indigo-200 transition-colors duration-300">
                  {k.tingkat || "—"}
                </div>

                <h3 className="text-base font-semibold text-slate-900 group-hover:text-white transition-colors duration-300">
                  {k.nama_kelas}
                </h3>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 group-hover:text-indigo-100 transition-colors duration-300">
                  <span className="flex items-center gap-1">
                    <svg
                      className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-200 transition-colors duration-300"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 21v-2a4 4 0 00-4-4H9a4 4 0 00-4 4v2"
                      />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    Tingkat {k.tingkat || "—"}
                  </span>
                  <span className="flex items-center gap-1">
                    <svg
                      className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-200 transition-colors duration-300"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                    {k.siswaCount || 0} siswa
                  </span>
                </div>

                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 group-hover:text-white group-hover:translate-x-1.5 transition-all duration-300">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </div>

                <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/15 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 pointer-events-none" />
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

// =========================================================
// Main Page
// =========================================================
export default function AgendaMengajarGuruMapelPage() {
  const router = useRouter();
  const today = useMemo(() => startOfDay(new Date()), []);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState(null);

  const [plotingList, setPlotingList] = useState([]);
  const [loadingPloting, setLoadingPloting] = useState(true);

  // Filter semester (tahun ajaran)
  const [semesterList, setSemesterList] = useState([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState("");

  const [step, setStep] = useState("mapel");
  const [selectedMapel, setSelectedMapel] = useState(null);
  const [selectedKelas, setSelectedKelas] = useState(null);

  const [viewDate, setViewDate] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [monthAgenda, setMonthAgenda] = useState({});
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [message, setMessage] = useState(null);

  const [selectedDate, setSelectedDate] = useState(null);
  const [detailItems, setDetailItems] = useState([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [modalDefaultDate, setModalDefaultDate] = useState(null);

  // Auth
  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }
    setUser(getCurrentUser());
    setCheckingAuth(false);
  }, [router]);

  // Fetch ploting
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchPloting() {
      setLoadingPloting(true);
      try {
        const res = await getPlotingGuru({ guruId: user.id });
        if (res.error) throw new Error(res.error);
        if (!cancelled) setPlotingList(res.plotingList);
      } catch (e) {
        if (!cancelled) {
          setMessage({
            type: "error",
            text: "Gagal memuat data ploting mengajar.",
          });
        }
      } finally {
        if (!cancelled) setLoadingPloting(false);
      }
    }

    fetchPloting();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Fetch daftar semester (tahun ajaran) + pilih yang aktif sebagai default
  useEffect(() => {
    let cancelled = false;

    async function fetchSemester() {
      try {
        const res = await getTahunAjaranList();
        if (res.error) throw new Error(res.error);
        if (cancelled) return;
        setSemesterList(res.list || []);
        setSelectedSemesterId(res.defaultId || "");
      } catch (e) {
        if (!cancelled) {
          setMessage({ type: "error", text: "Gagal memuat data semester." });
        }
      }
    }

    fetchSemester();
    return () => {
      cancelled = true;
    };
  }, []);

  // Rentang tanggal semester terpilih (agenda tidak punya tahun_ajaran_id,
  // jadi filter dilakukan lewat field `date`)
  const selectedSemester = useMemo(
    () => semesterList.find((t) => t.id === selectedSemesterId) || null,
    [semesterList, selectedSemesterId],
  );

  const semesterBounds = useMemo(() => {
    if (!selectedSemester?.Mulai || !selectedSemester?.Akhir) return null;
    return {
      semesterMulai: `${toISODate(new Date(selectedSemester.Mulai))} 00:00:00`,
      semesterAkhir: `${toISODate(new Date(selectedSemester.Akhir))} 23:59:59`,
    };
  }, [selectedSemester]);

  // Mapel unik
  const mapelOptions = useMemo(() => {
    const map = new Map();
    for (const r of plotingList) {
      const m = r.expand?.mapel_id;
      if (m && !map.has(m.id)) {
        map.set(m.id, { ...m, kelasIds: [] });
      }
      if (m) {
        const entry = map.get(m.id);
        const kelasArr = r.expand?.kelas_id || [];
        for (const k of kelasArr) {
          if (!entry.kelasIds.includes(k.id)) entry.kelasIds.push(k.id);
        }
      }
    }
    return Array.from(map.values()).map((m) => ({
      ...m,
      jumlahKelas: m.kelasIds.length,
      kelasIds: undefined,
    }));
  }, [plotingList]);

  // Kelas + jumlah siswa
  const [kelasOptionsWithCount, setKelasOptionsWithCount] = useState([]);
  const [loadingKelasOptions, setLoadingKelasOptions] = useState(false);

  useEffect(() => {
    if (!selectedMapel) {
      setKelasOptionsWithCount([]);
      return;
    }
    let cancelled = false;

    async function fetchKelasWithCount() {
      setLoadingKelasOptions(true);
      try {
        const res = await getKelasOptions({
          plotingList,
          mapelId: selectedMapel.id,
        });
        if (res.error) throw new Error(res.error);
        if (!cancelled) setKelasOptionsWithCount(res.kelasOptions);
      } catch (e) {
        console.error("Error fetching kelas with count:", e);
        if (!cancelled) {
          setMessage({ type: "error", text: "Gagal memuat data kelas." });
        }
      } finally {
        if (!cancelled) setLoadingKelasOptions(false);
      }
    }

    fetchKelasWithCount();
    return () => {
      cancelled = true;
    };
  }, [selectedMapel, plotingList]);

  // Load month
  const loadMonth = useCallback(async () => {
    if (!selectedKelas || !selectedMapel) return;

    setLoadingCalendar(true);
    try {
      const res = await getAgendaBulan({
        kelasId: selectedKelas.id,
        mapelId: selectedMapel.id,
        year: viewDate.getFullYear(),
        month: viewDate.getMonth(),
        semesterMulai: semesterBounds?.semesterMulai,
        semesterAkhir: semesterBounds?.semesterAkhir,
      });
      if (res.error) throw new Error(res.error);
      setMonthAgenda(res.monthAgenda);
    } catch (e) {
      console.error("Error loading month agenda:", e);
      setMessage({
        type: "error",
        text: "Gagal memuat data agenda bulan ini.",
      });
    } finally {
      setLoadingCalendar(false);
    }
  }, [selectedKelas, selectedMapel, viewDate, semesterBounds]);

  useEffect(() => {
    if (step === "kalender") loadMonth();
  }, [loadMonth, step]);

  function daySummary(date) {
    const key = toISODate(date);
    const items = monthAgenda[key] || [];
    return items.length > 0 ? { total: items.length } : null;
  }

  async function openDetail(date) {
    setSelectedDate(date);
    setMessage(null);
    const key = toISODate(date);
    const items = monthAgenda[key] || [];

    const res = await getAgendaDetail({ items });
    setDetailItems(res.items);
  }

  const handleCreate = async (data) => {
    try {
      const conflict = await checkAgendaConflict({
        kelasId: selectedKelas.id,
        mapelId: selectedMapel.id,
        date: data.date,
        jamMapel: data.jam_mapel,
      });
      if (conflict.error) throw new Error(conflict.error);

      if (conflict.conflict === "mapel") {
        setMessage({
          type: "error",
          text: `Mata pelajaran ini sudah memiliki agenda pada ${data.jam_mapel} tanggal ${formatLong(data.date)}.`,
        });
        return;
      }

      if (conflict.conflict === "jam") {
        setMessage({
          type: "error",
          text: `Jam ${data.jam_mapel} sudah digunakan oleh mata pelajaran lain pada tanggal ${formatLong(data.date)}.`,
        });
        return;
      }

      const created = await db.create("agenda_mengajar", {
          deskripsi: data.deskripsi,
          topik: data.topik,
          jam_mapel: data.jam_mapel,
          metode: data.metode,
          siswa_tidak_hadir: data.siswa_tidak_hadir,
          date: data.date,
          kelas_id: selectedKelas.id,
          mapel_id: selectedMapel.id,
        },
        { requestKey: null },);
      await createSystemLog({
        type: "succes",
        msg: `User '${user.nama_lengkap} (${user.role})' berhasil membuat agenda.`,
        endpoint: `/walikelas/agenda`,
        statusCode: 200,
        payload: {
          deskripsi: data.deskripsi,
          topik: data.topik,
          jam_mapel: data.jam_mapel,
          metode: data.metode,
          siswa_tidak_hadir: data.siswa_tidak_hadir,
          date: data.date,
          kelas_id: selectedKelas.id,
          mapel_id: selectedMapel.id,
        },
      });

      setMessage({ type: "success", text: "Agenda berhasil ditambahkan!" });
      await loadMonth();

      if (selectedDate && isSameDate(selectedDate, new Date(data.date))) {
        const detail = await getAgendaById({ id: created.id });
        if (detail.error) throw new Error(detail.error);
        setDetailItems((prev) =>
          [...prev, detail.item].sort((a, b) => {
            const indexA = JAM_ORDER.indexOf(a.jam_mapel);
            const indexB = JAM_ORDER.indexOf(b.jam_mapel);
            return (
              (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB)
            );
          }),
        );
      }
    } catch (err) {
      console.error("Error creating agenda:", err);
      setMessage({ type: "error", text: "Gagal menambahkan agenda." });
      await createSystemLog({
        type: "warning",
        msg: `User '${user?.nama_lengkap || "User"} ( ${user?.role} )' gagal update/membuat agenda.`,
        endpoint: "/walikelas/agenda",
        statusCode: err.status || 401,
        payload: {
          deskripsi: data.deskripsi,
          topik: data.topik,
          jam_mapel: data.jam_mapel,
          metode: data.metode,
          siswa_tidak_hadir: data.siswa_tidak_hadir,
          date: data.date,
          kelas_id: selectedKelas.id,
          mapel_id: selectedMapel.id,
        },
      });
      throw err;
    }
  };

  const handleUpdate = async (data) => {
    if (!editingItem) return;
    try {
      const conflict = await checkAgendaConflict({
        kelasId: selectedKelas.id,
        mapelId: selectedMapel.id,
        date: data.date,
        jamMapel: data.jam_mapel,
        excludeId: editingItem.id,
      });
      if (conflict.error) throw new Error(conflict.error);

      if (conflict.conflict === "mapel") {
        setMessage({
          type: "error",
          text: `Mata pelajaran ini sudah memiliki agenda pada ${data.jam_mapel} tanggal ${formatLong(data.date)}.`,
        });
        return;
      }

      if (conflict.conflict === "jam") {
        setMessage({
          type: "error",
          text: `Jam ${data.jam_mapel} sudah digunakan oleh mata pelajaran lain pada tanggal ${formatLong(data.date)}.`,
        });
        return;
      }

      const updated = await db.update("agenda_mengajar", editingItem.id,
        {
          deskripsi: data.deskripsi,
          topik: data.topik,
          jam_mapel: data.jam_mapel,
          metode: data.metode,
          siswa_tidak_hadir: data.siswa_tidak_hadir,
          date: data.date,
        },
        { requestKey: null },);
      await createSystemLog({
        type: "succes",
        msg: `User '${user?.nama_lengkap || "User"} ( ${user?.role} )' berhasil update agenda.`,
        endpoint: "/walikelas/agenda",
        statusCode: 200,
        payload: {
          deskripsi: data.deskripsi,
          mapel_id: data.mapel_id,
          kelas_id: data.kelas_id || editingItem.kelas_id,
          date: data.date || editingItem.date,
          topik: data.topik,
          jam_mapel: data.jam_mapel,
          metode: data.metode,
          siswa_tidak_hadir: data.siswa_tidak_hadir,
        },
      });

      setMessage({ type: "success", text: "Agenda berhasil diperbarui!" });
      await loadMonth();

      const fullItem = await getAgendaById({ id: updated.id });
      if (fullItem.error) throw new Error(fullItem.error);
      setDetailItems((prev) =>
        prev
          .map((it) => (it.id === fullItem.item.id ? fullItem.item : it))
          .sort((a, b) => {
            const indexA = JAM_ORDER.indexOf(a.jam_mapel);
            const indexB = JAM_ORDER.indexOf(b.jam_mapel);
            return (
              (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB)
            );
          }),
      );
    } catch (err) {
      console.error("Error updating agenda:", err);
      setMessage({ type: "error", text: "Gagal memperbarui agenda." });
      throw err;
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Yakin ingin menghapus agenda ini?")) return;

    try {
      await db.remove("agenda_mengajar", id, { requestKey: null });
      setMessage({ type: "success", text: "Agenda berhasil dihapus!" });
      await loadMonth();
      setDetailItems((prev) => prev.filter((it) => it.id !== id));
    } catch (err) {
      console.error("Error deleting agenda:", err);
      setMessage({ type: "error", text: "Gagal menghapus agenda." });
    }
  };

  function goToMonth(offset) {
    setViewDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + offset, 1),
    );
  }

  function goToToday() {
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
    openDetail(today);
  }

  function openAddModal(date) {
    setEditingItem(null);
    setModalDefaultDate(date ? toISODate(date) : toISODate(new Date()));
    setIsModalOpen(true);
  }

  function pilihMapel(m) {
    setSelectedMapel(m);
    setSelectedKelas(null);
    setStep("kelas");
  }

  function pilihKelas(k) {
    setSelectedKelas(k);
    setSelectedDate(null);
    setDetailItems([]);
    setMonthAgenda({});
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setStep("kalender");
  }

  // Pindah kelas cepat dari dalam kalender
  function switchKelas(newKelasId) {
    if (!newKelasId || newKelasId === selectedKelas?.id) return;
    const k = kelasOptionsWithCount.find((x) => x.id === newKelasId);
    if (!k) return;

    setSelectedKelas(k);
    setSelectedDate(null);
    setDetailItems([]);
    setMonthAgenda({});
    // viewDate tidak direset agar tetap di bulan yang sama
  }

  function backKeMapel() {
    setStep("mapel");
    setSelectedMapel(null);
    setSelectedKelas(null);
  }

  function backKeKelas() {
    setStep("kelas");
    setSelectedKelas(null);
    setSelectedDate(null);
    setDetailItems([]);
  }

  const cells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leading = (firstOfMonth.getDay() + 6) % 7;

    const arr = [];
    for (let i = 0; i < leading; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(year, month, d));
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [viewDate]);

  if (checkingAuth || loadingPloting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-slate-500">Memuat...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <style>{`
        @keyframes toast-in {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes dropdown-in {
          from { opacity: 0; transform: translateY(-4px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
      <Toast toast={message} onClose={() => setMessage(null)} />

      {step === "mapel" && (
        <PilihMapelStep mapelOptions={mapelOptions} onPilih={pilihMapel} />
      )}

      {step === "kelas" && selectedMapel && (
        <PilihKelasStep
          mapel={selectedMapel}
          kelasOptions={kelasOptionsWithCount}
          loading={loadingKelasOptions}
          onPilih={pilihKelas}
          onBack={backKeMapel}
        />
      )}

      {step === "kalender" && selectedMapel && selectedKelas && (
        <div className="mx-auto max-w-5xl px-4 py-6">
          {/* Breadcrumb */}
          <div className="mb-4 flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <button
              onClick={backKeMapel}
              className="hover:text-indigo-600 hover:underline"
            >
              {selectedMapel.nama_mapel}
            </button>
            <span>/</span>
            <button
              onClick={backKeKelas}
              className="hover:text-indigo-600 hover:underline"
            >
              {selectedKelas.nama_kelas}
            </button>
          </div>

          {/* Kartu kalender */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold text-slate-900 sm:text-sm md:text-base">
                  {BULAN[viewDate.getMonth()]} {viewDate.getFullYear()}
                </span>
                <button
                  onClick={goToToday}
                  className="flex-shrink-0 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                >
                  Hari ini
                </button>

                {/* === Custom dropdown pindah kelas === */}
                <KelasDropdown
                  kelasList={kelasOptionsWithCount}
                  selectedKelas={selectedKelas}
                  onSelect={switchKelas}
                />

                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {selectedMapel.nama_mapel}
                </span>

                {/* === Filter semester === */}
                {semesterList.length > 0 && (
                  <Select
                    aria-label="Semester"
                    value={selectedSemesterId || ""}
                    onChange={(e) => setSelectedSemesterId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  >
                    {semesterList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tahun} · Semester {t.semester}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
              <button
                onClick={() => openAddModal(selectedDate || today)}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                + Tambah
              </button>
            </div>

            {/* Navigasi bulan */}
            <div className="mb-4 flex flex-wrap items-center justify-center gap-2 sm:justify-between">
              <button
                onClick={() => goToMonth(-1)}
                className="order-2 flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50 sm:order-none sm:flex-none sm:px-3 sm:text-sm"
              >
                <span aria-hidden>←</span>{" "}
                <span className="hidden sm:inline">Sebelumnya</span>
              </button>
              <button
                onClick={() => goToMonth(1)}
                className="order-3 flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50 sm:order-none sm:flex-none sm:px-3 sm:text-sm"
              >
                <span className="hidden sm:inline">Berikutnya</span>{" "}
                <span aria-hidden>→</span>
              </button>
            </div>

            {/* Header hari */}
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-slate-500 sm:gap-1.5 sm:text-xs">
              {HARI_PENDEK.map((h) => (
                <div key={h} className="py-1">
                  {h}
                </div>
              ))}
            </div>

            {/* Grid tanggal */}
            <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5">
              {loadingCalendar &&
                Array.from({ length: 35 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-square animate-pulse rounded-lg bg-slate-100"
                  />
                ))}

              {!loadingCalendar &&
                cells.map((date, i) => {
                  if (!date) return <div key={i} className="aspect-square" />;

                  const isFuture = date > today;
                  const isToday = isSameDate(date, today);
                  const isSelected =
                    selectedDate && isSameDate(date, selectedDate);
                  const summary = daySummary(date);

                  return (
                    <button
                      key={i}
                      disabled={isFuture}
                      onClick={() => openDetail(date)}
                      className={`relative flex aspect-square min-w-0 flex-col items-center justify-start overflow-hidden rounded-md border p-0.5 text-left transition sm:rounded-lg sm:p-1
                        ${
                          isFuture
                            ? "cursor-not-allowed border-transparent text-slate-300"
                            : "cursor-pointer border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40"
                        }
                        ${isSelected ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500" : ""}
                      `}
                    >
                      <span
                        className={`mt-0.5 text-[10px] font-medium sm:text-xs ${
                          isToday
                            ? "flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-white sm:h-5 sm:w-5"
                            : "text-slate-700"
                        }`}
                      >
                        {date.getDate()}
                      </span>

                      {summary && summary.total > 0 && (
                        <span className="mt-0.5 text-[8px] font-medium text-indigo-600 sm:text-[9px]">
                          {summary.total} agenda
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>

            {/* Legenda */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 sm:gap-3 sm:text-xs">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />
                Ada agenda
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full border border-slate-300" />
                Tidak ada agenda
              </span>
            </div>
          </div>

          {/* Panel detail agenda per tanggal */}
          {selectedDate && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Agenda Mengajar
                  </h2>
                  <p className="text-sm text-slate-500">
                    {formatLong(selectedDate)}
                  </p>
                </div>
                <button
                  onClick={() => openAddModal(selectedDate)}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  + Tambah Agenda
                </button>
              </div>

              {detailItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <p className="text-sm text-slate-400">
                    Belum ada agenda untuk tanggal ini
                  </p>
                  <button
                    onClick={() => openAddModal(selectedDate)}
                    className="mt-2 text-sm font-semibold text-indigo-600 hover:underline"
                  >
                    Tambah agenda sekarang
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {detailItems.map((item, index) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-slate-100 p-4 transition hover:border-slate-200"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex-1 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                              {index + 1}
                            </span>
                            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                              {item.expand?.mapel_id?.nama_mapel ||
                                item.nama_mapel ||
                                "Tanpa Mapel"}
                            </span>
                            {item.expand?.mapel_id?.kode_mapel && (
                              <span className="text-xs text-slate-400">
                                {item.expand.mapel_id.kode_mapel}
                              </span>
                            )}
                            {item.jam_mapel && (
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                                {item.jam_mapel}
                              </span>
                            )}
                          </div>

                          {item.topik && (
                            <p className="text-sm font-semibold text-slate-800">
                              📚 {item.topik}
                            </p>
                          )}

                          <p className="text-sm text-slate-700">
                            {item.deskripsi}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            {item.metode && (
                              <span className="flex items-center gap-1">
                                <span className="text-slate-400">Metode:</span>
                                <span className="font-medium text-slate-700">
                                  {METODE_PEMBELAJARAN[item.metode] ||
                                    item.metode}
                                </span>
                              </span>
                            )}

                            {item.siswa_tidak_hadir && (
                              <span className="flex items-center gap-1">
                                <span className="text-slate-400">
                                  Tidak Hadir:
                                </span>
                                <span className="font-medium text-rose-600">
                                  {item.siswa_tidak_hadir}
                                </span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
                            <span>
                              Dibuat:{" "}
                              {new Date(item.created).toLocaleString("id-ID", {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            {item.updated && item.updated !== item.created && (
                              <span>
                                Diperbarui:{" "}
                                {new Date(item.updated).toLocaleString(
                                  "id-ID",
                                  {
                                    day: "numeric",
                                    month: "long",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  },
                                )}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setEditingItem(item);
                              setModalDefaultDate(null);
                              setIsModalOpen(true);
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                            title="Edit"
                          >
                            <svg
                              className="h-4 w-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Hapus"
                          >
                            <svg
                              className="h-4 w-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
                <button
                  onClick={() => setSelectedDate(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal */}
      <AgendaModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingItem(null);
          setModalDefaultDate(null);
        }}
        onSubmit={editingItem ? handleUpdate : handleCreate}
        initialData={editingItem}
        defaultDate={modalDefaultDate || toISODate(today)}
        mapelNama={selectedMapel?.nama_mapel}
        kelasNama={selectedKelas?.nama_kelas}
      />
    </div>
  );
}
