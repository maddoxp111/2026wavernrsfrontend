(() => {
  'use strict';
  const kinds = {relevant:'Relevant',all:'All',comps:'Comps',edits:'Edits'};
  const sources = {all:'All sources',yedits:'Yedits.xyz',yetracker:'yedits.yetracker.cc',discord:'Discord',reddit:'Reddit',upload:'WAVERNRS uploads',archive:'All archives',other:'Other sources'};
  const sorts = {relevant:'Recommended',newest:'Newest first',plays:'Most played',likes:'External likes',oldest:'Oldest first',title:'Title A–Z',artist:'Editor A–Z'};
  const lengths = {'':'Any length',1:'1 track',2:'2–5 tracks',6:'6–10 tracks',11:'11–20 tracks',21:'21+ tracks'};
  const covers = {'':'Any artwork',yes:'With artwork',no:'No artwork'};
  const svg = path => '<svg viewBox="0 0 24 24" aria-hidden="true">'+path+'</svg>';
  const arrow = svg('<path d="m6 9 6 6 6-6"/>');
  const options = values => Object.entries(values).map(([key,label])=>'<option value="'+escHtml(key)+'">'+escHtml(label)+'</option>').join('');
  const choose = (o,k,d) => Object.hasOwn(o,k) ? k : d;
  const dateValue = s => /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  const idValue = s => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s) ? s : '';
  const eraValue = s => s && s !== 'all' && s.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) ? s : '';
  const href = item => (item._type==='album'?'/album':'/track')+'?id='+encodeURIComponent(item.id);
  function card(item,priority,filteredByEra) {
    const editor = item.archive_artist_name || item.artists?.display_name || 'Unknown editor';
    const title = item.title || 'Untitled';
    const cover = /^https?:\/\//i.test(item.cover_url) ? item.cover_url : '';
    const image = cover ? '<img src="'+escHtml(wvImg(cover,matchMedia("(max-width:600px)").matches?320:420))+'" data-original="'+escHtml(cover)+'" alt="" '+(priority?'loading="eager" fetchpriority="high"':'loading="lazy"')+' decoding="async">' : '';
    const label = item.source_label || ({upload:'Uploaded',yedits:'Yedits.xyz',discord:'Discord',reddit:'Reddit'})[item.source] || (item.is_archive?'Source unknown':'Uploaded');
    const eraLink = !filteredByEra && eraValue(item.era_slug) && item.era_name ?
      '<a class="ds-era-link" href="/discover?era='+encodeURIComponent(item.era_slug)+'" title="Browse '+escHtml(item.era_name)+'">'+escHtml(item.era_name)+'</a>' : '';
    return '<article class="ds-item"><a href="'+href(item)+'"><span class="ds-sleeve">'+
      '<span class="ds-art" aria-hidden="true" style="background:'+coverGradient(title)+'">'+escHtml(Array.from(title)[0])+'</span>'+image+
      '<span class="ds-badge">'+escHtml(label)+'</span></span><b class="ds-title" title="'+escHtml(title)+'">'+escHtml(title)+'</b>'+
      '<span class="ds-sub" title="'+escHtml(editor)+'">'+(item.kind==='comp'?'Comp':'Edit')+' · '+escHtml(editor)+'</span></a>'+eraLink+
      '<button type="button" data-ds-play="'+escHtml(item.id)+'" aria-label="Play '+escHtml(title)+'">'+svg('<path d="M7 4v16l13-8Z"/>')+'</button></article>';
  }

  window.renderDiscover = function() {
    const root = document.getElementById('discover-content');
    const params = new URLSearchParams(location.search);
    const view = ['top','trackers'].includes(params.get('view')) ? params.get('view') : 'all';
    document.querySelector('.ds-nav [data-view="'+view+'"]').setAttribute('aria-current','page');
    if (view!=='all') {
      document.title = (view==='top'?'Top 150 comps of all time':'Yedits trackers')+' — wavernrs';
      window.renderDiscoverCurated(view,root);
      return;
    }
    root.innerHTML = `
      <form class="ds-form" role="search" aria-label="Explore music">
        <div class="ds-tools">
          <div class="ds-kind" role="group" aria-label="Release type">${Object.entries(kinds).map(([k,v])=>'<button type="button" data-kind="'+k+'">'+v+'</button>').join('')}</div>
          <label class="ds-query">${svg('<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 5 5"/>')}<input name="q" type="search" aria-label="Find a release or editor" maxlength="100" autocomplete="off" placeholder="Release or editor"></label>
          <label class="ds-select ds-era"><select name="era" aria-label="Ye era or album"><option value="">All eras</option></select>${arrow}</label>
          <label class="ds-select ds-source"><select name="source" aria-label="Source">${options(sources)}</select>${arrow}</label>
          <button type="button" class="ds-tune" aria-label="Filters" aria-expanded="false" aria-controls="ds-advanced">${svg('<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>')}<span>Filters</span></button>
        </div>
        <div id="ds-advanced" class="ds-advanced" hidden>
          <label>Tracks<select name="lengthRange">${options(lengths)}</select></label>
          <label>Artwork<select name="cover">${options(covers)}</select></label>
          <label>From<input type="date" name="from"></label><label>Through<input type="date" name="to"></label>
        </div>
        <div class="ds-chips"></div>
        <a class="ds-yetracker" href="/tracker?t=yedits" hidden>View the full tracker ↗</a>
        <details class="ds-unlinked" hidden>
          <summary>Comps without a WAVERNRS link</summary>
          <div class="ds-unlinked-list"></div>
        </details>
        <div class="ds-summary"><span role="status"></span>
          <button type="button" class="ds-shuffle" title="Shuffle tracker and Top 150 picks">${svg('<path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c1.7 0 3-1.4 4-3m4-6c1-1.6 2.3-3 4-3h3m-3-3 3 3-3 3"/>')}Shuffle</button>
          <label class="ds-order"><select name="sort" aria-label="Sort releases">${options(sorts)}</select>${arrow}</label>
        </div>
      </form>
      <div class="ds-grid"></div><div class="ds-end"></div>`;
    const form = root.querySelector('form'), field = name => form.elements.namedItem(name);
    const find = sel => root.querySelector(sel);
    const grid = find('.ds-grid'), end = find('.ds-end'), status = find('[role=status]');
    const extra = find('.ds-advanced'), toggle = find('.ds-tune'), chips = find('.ds-chips');
    // Keep a stable shuffle for the life of this view, including Show more.
    let seed=wvCatalog.seed();
    const hasQuery=['q','source','sort','era','lengthRange','cover','from','to'].some(k=>params.has(k));
    let kind = choose(kinds,params.get('kind'),hasQuery?'all':'relevant');
    field('q').value=(params.get('q')||'').slice(0,100);
    field('source').value=params.get('source')==='yedits.yetracker.cc'?'yetracker':choose(sources,params.get('source'),'all');
    if(field('source').value==='yetracker')kind='comps';
    field('sort').value=choose(sorts,params.get('sort'),'relevant');
    field('lengthRange').value=choose(lengths,params.get('lengthRange'),'');
    field('cover').value=choose(covers,params.get('cover'),'');
    for (const k of ['from','to']) field(k).value=dateValue(params.get(k));
    const era = eraValue(params.get('era')?.toLowerCase());
    if (era) field('era').add(new Option('Selected era',era,true,true));
    let erasRequested=false;
    async function eras() {
      if(erasRequested)return;
      erasRequested=true;
      try {
        // Keep saved links to the original archive era IDs working.
        const archive = async () => (await api('/archive/eras')).items.slice().sort((a,b)=>a.position-b.position);
        const list = await api('/discover/eras').catch(archive);
        const legacy = idValue(era) && !list.some(e=>e.id===era)
          ? await archive().then(rows=>rows.find(e=>e.id===era)).catch(()=>null) : null;
        if(!root.isConnected)return;
        const picked=field('era').value;
        field('era').replaceChildren(new Option('All eras',''),...list.map(e=>new Option(e.name,e.id)));
        if(picked && !list.some(e=>e.id===picked))field('era').add(new Option(legacy?.name || 'Selected era',picked));
        field('era').value=picked;
        selection();
      }catch{
        erasRequested=false;
        if(root.isConnected)field('era').options[0].text='Eras unavailable';
      }
    }
    eras();
    field('era').onfocus=eras;
    toggle.onclick=()=>{
      extra.hidden=!extra.hidden;
      toggle.setAttribute('aria-expanded',String(!extra.hidden));
    };
    const missing=find('.ds-unlinked'), list=find('.ds-unlinked-list');
    let unlinked,loadingMissing=false;
    function drawMissing(){
      if(!missing.open||missing.hidden||!unlinked)return;
      const q=field('q').value.trim().toLowerCase();
      const shown=unlinked.filter(e=>[e.name,e.creator,e.era].some(s=>String(s||'').toLowerCase().includes(q)));
      list.replaceChildren();
      if(!shown.length){list.textContent=q?'No matching tracker entries.':'All tracker entries have links.';return}
      for(const e of shown){
        const row=document.createElement('a'), title=document.createElement('strong'), info=document.createElement('small');
        row.href='/tracker?t=yedits&era='+encodeURIComponent(e.es);
        title.textContent=e.name;
        info.textContent=[e.creator,e.era].filter(Boolean).join(' · ');
        row.append(title,info);list.append(row);
      }
    }
    missing.ontoggle=async()=>{
      if(!missing.open||missing.hidden||loadingMissing)return;
      if(unlinked){drawMissing();return}
      loadingMissing=true;
      list.textContent='Checking tracker…';
      try{
        const result=await api('/trackers/yedits/missing?kind=comp');
        unlinked=result.items.filter(e=>e.es&&e.name);
        drawMissing();
      }catch{
        list.innerHTML='<a href="/tracker?t=yedits&kind=missing">Open the list in Trackers ↗</a>';
      }finally{loadingMissing=false}
    };
    const advanced=['era','lengthRange','cover','from','to'];
    const defaults={kind:'relevant',q:'',source:'all',sort:'relevant',era:'',lengthRange:'',cover:'',from:'',to:''};
    function values() {
      const query=new URLSearchParams();
      for(const [name,initial] of Object.entries(defaults)){
        const val=name==='kind'?kind:field(name).value.trim();
        if(val!==initial)query.set(name,val);
      }
      if(kind==='relevant'&&query.toString())query.set('kind','relevant');
      return query;
    }
    function selection(){
      for(const btn of form.querySelectorAll('[data-kind]'))btn.setAttribute('aria-pressed',String(btn.dataset.kind===kind));
      const mix=kind==='relevant';
      find('.ds-era').classList.toggle('is-active',!!field('era').value);
      find('.ds-yetracker').hidden=field('source').value!=='yetracker';
      missing.hidden=field('source').value!=='yetracker'||advanced.some(k=>field(k).value);
      if(missing.hidden)missing.open=false;
      else drawMissing();
      find('.ds-order').hidden=mix;
      find('.ds-shuffle').hidden=!mix;
      const query=values();
      chips.replaceChildren();
      for(const name of advanced){
        if(!query.has(name))continue;
        const el=field(name), btn=document.createElement('button');
        const label=el.selectedOptions?.[0]?.text || (name==='from'?'From ':'Through ')+el.value;
        btn.type='button';
        btn.innerHTML=escHtml(label)+svg('<path d="m7 7 10 10m0-10L7 17"/>');
        btn.setAttribute('aria-label','Remove '+label);
        btn.onclick=()=>{el.value='';refresh()};
        chips.append(btn);
      }
      if(query.toString()){
        const clear=document.createElement('button');
        clear.type='button';clear.textContent='Clear all';
        clear.onclick=()=>{for(const [k,v] of Object.entries(defaults))if(k!=='kind')field(k).value=v;kind='relevant';refresh()};
        chips.append(clear);
      }
      return query;
    }
    let serial=0, timer, count=0, total=0;
    const releases = new Map();
    function next(label,fn){
      end.innerHTML='<button class="ds-more" type="button">'+label+'</button>';
      end.firstChild.onclick=fn;
    }
    async function load(query,version){
      if(!root.isConnected||version!==serial)return;
      const offset=count;
      const length=query.get('lengthRange');
      query.delete('lengthRange');
      if(length){
        query.set('min_tracks',length);
        if(length!=='21')query.set('max_tracks',({1:1,2:5,6:10,11:20})[length]);
      }
      if(kind==='relevant'){
        query.delete('kind');query.set('sort','mix');query.set('seed',seed);
      }else if(!query.has('sort'))query.set('sort','relevant');
      query.set('offset',offset);query.set('limit',48);
      end.replaceChildren();
      status.textContent=offset?'Loading more…':'Finding music…';
      grid.setAttribute('aria-busy','true');
      try{
        const d=await wvCatalog.page(query);
        if(!root.isConnected||version!==serial)return;
        if(!Array.isArray(d.items))throw Error();
        if(!offset){
          grid.replaceChildren();
          const lead=d.items.find(a=>a.cover_url);
          window.setPageBgImage?.(lead?.cover_url || '',lead?.title || 'Discover');
        }
        if(d.total!=null)total=Number(d.total);
        const cards=[];
        for(const item of d.items){
          if(releases.has(item.id))continue;
          releases.set(item.id,item);
          cards.push(card(item,!offset&&cards.length<4,query.has('era')));
        }
        grid.insertAdjacentHTML('beforeend',cards.join(''));
        count+=d.items.length;
        status.textContent=kind==='relevant'?'Trackers & Top 150':total.toLocaleString()+(total===1?' release':' releases');
        if(!count)grid.innerHTML='<div class="ds-empty">No releases match these filters.</div>';
        if(d.has_more&&d.items.length)next('Show more',()=>load(values(),version));
      }catch(err){
        if(!root.isConnected||version!==serial)return;
        if(!offset)grid.replaceChildren();
        if(err?.status===400 && query.has('era') && !idValue(query.get('era'))){
          status.textContent='That era is unavailable';
          next('Show all eras',()=>{field('era').value='';refresh()});
          return;
        }
        status.textContent='Couldn’t load releases';
        next('Try again',()=>load(values(),version));
      }finally{
        if(version===serial)grid.removeAttribute('aria-busy');
      }
    }
    function refresh(delay=0){
      clearTimeout(timer);const version=++serial;
      count=0;total=0;releases.clear();end.replaceChildren();
      const query=selection();
      history.replaceState(history.state,'',location.pathname+(query.toString()?'?'+query:''));
      grid.replaceChildren();
      grid.removeAttribute('aria-busy');
      if(field('from').value && field('to').value && field('from').value>field('to').value){
        status.textContent='Check date range';
        grid.innerHTML='<div class="ds-empty">Choose an end date on or after the start date.</div>';
        return;
      }
      status.textContent='Finding music…';
      timer=setTimeout(()=>load(query,version),delay);
    }
    const comps=find('[data-kind="comps"]');
    comps.addEventListener('pointerenter',wvCatalog.warmComps,{once:true});
    comps.addEventListener('focus',wvCatalog.warmComps,{once:true});
    form.onsubmit=e=>{e.preventDefault();refresh()};
    find('.ds-shuffle').onclick=()=>{seed=crypto.getRandomValues(new Uint32Array(1))[0];refresh()};
    function allMusic(){if(kind==='relevant')kind='all'}
    form.onchange=e=>{
      if(e.target===field('era')&&e.target.value)allMusic();
      if(e.target===field('source')&&e.target.value!=='all'){
        allMusic();
        if(e.target.value==='yetracker')kind='comps';
      }
      if(e.target!==field('q'))refresh();
    };
    field('q').oninput=()=>{if(field('q').value.trim())allMusic();refresh(300)};
    for(const btn of form.querySelectorAll('[data-kind]'))btn.onclick=()=>{kind=btn.dataset.kind;if(kind==='edits'&&field('source').value==='yetracker')field('source').value='all';if(kind==='relevant'){field('source').value='all';field('sort').value='relevant';seed=crypto.getRandomValues(new Uint32Array(1))[0]}refresh()};
    grid.addEventListener('error',e=>{
      const img=e.target;if(img.tagName!=='IMG')return;
      if(img.dataset.original&&img.src!==img.dataset.original){img.src=img.dataset.original;delete img.dataset.original}
      else img.remove();
    },true);
    grid.onclick=async e=>{
      const btn=e.target.closest('[data-ds-play]');
      if(!btn||btn.disabled)return;
      const item=releases.get(btn.dataset.dsPlay);
      if(!item)return;
      btn.disabled=true;
      try{
        if(item._type==='album')await playCompById(item.id,{album:item});
        else{
          const t=item.ia_url?item:await api('/tracks/'+encodeURIComponent(item.id));
          if(!t.ia_url)throw Error();
          playTrack({...t,artist_name:t.artists?.display_name||item.artists?.display_name||''});
        }
      }catch{window.wvToast?.('Couldn’t play this release','error')}
      finally{btn.disabled=false}
    };
    refresh();
    if(kind==='relevant')wvCatalog.warmComps();
  };
})();
