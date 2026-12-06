"use client";

import { Fragment, useState, useEffect, useCallback, useRef } from "react";
import { getServerLogsBoard } from "@/actions/ict-server-logs.action";
import { useVisibleInterval } from "@/lib/use-visible-interval";

const PER_PAGE = 25;
const SEARCH_DEBOUNCE_MS = 400;
const REFRESH_MS = 5000;

const LEVEL_META = {
  error: {
    label: "Error",
    badge: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
  warning: {
    label: "Warning",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-400",
  },
  info: {
    label: "Info",
    badge: "bg-sky-50 text-sky-700 ring-sky-200",
    dot: "bg-sky-400",
  },
  debug: {
    label: "Debug",
    badge: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
  },
};

const FILTERS = [
  { value: "all", label: "Semua" },
  { value: "error", label: "Error" },
  { value: "warning", label: "Warning" },
  { value: "info", label: "Info" },
  { value: "debug", label: "Debug" },
];

const METHOD_TONE = {
  GET: "text-sky-700 bg-sky-50",
  POST: "text-emerald-700 bg-emerald-50",
  PUT: "text-amber-700 bg-amber-50",
  PATCH: "text-amber-700 bg-amber-50",
  DELETE: "text-rose-700 bg-rose-50",
};

function levelOf(n) {
  if (n >= 8) return "error";
  if (n >= 4) return "warning";
  if (n <= -4) return "debug";
  return "info";
}

function statusTone(status) {
  if (status >= 500) return "bg-rose-50 text-rose-700";
  if (status >= 400) return "bg-amber-50 text-amber-700";
  if (status >= 300) return "bg-sky-50 text-sky-700";
  return "bg-emerald-50 text-emerald-700";
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("id-ID");
}

function parseDate(created) {
  return new Date(String(created).replace(" ", "T"));
}

function fmtTime(created) {
  const d = parseDate(created);
  if (Number.isNaN(d.getTime())) return created;
  return d.toLocaleString("id-ID", { hour12: false });
}


function fmtExec(ms) {
  if (!ms && ms !== 0) return "–";
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms.toFixed(0)} ms`;
}

function shortUrl(url = "") {
  return String(url).split("?")[0] || "-";
}

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900";

/* ---------- Small pieces ---------- */

function LevelBadge({ level }) {
  const meta = LEVEL_META[levelOf(level)];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function Method({ method }) {
  const tone = METHOD_TONE[method] || "text-slate-600 bg-slate-100";
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${tone}`}
    >
      {method || "-"}
    </span>
  );
}

function Status({ status }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
        status ? statusTone(status) : "bg-slate-100 text-slate-500"
      }`}
    >
      {status || "-"}
    </span>
  );
}

function Detail({ data }) {
  const query =
    data.url && data.url.includes("?")
      ? data.url.split("?").slice(1).join("?")
      : "";
  const rows = [
    ["IP", data.userIP || data.remoteIP || "-"],
    ["Auth", data.auth || "-"],
    ["User agent", data.userAgent || "-"],
  ];
  return (
    <div className="space-y-2">
      {query && (
        <p className="break-all rounded-lg bg-white px-3 py-2 font-mono text-[11px] text-slate-500 ring-1 ring-inset ring-slate-200">
          ?{query}
        </p>
      )}
      <dl className="grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-[auto_1fr]">
        {rows.map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-slate-400">{k}</dt>
            <dd className="min-w-0 break-words text-slate-700">{v}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

function Chevron({ open }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${
        open ? "rotate-90" : ""
      }`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 5l5 5-5 5" />
    </svg>
  );
}

/* ---------- Page ---------- */

export default function LogServerPage() {
  const [logs, setLogs] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [level, setLevel] = useState("all");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("-created");
  const [expanded, setExpanded] = useState(null);

  const [summary, setSummary] = useState(null);

  const reqId = useRef(0);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [search]);

  const fetchLogs = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await getServerLogsBoard({
        page,
        perPage: PER_PAGE,
        level: level === "all" ? undefined : level,
        search: debounced,
        sort,
      });
      if (id !== reqId.current) return;
      if (res.error) {
        setError(res.error);
        setLogs([]);
        setTotalItems(0);
      } else {
        setError("");
        setLogs(res.logs);
        setTotalItems(res.totalItems);
      }
      if (res.summary) setSummary(res.summary);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [page, level, debounced, sort]);

  useVisibleInterval(fetchLogs, REFRESH_MS);

  const totalPages = Math.max(1, Math.ceil(totalItems / PER_PAGE));
  const toggle = (id) => setExpanded((cur) => (cur === id ? null : id));

  const cards = summary
    ? [
        {
          label: "Total log (24 jam)",
          value: summary.total,
          dot: "bg-slate-400",
          tone: "text-slate-900",
        },
        {
          label: "Warning (24 jam)",
          value: summary.warning,
          dot: "bg-amber-400",
          tone: "text-amber-600",
        },
        {
          label: "Error (24 jam)",
          value: summary.errorCount,
          dot: "bg-rose-500",
          tone: "text-rose-600",
        },
      ]
    : [];

  const rangeText =
    totalItems > 0
      ? `${fmtNum((page - 1) * PER_PAGE + 1)}–${fmtNum(Math.min(page * PER_PAGE, totalItems))} dari ${fmtNum(totalItems)} log`
      : "Tidak ada data";

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 pb-12 text-slate-900">
      <header>
        <p className="mt-0.5 text-xs text-slate-500">
          Request HTTP ke backend · refresh tiap {REFRESH_MS / 1000} detik
        </p>
      </header>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary
          ? cards.map((c) => (
              <div
                key={c.label}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                  <p className="truncate text-xs font-medium text-slate-500">
                    {c.label}
                  </p>
                </div>
                <p
                  className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${c.tone}`}
                >
                  {fmtNum(c.value)}
                </p>
              </div>
            ))
          : [0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-[88px] animate-pulse rounded-2xl bg-slate-100"
              />
            ))}
      </div>


      {/* Tabel log */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Filter level"
            className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5 lg:mx-0 lg:overflow-visible lg:px-0 lg:pb-0"
          >
            {FILTERS.map((f) => {
              const active = level === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setLevel(f.value);
                    setPage(1);
                  }}
                  className={`shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition ${focusRing} ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1 lg:w-64 lg:flex-none">
              <svg
                viewBox="0 0 20 20"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="5.5" />
                <path d="M13.5 13.5L17 17" />
              </svg>
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari pesan atau URL"
                aria-label="Cari log"
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setSort((s) => (s === "-created" ? "created" : "-created"));
                setPage(1);
              }}
              className={`shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 ${focusRing}`}
            >
              Urutkan: {sort === "-created" ? "Terbaru" : "Terlama"}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="border-b border-rose-100 bg-rose-50 px-4 py-3 text-xs text-rose-700"
          >
            <span className="font-semibold">Log tidak bisa dimuat.</span>{" "}
            {error}
          </div>
        )}

        {/* Mobile: daftar kartu */}
        <ul className="divide-y divide-slate-100 md:hidden">
          {loading &&
            logs.length === 0 &&
            [0, 1, 2, 3].map((i) => (
              <li key={i} className="p-4">
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-slate-100" />
              </li>
            ))}

          {!loading && logs.length === 0 && !error && (
            <li className="px-4 py-12 text-center text-sm text-slate-400">
              Tidak ada log pada filter ini.
            </li>
          )}

          {logs.map((log) => {
            const data = log.data || {};
            const open = expanded === log.id;
            return (
              <li key={log.id}>
                <button
                  type="button"
                  onClick={() => toggle(log.id)}
                  aria-expanded={open}
                  className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50/70 ${focusRing}`}
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <LevelBadge level={log.level} />
                      <Method method={data.method} />
                      <Status status={data.status} />
                    </div>
                    <p className="truncate font-mono text-xs text-slate-800">
                      {shortUrl(data.url)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {fmtTime(log.created)} · {fmtExec(data.execTime)}
                    </p>
                  </div>
                  <span className="mt-1">
                    <Chevron open={open} />
                  </span>
                </button>
                {open && (
                  <div className="bg-slate-50/70 px-4 pb-4 pt-1">
                    <Detail data={data} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {/* Desktop: tabel */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-500">
                <th className="w-44 px-4 py-2.5 font-medium">Waktu</th>
                <th className="w-28 px-3 py-2.5 font-medium">Level</th>
                <th className="w-20 px-3 py-2.5 font-medium">Method</th>
                <th className="px-3 py-2.5 font-medium">URL</th>
                <th className="w-20 px-3 py-2.5 text-center font-medium">
                  Status
                </th>
                <th className="w-24 px-3 py-2.5 text-right font-medium">
                  Durasi
                </th>
                <th className="w-10 px-3 py-2.5" aria-label="Detail" />
              </tr>
            </thead>
            <tbody>
              {loading &&
                logs.length === 0 &&
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td colSpan={7} className="px-4 py-3">
                      <div className="h-4 animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))}

              {!loading && logs.length === 0 && !error && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-14 text-center text-slate-400"
                  >
                    Tidak ada log pada filter ini.
                  </td>
                </tr>
              )}

              {logs.map((log) => {
                const data = log.data || {};
                const open = expanded === log.id;
                return (
                  <Fragment key={log.id}>
                    <tr
                      onClick={() => toggle(log.id)}
                      className={`cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50/70 ${
                        open ? "bg-slate-50/70" : ""
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-600">
                        {fmtTime(log.created)}
                      </td>
                      <td className="px-3 py-2.5">
                        <LevelBadge level={log.level} />
                      </td>
                      <td className="px-3 py-2.5">
                        <Method method={data.method} />
                      </td>
                      <td className="max-w-[360px] px-3 py-2.5">
                        <p
                          className="truncate font-mono text-xs text-slate-800"
                          title={data.url}
                        >
                          {shortUrl(data.url)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Status status={data.status} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs tabular-nums text-slate-500">
                        {fmtExec(data.execTime)}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-label={open ? "Tutup detail" : "Buka detail"}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle(log.id);
                          }}
                          className={`cursor-pointer rounded p-0.5 ${focusRing}`}
                        >
                          <Chevron open={open} />
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="border-b border-slate-100 bg-slate-50/70">
                        <td colSpan={7} className="px-4 pb-4 pt-1">
                          <Detail data={data} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">{rangeText}</p>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={`cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
            >
              Sebelumnya
            </button>
            <span className="px-2 text-xs tabular-nums text-slate-500">
              {page} / {fmtNum(totalPages)}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className={`cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>

      <p className="text-xs leading-relaxed text-slate-400">
        Log ini berasal dari PocketBase (
        <span className="font-mono">/api/logs</span>): setiap request HTTP yang
        dilayani backend, termasuk durasi eksekusi dan status. Berbeda dari
        System Log yang mencatat aktivitas CRUD pengguna.
      </p>
    </div>
  );
}
