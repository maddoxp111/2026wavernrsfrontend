// Run with Node and Playwright. All network responses are local, including the ad.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../frontend/api/banner-policy.js');
const banner = require('../frontend/api/home-banner.js');
const base = 'https://www.wavernrs.com';
const keys = {
  1:'e82dc5cb17596c1529663c270bd7e85e',
  2:'f5f7d96911112119ddd557490656fc02',
  3:'f55761bcc6d107ae448b97aa362b989e'
};
const site = path.resolve(__dirname, '../frontend');

async function check(browser, width, mode) {
  const page = await browser.newPage({ viewport:{width,height:800} });
  page.setDefaultTimeout(11000);
  const errors = [];
  const loads = () => page.evaluate(()=>window.bannerLoads);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.bannerLoads=0;
    window.addEventListener('message', e=>{if(e.data==='test-load')window.bannerLoads++});
  });
  if (mode === 'gpc') await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  await page.context().route('**/*', async route=>{
    const url = new URL(route.request().url());
    if (url.pathname === '/api/home-banner') {
      if (mode === 'blocked') return route.abort();
      const headers = {};
      let html;
      assert.equal(url.origin,'https://ads.wavernrs.com');
      const placement = url.searchParams.get('placement');
      const key = keys[placement];
      assert.ok(key);
      banner({query:{placement},headers:{host:url.hostname,'sec-fetch-dest':'iframe','sec-fetch-site':'same-site',referer:base+'/'}},{
        setHeader:(k,v)=>headers[k]=v, end:b=>html=b
      });
      const src = 'https://bauval.org/22/'+key;
      assert.ok(html.includes('data-cfasync="false" src="'+src+'"'));
      let script = `parent.postMessage('test-load','*');`;
      if (mode === 'pixel') {
        script += `document.write('<iframe width="1" height="1" srcdoc="tracking"></iframe><iframe width="320" height="50" src="about:blank"></iframe>');`;
      } else if (mode !== 'empty' && !(mode === 'partial' && placement === '2')) {
        script += `
          function fill() {
            const ad = document.createElement('iframe');
            ad.title='Test banner';
            ad.width=320;
            ad.height=50;
            ad.src='about:blank';
            document.body.append(ad);
            // Reproduce Adsterra's two-step insertion, including the delayed write.
            setTimeout(function() {
              const doc=ad.contentWindow.document;
              doc.open();
              doc.write('<body style="margin:0"><a style="display:block;width:320px;height:50px;background:purple">Test</a></body>');
              doc.close();
            },100);
          }
          try { parent.localStorage.getItem("test"); window.unsafe = true; } catch (_) {}
        ` + (mode === 'late' ? 'setTimeout(fill, 1000)' : 'fill()');
      }
      const stub = 'data:application/javascript;base64,'+Buffer.from(script).toString('base64');
      return route.fulfill({headers, body:html.replaceAll(src,stub)});
    }
    if (url.origin !== base) {
      const track = {id:'song',title:'Test edit',artists:{display_name:'Editor'},duration:120};
      if (url.pathname==='/api/tracks/song') return route.fulfill({json:track});
      if (url.pathname==='/api/albums/comp') return route.fulfill({json:{
        id:'comp',title:'Test comp',artists:track.artists,album_tracks:[{position:1,tracks:track}]
      }});
      return route.fulfill({json:[]});
    }
    if (url.pathname === '/api/banner-policy') {
      if (mode === 'offline') return route.abort();
      let output;
      policy({ headers:{ 'x-vercel-ip-country': mode === 'ask' ? 'GB':'US' } },{
        setHeader:(k,v)=>assert.equal(v,'private, no-store'), json:b=>output=b
      });
      return route.fulfill({json:output});
    }
    let file = path.join(site,url.pathname === '/'?'index.html':url.pathname);
    if (!path.extname(file)) file+='.html';
    if (file.startsWith(site+'/') && fs.existsSync(file)) return route.fulfill({path:file});
    return route.fulfill({json:{}});
  });
  try {
    if (mode === 'routes') {
      for (const path of ['/', '/discover','/album?id=comp','/track?id=song','/charts','/search','/extras','/about','/privacy','/','/login','/register','/status']) {
        if (page.url()==='about:blank' || ['/login','/register','/status'].includes(path))
          await page.goto(base+path);
        else await page.evaluate(path=>window.navigate(path),path);
        const slot=page.locator('.hm-banner');
        await page.waitForURL(base+path);
        await slot.waitFor({state:'visible',timeout:4000});
        await slot.scrollIntoViewIfNeeded();
        await slot.getByText('Advertisement',{exact:true}).waitFor({timeout:4000});
        assert.equal(await slot.count(),1);
        const bounds=await slot.locator('iframe').evaluateAll(list=>list.map(el=>el.getBoundingClientRect().toJSON()));
        assert.ok(bounds.length>=1 && bounds.length<=3);
        if (width===390) assert.deepEqual(bounds.map(b=>b.width),[320]);
        assert.ok(bounds.every(b=>b.x>=-0.5 && b.right<=width+0.5 && b.width===320 && b.height===50));
        console.log('route',path,width,bounds.length);
      }
      return;
    }
    const diagnostic = mode !== 'normal';
    await page.goto(base+'/' + (diagnostic?'?banner-check=1':''));
    const result = page.locator('.hm-check [role="status"]');
    if (diagnostic) await result.waitFor();
    else assert.equal(await result.count(),0);
    const slot = page.locator('.hm-banner');
    await slot.waitFor({state:'attached'});
    if (mode === 'gpc' || width < 320) {
      assert.equal(await slot.isVisible(),false);
      assert.equal(await loads(),0);
    } else {
      await slot.scrollIntoViewIfNeeded();
      if (mode === 'ask' || mode === 'offline') {
        assert.equal(await loads(),0);
        await slot.getByText(mode === 'ask'?'Allow':'No thanks',{exact:true}).click();
      }
      if (['offline','blocked','empty','pixel'].includes(mode)) {
        if (mode !== 'offline') {
          await page.waitForTimeout(400);
          assert.equal(await slot.getByText('Advertisement',{exact:true}).count(),0);
        }
        await slot.waitFor({state:'detached'});
        assert.equal(await loads(),['offline','blocked'].includes(mode)?0:1);
      } else {
        const frames = slot.locator('iframe');
        const frame = frames.first();
        await frame.scrollIntoViewIfNeeded();
        const ad = frame.contentFrame().locator('iframe[title="Test banner"]');
        if (mode === 'late') {
          await page.waitForFunction(()=>window.bannerLoads===1);
          assert.equal(await slot.getByText('Advertisement',{exact:true}).count(),0);
        }
        await ad.waitFor();
        await slot.getByText('Advertisement',{exact:true}).waitFor();
        const expected = width >= 1100 ? [1,2,3] : width > 768 ? [1,3] : [3];
        await page.waitForFunction(n=>window.bannerLoads===n,expected.length);
        if (mode === 'partial') {
          await page.waitForFunction(()=>document.querySelectorAll('.hm-strip iframe').length===2);
          expected.splice(1,1);
        }
        assert.equal(await frames.count(),expected.length);
        const section = await slot.boundingBox();
        const boxes = [];
        for (const [i,id] of expected.entries()) {
          const inner = frames.nth(i).contentFrame().locator('iframe[title="Test banner"]');
          const opts = await inner.evaluate(el=>({opts:el.ownerDocument.defaultView.atOptions, unsafe:!!el.ownerDocument.defaultView.unsafe}));
          assert.deepEqual(opts,{opts:{key:keys[id],format:'iframe',height:50,width:320,params:{}},unsafe:false});
          const box = await frames.nth(i).boundingBox();
          assert.equal(box.width,320);
          assert.equal(box.height,50);
          assert.ok(box.x>=-0.5 && box.x+box.width<=width+0.5);
          if (i) {
            assert.equal(box.y,boxes[0].y);
            assert.equal(box.x-boxes[i-1].x,336);
          }
          boxes.push(box);
        }
        assert.ok(Math.abs((boxes[0].x+boxes.at(-1).x+320)/2-section.x-section.width/2)<1);
        assert.equal(await page.evaluate(()=>typeof window.atOptions),'undefined');
        await page.evaluate(()=>{renderMixed();renderBody()});
        if (width === 1520 && mode === 'normal') {
          for (const [viewport,ids,count] of [[772,['1','3'],3],[390,['3'],3],[1520,['1','2','3'],5]]) {
            await page.setViewportSize({width:viewport,height:800});
            await page.waitForFunction(n=>document.querySelectorAll('.hm-strip iframe').length===n,ids.length);
            await page.waitForFunction(n=>window.bannerLoads===n,count);
            assert.deepEqual(await frames.evaluateAll(list=>list.map(el=>new URL(el.src).searchParams.get('placement'))),ids);
          }
        }
        if(mode === 'ask') {
          await page.evaluate(()=>window.navigate('/privacy'));
          await page.waitForSelector('#pv-banner');
          assert.equal(await page.locator('#pv-banner').inputValue(),'on');
          await slot.waitFor({state:'attached'});
          assert.equal(await slot.count(),1);
          await page.selectOption('#pv-banner','off');
          await page.evaluate(()=>window.navigate('/?banner-check=1'));
          await slot.waitFor({state:'attached'});
          assert.equal(await slot.isVisible(),false);
          assert.equal(await frames.count(),0);
        }
      }
    }
    const expected = {
      partial:'2 banners loaded', gpc:'Global Privacy Control', narrow:'wider window', offline:'declined', blocked:'could not open',
      empty:'no banner appeared', pixel:'stayed blank', late:'banner loaded', ask:'off in your privacy settings'
    };
    if (diagnostic) assert.ok((await result.innerText()).includes(expected[mode]));
    assert.deepEqual(errors,[]);
    console.log('PASS',width,mode,await loads());
  } catch(e) {console.error(width,mode,errors.slice(0,3),e.message,await page.locator('.hm-banner').evaluateAll(list=>list.map(el=>[el.clientWidth,el.querySelectorAll('iframe').length,innerWidth]))); throw e;}
  finally { await page.close(); }
}
(async()=>{
  for (const headers of [
    {host:'ads.wavernrs.com','sec-fetch-dest':'document'},
    {host:'ads.wavernrs.com','sec-fetch-site':'cross-site'},
    {host:'ads.wavernrs.com',referer:'https://other.example/'},
    {host:'www.wavernrs.com','sec-fetch-dest':'iframe'}
  ]) {
    let code;
    banner({ headers },{setHeader(){}, status(n){code=n; return this;}, end(body){assert.equal(body,undefined);}});
    assert.equal(code,204);
  }
  let invalid;
  banner({headers:{host:'ads.wavernrs.com'},query:{width:'999'}},{setHeader(){},status(n){invalid=n;return this;},end(){}});
  assert.equal(invalid,400);
  for (const placement of ['0','4','728',['1']]) {
    let status;
    banner({headers:{host:'ads.wavernrs.com'},query:{placement}},{setHeader(){},status(n){status=n;return this;},end(){}});
    assert.equal(status,400);
  }
  const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    if (process.env.ROUTES) return await Promise.all([390,1520].map(w=>check(browser,w,'routes')));
    for (const batch of [
      [[320,'normal'],[390,'ask'],[1520,'normal'],[1100,'normal']],
      [[920,'normal'],[1230,'normal'],[820,'normal'],[772,'normal']],
      [[375,'gpc'],[310,'narrow'],[375,'offline'],[390,'late']],
      [[390,'blocked'],[390,'empty'],[390,'pixel'],[1520,'partial']]
    ]) await Promise.all(batch.map(([width, mode])=>check(browser,width,mode)));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
