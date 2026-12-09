"use client";

import { db } from "@/lib/db";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
// Sesuaikan path import berikut dengan lokasi file pocketbase client di project-mu
import { isAuthenticated, getCurrentUser } from "@/lib/pocketbase";
import Select from "@/components/atoms/select/component";

// Role user yang dianggap "guru" dan bisa diploting mengajar mapel/kelas.
// Admin & ICT sengaja tidak dimasukkan karena mereka bukan pengajar.
const GURU_ROLES = ["guru walikelas", "guru pendamping", "guru mapel"];

// =========================================================
// Helper
// =========================================================
// Kelas mana saja yang "berhak" untuk sebuah mapel: kelas dengan tingkat
// yang ada di mapel.target_tingkat, ATAU kelas yang ditandai secara spesifik
// di mapel.spesifik_kelas_id. Inilah sumber kebenaran, bukan input manual.
// Aturan: kalau spesifik_kelas_id TERISI, target_tingkat diabaikan sepenuhnya
// (mapel hanya berlaku utk kelas yg tercantum). Kalau KOSONG, berlaku untuk
// semua kelas yang tingkatnya cocok target_tingkat.
function eligibleKelasForMapel(mapel, kelasList) {
  if (!mapel) return [];
  const specificIds = mapel.spesifik_kelas_id || [];
  if (specificIds.length > 0) {
    return kelasList.filter((k) => specificIds.includes(k.id));
  }
  const targetTingkat = (mapel.target_tingkat || []).map((t) => String(t));
  return kelasList.filter((k) => targetTingkat.includes(String(k.tingkat)));
}

function mapelSubtitle(mapel) {
  if (!mapel) return "";
  const specificIds = mapel.spesifik_kelas_id || [];
  if (specificIds.length > 0) {
    return `Khusus ${specificIds.length} kelas`;
  }
  if (mapel.target_tingkat && mapel.target_tingkat.length > 0) {
    return `Tingkat ${mapel.target_tingkat.join(", ")} (semua kelas)`;
  }
  return "";
}

// Warna avatar guru: konsisten per guru (di-hash dari id)
const AVATAR_STYLES = [
  "bg-indigo-100 text-indigo-700",
  "bg-indigo-100 text-indigo-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
  "bg-indigo-100 text-indigo-700",
  "bg-indigo-100 text-indigo-700",
];

function avatarStyle(id = "") {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_STYLES[h % AVATAR_STYLES.length];
}

function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

const fieldClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 shadow-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20";

// =========================================================
// Ikon (inline SVG, tanpa dependency tambahan)
// =========================================================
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
  refresh: (
    <>
      <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
      <path d="M3 12A9 9 0 0 1 18.5 5.8L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M3 21v-5h5" />
    </>
  ),
  check: <path d="m5 12 5 5 9-10" />,
  alert: (
    <>
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    </>
  ),
  x: <path d="M18 6 6 18M6 6l12 12" />,
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.9" />
      <path d="M16 3.1a4 4 0 0 1 0 7.8" />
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

// =========================================================
// Popup notifikasi (toast)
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
        className="pointer-events-auto flex w-full max-w-sm animate-[toast-in_0.25s_ease-out] items-start gap-3 rounded-3xl bg-white p-3.5 shadow-xl shadow-slate-900/10 motion-reduce:animate-none"
      >
        <span
          className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-white ${
            isSuccess ? "bg-emerald-500" : "bg-rose-500"
          }`}
        >
          <Icon name={isSuccess ? "check" : "alert"} className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            {isSuccess ? "Berhasil" : "Terjadi masalah"}
          </p>
          <p className="mt-0.5 text-sm text-slate-500">{toast.text}</p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          aria-label="Tutup notifikasi"
        >
          <Icon name="x" />
        </button>
      </div>
    </div>
  );
}

const emptyForm = { guruId: "", mapelId: "" };

export default function PlotingGuruPageAdmin() {
  const router = useRouter();

  // ---------------- Auth ----------------
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }
    setUser(getCurrentUser());
    setCheckingAuth(false);
  }, [router]);

  const canManage = user && (user.role === "admin" || user.role === "ict");

  // ---------------- Data master ----------------
  const [guruList, setGuruList] = useState([]);
  const [mapelList, setMapelList] = useState([]);
  const [kelasList, setKelasList] = useState([]);
  const [plotingList, setPlotingList] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [message, setMessage] = useState(null);
  const closeToast = useCallback(() => setMessage(null), []);

  const loadAll = useCallback(async () => {
    setLoadingData(true);
    try {
      const [guru, mapel, kelas, ploting] = await Promise.all([
        db.getFullList("users", {
          filter: GURU_ROLES.map((r) => `role="${r}"`).join(" || "),
          sort: "nama_lengkap",
          requestKey: null,
        }),
        db.getFullList("mata_pelajaran", { sort: "nama_mapel", requestKey: null }),
        db.getFullList("kelas", { sort: "nama_kelas", requestKey: null }),
        db.getFullList("ploting_guru", { requestKey: null }),
      ]);
      setGuruList(guru);
      setMapelList(mapel);
      setKelasList(kelas);
      setPlotingList(ploting);
    } catch (e) {
      setMessage({
        type: "error",
        text: "Gagal memuat data. Silakan muat ulang halaman.",
      });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    loadAll();
  }, [user, loadAll]);

  // Lookup cepat by id
  const guruById = useMemo(
    () => Object.fromEntries(guruList.map((g) => [g.id, g])),
    [guruList],
  );
  const mapelById = useMemo(
    () => Object.fromEntries(mapelList.map((m) => [m.id, m])),
    [mapelList],
  );
  const kelasById = useMemo(
    () => Object.fromEntries(kelasList.map((k) => [k.id, k])),
    [kelasList],
  );

  // ---------------- Sorted list ----------------
  // Satu baris ploting_guru = satu kombinasi guru + mapel, dengan kelas_id
  // berupa array (multi-select). Tampilannya dikelompokkan per guru.
  const sortedPloting = useMemo(() => {
    return [...plotingList].sort((a, b) => {
      const na = guruById[a.guru_id]?.nama_lengkap || "";
      const nb = guruById[b.guru_id]?.nama_lengkap || "";
      const byGuru = na.localeCompare(nb);
      if (byGuru !== 0) return byGuru;
      const ma = mapelById[a.mapel_id]?.nama_mapel || "";
      const mb = mapelById[b.mapel_id]?.nama_mapel || "";
      return ma.localeCompare(mb);
    });
  }, [plotingList, guruById, mapelById]);

  // Ploting yang kelas tersimpannya sudah beda dengan kelas yang seharusnya
  // berlaku sekarang (mis. target_tingkat mapel berubah setelah ploting dibuat).
  const outOfSyncIds = useMemo(() => {
    const set = new Set();
    for (const r of plotingList) {
      const current = eligibleKelasForMapel(
        mapelById[r.mapel_id],
        kelasList,
      ).map((k) => k.id);
      const saved = r.kelas_id || [];
      if (
        saved.length !== current.length ||
        saved.some((kid) => !current.includes(kid))
      ) {
        set.add(r.id);
      }
    }
    return set;
  }, [plotingList, mapelById, kelasList]);

  const guruTerplotingCount = useMemo(
    () => new Set(plotingList.map((r) => r.guru_id)).size,
    [plotingList],
  );

  // ---------------- Pencarian ----------------
  const [search, setSearch] = useState("");
  const filteredPloting = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return sortedPloting;
    return sortedPloting.filter((r) => {
      const guruName = guruById[r.guru_id]?.nama_lengkap || "";
      const mapelName = mapelById[r.mapel_id]?.nama_mapel || "";
      const kelasNames = (r.kelas_id || [])
        .map((kid) => kelasById[kid]?.nama_kelas || "")
        .join(" ");
      return (
        guruName.toLowerCase().includes(term) ||
        mapelName.toLowerCase().includes(term) ||
        kelasNames.toLowerCase().includes(term)
      );
    });
  }, [sortedPloting, search, guruById, mapelById, kelasById]);

  // Kelompokkan per guru untuk tampilan
  const groups = useMemo(() => {
    const map = new Map();
    for (const r of filteredPloting) {
      const key = r.guru_id || "none";
      if (!map.has(key)) {
        map.set(key, { key, guru: guruById[r.guru_id], items: [] });
      }
      map.get(key).items.push(r);
    }
    return [...map.values()];
  }, [filteredPloting, guruById]);

  // ---------------- Form modal (create / edit) ----------------
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null); // record ploting_guru asal saat mode edit
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const selectedMapel = mapelById[form.mapelId] || null;
  const eligibleKelas = useMemo(
    () => eligibleKelasForMapel(selectedMapel, kelasList),
    [selectedMapel, kelasList],
  );
  const eligibleKelasIds = useMemo(
    () => eligibleKelas.map((k) => k.id),
    [eligibleKelas],
  );

  // Kelas yang sudah tersimpan di record yang sedang diedit (buat preview
  // "tetap" vs "baru ditambah" vs "akan dilepas" ketika mapel/guru berubah).
  const originalKelasIds = useMemo(
    () => new Set(editingRecord?.kelas_id || []),
    [editingRecord],
  );
  const kelasAkanDilepas = useMemo(() => {
    if (!editingRecord) return [];
    return (editingRecord.kelas_id || [])
      .filter((kid) => !eligibleKelasIds.includes(kid))
      .map((kid) => kelasById[kid])
      .filter(Boolean);
  }, [editingRecord, eligibleKelasIds, kelasById]);

  function openCreateModal() {
    setEditingRecord(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(record) {
    setEditingRecord(record);
    setForm({ guruId: record.guru_id, mapelId: record.mapel_id });
    setFormError(null);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
  }

  // Tutup modal dengan tombol Escape
  useEffect(() => {
    if (!modalOpen) return;
    function onKey(e) {
      if (e.key === "Escape") setModalOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);

    if (!form.guruId || !form.mapelId) {
      setFormError("Guru dan mata pelajaran wajib dipilih.");
      return;
    }

    const mapel = mapelById[form.mapelId];
    const eligible = eligibleKelasForMapel(mapel, kelasList);

    if (eligible.length === 0) {
      setFormError(
        "Mapel ini belum memiliki target tingkat / kelas spesifik. Atur dulu di data mata pelajaran.",
      );
      return;
    }

    // Cegah duplikat: satu guru + satu mapel cuma boleh punya 1 record ploting.
    const duplikat = plotingList.find(
      (r) =>
        r.guru_id === form.guruId &&
        r.mapel_id === form.mapelId &&
        r.id !== editingRecord?.id,
    );
    if (duplikat) {
      setFormError(
        "Guru ini sudah diploting untuk mapel ini. Edit data yang sudah ada, jangan buat baru.",
      );
      return;
    }

    setSaving(true);
    try {
      const eligibleIds = eligible.map((k) => k.id);

      if (editingRecord) {
        // Kalau guru atau mapel diganti (bukan sekadar sinkron ulang kelas),
        // cek dulu apakah ploting lama ini sudah punya Lingkup Materi / Nilai
        // Ujian. Kalau ada, JANGAN diubah diam-diam -- academic data bisa jadi
        // tidak nyambung lagi. Arahkan user hapus dulu lewat tombol "Hapus".
        const guruOrMapelBerubah =
          editingRecord.guru_id !== form.guruId ||
          editingRecord.mapel_id !== form.mapelId;

        if (guruOrMapelBerubah) {
          const plotingFilter = `ploting_guru_id="${editingRecord.id}"`;
          const [lingkup, nilaiUjian] = await Promise.all([
            db.getFullList("lingkup_materi", { filter: plotingFilter, requestKey: null }),
            db.getFullList("nilai_ujian", { filter: plotingFilter, requestKey: null }),
          ]);
          if (lingkup.length > 0 || nilaiUjian.length > 0) {
            setFormError(
              `Tidak bisa mengganti guru/mapel di sini karena masih ada ${lingkup.length} lingkup materi dan ${nilaiUjian.length} nilai ujian terkait ploting ini. Hapus dulu ploting ini lewat tombol "Hapus" di daftar (akan menampilkan ringkasan data yang ikut terhapus), lalu buat ploting baru.`,
            );
            setSaving(false);
            return;
          }
        }

        await db.update("ploting_guru", editingRecord.id,
          {
            guru_id: form.guruId,
            mapel_id: form.mapelId,
            kelas_id: eligibleIds,
          },
          { requestKey: null },);

        setMessage({
          type: "success",
          text: `Ploting diperbarui — tertaut ke ${eligibleIds.length} kelas.`,
        });
      } else {
        await db.create("ploting_guru", {
            guru_id: form.guruId,
            mapel_id: form.mapelId,
            kelas_id: eligibleIds,
          },
          { requestKey: null },);

        setMessage({
          type: "success",
          text: `Ploting ditambahkan untuk ${eligibleIds.length} kelas otomatis.`,
        });
      }

      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError("Gagal menyimpan data. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  // ---------------- Hapus record ----------------
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  // Ringkasan data terkait (lingkup materi / nilai) yang akan ikut terhapus
  const [deleteImpact, setDeleteImpact] = useState(null); // { id, loading, error, lingkupIds, nilaiUjianIds, nilaiHarianCount, lingkupCount, nilaiUjianCount }

  // Sebelum menghapus, cek dulu apakah ploting ini masih dipakai oleh Lingkup
  // Materi / Nilai Ujian / Nilai Harian. PocketBase menolak (400) menghapus
  // record yang masih direferensikan oleh relasi WAJIB di collection lain,
  // jadi kita perlu bersihkan turunannya dulu sebelum menghapus ploting_guru-nya.
  async function prepareDeleteRecord(record) {
    setConfirmDeleteId(record.id);
    setDeleteImpact({ id: record.id, loading: true });
    try {
      const plotingFilter = `ploting_guru_id="${record.id}"`;

      const [lingkup, nilaiUjian] = await Promise.all([
        db.getFullList("lingkup_materi", { filter: plotingFilter, requestKey: null }),
        db.getFullList("nilai_ujian", { filter: plotingFilter, requestKey: null }),
      ]);

      let nilaiHarianCount = 0;
      if (lingkup.length > 0) {
        const lingkupFilter = lingkup
          .map((l) => `lingkup_materi_id="${l.id}"`)
          .join(" || ");
        const nilaiHarian = await db.getFullList("nilai_harian", {
          filter: lingkupFilter,
          requestKey: null,
        });
        nilaiHarianCount = nilaiHarian.length;
      }

      setDeleteImpact({
        id: record.id,
        loading: false,
        lingkupIds: lingkup.map((l) => l.id),
        nilaiUjianIds: nilaiUjian.map((n) => n.id),
        lingkupCount: lingkup.length,
        nilaiUjianCount: nilaiUjian.length,
        nilaiHarianCount,
      });
    } catch (e) {
      setDeleteImpact({ id: record.id, loading: false, error: true });
    }
  }

  async function handleDeleteRecord(record) {
    setDeleting(true);
    try {
      const impact =
        deleteImpact && deleteImpact.id === record.id ? deleteImpact : null;

      if (impact && !impact.error) {
        // Urutan hapus wajib dari yang paling "bawah" dulu:
        // nilai harian -> lingkup materi -> nilai ujian -> ploting guru.
        if (impact.lingkupIds.length > 0) {
          const lingkupFilter = impact.lingkupIds
            .map((id) => `lingkup_materi_id="${id}"`)
            .join(" || ");
          const nilaiHarian = await db.getFullList("nilai_harian", {
            filter: lingkupFilter,
            requestKey: null,
          });
          await Promise.all(
            nilaiHarian.map((n) =>
              db.remove("nilai_harian", n.id, { requestKey: null }),
            ),
          );
          await Promise.all(
            impact.lingkupIds.map((id) =>
              db.remove("lingkup_materi", id, { requestKey: null }),
            ),
          );
        }
        if (impact.nilaiUjianIds.length > 0) {
          await Promise.all(
            impact.nilaiUjianIds.map((id) =>
              db.remove("nilai_ujian", id, { requestKey: null }),
            ),
          );
        }
      }

      await db.remove("ploting_guru", record.id, { requestKey: null });
      setMessage({ type: "success", text: "Ploting berhasil dihapus." });
      await loadAll();
    } catch (e) {
      setMessage({
        type: "error",
        text: "Gagal menghapus data. Kemungkinan masih ada data nilai/lingkup materi terkait yang belum bisa dibersihkan otomatis.",
      });
    } finally {
      setDeleting(false);
      setConfirmDeleteId(null);
      setDeleteImpact(null);
    }
  }

  // ---------------- Sinkron cepat (tanpa ganti guru/mapel) ----------------
  // Kalau target_tingkat / spesifik_kelas_id di mapel berubah setelah ploting
  // dibuat, tombol ini menyamakan ulang kelas_id tanpa perlu buka modal edit.
  const [syncingId, setSyncingId] = useState(null);
  async function handleSyncKelas(record) {
    const mapel = mapelById[record.mapel_id];
    const eligible = eligibleKelasForMapel(mapel, kelasList).map((k) => k.id);
    setSyncingId(record.id);
    try {
      await db.update("ploting_guru", record.id, { kelas_id: eligible }, { requestKey: null });
      setMessage({
        type: "success",
        text: `Kelas disinkronkan ulang (${eligible.length} kelas).`,
      });
      await loadAll();
    } catch (e) {
      setMessage({ type: "error", text: "Gagal menyinkronkan kelas." });
    } finally {
      setSyncingId(null);
    }
  }

  // =========================================================
  // Render
  // =========================================================
  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <Spinner className="h-5 w-5 text-indigo-600" />
          Memuat...
        </div>
      </div>
    );
  }

  const stats = [
    {
      label: "Total ploting",
      value: plotingList.length,
      tone: "text-slate-900",
    },
    {
      label: "Guru terploting",
      value: guruTerplotingCount,
      suffix: `dari ${guruList.length}`,
      tone: "text-slate-900",
    },
    {
      label: "Perlu sinkron",
      value: outOfSyncIds.size,
      tone: outOfSyncIds.size > 0 ? "text-amber-600" : "text-slate-900",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <style>{`
        @keyframes toast-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes sheet-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      <Toast toast={message} onClose={closeToast} />

      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:py-8">
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-500 to-indigo-500 px-6 py-6 text-white shadow-[0_12px_30px_rgba(79,70,229,0.28)] sm:px-8 sm:py-7">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/5" />
        <div className="relative z-10">
          <p className="text-[12px] font-semibold uppercase tracking-widest text-indigo-200">
            Manajemen
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Ploting Guru
          </h1>
          <p className="mt-1.5 text-sm text-indigo-100">Atur penempatan guru ke kelas dan mata pelajaran.</p>
        </div>
      </div>

        {/* Ringkasan */}
        <div className="grid grid-cols-1 divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {stats.map((s) => (
            <div key={s.label} className="px-4 py-3.5 sm:px-5">
              <p className="text-xs text-slate-500">{s.label}</p>
              <p
                className={`mt-1 flex items-baseline gap-1.5 text-2xl font-semibold tabular-nums tracking-tight ${s.tone}`}
              >
                {loadingData ? (
                  <span className="inline-block h-7 w-10 animate-pulse rounded-md bg-slate-100" />
                ) : (
                  <>
                    {s.value}
                    {s.suffix && (
                      <span className="text-xs font-normal text-slate-400">
                        {s.suffix}
                      </span>
                    )}
                  </>
                )}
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
              placeholder="Cari guru, mapel, atau kelas..."
              aria-label="Cari ploting"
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
          {canManage && (
            <button
              onClick={openCreateModal}
              className="ml-auto inline-flex h-10 flex-shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 active:scale-[0.98]"
            >
              <Icon name="plus" />
              Tambah ploting
            </button>
          )}
        </div>

        {/* Daftar ploting, dikelompokkan per guru */}
        {loadingData ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]"
              >
                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                  <div className="h-9 w-9 animate-pulse rounded-full bg-slate-100" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-36 animate-pulse rounded bg-slate-100" />
                    <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
                  </div>
                </div>
                <div className="space-y-2.5 px-4 py-4">
                  <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
                  <div className="flex gap-1.5">
                    <div className="h-5 w-14 animate-pulse rounded-full bg-slate-100" />
                    <div className="h-5 w-14 animate-pulse rounded-full bg-slate-100" />
                    <div className="h-5 w-14 animate-pulse rounded-full bg-slate-100" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Icon name={search ? "search" : "users"} className="h-6 w-6" />
            </span>
            <p className="mt-4 text-sm font-semibold text-slate-800">
              {search ? "Tidak ada hasil yang cocok" : "Belum ada ploting guru"}
            </p>
            <p className="mt-1 max-w-xs text-sm text-slate-500">
              {search
                ? "Coba kata kunci lain atau hapus pencarian."
                : "Tambahkan ploting pertama untuk menentukan siapa mengajar mapel apa."}
            </p>
            {!search && canManage && (
              <button
                onClick={openCreateModal}
                className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-700"
              >
                <Icon name="plus" />
                Tambah ploting
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => {
              const guru = group.guru;
              const guruName = guru?.nama_lengkap || "(guru tidak ditemukan)";

              return (
                <section
                  key={group.key}
                  className="overflow-hidden rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]"
                >
                  {/* Header guru */}
                  <header className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
                    <div
                      className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold ${avatarStyle(group.key)}`}
                    >
                      {initials(guru?.nama_lengkap)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="truncate text-sm font-semibold text-slate-900">
                          {guruName}
                        </h3>
                        {guru && guru.is_aktif === false && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      {guru?.role && (
                        <p className="text-xs capitalize text-slate-500">
                          {guru.role}
                        </p>
                      )}
                    </div>
                    <span className="flex-shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                      {group.items.length} mapel
                    </span>
                  </header>

                  {/* Baris ploting (mapel + kelas) */}
                  <div className="divide-y divide-slate-100">
                    {group.items.map((r) => {
                      const mapel = mapelById[r.mapel_id];
                      const isConfirming = confirmDeleteId === r.id;
                      const kelasIds = r.kelas_id || [];
                      const outOfSync = outOfSyncIds.has(r.id);
                      const impact =
                        deleteImpact && deleteImpact.id === r.id
                          ? deleteImpact
                          : null;
                      const hasImpact =
                        impact &&
                        !impact.loading &&
                        !impact.error &&
                        (impact.lingkupCount > 0 ||
                          impact.nilaiUjianCount > 0 ||
                          impact.nilaiHarianCount > 0);

                      return (
                        <div key={r.id} className="px-4 py-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-sm font-medium text-slate-800">
                                  {mapel?.nama_mapel ||
                                    "(mapel tidak ditemukan)"}
                                </span>
                                {mapel?.kode_mapel && (
                                  <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                                    {mapel.kode_mapel}
                                  </span>
                                )}
                                {outOfSync && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200">
                                    <Icon name="alert" className="h-3 w-3" />
                                    Perlu sinkron
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-400">
                                {kelasIds.length} kelas tertaut
                              </p>
                            </div>

                            {canManage && !isConfirming && (
                              <div className="flex flex-shrink-0 items-center gap-1">
                                {outOfSync && (
                                  <button
                                    onClick={() => handleSyncKelas(r)}
                                    disabled={syncingId === r.id}
                                    className="mr-1 inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-100 disabled:opacity-50"
                                  >
                                    {syncingId === r.id ? (
                                      <Spinner className="h-3.5 w-3.5" />
                                    ) : (
                                      <Icon
                                        name="refresh"
                                        className="h-3.5 w-3.5"
                                      />
                                    )}
                                    Sinkron
                                  </button>
                                )}
                                <button
                                  onClick={() => openEditModal(r)}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                                  aria-label={`Edit ploting ${mapel?.nama_mapel || ""}`}
                                  title="Edit"
                                >
                                  <Icon name="edit" />
                                </button>
                                <button
                                  onClick={() => prepareDeleteRecord(r)}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                                  aria-label={`Hapus ploting ${mapel?.nama_mapel || ""}`}
                                  title="Hapus"
                                >
                                  <Icon name="trash" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Chip daftar kelas yang tertaut */}
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {kelasIds.length === 0 ? (
                              <span className="text-xs italic text-slate-400">
                                Belum ada kelas tertaut
                              </span>
                            ) : (
                              kelasIds.map((kid) => (
                                <span
                                  key={kid}
                                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                                >
                                  {kelasById[kid]?.nama_kelas ||
                                    "(kelas tidak ditemukan)"}
                                </span>
                              ))
                            )}
                          </div>

                          {/* Konfirmasi hapus + ringkasan dampak */}
                          {isConfirming && (
                            <div
                              className={`mt-3 rounded-xl border p-3 ${
                                hasImpact || impact?.error
                                  ? "border-rose-200 bg-rose-50"
                                  : "border-slate-200 bg-slate-50"
                              }`}
                            >
                              <p
                                className={`text-xs leading-relaxed ${
                                  hasImpact || impact?.error
                                    ? "text-rose-700"
                                    : "text-slate-600"
                                }`}
                              >
                                {impact?.loading ? (
                                  <span className="inline-flex items-center gap-2">
                                    <Spinner className="h-3.5 w-3.5" />
                                    Mengecek data terkait...
                                  </span>
                                ) : impact?.error ? (
                                  "Gagal mengecek data terkait, tapi Anda tetap bisa mencoba hapus."
                                ) : hasImpact ? (
                                  <>
                                    Menghapus ploting ini akan ikut menghapus{" "}
                                    <span className="font-semibold">
                                      {impact.lingkupCount} lingkup materi
                                    </span>
                                    ,{" "}
                                    <span className="font-semibold">
                                      {impact.nilaiHarianCount} nilai harian
                                    </span>
                                    , dan{" "}
                                    <span className="font-semibold">
                                      {impact.nilaiUjianCount} nilai ujian
                                    </span>{" "}
                                    yang terkait. Yakin lanjutkan?
                                  </>
                                ) : (
                                  "Tidak ada data nilai/lingkup materi terkait. Aman untuk dihapus."
                                )}
                              </p>
                              <div className="mt-2.5 flex items-center justify-end gap-2">
                                <button
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    setDeleteImpact(null);
                                  }}
                                  disabled={deleting}
                                  className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                                >
                                  Batal
                                </button>
                                <button
                                  onClick={() => handleDeleteRecord(r)}
                                  disabled={deleting || impact?.loading}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white transition hover:bg-rose-700 disabled:opacity-50"
                                >
                                  {deleting && (
                                    <Spinner className="h-3.5 w-3.5" />
                                  )}
                                  Ya, hapus
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal form tambah/edit (bottom sheet di HP, dialog di layar besar) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:px-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ploting-modal-title"
            className="flex max-h-[92vh] w-full animate-[sheet-in_0.2s_ease-out] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl motion-reduce:animate-none sm:max-w-md sm:rounded-2xl"
          >
            <div className="flex flex-shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
              <div>
                <h2
                  id="ploting-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {editingRecord ? "Edit ploting guru" : "Tambah ploting guru"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Pilih guru dan mata pelajaran. Kelas ditentukan otomatis dari
                  data mapel.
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

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col"><div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              {/* Pilih guru */}
              <div>
                <label
                  htmlFor="ploting-guru"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Guru
                </label>
                <Select
                  id="ploting-guru"
                  value={form.guruId}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, guruId: e.target.value }))
                  }
                  placeholder="Pilih guru"
                  className={fieldClass}
                >
                  <option value="">Pilih guru</option>
                  {guruList.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nama_lengkap} ({g.role})
                      {g.is_aktif === false ? " · nonaktif" : ""}
                    </option>
                  ))}
                </Select>
              </div>

              {/* Pilih mapel */}
              <div>
                <label
                  htmlFor="ploting-mapel"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Mata pelajaran
                </label>
                <Select
                  id="ploting-mapel"
                  value={form.mapelId}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, mapelId: e.target.value }))
                  }
                  placeholder="Pilih mata pelajaran"
                  className={fieldClass}
                >
                  <option value="">Pilih mata pelajaran</option>
                  {mapelList.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama_mapel} ({m.kode_mapel})
                    </option>
                  ))}
                </Select>
                {selectedMapel && mapelSubtitle(selectedMapel) && (
                  <p className="mt-1.5 text-xs text-slate-400">
                    {mapelSubtitle(selectedMapel)}
                  </p>
                )}
              </div>

              {/* Preview kelas otomatis -- tidak ada input manual di sini */}
              {form.mapelId && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-700">
                      Kelas tertaut
                    </p>
                    {eligibleKelas.length > 0 && (
                      <span className="text-xs text-slate-400">
                        {eligibleKelas.length} kelas
                      </span>
                    )}
                  </div>
                  {eligibleKelas.length === 0 ? (
                    <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-700 ring-1 ring-amber-200">
                      <Icon
                        name="alert"
                        className="mt-0.5 h-3.5 w-3.5 flex-shrink-0"
                      />
                      Mapel ini belum punya target tingkat / kelas spesifik.
                      Atur dulu di data mata pelajaran.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      {eligibleKelas.map((k) => {
                        const sudahAda = originalKelasIds.has(k.id);
                        return (
                          <span
                            key={k.id}
                            title={
                              sudahAda
                                ? "Sudah tertaut sebelumnya"
                                : "Akan ditambahkan"
                            }
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              sudahAda
                                ? "bg-slate-200 text-slate-600"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {k.nama_kelas}
                          </span>
                        );
                      })}
                      {kelasAkanDilepas.map((k) => (
                        <span
                          key={`remove-${k.id}`}
                          title="Sudah tidak eligible, akan dilepas dari ploting ini"
                          className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-600 line-through"
                        >
                          {k.nama_kelas}
                        </span>
                      ))}
                    </div>
                  )}
                  {(eligibleKelas.length > 0 ||
                    kelasAkanDilepas.length > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-slate-300" />
                        Sudah tertaut
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        Baru ditambahkan
                      </span>
                      {kelasAkanDilepas.length > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-rose-400" />
                          Akan dilepas
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200"
                >
                  <Icon name="alert" className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <p>{formError}</p>
                </div>
              )}

              </div>
              <div className="flex flex-shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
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
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving && <Spinner />}
                  {saving
                    ? "Menyimpan..."
                    : editingRecord
                      ? "Simpan perubahan"
                      : "Tambah ploting"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
