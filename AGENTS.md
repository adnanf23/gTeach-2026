# Memory — gTeach

## Gambaran

Next.js 16 (App Router) + React 19, **JSX murni, tanpa TypeScript**. Backend PocketBase
(`pb_data/pb_schema.json`). Tailwind v4 (`app/globals.css`). Auth: cookie `pb_auth`
(JSON `{token, record}`) dibaca `proxy.js`. Detail layer lengkap ada di `ARCHITECTURES.md` —
baca file itu hanya bila mengubah struktur layer.

```bash
pnpm dev     # next dev --hostname 0.0.0.0
pnpm build   # next build
pnpm lint    # eslint
```

Alias import: `@/*` -> root proyek (`jsconfig.json`). Turbopack + React Compiler aktif.

## Layer (satu arah, wajib)

```
app/ (client "use client") -> actions/ ("use server", tipis) -> services/ (bisnis) -> repositories/ ("server-only") -> PocketBase
                          -> lib/db.js -> actions/record.action.js -> services/record.service.js -> repositories/record.repository.js
```

- `actions/`: hanya teruskan argumen ke service. Tanpa logika bisnis, tanpa query DB.
- `services/`: gabung beberapa repo call, mapping/sort/validasi. **Return wajib objek polos** `{ data, error }` atau `{ success, error, record }`. Pakai `describeError()` dari `lib/app-error.js`. Boleh panggil service lain (`writeLog`).
- `repositories/`: satu-satunya yang sentuh PocketBase. Wajib `import "server-only"`. `getServerPb()` (token user, rules berlaku) atau `getAdminPb()` (superuser, hanya `user.repository.js` & backup onboarding). Fungsi dinamai `findXxx`/`createXxx`.
- `components/` tidak boleh impor `services/` atau `repositories/`.
- Penamaan berpasangan per fitur: `<fitur>.action.js` <-> `<fitur>.service.js` <-> `<fitur>.repository.js`.

## Struktur folder

### Root
| Path | Isi |
|---|---|
| `app/` | App Router: halaman & layout per role |
| `actions/` | 50 server action tipis |
| `services/` | 49 file logika bisnis |
| `repositories/` | 50 file akses PocketBase |
| `components/` | UI reusable (Atomic Design) |
| `lib/` | helper bersama (tabel di bawah) |
| `proxy.js` | pengganti middleware: auth + otorisasi role |
| `pb_data/` | `pb_schema.json` — sumber kebenaran skema DB |
| `pb_migrations/` | 5 migrasi JS (tahfizh, pengaturan rapor per semester, backfill tahun ajaran, fix relasi, nilai AHB snapshot) |
| `scripts/` | skrip cek sekali-jalan (`check-*.cjs`, `backfill-tahun-ajaran.mjs`) |
| `assets/` | scan rapor asli: `rapor_asas/`, `rapor_tahfiz/` — acuan layout cetak |
| `public/` | hanya `vercel.svg` |
| `auth.json` | **kredensial** `{token, record}` untuk `scripts/backfill-tahun-ajaran.mjs`. Ter-track git, jangan diperluas/di-commit ulang. |

### app/ — rute
- `app/layout.js` root (font Geist, metadata "gTeach 2026"); `app/page.js` landing hero marketing statis tanpa data.
- `app/(auth)/login/page.js` — login staf (`pb.authWithPassword` di client). `app/(auth)/login-wali-murid/page.js` — login wali murid.
- `app/(dashboard)/<role>/layout.js` — sidebar + cek `pb.authStore.isValid` + logout.
- `app/api/ocr/route.js` — satu-satunya REST route (POST gambar -> Groq vision -> JSON nilai).

Peta rute lengkap (77 `page.js`, per role, + ukuran tiap halaman): **`docs/ROUTES.md`** —
baca file itu saat butuh tahu path halaman; tidak perlu buka `page.js` satu-satu.

Ringkas: `admin/*` (23 rute) dan `ict/*` (25 rute) sebagian besar duplikat (parity wajib
dijaga); `walikelas/*` 16 rute; `guru-mapel/*` 9; `wali-murid/*` 3. Halaman terbesar:
`walikelas/nilai/penilaian/[id]` 4065, `ict/nilai-siswa/full-data/[kelasId]/[mapelId]` 3598,
`admin/rapor/print` 2582. Penilaian guru mapel sudah dipecah 3 rute
(`penilaian`, `penilaian/[plotingId]`, `penilaian/[plotingId]/[kelasId]`) yang berbagi satu
komponen `PenilaianGuruMapelView.js` (step mapel → kelas → penilaian).

### components/
| Path | Isi |
|---|---|
| `Icon.jsx` | ikon SVG minimal |
| `atoms/heading/component.js` | `H1`, `H2`, `H3` |
| `atoms/paragraph/component.js` | `Paragraph` |
| `atoms/modal/component.js` | `Modal` (`{isOpen,onClose,title}`) |
| `molecules/button/component.js` | `ButtonActionGroup` (tambah/import/export/template) |
| `organism/dashboard Comp/component.js` | primitif dashboard: `cn`, `TINGKAT_CONFIG`, `Badge`, `Avatar`, `Spinner`, `Input`, `Select`, `Field` |
| `organism/table/penilaian-tables.js` | `formatGrade`, `GradeBadge`, `NilaiInput`, `FormatifTable`, `SumatifTable`, `UjianTable`, `RaporTable` — **acuan gaya tabel penilaian** |
| `organism/rapor/` | `KonfirmasiImpor.js`, `RaporPreview.js`, `ExportLegerPanel.js` |
| `organism/tahfizh/` | `TahfizhPanel.js`, `TahsinPanel.js` (jangan tertukar), `RaporTahfizhSheet.js`, `KomponenTahfizhManager.js` |
| `template/mapel.js` | `PenilaianMapelPage` — template halaman penilaian mapel |

### lib/
| File | Fungsi |
|---|---|
| `pocketbase.js` | singleton `pb` client, `authStore.onChange` -> cookie, `isAuthenticated`, `getCurrentUser`, `logout` |
| `pocketbase.server.js` | `getServerPb()`, `getAdminPb()`, `ALLOWED_COLLECTIONS` + `assertAllowedCollection()` |
| `db.js` | `db` wrapper CRUD generik (unwrap `{data,error}` -> nilai / throw) |
| `app-error.js` | `describeError(error)` dari `error.response.data` PocketBase |
| `logger.js` | `createSystemLog({type,msg,endpoint,statusCode,payload})` client-side |
| `cache.js` | `"server-only"` TTL cache: `cached`, `invalidate`, `awalBulanIni`, `bolehCacheSampai`, `upperTanggalDariFilter` |
| `system-log-cache.js` | `"use client"` cache log realtime: `subscribeCache`, `getCache`, `seedCache`, `cacheIncomingLog`, `getCachedBucketCounts`, `recentCachedLogs` |
| `lazy-libs.js` | lazy loader `loadExcelJS`, `loadXLSX`, `loadXLSXPkg`, `loadJsPDF`, `loadJSZip`, `loadToPng` |
| `excel-export.js` | `"use client"` ExcelJS: `newWorkbook`, `addSheet`, `saveWorkbook`, `HEADER_LABELS` |
| `leger-sheet.js` | `tambahSheetLeger(wb, {...})` — satu sheet leger Excel. Dua bentuk masukan: `mapelList`+`nilaiAkhirMap` (akademik) atau `kolom`+`nilaiMap`+`ringkasan:false` (tahfizh, header grup per kategori). |
| `nama-file.js` | `tanggalFile`, `namaFileRapor` |
| `raporJenis.js` | `JENIS_RAPOR` = `["tahfiz","ahb","asas"]`, `LABEL_JENIS_RAPOR`, `jenisRaporDariUjian`, `tahunAjaranIdDariUjian` |
| `semester.js` | `rentangSemester`, `semesterUntukTanggal`, `semesterAktif` |
| `tahfizh-kategori.js` | `KATEGORI_TAHFIZH` (hafalan, jaritmatika, gesture, hadits, doa, wudhu, sholat_sunnah, asmaul_husna), `LABEL_KATEGORI`, `LABEL_CETAK`, `PREDIKAT_TAHFIZH`, `normalisasiKategori` |
| `tahfizh-kelengkapan.js` | `hitungKelengkapanTahfizh({...})` — fungsi murni tanpa DB |

### actions/ services/ repositories/ — pengelompokan
Semua file berpasangan 1:1 kecuali pengecualian di bawah.

- **Prefix `ict-*`** (21): data-guru, data-kelas(+detail), data-siswa, wali-murid, mapel, ploting-guru, dashboard, monitoring-absensi, monitoring-agenda, monitoring-kesiapan, nilai-siswa, full-data(+detail), backup-nilai, manajemen-ujian, rapor-pengaturan, rapor-print, rapor-ttd, catatan-kasus, system-logs.
- **Prefix `walikelas-*`** (14) lengkap 3 layer. `walikelas.action/service/repository.js` (tanpa strip) = detail kelas walikelas.
- **Prefix `guru-mapel-*`** (5) plus `guru-mapel.action/service/repository.js`.
- **`admin` tidak punya folder layer sendiri** — halaman admin memakai action/service `ict-*` yang sama.
- **Tanpa pasangan**: `actions/ai-analysis.action.js` -> `repositories/ai-analysis.repository.js`; `actions/profile.action.js` -> `services/profile.service.js` + `repositories/user.repository.js`.
- **Generik**: `record.action.js` / `record.service.js` / `record.repository.js` — CRUD + auto `tahun_ajaran_id` (semester aktif, cache 60 dtk) + auto tulis `system_log`. Koleksi dibatasi `ALLOWED_COLLECTIONS`.
- Lain: `tahfizh.*`, `tahun-ajaran.*`, `onboarding.*` (backup DB via `getAdminPb`), `nilai-ahb-snapshot.*`, `systemLog.*`.

### proxy.js
`export function proxy(request)` (Next >= 15.5, bukan `middleware`).
`ROLE_REDIRECTS`: `guru walikelas`/`guru pendamping` -> `/walikelas`, `guru mapel` -> `/guru-mapel`, `ict` -> `/ict`, `admin` -> `/admin`, `wali murid` -> `/wali-murid`.
`ROUTE_ACCESS`: `/admin` admin+ict, `/ict` ict+admin, `/walikelas` semua guru+admin+ict, `/guru-mapel` guru mapel+admin+ict, `/wali-murid` hanya wali murid.
Tiga benteng: belum login -> redirect login; sudah login buka login -> redirect dashboard; role salah -> redirect dashboard sendiri.

## Skema PocketBase (51 koleksi, `pb_data/pb_schema.json`)
- Auth/system: `_superusers`, `users` (staf: role `admin`/`ict`/`guru walikelas`/`guru pendamping`/`guru mapel`), `wali_murid`, `system_log`, `_mfas`/`_otps`/`_externalAuths`/`_authOrigins` (internal).
- Master: `tahun_ajaran` (Mulai/Akhir), `kelas` (walikelas_id, pendamping_id), `siswa`, `mata_pelajaran` (kategori, target_tingkat, spesifik_kelas_id), `ploting_guru`, `presentase_penilaian`, `hari_libur`.
- Kurikulum: `tujuan_pembelajaran`, `lingkup_materi` (+ `lingkup_materi1` legacy), `jadwal_pelajaran`, `jadwal_pembelajaran`, `agenda_mengajar`, `absensi`, `kehadiran_manual`.
- Nilai: `nilai_formatif`, `nilai_sumatif`, `nilai_ujian`, `nilai_harian`, `nilai_ekskul`, `pengaturan_ujian` (status_akses, akses_guru_rapor, target_kelas_id, target_tingkat, template_rapor).
- Rapor: `pengaturan_rapor` (per semester + ujian_id, tanggal_rapor, kepala_sekolah), `capaian_kompetensi`, `catatan_siswa`, `catatan_kokurikuler`, `catatan_kasus`, `arsip_rapor`.
- Tahfizh: `tahfizh_kategori`, `tahfizh_komponen`, per-kategori `tahfizh_{hafalan,jaritmatika,gesture,hadits,doa,wudhu,sholat_sunnah,asmaul_husna}`, `tahfizh_catatan`, `tahfizh_tahsin_catatan`, `tahfizh_nilai_tahsin`. Legacy: `tahfiz`.
- Lain: `linktree`, `users_linktree`.

## Aturan penting
- **Jangan edit skema DB** dari kode. Skema diubah manual oleh user di PocketBase.
- Filter `created` di query PocketBase -> HTTP 400. Batasi tanggal di JS, bukan di filter.
- **`sort: "created"` / `"-created"` di koleksi `pengaturan_ujian` -> HTTP 400** `Something went wrong while processing your request`. Pakai `sort: "-id"`. Koleksi lain (`kelas`, `nilai_formatif`) menerima `created` dengan normal.
- Koleksi baru untuk CRUD generik harus ditambah ke `ALLOWED_COLLECTIONS`.
- Semua create/update/delete harus tercatat di `system_log` (`writeLog`).
- Ukuran rapor cetak: **F4 (215x330 mm, margin ~8mm)**, bukan A4.
- Rapor PDF: `window.print()` (teks asli), bukan screenshot + jsPDF. Pengecualian: Download All (`ict/nilai-siswa/download-nilai`) meraster tiap `.page`/`.rt-page` lewat `html-to-image` + jsPDF.
- **Leger tahfizh** (`getLegerPeriode` -> `getLegerTahfizh`): kalau `jenisRaporDariUjian(ujian) === "tahfiz"`, kolom diganti komponen tahfizh tingkat kelas itu (predikat A/B/C/D), tanpa JUMLAH/RATA-RATA/RANK. Komponen tingkat 3 bisa 117 kolom.
- **Periode Download All** hanya `jenis_ujian` ahb/asas atau `template_rapor` tahfiz/kombinasi. Periode "lainnya" bertemplate akademik (mis. Koding) sengaja disembunyikan.
- Download All tidak bergantung pada `akses_rapor`/`status_akses` — itu arsip nilai, bukan halaman rapor.
- Catatan/kompetensi terikat `ujian_id` agar AHB tidak bocor ke rapor ASAS.
- `tahun_ajaran_id` diisi otomatis saat create; jangan minta user mengisi manual.
- Setelah verifikasi: jalankan `pnpm lint` / `pnpm build`, jangan klaim selesai tanpa bukti.
- **Jangan `rm -rf .next` saat dev server jalan** — cache Turbopack rusak, halaman error sampai dev di-restart.
