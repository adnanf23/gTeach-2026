"use server";

import * as catatanKokurikulerService from "@/services/walikelas-catatan-kokurikuler.service";

export async function getCatatanKokurikulerBase() {
  return catatanKokurikulerService.getCatatanKokurikulerBase();
}

export async function getCatatanKokurikulerData({ userId }) {
  return catatanKokurikulerService.getCatatanKokurikulerData({ userId });
}
