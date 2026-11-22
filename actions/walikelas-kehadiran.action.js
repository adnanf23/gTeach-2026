"use server";

import * as kehadiranService from "@/services/walikelas-kehadiran.service";

export async function getKehadiranBase({ userId }) {
  return kehadiranService.getKehadiranBase({ userId });
}

export async function getKehadiranData({ userId, ujianId }) {
  return kehadiranService.getKehadiranData({ userId, ujianId });
}
