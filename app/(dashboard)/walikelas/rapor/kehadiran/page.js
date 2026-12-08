"use client";

// app/walikelas/kehadiran/page.js
// Kelola ketidakhadiran manual (kehadiran_manual) per siswa di kelas walikelas.
// - Field di UI:  Sakit | Izin | Alpha (Tanpa Keterangan)
// - Field di DB:  sakit | izin | hadir    ← `hadir` dipetakan ke Alpha di UI
// - Hanya baris yang berubah yang disimpan (batch create/update).
// Tampilan: kartu per siswa dengan input angka langsung di dalam kartu.

import {
  getKehadiranBase,
  getKehadiranData,
} from "@/actions/walikelas-kehadiran.action";
import { db } from "@/lib/db";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getCurrentUser } from "@/lib/pocketbase";
import Select from "@/components/atoms/select/component";

const CARD = "rounded-2xl bg-white shadow-[0_2px_14px_rgba(79,70,229,0.07)]";

const FIELDS = [
  { key: "sakit", label: "Sakit", dot: "bg-sky-400" },
  { key: "izin", label: "Izin", dot: "bg-violet-400" },
  { key: "alpha", label: "Alpha", dot: "bg-rose-400" },
];

/* ───── komponen kecil ───── */

const ICONS = {
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4.3-4.3",
  chevron: "M6 9l6 6 6-6",
  calendar:
    "M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2z",
  close: "M6 6l12 12M18 6L6 18",
};

function Icon({ name, className = "h-4 w-4" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

function Spinner({ className = "h-4 w-4" }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-slate-300 border-t-transparent ${className}`}
    />
  );
}

function CenterCard({ tone = "white", title, children }) {
  const tones = {
    white: "bg-white shadow-[0_2px_14px_rgba(79,70,229,0.07)]",
    amber: "bg-amber-50 ring-1 ring-amber-200",
  };
  const titleTone = tone === "amber" ? "text-amber-900" : "text-slate-900";
  const bodyTone = tone === "amber" ? "text-amber-800" : "text-slate-500";
  return (
    <div className="min-h-screen bg-[#f8fafc]">
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className={`rounded-2xl p-6 text-center ${tones[tone]}`}>
          <h1 className={`text-base font-semibold ${titleTone}`}>{title}</h1>
          <p className={`mt-1.5 text-[13px] leading-relaxed ${bodyTone}`}>
            {children}
          </p>
        </div>
      </div>
    </div>
  );
}

function StatChip({ label, value, dot }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-white px-3.5 py-3 shadow-[0_2px_10px_rgba(79,70,229,0.06)]">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0">
        <div className="truncate text-[11px] text-slate-500">{label}</div>
        <div className="text-lg font-semibold leading-tight tabular-nums text-slate-900">
          {value}
        </div>
      </div>
    </div>
  );
}

function Avatar({ name }) {
  const initial = (name || "?").trim().charAt(0).toUpperCase();
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#eef2ff] text-lg font-bold text-[#4f46e5] sm:h-14 sm:w-14 sm:text-xl">
      {initial}
    </div>
  );
}

function NumberField({ label, dot, value, onChange, ariaLabel }) {
  return (
    <label className="flex flex-col items-center gap-1">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        {label}
      </span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => e.target.select()}
        aria-label={ariaLabel}
        className="h-10 w-full rounded-xl border-0 bg-[#eef2ff] text-center text-[15px] font-semibold tabular-nums text-slate-900 ring-1 ring-[#e2e8f0] transition focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4f46e5] sm:w-16 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </label>
  );
}

function StatusBadge({ dirty }) {
  return dirty ? (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Belum disimpan
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Tersimpan
    </span>
  );
}

function Tag({ tone = "gray", children }) {
  const tones = {
    violet: "bg-[#eef2ff] text-[#4f46e5]",
    gray: "bg-slate-100 text-slate-600",
  };
  return (
    <span
      className={`inline-flex max-w-full items-center truncate rounded-md px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function FilterChip({ label, onRemove }) {
  return (
    <span className="inline-flex max-w-[260px] items-center gap-2 rounded-full bg-white py-1.5 pl-3 pr-3.5 text-[12.5px] text-slate-700 shadow-[0_2px_10px_rgba(79,70,229,0.08)]">
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Hapus filter ${label}`}
        className="text-[#4f46e5] transition hover:text-[#3730a3]"
      >
        <Icon name="close" className="h-3 w-3" />
      </button>
      <span className="truncate">{label}</span>
    </span>
  );
}

/* ───── halaman ───── */

export default function KehadiranManualPage() {
  const user = getCurrentUser();
  const userId = user?.id;

  const [loadingBase, setLoadingBase] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ujianList, setUjianList] = useState([]);
  const [ujianId, setUjianId] = useState("");
  const [kelas, setKelas] = useState(null);
  const [siswaList, setSiswaList] = useState([]);
  const [values, setValues] = useState({}); // siswaId -> {sakit, izin, alpha}
  const [saved, setSaved] = useState({}); // snapshot terakhir yang tersimpan
  const [recordIds, setRecordIds] = useState({}); // siswaId -> recordId
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [q, setQ] = useState("");
  const [onlyDirty, setOnlyDirty] = useState(false);
  const [sortBy, setSortBy] = useState("urut");

  /* ───── load daftar periode ───── */
  useEffect(() => {
    if (!userId) {
      setLoadingBase(false);
      return;
    }
    (async () => {
      try {
        const res = await getKehadiranBase({ userId });
        setUjianList(res.ujianList);
        setUjianId(res.defaultUjianId);
        if (res.error) setError(res.error);
      } catch (e) {
        console.error(e);
        setError("Gagal memuat daftar periode.");
      } finally {
        setLoadingBase(false);
      }
    })();
  }, [userId]);

  /* ───── load data per periode ───── */
  const loadData = useCallback(async () => {
    if (!userId || !ujianId) return;
    try {
      setLoading(true);
      setError("");
      setMessage("");
      setSiswaList([]);
      setValues({});
      setSaved({});
      setRecordIds({});

      // Fetch kelas + siswa + kehadiran manual dilakukan di server action.
      const res = await getKehadiranData({ userId, ujianId });

      setKelas(res.kelas);
      setSiswaList(res.siswaList ?? []);
      setValues(res.values ?? {});
      setSaved(res.saved ?? {});
      setRecordIds(res.recordIds ?? {});

      if (res.error) setError(res.error);
    } catch (e) {
      if (e?.status !== 404 && !e?.isAbort) {
        console.error(e);
        setError("Gagal memuat data kelas / kehadiran.");
      }
    } finally {
      setLoading(false);
    }
  }, [userId, ujianId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  /* ───── update value ───── */
  const updateField = (siswaId, field, raw) => {
    const num = Math.max(0, Math.floor(Number(raw) || 0));
    setValues((prev) => ({
      ...prev,
      [siswaId]: { ...prev[siswaId], [field]: num },
    }));
  };

  const isDirty = (siswaId) => {
    const a = values[siswaId];
    const b = saved[siswaId];
    if (!a || !b) return false;
    return a.sakit !== b.sakit || a.izin !== b.izin || a.alpha !== b.alpha;
  };

  const dirtyCount = useMemo(
    () => siswaList.filter((s) => isDirty(s.id)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [siswaList, values, saved],
  );
  const anyDirty = dirtyCount > 0;

  const totals = useMemo(() => {
    const t = { sakit: 0, izin: 0, alpha: 0 };
    for (const s of siswaList) {
      const v = values[s.id];
      if (!v) continue;
      t.sakit += v.sakit || 0;
      t.izin += v.izin || 0;
      t.alpha += v.alpha || 0;
    }
    return t;
  }, [siswaList, values]);

  const filteredSiswa = useMemo(() => {
    const s = q.trim().toLowerCase();
    let data = siswaList;
    if (s) {
      data = data.filter((x) =>
        `${x.nama_siswa} ${x.nis || ""} ${x.nisn || ""}`
          .toLowerCase()
          .includes(s),
      );
    }
    if (onlyDirty) data = data.filter((x) => isDirty(x.id));
    if (sortBy === "absen") {
      const tot = (id) => {
        const v = values[id] || {};
        return (v.sakit || 0) + (v.izin || 0) + (v.alpha || 0);
      };
      data = [...data].sort((a, b) => tot(b.id) - tot(a.id));
    }
    return data;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siswaList, q, onlyDirty, sortBy, values, saved]);

  const hasFilter = q.trim() !== "" || onlyDirty;
  const resetFilter = () => {
    setQ("");
    setOnlyDirty(false);
  };

  /* ───── simpan semua perubahan ───── */
  async function saveAll() {
    if (!kelas || !ujianId || saving) return;
    const tasksWithSiswaId = [];

    for (const s of siswaList) {
      if (!isDirty(s.id)) continue;
      const v = values[s.id];
      const payload = {
        siswa_id: s.id,
        kelas_id: kelas.id,
        ujian_id: ujianId,
        // UI: sakit / izin / alpha
        // DB: sakit / izin / hadir   ← alpha masuk ke `hadir`
        sakit: v.sakit,
        izin: v.izin,
        hadir: v.alpha,
      };

      const rid = recordIds[s.id];
      if (rid) {
        tasksWithSiswaId.push({
          siswaId: s.id,
          promise: db.update("kehadiran_manual", rid, payload, {
            requestKey: null,
          }),
        });
      } else {
        tasksWithSiswaId.push({
          siswaId: s.id,
          promise: db.create("kehadiran_manual", payload, {
            requestKey: null,
          }),
        });
      }
    }

    if (tasksWithSiswaId.length === 0) {
      setMessage("Tidak ada perubahan untuk disimpan.");
      setTimeout(() => setMessage(""), 2500);
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const results = await Promise.all(tasksWithSiswaId.map((t) => t.promise));

      setRecordIds((prev) => {
        const next = { ...prev };
        tasksWithSiswaId.forEach((t, i) => {
          next[t.siswaId] = results[i].id;
        });
        return next;
      });
      setSaved(JSON.parse(JSON.stringify(values)));
      setMessage(`Berhasil menyimpan ${tasksWithSiswaId.length} data siswa.`);
      setTimeout(() => setMessage(""), 3000);
    } catch (e) {
      console.error(e);
      setError(
        "Gagal menyimpan. Periksa koneksi atau aturan akses `kehadiran_manual`.",
      );
    } finally {
      setSaving(false);
    }
  }

  /* ───── reset perubahan ───── */
  function resetAll() {
    setValues(JSON.parse(JSON.stringify(saved)));
    setMessage("Perubahan dibatalkan.");
    setTimeout(() => setMessage(""), 2000);
  }

  /* ───── render: state awal ───── */
  if (loadingBase) {
    return (
      <div className="min-h-screen bg-[#f8fafc]">
        <div className="mx-auto max-w-4xl px-4 py-10">
          <div
            className={`flex items-center justify-center gap-2 py-12 text-[13px] text-slate-400 ${CARD}`}
          >
            <Spinner />
            Memuat periode rapor…
          </div>
        </div>
      </div>
    );
  }

  if (ujianList.length === 0) {
    return (
      <CenterCard tone="amber" title="Belum ada periode rapor">
        Ketidakhadiran disimpan per periode. Minta admin/ICT membuka akses rapor
        untuk AHB atau ASAS terlebih dahulu.
      </CenterCard>
    );
  }

  if (!kelas) {
    return (
      <CenterCard title="Kelas tidak ditemukan">
        Akun Anda belum terdaftar sebagai wali kelas atau pendamping kelas mana
        pun.
      </CenterCard>
    );
  }

  /* ───── render: halaman utama ───── */
  return (
    <div className="min-h-screen ">
      <section
        className={`mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8 ${
          anyDirty ? "pb-28" : "pb-10"
        }`}
      >
        {/* Header */}
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Ketidakhadiran Manual
          </h1>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
            <span className="font-medium text-slate-700">
              {kelas.nama_kelas}
            </span>{" "}
            dengan {siswaList.length} siswa. Isi jumlah hari tiap jenis
            ketidakhadiran, lalu simpan.
          </p>
        </div>

        {/* Search + periode */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_240px]">
          <div className={`relative ${CARD}`}>
            <Icon
              name="search"
              className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#4f46e5]"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama, NIS, atau NISN"
              className="h-12 w-full rounded-2xl border-0 bg-transparent pl-11 pr-3 text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4f46e5]"
            />
          </div>

          <div className={`relative ${CARD}`}>
            <Icon
              name="calendar"
              className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#4f46e5]"
            />
            <Select
              id="periode-kehadiran"
              aria-label="Periode"
              value={ujianId}
              onChange={(e) => setUjianId(e.target.value)}
              disabled={loading || saving}
              className="h-12 w-full appearance-none rounded-2xl border-0 bg-transparent pl-11 pr-9 text-[13.5px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#4f46e5] disabled:opacity-50"
            >
              {ujianList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </Select>
            <Icon
              name="chevron"
              className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            />
          </div>
        </div>

        {/* Ringkasan */}
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3 sm:gap-3">
          {FIELDS.map((f) => (
            <StatChip
              key={f.key}
              label={`Total ${f.label}`}
              value={totals[f.key]}
              dot={f.dot}
            />
          ))}
        </div>

        {/* Catatan mapping */}
        <details className="group rounded-xl bg-[#eef2ff]/70 px-4 py-2.5 text-[12.5px] text-[#3730a3]">
          <summary className="cursor-pointer list-none font-medium marker:hidden">
            Alpha disimpan ke field{" "}
            <code className="rounded bg-white px-1">hadir</code>
            <span className="ml-1 text-[#4f46e5] group-open:hidden">
              (lihat detail)
            </span>
          </summary>
          <p className="mt-2 leading-relaxed">
            Kolom <b>Alpha (tanpa keterangan)</b> disimpan ke field{" "}
            <code className="rounded bg-white px-1">hadir</code> di collection{" "}
            <code className="rounded bg-white px-1">kehadiran_manual</code>.
            Kolom <b>Sakit</b> dan <b>Izin</b> disimpan sesuai nama field-nya.
          </p>
        </details>

        {/* Notifikasi */}
        <div aria-live="polite" className="space-y-2">
          {message && (
            <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-800 ring-1 ring-emerald-100">
              {message}
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-red-50 px-4 py-2.5 text-[13px] text-red-800 ring-1 ring-red-100">
              {error}
            </div>
          )}
        </div>

        {/* Chip filter aktif */}
        {hasFilter && (
          <div className="flex flex-wrap items-center gap-2">
            {onlyDirty && (
              <FilterChip
                label="Belum disimpan"
                onRemove={() => setOnlyDirty(false)}
              />
            )}
            {q.trim() && (
              <FilterChip label={`“${q.trim()}”`} onRemove={() => setQ("")} />
            )}
            <button
              type="button"
              onClick={resetFilter}
              className="px-2 text-[12.5px] font-medium text-slate-500 hover:text-[#4f46e5]"
            >
              Hapus semua
            </button>
          </div>
        )}

        {/* Jumlah + filter cepat + urutkan */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-slate-500">
          <span>
            {loading ? (
              "Memuat…"
            ) : (
              <>
                Ditemukan{" "}
                <b className="font-semibold text-[#4f46e5]">
                  {filteredSiswa.length}
                </b>{" "}
                siswa
                {filteredSiswa.length !== siswaList.length && (
                  <span className="text-slate-400">
                    {" "}
                    dari {siswaList.length}
                  </span>
                )}
              </>
            )}
          </span>
          <div className="flex items-center gap-4">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={onlyDirty}
                onChange={(e) => setOnlyDirty(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#4f46e5] focus:ring-[#4f46e5]"
              />
              Belum disimpan
            </label>
            <label className="flex items-center gap-1.5">
              Urutkan:
              <Select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="cursor-pointer rounded-md border-0 bg-transparent py-0.5 pr-1 text-[12.5px] font-semibold text-[#4f46e5] focus:outline-none"
              >
                <option value="urut">No. urut</option>
                <option value="absen">Paling banyak absen</option>
              </Select>
            </label>
          </div>
        </div>

        {/* Daftar kartu siswa */}
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`flex animate-pulse items-center gap-4 p-5 ${CARD}`}
              >
                <div className="h-14 w-14 rounded-xl bg-slate-100" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-3.5 w-1/3 rounded bg-slate-100" />
                  <div className="h-3 w-1/4 rounded bg-slate-100" />
                </div>
                <div className="hidden h-10 w-56 rounded-xl bg-slate-100 sm:block" />
              </div>
            ))}
          </div>
        ) : filteredSiswa.length === 0 ? (
          <div
            className={`flex flex-col items-center px-6 py-14 text-center ${CARD}`}
          >
            <p className="text-[14px] font-semibold text-slate-800">
              {hasFilter ? "Tidak ada hasil" : "Belum ada siswa"}
            </p>
            <p className="mt-1 max-w-sm text-[13px] text-slate-500">
              {hasFilter
                ? "Tidak ada siswa yang cocok dengan filter."
                : "Belum ada siswa di kelas ini."}
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {filteredSiswa.map((s) => {
              const idx = siswaList.findIndex((x) => x.id === s.id);
              const v = values[s.id] || { sakit: 0, izin: 0, alpha: 0 };
              const dirty = isDirty(s.id);
              const total = (v.sakit || 0) + (v.izin || 0) + (v.alpha || 0);

              return (
                <li
                  key={s.id}
                  className={`${CARD} p-4 transition sm:p-5 ${
                    dirty ? "ring-2 ring-amber-300/70" : ""
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
                    {/* Identitas */}
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      <Avatar name={s.nama_siswa} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-[15px] font-semibold text-slate-900">
                            {s.nama_siswa}
                          </h3>
                          <Tag tone="violet">No. {idx + 1}</Tag>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {(s.nis || s.nisn) && (
                            <span className="truncate text-[12.5px] text-slate-400">
                              {s.nis ? `NIS ${s.nis}` : ""}
                              {s.nis && s.nisn ? "  ·  " : ""}
                              {s.nisn ? `NISN ${s.nisn}` : ""}
                            </span>
                          )}
                          <StatusBadge dirty={dirty} />
                        </div>
                      </div>
                    </div>

                    {/* Input angka */}
                    <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:shrink-0 sm:gap-3">
                      {FIELDS.map((f) => (
                        <NumberField
                          key={f.key}
                          label={f.label}
                          dot={f.dot}
                          value={v[f.key]}
                          onChange={(val) => updateField(s.id, f.key, val)}
                          ariaLabel={`${f.label} ${s.nama_siswa}`}
                        />
                      ))}
                      <div className="flex flex-col items-center gap-1 sm:w-12">
                        <span className="text-[11px] font-medium text-slate-500">
                          Total
                        </span>
                        <span className="flex h-10 items-center justify-center text-[16px] font-bold tabular-nums text-[#4f46e5]">
                          {total}
                        </span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Bar simpan (muncul saat ada perubahan) */}
        {anyDirty && (
          <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3 sm:pb-5">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-[0_12px_32px_rgba(15,23,42,0.28)]">
              <div className="min-w-0 text-[13px]">
                <span className="font-semibold">{dirtyCount} siswa</span>
                <span className="text-slate-300"> belum disimpan</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={saving}
                  className="h-9 rounded-xl px-3 text-[13px] font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                >
                  Batalkan
                </button>
                <button
                  type="button"
                  onClick={saveAll}
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#4f46e5] px-4 text-[13px] font-semibold text-white transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && (
                    <Spinner className="h-3.5 w-3.5 border-white/60 border-t-transparent" />
                  )}
                  {saving ? "Menyimpan…" : "Simpan perubahan"}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
