"use server";

import * as ictServerLogsService from "@/services/ict-server-logs.service";

export async function getServerLogs(params) {
  return ictServerLogsService.getServerLogs(params);
}

export async function getServerLogSummary() {
  return ictServerLogsService.getServerLogSummary();
}

export async function getServerLogsBoard(params) {
  return ictServerLogsService.getServerLogsBoard(params);
}
