/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2371870920")

  // update collection data
  unmarshal({
    "indexes": [
      "CREATE UNIQUE INDEX `idx_ekskul_siswa_unik` ON `ekskul_siswa` (`siswa_id`, `ekskul_id`, `tahun_ajaran_id`)"
    ]
  }, collection)

  // remove field
  collection.fields.removeById("relation1728368459")

  // remove field
  collection.fields.removeById("text3997586853")

  // add field
  collection.fields.addAt(4, new Field({
    "help": "",
    "hidden": false,
    "id": "json477675490",
    "maxSize": 20000,
    "name": "catatan_ujian",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  return app.save(collection)
}, (app) => {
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

  // add field
  collection.fields.addAt(5, new Field({
    "autogeneratePattern": "",
    "help": "",
    "hidden": false,
    "id": "text3997586853",
    "max": 0,
    "min": 0,
    "name": "catatan",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // remove field
  collection.fields.removeById("json477675490")

  return app.save(collection)
})
