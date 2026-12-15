// Shared by Home and Discover. Reuse public reads across quick tab changes.
// A fresh page permutation keeps Show more stable without requesting the
// entire tracker catalog. The server rotates the underlying pool each minute.
(function(){
  if(window.wvCatalog)return;
  const pages=new Map();
  function album(id){
    for(const hit of pages.values()){
      if(hit.until<Date.now())continue;
      const item=hit.items?.find(a=>a._type==='album'&&a.id===id);
      if(item)return item;
    }
  }
  function shuffled(list){
    const items=list.slice();
    for(let i=items.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  }
  async function page(params,preload=false){
    const query=new URLSearchParams(params);
    const url='/discover/catalog?'+query;
    const now=Date.now();
    let hit=pages.get(url);
    if(!hit||hit.until<now){
      hit={gen:window._wvNavGen||0,until:now+45000,preload,promise:preload?_apiOnce(url,{},null):api(url)};
      pages.set(url,hit);
      if(pages.size>12)pages.delete(pages.keys().next().value);
      hit.promise.catch(()=>{if(pages.get(url)===hit)pages.delete(url)});
    }
    let result;
    try{result=await hit.promise}
    catch(e){
      // A navigation can cancel the previous page's in-flight preload.
      if(hit.preload&&!preload)return page(query);
      if(!e.navAborted||hit.gen===(window._wvNavGen||0))throw e;
      return page(query);
    }
    if(!Array.isArray(result?.items)){
      if(pages.get(url)===hit)pages.delete(url);
      throw Error('Invalid catalog response');
    }
    hit.items=result.items;
    return query.get('sort')==='mix'?{...result,items:shuffled(result.items)}:result;
  }
  function warmComps(){
    if(navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||''))return;
    page('kind=comps&sort=relevant&offset=0&limit=48',true).catch(()=>{});
  }
  let hover;
  function warm(e){
    const a=e.target.closest?.('.ds-item a, #hm-mixed a, .hx a');
    if(!a||!a.pathname.endsWith('/album'))return;
    const id=new URL(a.href).searchParams.get('id');
    clearTimeout(hover);
    if(e.type==='pointerover'){
      if(e.pointerType==='mouse')hover=setTimeout(()=>{if(a.matches(':hover'))wvWarmAlbum(id)},135);
    }else wvWarmAlbum(id);
  }
  for(const event of ['pointerdown','pointerover','focusin'])document.addEventListener(event,warm,{passive:true});
  window.wvCatalog={page,album,warmComps,seed:()=>Math.floor(Date.now()/60000)};
})();
