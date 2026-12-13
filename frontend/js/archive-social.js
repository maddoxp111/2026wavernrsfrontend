(function () {
  'use strict';
  const stylesheet = '/css/archive-social.css';
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const button = (label, title, action) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = label;
    node.setAttribute('aria-label', title);
    node.title = title;
    node.onclick = action;
    return node;
  };
  const icons = {
    replies: 'M20 11c0 5-4 8-9 8l-6 3 1-5c-6-5-2-14 6-14 5 0 8 3 8 8Z',
    retweets: 'M3 8l4-4 4 4M7 4v13q0 2 2 2h4M21 16l-4 4-4-4M17 20V7q0-2-2-2h-4',
    likes: 'M12 21S2 14 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 6-10 13-10 13Z',
    views: 'M4 21V10M10 21V3M16 21V8M22 21V13',
    share: 'M12 16V3M7 8l5-5 5 5M4 13v7h16v-7'
  };
  const olderAvatar = 'https://yzy-twts.com/images/pfps/jik2.jpg';
  function useArchivedAvatar(img) {
    if (!img) return;
    const original = img.dataset.wvOrig || img.getAttribute('src');
    if (!original || original.includes('blank.jpg')) {
      img.style.visibility = '';
      img.dataset.wvOrig = olderAvatar;
      img.src = olderAvatar;
    }
  }
  const eraFor = year => !year || year >= 2023 ? 'now' : year <= 2012 ? 'early' : year <= 2016 ? 'classic' : 'bird';
  function element(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function timelineHeader(tweets,row) {
    const profile = $('#tw-top .tw-prof',tweets);
    if (!profile || $('.ars-account',profile)) return;
    const data = window.yeArchiveTweetProfile || {};
    useArchivedAvatar($('img',profile));
    const head = element('div','ars-account');
    const name = $('.tw-pn',profile).textContent;
    const caption = $('.tw-pu',profile);
    const account = element('div','ars-name');
    account.append(element('b','',name),element('small','',$('#tw-count',tweets).textContent));
    const archive = element('select','ars-period');
    archive.setAttribute('aria-label','Tweet year');
    const years = all('[data-y]',row);
    years.forEach(b=>{
      const opt = new Option(b.dataset.y || 'All years', b.dataset.y);
      opt.selected=b.classList.contains('on');
      opt.title=b.textContent;
      archive.append(opt);
    });
    archive.onchange = ()=>years.find(b=>b.dataset.y===archive.value)?.click();
    const bird = element('span','ars-bird');
    bird.innerHTML='<svg aria-label="Twitter" width="24" height="24" fill="currentColor" viewBox="0 0 24 24"><path d="M23 5a9 9 0 0 1-2.6.7 4.6 4.6 0 0 0 2-2.5 10 10 0 0 1-3 1.1 4.5 4.5 0 0 0-7.8 4.1A13 13 0 0 1 2.2 3.7a4.5 4.5 0 0 0 1.4 6 4 4 0 0 1-2-.6 4.6 4.6 0 0 0 3.7 4.6 4 4 0 0 1-2.1.1 4.6 4.6 0 0 0 4.3 3.2A9 9 0 0 1 1 18.9a13 13 0 0 0 20-11.3A10 10 0 0 0 23 5Z"/></svg>';
    if(tweets.dataset.era==='now'){
      bird.innerHTML='<svg aria-label="X" width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M1.5 2h6.7L23 22h-6.7ZM4.7 3.6l12.4 16.8h2.7L7.4 3.6ZM1 22l8.8-10.1 1.1 1.5L3.3 22ZM13.2 10L20.2 2h2.3l-8.1 9.4Z"/></svg>';
    }
    head.append(bird,account,archive);
    const intro = element('div','ars-intro');
    const details=element('div','ars-stats');
    if (data.followers) {
      const format = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1});
      caption.textContent='@'+data.username;
      for(const [label,value] of [['Following',data.following],['Followers',data.followers]]) {
        if(value == null) continue;
        const stat=element('span','');
        stat.append(element('b','',format.format(value)),' '+label);
        details.append(stat);
      }
    }
    if (data.bio) intro.append(element('span','ars-bio',data.bio));
    if (data.location) intro.append(element('span','ars-place',data.location));
    if (data.website && !data.bio) intro.append(element('span','ars-site',data.website.replace(/^https?:\/\//i,'').toLowerCase()));
    caption.after(intro,details);
    profile.prepend(head);
    const search=$('#tw-q',tweets);
    search.placeholder='Search posts';
    search.setAttribute('aria-label','Search every tweet');
    const sort=$('#tw-sort',tweets);
    sort.setAttribute('aria-label','Sort tweets');
    ['Newest','Oldest','Most liked'].forEach((label,i)=>{sort.options[i].textContent=label});
    const filters=$('#tw-filters',tweets);
    const labels={'':'Posts',media:'Photos',video:'Videos',replies:'Replies',bangers:'Bangers',polls:'Polls'};
    if(tweets.dataset.era!=='now')labels['']='Tweets';
    all('[data-f]',filters).forEach(b=>{
      b.textContent=labels[b.dataset.f];
      b.setAttribute('aria-pressed',String(b.classList.contains('on')));
    });
  }
  function postDetails(card){
    const handle=$('.tw-h > span',card);
    const link=$('.tw-s > a',card);
    const name=$('.tw-h > b',card);
    if(!handle || !link || !name)return;
    const [user,date,...clock]=handle.textContent.split(' · ');
    const time=clock.join(' · ');
    handle.textContent=user;
    link.title='View original on X · '+date+' · '+time;
    link.setAttribute('aria-label',link.title);
    link.className='ars-time';
    link.textContent=date;
    const early = eraFor(+card.closest('#ye-tweets').dataset.feedYear)==='early';
    if (early) {
      handle.after(name);
      link.textContent=date+' · '+time;
      $('.tw-s',card).before(link);
    } else {
      const dot=element('span','ars-dot','·');
      handle.after(dot,link);
    }
    const badge=$('.tw-tag',card);
    if(badge)badge.title='Banger';
    useArchivedAvatar($('.tw-pfp',card));
  }
  function skinTweet(card) {
    const year = Number(card.dataset.tweetYear);
    card.dataset.era = eraFor(year);
    if(card.closest('#ye-tweets')) postDetails(card);
    all('.tw-s span[title],.tw-share',card).forEach(el => {
      const key = el.tagName === 'BUTTON' ? 'share' : el.title;
      if (!icons[key]) return;
      const star = key === 'likes' && card.closest('#ye-tweets') && year && year < 2016;
      const path = star ? 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z' : icons[key];
      const value = el.textContent.trim().split(' ').pop();
      el.setAttribute('aria-label',key === 'share' ? 'Share tweet' : value+' '+key);
      el.innerHTML = '<svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
      if (key !== 'share') el.append(' '+value);
    });
    all('.tw-media a',card).forEach((link,i) => link.setAttribute('aria-label','Open image '+(i+1)+' in new tab'));
  }
  function yearRail(row) {
    const list = all('button',row);
    if (!list.length) return;
    const active = $('.on',row);
    list.forEach(b => b.setAttribute('aria-pressed',String(b === active)));
    const label = row.id === 'tr-years' ? 'Tour years' : 'Tweet years';
    row.setAttribute('aria-label',label);
    row.setAttribute('role','group');
    if (!row.parentElement.classList.contains('ars-years')) {
      const bar = document.createElement('div');
      bar.className = 'ars-years';
      row.before(bar);
      const step = dir => row.scrollBy({left:dir*Math.max(120,row.clientWidth*.8),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      bar.append(button('‹','Scroll '+label.toLowerCase()+' left',()=>step(-1)),row,button('›','Scroll '+label.toLowerCase()+' right',()=>step(1)));
      function edges() {
        if (!row.clientWidth) return;
        bar.firstChild.disabled = row.scrollLeft < 1;
        bar.lastChild.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      }
      row.addEventListener('scroll', edges, {passive:true});
      row._arsEdges = edges;
      const ro = new ResizeObserver(edges);
      ro.observe(row);
      row._arsObserver = ro;
    }
    requestAnimationFrame(()=>{
      if (!row.isConnected) return;
      if (active && row.clientWidth) {
        const r = row.getBoundingClientRect(), a = active.getBoundingClientRect();
        if (a.left < r.left || a.right > r.right) row.scrollLeft += a.left-r.left-(r.width-a.width)/2;
      }
      row._arsEdges();
    });
  }
  function tourLayout(content) {
    const toc = $('.tr-dlist',content);
    if (toc && !$('.ars-month',toc)) {
      let section;
      const blocks = [];
      Array.from(toc.children).forEach(el=>{
        if (el.classList.contains('tr-dmonth')) {
          section = document.createElement('details');
          section.className = 'ars-month';
          const title = document.createElement('summary');
          title.textContent = el.textContent;
          section.append(title);
          blocks.push(section);
        } else if (section) section.append(el);
      });
      if (blocks.length) {
        blocks.forEach((block,i)=>{
          block.open = i === 0 || blocks.length <= 2;
          const n = block.children.length-1;
          const amount = document.createElement('span');
          amount.textContent = n+' performance'+(n===1?'':'s');
          block.firstChild.append(amount);
        });
        toc.replaceChildren(...blocks);
      }
    }
    all('.tr-tour > p',content).forEach(info=>{
      const more = document.createElement('details');
      more.innerHTML = '<summary>About this tour</summary>';
      info.before(more);
      more.append(info);
    });
  }
  function keyboardCard(el) {
    if (el.hasAttribute('tabindex')) return;
    el.tabIndex = 0;
    el.setAttribute('role','button');
    el.addEventListener('keydown',e=>{
      if (e.target !== el || !['Enter',' '].includes(e.key)) return;
      e.preventDefault();
      el.click();
    });
  }
  function gallery(modal) {
    const image = $('#yz-main', modal);
    if (!image || image.dataset.ars) return;
    image.dataset.ars = '1';
    const title = $('.yz-info h3',modal)?.textContent || 'Yeezy';
    modal.setAttribute('role','dialog');
    modal.setAttribute('aria-modal','true');
    modal.setAttribute('aria-label',title);
    const close = $('.yz-x',modal), thumbs = all('.yz-thumbs img',modal);
    if (close) {
      close.setAttribute('aria-label','Close product');
      close.focus({preventScroll:true});
    }
    image.alt = title;
    keyboardCard(image);
    image.setAttribute('aria-label','Enlarge '+title);
    function zoom() {
      const full = modal.classList.toggle('ars-zoom');
      image.setAttribute('aria-label',(full?'Reduce ':'Enlarge ')+title);
      image.setAttribute('aria-pressed',String(full));
      modal.scrollTop = 0;
    }
    image.addEventListener('click',zoom);
    function select(idx) {
      thumbs.forEach((thumb,i)=>thumb.setAttribute('aria-pressed',String(i === idx)));
      image.alt = title+', image '+(idx+1)+' of '+thumbs.length;
    }
    thumbs.forEach((thumb,i)=>{
      thumb.alt = 'Show image '+(i+1);
      keyboardCard(thumb);
      thumb.addEventListener('click',()=> select(i));
    });
    function move(dir) {
      if (!thumbs.length) return;
      const i = thumbs.findIndex(t=>t.classList.contains('on'));
      const target = thumbs[(i+dir+thumbs.length)%thumbs.length];
      target.click();
      target.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    if (thumbs.length > 1) {
      select(0);
      const strip = document.createElement('div');
      strip.className = 'ars-nav';
      strip.append(button('‹','Previous image',()=>move(-1)),button('›','Next image',()=>move(1)));
      image.parentElement.append(strip);
    }
    modal.addEventListener('keydown', e=>{
      if (e.key === 'Escape' && modal.classList.contains('ars-zoom')) {e.stopPropagation();zoom();return;}
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {e.preventDefault();move(e.key === 'ArrowRight'?1:-1);}
      if (e.key === 'Tab') {
        const controls = all('button,a[href],[tabindex="0"]',modal).filter(b=>b.offsetWidth);
        const start = controls[0], end = controls[controls.length-1];
        if (e.shiftKey && e.target === start) {e.preventDefault(); end.focus();}
        else if (!e.shiftKey && e.target === end) {e.preventDefault(); start.focus();}
      }
    });
  }
  function instagram(stage) {
    if ($('.ars-mode',stage)) return;
    const mode = button('Phone view','Use the phone frame',()=>{
      const wide = stage.classList.toggle('ars-wide');
      mode.textContent = wide?'Phone view':'Larger view';
      mode.title = wide?'Use the phone frame':'Expand the viewer';
      mode.setAttribute('aria-label',mode.title);
    });
    mode.className = 'ars-mode';
    stage.classList.add('ars-wide');
    stage.prepend(mode);
  }
  window.initArchiveSocial = function () {
    const tweets = $('#ye-tweets');
    if (!tweets || tweets.dataset.arsMounted) return;
    tweets.dataset.arsMounted = '1';
    if (!$('link[href^="'+stylesheet+'"]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = stylesheet; document.head.append(css);
    }
    const observers = [];
    const watch = (el,fn,config={childList:true,subtree:true})=>{
      if (!el) return;
      const observer = new MutationObserver(fn);
      observer.observe(el,config); observers.push(observer);
    };
    const autoload = window.IntersectionObserver && new IntersectionObserver(items=>{
      for (const e of items) if (e.isIntersecting && e.target.isConnected && !e.target.disabled && !tweets.style.display) {
        autoload.unobserve(e.target);
        e.target.click();
      }
    },{root:$('#wv-content'),rootMargin:'0px 0px 240px'});
    let more;
    function enhanceFeed() {
      const year = +tweets.dataset.feedYear;
      tweets.dataset.era = eraFor(year);
      const row = $('#tw-years');
      if (row) timelineHeader(tweets,row);
      const next = $('#tw-more');
      if (next !== more && autoload) {
        if (more) autoload.unobserve(more);
        more = next;
        if (next) autoload.observe(next);
      }
    }
    function scan(el) {
      const visit = (sel,fn)=>{if(el.matches(sel))fn(el);all(sel,el).forEach(fn);};
      visit('.tw[data-tweet-year]:not([data-era])',skinTweet);
      visit('.tr-v[data-k],.yz-c[data-i],.yz-c[data-mi],.tr-yi',keyboardCard);
      visit('.igx-stage',instagram);
      if (el.matches('#tr-body,.tr-dlist,.tr-tours')) tourLayout($('#tr-body'));
    }
    const roots = ['#ye-tweets','#ye-tours','#ye-yeezy','#ye-insta','#ye-today'];
    roots.forEach(sel=>{
      const el=$(sel); if(!el)return;
      scan(el);
      watch(el,changes=>{
        for(const change of changes) {
          change.removedNodes.forEach(n=>{
            if(n.nodeType===1 && !n.isConnected) all('.ars-years .yt-tabs',n).forEach(row=>row._arsObserver?.disconnect());
          });
          change.addedNodes.forEach(n=>{if(n.nodeType===1 && n.isConnected)scan(n);});
        }
        if(el===tweets && changes.some(c=>c.target===tweets||c.target.id==='tw-feed'||c.target.id==='tw-years')) enhanceFeed();
      });
    });
    const modals = new Map();
    function watchModal(m) {
      const observer = new MutationObserver(()=>{
        if (!m.isConnected || !$('.yz-x',m)) return;
        gallery(m);
        observer.disconnect(); modals.delete(m);
      });
      if ($('.yz-x',m)) { gallery(m); return; }
      modals.set(m, observer);
      observer.observe(m,{childList:true,subtree:true});
    }
    all('.yz-modal').forEach(watchModal);
    watch(document.body, changes=>{
      for(const c of changes) {
        c.removedNodes.forEach(n=>{modals.get(n)?.disconnect();modals.delete(n);});
        c.addedNodes.forEach(n=>{if(n.nodeType===1&&n.isConnected&&n.matches('.yz-modal'))watchModal(n);});
      }
    },{childList:true});
    enhanceFeed();
    (window._pageCleanup ||= []).push(()=>{
      observers.forEach(o=>o.disconnect());
      modals.forEach(o=>o.disconnect());
      autoload?.disconnect();
      all('.ars-years .yt-tabs').forEach(row=>row._arsObserver?.disconnect());
      delete tweets.dataset.arsMounted;
    });
  };
})();
