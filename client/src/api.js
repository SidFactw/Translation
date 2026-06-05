// Thin fetch wrappers around the backend. CRA's "proxy" forwards /api to :4000.

function toJson(res) {
  if (res.ok) return res.json();
  return res.json().then(function (e) { return Promise.reject(e); });
}

export function getBundle(lng) {
  // bypass any HTTP cache so edits show immediately after a refresh
  return fetch('/api/i18n/' + lng + '/common', { cache: 'no-store' }).then(toJson);
}

export function getLanguages() {
  return fetch('/api/admin/languages').then(toJson);
}

export function addLanguage(body) {
  return fetch('/api/admin/languages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(toJson);
}

export function getKeys(q) {
  var url = '/api/admin/keys?namespace=common';
  if (q) url += '&q=' + encodeURIComponent(q);
  return fetch(url).then(toJson);
}

export function createKey(body) {
  return fetch('/api/admin/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(toJson);
}

export function updateTranslation(keyId, lng, value) {
  return fetch('/api/admin/translations/' + keyId + '/' + lng, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: value })
  }).then(toJson);
}

export function deleteTranslation(keyId, lng) {
  return fetch('/api/admin/translations/' + keyId + '/' + lng, { method: 'DELETE' }).then(toJson);
}

export function deleteKey(keyId) {
  return fetch('/api/admin/keys/' + keyId, { method: 'DELETE' }).then(toJson);
}

export function getCoverage() {
  return fetch('/api/admin/coverage').then(toJson);
}
