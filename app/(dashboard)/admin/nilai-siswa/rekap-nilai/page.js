"use client";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/pocketbase";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadExcelJS } from "@/lib/lazy-libs";
import { saveAs } from "file-saver";
import { namaFile } from "@/lib/nama-file";
import { StatCard } from "@/components/organism/admin/ui";

// ================================================================
// KONFIGURASI
// ================================================================
const JENIS_UTS = "ahb";
const JENIS_UAS = "asas";

const TABS = [
  { id: "umum", label: "Umum" },
  { id: "vocab", label: "Vocab" },
  { id: "tahfizh", label: "Tahfizh" },
];

// Urutan mapel di export nilai mentah (cocokkan sebagian nama, tidak peka huruf besar/kecil).
// Mapel yang tidak ada di daftar ini ikut urutan data master mata_pelajaran, di bawah yang terdaftar.
const URUTAN_MAPEL = ["matematika", "mtk", "inggris"];

// ================================================================
// UTIL
// ================================================================
function firstOf(val) {
  return Array.isArray(val) ? val[0] : val;
}

function average(arr) {
  const nums = arr.filter(
    (v) => typeof v === "number" && !isNaN(v) && v !== -1,
  );
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function formatGrade(value) {
  if (value === null || value === undefined || isNaN(Number(value))) return "0";
  return Math.round(Number(value)).toString();
}

function getGradeColor(value) {
  if (value === null || value === undefined || isNaN(Number(value)))
    return "text-slate-400";
  return Number(value) < 70 ? "text-red-600" : "text-emerald-700";
}

function getKelasBadge(kelas) {
  if (!kelas) return "-";
  const nama = kelas.nama_kelas || "";
  const match = nama.match(/(\d+[A-Za-z]+)$/);
  if (match) return match[1].toUpperCase();
  const tingkat = kelas.tingkat || "";
  const firstChar = nama.replace(/\d+/g, "").trim().charAt(0) || "A";
  return `${tingkat}${firstChar}`;
}

// --- Helper tambahan untuk export nilai mentah ---
function safeSheetName(name, used) {
  const base =
    String(name || "Kelas")
      .replace(/[\\/*?:\[\]]/g, "-")
      .trim()
      .slice(0, 31) || "Kelas";
  let final = base;
  let i = 2;
  while (used.has(final.toLowerCase())) {
    const suffix = ` (${i++})`;
    final = base.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(final.toLowerCase());
  return final;
}

function numOrNull(v) {
  return typeof v === "number" && !isNaN(v) && v !== -1 ? v : null;
}

function groupBy(arr, keyFn) {
  const m = new Map();
  arr.forEach((x) => {
    const k = keyFn(x);
    if (!k) return;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  });
  return m;
}

// Bungkus fetch supaya kalau 400, kelihatan collection mana & field mana yang salah
async function safeFetch(label, fn) {
  try {
    return await fn();
  } catch (err) {
    console.error(
      `❌ Gagal fetch [${label}] → status: ${err?.status}, message: ${err?.message}`,
      err?.data || err?.response || err,
    );
    throw err;
  }
}

// ================================================================
// IKON
// ================================================================
const Icon = ({ children, size = 20, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    {children}
  </svg>
);

const IconUsers = () => (
  <Icon size={24}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </Icon>
);
const IconLayers = () => (
  <Icon size={24}>
    <path d="M12 2 2 7l10 5 10-5-10-5Z" />
    <path d="m2 17 10 5 10-5M2 12l10 5 10-5" />
  </Icon>
);
const IconChart = () => (
  <Icon size={24}>
    <path d="M3 3v18h18" />
    <path d="M7 15l4-4 3 3 5-6" />
  </Icon>
);
const IconAlert = () => (
  <Icon size={24}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4M12 17h.01" />
  </Icon>
);
const IconDownload = () => (
  <Icon size={16}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
  </Icon>
);
const IconTrophy = ({ size = 20 }) => (
  <Icon size={size}>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </Icon>
);

// ================================================================
// KARTU JUARA (sama dengan halaman leger walikelas)
// ================================================================
const JUARA_STYLE = {
  1: {
    card: "bg-gradient-to-br from-indigo-600 to-indigo-500 text-white shadow-[0_10px_24px_rgba(79,70,229,0.28)]",
    badge: "bg-amber-300 text-amber-900",
    name: "text-white",
    sub: "text-indigo-100",
    val: "text-white",
  },
  2: {
    card: "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
    badge: "bg-slate-200 text-slate-700",
    name: "text-slate-800",
    sub: "text-slate-500",
    val: "text-slate-800",
  },
  3: {
    card: "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
    badge: "bg-orange-100 text-orange-700",
    name: "text-slate-800",
    sub: "text-slate-500",
    val: "text-slate-800",
  },
  default: {
    card: "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
    badge: "bg-indigo-50 text-indigo-600",
    name: "text-slate-800",
    sub: "text-slate-500",
    val: "text-slate-800",
  },
};

const JuaraCard = ({ rank, nama, rata, jumlah }) => {
  const s = JUARA_STYLE[rank] || JUARA_STYLE.default;
  return (
    <div
      className={`flex w-[44%] shrink-0 snap-start flex-col gap-2.5 rounded-2xl p-4 sm:w-auto sm:shrink sm:snap-align-none ${s.card}`}
    >
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.badge}`}
      >
        {rank === 1 ? (
          <IconTrophy size={20} />
        ) : (
          <span className="text-[15px] font-bold tabular-nums">{rank}</span>
        )}
      </div>
      <div className="min-w-0">
        <p className={`truncate text-[14px] font-semibold ${s.name}`}>{nama}</p>
        <p className={`mt-0.5 text-[12px] tabular-nums ${s.sub}`}>
          Jumlah {formatGrade(jumlah)}
        </p>
      </div>
      <div>
        <p className={`text-[11px] ${s.sub}`}>Rata-rata</p>
        <p className={`text-xl font-bold leading-tight tabular-nums ${s.val}`}>
          {formatGrade(rata)}
        </p>
      </div>
    </div>
  );
};

const JuaraSlider = ({ judul, children }) => {
  const ref = useRef(null);
  const [kiri, setKiri] = useState(false);
  const [kanan, setKanan] = useState(false);

  const ukur = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setKiri(el.scrollLeft > 4);
    setKanan(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    ukur();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(ukur);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ukur, children]);

  const geser = (arah) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: arah * el.clientWidth * 0.5, behavior: "smooth" });
  };

  const panah =
    "flex h-8 w-8 items-center justify-center rounded-full bg-white text-indigo-600 ring-1 ring-slate-200 transition active:bg-slate-100 disabled:text-slate-300 disabled:active:bg-white";

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[16px] font-semibold text-slate-800">{judul}</h2>
        <div className="flex items-center gap-1.5 sm:hidden">
          <button
            type="button"
            onClick={() => geser(-1)}
            disabled={!kiri}
            aria-label="Geser ke kiri"
            className={panah}
          >
            <Icon size={18}>
              <path d="M15 6l-6 6 6 6" />
            </Icon>
          </button>
          <button
            type="button"
            onClick={() => geser(1)}
            disabled={!kanan}
            aria-label="Geser ke kanan"
            className={panah}
          >
            <Icon size={18}>
              <path d="M9 6l6 6-6 6" />
            </Icon>
          </button>
        </div>
      </div>
      <div
        ref={ref}
        onScroll={ukur}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0"
      >
        {children}
      </div>
    </div>
  );
};

// ================================================================
// PAGE
// ================================================================
export default function RekapNilaiPage() {
  const router = useRouter();
  const user = getCurrentUser();

  const [activeTab, setActiveTab] = useState("umum");

  const [kelasList, setKelasList] = useState([]);
  const [siswaCountMap, setSiswaCountMap] = useState({});
  const [loadingKelas, setLoadingKelas] = useState(true);

  const [selectedKelasId, setSelectedKelasId] = useState(null);

  const [search, setSearch] = useState("");
  const [filterTingkat, setFilterTingkat] = useState("");

  const [loadingLeger, setLoadingLeger] = useState(false);
  const [siswaList, setSiswaList] = useState([]);
  const [mapelList, setMapelList] = useState([]);
  const [nilaiAkhirMap, setNilaiAkhirMap] = useState({});
  const [exporting, setExporting] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);
  const [exportProgress, setExportProgress] = useState("");
  const [error, setError] = useState("");

  const selectedKelas = useMemo(
    () => kelasList.find((k) => k.id === selectedKelasId) || null,
    [kelasList, selectedKelasId],
  );

  // ================= LOAD KELAS =================
  useEffect(() => {
    async function loadKelas() {
      if (!user) {
        setLoadingKelas(false);
        return;
      }
      try {
        setLoadingKelas(true);
        const [kelasData, siswaData] = await Promise.all([
          db.getFullList("kelas", {
            sort: "tingkat,nama_kelas",
            requestKey: null,
          }),
          db.getFullList("siswa", {
            fields: "id,kelas_id",
            requestKey: null,
          }),
        ]);

        const countMap = {};
        siswaData.forEach((s) => {
          const kid = firstOf(s.kelas_id);
          if (kid) countMap[kid] = (countMap[kid] || 0) + 1;
        });

        setKelasList(kelasData);
        setSiswaCountMap(countMap);
      } catch (error) {
        if (!error?.isAbort) console.error("Gagal memuat kelas:", error);
      } finally {
        setLoadingKelas(false);
      }
    }
    loadKelas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tingkatOptions = useMemo(() => {
    const set = new Set(kelasList.map((k) => String(k.tingkat || "")));
    return Array.from(set)
      .filter(Boolean)
      .sort((a, b) => Number(a) - Number(b));
  }, [kelasList]);

  const filteredKelas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kelasList.filter((k) => {
      if (filterTingkat && String(k.tingkat) !== filterTingkat) return false;
      if (q && !(k.nama_kelas || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [kelasList, search, filterTingkat]);

  // ================= LOAD LEGER =================
  useEffect(() => {
    if (!selectedKelasId || kelasList.length === 0) return;
    if (activeTab !== "umum") return;

    const kelasData = kelasList.find((k) => k.id === selectedKelasId);
    if (!kelasData) return;

    let cancelled = false;

    async function loadLeger() {
      try {
        setLoadingLeger(true);
        setError("");
        setSiswaList([]);
        setMapelList([]);
        setNilaiAkhirMap({});

        const [siswaData, mapelKhusus, mapelTingkat, plotingData, ujianData] =
          await Promise.all([
            db.getFullList("siswa", {
              filter: `kelas_id = "${kelasData.id}"`,
              sort: "nama_siswa",
              requestKey: null,
            }),
            db.getFullList("mata_pelajaran", {
              filter: `spesifik_kelas_id ~ "${kelasData.id}"`,
              requestKey: null,
            }),
            db.getFullList("mata_pelajaran", {
              filter: `target_tingkat ~ "${String(kelasData.tingkat)}"`,
              requestKey: null,
            }),
            db.getFullList("ploting_guru", {
              filter: `kelas_id ~ "${kelasData.id}"`,
              expand: "guru_id",
              requestKey: null,
            }),
            db.getFullList("pengaturan_ujian", {
              // AHB yang sudah ditutup tetap dihitung; semester dibatasi lewat
              // tahun ajaran kelas supaya nilai semester lain tidak tercampur.
              filter: [
                `(target_kelas_id ~ "${kelasData.id}" || target_tingkat ~ "${String(kelasData.tingkat)}")`,
                firstOf(kelasData.tahun_ajaran_id)
                  ? `tahun_ajaran_id = "${firstOf(kelasData.tahun_ajaran_id)}"`
                  : "",
              ]
                .filter(Boolean)
                .join(" && "),
              requestKey: null,
            }),
          ]);

        if (cancelled) return;
        setSiswaList(siswaData);

        const combined = [...mapelKhusus, ...mapelTingkat];
        const uniqueMapelRaw = Array.from(
          new Map(combined.map((m) => [m.id, m])).values(),
        );

        const uniqueMapel = uniqueMapelRaw.filter((m) => {
          if ((m.kategori || "").toLowerCase() !== "umum") return false;
          const spesifik = m.spesifik_kelas_id;
          const punyaRestriksi = Array.isArray(spesifik) && spesifik.length > 0;
          if (!punyaRestriksi) return true;
          return spesifik.includes(kelasData.id);
        });

        const guruMap = new Map();
        plotingData.forEach((plot) => {
          if (plot.mapel_id && plot.expand?.guru_id) {
            const guruObj = Array.isArray(plot.expand.guru_id)
              ? plot.expand.guru_id[0]
              : plot.expand.guru_id;
            const namaGuru =
              guruObj?.nama_lengkap || guruObj?.name || guruObj?.username;
            if (namaGuru) {
              if (Array.isArray(plot.mapel_id)) {
                plot.mapel_id.forEach((mId) => guruMap.set(mId, namaGuru));
              } else {
                guruMap.set(plot.mapel_id, namaGuru);
              }
            }
          }
        });

        const mapelByName = new Map();
        uniqueMapel.forEach((m) => {
          const key = (m.nama_mapel || m.nama || "").trim();
          if (!mapelByName.has(key)) {
            mapelByName.set(key, m);
          } else {
            const existing = mapelByName.get(key);
            const existingGuru = guruMap.get(existing.id);
            const newGuru = guruMap.get(m.id);
            if (!existingGuru && newGuru) mapelByName.set(key, m);
          }
        });
        const deduplicatedMapel = Array.from(mapelByName.values());

        const sortedMapel = deduplicatedMapel
          .sort((a, b) =>
            (a.nama_mapel || a.nama || "").localeCompare(
              b.nama_mapel || b.nama || "",
            ),
          )
          .map((m) => ({
            ...m,
            guru_pengampu: guruMap.get(m.id) || "Walikelas",
          }));

        if (cancelled) return;
        setMapelList(sortedMapel);

        const utsIds = ujianData
          .filter((u) => u.jenis_ujian === JENIS_UTS)
          .map((u) => u.id);
        const uasIds = ujianData
          .filter((u) => u.jenis_ujian === JENIS_UAS)
          .map((u) => u.id);

        let nilaiUjianData = [];
        if (ujianData.length > 0) {
          const ujianFilter = ujianData
            .map((u) => `pengaturan_ujian_id = "${u.id}"`)
            .join(" || ");
          nilaiUjianData = await db.getFullList("nilai_ujian", {
            filter: ujianFilter,
            requestKey: null,
          });
        }
        if (cancelled) return;

        // Dikelompokkan per mapel -> ujian -> siswa. Tanpa mapel, nilai satu
        // mapel menimpa mapel lain sehingga AHB/ASAS sama di semua mapel.
        const ujianMap = {};
        nilaiUjianData.forEach((n) => {
          const mId = firstOf(n.mapel_id);
          if (!mId) return;
          if (!ujianMap[mId]) ujianMap[mId] = {};
          if (!ujianMap[mId][n.pengaturan_ujian_id])
            ujianMap[mId][n.pengaturan_ujian_id] = {};
          ujianMap[mId][n.pengaturan_ujian_id][n.siswa_id] = n.nilai;
        });

        function avgUjian(ids, mapelId, siswaId) {
          const vals = ids
            .map((uid) => ujianMap[mapelId]?.[uid]?.[siswaId])
            .filter((v) => typeof v === "number" && !isNaN(v) && v !== -1);
          return average(vals);
        }
        const utsAvgMap = {};
        const uasAvgMap = {};
        siswaData.forEach((s) => {
          utsAvgMap[s.id] = avgUjian(utsIds, s.id);
          uasAvgMap[s.id] = avgUjian(uasIds, s.id);
        });

        let tpAll = [];
        let lpAll = [];
        if (sortedMapel.length > 0) {
          const mapelFilter = sortedMapel
            .map((m) => `mapel_id ~ "${m.id}"`)
            .join(" || ");
          [tpAll, lpAll] = await Promise.all([
            db.getFullList("tujuan_pembelajaran", {
              filter: `(${mapelFilter}) && kelas_id ~ "${kelasData.id}"`,
              requestKey: null,
            }),
            db.getFullList("lingkup_materi", {
              filter: `(${mapelFilter}) && kelas_id ~ "${kelasData.id}"`,
              requestKey: null,
            }),
          ]);
        }
        if (cancelled) return;

        const tpToMapel = {};
        tpAll.forEach((tp) => {
          tpToMapel[tp.id] = tp.mapel_id;
        });
        const lpToMapel = {};
        lpAll.forEach((lp) => {
          lpToMapel[lp.id] = lp.mapel_id;
        });

        const [nfData, nsData] = await Promise.all([
          db.getFullList("nilai_formatif", {
            filter: `kelas_id = "${kelasData.id}"`,
            requestKey: null,
          }),
          db.getFullList("nilai_sumatif", {
            filter: `kelas_id = "${kelasData.id}"`,
            requestKey: null,
          }),
        ]);
        if (cancelled) return;

        const formatifValues = {};
        nfData.forEach((n) => {
          const mapelId = tpToMapel[n.tp_id];
          if (!mapelId) return;
          if (!formatifValues[mapelId]) formatifValues[mapelId] = {};
          if (!formatifValues[mapelId][n.siswa_id])
            formatifValues[mapelId][n.siswa_id] = [];
          ["k1", "k2", "k3", "k4"].forEach((k) => {
            const val = n[k];
            if (typeof val === "number" && !isNaN(val) && val !== -1) {
              formatifValues[mapelId][n.siswa_id].push(val);
            }
          });
        });

        const sumatifValues = {};
        nsData.forEach((n) => {
          const mapelId = lpToMapel[n.lm_id];
          if (!mapelId) return;
          if (!sumatifValues[mapelId]) sumatifValues[mapelId] = {};
          if (!sumatifValues[mapelId][n.siswa_id])
            sumatifValues[mapelId][n.siswa_id] = [];
          if (
            typeof n.nilai === "number" &&
            !isNaN(n.nilai) &&
            n.nilai !== -1
          ) {
            sumatifValues[mapelId][n.siswa_id].push(n.nilai);
          }
        });

        // ============================================================
        // NILAI AKHIR — SAMA DENGAN penilaianmapelpage
        // Rata-rata sederhana dari: Formatif, Sumatif, UTS, UAS
        // (hanya komponen yang tersedia)
        // ============================================================
        const nilaiAkhir = {};
        sortedMapel.forEach((m) => {
          nilaiAkhir[m.id] = {};
          siswaData.forEach((s) => {
            const formatifAvg = average(formatifValues[m.id]?.[s.id] || []);
            const sumatifAvg = average(sumatifValues[m.id]?.[s.id] || []);
            // AHB/ASAS dihitung per mapel.
            const utsVal = avgUjian(utsIds, m.id, s.id);
            const uasVal = avgUjian(uasIds, m.id, s.id);

            const komponen = [formatifAvg, sumatifAvg, utsVal, uasVal].filter(
              (v) => v !== null && v !== undefined && !isNaN(v) && v !== -1,
            );

            if (komponen.length === 0) {
              nilaiAkhir[m.id][s.id] = null;
              return;
            }
            nilaiAkhir[m.id][s.id] =
              komponen.reduce((a, b) => a + b, 0) / komponen.length;
          });
        });

        if (cancelled) return;
        setNilaiAkhirMap(nilaiAkhir);
      } catch (err) {
        if (!err?.isAbort) {
          console.error("Gagal memuat data leger:", err);
          if (!cancelled) setError("Gagal memuat data leger kelas ini.");
        }
      } finally {
        if (!cancelled) setLoadingLeger(false);
      }
    }

    loadLeger();

    return () => {
      cancelled = true;
    };
  }, [selectedKelasId, kelasList, activeTab]);

  // ================= JUMLAH, RATA-RATA, RANK =================
  const { jumlahMap, rataRataMap, rankMap } = useMemo(() => {
    const jumlah = {};
    const rata = {};
    siswaList.forEach((s) => {
      let sum = 0;
      let count = 0;
      mapelList.forEach((m) => {
        const v = nilaiAkhirMap[m.id]?.[s.id];
        if (typeof v === "number" && !isNaN(v)) {
          sum += v;
          count++;
        }
      });
      jumlah[s.id] = count > 0 ? sum : null;
      rata[s.id] = count > 0 ? sum / count : null;
    });

    const sorted = [...siswaList]
      .filter((s) => rata[s.id] !== null)
      .sort((a, b) => rata[b.id] - rata[a.id]);
    const rank = {};
    sorted.forEach((s, idx) => {
      rank[s.id] = idx + 1;
    });
    siswaList.forEach((s) => {
      if (rank[s.id] === undefined) rank[s.id] = sorted.length + 1;
    });

    return { jumlahMap: jumlah, rataRataMap: rata, rankMap: rank };
  }, [siswaList, mapelList, nilaiAkhirMap]);

  const mapelStats = useMemo(() => {
    const stats = {};
    mapelList.forEach((m) => {
      const vals = siswaList
        .map((s) => nilaiAkhirMap[m.id]?.[s.id])
        .filter((v) => typeof v === "number" && !isNaN(v));
      stats[m.id] = {
        rata: vals.length
          ? vals.reduce((a, b) => a + b, 0) / vals.length
          : null,
        tertinggi: vals.length ? Math.max(...vals) : null,
        terendah: vals.length ? Math.min(...vals) : null,
      };
    });
    return stats;
  }, [mapelList, siswaList, nilaiAkhirMap]);

  const ringkasan = useMemo(() => {
    const vals = siswaList
      .map((s) => rataRataMap[s.id])
      .filter((v) => typeof v === "number" && !isNaN(v));
    const rataKelas = vals.length
      ? vals.reduce((a, b) => a + b, 0) / vals.length
      : null;
    const dibawah = siswaList.filter((s) => {
      const v = rataRataMap[s.id];
      return typeof v === "number" && v < 70;
    }).length;
    return { rataKelas, dibawah };
  }, [siswaList, rataRataMap]);

  // Peringkat 5 besar (nilai kembar ikut tampil)
  const juaraList = useMemo(
    () =>
      siswaList
        .filter((s) => {
          const r = Number(rankMap[s.id]);
          return r >= 1 && r <= 5;
        })
        .sort((a, b) => Number(rankMap[a.id]) - Number(rankMap[b.id])),
    [siswaList, rankMap],
  );

  // ================= EXPORT LEGER (SINGLE KELAS) =================
  async function handleExportLeger() {
    if (!selectedKelas) return;
    try {
      setExporting(true);

    const ExcelJS = await loadExcelJS();
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Sistem Penilaian";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet(`LEGER ${selectedKelas.nama_kelas}`, {
        properties: { tabColor: { argb: "FF2E7D32" } },
      });

      const GREEN = "FFD9EAD3";
      const YELLOW = "FFFFFF00";
      const CYAN = "FF7FFFD4";

      function addBorder(cell) {
        cell.border = {
          top: { style: "thin", color: { argb: "FF000000" } },
          left: { style: "thin", color: { argb: "FF000000" } },
          bottom: { style: "thin", color: { argb: "FF000000" } },
          right: { style: "thin", color: { argb: "FF000000" } },
        };
      }
      function fillCell(cell, argb) {
        if (!argb) return;
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
      }
      function styleHeader(cell, argb, horizontal = "center") {
        fillCell(cell, argb);
        cell.font = { bold: true, size: 10 };
        cell.alignment = { horizontal, vertical: "middle", wrapText: true };
        addBorder(cell);
      }
      function styleBody(cell, argb, horizontal = "center") {
        fillCell(cell, argb);
        cell.alignment = { horizontal, vertical: "middle" };
        addBorder(cell);
      }

      const totalCols = 2 + mapelList.length + 3;
      const colJumlah = 3 + mapelList.length;
      const colRata = colJumlah + 1;
      const colRank = colRata + 1;

      function fillForColumn(colNumber) {
        if (colNumber >= 3 && colNumber < colJumlah) return GREEN;
        if (colNumber === colJumlah || colNumber === colRata) return YELLOW;
        return null;
      }

      sheet.mergeCells(1, 1, 1, totalCols);
      const title = sheet.getCell(1, 1);
      title.value = `LEGER NILAI RAPOR - ${selectedKelas.nama_kelas} TAHUN AJARAN 2026/2027`;
      title.font = { bold: true, size: 14 };
      title.alignment = { horizontal: "center", vertical: "middle" };
      sheet.getRow(1).height = 26;

      sheet.addRow([]);

      const headerRow = sheet.addRow([]);
      headerRow.getCell(1).value = "No";
      headerRow.getCell(2).value = "NAMA";
      let col = 3;
      mapelList.forEach((m) => {
        headerRow.getCell(col).value = `${m.nama_mapel || m.nama}`;
        col++;
      });
      headerRow.getCell(colJumlah).value = "JUMLAH";
      headerRow.getCell(colRata).value = "RATA RATA";
      headerRow.getCell(colRank).value = "RANK";

      headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const horiz = colNumber === 2 ? "left" : "center";
        styleHeader(cell, fillForColumn(colNumber), horiz);
      });
      headerRow.height = 40;

      siswaList.forEach((siswa, idx) => {
        const row = sheet.addRow([]);
        row.getCell(1).value = idx + 1;
        row.getCell(2).value = siswa.nama_siswa;

        let c = 3;
        mapelList.forEach((m) => {
          const v = nilaiAkhirMap[m.id]?.[siswa.id];
          row.getCell(c).value =
            typeof v === "number" && !isNaN(v) ? Math.round(v) : 0;
          c++;
        });

        const jml = jumlahMap[siswa.id];
        const rata = rataRataMap[siswa.id];
        row.getCell(colJumlah).value = jml !== null ? Math.round(jml) : 0;
        row.getCell(colRata).value = rata !== null ? Math.round(rata) : 0;
        row.getCell(colRank).value = rankMap[siswa.id] ?? 0;

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const horiz = colNumber === 2 ? "left" : "center";
          styleBody(cell, fillForColumn(colNumber), horiz);
        });
      });

      function addSummaryRow(label, valueFn) {
        const row = sheet.addRow([]);
        sheet.mergeCells(row.number, 1, row.number, 2);
        row.getCell(1).value = label;

        let c = 3;
        mapelList.forEach((m) => {
          const v = valueFn(m);
          row.getCell(c).value =
            v !== null && v !== undefined ? Math.round(v) : 0;
          c++;
        });

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          styleBody(cell, CYAN);
          if (colNumber === 1) cell.font = { bold: true };
        });
      }
      addSummaryRow("Nilai Rata-Rata", (m) => mapelStats[m.id]?.rata);
      addSummaryRow("Nilai Tertinggi", (m) => mapelStats[m.id]?.tertinggi);
      addSummaryRow("Nilai Terendah", (m) => mapelStats[m.id]?.terendah);

      sheet.getColumn(1).width = 6;
      sheet.getColumn(2).width = 28;
      for (let i = 3; i < colJumlah; i++) sheet.getColumn(i).width = 10;
      sheet.getColumn(colJumlah).width = 8;
      sheet.getColumn(colRata).width = 8;
      sheet.getColumn(colRank).width = 6;

      sheet.views = [{ state: "frozen", xSplit: 2, ySplit: 4 }];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      saveAs(
        blob,
        namaFile("leger", { kelas: selectedKelas?.nama_kelas }),
      );
    } catch (error) {
      console.error("Gagal export leger:", error);
      alert(
        "Gagal export. Pastikan package 'exceljs' dan 'file-saver' sudah terinstall.",
      );
    } finally {
      setExporting(false);
    }
  }

  // ================= EXPORT NILAI MENTAH (FORMATIF TP + SUMATIF LM) =================
  async function handleExportSemuaMentah() {
    if (kelasList.length === 0) return;
    try {
      setExportingAll(true);
      setExportProgress("Mengambil data...");

      const [siswaAll, mapelAll, tpAll, lmAll, nfAll, nsAll] =
        await Promise.all([
          db.getFullList("siswa", { sort: "nama_siswa", requestKey: null }),
          db.getFullList("mata_pelajaran", { requestKey: null }),
          db.getFullList("tujuan_pembelajaran", { requestKey: null }),
          db.getFullList("lingkup_materi", { sort: "created", requestKey: null }),
          db.getFullList("nilai_formatif", { requestKey: null }),
          db.getFullList("nilai_sumatif", { requestKey: null }),
        ]);

      const mapelById = new Map(mapelAll.map((m) => [m.id, m]));
      const tpById = new Map(tpAll.map((t) => [t.id, t]));
      const lmById = new Map(lmAll.map((l) => [l.id, l]));
      const lmOrder = new Map(lmAll.map((l, i) => [l.id, i]));

      const siswaByKelas = groupBy(siswaAll, (s) => firstOf(s.kelas_id));
      const nfByKelas = groupBy(nfAll, (n) => firstOf(n.kelas_id));
      const nsByKelas = groupBy(nsAll, (n) => firstOf(n.kelas_id));

      const masterIdx = new Map();
      mapelAll.forEach((m, i) => {
        const nm = (m.nama_mapel || m.nama || "").trim();
        if (!masterIdx.has(nm)) masterIdx.set(nm, i);
      });
      const rankMapel = (nm) => {
        const low = nm.toLowerCase();
        const idx = URUTAN_MAPEL.findIndex((k) => low.includes(k));
        return idx === -1 ? 1000 : idx;
      };

      const collator = new Intl.Collator("id", { numeric: true });
    const ExcelJS = await loadExcelJS();
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Sistem Penilaian";
      workbook.created = new Date();

      const usedNames = new Set();
      const border = {
        top: { style: "thin", color: { argb: "FF000000" } },
        left: { style: "thin", color: { argb: "FF000000" } },
        bottom: { style: "thin", color: { argb: "FF000000" } },
        right: { style: "thin", color: { argb: "FF000000" } },
      };
      const GREEN = "FFD9EAD3";
      const GREEN_ALT = "FFEAF4E4";
      const ORANGE = "FFFCE5CD";
      const YELLOW_LIGHT = "FFFFF2CC";

      function styleHead(cell, argb) {
        cell.font = { bold: true, size: 10 };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
        cell.alignment = {
          horizontal: "center",
          vertical: "middle",
          wrapText: true,
        };
        cell.border = border;
      }

      for (let i = 0; i < kelasList.length; i++) {
        const kelas = kelasList[i];
        setExportProgress(
          `Menyusun sheet ${i + 1}/${kelasList.length}: ${kelas.nama_kelas}`,
        );
        await new Promise((r) => setTimeout(r, 0));

        const sheet = workbook.addWorksheet(
          safeSheetName(kelas.nama_kelas, usedNames),
        );
        const siswaKelas = siswaByKelas.get(kelas.id) || [];
        const nfKelas = nfByKelas.get(kelas.id) || [];
        const nsKelas = nsByKelas.get(kelas.id) || [];

        // ---- Formatif: data[namaMapel][siswaId][noTp] = [k1..k4]
        const data = new Map();
        let maxTp = 1;
        nfKelas.forEach((n) => {
          const tp = tpById.get(firstOf(n.tp_id));
          if (!tp) return;
          const mapel = mapelById.get(firstOf(tp.mapel_id));
          if (!mapel) return;
          const noTp = parseInt(String(tp.no_tp || "").replace(/\D/g, ""), 10);
          if (!noTp) return;

          const namaMapel = (mapel.nama_mapel || mapel.nama || "-").trim();
          const ks = [n.k1, n.k2, n.k3, n.k4].map(numOrNull);
          if (ks.every((v) => v === null)) return;

          if (!data.has(namaMapel)) data.set(namaMapel, new Map());
          const perSiswa = data.get(namaMapel);
          const sid = firstOf(n.siswa_id);
          if (!perSiswa.has(sid)) perSiswa.set(sid, {});
          perSiswa.get(sid)[noTp] = ks;
          if (noTp > maxTp) maxTp = noTp;
        });

        // ---- Sumatif: sData[namaMapel] = { order: Map(namaLm -> urutan), perSiswa: Map(sid -> {namaLm: nilai}) }
        const sData = new Map();
        nsKelas.forEach((n) => {
          const lm = lmById.get(firstOf(n.lm_id));
          if (!lm) return;
          const mapel = mapelById.get(firstOf(lm.mapel_id));
          if (!mapel) return;
          const nilai = numOrNull(n.nilai);
          if (nilai === null) return;

          const namaMapel = (mapel.nama_mapel || mapel.nama || "-").trim();
          const namaLm = (lm.nama || "-").trim();
          if (!sData.has(namaMapel)) {
            sData.set(namaMapel, { order: new Map(), perSiswa: new Map() });
          }
          const entry = sData.get(namaMapel);
          const ord = lmOrder.get(lm.id) ?? 0;
          if (!entry.order.has(namaLm) || ord < entry.order.get(namaLm)) {
            entry.order.set(namaLm, ord);
          }
          const sid = firstOf(n.siswa_id);
          if (!entry.perSiswa.has(sid)) entry.perSiswa.set(sid, {});
          entry.perSiswa.get(sid)[namaLm] = nilai;
        });

        const lmNamesByMapel = new Map();
        let maxLm = 0;
        sData.forEach((entry, nm) => {
          const names = Array.from(entry.order.entries())
            .sort((a, b) => a[1] - b[1])
            .map((e) => e[0]);
          lmNamesByMapel.set(nm, names);
          if (names.length > maxLm) maxLm = names.length;
        });

        // ---- Urutan mapel (gabungan formatif + sumatif)
        const mapelNames = Array.from(
          new Set([...data.keys(), ...sData.keys()]),
        ).sort(
          (a, b) =>
            rankMapel(a) - rankMapel(b) ||
            (masterIdx.get(a) ?? 0) - (masterIdx.get(b) ?? 0),
        );

        // ---- Header 2 baris
        const FIXED = 4;
        const tpEnd = FIXED + maxTp * 4;
        const lastCol = tpEnd + maxLm;
        const h1 = sheet.getRow(1);
        const h2 = sheet.getRow(2);

        ["No", "NIS", "Nama Siswa", "Mapel"].forEach((label, c) => {
          sheet.mergeCells(1, c + 1, 2, c + 1);
          h1.getCell(c + 1).value = label;
          styleHead(h1.getCell(c + 1), GREEN);
          styleHead(h2.getCell(c + 1), GREEN);
        });
        for (let t = 1; t <= maxTp; t++) {
          const startCol = FIXED + (t - 1) * 4 + 1;
          sheet.mergeCells(1, startCol, 1, startCol + 3);
          h1.getCell(startCol).value = `TP ${t}`;
          const argb = t % 2 === 0 ? GREEN_ALT : GREEN;
          for (let k = 0; k < 4; k++) {
            styleHead(h1.getCell(startCol + k), argb);
            h2.getCell(startCol + k).value = `K${k + 1}`;
            styleHead(h2.getCell(startCol + k), argb);
          }
        }
        if (maxLm > 0) {
          const s = tpEnd + 1;
          if (maxLm > 1) sheet.mergeCells(1, s, 1, lastCol);
          h1.getCell(s).value = "SUMATIF";
          for (let l = 0; l < maxLm; l++) {
            styleHead(h1.getCell(s + l), ORANGE);
            h2.getCell(s + l).value = `LM ${l + 1}`;
            styleHead(h2.getCell(s + l), ORANGE);
          }
        }
        h1.height = 22;
        h2.height = 20;

        // ---- Isi: blok per mapel, di dalamnya siswa A-Z
        const targetMapel = mapelNames.length > 0 ? mapelNames : ["-"];
        const siswaSorted = [...siswaKelas].sort((a, b) =>
          collator.compare(a.nama_siswa || "", b.nama_siswa || ""),
        );

        targetMapel.forEach((namaMapel) => {
          const lmNames = lmNamesByMapel.get(namaMapel) || [];

          // Baris judul: nama lingkup materi tiap kolom LM
          if (lmNames.length > 0) {
            const titleRow = sheet.addRow([]);
            titleRow.getCell(3).value = "Lingkup Materi";
            titleRow.getCell(4).value = namaMapel;
            lmNames.forEach((nm, l) => {
              titleRow.getCell(tpEnd + l + 1).value = nm;
            });
            for (let c = 1; c <= lastCol; c++) {
              const cell = titleRow.getCell(c);
              cell.font = { bold: true, size: 9 };
              cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: YELLOW_LIGHT },
              };
              cell.alignment = {
                horizontal: c === 3 || c === 4 ? "left" : "center",
                vertical: "middle",
                wrapText: true,
              };
              cell.border = border;
            }
            titleRow.height = 42;
          }

          siswaSorted.forEach((siswa, idx) => {
            const perTp = data.get(namaMapel)?.get(siswa.id) || {};
            const perLm = sData.get(namaMapel)?.perSiswa.get(siswa.id) || {};
            const row = sheet.addRow([
              idx + 1,
              siswa.nis || "",
              siswa.nama_siswa,
              namaMapel,
            ]);
            for (let t = 1; t <= maxTp; t++) {
              const ks = perTp[t] || [null, null, null, null];
              for (let k = 0; k < 4; k++) {
                row.getCell(FIXED + (t - 1) * 4 + k + 1).value = ks[k];
              }
            }
            lmNames.forEach((nm, l) => {
              row.getCell(tpEnd + l + 1).value = perLm[nm] ?? null;
            });
            for (let c = 1; c <= lastCol; c++) {
              const cell = row.getCell(c);
              cell.border = border;
              cell.alignment = {
                horizontal: c === 3 || c === 4 ? "left" : "center",
                vertical: "middle",
              };
            }
          });
        });

        sheet.getColumn(1).width = 6;
        sheet.getColumn(2).width = 14;
        sheet.getColumn(3).width = 28;
        sheet.getColumn(4).width = 26;
        for (let c = FIXED + 1; c <= tpEnd; c++) sheet.getColumn(c).width = 6;
        for (let c = tpEnd + 1; c <= lastCol; c++)
          sheet.getColumn(c).width = 14;

        sheet.views = [{ state: "frozen", xSplit: 4, ySplit: 2 }];
        sheet.autoFilter = {
          from: { row: 2, column: 1 },
          to: { row: 2, column: lastCol },
        };
      }

      setExportProgress("Membuat file...");
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      saveAs(blob, namaFile("nilai-mentah", { kelas: "semua-kelas" }));
    } catch (error) {
      console.error("Gagal export nilai mentah:", error);
      alert(
        "Gagal export nilai mentah semua kelas. Cek console untuk detailnya.",
      );
    } finally {
      setExportingAll(false);
      setExportProgress("");
    }
  }

  // ================= RENDER =================
  if (loadingKelas) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-500">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" />
          <p className="mt-3 text-sm">Memuat data kelas...</p>
        </div>
      </div>
    );
  }

  return (
    <section className="py-8 lg:p-10 space-y-6 max-w-full mx-auto px-4">
      {/* ============ HEADER ============ */}
      <div>
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-500 to-indigo-500 text-white rounded-3xl p-6 md:p-8 shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="absolute right-0 bottom-0 w-80 h-80 bg-white/5 rounded-full translate-x-10 translate-y-20 pointer-events-none" />
          <div className="relative z-10 space-y-1">
            <span className="text-xs uppercase tracking-widest text-indigo-200 font-semibold block">
              Rekap Nilai
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-wide uppercase">
              Rekap Nilai Semua Kelas
            </h1>
            <p className="text-sm text-indigo-100">
              Lihat dan export leger nilai semua kelas dalam satu halaman.
            </p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto no-scrollbar">
          <nav className="inline-flex min-w-full gap-1 rounded-2xl bg-white p-1 shadow-[0_4px_14px_rgba(79,70,229,0.08)] sm:min-w-0">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSelectedKelasId(null);
                    setSearch("");
                    setFilterTingkat("");
                  }}
                  className={`whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* ============ TAB UMUM ============ */}
      {activeTab === "umum" && (
        <>
          {/* Breadcrumb */}
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => setSelectedKelasId(null)}
              className={
                selectedKelas
                  ? "hover:text-slate-600 cursor-pointer"
                  : "text-slate-600 font-medium"
              }
            >
              Pilih Kelas
            </button>
            {selectedKelas && (
              <>
                <span>/</span>
                <span className="text-slate-600 font-medium">
                  {selectedKelas.nama_kelas}
                </span>
              </>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* ============ STEP 1: PILIH KELAS ============ */}
          {!selectedKelas && (
            <>
              <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h1 className="mb-1 text-lg font-bold text-slate-800">
                    Pilih Kelas
                  </h1>
                  <p className="text-xs text-slate-500">
                    Pilih kelas untuk melihat dan mengexport leger nilainya.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportSemuaMentah}
                  disabled={exportingAll || kelasList.length === 0}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl whitespace-nowrap inline-flex items-center gap-2 self-start md:self-center"
                >
                  {exportingAll
                    ? exportProgress || "Mengexport..."
                    : "⬇ Export Nilai Mentah Semua Kelas"}
                </button>
              </div>

              {/* Search & Filter */}
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <svg
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z"
                    />
                  </svg>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama kelas..."
                    className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
                  />
                </div>

                <div className="sm:w-56">
                  <select
                    value={filterTingkat}
                    onChange={(e) => setFilterTingkat(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
                  >
                    <option value="">Semua Tingkat</option>
                    {tingkatOptions.map((t) => (
                      <option key={t} value={t}>
                        Tingkat {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Grid Kelas */}
              {filteredKelas.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-slate-500 text-sm">
                  {kelasList.length === 0
                    ? "Belum ada kelas terdaftar."
                    : "Tidak ada kelas yang cocok dengan pencarian/filter."}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredKelas.map((kelas) => (
                    <button
                      key={kelas.id}
                      type="button"
                      onClick={() => setSelectedKelasId(kelas.id)}
                      className="group relative overflow-hidden rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)] p-5 text-left transition-all duration-300 hover:border-indigo-600 hover:shadow-lg hover:shadow-indigo-200 hover:bg-indigo-600 active:scale-[0.98]"
                    >
                      <h3 className="text-base font-semibold text-slate-900 group-hover:text-white transition-colors duration-300">
                        {kelas.nama_kelas}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 group-hover:text-indigo-100 transition-colors duration-300">
                        <span className="flex items-center gap-1">
                          <svg
                            className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-200 transition-colors duration-300"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M19 21v-2a4 4 0 00-4-4H9a4 4 0 00-4 4v2"
                            />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                          Tingkat {kelas.tingkat}
                        </span>
                        <span className="flex items-center gap-1">
                          <svg
                            className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-200 transition-colors duration-300"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                            />
                          </svg>
                          {siswaCountMap[kelas.id] || 0} siswa
                        </span>
                      </div>
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 group-hover:text-white group-hover:translate-x-1.5 transition-all duration-300">
                        <svg
                          className="w-5 h-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2.5}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9 5l7 7-7 7"
                          />
                        </svg>
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/15 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 pointer-events-none" />
                      <div className="absolute top-3 right-12 text-[10px] font-medium text-slate-400 group-hover:text-indigo-200 transition-colors duration-300">
                        {getKelasBadge(kelas)}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ============ STEP 2: LEGER ============ */}
          {selectedKelas && (
            <>
              <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_4px_14px_rgba(79,70,229,0.08)]">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-[17px] font-semibold text-slate-800">
                      REKAP NILAI LEGER — {selectedKelas.nama_kelas}
                    </h2>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">
                      Download file Excel nilai leger kelas ini yang tersedia
                      secara realtime.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => router.back()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-slate-700 transition hover:bg-slate-200"
                    >
                      ← Kembali
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedKelasId(null)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-slate-700 transition hover:bg-slate-200"
                    >
                      🔄 Ganti Kelas
                    </button>
                    <button
                      onClick={handleExportLeger}
                      disabled={
                        exporting || mapelList.length === 0 || loadingLeger
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-[13px] font-semibold whitespace-nowrap text-white shadow-[0_8px_18px_rgba(79,70,229,0.30)] transition hover:bg-indigo-700 active:bg-indigo-700 disabled:opacity-50 disabled:shadow-none"
                    >
                      <IconDownload />
                      {exporting ? "Mengekspor…" : "Ekspor Excel"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Kartu statistik */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                  primary
                  icon={<IconUsers />}
                  label="Total siswa"
                  value={siswaList.length}
                  badge={selectedKelas.nama_kelas}
                />
                <StatCard
                  icon={<IconLayers />}
                  label="Mata pelajaran"
                  value={mapelList.length}
                />
                <StatCard
                  icon={<IconChart />}
                  label="Rata-rata kelas"
                  value={loadingLeger ? "-" : formatGrade(ringkasan.rataKelas)}
                />
                <StatCard
                  icon={<IconAlert />}
                  label="Nilai di bawah 70"
                  value={loadingLeger ? "-" : ringkasan.dibawah}
                />
              </div>

              {/* Peringkat 5 besar */}
              {!loadingLeger && juaraList.length > 0 && (
                <JuaraSlider judul="Peringkat 5 besar">
                  {juaraList.map((s) => (
                    <JuaraCard
                      key={s.id}
                      rank={Number(rankMap[s.id])}
                      nama={s.nama_siswa}
                      rata={rataRataMap[s.id]}
                      jumlah={jumlahMap[s.id]}
                    />
                  ))}
                </JuaraSlider>
              )}

              <div className="overflow-hidden rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]">
                {loadingLeger ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-transparent" />
                    Memuat nilai periode terpilih…
                  </div>
                ) : mapelList.length === 0 ? (
                  <div className="p-10 text-center text-sm font-medium text-slate-400">
                    Belum ada mata pelajaran umum untuk kelas ini.
                  </div>
                ) : (
                  <div className="max-h-[70vh] overflow-auto overscroll-contain">
                    <table className="w-full border-separate border-spacing-0 text-[12px] sm:text-[13px]">
                      <thead>
                        <tr>
                          <th className="sticky left-0 top-0 z-30 w-10 min-w-[40px] border-b border-slate-200 bg-slate-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                            No
                          </th>
                          <th className="sticky left-10 top-0 z-30 min-w-[150px] border-b border-r border-slate-200 bg-slate-100 px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600 sm:min-w-[200px]">
                            Nama
                          </th>
                          {mapelList.map((m) => (
                            <th
                              key={m.id}
                              className="sticky top-0 z-20 min-w-[92px] border-b border-slate-200 bg-slate-100 px-2 py-3 text-center align-bottom"
                            >
                              <div className="text-[11px] font-semibold uppercase leading-tight tracking-wide text-slate-700">
                                {m.nama_mapel || m.nama}
                              </div>
                              {m.guru_pengampu && (
                                <div className="mt-0.5 text-[10px] font-normal normal-case leading-tight text-slate-400">
                                  {m.guru_pengampu}
                                </div>
                              )}
                            </th>
                          ))}
                          <th className="sticky top-0 z-20 min-w-[76px] border-b border-l border-indigo-200 bg-indigo-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-indigo-800">
                            Jumlah
                          </th>
                          <th className="sticky top-0 z-20 min-w-[76px] border-b border-indigo-200 bg-indigo-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-indigo-800">
                            Rata-rata
                          </th>
                          <th className="sticky top-0 z-20 min-w-[64px] border-b border-slate-200 bg-slate-100 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                            Rank
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {siswaList.length === 0 && (
                          <tr>
                            <td
                              colSpan={mapelList.length + 5}
                              className="py-10 text-center text-[13px] text-slate-400"
                            >
                              Belum ada data siswa.
                            </td>
                          </tr>
                        )}
                        {siswaList.map((siswa, idx) => {
                          const rowBg =
                            idx % 2 === 0 ? "bg-white" : "bg-slate-50";
                          const rata = rataRataMap[siswa.id];
                          const rank = rankMap[siswa.id];
                          const rankCls =
                            rank === 1
                              ? "bg-amber-100 text-amber-800 ring-amber-300"
                              : rank === 2
                                ? "bg-slate-200 text-slate-700 ring-slate-300"
                                : rank === 3
                                  ? "bg-orange-100 text-orange-800 ring-orange-300"
                                  : "bg-transparent text-slate-500 ring-transparent";
                          return (
                            <tr key={siswa.id} className="group">
                              <td
                                className={`sticky left-0 z-10 w-10 min-w-[40px] border-b border-slate-100 px-2 py-2 text-center text-slate-500 transition-colors group-hover:bg-indigo-50 ${rowBg}`}
                              >
                                {idx + 1}
                              </td>
                              <td
                                className={`sticky left-10 z-10 min-w-[150px] border-b border-r border-slate-100 px-3 py-2 font-medium text-slate-800 transition-colors group-hover:bg-indigo-50 sm:min-w-[200px] ${rowBg}`}
                              >
                                {siswa.nama_siswa}
                              </td>
                              {mapelList.map((m) => {
                                const v = nilaiAkhirMap[m.id]?.[siswa.id];
                                return (
                                  <td
                                    key={m.id}
                                    className={`border-b border-slate-100 px-2 py-2 text-center transition-colors group-hover:bg-indigo-50 ${rowBg}`}
                                  >
                                    <span
                                      className={`inline-flex min-w-[2.5rem] items-center justify-center rounded-md px-1.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums ${getGradeColor(v)}`}
                                    >
                                      {formatGrade(v)}
                                    </span>
                                  </td>
                                );
                              })}
                              <td className="border-b border-l border-indigo-100 bg-indigo-50/60 px-2 py-2 text-center font-mono font-semibold tabular-nums text-indigo-900 transition-colors group-hover:bg-indigo-100">
                                {formatGrade(jumlahMap[siswa.id])}
                              </td>
                              <td className="border-b border-indigo-100 bg-indigo-50/60 px-2 py-2 text-center font-mono font-bold tabular-nums text-indigo-900 transition-colors group-hover:bg-indigo-100">
                                {formatGrade(rata)}
                              </td>
                              <td
                                className={`border-b border-slate-100 px-2 py-2 text-center transition-colors group-hover:bg-indigo-50 ${rowBg}`}
                              >
                                <span
                                  className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-[12px] font-bold tabular-nums ring-1 ${rankCls}`}
                                >
                                  {rank ?? "-"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>

                      <tfoot>
                        {[
                          {
                            label: "Nilai Rata-Rata",
                            key: "rata",
                            tone: "text-indigo-800",
                          },
                          {
                            label: "Nilai Tertinggi",
                            key: "tertinggi",
                            tone: "text-emerald-700",
                          },
                          {
                            label: "Nilai Terendah",
                            key: "terendah",
                            tone: "text-rose-700",
                          },
                        ].map((row) => (
                          <tr key={row.key}>
                            <td
                              colSpan={2}
                              className="sticky left-0 z-10 border-r border-t border-slate-200 bg-slate-100 px-3 py-2 text-[12px] font-semibold text-slate-700"
                            >
                              {row.label}
                            </td>
                            {mapelList.map((m) => (
                              <td
                                key={m.id}
                                className={`border-t border-slate-200 bg-slate-100 px-2 py-2 text-center font-mono font-semibold tabular-nums ${row.tone}`}
                              >
                                {formatGrade(mapelStats[m.id]?.[row.key])}
                              </td>
                            ))}
                            <td
                              colSpan={3}
                              className="border-t border-slate-200 bg-slate-100"
                            />
                          </tr>
                        ))}
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* ============ TAB VOCAB ============ */}
      {activeTab === "vocab" && (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
          <div className="text-5xl mb-3">📖</div>
          <h2 className="text-lg font-bold text-slate-800">Rekap Nilai Vocab</h2>
          <p className="mt-2 text-sm text-slate-500">
            Fitur rekap nilai Vocab sedang dalam pengembangan.
          </p>
        </div>
      )}

      {/* ============ TAB TAHFIZH ============ */}
      {activeTab === "tahfizh" && (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
          <div className="text-5xl mb-3">🕌</div>
          <h2 className="text-lg font-bold text-slate-800">
            Rekap Nilai Tahfizh
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Fitur rekap nilai Tahfizh sedang dalam pengembangan.
          </p>
        </div>
      )}
    </section>
  );
}
