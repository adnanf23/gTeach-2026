import "server-only";

import { describeError } from "@/lib/app-error";
import { getCurrentUserServer } from "@/lib/pocketbase.server";
import * as userRepository from "@/repositories/user.repository";
import { writeLog } from "@/services/systemLog.service";

// Fitur "masuk sebagai": admin/ict membuka dashboard guru tanpa tahu password
// guru, memakai password akses khusus dari env. Token guru diterbitkan di server
// (superuser) lalu dikirim ke klien untuk dipasang sebagai sesi.
const ROLE_BOLEH = new Set(["admin", "ict"]);

export async function masukSebagai({ targetUserId, passwordAkses }) {
  try {
    const pemanggil = await getCurrentUserServer();
    if (!pemanggil) {
      return { error: "Sesi tidak ditemukan. Login ulang." };
    }
    if (!ROLE_BOLEH.has(pemanggil.role)) {
      return { error: "Hanya admin/ICT yang boleh memakai fitur ini." };
    }

    const passwordEnv = process.env.IMPERSONATE_PASSWORD || "";
    if (!passwordEnv) {
      return {
        error:
          "Password akses belum diatur di server (IMPERSONATE_PASSWORD).",
      };
    }
    if (!passwordAkses || passwordAkses !== passwordEnv) {
      await writeLog({
        type: "warning",
        msg: `Percobaan 'masuk sebagai' gagal: password akses salah oleh ${pemanggil.nama_lengkap || pemanggil.id}.`,
        endpoint: "-",
        statusCode: 403,
        payload: { targetUserId },
      });
      return { error: "Password akses salah." };
    }

    if (!targetUserId) return { error: "User target tidak dipilih." };

    const target = await userRepository.findUserAsAdmin(targetUserId);
    if (!target) return { error: "User target tidak ditemukan." };
    if (!target.is_aktif) {
      return { error: "Akun target sedang nonaktif." };
    }

    const res = await userRepository.impersonateUserAsAdmin(targetUserId);
    if (!res?.token || !res?.record) {
      return { error: "Gagal membuat sesi untuk user target." };
    }

    await writeLog({
      type: "info",
      msg: `'Masuk sebagai' oleh ${pemanggil.nama_lengkap || pemanggil.id} (${pemanggil.role}) -> ${target.nama_lengkap || target.id} (${target.role}).`,
      endpoint: "-",
      statusCode: 200,
      payload: {
        oleh: pemanggil.id,
        oleh_role: pemanggil.role,
        target: target.id,
        target_role: target.role,
      },
    });

    return {
      token: res.token,
      record: res.record,
      error: null,
    };
  } catch (error) {
    return { error: describeError(error) };
  }
}
