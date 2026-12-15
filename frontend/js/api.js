// Change this to your Railway backend URL when deployed
const API_BASE = 'https://2026wavernrs-production.up.railway.app/api';

function getToken() { return localStorage.getItem('token'); }
function getUser() {
  const u = localStorage.getItem('user');
  if (!u) return null;
  // A half-written or hand-edited value used to throw here and take the whole
  // shell down with it. Treat it as logged out instead.
  try { return JSON.parse(u); } catch (_) { return null; }
}
function isLoggedIn() { return !!getToken(); }

function _clearAuthStorage() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('wv_site_access');
  localStorage.removeItem('wv_roles');
  sessionStorage.removeItem('admin_pw');
  sessionStorage.removeItem('wv_is_admin');
  sessionStorage.removeItem('wv_is_mod');
  sessionStorage.removeItem('wv_is_archiver');
  sessionStorage.removeItem('wv_can_at');
  sessionStorage.removeItem('wv_review_none');
  sessionStorage.removeItem('mod_reauth_ok');
}

function logout() {
  _clearAuthStorage();
  window.location.href = '/login';
}

// Sessions don't expire anymore, but a token can still stop working — one
// issued before that change (those carry a 30-day expiry), or any token after
// JWT_SECRET is rotated. When that happens the server tags the 401 with a
// token_* code. Without this the dead token stayed in localStorage and every
// page just showed a raw "Invalid token" error forever; instead, clear it and
// send the user to log in once, which mints a token that never expires.
function _handleAuthFailure(res, data) {
  if (res.status !== 401) return;
  const code = data && data.code;
  if (!code || String(code).indexOf('token_') !== 0) return; // not a session problem
  if (!getToken()) return;                                   // nothing to clear
  _clearAuthStorage();
  if (typeof updateNav === 'function') { try { updateNav(); } catch (_) {} }
  // Already on the login page? Just clear — don't bounce in a loop.
  if (location.pathname.endsWith('/login')) return;
  const reason = code === 'token_expired' ? 'expired' : 'invalid';
  location.href = '/login?session=' + reason +
    '&next=' + encodeURIComponent(location.pathname + location.search);
}

// Outages can arrive as a whole error page in the message; show one line instead.
const BUSY_MSG = 'wavernrs is having problems rn...give it a minute and try again';
function friendlyError(msg, status, fallback) {
  const m = typeof msg === 'string' ? msg.trim() : '';
  if (status === 503 || status === 502 || status === 504) return BUSY_MSG;
  if (!m) return `${fallback || 'something went wrong'} (${status})`;
  if (/<\/?(html|head|body|div|span|title)\b/i.test(m) || m.length > 300) return BUSY_MSG;
  // database and gateway trouble should never be shown in its raw form
  if (/cloudflare|error code 5\d\d|connection timed out|schema cache|PGRST\d+|database is busy|could not query the database|fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|upstream|statement timeout|canceling statement|Connection terminated|AbortError|was aborted|(column|relation|function) \S+ does not exist/i.test(m)) return BUSY_MSG;
  return m;
}
window.WV_BUSY_MSG = BUSY_MSG;
// Track whether the API is answering at all, so the shell can say so once
// instead of every page inventing its own way to look broken.
let _apiFails = 0;
function _noteApi(ok) {
  if (ok) { if (_apiFails) { _apiFails = 0; window.dispatchEvent(new CustomEvent('wv-api-ok')); } return; }
  _apiFails++;
  if (_apiFails === 2) window.dispatchEvent(new CustomEvent('wv-api-down'));
}
// Only the server being unreachable or broken counts as "down". A 404 for an
// album that was deleted, or a 401 after logging out, is the API working
// correctly, and counting those put an offline banner over a healthy site.
function _noteApiStatus(status) {
  _noteApi(!(status >= 500 || status === 0));
}
window.wvApiHealthy = () => _apiFails < 2;
window.wvIsBusyError = function (e) {
  const m = (e && e.message) || String(e || '');
  return m === BUSY_MSG || /busy|schema cache|PGRST|timed out|Network error|Failed to fetch/i.test(m);
};
// Worth trying again shortly. Everything wvIsBusyError matches is transient by
// definition, so a page that skipped its retry whenever wvIsBusyError was true
// was skipping it in exactly the cases retrying is for.
window.wvIsRetryable = function (e) {
  if (!e || e.navAborted) return false;
  if (e.status && e.status < 500 && e.status !== 429) return false;
  return window.wvIsBusyError(e);
};
// The server may spend up to 45s on a slow query, so aborting at 15 turned a
// response that was still coming into an error. Wait longer, but only once:
// a second attempt usually lands on the server's own cached copy.
const GET_TIMEOUT_MS = 25000;
const GET_RETRIES = 1;

// ── Keeping reads cheap ─────────────────────────────────────────────────────
// The API lives on another origin, so any request that is not a CORS "simple"
// request makes the browser send an OPTIONS preflight and wait for it first.
// A GET carrying Content-Type: application/json is not simple, and that header
// used to go out on every call, so each read cost two round trips. Reads now
// send no Content-Type; only writes do.
function _hasHeader(headers, name) {
  const want = name.toLowerCase();
  return Object.keys(headers).some(k => k.toLowerCase() === want);
}
function _isNativeBody(b) {
  // The browser picks the right Content-Type (with the multipart boundary) for these.
  return (typeof FormData !== 'undefined' && b instanceof FormData) ||
    (typeof Blob !== 'undefined' && b instanceof Blob) ||
    (typeof URLSearchParams !== 'undefined' && b instanceof URLSearchParams) ||
    (typeof ArrayBuffer !== 'undefined' && (b instanceof ArrayBuffer || ArrayBuffer.isView(b))) ||
    (typeof ReadableStream !== 'undefined' && b instanceof ReadableStream);
}
function _plainHeaders(h) {
  if (!h) return {};
  if (typeof Headers !== 'undefined' && h instanceof Headers) { const o = {}; h.forEach((v, k) => { o[k] = v; }); return o; }
  if (Array.isArray(h)) { const o = {}; h.forEach(p => { if (p && p.length >= 2) o[p[0]] = p[1]; }); return o; }
  return { ...h };
}
// A site-access pass (issued while the site is locked) is good for 14 days.
// Once it has expired the server ignores it, but sending it still forces a
// preflight on every request, so leave an expired one at home.
function _siteAccessToken() {
  let t = null;
  try { t = localStorage.getItem('wv_site_access'); } catch (_) { return null; }
  if (!t) return null;
  try {
    const part = t.split('.')[1];
    if (part) {
      const claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
      if (claims && typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) return null;
    }
  } catch (_) {}
  return t;
}
// These endpoints answer with a fresh random pick every time ("surprise me",
// autoplay's pool). Response caches keyed by URL used to hand every click, and
// every visitor, the same pick for up to half an hour, so each call gets a
// throwaway query value that no cache can have seen before.
const _RANDOM_PATH = /^\/(archive\/random|trackers\/pool)\/?(\?|$)/;
function _uncachedPath(path) {
  return path + (path.indexOf('?') >= 0 ? '&' : '?') + '_r=' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

async function _apiOnce(path, options, navGen) {
  const token = getToken();
  const method = String(options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const headers = _plainHeaders(options.headers);
  let body = options.body;
  // Callers stringify their payloads; if a plain object slips through, send it
  // as JSON rather than the string "[object Object]".
  if (body && Object.prototype.toString.call(body) === '[object Object]') body = JSON.stringify(body);
  const isWrite = method !== 'GET' && method !== 'HEAD';
  if (isWrite && !_hasHeader(headers, 'content-type') && !_isNativeBody(body)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const siteAccess = _siteAccessToken();
  if (siteAccess) headers['X-Site-Access'] = siteAccess;

  const url = `${API_BASE}${isGet && _RANDOM_PATH.test(path) ? _uncachedPath(path) : path}`;
  const ctrl = isGet && !options.signal && typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), GET_TIMEOUT_MS) : null;
  const init = { ...options, method, headers, ...(ctrl ? { signal: ctrl.signal } : {}) };
  if (body !== undefined) init.body = body;
  let res;
  try {
    res = await fetch(url, init);
  } catch (e) {
    if (timer) clearTimeout(timer);
    _noteApi(false);
    throw new Error(e && e.name === 'AbortError' ? 'Request timed out' : (e && e.message) || 'Network error');
  }
  if (timer) clearTimeout(timer);

  const data = await res.json().catch(() => ({}));
  _noteApiStatus(res.status);
  // The page that made this request has been navigated away from. Reject so the
  // caller stops cleanly — hanging forever left spinners on screen for good.
  if (navGen !== null && (window._wvNavGen || 0) !== navGen) {
    const err = new Error('Navigated away');
    err.navAborted = true;
    throw err;
  }
  if (!res.ok) {
    if (navGen !== null) _handleAuthFailure(res, data);
    const err = new Error(friendlyError(data.error, res.status));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// A card tap can start the album request before the router swaps pages.
// Keep a single, short-lived response, scoped to the same signed-in visitor.
let _warmAlbum = null;
function wvWarmAlbum(id) {
  if (!/^[a-f0-9-]{36}$/i.test(id) || navigator.connection?.saveData) return;
  const path='/albums/'+id, now=Date.now();
  if (_warmAlbum?.path===path && _warmAlbum.until>now) return;
  const slot={path, token:getToken(), access:_siteAccessToken(), until:now+6000};
  _warmAlbum=slot;
  slot.pending=_apiOnce(path,{},null).catch(()=>null);
  setTimeout(()=>{ if(_warmAlbum===slot)_warmAlbum=null; },6100);
}

async function api(path, options = {}) {
  const navGen = window._wvNavGen || 0;
  const isGet = !options.method || String(options.method).toUpperCase() === 'GET';
  if (isGet && _warmAlbum?.path===path && !Object.keys(options).length) {
    const slot=_warmAlbum;
    _warmAlbum=null;
    if (slot.until>Date.now() && slot.token===getToken() && slot.access===_siteAccessToken()) {
      const data=await slot.pending;
      if (navGen!==(window._wvNavGen||0)) throw Object.assign(Error('Navigated away'),{navAborted:true});
      if (data?.id && slot.token===getToken() && slot.access===_siteAccessToken()) return data;
    }
  }
  // Only reads are retried. Replaying a write because the answer was slow can
  // create the same thing twice.
  const tries = isGet ? GET_RETRIES + 1 : 1;
  let lastErr;
  for (let attempt = 0; attempt < tries; attempt++) {
    try { return await _apiOnce(path, options, navGen); }
    catch (e) {
      lastErr = e;
      if (e && e.navAborted) throw e;
      if ((window._wvNavGen || 0) !== navGen) throw e;
      if (attempt === tries - 1 || !window.wvIsRetryable(e)) throw e;
      await new Promise(r => setTimeout(r, 700));
    }
  }
  throw lastErr;
}

async function apiUpload(path, formData, method = 'POST') {
  const token = getToken();
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const siteAccess = _siteAccessToken();
  if (siteAccess) headers['X-Site-Access'] = siteAccess;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    _handleAuthFailure(res, data);
    throw new Error(friendlyError(data.error, res.status, 'Upload failed'));
  }
  return data;
}

// Smart nav search: search in-place if already on search page, else navigate
function navSearch(q) {
  if (!q || q.length < 2) return;
  // Check both that doSearch exists AND that we're actually on the search page
  // (doSearch stays defined globally after SPA navigation away from search.html)
  if (typeof doSearch === 'function' && location.pathname.endsWith('/search')) {
    // Already on the search page — update URL and run search in-place
    const u = new URL(location.href);
    u.searchParams.set('q', q);
    history.pushState(null, '', u);
    const el = document.getElementById('search-q');
    if (el) el.value = q;
    doSearch(q);
  } else {
    navigate('/search?q=' + encodeURIComponent(q));
  }
}

// ── Cover image auto-retry for IA CDN propagation delay ──────────────────────
// Internet Archive's CDN takes 1-3 min to make newly uploaded images available.
// Cover <img> tags should use onerror="this.style.opacity=0" so they stay in
// the DOM for this retry logic to work.
// Call wireIACoverRetry(imgEl) after injecting covers to wire up auto-reload.
function wireIACoverRetry(imgEl) {
  if (!imgEl || imgEl.dataset.iaRetry) return;
  imgEl.dataset.iaRetry = '0';

  function _showProcessing() {
    var parent = imgEl.parentElement;
    if (!parent || parent.querySelector('.ia-processing-label')) return;
    var lbl = document.createElement('div');
    lbl.className = 'ia-processing-label';
    lbl.style.cssText = [
      'position:absolute', 'inset:0', 'display:flex', 'flex-direction:column',
      'align-items:center', 'justify-content:center', 'gap:6px',
      'background:rgba(0,0,0,0.38)', 'backdrop-filter:blur(2px)',
      '-webkit-backdrop-filter:blur(2px)', 'z-index:3', 'pointer-events:none',
      'border-radius:inherit',
    ].join(';');
    lbl.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="1.8" style="animation:ia-spin 1.4s linear infinite">' +
        '<path d="M21 12a9 9 0 1 1-6.22-8.56"/>' +
      '</svg>' +
      '<span style="font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:rgba(255,255,255,0.82);text-align:center;line-height:1.2;padding:0 6px;">Image<br>Processing</span>';
    parent.appendChild(lbl);
    // Inject the spin keyframes once
    if (!document.getElementById('ia-spin-style')) {
      var s = document.createElement('style');
      s.id = 'ia-spin-style';
      s.textContent = '@keyframes ia-spin{to{transform:rotate(360deg)}}';
      document.head.appendChild(s);
    }
  }

  function _hideProcessing() {
    var parent = imgEl.parentElement;
    if (!parent) return;
    var lbl = parent.querySelector('.ia-processing-label');
    if (lbl) lbl.remove();
  }

  imgEl.addEventListener('error', function() {
    var attempts = +(imgEl.dataset.iaRetry || 0);
    if (attempts >= 10) return; // give up after 5 min
    imgEl.dataset.iaRetry = String(attempts + 1);
    _showProcessing();
    setTimeout(function() {
      if (!document.contains(imgEl)) return;
      imgEl.onload = function() {
        imgEl.style.opacity = '1';
        _hideProcessing();
      };
      imgEl.src = imgEl.src.split('?')[0] + '?r=' + (attempts + 1);
    }, 30000); // retry every 30 s
  });

  // If the image is already broken on wire-up (e.g. loaded before script ran)
  if (imgEl.complete && imgEl.naturalWidth === 0 && imgEl.src) {
    imgEl.dispatchEvent(new Event('error'));
  }
}

// ── Cover gradient art (seeded by title string) ──────────────────────
function coverHues(seed) {
  let h = 0;
  const s = seed || '';
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  const hue1 = Math.abs(h) % 360;
  const hue2 = (hue1 + 40 + (Math.abs(h >> 4) % 80)) % 360;
  return {
    h1: hue1, s1: 55 + (Math.abs(h >> 7) % 25), l1: 38 + (Math.abs(h >> 13) % 12),
    h2: hue2, s2: 50 + (Math.abs(h >> 11) % 30), l2: 22 + (Math.abs(h >> 17) % 14),
  };
}
function coverGradient(seed) {
  const c = coverHues(seed || '');
  return `linear-gradient(135deg, hsl(${c.h1},${c.s1}%,${c.l1}%) 0%, hsl(${c.h2},${c.s2}%,${c.l2}%) 100%)`;
}

// ── Extract dominant hues from an actual cover image via canvas ────────────
// callback(colors, fromImage) — fromImage=true when colors came from actual pixels,
// false when falling back to the seed hash (CORS blocked, load error, etc.)
function extractCoverHues(coverUrl, seed, callback) {
  if (!coverUrl) { callback(coverHues(seed), false); return; }

  var img = new Image();
  img.crossOrigin = 'anonymous';
  // Read pixels through the image CDN: R2 and Internet Archive send no CORS
  // header, which taints the canvas and silently fell back to a hue hashed
  // from the title (a purple cover came out green). The CDN allows any origin.
  var src = typeof wvImg === 'function' ? wvImg(coverUrl, 64) : coverUrl;
  img.onload = function() {
    try {
      var SIZE = 48;
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, SIZE, SIZE);
      var data = ctx.getImageData(0, 0, SIZE, SIZE).data;

      var colorful = [];
      for (var i = 0; i < data.length; i += 4) {
        var r = data[i], g = data[i + 1], b = data[i + 2];
        var max = Math.max(r, g, b), min = Math.min(r, g, b);
        var lum = (max + min) / 2;
        if (lum < 20 || lum > 235) continue; // skip very dark / very light
        var chroma = max - min;
        if (chroma < 28) continue; // skip greys
        var h;
        if (max === r)      h = 60 * (((g - b) / chroma + 6) % 6);
        else if (max === g) h = 60 * ((b - r) / chroma + 2);
        else                h = 60 * ((r - g) / chroma + 4);
        colorful.push({ h: Math.round(h), sat: chroma / max });
      }

      if (colorful.length < 5) { callback(coverHues(seed), false); return; }

      colorful.sort(function(a, b) { return b.sat - a.sat; });
      var top = colorful.slice(0, Math.max(6, Math.floor(colorful.length * 0.3)));

      var h1 = _circularMeanHue(top.slice(0, Math.ceil(top.length / 2)).map(function(c) { return c.h; }));

      // h2: look for a meaningfully different hue; otherwise offset h1 by 80
      var distant = top.filter(function(c) {
        var d = Math.abs(c.h - h1);
        return Math.min(d, 360 - d) > 40;
      });
      var h2 = distant.length >= 3
        ? _circularMeanHue(distant.slice(0, Math.ceil(distant.length / 2)).map(function(c) { return c.h; }))
        : (h1 + 80) % 360;

      callback({ h1: h1, s1: 80, l1: 52, h2: h2, s2: 75, l2: 46 }, true);
    } catch (e) {
      // SecurityError from CORS-blocked canvas — fall back to seed, flag as not from image
      callback(coverHues(seed), false);
    }
  };
  img.onerror = function() { callback(coverHues(seed), false); };
  img.src = src;
}

function _circularMeanHue(hues) {
  if (!hues.length) return 0;
  var sinSum = 0, cosSum = 0;
  for (var i = 0; i < hues.length; i++) {
    var rad = hues[i] * Math.PI / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  return Math.round(((Math.atan2(sinSum, cosSum) * 180 / Math.PI) + 360) % 360);
}

// Render a cover art div — seed = title string, size = px number, opts = { label, badge, radius, pct }
// pct=true makes it 100% × 100% (for use inside a padding-top:100% wrapper)
// ── Image CDN ──────────────────────────────────────────────────────────────
// Every cover is a full-size upload on Internet Archive, which redirects and
// serves slowly. wsrv.nl fetches it once, resizes it, converts to webp and
// caches it on a real CDN. Only remote http(s) images are wrapped; our own
// files, data: URIs and already-wrapped URLs pass through untouched.
const WV_IMG_STEPS = [64, 96, 128, 160, 240, 320, 480, 640, 960, 1280];
function wvImgSize(px) {
  const want = Math.max(32, Math.ceil(px || 0));
  for (const s of WV_IMG_STEPS) if (s >= want) return s;
  return 1280;
}
function wvImg(url, w, opts) {
  opts = opts || {};
  const u = String(url || '').trim();
  if (!/^https?:\/\//i.test(u)) return u;
  if (/^https?:\/\/wsrv\.nl\//i.test(u)) return u;
  try { if (new URL(u).origin === location.origin) return u; } catch (_) { return u; }
  const size = wvImgSize(w || 320);
  let q = 'https://wsrv.nl/?url=' + encodeURIComponent(u) + '&w=' + size + (opts.square === false ? '' : '&h=' + size + '&fit=cover') + '&output=webp&q=' + (opts.q || 82) + '&il';
  // Animated covers keep every frame instead of freezing on the first one.
  if (/\.gif(\?|#|$)/i.test(u) || opts.animated) q += '&n=-1';
  return q;
}
window.wvImg = wvImg;
window.wvImgSize = wvImgSize;

function _wvFileName(title, url, fallback) {
  const ext = (String(url || '').split('?')[0].split('/').pop().match(/\.([a-z0-9]{2,5})$/i) || [])[1] || 'mp3';
  return ((String(title || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim()) || fallback) + '.' + ext.toLowerCase();
}
function _wvSaveBlob(blob, name) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(href); a.remove(); }, 60000);
}
function _wvHost(u) { try { return new URL(u).hostname.replace(/^pub-[a-z0-9]+\.r2\.dev$/, 'r2').slice(0, 24); } catch (_) { return 'bad'; } }
function _wvWhy(why, e) { if (!/^fetch\./.test(why)) return why; const m = /^HTTP (\d+)/.exec((e && e.message) || ''); return why + '.' + (m ? m[1] : 'net'); }
// Files are fetched through a small Cloudflare relay: archive.org sends no
// CORS headers, and Cloudflare bandwidth is free where the API's is not.
const WV_DL = 'https://wavernrs-dl.oldmn123456.workers.dev/f';
function _wvRelay(url, name) { return WV_DL + '?u=' + encodeURIComponent(url) + (name ? '&n=' + encodeURIComponent(name) : ''); }
function _wvFrame(url) {
  const f = document.createElement('iframe');
  f.style.display = 'none'; f.src = url;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 120000);
}
function _wvFallback(url, why) { _wvFrame(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'why=' + encodeURIComponent(why || 'unknown')); }
function _wvToast(msg, kind) { if (typeof window.wvToast === 'function') window.wvToast(msg, kind); }
async function _wvFetchFile(url) {
  try {
    const viaRelay = await fetch(_wvRelay(url), { mode: 'cors', credentials: 'omit' });
    if (viaRelay.ok) return viaRelay;
  } catch (_) {}
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}
// When the browser can't build a zip, the songs still download one at a time
// through the relay, so nothing falls back to the API.
function _wvEach(list, pad) {
  _wvToast('downloading ' + list.length + ' song' + (list.length === 1 ? '' : 's') + ' one by one...');
  list.forEach((t, i) => setTimeout(() => _wvFrame(_wvRelay(t.ia_url, String(i + 1).padStart(pad, '0') + ' - ' + _wvFileName(t.title, t.ia_url, 'track ' + (i + 1)))), i * 1200));
}
let _wvZip = null;
function _wvLoadZip() { if (!_wvZip) _wvZip = import('https://cdn.jsdelivr.net/npm/client-zip@2.4.5/index.js').catch(e => { _wvZip = null; throw e; }); return _wvZip; }
async function wvDownloadTrack(id) {
  const back = API_BASE + '/tracks/' + encodeURIComponent(id) + '/download';
  let why = 'meta', t = null;
  try {
    t = await api('/tracks/' + encodeURIComponent(id));
    if (!t || !t.ia_url) throw new Error('no file');
    _wvToast('downloading ' + (t.title || 'song') + '...');
    why = 'fetch.' + _wvHost(t.ia_url);
    const r = await _wvFetchFile(t.ia_url);
    why = 'blob';
    _wvSaveBlob(await r.blob(), _wvFileName(t.title, t.ia_url, 'track'));
  } catch (e) {
    if (t && t.ia_url) _wvFrame(_wvRelay(t.ia_url, _wvFileName(t.title, t.ia_url, 'track')));
    else _wvFallback(back, _wvWhy(why, e));
  }
}
async function wvDownloadComp(id) {
  const back = API_BASE + '/albums/' + encodeURIComponent(id) + '/download';
  let started = false, why = 'meta', list = null, pad = 2;
  try {
    const a = await api('/albums/' + encodeURIComponent(id));
    list = ((a && a.album_tracks) || []).slice().sort((x, y) => (x.position || 0) - (y.position || 0))
      .map(x => x.tracks || x).filter(t => t && t.ia_url);
    if (!list.length) throw new Error('no files');
    pad = String(list.length).length < 2 ? 2 : String(list.length).length;
    why = 'lib';
    const { downloadZip } = await _wvLoadZip();
    why = 'fetch.' + _wvHost(list[0].ia_url);
    await _wvFetchFile(list[0].ia_url).then(r => r.body && r.body.cancel && r.body.cancel()).catch(e => { throw e; });
    started = true;
    why = 'zip.' + list.length;
    _wvToast('zipping ' + list.length + ' song' + (list.length === 1 ? '' : 's') + ' from ' + (a.title || 'this comp') + '...');
    async function* files() {
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        try { yield { name: String(i + 1).padStart(pad, '0') + ' - ' + _wvFileName(t.title, t.ia_url, 'track ' + (i + 1)), input: await _wvFetchFile(t.ia_url) }; } catch (_) {}
      }
    }
    const blob = await downloadZip(files()).blob();
    why = 'save.' + Math.round(blob.size / 1048576);
    _wvSaveBlob(blob, ((String((a && a.title) || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim()) || 'comp') + '.zip');
  } catch (e) {
    if (started) _wvToast('couldnt finish the zip, trying another way', 'error');
    if (list && list.length) _wvEach(list, pad);
    else _wvFallback(back, _wvWhy(why, e));
  }
}
window.wvDownloadTrack = wvDownloadTrack;
window.wvDownloadComp = wvDownloadComp;
document.addEventListener('click', function (e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target && e.target.closest && e.target.closest('a[href]');
  if (!a) return;
  const m = /\/api\/(tracks|albums)\/([0-9a-zA-Z_-]+)\/download(?:$|\?)/.exec(a.getAttribute('href') || '');
  if (!m || (a.getAttribute('href') || '').indexOf(API_BASE) !== 0) return;
  e.preventDefault();
  if (m[1] === 'tracks') wvDownloadTrack(m[2]); else wvDownloadComp(m[2]);
});

function coverHTML(seed, size, opts) {
  opts = opts || {};
  const bg = opts.coverUrl
    ? `url('${wvImg(opts.coverUrl, opts.pct ? 480 : (size * (window.devicePixelRatio || 1)))}') center/cover no-repeat, ${coverGradient(seed)}`
    : coverGradient(seed);
  const isPct = opts.pct;
  const r = opts.radius != null ? opts.radius : (size >= 180 ? 18 : size >= 80 ? 12 : 8);
  const fontSize = isPct ? 18 : Math.max(11, size * 0.14);
  const pad = isPct ? 12 : Math.max(8, size * 0.06);
  const sizeCSS = isPct
    ? 'position:absolute;inset:0;width:100%;height:100%;'
    : `width:${size}px;height:${size}px;flex-shrink:0;`;

  const gloss = `<div aria-hidden style="position:absolute;inset:0;background:radial-gradient(120% 120% at 30% 20%,rgba(255,255,255,0.22) 0%,rgba(255,255,255,0) 45%),radial-gradient(80% 80% at 80% 90%,rgba(0,0,0,0.28) 0%,rgba(0,0,0,0) 60%);pointer-events:none;"></div>`;
  const badgeEl = opts.badge
    ? `<div style="position:absolute;top:8px;left:8px;padding:2px 8px;background:rgba(255,255,255,0.2);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:rgba(255,255,255,0.96);font-size:9px;font-weight:700;letter-spacing:0.06em;border-radius:4px;text-transform:uppercase;">${escHtml(opts.badge)}</div>`
    : '';
  const labelEl = opts.label
    ? `<div style="position:absolute;inset:0;display:flex;align-items:flex-end;padding:${pad}px;color:rgba(255,255,255,0.96);font-size:${fontSize}px;font-weight:800;line-height:1.05;letter-spacing:-0.02em;text-shadow:0 2px 6px rgba(0,0,0,0.5);background:linear-gradient(180deg,transparent 50%,rgba(0,0,0,0.45) 100%);text-transform:uppercase;pointer-events:none;"><span style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escHtml(opts.label)}</span></div>`
    : '';

  return `<div style="${sizeCSS}border-radius:${r}px;background:${bg};position:relative;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.18),inset 0 0 0 0.5px rgba(255,255,255,0.15);">${gloss}${badgeEl}${labelEl}</div>`;
}

// Archive comps store a display-only artist name, and the archive groups those
// names by a normalized key so every spelling lands on one page. This MUST stay
// in step with backend/utils/artistName.js — if the two drift, links here point
// at artist pages the server doesn't think exist.
function archiveArtistSlug(name) {
  var key = String(name == null ? '' : name)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')   // drop accent marks
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  if (!key) key = _wvUnicodeArtistKey(name);
  return key ? key.replace(/ /g, '-') : '';
}
var _WV_NON_NAME = null;
try { _WV_NON_NAME = new RegExp('[^\\p{L}\\p{N}\\p{Extended_Pictographic}]+', 'gu'); } catch (_) {}
function _wvUnicodeArtistKey(name) {
  if (!_WV_NON_NAME) return '';
  var s = String(name == null ? '' : name);
  try { s = s.normalize('NFKC'); } catch (_) {}
  return s.toLowerCase().replace(_WV_NON_NAME, ' ').trim().replace(/\s+/g, ' ');
}

window.wvFeatNames = (function () {
  var FEAT_RE = /(?:[(\[](?:feat\.?|ft\.?|featuring|with)|\s(?:feat\.?|ft\.?|featuring))\s+([^)\]]+)/gi;
  var FEAT_GATE = /(\s|[(\[])(feat\.?|ft\.?|featuring)\s|[(\[]with\s/i;
  var FEAT_SPLIT = /\s*(?:,\s*and\s+|,|&|\+|\s+x\s+|\s+and\s+|\s+_\s+|\/)\s*/i;
  var FEAT_SKIP = /(remix|prod|version|edit|demo|remaster|intro|outro|live|bonus|instrumental)/i;
  var ALIAS = { ye: 'kanyewest', kanye: 'kanyewest', yeezy: 'kanyewest', traviscott: 'travisscott', aaprocky: 'asaprocky', aapferg: 'asapferg', '2chains': '2chainz' };
  function featKey(n) {
    var k = String(n || '').replace(/\$/g, 's').replace(/&/g, 'and').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    return ALIAS[k] || k;
  }
  return function (title) {
    title = String(title || '');
    if (!FEAT_GATE.test(title)) return [];
    var out = [], seen = {}, re = new RegExp(FEAT_RE.source, 'gi'), m;
    while ((m = re.exec(title))) {
      m[1].replace(/tyler,\s*the\s+creator/gi, 'Tyler The Creator').split(FEAT_SPLIT).forEach(function (raw) {
        var x = raw.replace(/^[\s.-]+|[\s.-]+$/g, '').replace(/^(?:and|with)\s+/i, '');
        if (/^<[@#!]/.test(x)) return;
        if (x.length < 2 || x.length > 40 || FEAT_SKIP.test(x)) return;
        var k = featKey(x);
        if (!k || k === 'kanyewest' || seen[k]) return;
        seen[k] = 1;
        out.push({ name: x, key: k });
      });
    }
    return out;
  };
})();

// A comp made of other people's edits is a playlist: the comp stays credited to
// whoever put it together, and each track goes to the editor named at the end of
// its title, e.g. "A Star Is Born (Santino)". Returns one {title, credit} per
// track (null where a title names nobody), or null when the album is not a playlist.
var _WV_NOT_CREDIT = /\b(feat|ft|featuring|prod|produced|remix|mix|edit|version|vers|demo|remaster|remastered|live|intro|outro|interlude|skit|instrumental|acapella|cappella|reprise|part|pt|leak|leaked|snippet|og|cdq|hq|lq|extended|clean|explicit|original|alt|alternate|session|sessions|freestyle|bonus|deluxe|cover|vocals?|stems?|reference|ref|throwaway|unreleased|verse|chorus|hook|beat|sample|slowed|reverb|sped|radio|album|single|ep|mixtape|edition|extension|pack|mode|cut|take|with|w\/|vs|v\d(?:\.\d+)?|\d{2,4})\b/i;
var _WV_SOFT_WORD = /\b(and|the|of|a|in|on|to|my|your|me|you|it|is|x)\b/i;
function wvEditCredits(titles, creator) {
  var list = (titles || []).map(function (t) {
    var m = String(t || '').match(/^(.*\S)\s*\(([^()]{2,120})\)\s*$/);
    if (!m) return null;
    var names = m[2].trim();
    if (_WV_NOT_CREDIT.test(names)) return null;
    if (!/[,&]/.test(names) && names.split(/\s+/).length > 4) return null;
    if (_WV_SOFT_WORD.test(names.replace(/\s*(,|&)\s*/g, ' '))) {
      var parts = names.split(/\s*(?:,|&)\s*/);
      if (parts.length < 2 || parts.some(function (p) { return !p || p.split(/\s+/).length > 3; })) return null;
    }
    return { title: m[1].trim(), credit: names };
  });
  var hits = list.filter(Boolean);
  if (hits.length < 3 || hits.length < list.length * 0.6) return null;
  var ck = archiveArtistSlug(creator || '');
  var others = hits.filter(function (h) { return archiveArtistSlug(h.credit) !== ck; });
  if (!others.length) return null;
  return list;
}
function wvAlbumCredits(album) {
  if (!album) return null;
  var ts = (album.album_tracks || album.tracks || []).map(function (x) { return (x && x.tracks) || x; });
  var r = wvEditCredits(ts.map(function (t) { return t && t.title; }), album.archive_artist_name || (album.artists && album.artists.display_name));
  if (!r) return null;
  var map = {};
  ts.forEach(function (t, i) { if (t && r[i]) map[t.id] = r[i]; });
  return map;
}
function wvCreditLinks(credit) {
  return String(credit || '').split(/(\s*(?:,|&)\s*)/).map(function (part) {
    if (/^\s*(?:,|&)\s*$/.test(part) || !part.trim()) return escHtml(part);
    return '<a href="/archive-artist?a=' + encodeURIComponent(archiveArtistSlug(part)) + '" onclick="event.stopPropagation()" style="color:inherit;">' + escHtml(part) + '</a>';
  }).join('');
}

// Escape HTML helper (shared across pages)
function escHtml(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Format numbers nicely
function fmtNum(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n?.toString() || '0';
}

// Format seconds to m:ss
function fmtTime(s) {
  if (isNaN(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

// Time ago
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function _escMsg(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showAlert(containerId, message, type = 'error') {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = `<div class="alert alert-${type}">${_escMsg(message)}</div>`;
}

function clearAlert(containerId) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = '';
}
