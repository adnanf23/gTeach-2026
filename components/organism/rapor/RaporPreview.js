"use client";

// Lembar rapor akademik (2 halaman). Dipisah dari halaman preview supaya bisa
// dipakai ulang, termasuk saat membuat PDF massal (backup nilai).
import ttdKepsekAsset from "@/assets/TTD BUNDA AHDA_STAMPEL_BOLD.png";
import { useRaporFit } from "@/lib/rapor-fit";
import RaporFooter from "@/components/organism/rapor/RaporFooter";

const MAX_MAPEL_HAL1 = 8;
const toArray = (v) => (Array.isArray(v) ? v : v ? [v] : []);

const semesterLabel = (s) => {
  const n = Number(s);
  return n === 1 ? "I (Satu)" : n === 2 ? "II (Dua)" : String(s ?? "-");
};

const KELAS_LABEL = {
  1: "I (Satu)",
  2: "II (Dua)",
  3: "III (Tiga)",
  4: "IV (Empat)",
  5: "V (Lima)",
  6: "VI (Enam)",
};
const kelasLabel = (k) => {
  const m = String(k ?? "").match(/\d+/);
  return m && KELAS_LABEL[m[0]] ? KELAS_LABEL[m[0]] : k ? String(k) : "-";
};

const parseTgl = (d) => new Date(String(d).replace(" ", "T"));

const formatTanggal = (d) =>
  (d ? parseTgl(d) : new Date()).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const NilaiTable = ({ rows, startIndex = 0, rowH, capFs }) => (
  <table
    className="rapor-table nilai-table text-left"
    style={{ "--row-h": `${rowH}mm`, ...(capFs ? { "--fs-cap": `${capFs}px` } : {}) }}
  >
    <thead>
      <tr>
        <th style={{ width: "6%" }}>NO</th>
        <th style={{ width: "24%" }}>Muatan Pelajaran</th>
        <th style={{ width: "10%" }}>
          Nilai
          <br />
          Akhir
        </th>
        <th>Capaian Kompetensi</th>
      </tr>
    </thead>
    <tbody>
      {rows.length === 0 && (
        <tr className="row-mapel">
          <td colSpan={4} className="center">
            Belum ada data nilai.
          </td>
        </tr>
      )}
      {rows.map((m, i) => (
        <tr key={startIndex + i} className="row-mapel text-left">
          <td className="center">{startIndex + i + 1}</td>
          <td className="td-left">{m.mapel}</td>
          <td className="center">{m.nilai ?? "-"}</td>
          <td className="cap-cell">
            <div className="cap">
              <span>{m.capaian_tinggi || "-"}</span>
            </div>
            <div className="cap cap-last">
              <span>{m.capaian_rendah || "-"}</span>
            </div>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

export default function RaporPreview({ siswa, rapor, innerRef, jenisUjian }) {
  const isAsas = String(jenisUjian || "").trim().toLowerCase() === "asas";
  const nilai = toArray(rapor.nilai);
  const ekskul = toArray(rapor.ekstrakurikuler);
  const sheetRef = useRaporFit([nilai.length, ekskul.length, rapor.catatan]);
  const pasangRef = (el) => {
    sheetRef.current = el;
    if (innerRef) innerRef.current = el;
  };
  // Tabel ekskul selalu 2 baris sesuai acuan cetak: siswa dengan 1 ekskul
  // tetap memakai 2 baris, baris kedua diisi "-".
  const ekskulRows = [...ekskul.slice(0, 2)];
  while (ekskulRows.length < 2) ekskulRows.push({ nama: "-", keterangan: "-" });

  const nilaiHal1 = nilai.slice(0, MAX_MAPEL_HAL1);
  const nilaiHal2 = nilai.slice(MAX_MAPEL_HAL1);

  // Ukuran tabel halaman 1 sama dengan acuan cetak rapor admin.
  const rowH1 = nilaiHal1.length
    ? Math.min(30, Math.floor((290 / nilaiHal1.length) * 10) / 10)
    : 30;
  const rowH2 = 24;

  // Capaian sangat panjang membuat sel tumbuh melebihi --row-h dan tabel
  // meluber keluar halaman. Diukur di Chrome: dengan 8 mapel, teks capaian
  // >2500 karakter (mis. kelas 4F, 2619) butuh font 12.5px agar muat 322mm;
  // di bawah 2500 karakter masih muat pada 13.5px.
  const capChars = nilaiHal1.reduce(
    (a, m) =>
      a + String(m.capaian_tinggi || "").length + String(m.capaian_rendah || "").length,
    0
  );
  const capFs = capChars > 2500 ? 12.5 : 13.5;

  const ttdKepsekSrc = ttdKepsekAsset?.src || null;

  return (
    <div className="rapor-sheet" ref={pasangRef}>
      {/* ══════════════ HALAMAN 1 ══════════════ */}
      <div className="page page-1">
        <h1 className="rapor-title">
          LAPORAN HASIL BELAJAR
          <br />
          {rapor.judul}
        </h1>

        <table className="rapor-plain">
          <tbody>
            <tr>
              <td className="lbl">Nama</td>
              <td className="sep">:</td>
              <td className="val">{(siswa.nama_siswa || "-").toUpperCase()}</td>
              <td className="lbl2">Kelas</td>
              <td className="sep">:</td>
              <td className="val2">{kelasLabel(rapor.kelas)}</td>
            </tr>
            <tr>
              <td className="lbl">NIS / NISN</td>
              <td className="sep">:</td>
              <td className="val">
                {siswa.nis || "-"} / {siswa.nisn || "-"}
              </td>
              <td className="lbl2">Fase</td>
              <td className="sep">:</td>
              <td className="val2">{rapor.fase || "-"}</td>
            </tr>
            <tr>
              <td className="lbl">Sekolah</td>
              <td className="sep">:</td>
              <td className="val">{rapor.nama_sekolah || "-"}</td>
              <td className="lbl2">Semester</td>
              <td className="sep">:</td>
              <td className="val2">{semesterLabel(rapor.semester)}</td>
            </tr>
            <tr>
              <td className="lbl">Alamat</td>
              <td className="sep">:</td>
              <td className="val">{rapor.alamat || "-"}</td>
              <td className="lbl2">Tahun Pelajaran</td>
              <td className="sep">:</td>
              <td className="val2">{rapor.tahun_ajaran || "-"}</td>
            </tr>
          </tbody>
        </table>

        <NilaiTable rows={nilaiHal1} startIndex={0} rowH={rowH1} capFs={capFs} />
        <RaporFooter
          kelas={rapor.kelas}
          namaSiswa={siswa.nama_siswa}
          halaman={1}
        />
      </div>

      {/* ══════════════ HALAMAN 2 ══════════════ */}
      <div className="page page-2">
        {nilaiHal2.length > 0 && (
          <>
            <NilaiTable
              rows={nilaiHal2}
              startIndex={MAX_MAPEL_HAL1}
              rowH={rowH2}
            />
            <div style={{ height: 20 }} />
          </>
        )}

        {isAsas && (
          <table className="rapor-table catatan-table">
            <thead>
              <tr>
                <th>Kokurikuler</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="catatan">{rapor.kokurikuler || "-"}</td>
              </tr>
            </tbody>
          </table>
        )}

        <table className={`rapor-table ekskul-table${isAsas ? " gap-top" : ""}`}>
          <thead>
            <tr>
              <th style={{ width: "6%" }}>No</th>
              <th style={{ width: "40%" }}>Ekstrakurikuler</th>
              <th>Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {ekskulRows.map((e, i) => (
              <tr key={i} className="row-ekskul">
                <td className="center">{i + 1}</td>
                <td className="td-left">{e.nama || "-"}</td>
                <td className="keterangan">{e.keterangan || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="rapor-table gap-top catatan-table">
          <thead>
            <tr>
              <th>CATATAN</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="catatan">{rapor.catatan || "-"}</td>
            </tr>
          </tbody>
        </table>

        <table className="rapor-table gap-top absen">
          <colgroup>
            <col style={{ width: "60%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "25%" }} />
          </colgroup>
          <thead>
            <tr>
              <th colSpan={3}>Ketidakhadiran</th>
            </tr>
          </thead>
          <tbody>
            <tr className="row-absen">
              <td className="absen-label">Sakit</td>
              <td className="absen-angka">{rapor.sakit ?? 0}</td>
              <td className="absen-satuan">hari</td>
            </tr>
            <tr className="row-absen">
              <td className="absen-label">Izin</td>
              <td className="absen-angka">{rapor.izin ?? 0}</td>
              <td className="absen-satuan">hari</td>
            </tr>
            <tr className="row-absen">
              <td className="absen-label">Tanpa Keterangan</td>
              <td className="absen-angka">{rapor.alpa ?? 0}</td>
              <td className="absen-satuan">hari</td>
            </tr>
          </tbody>
        </table>

        {isAsas && (
          <table className="rapor-table gap-top catatan-table tanggapan-table">
            <thead>
              <tr>
                <th>Tanggapan Orang Tua/Wali Murid</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="catatan">&nbsp;</td>
              </tr>
            </tbody>
          </table>
        )}

        <div className="ttd">
          <div className="ttd-row">
            <div className="ttd-col">
              <p>&nbsp;</p>
              <p>&nbsp;</p>
              <p>Orang Tua,</p>
              <div className="ttd-space" />
              <p>&nbsp;</p>
              <p>&nbsp;</p>
              <p>……………………….</p>
            </div>
            <div className="ttd-col">
              <p className="text-center top-[-10px]">
                {rapor.kota || SEKOLAH_DEFAULT.kota},{" "}
                {rapor.tanggal_rapor
                  ? formatTanggal(rapor.tanggal_rapor)
                  : "……………………"}
              </p>
              <br />
              <p className="text-center ttd-jabatan">Wali Kelas,</p>
              <div className="ttd-space ttd-space-wali">
                {!isAsas && rapor.wali_kelas_ttd && (
                  <img
                    src={rapor.wali_kelas_ttd}
                    alt=""
                    className="ttd-img"
                    crossOrigin="anonymous"
                  />
                )}
              </div>
              <p className="text-center">{rapor.wali_kelas || "-"}</p>
            </div>
          </div>
          <div className="ttd-kepsek">
            <p>Mengetahui,</p>
            <p>Kepala Sekolah</p>
            <div className="ttd-space">
              {!isAsas && ttdKepsekSrc && (
                <img
                  src={ttdKepsekSrc}
                  alt=""
                  className="ttd-img ttd-img-kepsek"
                  crossOrigin="anonymous"
                />
              )}
            </div>
            <p>{rapor.kepala_sekolah || "-"}</p>
          </div>
        </div>
        <RaporFooter
          kelas={rapor.kelas}
          namaSiswa={siswa.nama_siswa}
          halaman={2}
        />
      </div>
    </div>
  );
}

export const RAPOR_CSS = `
    /* ── Wrapper auto-fit + zoom ── */
    .rapor-fit-outer { width: 100%; }

    @media screen and (max-width: 639px) {
      .rapor-sheet { gap: 8mm; }
      .rapor-paper.zoomed { outline: none; }
    }

    .rapor-fit-wrap {
      width: 100%;
      overflow: hidden;
      position: relative;
    }
    .rapor-fit-inner {
      transform-origin: top left;
      will-change: transform;
      width: 215mm;
      min-width: 215mm;
    }

    /* ── Kertas ── */
    .rapor-paper {
      width: 215mm;
      min-width: 215mm;
      padding: 0;
      background: transparent;
      color: #000000;
      box-shadow: none;
      border-radius: 0;
    }
    .rapor-paper.zoomed {
      outline: 2px solid rgba(59,110,245,.55);
      outline-offset: 6px;
      border-radius: 4px;
    }

    .rapor-sheet {
      display: flex;
      flex-direction: column;
      gap: 12mm;
    }

    .rapor-sheet,
    .rapor-sheet * {
      box-sizing: border-box;
    }

    /* ✅ Dua kategori ukuran font:
         --fs-header : judul & header tabel
         --fs-isi    : isi / data (diperbesar) */
    .rapor-sheet {
      --fs-header: 15px;
      --fs-isi: 13.5px;

      font-family: "Times New Roman", Times, "Liberation Serif", serif;
      font-size: var(--fs-isi);
      line-height: 1.3;
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
      opacity: 1;
      mix-blend-mode: normal;
    }

    .rapor-sheet * {
      color: #000000;
      -webkit-text-fill-color: #000000;
      opacity: 1;
      mix-blend-mode: normal;
      text-shadow: none;
    }

    /* ── Halaman ── */
    .page {
      display: block;
      width: 215mm;
      height: 330mm;
      padding: 8mm;
      overflow: hidden;
      background: #ffffff;
      position: relative;
      box-shadow:
        0 1px 2px rgba(0,0,0,.10),
        0 8px 24px rgba(15,23,42,.10);
      border-radius: 2px;
    }
    .page + .page { margin-top: 0; }

    /* ── Footer halaman (garis tipis + kelas / nomor halaman) ── */
    .page-footer {
      position: absolute;
      left: 8mm;
      right: 8mm;
      bottom: 3mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 2px;
      border-top: 0.4pt solid #000000;
      font-size: 8pt;
      line-height: 1.2;
      color: #000000;
      -webkit-text-fill-color: #000000;
    }


    .rapor-title {
      text-align: center;
      font-size: var(--fs-header);
      font-weight: 700;
      margin: 0 0 12px;
      letter-spacing: .03em;
      color: #000000;
      -webkit-text-fill-color: #000000;
    }

    .rapor-plain {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      color: #000000;
    }
    .rapor-plain td {
      padding: 2px 0;
      vertical-align: top;
      font-size: var(--fs-isi);
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
      white-space: nowrap;
    }
    .rapor-plain .lbl  { width: 80px; }
    .rapor-plain .sep  { width: 12px; }
    .rapor-plain .val  { width: 60%; }
    .rapor-plain .lbl2 { width: 130px; }
    .rapor-plain .val2 { white-space: nowrap; }

    .rapor-table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      table-layout: fixed;
      border-top: 1px solid #000000;
      border-left: 1px solid #000000;
      background: transparent;
      color: #000000;
    }
    .rapor-table th,
    .rapor-table td {
      border-right: 1px solid #000000;
      border-bottom: 1px solid #000000;
      padding: 8px 10px;
      vertical-align: middle;
      text-align: center;
      font-size: var(--fs-isi);
      text-decoration: none;
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
    }
    .rapor-table th {
      font-weight: 700;
      font-size: var(--fs-header);
      color: #000000;
      -webkit-text-fill-color: #000000;
    }
    .rapor-table.gap-top { margin-top: 20px; }

    .rapor-table td.td-left {
      text-align: left;
      padding-left: 10px;
    }

    .rapor-table .row-mapel td {
      height: var(--row-h, 30mm);
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
    }

    .rapor-table .row-ekskul td {
      height: 8mm;
      line-height: 20px;
      padding-top: 0;
      padding-bottom: 3px;
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
    }
    .rapor-table.ekskul-table th {
      height: 8mm;
      line-height: 20px;
      padding-top: 0;
      padding-bottom: 3px;
    }
    .rapor-table.ekskul-table td.keterangan {
      text-align: justify;
      text-justify: inter-word;
      hyphens: auto;
    }

    .rapor-table td.cap-cell {
      padding: 0;
      text-align: left;
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
    }

    /* ✅ Capaian kompetensi: teks rata kiri-kanan (justify) */
    .cap {
      padding: 4px 10px;
      border-bottom: 1px solid #000000;
      font-size: var(--fs-cap, var(--fs-isi));
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: calc(var(--row-h, 30mm) / 2 - 0.5px);
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
    }
    .cap > span {
      display: block;
      width: 100%;
      text-align: justify;
      text-justify: inter-word;
      hyphens: auto;
    }
    .cap-last { border-bottom: 0; }

    /* ✅ Header "CATATAN" — tinggi diperkecil */
    .rapor-table.catatan-table th {
      height: 8mm;
      padding: 4px 10px;
      color: #000000;
      -webkit-text-fill-color: #000000;
    }
    /* ✅ Isi catatan — tinggi menyesuaikan isi (auto), dengan min-height */
    .rapor-table.catatan-table .catatan {
      padding: 10px 14px;
      min-height: 15mm;
      font-size: var(--fs-isi);
      white-space: pre-line;
      text-align: justify;
      text-justify: inter-word;
      hyphens: auto;
      vertical-align: top;
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
    }

    .rapor-table.absen {
      width: 80mm;
      margin: 20px 0 0;
      border: 1px solid #000000;
    }
    /* ✅ Ketidakhadiran: teks lurus vertikal (center) */
    .rapor-table.absen th,
    .rapor-table.absen td {
      border: 0;
      border-bottom: 1px solid #000000;
      height: 6mm;
      line-height: 6mm;
      padding: 0 8px;
      vertical-align: middle;
    }
    .rapor-table.absen tbody tr:last-child td { border-bottom: 0; }
    .rapor-table.absen td.absen-label { text-align: left; }
    .rapor-table.absen td.absen-angka { text-align: center; }
    .rapor-table.absen td.absen-satuan {
      text-align: left;
      padding-left: 20px;
    }

    /* ── Tanda tangan ── */
    /* ✅ Tanggapan orang tua: tinggi isi dibatasi 2 baris */
    .rapor-table.tanggapan-table .catatan {
      padding: 4px 10px;
      min-height: 0;
      height: 9mm;
    }
    .ttd {
      margin-top: 24px;
      text-align: center;
      color: #000000;
      -webkit-text-fill-color: #000000;
      background: transparent;
    }
    .ttd-row {
      display: flex;
      justify-content: space-between;
      padding: 0 20px 0 10px;
    }
    .ttd-col {
      text-align: center;
      min-width: 160px;
      font-size: var(--fs-isi);
      color: #000000;
      -webkit-text-fill-color: #000000;
    }
    .ttd-col p,
    .ttd-kepsek p {
      margin: 0;
      color: #000000;
      -webkit-text-fill-color: #000000;
    }
    /* ✅ Label "Wali Kelas," di bawah tanggal — sejajar kiri dengan tanggal */
    .ttd-jabatan {
      margin-top: 6px;
      margin-bottom: 2px;
      text-align: center;
    }
    /* Default: ruang TTD kecil (dipakai Orang Tua & Kepala Sekolah) */
        /* Ruang TTD: gambar selalu rata tengah horizontal & vertikal */
    .ttd-space {
      height: 58px;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: visible;
    }
    .ttd-space-wali {
      height: 90px;
    }
    /* Foto TTD: tanpa margin manual, dipusatkan oleh flex parent */
    .ttd-img {
      display: block;
      flex: none;
      margin: 0;
      max-height: 320px;
      max-width: 240px;
      object-fit: contain;
      opacity: 1 !important;
      -webkit-text-fill-color: initial !important;
      mix-blend-mode: normal;
    }
    .ttd-img-kepsek {
      max-height: 230px;
      max-width: 290px;
      margin: 0;
    }
    /* ✅ Foto TTD kepala sekolah — ukuran besar */
    .ttd-img-kepsek {
      max-height: 230px;
      max-width: 290px;
      margin-top: -50px;
      margin-left: -80px;
    }
    .ttd-kepsek {
      margin-top: 8px;
      font-size: var(--fs-isi);
      color: #000000;
      -webkit-text-fill-color: #000000;
    }
    .text-left { text-align: left; }

    .rapor-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    thead { display: table-header-group; }

    @page {
      size: 215mm 330mm;
      margin: 8mm;
    }
    @media print {
      .no-print { display: none !important; }

      .rapor-fit-outer,
      .rapor-fit-wrap {
        height: auto !important;
        overflow: visible !important;
        width: auto !important;
      }
      .rapor-fit-inner {
        transform: none !important;
        width: auto !important;
        min-width: 0 !important;
      }

      .rapor-paper {
        width: auto;
        min-width: 0;
        padding: 0;
        box-shadow: none;
        border-radius: 0;
        background: transparent;
        color: #000000;
        outline: none !important;
      }
      .rapor-sheet { gap: 0; }

      .page {
        width: 100%;
        /* area cetak F4 = 330mm - margin @page 16mm = 314mm.
           Sisakan 2mm supaya pembulatan tidak memicu halaman kosong. */
        height: 312mm;
        min-height: 0;
        /* ruang untuk footer di dasar halaman */
        padding: 0 0 7mm;
        box-shadow: none !important;
        border-radius: 0;
        background: transparent;
        overflow: hidden;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .page + .page,
      .rapor-sheet + .rapor-sheet .page-1 {
        margin-top: 0;
        break-before: page;
        page-break-before: always;
      }
      /* footer DI DALAM kotak halaman, menempel di dasar */
      .page-footer {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        margin: 0;
      }
      /* rapor tahfizh (template kombinasi) mulai di kertas baru */
      .rapor-sheet + .rt-root {
        margin-top: 0;
        break-before: page;
        page-break-before: always;
      }
      .rapor-sheet,
      .rapor-sheet * {
        color: #000000 !important;
        -webkit-text-fill-color: #000000 !important;
        background-color: transparent !important;
      }
      .rapor-table th,
      .rapor-table td {
        background-color: transparent !important;
      }
      .ttd-img {
        max-height: 110px !important;
        max-width: 240px !important;
        margin: 0 !important;
      }
      .ttd-img-kepsek {
        max-height: 150px !important;
        max-width: 290px !important;
        margin: 0 !important;
      }
    }
`;
