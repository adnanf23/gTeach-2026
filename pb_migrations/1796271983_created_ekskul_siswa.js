/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = new Collection({
    "createRule": "@request.auth.id != \"\"",
    "deleteRule": "@request.auth.id != \"\"",
    "fields": [
      {
        "autogeneratePattern": "[a-z0-9]{15}",
        "help": "",
        "hidden": false,
        "id": "text3208210256",
        "max": 15,
        "min": 15,
        "name": "id",
        "pattern": "^[a-z0-9]+$",
        "presentable": false,
        "primaryKey": true,
        "required": true,
        "system": true,
        "type": "text"
      },
      {
        "cascadeDelete": false,
        "collectionId": "pbc_siswa0000001",
        "help": "",
        "hidden": false,
        "id": "relation2232258520",
        "maxSelect": 1,
        "minSelect": 0,
        "name": "siswa_id",
        "presentable": false,
        "required": true,
        "system": false,
        "type": "relation"
      },
      {
        "cascadeDelete": false,
        "collectionId": "pbc_458133291",
        "help": "",
        "hidden": false,
        "id": "relation453862049",
        "maxSelect": 1,
        "minSelect": 0,
        "name": "ekskul_id",
        "presentable": false,
        "required": true,
        "system": false,
        "type": "relation"
      },
      {
        "cascadeDelete": false,
        "collectionId": "pbc_thnajaran01",
        "help": "",
        "hidden": false,
        "id": "relation1865829819",
        "maxSelect": 1,
        "minSelect": 0,
        "name": "tahun_ajaran_id",
        "presentable": false,
        "required": true,
        "system": false,
        "type": "relation"
      },
      {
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
      },
      {
        "hidden": false,
        "id": "autodate2990389176",
        "name": "created",
        "onCreate": true,
        "onUpdate": false,
        "presentable": false,
        "system": false,
        "type": "autodate"
      },
      {
        "hidden": false,
        "id": "autodate3332085495",
        "name": "updated",
        "onCreate": true,
        "onUpdate": true,
        "presentable": false,
        "system": false,
        "type": "autodate"
      }
    ],
    "id": "pbc_2371870920",
    "indexes": [
      "CREATE UNIQUE INDEX `idx_ekskul_siswa_unik` ON `ekskul_siswa` (`siswa_id`, `ekskul_id`, `tahun_ajaran_id`)"
    ],
    "listRule": "@request.auth.id != \"\"",
    "name": "ekskul_siswa",
    "system": false,
    "type": "base",
    "updateRule": "@request.auth.id != \"\"",
    "viewRule": "@request.auth.id != \"\""
  });

  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2371870920");

  return app.delete(collection);
})
