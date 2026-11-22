// lib/pocketbase.js
import PocketBase from "pocketbase";

const url = process.env.NEXT_PUBLIC_POCKETBASE_URL || "http://127.0.0.1:8090";
// const url = "http://127.0.0.1:8090/";
export const pb = new PocketBase(url);

pb.autoCancellation(false);

// LocalAuthStore.record mem-parse localStorage pada setiap akses sehingga
// mengembalikan objek baru tiap render. Kalau objek itu dipakai sebagai
// dependency useCallback/useEffect, efeknya dianggap berubah terus dan
// memicu fetch berulang tanpa henti. Simpan referensinya, perbarui hanya
// saat authStore berubah (login/logout/refresh).
let cachedUser = pb.authStore.record;

// Sync authStore → cookie setiap kali berubah
pb.authStore.onChange(() => {
  cachedUser = pb.authStore.record;
  pb.authStore.exportToCookie({
    httpOnly: false,
    sameSite: "Lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
});

export function isAuthenticated() {
  return pb.authStore.isValid;
}

export function getCurrentUser() {
  return cachedUser;
}

export function logout() {
  pb.authStore.clear();
  if (typeof window !== "undefined") {
    document.cookie =
      "pb_auth=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
  }
}
