"use client";

import logo from "@/assets/logo.png";
import { normalisasiKategori } from "@/lib/tahfizh-kategori";

const PREDIKAT_LEGEND = {
  A: "Hafal",
  B: "Hafal dengan sedikit bantuan",
  C: "Hafal dengan banyak bantuan",
  D: "Belum Hafal",
  "-": "Belum Hafal",
  "*": "Belum Diajarkan",
};

const SEKOLAH_JUDUL = "SD GLOBAL GARUDA NUSANTARA ISLAMIC CENTRE";
const YAYASAN = "YAYASAN BI ASHOKAL HAJAR";

function semesterLabel(semester) {
  return Number(semester) === 2 ? "GENAP" : "GANJIL";
}

// Satu <tbody> per kategori 1 kolom. Semua kategori dalam satu halaman
// ditumpuk di SATU <table> supaya border-collapse menyatukan garis antar
// kategori. Potongan lanjutan tidak mengulang judul + header.
function KategoriBody({ blok, predikat }) {
  const itemLabel = blok.info.item_label || blok.info.item || "SURAT";
  const items = blok.items.slice(blok.mulai, blok.mulai + blok.jumlah);
  return (
    <tbody>
      {!blok.lanjutan && (
        <>
          <tr>
            <th colSpan={3} className="rt-cat">
              {blok.info.label}
            </th>
          </tr>
          <tr>
            <th className="rt-green rt-no">NO</th>
            <th className="rt-green">{itemLabel}</th>
            <th className="rt-green">PREDIKAT</th>
          </tr>
        </>
      )}
      {items.length === 0 ? (
        <tr>
          <td colSpan={3} className="rt-center">
            -
          </td>
        </tr>
      ) : (
        items.map((k, i) => (
          <tr key={k.id}>
            <td className="rt-center rt-no">{blok.mulai + i + 1}</td>
            <td>{k.komponen}</td>
            <td className="rt-center">{predikat?.[k.id] || "-"}</td>
          </tr>
        ))
      )}
    </tbody>
  );
}

// Kategori 2 kolom (asmaul husna): tiap baris memuat 2 item.
// `mulai`/`jumlah` dihitung dalam satuan BARIS.
function DuaKolomTable({ blok, predikat }) {
  const info = blok.info;
  const itemLabel = info.item_label || info.item || "ASMAUL HUSNA";
  const offset = blok.mulai * 2;
  const sisa = Math.max(blok.items.length - offset, 0);
  const ambil = Math.min(blok.jumlah * 2, sisa);
  const kolomKiri = Math.ceil(ambil / 2);
  const potong = blok.items.slice(offset, offset + ambil);
  const kiri = potong.slice(0, kolomKiri);
  const kanan = potong.slice(kolomKiri);
  const baris = [];
  for (let i = 0; i < Math.min(blok.jumlah, Math.ceil(ambil / 2)); i++) {
    baris.push({
      noKiri: offset + i,
      noKanan: offset + kolomKiri + i,
      a: kiri[i],
      b: kanan[i],
    });
  }
  return (
    <table className="rt-table">
      <colgroup>
        <col style={{ width: "6%" }} />
        <col />
        <col style={{ width: "14%" }} />
        <col style={{ width: "6%" }} />
        <col />
        <col style={{ width: "14%" }} />
      </colgroup>
      <tbody>
        {!blok.lanjutan && (
          <>
            <tr>
              <th colSpan={6} className="rt-cat">
                {info.label}
              </th>
            </tr>
            <tr>
              <th className="rt-green rt-no">NO</th>
              <th className="rt-green">{itemLabel}</th>
              <th className="rt-green">PREDIKAT</th>
              <th className="rt-green rt-no">NO</th>
              <th className="rt-green">{itemLabel}</th>
              <th className="rt-green">PREDIKAT</th>
            </tr>
          </>
        )}
        {baris.length === 0 ? (
          <tr>
            <td colSpan={6} className="rt-center">
              -
            </td>
          </tr>
        ) : (
          baris.map(({ noKiri, noKanan, a, b }) => (
            <tr key={noKiri}>
              <td className="rt-center rt-no">{noKiri + 1}</td>
              <td>{a?.komponen || ""}</td>
              <td className="rt-center">{a ? predikat?.[a.id] || "-" : ""}</td>
              <td className="rt-center rt-no">{b ? noKanan + 1 : ""}</td>
              <td>{b?.komponen || ""}</td>
              <td className="rt-center">{b ? predikat?.[b.id] || "-" : ""}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

/* ================================================================
   PEMBAGIAN HALAMAN (satuan px, hasil pengukuran render)
   Kertas 330mm = 1247px, padding 8/8mm -> konten 1187px.
   Kop + identitas = 169px (hanya halaman 1).
   Catatan (100px) menyusul tabel di halaman yang sama bila ada ruang;
   tahsin + legenda + tanda tangan (278px) selalu di halaman terakhir.
   ================================================================ */
const TINGGI_KONTEN = 1187;
const TINGGI_KOP = 169;
const TINGGI_CATATAN = 100;
const TINGGI_TUTUP = 278;
const BARIS_MIN = 16.4;
const BARIS_MAKS = 30;
const TINGGI_TEKS = 16.4;
// Tingkat 4 & 5 punya item tahfizh paling banyak. Ukuran teks tetap, hanya
// tinggi baris (line-height 1 + padding sel) yang dirapatkan agar isi muat.
// ROW_PADAT = 14px (font 14px * line-height 1) + border 1px = 15px.
const ROW_PADAT = 15;
const TEKS_PADAT = 14;
const BARIS_MAKS_PADAT = 17;

const kapasitasHalaman = (idx) => TINGGI_KONTEN - (idx === 0 ? TINGGI_KOP : 0);
// Mode padat: tinggi baris lebih pendek, jadi satu halaman memuat lebih banyak.
const barisMuat = (idx, padat = false) =>
  Math.floor(kapasitasHalaman(idx) / (padat ? ROW_PADAT : BARIS_MIN));

// Catatan tahfizh bisa lebih panjang dari satu halaman. Teks dipecah jadi
// baris visual (perkiraan Arial 14px, lebar teks 650px) lalu dibagi per
// halaman; sisanya lanjut ke halaman berikutnya.
const LEBAR_CATATAN = 650;
const LEBAR_KARAKTER = 7.3;
const TINGGI_BARIS_CATATAN = 18.9;
// Tinggi catatan di luar baris teks: margin 26 + padding 14 + border 2 +
// judul ~24 = 66px, plus sisa aman ~1 baris.
const TINGGI_KEPALA_CATATAN = 85;

function uraiCatatan(teks) {
  const perBaris = Math.max(20, Math.floor(LEBAR_CATATAN / LEBAR_KARAKTER));
  const baris = [];
  let cur = "";
  for (const kata of String(teks).split(/\s+/).filter(Boolean)) {
    const calon = cur ? `${cur} ${kata}` : kata;
    if (cur && calon.length > perBaris) {
      baris.push(cur);
      cur = kata;
    } else {
      cur = calon;
    }
  }
  if (cur) baris.push(cur);
  return baris;
}

function susunCatatan(halaman, teks, padat = false) {
  const barisCatatan = uraiCatatan(teks || "");
  const potongan = halaman.map(() => null);
  const pakai = halaman.map(() => 0);
  const tinggiBaris = padat ? ROW_PADAT : BARIS_MIN;

  if (barisCatatan.length) {
    const ruang = (i) => {
      const sisa = kapasitasHalaman(i) - halaman[i].baris * tinggiBaris;
      return sisa - (i === halaman.length - 1 ? TINGGI_TUTUP : 0);
    };
    let idx = halaman.findIndex((h, i) => ruang(i) >= TINGGI_CATATAN);
    if (idx < 0) idx = halaman.length - 1;

    let pos = 0;
    while (pos < barisCatatan.length) {
      if (idx >= halaman.length) {
        halaman.push({ blok: [], baris: 0 });
        potongan.push(null);
        pakai.push(0);
      }
      const muat = Math.floor(
        (ruang(idx) - TINGGI_KEPALA_CATATAN) / TINGGI_BARIS_CATATAN,
      );
      if (muat < 1) {
        idx += 1;
        continue;
      }
      const ambil = barisCatatan.slice(pos, pos + muat);
      potongan[idx] = { pertama: pos === 0, teks: ambil.join(" ") };
      pakai[idx] = TINGGI_KEPALA_CATATAN + ambil.length * TINGGI_BARIS_CATATAN;
      pos += ambil.length;
      idx += 1;
    }
  }

  const idxAkhir = halaman.length - 1;
  const sisaAkhir =
    kapasitasHalaman(idxAkhir) -
    halaman[idxAkhir].baris * tinggiBaris -
    pakai[idxAkhir];
  if (sisaAkhir < TINGGI_TUTUP) {
    halaman.push({ blok: [], baris: 0 });
    potongan.push(null);
    pakai.push(0);
  }

  return { potongan, pakai };
}

function blokDariKategori(info, items) {
  const duaK = Number(info.kolom) === 2;
  return {
    info,
    items,
    duaK,
    tengah: duaK ? Math.ceil(Math.max(items.length, 1) / 2) : items.length,
  };
}

function susunHalaman(kategoriList, ambilKomponen, padat = false) {
  const halaman = [];
  const halamanBaru = () => {
    const h = { blok: [], baris: 0 };
    halaman.push(h);
    return h;
  };
  let cur = halamanBaru();

  for (const info of kategoriList) {
    const semua = blokDariKategori(info, ambilKomponen(info.kategori));
    const total = Math.max(semua.tengah, 1);
    let mulai = 0;

    while (mulai < total) {
      const lanjutan = mulai > 0;
      const biayaHeader = lanjutan ? 0 : 2;
      const muat =
        barisMuat(halaman.length - 1, padat) - cur.baris - biayaHeader;
      if (muat < 1) {
        cur = halamanBaru();
        continue;
      }
      const jumlah = Math.min(muat, total - mulai);
      cur.blok.push({ ...semua, mulai, jumlah, lanjutan });
      cur.baris += biayaHeader + jumlah;
      mulai += jumlah;
    }
  }

  // Tutup butuh halaman sendiri kalau sisa ruang tidak cukup.
  const akhir = halaman[halaman.length - 1];
  const sisaAkhir =
    kapasitasHalaman(halaman.length - 1) -
    akhir.baris * (padat ? ROW_PADAT : BARIS_MIN);
  if (akhir.baris > 0 && sisaAkhir < TINGGI_TUTUP) {
    halaman.push({ blok: [], baris: 0 });
  }

  return halaman;
}

function segmenDariBlok(blok) {
  const segmen = [];
  for (const b of blok) {
    const akhir = segmen[segmen.length - 1];
    if (b.duaK) segmen.push({ duaK: true, blok: [b] });
    else if (akhir && !akhir.duaK) akhir.blok.push(b);
    else segmen.push({ duaK: false, blok: [b] });
  }
  return segmen;
}

function Watermark() {
  return <img src={logo.src} alt="" className="rt-watermark" />;
}

export default function RaporTahfizhSheet({
  kelas,
  siswa,
  rapor,
  kategoriRapor,
  tahsinNama = "Tahsin",
  pengaturan,
  semester = "",
  tanggalRapor = "",
  kepalaSekolah = "Syafrina Ahda, S.Pd",
}) {
  const ta = kelas?.expand?.tahun_ajaran_id;
  const walikelas = kelas?.expand?.walikelas_id;
  const tingkatKelas = String(kelas?.tingkat ?? kelas?.nama_kelas ?? "").match(
    /\d+/,
  )?.[0];
  // Tingkat 4 & 5 punya item tahfizh paling banyak: tinggi baris dipadatkan
  // agar seluruh isi muat dan tidak terpotong.
  const kelasPadat = tingkatKelas === "4" || tingkatKelas === "5";
  const semesterText = semester
    ? semesterLabel(semester)
    : semesterLabel(ta?.semester);
  const tahunPelajaran = ta?.tahun || "-";
  const tanggalTtd = pengaturan?.tanggal_rapor
    ? new Date(pengaturan.tanggal_rapor).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : tanggalRapor;

  const kategoriList = normalisasiKategori(kategoriRapor, { cetak: true });

  const komponenByKategori = (kategori) =>
    (rapor?.komponen || []).filter((k) => (k.kategori || "") === kategori);

  const halaman = susunHalaman(kategoriList, komponenByKategori, kelasPadat);
  const { potongan: catatanPerHalaman = [], pakai: pakaiCatatan = [] } =
    susunCatatan(halaman, rapor?.catatanTahfizh || "-", kelasPadat);

  const barisMaks = kelasPadat ? BARIS_MAKS_PADAT : BARIS_MAKS;
  const barisMin = kelasPadat ? ROW_PADAT : BARIS_MIN;
  const tinggiTeks = kelasPadat ? TEKS_PADAT : TINGGI_TEKS;

  const paddingBaris = (() => {
    let pad = Infinity;
    halaman.forEach((h, idx) => {
      if (!h.baris) return;
      let ruang = kapasitasHalaman(idx);
      if (idx === halaman.length - 1) ruang -= TINGGI_TUTUP;
      ruang -= pakaiCatatan[idx] || 0;
      const tinggi = Math.min(barisMaks, Math.max(barisMin, ruang / h.baris));
      pad = Math.min(pad, (tinggi - tinggiTeks) / 2);
    });
    return Number.isFinite(pad) ? Math.max(0, pad) : 0;
  })();

  const pakaiPredikatD = kategoriList.some((k) => k.predikat_d);

  return (
    <div className={`rt-root${kelasPadat ? " rt-padat" : ""}`}>
      <style jsx global>{`
        .rt-root {
          color: #000;
          font-family: Arial, Helvetica, sans-serif;
        }
        .rt-page {
          width: 215mm;
          height: 330mm;
          margin: 0 auto 12mm;
          background: #fff;
          padding: 8mm 18mm;
          box-shadow: 0 6px 24px rgba(15, 23, 42, 0.12);
          position: relative;
          box-sizing: border-box;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }
        .rt-content {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          flex: 1;
          min-height: 0;
        }
        .rt-isi {
          flex: 0 0 auto;
          min-height: 0;
          display: flex;
          flex-direction: column;
          margin-bottom: 8px;
        }
        .rt-isi > table + table {
          margin-top: -1px;
        }
        .rt-isi > table {
          width: 100%;
        }
        .rt-isi > table:last-child {
          flex: 0 0 auto;
          margin-bottom: 0;
        }
        .rt-watermark {
          position: absolute;
          left: 50%;
          top: 52%;
          width: 150mm;
          transform: translate(-50%, -50%);
          opacity: 0.2;
          z-index: 0;
          pointer-events: none;
        }
        .rt-header {
          display: flex;
          align-items: center;
          margin-bottom: 16px;
          padding: 0 2px;
          position: relative;
          top: -4mm; /* naikkan kop; isi di bawahnya tidak ikut bergeser */
        }
        .rt-header img {
          width: 22mm;
          height: auto;
        }
        .rt-title {
          flex: 1;
          text-align: center;
          padding-right: 22mm;
        }
        .rt-title h1,
        .rt-title p {
          margin: 0;
          font-size: 17px;
          font-weight: 700;
          line-height: 1.3;
        }
        .rt-info {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
          font-size: 14px;
          font-weight: 700;
          margin-bottom: 18px;
        }
        .rt-info table {
          border-collapse: collapse;
          table-layout: fixed;
        }
        .rt-info td {
          padding: 5px 0;
          vertical-align: top;
          text-align: left;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .rt-info td.k {
          padding-right: 6px;
        }
        .rt-info-kiri td.k {
          width: 96px;
        }
        .rt-info-kanan td.k {
          width: 132px;
        }
        .rt-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 14px;
          table-layout: fixed;
        }
        .rt-table th,
        .rt-table td {
          border: 1px solid #555;
          padding: var(--rt-pad, 0px) 12px;
          line-height: 1.1;
          background: transparent;
          vertical-align: middle;
        }
        .rt-table th.rt-no,
        .rt-table td.rt-no {
          padding: 0 2px;
        }
        .rt-table .rt-cat {
          text-align: left;
          font-weight: 700;
          background: transparent;
          padding-left: 12px;
        }
        .rt-table .rt-green {
          background: #70ad47;
          color: #000;
          font-weight: 700;
          text-align: center;
        }
        .rt-center {
          text-align: center;
        }
        /* ── Mode padat: tingkat 4 & 5 (item tahfizh paling banyak) ──
           Ukuran teks tetap; yang dirapatkan hanya tinggi baris tabel
           (line-height + padding sel) supaya isi muat & tidak terpotong. */
        .rt-padat .rt-table th,
        .rt-padat .rt-table td {
          line-height: 1;
          padding: var(--rt-pad, 0px) 6px;
        }
        .rt-padat .rt-table th.rt-no,
        .rt-padat .rt-table td.rt-no {
          padding: var(--rt-pad, 0px) 2px;
        }
        .rt-catatan {
          border: 1px solid #555;
          padding: 4px 10px 10px;
          font-size: 14px;
          margin: 12px 0 14px;
          background: rgba(255, 255, 255, 0.4);
        }
        .rt-catatan b {
          display: block;
          text-align: center;
          text-decoration: underline;
          margin-bottom: 8px;
        }
        .rt-catatan p {
          margin: 0;
          text-align: justify;
          line-height: 1.3;
        }
        .rt-tahsin {
          width: 100%;
          border-collapse: collapse;
          font-size: 14px;
        }
        .rt-tahsin th {
          background: #70ad47;
          border: 1px solid #555;
          font-weight: 700;
          padding: 1px 6px;
        }
        .rt-tahsin td {
          border: 1px solid #555;
          padding: 2px 8px;
          text-align: center;
          vertical-align: middle;
        }
        .rt-tahsin th.rt-no,
        .rt-tahsin td.rt-no {
          padding-left: 2px;
          padding-right: 2px;
        }
        .rt-tahsin td.catatan {
          text-align: justify;
          vertical-align: top;
          line-height: 1.2;
        }
        .rt-legend {
          font-size: 11.5px;
          font-weight: 700;
          margin: 6px 0 0 20px;
          display: grid;
          grid-template-columns: 1.1fr 1.3fr 1fr;
          row-gap: 2px;
        }
        .rt-legend .full {
          grid-column: 1 / -1;
        }
        .rt-sign {
          display: grid;
          grid-template-columns: 1fr 1.3fr 1fr;
          align-items: start;
          margin-top: 36px;
          font-size: 15px;
          text-align: center;
        }
        .rt-sign p {
          margin: 0;
        }
        .rt-sign .head {
          height: 3em;
          line-height: 1.5;
        }
        .rt-sign .head p {
          height: 1.5em;
          white-space: nowrap;
        }
        .rt-sign .space {
          height: 70px;
        }
        .rt-sign .name {
          height: 1.5em;
          line-height: 1.5;
          white-space: nowrap;
          text-decoration: underline;
        }
        .rt-sign .line {
          height: 1.5em;
          width: 60%;
          margin: 0 auto;
          border-bottom: 1px solid #000;
          box-sizing: border-box;
        }

        /* =================== PRINT ===================
           Tujuan: dokumen cetak = HANYA halaman sheet, tanpa sisa tinggi
           dari layout/sidebar/wrapper di luar sheet (penyebab halaman kosong). */
        @media print {
          html,
          body {
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #fff !important;
          }

          /* 1. Sembunyikan semua yang bukan leluhur sheet dan bukan isi sheet. */
          body :not(:has(.rt-root)):not(.rt-root):not(.rt-root *) {
            display: none !important;
          }

          /* 2. Netralkan leluhur sheet (padding, min-h, flex, transform, dll). */
          body :has(.rt-root) {
            display: block !important;
            position: static !important;
            margin: 0 !important;
            padding: 0 !important;
            border: 0 !important;
            width: auto !important;
            max-width: none !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: visible !important;
            transform: none !important;
            box-shadow: none !important;
            background: none !important;
          }

          .rt-no-print {
            display: none !important;
          }

          .rt-root {
            page: tahfizh;
            margin: 0;
            padding: 0;
          }

          /* Tinggi 329mm < 330mm kertas: aman dari pembulatan mm -> px. */
          .rt-page {
            box-shadow: none;
            margin: 0;
            padding: 8mm 18mm;
            height: 329mm;
            overflow: hidden;
            break-inside: avoid;
            break-after: page;
          }
          .rt-page:last-child {
            break-after: auto;
          }

          .rt-root * {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          @page tahfizh {
            size: 215mm 330mm;
            margin: 0;
          }
        }
      `}</style>

      {halaman.map((isiHalaman, idx) => {
        const terakhir = idx === halaman.length - 1;
        return (
          <div className="rt-page" key={idx}>
            <Watermark />
            <div className="rt-content">
              {idx === 0 && (
                <>
                  <div className="rt-header">
                    <img src={logo.src} alt="Logo" />
                    <div className="rt-title">
                      <h1>RAPOR TAHFIZH</h1>
                      <p>{SEKOLAH_JUDUL}</p>
                      <p>{YAYASAN}</p>
                    </div>
                  </div>

                  <div className="rt-info">
                    <table className="rt-info-kiri">
                      <tbody>
                        <tr>
                          <td className="k">NAMA SISWA</td>
                          <td>: {siswa?.nama_siswa || "-"}</td>
                        </tr>
                        <tr>
                          <td className="k">KELAS</td>
                          <td>: {kelas?.nama_kelas || "-"}</td>
                        </tr>
                      </tbody>
                    </table>
                    <table className="rt-info-kanan">
                      <tbody>
                        <tr>
                          <td className="k">SEMESTER</td>
                          <td>: {semesterText}</td>
                        </tr>
                        <tr>
                          <td className="k">TAHUN PELAJARAN</td>
                          <td>: {tahunPelajaran}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {isiHalaman.blok.length > 0 && (
                <div
                  className="rt-isi"
                  style={{ "--rt-pad": `${paddingBaris.toFixed(2)}px` }}
                >
                  {segmenDariBlok(isiHalaman.blok).map((seg, i) =>
                    seg.duaK ? (
                      <DuaKolomTable
                        key={`d${i}`}
                        blok={seg.blok[0]}
                        predikat={rapor?.predikat?.[seg.blok[0].info.kategori]}
                      />
                    ) : (
                      <table className="rt-table" key={`s${i}`}>
                        <colgroup>
                          <col style={{ width: "6%" }} />
                          <col />
                          <col style={{ width: "36%" }} />
                        </colgroup>
                        {seg.blok.map((b) => (
                          <KategoriBody
                            key={`${b.info.kategori}-${b.mulai}`}
                            blok={b}
                            predikat={rapor?.predikat?.[b.info.kategori]}
                          />
                        ))}
                      </table>
                    ),
                  )}
                </div>
              )}

              {catatanPerHalaman[idx] && (
                <div className="rt-catatan">
                  <b>
                    CATATAN TAHFIZH
                    {catatanPerHalaman[idx].pertama ? " :" : " (lanjutan) :"}
                  </b>
                  <p>{catatanPerHalaman[idx].teks || "-"}</p>
                </div>
              )}

              {terakhir && (
                <>
                  <table className="rt-tahsin">
                    <thead>
                      <tr>
                        <th className="rt-no" style={{ width: "5%" }}>
                          NO
                        </th>
                        <th style={{ width: "18%" }}>MATA PELAJARAN</th>
                        <th style={{ width: "14%" }}>NILAI</th>
                        <th>CATATAN</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="rt-no">1</td>
                        <td style={{ textAlign: "left", paddingLeft: 14 }}>
                          {tahsinNama}
                        </td>
                        <td>{rapor?.tahsinNilai ?? "-"}</td>
                        <td className="catatan">
                          {rapor?.catatanTahsin || "-"}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="rt-legend">
                    <span className="full">Keterangan :</span>
                    <span>A = {PREDIKAT_LEGEND.A}</span>
                    <span>B = {PREDIKAT_LEGEND.B}</span>
                    <span>C = {PREDIKAT_LEGEND.C}</span>
                    <span>
                      {pakaiPredikatD ? "D" : "(-)"} = {PREDIKAT_LEGEND.D}
                    </span>
                    <span>(*) = {PREDIKAT_LEGEND["*"]}</span>
                  </div>

                  <div className="rt-sign">
                    <div>
                      <div className="head">
                        <p>Mengetahui,</p>
                        <p>Orang Tua/Wali</p>
                      </div>
                      <div className="space" />
                      <div className="line" />
                    </div>
                    <div>
                      <div className="head">
                        <p>Kepala SD Global Garuda Nusantara</p>
                        <p>Islamic Centre</p>
                      </div>
                      <div className="space" />
                      <p className="name">{kepalaSekolah}</p>
                    </div>
                    <div>
                      <div className="head">
                        <p style={{ textAlign: "right" }}>
                          Bogor, {tanggalTtd || "........................"}
                        </p>
                        <p>Wali Kelas</p>
                      </div>
                      <div className="space" />
                      <p className="name">
                        {walikelas?.nama_lengkap ||
                          "............................"}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
