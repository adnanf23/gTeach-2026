"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { pb } from "@/lib/pocketbase";
import {
  bacaSesiImpersonate,
  kembaliKeAsal,
  hapusSesiImpersonate,
  ruteDashboard,
} from "@/lib/impersonate";

// Banner yang hanya tampil saat admin/ICT sedang "masuk sebagai" guru.
// Tombol kembali memulihkan sesi admin/ICT asal tanpa login ulang.
export default function ImpersonateBanner() {
  const router = useRouter();
  // Dibaca sekali saat mount lewat initializer (client component).
  const [sesi] = useState(() => {
    const s = bacaSesiImpersonate();
    // Bersihkan bila sesi aktif bukan lagi user target (mis. sudah logout
    // atau berpindah akun), agar banner tidak tampil basi.
    if (s?.targetId && pb.authStore.record?.id !== s.targetId) {
      hapusSesiImpersonate();
      return null;
    }
    return s;
  });

  if (!sesi?.asal?.record) return null;

  const asal = sesi.asal.record;

  function kembali() {
    const record = kembaliKeAsal();
    if (record) {
      router.replace(ruteDashboard(record.role));
    } else {
      router.replace("/login");
    }
    router.refresh();
  }

  return (
    <div className="no-print pointer-events-none sticky top-0 z-[100] flex justify-center px-3 pt-2">
      <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-gradient-to-br from-indigo-600 to-indigo-500 px-3 py-1.5 text-[11px] font-semibold text-white shadow-[0_6px_18px_rgba(180,120,0,0.28)] ring-1 ring-indigo-400/5">
        <span className="truncate">
          Masuk sebagai <b>{sesi.targetNama || "guru"}</b>
        </span>
        <button
          type="button"
          onClick={kembali}
          title={`Kembali ke akun ${asal.nama_lengkap || asal.email || "admin"} (${asal.role})`}
          className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-indigo-600 transition hover:bg-indigo-600 hover:text-white"
        >
          Kembali
        </button>
      </div>
    </div>
  );
}
