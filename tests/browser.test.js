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
    if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':{html:'text/html',js:'text/javascript',mjs:'text/javascript',wasm:'application/wasm',webmanifest:'application/manifest+json',png:'image/png',wav:'audio/wav'}[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));url=`http://127.0.0.1:${server.address().port}/`;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${path.join(tmp,'a3.wav')}`,'--autoplay-policy=no-user-gesture-required']})});
test.after(async()=>{await browser?.close();server?.close()});

async function page(w,h,mobile){const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,permissions:['microphone'],acceptDownloads:true});
  await ctx.addInitScript(()=>{window.__vlFbCfg=null}); // login spento salvo nel test del login
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error'&&!/fonts\.(googleapis|gstatic)/.test(m.text()))errs.push(m.text())});
  await pg.goto(url);return{pg,ctx,errs}}
// Tab e pannello Storico: i controlli delle altre tab non sono visibili finché non si apre la loro tab.
// Si passa sempre dalle schermate vere: porta, elenco, attività.
const scr=pg=>pg.evaluate(()=>window.VoiceLoud.scr),CANTA=['live','qualita','corpo','armo'];
async function indietro(pg){const a=await scr(pg);await pg.click(a==='act'?'#back':'#menu [data-up]');await pg.waitForFunction(a=>window.VoiceLoud.scr!==a,a);await pg.waitForTimeout(60)}
async function porta(pg,a){while(await scr(pg)!=='home')await indietro(pg);await pg.click('#ar-'+a)}
async function tab(pg,t){if(await pg.isVisible('#tab-'+t)){await pg.click('#tab-'+t);return}
  if(await scr(pg)==='act')await indietro(pg);if(await scr(pg)==='home')await pg.click('#ar-studio');
  await pg.click(`#m-al [data-act=${CANTA.includes(t)?'canta':t}]`);if(CANTA.includes(t))await pg.click('#tab-'+t)}
async function allievo(pg,n='Anna'){await porta(pg,'lezioni');if(await pg.locator('#lstud [data-al]').count())await pg.click('#ladd summary');await pg.fill('#lname',n);await pg.check('#lcons');await pg.click('#lsave');await pg.waitForFunction(()=>window.VoiceLoud.scr==='stu')}
async function storico(pg){if(await scr(pg)!=='act'){await porta(pg,'studio');await pg.click('#m-al [data-act=prog]')}else if(await pg.evaluate(()=>document.getElementById('histp').hidden))await pg.click('#hbtn');await pg.waitForSelector('#histp',{state:'visible'})}

test('telefono 360px: nessuno sbordamento orizzontale e pulsanti grandi abbastanza',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,'larghezza pagina '+sw);
  const small=await pg.evaluate(()=>[...document.querySelectorAll('button,.file,select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.id||e.textContent));
  assert.deepEqual(small,[],'pulsanti sotto 44px');
  for(const a of ['studio','lezioni']){const b=await pg.locator('#ar-'+a).boundingBox();assert.ok(b.height>=150&&b.y+b.height<=780,'porta '+a+' grande e senza scorrere')}assert.equal(await pg.isVisible('#dock'),false,'niente barra del microfono nella schermata iniziale');
  fs.mkdirSync(path.join(ROOT,'test-results'),{recursive:true});await pg.screenshot({path:path.join(ROOT,'test-results','telefono-iniziale.png'),fullPage:true});
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: il microfono vero (finto) canta un La2 (220 Hz) e l\'app lo riconosce, poi registra e salva',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);
  await tab(pg,'live');await pg.click('#mic');await pg.waitForFunction(()=>document.getElementById('st').textContent==='Microfono attivo');
  await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2',null,{timeout:8000});
  const hz=parseFloat(await pg.textContent('#hz'));assert.ok(Math.abs(hz/220-1)<.01,'Hz '+hz);
  await pg.waitForTimeout(1500);await pg.screenshot({path:path.join(ROOT,'test-results','telefono-microfono.png'),fullPage:true});
  await pg.click('#rec');await pg.waitForTimeout(2200);await pg.click('#rec');
  await storico(pg);await pg.waitForSelector('#recs .rrow');
  const [dl]=await Promise.all([pg.waitForEvent('download'),pg.click('#recs .rrow a')]);
  assert.match(dl.suggestedFilename(),/^voiceloud-\d{8}-\d{4}\.(webm|m4a|ogg)$/);
  const size=fs.statSync(await dl.path()).size;assert.ok(size>2000,'file registrato troppo piccolo: '+size);
  await pg.reload();await storico(pg);await pg.waitForSelector('#recs .rrow');assert.equal(await pg.locator('#recs .rrow').count(),1,'la registrazione resta dopo il ricaricamento');
  await pg.click('#recs [data-a]');await pg.waitForFunction(()=>document.getElementById('st').textContent==='Analisi registrazione');
  await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2',null,{timeout:8000});
  assert.equal(await pg.evaluate(()=>document.getElementById('histp').hidden),true,'Riascolta chiude lo Storico per mostrare l\'analisi');
  await pg.click('#stop');await storico(pg);await pg.click('#recs [data-d]');await pg.click('#recs [data-d]');await pg.waitForSelector('#recs .empty');
  assert.deepEqual(errs,[]);await ctx.close()});

test('vista anatomica: si carica nell\'app in modalità incorporata e segue la voce',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);await tab(pg,'corpo');
  await pg.waitForFunction(()=>{const f=document.getElementById('anat');return f.contentWindow&&f.contentWindow.VoceVista},null,{timeout:8000});
  assert.equal(await pg.evaluate(()=>document.getElementById('anat').hidden),false,'resta visibile la vista anatomica');
  const hidden=await pg.evaluate(()=>{const d=document.getElementById('anat').contentDocument,h=d.querySelector('h1');return !h||getComputedStyle(h).display==='none'});assert.ok(hidden,'titolo della vista nascosto in modalità incorporata');
  await pg.evaluate(()=>{const w=document.getElementById('anat').contentWindow,o=w.VoceVista.set;window.__calls=[];w.VoceVista.set=x=>{window.__calls.push(x);return o(x)}});
  await pg.click('#mic');await pg.waitForTimeout(2500);
  const last=await pg.evaluate(()=>window.__calls.at(-1));assert.ok(last,'la vista riceve i valori');
  for(const k of ['op','fr','rd','st','nas','ct','ta','loud','dist','ap','f1','f2','f0','cq','gap','tw','reg'])assert.equal(typeof last[k],'number',k);
  assert.ok(last.loud>0&&last.dist<.3,'voce pulita: volume presente, niente distorsione');
  // Quello che dal suono non si sente è scritto, non inventato; il testo dice quante volte vibrano davvero le corde.
  assert.equal(last.velo,false);const an=await (await pg.$('#anat')).contentFrame(),tx=id=>an.evaluate(i=>document.getElementById(i).textContent,id);
  assert.match(await tx('pos'),/^Posizione tipica: laringe .*Palato molle chiuso/);assert.match(await tx('vib'),/circa 2[12]\d volte al secondo/);
  const h=await pg.evaluate(()=>document.getElementById('anat').offsetHeight);assert.ok(h>500,'altezza adattata '+h);
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=390,'larghezza '+sw);
  await pg.screenshot({path:path.join(ROOT,'test-results','telefono-anatomia.png'),fullPage:true});
  assert.deepEqual(errs,[]);await ctx.close()});

test('vista anatomica: forma stabile, nota acuta dichiarata, pausa breve, distorsione regolare o no',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);await pg.goto(pg.url().replace(/[^/]*$/,'')+'anatomia.html#embed');
  const go=(o,ms)=>pg.evaluate(async([o,ms])=>{const B={nas:.15,ct:.4,ta:.6,loud:.7,dist:0,f0:180,cq:.55,gap:0,tw:.3,reg:1},t=performance.now();let i=0;while(performance.now()-t<ms){const q=Array.isArray(o)?o[i++%o.length]:o;q?VoceVista.set({...B,...q}):VoceVista.rest();await new Promise(r=>setTimeout(r,16))}return{...VoceVista.now,aff:document.getElementById('aff').textContent,vib:document.getElementById('vib').textContent,ling:document.getElementById('ling').getAttribute('d')}},[o,ms]);
  const A={f1:730,f2:1050},I={f1:325,f2:2140},a=await go(A,1200),i=await go(I,1200);assert.ok(a.op>i.op+.3,'bocca più aperta nella a');assert.ok(i.a<a.a-4);assert.notEqual(a.ling,i.ling);
  // Uno sbaglio isolato delle formanti ogni cinque letture non muove la lingua.
  const j=await go([A,A,A,A,I],1200);assert.ok(Math.abs(j.a-a.a)<.4,'forma '+j.a+' contro '+a.a);
  const u=await go({f0:600,f1:600,f2:1200},500);assert.match(u.aff,/Nota acuta/);assert.ok(Math.abs(u.a-a.a)<.5,'resta sull\'ultima forma');
  const b=await go(A,400),z=await go(null,150);assert.ok(z.loud>b.loud*.8,'una consonante non spegne il disegno');const s=await go(null,1500);assert.ok(s.loud<.05&&s.gap>.6,'a riposo le corde sono aperte');assert.match(s.vib,/ferme e aperte/);
  assert.match((await go({...A,dist:.9,reg:.9},900)).vib,/Distorsione regolare/);assert.match((await go({...A,dist:.9,reg:.1},900)).vib,/Distorsione irregolare/);
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=390);assert.deepEqual(errs.filter(e=>!/404/.test(e)),[]);await ctx.close()});

test('vista anatomica: la laringe sale e si inclina con la nota, scende nella u; il palato si apre nel respiro e segue il Test',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);await pg.goto(pg.url().replace(/[^/]*$/,'')+'anatomia.html#embed');
  const go=(o,ms=1100)=>pg.evaluate(async([o,ms])=>{const B={nas:.9,velo:false,ct:.4,ta:.6,loud:.7,dist:0,f0:180,cq:.55,gap:0,tw:.3,reg:1},t=performance.now(),L=[];let i=0;while(performance.now()-t<ms){const q=Array.isArray(o)?o[i++%o.length]:o;q?VoceVista.set({...B,...q}):VoceVista.rest();L.push(VoceVista.now.lar*9.2);await new Promise(r=>setTimeout(r,16))}
    const at=(id,f)=>f(document.getElementById(id)),y=document.getElementById('cvere').getBoundingClientRect(),v=document.getElementById('velo').getBBox();return{...VoceVista.now,mm:VoceVista.now.lar*9.2,L,y:y.top+y.height/2,velo:v.y+v.height,pos:document.getElementById('pos').textContent,rif:!!document.getElementById('lrif')}},[o,ms]);
  const A={f1:730,f2:1120,st:0},a=await go(A),alta=await go({...A,st:12}),bassa=await go({...A,st:-6}),u=await go({f1:330,f2:715,st:0});
  assert.ok(alta.mm>a.mm+7&&alta.y<a.y-10,'un\'ottava sopra la laringe disegnata sale: '+[a.mm,alta.mm]);assert.ok(bassa.mm<a.mm-3&&bassa.y>a.y);assert.ok(u.mm<a.mm-2,'nella u scende');
  assert.ok(alta.tilt>7&&alta.tilt<10&&Math.abs(a.tilt)<.5);assert.ok(alta.el>.1&&alta.el<.2,'corde disegnate più lunghe: '+alta.el);assert.ok(alta.rif&&!a.rif,'riga dell\'altezza di partenza');assert.match(alta.pos,/mm più in alto di quando parli \(riga verde\), inclinata in avanti di 9°/);
  assert.ok(u.pal>a.pal+1.5&&u.nas<.1);assert.match(u.pos,/chiuso e ben alto/);
  // Un errore d'ottava isolato non fa saltare la laringe.
  const j=await go([A,A,A,A,{...A,st:12}]);assert.ok(Math.abs(j.mm-a.mm)<.5,'salto '+j.mm);
  // Col Test il palato è quello misurato; a riposo è aperto.
  const t=await go({...A,velo:true,nas:.9});assert.ok(t.nas>.8&&t.velo>a.velo+20);assert.match(t.pos,/basso.*dal tuo Test/);const z=await go(null,1800);assert.ok(z.nas>.8&&Math.abs(z.mm)<.3);assert.match(z.pos,/A riposo/);
  // Il manuale dichiara ciò che non sa, come prima.
  await pg.evaluate(()=>VoceVista.manual({pose:{ct:.6},mus:{ct:.6},unk:['laringe','velo']}));await pg.waitForTimeout(600);assert.match(await pg.textContent('#dyn'),/Palato molle: non noto[^]*Altezza laringe:non nota/);assert.equal(await pg.isVisible('#pos'),false);
  assert.deepEqual(errs.filter(e=>!/404/.test(e)),[]);await ctx.close()});

test('app installabile: il service worker si registra e la pagina si apre senza rete',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);
  await pg.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await pg.reload();await pg.waitForTimeout(500);
  await ctx.setOffline(true);await pg.reload();assert.equal(await pg.textContent('h1'),'Voice Loud');
  await ctx.setOffline(false);assert.deepEqual(errs.filter(e=>!/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)),[]);await ctx.close()});

test('telefono: esercizio guidato vero, con nota di riferimento suonata e il microfono finto che canta La2',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  await tab(pg,'allena');await pg.selectOption('#xsel','scala5');await pg.selectOption('#xstart','57');await pg.selectOption('#xspd','veloce');
  await pg.click('#xgo');await pg.waitForFunction(()=>!document.getElementById('xhud').hidden);
  assert.match(await pg.textContent('#xhud'),/Ascolta: La2/);
  await pg.waitForFunction(()=>/Bersaglio/.test(document.getElementById('xhud').textContent),null,{timeout:5000});
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,'larghezza durante l\'esercizio '+sw);
  await pg.screenshot({path:path.join(ROOT,'test-results','telefono-esercizio.png')});
  await pg.waitForSelector('#xres table',{timeout:10000});
  const first=await pg.evaluate(()=>[...document.querySelector('#xres tbody tr').cells].map(c=>c.textContent));
  assert.equal(first[0],'La2');assert.equal(first[2],'intonata','la prima nota è il La2 che canta il microfono: '+first.join(' '));
  const vis=id=>pg.evaluate(i=>{const e=document.getElementById(i);return getComputedStyle(e).display!=='none'},id);
  assert.equal(await vis('xstop'),false,'a esercizio finito Interrompi sparisce davvero');assert.equal(await vis('xgo'),true);
  assert.equal(await vis('replay'),false,'Riascolta resta nascosto finché non analizzi un file (prima il CSS lo mostrava comunque)');
  await pg.locator('#exs').screenshot({path:path.join(ROOT,'test-results','telefono-esercizio-risultati.png')});
  assert.deepEqual(errs,[]);await ctx.close()});

const cards=pg=>pg.evaluate(()=>[...document.querySelectorAll('main>section')].filter(s=>s.offsetParent&&s.dataset.tab!=='all').map(s=>{const r=s.getBoundingClientRect();return{id:s.id,x:r.left,y:r.top,r:r.right,b:r.bottom}}));
const cols=pg=>pg.evaluate(()=>getComputedStyle(document.querySelector('main')).gridTemplateColumns.split(' ').length);
test('computer: nota fissa a sinistra, tre colonne, Dal vivo e Lezione stanno in una schermata',async()=>{
  for(const [w,h] of [[1280,800],[1366,768],[1920,1080]]){const {pg,ctx,errs}=await page(w,h,false);await tab(pg,'live');
    await pg.click('#mic');await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2',null,{timeout:8000});assert.equal(await cols(pg),3);
    const oneScreen=async(n,ids)=>{await pg.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--dockh')===Math.ceil(document.getElementById('dock').getBoundingClientRect().height)+'px'); // la pagina si adatta alla barra un fotogramma dopo
      const top=await pg.evaluate(()=>document.getElementById('dock').getBoundingClientRect().top),c=await cards(pg);
      assert.deepEqual(c.map(x=>x.id).sort(),ids.sort(),n);for(const x of c)assert.ok(x.b<=top+1&&x.r<=w&&x.x>=320,w+' '+n+': '+x.id+' nella schermata '+JSON.stringify(x));
      await pg.screenshot({path:path.join(ROOT,'test-results',`computer-${w}-${n}.png`)})};
    await oneScreen('dal-vivo',['s-pitch','s-spec','s-harm','s-vow','s-met']);
    for(const id of ['cp','cs','cf','cv'])assert.ok((await pg.locator('#'+id).boundingBox()).height>=100,w+': grafico '+id+' abbastanza alto');
    await allievo(pg);await pg.click('#lgo');await pg.waitForFunction(()=>!document.getElementById('lbar').hidden&&!document.getElementById('lok').disabled);await oneScreen('lezione',['les','s-pitch','s-spec','s-met']);
    for(const a of ['lezioni','canta','allena','conf','test']){if(a==='lezioni')await pg.click('#ltools');else if(a==='canta'){await pg.click('#lend');await porta(pg,'studio');await tab(pg,'live')}else await tab(pg,a);
      for(const t of await pg.evaluate(()=>[...document.querySelectorAll('#tabs [data-t]')].filter(b=>!b.hidden).map(b=>b.dataset.t)).then(v=>v.length?v:[a])){if(t!==a)await pg.click('#tab-'+t);
        const c=await cards(pg);for(const x of c)for(const y of c)assert.ok(x===y||x.r<=y.x||y.r<=x.x||x.b<=y.y+.5||y.b<=x.y+.5,`${w} ${a}/${t}: ${x.id} e ${y.id} si sovrappongono`);
        assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=w,`${w} ${a}/${t}: larghezza`);
        await pg.evaluate(()=>window.scrollTo(0,9e4));const n=await pg.locator('#nn').boundingBox();assert.ok(n.y>=0&&n.y<h/2,`${w} ${a}/${t}: la nota resta visibile`)}}
    assert.deepEqual(errs,[]);await ctx.close()}});

test('computer: nel Confronto i comandi restano a sinistra e il risultato compare accanto, senza scorrere fino in fondo',async()=>{
  const {pg,ctx,errs}=await page(1366,768,false);await allievo(pg);await pg.click('#lgo');await pg.waitForFunction(()=>!document.getElementById('lbar').hidden&&!document.getElementById('lok').disabled);await pg.click('#ltools');await tab(pg,'conf');assert.ok(await pg.isVisible('#cfwait'));
  await pg.setInputFiles('#cffile',{name:'frase.wav',mimeType:'audio/wav',buffer:wav(voice({...P.pulita,f0:220,secs:2}))});await pg.waitForFunction(()=>!document.getElementById('cfgo').disabled);
  assert.equal(await pg.isVisible('#cfsave'),false,'in Lezioni la voce non si salva tra i riferimenti del proprietario');
  await pg.uncheck('#cfpre');await pg.click('#cfgo');await pg.waitForFunction(()=>/0:02/.test(document.getElementById('cfmsg').textContent),null,{timeout:10000});await pg.click('#cfgo');
  await pg.waitForSelector('#cfout',{state:'visible',timeout:30000});assert.equal(await pg.isVisible('#cfwait'),false);await pg.evaluate(()=>window.scrollTo(0,0));
  const a=await pg.locator('.cfin').boundingBox(),b=await pg.locator('#cfout').boundingBox(),g=await pg.locator('#ccfg').boundingBox(),d=await pg.locator('#dock').boundingBox();
  assert.ok(b.x>=a.x+a.width,'fianco a fianco');assert.ok(g.y+g.height<=d.y,'il grafico è nella prima schermata');
  await pg.screenshot({path:path.join(ROOT,'test-results','computer-confronto.png')});assert.deepEqual(errs,[]);await ctx.close()});

test('schermo medio 1000px: due colonne e nessuno sbordamento',async()=>{
  const {pg,ctx,errs}=await page(1000,800,false);await tab(pg,'live');assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=1000);assert.equal(await cols(pg),2);assert.deepEqual(errs,[]);await ctx.close()});

test('telefono 360px: in lezione si vede solo l\'essenziale, e tra gli strumenti nulla del proprietario',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);await allievo(pg);await pg.screenshot({path:path.join(ROOT,'test-results','telefono-scheda.png')});assert.equal(await pg.isVisible('#dock'),false);
  await pg.click('#lgo');await pg.waitForFunction(()=>!document.getElementById('lbar').hidden&&!document.getElementById('lok').disabled);await pg.waitForTimeout(400);await pg.screenshot({path:path.join(ROOT,'test-results','telefono-lezione-essenziale.png')});
  assert.deepEqual((await cards(pg)).map(c=>c.id).sort(),['les','s-pitch']);const g=await pg.locator('#cp').boundingBox(),d=await pg.locator('#dock').boundingBox();assert.ok(g.y+100<=d.y,'il grafico si vede senza scorrere');
  for(const i of ['hbtn','stop','back','phud','tab-live'])assert.equal(await pg.isVisible('#'+i),false,i);
  await pg.click('#ltools');await pg.click('#tab-allena');assert.deepEqual((await cards(pg)).map(c=>c.id),['exs'],'niente percorso né riscaldamento del proprietario');
  await pg.click('#tab-qualita');assert.equal(await pg.isVisible('#ggo'),false,'niente taratura del proprietario');
  assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=360);for(const a of ['lend','ltools'])assert.ok((await pg.locator('#'+a).boundingBox()).height>=44);
  await pg.click('#lend');await pg.waitForFunction(()=>!window.VoiceLoud.lez.les);assert.equal(await pg.isVisible('#nn'),false,'a lezione finita niente nota ferma sullo schermo');
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: confronto vero, da file al risultato, in 360px',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);await tab(pg,'conf');
  // riferimento: La2 poi Si2; il microfono finto canta sempre La2
  const a=voice({...P.pulita,f0:220,secs:2}),b=voice({...P.pulita,f0:246.94,secs:2}),x=new Float32Array(a.length+b.length);x.set(a);x.set(b,a.length);
  await pg.setInputFiles('#cffile',{name:'frase.wav',mimeType:'audio/wav',buffer:wav(x)});await pg.waitForFunction(()=>!document.getElementById('cfgo').disabled);
  await pg.uncheck('#cfpre');await pg.click('#cfgo');await pg.waitForFunction(()=>/Ferma e confronta/.test(document.getElementById('cfgo').textContent)&&/0:04/.test(document.getElementById('cfmsg').textContent),null,{timeout:10000});
  await pg.click('#cfgo');await pg.waitForSelector('#cfout',{state:'visible',timeout:30000});
  const ok=parseInt(await pg.textContent('#cfok'));assert.ok(ok>35&&ok<65,'metà delle note giuste: '+ok);assert.match(await pg.textContent('#cfpts'),/hai cantato La2 invece di Si2/);
  assert.equal(await pg.textContent('#st'),'Fermo');const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,'larghezza '+sw);
  const small=await pg.evaluate(()=>[...document.querySelectorAll('#cfsec button,#cfsec .file,#cfsec select,#cfsec input[type=range]')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.id));assert.deepEqual(small,[]);
  await pg.click('#cfab');await pg.waitForTimeout(600);await pg.locator('#cfsec').screenshot({path:path.join(ROOT,'test-results','telefono-confronto.png')});
  await pg.click('#cfstop');
  // un esempio incluso: MP3 vero, con crediti visibili
  await pg.selectOption('#cfexs','1');await pg.waitForSelector('#cfcred',{state:'visible'});assert.match(await pg.textContent('#cfcred'),/Voce femminile.*Registrazione: .*licenza CC BY 4\.0/);
  assert.equal(await pg.evaluate(()=>document.getElementById('cfout').hidden),true);await pg.waitForTimeout(200);assert.ok(await blank(pg,'ccfe')>200,'il volume dell\'esempio è disegnato');
  // movimenti da manuale: disegno vero, laringe che sale nel belting, stima per la voce senza tecnica dichiarata
  let man;const iB=await pg.evaluate(()=>[...document.getElementById('cfexs').options].find(o=>/belting/.test(o.textContent)).value),fr=()=>man,pal=()=>fr().evaluate(()=>document.getElementById('dyn').textContent),tir=()=>fr().evaluate(()=>+document.getElementById('larg').getAttribute('transform').match(/ (-?[\d.]+)\)/)[1]);
  await pg.selectOption('#cfexs',iB);await pg.waitForFunction(()=>/belting/.test(document.getElementById('cfname').textContent));await pg.click('#mnb');await pg.waitForFunction(()=>{const f=document.getElementById('mnfr');return f.contentDocument.documentElement.classList.contains('man')});
  man=await (await pg.$('#mnfr')).contentFrame();await pg.waitForTimeout(300);assert.match(await pal(),/Palato molle: non noto[^]*Altezza laringe:non nota/);assert.ok(Math.abs(await tir())<1);assert.equal(await fr().evaluate(()=>getComputedStyle(document.querySelector('.mb')).display),'none','niente percentuali stimate nel manuale');
  const fess=()=>man.evaluate(async()=>{let m=99;for(let i=0;i<80;i++){m=Math.min(m,+document.getElementById('fess').dataset.gap);await new Promise(r=>requestAnimationFrame(r))}return m});await pg.waitForTimeout(1500);assert.ok(await fess()<1.5,'nel belting le corde si toccano');
  for(let i=0;i<3;i++)await pg.click('#mnn1');await pg.waitForTimeout(2500);assert.ok(await tir()<-30,'la laringe sale');assert.doesNotMatch(await pal(),/Altezza laringe/);
  for(let i=0;i<2;i++)await pg.click('#mnn1');await pg.waitForTimeout(2000);
  assert.ok(await pg.evaluate(()=>[...document.querySelectorAll('#mnp button')].filter(e=>e.offsetParent).every(e=>e.getBoundingClientRect().height>=44)));assert.ok(await pg.evaluate(()=>{const f=document.getElementById('mnfr');return f.offsetHeight>400&&Math.abs(f.offsetHeight-f.contentDocument.documentElement.scrollHeight)<=4}));
  // riprese reali: ogni video si apre davvero e sta nello schermo
  await pg.evaluate(()=>document.querySelector('#mnrip details').open=true);const vid=await pg.evaluate(()=>Promise.all([...document.querySelectorAll('#mnrip video')].map(v=>new Promise(r=>{v.preload='auto';v.onloadeddata=()=>r([v.src,v.videoWidth,v.duration>15,v.getBoundingClientRect().right<=360]);v.onerror=()=>r([v.src,0]);v.load()}))));
  assert.ok(vid.length>=9&&vid.every(v=>v[1]>0&&v[2]&&v[3]),JSON.stringify(vid));await pg.locator('#mnrip').screenshot({path:path.join(ROOT,'test-results','telefono-riprese.png')});await pg.evaluate(()=>document.querySelector('#mnrip details').open=false);
  await pg.locator('#mnp').screenshot({path:path.join(ROOT,'test-results','telefono-manuale.png')});await pg.click('#mnb');
  const s2=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(s2<=360,'larghezza con l\'esempio '+s2);await pg.locator('#cfsec').screenshot({path:path.join(ROOT,'test-results','telefono-confronto-esempio.png')});
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: il carico in alto compare solo quando canti (hidden rispettato dal CSS)',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  await tab(pg,'live');const vis=id=>pg.evaluate(i=>getComputedStyle(document.getElementById(i)).display!=='none',id);
  assert.equal(await vis('loadc'),false,'senza voce il carico non si vede');assert.equal(await vis('replay'),false,'Riascolta nascosto');
  await pg.click('#mic');await pg.waitForFunction(()=>!document.getElementById('loadc').hidden,null,{timeout:8000});
  assert.equal(await vis('loadc'),true);assert.match(await pg.textContent('#loadc'),/^Carico basso$/,'La2 pulito: carico basso');
  assert.deepEqual(errs,[]);await ctx.close()});

const blank=(pg,id)=>pg.evaluate(i=>{const c=document.getElementById(i),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let k=0;k<d.length;k+=4)if(Math.abs(d[k]-15)+Math.abs(d[k+1]-18)+Math.abs(d[k+2]-24)>30)n++;return n},id);
test('telefono: registra, riascolta con grafico sincronizzato e tocco per spostarsi',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  await tab(pg,'live');await pg.click('#mic');await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2',null,{timeout:8000});
  await pg.click('#rec');await pg.waitForTimeout(3000);await pg.click('#rec');await storico(pg);await pg.waitForSelector('#recs .rrow');
  assert.match(await pg.textContent('#recs .rrow small'),/La2–La2/);
  await pg.click('#recs [data-a]');await pg.waitForFunction(()=>!document.getElementById('pb').hidden);
  const tr=await pg.evaluate(()=>window.VoiceLoud.player.track);const sung=tr.m.filter(v=>v!=null);
  assert.ok(sung.length>tr.m.length*.6,'cantato '+sung.length+'/'+tr.m.length);assert.ok(sung.every(v=>Math.abs(v-57)<.3),'La2 salvato nella registrazione');
  assert.match(await pg.textContent('#pbsum'),/estensione La2–La2/);
  await pg.waitForTimeout(1200);assert.ok(await blank(pg,'cpb')>500,'il grafico del riascolto è disegnato');
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,'larghezza '+sw);
  const small=await pg.evaluate(()=>[...document.querySelectorAll('#pb button')].filter(e=>e.getBoundingClientRect().height<44).map(e=>e.id));assert.deepEqual(small,[]);
  await pg.locator('#dock').screenshot({path:path.join(ROOT,'test-results','telefono-riascolto.png')});
  await pg.click('#pbplay');assert.equal(await pg.textContent('#st'),'In pausa');
  const box=await pg.locator('#cpb').boundingBox();await pg.mouse.click(box.x+box.width*.1,box.y+box.height/2);
  const off=await pg.evaluate(()=>window.VoiceLoud.player.off);assert.ok(off<1,'tocco vicino all\'inizio: '+off);
  await pg.click('#pbplay');await pg.waitForTimeout(600);assert.equal(await pg.evaluate(()=>window.VoiceLoud.player.playing),true);
  await pg.waitForFunction(()=>/La2/.test(document.getElementById('pbnow').textContent));
  await pg.click('#pbclose');assert.equal(await pg.evaluate(()=>document.getElementById('pb').hidden),true);
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: lo storico si riempie cantando e i grafici si vedono',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  await pg.evaluate(()=>localStorage.setItem('vl-days',JSON.stringify({'2026-12-10':{v:600,x:60,h:20,n:{50:30,62:12},dv:1500,dt:60,es:0,en:0},'2026-12-12':{v:900,x:240,h:100,n:{45:10,64:3},dv:900,dt:60,es:150,en:2}})));
  await pg.reload();await tab(pg,'live');await pg.click('#mic');await pg.waitForTimeout(6500);await pg.click('#stop');await storico(pg);
  const t=await pg.textContent('#hsum');assert.match(t,/^Oggi: voce 0:0[5-7], distorta 0:00 · estensione La2–La2 \(0 semitoni\)/);
  // i grafici si disegnano un fotogramma dopo l'apertura del pannello (ResizeObserver): si aspetta la misura, poi si contano i punti
  await pg.waitForFunction(()=>['chr','chi','chd'].every(i=>document.getElementById(i).width>1),null,{timeout:3000});await pg.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,50))));
  for(const id of ['chr','chi','chd'])assert.ok(await blank(pg,id)>300,'grafico '+id);
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,'larghezza '+sw);
  await pg.locator('#prog').screenshot({path:path.join(ROOT,'test-results','telefono-progressi.png')});
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: esercizio di intonazione vero, nota suonata e La2 cantato intonato',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  await tab(pg,'allena');await pg.selectOption('#xsel','eco5');await pg.selectOption('#xstart','57');await pg.selectOption('#xspd','veloce');
  await pg.click('#xgo');await pg.waitForFunction(()=>/Ascolta: La2 1\/5/.test(document.getElementById('xhud').textContent),null,{timeout:5000});
  await pg.waitForFunction(()=>/Bersaglio La2 1\/5 · tu [+-]?\d+ c intonata/.test(document.getElementById('xhud').textContent),null,{timeout:5000});
  await pg.screenshot({path:path.join(ROOT,'test-results','telefono-intonazione.png')});
  await pg.waitForSelector('#xres table',{timeout:20000});
  const first=await pg.evaluate(()=>[...document.querySelector('#xres tbody tr').cells].map(c=>c.textContent));
  assert.equal(first[0],'La2');assert.equal(first[2],'intonata',first.join(' '));
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: riscaldamento, percorso e squillo con il microfono vero, senza sbordare',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  await tab(pg,'allena');await pg.click('#wgo');await pg.waitForFunction(()=>!document.getElementById('wnow').hidden&&document.getElementById('st').textContent==='Microfono attivo');
  assert.match(await pg.textContent('#wph'),/passo 1 di 6: Respirazione/);
  await pg.waitForFunction(()=>/Percorso: Tieni una nota pulita/.test(document.getElementById('phud').textContent),null,{timeout:8000});
  await pg.waitForFunction(()=>/^Squillo \d+%$/.test(document.getElementById('ringc').textContent),null,{timeout:5000});
  assert.match(await pg.textContent('#ringt'),/^(Scuro|Presente|Squillante) \(\d+%\)$/);
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,'larghezza '+sw);
  const small=await pg.evaluate(()=>[...document.querySelectorAll('#wu button,#wu select,#path button,#path select,#spbox button,#rest button')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.id));assert.deepEqual(small,[]);
  await pg.screenshot({path:path.join(ROOT,'test-results','telefono-percorso-in-alto.png')});
  await pg.locator('#wu').screenshot({path:path.join(ROOT,'test-results','telefono-riscaldamento.png')});
  await pg.locator('#path').screenshot({path:path.join(ROOT,'test-results','telefono-percorso.png')});
  await tab(pg,'qualita');assert.equal(await pg.textContent('#wres'),'Riscaldamento interrotto.','uscendo dagli Esercizi il riscaldamento si ferma');await pg.locator('#ring').screenshot({path:path.join(ROOT,'test-results','telefono-squillo.png')});
  await pg.click('#mic');
  await pg.evaluate(()=>{window.VoiceLoud.SES.strain=5});await pg.evaluate(()=>{window.VoiceLoud.S.strainK={inst:1,coll:0,chaos:0,press:0}});
  await pg.waitForFunction(()=>!document.getElementById('spbox').hidden);await pg.click('#sprest');
  await pg.waitForFunction(()=>!document.getElementById('rest').hidden);
  const sw2=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw2<=360,'larghezza con la pausa '+sw2);
  await pg.locator('.hero').screenshot({path:path.join(ROOT,'test-results','telefono-pausa.png')});
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: scomposizione di un file vero in armoniche e formanti, ascolto di H1 e di F1',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);
  await storico(pg);await pg.setInputFiles('#file',path.join(tmp,'a3.wav'));await pg.waitForSelector('#anbig');await pg.click('#anplay');await pg.waitForFunction(()=>!document.getElementById('pb').hidden);
  await pg.click('#anv-spe');await pg.click('#andx');await pg.waitForFunction(()=>window.VoiceLoud.dx.model,null,{timeout:15000});
  assert.equal(await pg.evaluate(()=>document.getElementById('anp').hidden&&document.getElementById('histp').hidden),true,'Scomponi porta alle armoniche');
  const m=await pg.evaluate(()=>{const m=window.VoiceLoud.dx.model;return{f:m.fmed,fs:m.fs,K:m.Kmax,F:[...m.fmeds]}});
  assert.ok(Math.abs(m.f/220-1)<.01,'nota '+m.f);assert.ok(m.fs===24000||m.fs===22050,'metà della frequenza del browser: '+m.fs);assert.ok(Math.abs(m.F[0]/700-1)<.15,'F1 '+m.F[0]);
  assert.match(await pg.textContent('#dxnow'),/Nota media La2/);
  await pg.click('#dxplay');await pg.waitForTimeout(400);assert.equal(await pg.evaluate(()=>window.VoiceLoud.dx.playing),true,'H1 suona con un AudioBuffer vero alla frequenza della registrazione');
  await pg.click('[data-id="f1"]');assert.deepEqual(await pg.evaluate(()=>window.VoiceLoud.dx.played.ids),['h1','f1'],'H1 vera e F1');
  assert.match(await pg.textContent('#dxst'),/Spettro a .*La2/);
  await pg.waitForTimeout(500);assert.ok(await blank(pg,'cdx')>500,'il grafico è disegnato');assert.ok(await blank(pg,'cdxs')>300,'lo spettro in un istante è disegnato');
  const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=390,'larghezza '+sw);
  const small=await pg.evaluate(()=>[...document.querySelectorAll('#dx button')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.id||e.textContent));assert.deepEqual(small,[]);
  await pg.locator('#dxs').screenshot({path:path.join(ROOT,'test-results','telefono-armoniche.png')});
  await pg.click('#dxclose');assert.equal(await pg.evaluate(()=>window.VoiceLoud.dx.playing),false);
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono 360px: ogni tab senza sbordare, con Registra, Riascolta e Storico sempre a portata di dito',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);
  await tab(pg,'live');const tabs=['live','qualita','corpo','armo','allena','conf','test','resp','piano','diario','mappa'];
  assert.deepEqual(await pg.evaluate(()=>[...document.querySelectorAll('#tabs [data-t]')].filter(b=>!b.hidden).map(b=>b.dataset.t)),CANTA,'viste di Canta');
  await pg.click('#mic');await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2',null,{timeout:8000});
  await pg.click('#rec');await pg.waitForTimeout(1500);await pg.click('#rec');await pg.waitForFunction(()=>!document.getElementById('replay').hidden);
  for(const t of tabs){await tab(pg,t);if(!await pg.isVisible('#stop')){await pg.click('#mic');await pg.waitForSelector('#stop',{state:'visible'})}
    assert.equal(await pg.evaluate(()=>document.getElementById('main').dataset.tab),t);
    const shown=await pg.evaluate(()=>[...document.querySelectorAll('main>section')].filter(s=>getComputedStyle(s).display!=='none').length);assert.ok(shown>=2,t+': sezioni visibili '+shown);
    // La nota piccola appena comparsa alza la barra: con il computer carico 250 ms non bastavano. Si riscorre finché l'altezza è ferma.
    for(let h=-1,k=0,i=0;k<3&&i<20;i++){const n=await pg.evaluate(()=>{window.scrollTo(0,document.body.scrollHeight);return document.getElementById('mini').hidden?-2:document.body.scrollHeight+document.getElementById('dock').offsetHeight/1e4});k=n===h&&n!==-2?k+1:0;h=n;await pg.waitForTimeout(150)}
   
    for(const id of ['rec','replay','hbtn','stop']){const b=await pg.locator('#'+id).boundingBox();assert.ok(b&&b.y>=0&&b.y+b.height<=780&&b.height>=44,t+': #'+id+' visibile in fondo allo schermo '+JSON.stringify(b))}
    const sw=await pg.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=360,t+': larghezza '+sw);
    const small=await pg.evaluate(()=>[...document.querySelectorAll('button,.file,select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.id||e.textContent));assert.deepEqual(small,[],t+': pulsanti sotto 44px');
    const cover=await pg.evaluate(()=>{const d=document.getElementById('dock').getBoundingClientRect(),v=[...document.querySelectorAll('main>section')].filter(s=>getComputedStyle(s).display!=='none'),m=v[v.length-1].getBoundingClientRect();return m.bottom-d.top});
    assert.ok(cover<=0,t+': l\'ultima sezione non resta sotto la barra ('+cover+')');
    assert.equal(await pg.evaluate(()=>document.getElementById('mini').hidden),false,t+': nota piccola nella barra quando la nota grande è fuori schermo');
    await pg.screenshot({path:path.join(ROOT,'test-results',`telefono-tab-${t}.png`)});}
  await storico(pg);assert.equal(await pg.locator('#recs .rrow').count(),1);assert.ok(await pg.locator('#prog').isVisible(),'progressi nello Storico');
  await pg.screenshot({path:path.join(ROOT,'test-results','telefono-storico.png')});
  await pg.keyboard.press('Escape');assert.equal(await pg.evaluate(()=>document.getElementById('histp').hidden),true,'Esc chiude lo Storico');
  await pg.reload();assert.equal(await pg.evaluate(()=>document.getElementById('main').dataset.tab),tabs.at(-1),'la tab scelta resta dopo il ricaricamento');
  assert.deepEqual(errs,[]);await ctx.close()});

test('telefono: una lezione vera, dal primo allievo ai compiti aperti da un altro telefono',async()=>{
  const {pg,ctx,errs}=await page(360,780,true),shot=n=>pg.screenshot({path:path.join(ROOT,'test-results',n)});
  await allievo(pg);await pg.click('#lgo');
  await pg.waitForFunction(()=>!document.getElementById('lbar').hidden&&!document.getElementById('lok').disabled);await pg.waitForTimeout(2500);
  await pg.click('#lok');await pg.click('#lpd');await pg.waitForTimeout(1500);await pg.click('#lpd');await pg.waitForSelector('.lcmp');
  assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=360,'niente sbordamento');
  assert.ok(await pg.evaluate(()=>['lok','lriv','lpd'].every(i=>document.getElementById(i).getBoundingClientRect().height>=56)),'pulsanti grandi');
  await pg.evaluate(()=>document.getElementById('les').scrollIntoView());await shot('telefono-lezione.png');
  await pg.click('#lcmp [data-p]');await pg.waitForFunction(()=>document.getElementById('st').textContent==='Analisi registrazione');
  await pg.waitForFunction(()=>document.getElementById('st').textContent==='Frase finita',null,{timeout:25000});await pg.click('#pbclose');
  await pg.click('#lend');await pg.waitForFunction(()=>document.getElementById('lbar').hidden);
  await pg.fill('#hwg','Stessa frase con più squillo');await pg.selectOption('#hwx [data-f=k]','scala5');
  await pg.evaluate(()=>{navigator.canShare=()=>false});
  const [dl]=await Promise.all([pg.waitForEvent('download'),pg.click('#hwaud')]);const w=fs.readFileSync(await dl.path());
  assert.equal(dl.suggestedFilename(),'modello.wav');assert.equal(w.toString('ascii',0,4),'RIFF');assert.ok(w.length>40000,'audio del modello '+w.length);
  let pk=0;for(let i=44;i+1<w.length;i+=2)pk=Math.max(pk,Math.abs(w.readInt16LE(i)));assert.ok(pk>500,'il modello contiene voce, picco '+pk);
  await pg.evaluate(()=>{navigator.share=undefined;Object.defineProperty(navigator,'share',{value:undefined,configurable:true})});await pg.click('#hwsend');
  await pg.waitForSelector('#hwout',{state:'visible'});const txt=await pg.inputValue('#hwout');await pg.evaluate(()=>document.getElementById('hwg').scrollIntoView());await shot('telefono-compiti-insegnante.png');
  await pg.reload();await porta(pg,'lezioni');await pg.click('#lstud [data-al]');await pg.waitForSelector('#lpast [data-l]');assert.match(await pg.textContent('#lpast'),/3 punti segnati/);await porta(pg,'studio');
  await storico(pg);assert.equal(await pg.locator('#recs .rrow').count(),0,'non è tra le registrazioni del proprietario');
  assert.deepEqual(errs,[]);await ctx.close();
  const b=await page(360,780,true);await b.pg.goto(txt.match(/https?:\S+/)[0]);await b.pg.waitForSelector('#comp',{state:'visible'});await b.pg.reload();await b.pg.click('#hcomp');await b.pg.waitForSelector('#comp',{state:'visible'});
  assert.match(await b.pg.textContent('#cgoal'),/più squillo/);await b.pg.evaluate(()=>document.getElementById('comp').scrollIntoView());await b.pg.screenshot({path:path.join(ROOT,'test-results','telefono-compiti-allievo.png')});
  assert.deepEqual(b.errs,[]);await b.ctx.close()});

test('login Google: sul telefono a 360px si vede solo la schermata di accesso, senza sbordare',async()=>{
  const ctx=await browser.newContext({viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await ctx.addInitScript(()=>{window.__vlFbCfg={apiKey:'k',authDomain:'x.firebaseapp.com',projectId:'x',appId:'1'};
    window.__vlFirebase=async()=>({initializeApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),getRedirectResult:async()=>null,onAuthStateChanged:(a,cb)=>setTimeout(()=>cb(null),0),
      GoogleAuthProvider:class{setCustomParameters(){}},signInWithPopup:async()=>{throw{code:'auth/popup-closed-by-user'}},signInWithRedirect:async()=>{},signOut:async()=>{}})});
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(url);await pg.waitForTimeout(300);
  const vis=await pg.evaluate(()=>[...document.body.querySelectorAll('*')].filter(e=>e.getClientRects().length&&!e.closest('#gate')).map(e=>e.id||e.tagName));
  assert.deepEqual(vis,[],'nulla dell\'app è visibile prima dell\'accesso');
  assert.ok(await pg.isVisible('#glogin'));const b=await pg.locator('#glogin').boundingBox();assert.ok(b.height>=44,'pulsante alto '+b.height);
  assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=360);
  await pg.click('#glogin');await pg.waitForTimeout(100);assert.match(await pg.textContent('#gmsg'),/Accesso annullato/);
  fs.mkdirSync(path.join(ROOT,'test-results'),{recursive:true});await pg.screenshot({path:path.join(ROOT,'test-results','login.png')});
  assert.deepEqual(errs,[]);await ctx.close()});

test('utenti: l\'admin vede e usa la sezione su telefono e computer, senza sbordare; lo studente non vede Insegno',async()=>{
  for(const[w,h,mob,uid]of[[360,780,true,'capo'],[1366,768,false,'capo'],[360,780,true,'s1']]){
    const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:mob,hasTouch:mob,deviceScaleFactor:2});
    await ctx.addInitScript(uid=>{const U=(nome,ruolo,ins,insNome)=>({nome,email:nome.toLowerCase().replace(/ /g,'.')+'.con.un.indirizzo.lungo@example.com',ruolo,ins:ins||null,insNome:insNome||null,creato:17e11});
      const D={capo:U('Marco Prova','admin'),i1:U('Anna Esempio','insegnante'),s1:U('Carla Esempio','studente','i1','Anna Esempio'),n1:U('Dario Esempio','attesa')},snap=id=>({id,exists:()=>!!D[id],data:()=>({...D[id]})});
      window.__vlFbCfg={apiKey:'k',projectId:'x'};window.__vlAllow=['capo'];
      window.__vlFirebase=async()=>({initializeApp:()=>({}),getAuth:()=>({}),getRedirectResult:async()=>null,onAuthStateChanged:(a,cb)=>setTimeout(()=>cb({uid,email:D[uid].email}),0),signOut:async()=>{},GoogleAuthProvider:class{},
        getFirestore:()=>({}),doc:(d,c,id)=>id,collection:()=>({}),where:(k,o,v)=>[k,v],query:(c,q)=>({q}),getDoc:async id=>snap(id),setDoc:async()=>{},getDocs:async x=>({docs:Object.keys(D).filter(i=>!x.q||D[i][x.q[0]]===x.q[1]).map(snap)}),
        writeBatch:()=>{const L=[];return{update:(i,x)=>L.push(()=>Object.assign(D[i],x)),delete:i=>L.push(()=>{delete D[i]}),commit:async()=>L.forEach(g=>g())}}})},uid);
    const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(url);await pg.waitForFunction(()=>document.documentElement.dataset.ruolo&&document.getElementById('gwho').textContent);
    const wide=()=>pg.evaluate(()=>document.documentElement.scrollWidth),shot=n=>pg.screenshot({path:path.join(ROOT,'test-results',n)});fs.mkdirSync(path.join(ROOT,'test-results'),{recursive:true});
    if(uid==='s1'){assert.equal(await pg.isVisible('#ubtn'),false);assert.equal(await pg.isVisible('.solo-ins'),false);assert.ok(await wide()<=w);await shot('studente-360.png')}
    else{await pg.waitForFunction(()=>/1 in attesa/.test(document.getElementById('ubn').textContent));await shot(`admin-home-${w}.png`);await pg.click('#ubtn');await pg.waitForSelector('#utl .ut');
      await pg.selectOption('[data-u=n1] [data-f=ruolo]','studente');await pg.selectOption('[data-u=n1] [data-f=ins]','i1');await pg.waitForFunction(()=>/studente di Anna/.test(document.getElementById('utm').textContent));
      assert.ok(await wide()<=w,'larghezza');assert.deepEqual(await pg.evaluate(()=>[...document.querySelectorAll('#utp button,#utp select')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().height<44||e.getBoundingClientRect().right>innerWidth)).map(e=>e.textContent)),[]);
      await shot(`utenti-${w}.png`);await pg.click('#uclose');assert.equal(await pg.isVisible('#utp'),false)}
    assert.deepEqual(errs,[]);await ctx.close()}});

test('voice test: sul telefono e sul computer, con il microfono vero, le prove partono e il risultato si legge senza sbordare',async()=>{
  const R={parla:{n:46,vtl:17,d:1},bassa:{n:41,d:1},alta:{n:65,str:64,d:1},leggera:{n:72,d:1},pas:{n:64,j:3.2,d:1},fiato:{t:11.4,st:18,h:5,sf:-20,cl:.95,vib:0,d:1},onda:{db:14,dr:30,d:1},eco:{c:31,ok:2,b:-22,d:1},col:{ar:1,sq:0,ds:2,d:1}};
  for(const[w,h,mob]of[[360,780,true],[1366,768,false]]){const {pg,ctx,errs}=await page(w,h,mob);await tab(pg,'test');await pg.selectOption('#vtsex','m');await pg.click('#vtest');
    // la prova della voce parlata col microfono finto, che tiene un La2
    await pg.click('#vtgo');await pg.waitForFunction(()=>document.getElementById('vtn').textContent==='La2',null,{timeout:8000});const b=await pg.locator('#vtn').boundingBox(),dk=await pg.locator('#dock').boundingBox();assert.ok(b.y>=0&&b.y+b.height<=dk.y,'la prova è sullo schermo');
    await pg.screenshot({path:path.join(ROOT,'test-results',`voice-test-prova-${w}.png`)});await pg.waitForFunction(()=>document.getElementById('vtgo').textContent==='Avanti',null,{timeout:16000});assert.match(await pg.textContent('#vtd'),/Parli intorno a La2/);
    await pg.click('#vtstop');await pg.evaluate(R=>localStorage.setItem('vl-voce',JSON.stringify({v:1,sex:'m',young:false,R,old:[{d:1,lo:43,hi:64}]})),R);await pg.reload();await tab(pg,'test');
    assert.equal(await pg.textContent('#vttype'),'Baritono');assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=w,'larghezza');
    assert.deepEqual(await pg.evaluate(()=>[...document.querySelectorAll('#vt button,#vt select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.textContent)),[]);
    await pg.locator('#vt').screenshot({path:path.join(ROOT,'test-results',`voice-test-${w}.png`)});assert.deepEqual(errs,[]);await ctx.close()}});

test('respiro: su telefono e computer il disegno, il conto e Interrompi stanno in una schermata mentre respiri',async()=>{
  for(const [w,h,m] of [[360,740,true],[1366,768,false]]){const {pg,ctx,errs}=await page(w,h,m);await tab(pg,'resp');await pg.click('#rsres [data-r=basso]');await pg.click('#rsgo');await pg.waitForFunction(()=>document.getElementById('rsph').textContent==='Inspira',null,{timeout:8000});
    const d0=await pg.getAttribute('#rsdia','d');await pg.waitForTimeout(1200);assert.notEqual(await pg.getAttribute('#rsdia','d'),d0,'il diaframma si muove');
    const top=await pg.evaluate(()=>document.getElementById('dock').getBoundingClientRect().top);for(const id of ['rsv','rsct','rsstop']){const b=await pg.locator('#'+id).boundingBox();assert.ok(b&&b.y>=0&&b.y+b.height<=top,w+': #'+id+' '+JSON.stringify(b)+' barra a '+top)}
    assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=w);await pg.screenshot({path:path.join(ROOT,'test-results',`respiro-${w}.png`)});await pg.click('#rsstop');assert.equal(await pg.isVisible('#rsres'),true);assert.deepEqual(errs,[]);await ctx.close()}});

test('diario: su telefono e computer si risponde col dito, il grafico si disegna e si tocca un giorno, senza sbordare',async()=>{
  for(const [w,h,m] of [[360,740,true],[1366,768,false]]){const {pg,ctx,errs}=await page(w,h,m);
    await pg.evaluate(()=>{const k=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')},g={},y={};
      for(let i=1;i<14;i++){if(i%5)g[k(i)]={f:i%4,r:i%3,s:(i+1)%4};if(i%4)y[k(i)]={v:300+i*90,x:i%2?400:40,h:0,n:{},dv:0,dt:0,es:0,en:0}}localStorage.setItem('vl-diario',JSON.stringify({v:1,g}));localStorage.setItem('vl-days',JSON.stringify(y))});
    await pg.reload();await tab(pg,'diario');for(const[q,v]of[['f',1],['r',1],['s',2]])await pg.click(`#diq [data-q=${q}][data-v="${v}"]`);assert.match(await pg.textContent('#diadv'),/lascia stare la distorsione/);
    await pg.locator('#cdi').scrollIntoViewIfNeeded();await pg.waitForTimeout(150);const b=await pg.locator('#cdi').boundingBox(),t0=await pg.textContent('#disel');assert.ok(await blank(pg,'cdi')>5000,'grafico disegnato');
    await pg.locator('#cdi').click({position:{x:50+(b.width-54)/14*10.5,y:60}});assert.notEqual(await pg.textContent('#disel'),t0);assert.match(await pg.textContent('#disel'),/Lavoro: voce \d/);
    await pg.click('#disec details summary');assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=w,w+': sborda');
    assert.ok(await pg.evaluate(()=>[...document.querySelectorAll('#disec button')].every(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().height>=44)),'pulsanti leggibili');
    await pg.evaluate(()=>window.scrollTo(0,0));await pg.screenshot({path:path.join(ROOT,'test-results',`diario-${w}.png`),fullPage:true});assert.deepEqual(errs,[]);await ctx.close()}});

test('copia di sicurezza: dopo il ripristino la pagina si ricarica e lo storico dei giorni resta',async()=>{
  const {pg,ctx,errs}=await page(360,740,true),d={v:600,x:120,h:0,n:{57:30},dv:300,dt:30,es:0,en:0};
  await pg.evaluate(d=>window.VoiceLoud.backup.restore({app:'voiceloud',v:1,ls:{'vl-days':JSON.stringify({'2026-12-10':d}),'vl-diario':JSON.stringify({v:1,g:{'2026-12-10':{f:1}}})},recs:[]}),d);
  await pg.reload();assert.equal(await pg.evaluate(()=>window.VoiceLoud.days['2026-12-10']?.v),600);assert.equal(await pg.evaluate(()=>window.VoiceLoud.di.log['2026-12-10']?.f),1);assert.deepEqual(errs,[]);await ctx.close()});

// --- importazione di audio e video ---
// File veri fatti con ffmpeg dalla voce sintetica (La2, 4 s): tests/media. Le impronte sono dell'audio estratto da ffmpeg con "-c copy -f adts".
const DATA=path.join(__dirname,'media'),ADTS={'video-telefono.mp4':'6cba148928377e2e72379619832e51e40f69c1629f57b09e4d98adfb1a4aae86','video-iphone.mov':'d5bcbae7c1e147144187746b31cfcb2d65bde095c2da8eb8938fb12b59704965'};
const sha=b=>require('crypto').createHash('sha256').update(b).digest('hex');
test('importa: l\'audio di MP4 e MOV esce identico a quello estratto da ffmpeg, e un video da 2 GB non viene caricato in memoria',async()=>{
  const {pg,ctx,errs}=await page(390,844,true);
  for(const[n,h]of Object.entries(ADTS)){const b=fs.readFileSync(path.join(DATA,n)).toString('base64');
    const r=await pg.evaluate(async b=>{const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0)),V=window.VoiceLoud,f=new Blob([u],{type:'video/mp4'}),o=await V.mp4Audio(f),x=new Uint8Array(await o.blob.arrayBuffer());let t='';for(const c of x)t+=String.fromCharCode(c);
      // Stesso file con 2 GB (finti) tra le immagini e l'indice: si leggono solo indice e audio.
      const D=new DataView(u.buffer);let p=0;while(String.fromCharCode(...u.slice(p+4,p+8))!=='moov')p+=D.getUint32(p);const G=2e9,gap=new Uint8Array(16);new DataView(gap.buffer).setUint32(0,G);gap.set([102,114,101,101],4);let read=0;
      const big={size:u.length+G,type:'video/mp4',arrayBuffer(){throw new Error('letto intero')},slice(a,e){e=Math.min(e,this.size);read+=e-a;return a>=p+G?new Blob([u.slice(a-G,e-G)]):a>=p?new Blob([gap.slice(a-p,e-p)]):new Blob([u.slice(a,e)])}};
      const a=await V.audioOf(big);V.AU.max=1;const c=await V.audioOf(f);V.AU.max=600;
      return{v:o.v,cut:o.cut,type:o.blob.type,x:btoa(t),read,bigDur:a.buf.duration,bigSize:a.blob.size,cutDur:c.buf.duration,isCut:c.cut}},b);
    assert.equal(sha(Buffer.from(r.x,'base64')),h,n+': audio identico');assert.equal(r.v,true);assert.equal(r.cut,false);assert.equal(r.type,'audio/aac');
    assert.ok(Math.abs(r.bigDur-4)<.1,'durata '+r.bigDur);assert.ok(r.read<60000,'byte letti '+r.read);assert.ok(r.bigSize<40000);assert.equal(r.isCut,true);assert.ok(Math.abs(r.cutDur-1)<.1,'taglio '+r.cutDur)}
  assert.deepEqual(errs,[]);await ctx.close()});

test('importa: video e audio di formati diversi si salvano come audio, si ascoltano e l\'app riconosce la nota',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);await storico(pg);
  await pg.locator('#recsec').screenshot({path:path.join(ROOT,'test-results','telefono-importa.png')});
  const L=[['video-telefono.mp4','aac'],['video-iphone.mov','aac'],['video.webm','wav'],['memo.m4a','m4a'],['memo.mp3','mp3'],['memo.aac','aac'],['memo.opus','ogg']];
  for(const[n,ext]of L){await storico(pg);await pg.setInputFiles('#file',path.join(DATA,n));await pg.waitForSelector('#anbig');assert.equal(await pg.textContent('#ant'),n);await pg.click('#anplay');await pg.waitForFunction(n=>document.getElementById('pbt').textContent===n&&!document.getElementById('pb').hidden,n,{timeout:8000});
    await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2',null,{timeout:8000});assert.match(await pg.textContent('#anbig'),/EstensioneLa2–La2/,n);
    await pg.click('#anclose');await storico(pg);const row=pg.locator('#recs .rrow',{hasText:n});assert.equal(await row.count(),1,n);assert.match(await row.textContent(),/importato il .* · 0:04/);
    assert.match(await row.locator('a').getAttribute('download'),new RegExp('\\.'+ext+'$'),n)}
  // Restano dopo il ricaricamento, solo come audio, e si riascoltano.
  await pg.reload();await storico(pg);await pg.waitForSelector('#recs .rrow');assert.equal(await pg.locator('#recs .rrow').count(),L.length);
  const types=await pg.evaluate(()=>new Promise(r=>{const q=indexedDB.open('voiceloud');q.onsuccess=()=>{const g=q.result.transaction('recs').objectStore('recs').getAll();g.onsuccess=()=>r(g.result.map(x=>x.blob.type))}}));assert.ok(!types.some(t=>/video/.test(t)),types.join());
  await pg.locator('#recs .rrow',{hasText:'video-telefono.mp4'}).locator('[data-a]').click();await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2'&&document.getElementById('pbt').textContent==='video-telefono.mp4',null,{timeout:8000});
  await storico(pg);assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=360);await pg.setInputFiles('#file',path.join(DATA,'video-muto.mp4'));await pg.waitForFunction(()=>/non c'è audio/.test(document.getElementById('immsg').textContent));assert.equal(await pg.locator('#recs .rrow').count(),L.length);
  assert.deepEqual(errs,[]);await ctx.close()});

test('importa: il video mandato da un allievo finisce nella sua scheda, e un video va bene anche come riferimento del Confronto',async()=>{
  const {pg,ctx,errs}=await page(360,780,true);await allievo(pg);await pg.screenshot({path:path.join(ROOT,'test-results','telefono-importa-allievo.png'),fullPage:true});
  assert.ok((await pg.locator('#simp .file').boundingBox()).height>=44);
  await pg.setInputFiles('#sfile',path.join(DATA,'video-telefono.mp4'));await pg.waitForSelector('#limp .rrow');assert.equal(await pg.evaluate(()=>window.VoiceLoud.tab),'lezione');
  await pg.click('#limp [data-i]');await pg.waitForFunction(()=>document.getElementById('nn').textContent==='La2',null,{timeout:8000});await pg.click('#stop');
  await pg.screenshot({path:path.join(ROOT,'test-results','telefono-importa-scheda.png'),fullPage:true});assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=360);
  await porta(pg,'studio');await storico(pg);assert.equal(await pg.locator('#recs .rrow').count(),0,'non è tra le registrazioni di Aldo');await pg.click('#hclose');
  await tab(pg,'conf');await pg.setInputFiles('#cffile',path.join(DATA,'video-iphone.mov'));await pg.waitForFunction(()=>!document.getElementById('cfgo').disabled);assert.equal(await pg.textContent('#cfname'),'video-iphone.mov');
  assert.deepEqual(errs,[]);await ctx.close()});

test('analisi completa: su telefono e computer si legge senza sbordare, resta salvata e il grafico si disegna',async()=>{
  const n=(m,secs,o={})=>voice({...P.pulita,f0:440*2**((m-69)/12),secs,...o}),parts=[n(45,1.5),n(48,1.5),n(52,1),n(55,1,P.curbing.h1?{h1:-10}:{}),new Float32Array(38400),voice({...P.overdrive,secs:2}),voice({...P.distorta,secs:2}),voice({...P.vibrato,secs:2})],x=new Float32Array(parts.reduce((a,p)=>a+p.length,0));let i=0;for(const p of parts){x.set(p,i);i+=p.length}
  fs.writeFileSync(path.join(tmp,'brano di prova.wav'),wav(x));
  await Promise.all([[360,780,true],[1280,800,false]].map(async([w,h,mob])=>{const {pg,ctx,errs}=await page(w,h,mob);await storico(pg);
    await pg.setInputFiles('#file',path.join(tmp,'brano di prova.wav'));await pg.waitForSelector('#anbig',{timeout:20000});
    assert.equal(await pg.evaluate(()=>document.getElementById('pb').hidden),true,'nessun ascolto necessario');assert.match(await pg.textContent('#anbig'),/La1–Sol2/);
    await pg.waitForTimeout(300);assert.ok(await blank(pg,'can')>500,'grafico vuoto');
    const o=await pg.evaluate(()=>{const p=document.getElementById('anp');return{sw:p.scrollWidth-p.clientWidth,doc:document.documentElement.scrollWidth,out:[...p.querySelectorAll('*')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>innerWidth+1).length,low:[...p.querySelectorAll('button')].filter(b=>b.offsetParent&&b.offsetHeight<44).length}});
    assert.deepEqual({sw:o.sw,out:o.out,low:o.low},{sw:0,out:0,low:0});assert.ok(o.doc<=w);
    // Schermata di tutta la scheda, solo per guardarla.
    await pg.addStyleTag({content:'.shot #anp{position:absolute;bottom:auto}.shot #dock,.shot #histp{visibility:hidden}'});await pg.evaluate(()=>document.documentElement.classList.add('shot'));await pg.locator('#anp').screenshot({path:path.join(ROOT,'test-results',`analisi-${w}.png`)});await pg.evaluate(()=>document.documentElement.classList.remove('shot'));
    // Spettro e Anatomia a file fermo, nel momento scelto.
    const giusta=async v=>{await pg.click('#anv-'+v);const q=await pg.evaluate(()=>{const p=document.getElementById('anp');return{sw:p.scrollWidth-p.clientWidth,out:[...p.querySelectorAll('*')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>innerWidth+1).length,low:[...p.querySelectorAll('button')].filter(b=>b.offsetParent&&b.offsetHeight<44).length}});assert.deepEqual(q,{sw:0,out:0,low:0},v)};
    await giusta('spe');await pg.waitForFunction(()=>['ansp','anfq','anvw'].every(i=>document.getElementById(i).width>1),null,{timeout:3000});await pg.waitForTimeout(300);for(const id of['ansp','anfq','anvw'])assert.ok(await blank(pg,id)>500,'vuoto '+id);
    const m0=await pg.textContent('#anmo');await pg.click('#anmom button:has-text("Più distorta")');assert.notEqual(await pg.textContent('#anmo'),m0);
    await giusta('cor');await pg.waitForFunction(()=>{const f=document.getElementById('anan');return f.contentWindow&&f.contentWindow.VoceVista&&+f.contentDocument.getElementById('p_fvf').textContent.replace('%','')>40},null,{timeout:8000});await giusta('rie');
    await giusta('app');await pg.waitForSelector('#rtq',{timeout:20000});await pg.evaluate(()=>document.querySelectorAll('#anrt details').forEach(d=>d.open=true));await giusta('app');await pg.waitForTimeout(300);for(const id of['rtmap','rtsp'])assert.ok(await blank(pg,id)>500,'vuoto '+id);
    assert.deepEqual(await pg.evaluate(()=>[...document.querySelectorAll('.rtt')].map(e=>e.scrollWidth-e.clientWidth)),[0,0],'tabelle intere');
    await pg.evaluate(()=>{window.print=()=>{}});await pg.click('#rtpr');await pg.emulateMedia({media:'print'});assert.deepEqual(await pg.evaluate(()=>['anpl','anv-app','rtpr','rtq'].map(i=>!!document.getElementById(i).offsetParent)),[false,false,false,true]);await pg.emulateMedia({media:'screen'});await pg.evaluate(()=>window.dispatchEvent(new Event('afterprint')));await giusta('rie');
    await giusta('bra');assert.ok(await pg.isVisible('#brno'),'senza Voice test lo chiede');
    await pg.click('#anv-rie');assert.equal(await pg.isVisible('#dock'),false,'un solo gruppo di comandi');await pg.click('#cutb');await giusta('rie');assert.ok(await pg.isVisible('#cutx'));await pg.click('#cutn');
    for(const id of['anplay','anstop','anbk','anfw'])assert.ok(await pg.evaluate(id=>{const b=document.getElementById(id).getBoundingClientRect();return b.top>0&&b.bottom<=innerHeight},id),'lettore sempre a schermo: '+id);
    await pg.click('#anout [data-g=d] [data-k=dist] button');await pg.waitForFunction(()=>!document.getElementById('pb').hidden&&window.VoiceLoud.player.playing);assert.ok(await pg.isVisible('#anbig'));
    await pg.reload();await storico(pg);await pg.click('#recs [data-an]');await pg.waitForSelector('#anbig',{timeout:700});await pg.click('#anv-spe');await pg.waitForTimeout(300);assert.ok(await blank(pg,'ansp')>500,'spettrogramma riletto dall\'archivio');await pg.click('#anv-app');await pg.waitForSelector('#rtq',{timeout:700});assert.deepEqual(errs,[]);await ctx.close()}))});

test('piano: su telefono e computer si legge senza sbordare, i testi non si sovrappongono e la stampa contiene solo il piano',async()=>{
  const d=1,V={v:1,sex:'f',young:false,old:[],R:{bassa:{n:53,d},alta:{n:67,d},leggera:{n:79,d},pas:{n:66,j:4,d},fiato:{t:9,st:28,h:6,sf:-23,cl:.9,vib:0,d},onda:{db:12,dr:0,d},eco:{c:30,ok:2,b:-20,d},col:{ar:1,sq:0,ds:2,d}}};
  for(const [w,h,m] of [[360,780,true],[1366,768,false]]){const {pg,ctx,errs}=await page(w,h,m);await pg.evaluate(V=>localStorage.setItem('vl-voce',JSON.stringify(V)),V);await pg.reload();await tab(pg,'piano');await pg.click('#pnmk');
    await pg.evaluate(()=>document.querySelectorAll('#pnout details').forEach(e=>e.open=true));
    const z=await pg.evaluate(()=>{const R=e=>e.getBoundingClientRect(),bad=[];for(const q of document.querySelectorAll('#pnout .vtq')){const c=[...q.children].map(R);for(let i=1;i<c.length;i++)for(let j=0;j<i;j++)if(c[i].left<c[j].right-1&&c[j].left<c[i].right-1&&c[i].top<c[j].bottom-1&&c[j].top<c[i].bottom-1)bad.push(q.textContent.slice(0,40))}
      for(const e of document.querySelectorAll('#pnout *'))if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')bad.push('sborda: '+e.textContent.slice(0,40));return{bad,w:document.documentElement.scrollWidth,small:[...document.querySelectorAll('#pnsec button,#pnsec summary')].filter(e=>e.offsetParent&&R(e).height<44).length}});
    assert.deepEqual(z.bad,[]);assert.ok(z.w<=w,'larghezza '+z.w);assert.equal(z.small,0);
    await pg.evaluate(()=>{window.print=()=>{}});await pg.click('#pnpr');await pg.emulateMedia({media:'print'});assert.deepEqual(await pg.evaluate(()=>['dock','pnsend','pnty'].map(i=>!!document.getElementById(i).offsetParent)),[false,false,true]);await pg.emulateMedia({media:'screen'});assert.deepEqual(errs,[]);await ctx.close()}});

test('brano: su telefono e computer lo studio si legge senza sbordare, il grafico si disegna e si riapre dall\'archivio',async()=>{
  const n=(m,secs)=>voice({...P.pulita,f0:440*2**((m-69)/12),secs}),parts=[n(57,.8),n(62,.8),n(69,1),new Float32Array(38400),n(50,1.5),n(59,1)],x=new Float32Array(parts.reduce((a,p)=>a+p.length,0));let i=0;for(const p of parts){x.set(p,i);i+=p.length}fs.writeFileSync(path.join(tmp,'canzone.wav'),wav(x));
  await Promise.all([[360,780,true],[1280,800,false]].map(async([w,h,mob])=>{const {pg,ctx,errs}=await page(w,h,mob);await pg.evaluate(()=>localStorage.setItem('vl-voce',JSON.stringify({v:1,sex:'m',old:[],R:{bassa:{n:41,d:1},alta:{n:65,d:1},leggera:{n:70,d:1}}})));await pg.reload();
    await pg.click('#ar-studio');const[fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#m-al [data-act=brano]')]);await fc.setFiles(path.join(tmp,'canzone.wav'));await pg.waitForSelector('#brton b',{timeout:20000});
    await pg.click('#anbr [data-br="+"]');await pg.evaluate(()=>window.VoiceLoud.br.prova(0));await pg.waitForSelector('#brp li');await pg.evaluate(()=>document.querySelectorAll('#anbr details').forEach(d=>d.open=true));await pg.waitForTimeout(300);assert.ok(await blank(pg,'brmap')>500,'grafico vuoto');
    assert.deepEqual(await pg.evaluate(()=>{const p=document.getElementById('anp');return{sw:p.scrollWidth-p.clientWidth,out:[...p.querySelectorAll('*')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>innerWidth+1).length,low:[...p.querySelectorAll('button')].filter(b=>b.offsetParent&&b.offsetHeight<44).length}}),{sw:0,out:0,low:0});
    await pg.click('#brp [data-br=mel]');await pg.waitForFunction(()=>window.VoiceLoud.ex&&window.VoiceLoud.ex.k==='brano');assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=w);await pg.click('#xbr');await pg.waitForSelector('#brton b',{timeout:3000});
    await pg.reload();await storico(pg);await pg.click('#recs [data-an]');await pg.waitForSelector('#anbig',{timeout:3000});await pg.click('#anv-bra');assert.match(await pg.textContent('#brton'),/Tonalità originale/,'la tonalità scelta resta');assert.deepEqual(errs,[]);await ctx.close()}))});

test('prima e dopo: su telefono e computer si legge senza sbordare, usa solo il tratto in comune, si stampa da solo e Indietro lo chiude',async()=>{
  const hz=m=>440*2**((m-69)/12),brano=(N,sc,amp)=>{const A=[new Float32Array(24000)];N.forEach((n,i)=>A.push(voice({...P.pulita,amp,f0:hz(n+sc[i%sc.length]/100),secs:.9,seed:i+3}),new Float32Array(i%4===3?33600:5760)));const x=new Float32Array(A.reduce((a,p)=>a+p.length,0));let i=0;for(const a of A){x.set(a,i);i+=a.length}return wav(x)},M=[48,52,55,53,50,57,55,52,50,48];
  const f=[path.join(tmp,'ritornello di ottobre, provato in salotto con il telefono.wav'),path.join(tmp,'brano intero.wav')];fs.writeFileSync(f[0],brano(M,[38,-36,30,-40,5,35,-30,40,-34,3],.3));fs.writeFileSync(f[1],brano([60,62,59,61,64,...M],[4,-5,3,0,-4],.2));
  await Promise.all([[360,780,true],[1280,800,false]].map(async([w,h,mob])=>{const {pg,ctx,errs}=await page(w,h,mob);await porta(pg,'studio');await pg.click('#m-al [data-act=pd]');
    for(const i of[0,1]){await pg.setInputFiles('#pdfile',f[i]);await pg.waitForFunction(i=>document.getElementById(i?'pdb':'pda').value&&/Importato/.test(document.getElementById('pdm').textContent),i,{timeout:10000})}
    await pg.click('#pdgo');await pg.waitForSelector('#pdq',{timeout:40000});await pg.evaluate(()=>document.getElementById('pdlim').open=true);
    assert.match(await pg.textContent('#pdq'),/Meglio: .*solo il tratto che hanno in comune/);assert.match(await pg.textContent('#pdsu'),/Intonazione/);const a=await pg.evaluate(()=>{const X=window.VoiceLoud.pd.res;return[X.A.da,X.B.da,X.R.cp.length]});assert.equal(a[0],0);assert.ok(Math.abs(a[1]-5.8)<1,'inizio del tratto '+a[1]);assert.ok(a[2]>=8);assert.equal(await pg.locator('#pddi').count(),0,'una nota fuori dal tratto in comune non conta');
    const o=await pg.evaluate(()=>{const p=document.getElementById('pdp');return{sw:p.scrollWidth-p.clientWidth,out:[...p.querySelectorAll('*')].filter(e=>e.offsetParent&&e.tagName!=='OPTION'&&e.getBoundingClientRect().right>innerWidth+1).length,low:[...p.querySelectorAll('button,select,summary,.file')].filter(b=>b.offsetParent&&b.offsetHeight<44).length,dock:!!document.getElementById('dock').offsetParent}});assert.deepEqual(o,{sw:0,out:0,low:0,dock:false});
    await pg.addStyleTag({content:'.shot #pdp{position:absolute;bottom:auto}'});await pg.evaluate(()=>document.documentElement.classList.add('shot'));await pg.locator('#pdp').screenshot({path:path.join(ROOT,'test-results',`prima-dopo-${w}.png`)});await pg.evaluate(()=>document.documentElement.classList.remove('shot'));
    await pg.click('#pdpt button');await pg.waitForFunction(()=>/Ferma/.test(document.querySelector('#pdpt button').textContent));
    await pg.evaluate(()=>{window.print=()=>{}});await pg.click('#pdpr');await pg.emulateMedia({media:'print'});assert.deepEqual(await pg.evaluate(()=>['pdgo','pdpr','menu','pdq'].map(i=>document.getElementById(i).getClientRects().length>0)),[false,false,false,true]);await pg.emulateMedia({media:'screen'});await pg.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    await pg.goBack();await pg.waitForFunction(()=>document.getElementById('pdp').hidden);assert.equal(await scr(pg),'menu','Indietro chiude la scheda e basta');assert.deepEqual(errs,[]);await ctx.close()}))});

// Gola in realtà aumentata: un Chrome a parte, con una fotocamera finta che mostra un volto (foto NASA di Eileen Collins, pubblico dominio).
test('gola in realtà aumentata: trova il viso, mette la laringe sotto il mento, segue la voce e non parla con altri siti',async()=>{
  const cam=path.join(tmp,'volto.mjpeg'),jpg=fs.readFileSync(path.join(ROOT,'tests','media','volto.jpg'));fs.writeFileSync(cam,Buffer.concat(Array(30).fill(jpg)));
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--enable-unsafe-swiftshader',
    `--use-file-for-fake-audio-capture=${path.join(tmp,'a3.wav')}`,`--use-file-for-fake-video-capture=${cam}`,'--autoplay-policy=no-user-gesture-required']});
  try{const ctx=await b.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,deviceScaleFactor:1,permissions:['microphone','camera']});await ctx.addInitScript(()=>{window.__vlFbCfg=null});
    const pg=await ctx.newPage(),errs=[],ext=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('request',r=>{if(!/^(blob:|data:)/.test(r.url())&&!r.url().startsWith(url)&&!/fonts\.(googleapis|gstatic)/.test(r.url()))ext.push(r.url())});
    await pg.goto(url);await pg.click('#ar-studio');await pg.click('#m-al [data-act=gola]');
    const g=await (await pg.waitForSelector('#gola')).contentFrame(),G=f=>g.evaluate(f);
    // La pagina vieta eval, che waitForFunction usa: si chiede più volte, senza togliere il divieto.
    const fino=async(fr,f,ms)=>{for(const t=Date.now();Date.now()-t<ms;){if(await fr.evaluate(f).catch(()=>0))return;await pg.waitForTimeout(100)}assert.fail('mai vero: '+f)};
    await fino(g,()=>!!(window.GolaAR&&GolaAR.seen),30000);await fino(g,()=>GolaAR.S.loud>.1,8000);await pg.waitForTimeout(1500);
    const s=await G(()=>({...GolaAR.seen,w:innerWidth,h:innerHeight}));
    assert.ok(s.laringe[1]>s.mento[1]&&s.corde[1]>s.laringe[1],'laringe sotto il mento, corde sotto la sporgenza');assert.ok(s.palato[1]<s.mento[1],'palato sopra il mento');
    for(const k of ['laringe','corde','palato'])assert.ok(Math.abs(s[k][0]-s.mento[0])<s.w*.15,k+' sulla linea del mento');
    assert.match(await g.textContent('#inf'),/^(La2|A3) · laringe .*di quando parli \(riga verde\) · palato chiuso \(stima\)$|all'altezza della voce parlata/);
    assert.ok(await G(()=>GolaAR.S.tilt)>0&&await G(()=>GolaAR.S.nas)<.1,'canta: laringe inclinata e palato chiuso');
    // All'apertura si vede tutta l'immagine, senza ritagli (Aldo dal telefono, 2 gen 2027: «sembra tutto zoommato»), e i comandi non coprono il collo.
    const Q=()=>G(()=>[...GolaAR.quadro.flat(),innerWidth,innerHeight]),q0=await Q();assert.ok(Math.min(q0[0],q0[2])>=-1&&Math.max(q0[0],q0[2])<=q0[4]+1&&q0[1]>=-1&&q0[3]<=q0[5]+1,'immagine intera '+q0);assert.ok(Math.abs(Math.abs(q0[2]-q0[0])-q0[4])<2||Math.abs(q0[3]-q0[1]-q0[5])<2,'grande quanto lo schermo permette');
    assert.ok(s.corde[1]<await G(()=>document.getElementById('bot').getBoundingClientRect().top),'corde sopra i comandi');
    const lar=async()=>{const q=await Q();return Math.abs(q[2]-q[0])},L0=await lar(),tocca=(t,...P)=>g.evaluate(([t,P])=>P.forEach(([id,x,y])=>document.getElementById('gl').dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:x,clientY:y,bubbles:true}))),[t,P]);
    await g.click('#bm');await pg.waitForTimeout(900);assert.ok(Math.abs(await lar()-L0)<2,'più lontano di così non si va');
    await g.click('#bp');await g.click('#bp');await pg.waitForTimeout(1500);assert.ok(await lar()>L0*1.6,'+ ingrandisce');await g.click('#bm');await g.click('#bm');await pg.waitForTimeout(1500);assert.ok(Math.abs(await lar()-L0)<4,'− torna intera');
    await tocca('pointerdown',[1,150,300],[2,200,300]);await tocca('pointermove',[1,100,300],[2,250,300]);await pg.waitForTimeout(900);assert.ok(await lar()>L0*2,'due dita allargano');
    await tocca('pointermove',[1,165,300],[2,185,300]);await pg.waitForTimeout(900);await tocca('pointerup',[1,165,300],[2,185,300]);await pg.waitForTimeout(600);assert.ok(Math.abs(await lar()-L0)<4,'due dita stringono');
    // Comandi: grandi abbastanza, dentro lo schermo; ingrandire avvicina la laringe.
    await g.click('#bc');assert.match(await g.textContent('#bot'),/non misurate su di te/);
    for(const x of await G(()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return[b.id,r.height,r.right,r.bottom]})))assert.ok(x[1]>=44&&x[2]<=s.w&&x[3]<=s.h,x.join(' '));
    // Correzione col dito: la sporgenza va dove si tocca e resta salvata per il proprietario.
    await pg.waitForTimeout(500);const {laringe:p0,img:im}=await G(()=>GolaAR.seen);const bx=await pg.locator('#gola').boundingBox();await pg.touchscreen.tap(bx.x+p0[0]+14,bx.y+p0[1]+10);
    await pg.waitForTimeout(400);const d=await G(()=>GolaAR.seen.img);assert.ok(d[0]<im[0]-.01&&d[1]<im[1]-.01,'si sposta verso il dito (immagine a specchio) '+[im,d]);
    const fix=await pg.evaluate(()=>JSON.parse(localStorage.getItem('vl-gola')));assert.equal(fix.length,3);await g.click('#bok');
    fs.mkdirSync(path.join(ROOT,'test-results'),{recursive:true});await pg.screenshot({path:path.join(ROOT,'test-results','telefono-gola.png')});
    // Nomi (Aldo, 2 gen 2027: «qualche altro dettaglio con nomi»): tutti presenti, dentro lo schermo, mai uno sull'altro, sulla lente o sui comandi.
    const nomi=()=>G(()=>[...document.querySelectorAll('.tg')].filter(e=>!e.hidden).map(e=>{const r=e.getBoundingClientRect();return{k:e.textContent,a:r.left,b:r.right,c:r.top,d:r.bottom}})),sepa=async N=>{const z=await G(()=>['bot','top','lensb','lensn'].filter(i=>!document.getElementById(i).hidden).map(i=>{const r=document.getElementById(i).getBoundingClientRect();return{k:i,a:r.left,b:r.right,c:r.top,d:r.bottom}}));
      N.forEach((x,i)=>{assert.ok(x.a>=0&&x.b<=s.w&&x.c>=0,x.k+' dentro');for(const y of [...N.slice(i+1),...z])assert.ok(x.b<=y.a||y.b<=x.a||x.d<=y.c+1||y.d<=x.c+1,x.k+' sopra '+y.k)})};
    const N=await nomi();assert.deepEqual(N.map(x=>x.k).sort(),['Aritenoidi','Cartilagine cricoide','Cartilagine tiroide','Corde false','Corde vocali','Cricotiroideo','Epiglottide','Membrana tiroioidea','Osso ioide','Palato duro','Palato molle','Trachea','Ugola']);await sepa(N);assert.ok(await G(()=>document.getElementById('bl').offsetTop===document.getElementById('bm').offsetTop),'comandi su una riga');
    // Anche con un carattere largo (i telefoni ne usano altri): restano su una riga e dentro lo schermo.
    {const z=await G(()=>{const B=[...document.querySelectorAll('#bot button')].filter(b=>b.offsetParent);B.forEach(b=>{b.style.letterSpacing='2px';b.style.fontFamily='DejaVu Sans, sans-serif'});const o=B.map(b=>{const r=b.getBoundingClientRect();return[b.offsetTop,r.right,b.scrollWidth-b.clientWidth]});B.forEach(b=>{b.style.letterSpacing=b.style.fontFamily=''});return o});assert.ok(z.every(x=>x[0]===z[0][0]&&x[1]<=s.w&&x[2]<=0),'carattere largo '+z.join(' | '))}
    // Ordine anatomico dall'alto in basso, e il cricotiroideo lavora di più sulle note acute.
    const an=await G(()=>{const o=GolaAR.parts(GolaAR.S).anc;return['palD','ugo','epig','iod','mem','tiro','ctm','cric','trac'].map(k=>o[k][1])});for(const i of [1,3,4,5,6,7,8])assert.ok(an[i]<an[i===3?0:i-1],'ordine '+i+' '+an);
    await g.click('#bl');await pg.waitForTimeout(200);assert.deepEqual((await nomi()).map(x=>x.k),['Palato molle','Laringe','Corde vocali']);await sepa(await nomi());await g.click('#bl');await pg.waitForTimeout(200);assert.equal((await nomi()).length,0);await g.click('#bl');
    await g.click('#bz');await pg.waitForTimeout(1500);assert.ok(await G(()=>GolaAR.seen.corde[1]-GolaAR.seen.laringe[1])>(s.corde[1]-s.laringe[1])*1.3,'ingrandito');await pg.waitForTimeout(600);await pg.screenshot({path:path.join(ROOT,'test-results','telefono-gola-vicino.png')});
    {const M=await nomi();assert.ok(M.length>=5);await sepa(M)}
    // Chiudendo la fotocamera si spegne davvero; riaprendo torna la correzione salvata.
    await G(()=>{window.top.__tr=document.getElementById('v').srcObject.getTracks()});await pg.click('#golac');
    assert.deepEqual(await pg.evaluate(()=>window.__tr.map(t=>t.kind+t.readyState)),['videoended']);assert.equal(await pg.locator('#gola').count(),0);assert.ok(await pg.isVisible('#anat'),'torna Anatomia');
    await pg.click('#vG');const g2=await (await pg.waitForSelector('#gola')).contentFrame();await fino(g2,()=>!!window.GolaAR,8000);await pg.waitForTimeout(600);assert.deepEqual(await g2.evaluate(()=>GolaAR.fix),fix);
    await pg.keyboard.press('Escape');assert.equal(await pg.isVisible('#golap'),false);assert.deepEqual(ext,[],'nessun altro sito');assert.deepEqual(errs,[])}finally{await b.close()}});

test('mappa: su telefono e computer sta nello schermo, si tocca una nota e il microfono la riempie',async()=>{
  const c=(a,b,f)=>{const o={};for(let n=a;n<=b;n++)for(let v=f(n)[0];v<=f(n)[1];v++)o[n+','+v]=[n%5?1.2:.8,f(n)[2]&&v>f(n)[1]-3?1:0];return o},k={'2026-11':{c:c(47,61,n=>[-15+Math.round(Math.abs(n-53)/3),-6-Math.round(Math.abs(n-56)/3)])},'2027-01':{c:c(44,65,n=>[-17+Math.round(Math.abs(n-53)/3),n>61?-5:-5-Math.round(Math.max(0,57-n)/3),n>61])}};
  for(const[w,h,m]of[[360,780,true],[1366,768,false]]){const{pg,ctx,errs}=await page(w,h,m);await pg.evaluate(k=>{localStorage.setItem('vl-mappa',JSON.stringify({v:1,da:1,pa:1,k}));localStorage.setItem('vl-not','en')},k);await pg.reload();await tab(pg,'mappa');await pg.waitForTimeout(200);
    assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sborda a '+w);const b=await pg.locator('#cmp').boundingBox(),x=await pg.evaluate(()=>{const G=VoiceLoud.mp.geo;return G.L+(64.5-G.lo)*G.cw});await pg.mouse.click(b.x+x,b.y+100);assert.match(await pg.innerText('#mpnt'),/E4[\s\S]*spinge spesso/);
    assert.deepEqual(await pg.evaluate(()=>[...document.querySelectorAll('#mpsec button,#mpsec select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.textContent)),[]);
    await pg.evaluate(()=>scrollTo(0,0));await pg.screenshot({path:path.join(ROOT,'test-results',`mappa-${w}.png`),fullPage:m});
    const t0=await pg.evaluate(()=>VoiceLoud.mp.somma(VoiceLoud.mp.map,['2027-01']).n[57].t);await pg.click('#mic');await pg.waitForFunction(()=>/Adesso: A3/.test(document.getElementById('mplive').textContent),null,{timeout:8000});await pg.waitForTimeout(700);await pg.click('#stop');
    assert.ok(await pg.evaluate(()=>{const M=VoiceLoud.mp,o=M.map;return M.somma(o,M.mesi(o)).n[57].t})>t0);assert.deepEqual(errs,[]);await ctx.close()}});
