// Run with Node and Playwright. All network responses are local, including the ad.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../frontend/api/banner-policy.js');
const banner = require('../frontend/api/home-banner.js');
const base = 'https://www.wavernrs.com';
const key = 'f55761bcc6d107ae448b97aa362b989e';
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
      banner({headers:{host:url.hostname,'sec-fetch-dest':'iframe','sec-fetch-site':'same-site',referer:base+'/'}},{
        setHeader:(k,v)=>headers[k]=v, end:b=>html=b
      });
      const src = 'https://bauval.org/22/'+key;
      assert.ok(html.includes('data-cfasync="false" src="'+src+'"'));
      let script = `parent.postMessage('test-load','*');`;
      if (mode === 'pixel') {
        script += `document.write('<iframe width="1" height="1" srcdoc="tracking"></iframe><iframe width="320" height="50" src="about:blank"></iframe>');`;
      } else if (mode !== 'empty') {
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
    const diagnostic = mode !== 'normal';
    await page.goto(base+'/' + (diagnostic?'?banner-check=1':''));
    const result = page.locator('.hm-check [role="status"]');
    assert.equal(await result.count(),diagnostic?1:0);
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
        const frame = slot.locator('iframe');
        await frame.scrollIntoViewIfNeeded();
        const ad = frame.contentFrame().locator('iframe[title="Test banner"]');
        if (mode === 'late') {
          await page.waitForFunction(()=>window.bannerLoads===1);
          assert.equal(await slot.getByText('Advertisement',{exact:true}).count(),0);
        }
        await ad.waitFor();
        await slot.getByText('Advertisement',{exact:true}).waitFor();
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
          await page.evaluate(()=>window.navigate('/?banner-check=1'));
          await slot.waitFor({state:'attached'});
          assert.equal(await slot.isVisible(),false);
          assert.equal(await loads(),1);
        }
      }
    }
    const expected = {
      gpc:'Global Privacy Control', narrow:'wider window', offline:'declined', blocked:'could not open',
      empty:'no banner appeared', pixel:'stayed blank', late:'banner loaded', ask:'off in your privacy settings'
    };
    if (diagnostic) assert.ok((await result.innerText()).includes(expected[mode]));
    assert.deepEqual(errors,[]);
    console.log('PASS',width,mode,await loads());
  } catch(e) {console.error(width,mode,errors.slice(0,3),e.message); throw e;}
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
  const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for (const batch of [
      [[320,'normal'],[390,'ask'],[1400,'normal']],
      [[375,'gpc'],[310,'narrow'],[375,'offline'],[390,'late']],
      [[390,'blocked'],[390,'empty'],[390,'pixel']]
    ]) await Promise.all(batch.map(([width, mode])=>check(browser,width,mode)));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
