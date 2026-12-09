"use client";

// Panel Ekstrakurikuler — dipakai halaman ICT, Admin, dan Wali Kelas.
//
// Skema:
// - `ekskul`       : master nama ekskul. Hanya admin/ICT yang boleh mengubah.
// - `ekskul_siswa` : ploting ekskul per siswa + catatan, terikat `ujian_id`
//                    sehingga catatan mengikuti rapor yang dicetak.
//
// Dua tampilan:
// - mode "ploting" : tetapkan ekskul tiap siswa (maks 2).
// - mode "catatan" : isi catatan panjang per ekskul per siswa untuk rapor.
//
// Filter: hanya periode rapor (ujian). Kelas otomatis memakai kelas pertama
// yang bisa dikelola akun ini.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useMenuPosition from "@/lib/use-menu-position";
import { getCurrentUser } from "@/lib/pocketbase";
import { loadXLSX } from "@/lib/lazy-libs";
import KonfirmasiImpor from "@/components/organism/rapor/KonfirmasiImpor";
import {
  getEkskulBase,
  getEkskulKelasData,
  savePlottingEkskul,
  saveCatatanEkskul,
  imporEkskul,
} from "@/actions/ekskul.action";
import { namaFile } from "@/lib/nama-file";

// Aksen mengikuti dashboard masing-masing role.
const ACCENT = {
  blue: {
    btn: "bg-[#3b6ef5] hover:bg-[#2f5fe0] focus-visible:ring-[#3b6ef5]",
    chipOn: "bg-[#3b6ef5] text-white ring-[#3b6ef5]",
    focus: "focus:border-[#3b6ef5] focus:ring-[#3b6ef5]/20",
    text: "text-[#3b6ef5]",
  },
  indigo: {
    btn: "bg-[#4f46e5] hover:bg-[#4338ca] focus-visible:ring-[#4f46e5]",
    chipOn: "bg-[#4f46e5] text-white ring-[#4f46e5]",
    focus: "focus:border-[#4f46e5] focus:ring-[#4f46e5]/20",
    text: "text-[#4f46e5]",
  },
  dark: {
    btn: "bg-gray-900 hover:bg-black focus-visible:ring-gray-900",
    chipOn: "bg-gray-900 text-white ring-gray-900",
    focus: "focus:border-gray-900 focus:ring-gray-900/20",
    text: "text-gray-900",
  },
  emerald: {
    btn: "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-600",
    chipOn: "bg-emerald-600 text-white ring-emerald-600",
    focus: "focus:border-emerald-600 focus:ring-emerald-600/20",
    text: "text-emerald-700",
  },
};

const CARD = "rounded-2xl bg-white shadow-[0_2px_14px_rgba(59,110,245,0.07)]";
const FIELD =
  "w-full rounded-xl border-0 bg-white px-3.5 text-[13.5px] text-gray-900 ring-1 ring-[#e4e6f2] transition placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#3b6ef5]";
// Input catatan: isian lembut tanpa garis, jadi putih + cincin saat fokus.
const FIELD_CATATAN =
  "w-full resize-y rounded-xl border-0 bg-slate-50 px-3.5 py-3 text-[13.5px] leading-relaxed text-gray-900 placeholder:text-gray-400 transition focus:bg-white focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50/60 disabled:text-slate-500";
const BTN_EXCEL =
  "flex h-10 items-center gap-2 rounded-xl bg-white px-3.5 text-[13px] font-medium text-gray-700 ring-1 ring-[#e4e6f2] transition hover:bg-gray-50 disabled:opacity-50";

const TH =
  "sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-500";
const TD = "px-4 py-3 text-sm";
const ROW =
  "border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/60";

function Icon({ name, className = "h-4 w-4" }) {
  const paths = {
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    check: <path d="m5 12 5 5 9-10" />,
    alert: (
      <>
        <path d="M12 9v4M12 17h.01" />
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      </>
    ),
    x: <path d="M18 6 6 18M6 6l12 12" />,
    sheet: (
      <>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </>
    ),
    chevron: <path d="m6 9 6 6 6-6" />,
    download: (
      <>
        <path d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1" />
        <path d="m12 4v12m0 0 4-4m-4 4-4-4" />
      </>
    ),
    upload: (
      <>
        <path d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1" />
        <path d="m12 16V4m0 0 4 4m-4-4-4 4" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Spinner({ className = "h-4 w-4" }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      aria-hidden="true"
    />
  );
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;

  const success = toast.type === "success";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div
        role="alert"
        className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-slate-200 bg-white py-2.5 pl-3 pr-2 shadow-lg shadow-slate-900/5"
      >
        <span
          className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-white ${
            success ? "bg-emerald-600" : "bg-red-600"
          }`}
        >
          <Icon name={success ? "check" : "alert"} className="h-3.5 w-3.5" />
        </span>
        <p className="min-w-0 flex-1 text-sm text-slate-700">{toast.text}</p>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          aria-label="Tutup notifikasi"
        >
          <Icon name="x" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

/* ───────────── state bersama kedua mode ───────────── */

function useEkskulData() {
  const [user, setUser] = useState(null);
  const [loadingBase, setLoadingBase] = useState(true);
  const [maxEkskul, setMaxEkskul] = useState(2);
  const [ekskulList, setEkskulList] = useState([]);
  const [kelasList, setKelasList] = useState([]);
  const [ujianList, setUjianList] = useState([]);
  const [ujianId, setUjianId] = useState("");
  // Tanpa filter kelas: otomatis kelas pertama yang bisa dikelola akun ini.
  const [kelasId, setKelasId] = useState("");

  const [siswaList, setSiswaList] = useState([]);
  const [plotingList, setPlotingList] = useState([]);
  const [loadingKelas, setLoadingKelas] = useState(false);

  const [search, setSearch] = useState("");
  const [message, setMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const closeToast = useCallback(() => setMessage(null), []);
  const ok = useCallback((text) => setMessage({ type: "success", text }), []);
  const fail = useCallback((text) => setMessage({ type: "error", text }), []);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (alive) setUser(getCurrentUser());
    })();
    return () => {
      alive = false;
    };
  }, []);

  const loadBase = useCallback(async () => {
    if (!user) return;
    setLoadingBase(true);
    const res = await getEkskulBase({ userId: user.id, role: user.role });
    if (res.error) fail(res.error);
    setEkskulList(res.ekskulList || []);
    setKelasList(res.kelasList || []);
    setUjianList(res.ujianList || []);
    setMaxEkskul(res.maxEkskul || 2);
    setUjianId((p) => p || res.defaultUjianId || "");
    setKelasId((p) => p || res.kelasList?.[0]?.id || "");
    setLoadingBase(false);
  }, [user, fail]);

  useEffect(() => {
    (async () => {
      await loadBase();
    })();
  }, [loadBase]);

  // Plotting berlaku per semester; catatan per rapor (ujian terpilih).
  const tahunAjaranId =
    ujianList.find((u) => u.id === ujianId)?.tahun_ajaran_id || "";

  const loadKelas = useCallback(
    async (id) => {
      if (!id || !user) return;
      setLoadingKelas(true);
      const res = await getEkskulKelasData({
        kelasId: id,
        tahunAjaranId,
        ujianId,
        userId: user.id,
        role: user.role,
      });
      if (res.error) fail(res.error);
      setSiswaList(res.siswaList || []);
      setPlotingList(res.plotingList || []);
      setLoadingKelas(false);
    },
    [user, tahunAjaranId, ujianId, fail],
  );

  useEffect(() => {
    (async () => {
      await loadKelas(kelasId);
    })();
  }, [kelasId, loadKelas]);

  const plotingBySiswa = useMemo(() => {
    const map = {};
    plotingList.forEach((p) => {
      if (!map[p.siswa_id]) map[p.siswa_id] = [];
      map[p.siswa_id].push(p);
    });
    return map;
  }, [plotingList]);

  const filteredSiswa = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return siswaList;
    return siswaList.filter((s) =>
      String(s.nama_siswa || "")
        .toLowerCase()
        .includes(term),
    );
  }, [siswaList, search]);

  return {
    userId: user?.id,
    role: user?.role,
    loadingBase,
    loadingKelas,
    sibuk: loadingBase || loadingKelas,
    maxEkskul,
    ekskulList,
    kelasList,
    kelasId,
    ujianList,
    tahunAjaranId,
    ujianId,
    setUjianId,
    siswaList,
    plotingList,
    plotingBySiswa,
    filteredSiswa,
    search,
    setSearch,
    message,
    closeToast,
    ok,
    fail,
    busyId,
    setBusyId,
    reloadBase: loadBase,
    reloadKelas: () => loadKelas(kelasId),
  };
}

/* ---------- filter kustom (dropdown buatan sendiri) ---------- */

function FilterSelect({
  value,
  onChange,
  options,
  placeholder = "Pilih",
  ariaLabel,
  tone,
  disabled,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    function onDown(ev) {
      if (ref.current && !ref.current.contains(ev.target)) setOpen(false);
    }
    function onKey(ev) {
      if (ev.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative w-full sm:w-auto">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-10 w-full items-center justify-between gap-3 rounded-xl bg-white px-3.5 text-left text-[13.5px] ring-1 ring-[#e4e6f2] transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b6ef5] disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-[220px] ${
          selected ? "text-gray-900" : "text-gray-400"
        }`}
      >
        <span className="truncate">
          {selected ? selected.label : placeholder}
        </span>
        <Icon
          name="chevron"
          className={`h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 z-20 mt-2 max-h-64 w-max min-w-full max-w-[320px] overflow-auto rounded-xl bg-white p-1 shadow-[0_12px_32px_rgba(15,23,42,0.14)] ring-1 ring-gray-100"
        >
          {options.map((o) => {
            const aktif = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={aktif}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-gray-50 ${
                  aktif
                    ? "bg-gray-50 font-medium text-gray-900"
                    : "text-gray-600"
                }`}
              >
                <span className="truncate">{o.label}</span>
                {aktif && (
                  <Icon
                    name="check"
                    className={`h-3.5 w-3.5 shrink-0 ${tone.text}`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- toolbar: filter ujian, cari, ringkasan, + aksi ---------- */

function Toolbar({ data, tone, summary, actions }) {
  const opsiUjian = useMemo(
    () => data.ujianList.map((u) => ({ value: u.id, label: u.label })),
    [data.ujianList],
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        value={data.ujianId}
        onChange={data.setUjianId}
        options={opsiUjian}
        placeholder="Tanpa periode"
        ariaLabel="Pilih periode rapor"
        tone={tone}
        disabled={opsiUjian.length === 0}
      />

      <div className="relative min-w-[160px] flex-1 sm:max-w-xs">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
          <Icon name="search" />
        </span>
        <input
          type="text"
          value={data.search}
          onChange={(e) => data.setSearch(e.target.value)}
          placeholder="Cari siswa"
          className={`${FIELD} ${tone.focus} h-10 pl-9`}
        />
      </div>

      <div className="flex w-full items-center justify-between gap-3 sm:ml-auto sm:w-auto sm:justify-end">
        {summary && (
          <p className="text-xs tabular-nums text-slate-500">{summary}</p>
        )}
        {actions}
      </div>
    </div>
  );
}

function StateRow({ colSpan, children }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className="px-4 py-14 text-center text-sm text-slate-500"
      >
        {children}
      </td>
    </tr>
  );
}

function LoadingRow({ colSpan, tone }) {
  return (
    <StateRow colSpan={colSpan}>
      <span className="inline-flex items-center gap-2">
        <Spinner className={tone.text} />
        Memuat data
      </span>
    </StateRow>
  );
}

// Pesan kosong yang sama dipakai kedua mode.
function pesanKosong(data) {
  if (data.kelasList.length === 0)
    return "Tidak ada kelas yang bisa dikelola akun ini.";
  if (data.filteredSiswa.length === 0)
    return data.search
      ? "Tidak ada siswa yang cocok."
      : "Belum ada siswa di kelas ini.";
  return null;
}

/* ---------- menu Excel (template / import / export) ---------- */

function MenuItem({ icon, label, hint, onClick, disabled }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <Icon name={icon} className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-gray-800">
          {label}
        </span>
        <span className="block text-[11.5px] text-gray-400">{hint}</span>
      </span>
    </button>
  );
}

function ExcelMenu({
  busy,
  menu,
  fileInputRef,
  onFile,
  onTemplate,
  onExport,
  onImport,
  disableAll,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const menuPos = useMenuPosition(open);

  useEffect(() => {
    if (!open) return;
    function onDown(ev) {
      if (
        ref.current &&
        !ref.current.contains(ev.target) &&
        !menuPos.panelRef.current?.contains(ev.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, menuPos.panelRef]);

  return (
    <div ref={ref} className="relative">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={onFile}
        className="hidden"
      />

      <button
        type="button"
        ref={menuPos.anchorRef}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        className={BTN_EXCEL}
      >
        {busy ? (
          <Spinner className="h-4 w-4 text-gray-400" />
        ) : (
          <Icon name="sheet" className="h-4 w-4 text-gray-500" />
        )}
        {busy ? "Memproses…" : "Excel"}
        <Icon name="chevron" className="h-3.5 w-3.5 text-gray-400" />
      </button>

      {open && (
        <div
          role="menu"
          ref={menuPos.panelRef}
          style={
            menuPos.pos
              ? {
                  position: "fixed",
                  left: menuPos.pos.left,
                  width: menuPos.pos.width,
                  ...(menuPos.pos.top != null
                    ? { top: menuPos.pos.top }
                    : { bottom: menuPos.pos.bottom }),
                  maxHeight: menuPos.pos.maxHeight,
                  overflowY: "auto",
                }
              : undefined
          }
          className="z-[60] overflow-hidden rounded-xl bg-white p-1 shadow-[0_12px_32px_rgba(15,23,42,0.14)] ring-1 ring-gray-100"
        >
          <MenuItem
            icon="download"
            label="Unduh template"
            hint={menu.templateHint}
            disabled={disableAll || menu.disableTemplate}
            onClick={() => {
              setOpen(false);
              onTemplate();
            }}
          />
          <MenuItem
            icon="upload"
            label="Import dari Excel"
            hint={menu.importHint}
            disabled={disableAll || menu.disableImport}
            onClick={() => {
              setOpen(false);
              onImport();
            }}
          />
          <MenuItem
            icon="sheet"
            label="Export data"
            hint="Sesuai kelas yang dipilih"
            disabled={disableAll || menu.disableExport}
            onClick={() => {
              setOpen(false);
              onExport();
            }}
          />
        </div>
      )}
    </div>
  );
}

// File Excel -> array baris objek. Header dinormalkan jadi huruf kecil.
async function bacaSheetExcel(file) {
  const XLSX = await loadXLSX();
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return { rows: [], error: "Sheet pertama tidak ditemukan." };
  const mentah = XLSX.utils.sheet_to_json(ws, { defval: "", raw: false });
  const rows = mentah
    .map((r) => {
      const out = {};
      Object.entries(r).forEach(([k, v]) => {
        out[String(k).trim().toLowerCase()] = String(v ?? "").trim();
      });
      return out;
    })
    .filter((r) => r.nama);
  return { rows, error: null };
}

// Baris hasil impor -> baris KonfirmasiImpor.
function barisKonfirmasi(hasil, labelKolom) {
  return (hasil.gagal || []).map((g) => ({
    nama: g.nama || "-",
    kolom: labelKolom,
    lama: "—",
    baru: "—",
    status: "tolak",
    ket: g.ket,
  }));
}

/* ───────────── mode: ploting ekskul ───────────── */

export function EkskulPlotingPanel({ accent = "blue" } = {}) {
  const tone = ACCENT[accent] || ACCENT.blue;
  const data = useEkskulData();

  const totalTerisi = useMemo(
    () =>
      data.siswaList.filter((s) => (data.plotingBySiswa[s.id] || []).length > 0)
        .length,
    [data.siswaList, data.plotingBySiswa],
  );

  // ---- Excel: template / import / export ----
  const fileRef = useRef(null);
  const [prosesExcel, setProsesExcel] = useState(false);
  const [pendingImpor, setPendingImpor] = useState(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [hasilImpor, setHasilImpor] = useState(null);

  const namaKelasAktif =
    data.kelasList.find((k) => k.id === data.kelasId)?.nama_kelas || "kelas";

  const unduhTemplate = async () => {
    if (data.siswaList.length === 0) {
      data.fail("Belum ada siswa di kelas ini.");
      return;
    }
    const XLSX = await loadXLSX();
    const headers = ["nama", "ekskul", "catatan (abaikan)"];
    const rows = data.siswaList.map((s) => [
      s.nama_siswa,
      (data.plotingBySiswa[s.id] || [])
        .map((p) => p.nama_ekskul || p.ekskul_id)
        .join(", "),
      "",
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws["!cols"] = [{ wch: 32 }, { wch: 44 }, { wch: 20 }];
    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c });
      if (ws[addr]) {
        ws[addr].s = {
          font: { bold: true, sz: 11, color: { rgb: "FFFFFF" } },
          fill: { patternType: "solid", fgColor: { rgb: "1E40AF" } },
          alignment: { vertical: "center", horizontal: "center" },
        };
      }
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template Ploting");
    XLSX.writeFile(wb, namaFile("template-ploting-ekskul", { kelas: namaKelasAktif }));
    data.ok("Template diunduh. Isi kolom ekskul (pisahkan dengan koma).");
  };

  const eksporData = async () => {
    if (data.filteredSiswa.length === 0) {
      data.fail("Tidak ada data untuk diexport.");
      return;
    }
    const XLSX = await loadXLSX();
    const headers = ["nama", "kelas", "ekskul"];
    const rows = data.filteredSiswa.map((s) => [
      s.nama_siswa,
      namaKelasAktif,
      (data.plotingBySiswa[s.id] || [])
        .map((p) => p.nama_ekskul || p.ekskul_id)
        .join(", "),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws["!cols"] = [{ wch: 32 }, { wch: 18 }, { wch: 44 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ploting Ekskul");
    const tanggal = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, namaFile("ploting-ekskul", { kelas: namaKelasAktif, tanggal }));
    data.ok("Export selesai.");
  };

  const pilihFile = () => fileRef.current?.click();

  const bacaFile = async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setProsesExcel(true);
    try {
      const { rows, error } = await bacaSheetExcel(file);
      if (error) {
        data.fail(error);
        return;
      }
      if (rows.length === 0) {
        data.fail("Tidak ada baris berisi nama siswa.");
        return;
      }
      setPendingImpor({ rows });
    } catch (err) {
      data.fail(err?.message || "Gagal membaca file Excel.");
    } finally {
      setProsesExcel(false);
    }
  };

  const jalankanImpor = async () => {
    if (!pendingImpor) return;
    setMenyimpan(true);
    const res = await imporEkskul({
      mode: "ploting",
      rows: pendingImpor.rows,
      tahunAjaranId: data.tahunAjaranId,
      userId: data.userId,
      role: data.role,
    });
    setMenyimpan(false);
    setPendingImpor(null);
    if (res.error) {
      data.fail(res.error);
      return;
    }
    await data.reloadKelas();
    setHasilImpor({
      success: res.success,
      gagal: res.gagal,
      label: "Ekskul",
    });
    data.ok(`${res.success} siswa diimpor.`);
  };

  async function toggleEkskul(siswa, ekskul) {
    const current = data.plotingBySiswa[siswa.id] || [];
    const sudahPunya = current.some((p) => p.ekskul_id === ekskul.id);

    if (!sudahPunya && current.length >= data.maxEkskul) {
      data.fail(`Maksimal ${data.maxEkskul} ekskul per siswa.`);
      return;
    }

    const nextIds = sudahPunya
      ? current.filter((p) => p.ekskul_id !== ekskul.id).map((p) => p.ekskul_id)
      : [...current.map((p) => p.ekskul_id), ekskul.id];

    data.setBusyId(siswa.id);
    const res = await savePlottingEkskul({
      siswaId: siswa.id,
      tahunAjaranId: data.tahunAjaranId,
      ekskulIds: nextIds,
    });
    data.setBusyId(null);

    if (res.error) return data.fail(res.error);
    await data.reloadKelas();
    data.ok(`Ekskul ${siswa.nama_siswa || ""} diperbarui.`);
  }

  const sibuk = data.sibuk;
  const kosong = pesanKosong(data);

  return (
    <div className="space-y-4">
      <Toast toast={data.message} onClose={data.closeToast} />

      <Toolbar
        data={data}
        tone={tone}
        summary={
          sibuk
            ? null
            : `${totalTerisi} dari ${data.siswaList.length} siswa sudah punya ekskul`
        }
        actions={
          <ExcelMenu
            busy={prosesExcel}
            fileInputRef={fileRef}
            onFile={bacaFile}
            onTemplate={unduhTemplate}
            onExport={eksporData}
            onImport={pilihFile}
            disableAll={sibuk || !!hasilImpor}
            menu={{
              templateHint: "Daftar siswa + ekskul saat ini",
              importHint: "Isi kolom ekskul, pisahkan koma",
              disableTemplate: data.siswaList.length === 0,
              disableImport: data.siswaList.length === 0 || !data.tahunAjaranId,
              disableExport: data.filteredSiswa.length === 0,
            }}
          />
        }
      />

      <div className={`${CARD} overflow-hidden`}>
        <div className="max-h-[72vh] overflow-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                <th className={`${TH} w-14`}>No</th>
                <th className={`${TH} w-[28%]`}>Siswa</th>
                <th className={TH}>Ekskul</th>
              </tr>
            </thead>
            <tbody>
              {sibuk && <LoadingRow colSpan={3} tone={tone} />}
              {!sibuk && kosong && <StateRow colSpan={3}>{kosong}</StateRow>}

              {!sibuk &&
                !kosong &&
                data.filteredSiswa.map((s, idx) => {
                  const punya = data.plotingBySiswa[s.id] || [];
                  const penuh = punya.length >= data.maxEkskul;
                  const busy = data.busyId === s.id;
                  return (
                    <tr key={s.id} className={ROW}>
                      <td className={`${TD} tabular-nums text-slate-400`}>
                        {idx + 1}
                      </td>
                      <td className={`${TD} font-medium text-slate-800`}>
                        {s.nama_siswa}
                      </td>
                      <td className={TD}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {data.ekskulList.length === 0 && (
                            <span className="text-xs text-slate-400">
                              Belum ada ekskul
                            </span>
                          )}
                          {data.ekskulList.map((e) => {
                            const on = punya.some((p) => p.ekskul_id === e.id);
                            return (
                              <button
                                key={e.id}
                                type="button"
                                onClick={() => toggleEkskul(s, e)}
                                disabled={busy || (!on && penuh)}
                                aria-pressed={on}
                                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium ring-1 transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                  on
                                    ? tone.chipOn
                                    : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                {e.nama}
                              </button>
                            );
                          })}
                          {busy && (
                            <span
                              className={`ml-1 flex items-center ${tone.text}`}
                            >
                              <Spinner className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {pendingImpor && (
        <KonfirmasiImpor
          judul="Import ploting ekskul"
          subjudul={`${pendingImpor.rows.length} baris terbaca. Baris tanpa nama ekskul dilewati, baris dengan ekskul belum terdaftar ditolak.`}
          baris={[
            {
              nama: `${pendingImpor.rows.length} baris`,
              kolom: "Siap diproses",
              lama: "—",
              baru: "—",
              status: "baru",
            },
          ]}
          onBatal={() => setPendingImpor(null)}
          onKonfirmasi={jalankanImpor}
          memproses={menyimpan}
        />
      )}

      {hasilImpor && (
        <KonfirmasiImpor
          judul="Hasil import ploting"
          subjudul={`${hasilImpor.success} baris tersimpan, ${(hasilImpor.gagal || []).length} baris ditolak.`}
          baris={barisKonfirmasi(hasilImpor, "Ekskul")}
          onBatal={() => setHasilImpor(null)}
          onKonfirmasi={() => setHasilImpor(null)}
          labelKonfirmasi="Selesai"
        />
      )}
    </div>
  );
}

/* ───────────── mode: catatan ekskul ───────────── */

export function EkskulCatatanPanel({ accent = "blue", role: roleProp } = {}) {
  const tone = ACCENT[accent] || ACCENT.blue;
  const data = useEkskulData();
  const role = String(roleProp || data.role || "");
  const bolehIsi = role.includes("walikelas") || role.includes("pendamping");

  // Draft dikunci pada (rapor, baris ploting) supaya catatan AHB tidak
  // terbawa saat pindah ke ASAS untuk ekskul yang sama.
  const [draft, setDraft] = useState({});
  const kunciDraft = (plotingId) => `${data.ujianId}:${plotingId}`;

  // ---- Excel: template / import / export ----
  const fileRef = useRef(null);
  const [prosesExcel, setProsesExcel] = useState(false);
  const [pendingImpor, setPendingImpor] = useState(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [hasilImpor, setHasilImpor] = useState(null);

  const namaKelasAktif =
    data.kelasList.find((k) => k.id === data.kelasId)?.nama_kelas || "kelas";
  const labelRapor =
    data.ujianList.find((u) => u.id === data.ujianId)?.label || "rapor";

  const unduhTemplate = async () => {
    if (data.plotingList.length === 0) {
      data.fail("Belum ada ploting ekskul pada periode ini.");
      return;
    }
    const XLSX = await loadXLSX();
    const headers = ["nama", "ekskul", "catatan"];
    const rows = [];
    data.filteredSiswa.forEach((s) => {
      (data.plotingBySiswa[s.id] || []).forEach((p) => {
        rows.push([s.nama_siswa, p.nama_ekskul || "", p.catatan || ""]);
      });
    });
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws["!cols"] = [{ wch: 30 }, { wch: 26 }, { wch: 80 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template Catatan");
    XLSX.writeFile(wb, namaFile("template-catatan-ekskul", { kelas: namaKelasAktif }));
    data.ok("Template diunduh. Isi kolom catatan lalu import kembali.");
  };

  const eksporData = async () => {
    if (data.plotingList.length === 0) {
      data.fail("Tidak ada data untuk diexport.");
      return;
    }
    const XLSX = await loadXLSX();
    const headers = ["nama", "kelas", "ekskul", "catatan", "rapor"];
    const rows = [];
    data.filteredSiswa.forEach((s) => {
      (data.plotingBySiswa[s.id] || []).forEach((p) => {
        rows.push([
          s.nama_siswa,
          namaKelasAktif,
          p.nama_ekskul || "",
          p.catatan || "",
          labelRapor,
        ]);
      });
    });
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws["!cols"] = [
      { wch: 30 },
      { wch: 16 },
      { wch: 26 },
      { wch: 80 },
      { wch: 24 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Catatan Ekskul");
    const tanggal = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, namaFile("catatan-ekskul", { kelas: namaKelasAktif, tanggal }));
    data.ok("Export selesai.");
  };

  const pilihFile = () => fileRef.current?.click();

  const bacaFile = async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setProsesExcel(true);
    try {
      const { rows, error } = await bacaSheetExcel(file);
      if (error) {
        data.fail(error);
        return;
      }
      if (rows.length === 0) {
        data.fail("Tidak ada baris berisi nama siswa.");
        return;
      }
      setPendingImpor({ rows });
    } catch (err) {
      data.fail(err?.message || "Gagal membaca file Excel.");
    } finally {
      setProsesExcel(false);
    }
  };

  const jalankanImpor = async () => {
    if (!pendingImpor) return;
    setMenyimpan(true);
    const res = await imporEkskul({
      mode: "catatan",
      rows: pendingImpor.rows,
      tahunAjaranId: data.tahunAjaranId,
      ujianId: data.ujianId,
      userId: data.userId,
      role: data.role,
    });
    setMenyimpan(false);
    setPendingImpor(null);
    if (res.error) {
      data.fail(res.error);
      return;
    }
    await data.reloadKelas();
    setHasilImpor({
      success: res.success,
      gagal: res.gagal,
      label: "Catatan",
    });
    data.ok(`${res.success} catatan diimpor.`);
  };

  async function simpan(ploting) {
    const kunci = kunciDraft(ploting.id);
    const isi = draft[kunci];
    if (isi === undefined) return;
    data.setBusyId(ploting.id);
    const res = await saveCatatanEkskul({
      id: ploting.id,
      ujianId: data.ujianId,
      catatan: isi,
    });
    data.setBusyId(null);
    if (res.error) return data.fail(res.error);
    // Buang draft setelah tersimpan agar tampilan kembali ke data server.
    setDraft((prev) => {
      const next = { ...prev };
      delete next[kunci];
      return next;
    });
    await data.reloadKelas();
    data.ok(`Catatan ${ploting.nama_ekskul} disimpan.`);
  }

  const totalEkskul = data.plotingList.length;
  const kosong = pesanKosong(data);

  return (
    <div className="space-y-4">
      <Toast toast={data.message} onClose={data.closeToast} />

      <Toolbar
        data={data}
        tone={tone}
        summary={
          !bolehIsi && !data.sibuk
            ? "Mode lihat saja — hanya wali kelas / guru pendamping yang bisa mengisi."
            : null
        }
        actions={
          <ExcelMenu
            busy={prosesExcel}
            fileInputRef={fileRef}
            onFile={bacaFile}
            onTemplate={unduhTemplate}
            onExport={eksporData}
            onImport={pilihFile}
            disableAll={data.sibuk || !!hasilImpor || !bolehIsi}
            menu={{
              templateHint: "Siswa + ekskul + catatan saat ini",
              importHint: "Hanya mengisi catatan yang sudah diploting",
              disableTemplate: data.plotingList.length === 0,
              disableImport:
                !bolehIsi || data.plotingList.length === 0 || !data.ujianId,
              disableExport: data.plotingList.length === 0,
            }}
          />
        }
      />

      <div className={`${CARD} overflow-hidden`}>
        <div className="max-h-[72vh] overflow-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                <th className={`${TH} w-14`}>No</th>
                <th className={`${TH} w-[24%]`}>Siswa</th>
                <th className={TH}>Catatan per ekskul</th>
              </tr>
            </thead>
            <tbody>
              {data.sibuk && <LoadingRow colSpan={3} tone={tone} />}
              {!data.sibuk && kosong && (
                <StateRow colSpan={3}>{kosong}</StateRow>
              )}

              {!data.sibuk && !kosong && totalEkskul === 0 && (
                <StateRow colSpan={3}>
                  Belum ada ploting ekskul pada periode ini. Tetapkan dulu di
                  halaman Ploting Ekskul.
                </StateRow>
              )}

              {!data.sibuk &&
                !kosong &&
                totalEkskul > 0 &&
                data.filteredSiswa.map((s, idx) => {
                  const punya = data.plotingBySiswa[s.id] || [];
                  return (
                    <tr key={s.id} className={`${ROW} align-top`}>
                      <td className={`${TD} tabular-nums text-slate-400`}>
                        {idx + 1}
                      </td>
                      <td className={`${TD} font-medium text-slate-800`}>
                        {s.nama_siswa}
                      </td>
                      <td className={TD}>
                        {punya.length === 0 ? (
                          <span className="text-xs text-slate-400">
                            Belum punya ekskul
                          </span>
                        ) : (
                          <div className="space-y-4">
                            {punya.map((p) => {
                              const kunci = kunciDraft(p.id);
                              const dirty = draft[kunci] !== undefined;
                              const isi = dirty
                                ? draft[kunci]
                                : p.catatan || "";
                              const busy = data.busyId === p.id;
                              return (
                                <div key={p.id}>
                                  <label
                                    htmlFor={`catatan-${p.id}`}
                                    className="mb-1.5 block text-xs font-medium text-slate-600"
                                  >
                                    {p.nama_ekskul}
                                  </label>
                                  <textarea
                                    id={`catatan-${p.id}`}
                                    value={isi}
                                    onChange={(ev) =>
                                      setDraft((prev) => ({
                                        ...prev,
                                        [kunci]: ev.target.value,
                                      }))
                                    }
                                    rows={3}
                                    disabled={!bolehIsi}
                                    placeholder={
                                      bolehIsi
                                        ? "Tulis catatan untuk rapor"
                                        : "—"
                                    }
                                    className={`${FIELD_CATATAN} ${tone.focus}`}
                                  />
                                  {bolehIsi && dirty && (
                                    <div className="mt-2 flex items-center justify-end gap-3">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDraft((prev) => {
                                            const next = { ...prev };
                                            delete next[kunci];
                                            return next;
                                          })
                                        }
                                        disabled={busy}
                                        className="cursor-pointer text-xs font-medium text-slate-500 transition hover:text-slate-700 disabled:opacity-40"
                                      >
                                        Batal
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => simpan(p)}
                                        disabled={busy}
                                        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 ${tone.btn}`}
                                      >
                                        {busy ? (
                                          <Spinner className="h-3 w-3" />
                                        ) : (
                                          <Icon
                                            name="check"
                                            className="h-3 w-3"
                                          />
                                        )}
                                        Simpan
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {pendingImpor && (
        <KonfirmasiImpor
          judul="Import catatan ekskul"
          subjudul={`${pendingImpor.rows.length} baris terbaca untuk rapor "${labelRapor}". Baris tanpa ploting ekskul ditolak.`}
          baris={[
            {
              nama: `${pendingImpor.rows.length} baris`,
              kolom: "Siap diproses",
              lama: "—",
              baru: "—",
              status: "baru",
            },
          ]}
          onBatal={() => setPendingImpor(null)}
          onKonfirmasi={jalankanImpor}
          memproses={menyimpan}
        />
      )}

      {hasilImpor && (
        <KonfirmasiImpor
          judul="Hasil import catatan"
          subjudul={`${hasilImpor.success} catatan tersimpan, ${(hasilImpor.gagal || []).length} baris ditolak.`}
          baris={barisKonfirmasi(hasilImpor, "Catatan")}
          onBatal={() => setHasilImpor(null)}
          onKonfirmasi={() => setHasilImpor(null)}
          labelKonfirmasi="Selesai"
        />
      )}
    </div>
  );
}

// Pemakai lama tetap mendapat mode ploting.
export default function EkskulPanel(props) {
  return <EkskulPlotingPanel {...props} />;
}
