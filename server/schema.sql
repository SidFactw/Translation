-- LocalClarity i18n — SQLite schema
-- Mirrors the architecture's Postgres DDL, adapted for SQLite.

CREATE TABLE IF NOT EXISTS languages (
  code        TEXT PRIMARY KEY,            -- 'en', 'pt', 'es'
  name        TEXT NOT NULL,
  direction   TEXT NOT NULL DEFAULT 'ltr', -- 'ltr' | 'rtl'
  is_default  INTEGER NOT NULL DEFAULT 0,
  is_active   INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS content_keys (
  id          INTEGER PRIMARY KEY,         -- existing numeric key; new ones = MAX(id)+1
  namespace   TEXT NOT NULL DEFAULT 'common',
  description TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS translations (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  key_id        INTEGER NOT NULL REFERENCES content_keys(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES languages(code),
  value         TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'published',  -- 'draft' | 'published'
  version       INTEGER NOT NULL DEFAULT 1,
  updated_by    TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (key_id, language_code)
);

CREATE TABLE IF NOT EXISTS translation_history (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  key_id        INTEGER NOT NULL,
  language_code TEXT NOT NULL,
  value         TEXT NOT NULL,
  version       INTEGER NOT NULL,
  changed_by    TEXT,
  changed_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bundle_versions (
  language_code TEXT NOT NULL,
  namespace     TEXT NOT NULL,
  version       INTEGER NOT NULL DEFAULT 1,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (language_code, namespace)
);

CREATE INDEX IF NOT EXISTS idx_trans_bundle ON translations(language_code, status, key_id);
CREATE INDEX IF NOT EXISTS idx_trans_key    ON translations(key_id);
CREATE INDEX IF NOT EXISTS idx_keys_ns      ON content_keys(namespace);
