const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base='https://www.wavernrs.com';
async function test(b,width){
 const page=await b.newPage({viewport:{width,height:900}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(6000);
 await page.addInitScript(()=>localStorage.setItem('token','fixture'));
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.pathname.startsWith('/api/')){
    const row={username:'Example',id:'example',comp_links:'one',status:'open',claim_type:'transfer',created_at:new Date().toISOString(),staff_note:'Automatic review: Staff will check.'};
    const data={'/api/archive/check':{is_archiver:true},'/api/claims':{claims:[row,{...row,id:'second',staff_note:null}],counts:{open:2}},
      '/api/archive-qc/status':{counts:{review:320},config:{},audio_review:{checked:300,counts:{restore:170,credit:130},updated:new Date().toISOString()}}};
    return r.fulfill({json:data[u.pathname]||{},headers:{'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':'authorization,content-type'}});
  }
  const f=path.join(__dirname,'../frontend',u.pathname==='/archivepanel'?'archivepanel.html':u.pathname);
  if(u.origin===base && fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
  return r.abort();
 });
 try{
   await page.goto(base+'/archivepanel#claims',{waitUntil:'domcontentloaded'});
   await page.getByText('Checked · Needs staff',{exact:false}).first().waitFor();
   await page.selectOption('#cl-state','pending');
   assert.equal(await page.locator('.cl-row').count(),1);
   await page.selectOption('#cl-state','needs_human');
   assert.equal(await page.locator('.cl-row').count(),1);
   assert.match(await page.locator('#cl-list').textContent(),/Staff will check/);
   await page.evaluate(()=>window.arcJump('quality'));
   const card=page.locator('[aria-label="Automatic archive review"]');
   await card.waitFor();
   assert.match(await card.textContent(),/170 restored/);
   await card.locator('summary').click();
   assert.match(await card.innerText(),/Creator credit · 130/);
   assert.ok(await card.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
   assert.deepEqual(errors,[]);
   console.log('PASS claims and quality',width);
 }catch(e){console.log(errors,await page.locator('body').innerText().then(s=>s.slice(0,310)));throw e}
 finally{await page.close()}
}
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{for(const w of [390,1440])await test(b,w)}finally{await b.close()}})();
