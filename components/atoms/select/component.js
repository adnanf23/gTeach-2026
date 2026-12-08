"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const Chevron = ({ open }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
      open ? "rotate-180" : ""
    }`}
  >
    <path
      d="M5 7.5l5 5 5-5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const Check = () => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
    className="h-4 w-4 shrink-0"
  >
    <path
      d="M4.5 10.5l3.5 3.5 7.5-8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const toText = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(toText).join("");
  if (isValidElement(node)) return toText(node.props?.children);
  return "";
};

const bacaOpsi = (children) => {
  const hasil = [];
  Children.forEach(children, (anak) => {
    if (!isValidElement(anak)) return;
    if (anak.type === "optgroup") {
      Children.forEach(anak.props?.children, (sub) => {
        if (isValidElement(sub) && sub.type === "option") hasil.push(sub);
      });
      return;
    }
    if (anak.type === "option") hasil.push(anak);
  });
  return hasil.map((o) => ({
    value: String(o.props.value ?? ""),
    label: toText(o.props.children),
    disabled: !!o.props.disabled,
  }));
};

// Aksen dropdown mengikuti dashboard: indigo untuk admin/guru,
// hitam untuk halaman ICT.
const TONES = {
  brand: {
    selected: "bg-indigo-600 font-semibold text-white",
    hover: "bg-indigo-50 text-slate-800",
    ring: "focus:ring-indigo-400",
  },
  neutral: {
    selected: "bg-gray-900 font-semibold text-white",
    hover: "bg-gray-100 text-gray-900",
    ring: "focus:ring-gray-400",
  },
};

export default function Select({
  value,
  onChange,
  className,
  children,
  disabled,
  id,
  name,
  required,
  tone = "brand",
  "aria-label": ariaLabel,
  placeholder = "Pilih…",
  searchable,
  ...rest
}) {
  const t = TONES[tone] || TONES.brand;
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(-1);
  const [kotak, setKotak] = useState(null);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const selectedRef = useRef(null);

  const opsi = useMemo(() => bacaOpsi(children), [children]);
  const dipilih =
    opsi.find((o) => o.value === String(value ?? "")) ||
    opsi.find((o) => !o.disabled) ||
    opsi[0] ||
    null;

  const bisaCari = searchable ?? opsi.length > 7;

  const tampil = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return opsi;
    return opsi.filter((o) => o.label.toLowerCase().includes(s));
  }, [opsi, q]);

  const buka = () => {
    setQ("");
    setCursor(tampil.findIndex((o) => o.value === dipilih?.value));
    setOpen(true);
  };

  const tutup = () => {
    setQ("");
    setCursor(-1);
    setOpen(false);
  };

  const ukur = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const lebar = Math.min(r.width, window.innerWidth - 16);
    // Jaga panel tetap di dalam layar (penting di layar kecil).
    const kiri = Math.min(Math.max(r.left, 8), window.innerWidth - lebar - 8);

    // Ruang yang benar-benar tersedia di bawah & di atas tombol. Panel dibuka
    // ke arah yang punya ruang lebih banyak, lalu tingginya dibatasi supaya
    // opsi terakhir selalu bisa dicapai (bukan terpotong tepi layar/modal).
    const bawah = window.innerHeight - r.bottom - 12;
    const atas = r.top - 12;
    const bukaKeAtas = bawah < 180 && atas > bawah;
    setKotak({
      kiri,
      lebar,
      atas: bukaKeAtas ? null : r.bottom + 6,
      bawah: bukaKeAtas ? window.innerHeight - r.top + 6 : null,
      maxTinggi: Math.max(140, Math.min(288, bukaKeAtas ? atas : bawah)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    ukur();
    // Scroll di dalam panel tidak boleh menggeser panel itu sendiri —
    // hanya scroll halaman/induk yang perlu hitung ulang posisi.
    const onMove = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      ukur();
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, ukur]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (
        !wrapRef.current?.contains(e.target) &&
        !panelRef.current?.contains(e.target)
      ) {
        tutup();
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      selectedRef.current?.scrollIntoView({ block: "nearest" });
      if (bisaCari) inputRef.current?.focus();
    }, 30);
    return () => clearTimeout(t);
  }, [open, bisaCari]);

  const pilih = (o) => {
    if (!o || o.disabled) return;
    tutup();
    btnRef.current?.classList.remove("ring-2", "ring-rose-400");
    if (String(o.value) !== String(value ?? "")) {
      // Tiru event select native supaya handler form (e.target.name/value)
      // tetap bekerja tanpa perubahan di halaman pemanggil.
      onChange?.({
        target: { name, value: o.value },
        currentTarget: { name, value: o.value },
      });
    }
  };

  const geser = (arah) => {
    if (!tampil.length) return;
    let i = cursor;
    for (let n = 0; n < tampil.length; n += 1) {
      i = (i + arah + tampil.length) % tampil.length;
      if (!tampil[i].disabled) {
        setCursor(i);
        break;
      }
    }
  };

  const onKeyDown = (e) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
        e.preventDefault();
        if (!disabled) buka();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      tutup();
      btnRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      geser(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      geser(-1);
    } else if (e.key === "Tab") {
      tutup();
    }
  };

  // Select native tak terlihat: menjaga partisipasi form (name + required)
  // tetap identik dengan <select> bawaan tanpa mengubah validasi di halaman.
  const selectAsli = name ? (
    <select
      name={name}
      value={String(value ?? "")}
      onChange={(e) =>
        onChange?.({
          target: { name, value: e.target.value },
          currentTarget: { name, value: e.target.value },
        })
      }
      onInvalid={() => {
        btnRef.current?.classList.add("ring-2", "ring-rose-400");
        btnRef.current?.focus();
      }}
      required={required}
      disabled={disabled}
      tabIndex={-1}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
    >
      {opsi.map((o, i) => (
        <option key={`${o.value}-${i}`} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  ) : null;

  const panel =
    open &&
    kotak &&
    typeof document !== "undefined" &&
    createPortal(
      <div
        ref={panelRef}
        role="listbox"
        aria-label={ariaLabel}
        style={{
          position: "fixed",
          left: kotak.kiri,
          ...(kotak.atas != null
            ? { top: kotak.atas }
            : { bottom: kotak.bawah }),
          width: kotak.lebar,
          maxWidth: "calc(100vw - 16px)",
          maxHeight: kotak.maxTinggi,
        }}
        className="z-[120] flex flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {bisaCari && (
          <div className="border-b border-slate-100 p-2">
            <input
              ref={inputRef}
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Cari…"
              className={`h-9 w-full rounded-xl bg-slate-50 px-3 text-sm text-slate-700 ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${t.ring}`}
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
          {tampil.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-slate-400">
              Tidak ada pilihan yang cocok.
            </div>
          ) : (
            tampil.map((o, i) => {
              const aktif = o.value === dipilih?.value;
              return (
                <button
                  key={`${o.value}-${i}`}
                  type="button"
                  role="option"
                  aria-selected={aktif}
                  disabled={o.disabled}
                  ref={aktif ? selectedRef : undefined}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => pilih(o)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-colors ${
                    aktif
                      ? t.selected
                      : o.disabled
                        ? "cursor-not-allowed text-slate-300"
                        : i === cursor
                          ? t.hover
                          : "text-slate-700"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {aktif && <Check />}
                </button>
              );
            })
          )}
        </div>
      </div>,
      document.body,
    );

  return (
    <div ref={wrapRef} className="relative">
      {selectAsli}
      <button
        ref={btnRef}
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => (open ? tutup() : buka())}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        {...rest}
        className={`flex w-full cursor-pointer items-center gap-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
          className || ""
        }`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${dipilih ? "" : "text-slate-400"}`}
        >
          {dipilih?.label || placeholder}
        </span>
        <Chevron open={open} />
      </button>
      {panel}
    </div>
  );
}
