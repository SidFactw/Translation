import React, { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { getLanguages, getBundle } from '../api';

// A few real keys to show live react-i18next rendering via t()
var PREVIEW_KEYS = ['12377', '13750', '13723', '10523', '13204', '30816'];

export default function ViewerPage() {
  var t = useTranslation('common').t;
  var langState = useState([]); var languages = langState[0]; var setLanguages = langState[1];
  var lngState = useState('en'); var lng = lngState[0]; var setLng = lngState[1];
  var bundleState = useState({}); var bundle = bundleState[0]; var setBundle = bundleState[1];
  var enState = useState({}); var enBundle = enState[0]; var setEnBundle = enState[1];
  var loadingState = useState(false); var loading = loadingState[0]; var setLoading = loadingState[1];

  useEffect(function () {
    getLanguages().then(setLanguages).catch(function () {});
    getBundle('en').then(setEnBundle).catch(function () {});
  }, []);

  var load = useCallback(function (code) {
    setLoading(true);
    Promise.all([i18n.changeLanguage(code), getBundle(code)])
      .then(function (r) { setBundle(r[1]); })
      .catch(function () {})
      .then(function () { setLoading(false); });
  }, []);

  useEffect(function () { load(lng); }, [lng, load]);

  function refresh() {
    i18n.reloadResources()
      .then(function () { return Promise.all([getBundle('en'), getBundle(lng)]); })
      .then(function (r) { setEnBundle(r[0]); setBundle(r[1]); });
  }

  var current = null;
  for (var i = 0; i < languages.length; i++) { if (languages[i].code === lng) current = languages[i]; }
  var currentName = current ? current.name : lng;
  var isRtl = current && current.direction === 'rtl';

  // union of keys (english is the reference set)
  var keyset = {};
  Object.keys(enBundle).forEach(function (k) { keyset[k] = 1; });
  Object.keys(bundle).forEach(function (k) { keyset[k] = 1; });
  var keys = Object.keys(keyset).sort(function (a, b) { return Number(a) - Number(b); });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="display">Content</h1>
          <p className="sub">Live translations served by the Read API and rendered through react-i18next. Switch language to see each string; missing entries fall back to English.</p>
        </div>
        <button className="btn ghost" onClick={refresh}>&#8635; Refresh</button>
      </div>

      <div className="lang-switch">
        {languages.map(function (l) {
          return (
            <button
              key={l.code}
              className={'chip' + (l.code === lng ? ' on' : '')}
              onClick={function () { setLng(l.code); }}
            >
              {l.name} <span className="chip-code">{l.code}</span>
            </button>
          );
        })}
      </div>

      <div className="preview-grid">
        {PREVIEW_KEYS.map(function (k) {
          return (
            <div className="preview-card" key={k}>
              <div className="pc-key">#{k}</div>
              <div className="pc-val" dir={isRtl ? 'rtl' : 'ltr'}>{t(k)}</div>
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="card-head">
          <h2>All content <span className="muted">· {keys.length} keys · {currentName}</span></h2>
          {loading ? <span className="muted">loading…</span> : null}
        </div>
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th style={{ width: 90 }}>Key</th>
                <th>{currentName}</th>
                <th style={{ width: 120 }}>Source</th>
              </tr>
            </thead>
            <tbody>
              {keys.map(function (k) {
                var val = bundle[k];
                var isFallback = (val === undefined);
                return (
                  <tr key={k}>
                    <td className="mono dim">{k}</td>
                    <td dir={isRtl && !isFallback ? 'rtl' : 'ltr'}>{isFallback ? enBundle[k] : val}</td>
                    <td>
                      {isFallback
                        ? <span className="tag fallback">fallback &#8594; en</span>
                        : <span className="tag ok">{lng}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
