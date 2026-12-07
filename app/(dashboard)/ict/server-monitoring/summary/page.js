"use client";

import { useState, useCallback, useRef } from "react";
import {
  getEc2Resources,
  getEc2Status,
  getEc2LogBundle,
} from "@/actions/ict-ec2-logs.action";
import { getServerLogSummary } from "@/actions/ict-server-logs.action";
import { useVisibleInterval } from "@/lib/use-visible-interval";
import { loadExcelJS, loadJsPDF, loadToPng } from "@/lib/lazy-libs";
import { saveAs } from "file-saver";
import { namaFile } from "@/lib/nama-file";

const REFRESH_MS = 30000;

function fmtBytes(bytes) {
  if (!bytes && bytes !== 0) return "–";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n.toFixed(n >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("id-ID");
}

function toneOf(pct) {
  if (pct >= 85) return { bar: "bg-rose-500", text: "text-rose-600" };
  if (pct >= 65) return { bar: "bg-amber-400", text: "text-amber-600" };
  return { bar: "bg-emerald-500", text: "text-emerald-600" };
}

function MetricCard({ label, value, sub, percent }) {
  const tone = percent !== undefined ? toneOf(percent) : null;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold tabular-nums ${tone ? tone.text : "text-slate-900"}`}>
        {value}
      </p>
      {percent !== undefined && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${tone.bar}`}
            style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
          />
        </div>
      )}
      {sub && <p className="mt-1.5 text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 py-2 last:border-0">
      <span className="shrink-0 text-xs text-slate-500">{label}</span>
      <span className="min-w-0 break-all text-right text-[12.5px] font-medium text-slate-800">
        {value}
      </span>
    </div>
  );
}

function ServiceBadge({ name, active }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2">
      <span className="text-[12.5px] font-medium text-slate-700">{name}</span>
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
          active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-rose-500"}`}
        />
        {active ? "Aktif" : "Mati"}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------
// Ekspor Excel — satu sheet per kelompok data
// ---------------------------------------------------------------
const BORDER = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } },
};

function addTable(wb, sheetName, headers, rows) {
  const ws = wb.addWorksheet(sheetName);
  const lastCol = headers.length;

  const title = ws.addRow([sheetName.toUpperCase()]);
  ws.mergeCells(title.number, 1, title.number, lastCol);
  title.height = 24;
  title.getCell(1).font = { bold: true, size: 13 };
  title.getCell(1).alignment = { horizontal: "center", vertical: "middle" };

  const meta = ws.addRow([
    `Dicetak: ${new Date().toLocaleString("id-ID")}   •   ${fmtNum(rows.length)} baris`,
  ]);
  ws.mergeCells(meta.number, 1, meta.number, lastCol);
  meta.getCell(1).font = { italic: true, size: 9, color: { argb: "FF555555" } };
  meta.getCell(1).alignment = { horizontal: "center", vertical: "middle" };

  ws.addRow([]);

  const head = ws.addRow(headers.map((h) => h.label));
  head.height = 20;
  head.eachCell((cell) => {
    cell.font = { bold: true, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9EAD3" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = BORDER;
  });

  rows.forEach((r) => {
    const row = ws.addRow(headers.map((h) => r[h.key] ?? ""));
    row.eachCell((cell) => {
      cell.font = { size: 9 };
      cell.border = BORDER;
      cell.alignment = { vertical: "top", wrapText: true };
    });
  });

  headers.forEach((h, i) => {
    const col = ws.getColumn(i + 1);
    const longest = Math.max(
      h.label.length,
      ...rows.map((r) => String(r[h.key] ?? "").length),
      1,
    );
    col.width = Math.min(60, Math.max(10, longest + 2));
    if (h.center) col.alignment = { horizontal: "center" };
  });

  ws.views = [{ state: "frozen", ySplit: 4 }];
  return ws;
}

async function buildWorkbook({ data, status, pbSummary, journal, access, nginxErr }) {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = "gTech Academic — Server Summary";
  wb.created = new Date();

  const host = data?.host || {};
  const summaryRows = [
    { key: "k", label: "Hostname", value: host.hostname || "-" },
    { key: "k", label: "Alamat IP", value: status?.host || "-" },
    { key: "k", label: "Sistem", value: host.kernel || "-" },
    { key: "k", label: "CPU", value: host.cpuModel || "-" },
    { key: "k", label: "Jumlah core", value: String(host.cores || 0) },
    { key: "k", label: "Load average", value: (host.loadavg || []).map((n) => n.toFixed(2)).join(" / ") },
    { key: "k", label: "Uptime server", value: host.uptimePretty || "-" },
    { key: "k", label: "Boot terakhir", value: host.bootedAt || "-" },
    { key: "k", label: "PocketBase", value: host.services?.pocketbase ? "Aktif" : "Mati" },
    { key: "k", label: "nginx", value: host.services?.nginx ? "Aktif" : "Mati" },
    { key: "k", label: "CPU terpakai", value: `${(data?.cpu?.usage || 0).toFixed(1)} %` },
    { key: "k", label: "RAM terpakai", value: `${(data?.memory?.usedPercent || 0).toFixed(1)} %` },
    { key: "k", label: "RAM total", value: fmtBytes(data?.memory?.total) },
    { key: "k", label: "RAM tersedia", value: fmtBytes(data?.memory?.available) },
    { key: "k", label: "Disk terpakai", value: `${(data?.disk?.usedPercent || 0).toFixed(1)} %` },
    { key: "k", label: "Disk total", value: fmtBytes(data?.disk?.total) },
    { key: "k", label: "Disk bebas", value: fmtBytes(data?.disk?.free) },
    { key: "k", label: "Port listen", value: String(data?.ports?.length || 0) },
    { key: "k", label: "Total log PocketBase (24 jam)", value: fmtNum(pbSummary?.total) },
    { key: "k", label: "Log error PocketBase (24 jam)", value: fmtNum(pbSummary?.errorCount) },
    { key: "k", label: "Log warning PocketBase (24 jam)", value: fmtNum(pbSummary?.warning) },
    { key: "k", label: "Entri journal EC2", value: fmtNum(journal?.entries?.length) },
    { key: "k", label: "Error journal EC2", value: fmtNum(journal?.counts?.error) },
    { key: "k", label: "Request nginx", value: fmtNum(access?.counts?.total) },
    { key: "k", label: "Request nginx gagal", value: fmtNum(access?.counts?.failed) },
    { key: "k", label: "Error nginx", value: fmtNum(nginxErr?.rows?.length) },
  ].map((r) => ({ keterangan: r.label, nilai: r.value }));

  addTable(
    wb,
    "Ringkasan",
    [
      { key: "keterangan", label: "KETERANGAN" },
      { key: "nilai", label: "NILAI" },
    ],
    summaryRows,
  );

  addTable(
    wb,
    "Port",
    [
      { key: "port", label: "PORT", center: true },
      { key: "proses", label: "PROSES" },
      { key: "bind", label: "BIND" },
    ],
    (data?.ports || []).map((p) => ({
      port: p.port,
      proses: p.processName,
      bind: p.bindings.join(", "),
    })),
  );

  addTable(
    wb,
    "Proses",
    [
      { key: "pid", label: "PID", center: true },
      { key: "nama", label: "PROSES" },
      { key: "memori", label: "MEMORI" },
      { key: "uptime", label: "UPTIME" },
    ],
    (data?.processes || []).map((p) => ({
      pid: p.pid,
      nama: p.name,
      memori: fmtBytes(p.rss),
      uptime: p.etime,
    })),
  );

  addTable(
    wb,
    "Journal PocketBase",
    [
      { key: "level", label: "LEVEL", center: true },
      { key: "waktu", label: "WAKTU" },
      { key: "pesan", label: "PESAN" },
    ],
    (journal?.entries || []).map((e) => ({
      level: e.level,
      waktu: String(e.time).replace("T", " "),
      pesan: e.message,
    })),
  );

  addTable(
    wb,
    "Nginx Access",
    [
      { key: "waktu", label: "WAKTU" },
      { key: "ip", label: "IP" },
      { key: "method", label: "METHOD", center: true },
      { key: "path", label: "PATH" },
      { key: "status", label: "STATUS", center: true },
      { key: "ukuran", label: "UKURAN", center: true },
    ],
    (access?.rows || []).map((r) => ({
      waktu: r.time,
      ip: r.ip,
      method: r.method,
      path: r.path,
      status: r.status,
      ukuran: fmtBytes(r.bytes),
    })),
  );

  addTable(
    wb,
    "Nginx Error",
    [
      { key: "waktu", label: "WAKTU" },
      { key: "client", label: "CLIENT" },
      { key: "pesan", label: "PESAN" },
      { key: "request", label: "REQUEST" },
    ],
    (nginxErr?.rows || []).map((r) => ({
      waktu: r.time,
      client: r.client,
      pesan: r.message,
      request: r.request,
    })),
  );

  const buf = await wb.xlsx.writeBuffer();
  saveAs(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    namaFile("ringkasan-server"),
  );
}

export default function SummaryPage() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState(null);
  const [pbSummary, setPbSummary] = useState(null);
  const [journal, setJournal] = useState(null);
  const [access, setAccess] = useState(null);
  const [nginxErr, setNginxErr] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [auto, setAuto] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  // false = tidak sedang ekspor; "xlsx" | "png" | "pdf" = ekspor yang berjalan.
  const [exporting, setExporting] = useState(false);
  // Area yang ditangkap untuk PNG/PDF (tanpa toolbar tombol).
  const ringkasanRef = useRef(null);

  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      // resources + status + ringkasan log PocketBase berjalan paralel,
      // sementara ketiga log EC2 diambil lewat monitor agent.
      const [res, st, pbs, bundle] = await Promise.all([
        getEc2Resources(),
        getEc2Status(),
        getServerLogSummary(),
        getEc2LogBundle({ journalLines: 300, nginxLines: 200 }),
      ]);
      if (id !== reqId.current) return;

      setStatus(st);
      setPbSummary(pbs.error ? null : pbs);
      setJournal(bundle.error ? null : bundle.journal);
      setAccess(bundle.error ? null : bundle.access);
      setNginxErr(bundle.error ? null : bundle.nginxError);

      if (res.error) {
        setError(res.error);
      } else {
        setData(res);
        setError("");
        setUpdatedAt(new Date());
      }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useVisibleInterval(load, REFRESH_MS, auto);

  const handleDownload = async () => {
    setExporting("xlsx");
    try {
      await buildWorkbook({ data, status, pbSummary, journal, access, nginxErr });
    } catch (e) {
      setError(e.message || "Gagal membuat file Excel.");
    } finally {
      setExporting(false);
    }
  };

  // Simpan tampilan ringkasan sebagai PNG. Elemen yang ditangkap adalah
  // #ringkasan-server (tanpa tombol toolbar), dengan latar putih eksplisit
  // supaya hasilnya tidak transparan.
  const handleDownloadPng = async () => {
    const node = ringkasanRef.current;
    if (!node) return;
    setExporting("png");
    try {
      const toPng = await loadToPng();
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        cacheBust: true,
      });

      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = namaFile("ringkasan-server", { ext: "png" });
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (e) {
      setError(e.message || "Gagal membuat gambar PNG.");
    } finally {
      setExporting(false);
    }
  };

  // Simpan sebagai PDF A4. Konten dipotong per tinggi halaman supaya tidak
  // terentang/terdistorsi seperti kalau seluruh tinggi dipaksa ke satu halaman.
  const handleDownloadPdf = async () => {
    const node = ringkasanRef.current;
    if (!node) return;
    setExporting("pdf");
    try {
      const [toPng, jsPDF] = await Promise.all([loadToPng(), loadJsPDF()]);

      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        cacheBust: true,
      });

      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
      });

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const contentW = pageW - margin * 2;
      const contentH = pageH - margin * 2;
      // Tinggi gambar (mm) bila diskalakan selebar area cetak.
      const imgH = (img.height / img.width) * contentW;

      let remaining = imgH;
      let offset = 0;
      while (remaining > 0.01) {
        const sliceH = Math.min(contentH, remaining);
        pdf.addImage(
          dataUrl,
          "PNG",
          margin,
          margin - offset,
          contentW,
          imgH,
          undefined,
          "FAST",
          // Potong bagian di luar area cetak halaman ini.
          { top: offset, bottom: Math.max(0, imgH - offset - sliceH) },
        );
        remaining -= sliceH;
        offset += sliceH;
        if (remaining > 0.01) pdf.addPage("a4", "portrait");
      }

      pdf.save(namaFile("ringkasan-server", { ext: "pdf" }));
    } catch (e) {
      setError(e.message || "Gagal membuat PDF.");
    } finally {
      setExporting(false);
    }
  };

  const host = data?.host;
  const ec2 = data?.ec2 || { detected: false };

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 pb-10 text-slate-900">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          {updatedAt
            ? `Diperbarui ${updatedAt.toLocaleTimeString("id-ID", { hour12: false })}`
            : "Memuat ringkasan…"}
          {host?.hostname ? ` • ${host.hostname}` : ""}
          {auto && !error ? ` • refresh tiap ${REFRESH_MS / 1000}s` : ""}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAuto((v) => !v)}
            className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${
              auto
                ? "bg-gray-900 text-white hover:bg-gray-800"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {auto ? "Auto: ON" : "Auto: OFF"}
          </button>
          <button
            type="button"
            onClick={load}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={Boolean(exporting) || !data}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {exporting === "png" ? "PNG…" : "PNG"}
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={Boolean(exporting) || !data}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {exporting === "pdf" ? "PDF…" : "PDF"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={Boolean(exporting) || !data}
            className="cursor-pointer rounded-lg bg-gray-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {exporting === "xlsx" ? "Menyiapkan…" : "Excel"}
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-700">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      )}

      {data && (
        <div ref={ringkasanRef} className="space-y-5 bg-white">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="CPU"
              value={`${data.cpu.usage.toFixed(1)}%`}
              percent={data.cpu.usage}
              sub={`${host.cores} core • load ${host.loadavg.map((n) => n.toFixed(2)).join(" / ")}`}
            />
            <MetricCard
              label="RAM"
              value={`${data.memory.usedPercent.toFixed(1)}%`}
              percent={data.memory.usedPercent}
              sub={`${fmtBytes(data.memory.used)} / ${fmtBytes(data.memory.total)}`}
            />
            <MetricCard
              label="Disk"
              value={`${data.disk.usedPercent.toFixed(1)}%`}
              percent={data.disk.usedPercent}
              sub={`${fmtBytes(data.disk.free)} bebas`}
            />
            <MetricCard
              label="Port listen"
              value={String(data.ports.length)}
              sub={`${data.processes.length} proses teratas`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">Server & Layanan</h2>
                {ec2.detected && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] text-slate-600">
                    {ec2.instanceType}
                  </span>
                )}
              </div>
              <div className="mt-3">
                <InfoRow label="Hostname" value={host.hostname || "-"} />
                <InfoRow label="Alamat" value={ec2.publicIp || status?.host || "-"} />
                <InfoRow label="Sistem" value={host.kernel || "-"} />
                <InfoRow label="Uptime" value={host.uptimePretty || "-"} />
                <InfoRow label="Boot terakhir" value={host.bootedAt || "-"} />
                {ec2.detected && (
                  <>
                    <InfoRow label="Instance EC2" value={ec2.instanceId || "-"} />
                    <InfoRow
                      label="Region"
                      value={
                        [ec2.region, ec2.availabilityZone].filter(Boolean).join(" · ") || "-"
                      }
                    />
                  </>
                )}
              </div>
              <div className="mt-3 grid gap-2">
                <ServiceBadge name="PocketBase" active={host.services.pocketbase} />
                <ServiceBadge name="nginx" active={host.services.nginx} />
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="text-sm font-semibold text-slate-900">Ringkasan log</h2>
              <div className="mt-3">
                <InfoRow
                  label="Total log PocketBase (24 jam)"
                  value={pbSummary ? fmtNum(pbSummary.total) : "-"}
                />
                <InfoRow
                  label="Error PocketBase (24 jam)"
                  value={pbSummary ? fmtNum(pbSummary.errorCount) : "-"}
                />
                <InfoRow
                  label="Warning PocketBase (24 jam)"
                  value={pbSummary ? fmtNum(pbSummary.warning) : "-"}
                />
                <InfoRow
                  label="Journal EC2"
                  value={
                    journal
                      ? `${fmtNum(journal.entries.length)} entri • ${fmtNum(journal.counts.error)} error`
                      : "-"
                  }
                />
                <InfoRow
                  label="Nginx access"
                  value={
                    access
                      ? `${fmtNum(access.counts.total)} req • ${fmtNum(access.counts.failed)} gagal`
                      : "-"
                  }
                />
                <InfoRow
                  label="Nginx error"
                  value={nginxErr ? `${fmtNum(nginxErr.rows.length)} entri` : "-"}
                />
              </div>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">Port terbuka</h2>
                <span className="text-[11px] text-slate-400">
                  {data.ports.length} port
                </span>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[380px] table-fixed text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="w-16 px-2 py-2 font-semibold">Port</th>
                      <th className="w-24 px-2 py-2 font-semibold">Proses</th>
                      <th className="px-2 py-2 font-semibold">Bind</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ports.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-2 py-6 text-center text-slate-400">
                          Tidak ada port.
                        </td>
                      </tr>
                    )}
                    {data.ports.map((p) => (
                      <tr
                        key={`${p.port}-${p.pid}`}
                        className="border-b border-slate-50 last:border-0"
                      >
                        <td className="px-2 py-1.5 font-mono font-semibold tabular-nums text-slate-800">
                          {p.port}
                        </td>
                        <td className="truncate px-2 py-1.5 text-slate-600">
                          {p.processName}
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex flex-wrap gap-1">
                            {p.bindings.map((b) => (
                              <span
                                key={b}
                                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-600"
                              >
                                {b || "*"}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="text-sm font-semibold text-slate-900">Proses teratas</h2>
              <div className="mt-3 space-y-1.5">
                {data.processes.map((p) => (
                  <div
                    key={p.pid}
                    className="flex items-center justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-slate-800">
                        {p.name}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        PID {p.pid} • {p.etime}
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] font-semibold tabular-nums text-slate-600">
                      {fmtBytes(p.rss)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Isi file Excel
            </h2>
            <p className="mt-1 text-[11px] text-slate-500">
              Enam sheet, setiap bagian data punya sheet sendiri.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { name: "Ringkasan", desc: "27 keterangan" },
                { name: "Port", desc: `${data.ports.length} port listen` },
                { name: "Proses", desc: `${data.processes.length} proses` },
                { name: "Journal PocketBase", desc: `${fmtNum(journal?.entries?.length)} entri` },
                { name: "Nginx Access", desc: `${fmtNum(access?.counts?.total)} request` },
                { name: "Nginx Error", desc: `${fmtNum(nginxErr?.rows?.length)} error` },
              ].map((s) => (
                <div
                  key={s.name}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                >
                  <p className="text-[12.5px] font-medium text-slate-800">
                    {s.name}
                  </p>
                  <p className="text-[10.5px] text-slate-400">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">
            Ringkasan diambil dari server EC2 ({status?.host || "-"}) lewat
            monitor agent dan dari log PocketBase. File Excel berisi 6 sheet
            sesuai bagian di atas.
          </p>
        </div>
      )}
    </div>
  );
}
