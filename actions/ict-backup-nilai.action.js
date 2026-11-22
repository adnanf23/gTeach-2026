"use server";

import * as backupService from "@/services/ict-backup-nilai.service";

// Server action untuk Download All Nilai (backup ZIP per periode rapor).
// Tipis: seluruh pembacaan data didelegasikan ke services.

export async function getBackupNilaiInit() {
  return backupService.getBackupNilaiInit();
}

export async function getBackupLegerKelas(params) {
  return backupService.getLegerPeriode(params);
}

export async function getBackupKelasRaporData(params) {
  return backupService.getKelasRaporData(params);
}

export async function getBackupRaporSiswa(params) {
  return backupService.getRaporSiswa(params);
}
