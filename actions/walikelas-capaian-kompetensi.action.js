"use server";

import * as capaianKompetensiService from "@/services/walikelas-capaian-kompetensi.service";

export async function getCapaianKompetensiBase() {
  return capaianKompetensiService.getCapaianKompetensiBase();
}

export async function getCapaianKompetensiData({ userId, ujianId }) {
  return capaianKompetensiService.getCapaianKompetensiData({
    userId,
    ujianId,
  });
}
