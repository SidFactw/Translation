# LocalClarity i18n — CMS-driven multilingual content

A small full-stack reference implementation of the LocalClarity i18n architecture:
a database-backed content system where non-developers add, edit, and remove
translated strings, and the React frontend consumes them through react-i18next.

It has **two pages**:

1. **Content** (`/`) — displays every string in the selected language. Switch
   languages to see translations; strings missing in a language fall back to
   English and are tagged `fallback → en`. Powered by the Read API through
   react-i18next.
2. **Editor** (`/editor`) — add new content, edit any language inline, remove a
   single language's translation or an entire key, add new languages, and watch
   per-language coverage update.

Storage is **SQLite** for now (the "keep SQL for the time being" step). The
Redis/CDN caching layer from the full architecture is intentionally omitted for
a zero-setup local run; the SQL-based bundle versioning that drives cache
invalidation is still in place (see ETags on the Read API).

## Requirements

- **Node.js 12.13.0+** (project is pinned and written for Node 12)
- **React 16.8.6** (pinned, with react-scripts 3.4.4 and react-i18next 11)

> `better-sqlite3` is a native module, so the first `npm install` in `server/`
> compiles it. On Node 12 the matching prebuilt binary is used automatically; if
> your machine builds from source instead, you'll need standard build tools
> (Python, make, a C++ compiler).

## Running it

Open two terminals.

**1. Backend (port 4000)**

```bash
cd server
npm install
npm start
# -> seeds localclarity.db on first run, then:
# LocalClarity i18n API listening on http://localhost:4000
```

**2. Frontend (port 3000)**

```bash
cd client
npm install
npm start
# opens http://localhost:3000  (CRA proxies /api -> http://localhost:4000)
```

Then: edit something on **Editor**, go to **Content**, hit **↻ Refresh** to see
it update.

Reset the database any time with `cd server && npm run reset-db`.

## Project layout

```
localclarity-i18n/
├── server/
│   ├── schema.sql        SQLite schema (keys, translations, languages, history, bundle_versions)
│   ├── seed.json         real LocalClarity keys across en / pt / es (some gaps, one interpolated)
│   ├── db.js             opens SQLite, applies schema, seeds on first run
│   ├── server.js         Express: Read API + Admin CRUD
│   └── package.json
└── client/
    ├── public/index.html
    └── src/
        ├── i18n.js       react-i18next + http-backend -> /api/i18n/{{lng}}/{{ns}}
        ├── api.js        fetch helpers
        ├── App.js        two-route shell (Content / Editor)
        ├── pages/ViewerPage.js
        ├── pages/EditorPage.js
        └── styles.css
```

## API reference

Read plane (what react-i18next calls):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/i18n/:lng/:ns` | Flat published bundle `{ "10010": "1 Star" }`, with ETag |

Admin plane (CRUD):

| Method | Path | Purpose |
|---|---|---|
| GET    | `/api/admin/languages` | List languages |
| POST   | `/api/admin/languages` | Add a language `{ code, name }` |
| GET    | `/api/admin/keys?namespace=common&q=` | Keys with all languages (search optional) |
| POST   | `/api/admin/keys` | Create key (id = `MAX(id)+1`) `{ description, translations }` |
| PUT    | `/api/admin/keys/:id` | Update a key's description |
| DELETE | `/api/admin/keys/:id` | Delete a key + all its translations |
| PUT    | `/api/admin/translations/:keyId/:lng` | Upsert one language value `{ value }` |
| DELETE | `/api/admin/translations/:keyId/:lng` | Remove one language value |
| GET    | `/api/admin/keys/:id/history` | Change history for a key |
| GET    | `/api/admin/coverage` | Per-language translated/total/percent |

## Notes on the data model

- **Existing numeric keys are preserved.** New keys are assigned server-side as
  `MAX(id)+1` — no key-increment rule is inferred.
- **A missing translation is an absent row, never an empty string.** That's what
  lets react-i18next's `fallbackLng` resolve cleanly to English.
- **Every write bumps a `bundle_versions` counter** for `(language, namespace)`,
  which feeds the Read API's ETag — the hook for CDN/Redis caching later with no
  code change.
- Interpolation uses i18next's `{{var}}` tokens (e.g. key `30823`).
