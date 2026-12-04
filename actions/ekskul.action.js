"use server";

import * as ekskulService from "@/services/ekskul.service";

export async function getEkskulBase(params) {
  return ekskulService.getEkskulBase(params);
}

export async function getEkskulKelasData(params) {
  return ekskulService.getEkskulKelasData(params);
}

export async function addEkskulMaster(params) {
  return ekskulService.addEkskulMaster(params);
}

export async function renameEkskulMaster(params) {
  return ekskulService.renameEkskulMaster(params);
}

export async function removeEkskulMaster(params) {
  return ekskulService.removeEkskulMaster(params);
}

export async function savePlottingEkskul(params) {
  return ekskulService.savePlottingEkskul(params);
}

export async function saveCatatanEkskul(params) {
  return ekskulService.saveCatatanEkskul(params);
}

export async function imporEkskul(params) {
  return ekskulService.imporEkskul(params);
}
