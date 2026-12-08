"use client";

// app/walikelas/catatan-kokurikuler/page.js
// Kelola catatan perkembangan & perilaku siswa per kelas (CRUD + import/export Excel).
// Tampilan: daftar kartu per siswa, klik kartu untuk membuka detail + aksi.

import { db } from "@/lib/db";
import {
  getCatatanKokurikulerBase,
  getCatatanKokurikulerData,
} from "@/actions/walikelas-catatan-kokurikuler.action";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import useMenuPosition from "@/lib/use-menu-position";
import { getCurrentUser } from "@/lib/pocketbase";
import { loadXLSX } from "@/lib/lazy-libs";
import KonfirmasiImpor from "@/components/organism/rapor/KonfirmasiImpor";
import Select from "@/components/atoms/select/component";
import { namaFile } from "@/lib/nama-file";

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
function emptyForm() {
  return {
    id: null,
    ujian_id: "",
    siswa_id: "",
    kelas_id: "",
    catatan: "",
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

// Label pendek periode dari record catatan (relasi ujian_id / expand).
function labelPeriode(c, ujianOptions) {
  const rel = c.expand?.ujian_id;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  const id =
    obj?.id || (Array.isArray(c.ujian_id) ? c.ujian_id[0] : c.ujian_id);
  if (!id) return "";
  const opt = ujianOptions?.find((u) => u.id === id);
  return opt?.title || obj?.nama_ujian || "";
}

// Format tanggal untuk tampilan & kolom Excel
function formatTanggal(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function timeAgo(value) {
  if (!value) return "";
  const t = new Date(String(value).replace(" ", "T")).getTime();
  if (Number.isNaN(t)) return "";
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "Baru saja";
  if (min < 60) return `${min} menit lalu`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} jam lalu`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} hari lalu`;
  const mon = Math.floor(day / 30);
  if (mon < 12) return `${mon} bulan lalu`;
  return `${Math.floor(mon / 12)} tahun lalu`;
}

// ---- Style Excel (dipakai template & export) ----
const thin = (rgb) => ({ style: "thin", color: { rgb } });
const box = (rgb) => ({
  top: thin(rgb),
  bottom: thin(rgb),
  left: thin(rgb),
  right: thin(rgb),
});

const XL_HEADER = {
  font: { bold: true, sz: 11, color: { rgb: "FFFFFF" } },
  fill: { patternType: "solid", fgColor: { rgb: "1E40AF" } },
  alignment: { vertical: "center", horizontal: "center", wrapText: true },
  border: box("1E3A8A"),
};
const XL_READONLY = {
  font: { sz: 11, color: { rgb: "1E293B" }, bold: true },
  fill: { patternType: "solid", fgColor: { rgb: "F1F5F9" } },
  alignment: { vertical: "center", horizontal: "left", wrapText: true },
  border: box("E2E8F0"),
};
const XL_INPUT = {
  font: { sz: 11, color: { rgb: "1E293B" } },
  fill: { patternType: "solid", fgColor: { rgb: "FFFFFF" } },
  alignment: { vertical: "top", horizontal: "left", wrapText: true },
  border: box("E2E8F0"),
};
const XL_CELL = {
  font: { sz: 11, color: { rgb: "1E293B" } },
  alignment: { vertical: "top", horizontal: "left", wrapText: true },
  border: box("E2E8F0"),
};

// ---- Style UI ----
const FIELD_CLS =
  "w-full rounded-xl border-0 bg-white px-3.5 text-[14px] text-slate-900 ring-1 ring-[#e2e8f0] transition placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4f46e5] disabled:opacity-60";
const SELECT_CLS =
  "h-12 w-full appearance-none rounded-xl border-0 bg-white pl-11 pr-9 text-[13.5px] text-slate-700 ring-1 ring-[#e2e8f0] transition focus:outline-none focus:ring-2 focus:ring-[#4f46e5] disabled:opacity-50";
const CARD = "rounded-2xl bg-white shadow-[0_2px_14px_rgba(79,70,229,0.07)]";

// ------------------------------------------------------------------
// Halaman
// ------------------------------------------------------------------
export default function CatatanKokurikulerPage() {
  const [list, setList] = useState([]);
  const [guruKelasList, setGuruKelasList] = useState([]);
  const [siswaList, setSiswaList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [errorBase, setErrorBase] = useState("");

  const [search, setSearch] = useState("");
  const [filterSiswa, setFilterSiswa] = useState("semua");
  const [filterUjian, setFilterUjian] = useState("semua");
  const [sortBy, setSortBy] = useState("terbaru");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [detailId, setDetailId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [pendingImpor, setPendingImpor] = useState(null);
  const [menyimpanImpor, setMenyimpanImpor] = useState(false);
  const fileInputRef = useRef(null);

  // Menu Excel (Template / Import / Export)
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuPos = useMenuPosition(menuOpen);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const isEditing = Boolean(form.id);

  // Daftar ujian (dropdown) + default ujian yang sedang dibuka.
  // Hanya AHB & ASAS yang relevan: dua jenis inilah yang punya lembar catatan
  // di rapor, jadi catatan Tahfizh tidak tercampur.
  const [ujianOptions, setUjianOptions] = useState([]);
  const [defaultUjianId, setDefaultUjianId] = useState("");
  useEffect(() => {
    (async () => {
      try {
        const res = await getCatatanKokurikulerBase();
        setUjianOptions(res.ujianList);
        setDefaultUjianId(res.defaultUjianId);
        if (res.error) console.warn("[kokurikuler]", res.error);
      } catch (err) {
        console.warn("[kokurikuler] gagal memuat daftar ujian:", err?.message);
      }
    })();
  }, []);

  // ------------------------------------------------------------------
  // Fetch
  // ------------------------------------------------------------------
  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorBase("");
    try {
      const currentUser = getCurrentUser();
      if (!currentUser) {
        setErrorBase("Kamu belum login.");
        setLoading(false);
        return;
      }

      // Fetch + filter + agregasi dilakukan di server action.
      const res = await getCatatanKokurikulerData({ userId: currentUser.id });
      setGuruKelasList(res.guruKelasList);
      setSiswaList(res.siswaList);
      setList(res.list);
      if (res.error) setErrorBase(res.error);
    } catch (err) {
      console.error(err);
      setErrorBase(
        "Gagal memuat data. Pastikan PocketBase berjalan dan kamu sudah login.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ------------------------------------------------------------------
  // Daftar siswa untuk dropdown. Data sudah dibatasi ke kelas guru oleh
  // server action, jadi tidak perlu filter kelas lagi di sini.
  // ------------------------------------------------------------------
  const siswaForFilter = siswaList;

  useEffect(() => {
    if (
      filterSiswa !== "semua" &&
      !siswaList.some((s) => s.id === filterSiswa)
    ) {
      setFilterSiswa("semua");
    }
  }, [filterSiswa, siswaList]);

  // ------------------------------------------------------------------
  // Filtering + sorting
  // ------------------------------------------------------------------
  const filteredList = useMemo(() => {
    let data = list;

    if (filterSiswa !== "semua") {
      data = data.filter((c) => c.siswa_id === filterSiswa);
    }
    if (filterUjian !== "semua") {
      data = data.filter((c) => {
        const u = c.ujian_id;
        return (Array.isArray(u) ? u[0] : u) === filterUjian;
      });
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      data = data.filter((c) => {
        const nm = (c.expand?.siswa_id?.nama_siswa || "").toLowerCase();
        const nis = (c.expand?.siswa_id?.nis || "").toLowerCase();
        const kls = (c.expand?.kelas_id?.nama_kelas || "").toLowerCase();
        const cat = (c.catatan || "").toLowerCase();
        return (
          nm.includes(q) ||
          nis.includes(q) ||
          kls.includes(q) ||
          cat.includes(q)
        );
      });
    }

    const sorted = [...data];
    if (sortBy === "nama") {
      sorted.sort((a, b) =>
        (a.expand?.siswa_id?.nama_siswa || "").localeCompare(
          b.expand?.siswa_id?.nama_siswa || "",
          "id",
        ),
      );
    } else {
      sorted.sort(
        (a, b) =>
          new Date(String(b.updated || b.created || 0).replace(" ", "T")) -
          new Date(String(a.updated || a.created || 0).replace(" ", "T")),
      );
    }
    return sorted;
  }, [list, search, filterSiswa, filterUjian, sortBy]);

  const hasFilter =
    search.trim() !== "" ||
    filterSiswa !== "semua" ||
    filterUjian !== "semua";

  const resetFilter = () => {
    setSearch("");
    setFilterSiswa("semua");
    setFilterUjian("semua");
  };

  const siswaChipName =
    filterSiswa !== "semua"
      ? siswaList.find((s) => s.id === filterSiswa)?.nama_siswa
      : "";
  const ujianChipName =
    filterUjian !== "semua"
      ? ujianOptions.find((u) => u.id === filterUjian)?.title
      : "";

  // Periode tujuan import: ikut filter yang sedang aktif. Kalau filter
  // "Semua periode", pakai periode default (ujian yang sedang dibuka).
  const ujianImportId =
    filterUjian !== "semua" ? filterUjian : defaultUjianId || "";
  const ujianImportLabel =
    ujianOptions.find((u) => u.id === ujianImportId)?.title || "";

  const detailItem = useMemo(
    () => (detailId ? list.find((c) => c.id === detailId) || null : null),
    [detailId, list],
  );

  // ------------------------------------------------------------------
  // Download Template Excel (1 sheet, rapi)
  // Format: nis | nama_siswa | kelas | catatan
  // ------------------------------------------------------------------
  const handleDownloadTemplate = async () => {
    if (siswaList.length === 0) {
      setToast("Tidak ada siswa di kelas yang kamu ampu.");
      return;
    }

    const headers = ["nis", "nama_siswa", "kelas", "catatan"];

    // Satu baris per siswa, kolom catatan dikosongkan
    const rows = siswaList.map((s) => [
      s.nis || "",
      s.nama_siswa || "",
      s.expand?.kelas_id?.nama_kelas || "",
      "",
    ]);

    const XLSX = await loadXLSX();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    ws["!cols"] = [{ wch: 14 }, { wch: 30 }, { wch: 14 }, { wch: 60 }];

    ws["!rows"] = [{ hpt: 26 }];
    for (let i = 0; i < rows.length; i++) {
      ws["!rows"].push({ hpt: 40 });
    }

    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c });
      if (ws[addr]) ws[addr].s = XL_HEADER;
    }

    for (let r = 1; r <= rows.length; r++) {
      for (let c = 0; c <= 3; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: "s", v: "" };
        ws[addr].s = c === 3 ? XL_INPUT : XL_READONLY;
      }
    }

    ws["!freeze"] = { xSplit: 0, ySplit: 1 };
    ws["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: 0, c: 3 },
      }),
    };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template Catatan");

    const date = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, namaFile("template-catatan-kokurikuler", { tanggal: date }));

    setToast(
      "Template berhasil diunduh. Isi kolom catatan lalu import kembali.",
    );
  };

  // ------------------------------------------------------------------
  // Export data ke Excel
  // ------------------------------------------------------------------
  const handleExport = async () => {
    const XLSX = await loadXLSX();
    if (filteredList.length === 0) {
      setToast("Tidak ada data untuk diexport.");
      return;
    }

    const headers = [
      "nis",
      "nama_siswa",
      "kelas",
      "periode",
      "catatan",
      "tanggal",
    ];

    const rows = filteredList.map((c) => [
      c.expand?.siswa_id?.nis || "",
      c.expand?.siswa_id?.nama_siswa || "",
      c.expand?.kelas_id?.nama_kelas || "",
      labelPeriode(c, ujianOptions),
      c.catatan || "",
      formatTanggal(c.created),
    ]);

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    ws["!cols"] = [
      { wch: 14 },
      { wch: 30 },
      { wch: 14 },
      { wch: 26 },
      { wch: 60 },
      { wch: 16 },
    ];

    ws["!rows"] = [{ hpt: 26 }];
    for (let i = 0; i < rows.length; i++) {
      ws["!rows"].push({ hpt: 40 });
    }

    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c });
      if (ws[addr]) ws[addr].s = XL_HEADER;
    }
    for (let r = 1; r <= rows.length; r++) {
      for (let c = 0; c <= 5; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: "s", v: "" };
        ws[addr].s = XL_CELL;
      }
    }

    ws["!freeze"] = { xSplit: 0, ySplit: 1 };
    ws["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: 0, c: 5 },
      }),
    };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Catatan Kokurikuler");

    const date = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, namaFile("catatan-kokurikuler", { tanggal: date }));

    setToast(`${filteredList.length} data berhasil diexport.`);
  };

  // ------------------------------------------------------------------
  // Trigger file input
  // ------------------------------------------------------------------
  const handleImportClick = () => {
    if (siswaList.length === 0) {
      setToast("Tidak ada siswa di kelas yang kamu ampu.");
      return;
    }
    if (!ujianImportId) {
      setToast("Periode rapor belum tersedia. Hubungi admin/ICT.");
      return;
    }
    fileInputRef.current?.click();
  };

  // ------------------------------------------------------------------
  // Proses file Excel: parse dulu, tampilkan konfirmasi, baru simpan.
  // ------------------------------------------------------------------
  const handleFileChange = async (e) => {
    const XLSX = await loadXLSX();
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";

    setImporting(true);
    setImportResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (rows.length === 0) {
        setImporting(false);
        setToast("File kosong atau tidak ada baris data.");
        return;
      }

      const siswaByNis = new Map();
      const siswaByName = new Map();
      siswaList.forEach((s) => {
        if (s.nis) {
          siswaByNis.set(String(s.nis).trim().toLowerCase(), s);
        }
        if (s.nama_siswa) {
          siswaByName.set(String(s.nama_siswa).trim().toLowerCase(), s);
        }
      });

      const errors = [];
      const baris = [];
      const siap = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = i + 2;

        const nisRaw = String(row["nis"] ?? "").trim();
        const namaRaw = String(row["nama_siswa"] ?? "").trim();
        const catatan = String(row["catatan"] ?? "").trim();

        if (!nisRaw && !namaRaw && !catatan) continue;

        if (!catatan) {
          errors.push(`Baris ${rowNum}: kolom "catatan" kosong, dilewati.`);
          baris.push({
            nama: namaRaw || nisRaw || `Baris ${rowNum}`,
            kolom: "catatan",
            lama: "",
            baru: "",
            status: "tolak",
          });
          continue;
        }

        let siswa = null;
        if (nisRaw) siswa = siswaByNis.get(nisRaw.toLowerCase());
        if (!siswa && namaRaw) siswa = siswaByName.get(namaRaw.toLowerCase());

        if (!siswa) {
          errors.push(
            `Baris ${rowNum}: siswa "${
              nisRaw || namaRaw || "(kosong)"
            }" tidak ditemukan di kelasmu, dilewati.`,
          );
          baris.push({
            nama: namaRaw || nisRaw || `Baris ${rowNum}`,
            kolom: "catatan",
            lama: "",
            baru: catatan,
            status: "tolak",
          });
          continue;
        }

        if (!siswa.kelas_id) {
          errors.push(
            `Baris ${rowNum}: kelas untuk siswa "${siswa.nama_siswa}" tidak terdeteksi, dilewati.`,
          );
          baris.push({
            nama: siswa.nama_siswa,
            kolom: "catatan",
            lama: "",
            baru: catatan,
            status: "tolak",
          });
          continue;
        }

        const ujianId = ujianImportId;
        const lama =
          list.find(
            (c) =>
              (Array.isArray(c.siswa_id) ? c.siswa_id[0] : c.siswa_id) ===
                siswa.id &&
              (Array.isArray(c.ujian_id) ? c.ujian_id[0] : c.ujian_id) ===
                ujianId,
          ) || null;

        const status =
          lama && (lama.catatan || "") === catatan
            ? "tetap"
            : lama
              ? "ubah"
              : "baru";

        baris.push({
          nama: siswa.nama_siswa,
          kolom: "catatan",
          lama: lama?.catatan || "",
          baru: catatan,
          status,
        });

        if (status !== "tetap") {
          siap.push({
            siswa,
            catatan,
            ujianId,
            existingId: lama?.id || null,
            rowNum,
          });
        }
      }

      setImporting(false);

      if (siap.length === 0) {
        setImportResult({ success: 0, failed: errors.length, errors });
        setToast(
          errors.length
            ? "Tidak ada data yang bisa diimpor. Cek detail error."
            : "Semua data sama dengan yang tersimpan. Tidak ada perubahan.",
        );
        return;
      }

      setPendingImpor({ baris, errors, siap });
    } catch (err) {
      console.error(err);
      setImporting(false);
      setToast("Gagal membaca file. Pastikan format .xlsx / .xls valid.");
    }
  };

  const jalankanImpor = async () => {
    if (!pendingImpor) return;
    const { siap, errors } = pendingImpor;
    setMenyimpanImpor(true);

    const gagal = [...errors];
    let success = 0;
    let failed = 0;
    const createdItems = [];
    const diubah = [];

    for (const item of siap) {
      const payload = {
        ujian_id: item.ujianId,
        siswa_id: item.siswa.id,
        kelas_id: item.siswa.kelas_id,
        catatan: item.catatan,
      };
      try {
        const rec = item.existingId
          ? await db.update("catatan_kokurikuler", item.existingId, payload)
          : await db.create("catatan_kokurikuler", payload);
        const full = await db.getOne("catatan_kokurikuler", rec.id, {
          expand: "siswa_id,kelas_id",
        });
        if (item.existingId) diubah.push(full);
        else createdItems.push(full);
        success++;
      } catch (err) {
        gagal.push(`Baris ${item.rowNum}: ${firstErrorMessage(err)}`);
        failed++;
      }
    }

    if (createdItems.length > 0 || diubah.length > 0) {
      setList((prev) => {
        const map = new Map(diubah.map((c) => [c.id, c]));
        return [...createdItems, ...prev.map((c) => map.get(c.id) || c)];
      });
    }

    setPendingImpor(null);
    setMenyimpanImpor(false);
    setImportResult({ success, failed, errors: gagal });

    if (failed === 0 && success > 0) {
      setToast(`${success} catatan berhasil diimpor.`);
    } else if (success > 0) {
      setToast(`${success} berhasil, ${failed} gagal. Cek detail.`);
    } else {
      setToast("Import gagal. Cek detail error.");
    }
  };

  // ------------------------------------------------------------------
  // Modal helpers
  // ------------------------------------------------------------------
  const openCreate = () => {
    if (siswaList.length === 0) {
      setToast("Tidak ada siswa di kelas yang kamu ampu.");
      return;
    }
    setForm({ ...emptyForm(), ujian_id: defaultUjianId });
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setForm({
      id: c.id,
      ujian_id: c.ujian_id || "",
      siswa_id: c.siswa_id || "",
      kelas_id: c.kelas_id || "",
      catatan: c.catatan || "",
    });
    setFormError("");
    setDetailId(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  const handleSiswaChange = (siswaId) => {
    const s = siswaList.find((x) => x.id === siswaId);
    setForm((p) => ({
      ...p,
      siswa_id: siswaId,
      kelas_id: s?.kelas_id || "",
    }));
  };

  // ------------------------------------------------------------------
  // Submit
  // ------------------------------------------------------------------
  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!form.siswa_id) {
      setFormError("Siswa wajib dipilih.");
      return;
    }
    if (!form.kelas_id) {
      setFormError("Kelas tidak terdeteksi. Pilih siswa terlebih dahulu.");
      return;
    }
    if (!form.catatan.trim()) {
      setFormError("Catatan wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ujian_id: form.ujian_id || "",
        siswa_id: form.siswa_id,
        kelas_id: form.kelas_id,
        catatan: form.catatan.trim(),
      };

      if (isEditing) {
        const updated = await db.update(
          "catatan_kokurikuler",
          form.id,
          payload,
        );
        const full = await db.getOne("catatan_kokurikuler", updated.id, {
          expand: "siswa_id,kelas_id",
        });
        setList((prev) => prev.map((c) => (c.id === full.id ? full : c)));
        setToast("Catatan kokurikuler berhasil diperbarui.");
      } else {
        const created = await db.create("catatan_kokurikuler", payload);
        const full = await db.getOne("catatan_kokurikuler", created.id, {
          expand: "siswa_id,kelas_id",
        });
        setList((prev) => [full, ...prev]);
        setToast("Catatan kokurikuler berhasil ditambahkan.");
      }
      setModalOpen(false);
    } catch (err) {
      console.error(err);
      setFormError(firstErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ------------------------------------------------------------------
  // Delete
  // ------------------------------------------------------------------
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await db.remove("catatan_kokurikuler", deleteTarget.id);
      setList((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setToast("Catatan kokurikuler berhasil dihapus.");
      setDeleteTarget(null);
      setDetailId(null);
    } catch (err) {
      console.error(err);
      setToast(firstErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const noSiswa = siswaList.length === 0;

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Catatan Kokurikuler
            </h1>
            <p className="mt-1 text-[13px] text-slate-500">
              Catatan perkembangan dan perilaku siswa di kelas yang kamu ampu.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* Menu Excel */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                ref={menuPos.anchorRef}
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                disabled={loading}
                className="flex h-10 items-center gap-2 rounded-xl bg-white px-3.5 text-[13px] font-medium text-slate-700 ring-1 ring-[#e2e8f0] transition hover:bg-slate-50 disabled:opacity-50"
              >
                {importing ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <Icon name="sheet" className="h-4 w-4 text-slate-500" />
                )}
                {importing ? "Mengimport…" : "Excel"}
                <Icon name="chevron" className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {menuOpen && (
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
                  className="z-[60] overflow-hidden rounded-xl bg-white p-1 shadow-[0_12px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-100"
                >
                  <MenuItem
                    icon="download"
                    label="Unduh template"
                    hint="Berisi daftar siswa kelasmu"
                    disabled={noSiswa}
                    onClick={() => {
                      setMenuOpen(false);
                      handleDownloadTemplate();
                    }}
                  />
                  <MenuItem
                    icon="upload"
                    label="Import dari Excel"
                    hint={
                      ujianImportLabel
                        ? `Ke ${ujianImportLabel}`
                        : "Isi kolom catatan di template"
                    }
                    disabled={importing || noSiswa}
                    onClick={() => {
                      setMenuOpen(false);
                      handleImportClick();
                    }}
                  />
                  <MenuItem
                    icon="sheet"
                    label="Export data"
                    hint="Sesuai filter yang aktif"
                    disabled={filteredList.length === 0}
                    onClick={() => {
                      setMenuOpen(false);
                      handleExport();
                    }}
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={openCreate}
              disabled={noSiswa}
              className="flex h-10 items-center gap-2 rounded-xl bg-[#4f46e5] px-4 text-[13px] font-semibold text-white shadow-[0_8px_18px_rgba(79,70,229,0.28)] transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
            >
              <Icon name="plus" className="h-4 w-4" />
              Tambah catatan
            </button>
          </div>
        </div>

        {/* Peringatan */}
        {errorBase && <Alert tone="red">{errorBase}</Alert>}
        {!loading && guruKelasList.length === 0 && (
          <Alert tone="amber">
            Akunmu belum terdaftar sebagai <b>walikelas</b> atau{" "}
            <b>pendamping</b> di kelas mana pun. Hubungi admin/ICT untuk
            mengatur data kelas.
          </Alert>
        )}

        {/* Search */}
        <div className={`relative ${CARD}`}>
          <Icon
            name="search"
            className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#4f46e5]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIS, kelas, atau isi catatan"
            className={`${FIELD_CLS} h-12 pl-11 ring-0`}
          />
        </div>

        {/* Filter */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectBox icon="calendar">
            <Select
              value={filterUjian}
              onChange={(e) => setFilterUjian(e.target.value)}
              aria-label="Filter periode"
              className={SELECT_CLS}
            >
              <option value="semua">Semua periode</option>
              {ujianOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </Select>
          </SelectBox>

          <SelectBox icon="user">
            <Select
              value={filterSiswa}
              onChange={(e) => setFilterSiswa(e.target.value)}
              aria-label="Filter siswa"
              className={SELECT_CLS}
            >
              <option value="semua">Semua siswa</option>
              {siswaForFilter.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama_siswa}
                  {s.nis ? ` (${s.nis})` : ""}
                </option>
              ))}
            </Select>
          </SelectBox>
        </div>

        {/* Chip filter aktif */}
        {hasFilter && (
          <div className="flex flex-wrap items-center gap-2">
            {ujianChipName && (
              <FilterChip
                label={ujianChipName}
                onRemove={() => setFilterUjian("semua")}
              />
            )}
            {siswaChipName && (
              <FilterChip
                label={siswaChipName}
                onRemove={() => setFilterSiswa("semua")}
              />
            )}
            {search.trim() && (
              <FilterChip
                label={`“${search.trim()}”`}
                onRemove={() => setSearch("")}
              />
            )}
            <button
              type="button"
              onClick={resetFilter}
              className="px-2 text-[12.5px] font-medium text-slate-500 hover:text-[#4f46e5]"
            >
              Hapus semua
            </button>
          </div>
        )}

        {/* Jumlah + urutkan */}
        <div className="flex items-center justify-between px-1 text-[12.5px] text-slate-500">
          <span>
            {loading ? (
              "Memuat…"
            ) : (
              <>
                Ditemukan{" "}
                <b className="font-semibold text-[#4f46e5]">
                  {filteredList.length}
                </b>{" "}
                catatan
                {filteredList.length !== list.length && (
                  <span className="text-slate-400"> dari {list.length}</span>
                )}
              </>
            )}
          </span>
          <label className="flex items-center gap-1.5">
            Urutkan:
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="cursor-pointer rounded-md border-0 bg-transparent py-0.5 pr-1 text-[12.5px] font-semibold text-[#4f46e5] focus:outline-none"
            >
              <option value="terbaru">Terbaru</option>
              <option value="nama">Nama siswa</option>
            </Select>
          </label>
        </div>

        {/* Daftar kartu */}
        {loading ? (
          <LoadingState />
        ) : filteredList.length === 0 ? (
          <EmptyState
            title={list.length === 0 ? "Belum ada catatan" : "Tidak ada hasil"}
            description={
              list.length === 0
                ? "Tambah catatan pertama atau import dari Excel."
                : "Tidak ada catatan yang cocok dengan filter."
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredList.map((c) => {
              const siswa = c.expand?.siswa_id;
              const kelas = c.expand?.kelas_id;
              const periode = labelPeriode(c, ujianOptions);
              const active = detailId === c.id;
              return (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => setDetailId(c.id)}
                  className={`group flex w-full items-center gap-4 p-4 text-left transition sm:gap-5 sm:p-5 ${CARD} ring-1 ${
                    active
                      ? "ring-2 ring-[#4f46e5]"
                      : "ring-transparent hover:ring-[#c7d2fe]"
                  }`}
                >
                  <Avatar name={siswa?.nama_siswa} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-[15px] font-semibold text-slate-900">
                        {siswa?.nama_siswa || "-"}
                      </h3>
                      {kelas?.nama_kelas && (
                        <Tag tone="violet">{kelas.nama_kelas}</Tag>
                      )}
                      {periode && <Tag tone="gray">{periode}</Tag>}
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-[12.5px] text-slate-500">
                      {siswa?.nis && (
                        <span className="text-slate-400">
                          NIS {siswa.nis}
                          <span className="mx-1.5">—</span>
                        </span>
                      )}
                      {c.catatan || "Belum ada isi catatan"}
                    </p>
                  </div>

                  <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
                    <span className="text-[12.5px] font-medium text-slate-600">
                      {formatTanggal(c.created) || "-"}
                    </span>
                    <span className="text-[12px] text-slate-400">
                      {timeAgo(c.updated || c.created)}
                    </span>
                  </div>

                  <Icon
                    name="chevronRight"
                    className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-[#4f46e5]"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: detail */}
      {detailItem && (
        <Modal
          onClose={() => setDetailId(null)}
          label="Detail catatan kokurikuler"
        >
          <div className="space-y-5">
            <div className="flex items-start gap-4">
              <Avatar name={detailItem.expand?.siswa_id?.nama_siswa} large />
              <div className="min-w-0 flex-1 pr-8">
                <h3 className="text-lg font-semibold leading-snug text-slate-900">
                  {detailItem.expand?.siswa_id?.nama_siswa || "-"}
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {detailItem.expand?.kelas_id?.nama_kelas && (
                    <Tag tone="violet">
                      {detailItem.expand.kelas_id.nama_kelas}
                    </Tag>
                  )}
                  {detailItem.expand?.siswa_id?.nis && (
                    <Tag tone="gray">NIS {detailItem.expand.siswa_id.nis}</Tag>
                  )}
                  {labelPeriode(detailItem, ujianOptions) && (
                    <Tag tone="gray">
                      {labelPeriode(detailItem, ujianOptions)}
                    </Tag>
                  )}
                </div>
                {(detailItem.updated || detailItem.created) && (
                  <p className="mt-2 text-[12px] text-slate-400">
                    Dibuat {formatTanggal(detailItem.created) || "-"} ·
                    diperbarui{" "}
                    {timeAgo(detailItem.updated || detailItem.created)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                aria-label="Tutup"
                className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="rounded-xl bg-[#eef2ff] px-4 py-3.5">
              <p className="text-[12px] font-semibold text-[#4f46e5]">
                Catatan
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-700">
                {detailItem.catatan || "-"}
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteTarget(detailItem)}
                className="flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-medium text-rose-600 transition hover:bg-rose-50"
              >
                <Icon name="trash" className="h-4 w-4" />
                Hapus
              </button>
              <button
                type="button"
                onClick={() => openEdit(detailItem)}
                className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#4f46e5] px-5 text-[13px] font-semibold text-white transition hover:bg-[#4338ca]"
              >
                <Icon name="edit" className="h-4 w-4" />
                Edit catatan
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: form create / edit */}
      {modalOpen && (
        <Modal
          onClose={closeModal}
          label={
            isEditing
              ? "Edit catatan kokurikuler"
              : "Tambah catatan kokurikuler"
          }
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {isEditing
                  ? "Edit catatan kokurikuler"
                  : "Tambah catatan kokurikuler"}
              </h3>
              <p className="mt-0.5 text-[13px] text-slate-500">
                {isEditing
                  ? "Perbarui isi catatan kokurikuler."
                  : "Pilih siswa, kelas terisi otomatis."}
              </p>
            </div>

            {formError && <Alert tone="red">{formError}</Alert>}

            <Field label="Periode">
              <Select
                value={form.ujian_id}
                onChange={(e) =>
                  setForm((p) => ({ ...p, ujian_id: e.target.value }))
                }
                className={`${FIELD_CLS} h-11`}
              >
                <option value="">Pilih periode</option>
                {ujianOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Siswa">
              <Select
                value={form.siswa_id}
                onChange={(e) => handleSiswaChange(e.target.value)}
                disabled={noSiswa}
                className={`${FIELD_CLS} h-11`}
              >
                <option value="">
                  {noSiswa ? "Tidak ada siswa di kelasmu" : "Pilih siswa"}
                </option>
                {siswaList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama_siswa}
                    {s.nis ? ` (${s.nis})` : ""}
                    {s.expand?.kelas_id?.nama_kelas
                      ? ` - ${s.expand.kelas_id.nama_kelas}`
                      : ""}
                  </option>
                ))}
              </Select>
              {form.kelas_id && (
                <p className="mt-1.5 text-[12px] text-slate-500">
                  Kelas:{" "}
                  <span className="font-medium text-slate-700">
                    {guruKelasList.find((k) => k.id === form.kelas_id)
                      ?.nama_kelas || form.kelas_id}
                  </span>
                </p>
              )}
            </Field>

            <Field label="Catatan">
              <textarea
                value={form.catatan}
                onChange={(e) =>
                  setForm((p) => ({ ...p, catatan: e.target.value }))
                }
                rows={5}
                placeholder="Tulis catatan untuk siswa ini"
                className={`${FIELD_CLS} resize-y py-2.5 leading-relaxed`}
              />
            </Field>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="h-10 rounded-xl px-4 text-[13px] font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || noSiswa}
                className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#4f46e5] px-5 text-[13px] font-semibold text-white transition hover:bg-[#4338ca] disabled:opacity-50"
              >
                {saving && (
                  <Spinner className="h-3.5 w-3.5 border-white/60 border-t-transparent" />
                )}
                {isEditing ? "Simpan perubahan" : "Tambah catatan"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal: konfirmasi hapus */}
      {deleteTarget && (
        <Modal
          onClose={() => !deleting && setDeleteTarget(null)}
          narrow
          label="Hapus catatan kokurikuler"
          z="z-[55]"
        >
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Hapus catatan kokurikuler?
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
                Catatan untuk{" "}
                <span className="font-medium text-slate-800">
                  {deleteTarget.expand?.siswa_id?.nama_siswa || "-"}
                </span>
                {deleteTarget.expand?.kelas_id?.nama_kelas && (
                  <>
                    {" "}
                    (
                    <span className="font-medium text-slate-800">
                      {deleteTarget.expand.kelas_id.nama_kelas}
                    </span>
                    )
                  </>
                )}{" "}
                akan dihapus permanen.
              </p>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-10 rounded-xl px-4 text-[13px] font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-[13px] font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting && (
                  <Spinner className="h-3.5 w-3.5 border-white/60 border-t-transparent" />
                )}
                Hapus catatan
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: konfirmasi sebelum impor */}
      {pendingImpor && (
        <KonfirmasiImpor
          judul="Konfirmasi impor catatan kokurikuler"
          subjudul={`Data di bawah akan disimpan ke rapor ${ujianImportLabel || "(periode belum dipilih)"}. Sel catatan yang kosong di file tidak menghapus data lama.`}
          baris={pendingImpor.baris}
          errors={pendingImpor.errors}
          memproses={menyimpanImpor}
          onBatal={() => !menyimpanImpor && setPendingImpor(null)}
          onKonfirmasi={jalankanImpor}
        />
      )}

      {/* Modal: hasil import */}
      {importResult && (
        <Modal onClose={() => setImportResult(null)} label="Hasil import">
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Hasil import
              </h3>
              <p className="mt-0.5 text-[13px] text-slate-500">
                Ringkasan proses import dari file Excel.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-emerald-50 p-3.5 ring-1 ring-emerald-100">
                <p className="text-[12px] font-medium text-emerald-700">
                  Berhasil
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-800">
                  {importResult.success}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 p-3.5 ring-1 ring-rose-100">
                <p className="text-[12px] font-medium text-rose-700">Gagal</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-rose-800">
                  {importResult.failed}
                </p>
              </div>
            </div>

            {importResult.errors.length > 0 && (
              <div className="max-h-60 overflow-y-auto rounded-xl bg-amber-50 p-3.5 ring-1 ring-amber-100">
                <p className="mb-2 text-[12.5px] font-semibold text-amber-900">
                  Detail error ({importResult.errors.length})
                </p>
                <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-amber-800">
                  {importResult.errors.map((err, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-amber-400">•</span>
                      <span>{err}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end">
              <button
                onClick={() => setImportResult(null)}
                className="h-10 rounded-xl bg-[#4f46e5] px-5 text-[13px] font-semibold text-white transition hover:bg-[#4338ca]"
              >
                Tutup
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Toast */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex justify-center px-4"
      >
        {toast && (
          <div className="pointer-events-auto max-w-md rounded-xl bg-slate-900 px-4 py-2.5 text-center text-[13px] font-medium text-white shadow-[0_12px_32px_rgba(15,23,42,0.28)]">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Komponen kecil
// ------------------------------------------------------------------
const ICONS = {
  plus: "M12 5v14M5 12h14",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4.3-4.3",
  chevron: "M6 9l6 6 6-6",
  chevronRight: "M9 6l6 6-6 6",
  close: "M6 6l12 12M18 6L6 18",
  edit: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.4-9.4a2 2 0 112.8 2.8L11.8 15H9v-2.8l8.6-8.6z",
  trash:
    "M19 7l-.9 12.1A2 2 0 0116.1 21H7.9a2 2 0 01-2-1.9L5 7m5 4v6m4-6v6M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3M4 7h16",
  download: "M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4",
  upload: "M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12",
  sheet:
    "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z",
  calendar:
    "M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2z",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0",
  users:
    "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0m1-17a4 4 0 010 7m2 10a7 7 0 00-3-5.7",
};

function Icon({ name, className = "h-4 w-4" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

function Spinner({ className = "h-4 w-4" }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-slate-300 border-t-transparent ${className}`}
    />
  );
}

function Alert({ tone = "red", children }) {
  const tones = {
    red: "bg-red-50 text-red-800 ring-red-100",
    amber: "bg-amber-50 text-amber-900 ring-amber-100",
  };
  return (
    <div
      role="alert"
      className={`rounded-xl px-4 py-3 text-[13px] leading-relaxed ring-1 ${tones[tone]}`}
    >
      {children}
    </div>
  );
}

// Kotak persegi berisi inisial siswa (pengganti logo perusahaan di referensi)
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
  };
  return (
    <span
      className={`inline-flex max-w-full items-center truncate rounded-md px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function FilterChip({ label, onRemove }) {
  return (
    <span className="inline-flex max-w-[260px] items-center gap-2 rounded-full bg-white py-1.5 pl-3 pr-3.5 text-[12.5px] text-slate-700 shadow-[0_2px_10px_rgba(79,70,229,0.08)]">
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Hapus filter ${label}`}
        className="text-[#4f46e5] transition hover:text-[#3730a3]"
      >
        <Icon name="close" className="h-3 w-3" />
      </button>
      <span className="truncate">{label}</span>
    </span>
  );
}

// Select dengan ikon di kiri dan panah di kanan
function SelectBox({ icon, children }) {
  return (
    <div className={`relative ${CARD}`}>
      <Icon
        name={icon}
        className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#4f46e5]"
      />
      {children}
    </div>
  );
}

function MenuItem({ icon, label, hint, onClick, disabled }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <Icon name={icon} className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-slate-800">
          {label}
        </span>
        <span className="block text-[11.5px] text-slate-400">{hint}</span>
      </span>
    </button>
  );
}

function LoadingState() {
  return (
    <div className="space-y-3">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={`flex animate-pulse items-center gap-4 p-5 ${CARD}`}
        >
          <div className="h-14 w-14 rounded-xl bg-slate-100" />
          <div className="flex-1 space-y-2.5">
            <div className="h-3.5 w-1/3 rounded bg-slate-100" />
            <div className="h-3 w-2/3 rounded bg-slate-100" />
          </div>
          <div className="hidden w-24 space-y-2 sm:block">
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-3 w-2/3 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ title, description }) {
  return (
    <div
      className={`flex flex-col items-center px-6 py-14 text-center ${CARD}`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#eef2ff] text-[#4f46e5]">
        <Icon name="sheet" className="h-6 w-6" />
      </div>
      <p className="text-[14px] font-semibold text-slate-800">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-slate-500">{description}</p>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-medium text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

// Di mobile tampil sebagai bottom sheet, di layar lebar sebagai dialog tengah.
function Modal({ children, onClose, narrow, label, z = "z-50" }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className={`fixed inset-0 ${z} flex items-end justify-center sm:items-center sm:p-4`}
    >
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl ring-1 ring-black/5 sm:rounded-2xl ${
          narrow ? "sm:max-w-sm" : "sm:max-w-lg"
        }`}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
