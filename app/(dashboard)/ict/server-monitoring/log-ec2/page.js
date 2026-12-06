"use client";

import { useState, useCallback, useRef } from "react";
import {
  getEc2Status,
  getEc2LogBundle,
  getEc2Health,
} from "@/actions/ict-ec2-logs.action";
import { useVisibleInterval } from "@/lib/use-visible-interval";

const TABS = [
  { key: "pocketbase", label: "PocketBase" },
  { key: "access", label: "Nginx Access" },
  { key: "error", label: "Nginx Error" },
];

const REFRESH_MS = 5000;

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900";

function fmtNum(n) {
  return Number(n || 0).toLocaleString("id-ID");
}

function fmtBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n.toFixed(n >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function statusTone(status) {
  if (status >= 500) return "bg-rose-50 text-rose-700";
  if (status >= 400) return "bg-amber-50 text-amber-700";
  if (status >= 300) return "bg-sky-50 text-sky-700";
  return "bg-emerald-50 text-emerald-700";
}

function usageTone(pct) {
  if (pct >= 85) return { bar: "bg-rose-500", text: "text-rose-600" };
  if (pct >= 65) return { bar: "bg-amber-400", text: "text-amber-600" };
  return { bar: "bg-emerald-500", text: "text-slate-900" };
}

const fmtJournalTime = (t) =>
  String(t)
    .replace("T", " ")
    .replace(/[+-]\d{4}$/, "");

/* ---------- Small pieces ---------- */

function LevelPill({ level }) {
  const map = {
    error: {
      cls: "bg-rose-50 text-rose-700 ring-rose-200",
      dot: "bg-rose-500",
      label: "Error",
    },
    warning: {
      cls: "bg-amber-50 text-amber-700 ring-amber-200",
      dot: "bg-amber-400",
      label: "Warning",
    },
    info: {
      cls: "bg-slate-100 text-slate-600 ring-slate-200",
      dot: "bg-slate-400",
      label: "Info",
    },
  };
  const m = map[level] || map.info;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${m.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
}

function StatusChip({ status }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${statusTone(status)}`}
    >
      {status}
    </span>
  );
}

function MethodChip({ method }) {
  const tone =
    {
      GET: "text-sky-700 bg-sky-50",
      POST: "text-emerald-700 bg-emerald-50",
      PUT: "text-amber-700 bg-amber-50",
      PATCH: "text-amber-700 bg-amber-50",
      DELETE: "text-rose-700 bg-rose-50",
    }[method] || "text-slate-600 bg-slate-100";
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${tone}`}
    >
      {method}
    </span>
  );
}

function ServiceCard({ label, unit, active }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <div className="mt-2 flex items-center gap-2.5">
        <span className="relative flex h-2.5 w-2.5">
          {active && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
          )}
          <span
            className={`relative inline-flex h-2.5 w-2.5 rounded-full ${active ? "bg-emerald-500" : "bg-rose-500"}`}
          />
        </span>
        <p
          className={`text-2xl font-semibold tracking-tight ${active ? "text-emerald-600" : "text-rose-600"}`}
        >
          {active ? "Aktif" : "Mati"}
        </p>
      </div>
      <p className="mt-1.5 truncate font-mono text-[11px] text-slate-400">
        {unit}
      </p>
    </div>
  );
}

function UsageCard({ label, percent, sub }) {
  const pct = Math.max(0, Math.min(100, percent || 0));
  const tone = usageTone(pct);
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${tone.text}`}
      >
        {pct.toFixed(0)}
        <span className="ml-0.5 text-sm font-medium text-slate-400">%</span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${tone.bar}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 truncate text-[11px] text-slate-400">{sub}</p>
    </div>
  );
}

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-xs text-slate-600 ${focusRing}`}
    >
      <span
        className={`relative h-5 w-9 rounded-full transition-colors motion-reduce:transition-none ${
          checked ? "bg-slate-900" : "bg-slate-200"
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${
            checked ? "translate-x-4" : ""
          }`}
        />
      </span>
      {label}
    </button>
  );
}

function Th({ children, className = "" }) {
  return <th className={`px-3 py-2.5 font-medium ${className}`}>{children}</th>;
}

function SkeletonRows({ cols }) {
  return [0, 1, 2, 3, 4].map((i) => (
    <tr key={i} className="border-b border-slate-50">
      <td colSpan={cols} className="px-4 py-3">
        <div className="h-4 animate-pulse rounded bg-slate-100" />
      </td>
    </tr>
  ));
}

function EmptyRow({ cols, text }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-14 text-center text-slate-400">
        {text}
      </td>
    </tr>
  );
}

function MobileList({ loading, ready, empty, emptyText, children }) {
  return (
    <ul className="divide-y divide-slate-100 md:hidden">
      {loading &&
        !ready &&
        [0, 1, 2, 3].map((i) => (
          <li key={i} className="p-4">
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-slate-100" />
          </li>
        ))}
      {ready && empty && (
        <li className="px-4 py-12 text-center text-sm text-slate-400">
          {emptyText}
        </li>
      )}
      {children}
    </ul>
  );
}

const headRow =
  "border-b border-slate-100 bg-slate-50/60 text-xs text-slate-500";
const bodyRow =
  "border-b border-slate-50 align-top transition-colors hover:bg-slate-50/70";

/* ---------- Page ---------- */

export default function LogEc2Page() {
  const [status, setStatus] = useState(null);
  const [health, setHealth] = useState(null);
  const [tab, setTab] = useState("pocketbase");

  const [journal, setJournal] = useState(null);
  const [access, setAccess] = useState(null);
  const [nginxErr, setNginxErr] = useState(null);
  const [onlyProblems, setOnlyProblems] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reqId = useRef(0);

  const loadAll = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError("");
    try {
      // Satu permintaan untuk journal + access + error (satu round-trip),
      // plus health yang diambil dari jalur ringan yang sama.
      const [st, h, bundle] = await Promise.all([
        getEc2Status(),
        getEc2Health(),
        getEc2LogBundle({ journalLines: 300, nginxLines: 200 }),
      ]);
      if (id !== reqId.current) return;

      setStatus(st);
      setHealth(h.error ? null : h);
      setJournal(bundle.error ? null : bundle.journal);
      setAccess(bundle.error ? null : bundle.access);
      setNginxErr(bundle.error ? null : bundle.nginxError);

      const firstError = bundle.error || h.error;
      if (firstError) setError(firstError);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useVisibleInterval(loadAll, REFRESH_MS);

  const journalRows = (journal?.entries || []).filter(
    (e) => !onlyProblems || e.level !== "info",
  );
  const accessRows = (access?.rows || []).filter(
    (r) => !onlyProblems || r.status >= 400,
  );
  const errorRows = nginxErr?.rows || [];

  const counts = {
    pocketbase: journal ? journalRows.length : null,
    access: access ? accessRows.length : null,
    error: nginxErr ? errorRows.length : null,
  };

  const footerText =
    tab === "pocketbase"
      ? journal && `${fmtNum(journalRows.length)} baris journal`
      : tab === "access"
        ? access && `${fmtNum(accessRows.length)} request`
        : `${fmtNum(errorRows.length)} error`;

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 pb-12 text-slate-900">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mt-0.5 text-xs text-slate-500">
            Journal PocketBase dan log nginx · refresh tiap {REFRESH_MS / 1000}{" "}
            detik
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700"
        >
          <p className="font-semibold">Sebagian data tidak bisa dimuat</p>
          <p className="mt-0.5 text-xs">{error}</p>
        </div>
      )}

      {/* Kesehatan server */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {health ? (
          <>
            <ServiceCard
              label="PocketBase"
              unit="pocketbase.service"
              active={!!health.services.pocketbase}
            />
            <ServiceCard
              label="nginx"
              unit="nginx.service"
              active={!!health.services.nginx}
            />
            <UsageCard
              label="RAM server"
              percent={health.memory.usedPercent}
              sub={`${fmtBytes(health.memory.used)} / ${fmtBytes(health.memory.total)}`}
            />
            <UsageCard
              label="Disk server"
              percent={health.disk.usedPercent}
              sub={`${fmtBytes(health.disk.free)} bebas`}
            />
          </>
        ) : (
          [0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-[104px] animate-pulse rounded-2xl bg-slate-100"
            />
          ))
        )}
      </div>

      {health && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:grid-cols-4">
          <div className="col-span-2 min-w-0 lg:col-span-1">
            <dt className="text-xs text-slate-400">Host</dt>
            <dd className="mt-0.5 truncate font-mono text-[13px] text-slate-800">
              {status?.host || "-"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Uptime</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {health.uptime || "-"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">
              Load ({health.cores} core)
            </dt>
            <dd className="mt-0.5 font-medium tabular-nums text-slate-800">
              {health.loadavg.map((n) => n.toFixed(2)).join(" / ")}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Request nginx</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-slate-800">
              {access ? `${fmtNum(access.counts.total)} baris terakhir` : "-"}
            </dd>
          </div>
        </dl>
      )}

      {/* Log */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Sumber log"
            className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0"
          >
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.key)}
                  className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition ${focusRing} ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  }`}
                >
                  {t.label}
                  {counts[t.key] !== null && (
                    <span
                      className={`rounded-full px-1.5 text-[10.5px] tabular-nums ${
                        active
                          ? "bg-white/15 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {fmtNum(counts[t.key])}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <Switch
              checked={onlyProblems}
              onChange={setOnlyProblems}
              label="Hanya masalah"
            />
            <button
              type="button"
              onClick={loadAll}
              className={`cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 ${focusRing}`}
            >
              Muat ulang
            </button>
          </div>
        </div>

        {/* ===== PocketBase ===== */}
        {tab === "pocketbase" && (
          <>
            <MobileList
              loading={loading}
              ready={!!journal}
              empty={journalRows.length === 0}
              emptyText="Tidak ada log."
            >
              {journalRows.map((e, i) => (
                <li key={`${e.time}-${i}`} className="space-y-1.5 px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <LevelPill level={e.level} />
                    <span className="font-mono text-[11px] text-slate-400">
                      {fmtJournalTime(e.time)}
                    </span>
                  </div>
                  <p className="break-words font-mono text-[11.5px] leading-relaxed text-slate-700">
                    {e.message}
                  </p>
                </li>
              ))}
            </MobileList>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] table-fixed text-left text-[13px]">
                <thead>
                  <tr className={headRow}>
                    <Th className="w-28 pl-4">Level</Th>
                    <Th className="w-44">Waktu</Th>
                    <Th>Pesan</Th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !journal && <SkeletonRows cols={3} />}
                  {journal && journalRows.length === 0 && (
                    <EmptyRow cols={3} text="Tidak ada log." />
                  )}
                  {journalRows.map((e, i) => (
                    <tr key={`${e.time}-${i}`} className={bodyRow}>
                      <td className="py-2.5 pl-4 pr-3">
                        <LevelPill level={e.level} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-500">
                        {fmtJournalTime(e.time)}
                      </td>
                      <td className="break-words px-3 py-2.5 font-mono text-xs leading-relaxed text-slate-700">
                        {e.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ===== Nginx access ===== */}
        {tab === "access" && (
          <>
            <MobileList
              loading={loading}
              ready={!!access}
              empty={accessRows.length === 0}
              emptyText="Tidak ada request."
            >
              {accessRows.map((r, i) => (
                <li key={`${r.time}-${i}`} className="space-y-2 px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <MethodChip method={r.method} />
                    <StatusChip status={r.status} />
                    <span className="ml-auto text-[11px] tabular-nums text-slate-400">
                      {fmtBytes(r.bytes)}
                    </span>
                  </div>
                  <p className="break-all font-mono text-xs text-slate-800">
                    {r.path}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {r.ip} · {r.time}
                  </p>
                </li>
              ))}
            </MobileList>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[800px] table-fixed text-left text-[13px]">
                <thead>
                  <tr className={headRow}>
                    <Th className="w-44 pl-4">Waktu</Th>
                    <Th className="w-36">IP</Th>
                    <Th className="w-24">Method</Th>
                    <Th>Path</Th>
                    <Th className="w-20 text-center">Status</Th>
                    <Th className="w-24 pr-4 text-right">Ukuran</Th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !access && <SkeletonRows cols={6} />}
                  {access && accessRows.length === 0 && (
                    <EmptyRow cols={6} text="Tidak ada request." />
                  )}
                  {accessRows.map((r, i) => (
                    <tr key={`${r.time}-${i}`} className={bodyRow}>
                      <td className="whitespace-nowrap py-2.5 pl-4 pr-3 font-mono text-[11px] text-slate-500">
                        {r.time}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-slate-600">
                        {r.ip}
                      </td>
                      <td className="px-3 py-2.5">
                        <MethodChip method={r.method} />
                      </td>
                      <td className="px-3 py-2.5">
                        <p
                          className="truncate font-mono text-xs text-slate-800"
                          title={r.path}
                        >
                          {r.path}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <StatusChip status={r.status} />
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-3 pr-4 text-right text-xs tabular-nums text-slate-500">
                        {fmtBytes(r.bytes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ===== Nginx error ===== */}
        {tab === "error" && (
          <>
            <MobileList
              loading={loading}
              ready={!!nginxErr}
              empty={errorRows.length === 0}
              emptyText="Tidak ada error nginx."
            >
              {errorRows.map((r, i) => (
                <li key={`${r.time}-${i}`} className="space-y-1.5 px-4 py-3.5">
                  <p className="font-mono text-[11px] text-slate-400">
                    {r.time}
                    {r.client ? ` · ${r.client}` : ""}
                  </p>
                  <p className="break-words font-mono text-[11.5px] leading-relaxed text-slate-700">
                    {r.message}
                  </p>
                  {r.request && (
                    <p className="break-all font-mono text-[11px] text-slate-400">
                      {r.request.length > 90
                        ? `${r.request.slice(0, 90)}…`
                        : r.request}
                    </p>
                  )}
                </li>
              ))}
            </MobileList>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[800px] table-fixed text-left text-[13px]">
                <thead>
                  <tr className={headRow}>
                    <Th className="w-44 pl-4">Waktu</Th>
                    <Th className="w-40">Client</Th>
                    <Th>Pesan</Th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !nginxErr && <SkeletonRows cols={3} />}
                  {nginxErr && errorRows.length === 0 && (
                    <EmptyRow cols={3} text="Tidak ada error nginx." />
                  )}
                  {errorRows.map((r, i) => (
                    <tr key={`${r.time}-${i}`} className={bodyRow}>
                      <td className="whitespace-nowrap py-2.5 pl-4 pr-3 font-mono text-[11px] text-slate-500">
                        {r.time}
                      </td>
                      <td className="break-all px-3 py-2.5 font-mono text-xs text-slate-600">
                        {r.client}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="break-words font-mono text-xs leading-relaxed text-slate-700">
                          {r.message}
                        </p>
                        {r.request && (
                          <p
                            className="mt-1 break-all font-mono text-[11px] text-slate-400"
                            title={r.request}
                          >
                            {r.request.length > 90
                              ? `${r.request.slice(0, 90)}…`
                              : r.request}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>{footerText}</span>
          <span>Auto-refresh tiap {REFRESH_MS / 1000} detik</span>
        </div>
      </section>

      <p className="text-xs leading-relaxed text-slate-400">
        Log diambil dari server EC2 ({status?.host || "-"}) lewat monitor agent:
        journal
        <span className="font-mono"> pocketbase.service</span>, nginx access
        log, dan nginx error log. Hanya perintah baca tetap yang dijalankan,
        tidak ada shell bebas.
      </p>
    </div>
  );
}
