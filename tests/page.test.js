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
  assert.equal(p.$('stop').hidden,true);assert.equal(p.$('replay').hidden,true);assert.equal(p.$('pb').hidden,true,'riascolto nascosto');assert.match(p.text('hsum'),/Ancora nessun dato/);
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
  assert.equal(p.d.querySelectorAll('#xsel option').length,8,'6 esercizi più i 2 di intonazione');assert.equal(p.d.querySelectorAll('#xspd option').length,3);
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

// ---------- riascolto sincronizzato ----------
const fileIn=(p,x)=>{p.nextFile(x);const inp=p.$('file');Object.defineProperty(inp,'files',{value:[new p.w.Blob(['x'])],configurable:true});inp.dispatchEvent(new p.w.Event('change'))};
const clickAt=(p,id,x)=>p.$(id).dispatchEvent(new p.w.MouseEvent('click',{clientX:x,bubbles:true}));
test('riascolto: la registrazione salva nota, volume e distorsione 20 volte al secondo',async()=>{
  const p=await open({fileMs:3000});p.mic(voice({...P.pulita220,secs:4}));p.click('rec');await p.wait(2500);
  const T=p.w.VoiceLoud.trk;assert.ok(T&&T.m.length>=40&&T.m.length<=55,'campioni '+(T&&T.m.length));
  p.click('rec');await p.wait(100);assert.equal(p.w.VoiceLoud.trk,null);
  assert.match(p.d.querySelector('#recs .rrow small').textContent,/La2–La2/,'la riga mostra l\'estensione registrata');
  assert.equal(p.d.querySelector('#recs [data-a]').textContent,'Riascolta');
  p.nextFile(voice({...P.pulita220,secs:3}));p.d.querySelector('#recs [data-a]').click();await p.wait(200);
  const V=p.w.VoiceLoud,tr=V.player.track,sung=tr.m.filter(v=>v!=null);
  assert.ok(sung.length>tr.m.length*.8,'quasi tutto cantato');sung.forEach(v=>assert.ok(Math.abs(v-57)<.15,'nota salvata '+v));
  tr.db.forEach(v=>assert.equal(typeof v,'number'));assert.ok(tr.d.every(v=>v<50),'voce pulita: niente distorsione salvata');
  assert.equal(p.$('pb').hidden,false);assert.match(p.text('pbt'),/^Registrazione del \d\d\/\d\d/);
  assert.match(p.text('pbsum'),/estensione La2–La2 · scarto medio \d cents · voce 0:0[12], distorta 0:00/);
  assert.equal(p.text('st'),'Analisi registrazione');await p.wait(800);
  assert.match(p.text('pbtime'),/^0:01 \/ 0:03$/);assert.match(p.text('pbnow'),/^In questo punto: La2 [+-]\d+ cents · -?\d+ dBFS\.$/);assert.equal(p.text('nn'),'La2');done(p)});

test('riascolto: pausa, riprendi, tocco sul grafico, −5 s, fine e da capo, chiudi',async()=>{
  const p=await open({fileMs:3000});p.mic(voice(P.pulita220));p.click('rec');await p.wait(1200);p.click('rec');await p.wait(100);
  p.nextFile(voice({...P.pulita220,secs:3}));p.d.querySelector('#recs [data-a]').click();await p.wait(700);const V=p.w.VoiceLoud;
  assert.equal(p.text('pbplay'),'Pausa');p.click('pbplay');assert.equal(p.text('st'),'In pausa');assert.equal(p.text('pbplay'),'Riprendi');
  const at=V.player.off;assert.ok(at>.4&&at<1.2,'posizione in pausa '+at);await p.wait(400);assert.equal(V.player.off,at,'in pausa la posizione non avanza');
  clickAt(p,'cpb',270);assert.ok(Math.abs(V.player.off-2.25)<.01,'tocco a tre quarti del grafico: '+V.player.off);assert.equal(V.player.playing,false,'in pausa il tocco sposta senza far partire');
  assert.match(p.text('pbtime'),/^0:02 \/ 0:03$/);
  p.click('pbplay');await p.wait(100);assert.ok(Math.abs(p.st.starts.at(-1)-2.25)<.01,'riprende da 2,25 s: '+p.st.starts.at(-1));assert.equal(p.text('st'),'Analisi registrazione');
  clickAt(p,'cpb',120);await p.wait(50);assert.ok(Math.abs(p.st.starts.at(-1)-1)<.01,'mentre suona il tocco salta a 1 s: '+p.st.starts.at(-1));
  p.click('pbback');await p.wait(50);assert.equal(p.st.starts.at(-1),0,'−5 s non va prima dell\'inizio');
  await p.wait(3200);assert.equal(p.text('st'),'Registrazione finita');assert.equal(V.player.playing,false);assert.equal(p.text('pbplay'),'Da capo');
  p.click('pbplay');await p.wait(50);assert.equal(p.st.starts.at(-1),0,'da capo riparte dall\'inizio');assert.equal(V.player.playing,true);
  p.click('pbclose');assert.equal(p.$('pb').hidden,true);assert.equal(p.text('st'),'Fermo');assert.equal(V.player,null);done(p)});

test('riascolto: file o registrazione senza dati salvati, il grafico si costruisce ascoltando',async()=>{
  const p=await open({fileMs:2000});fileIn(p,voice({...P.distorta,secs:2}));await p.wait(1500);
  assert.equal(p.$('pb').hidden,false);assert.match(p.text('pbsum'),/non ha i dati di analisi salvati/);
  const tr=p.w.VoiceLoud.player.track,got=tr.m.filter(v=>v!=null);assert.ok(tr.live&&got.length>10,'campioni raccolti ascoltando '+got.length);
  assert.ok(got.every(v=>Math.abs(v-48)<.3),'Do2');assert.ok(tr.d.filter(v=>v>50).length>got.length/2,'distorsione raccolta');
  assert.match(p.text('pbnow'),/Do2 .* distorta/);done(p)});

// ---------- storico dei progressi ----------
const D0=new Date(2026,11,16,20,0,0);
test('storico: il microfono accumula voce, note tenute e scarto del giorno; riascoltare non conta',async()=>{
  const p=await open();const V=p.w.VoiceLoud;V.setClock(()=>D0);
  p.mic(voice({...P.pulita220,f0:220*2**(12/1200),secs:3}));p.click('mic');await p.wait(2200);p.click('stop');await p.wait(50);
  const D=V.days['2026-12-16'];assert.ok(D,'giorno creato');assert.ok(D.v>1.6&&D.v<2.4,'secondi di voce '+D.v);assert.equal(D.x,0);
  assert.deepEqual(Object.keys(D.n),['57'],'solo La2');assert.ok(D.n[57]>1.5);const dev=D.dv/D.dt;assert.ok(Math.abs(dev-12)<=3,'scarto medio '+dev);
  assert.ok(JSON.parse(p.w.localStorage.getItem('vl-days'))['2026-12-16'],'salvato');
  const v0=D.v;fileIn(p,voice(P.pulita220));await p.wait(1500);assert.equal(V.days['2026-12-16'].v,v0,'una registrazione riascoltata non si somma');done(p)});

test('storico: il vibrato non allarga l\'estensione né lo scarto; la distorsione viene contata',async()=>{
  const p=await open();const V=p.w.VoiceLoud;V.setClock(()=>D0);p.mic(voice(P.vibrato));p.click('mic');await p.wait(2200);
  p.mic(voice(P.growl));await p.wait(2000);p.click('stop');await p.wait(50);
  const D=V.days['2026-12-16'];assert.deepEqual(Object.keys(D.n).filter(k=>D.n[k]>=.5).sort(),['48','55'],'Sol2 col vibrato e Do2 in growl');
  assert.ok(D.dv/D.dt<10,'scarto medio con vibrato ±60 cents: '+D.dv/D.dt);assert.ok(D.x>1.2,'secondi di distorsione '+D.x);assert.ok(D.h>1,'distorsione forte '+D.h);done(p)});

test('storico: a mezzanotte i dati passano al giorno nuovo',async()=>{
  const p=await open();const V=p.w.VoiceLoud;let now=D0;V.setClock(()=>now);p.mic(voice(P.pulita220));p.click('mic');await p.wait(1200);
  now=new Date(2026,11,17,0,0,5);await p.wait(1200);p.click('stop');await p.wait(50);
  assert.ok(V.days['2026-12-16'].v>.8&&V.days['2026-12-17'].v>.8,Object.entries(V.days).map(([k,d])=>k+' '+d.v).join(', '));done(p)});

const DAYS={'2026-12-10':{v:600,x:60,h:20,n:{50:30,52:4,62:12,63:.3},dv:1500,dt:60,es:0,en:0},'2026-12-12':{v:900,x:240,h:100,n:{45:10,48:50,64:3},dv:900,dt:60,es:150,en:2},
  '2026-12-15':{v:3,x:0,h:0,n:{},dv:0,dt:0,es:0,en:0},'2026-12-16':{v:750,x:190,h:60,n:{47:6,55:80,66:2},dv:480,dt:60,es:88,en:1}};
test('storico: riepilogo di oggi, estensione più ampia, tabella, tocco su un giorno e cancella con conferma',async()=>{
  const p=await open({storage:{'vl-days':JSON.stringify(DAYS)}});p.w.VoiceLoud.setClock(()=>D0);p.w.VoiceLoud.hRender();
  assert.equal(p.text('hsum'),'Oggi: voce 12:30, distorta 3:10 · estensione Si1–Fa♯3 (19 semitoni) · scarto medio 8 cents · esercizi 88/100. Estensione più ampia: La1–Mi3 il 12/12.');
  const rows=[...p.d.querySelectorAll('#htab tbody tr')].map(r=>[...r.cells].map(c=>c.textContent));
  assert.deepEqual(rows,[['16/12','Si1–Fa♯3','8 c','12:30','3:10','88/100'],['12/12','La1–Mi3','15 c','15:00','4:00','75/100'],['10/12','Re2–Re3','25 c','10:00','1:00','—']],'il giorno con 3 secondi non compare; Fa♯3 a 0,3 s non conta');
  clickAt(p,'chr',38+5);assert.match(p.text('hsel'),/^10\/12: voce 10:00, distorta 1:00 · estensione Re2–Re3/);
  clickAt(p,'chd',38+(322/7)*1.5);assert.match(p.text('hsel'),/^12\/12: .*esercizi 75\/100/);
  p.click('hclr');assert.ok(p.w.VoiceLoud.days['2026-12-10'],'prima chiede conferma');assert.match(p.text('hclr'),/Conferma/);
  p.click('hclr');assert.equal(Object.keys(p.w.VoiceLoud.days).length,0);assert.equal(p.w.localStorage.getItem('vl-days'),null);assert.match(p.text('hsum'),/Ancora nessun dato/);done(p)});

test('storico: in notazione inglese e ultimo giorno diverso da oggi',async()=>{
  const p=await open({storage:{'vl-days':JSON.stringify({'2026-12-10':DAYS['2026-12-10']}),'vl-not':'en'}});p.w.VoiceLoud.setClock(()=>D0);p.w.VoiceLoud.hRender();
  assert.match(p.text('hsum'),/^Ultimo giorno \(10\/12\): .*estensione D3–D4 \(12 semitoni\)/);done(p)});

// ---------- esercizi di intonazione ----------
test('intonazione: ogni nota suonata prima di cantarla, poi crescente in tempo reale e nel risultato',async()=>{
  const p=await open();setx(p,'xspd','veloce');setx(p,'xsel','eco5');
  assert.match(p.text('xinfo'),/^Note da Do2 a Sol2\. Per ogni nota ascolti 1 secondo, poi la canti per 1,25 secondi/);
  p.mic(silence());p.click('xgo');await p.wait(100);assert.match(p.text('xhud'),/Preparati: Do2/);assert.equal(p.st.tones.length,0,'nessuna nota prima dell\'inizio');
  await p.wait(800);assert.match(p.text('xhud'),/^Ascolta: Do2 1\/5 poi ripetila$/);assert.equal(p.st.tones.length,1);
  const run=sing(p,{cents:30});let seen='',needle=0;
  for(let i=0;i<60&&!/crescente/.test(seen);i++){await p.wait(50);seen=p.text('xhud');needle=parseFloat(p.$('needle').style.left)}
  assert.match(seen,/^Bersaglio Do2 1\/5 · tu \+(2[5-9]|3\d) c crescente ▲ scendi$/);assert.ok(Math.abs(needle-80)<=6,'ago sul +30: '+needle);
  await run;await p.wait(200);
  assert.deepEqual(p.st.tones.map(f=>Math.round(f*100)/100),[130.81,146.83,164.81,174.61,196],'Do2 Re2 Mi2 Fa2 Sol2 suonati uno per volta');
  const r=xrows(p);assert.deepEqual(r.map(x=>x[0]),['Do2','Re2','Mi2','Fa2','Sol2']);r.forEach(x=>{assert.ok(Math.abs(parseInt(x[1])-30)<=6,x.join(' '));assert.equal(x[2],'crescente')});
  assert.match(p.$('xres').textContent,/Tendi a crescere/);assert.equal(p.w.VoiceLoud.days[Object.keys(p.w.VoiceLoud.days)[0]].en,1,'il punteggio va nello storico');done(p)});

test('intonazione: salti intonati e calanti di 20 cents (quasi)',async()=>{
  const p=await open();setx(p,'xspd','veloce');setx(p,'xsel','eco8');setx(p,'xstart','45');p.mic(silence());p.click('xgo');
  const run=sing(p,{cents:-20});let seen='';for(let i=0;i<80&&!/calante/.test(seen);i++){await p.wait(50);seen=p.text('xhud')}
  assert.match(seen,/tu -(1[5-9]|2\d) c calante ▼ sali$/);await run;await p.wait(200);
  const r=xrows(p);assert.deepEqual(r.map(x=>x[0]),['La1','Mi2','Do♯2','La2','Re2','Fa♯2','Si1','La1']);r.forEach(x=>assert.equal(x[2],'quasi, calante',x.join(' ')));done(p)});

test('intonazione: riferimento sopra la voce (cuffie) e senza riferimento',async()=>{
  const p=await open();setx(p,'xspd','veloce');setx(p,'xsel','eco5');setx(p,'xdrone',true);
  assert.match(p.text('xinfo'),/suona mentre canti \(1,25 s a nota\): usa le cuffie/);
  const pl=p.w.VoiceLoud.plan('eco5',48,.5,true);assert.equal(pl.notes[0].t0,0);assert.equal(pl.total,6.25);assert.ok(pl.cues.every(c=>c.secs===1.25));
  p.mic(silence());p.click('xgo');const run=sing(p);let lis=false;
  for(let i=0;i<40;i++){await p.wait(50);if(/Ascolta/.test(p.text('xhud')))lis=true}assert.equal(lis,false,'con le cuffie non c\'è pausa di ascolto');
  await run;await p.wait(200);assert.equal(p.st.tones.length,5);xrows(p).forEach(x=>assert.equal(x[2],'intonata',x.join(' ')));
  const q=await open({storage:{'vl-xopt':p.w.localStorage.getItem('vl-xopt')}});assert.equal(q.$('xdrone').checked,true,'scelta ricordata');
  setx(q,'xref',false);assert.match(q.text('xinfo'),/canti a memoria/);setx(q,'xspd','veloce');q.mic(silence());q.click('xgo');await p.wait(1500);
  assert.match(q.text('xhud'),/^(Ricorda|Bersaglio)/);q.click('xstop');assert.equal(q.st.tones.length,0,'senza riferimento non suona niente');done(q);done(p)});
