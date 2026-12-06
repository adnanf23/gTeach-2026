"use client";

import { useState, useCallback } from "react";
import { getEc2Resources, getEc2Status } from "@/actions/ict-ec2-logs.action";
import { useVisibleInterval } from "@/lib/use-visible-interval";

const REFRESH_MS = 10000;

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

const clamp = (v) => Math.max(0, Math.min(100, Number(v) || 0));

function toneOf(pct) {
  if (pct >= 85)
    return {
      hex: "#e11d48",
      bar: "bg-rose-500",
      soft: "bg-rose-50 text-rose-700 ring-rose-200",
      label: "Kritis",
    };
  if (pct >= 65)
    return {
      hex: "#f59e0b",
      bar: "bg-amber-400",
      soft: "bg-amber-50 text-amber-700 ring-amber-200",
      label: "Waspada",
    };
  return {
    hex: "#10b981",
    bar: "bg-emerald-500",
    soft: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    label: "Normal",
  };
}

/* ---------- Building blocks ---------- */

function Card({ title, aside, children, className = "" }) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}
    >
      {(title || aside) && (
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {aside && <span className="text-xs text-slate-400">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

function Ring({ percent, size = 88, stroke = 8 }) {
  const pct = clamp(percent);
  const tone = toneOf(pct);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone.hex}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums text-slate-900">
        {pct.toFixed(0)}
        <span className="text-[11px] font-medium text-slate-400">%</span>
      </span>
    </div>
  );
}

function Metric({ label, title, detail, percent }) {
  const tone = toneOf(clamp(percent));
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Ring percent={percent} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">{label}</p>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tone.soft}`}
            >
              {tone.label}
            </span>
          </div>
          <p className="mt-1 truncate text-sm text-slate-600" title={title}>
            {title}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-400">{detail}</p>
        </div>
      </div>
    </Card>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 py-2.5 last:border-0">
      <dt className="shrink-0 text-xs text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[13px] font-medium text-slate-800">
        {value}
      </dd>
    </div>
  );
}

function ServiceBadge({ name, active }) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ring-1 ring-inset ${
        active
          ? "bg-emerald-50/60 ring-emerald-100"
          : "bg-rose-50/70 ring-rose-100"
      }`}
    >
      <span className="text-[13px] font-medium text-slate-800">{name}</span>
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
          active ? "text-emerald-700" : "text-rose-700"
        }`}
      >
        <span className="relative flex h-2 w-2">
          {active && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              active ? "bg-emerald-500" : "bg-rose-500"
            }`}
          />
        </span>
        {active ? "Aktif" : "Mati"}
      </span>
    </div>
  );
}

function UnitStateBadge({ active }) {
  const ok = active === "active";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
        ok
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : active === "failed"
            ? "bg-rose-50 text-rose-700 ring-rose-200"
            : "bg-slate-100 text-slate-600 ring-slate-200"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          ok ? "bg-emerald-500" : active === "failed" ? "bg-rose-500" : "bg-slate-400"
        }`}
      />
      {active}
    </span>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-36 animate-pulse rounded-2xl bg-slate-100"
          />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
    </div>
  );
}

/* ---------- Page ---------- */

export default function SumberDayaPage() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [auto, setAuto] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [showSystemUnits, setShowSystemUnits] = useState(false);

  const load = useCallback(async () => {
    try {
      const [res, st] = await Promise.all([getEc2Resources(), getEc2Status()]);
      setStatus(st);
      if (res.error) {
        setError(res.error);
      } else {
        setData(res);
        setError("");
        setUpdatedAt(new Date());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useVisibleInterval(load, REFRESH_MS, auto);

  const services = data?.host?.services || {};
  const allUp = data ? Object.values(services).every(Boolean) : false;
  const maxRss = data?.processes?.length
    ? Math.max(...data.processes.map((p) => p.rss || 0), 1)
    : 1;

  const ec2 = data?.ec2 || { detected: false };
  const allUnits = data?.units || [];
  const runningUnits = allUnits.filter((u) => u.active === "active");
  const inactiveUnits = allUnits.filter((u) => u.active !== "active");
  const failedUnits = allUnits.filter((u) => u.active === "failed");
  // Default: hanya service yang berjalan + yang gagal. Service OS yang
  // memang tidak dipakai (inactive/not-found) disembunyikan agar tidak
  // membanjiri tabel.
  const visibleUnits = showSystemUnits ? allUnits : [...runningUnits, ...failedUnits];
  const nginxServers = data?.nginxServers || [];

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 pb-12 text-slate-900">
      {/* Toolbar */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {updatedAt
              ? `Diperbarui ${updatedAt.toLocaleTimeString("id-ID", { hour12: false })}`
              : "Memuat data server…"}
            {auto && !error ? ` · refresh tiap ${REFRESH_MS / 1000} detik` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAuto((v) => !v)}
            aria-pressed={auto}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              auto
                ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${auto ? "bg-emerald-400" : "bg-slate-300"}`}
            />
            {auto ? "Auto-refresh aktif" : "Auto-refresh mati"}
          </button>
          <button
            type="button"
            onClick={load}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Muat ulang
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700"
        >
          <p className="font-semibold">Data server tidak bisa dimuat</p>
          <p className="mt-0.5 text-xs">{error}</p>
        </div>
      )}

      {loading && !data && <Skeleton />}

      {data && (
        <>
          {/* Ringkasan server */}
          <div className="flex flex-col gap-4 rounded-2xl bg-slate-900 p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    error
                      ? "bg-rose-400"
                      : allUp
                        ? "bg-emerald-400"
                        : "bg-amber-400"
                  }`}
                />
                <p className="text-sm font-medium text-slate-300">
                  {error
                    ? "Data terakhir (koneksi bermasalah)"
                    : allUp
                      ? "Semua layanan berjalan"
                      : "Ada layanan yang mati"}
                </p>
              </div>
              <p className="mt-2 truncate text-2xl font-semibold tracking-tight">
                {data.host.hostname || "-"}
              </p>
              <p className="mt-1 truncate font-mono text-xs text-slate-400">
                {status?.host || "-"}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:text-right">
              <div>
                <dt className="text-xs text-slate-400">Uptime</dt>
                <dd className="mt-0.5 font-medium">
                  {data.host.uptimePretty || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Load average</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {data.host.loadavg.map((n) => n.toFixed(2)).join(" / ")}
                </dd>
              </div>
            </dl>
          </div>

          {/* Metrik utama */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Metric
              label="CPU"
              percent={data.cpu.usage}
              title={`${data.host.cores} core`}
              detail={data.host.cpuModel || "-"}
            />
            <Metric
              label="Memori (RAM)"
              percent={data.memory.usedPercent}
              title={`${fmtBytes(data.memory.used)} dari ${fmtBytes(data.memory.total)}`}
              detail={`Tersedia ${fmtBytes(data.memory.available)}`}
            />
            <div className="md:col-span-2 xl:col-span-1">
              <Metric
                label="Penyimpanan"
                percent={data.disk.usedPercent}
                title={`${fmtBytes(data.disk.used)} dari ${fmtBytes(data.disk.total)}`}
                detail={`Bebas ${fmtBytes(data.disk.free)}`}
              />
            </div>
          </div>

          {/* Detail core */}
          {data.cpu.perCore.length > 0 && (
            <Card
              title="Pemakaian per core"
              aside={`${data.cpu.perCore.length} core`}
            >
              <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.cpu.perCore.map((pct, i) => {
                  const v = clamp(pct);
                  const tone = toneOf(v);
                  return (
                    <div key={i} className="flex items-center gap-3">
                      <span className="w-12 shrink-0 text-xs text-slate-500">
                        Core {i}
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${tone.bar}`}
                          style={{ width: `${v}%` }}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-slate-600">
                        {v.toFixed(0)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Server & proses */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title="Server & layanan"
              aside={ec2.detected ? `EC2 ${ec2.instanceType || ""}`.trim() : null}
            >
              <dl>
                <InfoRow label="Hostname" value={data.host.hostname || "-"} />
                <InfoRow
                  label="Alamat"
                  value={
                    ec2.publicIp || status?.host || "-"
                  }
                />
                <InfoRow label="Sistem" value={data.host.kernel || "-"} />
                <InfoRow label="Uptime" value={data.host.uptimePretty || "-"} />
                <InfoRow
                  label="Boot terakhir"
                  value={data.host.bootedAt || "-"}
                />
                {ec2.detected && (
                  <>
                    <InfoRow
                      label="Instance"
                      value={ec2.instanceId || "-"}
                    />
                    <InfoRow
                      label="Tipe"
                      value={ec2.instanceType || "-"}
                    />
                    <InfoRow
                      label="IP privat"
                      value={ec2.privateIp || "-"}
                    />
                    <InfoRow
                      label="Region"
                      value={
                        [ec2.region, ec2.availabilityZone]
                          .filter(Boolean)
                          .join(" · ") || "-"
                      }
                    />
                  </>
                )}
              </dl>
              {!ec2.detected && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-200">
                  Agent berjalan di luar EC2 ({status?.host || "lokal"}), jadi
                  metrik ini milik mesin tempat agent dijalankan — bukan server
                  produksi.
                </p>
              )}
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <ServiceBadge
                  name="PocketBase"
                  active={!!services.pocketbase}
                />
                <ServiceBadge name="nginx" active={!!services.nginx} />
              </div>
            </Card>

            <Card title="Proses teratas" aside="berdasarkan memori">
              {data.processes.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  Belum ada data proses.
                </p>
              ) : (
                <ul className="space-y-3">
                  {data.processes.map((p) => (
                    <li key={p.pid}>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="min-w-0 truncate text-[13px] font-medium text-slate-800">
                          {p.name}
                        </p>
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-700">
                          {fmtBytes(p.rss)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-slate-700 transition-[width] duration-500 motion-reduce:transition-none"
                          style={{ width: `${((p.rss || 0) / maxRss) * 100}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        PID {p.pid} · berjalan {p.etime}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Daftar service systemd */}
          <Card
            title="Daftar service"
            aside={`${runningUnits.length} berjalan · ${failedUnits.length} gagal`}
          >
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSystemUnits((v) => !v)}
                aria-pressed={showSystemUnits}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  showSystemUnits
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {showSystemUnits ? "Sembunyikan service nonaktif" : `Tampilkan ${inactiveUnits.length} service nonaktif`}
              </button>
              {failedUnits.length > 0 && (
                <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                  {failedUnits.length} gagal: {failedUnits.map((u) => u.name).join(", ")}
                </span>
              )}
            </div>

            {visibleUnits.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Tidak ada data service. Pastikan `systemctl` bisa diakses oleh
                monitor agent di server.
              </p>
            ) : (
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs text-slate-500">
                      <th className="px-2 py-2 font-medium">Service</th>
                      <th className="w-28 px-2 py-2 font-medium">Status</th>
                      <th className="w-24 px-2 py-2 font-medium">Sub</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleUnits.map((u) => (
                      <tr
                        key={u.name}
                        className="border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50/70"
                      >
                        <td className="px-2 py-2.5">
                          <p className="font-mono text-[12.5px] font-medium text-slate-800">
                            {u.name}
                          </p>
                          {u.description && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-400">
                              {u.description}
                            </p>
                          )}
                        </td>
                        <td className="px-2 py-2.5">
                          <UnitStateBadge active={u.active} />
                        </td>
                        <td className="px-2 py-2.5 text-xs text-slate-500">
                          {u.sub}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* URL reverse proxy nginx */}
          <Card
            title="URL nginx reverse proxy"
            aside={`${nginxServers.length} server block`}
          >
            {nginxServers.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Konfigurasi nginx tidak terbaca. `nginx -T` butuh akses sudo tanpa
                password.
              </p>
            ) : (
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs text-slate-500">
                      <th className="px-2 py-2 font-medium">Domain</th>
                      <th className="w-28 px-2 py-2 font-medium">Listen</th>
                      <th className="px-2 py-2 font-medium">Tujuan</th>
                      <th className="w-20 px-2 py-2 font-medium">SSL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nginxServers.map((s, i) => (
                      <tr
                        key={`${s.file}-${s.serverName}-${i}`}
                        className="border-b border-slate-50 align-top transition-colors last:border-0 hover:bg-slate-50/70"
                      >
                        <td className="px-2 py-2.5">
                          <p className="font-mono text-[12.5px] font-medium text-slate-900">
                            {s.serverName || "(default_server)"}
                          </p>
                          {s.aliases.length > 0 && (
                            <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                              {s.aliases.join(" ")}
                            </p>
                          )}
                          <p className="mt-1 truncate font-mono text-[10.5px] text-slate-300" title={s.file}>
                            {s.file}
                          </p>
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {(s.listen.length ? s.listen : ["–"]).map((p) => (
                              <span
                                key={p}
                                className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-600"
                              >
                                :{p}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-2 py-2.5">
                          {s.proxyPass.length ? (
                            <div className="flex flex-col gap-1">
                              {s.proxyPass.map((p) => (
                                <span
                                  key={p}
                                  className="break-all font-mono text-[11.5px] text-slate-700"
                                >
                                  {p}
                                </span>
                              ))}
                            </div>
                          ) : s.returns.length ? (
                            <div className="flex flex-col gap-1">
                              {s.returns.map((r) => (
                                <span
                                  key={r}
                                  className="break-all font-mono text-[11.5px] text-amber-700"
                                >
                                  return {r}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="break-all font-mono text-[11.5px] text-slate-500">
                              {s.root || "static / –"}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                              s.ssl
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : "bg-slate-100 text-slate-600 ring-slate-200"
                            }`}
                          >
                            {s.ssl ? "HTTPS" : "HTTP"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Port */}
          <Card title="Port terbuka" aside={`${data.ports.length} port listen`}>
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500">
                    <th className="w-24 px-2 py-2 font-medium">Port</th>
                    <th className="w-40 px-2 py-2 font-medium">Proses</th>
                    <th className="px-2 py-2 font-medium">Bind</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ports.length === 0 && (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-2 py-8 text-center text-slate-400"
                      >
                        Tidak ada port yang listen.
                      </td>
                    </tr>
                  )}
                  {data.ports.map((p) => (
                    <tr
                      key={`${p.port}-${p.pid}`}
                      className="border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50/70"
                    >
                      <td className="px-2 py-2.5 font-mono font-semibold tabular-nums text-slate-900">
                        {p.port}
                      </td>
                      <td className="truncate px-2 py-2.5 text-slate-600">
                        {p.processName}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {p.bindings.map((b) => (
                            <span
                              key={b}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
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
          </Card>

          <p className="text-xs leading-relaxed text-slate-400">
            Semua metrik diambil langsung dari server EC2 ({status?.host || "-"}
            ) lewat monitor agent, bukan dari perangkat tempat kamu membuka
            halaman ini.
          </p>
        </>
      )}
    </div>
  );
}
