"use server";

import * as ictEc2LogsService from "@/services/ict-ec2-logs.service";

export async function getEc2Status() {
  return ictEc2LogsService.getEc2Status();
}

export async function getEc2LogBundle(params) {
  return ictEc2LogsService.getEc2LogBundle(params);
}

export async function getEc2Health() {
  return ictEc2LogsService.getEc2Health();
}

export async function getEc2Resources() {
  return ictEc2LogsService.getEc2Resources();
}
