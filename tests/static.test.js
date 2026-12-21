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
