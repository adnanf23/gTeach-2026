"use server";

import * as legerService from "@/services/walikelas-nilai-leger.service";

export async function getWalikelasLegerBase({ userId }) {
  return legerService.getLegerBase({ userId });
}

export async function getWalikelasLegerData({ userId, ujianId }) {
  return legerService.getLegerData({ userId, ujianId });
}
