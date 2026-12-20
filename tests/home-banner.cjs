// Run with Node and Playwright. All network responses are local, including the ad.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../frontend/api/banner-policy.js');
const base = 'https://www.wavernrs.com';
const key = 'f55761bcc6d107ae448b97aa362b989e';
const site = path.resolve(__dirname, '../frontend');

async function check(browser, width, mode) {
  const page = await browser.newPage({ viewport:{width,height:800} });
  page.setDefaultTimeout(6000);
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
    if (url.href === base+'/') {
      const html = fs.readFileSync(path.join(site,'index.html'),'utf8');
      const src = 'https://bauval.org/22/'+key;
      assert.ok(html.includes('data-cfasync="false" src="'+src+'"'));
      const script = `parent.postMessage('test-load','*');` + (mode === 'blocked' ? '' : `
        document.write('<iframe width="320" height="50" title="Test banner"></iframe>');
        try { parent.localStorage.getItem("test"); window.unsafe = true; } catch (_) {}
      `);
      const stub = 'data:application/javascript;base64,'+Buffer.from(script).toString('base64');
      return route.fulfill({contentType:'text/html',body:html.replaceAll(src,stub)});
    }
    if (url.origin !== base) return route.fulfill({json:[]});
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
    await page.goto(base+'/');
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
      if (mode === 'offline' || mode === 'blocked') {
        await slot.waitFor({state:'detached'});
        assert.equal(await loads(),mode === 'offline'?0:1);
      } else {
        const frame = slot.locator('iframe');
        await frame.scrollIntoViewIfNeeded();
        const ad = frame.contentFrame().locator('iframe[title="Test banner"]');
        await ad.waitFor();
        const rect = await ad.boundingBox();
        assert.equal(rect.width,320);
        assert.equal(rect.height,50);
        assert.ok(rect.x>=-0.5 && rect.x+320<=width+0.5,JSON.stringify(rect));
        const opts=await ad.evaluate(el=>({opts:el.ownerDocument.defaultView.atOptions, unsafe:!!el.ownerDocument.defaultView.unsafe}));
        assert.deepEqual(opts,{opts:{key,format:'iframe',height:50,width:320,params:{}},unsafe:false});
        assert.equal(await page.evaluate(()=>typeof window.atOptions),'undefined');
        await page.evaluate(()=>{renderMixed();renderBody()});
        assert.equal(await loads(),1);
        if(mode === 'ask') {
          await page.evaluate(()=>window.navigate('/privacy'));
          await page.waitForSelector('#pv-banner');
          assert.equal(await page.locator('#pv-banner').inputValue(),'on');
          assert.equal(await slot.count(),0);
          await page.selectOption('#pv-banner','off');
          await page.evaluate(()=>window.navigate('/'));
          await slot.waitFor({state:'attached'});
          assert.equal(await slot.isVisible(),false);
          assert.equal(await loads(),1);
        }
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',width,mode,await loads());
  } catch(e) {console.error(width,mode,errors.slice(0,3),e.message); throw e;}
  finally { await page.close(); }
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for (const [width, mode] of [[320,'normal'],[390,'ask'],[1400,'normal'],[375,'gpc'],[310,'narrow'],[375,'offline'],[390,'blocked']]) await check(browser,width,mode);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
