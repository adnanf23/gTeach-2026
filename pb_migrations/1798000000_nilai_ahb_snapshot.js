/// <reference path="../pb_data/types.d.ts" />

// Snapshot nilai AHB untuk rapor wali murid.
//
// Masalah: nilai AHB bisa dinaikkan setelah rapor AHB ditutup. Kalau ortu
// membaca nilai live, angka rapor AHB yang sudah tercetak ikut berubah.
// Filter `created` tidak menolong karena "menaikkan nilai" mengedit record
// yang sama (created tidak berubah), dan filter `updated` akan membuang
// nilainya sama sekali.
//
// Solusi: setelah tanggal_rapor rapor AHB lewat, nilai AHB per
// (ujian, siswa, mapel) disalin sekali ke koleksi ini. Dashboard wali murid
// membaca salinan; dashboard lain tetap membaca nilai live.
//
// `ahb_snapshot_at` di pengaturan_rapor menandai rapor yang sudah disalin,
// supaya pengecekan tidak mengulang query setiap request.

migrate(
  (app) => {
    const RULES = '@request.auth.id != ""';

    const col = new Collection({
      name: "nilai_ahb_snapshot",
      type: "base",
      listRule: RULES,
      viewRule: RULES,
      createRule: RULES,
      updateRule: RULES,
      deleteRule: RULES,
      fields: [
        {
          name: "ujian_id",
          type: "relation",
          collectionId: "pbc_ptrujian001",
          maxSelect: 1,
        },
        {
          name: "tahun_ajaran_id",
          type: "relation",
          collectionId: "pbc_thnajaran01",
          maxSelect: 1,
        },
        {
          name: "siswa_id",
          type: "relation",
          collectionId: "pbc_siswa0000001",
          maxSelect: 1,
        },
        {
          name: "mapel_id",
          type: "relation",
          collectionId: "pbc_mapel0000001",
          maxSelect: 1,
        },
        { name: "nilai", type: "number" },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX `idx_nilai_ahb_snapshot_unik` ON `nilai_ahb_snapshot` (`ujian_id`, `siswa_id`, `mapel_id`)",
      ],
    });
    app.save(col);

    const pr = app.findCollectionByNameOrId("pengaturan_rapor");
    pr.fields.add(new DateField({ name: "ahb_snapshot_at", required: false }));
    app.save(pr);
  },
  (app) => {
    const pr = app.findCollectionByNameOrId("pengaturan_rapor");
    pr.fields.removeByName("ahb_snapshot_at");
    app.save(pr);

    const col = app.findCollectionByNameOrId("nilai_ahb_snapshot");
    app.delete(col);
  },
);
