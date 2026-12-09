"use client";

// Master Ekskul — sub halaman khusus admin/ICT. Nama ekskul berlaku untuk
// semua kelas dan semua semester; halaman ini terpisah dari Ploting Ekskul.
//
// Tambah/ubah/hapus memakai modal overlay, bukan prompt/confirm browser.

import { useCallback, useEffect, useState } from "react";
import Modal from "@/components/atoms/modal/component";
import { getCurrentUser } from "@/lib/pocketbase";
import {
  getEkskulBase,
  addEkskulMaster,
  renameEkskulMaster,
  removeEkskulMaster,
} from "@/actions/ekskul.action";

const ACCENT = {
  blue: {
    btn: "bg-[#3b6ef5] hover:bg-[#2f5fe0] focus-visible:ring-[#3b6ef5]",
    focus: "focus:border-[#3b6ef5] focus:ring-[#3b6ef5]/20",
    text: "text-[#3b6ef5]",
  },
  indigo: {
    btn: "bg-[#4f46e5] hover:bg-[#4338ca] focus-visible:ring-[#4f46e5]",
    focus: "focus:border-[#4f46e5] focus:ring-[#4f46e5]/20",
    text: "text-[#4f46e5]",
  },
  dark: {
    btn: "bg-gray-900 hover:bg-black focus-visible:ring-gray-900",
    focus: "focus:border-gray-900 focus:ring-gray-900/20",
    text: "text-gray-900",
  },
};

const CARD = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const FIELD =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm transition focus:outline-none focus:ring-2";

function Spinner({ className = "h-4 w-4" }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      aria-hidden="true"
    />
  );
}

function Icon({ name, className = "h-4 w-4" }) {
  const paths = {
    plus: <path d="M12 5v14M5 12h14" />,
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2" />
        <path d="M19 6l-1 14H6L5 6" />
        <path d="M10 11v6M14 11v6" />
      </>
    ),
    alert: (
      <>
        <path d="M12 9v4M12 17h.01" />
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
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

export default function EkskulMasterPanel({ accent = "blue" } = {}) {
  const tone = ACCENT[accent] || ACCENT.blue;

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [ekskulList, setEkskulList] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [pesan, setPesan] = useState(null);

  // modal: null | { mode: "tambah" | "ubah" | "hapus", ekskul? }
  const [modal, setModal] = useState(null);
  const [nama, setNama] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      if (alive) setUser(getCurrentUser());
    })();
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const res = await getEkskulBase({ userId: user.id, role: user.role });
    if (res.error) setPesan({ type: "error", text: res.error });
    setEkskulList(res.ekskulList || []);
    setCanManage(!!res.canManageMaster);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [load]);

  function bukaTambah() {
    setNama("");
    setError("");
    setModal({ mode: "tambah" });
  }

  function bukaUbah(ekskul) {
    setNama(ekskul.nama);
    setError("");
    setModal({ mode: "ubah", ekskul });
  }

  function bukaHapus(ekskul) {
    setError("");
    setModal({ mode: "hapus", ekskul });
  }

  function tutupModal() {
    if (saving) return;
    setModal(null);
    setError("");
  }

  async function simpan(e) {
    e.preventDefault();
    if (!modal) return;
    setError("");

    if (modal.mode === "tambah") {
      const bersih = nama.trim();
      if (!bersih) return setError("Nama ekskul wajib diisi.");
      setSaving(true);
      const res = await addEkskulMaster({ nama: bersih, role: user?.role });
      setSaving(false);
      if (res.error) return setError(res.error);
      setModal(null);
      await load();
      setPesan({ type: "success", text: `Ekskul "${bersih}" ditambahkan.` });
      return;
    }

    if (modal.mode === "ubah") {
      const bersih = nama.trim();
      if (!bersih) return setError("Nama ekskul wajib diisi.");
      setSaving(true);
      const res = await renameEkskulMaster({
        id: modal.ekskul.id,
        nama: bersih,
        role: user?.role,
      });
      setSaving(false);
      if (res.error) return setError(res.error);
      setModal(null);
      await load();
      setPesan({ type: "success", text: "Ekskul diubah." });
      return;
    }

    if (modal.mode === "hapus") {
      setBusyId(modal.ekskul.id);
      setSaving(true);
      const res = await removeEkskulMaster({
        id: modal.ekskul.id,
        role: user?.role,
      });
      setSaving(false);
      setBusyId(null);
      if (res.error) return setError(res.error);
      setModal(null);
      await load();
      setPesan({ type: "success", text: "Ekskul dihapus." });
    }
  }

  const judulModal =
    modal?.mode === "tambah"
      ? "Tambah Ekskul"
      : modal?.mode === "ubah"
        ? "Ubah Nama Ekskul"
        : "Hapus Ekskul";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Master Ekskul
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">
            Daftar nama ekskul yang bisa dipilih di Ploting Ekskul.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={bukaTambah}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-medium text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${tone.btn}`}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            Tambah Ekskul
          </button>
        )}
      </div>

      {pesan && (
        <div
          className={`${CARD} px-4 py-3 text-[13px] ${
            pesan.type === "error" ? "text-red-700" : "text-emerald-700"
          }`}
        >
          {pesan.text}
        </div>
      )}

      {!canManage && !loading && (
        <div className={`${CARD} px-4 py-3 text-[13px] text-slate-700`}>
          Hanya admin dan ICT yang dapat mengubah master ekskul.
        </div>
      )}

      <div className={`${CARD} overflow-x-auto`}>
        <table className="w-full min-w-[420px] border-collapse text-left">
          <thead>
            <tr>
              <th className="w-12 border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-500">
                No
              </th>
              <th className="border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-500">
                Nama Ekskul
              </th>
              <th className="w-40 border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-500">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={3} className="px-4 py-12">
                  <span className="flex items-center justify-center gap-2 text-sm text-slate-500">
                    <Spinner className={`h-4 w-4 ${tone.text}`} />
                    Memuat data...
                  </span>
                </td>
              </tr>
            )}

            {!loading && ekskulList.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-12 text-center text-sm text-slate-500">
                  Belum ada ekskul.
                </td>
              </tr>
            )}

            {!loading &&
              ekskulList.map((e, idx) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50">
                  <td className="border-b border-slate-100 px-3 py-2.5 text-sm tabular-nums text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="border-b border-slate-100 px-3 py-2.5 text-sm font-medium text-slate-800">
                    {e.nama}
                  </td>
                  <td className="border-b border-slate-100 px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => bukaUbah(e)}
                        disabled={!canManage || busyId === e.id}
                        className={`cursor-pointer rounded px-1 text-xs font-semibold transition hover:underline disabled:opacity-40 ${tone.text}`}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => bukaHapus(e)}
                        disabled={!canManage || busyId === e.id}
                        className="cursor-pointer rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                        aria-label={`Hapus ${e.nama}`}
                      >
                        {busyId === e.id ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : (
                          <Icon name="trash" className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={!!modal} onClose={tutupModal} title={judulModal}>
        <form onSubmit={simpan} className="space-y-4">
          {modal?.mode === "hapus" ? (
            <div className="flex items-start gap-3 rounded-xl bg-red-50 p-3">
              <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                <Icon name="alert" className="h-3.5 w-3.5" />
              </span>
              <p className="text-sm text-slate-700">
                Hapus ekskul{" "}
                <span className="font-semibold">{modal?.ekskul?.nama}</span> dari
                daftar? Plotting siswa pada ekskul ini harus dihapus lebih dulu.
              </p>
            </div>
          ) : (
            <div>
              <label
                htmlFor="nama-ekskul"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Nama Ekskul
              </label>
              <input
                id="nama-ekskul"
                type="text"
                value={nama}
                onChange={(ev) => setNama(ev.target.value)}
                placeholder="Contoh: Handball"
                autoFocus
                className={`${FIELD} ${tone.focus}`}
              />
            </div>
          )}

          {error && <p className="text-[13px] text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={tutupModal}
              disabled={saving}
              className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                (modal?.mode !== "hapus" && !nama.trim())
              }
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-medium text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-40 ${
                modal?.mode === "hapus"
                  ? "bg-red-600 hover:bg-red-700 focus-visible:ring-red-600"
                  : tone.btn
              }`}
            >
              {saving && <Spinner className="h-3.5 w-3.5" />}
              {modal?.mode === "hapus" ? "Hapus" : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
