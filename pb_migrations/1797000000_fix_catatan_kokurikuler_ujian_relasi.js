/// <reference path="../pb_data/types.d.ts" />

// `catatan_kokurikuler.ujian_id` menunjuk koleksi `nilai_ujian`
// (pbc_92667731), bukan `pengaturan_ujian` (pbc_ptrujian001). Akibatnya
// filter per-ujian di halaman Kokurikuler tidak akan pernah cocok dengan
// id ujian yang dipilih user.
//
// Field sejenis (`catatan_siswa`, `kehadiran_manual`, `capaian_kompetensi`,
// `nilai_ekskul`) semuanya menunjuk pengaturan_ujian.
//
// PocketBase menolak mengubah `collectionId` pada field relation yang sudah
// ada ("The relation collection cannot be changed"), jadi field harus
// dihapus dulu lalu dibuat ulang — dua save terpisah, keduanya dalam
// transaksi migrasi yang sama.
//
// Isi data saat ini: 1 record dengan ujian_id kosong, jadi tidak ada relasi
// lama yang perlu dipetakan ulang.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId("catatan_kokurikuler");
    col.fields.removeByName("ujian_id");
    app.save(col);

    const fresh = app.findCollectionByNameOrId("catatan_kokurikuler");
    fresh.fields.add(
      new RelationField({
        name: "ujian_id",
        collectionId: "pbc_ptrujian001",
        maxSelect: 0,
        required: false,
      }),
    );
    app.save(fresh);
  },
  (app) => {
    const col = app.findCollectionByNameOrId("catatan_kokurikuler");
    col.fields.removeByName("ujian_id");
    app.save(col);

    const fresh = app.findCollectionByNameOrId("catatan_kokurikuler");
    fresh.fields.add(
      new RelationField({
        name: "ujian_id",
        collectionId: "pbc_92667731",
        maxSelect: 0,
        required: false,
      }),
    );
    app.save(fresh);
  },
);
