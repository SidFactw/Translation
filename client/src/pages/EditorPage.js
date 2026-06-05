import React, { useEffect, useState, useCallback } from 'react';
import {
  getLanguages, getKeys, createKey, updateTranslation,
  deleteTranslation, deleteKey, addLanguage, getCoverage
} from '../api';

export default function EditorPage() {
  var s1 = useState([]); var languages = s1[0]; var setLanguages = s1[1];
  var s2 = useState([]); var rows = s2[0]; var setRows = s2[1];
  var s3 = useState({}); var drafts = s3[0]; var setDrafts = s3[1];   // { keyId: { lng: value } }
  var s4 = useState(''); var search = s4[0]; var setSearch = s4[1];
  var s5 = useState([]); var coverage = s5[0]; var setCoverage = s5[1];
  var s6 = useState(''); var msg = s6[0]; var setMsg = s6[1];

  var loadAll = useCallback(function (q) {
    return Promise.all([getLanguages(), getKeys(q || '')]).then(function (r) {
      var langs = r[0]; var keys = r[1];
      setLanguages(langs);
      setRows(keys);
      var d = {};
      keys.forEach(function (k) {
        d[k.keyId] = {};
        langs.forEach(function (l) {
          d[k.keyId][l.code] = k.translations[l.code] ? k.translations[l.code].value : '';
        });
      });
      setDrafts(d);
    });
  }, []);

  var refreshCoverage = useCallback(function () {
    return getCoverage().then(setCoverage).catch(function () {});
  }, []);

  useEffect(function () { loadAll(''); refreshCoverage(); }, [loadAll, refreshCoverage]);

  function flash(m) { setMsg(m); setTimeout(function () { setMsg(''); }, 2200); }

  function onCell(keyId, lng, val) {
    setDrafts(function (prev) {
      var next = {};
      Object.keys(prev).forEach(function (kid) { next[kid] = prev[kid]; });
      var row = {};
      Object.keys(prev[keyId] || {}).forEach(function (c) { row[c] = prev[keyId][c]; });
      row[lng] = val;
      next[keyId] = row;
      return next;
    });
  }

  function saveRow(row) {
    var keyId = row.keyId;
    var tasks = [];
    languages.forEach(function (l) {
      var draft = (drafts[keyId] && typeof drafts[keyId][l.code] !== 'undefined') ? drafts[keyId][l.code] : '';
      var orig = row.translations[l.code] ? row.translations[l.code].value : '';
      if (draft !== orig) {
        if (String(draft).trim() === '') {
          if (orig) tasks.push(deleteTranslation(keyId, l.code));
        } else {
          tasks.push(updateTranslation(keyId, l.code, draft));
        }
      }
    });
    if (!tasks.length) { flash('No changes for #' + keyId); return; }
    Promise.all(tasks)
      .then(function () { return loadAll(search); })
      .then(refreshCoverage)
      .then(function () { flash('Saved #' + keyId); })
      .catch(function () { flash('Error saving #' + keyId); });
  }

  function removeKey(keyId) {
    if (!window.confirm('Delete key #' + keyId + ' and all its translations?')) return;
    deleteKey(keyId)
      .then(function () { return loadAll(search); })
      .then(refreshCoverage)
      .then(function () { flash('Deleted #' + keyId); })
      .catch(function () { flash('Error deleting #' + keyId); });
  }

  // ---- add new key ----
  var nkState = useState({ description: '', values: {} });
  var nk = nkState[0]; var setNk = nkState[1];
  function onNk(lng, val) {
    setNk(function (prev) {
      var values = {};
      Object.keys(prev.values).forEach(function (c) { values[c] = prev.values[c]; });
      values[lng] = val;
      return { description: prev.description, values: values };
    });
  }
  function addKey() {
    var translations = {};
    Object.keys(nk.values).forEach(function (c) {
      var v = nk.values[c];
      if (v && String(v).trim()) translations[c] = String(v).trim();
    });
    if (!Object.keys(translations).length) { flash('Enter at least one value'); return; }
    createKey({ namespace: 'common', description: nk.description || null, translations: translations })
      .then(function (res) { setNk({ description: '', values: {} }); flash('Added key #' + res.keyId); return loadAll(search); })
      .then(refreshCoverage)
      .catch(function () { flash('Error adding key'); });
  }

  // ---- add new language ----
  var nlState = useState({ code: '', name: '' });
  var nl = nlState[0]; var setNl = nlState[1];
  function addLang() {
    if (!nl.code || !nl.name) { flash('Language code and name required'); return; }
    addLanguage({ code: nl.code.trim(), name: nl.name.trim() })
      .then(function () { setNl({ code: '', name: '' }); flash('Language added'); return loadAll(search); })
      .then(refreshCoverage)
      .catch(function () { flash('Language exists or invalid'); });
  }

  function doSearch(e) { e.preventDefault(); loadAll(search); }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="display">Editor</h1>
          <p className="sub">Add, edit, and remove content for every language. Changes write straight to SQLite and bump the bundle version, so the Content page shows them on Refresh.</p>
        </div>
        {msg ? <span className="flash">{msg}</span> : null}
      </div>

      <div className="coverage">
        {coverage.map(function (c) {
          return (
            <div className="cov" key={c.language}>
              <div className="cov-top"><span className="mono">{c.language}</span><span className="muted">{c.translated}/{c.total} · {c.percent}%</span></div>
              <div className="cov-bar"><div className="cov-fill" style={{ width: c.percent + '%' }} /></div>
            </div>
          );
        })}
      </div>

      {/* Add new key */}
      <div className="card">
        <div className="card-head"><h2>Add content</h2></div>
        <div className="addgrid">
          <input
            className="input"
            placeholder="Description (optional, e.g. 'Action: confirm')"
            value={nk.description}
            onChange={function (e) { setNk({ description: e.target.value, values: nk.values }); }}
          />
          <div className="addvals">
            {languages.map(function (l) {
              return (
                <div className="addval" key={l.code}>
                  <label className="lab">{l.name} <span className="mono dim">{l.code}</span></label>
                  <input
                    className="input"
                    placeholder={'value in ' + l.name}
                    value={nk.values[l.code] || ''}
                    onChange={function (e) { onNk(l.code, e.target.value); }}
                  />
                </div>
              );
            })}
          </div>
          <button className="btn primary" onClick={addKey}>+ Add key</button>
        </div>
      </div>

      {/* Search */}
      <form className="searchbar" onSubmit={doSearch}>
        <input
          className="input"
          placeholder="Search by key, description, or text…"
          value={search}
          onChange={function (e) { setSearch(e.target.value); }}
        />
        <button className="btn" type="submit">Search</button>
        {search ? <button className="btn ghost" type="button" onClick={function () { setSearch(''); loadAll(''); }}>Clear</button> : null}
      </form>

      {/* Edit grid */}
      <div className="card">
        <div className="card-head"><h2>Manage content <span className="muted">· {rows.length} keys</span></h2></div>
        <div className="table-wrap">
          <table className="grid edit">
            <thead>
              <tr>
                <th style={{ width: 80 }}>Key</th>
                <th style={{ width: 160 }}>Description</th>
                {languages.map(function (l) { return <th key={l.code}>{l.name}</th>; })}
                <th style={{ width: 110 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(function (row) {
                return (
                  <tr key={row.keyId}>
                    <td className="mono dim">{row.keyId}</td>
                    <td className="desc">{row.description}</td>
                    {languages.map(function (l) {
                      var v = (drafts[row.keyId] && typeof drafts[row.keyId][l.code] !== 'undefined') ? drafts[row.keyId][l.code] : '';
                      var missing = !(row.translations[l.code]);
                      return (
                        <td key={l.code}>
                          <input
                            className={'cell-input' + (missing ? ' missing' : '')}
                            value={v}
                            dir={l.direction === 'rtl' ? 'rtl' : 'ltr'}
                            onChange={function (e) { onCell(row.keyId, l.code, e.target.value); }}
                          />
                        </td>
                      );
                    })}
                    <td className="actions">
                      <button className="btn sm" onClick={function () { saveRow(row); }}>Save</button>
                      <button className="btn sm danger" onClick={function () { removeKey(row.keyId); }}>Delete</button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr><td colSpan={languages.length + 3} className="empty">No keys match.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="hint">Tip: clear a cell and click <strong>Save</strong> to remove that language's translation (the key stays). Empty cells highlighted are missing translations.</p>
      </div>

      {/* Add language */}
      <div className="card">
        <div className="card-head"><h2>Add language</h2></div>
        <div className="langadd">
          <input className="input sm" placeholder="code (e.g. fr)" value={nl.code} onChange={function (e) { setNl({ code: e.target.value, name: nl.name }); }} />
          <input className="input" placeholder="name (e.g. French)" value={nl.name} onChange={function (e) { setNl({ code: nl.code, name: e.target.value }); }} />
          <button className="btn" onClick={addLang}>+ Add language</button>
        </div>
      </div>
    </div>
  );
}
