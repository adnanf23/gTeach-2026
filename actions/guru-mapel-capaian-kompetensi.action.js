"use server";

import * as capaianService from "@/services/guru-mapel-capaian-kompetensi.service";

export async function getCapaianKompetensiBase() {
  return capaianService.getCapaianKompetensiBase();
}

export async function getCapaianKompetensiData({ userId, ujianId }) {
  return capaianService.getCapaianKompetensiData({ userId, ujianId });
}
