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
