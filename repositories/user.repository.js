import "server-only";

import { getAdminPb } from "@/lib/pocketbase.server";

// Update record user memakai hak superuser (bypass rules PocketBase).
export async function updateUserAsAdmin(userId, data) {
  const pb = await getAdminPb();
  return pb.collection("users").update(userId, data);
}

// Ambil satu user (untuk info "masuk sebagai"), memakai hak superuser.
export async function findUserAsAdmin(userId) {
  const pb = await getAdminPb();
  return pb.collection("users").getOne(userId, { requestKey: null });
}

// Buat token auth untuk user target tanpa password (fitur "masuk sebagai").
// Endpoint impersonate hanya tersedia untuk superuser.
export async function impersonateUserAsAdmin(userId) {
  const pb = await getAdminPb();
  const res = await pb.send(
    `/api/collections/users/impersonate/${userId}`,
    {
      method: "POST",
      requestKey: null,
    },
  );
  return res;
}
