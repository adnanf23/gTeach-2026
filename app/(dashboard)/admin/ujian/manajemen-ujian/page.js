"use client";

import { db } from "@/lib/db";
import {
  getManajemenUjianInit,
  getManajemenUjianList,
} from "@/actions/ict-manajemen-ujian.action";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { isAuthenticated, getCurrentUser } from "@/lib/pocketbase";

const ALLOWED_ROLES = ["admin", "ict"];

const TINGKAT_OPTIONS = ["1", "2", "3", "4", "5", "6"];

const JENIS_UJIAN_OPTIONS = [
  { value: "ahb", label: "AHB", desc: "Hanya share PDF" },
  { value: "asas", label: "ASAS", desc: "Cetak · Semester 1" },
  { value: "asat", label: "ASAT", desc: "Cetak · Semester 2" },
  { value: "lainnya", label: "Lainnya", desc: "Ujian tambahan (mis. kelas 6)" },
];

const TEMPLATE_RAPOR_OPTIONS = ["akademik", "vocab", "tahfiz", "kombinasi"];

function jenisUjianBadge(jenis) {
  const map = {
    ahb: "bg-indigo-50 text-indigo-600 border-indigo-100",
    asas: "bg-indigo-50 text-indigo-600 border-indigo-100",
    asat: "bg-indigo-50 text-indigo-600 border-indigo-100",
    lainnya: "bg-amber-50 text-amber-700 border-amber-100",
  };
  return map[jenis] || "bg-slate-50 text-slate-500 border-slate-100";
}

const emptyForm = {
  nama_ujian: "",
  target_tingkat: [],
  target_kelas_id: [],
  template_rapor: "akademik",
  jenis_ujian: "ahb",
  status_akses: "tutup",
  akses_rapor: false,
  akses_guru_rapor: false,
};

export default function ManajemenUjianPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState("");

  const [tahunAjaranList, setTahunAjaranList] = useState([]);
  const [selectedTahunAjaranId, setSelectedTahunAjaranId] = useState(null);
  const [loadingTahunAjaran, setLoadingTahunAjaran] = useState(true);

  const [kelasList, setKelasList] = useState([]);

  const [ujianList, setUjianList] = useState([]);
  const [loadingUjian, setLoadingUjian] = useState(false);

  const [filterJenis, setFilterJenis] = useState("semua");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [savingForm, setSavingForm] = useState(false);

  const [togglingId, setTogglingId] = useState(null);
  const [togglingRaporId, setTogglingRaporId] = useState(null);
  const [creatingSkema, setCreatingSkema] = useState(false);

  // Halaman yang sama dipakai dashboard ICT dan admin: beda hanya aksen.
  const [tema] = useState(() =>
    typeof window !== "undefined" &&
    window.location.pathname.split("/")[1] === "admin"
      ? "theme-blue"
      : "theme-black",
  );
  const isAdmin = tema === "theme-blue";
  const rootLabel = isAdmin ? "Admin" : "ICT";

  const selectedTahunAjaran = useMemo(
    () => tahunAjaranList.find((t) => t.id === selectedTahunAjaranId) || null,
    [tahunAjaranList, selectedTahunAjaranId],
  );

  // 1. Auth
  useEffect(() => {
    const currentUser = getCurrentUser();
    if (!isAuthenticated() || !currentUser) {
      router.push("/login");
      return;
    }
    if (!ALLOWED_ROLES.includes(currentUser.role)) {
      setUnauthorized(true);
      setAuthChecked(true);
      setLoadingTahunAjaran(false);
      return;
    }
    setUser(currentUser);
    setAuthChecked(true);
  }, [router]);

  // 2. Ambil tahun ajaran + semua kelas
  useEffect(() => {
    if (!authChecked || unauthorized) return;
    let isMounted = true;

    async function fetchInit() {
      setLoadingTahunAjaran(true);
      setError("");
      try {
        // Baca tahun ajaran + kelas dilakukan di server action.
        const res = await getManajemenUjianInit();
        if (!isMounted) return;
        if (res.error) {
          setError(res.error);
          return;
        }
        setTahunAjaranList(res.tahunAjaranList);
        setKelasList(res.kelasList);
        setSelectedTahunAjaranId(res.selectedTahunAjaranId);
      } catch (err) {
        console.error("Error fetching init data:", err);
        if (isMounted) setError("Gagal memuat data tahun ajaran / kelas.");
      } finally {
        if (isMounted) setLoadingTahunAjaran(false);
      }
    }

    fetchInit();
    return () => {
      isMounted = false;
    };
  }, [authChecked, unauthorized]);

  // 3. Ambil daftar pengaturan_ujian
  useEffect(() => {
    if (!selectedTahunAjaranId) {
      setUjianList([]);
      return;
    }
    let isMounted = true;

    async function fetchUjian() {
      setLoadingUjian(true);
      setError("");
      try {
        // Baca daftar pengaturan_ujian dilakukan di server action.
        const res = await getManajemenUjianList(selectedTahunAjaranId);
        if (!isMounted) return;
        if (res.error) {
          setError(res.error);
          return;
        }
        setUjianList(res.ujianList);
      } catch (err) {
        console.error("Error fetching pengaturan_ujian:", err);
        if (isMounted) setError("Gagal memuat data ujian.");
      } finally {
        if (isMounted) setLoadingUjian(false);
      }
    }

    fetchUjian();
    return () => {
      isMounted = false;
    };
  }, [selectedTahunAjaranId]);

  // ---------------- Handlers ----------------
  function openAddForm() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  }

  function openEditForm(u) {
    setEditingId(u.id);
    setForm({
      nama_ujian: u.nama_ujian || "",
      target_tingkat: u.target_tingkat || [],
      target_kelas_id: Array.isArray(u.target_kelas_id)
        ? u.target_kelas_id
        : u.target_kelas_id
          ? [u.target_kelas_id]
          : [],
      template_rapor: u.template_rapor || "akademik",
      jenis_ujian: u.jenis_ujian || "ahb",
      status_akses: u.status_akses || "tutup",
      akses_rapor: !!u.akses_rapor,
      akses_guru_rapor: !!u.akses_guru_rapor,
    });
    setShowForm(true);
  }

  function toggleTingkat(t) {
    setForm((f) => ({
      ...f,
      target_tingkat: f.target_tingkat.includes(t)
        ? f.target_tingkat.filter((x) => x !== t)
        : [...f.target_tingkat, t],
      target_kelas_id: [],
    }));
  }

  function toggleKelasSpesifik(kelasId) {
    setForm((f) => ({
      ...f,
      target_kelas_id: f.target_kelas_id.includes(kelasId)
        ? f.target_kelas_id.filter((x) => x !== kelasId)
        : [...f.target_kelas_id, kelasId],
    }));
  }

  async function submitForm() {
    if (
      !form.nama_ujian.trim() ||
      form.target_tingkat.length === 0 ||
      !selectedTahunAjaranId
    ) {
      setError("Nama ujian dan minimal 1 tingkat sasaran wajib diisi.");
      return;
    }
    setSavingForm(true);
    setError("");
    try {
      const payload = {
        nama_ujian: form.nama_ujian.trim(),
        tahun_ajaran_id: selectedTahunAjaranId,
        target_tingkat: form.target_tingkat,
        target_kelas_id: form.target_kelas_id,
        template_rapor: form.template_rapor,
        jenis_ujian: form.jenis_ujian,
        status_akses: form.status_akses,
        akses_rapor: !!form.akses_rapor,
        akses_guru_rapor: !!form.akses_guru_rapor,
      };

      if (editingId) {
        const updated = await db.update("pengaturan_ujian", editingId, payload);
        setUjianList((prev) =>
          prev.map((u) => (u.id === updated.id ? updated : u)),
        );
      } else {
        const created = await db.create("pengaturan_ujian", payload);
        setUjianList((prev) => [...prev, created]);
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ ...emptyForm });
    } catch (err) {
      console.error("Error saving pengaturan_ujian:", err);
      setError("Gagal menyimpan pengaturan ujian.");
    } finally {
      setSavingForm(false);
    }
  }

  async function deleteUjian(id) {
    if (
      !confirm(
        "Hapus ujian ini? Seluruh nilai ujian siswa yang sudah terlanjur diinput untuk ujian ini juga akan hilang.",
      )
    )
      return;
    try {
      await db.remove("pengaturan_ujian", id);
      setUjianList((prev) => prev.filter((u) => u.id !== id));
    } catch (err) {
      console.error("Error deleting pengaturan_ujian:", err);
      setError("Gagal menghapus ujian.");
    }
  }

  async function toggleStatusAkses(u) {
    const nextStatus = u.status_akses === "buka" ? "tutup" : "buka";
    setTogglingId(u.id);
    setError("");
    try {
      const updated = await db.update("pengaturan_ujian", u.id, {
        status_akses: nextStatus,
      });
      setUjianList((prev) =>
        prev.map((x) => (x.id === updated.id ? updated : x)),
      );
    } catch (err) {
      console.error("Error toggling status_akses:", err);
      setError("Gagal mengubah status akses ujian.");
    } finally {
      setTogglingId(null);
    }
  }

  async function toggleAksesRapor(u) {
    const next = !u.akses_rapor;
    setTogglingRaporId(u.id);
    setError("");
    try {
      const updated = await db.update("pengaturan_ujian", u.id, {
        akses_rapor: next,
      });
      setUjianList((prev) =>
        prev.map((x) => (x.id === updated.id ? updated : x)),
      );
    } catch (err) {
      console.error("Error toggling akses_rapor:", err);
      setError("Gagal mengubah akses rapor.");
    } finally {
      setTogglingRaporId(null);
    }
  }

  async function buatSkemaStandar() {
    if (!selectedTahunAjaran) return;
    const semester = selectedTahunAjaran.semester;
    const jenisFinal = semester === "1" ? "asas" : "asat";
    const labelFinal = semester === "1" ? "ASAS" : "ASAT";

    const sudahAda = (jenis) => ujianList.some((u) => u.jenis_ujian === jenis);

    const toCreate = [];
    if (!sudahAda("ahb")) {
      toCreate.push({
        nama_ujian: `AHB Semester ${semester}`,
        jenis_ujian: "ahb",
      });
    }
    if (!sudahAda(jenisFinal)) {
      toCreate.push({
        nama_ujian: `${labelFinal} Semester ${semester}`,
        jenis_ujian: jenisFinal,
      });
    }

    if (toCreate.length === 0) {
      setError("AHB dan " + labelFinal + " untuk tahun ajaran ini sudah ada.");
      return;
    }

    setCreatingSkema(true);
    setError("");
    try {
      const created = await Promise.all(
        toCreate.map((item) =>
          db.create("pengaturan_ujian", {
            nama_ujian: item.nama_ujian,
            tahun_ajaran_id: selectedTahunAjaranId,
            target_tingkat: TINGKAT_OPTIONS,
            target_kelas_id: [],
            template_rapor: "akademik",
            jenis_ujian: item.jenis_ujian,
            status_akses: "tutup",
            akses_rapor: false,
            requestKey: null,
          }),
        ),
      );
      setUjianList((prev) => [...prev, ...created]);
    } catch (err) {
      console.error("Error creating skema standar:", err);
    } finally {
      setCreatingSkema(false);
      location.reload();
    }
  }

  const filteredUjianList = ujianList.filter((u) =>
    filterJenis === "semua" ? true : u.jenis_ujian === filterJenis,
  );

  // ---------------- Render ----------------

  if (!authChecked) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-500">
        Memeriksa sesi login...
      </div>
    );
  }

  if (unauthorized) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <h1 className="text-lg font-semibold text-red-700">Akses Ditolak</h1>
        <p className="mt-2 text-sm text-red-600">
          Halaman ini hanya dapat diakses oleh admin atau ICT.
        </p>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-slate-50 text-slate-800 ${tema}`}>
      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Breadcrumb */}
        <div className="mb-6 text-xs text-slate-400 flex items-center gap-2">
          <span>{rootLabel}</span> <span>/</span>{" "}
          <span className="text-slate-800 font-medium">Manajemen Ujian</span>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Manajemen Ujian
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Atur skema ujian (AHB/ASAS/ASAT), buka/tutup akses nilai ujian,
              dan kontrol akses buka rapor per tingkat.
            </p>
          </div>

          {!loadingTahunAjaran && tahunAjaranList.length > 0 && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-500">
                Tahun Ajaran:
              </label>
              <select
                value={selectedTahunAjaranId || ""}
                onChange={(e) => setSelectedTahunAjaranId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-accent-500 shadow-sm"
              >
                {tahunAjaranList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tahun} · Semester {t.semester}{" "}
                    {t.is_aktif ? "(Aktif)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Banner ringkasan */}
        {selectedTahunAjaran && (
          <div className="accent-banner mb-8 rounded-[28px] p-6 sm:p-8 text-white shadow-[0_12px_30px_rgba(79,70,229,0.28)] relative overflow-hidden">
            <div className="absolute top-0 right-0 -mt-16 -mr-16 h-64 w-64 rounded-full bg-white/5 blur-2xl pointer-events-none" />

            <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-white/60 font-semibold mb-2">
                  Tahun Ajaran {selectedTahunAjaran.tahun} · Semester{" "}
                  {selectedTahunAjaran.semester}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  {ujianList.length} Ujian Terdaftar
                </h2>
                <p className="text-sm text-white/60 mt-2">
                  Kelola skema penilaian dan status akses nilai siswa.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingSkema}
                onClick={buatSkemaStandar}
                className="rounded-lg bg-white/10 border border-white/20 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition disabled:opacity-50 backdrop-blur-sm whitespace-nowrap"
              >
                {creatingSkema ? "Membuat..." : "+ Buat Skema Standar"}
              </button>
            </div>
          </div>
        )}

        {/* Filter & Tambah */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto rounded-2xl bg-white p-1 no-scrollbar w-full sm:w-fit shadow-[0_4px_14px_rgba(79,70,229,0.08)]">
            {[{ value: "semua", label: "Semua" }, ...JENIS_UJIAN_OPTIONS].map(
              (opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFilterJenis(opt.value)}
                  className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                    filterJenis === opt.value
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            onClick={openAddForm}
            className="accent-primary rounded-lg px-5 py-2.5 text-xs font-semibold shadow-sm transition whitespace-nowrap"
          >
            + Tambah Ujian
          </button>
        </div>

        {/* Form tambah/edit */}
        {showForm && (
          <div className="mb-8 rounded-2xl border border-accent-100 bg-accent-50/40 p-6 shadow-sm space-y-5">
            <h3 className="text-base font-bold text-slate-900">
              {editingId ? "Edit Ujian" : "Ujian Baru"}
            </h3>

            <div>
              <label className="text-xs font-medium text-slate-500">
                Nama Ujian
              </label>
              <input
                type="text"
                value={form.nama_ujian}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nama_ujian: e.target.value }))
                }
                placeholder="Contoh: Try Out I, Ujian Sekolah, ASAS Semester 1"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-accent-500 transition-colors placeholder:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="text-xs font-medium text-slate-500">
                  Jenis Ujian
                </label>
                <select
                  value={form.jenis_ujian}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, jenis_ujian: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-accent-500 transition-colors"
                >
                  {JENIS_UJIAN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} — {opt.desc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500">
                  Template Rapor
                </label>
                <select
                  value={form.template_rapor}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, template_rapor: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-accent-500 transition-colors"
                >
                  {TEMPLATE_RAPOR_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500">
                  Akses Preview Rapor Guru
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      akses_guru_rapor: !f.akses_guru_rapor,
                    }))
                  }
                  className={`mt-1.5 flex h-[42px] w-full items-center justify-between rounded-lg border px-3 text-sm transition ${
                    form.akses_guru_rapor
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                      : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  <span>{form.akses_guru_rapor ? "Dibuka" : "Ditutup"}</span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      form.akses_guru_rapor ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  />
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500">
                Tingkat Sasaran
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {TINGKAT_OPTIONS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTingkat(t)}
                    className={`h-9 w-9 rounded-lg text-sm font-bold border transition ${
                      form.target_tingkat.includes(t)
                        ? "bg-accent-600 text-white border-accent-600"
                        : "bg-white text-slate-500 border-slate-300 hover:border-accent-400"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {form.target_tingkat.length > 0 && (
              <div>
                <label className="text-xs font-medium text-slate-500">
                  Kelas Spesifik{" "}
                  <span className="text-slate-400 font-normal">
                    (opsional — kosongkan berarti semua kelas di tingkat
                    terpilih)
                  </span>
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {kelasList
                    .filter((k) =>
                      form.target_tingkat.includes(String(k.tingkat)),
                    )
                    .map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => toggleKelasSpesifik(k.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                          form.target_kelas_id.includes(k.id)
                            ? "bg-accent-600 text-white border-accent-600"
                            : "bg-white text-slate-500 border-slate-300 hover:border-accent-400"
                        }`}
                      >
                        {k.nama_kelas}
                      </button>
                    ))}
                  {kelasList.filter((k) =>
                    form.target_tingkat.includes(String(k.tingkat)),
                  ).length === 0 && (
                    <p className="text-xs text-slate-400 italic">
                      Tidak ada kelas terdaftar untuk tingkat yang dipilih.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Status akses: nilai ujian & rapor */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="text-xs font-medium text-slate-500">
                  Status Akses Nilai Ujian
                </label>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, status_akses: "tutup" }))
                    }
                    className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold border transition ${
                      form.status_akses === "tutup"
                        ? "bg-slate-700 text-white border-slate-700"
                        : "bg-white text-slate-500 border-slate-300 hover:border-slate-400"
                    }`}
                  >
                    Tutup Nilai
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, status_akses: "buka" }))
                    }
                    className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold border transition ${
                      form.status_akses === "buka"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-slate-500 border-slate-300 hover:border-emerald-300"
                    }`}
                  >
                    Buka Nilai
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500">
                  Akses Buka Rapor
                </label>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, akses_rapor: false }))
                    }
                    className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold border transition ${
                      !form.akses_rapor
                        ? "bg-slate-700 text-white border-slate-700"
                        : "bg-white text-slate-500 border-slate-300 hover:border-slate-400"
                    }`}
                  >
                    Tutup Rapor
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, akses_rapor: true }))}
                    className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold border transition ${
                      form.akses_rapor
                        ? "bg-amber-500 text-white border-amber-500"
                        : "bg-white text-slate-500 border-slate-300 hover:border-amber-300"
                    }`}
                  >
                    Buka Rapor
                  </button>
                </div>
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-4 border-t border-accent-100">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="rounded-lg px-5 py-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingForm}
                onClick={submitForm}
                className="accent-primary rounded-lg px-6 py-2.5 text-xs font-semibold disabled:opacity-50 transition"
              >
                {savingForm ? "Menyimpan..." : "Simpan Ujian"}
              </button>
            </div>
          </div>
        )}

        {/* Daftar ujian */}
        {loadingUjian ? (
          <LoadingGrid />
        ) : filteredUjianList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500 text-sm shadow-sm">
            {ujianList.length === 0
              ? 'Belum ada ujian untuk tahun ajaran ini. Klik "Buat Skema Standar" atau "Tambah Ujian" untuk mulai.'
              : "Tidak ada ujian dengan jenis ini."}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredUjianList.map((u) => {
              const kelasSpesifik = u.expand?.target_kelas_id;
              const kelasSpesifikList = Array.isArray(kelasSpesifik)
                ? kelasSpesifik
                : kelasSpesifik
                  ? [kelasSpesifik]
                  : [];
              return (
                <div
                  key={u.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-5 hover:shadow-md transition-shadow"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded border ${jenisUjianBadge(u.jenis_ujian)}`}
                      >
                        {u.jenis_ujian || "—"}
                      </span>
                      <span className="text-[10px] font-medium text-slate-600 bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
                        {u.template_rapor}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded ${
                          u.status_akses === "buka"
                            ? "text-emerald-700 bg-emerald-50 border border-emerald-100"
                            : "text-slate-500 bg-slate-100 border border-slate-200"
                        }`}
                      >
                        {u.status_akses === "buka"
                          ? "● Nilai Terbuka"
                          : "○ Nilai Tertutup"}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded ${
                          u.akses_rapor
                            ? "text-amber-700 bg-amber-50 border border-amber-100"
                            : "text-slate-500 bg-slate-100 border border-slate-200"
                        }`}
                      >
                        {u.akses_rapor ? "● Rapor Terbuka" : "○ Rapor Tertutup"}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-3">
                      {u.nama_ujian}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1.5">
                      Tingkat {(u.target_tingkat || []).join(", ") || "—"}
                      {kelasSpesifikList.length > 0 && (
                        <>
                          {" "}
                          · Kelas:{" "}
                          {kelasSpesifikList
                            .map((k) => k.nama_kelas)
                            .join(", ")}
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      disabled={togglingId === u.id}
                      onClick={() => toggleStatusAkses(u)}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold border transition disabled:opacity-50 ${
                        u.status_akses === "buka"
                          ? "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                      }`}
                    >
                      {togglingId === u.id
                        ? "..."
                        : u.status_akses === "buka"
                          ? "Tutup Nilai"
                          : "Buka Nilai"}
                    </button>

                    <button
                      type="button"
                      disabled={togglingRaporId === u.id}
                      onClick={() => toggleAksesRapor(u)}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold border transition disabled:opacity-50 ${
                        u.akses_rapor
                          ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                          : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                      }`}
                      title="Kontrol akses buka rapor untuk wali/orang tua"
                    >
                      {togglingRaporId === u.id
                        ? "..."
                        : u.akses_rapor
                          ? "Tutup Rapor"
                          : "Buka Rapor"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(u)}
                      className="rounded-lg p-2.5 text-slate-400 hover:bg-slate-100 hover:text-accent-600 transition-colors"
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
                      type="button"
                      onClick={() => deleteUjian(u.id)}
                      className="rounded-lg p-2.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function LoadingGrid() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="h-24 animate-pulse rounded-2xl bg-white border border-slate-200 shadow-sm"
        />
      ))}
    </div>
  );
}
