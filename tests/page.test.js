// Test di ogni pulsante e opzione della pagina, con microfono e file audio simulati (jsdom).
const test=require('node:test');const assert=require('node:assert/strict');
const {open,closeAll}=require('./harness');
test.afterEach(closeAll);const {voice,silence,P}=require('./synth');
const NAMES={82.41:'E2',110:'A2',146.83:'D3',196:'G3',220:'A3',293.66:'D4',392:'G4'};
async function live(prof,o={}){const p=await open(o);p.mic(voice(prof));p.click('mic');await p.wait(1800);return p}
const pct=el=>parseFloat(el.style.width)||0;
function done(p){assert.deepEqual(p.errors,[],'errori JavaScript nella pagina');p.close()}

test('avvio: la pagina si carica senza errori e mostra lo stato iniziale',async()=>{
  const p=await open();
  assert.equal(p.text('st'),'In attesa');assert.equal(p.text('nn'),'–');
  assert.equal(p.d.querySelectorAll('#treg .trow').length,5,'5 registri');
  assert.equal(p.d.querySelectorAll('#tqual .trow').length,5,'5 qualità');
  assert.equal(p.d.querySelectorAll('#tdist .trow').length,1,'riga distorsione');
  assert.equal(p.d.querySelectorAll('#tsel option').length,11);
  assert.match(p.text('recs'),/Nessuna registrazione/);
  assert.equal(p.$('stop').hidden,true);assert.equal(p.$('replay').hidden,true);
  await p.wait(300);assert.equal(p.d.querySelectorAll('#met div').length,12,'12 misure');done(p)});

test('microfono: avvio e stop',async()=>{
  const p=await live(P.pulita);
  assert.equal(p.text('st'),'Microfono attivo');assert.equal(p.$('stop').hidden,false);
  p.click('stop');assert.equal(p.text('st'),'Fermo');assert.equal(p.$('stop').hidden,true);done(p)});

test('microfono: permesso negato mostra un messaggio chiaro',async()=>{
  const p=await open({mic:'deny'});p.click('mic');await p.wait(100);
  assert.match(p.text('msg'),/microfono è bloccato/);assert.equal(p.text('st'),'Microfono bloccato');done(p)});

test('microfono: browser senza supporto mostra un messaggio',async()=>{
  const p=await open({mic:'none'});p.click('mic');await p.wait(100);assert.match(p.text('msg'),/non permette/);done(p)});

test('nota: nome e Hz corretti su tutta l\'estensione da baritono',async()=>{
  const p=await live(P.pulita);
  for(const [f,n] of Object.entries(NAMES)){p.mic(voice({...P.pulita,f0:+f}));await p.wait(900);
    assert.equal(p.text('nn'),n,`a ${f} Hz`);assert.ok(Math.abs(parseFloat(p.text('hz'))/f-1)<.01,`Hz ${p.text('hz')} invece di ${f}`)}
  done(p)});

test('intonazione: +30 cents e -30 cents, con l\'ago nella posizione giusta',async()=>{
  const p=await live({...P.pulita,f0:220*2**(30/1200)});
  let c=parseInt(p.text('nit').match(/([+-]?\d+) cents/)[1]);assert.ok(Math.abs(c-30)<=3,'cents '+c);
  assert.ok(Math.abs(parseFloat(p.$('needle').style.left)-80)<=3,'ago '+p.$('needle').style.left);
  p.mic(voice({...P.pulita,f0:220*2**(-30/1200)}));await p.wait(900);
  c=parseInt(p.text('nit').match(/([+-]?\d+) cents/)[1]);assert.ok(Math.abs(c+30)<=3,'cents '+c);assert.match(p.text('nit'),/^La /);done(p)});

test('volume: la barra sale con la voce e scende col silenzio',async()=>{
  const p=await live({...P.pulita,amp:.5});const alto=pct(p.$('volb'));
  p.mic(silence());await p.wait(1200);const basso=pct(p.$('volb'));
  assert.ok(alto>60,'volume alto '+alto);assert.ok(basso<10,'volume col silenzio '+basso);
  assert.equal(p.$('nn').classList.contains('off'),true,'la nota si spegne nel silenzio');done(p)});

test('misure: tutte valorizzate con voce pulita, formanti della vocale a corretti',async()=>{
  const p=await live(P.pulita);await p.wait(300);
  const rows=[...p.d.querySelectorAll('#met div')].map(d=>[d.querySelector('dt').textContent,d.querySelector('dd').textContent]);
  const get=k=>rows.find(r=>r[0]===k)[1];
  for(const k of ['Volume','Chiarezza (periodicità)','H1–H2','Formante del cantante','Brillantezza','F1 / F2','F3','Distorsione','Armoniche / rumore tra armoniche','Subarmoniche','Tratto vocale'])
    assert.doesNotMatch(get(k),/^—/,k+' vuota');
  const [f1,f2]=get('F1 / F2').match(/\d+/g).map(Number);
  assert.ok(Math.abs(f1/700-1)<.15,'F1 '+f1);assert.ok(Math.abs(f2/1200-1)<.15,'F2 '+f2);
  assert.ok(parseFloat(get('Distorsione'))<20,'voce pulita senza distorsione');done(p)});

test('vibrato: 5,5 Hz e ±60 cents vengono misurati',async()=>{
  const p=await live(P.vibrato);await p.wait(800);const S=p.w.VoiceLoud.S;
  assert.ok(S.vib,'vibrato non rilevato');assert.ok(Math.abs(S.vib.rate-5.5)<1,'frequenza '+S.vib.rate);
  assert.ok(S.vib.ext>30&&S.vib.ext<90,'ampiezza '+S.vib.ext);
  assert.ok(S.dist<.3,'il vibrato non deve sembrare distorsione: '+S.dist);done(p)});

test('nota acuta: compare l\'avviso sui formanti poco affidabili',async()=>{
  const p=await live({...P.pulita,f0:440});assert.match(p.text('fflag'),/poco affidabili/);
  p.mic(voice(P.pulita));await p.wait(900);assert.equal(p.text('fflag'),'');done(p)});

const top=(p,g)=>{const t=p.d.querySelector(`#${g} .trow.top span`);return t&&t.textContent};
for(const [prof,reg,qual,dist] of [
  ['pulita',null,'Speech',false],['falsetto','Falsetto',null,false],['twang',null,'Twang',false],
  ['belt','Petto','Belting',false],['soffiato',null,'Soffiato',false],['distorta',null,null,true]])
  test(`tipo di voce (regole generiche): ${prof}`,async()=>{
    const p=await live(P[prof]);await p.wait(600);
    if(reg)assert.equal(top(p,'treg'),reg,'registro');
    if(qual)assert.equal(top(p,'tqual'),qual,'qualità');
    assert.equal(/distorta/.test(p.text('mode')),dist,'etichetta distorsione: '+p.text('mode'));
    assert.match(p.text('modeh'),/regole generiche/);done(p)});

test('nota con subarmoniche (growl): resta l\'ottava giusta',async()=>{
  const p=await live(P.distorta);assert.equal(p.text('nn'),'C3');done(p)});

test('calibrazione della laringe: messaggio, salvataggio e caso senza voce',async()=>{
  const p=await live(P.pulita);p.click('cal');assert.match(p.text('calh'),/in corso/);await p.wait(3400);
  assert.match(p.text('calh'),/Calibrato: .* cm/);assert.ok(+p.w.localStorage.getItem('vl-base')>9);
  p.mic(silence());await p.wait(300);p.click('cal');await p.wait(3400);assert.match(p.text('calh'),/Non ho sentito/);done(p)});

test('taratura: insegnare due tipi, riconoscerli, conservarli e cancellarli',async()=>{
  const p=await open();
  p.click('tgo');assert.match(p.text('tinfo'),/Prima avvia/,'senza microfono');
  p.mic(voice(P.pulita));p.click('mic');await p.wait(500);
  p.$('tsel').value='speech';p.click('tgo');assert.match(p.text('tinfo'),/Ascolto/);await p.wait(4500);
  assert.match(p.text('tinfo'),/Imparato: Speech/);
  p.mic(voice(P.distorta));await p.wait(400);p.$('tsel').value='dist';p.click('tgo');await p.wait(4500);
  assert.match(p.text('tmode'),/tua taratura \(2 tipi\)/);
  assert.equal(p.d.querySelectorAll('.trow').length,2,'mostra solo i tipi insegnati');
  await p.wait(1500);
  assert.ok(p.w.VoiceLoud.TS.dist>p.w.VoiceLoud.TS.speech,'riconosce la distorsione insegnata');
  p.mic(voice(P.pulita));await p.wait(2500);assert.ok(p.w.VoiceLoud.TS.speech>p.w.VoiceLoud.TS.dist,'riconosce la voce pulita insegnata');
  assert.match(p.text('modeh'),/tua taratura/);
  const saved=p.w.localStorage.getItem('vl-train');assert.ok(saved&&Object.keys(JSON.parse(saved)).length===2,'salvata');
  const q=await open({storage:{'vl-train':saved}});assert.match(q.text('tmode'),/2 tipi/,'ricaricando la pagina resta');done(q);
  p.click('tclr');assert.match(p.text('tmode'),/regole generiche/);assert.equal(p.w.localStorage.getItem('vl-train'),null);
  assert.equal(p.d.querySelectorAll('.trow').length,11);done(p)});

test('taratura: troppo poca voce non viene salvata',async()=>{
  const p=await open();p.mic(silence());p.click('mic');await p.wait(300);p.click('tgo');await p.wait(4500);
  assert.match(p.text('tinfo'),/Non ho sentito abbastanza/);assert.equal(Object.keys(p.w.VoiceLoud.train).length,0);done(p)});

test('registrazione da file: analisi, riascolta, fine e file illeggibile',async()=>{
  const p=await open({fileMs:2000});p.nextFile(voice({...P.pulita,f0:196}));
  const inp=p.$('file');Object.defineProperty(inp,'files',{value:[new p.w.Blob(['x'])]});inp.dispatchEvent(new p.w.Event('change'));
  await p.wait(1500);assert.equal(p.text('st'),'Analisi registrazione');assert.equal(p.text('nn'),'G3');assert.equal(p.$('replay').hidden,false);
  await p.wait(900);assert.equal(p.text('st'),'Registrazione finita');
  p.click('replay');await p.wait(800);assert.equal(p.text('st'),'Analisi registrazione');p.click('stop');assert.equal(p.text('st'),'Fermo');
  p.st.decodeFails=true;inp.dispatchEvent(new p.w.Event('change'));await p.wait(100);assert.match(p.text('msg'),/Non riesco a leggere/);done(p)});

test('registra: avvio col microfono, timer, salvataggio, analizza, scarica, elimina con conferma',async()=>{
  const p=await open({fileMs:1500});p.mic(voice(P.pulita));
  p.click('rec');await p.wait(1200);assert.match(p.text('rec'),/Ferma 0:01/);assert.equal(p.text('st'),'Microfono attivo','il microfono parte da solo');
  p.click('rec');await p.wait(100);assert.equal(p.text('rec'),'● Registra');assert.match(p.text('msg'),/Registrazione salvata/);
  const rows=p.d.querySelectorAll('#recs .rrow');assert.equal(rows.length,1);
  assert.match(rows[0].querySelector('a').getAttribute('download'),/^voiceloud-\d{8}-\d{4}\.webm$/);
  p.nextFile(voice({...P.pulita,f0:110}));rows[0].querySelector('[data-a]').click();await p.wait(1000);
  assert.equal(p.text('st'),'Analisi registrazione');assert.equal(p.text('nn'),'A2');
  let del=p.d.querySelector('#recs [data-d]');del.click();await p.wait(50);
  assert.equal(p.d.querySelectorAll('#recs .rrow').length,1,'prima chiede conferma');assert.equal(del.textContent,'Conferma eliminazione');
  del.click();await p.wait(100);assert.match(p.text('recs'),/Nessuna registrazione/);done(p)});

test('registra: fermare il microfono ferma anche la registrazione',async()=>{
  const p=await open();p.mic(voice(P.pulita));p.click('rec');await p.wait(600);p.click('stop');await p.wait(100);
  assert.equal(p.text('rec'),'● Registra');assert.equal(p.d.querySelectorAll('#recs .rrow').length,1,'quello registrato fino allo stop viene salvato');done(p)});

test('registra: browser senza registratore mostra un messaggio',async()=>{
  const p=await open({recorder:false});p.click('rec');await p.wait(100);assert.match(p.text('msg'),/non permette di registrare/);done(p)});
