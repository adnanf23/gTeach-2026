"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { saveAs } from "file-saver";
import {
  loadExcelJS,
  loadJSZip,
  loadJsPDF,
  loadToPng,
} from "@/lib/lazy-libs";
import RaporPreview, {
  RAPOR_CSS,
} from "@/components/organism/rapor/RaporPreview";
import RaporTahfizhSheet from "@/components/organism/tahfizh/RaporTahfizhSheet";
import {
  getBackupKelasRaporData,
  getBackupLegerKelas,
  getBackupNilaiInit,
  getBackupRaporSiswa,
} from "@/actions/ict-backup-nilai.action";
import { tambahSheetLeger } from "@/lib/leger-sheet";
import { namaFile } from "@/lib/nama-file";

/* ───────────── util ───────────── */

const fieldCls =
  "h-[46px] w-full appearance-none rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-800 shadow-sm outline-none transition hover:border-accent-300 focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 disabled:opacity-60";

// Netralkan karakter yang tidak sah untuk nama file/folder ZIP.
const slug = (s) =>
  String(s || "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const tungguFrame = () =>
  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

// Logo / watermark / TTD harus selesai dimuat sebelum di-rasterize,
// kalau tidak hasil PNG-nya kosong di bagian gambar.
const tungguGambar = (root) =>
  Promise.all(
    Array.from(root?.querySelectorAll("img") || []).map((img) =>
      img.complete
        ? null
        : new Promise((res) => {
            img.onload = img.onerror = () => res();
          }),
    ),
  );

const angka = (v) => (typeof v === "number" && !isNaN(v) ? Math.round(v) : 0);

// Tahapan proses → ditampilkan sebagai timeline.
const TAHAP = [
  { judul: "Menyiapkan data", ket: "Memuat periode dan daftar kelas" },
  { judul: "Leger per kelas", ket: "Satu file Excel untuk tiap kelas" },
  {
    judul: "Leger semua kelas",
    ket: "Menggabungkan seluruh kelas dalam satu file",
  },
  { judul: "Mengambil data rapor", ket: "Data siswa, nilai, dan capaian" },
  { judul: "Membuat rapor PDF", ket: "Satu PDF untuk tiap siswa" },
  { judul: "Mengemas ZIP", ket: "Menyatukan semua berkas untuk diunduh" },
];

/* ───────────── ikon ───────────── */

const Svg = ({ children, className = "h-4 w-4", ...p }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden
    {...p}
  >
    {children}
  </svg>
);

const IconCheck = (p) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
const IconCal = (p) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </Svg>
);
const IconDown = (p) => (
  <Svg {...p}>
    <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19.5h14" />
  </Svg>
);
const IconX = (p) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
const IconAlert = (p) => (
  <Svg {...p}>
    <path d="M12 8v5M12 16.5v.01" />
    <circle cx="12" cy="12" r="9" />
  </Svg>
);

/* ───────────── pilih lembar rapor ───────────── */

// Sama dengan halaman cetak rapor: template "tahfiz" hanya lembar tahfizh,
// "kombinasi" keduanya, selain itu rapor akademik saja.
function RaporSheet({ siswa, rapor, ujian }) {
  const t = rapor?.tahfizh || null;
  const lembarTahfizh = (
    <RaporTahfizhSheet
      kelas={t?.kelas}
      siswa={siswa}
      rapor={t?.data}
      kategoriRapor={t?.kategoriRapor}
      tahsinNama={t?.tahsinNama}
      pengaturan={t?.pengaturan}
      semester={t?.semester}
      tanggalRapor={t?.tanggalRapor}
      kepalaSekolah={t?.kepalaSekolah}
    />
  );
  if (ujian?.template_rapor === "tahfiz") return t ? lembarTahfizh : null;
  return (
    <>
      {rapor?.nilai ? (
        <RaporPreview
          siswa={siswa}
          rapor={rapor}
          jenisUjian={ujian?.jenis_ujian}
        />
      ) : null}
      {ujian?.template_rapor === "kombinasi" && t ? lembarTahfizh : null}
    </>
  );
}

/* ───────────── penyusun sheet leger ───────────── */


/* ───────────── komponen kecil ───────────── */

function Chip({ children, tone = "violet", onRemove, className = "" }) {
  const tones = {
    violet: "bg-accent-50 text-accent-700 ring-accent-100",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    rose: "bg-rose-50 text-rose-700 ring-rose-100",
    slate: "bg-slate-100 text-slate-600 ring-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tones[tone]} ${className}`}
    >
      {children}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="-mr-0.5 rounded p-0.5 hover:bg-black/5"
          aria-label="Hapus"
        >
          <IconX className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

// Status satu kelas → label + warna
function statusKelas(ks) {
  if (!ks) return { label: "Menunggu", tone: "slate" };
  if (ks.leger === "err") return { label: "Leger gagal", tone: "rose" };
  if (ks.rapor === "err") return { label: "Rapor gagal", tone: "rose" };
  if (ks.rapor === "ok")
    return ks.gagal
      ? { label: `Selesai · ${ks.gagal} gagal`, tone: "amber" }
      : { label: "Selesai", tone: "green" };
  if (ks.rapor === "run")
    return { label: `Rapor ${ks.done || 0}/${ks.total || 0}`, tone: "violet" };
  if (ks.leger === "run") return { label: "Menyusun leger…", tone: "violet" };
  if (ks.leger === "ok") return { label: "Leger siap", tone: "violet" };
  return { label: "Menunggu", tone: "slate" };
}

function KelasCard({ kelas, dipilih, berjalan, ks, aktif, onToggle }) {
  const st = statusKelas(ks);
  const inisial = String(kelas.nama)
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 3);
  const pct =
    ks?.rapor === "ok"
      ? 100
      : ks?.rapor === "run" && ks.total
        ? Math.round(((ks.done || 0) / ks.total) * 100)
        : ks?.leger === "ok"
          ? 0
          : null;

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={berjalan}
      aria-pressed={dipilih}
      className={`group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border bg-white p-3.5 text-left shadow-[0_6px_20px_var(--accent-shadow-xsoft)] transition sm:gap-4 sm:p-4 ${
        aktif
          ? "border-accent-500 shadow-[0_10px_28px_var(--accent-shadow)]"
          : dipilih
            ? "border-slate-200 hover:border-accent-300 hover:shadow-[0_10px_28px_var(--accent-shadow-soft)]"
            : "border-dashed border-slate-300 opacity-60 hover:opacity-100"
      } ${berjalan ? "cursor-default" : "cursor-pointer"}`}
    >
      <span
        className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-xl text-sm font-semibold transition sm:h-14 sm:w-14 ${
          dipilih
            ? "bg-accent-50 text-accent-700"
            : "bg-slate-100 text-slate-400"
        }`}
      >
        {ks?.rapor === "ok" && !ks.gagal ? (
          <IconCheck className="h-6 w-6 text-emerald-600" />
        ) : (
          inisial
        )}
        {aktif && (
          <span className="absolute -right-1 -top-1 flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-accent-600" />
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-slate-800">
          {kelas.nama}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          {kelas.tingkat != null && kelas.tingkat !== "" && (
            <Chip tone="slate">Tingkat {kelas.tingkat}</Chip>
          )}
          {ks?.total ? <Chip tone="violet">{ks.total} siswa</Chip> : null}
          {!dipilih && <Chip tone="slate">Tidak disertakan</Chip>}
        </span>
      </span>

      <span className="flex shrink-0 flex-col items-end gap-1.5">
        <Chip tone={st.tone}>{st.label}</Chip>
        {!berjalan && (
          <span className="hidden text-[11px] text-slate-400 group-hover:text-accent-600 sm:block">
            {dipilih ? "Klik untuk keluarkan" : "Klik untuk sertakan"}
          </span>
        )}
      </span>

      {pct !== null && (
        <span className="absolute inset-x-0 bottom-0 h-1 bg-slate-100">
          <span
            className="block h-full bg-accent-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </span>
      )}
    </button>
  );
}

function Timeline({ stage, proses, error, gagalCount }) {
  const selesai = stage >= TAHAP.length;
  const jalan = !!proses;
  const persen = selesai ? 100 : Math.min(proses?.persen ?? 0, 100);

  return (
    <section
      aria-label="Progres backup"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_6px_20px_var(--accent-shadow-xsoft)] sm:p-5"
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-slate-800">Progres backup</h2>
        <span className="text-2xl font-semibold tabular-nums text-accent-700">
          {stage < 0 ? 0 : persen}%
        </span>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-accent-50"
        role="progressbar"
        aria-valuenow={persen}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            error ? "bg-rose-500" : selesai ? "bg-emerald-500" : "bg-accent-600"
          }`}
          style={{ width: `${stage < 0 ? 0 : persen}%` }}
        />
      </div>

      <ol className="mt-5">
        {TAHAP.map((t, i) => {
          const done = stage > i;
          const aktif = stage === i && jalan;
          const gagal = stage === i && !jalan && !!error;
          const terakhir = i === TAHAP.length - 1;

          return (
            <li key={t.judul} className="relative flex gap-3 pb-5 last:pb-0">
              {!terakhir && (
                <span
                  aria-hidden
                  className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 rounded transition-colors duration-500 ${
                    done ? "bg-accent-500" : "bg-slate-200"
                  }`}
                />
              )}

              <span
                className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-[11px] font-semibold transition-all duration-300 ${
                  done
                    ? "border-accent-600 bg-accent-600 text-white"
                    : gagal
                      ? "border-rose-500 bg-rose-50 text-rose-600"
                      : aktif
                        ? "border-accent-600 bg-white text-accent-700 shadow-[0_0_0_5px_var(--accent-ring)]"
                        : "border-slate-200 bg-white text-slate-400"
                }`}
              >
                {done ? (
                  <IconCheck className="h-3.5 w-3.5" />
                ) : gagal ? (
                  <IconX className="h-3.5 w-3.5" />
                ) : (
                  i + 1
                )}
              </span>

              <div className="min-w-0 flex-1 pt-0.5">
                <p
                  className={`text-sm font-medium ${
                    done || aktif
                      ? "text-slate-900"
                      : gagal
                        ? "text-rose-700"
                        : "text-slate-400"
                  }`}
                >
                  {t.judul}
                </p>
                <p className="text-xs text-slate-500">{t.ket}</p>

                {aktif && (
                  <div className="mt-2 space-y-1.5">
                    <p className="truncate text-xs font-medium text-accent-700">
                      {proses.tahap}
                    </p>
                    <div className="h-1 overflow-hidden rounded-full bg-accent-100">
                      <div
                        className="h-full rounded-full bg-accent-500 transition-all duration-300"
                        style={{ width: `${Math.min(proses.sub ?? 0, 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {selesai && (
        <div className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
          <IconCheck className="h-4 w-4 shrink-0" />
          <span>
            Backup selesai
            {gagalCount ? ` · ${gagalCount} rapor gagal dibuat` : ""}
          </span>
        </div>
      )}
    </section>
  );
}

/* ───────────── halaman ───────────── */

export default function DownloadAllNilaiPage() {
  const [init, setInit] = useState(null);
  const [periodeId, setPeriodeId] = useState("");
  const [error, setError] = useState("");
  const [proses, setProses] = useState(null);
  const [selesai, setSelesai] = useState("");

  const [stage, setStage] = useState(-1); // -1 idle, 0..5 berjalan, 6 selesai
  const [pilih, setPilih] = useState(() => new Set());
  const [ks, setKs] = useState({}); // status per kelas
  const [aktifId, setAktifId] = useState(null);
  const [gagalList, setGagalList] = useState([]);

  const sheetRef = useRef(null);

  // Halaman ini dipakai dashboard admin (re-export): admin = aksen biru,
  // ICT = aksen hitam glass.
  const [tema] = useState(() =>
    typeof window !== "undefined" &&
    window.location.pathname.split("/")[1] === "admin"
      ? "theme-blue"
      : "theme-black",
  );

  const upd = (patch) => setProses((p) => ({ ...(p || {}), ...patch }));
  const updKs = (id, patch) =>
    setKs((s) => ({ ...s, [id]: { ...(s[id] || {}), ...patch } }));

  useEffect(() => {
    let off = false;
    (async () => {
      const res = await getBackupNilaiInit();
      if (off) return;
      if (res.error) {
        setError(res.error);
        return;
      }
      setInit(res);
      const pertama =
        res.periodeList.find((p) => p.jenis === "ahb") || res.periodeList[0];
      setPeriodeId(pertama?.id || "");
    })();
    return () => {
      off = true;
    };
  }, []);

  const periode = useMemo(
    () => init?.periodeList.find((p) => p.id === periodeId) || null,
    [init, periodeId],
  );

  const kelasPeriode = useMemo(() => {
    if (!init || !periode) return [];
    return init.kelasList.filter(
      (k) =>
        !periode.tahunAjaranId || k.tahunAjaranId === periode.tahunAjaranId,
    );
  }, [init, periode]);

  // Ganti periode → semua kelas terpilih lagi, status direset.
  // Disinkronkan saat render (bukan di effect) agar tidak memicu render berantai.
  const [periodeTerpakai, setPeriodeTerpakai] = useState(null);
  const periodeAktifId = periode?.id ?? null;
  if (periodeAktifId !== periodeTerpakai) {
    setPeriodeTerpakai(periodeAktifId);
    setPilih(new Set(kelasPeriode.map((k) => k.id)));
    setKs({});
    setStage(-1);
    setSelesai("");
    setGagalList([]);
    setError("");
  }

  const kelasAktif = useMemo(
    () => kelasPeriode.filter((k) => pilih.has(k.id)),
    [kelasPeriode, pilih],
  );

  const berjalan = !!proses;

  function toggleKelas(id) {
    if (berjalan) return;
    setPilih((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  // PDF satu rapor siswa. Tiap .page dirender terpisah -> satu halaman PDF.
  // PNG (lossless) pada ~300 DPI: kualitas maksimal untuk cetak.
  async function pdfSiswa(siswa, kelasRapor, ujian) {
    const res = await getBackupRaporSiswa({
      siswa,
      kelas: kelasRapor.kelas,
      ujian,
      mapelList: kelasRapor.mapelList,
      nilaiAkhirMap: kelasRapor.nilaiAkhir,
      capaianList: kelasRapor.capaianList,
      pengaturanRapor: kelasRapor.pengaturanRapor,
    });
    if (res.error || !res.rapor) return null;

    flushSync(() => {
      setProses((p) => ({
        ...p,
        render: { siswa, rapor: res.rapor, ujian },
      }));
    });
    await tungguFrame();
    await tungguGambar(sheetRef.current);
    if (document.fonts?.ready) await document.fonts.ready;

    const sheet = sheetRef.current;
    if (!sheet) return null;

    // Lembar tahfizh memakai .rt-page, rapor akademik memakai .page.
    const lembar = Array.from(
      sheet.querySelectorAll(".page, .rt-page"),
    );
    if (!lembar.length) return null;

    const jsPDF = await loadJsPDF();
    const toPng = await loadToPng();
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [215, 330],
      compress: true,
    });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < lembar.length; i++) {
      const dataUrl = await toPng(lembar[i], {
        pixelRatio: 3.17,
        backgroundColor: "#ffffff",
      });
      if (i > 0) pdf.addPage([215, 330], "portrait");
      pdf.addImage(dataUrl, "PNG", 0, 0, pageW, pageH, undefined, "FAST");
    }

    setProses((p) => ({ ...p, render: null }));
    return pdf.output("blob");
  }

  async function handleDownload() {
    if (!periode || !kelasAktif.length) return;
    setError("");
    setSelesai("");
    setGagalList([]);
    setKs({});
    setAktifId(null);

    // Sejak semua periode ditampilkan, jenis_ujian bisa "lainnya" atau kosong;
    // pakai nama periode sebagai cadangan agar nama file tetap bermakna.
    const label = String(periode.jenis || periode.nama || "NILAI").toUpperCase();
    const judul = `LEGER NILAI ${periode.nama}`;
    const daftar = kelasAktif;
    const total = daftar.length;

    try {
      /* 0 — siapkan */
      setStage(0);
      setProses({
        tahap: "Menyiapkan data…",
        persen: 2,
        sub: 50,
        render: null,
      });
      const JSZip = await loadJSZip();
      const ExcelJS = await loadExcelJS();
      const zip = new JSZip();
      const root = zip.folder(
        `BACKUP NILAI ${label}${periode.tahun ? ` ${periode.tahun}` : ""}`,
      );

      /* 1 — leger per kelas */
      setStage(1);
      const dataKelas = [];
      for (let i = 0; i < total; i++) {
        const k = daftar[i];
        setAktifId(k.id);
        updKs(k.id, { leger: "run" });
        upd({
          tahap: `${k.nama} (${i + 1}/${total})`,
          persen: 2 + Math.round((i / total) * 80),
          sub: Math.round((i / total) * 100),
        });

        const leger = await getBackupLegerKelas({
          kelasId: k.id,
          ujian: periode.ujian,
          tingkat: k.tingkat,
          namaKelas: k.nama,
        });
        if (leger.error) {
          updKs(k.id, { leger: "err" });
          continue;
        }

        dataKelas.push({ namaKelas: k.nama, data: leger });

        const wb = new ExcelJS.Workbook();
        tambahSheetLeger(wb, {
          judul,
          namaKelas: k.nama,
          tahun: periode.tahun || "-",
          data: leger,
        });
        const buf = await wb.xlsx.writeBuffer();
        root
          .folder(slug(k.nama))
          .file(namaFile("leger", { kelas: k.nama }), buf);
        updKs(k.id, { leger: "ok" });
      }
      setAktifId(null);

      /* 2 — leger gabungan */
      setStage(2);
      upd({ tahap: "Menyusun leger semua kelas…", persen: 85, sub: 40 });
      const wbAll = new ExcelJS.Workbook();
      dataKelas.forEach((d) => {
        tambahSheetLeger(wbAll, {
          judul,
          namaKelas: d.namaKelas,
          tahun: periode.tahun || "-",
          data: d.data,
        });
      });
      root.file(
        `LEGER SEMUA KELAS ${label}.xlsx`,
        await wbAll.xlsx.writeBuffer(),
      );
      upd({ sub: 100 });

      /* 3 — data rapor (3 kelas sekaligus) */
      setStage(3);
      upd({ tahap: "Menyiapkan data rapor…", persen: 86, sub: 0 });
      const raporPerKelas = [];
      for (let i = 0; i < daftar.length; i += 3) {
        const chunk = daftar.slice(i, i + 3);
        const hasil = await Promise.all(
          chunk.map((k) =>
            getBackupKelasRaporData({
              kelas: { id: k.id, tingkat: k.tingkat, nama_kelas: k.nama },
              ujian: periode.ujian,
            }).then((r) => ({ k, raporData: r })),
          ),
        );
        raporPerKelas.push(...hasil);
        hasil.forEach(({ k, raporData }) =>
          updKs(k.id, {
            total: raporData?.siswaList?.length || 0,
            ...(raporData?.error ? { rapor: "err" } : {}),
          }),
        );
        upd({
          tahap: `Data rapor ${raporPerKelas.length}/${daftar.length} kelas`,
          sub: Math.round((raporPerKelas.length / daftar.length) * 100),
        });
      }

      /* 4 — rapor PDF per siswa */
      setStage(4);
      const valid = raporPerKelas.filter(
        (r) => !r.raporData.error && r.raporData.siswaList,
      );
      const totalSiswa = valid.reduce(
        (a, r) => a + r.raporData.siswaList.length,
        0,
      );
      upd({ tahap: "Menyiapkan rapor…", persen: 88, sub: 0 });

      let no = 0;
      const gagal = [];
      for (const { k, raporData } of valid) {
        setAktifId(k.id);
        updKs(k.id, { rapor: "run", done: 0, gagal: 0 });

        const folderKelas = root.folder(slug(k.nama));
        const siswaRapor = raporData.siswaList;
        let done = 0;
        let gagalKelas = 0;

        for (let s = 0; s < siswaRapor.length; s++) {
          const siswa = siswaRapor[s];
          no++;
          upd({
            tahap: `${k.nama} · ${siswa.nama_siswa}`,
            persen: 88 + Math.round((no / Math.max(totalSiswa, 1)) * 10),
            sub: Math.round((no / Math.max(totalSiswa, 1)) * 100),
          });

          try {
            const blob = await pdfSiswa(
              siswa,
              {
                ...raporData,
                kelas: {
                  id: k.id,
                  tingkat: k.tingkat,
                  nama_kelas: k.nama,
                  ...raporData.kelas,
                },
              },
              periode.ujian,
            );
            if (blob) {
              folderKelas
                .folder("RAPOR")
                .file(
                  namaFile("rapor", {
                    siswa: siswa.nama_siswa,
                    kelas: k.nama,
                    ext: "pdf",
                  }),
                  blob,
                );
            } else {
              throw new Error("Rapor kosong");
            }
          } catch (e) {
            // Satu rapor gagal tidak boleh menghentikan seluruh backup.
            console.error("Rapor gagal:", siswa.nama_siswa, e);
            gagal.push(`${k.nama} · ${siswa.nama_siswa}`);
            gagalKelas++;
          }
          done++;
          updKs(k.id, { done, gagal: gagalKelas });
        }
        updKs(k.id, { rapor: "ok", done, gagal: gagalKelas });
      }
      setAktifId(null);
      setGagalList(gagal);

      /* 5 — ZIP */
      setStage(5);
      upd({ tahap: "Mengemas ZIP…", persen: 98, sub: 0 });
      const zipBlob = await zip.generateAsync(
        {
          type: "blob",
          compression: "DEFLATE",
          compressionOptions: { level: 6 },
        },
        (meta) =>
          upd({
            tahap: "Mengemas ZIP…",
            persen: 98 + Math.round(meta.percent / 50),
            sub: Math.round(meta.percent),
          }),
      );

      saveAs(zipBlob, namaFile("backup-nilai", { ext: "zip" }));
      setStage(TAHAP.length);
      setSelesai(
        `Selesai. ${dataKelas.length} kelas, ${no - gagal.length} rapor` +
          (gagal.length ? `, ${gagal.length} rapor gagal.` : "."),
      );
    } catch (e) {
      console.error(e);
      setError(e?.message || "Gagal membuat backup.");
    } finally {
      setAktifId(null);
      setProses(null);
    }
  }

  const adaPeriode = !!init?.periodeList.length;
  const tampilTimeline = stage >= 0;

  return (
    <div className={`min-h-screen ${tema}`}>
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:py-8">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-900 via-slate-800 to-slate-800 px-6 py-6 text-white shadow-[0_12px_30px_rgba(15,23,42,0.28)] sm:px-9 sm:py-8">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/5" />
          <div className="relative z-10">
            <p className="text-[15px] text-slate-300">ICT Technical</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              Download All Nilai
            </h1>
            <p className="mt-1 max-w-xl text-sm text-slate-300/90">
              Backup satu periode dalam satu berkas ZIP: leger semua kelas,
              leger per kelas, dan rapor PDF tiap siswa.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Toolbar */}
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="relative block">
            <span className="sr-only">Periode rapor</span>
            <IconCal className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-500" />
            <select
              value={periodeId}
              onChange={(e) => setPeriodeId(e.target.value)}
              disabled={!adaPeriode || berjalan}
              className={fieldCls}
            >
              {!adaPeriode && (
                <option value="">Belum ada periode</option>
              )}
              {init?.periodeList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                  {p.tahun ? ` — ${p.tahun}` : ""}
                </option>
              ))}
            </select>
            <svg
              viewBox="0 0 20 20"
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              fill="currentColor"
              aria-hidden
            >
              <path d="M5.5 7.5l4.5 5 4.5-5z" />
            </svg>
          </label>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!periode || !kelasAktif.length || berjalan}
            className="accent-primary backdrop-blur-md inline-flex h-[46px] items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold shadow-[0_8px_18px_var(--accent-shadow-strong)] transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            {berjalan ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Memproses…
              </>
            ) : (
              <>
                <IconDown />
                Download ZIP
              </>
            )}
          </button>
        </div>

        {/* Chip ringkasan */}
        {periode && (
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="violet" className="!px-3 !py-1.5 !text-xs">
              {String(periode.jenis || periode.nama || "-").toUpperCase()}
            </Chip>
            {periode.tahun && (
              <Chip tone="slate" className="!px-3 !py-1.5 !text-xs">
                {periode.tahun}
              </Chip>
            )}
            <Chip tone="slate" className="!px-3 !py-1.5 !text-xs">
              {kelasAktif.length} dari {kelasPeriode.length} kelas
            </Chip>
            {!berjalan && kelasPeriode.length > 0 && (
              <div className="ml-auto flex gap-3 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setPilih(new Set(kelasPeriode.map((k) => k.id)))
                  }
                  className="font-medium text-accent-700 hover:underline"
                >
                  Pilih semua
                </button>
                <button
                  type="button"
                  onClick={() => setPilih(new Set())}
                  className="text-slate-500 hover:underline"
                >
                  Kosongkan
                </button>
              </div>
            )}
          </div>
        )}

        <div
          className={`grid items-start gap-5 ${
            tampilTimeline ? "lg:grid-cols-[1fr_360px]" : ""
          }`}
        >
          {/* Timeline: di mobile tampil di atas saat proses berjalan */}
          {tampilTimeline && (
            <div className="order-first lg:order-last lg:sticky lg:top-6">
              <Timeline
                stage={stage}
                proses={proses}
                error={error}
                gagalCount={gagalList.length}
              />
              {gagalList.length > 0 && stage >= TAHAP.length && (
                <details className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <summary className="cursor-pointer font-medium">
                    {gagalList.length} rapor gagal dibuat
                  </summary>
                  <ul className="mt-2 max-h-40 list-disc space-y-0.5 overflow-auto pl-4">
                    {gagalList.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}

          {/* Daftar kelas */}
          <div className="space-y-3">
            {periode ? (
              <p className="text-sm text-slate-500">
                Ditemukan{" "}
                <span className="font-semibold text-accent-700">
                  {kelasPeriode.length}
                </span>{" "}
                kelas. Klik kartu untuk menyertakan atau mengeluarkan kelas.
              </p>
            ) : (
              <p className="text-sm text-slate-500">
                Pilih periode untuk melihat kelas.
              </p>
            )}

            {kelasPeriode.map((k) => (
              <KelasCard
                key={k.id}
                kelas={k}
                dipilih={pilih.has(k.id)}
                berjalan={berjalan}
                ks={ks[k.id]}
                aktif={aktifId === k.id}
                onToggle={() => toggleKelas(k.id)}
              />
            ))}

            {periode && !kelasPeriode.length && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Tidak ada kelas pada periode ini.
              </div>
            )}
          </div>
        </div>

        {selesai && (
          <p className="sr-only" role="status">
            {selesai}
          </p>
        )}
      </div>

      <style>{RAPOR_CSS}</style>
      <style>{`
        /* Bayangan kertas tidak boleh ikut ter-rasterize ke PDF. */
        .rapor-raster .page, .rapor-raster .rt-page {
          box-shadow: none !important;
          margin: 0 !important;
          border-radius: 0 !important;
        }
      `}</style>

      {/* Stage render rapor tersembunyi (off-screen) */}
      <div
        aria-hidden
        className="rapor-raster pointer-events-none fixed -left-[9999px] top-0"
      >
        {proses?.render && (
          <div ref={sheetRef}>
            <RaporSheet
              siswa={proses.render.siswa}
              rapor={proses.render.rapor}
              ujian={proses.render.ujian}
            />
          </div>
        )}
      </div>
    </div>
  );
}
