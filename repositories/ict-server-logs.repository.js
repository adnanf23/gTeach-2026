import "server-only";

import { getAdminPb } from "@/lib/pocketbase.server";

// Log request server PocketBase. Endpoint /api/logs hanya bisa diakses
// superuser, jadi memakai getAdminPb().

export async function findServerLogs({ page, perPage, filter, sort }) {
  const pb = await getAdminPb();
  return pb.logs.getList(page, perPage, {
    filter,
    sort,
    requestKey: null,
  });
}

export async function countServerLogs({ filter }) {
  const pb = await getAdminPb();
  return pb.logs.getList(1, 1, {
    filter,
    fields: "id",
    requestKey: null,
  });
}

// JANGAN menambahkan `pb.logs.getStats()` atau filter `data.status` di sini.
// Di server produksi (RAM 1 GB) keduanya membuat PocketBase kehabisan memori
// dan di-OOM-kill berulang kali.
