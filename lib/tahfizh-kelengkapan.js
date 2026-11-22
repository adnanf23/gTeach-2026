// Perhitungan kelengkapan tahfizh, dipakai halaman walikelas dan monitoring
// ICT/Admin. Fungsi murni: tanpa akses PocketBase, supaya bisa dipanggil dari
// service mana pun (dan aman bila kelak dipakai di client).

const ids = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const hasText = (v) => typeof v === "string" && v.trim().length > 0;
const terisi = (v) => v !== null && v !== undefined && v !== "" && Number(v) > 0;

const pct = (done, total) => (total ? Math.floor((done / total) * 100) : 0);

// State dasar; halaman walikelas menambahkan nuansa "almost" sendiri.
const stateOf = (done, total) => {
  if (total === 0) return "na";
  if (done >= total) return "ok";
  if (done === 0) return "empty";
  return "partial";
};

const section = (done, total) => ({
  done,
  total,
  percent: pct(done, total),
  state: stateOf(done, total),
  issues: Math.max(0, total - done),
});

/**
 * @param {object} p
 * @param {Array} p.siswa siswa satu kelas [{ id, nama_siswa }]
 * @param {Array} p.komponen komponen tahfizh tingkat [{ id, komponen, kategori }]
 * @param {Array} p.predikat [{ siswa_id, komponen_id, predikat }]
 * @param {Array} p.nilaiTahsin [{ siswa_id, nilai }]
 * @param {Array} p.catatanTahsin [{ siswa_id, catatan }]
 * @param {Array} p.catatanTahfizh [{ siswa_id, catatan }]
 */
export function hitungKelengkapanTahfizh({
  siswa = [],
  komponen = [],
  predikat = [],
  nilaiTahsin = [],
  catatanTahsin = [],
  catatanTahfizh = [],
}) {
  const predikatSet = new Set();
  predikat.forEach((r) => {
    if (hasText(r.predikat)) {
      predikatSet.add(`${ids(r.siswa_id)[0]}|${ids(r.komponen_id)[0]}`);
    }
  });

  const setOf = (rows, ok) => {
    const s = new Set();
    rows.forEach((r) => {
      if (ok(r)) s.add(ids(r.siswa_id)[0]);
    });
    return s;
  };

  const tahsinSet = setOf(nilaiTahsin, (r) => terisi(r.nilai));
  const catTahsinSet = setOf(catatanTahsin, (r) => hasText(r.catatan));
  const catTahfizhSet = setOf(catatanTahfizh, (r) => hasText(r.catatan));

  const n = siswa.length;
  const perKomponen = n * komponen.length;

  let predikatDone = 0;
  siswa.forEach((s) =>
    komponen.forEach((k) => {
      if (predikatSet.has(`${s.id}|${k.id}`)) predikatDone++;
    }),
  );

  const tahsinDone = siswa.filter((s) => tahsinSet.has(s.id)).length;
  const catTahsinDone = siswa.filter((s) => catTahsinSet.has(s.id)).length;
  const catTahfizhDone = siswa.filter((s) => catTahfizhSet.has(s.id)).length;

  const missing = (set) =>
    siswa
      .filter((s) => !set.has(s.id))
      .map((s) => ({ id: s.id, nama: s.nama_siswa, detail: "" }));

  const komponenRows = komponen
    .map((k) => {
      const done = siswa.filter((s) =>
        predikatSet.has(`${s.id}|${k.id}`),
      ).length;
      return {
        id: k.id,
        komponen: k.komponen,
        kategori: k.kategori,
        done,
        total: n,
        percent: pct(done, n),
        state: stateOf(done, n),
        missing: siswa
          .filter((s) => !predikatSet.has(`${s.id}|${k.id}`))
          .map((s) => ({ id: s.id, nama: s.nama_siswa, detail: "" })),
      };
    })
    .sort((a, b) =>
      String(a.komponen || "").localeCompare(String(b.komponen || ""), "id"),
    );

  const predikatSection = section(predikatDone, perKomponen);
  const nilaiTahsinRow = { ...section(tahsinDone, n), missing: missing(tahsinSet) };
  const catatanTahsinRow = {
    ...section(catTahsinDone, n),
    missing: missing(catTahsinSet),
  };
  const catatanTahfizhRow = {
    ...section(catTahfizhDone, n),
    missing: missing(catTahfizhSet),
  };

  const overallDone =
    predikatDone + tahsinDone + catTahsinDone + catTahfizhDone;
  const overallTotal = perKomponen + n * 3;
  const overall = {
    done: overallDone,
    total: overallTotal,
    percent: pct(overallDone, overallTotal),
    state: stateOf(overallDone, overallTotal),
    issues: Math.max(0, overallTotal - overallDone),
  };

  return {
    siswaCount: n,
    komponenCount: komponen.length,
    predikat: predikatSection,
    nilaiTahsin: nilaiTahsinRow,
    catatanTahsin: catatanTahsinRow,
    catatanTahfizh: catatanTahfizhRow,
    komponenRows,
    overall,
    ready:
      predikatSection.state === "ok" &&
      nilaiTahsinRow.state === "ok" &&
      catatanTahsinRow.state === "ok" &&
      catatanTahfizhRow.state === "ok",
  };
}
