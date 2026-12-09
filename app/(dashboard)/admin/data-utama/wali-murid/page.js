"use client";

import { db } from "@/lib/db";
import { useEffect, useState, useCallback } from "react";
import {
  cn,
  TINGKAT_CONFIG,
  Badge,
  Avatar,
  Select,
  ActionIconBtn,
  Modal,
  Toast,
  ConfirmDeleteModal,
  FormMentahan,
  Input,
  Field,
} from "@/components/organism/dashboard Comp/component";
import { pb } from "@/lib/pocketbase";
import { createSystemLog } from "@/lib/logger";

// ─── Helper: handle relasi siswa_id yang bisa single atau multiple ──────────
function pickSiswa(item) {
  const exp = item?.expand?.siswa_id;
  if (!exp) return null;
  if (Array.isArray(exp)) return exp[0] || null;
  return exp;
}

function pickSiswaId(item) {
  const raw = item?.siswa_id;
  if (Array.isArray(raw)) return raw[0] || "";
  return raw || "";
}

export default function AkunWaliMuridPage() {
  const [loading, setLoading] = useState(false);
  const [loadData, setLoadData] = useState(false);
  const [dataWali, setDataWali] = useState([]);
  const [siswaList, setSiswaList] = useState([]);
  const [toast, setToast] = useState(null);
  const [fetchError, setFetchError] = useState(null);

  // Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTingkat, setSelectedTingkat] = useState("semua");

  // Modal
  const [openModal, setOpenModal] = useState(false);
  const [modalMode, setModalMode] = useState(null); // tambah | hapus
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    siswa_id: "",
    username: "",
    password: "",
    verified: true,
  });

  const currentUser = () => pb.authStore.model;
  const currentPath = () =>
    typeof window !== "undefined" ? window.location.pathname : "-";

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ─── Fetch ──────────────────────────────────────────────────────────────

  const fetchWali = useCallback(async () => {
    try {
      setLoadData(true);
      setFetchError(null);

      // ⚠️ JANGAN pakai sort "-created" / "-updated"
      // collection wali_murid tidak punya field autodate.
      const data = await db.getFullList("wali_murid", {
        expand: "siswa_id,siswa_id.kelas_id",
        requestKey: null,
      });

      console.log("[wali_murid] raw:", data);
      setDataWali(data);
    } catch (error) {
      console.error("[wali_murid] gagal fetch:", error);
      setFetchError(
        error?.message ||
          error?.response?.message ||
          "Gagal mengambil data wali murid",
      );
      setDataWali([]);
    } finally {
      setLoadData(false);
    }
  }, []);

  const fetchSiswa = useCallback(async () => {
    try {
      const data = await db.getFullList("siswa", {
        expand: "kelas_id",
        requestKey: null,
        sort: "nama_siswa",
      });
      setSiswaList(data);
    } catch (error) {
      console.error("[siswa] gagal fetch:", error);
    }
  }, []);

  useEffect(() => {
    fetchSiswa();
    fetchWali();
  }, [fetchSiswa, fetchWali]);

  // ─── Filter ─────────────────────────────────────────────────────────────

  const filteredData = dataWali.filter((item) => {
    const siswa = pickSiswa(item);
    const kelas = siswa?.expand?.kelas_id;

    const matchTingkat =
      selectedTingkat === "semua" || String(kelas?.tingkat) === selectedTingkat;

    const search = searchQuery.toLowerCase();
    const namaSiswa = siswa?.nama_siswa?.toLowerCase() || "";
    const nis = siswa?.nis?.toLowerCase() || "";
    const nisn = siswa?.nisn?.toLowerCase() || "";
    const username = item.username?.toLowerCase() || "";
    const namaKelas = kelas?.nama_kelas?.toLowerCase() || "";

    const matchSearch =
      namaSiswa.includes(search) ||
      nis.includes(search) ||
      nisn.includes(search) ||
      username.includes(search) ||
      namaKelas.includes(search);

    return matchTingkat && matchSearch;
  });

  // Set siswa yang sudah punya akun (handle array)
  const siswaSudahPunyaAkun = new Set(
    dataWali.flatMap((w) => {
      const raw = w.siswa_id;
      if (Array.isArray(raw)) return raw;
      return raw ? [raw] : [];
    }),
  );

  // ─── Handlers ───────────────────────────────────────────────────────────

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function handlePilihSiswa(e) {
    const siswaId = e.target.value;
    const siswa = siswaList.find((s) => s.id === siswaId);
    setForm((prev) => ({
      ...prev,
      siswa_id: siswaId,
      username: prev.username || (siswa?.nis ? `wm${siswa.nis}` : ""),
    }));
  }

  function handleCloseModal() {
    setOpenModal(false);
    setModalMode(null);
    setDeleteTarget(null);
    setForm({ siswa_id: "", username: "", password: "", verified: true });
  }

  function openTambah() {
    setModalMode("tambah");
    setForm({ siswa_id: "", username: "", password: "", verified: true });
    setOpenModal(true);
  }

  function openDelete(item) {
    setDeleteTarget(item.id);
    setModalMode("hapus");
    setOpenModal(true);
  }

  async function handleToggleVerified(item) {
    const newVal = !item.verified;
    try {
      await db.update("wali_murid", item.id, { verified: newVal });
      setDataWali((prev) =>
        prev.map((d) => (d.id === item.id ? { ...d, verified: newVal } : d)),
      );
      showToast(
        `Akun "${item.username}" ${
          newVal ? "diverifikasi" : "dibatalkan verifikasinya"
        }`,
      );
      const user = currentUser();
      await createSystemLog({
        type: "succes",
        msg: `User '${user?.nama_lengkap || "User"} ( ${user?.role} )' mengubah status verifikasi akun wali murid '${item.username}' menjadi ${newVal}.`,
        endpoint: currentPath(),
        statusCode: 200,
        payload: { id: item.id, verified: newVal },
      });
    } catch (error) {
      console.error("Gagal toggle verified:", error);
      showToast("Gagal mengubah status verifikasi", "error");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!form.siswa_id) {
      showToast("Pilih siswa terlebih dahulu", "error");
      return;
    }
    if (!form.username) {
      showToast("Username wajib diisi", "error");
      return;
    }
    if (!form.password) {
      showToast("Password wajib diisi", "error");
      return;
    }

    try {
      setLoading(true);

      // siswa_id bisa multiple → kirim sebagai array
      const payload = {
        siswa_id: [form.siswa_id],
        username: form.username,
        verified: form.verified,
        role: "wali murid",
        password: form.password,
        passwordConfirm: form.password,
      };

      await db.create("wali_murid", payload);
      const user = currentUser();
      await createSystemLog({
        type: "succes",
        msg: `User '${user?.nama_lengkap || "User"} ( ${user?.role} )' berhasil Menambahkan akun Wali Murid.`,
        endpoint: currentPath(),
        statusCode: 200,
        payload: { form: { ...payload, password: "***" } },
      });
      showToast("Berhasil menambahkan akun wali murid");

      handleCloseModal();
      fetchWali();
    } catch (error) {
      console.error("Gagal memproses akun wali murid:", error);
      const detail =
        error?.response?.data?.username?.message ||
        error?.response?.data?.password?.message ||
        error?.message ||
        "Gagal memproses data";
      showToast(detail, "error");

      const user = currentUser();
      await createSystemLog({
        type: "error",
        msg: `User '${user?.nama_lengkap || "User"} ( ${user?.role} )' gagal memproses akun Wali Murid.`,
        endpoint: currentPath(),
        statusCode: 400,
        payload: { form: { ...form, password: "***" } },
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(e) {
    e.preventDefault();
    try {
      await db.remove("wali_murid", deleteTarget);
      showToast("Berhasil menghapus akun wali murid");
      handleCloseModal();
      fetchWali();
    } catch (error) {
      console.error("Gagal menghapus:", error);
      showToast("Gagal menghapus data", "error");
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <Toast toast={toast} />

      {/* Header */}
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-500 to-indigo-500 px-6 py-6 text-white shadow-[0_12px_30px_rgba(79,70,229,0.28)] sm:px-8 sm:py-7">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/5" />
        <div className="relative z-10">
          <p className="text-[12px] font-semibold uppercase tracking-widest text-indigo-200">
            Data Utama
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Akun Wali Murid
          </h1>
          <p className="mt-1.5 text-sm text-indigo-100">
            Kelola akun login wali murid untuk akses rapor & absensi.
          </p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center md:justify-end gap-3">
        <div className="flex gap-2">
          <button
            onClick={fetchWali}
            className="px-3 py-2 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition"
          >
            Refresh
          </button>
          <button
            onClick={openTambah}
            className="px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition"
          >
            + Tambah Akun
          </button>
        </div>
      </div>

      {/* Error banner */}
      {fetchError && (
        <div className="px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-[13px] text-red-700">
          <strong>Gagal memuat data:</strong> {fetchError}
          <button
            onClick={fetchWali}
            className="ml-2 underline hover:no-underline"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/60">
        <div className="relative flex-1">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="text"
            placeholder="Cari nama siswa, NIS, NISN, username, atau kelas..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-[13px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 placeholder-slate-400 transition-all"
          />
        </div>
        <Select native
          value={selectedTingkat}
          onChange={(e) => setSelectedTingkat(e.target.value)}
          className="w-full sm:w-44"
        >
          <option value="semua">Semua Tingkat</option>
          {Object.entries(TINGKAT_CONFIG).map(([value, config]) => (
            <option key={value} value={value}>
              {config.label}
            </option>
          ))}
        </Select>
      </div>

      {/* Table */}
      <div className="w-full bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[920px] text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200">
                {[
                  "Nama Siswa",
                  "NIS",
                  "NISN",
                  "Tingkat",
                  "Kelas",
                  "Username",
                  "Password",
                  "Status Akun",
                  "Aksi",
                ].map((h) => (
                  <th
                    key={h}
                    className={cn(
                      "px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider",
                      (h === "Status Akun" || h === "Aksi") && "text-center",
                    )}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadData ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-6 py-10 text-center text-slate-400"
                  >
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-slate-300 border-t-transparent rounded-full animate-spin" />
                      <span className="text-[13px]">Mengambil data...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-6 py-12 text-center text-slate-400"
                  >
                    <div className="text-2xl mb-2">🔐</div>
                    <p className="font-medium text-slate-500 text-sm">
                      {dataWali.length === 0
                        ? "Belum ada akun wali murid"
                        : "Data tidak ditemukan"}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {dataWali.length === 0
                        ? 'Klik "Tambah Akun" untuk membuat akun baru'
                        : "Coba ubah filter atau kata kunci pencarian"}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredData.map((item) => {
                  const siswa = pickSiswa(item);
                  const kelas = siswa?.expand?.kelas_id;
                  const tingkatConf =
                    TINGKAT_CONFIG[String(kelas?.tingkat)] || null;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-indigo-50/30 transition-colors"
                    >
                      {/* Nama Siswa */}
                      <td className="px-5 py-3.5 text-slate-700">
                        <div className="flex items-center gap-2">
                          <Avatar name={siswa?.nama_siswa || "?"} size="sm" />
                          <strong>
                            {siswa?.nama_siswa || (
                              <span className="text-slate-400 italic font-normal">
                                Siswa tidak ditemukan
                              </span>
                            )}
                          </strong>
                        </div>
                      </td>

                      {/* NIS */}
                      <td className="px-5 py-3.5 text-slate-600">
                        {siswa?.nis || "-"}
                      </td>

                      {/* NISN */}
                      <td className="px-5 py-3.5 text-slate-600">
                        {siswa?.nisn || "-"}
                      </td>

                      {/* Tingkat */}
                      <td className="px-5 py-3.5">
                        {tingkatConf ? (
                          <Badge variant={tingkatConf.variant}>
                            {tingkatConf.label}
                          </Badge>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Kelas */}
                      <td className="px-5 py-3.5 text-slate-600">
                        {kelas?.nama_kelas || "-"}
                      </td>

                      {/* Username */}
                      <td className="px-5 py-3.5 text-slate-700 font-mono">
                        {item.username || "-"}
                      </td>

                      {/* Password (masked) */}
                      <td className="px-5 py-3.5">
                        <span
                          className="font-mono text-slate-400 tracking-widest"
                          title="Password terenkripsi."
                        >
                          ••••••••
                        </span>
                      </td>

                      {/* Toggle Verified */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-center gap-2">
                          <ToggleSwitch
                            checked={!!item.verified}
                            onChange={() => handleToggleVerified(item)}
                          />
                          <span
                            className={cn(
                              "text-[11px] font-semibold",
                              item.verified
                                ? "text-emerald-600"
                                : "text-slate-400",
                            )}
                          >
                            {item.verified ? "Verified" : "Unverified"}
                          </span>
                        </div>
                      </td>

                      {/* Aksi — hanya Hapus */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center">
                          <ActionIconBtn
                            onClick={() => openDelete(item)}
                            title="Hapus"
                            color="red"
                            label="Hapus"
                          >
                            <svg
                              width="14"
                              height="14"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              viewBox="0 0 24 24"
                            >
                              <polyline points="3 6 5 6 21 6" />
                              <path d="m19 6-.867 12.142A2 2 0 0 1 16.138 20H7.862a2 2 0 0 1-1.995-1.858L5 6m5 0V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2" />
                            </svg>
                          </ActionIconBtn>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Modal */}
        <Modal
          isOpen={openModal}
          title={
            modalMode === "hapus"
              ? "Hapus Akun Wali Murid"
              : "Tambah Akun Wali Murid"
          }
          onClose={handleCloseModal}
        >
          {modalMode === "hapus" ? (
            <ConfirmDeleteModal
              kelas={deleteTarget}
              onConfirm={handleDelete}
              onCancel={handleCloseModal}
            />
          ) : (
            <FormMentahan onSubmit={handleSubmit}>
              <Field label="Siswa">
                <Select
                  name="siswa_id"
                  value={form.siswa_id}
                  onChange={handlePilihSiswa}
                  required
                >
                  <option value="">Pilih Siswa</option>
                  {siswaList.map((s) => {
                    const sudahAda = siswaSudahPunyaAkun.has(s.id);
                    const namaKelas = s.expand?.kelas_id?.nama_kelas;
                    return (
                      <option key={s.id} value={s.id} disabled={sudahAda}>
                        {s.nama_siswa} — {s.nis || "-"}
                        {namaKelas ? ` — ${namaKelas}` : ""}
                        {sudahAda ? " (sudah ada akun)" : ""}
                      </option>
                    );
                  })}
                </Select>
              </Field>

              <Field label="Username">
                <Input
                  name="username"
                  value={form.username}
                  onChange={handleChange}
                  placeholder="contoh: wm12345"
                  required
                />
              </Field>

              <Field label="Password">
                <Input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Min. 8 karakter"
                  required
                />
              </Field>

              <div className="flex items-center justify-between py-2 px-3 rounded-lg border border-slate-100 bg-slate-50/60">
                <div>
                  <p className="text-[13px] font-medium text-slate-700">
                    Status Verifikasi
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Aktifkan agar akun dianggap terverifikasi
                  </p>
                </div>
                <ToggleSwitch
                  checked={!!form.verified}
                  onChange={() =>
                    setForm((p) => ({ ...p, verified: !p.verified }))
                  }
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={loading}
                  className="px-4 py-2 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-2 transition shadow-sm disabled:bg-indigo-400"
                >
                  {loading ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </FormMentahan>
          )}
        </Modal>

        {/* Footer */}
        <div className="bg-slate-50/50 border-t border-slate-100 px-5 py-3 text-[12px] text-slate-500 flex justify-between items-center">
          <span>
            Menampilkan <strong>{filteredData.length}</strong> dari{" "}
            <strong>{dataWali.length}</strong> akun wali murid
          </span>
          {(searchQuery || selectedTingkat !== "semua") && (
            <button
              onClick={() => {
                setSearchQuery("");
                setSelectedTingkat("semua");
              }}
              className="text-[12px] text-indigo-500 hover:text-indigo-700 transition"
            >
              Reset filter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Toggle Switch ────────────────────────────────────────────────────────

function ToggleSwitch({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={disabled}
      aria-pressed={checked}
      className={cn(
        "relative inline-flex items-center w-10 h-5 rounded-full transition-colors duration-200",
        checked ? "bg-emerald-500" : "bg-slate-300",
        disabled && "opacity-50 cursor-not-allowed",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}
