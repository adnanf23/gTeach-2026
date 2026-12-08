"use client";

import { useState } from "react";
import { masukSebagai } from "@/actions/impersonate.action";
import { mulaiImpersonate, ruteDashboard } from "@/lib/impersonate";

// Modal "masuk sebagai": minta password akses, ambil token target dari server,
// lalu pasang sesi dan arahkan ke dashboard guru.
export default function MasukSebagaiModal({ open, target, onClose }) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!open || !target) return null;

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!password.trim()) {
      setError("Password akses wajib diisi.");
      return;
    }
    setLoading(true);
    try {
      const res = await masukSebagai({
        targetUserId: target.id,
        passwordAkses: password,
      });
      if (res?.error) {
        setError(res.error);
        return;
      }
      mulaiImpersonate({ token: res.token, record: res.record });
      setPassword("");
      onClose?.();
      // Navigasi keras: pastikan proxy membaca cookie sesi baru.
      if (typeof window !== "undefined") {
        window.location.replace(ruteDashboard(res.record?.role));
      }
    } catch (err) {
      setError("Gagal masuk sebagai user. Coba lagi.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => !loading && onClose?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-shrink-0 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
          <h3 className="text-base font-bold text-slate-800">Masuk sebagai</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Buka dashboard atas nama user ini menggunakan password akses.
          </p>
        </div>

        <form
          onSubmit={submit}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
        >
          <div className="flex-1 space-y-3 px-4 py-4 sm:px-5">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-slate-800">
                {target.nama_lengkap || "-"}
              </p>
              <p className="text-xs text-slate-500">
                {target.username || "-"} · {target.role || "-"}
              </p>
            </div>

            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400">
              Password akses
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              placeholder="Password khusus masuk sebagai"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
            <button
              type="button"
              onClick={() => !loading && onClose?.()}
              disabled={loading}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 sm:h-9 sm:flex-none"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:h-9 sm:flex-none"
            >
              {loading ? "Memproses..." : "Masuk sebagai"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
