(function () {
  'use strict';
  function instagramImage(data,post) {
    const media=(post.media||[])[0]||{};
    const path=post.thumb||media.poster||(!media.video && media.src);
    if(!path) return '';
    return (data.media_root||'https://media.yetour.xyz/yzyinsta').replace(/\/$/,'')+'/'+path.split('/').map(encodeURIComponent).join('/');
  }

  function drawCards(target,cards,st,thumb,esc) {
    const sections=['tracker','tweets','insta','yeezy','tours','disco','yews','timeline','today'];
    const colors=['#405876','#1c6892','#973f6c','#7a6957','#663f92','#a4492b','#525257','#34675c','#793e61'];
    const files=st.visuals||{};
    const albums=(st.disco?.albums||[]).map(a=>a.cover_sm||a.cover).filter(Boolean);
    const photos=[
      (st.unr?.items||[]).find(a=>a.art)?.art,'/images/tweets-jik2.jpg',files.insta,(st.yz||[]).find(Boolean),files.tours,
      albums[2]||albums[0],files.yews,albums[0],files.today
    ];
    const active=target.contains(document.activeElement)&&document.activeElement.dataset.view;
    const live=target.children.length===sections.length;
    sections.forEach((key,index)=>{
      const c=cards.find(t=>t[0]===key);
      if(!c) return;
      const src=photos[index];
      const tile=live?target.children[index]:document.createElement('button');
      if(!live) {
        tile.type='button';tile.className='yh-x';tile.dataset.view=key;
        tile.style.setProperty('--ye-color', colors[index]);
        tile.innerHTML='<span class="ar-index">'+String(index+1).padStart(2,'0')+'</span>'+
          '<span class="yh-x-b"><b>'+esc(c[1])+'</b><span class="ar-caption">'+esc(c[3])+'</span></span>';
        target.appendChild(tile);
      }
      if(c[2]) tile.title=c[2];
      if(src&&tile.dataset.src!==src){
        tile.dataset.src=src;
        const image=new Image();
        image.alt='';image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';
        image.onerror=()=>image.remove();
        image.className='ar-cover';
        image.src=thumb(src,720);
        tile.querySelector('img')?.remove();
        tile.prepend(image);
      }
    });
    if (active && !live) target.querySelector('[data-view="'+active+'"]')?.focus({preventScroll:true});
  }
  function artSources(load,st,update) {
    st.visuals={};
    function set(k,url) {
      if (!url) return;
      st.visuals[k]=url;
      update({});
    }
    load('/ye/yews',900000).then(d=>set('yews',d.editions?.find(a=>a.image)?.image)).catch(()=>{});
    load('/ye/instagram',900000).then(d=>{
      for (const post of (d.posts||[])) {
        const url=instagramImage(d,post);
        if(url){set('insta',url);break;}
      }
    }).catch(()=>{});
    load('/ye/tour/yedia?limit=8&offset=0',900000).then(d=>set('tours',(d.items||[]).find(a=>a.thumb)?.thumb)).catch(()=>{});
  }
  function dateContent(el,md,load,esc) {
    const history=document.createElement('div');
    history.className='ar-events';el.prepend(history);
    const social=document.createElement('div');
    social.className='ar-posts';el.querySelector('.tw-day')?.previousElementSibling?.before(social);
    if(!social.parentNode) el.appendChild(social);
    load('/ye/timeline',900000).then(d=>{
      if(!history.isConnected) return;
      const events=(d.years||[]).flatMap(y=>(y.months||[]).flatMap(m=>m.events||[]))
        .filter(e=>e.date&&e.date.slice(5)===md).sort((a,b)=>b.date.localeCompare(a.date));
      if(!events.length)return;
      el.querySelector('.yt-empty')?.remove();
      history.innerHTML='<h3 class="ds-h">Events</h3>'+events.map(e=>'<a href="/resources?view=timeline&year='+encodeURIComponent(e.date.slice(0,4))+'"><b>'+esc(e.date.slice(0,4))+'</b><span>'+esc(e.text)+'</span></a>').join('');
    }).catch(()=>{});
    load('/ye/instagram',900000).then(d=>{
      if(!social.isConnected) return;
      const posts=(d.posts||[]).filter(p=>p.code&&p.date?.slice(5)===md);
      if(!posts.length)return;
      el.querySelector('.yt-empty')?.remove();
      social.innerHTML='<h3 class="ds-h">Instagram</h3><div class="ar-ig-grid">'+posts.map(p=>{
        const src=instagramImage(d,p);
        const user=p.authors?.[0]?.handle||d.profile?.username||'ye';
        return '<a class="ar-ig" href="/resources?view=insta&post='+encodeURIComponent(p.code)+'"><strong>@'+esc(user)+'<small>'+esc(p.date.slice(0,4))+'</small></strong>'+
          (src?'<img loading="lazy" src="'+esc(src)+'" alt="'+esc(p.alt||'')+'" onerror="this.remove()">':'')+
          '<span>'+esc(p.caption||'View post')+'</span></a>';
      }).join('')+'</div>';
    }).catch(()=>{});
  }
  window.yeArchiveUI={drawCards,artSources,dateContent};
})();
