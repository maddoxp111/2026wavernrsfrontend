// One in-flow row per page. Keep all provider scripts off the app origin.
(function () {
  if (window.wvSiteBanner) return;
  var style = document.createElement('style');
  style.textContent = `
    .hm-check {margin:12px 0 22px;padding:16px;border-radius:16px;background:rgba(154,123,255,.10);border:1px solid rgba(154,123,255,.25);font-size:14px;line-height:1.5}
    .hm-check p {margin:5px 0;color:var(--text-2)}
    .hm-check a {color:var(--brand);text-decoration:underline}
    .hm-banner a {color:inherit;text-decoration:underline}
    .hm-banner button {margin:8px 4px 0;padding:9px 16px;border:1px solid var(--text-3);border-radius:24px;color:var(--text);background:transparent;font:inherit;cursor:pointer}
    .hm-banner[hidden] {display:none!important}
    .hm-banner {position:relative;box-sizing:border-box;min-width:0;width:100%;margin:24px auto;color:var(--text-2,inherit);font-size:13px;line-height:1.5;text-align:center}
    #wv-content > .hm-banner {width:92%;max-width:1300px}
    #auth-root.wv-auth-page {flex-direction:column;height:100%;min-height:0;justify-content:safe center;overflow-y:auto}
    #auth-root .wv-auth-card {flex:none}
    #auth-root .hm-banner {width:92%;max-width:1300px;flex:none}
    .hm-banner small {display:flex;align-items:center;justify-content:center;gap:14px;height:22px;font-size:11px;letter-spacing:.04em}
    .hm-strip {display:flex;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:8px;min-height:50px;position:relative;left:50%;transform:translateX(-50%)}
    .hm-strip iframe {display:block;flex:none;width:320px;height:50px;max-width:none;border:0}
    .hm-strip iframe:only-child {margin:auto}
    @media(min-width:769px){
      .hm-banner small {margin:0 auto 6px;max-width:1340px}
      .hm-banner small:not(:empty)::before,.hm-banner small:not(:empty)::after {content:"";height:1px;flex:1;background:var(--hair,rgba(128,128,128,.25))}
    }
    @media(max-width:319px){.hm-banner{display:none}}
  `;
  document.head.appendChild(style);

  // Anchor outside lists that are redrawn on search, filtering or playback.
  // Other pages (including forms) get the row below the view, before the footer.
  var before = {
    index:'#hm-body', discover:'#discover-content', charts:'#ch-panel',
    album:'#album-comment-form', track:'#more-from-comp', artist:'#ep-more',
    archive:'#archive-grid', 'archive-artist':'#aa-grid', artists:'#ar-grid',
    playlist:'#pl-tracklist', feed:'#fd-body', library:'#lib-body',
    browse:'#grid', tracker:'#tk-body', eras:'#er-body', search:'#search-results'
  };
  var dispose = function() {};
  var current;
  function mount() {
    var page = location.pathname.replace(/^\/|\.html$|\/$/g, '') || 'index';
    var view = document.getElementById('view') || document.getElementById('auth-root') || document.querySelector('.st-page');
    if (!view || current === view || /^(offline|404|auth-callback)$/.test(page) || view.querySelector('.wv-offline-card')) return;
    dispose();
    current = view;
    var cleanup = [], disposed = false, report;
    var slot = document.createElement('aside');
    slot.className = 'hm-banner';
    slot.setAttribute('aria-label', 'Advertising');
    slot.hidden = true;
    dispose = function() {
      disposed = true;
      current = null;
      cleanup.forEach(function(fn) { fn(); });
      slot.remove();
    };
    function place() {
      if (disposed) return;
      if (Object.prototype.hasOwnProperty.call(before,page)) {
        var anchor = view.querySelector(before[page]);
        if (!anchor) return false;
        if (page === 'album') anchor = anchor.parentNode;
        anchor.before(slot);
      } else if (view.id === 'view') view.after(slot);
      else view.appendChild(slot);
      init();
      return true;
    }
    if (place() === false) {
      var watch = new MutationObserver(function() { if (place()) watch.disconnect(); });
      watch.observe(view, {childList:true,subtree:true});
      cleanup.push(function() { watch.disconnect(); });
    }

    function explain(message) {
      if (report) report.textContent = message;
    }
    async function init() {
      if (page === "index" && new URLSearchParams(location.search).get('banner-check') === '1') {
        var panel = document.createElement('section');
        panel.className = 'hm-check';
        panel.innerHTML = '<strong>Home banner check</strong><p role="status">Checking your settings…</p><a href="/privacy">Privacy settings</a>';
        report = panel.querySelector('p');
        view.querySelector('.wv-page-title').after(panel, slot);
        cleanup.push(function() { panel.remove(); });
      }
      if (location.origin !== 'https://www.wavernrs.com') return explain('Advertising runs on www.wavernrs.com only.');
      if (navigator.globalPrivacyControl) return explain('Global Privacy Control is on. WAVERNRS has skipped the ad.');
      if (!matchMedia('(min-width: 320px)').matches) return explain('The banner needs a wider window.');
      var choice;
      try { choice = localStorage.getItem('wv_adsterra'); } catch (_) {
        return explain('This browser blocked access to your settings, so the ad was skipped.');
      }
      if (choice === 'off') return explain('Advertising is off in your privacy settings.');
      if (choice !== 'on') {
        var ask = true;
        try {
          var response = await fetch('/api/banner-policy', {cache:'no-store', credentials:'omit'});
          if (response.ok) ask = (await response.json()).askFirst !== false;
        } catch (_) {}
        if (!slot.isConnected || disposed) return;
        if (ask) {
          explain('Waiting for your choice below. No ad has been requested.');
          slot.innerHTML = 'Allow banner ads to support WAVERNRS?<br>Adsterra may use cookies and device data. <a href="/privacy">Privacy</a><br>' +
            '<button type="button" value="on">Allow</button><button type="button" value="off">No thanks</button>';
          slot.hidden = false;
          slot.querySelectorAll('button').forEach(function(button) {
            button.onclick = function() {
              try { localStorage.setItem('wv_adsterra', button.value); } catch (_) {}
              if (button.value === 'on') show();
              else {
                explain('You declined the banner. No ad was requested.');
                slot.remove();
              }
            };
          });
          return;
        }
      }
      show();
    }

    function show() {
      explain('Waiting for the banner space to come into view.');
      var origin = 'https://ads.wavernrs.com';
      var label = document.createElement('small');
      var row = document.createElement('div');
      row.className = 'hm-strip';
      slot.replaceChildren(label, row);
      slot.hidden = false;
      var started = false, failed = 0, cells = [], expand;
      function refresh() {
        var filled = cells.some(function(c) { return c.ready; });
        label.textContent = filled ? 'Advertisement' : '';
        row.style.maxWidth = (cells.length * 320 + Math.max(0,cells.length - 1) * 64) + 'px';
        if (filled) explain('The banner loaded below.');
      }
      function drop(cell) {
        clearTimeout(cell.timer);
        cell.frame.remove();
        cells.splice(cells.indexOf(cell), 1);
      }
      function fail(cell, reason) {
        failed++;
        drop(cell);
        refresh();
        if (!cells.length) {
          explain(reason);
          closeRow();
          slot.remove();
        }
      }
      function message(event) {
        if (event.origin !== origin || !event.source) return;
        var cell = cells.find(function(c) { return event.source === c.frame.contentWindow; });
        if (!cell) return;
        switch (event.data) {
          case 'wv-banner-start': cell.started = true; break;
          case 'wv-banner-script': cell.loaded = true; break;
          case 'wv-banner-error': fail(cell, 'The ad failed to load. A blocker or a connection issue could cause this.'); break;
          case 'wv-banner-empty': fail(cell, 'Adsterra responded, but no banner appeared.'); break;
          case 'wv-banner-ready':
            clearTimeout(cell.timer);
            cell.ready = true;
            refresh();
            break;
        }
      }
      function add() {
        var frame = document.createElement('iframe');
        frame.title = 'Advertisement by Adsterra';
        frame.width = 320;
        frame.height = 50;
        frame.referrerPolicy = 'origin';
        frame.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox');
        frame.src = origin + '/api/home-banner';
        var cell = {frame:frame};
        cells.push(cell);
        cell.timer = setTimeout(function() {
          if (!cell.started) fail(cell,'Your browser could not open the WAVERNRS banner space.');
          else if (!cell.loaded) fail(cell,'The Adsterra request did not finish.');
          else fail(cell,'Adsterra loaded, but the banner stayed blank.');
        },8000);
        row.appendChild(frame);
      }
      function fit() {
        if (!slot.isConnected || disposed) return;
        var bounds = slot.getBoundingClientRect();
        var width = Math.floor(bounds.width);
        // At large widths the site's percentage padding can leave a 4th
        // banner just outside the grid. Borrow only free space at both edges.
        if (width >= 1240 && width < 1304) {
          var scroller = document.getElementById('wv-content') || document.documentElement;
          var left = scroller.getBoundingClientRect().left;
          var spare = Math.min(bounds.left - left, left + scroller.clientWidth - bounds.right);
          if (spare >= (1304 - width) / 2 + 12) width = 1304;
        }
        var mobile = matchMedia('(max-width: 768px)').matches;
        var count = mobile ? 1 : Math.min(4, Math.max(1, Math.floor((width + 8) / 328)));
        row.style.width = Math.max(width,320) + 'px';
        if (!started) return;
        // Shrink immediately. Wait for a resize to settle before requesting
        // new spaces. Leave existing frames alone and never retry a failed ad.
        clearTimeout(expand);
        while (cells.length > count) drop(cells.find(function(c) { return !c.ready; }) || cells[cells.length-1]);
        function fill() {
          while (cells.length + failed < count) add();
          refresh();
        }
        if (!cells.length) fill();
        else {
          refresh();
          if (cells.length + failed < count) expand = setTimeout(fill, 250);
        }
      }
      function start() {
        if (started || !slot.isConnected || disposed) return;
        if (near) near.disconnect();
        started = true;
        explain('Checking the banner…');
        window.addEventListener('message', message);
        fit();
      }
      function closeRow() {
        clearTimeout(expand);
        if (near) near.disconnect();
        if (size) size.disconnect();
        window.removeEventListener('resize',fit);
        window.removeEventListener('message',message);
        cells.forEach(function(c) { clearTimeout(c.timer); });
      }
      cleanup.push(closeRow);
      var size = window.ResizeObserver && new ResizeObserver(fit);
      if (size) size.observe(slot);
      window.addEventListener('resize',fit);
      fit();
      var near = window.IntersectionObserver && new IntersectionObserver(function(entries) {
        if (entries.some(function(entry) { return entry.isIntersecting; })) start();
      }, {rootMargin:'180px 0px'});
      if (near) near.observe(slot);
      else start();
    }
  }

  window.wvSiteBanner = mount;
  window.addEventListener('wv-navigate-start', function() { dispose(); });
  window.addEventListener('wv-navigate', mount);
  function preferenceChanged() { dispose(); mount(); }
  window.addEventListener('wv-banner-choice', preferenceChanged);
  window.addEventListener('storage', function(e) { if (e.key === 'wv_adsterra') preferenceChanged(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
