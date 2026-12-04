"use server";

import * as nilaiLogService from "@/services/nilai-log.service";

export async function catatPerubahanNilai(entries) {
  return nilaiLogService.catatPerubahan(entries);
}

export async function getRiwayatPerubahanNilai(params) {
  return nilaiLogService.getRiwayatPerubahan(params);
}

export async function pulihkanPerubahanNilai(params) {
  return nilaiLogService.pulihkanPerubahan(params);
}
