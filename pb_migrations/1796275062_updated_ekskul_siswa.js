/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2371870920")

  // update collection data
  unmarshal({
    "indexes": [
      "CREATE UNIQUE INDEX `idx_ekskul_siswa_unik` ON `ekskul_siswa` (`siswa_id`, `ekskul_id`, `ujian_id`)"
    ]
  }, collection)

  // add field
  collection.fields.addAt(4, new Field({
    "cascadeDelete": false,
    "collectionId": "pbc_ptrujian001",
    "help": "",
    "hidden": false,
    "id": "relation1728368459",
    "maxSelect": 1,
    "minSelect": 0,
    "name": "ujian_id",
    "presentable": true,
    "required": false,
    "system": false,
    "type": "relation"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2371870920")

  // update collection data
  unmarshal({
    "indexes": [
      "CREATE UNIQUE INDEX `idx_ekskul_siswa_unik` ON `ekskul_siswa` (`siswa_id`, `ekskul_id`, `tahun_ajaran_id`)"
    ]
  }, collection)

  // remove field
  collection.fields.removeById("relation1728368459")

  return app.save(collection)
})
