'use strict';
// SQLite setup + first-run seed. Compatible with Node 12 (no optional chaining / nullish).
var path = require('path');
var fs = require('fs');
var Database = require('better-sqlite3');

var DB_PATH = path.join(__dirname, 'localclarity.db');
var db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Apply schema
var schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// Seed only if empty
var existing = db.prepare('SELECT COUNT(*) AS n FROM content_keys').get().n;
if (existing === 0) {
  var seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));

  var insLang = db.prepare('INSERT OR IGNORE INTO languages (code,name,direction,is_default,is_active) VALUES (?,?,?,?,1)');
  var insKey  = db.prepare('INSERT OR IGNORE INTO content_keys (id,namespace,description) VALUES (?,?,?)');
  var insTr   = db.prepare("INSERT OR IGNORE INTO translations (key_id,language_code,value,status) VALUES (?,?,?, 'published')");
  var insVer  = db.prepare('INSERT OR IGNORE INTO bundle_versions (language_code,namespace,version) VALUES (?,?,1)');

  var run = db.transaction(function () {
    seed.languages.forEach(function (l) {
      insLang.run(l.code, l.name, l.direction || 'ltr', l.is_default ? 1 : 0);
    });
    seed.keys.forEach(function (k) {
      var ns = k.namespace || 'common';
      insKey.run(k.id, ns, k.description || null);
      var translations = k.translations || {};
      Object.keys(translations).forEach(function (code) {
        var val = translations[code];
        if (val !== null && val !== undefined && String(val).length > 0) {
          insTr.run(k.id, code, val);
        }
      });
    });
    // Initialize a version row per (language, namespace)
    var langs = db.prepare('SELECT code FROM languages').all();
    var nss = db.prepare('SELECT DISTINCT namespace FROM content_keys').all();
    langs.forEach(function (l) {
      nss.forEach(function (n) { insVer.run(l.code, n.namespace); });
    });
  });
  run();
  console.log('Database seeded with ' + seed.keys.length + ' keys.');
}

module.exports = db;
