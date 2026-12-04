/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_nlaieksk001");

  return app.delete(collection);
}, (app) => {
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
        "id": "rel_eks_siswa0",
        "maxSelect": 1,
        "minSelect": 0,
        "name": "siswa_id",
        "presentable": false,
        "required": true,
        "system": false,
        "type": "relation"
      },
      {
        "autogeneratePattern": "",
        "help": "",
        "hidden": false,
        "id": "txt_eks_nama00",
        "max": 0,
        "min": 0,
        "name": "nama_ekskul",
        "pattern": "",
        "presentable": false,
        "primaryKey": false,
        "required": true,
        "system": false,
        "type": "text"
      },
      {
        "help": "",
        "hidden": false,
        "id": "sel_eks_predik",
        "maxSelect": 1,
        "name": "predikat",
        "presentable": false,
        "required": true,
        "system": false,
        "type": "select",
        "values": [
          "A",
          "B",
          "C"
        ]
      },
      {
        "autogeneratePattern": "",
        "help": "",
        "hidden": false,
        "id": "txt_eks_catatn",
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
        "cascadeDelete": false,
        "collectionId": "pbc_ptrujian001",
        "help": "",
        "hidden": false,
        "id": "relation1728368459",
        "maxSelect": 0,
        "minSelect": 0,
        "name": "ujian_id",
        "presentable": false,
        "required": false,
        "system": false,
        "type": "relation"
      }
    ],
    "id": "pbc_nlaieksk001",
    "indexes": [],
    "listRule": "@request.auth.id != \"\"",
    "name": "nilai_ekskul",
    "system": false,
    "type": "base",
    "updateRule": "@request.auth.id != \"\"",
    "viewRule": "@request.auth.id != \"\""
  });

  return app.save(collection);
})
