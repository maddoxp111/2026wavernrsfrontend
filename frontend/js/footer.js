(function () {
  if (typeof window.wvFooter === 'function') return;

  var DISCORD = 'https://discord.gg/j2jGmw5CZH';
  var SEEN_KEY = 'wv_whatsnew_seen';
  var HIDE_PATHS = /^\/(playlist-builder|upload|login|register|offline|auth-callback|adminpanel|modpanel|archivepanel|archivetrackers|claim)(\.html)?\/?$/;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  var ICON = {
    discord: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.6 5.3A17.6 17.6 0 0 0 15.2 4l-.6 1.1a16.3 16.3 0 0 0-5 0L9 4a17.5 17.5 0 0 0-4.4 1.3C1.8 9.4 1.1 13.4 1.4 17.3a17.8 17.8 0 0 0 5.4 2.7l1.2-1.8c-.7-.2-1.3-.5-1.9-.9l.5-.3a12.6 12.6 0 0 0 10.8 0l.5.3c-.6.4-1.2.7-1.9.9l1.2 1.8a17.7 17.7 0 0 0 5.4-2.7c.4-4.5-.7-8.5-3-12Zm-11 9.6c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1c1 0 1.9 1 1.9 2.1s-.8 2.1-1.9 2.1Zm6.8 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1c1 0 1.9 1 1.9 2.1s-.8 2.1-1.9 2.1Z"/></svg>',
    ext: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
    up: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  };

  var CSS = `
    #wv-footer{overflow:hidden;margin:0;padding:0 4% 8px;font-size:13px;color:var(--text-2)}
    #wv-footer[hidden]{display:none!important}
    .wvf-in{max-width:1300px;margin:auto;border-top:1px solid var(--hair)}
    .wvf-row,.wvf-row nav,.wvf-row a,.wvf-row button{display:flex;align-items:center;gap:8px}
    .wvf-row{padding:15px 0 4px;justify-content:space-between;flex-wrap:wrap}
    .wvf-row nav{gap:4px clamp(14px,2vw,32px);flex-wrap:wrap}
    #wv-footer a,#wv-footer button{min-height:36px;color:inherit;font:inherit;font-weight:550;text-decoration:none;transition:color .18s}
    #wv-footer button{border:0;cursor:pointer;background:none;padding:0 4px}
    #wv-footer .wvf-discord,#wv-footer a:hover,#wv-footer button:hover{color:var(--text)}
    #wv-footer .wvf-discord:hover{color:var(--brand)}
    .wvf-dot{height:6px;width:6px;background:var(--brand);border-radius:50%}
    .wvf-mark{margin:16px 0 -.14em;font-size:clamp(58px,15.5vw,210px);font-weight:900;letter-spacing:-.065em;line-height:.85;text-align:center;user-select:none;pointer-events:none;background:linear-gradient(180deg,color-mix(in srgb,var(--text) 12%,transparent),color-mix(in srgb,var(--text) 2%,transparent));-webkit-background-clip:text;background-clip:text;color:transparent}
    #wv-footer :focus-visible{outline:2px solid var(--brand);outline-offset:2px}
    @media(max-width:700px){.wvf-row nav{width:100%;order:3;justify-content:space-between;gap:4px 10px}.wvf-row{padding:8px 0 0;gap:0}.wvf-mark{margin-top:10px}}
  `;
  function styleOnce() {
    if (document.getElementById('wv-footer-css')) return;
    var s = document.createElement('style');
    s.id = 'wv-footer-css';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function html(){
    return `<div class="wvf-in"><div class="wvf-row">
      <a class="wvf-discord" href="${DISCORD}" target="_blank" rel="noopener noreferrer">${ICON.discord}Join the Discord ${ICON.ext}</a>
      <nav aria-label="Footer">
        <a href="/extras">Extras</a><a href="/about">About</a>
        <a href="/whatsnew" data-wvf-new>What’s new<span class="wvf-dot" hidden></span></a>
        <a href="/status">Status</a><a href="/privacy">Privacy</a>
      </nav>
      <button type="button" data-wvf="top" aria-label="Back to top">Back to top ${ICON.up}</button>
    </div><div class="wvf-mark" aria-hidden="true">wavernrs</div></div>`;
  }

  var el = null, newsLoaded = false, io = null;

  function hiddenFor(loc) {
    var p = (loc.pathname || '/').replace(/\/+$/, '') || '/';
    if (HIDE_PATHS.test(p)) return true;
    if (/^\/lp(\.html)?$/.test(p) && /[?&](id|room)=/.test(loc.search || '')) return true;
    return false;
  }

  function place() {
    var content = document.getElementById('wv-content');
    var view = document.getElementById('view');
    if (!content || !view) return false;
    if (!el) {
      el = document.createElement('footer');
      el.id = 'wv-footer';
      el.setAttribute('role', 'contentinfo');
      el.innerHTML = html();
      el.addEventListener('click', onClick);
    }
    var last = content.querySelector(':scope > .hm-banner') || view;
    if (last.parentNode !== content) {
      if (el.parentNode !== content || content.lastElementChild !== el) content.appendChild(el);
    } else if (last.nextElementSibling !== el) {
      content.insertBefore(el, last.nextSibling);
    }
    return true;
  }

  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-wvf]') : null;
    if (!b) return;
    var act = b.getAttribute('data-wvf');
    if (act === 'theme') {
      if (typeof window.wvOpenThemePicker === 'function') window.wvOpenThemePicker();
      else if (typeof navigate === 'function') navigate('/settings');
    } else if (act === 'search') {
      if (typeof window.wvOpenPalette === 'function') window.wvOpenPalette();
      else if (typeof navigate === 'function') navigate('/search'); else location.href = '/search';
    } else if (act === 'top') {
      var c = document.getElementById('wv-content');
      var rm = false;
      try { rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
      if (c) { try { c.scrollTo({ top: 0, behavior: rm ? 'auto' : 'smooth' }); } catch (_) { c.scrollTop = 0; } }
      try { window.scrollTo(0, 0); } catch (_) {}
      var skip = document.querySelector('#view h1, #view [tabindex="-1"]');
      if (skip && skip.focus) { try { skip.focus({ preventScroll: true }); } catch (_) {} }
    }
  }

  function paintNews(entries) {
    if (!el || !entries || !entries.length) return;
    var latest = entries[0];
    var seen = lsGet(SEEN_KEY) || '';
    var unseen = !!(latest.date && latest.date > seen);
    var box = el.querySelector('#wvf-news');
    var t = el.querySelector('#wvf-news-t');
    if (box && t && latest.title) { t.textContent = latest.title; box.hidden = false; }
    var dot = el.querySelector('[data-wvf-new] .wvf-dot');
    if (dot) dot.hidden = !unseen;
  }

  function loadNews() {
    if (newsLoaded) return;
    newsLoaded = true;
    window.wvFooter.news().then(paintNews).catch(function () {});
  }

  var newsPromise = null;
  function news() {
    if (!newsPromise) {
      newsPromise = fetch('/whatsnew.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        var list = (d && Array.isArray(d.entries)) ? d.entries.filter(function (e) { return e && e.title && e.date; }) : [];
        list.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
        return list;
      }).catch(function () { newsPromise = null; return []; });
    }
    return newsPromise;
  }

  function lazyLoad() {
    if (newsLoaded) return;
    if (!('IntersectionObserver' in window)) { loadNews(); return; }
    if (io) return;
    io = new IntersectionObserver(function (entries) {
      if (entries.some(function (en) { return en.isIntersecting; })) {
        loadNews();
        io.disconnect(); io = null;
      }
    }, { root: document.getElementById('wv-content') || null, rootMargin: '0px 0px 400px 0px' });
    io.observe(el);
  }

  function bleed() {
    var content = document.getElementById('wv-content');
    if (!el || !content || el.parentNode !== content) return;
    var cs;
    try { cs = getComputedStyle(content); } catch (_) { return; }
    var l = parseFloat(cs.paddingLeft) || 0, r = parseFloat(cs.paddingRight) || 0, b = parseFloat(cs.paddingBottom) || 0;
    el.style.marginLeft = l ? -l + 'px' : '';
    el.style.marginRight = r ? -r + 'px' : '';
    el.style.marginBottom = b ? -b + 'px' : '';
  }

  function update() {
    if (!place()) return;
    bleed();
    var hide = hiddenFor(location);
    if (el.hidden !== hide) el.hidden = hide;
    if (!hide) lazyLoad();
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(function () { queued = false; try { update(); } catch (_) {} }, 0);
  }

  function markSeen(date) {
    if (date) {
      var cur = lsGet(SEEN_KEY) || '';
      if (date > cur) lsSet(SEEN_KEY, date);
    }
    var dot = el && el.querySelector('[data-wvf-new] .wvf-dot');
    if (dot) dot.hidden = true;
  }

  function init() {
    styleOnce();
    update();
    window.addEventListener('popstate', schedule);
    window.addEventListener('wv-navigate', schedule);
    window.addEventListener('wv-theme-change', schedule);
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(bleed, 150); });
    try {
      var push = history.pushState;
      history.pushState = function () {
        var r = push.apply(history, arguments);
        schedule();
        return r;
      };
      var rep = history.replaceState;
      history.replaceState = function () {
        var r = rep.apply(history, arguments);
        schedule();
        return r;
      };
    } catch (_) {}
    if (!el) {
      var tries = 0;
      var iv = setInterval(function () {
        tries++;
        if (place() || tries > 40) { clearInterval(iv); update(); }
      }, 250);
    }
  }

  window.wvFooter = function () { schedule(); return el; };
  window.wvFooter.refresh = schedule;
  window.wvFooter.news = news;
  window.wvFooter.markSeen = markSeen;
  window.wvFooter.SEEN_KEY = SEEN_KEY;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
