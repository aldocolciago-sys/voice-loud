// Test in un Chrome vero: microfono finto che "canta" un file WAV sintetico, schermo da telefono.
// Usa CHROME_PATH se impostato, altrimenti il Chromium installato da Playwright.
const test=require('node:test');const assert=require('node:assert/strict');
const http=require('http');const fs=require('fs');const path=require('path');const os=require('os');
const {chromium}=require('playwright');const {voice,wav,P}=require('./synth');
const ROOT=path.join(__dirname,'..');let server,url,browser,tmp;
test.before(async()=>{
  tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vl-'));
  fs.writeFileSync(path.join(tmp,'a3.wav'),wav(voice({...P.pulita,f0:220,secs:6})));
  server=http.createServer((q,r)=>{const f=path.join(ROOT,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);
    if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html':'application/octet-stream'});fs.createReadStream(f).pipe(r)});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));url=`http://127.0.0.1:${server.address().port}/`;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${path.join(tmp,'a3.wav')}`,'--autoplay-policy=no-user-gesture-required']})});
test.after(async()=>{await browser?.close();server?.close()});

async function page(w,h,mobile){const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,permissions:['microphone'],acceptDownloads:true});
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error'&&!/fonts\.(googleapis|gstatic)/.test(m.text()))errs.push(m.text())});
  await pg.goto(url);return{pg,ctx,errs}}

test('telefono 360px: nessuno sbordamento orizzontale e pulsanti grandi abbastanza',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,'larghezza pagina '+sw);
  const small=await pg.evaluate(()=>[...document.querySelectorAll('button,.file,select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.id||e.textContent));
  assert.deepEqual(small,[],'pulsanti sotto 44px');
  fs.mkdirSync(path.join(ROOT,'test-results'),{recursive:true});await pg.screenshot({path:path.join(ROOT,'test-results','telefono-iniziale.png'),fullPage:true});
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: il microfono vero (finto) canta un La3 e l\'app lo riconosce, poi registra e salva',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);
  await pg.click('#mic');await pg.waitForFunction(()=>document.getElementById('st').textContent==='Microfono attivo');
  await pg.waitForFunction(()=>document.getElementById('nn').textContent==='A3',null,{timeout:8000});
  const hz=parseFloat(await pg.textContent('#hz'));assert.ok(Math.abs(hz/220-1)<.01,'Hz '+hz);
  await pg.waitForTimeout(1500);await pg.screenshot({path:path.join(ROOT,'test-results','telefono-microfono.png'),fullPage:true});
  await pg.click('#rec');await pg.waitForTimeout(2200);await pg.click('#rec');
  await pg.waitForSelector('#recs .rrow');
  const [dl]=await Promise.all([pg.waitForEvent('download'),pg.click('#recs .rrow a')]);
  assert.match(dl.suggestedFilename(),/^voiceloud-\d{8}-\d{4}\.(webm|m4a|ogg)$/);
  const size=fs.statSync(await dl.path()).size;assert.ok(size>2000,'file registrato troppo piccolo: '+size);
  await pg.reload();await pg.waitForSelector('#recs .rrow');assert.equal(await pg.locator('#recs .rrow').count(),1,'la registrazione resta dopo il ricaricamento');
  await pg.click('#recs [data-a]');await pg.waitForFunction(()=>document.getElementById('st').textContent==='Analisi registrazione');
  await pg.waitForFunction(()=>document.getElementById('nn').textContent==='A3',null,{timeout:8000});
  await pg.click('#stop');await pg.click('#recs [data-d]');await pg.click('#recs [data-d]');await pg.waitForSelector('#recs .empty');
  assert.deepEqual(errs,[]);await ctx.close()});

test('computer 1280px: due colonne e nessuno sbordamento',async()=>{
  const {pg,ctx,errs}=await page(1280,900,false);
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=1280,'larghezza '+sw);
  const cols=await pg.evaluate(()=>getComputedStyle(document.querySelector('main')).gridTemplateColumns.split(' ').length);assert.equal(cols,2);
  assert.deepEqual(errs,[]);await ctx.close()});
