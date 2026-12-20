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
    .hm-strip {display:flex;flex-wrap:nowrap;align-items:center;justify-content:center;gap:16px;min-height:50px;position:relative;left:50%;transform:translateX(-50%)}
    .hm-strip iframe {display:block;flex:none;max-width:none;border:0}
    @media(min-width:769px){
      .hm-banner small {margin:0 auto 6px;max-width:992px}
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
      var started = false, resizeTimer;
      var frames = new Map(), failed = new Set();
      function updateLabel() {
        var count = Array.from(frames.values()).filter(function(f) { return f.ready; }).length;
        label.textContent = count ? 'Advertisement' : '';
        label.style.maxWidth = Math.max(320, frames.size * 336 - 16) + 'px';
        if (count) explain(count === 1 ? 'The banner loaded below.' : count + ' banners loaded below.');
      }
      function render(id) {
        var ad = document.createElement('iframe');
        ad.title = 'Advertisement by Adsterra ' + id;
        ad.width = 320;
        ad.height = 50;
        ad.referrerPolicy = 'origin';
        ad.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox');
        ad.src = origin + '/api/home-banner?placement=' + id;
        var reason = 'Your browser could not open the WAVERNRS banner space.';
        function remove() {
          clearTimeout(deadline);
          window.removeEventListener('message',message);
          ad.remove();
          frames.delete(id);
        }
        function fail(message) {
          failed.add(id);
          remove();
          updateLabel();
          if (!frames.size && !resizeTimer) {
            explain(message);
            closeRow();
            slot.remove();
          }
        }
        function message(event) {
          if (event.origin !== origin || !event.source || event.source !== ad.contentWindow) return;
          switch (event.data) {
            case 'wv-banner-start': reason = 'The Adsterra request did not finish.'; break;
            case 'wv-banner-script': reason = 'Adsterra loaded, but the banner stayed blank.'; break;
            case 'wv-banner-error': fail('The ad failed to load. A blocker or a connection issue could cause this.'); break;
            case 'wv-banner-empty': fail('Adsterra responded, but no banner appeared.'); break;
            case 'wv-banner-ready':
              clearTimeout(deadline);
              frame.ready = true;
              updateLabel();
              break;
          }
        }
        var frame = {ad:ad, remove:remove, ready:false};
        frames.set(id,frame);
        window.addEventListener('message', message);
        var deadline = setTimeout(function() { fail(reason); },8000);
        // Insert without moving existing frames, which would reload their ads.
        var next = Array.from(frames.keys()).filter(function(key) { return key > id; }).sort()[0];
        row.insertBefore(ad, next ? frames.get(next).ad : null);
      }
      function fit() {
        if (!slot.isConnected || disposed) return;
        var width = Math.floor(slot.getBoundingClientRect().width);
        // Keep the original mobile placement. Desktop adds one or two unique
        // codes only when all banners and the 16px gaps fit at native size.
        var wanted = matchMedia('(max-width: 768px)').matches || width < 656
          ? [3] : width < 992 ? [1,3] : [1,2,3];
        row.style.width = (wanted.length * 336 - 16) + 'px';
        if (!started) return;
        clearTimeout(resizeTimer);
        resizeTimer = null;
        frames.forEach(function(frame,id) {
          if (!wanted.includes(id)) frame.remove();
        });
        var missing = wanted.filter(function(id) { return !frames.has(id) && !failed.has(id); });
        function fill() {
          resizeTimer = null;
          if (!slot.isConnected || disposed) return;
          missing.forEach(render);
          updateLabel();
          if (!frames.size) {
            closeRow();
            slot.remove();
          }
        }
        if (frames.size && missing.length) resizeTimer = setTimeout(fill,250);
        else fill();
      }
      function start() {
        if (started || !slot.isConnected || disposed) return;
        if (near) near.disconnect();
        started = true;
        explain('Checking the banner…');
        fit();
      }
      function closeRow() {
        clearTimeout(resizeTimer);
        if (near) near.disconnect();
        if (size) size.disconnect();
        window.removeEventListener('resize',fit);
        frames.forEach(function(frame) { frame.remove(); });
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
