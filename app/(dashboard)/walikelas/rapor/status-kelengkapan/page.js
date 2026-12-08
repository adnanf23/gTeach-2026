"use client";

// Status kelengkapan rapor (akademik + tahfizh) untuk walikelas.
// Tampilan: kartu daftar bersih, klik kartu mapel / komponen untuk melihat detail.

import { useEffect, useMemo, useRef, useState } from "react";
import { pb, getCurrentUser } from "@/lib/pocketbase";
import {
  getStatusKelengkapanInit,
  getStatusKelengkapanBase,
  getStatusKelengkapanNilaiUjian,
  getStatusKelengkapanReport,
  getStatusKelengkapanTahfizh,
} from "@/actions/walikelas-status-kelengkapan.action";

/* ------------------------------------------------------------------ */
/* Konfigurasi                                                         */
/* ------------------------------------------------------------------ */

const CARD = "rounded-2xl bg-white shadow-[0_2px_14px_rgba(79,70,229,0.07)]";

const TONE = {
  ok: {
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    label: "Lengkap",
  },
  partial: {
    bar: "bg-[#4f46e5]",
    dot: "bg-[#4f46e5]",
    pill: "bg-[#eef2ff] text-[#4338ca] ring-[#4f46e5]/20",
    label: "Belum lengkap",
  },
  empty: {
    bar: "bg-rose-500",
    dot: "bg-rose-500",
    pill: "bg-rose-50 text-rose-700 ring-rose-600/20",
    label: "Kosong",
  },
  na: {
    bar: "bg-slate-300",
    dot: "bg-slate-300",
    pill: "bg-slate-100 text-slate-600 ring-slate-500/20",
    label: "Tidak ada data",
  },
  almost: {
    bar: "bg-amber-500",
    dot: "bg-amber-500",
    pill: "bg-amber-50 text-amber-700 ring-amber-600/20",
    label: "Hampir selesai",
  },
};

/* ------------------------------------------------------------------ */
/* Helper                                                              */
/* ------------------------------------------------------------------ */

const ids = (v) => (Array.isArray(v) ? v : v ? [v] : []);

// Halaman ini hanya menilai periode rapor (AHB & ASAS).
const JENIS_UJIAN_RAPOR = ["ahb", "asas"];

const stateOf = (done, total) => {
  if (total === 0) return "na";
  if (done >= total) return "ok";

  const percent = (done / total) * 100;

  if (percent > 90) return "almost";
  if (done === 0) return "empty";

  return "partial";
};

const pct = (done, total) => (total ? Math.floor((done / total) * 100) : 0);

const ujianLabel = (u) =>
  u.jenis_ujian
    ? `${u.nama_ujian} (${u.jenis_ujian.toUpperCase()})`
    : u.nama_ujian;

const tahunLabel = (t) => `${t.tahun} semester ${t.semester}`;

function ujianBerlaku(ujian, kelas) {
  const tingkatOk =
    !kelas.tingkat ||
    ids(ujian.target_tingkat).map(String).includes(String(kelas.tingkat));
  const targetKelas = ids(ujian.target_kelas_id);
  const kelasOk = targetKelas.length === 0 || targetKelas.includes(kelas.id);
  return tingkatOk && kelasOk;
}

/* ------------------------------------------------------------------ */
/* Ikon                                                                */
/* ------------------------------------------------------------------ */

const svgProps = {
  viewBox: "0 0 20 20",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const IconChevron = ({ className = "h-4 w-4" }) => (
  <svg {...svgProps} className={className}>
    <path d="M5 8l5 5 5-5" />
  </svg>
);
const IconChevronRight = ({ className = "h-4 w-4" }) => (
  <svg {...svgProps} className={className}>
    <path d="M8 5l5 5-5 5" />
  </svg>
);
const IconCheck = ({ className = "h-4 w-4" }) => (
  <svg {...svgProps} className={className}>
    <path d="M4.5 10.5l3.5 3.5 7.5-8" />
  </svg>
);
const IconAlert = ({ className = "h-4 w-4" }) => (
  <svg {...svgProps} className={className}>
    <path d="M10 6v5M10 14.2v.1" />
  </svg>
);
const IconRefresh = ({ className = "h-4 w-4" }) => (
  <svg {...svgProps} className={className}>
    <path d="M16 10a6 6 0 10-1.8 4.3M16 4.5V8h-3.5" />
  </svg>
);
const IconClose = ({ className = "h-4 w-4" }) => (
  <svg {...svgProps} className={className}>
    <path d="M5 5l10 10M15 5L5 15" />
  </svg>
);

/* ------------------------------------------------------------------ */
/* Komponen dasar                                                      */
/* ------------------------------------------------------------------ */

const STROKE = {
  ok: "stroke-emerald-500",
  partial: "stroke-[#4f46e5]",
  empty: "stroke-rose-500",
  na: "stroke-slate-300",
  almost: "stroke-amber-500",
};

const SOFT = {
  ok: "bg-emerald-50 text-emerald-600",
  partial: "bg-[#eef2ff] text-[#4f46e5]",
  empty: "bg-rose-50 text-rose-600",
  na: "bg-slate-100 text-slate-400",
  almost: "bg-amber-50 text-amber-600",
};

function Bar({ percent, state }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full transition-all duration-500 ${TONE[state].bar}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

function Pill({ state, children }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${TONE[state].pill}`}
    >
      {children ?? TONE[state].label}
    </span>
  );
}

function Dot({ state }) {
  return (
    <span className={`inline-block h-2 w-2 rounded-full ${TONE[state].dot}`} />
  );
}

function StateBadge({ state, className = "h-9 w-9" }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full ${SOFT[state]} ${className}`}
    >
      {state === "ok" ? <IconCheck /> : <IconAlert />}
    </span>
  );
}

// Kotak persegi berisi inisial (pengganti logo di desain referensi)
function Avatar({ name, large }) {
  const initial = (name || "?").trim().charAt(0).toUpperCase();
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl bg-[#eef2ff] font-bold text-[#4f46e5] ${
        large
          ? "h-14 w-14 text-xl"
          : "h-12 w-12 text-lg sm:h-14 sm:w-14 sm:text-xl"
      }`}
    >
      {initial}
    </div>
  );
}

function Tag({ tone = "gray", children }) {
  const tones = {
    violet: "bg-[#eef2ff] text-[#4f46e5]",
    gray: "bg-slate-100 text-slate-600",
    rose: "bg-rose-50 text-rose-600",
  };
  return (
    <span
      className={`inline-flex max-w-full items-center truncate rounded-md px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function Ring({ percent, state, size = 104, stroke = 10, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-slate-100"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (percent / 100) * c}
          className={`transition-all duration-700 ${STROKE[state]}`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-xl bg-white p-1 shadow-[0_2px_10px_rgba(79,70,229,0.08)]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`rounded-lg px-3.5 py-2 text-[13px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] ${
            value === o.value
              ? "bg-[#4f46e5] text-white shadow-[0_6px_14px_rgba(79,70,229,0.28)]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Di mobile tampil sebagai bottom sheet, di layar lebar sebagai dialog tengah.
function Modal({ children, onClose, label }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl ring-1 ring-black/5 sm:max-w-xl sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <IconClose />
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Select kustom                                                       */
/* ------------------------------------------------------------------ */

function Select({
  label,
  value,
  onChange,
  options,
  placeholder = "Pilih",
  disabled = false,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target))
        setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const openMenu = () => {
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
  };
  const pick = (o) => {
    onChange(o.value);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "Escape" || e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (options[active]) pick(options[active]);
    }
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      {label && (
        <span className="mb-1.5 block text-xs font-medium text-slate-500">
          {label}
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        className="flex h-11 w-full items-center justify-between gap-3 rounded-xl bg-white px-3.5 text-left text-[13.5px] shadow-[0_2px_10px_rgba(79,70,229,0.08)] ring-1 ring-[#e2e8f0] transition hover:ring-[#c7d2fe] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
      >
        <span
          className={`truncate ${selected ? "text-slate-900" : "text-slate-400"}`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <IconChevron
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 z-30 mt-2 max-h-72 w-full overflow-auto rounded-xl bg-white p-1 shadow-[0_12px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-100 sm:min-w-[15rem]"
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              ref={(el) => {
                if (el && active === i) el.scrollIntoView({ block: "nearest" });
              }}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${
                active === i ? "bg-[#eef2ff]" : ""
              } ${
                o.value === value
                  ? "font-medium text-[#4f46e5]"
                  : "text-slate-700"
              }`}
            >
              <span className="min-w-0">
                <span className="block truncate">{o.label}</span>
                {o.hint && (
                  <span className="block truncate text-xs font-normal text-slate-400">
                    {o.hint}
                  </span>
                )}
              </span>
              {o.value === value && <IconCheck className="h-4 w-4 shrink-0" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel detail                                                        */
/* ------------------------------------------------------------------ */

function Stat({
  label,
  done,
  expected,
  note,
  emptyText,
  emptyTone = "text-slate-400",
}) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      {emptyText ? (
        <p className={`mt-2 text-xs font-medium ${emptyTone}`}>{emptyText}</p>
      ) : (
        <>
          <div className="mt-2">
            <Bar
              percent={pct(done, expected)}
              state={stateOf(done, expected)}
            />
          </div>
          <p className="mt-1.5 text-xs tabular-nums text-slate-600">
            {done}/{expected} nilai{note ? `, ${note}` : ""}
          </p>
        </>
      )}
    </div>
  );
}

// Kartu daftar generik: avatar, judul + tag, subjudul, ringkasan kanan, panah.
function ListCard({
  name,
  title,
  tags,
  subtitle,
  subtitleTone,
  right,
  onClick,
}) {
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      {...(onClick ? { type: "button", onClick } : {})}
      className={`group flex w-full items-center gap-4 p-4 text-left transition sm:gap-5 sm:p-5 ${CARD} ring-1 ring-transparent ${
        onClick ? "hover:ring-[#c7d2fe]" : ""
      }`}
    >
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-[15px] font-semibold text-slate-900">
            {title}
          </h3>
          {tags}
        </div>
        {subtitle && (
          <p
            className={`mt-1.5 line-clamp-1 text-[12.5px] ${
              subtitleTone || "text-slate-500"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>
      {right && (
        <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
          {right}
        </div>
      )}
      {onClick && (
        <IconChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-[#4f46e5]" />
      )}
    </Wrapper>
  );
}

function MissingChips({ items, title }) {
  if (!items.length) return null;
  return (
    <div className="border-t border-slate-100 pt-4">
      <p className="text-[12.5px] font-semibold text-slate-700">
        {title} ({items.length})
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((m) => (
          <li
            key={m.id}
            className="rounded-lg bg-[#eef2ff] px-2.5 py-1.5 text-xs text-slate-700"
          >
            {m.nama}
            {m.detail && <span className="text-slate-400"> {m.detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function KomponenRow({ r }) {
  const [open, setOpen] = useState(false);
  const percent = pct(r.done, r.total);
  return (
    <>
      <ListCard
        name={r.komponen}
        title={r.komponen}
        tags={r.kategori ? <Tag tone="violet">{r.kategori}</Tag> : null}
        subtitle={`${r.done}/${r.total} predikat terisi${
          r.missing.length ? `, ${r.missing.length} siswa belum diisi` : ""
        }`}
        subtitleTone={r.missing.length ? "text-rose-600" : "text-emerald-600"}
        right={
          <>
            <Pill state={r.state} />
            <span className="text-[12px] tabular-nums text-slate-400">
              {percent}%
            </span>
          </>
        }
        onClick={() => setOpen(true)}
      />
      {open && (
        <Modal onClose={() => setOpen(false)} label={`Detail ${r.komponen}`}>
          <div className="space-y-5">
            <div className="flex items-start gap-4 pr-8">
              <Avatar name={r.komponen} large />
              <div className="min-w-0">
                <h3 className="text-lg font-semibold leading-snug text-slate-900">
                  {r.komponen}
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {r.kategori && <Tag tone="violet">{r.kategori}</Tag>}
                  <Pill state={r.state} />
                </div>
              </div>
            </div>
            <Stat label="Predikat terisi" done={r.done} expected={r.total} />
            <MissingChips items={r.missing} title="Siswa belum diisi" />
          </div>
        </Modal>
      )}
    </>
  );
}

function MapelRow({ r, ujianId }) {
  const [open, setOpen] = useState(false);

  const guruTone = r.noPlot
    ? r.isFallback
      ? "text-[#4f46e5]"
      : "text-rose-600"
    : "text-slate-500";

  const mini = (label, done, expected, blocked) => (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-600">
      <Dot state={blocked ? "na" : stateOf(done, expected)} />
      {label}{" "}
      <span className="tabular-nums text-slate-400">
        {blocked ? "-" : `${pct(done, expected)}%`}
      </span>
    </span>
  );

  const ujianEmpty = r.uApplies
    ? ""
    : ujianId
      ? "Tidak berlaku untuk kelas ini"
      : "Belum ada ujian dipilih";

  return (
    <>
      <ListCard
        name={r.mapel}
        title={r.mapel}
        tags={<Pill state={r.state} />}
        subtitle={
          <>
            {r.guru}
            {r.isFallback && (
              <span className="text-slate-400"> · {r.fallbackLabel}</span>
            )}
          </>
        }
        subtitleTone={guruTone}
        right={
          <>
            <div className="flex items-center gap-3">
              {mini("F", r.fDone, r.fExpected, r.noTp)}
              {mini("S", r.sDone, r.sExpected, r.noLm)}
              {mini("U", r.uDone, r.uExpected, !r.uApplies)}
            </div>
            <span className="text-[12px] text-slate-400">
              {r.missing.length > 0
                ? `${r.missing.length} siswa perlu dilengkapi`
                : "Semua siswa lengkap"}
            </span>
          </>
        }
        onClick={() => setOpen(true)}
      />
      {open && (
        <Modal onClose={() => setOpen(false)} label={`Detail ${r.mapel}`}>
          <div className="space-y-5">
            <div className="flex items-start gap-4 pr-8">
              <Avatar name={r.mapel} large />
              <div className="min-w-0">
                <h3 className="text-lg font-semibold leading-snug text-slate-900">
                  {r.mapel}
                </h3>
                <p className={`mt-1 text-[12.5px] ${guruTone}`}>
                  {r.guru}
                  {r.isFallback && (
                    <span className="text-slate-400"> · {r.fallbackLabel}</span>
                  )}
                </p>
                <div className="mt-2">
                  <Pill state={r.state} />
                </div>
              </div>
            </div>

            <div className="grid gap-4 rounded-xl bg-[#eef2ff] p-4 sm:grid-cols-3">
              <Stat
                label="Formatif"
                done={r.fDone}
                expected={r.fExpected}
                note={`${r.tpCount} TP`}
                emptyText={r.noTp ? "TP belum dibuat" : ""}
                emptyTone="text-rose-600"
              />
              <Stat
                label="Sumatif"
                done={r.sDone}
                expected={r.sExpected}
                note={`${r.lmCount} LM`}
                emptyText={r.noLm ? "Lingkup materi belum dibuat" : ""}
                emptyTone="text-rose-600"
              />
              <Stat
                label="Ujian"
                done={r.uDone}
                expected={r.uExpected}
                emptyText={ujianEmpty}
              />
            </div>

            <MissingChips items={r.missing} title="Siswa perlu dilengkapi" />
          </div>
        </Modal>
      )}
    </>
  );
}

function CapaianCard({ i }) {
  return (
    <ListCard
      name={i.mapel}
      title={i.mapel}
      tags={<Pill state={i.state} />}
      subtitle={
        i.tinggi && i.rendah
          ? "Capaian tinggi dan rendah sudah terisi"
          : !i.tinggi && !i.rendah
            ? "Capaian tinggi dan rendah belum diisi"
            : i.tinggi
              ? "Capaian rendah belum diisi"
              : "Capaian tinggi belum diisi"
      }
      subtitleTone={i.tinggi && i.rendah ? "text-emerald-600" : "text-rose-600"}
      right={
        <div className="flex items-center gap-3 text-[12.5px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Dot state={i.tinggi ? "ok" : "empty"} />
            Tinggi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Dot state={i.rendah ? "ok" : "empty"} />
            Rendah
          </span>
        </div>
      }
    />
  );
}

function TahfizhPanel({ t, loading, filter }) {
  if (!t) return <Skeleton />;
  const onlyIssues = filter === "belum";

  const cards = [
    {
      key: "predikat",
      title: "Nilai tahfizh",
      big: t.predikat.total ? `${t.predikat.percent}%` : "-",
      sub: t.predikat.total
        ? `${t.predikat.done} dari ${t.predikat.total} predikat`
        : "Belum ada komponen",
    },
    {
      key: "tahsin",
      title: "Nilai tahsin",
      big: t.nilaiTahsin.total
        ? `${t.nilaiTahsin.done}/${t.nilaiTahsin.total}`
        : "-",
      sub: "siswa sudah punya nilai",
    },
    {
      key: "catTahsin",
      title: "Catatan tahsin",
      big: t.catatanTahsin.total
        ? `${t.catatanTahsin.done}/${t.catatanTahsin.total}`
        : "-",
      sub: "siswa sudah punya catatan",
    },
    {
      key: "catTahfizh",
      title: "Catatan tahfizh",
      big: t.catatanTahfizh.total
        ? `${t.catatanTahfizh.done}/${t.catatanTahfizh.total}`
        : "-",
      sub: "siswa sudah punya catatan",
    },
  ];

  const komponenShown = t.komponenRows.filter(
    (r) => !onlyIssues || r.state !== "ok",
  );

  return (
    <div
      className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}
    >
      <section
        className={`flex flex-col items-center gap-5 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-6 ${CARD}`}
      >
        <Ring percent={t.overall.percent} state={t.overall.state}>
          <span className="text-2xl font-semibold tabular-nums text-slate-900">
            {t.overall.percent}%
          </span>
        </Ring>
        <div className="w-full min-w-0 text-center sm:flex-1 sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start">
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
              {t.ready ? "Rapor tahfizh siap" : "Rapor tahfizh belum siap"}
            </h2>
            <Pill state={t.overall.state} />
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            {t.siswaCount} siswa, {t.komponenCount} komponen tahfizh tingkat
            ini.
          </p>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.key} className={`p-4 ${CARD}`}>
            <p className="text-sm font-medium text-slate-600">{c.title}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {c.big}
            </p>
            <p className="text-xs text-slate-500">{c.sub}</p>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="px-1 text-lg font-semibold text-slate-900">
          Predikat per komponen
        </h2>
        {t.komponenRows.length === 0 && (
          <Notice>
            Belum ada komponen tahfizh untuk tingkat kelas ini. Tambahkan
            komponen dulu di menu rapor tahfizh.
          </Notice>
        )}
        {t.komponenRows.length > 0 && komponenShown.length === 0 && (
          <Notice>Semua predikat sudah lengkap.</Notice>
        )}
        {komponenShown.map((r) => (
          <KomponenRow key={r.id} r={r} />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="px-1 text-lg font-semibold text-slate-900">
          Catatan per siswa
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              label: "Nilai tahsin",
              row: t.nilaiTahsin,
              kosong: "Belum ada nilai",
            },
            {
              label: "Catatan tahsin",
              row: t.catatanTahsin,
              kosong: "Belum ada catatan",
            },
            {
              label: "Catatan tahfizh",
              row: t.catatanTahfizh,
              kosong: "Belum ada catatan",
            },
          ].map((grp) => (
            <div key={grp.label} className={`p-4 ${CARD}`}>
              <p className="text-sm font-semibold text-slate-800">
                {grp.label}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {grp.row.done}/{grp.row.total} siswa terisi
              </p>
              {grp.row.missing.length === 0 ? (
                <p className="mt-2 text-xs font-medium text-emerald-600">
                  Semua siswa sudah terisi
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {grp.row.missing.map((s) => (
                    <li
                      key={s.id}
                      className="truncate rounded-md bg-rose-50 px-2 py-1 text-xs text-rose-700"
                    >
                      {s.nama} · {grp.kosong}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-hidden>
      <div className={`h-40 ${CARD}`} />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((n) => (
          <div key={n} className={`h-28 ${CARD}`} />
        ))}
      </div>
      <div className={`h-24 ${CARD}`} />
      <div className={`h-24 ${CARD}`} />
    </div>
  );
}

function Notice({ children, tone = "default" }) {
  const tones = {
    default: "text-slate-500",
    warn: "text-[#3730a3]",
  };
  return (
    <div className={`p-6 text-center text-sm sm:p-10 ${CARD} ${tones[tone]}`}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Halaman                                                             */
/* ------------------------------------------------------------------ */

export default function StatusKelengkapanRaporPage() {
  const [me, setMe] = useState(undefined);
  const isAdmin = me?.role === "admin" || me?.role === "ict";
  const [tahun, setTahun] = useState(null);
  const [kelasList, setKelasList] = useState([]);
  const [kelasId, setKelasId] = useState("");
  const [ujianList, setUjianList] = useState([]);
  const [ujianId, setUjianId] = useState("");
  const [base, setBase] = useState(null);
  const [nilaiUjian, setNilaiUjian] = useState([]);
  const [report, setReport] = useState(null);
  const [initLoading, setInitLoading] = useState(true);
  const [baseLoading, setBaseLoading] = useState(false);
  const [ujianLoading, setUjianLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState("penilaian");
  const [filter, setFilter] = useState("semua");
  const [track, setTrack] = useState("akademik");
  const [tahfizh, setTahfizh] = useState(null);
  const [tahfizhLoading, setTahfizhLoading] = useState(false);

  /* 0. Auth store subscription */
  useEffect(() => {
    const read = () => {
      try {
        return getCurrentUser() ?? pb?.authStore?.record ?? null;
      } catch {
        return pb?.authStore?.record ?? null;
      }
    };
    setMe(read());
    const unsub = pb.authStore.onChange(() => setMe(read()));
    return () => unsub?.();
  }, []);

  /* 1. Tahun ajaran + kelas + ujian */
  useEffect(() => {
    if (!me) {
      if (me === null) setInitLoading(false);
      return;
    }
    let off = false;
    (async () => {
      setInitLoading(true);
      setError("");

      // Fetch + filter + sort dilakukan di server action.
      const res = await getStatusKelengkapanInit({
        userId: me.id,
        role: me.role,
      });
      if (off) return;

      if (res.error) {
        setError(res.error);
      } else {
        setTahun(res.tahun);
        setKelasList(res.kelasList);
        setUjianList(res.ujianList);
        setKelasId((prev) =>
          res.kelasList.some((k) => k.id === prev)
            ? prev
            : res.kelasList[0]?.id || "",
        );
      }

      if (!off) setInitLoading(false);
    })();
    return () => {
      off = true;
    };
  }, [me, reloadKey]);

  /* 2. Data penilaian + mata_pelajaran untuk kelas terpilih */
  useEffect(() => {
    if (!kelasId) {
      setBase(null);
      return;
    }
    let off = false;
    (async () => {
      setBaseLoading(true);

      // Fetch beberapa koleksi sekaligus dilakukan di server action.
      const res = await getStatusKelengkapanBase(kelasId);
      if (off) return;

      if (res.error) setError(res.error);
      else setBase(res.base);

      setBaseLoading(false);
    })();
    return () => {
      off = true;
    };
  }, [kelasId, reloadKey]);

  const kelas = kelasList.find((k) => k.id === kelasId) || null;
  const kelasTahun = kelas?.expand?.tahun_ajaran_id || null;
  const tahunAjaranId = ids(kelas?.tahun_ajaran_id)[0] || kelasTahun?.id || "";
  const kelasDiTahunAktif =
    !!tahun && !!kelas && ids(kelas.tahun_ajaran_id)[0] === tahun.id;

  const ujianOptions = useMemo(
    () =>
      kelas
        ? ujianList
            .filter((u) => JENIS_UJIAN_RAPOR.includes(u.jenis_ujian))
            .filter((u) => ujianBerlaku(u, kelas))
            .map((u) => ({
              value: u.id,
              label: ujianLabel(u),
              hint:
                u.status_akses === "buka" ? "Akses dibuka" : "Akses ditutup",
            }))
        : [],
    [ujianList, kelas],
  );

  useEffect(() => {
    setUjianId((prev) => {
      if (ujianOptions.some((o) => o.value === prev)) return prev;
      const buka = ujianList.find(
        (u) =>
          u.status_akses === "buka" &&
          ujianOptions.some((o) => o.value === u.id),
      );
      return buka?.id || ujianOptions[0]?.value || "";
    });
  }, [ujianOptions, ujianList]);

  /* 3. Nilai ujian */
  useEffect(() => {
    if (!ujianId || !kelasId) {
      setNilaiUjian([]);
      return;
    }
    let off = false;
    setUjianLoading(true);
    getStatusKelengkapanNilaiUjian({ ujianId, kelasId })
      .then((res) => {
        if (off) return;
        if (res.error) setError(res.error);
        else setNilaiUjian(res.nilaiUjian);
      })
      .catch((e) => !off && setError(e?.message || "Gagal memuat nilai ujian"))
      .finally(() => !off && setUjianLoading(false));
    return () => {
      off = true;
    };
  }, [ujianId, kelasId, reloadKey]);

  /* 4. Agregasi kelengkapan rapor untuk kelas + ujian terpilih */
  useEffect(() => {
    if (!base || !kelas || base.kelasId !== kelas.id) {
      setReport(null);
      return;
    }
    let off = false;
    const ujian = ujianList.find((u) => u.id === ujianId);
    (async () => {
      // Agregasi dilakukan di server action.
      const res = await getStatusKelengkapanReport({
        base,
        kelas,
        ujian,
        nilaiUjian,
      });
      if (off) return;
      if (res.error) setError(res.error);
      else setReport(res.report);
    })();
    return () => {
      off = true;
    };
  }, [base, kelas, ujianList, ujianId, nilaiUjian]);

  /* 5. Kelengkapan tahfizh (nilai tahsin, predikat, catatan) */
  useEffect(() => {
    if (track !== "tahfizh" || !kelasId || !tahunAjaranId) return;
    let off = false;
    (async () => {
      setTahfizhLoading(true);
      const res = await getStatusKelengkapanTahfizh({
        kelasId,
        tahunAjaranId,
      });
      if (off) return;
      if (res.error) setError(res.error);
      else setTahfizh(res.tahfizh);
      setTahfizhLoading(false);
    })();
    return () => {
      off = true;
    };
  }, [track, kelasId, tahunAjaranId, reloadKey]);

  const loadingKelas = initLoading || (!!kelasId && !report && !error);
  const refreshing = baseLoading || ujianLoading;

  const sections = report
    ? [
        {
          key: "penilaian",
          title: "Penilaian",
          sec: report.penilaian,
          big: report.penilaian.total ? `${report.penilaian.percent}%` : "-",
          sub: report.penilaian.total
            ? `${report.penilaian.done} dari ${report.penilaian.total} nilai`
            : "Belum ada data",
          todo: `${report.penilaian.issues} mapel perlu dilengkapi`,
        },
        {
          key: "cap",
          title: "Capaian kompetensi",
          sec: report.cap,
          big: report.cap.total
            ? `${report.cap.done}/${report.cap.total}`
            : "-",
          sub: "mapel sudah lengkap",
          todo: `${report.cap.issues} mapel belum lengkap`,
        },
        {
          key: "cat",
          title: "Catatan siswa",
          sec: report.cat,
          big: report.cat.total
            ? `${report.cat.done}/${report.cat.total}`
            : "-",
          sub: "siswa sudah punya catatan",
          todo: `${report.cat.issues} siswa belum punya`,
        },
      ]
    : [];

  const overall = report
    ? Math.floor(
        sections.reduce((a, s) => a + s.sec.percent, 0) / sections.length,
      )
    : 0;

  const todoList = report
    ? [
        report.penilaian.rows.length === 0 && "belum ada mapel untuk kelas ini",
        report.penilaian.issues > 0 &&
          `${report.penilaian.issues} mapel penilaian`,
        report.cap.issues > 0 &&
          `${report.cap.issues} mapel capaian kompetensi`,
        report.cat.issues > 0 && `${report.cat.issues} catatan siswa`,
      ].filter(Boolean)
    : [];

  const onlyIssues = filter === "belum";
  const rowsShown = report
    ? report.penilaian.rows.filter((r) => !onlyIssues || r.state !== "ok")
    : [];
  const capShown = report
    ? report.cap.items.filter((i) => !onlyIssues || i.state !== "ok")
    : [];
  const catShown = report ? (onlyIssues ? report.cat.missing : base.siswa) : [];
  const missingIds = new Set((report?.cat.missing || []).map((s) => s.id));

  const notice = (() => {
    if (!me || initLoading || kelasId || error) return null;
    if (!tahun) {
      return (
        <Notice tone="warn">
          <p className="font-medium text-[#3730a3]">
            Belum ada tahun ajaran aktif.
          </p>
          <p className="mt-1">
            Minta admin/ICT menandai salah satu tahun ajaran dengan{" "}
            <code className="rounded bg-[#eef2ff] px-1">is_aktif = true</code>.
          </p>
        </Notice>
      );
    }
    return (
      <Notice>
        Kamu belum terdaftar sebagai walikelas atau pendamping di kelas mana
        pun.
      </Notice>
    );
  })();

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Kelengkapan rapor{kelas ? ` ${kelas.nama_kelas}` : ""}
            </h1>
            {kelas && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-500">
                <span className="break-words">
                  {kelas.expand?.walikelas_id?.nama_lengkap
                    ? `Wali kelas ${kelas.expand.walikelas_id.nama_lengkap}`
                    : "Wali kelas belum diatur"}
                  {report ? `, ${report.siswaCount} siswa` : ""}
                  {kelasTahun ? `, tahun ajaran ${tahunLabel(kelasTahun)}` : ""}
                </span>
                {!kelasDiTahunAktif && tahun && (
                  <Tag tone="violet">Bukan tahun aktif</Tag>
                )}
              </div>
            )}
          </div>

          {kelas && (
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              <Segmented
                value={track}
                onChange={setTrack}
                options={[
                  { value: "akademik", label: "Akademik" },
                  { value: "tahfizh", label: "Tahfizh" },
                ]}
              />
              {/* Pemilih kelas hanya untuk admin/ICT. Guru walas & pendamping
                  otomatis memakai kelas yang terikat dengan akunnya. */}
              {isAdmin && kelasList.length > 1 && (
                <Select
                  label="Kelas"
                  className="w-full sm:w-56"
                  value={kelasId}
                  onChange={setKelasId}
                  options={kelasList.map((k) => {
                    const t = k.expand?.tahun_ajaran_id;
                    const aktif = tahun && t?.id === tahun.id;
                    return {
                      value: k.id,
                      label: k.nama_kelas || "(tanpa nama)",
                      hint: t
                        ? `${tahunLabel(t)}${aktif ? " · aktif" : ""}`
                        : undefined,
                    };
                  })}
                />
              )}
              <div className="flex items-end gap-2">
                <Select
                  label={track === "tahfizh" ? "Tahun ajaran" : "Ujian"}
                  className="min-w-0 flex-1 sm:w-64 sm:flex-none"
                  value={track === "tahfizh" ? "" : ujianId}
                  onChange={setUjianId}
                  options={track === "tahfizh" ? [] : ujianOptions}
                  disabled={!ujianOptions.length || track === "tahfizh"}
                  placeholder={
                    track === "tahfizh"
                      ? kelasTahun
                        ? tahunLabel(kelasTahun)
                        : "Tahun ajaran belum diatur"
                      : "Belum ada ujian"
                  }
                />
                <button
                  type="button"
                  onClick={() => setReloadKey((n) => n + 1)}
                  disabled={initLoading || refreshing}
                  aria-label="Muat ulang data"
                  title="Muat ulang"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-[0_2px_10px_rgba(79,70,229,0.08)] ring-1 ring-[#e2e8f0] transition hover:text-[#4f46e5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] disabled:opacity-50"
                >
                  <IconRefresh
                    className={`h-4 w-4 ${initLoading || refreshing ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </div>
          )}
        </header>

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-[13px] text-red-800 ring-1 ring-red-100"
          >
            <span>{error}</span>
            <button
              type="button"
              className="shrink-0 font-medium underline"
              onClick={() => {
                setError("");
                setReloadKey((n) => n + 1);
              }}
            >
              Coba lagi
            </button>
          </div>
        )}

        {me === null && <Notice>Silakan login terlebih dahulu.</Notice>}

        {me && loadingKelas && <Skeleton />}

        {notice}

        {track === "tahfizh" &&
          kelasId &&
          (tahfizh ? (
            <TahfizhPanel
              t={tahfizh}
              loading={tahfizhLoading}
              filter={filter}
            />
          ) : tahfizhLoading ? (
            <Skeleton />
          ) : (
            <Notice>Pilih kelas untuk melihat kelengkapan tahfizh.</Notice>
          ))}

        {track === "akademik" && report && (
          <div
            className={`space-y-6 transition-opacity ${refreshing ? "opacity-60" : ""}`}
          >
            <section
              className={`flex flex-col items-center gap-5 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-6 ${CARD}`}
            >
              <Ring percent={overall} state={report.state}>
                <span className="text-2xl font-semibold tabular-nums text-slate-900">
                  {overall}%
                </span>
              </Ring>
              <div className="w-full min-w-0 text-center sm:flex-1 sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start">
                  <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
                    {report.ready
                      ? "Rapor siap dicetak"
                      : "Rapor belum siap dicetak"}
                  </h2>
                  <Pill state={report.state} />
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {report.ready
                    ? "Semua penilaian, capaian kompetensi, dan catatan siswa sudah lengkap."
                    : `Yang perlu dilengkapi: ${todoList.join(", ")}.`}
                </p>
              </div>
            </section>

            <div className="grid gap-3 sm:grid-cols-3">
              {sections.map((s) => {
                const active = tab === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setTab(s.key)}
                    aria-pressed={active}
                    className={`p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] ${CARD} ring-1 ${
                      active
                        ? "ring-2 ring-[#4f46e5]"
                        : "ring-transparent hover:ring-[#c7d2fe]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-600">
                        {s.title}
                      </span>
                      <StateBadge state={s.sec.state} className="h-6 w-6" />
                    </div>
                    <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
                      {s.big}
                    </p>
                    <p className="text-xs text-slate-500">{s.sub}</p>
                    <div className="mt-3">
                      <Bar percent={s.sec.percent} state={s.sec.state} />
                    </div>
                    <p
                      className={`mt-2 text-xs ${
                        s.sec.state === "ok"
                          ? "text-emerald-600"
                          : "text-slate-500"
                      }`}
                    >
                      {s.sec.state === "ok" ? "Sudah lengkap" : s.todo}
                    </p>
                  </button>
                );
              })}
            </div>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <h2 className="text-lg font-semibold text-slate-900">
                  {tab === "penilaian"
                    ? "Penilaian per mapel"
                    : tab === "cap"
                      ? "Capaian kompetensi per mapel"
                      : "Catatan per siswa"}
                </h2>
                <Segmented
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: "semua", label: "Semua" },
                    { value: "belum", label: "Perlu dilengkapi" },
                  ]}
                />
              </div>

              {tab === "penilaian" && (
                <div className="space-y-3">
                  {report.penilaian.rows.length === 0 && (
                    <Notice>
                      Tidak ada mapel yang cocok untuk tingkat kelas ini.
                    </Notice>
                  )}
                  {report.penilaian.rows.length > 0 &&
                    rowsShown.length === 0 && (
                      <Notice>Semua mapel sudah lengkap.</Notice>
                    )}
                  {rowsShown.map((r) => (
                    <MapelRow
                      key={`${r.id}-${ujianId}`}
                      r={r}
                      ujianId={ujianId}
                    />
                  ))}
                </div>
              )}

              {tab === "cap" && (
                <div className="space-y-3">
                  {report.cap.items.length === 0 && (
                    <Notice>
                      Tidak ada mapel yang cocok untuk tingkat kelas ini.
                    </Notice>
                  )}
                  {report.cap.items.length > 0 && capShown.length === 0 && (
                    <Notice>Semua capaian kompetensi sudah lengkap.</Notice>
                  )}
                  {capShown.map((i) => (
                    <CapaianCard key={i.id} i={i} />
                  ))}
                </div>
              )}

              {tab === "cat" && (
                <div className="space-y-3">
                  {base.siswa.length === 0 && (
                    <Notice>Belum ada siswa di kelas ini.</Notice>
                  )}
                  {base.siswa.length > 0 && catShown.length === 0 && (
                    <Notice>Semua siswa sudah punya catatan.</Notice>
                  )}
                  {catShown.map((s) => {
                    const missing = missingIds.has(s.id);
                    return (
                      <ListCard
                        key={s.id}
                        name={s.nama_siswa}
                        title={s.nama_siswa}
                        subtitle={
                          missing ? "Belum ada catatan" : "Sudah ada catatan"
                        }
                        subtitleTone={
                          missing ? "text-rose-600" : "text-emerald-600"
                        }
                        right={
                          <Pill state={missing ? "empty" : "ok"}>
                            {missing ? "Belum ada" : "Lengkap"}
                          </Pill>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </section>

            <p className="text-xs leading-relaxed text-slate-500">
              Daftar mapel mengikuti <code>target_tingkat</code> dan{" "}
              <code>spesifik_kelas_id</code> pada koleksi mata pelajaran, dan
              hanya kategori <code>umum</code> yang dihitung. Nama mapel diambil
              dari field <code>Label</code> (fallback ke <code>nama_mapel</code>
              ). Formatif dihitung per siswa x TP; kolom bernilai -1 dilewati.
              Sumatif dihitung per siswa x lingkup materi. Nilai ujian dihitung
              dari ujian yang dipilih. Capaian kompetensi lengkap jika capaian
              tinggi dan rendah sama-sama terisi. Mapel yang belum diploting
              menampilkan walikelas/pendamping sebagai penanggung jawab.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
