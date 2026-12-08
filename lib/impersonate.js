"use client";

import { pb } from "@/lib/pocketbase";

// Fitur "masuk sebagai": menyimpan sesi admin/ICT asal di localStorage supaya
// bisa kembali tanpa login ulang. Token guru dipasang lewat pb.authStore.
const KEY = "gt_impersonate";

export function bacaSesiImpersonate() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function sedangImpersonate() {
  return Boolean(bacaSesiImpersonate());
}

function simpanSesi(data) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(data));
}

export function hapusSesiImpersonate() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(KEY);
}

// Pasang token sebagai sesi aktif + sinkronkan cookie pb_auth untuk proxy.
export function pasangSesi(token, record) {
  pb.authStore.save(token, record);
  const cookie = encodeURIComponent(JSON.stringify({ token, record }));
  document.cookie = `pb_auth=${cookie}; path=/; max-age=604800; sameSite=lax`;
}

// Mulai impersonate: simpan sesi asal, lalu pasang sesi target.
export function mulaiImpersonate({ token, record }) {
  const sesiAsal = {
    token: pb.authStore.token,
    record: pb.authStore.record,
  };
  simpanSesi({ asal: sesiAsal, targetId: record?.id || "", targetNama: record?.nama_lengkap || "" });
  pasangSesi(token, record);
}

// Kembali ke sesi asal (admin/ICT). Return record asal atau null.
export function kembaliKeAsal() {
  const sesi = bacaSesiImpersonate();
  if (!sesi?.asal?.token) {
    hapusSesiImpersonate();
    return null;
  }
  pasangSesi(sesi.asal.token, sesi.asal.record);
  hapusSesiImpersonate();
  return sesi.asal.record;
}

export function ruteDashboard(role) {
  switch (role) {
    case "admin":
      return "/admin";
    case "ict":
      return "/ict";
    case "guru walikelas":
    case "guru pendamping":
      return "/walikelas";
    case "guru mapel":
      return "/guru-mapel";
    case "wali murid":
      return "/wali-murid";
    default:
      return "/";
  }
}
