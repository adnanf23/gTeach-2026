"use client";

// app/(dashboard)/guru-mapel/rapor/capaian-kompetensi/page.js
// Kelola deskripsi capaian kompetensi (tinggi & rendah) untuk mapel + kelas
// yang diampu guru mapel. UI mengikuti halaman Capaian Kompetensi walikelas,
// tetapi pasangan kelas/mapel diambil dari ploting guru.

import { db } from "@/lib/db";
import {
  getCapaianKompetensiBase,
  getCapaianKompetensiData,
} from "@/actions/guru-mapel-capaian-kompetensi.action";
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
    mapel_id: "",
    kelas_id: "",
    capaian_tinggi: "",
    capaian_rendah: "",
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

const firstOf = (v) => (Array.isArray(v) ? v[0] : v);
const comboKey = (mapelId, kelasId) => `${mapelId}|${kelasId}`;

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
const XL_CELL = {
  font: { sz: 11, color: { rgb: "1E293B" } },
  fill: { patternType: "solid", fgColor: { rgb: "FFFFFF" } },
  alignment: { vertical: "center", horizontal: "left", wrapText: true },
  border: box("E2E8F0"),
};

// ---- Style UI ----
const ACCENT = "#4f46e5";
const FIELD_CLS =
  "w-full rounded-xl border-0 bg-white px-3.5 text-[14px] text-slate-900 ring-1 ring-[#e2e8f0] transition placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4f46e5] disabled:opacity-60";
const SELECT_CLS =
  "h-12 w-full appearance-none rounded-xl border-0 bg-white pl-11 pr-9 text-[13.5px] text-slate-700 ring-1 ring-[#e2e8f0] transition focus:outline-none focus:ring-2 focus:ring-[#4f46e5] disabled:opacity-50";
const CARD = "rounded-2xl bg-white shadow-[0_2px_14px_rgba(79,70,229,0.07)]";

// ------------------------------------------------------------------
// Halaman
// ------------------------------------------------------------------
export default function CapaianKompetensiGuruMapelPage() {
  const [list, setList] = useState([]);
  const [combos, setCombos] = useState([]);
  const [myMapelList, setMyMapelList] = useState([]);
  const [myKelasList, setMyKelasList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [errorBase, setErrorBase] = useState("");

  const [search, setSearch] = useState("");
  const [filterMapel, setFilterMapel] = useState("semua");
  const [filterKelas, setFilterKelas] = useState("semua");
  const [sortBy, setSortBy] = useState("terbaru");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  // Isi sekali -> terapkan ke semua kelas yang diampu untuk mapel itu.
  const [applyAll, setApplyAll] = useState(true);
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

  // Daftar periode (AHB/ASAS) + periode yang sedang dibuka.
  const [ujianOptions, setUjianOptions] = useState([]);
  const [ujianId, setUjianId] = useState("");
  const [loadingBase, setLoadingBase] = useState(true);
  useEffect(() => {
    (async () => {
      try {
        const res = await getCapaianKompetensiBase();
        setUjianOptions(res.ujianList);
        setUjianId(res.defaultUjianId);
      } catch (err) {
        console.warn("[capaian] gagal memuat daftar periode:", err?.message);
      } finally {
        setLoadingBase(false);
      }
    })();
  }, []);

  // ------------------------------------------------------------------
  // Fetch data
  // ------------------------------------------------------------------
  const loadData = useCallback(async () => {
    if (!ujianId) return;
    setLoading(true);
    setErrorBase("");
    try {
      const currentUser = getCurrentUser();
      if (!currentUser) {
        setErrorBase("Kamu belum login.");
        setLoading(false);
        return;
      }

      const res = await getCapaianKompetensiData({
        userId: currentUser.id,
        ujianId,
      });
      setCombos(res.combos);
      setMyMapelList(res.myMapelList);
      setMyKelasList(res.myKelasList);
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
  }, [ujianId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ------------------------------------------------------------------
  // Filtering + sorting
  // ------------------------------------------------------------------
  const filteredList = useMemo(() => {
    let data = list;
    if (filterMapel !== "semua") {
      data = data.filter((c) => firstOf(c.mapel_id) === filterMapel);
    }
    if (filterKelas !== "semua") {
      data = data.filter((c) => firstOf(c.kelas_id) === filterKelas);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      data = data.filter((c) => {
        const nm = (c.expand?.mapel_id?.nama_mapel || "").toLowerCase();
        const kls = (c.expand?.kelas_id?.nama_kelas || "").toLowerCase();
        const t = (c.capaian_tinggi || "").toLowerCase();
        const r = (c.capaian_rendah || "").toLowerCase();
        return (
          nm.includes(q) || kls.includes(q) || t.includes(q) || r.includes(q)
        );
      });
    }
    const sorted = [...data];
    if (sortBy === "nama") {
      sorted.sort((a, b) =>
        (a.expand?.kelas_id?.nama_kelas || "").localeCompare(
          b.expand?.kelas_id?.nama_kelas || "",
          "id",
        ) ||
        (a.expand?.mapel_id?.nama_mapel || "").localeCompare(
          b.expand?.mapel_id?.nama_mapel || "",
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
  }, [list, search, filterMapel, filterKelas, sortBy]);

  const hasFilter =
    search.trim() !== "" || filterMapel !== "semua" || filterKelas !== "semua";
  const resetFilter = () => {
    setSearch("");
    setFilterMapel("semua");
    setFilterKelas("semua");
  };

  const mapelFilterName =
    filterMapel !== "semua"
      ? myMapelList.find((m) => m.id === filterMapel)?.nama_mapel
      : "";
  const kelasFilterName =
    filterKelas !== "semua"
      ? myKelasList.find((k) => k.id === filterKelas)?.nama_kelas
      : "";

  const detailItem = useMemo(
    () => (detailId ? list.find((c) => c.id === detailId) || null : null),
    [detailId, list],
  );

  const ujianTitle = (id) => ujianOptions.find((u) => u.id === id)?.title || "";

  // Semua kelas yang diampu untuk satu mapel — dasar fitur "isi sekali,
  // berlaku untuk semua kelas". Urutan mengikuti `combos` (sudah diurutkan
  // berdasarkan tingkat lalu nama kelas).
  const kelasUntukMapel = useCallback(
    (mapelId) => {
      if (!mapelId) return [];
      const seen = new Set();
      const out = [];
      combos.forEach((c) => {
        if (c.mapel_id !== mapelId || seen.has(c.kelas_id)) return;
        seen.add(c.kelas_id);
        out.push({
          id: c.kelas_id,
          nama_kelas: c.nama_kelas,
          tingkat: c.tingkat,
        });
      });
      return out;
    },
    [combos],
  );

  const targetKelas = useMemo(
    () =>
      applyAll && form.mapel_id
        ? kelasUntukMapel(form.mapel_id)
        : form.kelas_id
          ? [
              {
                id: form.kelas_id,
                nama_kelas:
                  myKelasList.find((k) => k.id === form.kelas_id)?.nama_kelas ||
                  "",
              },
            ]
          : [],
    [applyAll, form.mapel_id, form.kelas_id, kelasUntukMapel, myKelasList],
  );

  // ------------------------------------------------------------------
  // Download Template Excel (1 sheet, rapi, sesuai ploting guru)
  // ------------------------------------------------------------------
  const handleDownloadTemplate = async () => {
    if (combos.length === 0) {
      setToast("Tidak ada kelas/mapel yang kamu ampu.");
      return;
    }

    const headers = [
      "kelas",
      "mata_pelajaran",
      "Capaian tinggi",
      "Capaian rendah",
    ];

    // 1 baris per pasangan kelas+mapel yang diampu + beberapa baris cadangan
    const rows = combos.map((c) => [c.nama_kelas, c.nama_mapel, "", ""]);
    const extraRows = 3;
    for (let i = 0; i < extraRows; i++) {
      rows.push(["", "", "", ""]);
    }

    const XLSX = await loadXLSX();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    ws["!cols"] = [{ wch: 16 }, { wch: 30 }, { wch: 55 }, { wch: 55 }];

    ws["!rows"] = [{ hpt: 26 }];
    for (let i = 0; i < rows.length; i++) {
      ws["!rows"].push({ hpt: 30 });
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
        ws[addr].s = c <= 1 ? XL_READONLY : XL_CELL;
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
    XLSX.utils.book_append_sheet(wb, ws, "Template Capaian");

    const date = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, namaFile("template-capaian", { tanggal: date }));

    setToast(
      "Template berhasil diunduh. Isi kolom capaian lalu import kembali.",
    );
  };

  // ------------------------------------------------------------------
  // Export
  // ------------------------------------------------------------------
  const handleExport = async () => {
    if (filteredList.length === 0) {
      setToast("Tidak ada data untuk diexport.");
      return;
    }
    const XLSX = await loadXLSX();

    const headers = [
      "kelas",
      "mata_pelajaran",
      "kode_mapel",
      "Capaian tinggi",
      "Capaian rendah",
    ];

    const rows = filteredList.map((c) => [
      c.expand?.kelas_id?.nama_kelas || "",
      c.expand?.mapel_id?.nama_mapel || "",
      c.expand?.mapel_id?.kode_mapel || "",
      c.capaian_tinggi || "",
      c.capaian_rendah || "",
    ]);

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    ws["!cols"] = [
      { wch: 14 },
      { wch: 28 },
      { wch: 12 },
      { wch: 50 },
      { wch: 50 },
    ];

    ws["!rows"] = [{ hpt: 26 }];
    for (let i = 0; i < rows.length; i++) {
      ws["!rows"].push({ hpt: 30 });
    }

    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c });
      if (ws[addr]) ws[addr].s = XL_HEADER;
    }
    for (let r = 1; r <= rows.length; r++) {
      for (let c = 0; c <= 4; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: "s", v: "" };
        ws[addr].s = XL_CELL;
      }
    }

    ws["!freeze"] = { xSplit: 0, ySplit: 1 };
    ws["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: 0, c: 4 },
      }),
    };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Capaian Kompetensi");

    const date = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, namaFile("capaian-kompetensi", { tanggal: date }));

    setToast(`${filteredList.length} data berhasil diexport.`);
  };

  const handleImportClick = () => {
    if (combos.length === 0) {
      setToast("Kamu belum punya ploting kelas/mapel.");
      return;
    }
    fileInputRef.current?.click();
  };

  // ------------------------------------------------------------------
  // Import dari Excel: parse dulu, tampilkan konfirmasi, baru simpan.
  // ------------------------------------------------------------------
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";
    setImporting(true);
    setImportResult(null);

    try {
      const XLSX = await loadXLSX();
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (rows.length === 0) {
        setImporting(false);
        setToast("File kosong atau tidak ada baris data.");
        return;
      }

      // Cocokkan "kelas" + "mata_pelajaran" ke pasangan yang diampu guru.
      const comboByKey = new Map();
      combos.forEach((c) => {
        comboByKey.set(
          `${String(c.nama_kelas).trim().toLowerCase()}|${String(
            c.nama_mapel,
          )
            .trim()
            .toLowerCase()}`,
          c,
        );
      });

      const errors = [];
      const baris = [];
      const siap = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = i + 2;

        const namaKelasRaw = String(row["kelas"] ?? "").trim();
        const namaMapelRaw = String(row["mata_pelajaran"] ?? "").trim();
        const capTinggi = String(row["Capaian tinggi"] ?? "").trim();
        const capRendah = String(row["Capaian rendah"] ?? "").trim();

        if (!namaKelasRaw && !namaMapelRaw && !capTinggi && !capRendah)
          continue;

        const tolak = (ket) => {
          errors.push(`Baris ${rowNum}: ${ket}`);
          baris.push({
            nama: `${namaKelasRaw || "-"} · ${namaMapelRaw || `Baris ${rowNum}`}`,
            kolom: "capaian",
            lama: "",
            baru: "",
            status: "tolak",
          });
        };

        if (!namaKelasRaw) {
          tolak(`kolom "kelas" kosong, dilewati.`);
          continue;
        }
        if (!namaMapelRaw) {
          tolak(`kolom "mata_pelajaran" kosong, dilewati.`);
          continue;
        }
        if (!capTinggi && !capRendah) {
          tolak("minimal salah satu capaian (tinggi/rendah) harus diisi.");
          continue;
        }

        const combo = comboByKey.get(
          `${namaKelasRaw.toLowerCase()}|${namaMapelRaw.toLowerCase()}`,
        );
        if (!combo) {
          tolak(
            `pasangan "${namaKelasRaw} — ${namaMapelRaw}" tidak ada di ploting kelas/mapel yang kamu ampu.`,
          );
          continue;
        }

        const lama =
          list.find(
            (c) =>
              firstOf(c.mapel_id) === combo.mapel_id &&
              firstOf(c.kelas_id) === combo.kelas_id &&
              firstOf(c.ujian_id) === (ujianId || ""),
          ) || null;

        const lamaTinggi = lama?.capaian_tinggi || "";
        const lamaRendah = lama?.capaian_rendah || "";
        const sama =
          (!capTinggi || capTinggi === lamaTinggi) &&
          (!capRendah || capRendah === lamaRendah);

        const status = sama ? "tetap" : lama ? "ubah" : "baru";
        const lamaTeks = [lamaTinggi, lamaRendah].filter(Boolean).join(" / ");
        const baruTeks = [capTinggi, capRendah].filter(Boolean).join(" / ");

        baris.push({
          nama: `${combo.nama_kelas} · ${combo.nama_mapel}`,
          kolom: "capaian tinggi / rendah",
          lama: lamaTeks,
          baru: baruTeks,
          status,
        });

        if (status !== "tetap") {
          siap.push({
            combo,
            capTinggi,
            capRendah,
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
        ujian_id: ujianId || "",
        mapel_id: item.combo.mapel_id,
        kelas_id: item.combo.kelas_id,
        capaian_tinggi: item.capTinggi,
        capaian_rendah: item.capRendah,
      };
      try {
        const rec = item.existingId
          ? await db.update("capaian_kompetensi", item.existingId, payload)
          : await db.create("capaian_kompetensi", payload);
        const full = await db.getOne("capaian_kompetensi", rec.id, {
          expand: "mapel_id,kelas_id",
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
      setToast(`${success} capaian berhasil diimpor.`);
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
    if (combos.length === 0) {
      setToast("Kamu belum punya ploting kelas/mapel.");
      return;
    }
    const first = combos[0];
    setForm({
      ...emptyForm(),
      ujian_id: ujianId,
      // Kelas tidak dipilih dulu: default-nya diterapkan ke semua kelas
      // yang diampu untuk mapel tersebut.
      kelas_id: "",
      mapel_id: first.mapel_id,
    });
    setFormError("");
    setApplyAll(true);
    setModalOpen(true);
  };

  const openEdit = (c) => {
    // Mode edit selalu terikat ke satu kelas, jadi fan-out dimatikan.
    setApplyAll(false);
    setForm({
      id: c.id,
      ujian_id: firstOf(c.ujian_id) || "",
      mapel_id: firstOf(c.mapel_id) || "",
      kelas_id: firstOf(c.kelas_id) || "",
      capaian_tinggi: c.capaian_tinggi || "",
      capaian_rendah: c.capaian_rendah || "",
    });
    setFormError("");
    setDetailId(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  // ------------------------------------------------------------------
  // Submit
  // ------------------------------------------------------------------
  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!form.mapel_id) {
      setFormError("Mata pelajaran wajib dipilih.");
      return;
    }
    if (!applyAll && !form.kelas_id) {
      setFormError("Kelas wajib dipilih.");
      return;
    }
    if (!form.capaian_tinggi.trim() && !form.capaian_rendah.trim()) {
      setFormError("Minimal salah satu capaian (tinggi/rendah) harus diisi.");
      return;
    }

    const kelasTarget = applyAll ? kelasUntukMapel(form.mapel_id) : targetKelas;
    if (kelasTarget.length === 0) {
      setFormError("Tidak ada kelas yang kamu ampu untuk mapel ini.");
      return;
    }

    const tinggi = form.capaian_tinggi.trim();
    const rendah = form.capaian_rendah.trim();

    // Saat edit, satu record mewakili satu pasangan kelas+mapel. Fan-out hanya
    // berlaku untuk pembuatan data baru; mengedit satu record tidak boleh
    // menimpa capaian kelas lain tanpa disadari.
    if (isEditing) {
      setSaving(true);
      try {
        const updated = await db.update("capaian_kompetensi", form.id, {
          ujian_id: form.ujian_id || "",
          mapel_id: form.mapel_id,
          kelas_id: form.kelas_id,
          capaian_tinggi: tinggi,
          capaian_rendah: rendah,
        });
        const full = await db.getOne("capaian_kompetensi", updated.id, {
          expand: "mapel_id,kelas_id",
        });
        setList((prev) => prev.map((c) => (c.id === full.id ? full : c)));
        setToast("Capaian kompetensi berhasil diperbarui.");
        setModalOpen(false);
      } catch (err) {
        console.error(err);
        setFormError(firstErrorMessage(err));
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      // Satu record per kelas. Record yang sudah ada untuk periode + mapel +
      // kelas yang sama diperbarui supaya tidak ada duplikat.
      // `list` hanya memuat periode yang sedang dibuka; kalau periode di modal
      // diganti, ambil ulang dari server agar update tetap mengenai record
      // yang benar.
      let sumber = list;
      if ((form.ujian_id || "") !== (ujianId || "")) {
        sumber = await db.getFullList("capaian_kompetensi", {
          filter:
            `mapel_id = "${form.mapel_id}" && ` +
            (form.ujian_id
              ? `ujian_id = "${form.ujian_id}"`
              : `ujian_id = ""`),
          requestKey: null,
        });
      }

      const existingByKelas = new Map();
      sumber.forEach((c) => {
        if (firstOf(c.mapel_id) !== form.mapel_id) return;
        if (firstOf(c.ujian_id) !== (form.ujian_id || "")) return;
        existingByKelas.set(firstOf(c.kelas_id), c);
      });

      const hasil = [];
      let gagal = 0;

      for (const kelas of kelasTarget) {
        const lama = existingByKelas.get(kelas.id) || null;
        try {
          if (lama) {
            const updated = await db.update("capaian_kompetensi", lama.id, {
              ujian_id: form.ujian_id || "",
              mapel_id: form.mapel_id,
              kelas_id: kelas.id,
              capaian_tinggi: tinggi,
              capaian_rendah: rendah,
            });
            const full = await db.getOne("capaian_kompetensi", updated.id, {
              expand: "mapel_id,kelas_id",
            });
            hasil.push(full);
          } else {
            const created = await db.create("capaian_kompetensi", {
              ujian_id: form.ujian_id || "",
              mapel_id: form.mapel_id,
              kelas_id: kelas.id,
              capaian_tinggi: tinggi,
              capaian_rendah: rendah,
            });
            const full = await db.getOne("capaian_kompetensi", created.id, {
              expand: "mapel_id,kelas_id",
            });
            hasil.push(full);
          }
        } catch (err) {
          console.error(err);
          gagal += 1;
        }
      }

      // Kalau periode di modal berbeda dari periode halaman, jangan sisipkan
      // hasil ke `list` (daftar itu milik periode lain).
      if ((form.ujian_id || "") === (ujianId || "")) {
        setList((prev) => {
          const map = new Map(hasil.map((c) => [c.id, c]));
          const baru = hasil.filter((c) => !prev.some((p) => p.id === c.id));
          return [...baru, ...prev.map((c) => map.get(c.id) || c)];
        });
      }

      if (gagal > 0) {
        setFormError(
          `${hasil.length} kelas tersimpan, ${gagal} kelas gagal disimpan. Coba lagi.`,
        );
      } else {
        setToast(
          hasil.length > 1
            ? `Capaian diterapkan ke ${hasil.length} kelas.`
            : "Capaian kompetensi berhasil ditambahkan.",
        );
        setModalOpen(false);
      }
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
      await db.remove("capaian_kompetensi", deleteTarget.id);
      setList((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setToast("Capaian kompetensi berhasil dihapus.");
      setDeleteTarget(null);
      setDetailId(null);
    } catch (err) {
      console.error(err);
      setToast(firstErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const noKelas = combos.length === 0;

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------
  return (
    <div className="min-h-screen ">
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Capaian Kompetensi
            </h1>
            <p className="mt-1 text-[13px] text-slate-500">
              Deskripsi capaian tinggi dan rendah untuk tiap mapel yang kamu
              ampu.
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
                    hint="Berisi kelas & mapel yang kamu ampu"
                    disabled={combos.length === 0}
                    onClick={() => {
                      setMenuOpen(false);
                      handleDownloadTemplate();
                    }}
                  />
                  <MenuItem
                    icon="upload"
                    label="Import dari Excel"
                    hint="Isi kolom capaian di template"
                    disabled={importing || noKelas}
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
              disabled={noKelas}
              className="flex h-10 items-center gap-2 rounded-xl bg-[#4f46e5] px-4 text-[13px] font-semibold text-white shadow-[0_8px_18px_rgba(79,70,229,0.28)] transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
            >
              <Icon name="plus" className="h-4 w-4" />
              Tambah capaian
            </button>
          </div>
        </div>

        {/* Peringatan */}
        {errorBase && <Alert tone="red">{errorBase}</Alert>}
        {!loading && noKelas && (
          <Alert tone="amber">
            Akunmu belum punya <b>ploting kelas/mapel</b>. Hubungi admin/ICT
            untuk mengatur ploting guru.
          </Alert>
        )}

        {/* Search + filter */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className={`relative ${CARD}`}>
            <Icon
              name="search"
              className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#4f46e5]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari mapel, kelas, atau isi capaian"
              className={`${FIELD_CLS} h-12 pl-11 ring-0 shadow-none`}
            />
          </div>

          <SelectBox icon="calendar">
            <Select
              value={ujianId}
              onChange={(e) => setUjianId(e.target.value)}
              disabled={loadingBase || loading}
              aria-label="Periode"
              className={SELECT_CLS}
            >
              {ujianOptions.length === 0 ? (
                <option value="">Belum ada periode</option>
              ) : (
                ujianOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title}
                  </option>
                ))
              )}
            </Select>
          </SelectBox>

          <SelectBox icon="school">
            <Select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              aria-label="Filter kelas"
              className={SELECT_CLS}
            >
              <option value="semua">Semua kelas</option>
              {myKelasList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kelas}
                </option>
              ))}
            </Select>
          </SelectBox>

          <SelectBox icon="book">
            <Select
              value={filterMapel}
              onChange={(e) => setFilterMapel(e.target.value)}
              aria-label="Filter mapel"
              className={SELECT_CLS}
            >
              <option value="semua">Semua mapel</option>
              {myMapelList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nama_mapel}
                </option>
              ))}
            </Select>
          </SelectBox>
        </div>

        {/* Chip filter aktif */}
        {hasFilter && (
          <div className="flex flex-wrap items-center gap-2">
            {mapelFilterName && (
              <FilterChip
                label={mapelFilterName}
                onRemove={() => setFilterMapel("semua")}
              />
            )}
            {kelasFilterName && (
              <FilterChip
                label={kelasFilterName}
                onRemove={() => setFilterKelas("semua")}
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
                capaian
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
              <option value="nama">Kelas &amp; mapel</option>
            </Select>
          </label>
        </div>

        {/* Daftar kartu */}
        {loading ? (
          <LoadingState />
        ) : filteredList.length === 0 ? (
          <EmptyState
            title={list.length === 0 ? "Belum ada capaian" : "Tidak ada hasil"}
            description={
              list.length === 0
                ? "Tambah capaian pertama atau import dari Excel."
                : "Tidak ada capaian yang cocok dengan filter."
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredList.map((c) => {
              const mapel = c.expand?.mapel_id;
              const kelas = c.expand?.kelas_id;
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
                  <Avatar name={mapel?.nama_mapel} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-[15px] font-semibold text-slate-900">
                        {mapel?.nama_mapel || "-"}
                      </h3>
                      {kelas?.nama_kelas && (
                        <Tag tone="violet">{kelas.nama_kelas}</Tag>
                      )}
                      {mapel?.kode_mapel && (
                        <Tag tone="gray">{mapel.kode_mapel}</Tag>
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-[12.5px] text-slate-500">
                      {c.capaian_tinggi || c.capaian_rendah || "Belum diisi"}
                    </p>
                  </div>

                  <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
                    <div className="flex items-center gap-3 text-[12.5px] text-slate-600">
                      <StatusDot filled={!!c.capaian_tinggi} color="emerald">
                        Tinggi
                      </StatusDot>
                      <StatusDot filled={!!c.capaian_rendah} color="amber">
                        Rendah
                      </StatusDot>
                    </div>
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
        <Modal onClose={() => setDetailId(null)} label="Detail capaian">
          <div className="space-y-5">
            <div className="flex items-start gap-4">
              <Avatar name={detailItem.expand?.mapel_id?.nama_mapel} large />
              <div className="min-w-0 flex-1 pr-8">
                <h3 className="text-lg font-semibold leading-snug text-slate-900">
                  {detailItem.expand?.mapel_id?.nama_mapel || "-"}
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {detailItem.expand?.kelas_id?.nama_kelas && (
                    <Tag tone="violet">
                      {detailItem.expand.kelas_id.nama_kelas}
                    </Tag>
                  )}
                  {detailItem.expand?.mapel_id?.kode_mapel && (
                    <Tag tone="gray">
                      {detailItem.expand.mapel_id.kode_mapel}
                    </Tag>
                  )}
                  {ujianTitle(firstOf(detailItem.ujian_id)) && (
                    <Tag tone="gray">
                      {ujianTitle(firstOf(detailItem.ujian_id))}
                    </Tag>
                  )}
                </div>
                {(detailItem.updated || detailItem.created) && (
                  <p className="mt-2 text-[12px] text-slate-400">
                    Diperbarui{" "}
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

            <div className="space-y-3">
              <CapaianBlock
                tone="emerald"
                label="Capaian tinggi"
                text={detailItem.capaian_tinggi}
              />
              <CapaianBlock
                tone="amber"
                label="Capaian rendah"
                text={detailItem.capaian_rendah}
              />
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
                Edit capaian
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
            isEditing ? "Edit capaian kompetensi" : "Tambah capaian kompetensi"
          }
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {isEditing
                  ? "Edit capaian kompetensi"
                  : "Tambah capaian kompetensi"}
              </h3>
              <p className="mt-0.5 text-[13px] text-slate-500">
                {isEditing
                  ? "Perbarui detail capaian kompetensi."
                  : "Isi sekali untuk mapel ini, lalu terapkan ke semua kelas yang kamu ampu."}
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

            <Field label="Kelas">
              {applyAll ? (
                <div className="rounded-xl bg-[#eef2ff] px-3.5 py-3 ring-1 ring-[#c7d2fe]">
                  <p className="flex items-center gap-2 text-[13px] font-medium text-[#4f46e5]">
                    <span className="h-2 w-2 rounded-full bg-[#4f46e5]" />
                    Diterapkan ke {targetKelas.length} kelas
                  </p>
                  {targetKelas.length > 0 ? (
                    <p className="mt-1 text-[12px] leading-relaxed text-slate-600">
                      {targetKelas.map((k) => k.nama_kelas).join(", ")}
                    </p>
                  ) : (
                    <p className="mt-1 text-[12px] text-slate-500">
                      Pilih mapel dulu untuk melihat kelas yang tercakup.
                    </p>
                  )}
                </div>
              ) : (
                <Select
                  value={form.kelas_id}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      kelas_id: e.target.value,
                    }))
                  }
                  disabled={myKelasList.length === 0}
                  className={`${FIELD_CLS} h-11`}
                >
                  <option value="">
                    {myKelasList.length === 0
                      ? "Tidak ada kelas yang kamu ampu"
                      : "Pilih kelas"}
                  </option>
                  {myKelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama_kelas}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field label="Mata pelajaran">
              <Select
                value={form.mapel_id}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    mapel_id: e.target.value,
                    // Pilihan kelas lama belum tentu diampu untuk mapel baru.
                    kelas_id: "",
                  }))
                }
                disabled={myMapelList.length === 0}
                className={`${FIELD_CLS} h-11`}
              >
                <option value="">
                  {myMapelList.length === 0
                    ? "Tidak ada mapel yang kamu ampu"
                    : "Pilih mapel"}
                </option>
                {myMapelList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama_mapel}
                    {m.kode_mapel ? ` (${m.kode_mapel})` : ""}
                  </option>
                ))}
              </Select>
              {myKelasList.length === 0 && (
                <p className="mt-1.5 text-[12px] text-amber-700">
                  Belum ada ploting kelas/mapel untuk akunmu. Hubungi admin/ICT.
                </p>
              )}
            </Field>

            {isEditing ? (
              <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-slate-500">
                Kamu sedang mengedit capaian satu kelas. Untuk menerapkan isi yang
                sama ke semua kelas, tambahkan capaian baru dengan opsi{" "}
                <span className="font-medium text-slate-700">
                  semua kelas
                </span>
                .
              </p>
            ) : (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 px-3.5 py-3 transition hover:bg-slate-100">
                <input
                  type="checkbox"
                  checked={applyAll}
                  onChange={(e) => setApplyAll(e.target.checked)}
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-[#4f46e5]"
                />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-slate-800">
                    Terapkan ke semua kelas untuk mapel ini
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-relaxed text-slate-500">
                    Isi cukup sekali. Capaian yang sama disimpan untuk setiap
                    kelas yang kamu ampu pada mapel ini, sehingga rapor tiap
                    kelas langsung terisi.
                  </span>
                </span>
              </label>
            )}

            <Field
              label={
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Capaian tinggi
                </span>
              }
            >
              <textarea
                value={form.capaian_tinggi}
                onChange={(e) =>
                  setForm((p) => ({ ...p, capaian_tinggi: e.target.value }))
                }
                rows={3}
                placeholder="Deskripsi capaian untuk siswa dengan nilai tinggi"
                className={`${FIELD_CLS} resize-y py-2.5 leading-relaxed`}
              />
            </Field>

            <Field
              label={
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Capaian rendah
                </span>
              }
            >
              <textarea
                value={form.capaian_rendah}
                onChange={(e) =>
                  setForm((p) => ({ ...p, capaian_rendah: e.target.value }))
                }
                rows={3}
                placeholder="Deskripsi capaian untuk siswa dengan nilai rendah"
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
                disabled={
                  saving ||
                  myKelasList.length === 0 ||
                  (!isEditing && targetKelas.length === 0)
                }
                className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#4f46e5] px-5 text-[13px] font-semibold text-white transition hover:bg-[#4338ca] disabled:opacity-50"
              >
                {saving && (
                  <Spinner className="h-3.5 w-3.5 border-white/60 border-t-transparent" />
                )}
                {isEditing ? "Simpan perubahan" : "Tambah capaian"}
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
          label="Hapus capaian kompetensi"
          z="z-[55]"
        >
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Hapus capaian kompetensi?
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
                Capaian untuk{" "}
                <span className="font-medium text-slate-800">
                  {deleteTarget.expand?.mapel_id?.nama_mapel || "-"}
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
                akan dihapus permanen dan tidak bisa dikembalikan.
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
                Hapus capaian
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: konfirmasi sebelum impor */}
      {pendingImpor && (
        <KonfirmasiImpor
          judul="Konfirmasi impor capaian kompetensi"
          subjudul="Data di bawah akan disimpan. Sel capaian yang kosong di file tidak menghapus data lama."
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
  book: "M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5zm2 14h13v2H6a2 2 0 010-2z",
  school:
    "M3 10l9-6 9 6M5 10v9h14v-9M9 19v-5h6v5",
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

// Kotak persegi berisi inisial mapel.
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

function StatusDot({ filled, color, children }) {
  const on = color === "emerald" ? "bg-emerald-400" : "bg-amber-400";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${filled ? on : "bg-slate-200"}`} />
      <span className={filled ? "" : "text-slate-400"}>{children}</span>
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

// Blok capaian di detail
function CapaianBlock({ tone, label, text }) {
  const tones = {
    emerald: {
      box: "bg-emerald-50/70",
      label: "text-emerald-700",
      dot: "bg-emerald-400",
    },
    amber: {
      box: "bg-amber-50/70",
      label: "text-amber-700",
      dot: "bg-amber-400",
    },
  };
  const t = tones[tone];
  return (
    <div className={`rounded-xl px-4 py-3 ${t.box}`}>
      <p
        className={`flex items-center gap-2 text-[12px] font-semibold ${t.label}`}
      >
        <span className={`h-2 w-2 rounded-full ${t.dot}`} />
        {label}
      </p>
      {text ? (
        <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-700">
          {text}
        </p>
      ) : (
        <p className="mt-1.5 text-[13px] text-slate-400">Belum diisi</p>
      )}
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
