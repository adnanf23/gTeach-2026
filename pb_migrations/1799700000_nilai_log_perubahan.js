/// <reference path="../pb_data/types.d.ts" />

// Riwayat perubahan nilai formatif, sumatif, dan ujian.
//
// Nilai tersimpan otomatis saat kolom ditinggalkan dan beberapa fitur impor
// massal bisa menimpa ratusan nilai. Tanpa riwayat, satu salah ketik atau
// salah impor tidak bisa dikembalikan.
//
// Yang dicatat hanya perubahan dan penghapusan nilai — bukan nilai baru.
// Setiap baris menyimpan siapa (siswa), kelas apa, mapel apa, kolom apa
// (TP/K, LP, atau ujian), serta nilai sebelum dan sesudah diubah. Nilai ujian
// yang sudah dibekukan untuk rapor tetap punya salinan terpisah di
// `nilai_ahb_snapshot`.

migrate(
  (app) => {
    const RULES = '@request.auth.id != ""';

    const col = new Collection({
      name: "nilai_log",
      type: "base",
      listRule: RULES,
      viewRule: RULES,
      createRule: RULES,
      updateRule: RULES,
      deleteRule: RULES,
      fields: [
        {
          name: "tipe",
          type: "select",
          maxSelect: 1,
          values: ["formatif", "sumatif", "ujian"],
          required: true,
        },
        {
          name: "aksi",
          type: "select",
          maxSelect: 1,
          values: ["ubah", "hapus"],
          required: true,
        },
        {
          name: "siswa_id",
          type: "relation",
          collectionId: "pbc_siswa0000001",
          maxSelect: 1,
          required: true,
        },
        {
          name: "kelas_id",
          type: "relation",
          collectionId: "pbc_kelas0000001",
          maxSelect: 1,
        },
        {
          name: "mapel_id",
          type: "relation",
          collectionId: "pbc_mapel0000001",
          maxSelect: 1,
        },
        {
          name: "tahun_ajaran_id",
          type: "relation",
          collectionId: "pbc_thnajaran01",
          maxSelect: 1,
        },
        { name: "kolom_id", type: "text" },
        { name: "kolom_nama", type: "text" },
        { name: "field", type: "text" },
        { name: "nilai_lama", type: "number" },
        { name: "nilai_baru", type: "number" },
        { name: "record_id", type: "text" },
        {
          name: "diubah_oleh",
          type: "relation",
          collectionId: "pbc_users0000001",
          maxSelect: 1,
        },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX `idx_nilai_log_kelas` ON `nilai_log` (`kelas_id`, `tipe`, `created`)",
      ],
    });
    app.save(col);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("nilai_log"));
  },
);
