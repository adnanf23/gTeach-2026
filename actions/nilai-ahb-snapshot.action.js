"use server";

import * as snapshotService from "@/services/nilai-ahb-snapshot.service";

export async function getNilaiAhbTerbeku(params) {
  return snapshotService.getNilaiAhbTerbeku(params);
}
