"use server";

import * as impersonateService from "@/services/impersonate.service";

export async function masukSebagai({ targetUserId, passwordAkses }) {
  return impersonateService.masukSebagai({ targetUserId, passwordAkses });
}
