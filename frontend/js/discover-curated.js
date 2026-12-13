// On SPA navigation the router loads missing scripts, but only copies inline styles.
(function () {
  'use strict';
  if (!document.querySelector('link[rel="stylesheet"][href*="/css/discover-curated.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/css/discover-curated.css' + new URL(document.currentScript?.src || location.href).search;
    document.head.append(link);
  }

  const esc = value => escHtml(String(value ?? ''));
  const count = n => Number(n || 0).toLocaleString();
  const playIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.3 2.84A1.5 1.5 0 0 0 4 4.11v15.78a1.5 1.5 0 0 0 2.3 1.27l12.5-7.89a1.5 1.5 0 0 0 0-2.54L6.3 2.84Z"/></svg>';
  const chevron = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const trophy = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3a6 6 0 0 0 5 6m9-6h4a6 6 0 0 1-5 6M12 14v6m-5 1h10"/></svg>';
  const available = item => item.on_site && item.album_id;
  const anchor = item => available(item)
    ? '/album?id=' + encodeURIComponent(item.album_id)
    : '/discover?kind=comps&q=' + encodeURIComponent(item.listed_as || item.title || item.creator || '');
  const title = item => window.wvCleanTitle(item.title || item.listed_as);
  const queueAlbum = item => ({
    id: item.album_id, title: title(item), cover_url: item.cover_url,
    archive_artist_name: item.creator, is_archive: true
  });

  function artwork(url, seed, size, eager = false) {
    const image = url && /^(?:https?:\/\/|\/(?!\/))/i.test(url) ? wvImg(url, size) : '';
    return '<span class="dc-art" style="background:' + coverGradient(seed || '') + '">' +
      (image ? '<img alt="" decoding="async" loading="' + (eager ? 'eager' : 'lazy') + '" src="' + esc(image) + '" data-original="' + esc(url) + '">' : '') + '</span>';
  }

  function status(root, message, retry) {
    root.innerHTML = '<div class="dc-status" role="status">' + esc(message) +
      (retry ? '<button class="wv-pill" type="button">Try again</button>' : '') + '</div>';
    if (retry) root.querySelector('button').onclick = retry;
  }

  function trackerCards(list) {
    const mosaic = list.slice(0, 4).map(t => artwork(t.cover, t.name, 160, true)).join('');
    return '<a class="dc-all" href="/tracker?t=all">' +
      '<span class="dc-mosaic">' + mosaic + '</span>' +
      '<span><small>' + count(list.length) + ' trackers combined</small><strong>All trackers</strong>' +
      '<span>Browse by era. Each release appears once, with tags for every tracker that lists it.</span></span>' +
      chevron + '</a><div class="dc-trackers">' + list.map(t => {
        const stats = [count(t.entries) + ' comps and edits', t.art && count(t.art) + ' artworks', count(t.eras) + ' eras'];
        return '<a href="/tracker?t=' + encodeURIComponent(t.slug) + '">' + artwork(t.cover, t.name, 192) +
          '<span><strong>' + esc(t.name) + '</strong>' +
          (t.blurb ? '<span>' + esc(t.blurb) + '</span>' : '') +
          '<small>' + stats.filter(Boolean).join(' · ') + '</small></span>' + chevron + '</a>';
      }).join('') + '</div>';
  }

  function linkCards(links) {
    const list = links.filter(l => !l.on_site && /^https?:\/\//i.test(l.url || ''));
    if (!list.length) return '';
    return '<div class="dc-more"><h2>More trackers</h2><p>From the CET trackers channel</p></div>' +
      '<div class="dc-trackers dc-links">' + list.map(l => {
        const by = l.by?.length ? ' · by ' + l.by.map(x => '@' + x).join(', ') : '';
        return '<a href="' + esc(l.url) + '" rel="noopener noreferrer" target="_blank"><span>' +
          '<strong>' + esc(l.name || l.host) + '</strong>' +
          (l.blurb ? '<span>' + esc(l.blurb) + '</span>' : '') +
          '<small>' + esc((l.host || '') + by) + '</small></span><span aria-hidden="true">↗</span></a>';
      }).join('') + '</div>';
  }

  async function trackers(root) {
    root.innerHTML = '<div></div><div></div>';
    // Keep both independent so a missing Discord cache cannot hide the tracker directory.
    async function load(node, external) {
      const section = external ? 'community links' : 'trackers';
      status(node, 'Loading ' + section + '…');
      try {
        const response = await api(external ? '/trackers/links' : '/trackers');
        if (!node.isConnected) return;
        if (external) {
          node.innerHTML = linkCards(response.links || []);
        } else if (response.trackers?.length) {
          node.innerHTML = trackerCards(response.trackers);
          const lead = response.trackers.find(t => t.cover);
          if (lead) window.setPageBgImage?.(lead.cover, lead.name);
        } else status(node, 'No trackers available yet.');
      } catch (error) {
        if (node.isConnected && !error.navAborted) status(node, 'Unable to load ' + section + '.', () => load(node, external));
      }
    }
    await Promise.all([load(root.firstChild, false), load(root.lastChild, true)]);
  }

  function rankCard(item) {
    if (item.unavailable) {
      return '<article class="dc-record dc-unavailable dc-rank-' + item.rank + '">' +
        '<span class="dc-number" aria-label="Rank ' + item.rank + '">' + item.rank + '</span>' +
        '<span>Unavailable</span></article>';
    }
    const name = title(item);
    const lead = item.rank <= 3;
    const by = [item.creator, item.era].filter(Boolean).join(' · ');
    const stats = [item.track_count && count(item.track_count) + ' tracks',
      item.play_count && count(item.play_count) + ' plays',
      item.external_likes && '♥ ' + count(item.external_likes)].filter(Boolean).join(' · ');
    const action = available(item)
      ? '<button type="button" data-rank="' + item.rank + '" aria-label="Play ' + esc(name) + '">' + playIcon + '</button>'
      : '<span class="dc-search">Search ↗</span>';
    return '<article class="dc-record dc-rank-' + item.rank + '">' +
      '<a href="' + esc(anchor(item)) + '">' +
        '<span class="dc-number" aria-label="Rank ' + item.rank + '">' + item.rank + '</span>' +
        artwork(item.cover_url, name, lead ? 480 : 128, lead) +
        '<span class="dc-name"><strong>' + esc(name) + '</strong><span>' + esc(by) + '</span></span>' +
        (available(item) ? '<small>' + esc(stats) + '</small>' : action) +
      '</a>' + (available(item) ? action : '') + '</article>';
  }

  // Load in bounded parallel batches, keeping the original ranking and track order.
  async function playRange(root, items, n, request) {
    const picks = items.filter(item => item.rank <= n && available(item));
    const whole = picks.length <= 10;
    const lists = [];
    let next = 0, loaded = 0;
    const current = () => root.isConnected && root.playRequest === request;
    const feedback = root.querySelector('.dc-feedback');
    if (!picks.length) { feedback.textContent = 'No playable comps in that range.'; return; }
    feedback.textContent = 'Loading ' + picks.length + ' comps…';
    async function worker() {
      while (current() && next < picks.length) {
        const i = next++;
        try {
          const tracks = await window.wvCompQueue(queueAlbum(picks[i]));
          lists[i] = whole || !tracks.length ? tracks : [tracks[Math.floor(Math.random() * tracks.length)]];
        } catch (_) { lists[i] = []; }
        if (current()) feedback.textContent = 'Loading ' + (++loaded) + ' of ' + picks.length + ' comps…';
      }
    }
    await Promise.all(Array.from({ length: Math.min(8, picks.length) }, worker));
    if (!current()) return;
    const queue = lists.flat();
    if (!queue.length) { feedback.textContent = 'No audio available. Try again in a moment.'; return; }
    window.setPlayerQueue(queue, 0);
    window.playQueueIndex(0);
    feedback.textContent = whole ? 'Playing ' + count(queue.length) + ' tracks in rank order.'
      : 'Playing one track from each of ' + count(queue.length) + ' comps.';
  }

  async function ranking(root) {
    status(root, 'Loading the community ranking…');
    let data;
    try { data = await api('/archive/top'); }
    catch (error) {
      if (root.isConnected && !error.navAborted) status(root, 'Unable to load the community ranking.', () => ranking(root));
      return;
    }
    if (!root.isConnected) return;
    // Removed results leave gaps in the API. Don't renumber or infer their content.
    const ranks = new Map();
    for (const item of data.items || []) {
      if (!item || item.hidden || item.unavailable || item.removed) continue;
      const rank = Number(item.rank);
      if (Number.isInteger(rank) && rank >= 1 && rank <= 150) ranks.set(rank, {...item, rank});
    }
    if (!ranks.size) { status(root, 'The community ranking is unavailable.', () => ranking(root)); return; }
    const items = Array.from({length:150}, (_, i) => ranks.get(i + 1) || {rank:i + 1, unavailable:true});
    const lead = items.find(i => !i.unavailable && i.cover_url);
    if (lead) window.setPageBgImage?.(lead.cover_url, lead.title);
    const date = data.updated_at && new Date(data.updated_at);
    const stamp = date && !isNaN(date) ? ' · Updated ' + date.toLocaleDateString(undefined, {month:'short',day:'numeric',year:'numeric'}) : '';
    const total = items.filter(available).length;
    root.innerHTML =
      '<div class="dc-line dc-title-line"><h2>Top 150 comps of all time</h2>' +
        '<input type="search" aria-label="Search the Top 150" placeholder="Find a comp, editor or rank" maxlength="100"></div>' +
      '<div class="dc-line"><p>Yedits community ranking by 100greenmen and mp' + esc(stamp) + '</p>' +
        '<a href="/awards">' + trophy + 'Hall of Fame</a></div>' +
      '<div class="dc-results" hidden><p role="status"></p><div class="dc-list"></div></div>' +
      '<div class="dc-default"><div class="dc-actions">' +
        '<button type="button" class="wv-pill brand" data-range="150">' + playIcon + 'Play ranking mix</button>' +
        [3,10,100].map(n => '<button type="button" class="wv-pill" data-range="' + n + '">Play top ' + n + (n > 10 ? ' mix' : '') + '</button>').join('') +
      '</div><div class="dc-feedback" role="status">Mixes play one song from each available comp.</div>' +
      '<div class="dc-podium">' + items.filter(i => i.rank <= 3).map(rankCard).join('') + '</div>' +
      '<div class="dc-line dc-count"><span>' + count(total) + ' of ' + count(items.length) + ' on WAVERNRS</span>' +
      (items.some(item => !item.unavailable && !available(item)) ? '<span>Search for unlinked entries by title.</span>' : '') + '</div>' +
      '<div class="dc-list">' + items.filter(i => i.rank > 3 && i.rank <= 10).map(rankCard).join('') + '</div>' +
      '<div class="dc-list dc-compact">' + items.filter(i => i.rank > 10).map(rankCard).join('') + '</div></div>';
    const results = root.querySelector('.dc-results');
    root.querySelector('input').oninput = event => {
      const q = event.target.value.trim().toLowerCase();
      root.querySelector('.dc-default').hidden = !!q;
      results.hidden = !q;
      if (!q) { results.lastChild.replaceChildren(); return; }
      const found = items.filter(item => String(item.rank) === q.replace(/^#/, '') ||
        (!item.unavailable && q.split(/\s+/).every(w => [item.title,item.listed_as,item.creator,item.era].some(v=>v?.toLowerCase().includes(w)))));
      results.firstChild.textContent = found.length ? count(found.length) + (found.length===1?' result':' results') : 'No matching comps.';
      results.lastChild.innerHTML = found.map(rankCard).join('');
    };
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const request = root.playRequest = Symbol();
      if (button.dataset.range) return playRange(root, items, Number(button.dataset.range), request);
      const item = items.find(i => i.rank === Number(button.dataset.rank));
      if (item && available(item)) {
        root.querySelector('.dc-feedback').textContent = '';
        window.playCompById(item.album_id, {album:queueAlbum(item)});
      }
    });
  }

  // The Discover shell calls this after selecting a tab. Replacing the mount
  // invalidates pending reads and queue requests without touching other views.
  window.renderDiscoverCurated = function (view, container) {
    const root = document.createElement('div');
    root.className = 'dc-curated';
    container.replaceChildren(root);
    root.addEventListener('error', event => {
      const img = event.target;
      if (img.tagName !== 'IMG') return;
      if (img.dataset.original && img.src !== img.dataset.original) {
        img.src = img.dataset.original;
        delete img.dataset.original;
      } else img.remove();
    }, true);
    return view === 'trackers' ? trackers(root) : ranking(root);
  };
})();
