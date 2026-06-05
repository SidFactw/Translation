'use strict';
// LocalClarity i18n API — Express + SQLite.
// Node 12 compatible (no optional chaining, no nullish coalescing).

var express = require('express');
var cors = require('cors');
var db = require('./db');

var app = express();
app.use(cors());
app.use(express.json());

var PORT = process.env.PORT || 4000;
var DEFAULT_NS = 'common';

// ----------------------------- helpers -----------------------------
function getVersion(lng, ns) {
  var row = db.prepare('SELECT version FROM bundle_versions WHERE language_code=? AND namespace=?').get(lng, ns);
  return row ? row.version : 1;
}
function bumpVersion(lng, ns) {
  var r = db.prepare("UPDATE bundle_versions SET version=version+1, updated_at=datetime('now') WHERE language_code=? AND namespace=?").run(lng, ns);
  if (r.changes === 0) {
    db.prepare('INSERT INTO bundle_versions (language_code,namespace,version) VALUES (?,?,2)').run(lng, ns);
  }
}
function bumpAllLangs(ns) {
  var langs = db.prepare('SELECT code FROM languages WHERE is_active=1').all();
  langs.forEach(function (l) { bumpVersion(l.code, ns); });
}
function nextKeyId() {
  var row = db.prepare('SELECT MAX(id) AS m FROM content_keys').get();
  var max = row && row.m ? row.m : 100000;
  return max + 1;
}
function writeHistory(keyId, lng, value, version, by) {
  db.prepare('INSERT INTO translation_history (key_id,language_code,value,version,changed_by) VALUES (?,?,?,?,?)')
    .run(keyId, lng, value, version, by || null);
}

// =================================================================
// READ API — consumed by react-i18next (i18next-http-backend)
// GET /api/i18n/:lng/:ns  ->  { "10010": "1 Star", ... }
// =================================================================
app.get('/api/i18n/:lng/:ns', function (req, res) {
  var lng = req.params.lng;
  var ns = req.params.ns;
  var version = getVersion(lng, ns);
  var etag = '"' + lng + '-' + ns + '-v' + version + '"';
  if (req.headers['if-none-match'] === etag) { return res.status(304).end(); }

  var rows = db.prepare(
    "SELECT t.key_id AS id, t.value AS value " +
    "FROM translations t JOIN content_keys k ON k.id = t.key_id " +
    "WHERE t.language_code = ? AND k.namespace = ? AND t.status = 'published'"
  ).all(lng, ns);

  var bundle = {};
  rows.forEach(function (r) { bundle[r.id] = r.value; });

  res.set('ETag', etag);
  res.set('Cache-Control', 'public, max-age=60, must-revalidate');
  res.json(bundle);
});

// =================================================================
// LANGUAGES
// =================================================================
app.get('/api/admin/languages', function (req, res) {
  res.json(db.prepare('SELECT code,name,direction,is_default,is_active FROM languages ORDER BY is_default DESC, code').all());
});

app.post('/api/admin/languages', function (req, res) {
  var body = req.body || {};
  if (!body.code || !body.name) { return res.status(400).json({ error: 'code and name are required' }); }
  try {
    db.prepare('INSERT INTO languages (code,name,direction,is_default,is_active) VALUES (?,?,?,0,1)')
      .run(body.code, body.name, body.direction || 'ltr');
    db.prepare('INSERT OR IGNORE INTO bundle_versions (language_code,namespace,version) VALUES (?,?,1)')
      .run(body.code, DEFAULT_NS);
    res.status(201).json({ code: body.code, name: body.name });
  } catch (e) {
    res.status(409).json({ error: 'language already exists or is invalid' });
  }
});

// =================================================================
// ADMIN — keys grid (key + all languages + status)
// =================================================================
app.get('/api/admin/keys', function (req, res) {
  var ns = req.query.namespace || DEFAULT_NS;
  var q = (req.query.q || '').trim();
  var keys;
  if (q) {
    var like = '%' + q + '%';
    keys = db.prepare(
      "SELECT DISTINCT k.id, k.namespace, k.description FROM content_keys k " +
      "LEFT JOIN translations t ON t.key_id = k.id " +
      "WHERE k.namespace = ? AND (CAST(k.id AS TEXT) LIKE ? OR IFNULL(k.description,'') LIKE ? OR IFNULL(t.value,'') LIKE ?) " +
      "ORDER BY k.id"
    ).all(ns, like, like, like);
  } else {
    keys = db.prepare('SELECT id, namespace, description FROM content_keys WHERE namespace=? ORDER BY id').all(ns);
  }

  var trStmt = db.prepare('SELECT language_code, value, status, version FROM translations WHERE key_id=?');
  var out = keys.map(function (k) {
    var translations = {};
    trStmt.all(k.id).forEach(function (t) {
      translations[t.language_code] = { value: t.value, status: t.status, version: t.version };
    });
    return { keyId: k.id, namespace: k.namespace, description: k.description, translations: translations };
  });
  res.json(out);
});

// Create a new key (server assigns id = MAX(id)+1)
app.post('/api/admin/keys', function (req, res) {
  var body = req.body || {};
  var namespace = body.namespace || DEFAULT_NS;
  var description = body.description || null;
  var translations = body.translations || {};
  var id = nextKeyId();

  var tx = db.transaction(function () {
    db.prepare('INSERT INTO content_keys (id,namespace,description) VALUES (?,?,?)').run(id, namespace, description);
    Object.keys(translations).forEach(function (code) {
      var value = translations[code];
      if (value !== null && value !== undefined && String(value).trim().length > 0) {
        db.prepare("INSERT INTO translations (key_id,language_code,value,status) VALUES (?,?,?, 'published')").run(id, code, value);
        writeHistory(id, code, value, 1, body.updatedBy);
      }
    });
    bumpAllLangs(namespace);
  });
  tx();
  res.status(201).json({ keyId: id });
});

// Update a key's description
app.put('/api/admin/keys/:keyId', function (req, res) {
  var keyId = Number(req.params.keyId);
  var body = req.body || {};
  var description = (body.description === undefined) ? null : body.description;
  var r = db.prepare("UPDATE content_keys SET description=?, updated_at=datetime('now') WHERE id=?").run(description, keyId);
  if (r.changes === 0) { return res.status(404).json({ error: 'key not found' }); }
  res.json({ keyId: keyId, description: description });
});

// Delete an entire key (translations cascade)
app.delete('/api/admin/keys/:keyId', function (req, res) {
  var keyId = Number(req.params.keyId);
  var key = db.prepare('SELECT namespace FROM content_keys WHERE id=?').get(keyId);
  if (!key) { return res.status(404).json({ error: 'key not found' }); }
  db.prepare('DELETE FROM content_keys WHERE id=?').run(keyId);
  bumpAllLangs(key.namespace);
  res.json({ keyId: keyId, removed: true });
});

// =================================================================
// ADMIN — single translation value (upsert / delete)
// =================================================================
app.put('/api/admin/translations/:keyId/:lng', function (req, res) {
  var keyId = Number(req.params.keyId);
  var lng = req.params.lng;
  var body = req.body || {};
  var value = body.value;
  if (value === null || value === undefined || String(value).trim().length === 0) {
    return res.status(400).json({ error: 'value required (use DELETE to remove a translation)' });
  }
  var key = db.prepare('SELECT namespace FROM content_keys WHERE id=?').get(keyId);
  if (!key) { return res.status(404).json({ error: 'key not found' }); }

  var existing = db.prepare('SELECT version FROM translations WHERE key_id=? AND language_code=?').get(keyId, lng);
  var tx = db.transaction(function () {
    if (existing) {
      var newV = existing.version + 1;
      db.prepare("UPDATE translations SET value=?, version=?, updated_by=?, updated_at=datetime('now'), status='published' WHERE key_id=? AND language_code=?")
        .run(value, newV, body.updatedBy || null, keyId, lng);
      writeHistory(keyId, lng, value, newV, body.updatedBy);
    } else {
      db.prepare("INSERT INTO translations (key_id,language_code,value,status) VALUES (?,?,?, 'published')").run(keyId, lng, value);
      writeHistory(keyId, lng, value, 1, body.updatedBy);
    }
    bumpVersion(lng, key.namespace);
  });
  tx();
  res.json({ keyId: keyId, lng: lng, value: value });
});

app.delete('/api/admin/translations/:keyId/:lng', function (req, res) {
  var keyId = Number(req.params.keyId);
  var lng = req.params.lng;
  var key = db.prepare('SELECT namespace FROM content_keys WHERE id=?').get(keyId);
  if (!key) { return res.status(404).json({ error: 'key not found' }); }
  var r = db.prepare('DELETE FROM translations WHERE key_id=? AND language_code=?').run(keyId, lng);
  if (r.changes) { bumpVersion(lng, key.namespace); }
  res.json({ keyId: keyId, lng: lng, removed: r.changes });
});

// =================================================================
// ADMIN — history + coverage
// =================================================================
app.get('/api/admin/keys/:keyId/history', function (req, res) {
  var keyId = Number(req.params.keyId);
  res.json(db.prepare('SELECT language_code, value, version, changed_by, changed_at FROM translation_history WHERE key_id=? ORDER BY changed_at DESC').all(keyId));
});

app.get('/api/admin/coverage', function (req, res) {
  var ns = req.query.namespace || DEFAULT_NS;
  var total = db.prepare('SELECT COUNT(*) AS n FROM content_keys WHERE namespace=?').get(ns).n;
  var langs = db.prepare('SELECT code FROM languages WHERE is_active=1').all();
  var out = langs.map(function (l) {
    var n = db.prepare(
      'SELECT COUNT(*) AS n FROM translations t JOIN content_keys k ON k.id=t.key_id WHERE k.namespace=? AND t.language_code=?'
    ).get(ns, l.code).n;
    return { language: l.code, translated: n, total: total, percent: total ? Math.round((n / total) * 100) : 0 };
  });
  res.json(out);
});

app.listen(PORT, function () {
  console.log('LocalClarity i18n API listening on http://localhost:' + PORT);
});
