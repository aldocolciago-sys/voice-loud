// Test di ogni pulsante e opzione della pagina, con microfono e file audio simulati (jsdom).
const test=require('node:test');const assert=require('node:assert/strict');
const {open,closeAll}=require('./harness');
test.afterEach(closeAll);const {voice,silence,P}=require('./synth');
const NAMES={82.41:'Mi1',110:'La1',146.83:'Re2',196:'Sol2',220:'La2',293.66:'Re3',392:'Sol3'}; // notazione italiana, La3 = 440 Hz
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
  c=parseInt(p.text('nit').match(/([+-]?\d+) cents/)[1]);assert.ok(Math.abs(c+30)<=3,'cents '+c);assert.match(p.text('nit'),/^A3 /);done(p)});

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
  const p=await live(P.distorta);assert.equal(p.text('nn'),'Do2');done(p)});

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
  await p.wait(1500);assert.equal(p.text('st'),'Analisi registrazione');assert.equal(p.text('nn'),'Sol2');assert.equal(p.$('replay').hidden,false);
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
  assert.equal(p.text('st'),'Analisi registrazione');assert.equal(p.text('nn'),'La1');
  let del=p.d.querySelector('#recs [data-d]');del.click();await p.wait(50);
  assert.equal(p.d.querySelectorAll('#recs .rrow').length,1,'prima chiede conferma');assert.equal(del.textContent,'Conferma eliminazione');
  del.click();await p.wait(100);assert.match(p.text('recs'),/Nessuna registrazione/);done(p)});

test('registra: fermare il microfono ferma anche la registrazione',async()=>{
  const p=await open();p.mic(voice(P.pulita));p.click('rec');await p.wait(600);p.click('stop');await p.wait(100);
  assert.equal(p.text('rec'),'● Registra');assert.equal(p.d.querySelectorAll('#recs .rrow').length,1,'quello registrato fino allo stop viene salvato');done(p)});

test('registra: browser senza registratore mostra un messaggio',async()=>{
  const p=await open({recorder:false});p.click('rec');await p.wait(100);assert.match(p.text('msg'),/non permette di registrare/);done(p)});

// ---------- novità: notazione, stabilità, schermo acceso, taratura guidata, palato, distorsione sicura, vista anatomica ----------

test('notazione: italiana di default (La2 = 220 Hz), inglese a scelta e ricordata',async()=>{
  const p=await live(P.pulita220);assert.equal(p.text('nn'),'La2');assert.match(p.text('nit'),/^A3 /);
  p.$('notaz').value='en';p.$('notaz').dispatchEvent(new p.w.Event('change'));await p.wait(200);
  assert.equal(p.text('nn'),'A3');assert.match(p.text('nit'),/^La2 /);assert.equal(p.w.localStorage.getItem('vl-not'),'en');
  const q=await open({storage:{'vl-not':'en'}});assert.equal(q.$('notaz').value,'en');done(q);done(p)});

const qtop=p=>{const t=p.d.querySelector('#tqual .trow.top span');return t?t.textContent:null};
test('tipo di voce stabile: non salta a ogni cambio rapido, cambia se il suono resta',async()=>{
  const p=await live(P.pulita);await p.wait(800);assert.equal(qtop(p),'Speech');
  const A=voice(P.pulita),B=voice(P.twang);let changes=0,prev=qtop(p);
  for(let i=0;i<20;i++){p.mic(i%2?A:B);for(let j=0;j<2;j++){await p.wait(100);const c=qtop(p);if(c!==prev){changes++;prev=c}}}
  assert.ok(changes<=2,'etichetta cambiata '+changes+' volte in 4 secondi di cambi rapidi');
  p.mic(B);await p.wait(2500);assert.equal(qtop(p),'Twang','dopo un suono stabile la nuova etichetta arriva');done(p)});

test('schermo acceso: richiesto quando parte il microfono, rilasciato allo stop',async()=>{
  const p=await live(P.pulita);assert.equal(p.wl.req,1);p.click('stop');await p.wait(50);assert.equal(p.wl.rel,1);done(p)});

test('taratura guidata: insegna, verifica e mostra il risultato',async()=>{
  const p=await open();p.mic(voice(P.pulita));
  p.click('ggo');assert.equal(p.$('guide').hidden,false);assert.match(p.text('gtxt'),/Passo 1 di 6, Speech/);
  p.click('gnext');await p.wait(300);assert.equal(p.text('st'),'Microfono attivo','il microfono parte da solo');assert.equal(p.$('gnext').disabled,true);
  await p.wait(4600);assert.match(p.text('gtxt'),/Passo 2 di 6, Petto/);
  for(let i=0;i<4;i++)p.click('gskip');assert.match(p.text('gtxt'),/Passo 6 di 6, Distorsione/);
  p.mic(voice(P.distorta));await p.wait(300);p.click('gnext');await p.wait(4700);
  assert.match(p.text('gtxt'),/Verifica 1 di 2: ricanta Speech/);
  p.mic(voice(P.pulita));await p.wait(500);p.click('gnext');await p.wait(3600);assert.match(p.text('gtxt'),/Verifica 2 di 2: ricanta Distorsione/);
  p.mic(voice(P.distorta));await p.wait(500);p.click('gnext');await p.wait(3600);
  assert.match(p.text('gtxt'),/riconosce bene 2 tipi su 2/);
  const rows=[...p.d.querySelectorAll('#gres tbody tr')].map(r=>[...r.cells].map(c=>c.textContent));
  assert.equal(rows.length,2);rows.forEach(r=>assert.ok(parseInt(r[1])>=70,r.join(' ')));
  assert.equal(p.text('gnext'),'Rifai la taratura');p.click('gstop');assert.equal(p.$('guide').hidden,true);done(p)});

test('taratura guidata: saltando tutto avvisa che servono almeno 2 tipi',async()=>{
  const p=await open();p.click('ggo');for(let i=0;i<6;i++)p.click('gskip');assert.match(p.text('gtxt'),/almeno 2 tipi/);done(p)});

async function palato(p,a,b){p.mic(voice(a));p.click('ptest');await p.wait(300);assert.equal(p.$('ptest').disabled,true);await p.wait(3200);
  assert.match(p.text('ptxt'),/chiudi il naso/);assert.equal(p.text('ptest'),'Pronto, naso chiuso');p.mic(voice(b));await p.wait(300);p.click('ptest');await p.wait(3500)}
test('palato molle: suono uguale col naso chiuso = palato sollevato',async()=>{
  const p=await live(P.pulita220);await palato(p,P.pulita220,P.pulita220);
  assert.match(p.text('pres'),/Palato sollevato/);assert.match(p.text('ptxt'),/Differenza .* dB/);assert.ok(p.w.VoiceLoud.S.nas<.3);done(p)});
test('palato molle: suono diverso col naso chiuso = palato abbassato, e il disegno si muove',async()=>{
  const p=await live(P.pulita220);await palato(p,P.nasale220,P.pulita220);
  assert.match(p.text('pres'),/abbassato/);assert.ok(p.w.VoiceLoud.S.nas>.4,'nas '+p.w.VoiceLoud.S.nas);
  assert.match(p.$('velum').getAttribute('transform'),/rotate\((?!0 )/);assert.match(p.text('velh'),/abbassato/);done(p)});
test('palato molle: senza voce chiede di riprovare',async()=>{
  const p=await open();p.mic(silence());p.click('mic');await p.wait(200);p.click('ptest');await p.wait(3400);assert.match(p.text('ptxt'),/Non ho sentito/);
  assert.equal(p.text('ptest'),'Inizia il test');done(p)});

const smet=(p,k)=>[...p.d.querySelectorAll('#smet div')].find(d=>d.querySelector('dt').textContent===k).querySelector('dd').textContent;
test('distorsione sicura: riconosce growl e rasp, niente con voce pulita',async()=>{
  const p=await live(P.growl);await p.wait(300);assert.match(smet(p,'Tipo di distorsione'),/^growl/);
  p.mic(voice(P.rasp));await p.wait(1500);assert.match(smet(p,'Tipo di distorsione'),/^rasp/);
  p.mic(voice(P.pulita));await p.wait(1500);assert.match(smet(p,'Tipo di distorsione'),/^—/);done(p)});
test('distorsione sicura: avviso se spingi per più di 4 secondi, poi sparisce',async()=>{
  const p=await live(P.pressata);assert.equal(p.$('dwarn').hidden,true,'non subito');
  await p.wait(3500);assert.equal(p.$('dwarn').hidden,false);assert.match(p.text('dwarn'),/Stai spingendo/);
  p.mic(voice(P.pulita));await p.wait(3500);assert.equal(p.$('dwarn').hidden,true);done(p)});
test('distorsione sicura: tempi di sessione e pause consigliate',async()=>{
  const p=await live(P.distorta);await p.wait(1200);const V=p.w.VoiceLoud;
  assert.ok(V.SES.voice>2&&V.SES.dist>1.5,'tempi '+V.SES.voice+' '+V.SES.dist);assert.match(smet(p,'Voce in questa sessione'),/^0:0[2-4]/);
  V.SES.distSince=299;await p.wait(1500);assert.match(p.text('dwarn'),/5 minuti di voce distorta/);
  p.mic(silence());V.SES.quiet=119.5;await p.wait(1000);assert.equal(V.SES.distSince,0,'dopo 2 minuti di silenzio la pausa è fatta');assert.equal(p.$('dwarn').hidden,true);
  p.mic(voice(P.pulita));V.SES.sincePause=1199;await p.wait(1500);assert.match(p.text('dwarn'),/20 minuti/);done(p)});

const lv=p=>p.$('load').className.replace('load','').trim();
test('distorsione sicura: rugosità e subarmoniche distinguono growl, rasp e voce pulita',async()=>{
  const p=await live(P.growl);await p.wait(300);
  assert.ok(parseInt(smet(p,'Rugosità'))>60,'growl ruvido '+smet(p,'Rugosità'));assert.ok(parseInt(smet(p,'Subarmoniche'))>60,'growl subarmoniche '+smet(p,'Subarmoniche'));
  p.mic(voice(P.rasp));await p.wait(1500);assert.ok(parseInt(smet(p,'Rugosità'))>50,'rasp ruvido '+smet(p,'Rugosità'));assert.ok(parseInt(smet(p,'Subarmoniche'))<20,'rasp senza subarmoniche '+smet(p,'Subarmoniche'));
  p.mic(voice(P.pulita));await p.wait(1500);assert.ok(parseInt(smet(p,'Rugosità'))<10);assert.ok(parseInt(smet(p,'Subarmoniche'))<10);
  p.mic(voice(P.vibrato));await p.wait(1500);assert.ok(parseInt(smet(p,'Rugosità'))<35,'il vibrato non è rugosità: '+smet(p,'Rugosità'));done(p)});
test('distorsione sicura: carico verde con voce pulita, giallo in distorsione, rosso spingendo, anche in alto sullo schermo',async()=>{
  const p=await live(P.pulita);await p.wait(300);assert.equal(lv(p),'lv-basso');assert.match(p.text('loadt'),/^Basso/);
  assert.equal(p.$('loadc').hidden,false);assert.equal(p.text('loadc'),'Carico basso');
  for(const [prof,l] of [['belt','basso'],['rasp','medio'],['growl','medio'],['pressata','alto'],['soffiato','basso']]){p.mic(voice(P[prof]));await p.wait(1800);
    assert.equal(lv(p),'lv-'+l,prof+': '+p.text('loadt'));assert.equal(p.text('loadc'),'Carico '+l,prof)}
  p.mic(silence());await p.wait(3000);assert.equal(p.$('loadc').hidden,true,'senza voce il carico in alto sparisce');assert.equal(p.text('loadt'),'—');done(p)});
test('distorsione sicura: dopo 3 minuti di distorsione forte avvisa di affaticamento e il carico va in rosso',async()=>{
  const p=await live(P.growl);await p.wait(600);const V=p.w.VoiceLoud;
  assert.ok(V.SES.heavySince>1.5,'il tempo di distorsione forte cresce: '+V.SES.heavySince);assert.equal(lv(p),'lv-medio');assert.equal(p.$('dwarn').hidden,true);
  V.SES.heavySince=179;await p.wait(2500);assert.match(p.text('dwarn'),/affaticamento: 3 minuti di distorsione forte/);assert.equal(lv(p),'lv-alto',p.text('loadt'));
  assert.match(smet(p,'Distorsione forte dall\'ultima pausa'),/^3:0/);
  p.mic(silence());V.SES.quiet=119.5;await p.wait(1000);assert.equal(V.SES.heavySince,0,'2 minuti di silenzio azzerano');assert.equal(p.$('dwarn').hidden,true);done(p)});
test('distorsione sicura: voce pulita e distorsione leggera non contano come distorsione forte',async()=>{
  const p=await live(P.pulita);await p.wait(500);assert.equal(p.w.VoiceLoud.SES.heavy,0);
  p.mic(voice({...P.rasp,amp:.1}));await p.wait(1500);assert.equal(p.w.VoiceLoud.SES.heavy,0,'rasp piano');done(p)});

test('vista anatomica: se non si carica resta la vista semplice; i pulsanti cambiano vista',async()=>{
  const p=await open();await p.wait(100);p.$('anat').dispatchEvent(new p.w.Event('load'));
  assert.equal(p.$('simple').hidden,false);assert.equal(p.$('anat').hidden,true);
  p.click('vA');assert.equal(p.$('anat').hidden,false);assert.equal(p.$('simple').hidden,true);assert.ok(p.$('vA').classList.contains('on'));
  p.click('vS');assert.equal(p.$('simple').hidden,false);done(p)});

// ---------- esercizi guidati ----------
const xrows=p=>[...p.d.querySelectorAll('#xres tbody tr')].filter(r=>r.cells.length===3).map(r=>[...r.cells].map(c=>c.textContent));
const setx=(p,id,v)=>{const e=p.$(id);if(e.type==='checkbox')e.checked=v;else e.value=v;e.dispatchEvent(new p.w.Event('change'))};
const tcache={};const tonev=m=>tcache[m]||(tcache[m]=voice({...P.pulita,f0:440*2**((m-69)/12),secs:.6}));
// Canta seguendo il bersaglio dell'app: cents di scarto, ottava, ritardo (ms) e note da saltare.
async function sing(p,{cents=0,oct=0,lag=0,skip=[],max=40000}={}){const V=p.w.VoiceLoud,tl=[],t0=Date.now();let last=null;
  for(let i=0;i<50&&!V.ex;i++)await p.wait(20);
  while(Date.now()-t0<max){const X=V.ex;if(!X||X.phase==='fine')return;const now=Date.now();
    tl.push([now,X.phase==='canta'?X.target:null,X.i]);let e=tl[0];for(const x of tl)if(x[0]<=now-lag)e=x;
    const q=e[1]==null||skip.includes(e[2])?null:Math.round((e[1]+oct*12+cents/100)*20)/20;
    if(q!==last){last=q;p.mic(q==null?silence(.6):tonev(q))}await p.wait(15)}
  throw new Error('esercizio non finito')}
test('esercizi: opzioni, estensione da baritono, notazione e scelte ricordate',async()=>{
  const p=await open();
  assert.equal(p.d.querySelectorAll('#xsel option').length,6);assert.equal(p.d.querySelectorAll('#xspd option').length,3);
  assert.equal(p.$('xstart').selectedOptions[0].textContent,'Parti da Do2','partenza predefinita Do2 (130,8 Hz)');
  assert.equal(p.$('xstart').options[0].textContent,'Parti da Mi1');assert.equal(p.$('xstart').options[20].textContent,'Parti da Do3');
  assert.equal(p.text('xinfo'),'Note da Do2 a Sol2.');
  setx(p,'xsel','scala8');setx(p,'xstart','55');assert.match(p.text('xinfo'),/^Note da Sol2 a Sol3\.$/);
  setx(p,'xstart','60');assert.match(p.text('xinfo'),/Do4 è sopra l'estensione tipica da baritono \(La1–Sol3\)/);
  setx(p,'xstart','50');setx(p,'xup',true);assert.match(p.text('xinfo'),/Note da Re2 a Re3, poi salendo fino a Sol3/);
  setx(p,'notaz','en');assert.equal(p.$('xstart').selectedOptions[0].textContent,'Parti da D3');
  const q=await open({storage:{'vl-xopt':p.w.localStorage.getItem('vl-xopt')}});assert.equal(q.$('xsel').value,'scala8');assert.equal(q.$('xstart').value,'50');assert.equal(q.$('xup').checked,true);
  done(q);done(p)});
test('esercizi: scala intonata, bersaglio in alto, nota di riferimento e punteggio alto',async()=>{
  const p=await open();setx(p,'xspd','veloce');p.mic(silence());p.click('xgo');await p.wait(100);
  assert.equal(p.text('st'),'Microfono attivo','il microfono parte da solo');assert.equal(p.$('xhud').hidden,false);assert.match(p.text('xhud'),/Ascolta: Do2/);
  assert.equal(p.st.tones.length,1);assert.ok(Math.abs(p.st.tones[0]-130.81)<.1,'suona il Do2: '+p.st.tones[0]);
  assert.equal(p.$('xgo').hidden,true);assert.equal(p.$('xstop').hidden,false);
  const run=sing(p);await p.wait(2600);assert.match(p.text('xhud'),/Bersaglio (Re|Mi|Fa)2 [2-4]\/9 · tu [+-]?\d+ c/);assert.ok(p.d.querySelector('#xstrip span.cur'));await run;await p.wait(200);
  const r=xrows(p);assert.deepEqual(r.map(x=>x[0]),['Do2','Re2','Mi2','Fa2','Sol2','Fa2','Mi2','Re2','Do2']);
  r.forEach(x=>{assert.ok(Math.abs(parseInt(x[1]))<=10,x.join(' '));assert.equal(x[2],'intonata')});
  assert.match(p.$('xres').textContent,/Punteggio (9\d|100)\/100 · 9 note su 9 intonate/);
  assert.equal(p.$('xhud').hidden,true);assert.equal(p.text('xgo'),'Rifai l\'esercizio');
  assert.match(p.text('xhist'),/Scala di 5 note da Do2\s*(9\d|100)\/100/);assert.equal(JSON.parse(p.w.localStorage.getItem('vl-exh')).length,1);done(p)});
test('esercizi: voce crescente di 30 cents, scarto misurato per ogni nota',async()=>{
  const p=await open();setx(p,'xspd','veloce');setx(p,'xsel','arp');p.mic(silence());p.click('xgo');await sing(p,{cents:30});await p.wait(200);
  const r=xrows(p);assert.equal(r.length,7);r.forEach(x=>{assert.ok(Math.abs(parseInt(x[1])-30)<=6,x.join(' '));assert.equal(x[2],'crescente')});
  assert.match(p.$('xres').textContent,/Tendi a crescere/);assert.match(p.$('xres').textContent,/0 note su 7 intonate/);done(p)});
test('esercizi: un\'ottava sotto non è un errore ma viene segnalata; una nota saltata è "non cantata"',async()=>{
  const p=await open();setx(p,'xspd','veloce');p.mic(silence());p.click('xgo');await sing(p,{oct:-1,skip:[4]});await p.wait(200);
  const r=xrows(p);assert.equal(r[4][2],'non cantata');assert.equal(r[4][1],'—');
  r.filter((_,i)=>i!==4).forEach(x=>assert.equal(x[2],'intonata, un\'ottava sotto',x.join(' ')));
  assert.match(p.$('xres').textContent,/8 note su 9 intonate/);assert.match(p.$('xres').textContent,/1 note non cantate/);done(p)});
test('esercizi: arpeggio minore dal La1 con i nomi giusti',async()=>{
  const p=await open();setx(p,'xspd','veloce');setx(p,'xsel','arpm');setx(p,'xstart','45');p.mic(silence());p.click('xgo');await sing(p);await p.wait(200);
  assert.deepEqual(xrows(p).map(x=>x[0]),['La1','Do2','Mi2','La2','Mi2','Do2','La1']);done(p)});
test('esercizi: sirena d\'ottava, il ritardo di chi canta viene compensato',async()=>{
  const p=await open();setx(p,'xsel','sir8');p.mic(silence());p.click('xgo');await sing(p,{lag:250});await p.wait(200);
  const r=xrows(p);assert.deepEqual(r.map(x=>x[0]),['Do2','Mi2','Sol2','Do3','Sol2','Mi2','Do2']);
  r.forEach(x=>assert.ok(Math.abs(parseInt(x[1]))<=15,'sirena '+r.map(y=>y.join(' ')).join(' | ')));
  // a velocità media 250 ms di ritardo valgono circa 60 cents: senza compensazione l'esito sarebbe crescente in salita e calante in discesa.
  assert.ok(p.w.VoiceLoud.ex.rounds[0].res.every(n=>!n.miss));done(p)});
test('esercizi: ripetizione salendo di mezzo tono fino al limite da baritono, senza nota di riferimento',async()=>{
  const p=await open();setx(p,'xspd','veloce');setx(p,'xsel','arp');setx(p,'xstart','53');setx(p,'xup',true);setx(p,'xref',false);p.mic(silence());p.click('xgo');await p.wait(100);
  assert.match(p.text('xhud'),/Preparati: Fa2/);await sing(p,{max:60000});await p.wait(200);
  assert.equal(p.st.tones.length,0,'nessuna nota suonata');
  const g=[...p.d.querySelectorAll('#xres tbody th')].map(t=>t.textContent);assert.deepEqual(g,['Giro 1 · da Fa2','Giro 2 · da Fa♯2','Giro 3 · da Sol2'],'si ferma quando la nota più alta arriva a Sol3');
  assert.equal(xrows(p).length,21);done(p)});
test('esercizi: Interrompi e Ferma fermano l\'esercizio',async()=>{
  const p=await open();p.mic(silence());p.click('xgo');await p.wait(300);p.click('xstop');
  assert.equal(p.$('xhud').hidden,true);assert.equal(p.w.VoiceLoud.ex,null);assert.match(p.text('xinfo'),/interrotto/);assert.equal(p.$('xgo').hidden,false);
  p.click('xgo');await p.wait(300);p.click('stop');assert.equal(p.w.VoiceLoud.ex,null);assert.match(p.text('xinfo'),/microfono si è fermato/);done(p)});
test('esercizi: senza microfono spiega che serve',async()=>{
  const p=await open({mic:'deny'});p.click('xgo');await p.wait(100);assert.match(p.text('xinfo'),/serve il microfono/);assert.equal(p.w.VoiceLoud.ex,null);done(p)});
