import "server-only";

import { getServerPb } from "@/lib/pocketbase.server";

// Kelas tempat user menjadi walikelas / pendamping.
// getFirstListItem akan error kalau hasilnya >1, jadi daftar diambil utuh.
export async function findKelasGuru(filter) {
  const pb = await getServerPb();
  return pb.collection("kelas").getFullList({
    filter,
    sort: "tingkat,nama_kelas",
    requestKey: null,
  });
}

// Siswa pada sebuah kelas.
export async function findSiswaByKelas(filter) {
  const pb = await getServerPb();
  return pb.collection("siswa").getFullList({
    filter,
    sort: "nama_siswa",
    requestKey: null,
  });
}

// Periode yang bisa dipilih: AHB & ASAS (keduanya mengisi lembar
// ketidakhadiran rapor).
export async function findUjianAksesRapor() {
  const pb = await getServerPb();
  return pb.collection("pengaturan_ujian").getFullList({
    filter: `akses_rapor = true || akses_guru_rapor = true`,
    expand: "tahun_ajaran_id",
    requestKey: null,
  });
}

// Kehadiran manual pada sebuah kelas untuk satu ujian.
export async function findKehadiranByKelas(filter) {
  const pb = await getServerPb();
  return pb.collection("kehadiran_manual").getFullList({
    filter,
    sort: "-created",
    requestKey: null,
  });
}
