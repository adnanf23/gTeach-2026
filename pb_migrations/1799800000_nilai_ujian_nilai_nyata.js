/// <reference path="../pb_data/types.d.ts" />

// Nilai nyata untuk ujian ASAS.
//
// Nilai ASAS bisa "di-up" (dinaikkan) sebelum masuk rapor. Selama ini kenaikan
// itu menimpa angka asli, sehingga nilai nyata siswa hilang dan tidak bisa
// dibandingkan dengan nilai yang tercetak di rapor.
//
// Sekarang `nilai` tetap menjadi nilai rapor (yang dipakai hitungan rapor),
// dan `nilai_nyata` menyimpan angka asli sebelum di-up. Nilai nyata hanya
// untuk dilihat — tidak dipakai perhitungan mana pun.
//
// Hanya berlaku untuk ujian jenis `asas`; ujian lain tidak memakai kolom ini.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId("nilai_ujian");
    if (!col.fields.getByName("nilai_nyata")) {
      col.fields.add(
        new NumberField({ name: "nilai_nyata", required: false }),
      );
    }
    app.save(col);
  },
  (app) => {
    const col = app.findCollectionByNameOrId("nilai_ujian");
    if (col.fields.getByName("nilai_nyata")) {
      col.fields.removeByName("nilai_nyata");
    }
    app.save(col);
  },
);
