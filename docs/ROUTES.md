# Peta Rute gTech Academic

77 `page.js` + 6 `layout.js`. Semua `page.js` adalah client component (`"use client"`).
Base: `app/`. Lihat `AGENTS.md` untuk pola layer; file ini hanya peta rute.

## Root & auth
| Rute | File | Isi |
|---|---|---|
| `/` | `app/page.js` | Landing hero marketing, statis, tanpa data |
| (root layout) | `app/layout.js` | Font Geist, metadata "gTech Academic", `translate="no"` |
| `/login` | `app/(auth)/login/page.js` | Login staf, `pb.authWithPassword` di client |
| `/login-wali-murid` | `app/(auth)/login-wali-murid/page.js` | Login wali murid |
| `POST /api/ocr` | `app/api/ocr/route.js` | Satu-satunya REST route; gambar -> Groq vision -> JSON nilai |

## admin (`app/(dashboard)/admin/`)
`layout.js` = sidebar + cek sesi + logout.

| Rute | Isi |
|---|---|
| `/admin` | Dashboard |
| `/admin/ai-analisis` | Analisis AI (gradient loading box, konsumsi action AI) |
| `/admin/akademik/tahfizh/komponen` | Manajer komponen tahfizh |
| `/admin/atur-nilai` | Atur bobot/presentase penilaian (ikon SVG inline) |
| `/admin/catatan-kasus` | Catatan kasus siswa |
| `/admin/data-utama/data-guru` | CRUD guru/staf |
| `/admin/data-utama/data-kelas` | CRUD kelas |
| `/admin/data-utama/data-kelas/[id]` | Detail kelas |
| `/admin/data-utama/data-siswa` | CRUD siswa |
| `/admin/data-utama/wali-murid` | CRUD wali murid |
| `/admin/manajemen/mapel` | CRUD mata pelajaran |
| `/admin/manajemen/ploting-guru` | Ploting guru ke kelas/mapel |
| `/admin/monitoring-harian/absensi` | Monitoring absensi (2374 ln) |
| `/admin/monitoring-harian/agenda-mengajar` | Monitoring agenda mengajar |
| `/admin/nilai-siswa/all-nilai` | Daftar nilai semua kelas |
| `/admin/nilai-siswa/all-nilai/[kelasId]/[mapelId]` | Nilai per kelas+mapel |
| `/admin/nilai-siswa/download-nilai` | Download nilai (Excel/ZIP) |
| `/admin/nilai-siswa/rekap-nilai` | Rekap nilai; `JENIS_UTS="ahb"`, `JENIS_UAS="asas"` |
| `/admin/rapor/monitoring` | Monitoring kesiapan rapor (`MAPEL_KATEGORI_DIPAKAI=["umum"]`) |
| `/admin/rapor/pengaturan` | Pengaturan rapor per semester/ujian |
| `/admin/rapor/print` | Cetak rapor F4 (2582 ln) |
| `/admin/ujian/manajemen-ujian` | CRUD ujian |
| `/admin/uploader` | Import massal nilai/komponen (2033 ln) |

## ict (`app/(dashboard)/ict/`)
Mirror admin dengan nama menu sedikit beda + fitur khusus ICT.

| Rute | Isi |
|---|---|
| `/ict` | Dashboard ICT (aksen **hitam `gray-900`**, bukan biru) |
| `/ict/ai-analisis` | Sama dengan admin |
| `/ict/akademik/tahfizh/komponen` | Sama dengan admin |
| `/ict/catatan-kasus` | Sama dengan admin |
| `/ict/data-utama/{data-guru,data-kelas,data-kelas/[id],data-siswa,wali-murid}` | Sama dengan admin |
| `/ict/manajemen-utama/mapel` | = `admin/manajemen/mapel` |
| `/ict/manajemen-utama/ploting-guru` | = `admin/manajemen/ploting-guru` |
| `/ict/monitoring-harian/absensi` | 2324 ln |
| `/ict/monitoring-harian/agenda-mengajar` | Monitoring agenda |
| `/ict/nilai-siswa/full-data` | Daftar leger |
| `/ict/nilai-siswa/full-data/[kelasId]/[mapelId]` | **Leger nilai mentah** (3598 ln) |
| `/ict/nilai-siswa/nilai` | Rekap nilai + export (`getKelasDanSiswaCount`, `getLegerKelasData`, `getNilaiMentahExportData`) |
| `/ict/nilai-siswa/download-nilai` | Download nilai |
| `/ict/onboarding` | **Backup DB** via `getAdminPb` (satu-satunya selain `user.repository.js`) |
| `/ict/rapor/monitoring-kesiapan` | ≈ `admin/rapor/monitoring` |
| `/ict/rapor/pengaturan` | Pengaturan rapor |
| `/ict/rapor/print` | Cetak rapor (2112 ln) |
| `/ict/rapor/ttd` | Kelola tanda tangan rapor |
| `/ict/system-logs` | Log sistem realtime (`lib/system-log-cache.js`) |
| `/ict/system-logs/statistik` | Statistik log (`getSystemLogCounts`, `getLogCounts`) |
| `/ict/ujian/manajemen-ujian` | CRUD ujian |

## walikelas (`app/(dashboard)/walikelas/`)
Guru walikelas + guru pendamping.

| Rute | Isi |
|---|---|
| `/walikelas` | Dashboard wali kelas |
| `/walikelas/harian/absensi` | Absensi kelas sendiri |
| `/walikelas/harian/agenda` | Agenda mengajar (1888 ln) |
| `/walikelas/menu-utama/catatan-kasus` | Catatan kasus kelas |
| `/walikelas/menu-utama/data-kelas` | Siswa di kelas sendiri |
| `/walikelas/menu-utama/guru-pengajar` | Guru pengajar kelas |
| `/walikelas/nilai/leger` | Leger nilai kelas |
| `/walikelas/nilai/penilaian` | Daftar mapel untuk dinilai |
| `/walikelas/nilai/penilaian/[id]` | Input nilai per mapel (4065 ln) |
| `/walikelas/rapor/capaian-kompetensi` | Capaian kompetensi (terikat `ujian_id`) |
| `/walikelas/rapor/catatan-kokurikuler` | Catatan kokurikuler (terikat `ujian_id`) |
| `/walikelas/rapor/catatan-siswa` | Catatan siswa (terikat `ujian_id`) |
| `/walikelas/rapor/kehadiran` | Rekap kehadiran |
| `/walikelas/rapor/preview-rapor` | **Preview rapor semua jenis** (1831 ln) — switch `template_rapor`: tahfiz / ahb / asas |
| `/walikelas/rapor/status-kelengkapan` | Status kelengkapan rapor |
| `/walikelas/profile` | Profil + TTD |

## guru-mapel (`app/(dashboard)/guru-mapel/`)
| Rute | Isi |
|---|---|
| `/guru-mapel` | Dashboard guru mapel |
| `/guru-mapel/daftar-kelas` | Kelas yang diajar |
| `/guru-mapel/daftar-kelas/[id]` | Detail kelas |
| `/guru-mapel/harian/absensi` | Absensi |
| `/guru-mapel/harian/agenda` | Agenda mengajar |
| `/guru-mapel/harian/penilaian` | Penilaian step 1 — pilih mapel |
| `/guru-mapel/harian/penilaian/[plotingId]` | Penilaian step 2 — pilih kelas |
| `/guru-mapel/harian/penilaian/[plotingId]/[kelasId]` | Penilaian step 3 — input nilai |
| `/guru-mapel/profile` | Profil |

## wali-murid (`app/(dashboard)/wali-murid/`)
| Rute | Isi |
|---|---|
| `/wali-murid` | Dashboard wali murid |
| `/wali-murid/absensi` | Absensi anak |
| `/wali-murid/rapor` | Rapor anak (2056 ln) |

## Catatan kesetaraan
- `admin/*` dan `ict/*` sering duplikat; perubahan fitur harus menyentuh keduanya.
- Rapor print ada di `admin/rapor/print`, `ict/rapor/print`, dan preview di `walikelas/rapor/preview-rapor` — ketiganya wajib mendukung semua varian (tahfiz/ahb/asas).
