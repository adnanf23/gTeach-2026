"use client";

import { db } from "@/lib/db";
import { getIctMapel, getIctMapelItem } from "@/actions/ict-mapel.action";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { namaFile } from "@/lib/nama-file";

/* ═══════════════════════════════════════════════════════════════
   KONSTANTA
   ═══════════════════════════════════════════════════════════════ */

const TINGKAT_OPTIONS = ["1", "2", "3", "4", "5", "6"];
const KATEGORI_OPTIONS = [
  { value: "umum", label: "Umum" },
  { value: "tahfizh", label: "Tahfizh" },
  { value: "vocab", label: "Vocab" },
];
const TEMPLATE_HEADERS = [
  "nama_mapel",
  "kode_mapel",
  "target_tingkat",
  "kategori",
  "kelas",
  "Label",
];

function cn(...c) {
  return c.filter(Boolean).join(" ");
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function emptyForm() {
  return {
    id: null,
    nama_mapel: "",
    kode_mapel: "",
    target_tingkat: [],
    kategori: "",
    spesifik_kelas_id: [],
    Label: "",
  };
}

function firstErrorMessage(err) {
  const data = err?.data?.data;
  if (data) {
    const firstKey = Object.keys(data)[0];
    if (firstKey) return data[firstKey]?.message || "Data tidak valid.";
  }
  return err?.message || "Terjadi kesalahan. Coba lagi.";
}

function kategoriLabel(value) {
  if (!value) return "";
  return KATEGORI_OPTIONS.find((k) => k.value === value)?.label || value;
}

// ------------------------------------------------------------------
// Parser + validator untuk file import
// ------------------------------------------------------------------
function parseImportRows(rawRows, kelasList, existingCodes) {
  const kelasByName = new Map(
    kelasList.map((k) => [k.nama_kelas.trim().toLowerCase(), k.id]),
  );
  const valid = [];
  const errors = [];
  const seenCodes = new Map();
  let skipped = 0;

  rawRows.forEach((row, idx) => {
    const nomorBaris = idx + 2;

    const nama_mapel = String(row.nama_mapel ?? row["Nama Mapel"] ?? "").trim();
    const kode_mapel = String(row.kode_mapel ?? row["Kode Mapel"] ?? "")
      .trim()
      .toUpperCase();
    const tingkatRaw = String(
      row.target_tingkat ?? row["Target Tingkat"] ?? "",
    ).trim();
    const kategoriRaw = String(row.kategori ?? row["Kategori"] ?? "")
      .trim()
      .toLowerCase();
    const kelasRaw = String(
      row.kelas ?? row["Kelas"] ?? row["Kelas Terkait"] ?? "",
    ).trim();
    const Label = String(row.Label ?? row["Label"] ?? "").trim();

    if (nama_mapel.startsWith("#")) {
      skipped++;
      return;
    }
    if (!nama_mapel && !kode_mapel && !tingkatRaw && !kelasRaw) {
      skipped++;
      return;
    }

    const messages = [];

    if (!nama_mapel) messages.push("nama_mapel kosong");
    if (!kode_mapel) messages.push("kode_mapel kosong");

    const target_tingkat = tingkatRaw
      .split(",")
      .map((t) => t.trim())
      .filter((t) => TINGKAT_OPTIONS.includes(t));
    if (target_tingkat.length === 0) {
      messages.push("target_tingkat tidak valid (isi 1–6, pisah dengan koma)");
    }

    const kategori = KATEGORI_OPTIONS.some((k) => k.value === kategoriRaw)
      ? kategoriRaw
      : "";

    const kelasNames = kelasRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const kelasIds = [];
    const notFound = [];
    kelasNames.forEach((name) => {
      const id = kelasByName.get(name.toLowerCase());
      if (id) kelasIds.push(id);
      else notFound.push(name);
    });
    if (notFound.length > 0) {
      messages.push(`kelas tidak ditemukan: ${notFound.join(", ")}`);
    }

    if (kode_mapel) {
      if (seenCodes.has(kode_mapel)) {
        messages.push(
          `kode "${kode_mapel}" duplikat di file (lihat baris ${seenCodes.get(kode_mapel)})`,
        );
      } else {
        seenCodes.set(kode_mapel, nomorBaris);
      }
      if (existingCodes.has(kode_mapel)) {
        messages.push(`kode "${kode_mapel}" sudah dipakai di database`);
      }
    }

    if (messages.length > 0) {
      errors.push({
        row: nomorBaris,
        kode: kode_mapel || "—",
        nama: nama_mapel || "—",
        messages,
      });
      return;
    }

    valid.push({
      row: nomorBaris,
      nama_mapel,
      kode_mapel,
      target_tingkat,
      kategori,
      Label,
      kelasNames,
      payload: {
        nama_mapel,
        kode_mapel,
        target_tingkat,
        kategori,
        spesifik_kelas_id: kelasIds,
        Label,
      },
    });
  });

  return { valid, errors, skipped, total: rawRows.length };
}

/* ═══════════════════════════════════════════════════════════════
   KOMPONEN UI LOKAL — struktur mengikuti halaman Ploting Guru
   ═══════════════════════════════════════════════════════════════ */

const ICON_PATHS = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  edit: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  x: <path d="M18 6 6 18M6 6l12 12" />,
  book: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
    </>
  ),
  alert: (
    <>
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    </>
  ),
};

function Icon({ name, className = "h-4 w-4" }) {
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
      {ICON_PATHS[name]}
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

const fieldClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 shadow-sm transition focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-500/20";

function ToolbarBtn({ onClick, children, variant = "default", disabled }) {
  const styles =
    variant === "primary"
      ? "bg-accent-600 text-white shadow-sm hover:bg-accent-700"
      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        styles,
      )}
    >
      {children}
    </button>
  );
}

function KelasToolbarButtons({ onTambah, onTemplate, onImport, onExport }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToolbarBtn variant="primary" onClick={onTambah}>
        <Icon name="plus" className="h-3.5 w-3.5" />
        Tambah Mapel
      </ToolbarBtn>
      <ToolbarBtn onClick={onTemplate}>Template</ToolbarBtn>
      <ToolbarBtn onClick={onImport}>Import</ToolbarBtn>
      <ToolbarBtn onClick={onExport}>Export</ToolbarBtn>
    </div>
  );
}

function LoadingState({ label }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-32 text-slate-400">
      <Spinner className="h-9 w-9 text-accent-600" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </span>
      {children}
    </label>
  );
}

function Modal({ children, onClose, narrow }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:px-4">
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl",
          narrow ? "sm:max-w-sm" : "sm:max-w-lg",
        )}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════════════════════════ */

export default function MataPelajaranPage() {
  const [mapelList, setMapelList] = useState([]);
  const [kelasList, setKelasList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorBase, setErrorBase] = useState("");

  const [search, setSearch] = useState("");

  // Halaman yang sama dipakai dashboard ICT dan admin: beda hanya aksen.
  const [tema] = useState(() =>
    typeof window !== "undefined" &&
    window.location.pathname.split("/")[1] === "admin"
      ? "theme-blue"
      : "theme-black",
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [kelasSearch, setKelasSearch] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [importPreview, setImportPreview] = useState(null);
  const [importProgress, setImportProgress] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const fileInputRef = useRef(null);

  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const isEditing = Boolean(form.id);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorBase("");
    // Baca data (mapel + kelas) dilakukan di server action.
    const res = await getIctMapel();
    if (res.error) {
      setErrorBase(
        "Gagal memuat data. Pastikan PocketBase berjalan dan kamu sudah login.",
      );
    } else {
      setMapelList(res.mapelList);
      setKelasList(res.kelasList);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredMapel = useMemo(() => {
    let list = mapelList;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (m) =>
          (m.nama_mapel || "").toLowerCase().includes(q) ||
          (m.kode_mapel || "").toLowerCase().includes(q) ||
          (m.Label || "").toLowerCase().includes(q),
      );
    }
    return list;
  }, [mapelList, search]);

  // Dikelompokkan per kategori — mengikuti pola daftar ploting guru.
  const groups = useMemo(() => {
    const order = KATEGORI_OPTIONS.map((k) => k.value);
    const buckets = new Map();
    filteredMapel.forEach((m) => {
      const key = m.kategori && order.includes(m.kategori) ? m.kategori : "";
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(m);
    });
    return [...buckets.entries()]
      .sort((a, b) => {
        if (a[0] === "") return 1;
        if (b[0] === "") return -1;
        return order.indexOf(a[0]) - order.indexOf(b[0]);
      })
      .map(([key, items]) => ({
        key,
        label: key ? kategoriLabel(key) : "Tanpa kategori",
        items,
      }));
  }, [filteredMapel]);

  const stats = useMemo(
    () => [
      { label: "Total mapel", value: mapelList.length },
      ...KATEGORI_OPTIONS.map((k) => ({
        label: k.label,
        value: mapelList.filter((m) => m.kategori === k.value).length,
      })),
    ],
    [mapelList],
  );

  const openCreate = () => {
    setForm(emptyForm());
    setFormError("");
    setKelasSearch("");
    setModalOpen(true);
  };

  const openEdit = (m) => {
    setForm({
      id: m.id,
      nama_mapel: m.nama_mapel || "",
      kode_mapel: m.kode_mapel || "",
      target_tingkat: m.target_tingkat || [],
      kategori: m.kategori || "",
      spesifik_kelas_id: Array.isArray(m.spesifik_kelas_id)
        ? m.spesifik_kelas_id
        : m.spesifik_kelas_id
          ? [m.spesifik_kelas_id]
          : [],
      Label: m.Label || "",
    });
    setFormError("");
    setKelasSearch("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  const toggleTingkat = (t) => {
    setForm((prev) => ({
      ...prev,
      target_tingkat: prev.target_tingkat.includes(t)
        ? prev.target_tingkat.filter((x) => x !== t)
        : [...prev.target_tingkat, t],
    }));
  };

  const toggleKategori = (value) => {
    setForm((prev) => ({
      ...prev,
      kategori: prev.kategori === value ? "" : value,
    }));
  };

  const toggleKelas = (id) => {
    setForm((prev) => ({
      ...prev,
      spesifik_kelas_id: prev.spesifik_kelas_id.includes(id)
        ? prev.spesifik_kelas_id.filter((x) => x !== id)
        : [...prev.spesifik_kelas_id, id],
    }));
  };

  const selectAllKelasByTingkat = (t) => {
    const idsForTingkat = kelasList
      .filter((k) => String(k.tingkat) === String(t))
      .map((k) => k.id);
    setForm((prev) => ({
      ...prev,
      spesifik_kelas_id: Array.from(
        new Set([...prev.spesifik_kelas_id, ...idsForTingkat]),
      ),
    }));
  };

  const clearKelasByTingkat = (t) => {
    const idsForTingkat = new Set(
      kelasList.filter((k) => String(k.tingkat) === String(t)).map((k) => k.id),
    );
    setForm((prev) => ({
      ...prev,
      spesifik_kelas_id: prev.spesifik_kelas_id.filter(
        (id) => !idsForTingkat.has(id),
      ),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!form.nama_mapel.trim() || !form.kode_mapel.trim()) {
      setFormError("Nama dan kode mata pelajaran wajib diisi.");
      return;
    }
    if (form.target_tingkat.length === 0) {
      setFormError("Pilih minimal satu target tingkat.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        nama_mapel: form.nama_mapel.trim(),
        kode_mapel: form.kode_mapel.trim().toUpperCase(),
        target_tingkat: form.target_tingkat,
        kategori: form.kategori || "",
        spesifik_kelas_id: form.spesifik_kelas_id,
        Label: form.Label?.trim() || "",
      };

      if (isEditing) {
        const updated = await db.update("mata_pelajaran", form.id, payload);
        const { item, error } = await getIctMapelItem(updated.id);
        if (error) throw new Error(error);
        setMapelList((prev) =>
          prev.map((m) => (m.id === item.id ? item : m)),
        );
        setToast("Mata pelajaran berhasil diperbarui.");
      } else {
        const created = await db.create("mata_pelajaran", payload);
        const { item, error } = await getIctMapelItem(created.id);
        if (error) throw new Error(error);
        setMapelList((prev) =>
          [...prev, item].sort((a, b) =>
            a.nama_mapel.localeCompare(b.nama_mapel),
          ),
        );
        setToast("Mata pelajaran berhasil ditambahkan.");
      }
      setModalOpen(false);
    } catch (err) {
      console.error(err);
      setFormError(firstErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await db.remove("mata_pelajaran", deleteTarget.id);
      setMapelList((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      setToast("Mata pelajaran berhasil dihapus.");
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      setToast(firstErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    const XLSX = await import("xlsx");
    const wsData = [
      TEMPLATE_HEADERS,
      ["Matematika", "MTK", "1,2,3", "umum", "", "Wajib"],
      ["Bahasa Indonesia", "BIN", "4,5,6", "", "", ""],
      ["Tahfizh Juz 30", "THF-30", "1,2,3", "tahfizh", "", "Muatan Lokal"],
      [
        "English (Internasional)",
        "ENG-INT",
        "1,2,3",
        "vocab",
        "Kelas 1 Internasional, Kelas 2 Internasional",
        "Pilihan",
      ],
      [
        "# Kosongkan kolom kelas jika mapel berlaku untuk SEMUA kelas di tingkat tsb.",
        "",
        "",
        "",
        "",
        "",
      ],
      [
        "# Kolom kategori: umum | tahfizh | vocab. Kosongkan jika tidak ada kategori.",
        "",
        "",
        "",
        "",
        "",
      ],
      [
        "# Kolom Label bersifat bebas (opsional), mis. Wajib / Pilihan / Muatan Lokal.",
        "",
        "",
        "",
        "",
        "",
      ],
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws["!cols"] = [
      { wch: 28 },
      { wch: 14 },
      { wch: 18 },
      { wch: 14 },
      { wch: 32 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, namaFile("template-mata-pelajaran"));
  };

  const handleExport = async () => {
    const XLSX = await import("xlsx-js-style");

    const rows = filteredMapel.map((m, i) => {
      const relatedKelas = m.expand?.spesifik_kelas_id
        ? Array.isArray(m.expand.spesifik_kelas_id)
          ? m.expand.spesifik_kelas_id
          : [m.expand.spesifik_kelas_id]
        : [];

      return {
        no: i + 1,
        kode: m.kode_mapel || "",
        nama: m.nama_mapel || "",
        label: m.Label || "",
        kategori: kategoriLabel(m.kategori) || "-",
        tingkat: (m.target_tingkat || [])
          .slice()
          .sort((a, b) => Number(a) - Number(b))
          .map((t) => `Tingkat ${t}`)
          .join(", "),
        kelas:
          relatedKelas.length === 0
            ? `Semua kelas tingkat ${(m.target_tingkat || []).join(", ")}`
            : relatedKelas.map((k) => k.nama_kelas).join(", "),
      };
    });

    const HEADERS = [
      "No",
      "Kode Mapel",
      "Nama Mapel",
      "Label",
      "Kategori",
      "Target Tingkat",
      "Kelas Khusus",
    ];
    const TITLE = "DAFTAR MATA PELAJARAN";
    const META = [
      `Diexport: ${new Date().toLocaleString("id-ID", {
        dateStyle: "long",
        timeStyle: "short",
      })}`,
      `Total: ${rows.length} mapel`,
    ].join("   •   ");

    const aoa = [
      [TITLE],
      [META],
      [],
      HEADERS,
      ...rows.map((r) => [
        r.no,
        r.kode,
        r.nama,
        r.label,
        r.kategori,
        r.tingkat,
        r.kelas,
      ]),
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: HEADERS.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: HEADERS.length - 1 } },
    ];

    ws["!cols"] = [
      { wch: 5 },
      { wch: 14 },
      { wch: 32 },
      { wch: 16 },
      { wch: 12 },
      { wch: 22 },
      { wch: 42 },
    ];

    ws["!rows"] = [{ hpt: 30 }, { hpt: 18 }, { hpt: 6 }, { hpt: 24 }];

    ws["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 3, c: 0 },
        e: { r: 3 + rows.length, c: HEADERS.length - 1 },
      }),
    };

    ws["!freeze"] = "A5";

    const range = XLSX.utils.decode_range(ws["!ref"]);

    // Semua warna → hitam monokrom
    const styleTitle = {
      font: { bold: true, sz: 15, color: { rgb: "111827" } },
      alignment: { horizontal: "center", vertical: "center" },
    };
    const styleMeta = {
      font: { italic: true, sz: 10, color: { rgb: "6B7280" } },
      alignment: { horizontal: "center", vertical: "center" },
    };
    const borderThin = {
      top: { style: "thin", color: { rgb: "E5E7EB" } },
      bottom: { style: "thin", color: { rgb: "E5E7EB" } },
      left: { style: "thin", color: { rgb: "E5E7EB" } },
      right: { style: "thin", color: { rgb: "E5E7EB" } },
    };
    const styleHeader = {
      font: { bold: true, sz: 11, color: { rgb: "FFFFFF" } },
      fill: { fgColor: { rgb: "111827" } }, // hitam
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
      border: {
        top: { style: "thin", color: { rgb: "000000" } },
        bottom: { style: "thin", color: { rgb: "000000" } },
        left: { style: "thin", color: { rgb: "000000" } },
        right: { style: "thin", color: { rgb: "000000" } },
      },
    };
    const styleCell = {
      font: { sz: 11, color: { rgb: "1F2937" } },
      alignment: { vertical: "center", wrapText: true },
      border: borderThin,
    };
    const styleCellCenter = {
      ...styleCell,
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
    };
    const styleKategori = {
      ...styleCellCenter,
      font: { sz: 11, bold: true, color: { rgb: "111827" } },
    };
    const styleLabel = {
      ...styleCellCenter,
      font: { sz: 11, bold: true, color: { rgb: "6D28D9" } },
    };
    const fillAlt = { fill: { fgColor: { rgb: "F1F5F9" } } };

    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = range.s.c; C <= range.e.c; C++) {
        const addr = XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[addr]) continue;

        if (R === 0) {
          ws[addr].s = styleTitle;
        } else if (R === 1) {
          ws[addr].s = styleMeta;
        } else if (R === 3) {
          ws[addr].s = styleHeader;
        } else if (R > 3) {
          const isAlt = (R - 4) % 2 === 1;
          const altPatch = isAlt ? fillAlt : {};

          if (C === 0 || C === 1) {
            ws[addr].s = { ...styleCellCenter, ...altPatch };
          } else if (C === 3) {
            ws[addr].s = { ...styleLabel, ...altPatch };
          } else if (C === 4) {
            ws[addr].s = { ...styleKategori, ...altPatch };
          } else {
            ws[addr].s = { ...styleCell, ...altPatch };
          }
        }
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Mata Pelajaran");
    XLSX.writeFile(wb, namaFile("mata-pelajaran", { tanggal: todayStr() }));
    setToast("Data mata pelajaran berhasil diexport.");
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (rawRows.length === 0) {
        setToast("File kosong atau format tidak sesuai template.");
        return;
      }

      const existingCodes = new Set(
        mapelList.map((m) => (m.kode_mapel || "").toUpperCase()),
      );
      const { valid, errors, skipped, total } = parseImportRows(
        rawRows,
        kelasList,
        existingCodes,
      );

      setImportResult(null);
      setImportPreview({
        fileName: file.name,
        valid,
        errors,
        skipped,
        total,
      });
    } catch (err) {
      console.error(err);
      setToast(err?.message || "Gagal membaca file.");
    }
  };

  const confirmImport = async () => {
    if (!importPreview || importPreview.valid.length === 0) return;

    const { valid, skipped } = importPreview;
    const failed = [];
    let success = 0;

    setImportProgress({ done: 0, total: valid.length });

    for (let i = 0; i < valid.length; i++) {
      const item = valid[i];
      try {
        await db.create("mata_pelajaran", item.payload);
        success++;
      } catch (err) {
        failed.push({
          row: item.row,
          kode: item.kode_mapel,
          messages: [firstErrorMessage(err)],
        });
      }
      setImportProgress({ done: i + 1, total: valid.length });
    }

    await loadData();
    setImportPreview(null);
    setImportProgress(null);
    setImportResult({ success, failed, skipped });
    setToast(
      `${success} mapel berhasil diimpor${
        failed.length ? `, ${failed.length} baris gagal` : ""
      }.`,
    );
  };

  const cancelImport = () => {
    setImportPreview(null);
    setImportProgress(null);
  };

  const renderMapelRow = (m) => {
    const relatedKelas = m.expand?.spesifik_kelas_id
      ? Array.isArray(m.expand.spesifik_kelas_id)
        ? m.expand.spesifik_kelas_id
        : [m.expand.spesifik_kelas_id]
      : [];
    const tingkat = (m.target_tingkat || [])
      .slice()
      .sort((a, b) => Number(a) - Number(b));

    return (
      <div key={m.id} className="px-4 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="rounded-md bg-accent-100 px-1.5 py-0.5 text-[11px] font-semibold text-accent-700">
                {m.kode_mapel}
              </span>
              <span className="text-sm font-medium text-slate-800">
                {m.nama_mapel}
              </span>
              {m.Label && (
                <span className="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800 ring-1 ring-slate-200">
                  {m.Label}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {relatedKelas.length === 0
                ? `Semua kelas tingkat ${tingkat.join(", ")}`
                : `${relatedKelas.length} kelas tertaut`}
            </p>
          </div>

          <div className="flex flex-shrink-0 items-center gap-1">
            <button
              onClick={() => openEdit(m)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
              aria-label={`Edit ${m.nama_mapel}`}
              title="Edit"
            >
              <Icon name="edit" />
            </button>
            <button
              onClick={() => setDeleteTarget(m)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              aria-label={`Hapus ${m.nama_mapel}`}
              title="Hapus"
            >
              <Icon name="trash" />
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {tingkat.map((t) => (
            <span
              key={t}
              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
            >
              Tingkat {t}
            </span>
          ))}
          {relatedKelas.map((k) => (
            <span
              key={k.id}
              className="rounded-full bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200"
            >
              {k.nama_kelas}
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className={`min-h-screen bg-slate-50 text-slate-800 ${tema}`}>
      <style>{`
        @keyframes toast-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes sheet-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:py-8">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-900 via-slate-800 to-slate-800 px-6 py-6 text-white shadow-[0_12px_30px_rgba(15,23,42,0.28)] sm:px-8 sm:py-7">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/5" />
          <div className="relative z-10">
            <p className="text-[15px] text-slate-300">Kurikulum</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              Mata Pelajaran
            </h1>
            <p className="mt-1 max-w-xl text-sm text-slate-300/90">
              Kelola daftar mata pelajaran, kategori, dan target tingkat.
            </p>
          </div>
        </div>

        {/* Ringkasan */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s, i) => (
            <div
              key={s.label}
              className={`rounded-3xl p-5 sm:p-6 ${
                i === 0
                  ? "bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-[0_10px_24px_rgba(15,23,42,0.28)]"
                  : "bg-white shadow-[0_4px_14px_rgba(15,23,42,0.08)]"
              }`}
            >
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  i === 0 ? "bg-white text-slate-900" : "bg-slate-100 text-slate-500"
                }`}
              >
                <Icon name="book" className="h-5 w-5" />
              </div>
              <p
                className={`mt-5 text-[13px] ${i === 0 ? "text-slate-200" : "text-slate-500"}`}
              >
                {s.label}
              </p>
              <p
                className={`mt-0.5 text-3xl font-bold tabular-nums ${i === 0 ? "text-white" : "text-slate-800"}`}
              >
                {loading ? "…" : s.value}
              </p>
            </div>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
              <Icon name="search" />
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, kode, atau label..."
              aria-label="Cari mata pelajaran"
              className={`${fieldClass} pl-9 ${search ? "pr-9" : ""}`}
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute inset-y-0 right-2 my-auto flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Hapus pencarian"
              >
                <Icon name="x" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="ml-auto">
            <KelasToolbarButtons
              onExport={handleExport}
              onImport={handleImportClick}
              onTambah={openCreate}
              onTemplate={handleDownloadTemplate}
            />
          </div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleImportFile}
          className="hidden"
        />

        {/* Banner hasil import */}
        {importResult &&
          (importResult.failed?.length > 0 || importResult.success > 0) && (
            <div
              className={`rounded-2xl border px-4 py-3.5 text-sm ${
                importResult.failed?.length > 0
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">
                  {importResult.success} baris berhasil diimpor
                  {importResult.skipped > 0 &&
                    `, ${importResult.skipped} baris dilewati`}
                  {importResult.failed?.length > 0 &&
                    `, ${importResult.failed.length} baris gagal`}
                  .
                </p>
                <button
                  onClick={() => setImportResult(null)}
                  className="text-xs font-medium hover:underline"
                >
                  Tutup
                </button>
              </div>
              {importResult.failed?.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">
                  {importResult.failed.slice(0, 8).map((f, i) => (
                    <li key={i}>
                      Baris {f.row} ({f.kode}): {f.messages.join("; ")}
                    </li>
                  ))}
                  {importResult.failed.length > 8 && (
                    <li>...dan {importResult.failed.length - 8} lainnya</li>
                  )}
                </ul>
              )}
            </div>
          )}

        {errorBase && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-700">
            <Icon name="alert" className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <p>{errorBase}</p>
          </div>
        )}

        {/* Daftar mapel, dikelompokkan per kategori */}
        {loading ? (
          <LoadingState label="Memuat data mata pelajaran..." />
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Icon name={search ? "search" : "book"} className="h-6 w-6" />
            </span>
            <p className="mt-4 text-sm font-semibold text-slate-800">
              {search ? "Tidak ada hasil yang cocok" : "Belum ada mata pelajaran"}
            </p>
            <p className="mt-1 max-w-xs text-sm text-slate-500">
              {search
                ? "Coba kata kunci lain atau hapus pencarian."
                : "Tambahkan mata pelajaran pertama untuk mulai menyusun kurikulum."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => (
              <section
                key={group.key || "tanpa-kategori"}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <header className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-accent-600 text-xs font-semibold text-white">
                    <Icon name="book" className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-slate-900">
                      {group.label}
                    </h3>
                  </div>
                  <span className="flex-shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                    {group.items.length} mapel
                  </span>
                </header>
                <div className="divide-y divide-slate-100">
                  {group.items.map((m) => renderMapelRow(m))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Modal: form create / edit */}
      {modalOpen && (
        <Modal onClose={closeModal}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {isEditing ? "Edit mata pelajaran" : "Tambah mata pelajaran"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isEditing
                    ? "Perbarui detail mata pelajaran."
                    : "Isi detail mata pelajaran baru."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="-mr-1.5 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup"
              >
                <Icon name="x" className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200"
              >
                <Icon name="alert" className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <p>{formError}</p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama mata pelajaran">
                <input
                  value={form.nama_mapel}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, nama_mapel: e.target.value }))
                  }
                  placeholder="mis. Matematika"
                  className={fieldClass}
                />
              </Field>
              <Field label="Kode mapel">
                <input
                  value={form.kode_mapel}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, kode_mapel: e.target.value }))
                  }
                  placeholder="mis. MTK"
                  className={`${fieldClass} uppercase`}
                />
              </Field>
            </div>

            <Field label="Label (opsional)">
              <input
                value={form.Label}
                onChange={(e) =>
                  setForm((p) => ({ ...p, Label: e.target.value }))
                }
                placeholder="mis. Wajib / Pilihan / Muatan Lokal"
                className={fieldClass}
              />
              <p className="mt-1.5 text-xs text-slate-400">
                Bebas diisi. Berguna untuk menandai kelompok mapel.
              </p>
            </Field>

            <Field label="Kategori (opsional)">
              <div className="flex flex-wrap gap-2">
                {KATEGORI_OPTIONS.map((k) => {
                  const active = form.kategori === k.value;
                  return (
                    <button
                      type="button"
                      key={k.value}
                      onClick={() => toggleKategori(k.value)}
                      className={cn(
                        "rounded-full px-4 py-2 text-sm font-medium transition",
                        active
                          ? "bg-accent-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                      )}
                    >
                      {k.label}
                    </button>
                  );
                })}
                {form.kategori && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, kategori: "" }))}
                    className="rounded-full px-4 py-2 text-sm font-medium text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    Kosongkan
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                Klik pill yang sama untuk membatalkan pilihan. Boleh
                dikosongkan.
              </p>
            </Field>

            <Field label="Target tingkat">
              <div className="flex flex-wrap gap-2">
                {TINGKAT_OPTIONS.map((t) => {
                  const active = form.target_tingkat.includes(t);
                  return (
                    <button
                      type="button"
                      key={t}
                      onClick={() => toggleTingkat(t)}
                      className={cn(
                        "h-9 w-9 rounded-full text-sm font-medium transition",
                        active
                          ? "bg-accent-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                      )}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </Field>

            <Field label="Kelas khusus (opsional)">
              <p className="-mt-1 mb-2 text-xs text-slate-400">
                Kosongkan jika mapel ini berlaku untuk{" "}
                <span className="font-medium text-slate-500">
                  semua kelas
                </span>{" "}
                di tingkat yang dipilih di atas. Isi hanya jika mapel ini khusus
                untuk kelas tertentu, misalnya{" "}
                <span className="font-medium text-slate-500">
                  Kelas Internasional
                </span>
                , atau untuk membagi satu mapel antar guru (mis. PAI 1 untuk
                1A–3B, PAI 2 untuk 3C–3H). Kelas dikelompokkan per tingkat di
                bawah — cek dulu status tiap kelas sebelum simpan.
              </p>

              {form.target_tingkat.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">
                  Pilih target tingkat terlebih dulu untuk menampilkan daftar
                  kelasnya.
                </p>
              ) : (
                <>
                  {kelasList.length > 6 && (
                    <input
                      value={kelasSearch}
                      onChange={(e) => setKelasSearch(e.target.value)}
                      placeholder="Cari kelas..."
                      className="mb-2 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs transition focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                    />
                  )}

                  <div className="max-h-64 space-y-3 overflow-y-auto rounded-xl border border-slate-200 p-3">
                    {[...form.target_tingkat]
                      .sort((a, b) => Number(a) - Number(b))
                      .map((t) => {
                        const kelasTingkatIni = kelasList
                          .filter((k) => String(k.tingkat) === String(t))
                          .filter((k) =>
                            k.nama_kelas
                              .toLowerCase()
                              .includes(kelasSearch.trim().toLowerCase()),
                          )
                          .sort((a, b) =>
                            a.nama_kelas.localeCompare(b.nama_kelas),
                          );
                        const selectedCount = kelasTingkatIni.filter((k) =>
                          form.spesifik_kelas_id.includes(k.id),
                        ).length;

                        if (kelasTingkatIni.length === 0) return null;

                        return (
                          <div key={t}>
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                Tingkat {t}{" "}
                                {selectedCount > 0 && (
                                  <span className="text-accent-600">
                                    · {selectedCount}/{kelasTingkatIni.length}{" "}
                                    dipilih
                                  </span>
                                )}
                              </span>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => selectAllKelasByTingkat(t)}
                                  className="text-[11px] font-medium text-slate-500 hover:text-accent-600"
                                >
                                  Semua
                                </button>
                                <span className="text-[11px] text-slate-300">
                                  |
                                </span>
                                <button
                                  type="button"
                                  onClick={() => clearKelasByTingkat(t)}
                                  className="text-[11px] font-medium text-slate-500 hover:text-rose-600"
                                >
                                  Kosongkan
                                </button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {kelasTingkatIni.map((k) => {
                                const active = form.spesifik_kelas_id.includes(
                                  k.id,
                                );
                                return (
                                  <button
                                    type="button"
                                    key={k.id}
                                    onClick={() => toggleKelas(k.id)}
                                    className={cn(
                                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                                      active
                                        ? "bg-accent-600 text-white shadow-sm"
                                        : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                                    )}
                                  >
                                    {k.nama_kelas}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {form.spesifik_kelas_id.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, spesifik_kelas_id: [] }))
                      }
                      className="mt-2 text-xs font-medium text-slate-400 hover:text-rose-600"
                    >
                      Kosongkan semua pilihan ({form.spesifik_kelas_id.length})
                    </button>
                  )}
                </>
              )}
            </Field>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-accent-700 disabled:opacity-60"
              >
                {saving && <Spinner />}
                {saving
                  ? "Menyimpan..."
                  : isEditing
                    ? "Simpan perubahan"
                    : "Tambah mapel"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal: import preview */}
      {importPreview && (
        <Modal onClose={() => !importProgress && cancelImport()}>
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Preview import
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  File:{" "}
                  <span className="font-medium text-slate-600">
                    {importPreview.fileName}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={cancelImport}
                disabled={!!importProgress}
                className="-mr-1.5 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
                aria-label="Tutup"
              >
                <Icon name="x" className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Siap diimport
                </p>
                <p className="text-lg font-semibold text-slate-900">
                  {importPreview.valid.length}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-rose-600">
                  Error
                </p>
                <p className="text-lg font-semibold text-rose-700">
                  {importPreview.errors.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Dilewati
                </p>
                <p className="text-lg font-semibold text-slate-700">
                  {importPreview.skipped}
                </p>
              </div>
            </div>

            {importPreview.valid.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-500">
                  Akan diimport ({importPreview.valid.length})
                </p>
                <div className="max-h-40 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[480px] text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="px-3 py-2 font-medium">#</th>
                        <th className="px-3 py-2 font-medium">Kode</th>
                        <th className="px-3 py-2 font-medium">Nama</th>
                        <th className="px-3 py-2 font-medium">Tingkat</th>
                        <th className="px-3 py-2 font-medium">Label</th>
                        <th className="px-3 py-2 font-medium">Kategori</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importPreview.valid.slice(0, 20).map((v) => (
                        <tr key={v.row}>
                          <td className="px-3 py-1.5 text-slate-400">
                            {v.row}
                          </td>
                          <td className="px-3 py-1.5 font-medium text-slate-700">
                            {v.kode_mapel}
                          </td>
                          <td className="px-3 py-1.5 text-slate-700">
                            {v.nama_mapel}
                          </td>
                          <td className="px-3 py-1.5 text-slate-500">
                            {v.target_tingkat.join(", ")}
                          </td>
                          <td className="px-3 py-1.5 text-slate-500">
                            {v.Label || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-slate-500">
                            {v.kategori || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {importPreview.valid.length > 20 && (
                    <p className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-400">
                      ...dan {importPreview.valid.length - 20} baris lainnya
                    </p>
                  )}
                </div>
              </div>
            )}

            {importPreview.errors.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-rose-700">
                  Baris bermasalah ({importPreview.errors.length})
                </p>
                <ul className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs">
                  {importPreview.errors.map((err) => (
                    <li key={err.row} className="text-rose-800">
                      <span className="font-semibold">Baris {err.row}</span>
                      {err.kode !== "—" && (
                        <span className="text-rose-500"> · {err.kode}</span>
                      )}
                      <span className="block text-rose-600">
                        {err.messages.join("; ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {importPreview.valid.length === 0 && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-800 ring-1 ring-amber-200">
                <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                Tidak ada baris valid untuk diimport. Perbaiki file lalu coba
                lagi.
              </div>
            )}

            {importProgress && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">
                    Mengimport...
                  </span>
                  <span className="text-slate-500">
                    {importProgress.done}/{importProgress.total}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-accent-600 transition-all"
                    style={{
                      width: `${importProgress.total === 0 ? 0 : (importProgress.done / importProgress.total) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={cancelImport}
                disabled={!!importProgress}
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmImport}
                disabled={!!importProgress || importPreview.valid.length === 0}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-accent-700 disabled:opacity-60"
              >
                {importProgress && <Spinner />}
                Import {importPreview.valid.length} baris
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: delete confirm */}
      {deleteTarget && (
        <Modal onClose={() => !deleting && setDeleteTarget(null)} narrow>
          <div className="space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <Icon name="alert" className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Hapus mata pelajaran?
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                <span className="font-medium text-slate-700">
                  {deleteTarget.nama_mapel}
                </span>{" "}
                akan dihapus permanen dan tidak bisa dikembalikan.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Spinner />}
                Hapus
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 animate-[toast-in_0.2s_ease-out] rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg motion-reduce:animate-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
