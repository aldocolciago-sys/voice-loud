// Controlli sui file dell'app installabile.
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');
const R=f=>path.join(__dirname,'..',f);
test('manifest valido con icone esistenti',()=>{const m=JSON.parse(fs.readFileSync(R('manifest.webmanifest'),'utf8'));
  assert.equal(m.display,'standalone');assert.ok(m.icons.length>=2);for(const i of m.icons)assert.ok(fs.existsSync(R(i.src)),i.src)});
test('index.html collega manifest, icona iPhone e service worker',()=>{const h=fs.readFileSync(R('index.html'),'utf8');
  assert.match(h,/rel="manifest" href="manifest.webmanifest"/);assert.match(h,/apple-touch-icon" href="icons\/icon-180.png"/);assert.ok(fs.existsSync(R('icons/icon-180.png')));assert.match(h,/register\('sw.js'\)/)});
test('il service worker salva i file che servono offline',()=>{const s=fs.readFileSync(R('sw.js'),'utf8');for(const f of ['./index.html','./anatomia.html','./manifest.webmanifest'])assert.ok(s.includes(f),f);
  for(const m of s.match(/'\.\/[^']+'/g).map(x=>x.slice(3,-1)).filter(Boolean))assert.ok(fs.existsSync(R(m)),m)});
test('la vista anatomica è nel repository ed espone VoceVista',()=>{const a=fs.readFileSync(R('anatomia.html'),'utf8');assert.match(a,/window\.VoceVista=/);assert.match(a,/embed/)});

test('taratura sui sample: fonti, misure e coefficienti allineati con index.html',()=>{
  const fs=require('fs'),path=require('path');const D=JSON.parse(fs.readFileSync(path.join(__dirname,'data','cvt-taratura.json'),'utf8'));
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  assert.equal(D.fonti.length,5);for(const f of D.fonti){assert.match(f.url,/^https:\/\/(zenodo\.org\/records\/\d+|huggingface\.co\/datasets\/[\w-]+\/[\w-]+)$/);assert.match(f.licenza,/^CC BY/)}
  const e=D.fonti.find(f=>/EMVD/.test(f.nome));assert.match(e.nome,/Tailleur/,'autori di EMVD');assert.match(html,/EMVD \(Tailleur/,'autori di EMVD nell\'app');
  assert.equal(parseInt(e.usati),Object.values(e.per_classe).reduce((a,b)=>a+b,0),'file EMVD usati = somma delle classi');
  const g=D.fonti.find(f=>/GTSinger/.test(f.nome));assert.match(g.nome,/Zhang/);assert.match(g.licenza,/NC-SA/);
  const Dd=D.distorsione;const js=v=>String(v).replace(/^(-?)0\./,'$1.');assert.ok(html.includes('sg('+Dd.intercetta+js(Dd.ihr)+'*S.ihr+'+js(Dd.shr)+'*Math.max(S.shr??-30,-40))'),'coefficienti della distorsione');
  const m=html.match(/const CVTM=(\{[^;]+\});/);assert.ok(m,'coefficienti CVT in index.html');
  const C=Function('return '+m[1])();for(const k of ['neutral','curbing','overdrive','edge'])assert.deepEqual(C[k],D.modello_cvt.coefficienti_e_intercetta[k],k);
  assert.ok(html.includes('belt=sg('+D.qualita_estill.belt.intercetta+'-'),'intercetta del Belting');
  const r=html.match(/const REFM=(\{[^;]+?\}),REFC/);assert.ok(r,'coefficienti della voce di riferimento');const RF=Function('return '+r[1])();
  for(const k of ['falsetto','soff'])assert.deepEqual(RF[k],D.voce_di_riferimento.coefficienti[k],k);
  const vb=html.match(/const VIBC=(\{[^;]+?\});/);assert.ok(vb,'parametri del vibrato');assert.equal(JSON.stringify(Function('return '+vb[1])()),JSON.stringify(D.vibrato.parametri),'vibrato come nel file delle misure');
  assert.match(html,/<b>Vibrato<\/b>[^<]*52%[^<]*GTSinger|<b>Vibrato<\/b>[^<]*GTSinger[^<]*52%/,'spiegazione del vibrato con la fonte');assert.equal(D.vibrato.cantanti_di_verifica.parole_col_vibrato_riconosciute.dopo,.52);
  assert.ok(!/\.(wav|mp3|flac|ogg)\b/i.test(fs.readdirSync(path.join(__dirname,'data')).join(' ')),'nessun audio nel repository')});

test('login con Cloudflare Access: il manifest viaggia col cookie di accesso',()=>{const h=fs.readFileSync(R('index.html'),'utf8');
  assert.match(h,/rel="manifest" href="manifest.webmanifest" crossorigin="use-credentials"/)});
test('login con Cloudflare Access: il service worker non salva mai il rimando al login né gli errori',async()=>{
  const vm=require('vm');const L={},puts=[];let next;
  const self={addEventListener:(t,f)=>L[t]=f,skipWaiting(){},clients:{claim(){}}};
  const ctx={self,location:{origin:'https://app.test'},URL,caches:{open:async()=>({put:(q,r)=>puts.push(r)}),match:async()=>'copia'},fetch:async()=>next};
  vm.runInNewContext(fs.readFileSync(R('sw.js'),'utf8'),ctx);
  const go=async(r,u='/')=>{next=r;let out;L.fetch({request:{url:'https://app.test'+u,method:'GET'},respondWith:p=>out=p});const v=await out;await new Promise(s=>setTimeout(s,0));return v};
  const ok={ok:true,status:200,type:'basic',redirected:false,clone(){return'clone'}};
  assert.equal(await go(ok),ok);assert.equal(puts.length,1,'la pagina vera si salva');
  for(const r of [{ok:false,status:0,type:'opaqueredirect',redirected:false},{ok:true,status:200,type:'basic',redirected:true},{ok:false,status:403,type:'basic',redirected:false},{ok:true,status:200,type:'opaque',redirected:false}])
    assert.equal(await go({...r,clone(){return'clone'}}).then(x=>x.type),r.type);
  assert.equal(await go(ok,'/vendor/x/a.wasm'),'copia','la libreria già scaricata non si riscarica');
  assert.equal(puts.length,1,'rimando al login, errori e risposte di altri siti non finiscono nella copia offline')});
test('login Google: nessuna email nel repository pubblico, autorizzazione per codice utente Firebase',()=>{const h=fs.readFileSync(R('index.html'),'utf8');
  assert.doesNotMatch(h,/[\w.+-]+@(gmail|googlemail)\.com/);assert.match(h,/allow:\[[^\]]*\]/);assert.doesNotMatch(h,/[0-9a-f]{64}/,'nessuna impronta di email');
  assert.match(h,/sdk:'https:\/\/www\.gstatic\.com\/firebasejs\/\d+\.\d+\.\d+\/'/)});
test('login Google: configurazione del progetto Firebase voice-loud',()=>{const h=fs.readFileSync(R('index.html'),'utf8');
  assert.match(h,/cfg:\{apiKey:'AIza[\w-]+',authDomain:'voice-loud\.firebaseapp\.com',projectId:'voice-loud',appId:'1:\d+:web:[0-9a-f]+'\}/)});
test('login Google: l\'account di Aldo è autorizzato',()=>{const h=fs.readFileSync(R('index.html'),'utf8');assert.match(h,/allow:\[[^\]]*'2wFHA2qaIpZ3CEZxAB5earFaiwO2'[^\]]*\]/)});
test('esempi del Confronto: ogni voce ha autore, licenza e fonte, e il file c\'è ed è leggero',()=>{const L=JSON.parse(fs.readFileSync(R('esempi/esempi.json'),'utf8'));assert.ok(Array.isArray(L));
  for(const x of L){for(const k of['file','titolo','voce','autore','licenza'])assert.ok(typeof x[k]==='string'&&x[k],k+' in '+x.file);for(const k of['licenzaUrl','fonte'])assert.match(x[k],/^https:\/\//,k);
    assert.match(x.file,/^[a-z0-9-]+\.(mp3|m4a|wav)$/);assert.ok(fs.statSync(R('esempi/'+x.file)).size<600000,x.file+' troppo grande')}
  for(const f of fs.readdirSync(R('esempi')))assert.ok(f==='esempi.json'||L.some(x=>x.file===f),f+' senza crediti')});
test('ruoli: regole Firestore e pagina hanno lo stesso amministratore principale, e le regole non contengono email',()=>{const r=fs.readFileSync(R('firestore.rules'),'utf8'),h=fs.readFileSync(R('index.html'),'utf8');
  assert.equal(/return '(\w+)'/.exec(r)[1],/allow:\['(\w+)'\]/.exec(h)[1]);assert.doesNotMatch(r,/[\w.]+@[\w.]+\.\w+/)});
test('riprese reali: file leggeri, con anteprima, tutti usati nella pagina',()=>{const h=fs.readFileSync(R('index.html'),'utf8'),L=fs.readdirSync(R('riprese')),v=L.filter(f=>f.endsWith('.mp4'));assert.ok(v.length>=9);
  for(const f of L){assert.match(f,/^[a-z0-9-]+\.(mp4|jpg|png)$/);assert.ok(fs.statSync(R('riprese/'+f)).size<4e6,f+' troppo grande');if(!f.endsWith('.jpg'))assert.ok(h.includes(`f:'${f}'`),f+' senza crediti')}
  for(const f of v)assert.ok(L.includes(f.replace('.mp4','.jpg')),f+' senza anteprima');for(const m of h.matchAll(/f:'([a-z0-9-]+\.(?:mp4|png))'/g))assert.ok(L.includes(m[1]),m[1]+' manca')});
test('gola in realtà aumentata: stesso modello di Anatomia, niente audio, niente rete fuori dal sito, libreria con licenza',()=>{const g=fs.readFileSync(R('gola.html'),'utf8'),a=fs.readFileSync(R('anatomia.html'),'utf8'),post=h=>h.slice(h.indexOf('/*POST*/'),h.indexOf('/*/POST*/'));
  assert.ok(post(a).length>500);assert.equal(post(g),post(a),'POST va cambiato in tutti e due i file');
  const csp=/Content-Security-Policy" content="([^"]+)"/.exec(g)[1];assert.match(csp,/default-src 'none'/);assert.match(csp,/connect-src 'self';/);assert.doesNotMatch(csp,/https?:|\*/);
  assert.match(g,/audio:false/);assert.doesNotMatch(g,/MediaRecorder|toDataURL|toBlob/,'le immagini non si salvano');
  const d='vendor/mediapipe-0.10.21/';for(const f of ['vision_bundle.mjs','vision_wasm_internal.js','vision_wasm_internal.wasm','face_landmarker.task','LICENSE'])assert.ok(fs.existsSync(R(d+f)),f);assert.match(fs.readFileSync(R(d+'LICENSE'),'utf8'),/Apache License/);
  // Le versioni nuove mandano statistiche a Google: se qualcuno aggiorna la libreria questo test lo dice.
  for(const f of ['vision_bundle.mjs','vision_wasm_internal.js','vision_wasm_internal.wasm'])assert.doesNotMatch(fs.readFileSync(R(d+f),'latin1'),/odml\.pa\.googleapis|play\.googleapis\.com\/log|clearcut/i,f)});

// Trovato con la Mappa della voce: un id già usato dal menu faceva finire i testi nel posto sbagliato, e i test non se ne accorgevano.
test('ogni id della pagina è unico',()=>{const h=require('fs').readFileSync(require('path').join(__dirname,'..','index.html'),'utf8').replace(/<script[\s\S]*?<\/script>/g,''),I=[...h.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(I.length>100);assert.deepEqual(I.filter((x,i)=>I.indexOf(x)!==i),[])});
