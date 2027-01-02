// Test di ogni pulsante e opzione della pagina, con microfono e file audio simulati (jsdom).
const test=require('node:test');const assert=require('node:assert/strict');
const {open,closeAll}=require('./harness');
test.afterEach(closeAll);const {voice,silence,P}=require('./synth');
const NAMES={82.41:'Mi1',110:'La1',146.83:'Re2',196:'Sol2',220:'La2',293.66:'Re3',392:'Sol3'}; // notazione italiana, La3 = 440 Hz
async function live(prof,o={}){const p=await open(o);p.mic(voice(prof));p.click('mic');await p.wait(1800);return p}
const pct=el=>parseFloat(el.style.width)||0;
function done(p){assert.deepEqual(p.errors,[],'errori JavaScript nella pagina');setTimeout(()=>p.close(),50)} // lascia finire il ridisegno delle registrazioni

test('avvio: la pagina si carica senza errori e mostra lo stato iniziale',async()=>{
  const p=await open();
  assert.equal(p.text('st'),'In attesa');assert.equal(p.text('nn'),'–');
  assert.equal(p.d.querySelectorAll('#treg .trow').length,5,'5 registri');
  assert.equal(p.d.querySelectorAll('#tqual .trow').length,5,'5 qualità');
  assert.equal(p.d.querySelectorAll('#tdist .trow').length,1,'riga distorsione');
  assert.deepEqual([...p.d.querySelectorAll('#tcvt .trow span')].map(e=>e.textContent),['Neutral','Curbing','Overdrive','Edge'],'4 modalità CVT');
  assert.equal(p.d.querySelectorAll('#tsel option').length,15,'11 tipi + 4 modalità CVT da insegnare');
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

test('vibrato: basta mezzo secondo di parola tenuta; glissando, tremolio irregolare e parole troppo corte non contano',async()=>{
  const p=await open();const V=p.w.VoiceLoud;
  // storia della nota a 60 istanti al secondo, come nel ciclo dell'app; m in semitoni MIDI
  const H=(secs,f,t0=0)=>Array.from({length:Math.round(secs*60)},(_,i)=>{const t=i/60;return{t:t0+t*1000,m:f(t)}}),last=h=>h[h.length-1].t;
  const v=H(.45,t=>55+.5*Math.sin(2*Math.PI*5.5*t)),r=V.vibOf(v,last(v));
  assert.ok(r,'vibrato su 0,45 s');assert.ok(Math.abs(r.rate-5.5)<1.2,'frequenza '+r.rate);assert.ok(r.ext>35&&r.ext<65,'ampiezza '+r.ext);
  const c=H(.3,t=>55+.5*Math.sin(2*Math.PI*5.5*t));assert.equal(V.vibOf(c,last(c)),null,'0,3 s sono troppo pochi');
  const g=H(.5,t=>55+8*t);assert.equal(V.vibOf(g,last(g)),null,'glissando di 4 semitoni');
  const gv=H(.5,t=>55+4*t+.4*Math.sin(2*Math.PI*6*t));assert.ok(V.vibOf(gv,last(gv)),'vibrato sopra una salita lenta resta vibrato');
  let s=3;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const j=H(.5,()=>55+(rnd()-.5)*1.2);assert.equal(V.vibOf(j,last(j)),null,'tremolio irregolare di ±60 cents');
  const piccolo=H(.5,t=>55+.15*Math.sin(2*Math.PI*5.5*t));assert.equal(V.vibOf(piccolo,last(piccolo)),null,'±15 cents sono troppo pochi');
  // parola con vibrato, poi una pausa, poi una nota nuova ferma: conta solo il tratto dopo la pausa
  const w=[...H(1,t=>55+.5*Math.sin(2*Math.PI*5.5*t)),{t:1010,m:null},...H(.5,()=>57,1030)];assert.equal(V.vibOf(w,last(w)),null,'la pausa separa le parole');
  assert.equal(V.vibOf([...v,{t:last(v)+16,m:null}],last(v)+16),null,'in silenzio niente vibrato');done(p)});

test('nota acuta: compare l\'avviso sui formanti poco affidabili',async()=>{
  const p=await live({...P.pulita,f0:440});assert.match(p.text('fflag'),/poco affidabili/);
  p.mic(voice(P.pulita));await p.wait(900);assert.equal(p.text('fflag'),'');done(p)});

const top=(p,g)=>{const t=p.d.querySelector(`#${g} .trow.top span`);return t&&t.textContent};
for(const [prof,reg,qual,dist,cvt] of [
  ['pulita',null,'Speech',false,'Neutral'],['curbing',null,null,false,'Curbing'],['falsetto','Falsetto',null,false,'Neutral'],['twang',null,'Twang',false,'Curbing'],
  ['belt','Petto','Belting',false,'Edge'],['soffiato',null,'Soffiato',false,'Neutral'],['distorta',null,null,true,'Overdrive'],['overdrive',null,null,false,'Overdrive']])
  test(`tipo di voce (regole generiche): ${prof}`,async()=>{
    const p=await live(P[prof]);await p.wait(600);
    if(reg)assert.equal(top(p,'treg'),reg,'registro');
    if(qual)assert.equal(top(p,'tqual'),qual,'qualità');
    assert.equal(top(p,'tcvt'),cvt,'modalità CVT');assert.ok(p.text('mode').startsWith(cvt),'modalità CVT in alto: '+p.text('mode'));
    assert.match(p.text('tcvth'),new RegExp('^'+cvt+':.*In Estill'),'qualità Estill più vicina');
    assert.equal(/Distortion/.test(p.text('mode')),dist,'etichetta distorsione: '+p.text('mode'));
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
  assert.equal(p.d.querySelectorAll('#treg .trow,#tqual .trow,#tdist .trow').length,2,'mostra solo i tipi insegnati');
  assert.equal(p.d.querySelectorAll('#tcvt .trow').length,4,'senza modalità CVT insegnate restano le regole generiche');
  await p.wait(1500);
  assert.ok(p.w.VoiceLoud.TS.dist>p.w.VoiceLoud.TS.speech,'riconosce la distorsione insegnata');
  p.mic(voice(P.pulita));await p.wait(2500);assert.ok(p.w.VoiceLoud.TS.speech>p.w.VoiceLoud.TS.dist,'riconosce la voce pulita insegnata');
  assert.match(p.text('modeh'),/tua taratura/);
  const saved=p.w.localStorage.getItem('vl-train');assert.ok(saved&&Object.keys(JSON.parse(saved)).length===2,'salvata');
  const q=await open({storage:{'vl-train':saved}});assert.match(q.text('tmode'),/2 tipi/,'ricaricando la pagina resta');done(q);
  p.click('tclr');assert.match(p.text('tmode'),/regole generiche/);assert.equal(p.w.localStorage.getItem('vl-train'),null);
  assert.equal(p.d.querySelectorAll('.trow').length,15);done(p)});

test('taratura: troppo poca voce non viene salvata',async()=>{
  const p=await open();p.mic(silence());p.click('mic');await p.wait(300);p.click('tgo');await p.wait(4500);
  assert.match(p.text('tinfo'),/Non ho sentito abbastanza/);assert.equal(Object.keys(p.w.VoiceLoud.train).length,0);done(p)});

test('registrazione da file: analisi, riascolta, fine e file illeggibile',async()=>{
  const p=await open({fileMs:2000});p.nextFile(voice({...P.pulita,f0:196}));
  const inp=p.$('file');Object.defineProperty(inp,'files',{value:[new p.w.Blob(['x'])]});inp.dispatchEvent(new p.w.Event('change'));
  await anFine(p);assert.match(p.text('anbig'),/Sol2/);p.click('anplay');await p.wait(1500);assert.equal(p.text('st'),'Analisi registrazione');assert.equal(p.text('nn'),'Sol2');assert.equal(p.$('replay').hidden,false);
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
  for(let i=0;i<4;i++)p.click('gskip');assert.match(p.text('gtxt'),/Passo 6 di 6, Distortion/);
  p.mic(voice(P.distorta));await p.wait(300);p.click('gnext');await p.wait(4700);
  assert.match(p.text('gtxt'),/Verifica 1 di 2: ricanta Speech/);
  p.mic(voice(P.pulita));await p.wait(500);p.click('gnext');await p.wait(3600);assert.match(p.text('gtxt'),/Verifica 2 di 2: ricanta Distortion/);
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
  const p=await live(P.growl);await p.wait(300);assert.match(smet(p,'Effetto CVT'),/^Growl/);
  p.mic(voice(P.rasp));await p.wait(1500);assert.match(smet(p,'Effetto CVT'),/^Distortion/);
  p.mic(voice(P.pulita));await p.wait(1500);assert.match(smet(p,'Effetto CVT'),/^—/);done(p)});
// Dataset EMO (Zenodo 18356449): la voce piena di un cantante metal, un po' ruvida (armonici/rumore circa 14 dB, chiarezza 0,88),
// prima risultava distorta per metà del tempo. Ora conta soprattutto l'energia fra le armoniche (subarmoniche), come negli scream veri.
test('distorsione sicura: voce piena un po\' ruvida non è distorsione, lo scream sì',async()=>{
  const p=await live({f0:130,tilt:-6,amp:.3,noise:.25,jitter:{cents:30,ms:20}});await p.wait(1800);const V=p.w.VoiceLoud;
  assert.ok(V.S.dist<.3,'voce ruvida: '+V.S.dist.toFixed(2));assert.match(smet(p,'Effetto CVT'),/^—/);
  p.mic(voice(P.rasp));await p.wait(1500);assert.ok(V.S.dist>.5,'rasp: '+V.S.dist.toFixed(2));done(p)});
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
  p.mic(voice(P.rasp));await p.wait(1500);assert.ok(parseInt(smet(p,'Rugosità'))>50,'rasp ruvido '+smet(p,'Rugosità'));assert.ok(parseInt(smet(p,'Subarmoniche'))<30,'rasp con poche subarmoniche '+smet(p,'Subarmoniche'));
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
  assert.equal(p.$('simple').hasAttribute('hidden'),false,'prima la vista semplice restava invisibile');assert.equal(p.$('glsem').hasAttribute('hidden'),false);p.click('vA');assert.equal(p.$('anat').hidden,false);assert.equal(p.$('simple').hidden,true);assert.ok(p.$('simple').hasAttribute('hidden'));assert.ok(p.$('vA').classList.contains('on'));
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
test('esercizi: opzioni, zona di partenza, notazione e scelte ricordate',async()=>{
  const p=await open();
  assert.equal(p.d.querySelectorAll('#xsel option').length,8,'6 esercizi più i 2 di intonazione');assert.equal(p.d.querySelectorAll('#xspd option').length,3);
  assert.equal(p.$('xstart').selectedOptions[0].textContent,'Parti da Do2','partenza predefinita Do2 (130,8 Hz)');
  assert.equal(p.$('xstart').options[0].textContent,'Parti da Mi1');assert.equal(p.$('xstart').options[20].textContent,'Parti da Do3');
  assert.equal(p.text('xinfo'),'Note da Do2 a Sol2.');
  setx(p,'xsel','scala8');setx(p,'xstart','55');assert.match(p.text('xinfo'),/^Note da Sol2 a Sol3\.$/);
  setx(p,'xstart','60');assert.match(p.text('xinfo'),/Do4 è fuori dalla zona di partenza dell'app \(La1–Sol3\): fai il Voice test/);
  setx(p,'xstart','50');setx(p,'xup',true);assert.match(p.text('xinfo'),/Note da Re2 a Re3, poi salendo fino a Sol3/);
  setx(p,'notaz','en');assert.equal(p.$('xstart').selectedOptions[0].textContent,'Parti da D3');
  const q=await open({storage:{'vl-xopt':p.w.localStorage.getItem('vl-xopt')}});assert.equal(q.$('xsel').value,'scala8');assert.equal(q.$('xstart').value,'50');assert.equal(q.$('xup').checked,true);
  done(q);done(p)});
test('esercizi: scala intonata, bersaglio in alto, nota di riferimento e punteggio alto',async()=>{
  const p=await open();setx(p,'xspd','veloce');p.mic(silence());p.click('xgo');for(let i=0;i<10&&p.$('xhud').hidden;i++)await p.wait(50); // la scritta si aggiorna ogni 120 ms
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
test('esercizi: ripetizione salendo di mezzo tono fino al limite di partenza, senza nota di riferimento',async()=>{
  const p=await open();setx(p,'xspd','veloce');setx(p,'xsel','arp');setx(p,'xstart','53');setx(p,'xup',true);setx(p,'xref',false);p.mic(silence());p.click('xgo');for(let i=0;i<20&&!p.text('xhud');i++)await p.wait(50);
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
const fileIn=(p,x)=>{p.nextFile(x);const inp=p.$('file');Object.defineProperty(inp,'files',{value:[new p.w.Blob(['x'])],configurable:true});inp.dispatchEvent(new p.w.Event('change'));
  // Dopo l'importazione si apre l'analisi: la chiudo e ascolto il file col pulsante Riascolta.
  const t=setInterval(()=>{if(p.$('anp').hidden)return;clearInterval(t);p.click('anclose');p.click('replay')},10)};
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
  // La distorsione di questa voce oscilla intorno alla soglia (46–62%): aspetto un punto in cui la supera.
  for(let i=0;i<20&&!/distorta/.test(p.text('pbnow'));i++)await p.wait(20);assert.match(p.text('pbnow'),/Do2 .* distorta/);done(p)});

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
  p.mic(silence());p.click('xgo');for(let i=0;i<20&&!p.text('xhud');i++)await p.wait(20); // la scritta si aggiorna ogni 120 ms
  assert.match(p.text('xhud'),/Preparati: Do2/);assert.equal(p.st.tones.length,0,'nessuna nota prima dell\'inizio');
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

// --- twang e squillo ---
const rmet=(p,k)=>[...p.d.querySelectorAll('#rmet div')].find(d=>d.querySelector('dt').textContent===k).querySelector('dd').textContent;
test('squillo: twang squillante senza spinta, voce pulita scura, spinta segnalata, picco a 3 kHz e media',async()=>{
  const p=await live(P.twang);await p.wait(600);
  assert.match(p.text('ringt'),/^Squillante \((9\d|100)%\)/);assert.match(p.text('ringh'),/senza spingere/);
  assert.equal(p.$('ringc').hidden,false,'squillo anche in alto');assert.match(p.text('ringc'),/^Squillo (9\d|100)%$/);
  assert.ok(Math.abs(parseInt(rmet(p,'Picco tra 2 e 4 kHz'))-3000)<250,'picco '+rmet(p,'Picco tra 2 e 4 kHz'));
  assert.ok(parseInt(rmet(p,'Media ultimi 10 s'))>80,'media '+rmet(p,'Media ultimi 10 s'));
  assert.ok(parseFloat(p.$('ringb').style.width)>80);
  p.mic(voice(P.pulita));await p.wait(1800);assert.match(p.text('ringt'),/^Scuro/);assert.match(p.text('ringh'),/Voce scura/);
  assert.ok(parseInt(rmet(p,'Media ultimi 10 s'))<parseInt(p.text('ringc').match(/\d+/)[0])+70,'la media scende piano');
  p.mic(voice(P.pressata));await p.wait(1800);assert.match(p.text('ringh'),/Squillo con spinta/);
  p.mic(silence());await p.wait(1500);assert.equal(p.$('ringc').hidden,true);assert.equal(p.text('ringt'),'—');assert.match(rmet(p,'Squillo adesso'),/^—/);done(p)});

// --- spinta in gola ---
test('spinta: rasp e growl appoggiati non danno segnali né avvisi',async()=>{
  const p=await live(P.rasp);await p.wait(3500);
  assert.ok(p.w.VoiceLoud.S.strain<.3,'rasp '+p.w.VoiceLoud.S.strain);assert.equal(p.$('spbox').hidden,true);assert.match(p.text('spsig'),/Nessun segnale di spinta/);
  p.mic(voice(P.growl));await p.wait(3500);assert.equal(p.$('spbox').hidden,true,'growl');assert.ok(parseInt(smet(p,'Spinta in gola'))<30);
  p.mic(voice(P.pulita));await p.wait(1500);assert.match(p.text('spsig'),/compaiono quando distorci/);done(p)});
for(const [prof,re] of [['stretta_instabile',/nota instabile/],['stretta_crollo',/volume che va e viene o crolla/],['stretta_rumore',/rumore irregolare/]])
  test(`spinta: ${prof.replace('stretta_','distorsione stretta con ')} viene riconosciuta e propone una pausa`,async()=>{
    const p=await live(P[prof]);await p.wait(600);
    // La voce che crolla ha istanti quasi muti, in cui giustamente non c'è segnale: conta che ci sia per la maggior parte di un secondo.
    let ok=0;for(let i=0;i<20;i++){await p.wait(50);if(re.test(p.text('spsig'))&&parseInt(smet(p,'Spinta in gola'))>60)ok++}assert.ok(ok>=14,'segnale presente '+ok+' volte su 20');
    await p.wait(2500);assert.equal(p.$('spbox').hidden,false,'avviso con proposta di pausa');assert.match(p.text('sptxt'),/stretta in gola invece che appoggiata/);assert.match(p.text('sptxt'),re);
    assert.match(smet(p,'Con segnali di spinta'),/^0:0[2-9]/);done(p)});
test('spinta: la pausa conta solo il silenzio, poi finisce; Continua zittisce l\'avviso per un minuto',async()=>{
  const p=await live(P.stretta_rumore);const V=p.w.VoiceLoud;V.CFG.rest=2;await p.wait(4000);assert.equal(p.$('spbox').hidden,false);
  p.click('sprest');assert.equal(p.$('spbox').hidden,true);assert.equal(p.$('rest').hidden,false);assert.equal(p.text('resttime'),'0:02');
  await p.wait(2500);assert.match(p.text('restmsg'),/Ti sento cantare/);assert.notEqual(p.text('resttime'),'✓','mentre canti la pausa non avanza');
  p.mic(silence());await p.wait(3500);assert.equal(p.text('resttime'),'✓');assert.equal(p.text('resth'),'Pausa finita');assert.match(p.text('restmsg'),/Riparti con voce pulita/);
  assert.equal(V.SES.strain,0);p.click('restend');assert.equal(p.$('rest').hidden,true);
  p.mic(voice(P.stretta_rumore));await p.wait(4500);assert.equal(p.$('spbox').hidden,false,'torna se la spinta continua');
  p.click('spcont');await p.wait(4000);assert.equal(p.$('spbox').hidden,true,'Continua: niente avviso per un minuto');
  p.click('restend');p.click('sprest');assert.equal(p.$('rest').hidden,false);p.click('restend');assert.equal(p.$('rest').hidden,true,'Termina pausa');done(p)});
test('spinta: alza il carico vocale e viene contata nello storico del giorno',async()=>{
  const p=await live(P.stretta_rumore);await p.wait(4500);assert.ok(p.w.VoiceLoud.S.load>=.65,'carico '+p.w.VoiceLoud.S.load);
  p.click('stop');await p.wait(100);assert.match(p.text('hsum'),/con spinta 0:0[2-9]/);done(p)});

// --- percorso progressivo ---
const lvls=p=>[...p.d.querySelectorAll('#plist .lvl')].map(e=>e.className.replace('lvl','').trim());
const obj=(p,id)=>p.d.querySelector(`#plist [data-o="${id}"]`);
async function hold(p,prof,id,ms){p.mic(voice(prof));for(let t=0;t<ms;t+=100){await p.wait(100);if(p.w.VoiceLoud.path.done[id])return true}return false}
const D1=new Date(2026,11,20,18);const dayN=n=>new Date(D1.getTime()+n*864e5);
async function mark(p,eff,k){if(k)setx(p,'fsel',k);setx(p,'feff',String(eff));p.click('fdone');await p.wait(20)}
test('percorso CVT + Estill: fase 1 con figure in 3 giorni, nota pulita ed esercizio; sblocca la fase 2',async()=>{
  const p=await open();const V=p.w.VoiceLoud;let now=D1;V.setClock(()=>now);
  assert.deepEqual(lvls(p),['cur','lock','lock','lock','lock']);assert.match(p.text('psum'),/^Fase 1 di 5: Fondamenta/);
  assert.match(p.text('plist'),/Fase 3 · Modalità vocali CVT/);assert.match(p.text('plist'),/Fase 5 · Effetti CVT per la voce grunge/);
  assert.equal(p.d.querySelectorAll('#plist .lvl.lock .obj').length,0,'gli obiettivi delle fasi bloccate non si vedono');
  assert.equal(p.$('fsel').value,'onset','propone la prima figura della fase');assert.match(p.text('fcard'),/True Vocal Folds: Onset.*Glottal · Smooth · Aspirate.*In CVT: Supporto/);
  assert.equal(p.d.querySelectorAll('#fsel optgroup').length,3,'figure, qualità, effetti');assert.equal(p.d.querySelectorAll('#fsel option').length,22);
  setx(p,'fsel','distortion');assert.match(p.text('fcard'),/Distortion.*In Estill: Parte dalla retrazione delle False Vocal Folds/);
  p.click('fdone');assert.match(p.text('fres'),/Scegli prima lo sforzo/);assert.equal(p.w.localStorage.getItem('vl-fig'),null);
  await mark(p,8,'fvf');assert.match(p.text('fres'),/False Vocal Folds segnata\. Sforzo alto/);assert.match(obj(p,'f1fig').textContent,/1 \/ 3 giorni/);
  await mark(p,3,'onset');assert.match(p.text('fres'),/sforzo più basso/);assert.match(obj(p,'f1fig').textContent,/1 \/ 3 giorni/,'lo stesso giorno conta una volta');
  assert.match(p.text('fhist'),/Onset \(sforzo 3\).*False Vocal Folds \(sforzo 8\)/);
  await mark(p,4,'distortion');now=dayN(1);assert.match(obj(p,'f1fig').textContent,/1 \/ 3 giorni/,'un effetto della fase 5 non conta per la fase 1');
  await mark(p,4,'anchor');now=dayN(2);await mark(p,4,'jaw');assert.ok(V.path.done.f1fig,'3 giorni diversi');assert.ok(obj(p,'f1fig').classList.contains('ok'));
  assert.equal(JSON.parse(p.w.localStorage.getItem('vl-fig')).length,5,'salvate');
  assert.match(p.text('phud'),/Obiettivo raggiunto: figure della fase allenate in 3 giorni/);
  p.mic(voice(P.pulita));p.click('mic');await p.wait(5200);assert.match(p.text('phud'),/Percorso: Tieni una nota pulita e ferma per 5 secondi \d,\d \/ 5 s/);
  assert.ok(await hold(p,P.pulita,'clean5',5000),'nota pulita');assert.deepEqual(lvls(p),['cur','lock','lock','lock','lock'],'manca l\'esercizio');
  setx(p,'xspd','veloce');p.mic(silence());p.click('xgo');await sing(p);await p.wait(300);
  assert.deepEqual(lvls(p),['ok','cur','lock','lock','lock']);assert.match(p.text('phud'),/Fase 1 completata! Si sblocca la fase 2: Le altre figure/);
  assert.equal(p.$('fsel').value,'thyroid','la figura del giorno passa alla fase 2');
  const st=JSON.parse(p.w.localStorage.getItem('vl-path'));assert.equal(st.lv,1);assert.equal(st.v,2);done(p)});
test('percorso CVT + Estill: il vecchio percorso a livelli riparte dalla fase 1',async()=>{
  const p=await open({storage:{'vl-path':JSON.stringify({lv:3,done:{clean5:1,ex70:1}})}});assert.deepEqual(lvls(p),['cur','lock','lock','lock','lock']);assert.equal(p.w.VoiceLoud.path.done.clean5,undefined);done(p)});
test('percorso CVT + Estill: fase 2 AES narrow e fase 3 con le quattro modalità CVT; la voce pressata non vale come Edge',async()=>{
  const p=await open({storage:{'vl-path':JSON.stringify({v:2,lv:1,done:{f1fig:1,clean5:1,ex70:1,f2fig:1}})}});assert.deepEqual(lvls(p),['ok','cur','lock','lock','lock']);
  p.mic(voice(P.pulita));p.click('mic');await p.wait(500);
  assert.ok(await hold(p,P.twang,'tw4',6000),'twang 4 s');assert.equal(p.w.VoiceLoud.path.done.tw60,undefined,'Sol2 è sotto il Do3');
  assert.ok(await hold(p,{...P.twang,f0:262},'tw60',5000),'twang sul Do3');assert.deepEqual(lvls(p),['ok','ok','cur','lock','lock']);
  assert.match(p.text('psum'),/Fase 3 di 5: Modalità vocali CVT/);assert.match(p.text('plist'),/Curbing \(vocali UH, O, OO\)/);
  assert.equal(await hold(p,P.pressata,'cv_e',3500),false,'la voce pressata non è Edge senza spinta');
  assert.ok(await hold(p,P.falsetto,'cv_n',5000),'Neutral');assert.ok(await hold(p,P.curbing,'cv_c',5000),'Curbing');
  assert.equal(await hold(p,P.growl,'cv_o',3500),false,'Overdrive distorto non vale come modalità pulita');
  assert.ok(await hold(p,P.overdrive,'cv_o',5000),'Overdrive');assert.ok(await hold(p,P.belt,'cv_e',5000),'Edge');
  assert.deepEqual(lvls(p),['ok','ok','ok','cur','lock']);done(p)});
test('percorso CVT + Estill: fasi 4 e 5, Belting ed effetti; un file non conta; ricomincia con conferma',async()=>{
  const all={f1fig:1,clean5:1,ex70:1,f2fig:1,tw4:1,tw60:1,cv_n:1,cv_c:1,cv_o:1,cv_e:1,f4fig:1};
  const p=await open({storage:{'vl-path':JSON.stringify({v:2,lv:3,done:all})},fileMs:2200});assert.deepEqual(lvls(p),['ok','ok','ok','cur','lock']);
  p.mic(voice(P.pulita));p.click('mic');await p.wait(300);
  assert.equal(await hold(p,P.pressata,'bl60',3000),false,'la voce pressata non è belting');
  assert.ok(await hold(p,P.belt,'bl64',5000),'belting sul Mi3');assert.ok(p.w.VoiceLoud.path.done.bl60);assert.deepEqual(lvls(p),['ok','ok','ok','ok','cur']);
  assert.equal(p.$('fsel').value,'creak','fase 5: si parte da Creak');
  p.click('stop');fileIn(p,voice({...P.rasp,f0:349,amp:.4,secs:4,boost:[[3000,250,10]]}));await p.wait(2400);assert.equal(p.w.VoiceLoud.path.done.sc64,undefined,'una registrazione non conta per il percorso');
  p.mic(voice(P.pulita));p.click('mic');await p.wait(300);
  assert.equal(await hold(p,P.stretta_rumore,'gr5',6000),false,'distorsione stretta in gola non conta');
  assert.ok(await hold(p,P.rasp,'gr5',7000),'Distortion appoggiata 5 s');
  assert.ok(await hold(p,{...P.rasp,f0:349,boost:[[3000,250,10]]},'sc64',6000),'Distortion con squillo sul Fa3');
  const V=p.w.VoiceLoud;let now=D1;V.setClock(()=>now);for(const [i,k] of ['creak','distortion','growl'].entries()){now=dayN(i);await mark(p,5,k)}
  await p.wait(200);assert.deepEqual(lvls(p),['ok','ok','ok','ok','ok']);assert.match(p.text('psum'),/Percorso completato/);assert.match(p.text('phud'),/Percorso completato/);
  p.click('pclr');assert.match(p.text('pclr'),/Conferma/);assert.deepEqual(lvls(p),['ok','ok','ok','ok','ok'],'prima chiede conferma');
  p.click('pclr');assert.deepEqual(lvls(p),['cur','lock','lock','lock','lock']);assert.equal(JSON.parse(p.w.localStorage.getItem('vl-path')).lv,0);assert.equal(p.$('fsel').value,'onset');done(p)});
test('sessione tipo: 5 blocchi da 30 minuti, si registra nel giorno',async()=>{
  const p=await open();const V=p.w.VoiceLoud;V.CFG.wu=.002;p.mic(voice(P.pulita));p.click('sgo');await p.wait(400);
  assert.equal(p.$('wnow').hidden,false);assert.match(p.text('wph'),/Sessione tipo · passo 1 di 5: Riscaldamento/);assert.equal(p.$('wgo').disabled,true);assert.equal(p.$('sgo').disabled,true);
  assert.deepEqual([...p.d.querySelectorAll('#wsteps span')].map(e=>e.textContent),['Riscaldamento','Figura del giorno','Modalità o qualità','Applicazione','Defaticamento']);
  for(let i=0;i<60&&V.wu;i++)await p.wait(100);
  assert.match(p.text('wres'),/Sessione tipo completato \(5 passi su 5\)\. Ricorda di segnare la figura del giorno/);assert.equal(p.$('sgo').disabled,false);
  assert.equal(V.days[tkey()].ss,1);done(p)});

// --- riscaldamento, defaticamento e uso giornaliero ---
const tkey=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())};
test('riscaldamento: passi a tempo con la nota di partenza, voce ascoltata, completato e segnato nel giorno',async()=>{
  const p=await open();const V=p.w.VoiceLoud;V.CFG.wu=.03;p.mic(voice(P.pulita));p.click('wgo');await p.wait(200);
  assert.equal(p.text('st'),'Microfono attivo','il microfono parte da solo');assert.equal(p.$('wnow').hidden,false);assert.equal(p.$('wgo').disabled,true);
  assert.match(p.text('wph'),/^Riscaldamento · passo 1 di 6: Respirazione$/);assert.match(p.text('wtxt'),/Inspira dal naso/);assert.equal(p.d.querySelectorAll('#wsteps span').length,6);
  assert.match(p.text('whear'),/senza voce/);
  for(let i=0;i<40&&!/passo 2/.test(p.text('wph'));i++)await p.wait(100);
  assert.match(p.text('wph'),/passo 2 di 6: Labbra vibranti · parti da Mi2/);assert.ok(p.st.tones.some(f=>Math.abs(f-164.81)<.1),'suona il Mi2: '+p.st.tones);
  await p.wait(800);assert.match(p.text('whear'),/Ti sento ✓/);assert.ok(p.d.querySelector('#wsteps span.ok'),'passo fatto');
  for(let i=0;i<120&&!p.$('wnow').hidden;i++)await p.wait(100);
  assert.match(p.text('wres'),/^Riscaldamento completato \(6 passi su 6\)/);assert.equal(p.$('wgo').disabled,false);
  assert.equal(V.days[tkey()].wu,1);assert.match(p.text('uinfo'),/^Riscaldamento di oggi fatto ✓/);done(p)});
test('riscaldamento: troppo forte avvisa; saltando i passi è incompleto; Interrompi; defaticamento',async()=>{
  const p=await open();const V=p.w.VoiceLoud;p.mic(voice(P.pressata));p.click('wgo');await p.wait(200);p.click('wnext');await p.wait(2500);
  assert.match(p.text('whear'),/Troppo forte per questa fase/);
  for(let i=0;i<5;i++)p.click('wnext');await p.wait(100);
  assert.match(p.text('wres'),/Riscaldamento incompleto: hai fatto 0 passi su 6, ne servono almeno 3/);assert.equal(V.days[tkey()]?.wu,undefined);
  p.click('wgo');await p.wait(100);p.click('wstop');assert.equal(p.$('wnow').hidden,true);assert.equal(p.text('wres'),'Riscaldamento interrotto.');
  V.CFG.wu=.03;p.mic(silence());await p.wait(500);p.click('cgo');await p.wait(100);assert.match(p.text('wph'),/^Defaticamento · passo 1 di 4: Sirene discendenti · parti da Do3/);assert.match(p.text('whear'),/Non ti sento ancora/);
  assert.equal(p.text('wnext'),'Passo successivo');for(let i=0;i<80&&!p.$('wnow').hidden;i++)await p.wait(100);
  assert.match(p.text('wres'),/^Defaticamento completato \(4 passi su 4\)/);assert.equal(V.days[tkey()].cd,1);assert.match(p.text('uinfo'),/defaticamento fatto ✓/);done(p)});
test('uso giornaliero: barre dei minuti di oggi, limiti scelti e ricordati, avviso oltre il limite',async()=>{
  const k=tkey(),day={v:1500,x:300,h:0,n:{},dv:0,dt:0,es:0,en:0};
  const p=await open({storage:{'vl-days':JSON.stringify({[k]:day})}});await p.wait(200);
  assert.equal(p.text('uvt'),'25:00 di 45:00');assert.equal(p.text('uxt'),'5:00 di 15:00');assert.ok(Math.abs(parseFloat(p.$('uxb').style.width)-33.3)<1);
  assert.match(p.text('uinfo'),/hai usato la distorsione: chiudi col defaticamento/);
  setx(p,'ulimx','5');assert.equal(p.text('uxt'),'5:00 di 5:00');assert.ok(p.$('uxr').classList.contains('over'));assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-lim')),{v:45,x:5});
  p.mic(voice(P.pulita));p.click('mic');await p.wait(1500);assert.match(p.text('dwarn'),/Limite di distorsione di oggi raggiunto \(5 minuti\)/);
  setx(p,'ulimx','30');setx(p,'ulimv','20');await p.wait(1500);assert.match(p.text('dwarn'),/tempo che ti sei dato oggi \(20 minuti\)/);
  setx(p,'ulimv','90');await p.wait(500);assert.equal(p.$('dwarn').hidden,true);
  const q=await open({storage:{'vl-lim':p.w.localStorage.getItem('vl-lim')}});assert.equal(q.$('ulimv').value,'90');assert.equal(q.$('ulimx').value,'30');done(q);done(p)});
test('uso giornaliero: distorcere senza riscaldamento mostra un promemoria, dopo il riscaldamento no',async()=>{
  const p=await live(P.rasp);await p.wait(300);assert.equal(p.$('wuhint').hidden,false);assert.match(p.text('wuhint'),/senza riscaldamento/);
  p.mic(voice(P.pulita));await p.wait(1500);assert.equal(p.$('wuhint').hidden,true,'con voce pulita niente promemoria');
  const k=tkey(),q=await open({storage:{'vl-days':JSON.stringify({[k]:{v:10,x:0,h:0,n:{},dv:0,dt:0,es:0,en:0,wu:1}})}});q.mic(voice(P.rasp));q.click('mic');await q.wait(1800);
  assert.equal(q.$('wuhint').hidden,true,'riscaldamento già fatto');done(q);done(p)});

// --- decibel ---
const dbmet=(p,k)=>[...p.d.querySelectorAll('#dbmet div')].find(d=>d.querySelector('dt').textContent===k).querySelector('dd').textContent;
const rmsDb=x=>{let r=0;for(const v of x)r+=v*v;return 10*Math.log10(r/x.length)};
test('decibel: senza taratura mostra dBFS giusti in alto e nella sezione, picco, media, dinamica e azzeramento',async()=>{
  const sig=voice(P.pulita),exp=rmsDb(sig);const p=await live(P.pulita);await p.wait(600);
  const top=parseInt(p.text('dbv').replace('−','-'));assert.match(p.text('dbv'),/dBFS$/);assert.ok(Math.abs(top-exp)<=2,`dBFS ${top} invece di ${exp.toFixed(1)}`);
  assert.match(p.text('dbt'),/^-?\d+ dBFS · /);assert.match(p.text('dbh'),/non sono dB reali/);assert.match(p.text('dbinfo'),/Nessuna taratura/);
  assert.ok(Math.abs(parseInt(dbmet(p,'Media voce ultimi 10 s'))-exp)<=2,'media');assert.ok(parseInt(dbmet(p,'Dinamica ultimi 10 s'))<=3,'nota costante: dinamica piccola');
  p.mic(voice({...P.pulita,amp:.8}));await p.wait(1500);const forte=parseInt(dbmet(p,'Picco'));assert.ok(Math.abs(forte-(exp+12))<=2,'picco '+forte+' invece di '+(exp+12).toFixed(1));
  p.mic(voice({...P.pulita,amp:.1}));await p.wait(1500);
  assert.equal(parseInt(dbmet(p,'Picco')),forte,'il picco resta');assert.ok(parseInt(dbmet(p,'Dinamica ultimi 10 s'))>=12,'forte e piano: dinamica '+dbmet(p,'Dinamica ultimi 10 s'));
  assert.ok(Math.abs(parseInt(p.text('dbv'))-(exp-6))<=2,'adesso '+p.text('dbv'));
  p.click('dbreset');await p.wait(300);assert.ok(parseInt(dbmet(p,'Picco'))<=exp-3,'picco azzerato: '+dbmet(p,'Picco'));
  p.mic(silence());await p.wait(1200);assert.equal(p.text('dbt'),'—');assert.match(dbmet(p,'Adesso'),/^—/);done(p)});

test('decibel: taratura col fonometro dà dB(A), segue il volume, resta salvata e si cancella',async()=>{
  const p=await live(P.pulita);
  p.click('dbsave');assert.match(p.text('dbinfo'),/Prima premi "Misura 3 secondi"/);
  p.click('dbmeas');assert.match(p.text('dbinfo'),/Misuro per 3 secondi/);await p.wait(3400);assert.match(p.text('dbinfo'),/Ora scrivi i dB/);
  p.$('dbref').value='200';p.click('dbsave');assert.match(p.text('dbinfo'),/tra 30 e 130/);
  p.$('dbref').value='90';p.click('dbsave');assert.match(p.text('dbinfo'),/Taratura salvata \(fonometro 90 dB\(A\)\)/);
  await p.wait(400);assert.match(p.text('dbv'),/^(8[89]|9[012]) dB\(A\)$/);assert.match(p.text('dbt'),/dB\(A\) · forte$/);assert.match(p.text('dbh'),/fonometro 90/);
  assert.ok(Math.abs(p.w.VoiceLoud.dbcal.o-JSON.parse(p.w.localStorage.getItem('vl-dbcal')).o)<1e-9,'salvata');
  p.mic(voice({...P.pulita,amp:.1}));await p.wait(1200);assert.match(p.text('dbv'),/^(8[2-6]) dB\(A\)$/,'metà ampiezza = −6 dB: '+p.text('dbv'));
  const saved=p.w.localStorage.getItem('vl-dbcal');p.click('dbclr');await p.wait(300);assert.match(p.text('dbv'),/dBFS$/);assert.equal(p.w.localStorage.getItem('vl-dbcal'),null);done(p);
  const q=await open({storage:{'vl-dbcal':saved}});q.mic(voice(P.pulita));q.click('mic');await q.wait(1500);
  assert.match(q.text('dbv'),/^(8[89]|9[012]) dB\(A\)$/,'dopo la riapertura '+q.text('dbv'));assert.match(q.text('dbinfo'),/fonometro 90/);done(q)});

test('decibel: taratura senza microfono o senza voce dà un messaggio, e sui file restano dBFS',async()=>{
  const p=await open({storage:{'vl-dbcal':JSON.stringify({o:120,r:90})}});p.click('dbmeas');assert.match(p.text('dbinfo'),/Accendi prima il microfono/);
  p.mic(silence(3));p.click('mic');await p.wait(300);p.click('dbmeas');await p.wait(3400);assert.match(p.text('dbinfo'),/Non ho sentito abbastanza voce/);
  p.click('stop');fileIn(p,voice({...P.pulita,secs:3}));
  await p.wait(1200);assert.match(p.text('dbv'),/dBFS$/,'file in dBFS: '+p.text('dbv'));assert.match(p.text('dbintro'),/registrazione in dBFS/);done(p)});

// --- taratura sui sample CVT, VocalSet ed EMVD (tests/data/cvt-taratura.json) ---
test('taratura: Overdrive con fondamentale debole, nota giusta e nessun avviso di sforzo',async()=>{
  const p=await live(P.overdrive);await p.wait(600);
  assert.equal(p.text('nn'),'Sol2','prima l\'app leggeva un\'ottava sopra');assert.equal(top(p,'tcvt'),'Overdrive');
  assert.ok(p.w.VoiceLoud.S.press<.6,'sforzo '+p.w.VoiceLoud.S.press);await p.wait(4500);
  assert.equal(p.$('dwarn').hidden,true,'Overdrive sano: niente "stai spingendo"');done(p)});
test('taratura: Belting riconosciuto anche per un uomo sotto il Do3',async()=>{
  const p=await live({...P.belt,f0:196});await p.wait(600);assert.equal(qtop(p),'Belting');done(p)});
test('taratura: Growl se il suono è scuro, Distortion se è brillante',async()=>{
  const p=await live(P.growl);await p.wait(600);assert.equal(smet(p,'Effetto CVT').split(' ')[0],'Growl');
  p.mic(voice(P.rasp));await p.wait(1800);assert.equal(smet(p,'Effetto CVT').split(' ')[0],'Distortion');
  p.mic(voice({...P.rasp,sub:.3}));await p.wait(1800);assert.equal(smet(p,'Effetto CVT').split(' ')[0],'Distortion','scream brillante con subarmoniche: prima era Growl');done(p)});
test('taratura: la modalità CVT non salta tra Curbing e Overdrive a ogni cambio rapido (finestra di 1,5 s)',async()=>{
  const p=await live(P.overdrive);await p.wait(1500);const A=voice(P.curbing),B=voice(P.overdrive);let changes=0,prev=top(p,'tcvt');
  for(let i=0;i<20;i++){p.mic(i%2?B:A);for(let j=0;j<2;j++){await p.wait(100);const c=top(p,'tcvt');if(c!==prev){changes++;prev=c}}}
  assert.ok(changes<=1,'modalità cambiata '+changes+' volte in 4 secondi');
  p.mic(A);await p.wait(3500);assert.equal(top(p,'tcvt'),'Curbing','dopo un suono stabile la nuova modalità arriva');done(p)});

// ---------- scomposizione in armoniche e formanti ----------
const gz=(y,f,fs)=>{let r=0,i=0;for(let n=0;n<y.length;n++){r+=y[n]*Math.cos(2*Math.PI*f*n/fs);i+=y[n]*Math.sin(2*Math.PI*f*n/fs)}return 2*Math.hypot(r,i)/y.length};
const en=y=>{let s=0;for(const v of y)s+=v*v;return s};
async function scomponi(p,x){fileIn(p,x);await p.wait(300);p.click('pbdx');for(let i=0;i<100&&!p.w.VoiceLoud.dx.model;i++)await p.wait(100);return p.w.VoiceLoud.dx.model}
test('scomposizione: H1 ritagliata dalla registrazione ha l\'ampiezza vera, senza la seconda armonica',async()=>{
  const p=await open();const V=p.w.VoiceLoud,x=voice({...P.pulita,secs:2}),m=await V.dx.analyze(x,48000);
  assert.ok(Math.abs(m.fmed/130-1)<.005,'nota '+m.fmed);assert.equal(m.fs0,48000,'si ascolta a piena qualità');assert.ok(m.Kmax>=35,'armoniche fino a 5 kHz: '+m.Kmax);
  for(const k of[1,2,3,6]){const h=V.dx.render(m,['h'+k]),a=gz(h,k*130,48000),o=gz(x,k*130,48000);
    assert.ok(Math.abs(a/o-1)<.03,`H${k}: ampiezza ${a} invece di ${o}`);
    for(const j of[k-1,k+1])if(j>0)assert.ok(gz(h,j*130,48000)<a/300,`H${k} contiene l'armonica ${j}`)}
  done(p)});
test('scomposizione: armoniche + resto ridanno l\'originale, le armoniche seguono il vibrato e il resto è piccolo su voce pulita, grande su voce distorta',async()=>{
  const p=await open();const V=p.w.VoiceLoud,ALL=Array.from({length:40},(_,i)=>i+1);
  const resto=async prof=>{const x=voice({...prof,secs:2}),m=await V.dx.analyze(x,48000),s=V.dx.render(m,ALL.map(k=>'h'+k)),r=V.dx.render(m,['r']);
    let e=0;for(let i=0;i<x.length;i++)e=Math.max(e,Math.abs(s[i]+r[i]-x[i]));assert.ok(e<1e-5,'armoniche + resto = originale esatto: scarto '+e);return 10*Math.log10(en(r)/en(x))};
  const pul=await resto(P.pulita),vib=await resto(P.vibrato),dis=await resto(P.distorta);
  assert.ok(pul<-25,'voce pulita: resto '+pul.toFixed(1)+' dB');assert.ok(vib<-20,'vibrato di 60 cents seguito: resto '+vib.toFixed(1)+' dB');
  assert.ok(dis>-15,'voce distorta (rumore): resto '+dis.toFixed(1)+' dB');done(p)});
test('scomposizione: formanti della vocale a e F1 da solo concentra le armoniche vicine a 700 Hz',async()=>{
  const p=await open();const V=p.w.VoiceLoud,m=await V.dx.analyze(voice({...P.pulita,secs:2}),48000);
  assert.ok(Math.abs(m.fmeds[0]/700-1)<.15,'F1 '+m.fmeds[0]);assert.ok(Math.abs(m.fmeds[1]/1200-1)<.15,'F2 '+m.fmeds[1]);
  const f1=V.dx.render(m,['f1']),near=Math.max(gz(f1,650,48000),gz(f1,780,48000));
  assert.ok(near>8*gz(f1,130,48000),'F1 toglie la fondamentale');assert.ok(near>8*gz(f1,2600,48000),'F1 toglie gli acuti');
  const f2=V.dx.render(m,['f2']);assert.ok(gz(f2,1170,48000)>4*gz(f2,650,48000),'F2 sta sopra F1');done(p)});
test('scomposizione: dal riascolto apre la tab Armoniche, scegli e ascolta armoniche, formanti, originale e resto',async()=>{
  const p=await open({fileMs:2000});const m=await scomponi(p,voice({f0:130,tilt:-8,amp:.4,noise:.5,sub:.06,secs:2})),V=p.w.VoiceLoud;
  assert.ok(m,'analisi finita');assert.equal(p.$('dx').hidden,false);assert.equal(p.$('main').dataset.tab,'armo','passa alla tab Armoniche');assert.match(p.text('dxinfo'),/0:00–0:02/);
  assert.match(p.text('dxnow'),/Nota media Do2 \(130 Hz\), armoniche fino a .* formanti F1 \d+/);assert.match(p.text('dxnow'),/il resto \(aria, rumore della distorsione\) il \d+%/);
  const chips=()=>[...p.d.querySelectorAll('#dxch .dxc[data-id]')].map(b=>b.dataset.id);
  assert.deepEqual(chips().filter(i=>i[0]==='h'),Array.from({length:12},(_,i)=>'h'+(i+1)),'prime 12 armoniche');assert.ok(chips().includes('f1')&&chips().includes('f2'));assert.ok(chips().includes('o')&&chips().includes('r'));
  assert.match(p.d.querySelector('[data-id="h2"]').textContent,/^H2 260 Hz · −?\d+ dB$/);assert.match(p.d.querySelector('[data-id="h1"]').textContent,/· 0 dB$/,'la più forte vale 0 dB');
  assert.deepEqual([...V.dx.sel],['h1'],'H1 vera scelta all\'inizio, non la nota guida sintetica');assert.equal(p.d.querySelector('[data-id="h1"]').getAttribute('aria-pressed'),'true');
  assert.match(p.text('dxch'),/Suono guida sintetico \(non è la tua voce\)/);
  p.click('dxplay');assert.equal(V.dx.playing,true);assert.equal(p.text('dxplay'),'Ferma');assert.match(p.text('dxnow'),/Stai ascoltando: H1 \(130 Hz\) \(alzata allo stesso volume/);
  let pl=V.dx.played;assert.equal(p.st.buffers.at(-1).rate,48000,'stessa qualità della registrazione');assert.equal(p.st.buffers.at(-1).data.length,pl.y.length);
  assert.ok(Math.abs(Math.max(...pl.y.map(Math.abs))-.9)<.01,'stesso volume: picco 0,9');assert.ok(gz(pl.y,130,48000)>100*gz(pl.y,260,48000));
  p.click('dxplay');assert.equal(V.dx.playing,false);assert.equal(p.text('dxplay'),'Ascolta la selezione');
  p.d.querySelector('[data-id="h3"]').click();p.d.querySelector('[data-id="f1"]').click();assert.deepEqual([...V.dx.sel].sort(),['f1','h1','h3']);
  p.$('dxnorm').checked=false;p.click('dxplay');pl=V.dx.played;assert.deepEqual([...pl.ids],['h1','h3','f1']);assert.equal(pl.gain,1,'volume vero');
  assert.match(p.text('dxnow'),/H1 \(130 Hz\) \+ H3 \(390 Hz\) \+ F1 \(\d+ Hz\)\.$/);
  p.d.querySelector('[data-id="h3"]').click();assert.deepEqual([...V.dx.played.ids],['h1','f1'],'mentre suona, cambiare scelta riparte con la nuova');
  p.click('dxnone');assert.equal(V.dx.sel.size,0);assert.equal(V.dx.playing,false);p.click('dxplay');assert.match(p.text('dxnow'),/Scegli almeno/);
  p.d.querySelector('[data-id="r"]').click();p.click('dxplay');const r=V.dx.played.y;assert.ok(gz(r,130,48000)<.05*gz(m.x0,130,48000),'il resto non contiene la nota');
  p.click('dxnone');p.d.querySelector('[data-id="o"]').click();p.click('dxplay');assert.ok(V.dx.played.y.every((v,i)=>Math.abs(v-m.x0[i])<1e-5),'originale identico, campione per campione');
  p.click('dxnone');p.d.querySelector('[data-id="h1"]').click();p.$('dxinv').checked=true;p.$('dxinv').dispatchEvent(new p.w.Event('change'));p.$('dxnorm').checked=false;p.click('dxplay');
  assert.match(p.text('dxnow'),/l'originale senza H1/);const h1=V.dx.render(m,['h1']);assert.ok(V.dx.played.y.every((v,i)=>Math.abs(v+h1[i]-m.x0[i])<1e-5),'togli: originale meno H1');
  assert.ok(gz(V.dx.played.y,130,48000)<.02*gz(m.x0,130,48000)&&gz(V.dx.played.y,260,48000)>.9*gz(m.x0,260,48000),'senza la fondamentale ma con H2');p.$('dxinv').checked=false;
  p.$('dxloop').checked=true;p.$('dxloop').dispatchEvent(new p.w.Event('change'));p.click('dxplay');p.click('dxplay');assert.equal(V.dx.playing,true);
  p.click('dxclose');assert.equal(p.$('dx').hidden,true);assert.equal(V.dx.playing,false);assert.equal(V.dx.model,null);done(p)});
test('scomposizione: tocco sul grafico per scegliere armoniche o formanti, e mostra tutte',async()=>{
  const p=await open({fileMs:2000});const m=await scomponi(p,voice({...P.pulita,secs:2})),V=p.w.VoiceLoud;
  const tap=f=>p.$('cdx').dispatchEvent(new p.w.MouseEvent('click',{clientX:200,clientY:V.dx.yOf(f,200),bubbles:true}));
  p.click('dxnone');tap(390);assert.deepEqual([...V.dx.sel],['h3'],'tocco sulla terza armonica');tap(395);assert.equal(V.dx.sel.size,0,'secondo tocco la toglie');
  tap(130*20);assert.deepEqual([...V.dx.sel],['h20']);assert.ok(p.d.querySelector('[data-id="h20"].on'),'compare anche se oltre le prime 12');
  p.d.querySelector('#dxm [data-m="f"]').click();assert.equal(V.dx.mode,'f');tap(m.fmeds[1]);assert.ok(V.dx.sel.has('f2'),'tocco sul secondo formante');
  assert.equal(p.d.querySelectorAll('#dxch [data-id^="h"]').length,m.Kmax,'tutte le armoniche');assert.match(p.text('dxall'),/solo le prime 12/);
  p.click('dxall');assert.equal(p.d.querySelectorAll('#dxch [data-id^="h"]').length,12);assert.match(p.text('dxall'),/^Mostra tutte \(\d+\)$/);done(p)});
test('scomposizione: il riascolto si mette in pausa e un riascolto nuovo ferma l\'ascolto delle armoniche',async()=>{
  const p=await open({fileMs:3000});fileIn(p,voice({...P.pulita,secs:3}));await p.wait(500);const V=p.w.VoiceLoud;assert.equal(V.player.playing,true);
  p.click('pbdx');for(let i=0;i<100&&!V.dx.model;i++)await p.wait(100);assert.equal(V.player.playing,false,'riascolto in pausa');assert.match(p.text('dxinfo'),/^File audio, 0:0\d–0:03$/,'dal punto di ascolto alla fine');
  p.click('dxplay');assert.equal(V.dx.playing,true);p.click('pbplay');await p.wait(200);assert.equal(V.dx.playing,false,'il riascolto ferma l\'ascolto delle armoniche');done(p)});
test('scomposizione: in un tratto senza voce lo dice e lascia solo l\'originale',async()=>{
  const p=await open({fileMs:1000});const m=await scomponi(p,silence(1.5));
  assert.equal(m.Kmax,0);assert.match(p.text('dxnow'),/non trovo una nota cantata/);assert.deepEqual([...p.d.querySelectorAll('#dxch [data-id]')].map(b=>b.dataset.id),['o']);done(p)});
// ---------- tab, barra in basso e pannello Storico ----------
test('tab: ogni sezione sta in una tab, la tab scelta si ricorda e Armoniche ha la scomposizione',async()=>{
  const p=await open();const m=p.$('main');
  assert.equal(m.dataset.tab,'live','si parte da Dal vivo');
  const secs=[...p.d.querySelectorAll('main>section')];assert.ok(secs.every(s=>s.dataset.tab),'ogni sezione ha la sua tab');
  const by=t=>secs.filter(s=>s.dataset.tab.split(' ').includes(t)).map(s=>s.querySelector('h2').textContent||s.id);
  assert.deepEqual(by('live'),['Intonazione nel tempo','Spettrogramma','Armoniche e formanti','Vocale e forma della bocca','Misure']);
  assert.deepEqual(by('qualita'),['Tipo di voce','Distorsione sicura','Decibel','Twang e squillo']);
  assert.deepEqual(by('corpo'),['Cosa sta facendo il tratto vocale','Test del palato molle']);
  assert.deepEqual(by('conf'),['Confronto con un riferimento']);
  assert.deepEqual(by('lezione'),['les']);
  assert.deepEqual(by('allena'),['I tuoi compiti','Riscaldamento e uso della voce oggi','Percorso CVT + Estill','Esercizi guidati']);
  assert.deepEqual(by('armo'),['Ascolta armoniche e formanti']);assert.equal(p.$('tab-armo').hidden,false,'Armoniche visibile perché ha la sua sezione');
  p.click('tab-allena');assert.equal(m.dataset.tab,'allena');assert.equal(p.$('tab-allena').getAttribute('aria-selected'),'true');assert.equal(p.$('tab-live').getAttribute('aria-selected'),'false');
  assert.equal(p.w.localStorage.getItem('vl-tab'),'allena');
  const dx=()=>p.$('tabs').dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));p.click('tab-corpo');dx();assert.equal(m.dataset.tab,'armo','freccia a destra: da Anatomia ad Armoniche');
  dx();assert.equal(m.dataset.tab,'live','freccia a destra: dall\'ultima vista torna alla prima');
  done(p);
  const q=await open({storage:{'vl-tab':'corpo'}});assert.equal(q.$('main').dataset.tab,'corpo','riapre l\'ultima tab');done(q);
  const r=await open({storage:{'vl-tab':'armo'}});assert.equal(r.$('main').dataset.tab,'armo','riapre anche Armoniche');done(r);
  const z=await open({storage:{'vl-tab':'nessuna'}});assert.equal(z.$('main').dataset.tab,'live','una tab inesistente salvata non lascia la pagina vuota');done(z)});

const vis=p=>[...p.d.querySelectorAll('#tabs [data-t]')].filter(b=>!b.hidden).map(b=>b.dataset.t),dove=p=>p.w.VoiceLoud.scr;
test('due porte: si parte dalla schermata iniziale; Mi alleno elenca le attività e ognuna apre la sua, senza tab doppie',async()=>{
  const p=await open({storage:{'vl-voce':JSON.stringify(prof('m',41,65))}}),m=p.$('main'),apri=k=>p.d.querySelector(`#m-al [data-act=${k}]`).click();
  assert.equal(dove(p),'home');assert.match(p.text('ar-studio'),/Mi alleno.*Canto io/);assert.match(p.text('ar-lezioni'),/Insegno.*Canta un allievo/);assert.equal(p.$('hcomp').hidden,true);
  p.click('ar-studio');assert.equal(dove(p),'menu');assert.equal(p.text('mtit'),'Mi alleno');assert.equal(p.$('m-al').hidden,false);assert.equal(p.$('m-in').hidden,true);assert.match(p.text('mvt'),/^Baritono, da \S+ a \S+$/);
  for(const [k,tab,tit,v] of [['canta','live','Canta',['live','qualita','corpo','armo']],['allena','allena','Esercizi',[]],['conf','conf','Confronto',[]],['test','test','Voice test',[]]]){
    apri(k);assert.equal(dove(p),'act',k);assert.equal(m.dataset.tab,tab);assert.equal(p.text('atit'),tit);assert.equal(p.text('asub'),'Canto io');assert.deepEqual(vis(p),v,k);assert.equal(p.$('tabs').hidden,!v.length);p.click('back');assert.equal(dove(p),'menu');await p.wait(20)}
  apri('canta');p.click('tab-corpo');p.click('back');await p.wait(20);apri('canta');assert.equal(m.dataset.tab,'corpo','Canta ricorda la vista scelta');p.click('back');await p.wait(20);
  apri('prog');assert.equal(p.$('histp').hidden,false);assert.equal(p.text('atit'),'I miei progressi');p.click('hclose');assert.equal(p.$('histp').hidden,true);assert.equal(dove(p),'menu','chiudendo i progressi si torna all\'elenco');await p.wait(20);
  p.d.querySelector('#menu [data-up]').click();assert.equal(dove(p),'home');await p.wait(20);p.click('hbk');assert.equal(p.$('histp').hidden,false,'copia dei dati dalla schermata iniziale');done(p)});

test('due porte: Insegno va da elenco a scheda a lezione, con gli altri strumenti solo a richiesta',async()=>{
  const p=await open({storage:{'vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1,vt:prof('f',57,76)},{id:2,n:'Luca <b>',c:1}],les:[{id:5,al:1,recs:[],marks:[],hw:{g:'Più squillo',x:[{k:'scala5',st:60,spd:'lento'}],m:null}}]})}}),q=s=>p.d.querySelector(s);
  p.click('ar-lezioni');assert.equal(dove(p),'menu');assert.equal(p.text('mtit'),'Insegno');assert.equal(p.$('m-al').hidden,true);assert.equal(p.d.querySelectorAll('#lstud [data-al]').length,2);assert.match(q('[data-al="1"]').textContent,/Anna.*Ultima lezione/);assert.match(q('[data-al="2"]').textContent,/Luca <b>.*Ancora nessuna/);
  q('[data-al="2"]').click();assert.equal(p.text('mtit'),'Luca <b>');assert.equal(p.$('shw').hidden,true);p.d.querySelector('#menu [data-up]').click();await p.wait(20);
  q('[data-al="1"]').click();assert.equal(dove(p),'stu');assert.equal(p.text('mtit'),'Anna');assert.match(p.text('svtx'),/^\S+, da La2 a /);assert.equal(p.text('shwx'),'Più squillo · 1 esercizio');
  p.click('shw');assert.equal(dove(p),'act');assert.equal(p.$('hwg').value,'Più squillo');assert.equal(p.$('hwbox').open,true);assert.equal(p.$('tabs').hidden,true,'una lezione passata non ha strumenti');p.click('back');assert.equal(dove(p),'stu');await p.wait(20);
  p.click('svt');assert.equal(p.$('main').dataset.tab,'test');assert.equal(p.text('asub'),'Canta Anna');p.click('back');await p.wait(20);
  p.mic(voice({...P.pulita,f0:220}));p.click('lgo');await p.wait(300);assert.equal(p.text('atit'),'Lezione con Anna');assert.equal(p.$('back').hidden,true);assert.deepEqual(vis(p),[]);assert.equal(p.$('lend').hidden,false);assert.equal(p.$('hwbox').open,false,'durante la lezione i compiti restano chiusi');
  p.click('ltools');assert.equal(p.$('ltools').getAttribute('aria-expanded'),'true');assert.deepEqual(vis(p),['lezione','live','qualita','corpo','armo','allena','conf','test','resp','piano','mappa','acuti']);p.click('tab-qualita');p.click('ltools');assert.equal(p.$('main').dataset.tab,'lezione','chiudendo gli strumenti si torna alla lezione');assert.deepEqual(vis(p),[]);
  p.click('lend');await p.wait(80);assert.equal(p.$('back').hidden,false);assert.equal(p.$('tabs').hidden,true);assert.equal(p.$('hwbox').open,true);p.click('back');assert.equal(dove(p),'stu');assert.equal(p.d.querySelectorAll('#lpast [data-l]').length,2,'la lezione appena finita è nella scheda');done(p)});

test('due porte: uscendo da un\'attività il microfono si ferma e la registrazione si salva; il tasto Indietro segue le schermate',async()=>{
  const p=await open(),H=p.w.history,ind=async()=>{H.back();await p.wait(60)};p.mic(voice({...P.pulita,f0:220}));p.click('ar-studio');p.d.querySelector('[data-act=canta]').click();
  p.click('rec');await p.wait(400);p.click('back');assert.equal(p.$('stop').hidden,true);await p.wait(150);assert.equal(p.d.querySelectorAll('#recs .rrow').length,1,'registrazione salvata');assert.equal(p.text('nn'),'–','niente nota vecchia nella prossima attività');
  p.d.querySelector('[data-act=allena]').click();p.click('mic');await p.wait(200);await ind();assert.equal(dove(p),'menu');assert.equal(p.$('stop').hidden,true);await ind();assert.equal(dove(p),'home');
  p.click('ar-lezioni');await allievo(p);assert.equal(dove(p),'stu','dopo averlo aggiunto si apre la sua scheda');p.click('lgo');await p.wait(300);await ind();
  assert.equal(dove(p),'act');assert.ok(p.w.VoiceLoud.lez.les,'Indietro non chiude la lezione');assert.match(p.text('lmsg'),/Termina la lezione/);p.click('lend');await p.wait(80);await ind();assert.equal(dove(p),'stu');done(p)});

test('due porte: ogni porta ricorda la sua vista e una porta non permessa non si apre',async()=>{
  const p=await open(),m=p.$('main');assert.equal(m.dataset.area,'studio');
  p.click('tab-corpo');p.click('hbtn');p.click('ar-lezioni');assert.equal(p.$('histp').hidden,true,'cambiare porta chiude lo Storico');assert.equal(m.dataset.area,'lezioni');assert.equal(p.d.documentElement.dataset.area,'lezioni');assert.equal(m.dataset.tab,'lezione');
  p.click('ar-studio');assert.equal(m.dataset.tab,'corpo','Mi alleno ricorda Anatomia');assert.equal(p.w.localStorage.getItem('vl-area'),'studio');
  p.w.VoiceLoud.areaOk=a=>a!=='lezioni';p.click('ar-lezioni');assert.equal(m.dataset.area,'studio');assert.equal(dove(p),'menu');await p.wait(20);done(p);
  const z=await open({storage:{'vl-tab':'lezione'}});assert.equal(z.$('main').dataset.area,'lezioni');assert.equal(dove(z),'home');done(z)});

test('due porte: in Insegno nulla finisce nei dati del proprietario, anche prima di iniziare la lezione',async()=>{
  const vec=Array(9).fill(0),p=await open({storage:{'vl-allievi':AL0(),'vl-train':JSON.stringify({petto:vec,twang:vec})}}),V=p.w.VoiceLoud;
  p.mic(voice({...P.pulita,f0:220}));p.click('mic');await p.wait(300);p.click('ar-lezioni');assert.equal(p.$('stop').hidden,true,'cambiando area il microfono si ferma');
  const v0=Object.values(V.days).reduce((a,d)=>a+d.v,0);assert.match(p.text('tmode'),/regole generiche/,'la taratura del proprietario non vale');
  p.click('mic');await p.wait(1500);p.click('stop');V.hFlush();assert.equal(Object.values(V.days).reduce((a,d)=>a+d.v,0),v0,'storico fermo');
  p.click('tab-live');p.click('rec');await p.wait(50);assert.match(p.text('lmsg'),/Inizia lezione/);assert.equal(p.$('main').dataset.tab,'lezione');assert.equal(V.trk,null,'senza lezione non si registra');
  p.click('ggo');assert.match(p.text('msg'),/Mi alleno/);assert.equal(V.guide,null);assert.match(p.text('recs'),/nelle sue lezioni/);
  p.click('lgo');await p.wait(300);p.click('ar-studio');assert.equal(p.$('main').dataset.area,'lezioni','durante una lezione non si cambia area');assert.match(p.text('msg'),/Anna\. Termina la lezione/);
  p.click('lend');await p.wait(80);p.click('ar-studio');assert.equal(p.$('main').dataset.area,'studio');await p.wait(20);done(p)});

test('barra in basso: microfono, registra, riascolta e storico stanno fuori dalle tab, quindi ci sono in ogni tab',async()=>{
  const p=await open();
  for(const id of ['mic','stop','rec','replay','hbtn','pb'])assert.ok(p.$('dock').contains(p.$(id)),id+' nella barra in basso');
  assert.ok(!p.$('main').contains(p.$('dock'))&&!p.$('main').contains(p.$('histp')),'barra e storico non dipendono dalla tab');
  assert.ok(p.$('histp').contains(p.$('recs'))&&p.$('histp').contains(p.$('prog'))&&p.$('histp').contains(p.$('file')),'registrazioni, progressi e file nello Storico');
  assert.equal(p.$('histp').hidden,true);
  p.click('hbtn');assert.equal(p.$('histp').hidden,false);assert.equal(p.$('hbtn').getAttribute('aria-expanded'),'true');
  p.click('tab-qualita');assert.equal(p.$('histp').hidden,true,'scegliere una tab chiude lo Storico');
  p.click('hbtn');p.click('hclose');assert.equal(p.$('histp').hidden,true);
  p.click('hbtn');p.d.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Escape'}));assert.equal(p.$('histp').hidden,true,'Esc chiude');
  done(p)});

test('barra in basso: Riascolta compare dopo una registrazione e fa ripartire l\'ultima, da qualsiasi tab',async()=>{
  const p=await open({fileMs:3000});p.mic(voice({...P.pulita220,secs:4}));
  assert.equal(p.$('replay').hidden,true,'niente da riascoltare');
  p.click('tab-allena');p.click('rec');await p.wait(1500);p.click('rec');await p.wait(150);
  assert.match(p.text('msg'),/Riascolta in basso/);assert.equal(p.$('replay').hidden,false,'Riascolta visibile dopo aver registrato');
  p.nextFile(voice({...P.pulita220,secs:3}));p.click('replay');await p.wait(800);
  assert.equal(p.text('st'),'Analisi registrazione');assert.equal(p.$('pb').hidden,false,'pannello del riascolto nella barra');
  assert.match(p.text('pbt'),/^Registrazione del /);assert.equal(p.$('main').dataset.tab,'allena','resta nella tab in cui eri');
  p.click('stop');
  p.click('hbtn');p.d.querySelector('#recs [data-a]').click();await p.wait(400);
  assert.equal(p.$('histp').hidden,true,'Riascolta dallo Storico chiude il pannello per mostrare l\'analisi');assert.equal(p.text('st'),'Analisi registrazione');
  done(p)});

test('vista anatomica: riceve i valori solo quando la sua tab è aperta',async()=>{
  const p=await open();const calls=[];const f=p.$('anat');
  f.contentWindow.VoceVista={set:x=>calls.push(x),rest:()=>calls.push('rest')};
  p.mic(voice(P.pulita));p.click('mic');await p.wait(1200);assert.equal(calls.length,0,'tab Dal vivo: nessun lavoro per la vista nascosta');
  p.click('tab-corpo');await p.wait(800);assert.ok(calls.some(c=>typeof c==='object'),'tab Anatomia: la vista segue la voce');done(p)});

// spettro di una vocale "u" cantata vera (Curbing, Fa3): ampiezza e fase delle prime 10 armoniche misurate su un sample aperto (Hinrichs et al., Zenodo 14276415).
// H2 e H4 sono più forti di H1: prima della correzione la scomposizione trovava la nota un'ottava sopra.
const UU=[[0.00933,0.514],[0.03115,-2.101],[0.01211,1.089],[0.01458,-2.719],[0.00146,1.109],[0.00065,-1.087],[0.00047,-1.967],[0.00063,2.796],[0.00086,-0.263],[0.00053,3.129]];
const uu=(f0,vib=0,secs=1.5,sr=48000)=>{const N=sr*secs,x=new Float32Array(N);let ph=0;for(let i=0;i<N;i++){ph+=2*Math.PI*f0*2**(vib*Math.sin(2*Math.PI*5.5*i/sr)/1200)/sr;let v=0;UU.forEach(([a,q],k)=>v+=a*Math.cos((k+1)*ph+q));x[i]=v*8}return x};
test('scomposizione: con H2 più forte di H1 (vocale u vera) la nota resta all\'ottava giusta',async()=>{
  const p=await open();const V=p.w.VoiceLoud;
  for(const [f0,vib] of [[186.7,0],[186.7,50],[110,0],[110,50]]){const m=await V.dx.analyze(uu(f0,vib),48000);assert.ok(Math.abs(m.fmed/f0-1)<.01,`${f0} Hz vibrato ${vib}: trovato ${m.fmed.toFixed(1)}`);
    const h1=V.dx.synth(m,[1]);assert.ok(Math.abs(gz(h1,f0,m.fs)/gz(m.x,f0,m.fs)-1)<.1||vib,'H1 è la vera fondamentale')}
  done(p)});
test('scomposizione: la tua nota segue la fondamentale con un timbro udibile dal telefono',async()=>{
  const p=await open();const V=p.w.VoiceLoud,m=await V.dx.analyze(voice({...P.pulita,f0:98,secs:2}),48000),n=V.dx.tone(m),all=V.dx.synth(m,Array.from({length:40},(_,i)=>i+1));
  const a=[1,2,3,4].map(k=>gz(n,98*k,m.fs));assert.ok(Math.abs(a[1]/a[0]-.5)<.03&&Math.abs(a[3]/a[0]-.25)<.03,'armoniche 1/k sulla nota: '+a.map(v=>v.toFixed(4)));
  assert.ok(gz(n,49,m.fs)<a[0]/100&&gz(n,147/2*3,m.fs)<a[0]/100,'nessuna energia fuori dalle armoniche della nota');
  assert.ok(Math.abs(Math.sqrt(en(n)/en(all))-1)<.1,'stesso volume delle armoniche vere');
  const v=await V.dx.analyze(voice({...P.vibrato,secs:2}),48000),w=await V.dx.analyze(V.dx.tone(v),v.fs);let worst=0,cnt=0;
  for(let j=10;j<v.J-10;j++)if(v.vo[j]&&w.vo[j]){cnt++;worst=Math.max(worst,Math.abs(1200*Math.log2(w.f0[j]/v.f0[j])))}
  assert.ok(cnt>v.J*.8&&worst<20,`segue il vibrato di 60 cents istante per istante: scarto massimo ${worst.toFixed(1)} cents su ${cnt} istanti`);
  done(p)});
test('scomposizione: l\'istante mostrato all\'inizio non è al bordo del tratto, dove lo spettro è falsato',async()=>{
  const p=await open({fileMs:800});const x=voice({...P.pulita220,secs:2}).slice(15473,15473+38400),m=await scomponi(p,x),j=p.w.VoiceLoud.dx.snap;assert.ok(j>=2&&j<m.J-2&&m.vo[j-2]&&m.vo[j+2],'istante '+j+' di '+m.J);
  await p.wait(200);assert.match(p.text('dxst'),/brillantezza −2[01] dB/);done(p)});
test('scomposizione: spettro in un istante, con brillantezza, e tocco su una barra per scegliere l\'armonica',async()=>{
  const p=await open({fileMs:2000});const m=await scomponi(p,voice({...P.twang,secs:2})),V=p.w.VoiceLoud;
  assert.ok(V.dx.snap>=0&&m.vo[V.dx.snap],'istante iniziale in una parte cantata');
  await p.wait(200);assert.match(p.text('dxst'),/^Spettro a 0:0\d \(Sol2, 196 Hz\) · brillantezza −?\d+ dB \(2–4 kHz rispetto a 0–1 kHz\)$/);
  const tw=parseInt(p.text('dxst').match(/brillantezza (−?\d+)/)[1].replace('−','-'));
  const q=await open({fileMs:2000});await scomponi(q,voice({...P.pulita220,secs:2}));await q.wait(200);const pu=parseInt(q.text('dxst').match(/brillantezza (−?\d+)/)[1].replace('−','-'));
  assert.ok(tw>pu+8,`twang più brillante della voce pulita: ${tw} contro ${pu} dB`);done(q);
  p.click('dxnone');const tap=f=>p.$('cdxs').dispatchEvent(new p.w.MouseEvent('click',{clientX:V.dx.xOf(f,360),bubbles:true}));
  tap(196*3);assert.deepEqual([...V.dx.sel],['h3'],'tocco sulla barra di H3');tap(196);assert.deepEqual([...V.dx.sel].sort(),['h1','h3']);
  p.$('cdx').dispatchEvent(new p.w.MouseEvent('click',{clientX:60,clientY:V.dx.yOf(196*5,200),bubbles:true}));assert.ok(V.dx.snap<20,'il tocco sul grafico sposta l\'istante: '+V.dx.snap);
  done(p)});

// ---------- voce di riferimento ----------
test('voce di riferimento: 20 s di voce normale salvati, poi falsetto e soffiato confrontati con la propria voce',async()=>{
  const p=await open();p.click('rgo');assert.match(p.text('rinfo'),/Accendi prima il microfono/);
  p.mic(voice({...P.pulita,secs:4}));p.click('mic');await p.wait(300);const V=p.w.VoiceLoud;V.REFC.ms=2500;
  p.click('rgo');assert.match(p.text('rinfo'),/Canta normale… ancora 3 s/);await p.wait(2900);
  assert.ok(V.vref,'riferimento salvato');assert.ok(Math.abs(V.vref.m-48)<1,'nota del riferimento '+V.vref.m);assert.ok(V.vref.n>=V.REFC.min);
  assert.match(p.text('rinfo'),/Voce di riferimento salvata .*nota media Do2/);assert.equal(p.$('rclr').hidden,false);
  assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-ref')).m,V.vref.m);
  // stessa voce del riferimento: né falsetto né soffiato
  await p.wait(300);let R=V.rules();assert.ok(R.falsetto<.2,'voce normale non è falsetto: '+R.falsetto.toFixed(2));assert.ok(R.soff<.3,'voce normale non è soffiata: '+R.soff.toFixed(2));
  // un'ottava sopra, più sottile e meno chiara del riferimento: falsetto
  p.mic(voice({...P.falsetto,secs:3}));await p.wait(1500);R=V.rules();assert.ok(R.falsetto>.5,'falsetto rispetto alla propria voce: '+R.falsetto.toFixed(2));
  p.click('rclr');assert.equal(V.vref,null);assert.equal(p.w.localStorage.getItem('vl-ref'),null);assert.match(p.text('rinfo'),/Canta 20 secondi/);done(p)});
test('voce di riferimento: senza abbastanza voce pulita non salva nulla',async()=>{
  const p=await open();p.mic(silence(4));p.click('mic');await p.wait(300);const V=p.w.VoiceLoud;V.REFC.ms=1500;
  p.click('rgo');await p.wait(1900);assert.equal(V.vref,null);assert.match(p.text('rinfo'),/Non ho sentito abbastanza voce pulita/);done(p)});
test('voce di riferimento: il riferimento salvato viene ricaricato e cambia il modello del falsetto',async()=>{
  const ref={h:4.9,sf:-22,ck:.52,clar:1,m:48,n:300,d:'20/12/2026'};
  const p=await open({storage:{'vl-ref':JSON.stringify(ref)}});const V=p.w.VoiceLoud;assert.equal(JSON.stringify(V.vref),JSON.stringify(ref));assert.match(p.text('rinfo'),/salvata \(20\/12\/2026\)/);
  Object.assign(V.S,{h1h2:12,sf:-30,cent:400,clar:.9,m:60,dist:0,voiced:true,db:-20});const R=V.rules();
  const d=[12-4.9,-30+22,.4-.52,.9-1,60-48],F=V.REFM.falsetto,z=F[0]+F.slice(1).reduce((a,w,i)=>a+w*d[i],0);
  assert.ok(Math.abs(R.falsetto-1/(1+Math.exp(-z)))<1e-9,'formula del falsetto con riferimento');done(p)});

// --- modalità lezione ---
async function allievo(p,n='Anna'){p.click('ar-lezioni');p.$('lname').value=n;p.$('lcons').checked=true;p.click('lsave');await p.wait(5)}
const AL0=()=>JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1}],les:[]});
const trkOf=(m,o={})=>({dt:.05,m,db:m.map(v=>v==null?-70:o.db??-20),d:m.map(()=>o.d??0),l:m.map(()=>0),s:m.map(()=>o.s??30),p:m.map(()=>o.p??10)});
const n=(k,v)=>Array(k).fill(v);

test('lezione: per aggiungere un allievo servono nome e consenso; il nome non può inserire codice nella pagina',async()=>{
  const p=await open();p.click('ar-lezioni');assert.equal(p.$('lgo').disabled,true);
  p.click('lsave');assert.match(p.text('lmsg'),/nome/);
  p.$('lname').value='<img src=x onerror=1>';p.click('lsave');assert.match(p.text('lmsg'),/consenso/);assert.equal(p.w.VoiceLoud.lez.al.al.length,0);
  p.$('lcons').checked=true;p.click('lsave');assert.equal(p.w.VoiceLoud.lez.al.al.length,1);assert.equal(p.$('lgo').disabled,false);
  assert.equal(p.d.querySelectorAll('#les img').length,0);assert.match(p.text('lpast'),/Lezioni di <img/);assert.equal(p.$('lcons').checked,false,'il consenso va dato per ogni allievo');done(p)});

test('lezione: la frase segnata si ferma alla pausa di 0,8 s, ignora il silenzio finale e i suoni troppo brevi',async()=>{
  const p=await open(),{phrase}=p.w.VoiceLoud.lez,f=m=>{const r=phrase(trkOf(m),m.length-1);return r&&[...r]};
  assert.deepEqual(f([...n(40,57),...n(20,null),...n(30,60),...n(10,null),...n(30,60),...n(20,null)]),[60,130],'una pausa di 0,5 s resta nella frase, una di 1 s la chiude');
  assert.equal(f([...n(40,57),...n(120,null)]),null,'tocco 6 s dopo la fine: niente');assert.equal(f([...n(20,null),...n(4,57)]),null);assert.equal(f([]),null);
  assert.deepEqual(f(n(600,57)),[200,600],'al massimo 20 secondi');done(p)});

test('lezione: Prima/Dopo mette in testa la differenza più grande, avvisa se le note sono diverse e tace se è tutto uguale',async()=>{
  const p=await open(),{meas,diff}=p.w.VoiceLoud.lez,q=(m,o)=>meas(trkOf(n(40,m),o),0,40);
  let d=diff(q(57,{s:30,p:40}),q(57,{s:70,p:20}));assert.equal(d.L[0].t,'Più squillo');assert.equal(d.L[0].h,'da 30% a 70%');assert.equal(d.L[1].t,'Meno sforzo');assert.equal(d.note,'');
  d=diff(q(57.3),q(57.02));assert.equal(d.L[0].t,'Più intonata');
  assert.equal(diff(q(57),q(57)).L.length,0);assert.match(diff(q(57),q(60)).note,/La2 e Do3/);done(p)});

test('lezione: segna i punti mentre si registra, confronta, riascolta solo la frase; i dati del proprietario non cambiano',async()=>{
  const vec=n(9,0),st={'vl-allievi':AL0(),'vl-train':JSON.stringify({petto:vec,twang:vec}),'vl-ref':JSON.stringify({h:0,sf:0,ck:0,clar:1,m:50,n:99,d:'x'})};
  const p=await open({storage:st,fileMs:6000});assert.match(p.text('tmode'),/la tua taratura/);p.click('ar-lezioni');assert.equal(p.$('lbar').hidden,true);
  p.mic(voice({...P.pulita,f0:220}));p.click('lgo');await p.wait(1500);
  const V=p.w.VoiceLoud;assert.ok(V.lez.les,'lezione in corso');assert.equal(p.$('lbar').hidden,false);assert.equal(p.$('lok').disabled,false);
  assert.match(p.text('tmode'),/regole generiche/,'la taratura del proprietario non vale per l\'allievo');
  p.click('lok');p.click('lpd');assert.equal(p.text('lpd'),'Segna Dopo');
  p.mic(voice({...P.twang,f0:220}));await p.wait(1500);p.click('lpd');assert.equal(p.text('lpd'),'Segna Prima');
  assert.deepEqual([...V.lez.les.marks].map(m=>m.k),['ok','pri','dop']);assert.equal(V.lez.les.marks[0].q.n>56.5&&V.lez.les.marks[0].q.n<57.5,true,'La2');
  assert.ok(p.d.querySelector('#lcmp .lcmp'),'confronto subito visibile');assert.equal(p.d.querySelectorAll('#lcmp table tr').length,8);
  p.click('ggo');assert.match(p.text('msg'),/Termina prima la lezione/);assert.equal(V.guide,null);
  p.nextFile(voice({...P.pulita,f0:220,secs:6}));const m=V.lez.les.marks[0];p.d.querySelector('#lmarks [data-p="0"]').click();await p.wait(400);
  assert.match(p.text('pbt'),/^Buono · Anna/);assert.equal(p.text('st'),'Analisi registrazione');assert.equal(p.$('lok').disabled,true,'non si segna mentre si riascolta');
  await p.wait((m.b-m.a)*1000+500);assert.equal(p.text('st'),'Frase finita');assert.ok(V.player.off<m.b+.6,'si ferma alla fine della frase');
  p.click('lend');await p.wait(100);assert.equal(V.lez.les,null);assert.equal(p.$('lbar').hidden,true);
  assert.equal(Object.values(V.days).reduce((a,d)=>a+d.v,0),0,'lo storico del proprietario non conta la voce dell\'allievo');
  p.click('back');assert.match(p.text('lpast'),/3 punti segnati/);
  p.click('ar-studio');await p.wait(50);assert.match(p.text('tmode'),/la tua taratura/,'in Mi alleno torna la taratura del proprietario');
  assert.match(p.text('recs'),/Nessuna registrazione/,'le registrazioni degli allievi non sono tra quelle del proprietario');assert.equal(p.$('replay').hidden,true);done(p)});

test('lezione: un esercizio fatto dall\'allievo non entra nei risultati né nel percorso del proprietario',async()=>{
  const p=await open({storage:{'vl-allievi':AL0()}});p.click('ar-lezioni');p.mic(voice({...P.pulita,f0:220}));p.click('lgo');await p.wait(300);
  p.$('xstart').value='57';p.$('xstart').dispatchEvent(new p.w.Event('change',{bubbles:true}));p.$('xspd').value='veloce';p.$('xspd').dispatchEvent(new p.w.Event('change',{bubbles:true}));
  p.click('xgo');await p.wait(7000);assert.ok(p.d.querySelector('#xres table'),'esercizio finito');
  assert.equal(p.w.localStorage.getItem('vl-exh'),null);assert.ok(!Object.values(p.w.VoiceLoud.days).some(d=>d.en));p.click('lend');await p.wait(50);done(p)});

test('lezione: eliminare un allievo chiede conferma e toglie lezioni e registrazioni solo sue',async()=>{
  const p=await open();p.mic(voice(P.pulita));p.click('rec');await p.wait(300);p.click('rec');await p.wait(60);
  await allievo(p);await allievo(p,'Luca');p.$('lsel').selectedIndex=0;p.click('lgo');await p.wait(300);p.click('lend');await p.wait(80);p.click('back');
  assert.match(p.text('lpast'),/Lezioni di Anna/);p.click('ldel');assert.equal(p.w.VoiceLoud.lez.al.al.length,2,'un tocco non basta');p.click('ldel');await p.wait(60);
  const A=p.w.VoiceLoud.lez.al;assert.deepEqual([...A.al].map(a=>a.n),['Luca']);assert.equal(A.les.length,0);p.click('ar-studio');await p.wait(50);assert.equal(p.d.querySelectorAll('#recs .rrow').length,1,'resta la registrazione del proprietario');done(p)});

test('lezione: microfono bloccato, lo dice e la lezione si può chiudere',async()=>{
  const p=await open({mic:'deny',storage:{'vl-allievi':AL0()}});p.click('ar-lezioni');p.click('lgo');await p.wait(100);
  assert.match(p.text('lmsg'),/non è partita/);assert.equal(p.$('lok').disabled,true);p.click('lend');await p.wait(50);assert.equal(p.w.VoiceLoud.lez.les,null);done(p)});

test('compiti: il testo condiviso porta obiettivo, esercizi e link, senza il nome dell\'allievo; il link li apre pronti',async()=>{
  const les={id:5,al:1,recs:[],marks:[],hw:{g:'',x:[],m:null}},p=await open({storage:{'vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1}],les:[les]})}});
  let sh=null;p.w.navigator.share=async o=>{sh=o};p.click('ar-lezioni');p.d.querySelector('#lpast [data-l]').click();
  p.click('hwsend');assert.match(p.text('hwmsg'),/obiettivo/);assert.equal(sh,null);
  const set=(e,v)=>{e.value=v;e.dispatchEvent(new p.w.Event('change',{bubbles:true}))},r=p.$('hwx').children[0];
  assert.equal(r.querySelector('[data-f=st]').hidden,true,'nota nascosta finché non scegli un esercizio');
  set(p.$('hwg'),'Più squillo, è facile');set(r.querySelector('[data-f=k]'),'arp');assert.equal(r.querySelector('[data-f=st]').hidden,false);set(r.querySelector('[data-f=st]'),'64');set(r.querySelector('[data-f=spd]'),'medio');
  p.click('hwsend');await p.wait(20);assert.match(sh.text,/Obiettivo: Più squillo, è facile\n1\. Arpeggio maggiore, parti da Mi3, medio/);assert.doesNotMatch(sh.text,/Anna/);assert.match(p.text('hwmsg'),/condivisi/);
  const h=sh.text.match(/#compiti=([\w-]+)$/)[1];assert.doesNotMatch(Buffer.from(h,'base64url').toString(),/Anna/);
  assert.equal(p.$('main').dataset.area,'lezioni');p.w.location.hash='#compiti='+h;await p.wait(50);assert.equal(p.$('comp').hidden,false);assert.equal(p.$('main').dataset.tab,'allena');assert.equal(p.$('main').dataset.area,'studio','i compiti si aprono in Studio');assert.equal(p.text('cgoal'),'Obiettivo: Più squillo, è facile');
  assert.equal(p.w.location.hash,'','il link non resta nell\'indirizzo');
  p.mic(voice(P.pulita));p.d.querySelector('#cxs [data-c]').click();await p.wait(200);assert.equal(p.$('xsel').value,'arp');assert.equal(p.$('xstart').value,'64');assert.equal(p.$('xhud').hidden,false,'esercizio partito');
  p.click('xstop');p.click('cdel');assert.equal(p.$('comp').hidden,true);assert.equal(p.w.localStorage.getItem('vl-comp'),null);done(p)});

test('compiti: un link rovinato o con valori inventati non entra nell\'app',async()=>{
  const p=await open(),{hwParse}=p.w.VoiceLoud.lez,e=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.equal(hwParse('%%%'),null);assert.equal(hwParse(e(null)),null);assert.equal(hwParse(e({x:[{k:'constructor',st:48,spd:'lento'}]})),null);assert.equal(hwParse(e({x:[{k:'arp',st:900,spd:'lento'}]})),null);
  p.w.location.hash='#compiti='+e({g:'<b id="mal">x</b>',x:[]});await p.wait(50);assert.equal(p.$('mal'),null,'il testo resta testo');assert.equal(p.text('cgoal'),'Obiettivo: <b id="mal">x</b>');
  p.w.location.hash='#compiti=abc';await p.wait(50);assert.match(p.text('msg'),/non è valido/);done(p)});

test('copia di sicurezza: salva registrazioni e impostazioni in un file e le ripristina in un browser vuoto',async()=>{
  const p=await open({storage:{'vl-tab':'armo','vl-dbcal':'3.5','altro':'x'}});p.mic(voice(P.pulita));
  p.click('rec');await p.wait(600);p.click('rec');await p.wait(100);assert.equal(p.d.querySelectorAll('#recs .rrow').length,1);
  const o=await p.w.VoiceLoud.backup.make();
  assert.equal(o.app,'voiceloud');assert.equal(o.recs.length,1);assert.equal(o.ls['vl-dbcal'],'3.5');assert.equal(o.ls.altro,undefined,'solo le chiavi di Voice Loud');
  assert.ok(o.recs[0].audio.length>0&&o.recs[0].track&&Array.isArray(o.recs[0].track.m),'audio e dati di analisi');
  let dl=null;p.w.HTMLAnchorElement.prototype.click=function(){dl=this.getAttribute('download')};
  p.click('bkx');await p.wait(100);assert.match(dl,/^voiceloud-copia-\d{8}\.json$/);assert.match(p.text('bkm'),/1 registrazioni/);
  const q=await open();q.w.VoiceLoud.noReload=true;assert.match(q.text('recs'),/Nessuna registrazione/);
  const put=(x)=>{const inp=q.$('bki');Object.defineProperty(inp,'files',{value:[new q.w.Blob([x])],configurable:true});inp.dispatchEvent(new q.w.Event('change'))};
  put('{"ciao":1}');await q.wait(100);assert.match(q.text('bkm'),/non è una copia/);assert.match(q.text('recs'),/Nessuna registrazione/);
  put(JSON.stringify(o));await q.wait(200);
  assert.match(q.text('bkm'),/Ripristinate 1 registrazioni/);assert.equal(q.d.querySelectorAll('#recs .rrow').length,1);
  assert.equal(q.w.localStorage.getItem('vl-dbcal'),'3.5');assert.equal(q.w.localStorage.getItem('vl-tab'),'armo');
  put(JSON.stringify(o));await q.wait(200);assert.equal(q.d.querySelectorAll('#recs .rrow').length,1,'ripristinare due volte non duplica');
  done(p);done(q)});

// ---------- confronto con un riferimento ----------
const hzOf=m=>440*2**((m-69)/12);
// Melodia sintetica: [nota MIDI (null = pausa), secondi]
function melody(L,o={}){const parts=L.map(([m,s])=>m==null?silence(s):voice({...P.pulita,...o,f0:hzOf(m),secs:s})),x=new Float32Array(parts.reduce((n,y)=>n+y.length,0));let i=0;for(const y of parts){x.set(y,i);i+=y.length}return x}
const M1=[[null,.3],[50,.6],[53,.6],[55,.6],[57,.8],[null,.3]],moved=(d,k=1)=>M1.map(([m,s])=>[m==null?null:m+d,s*k]);
const track=(p,x)=>{const c=p.w.VoiceLoud.cf;return c.ana(c.level(Float32Array.from(x),48000),48000)};
const setFile=(p,name)=>{const f=new p.w.Blob([new Uint8Array(8)]);Object.defineProperty(f,'name',{value:name});const i=p.$('cffile');Object.defineProperty(i,'files',{value:[f],configurable:true});i.dispatchEvent(new p.w.Event('change'))};
async function until(p,f,what,ms=20000){for(const t=Date.now();Date.now()-t<ms;){if(f())return;await p.wait(50)}assert.fail('mai arrivato: '+what)}

test('confronto: stessa melodia, più lenta, trasposta o un\'ottava sotto non è un errore',async()=>{
  const p=await open(),{compare}=p.w.VoiceLoud.cf,A=await track(p,melody(M1));
  let c=compare(A,A);assert.equal(c.ok,100);assert.equal(c.shift,0);assert.equal(c.pts.length,0);assert.equal(c.noisy,false);
  c=compare(A,await track(p,melody(moved(0,1.4))));assert.ok(c.ok>=95,'più lenta: '+c.ok);assert.equal(c.shift,0);assert.ok(c.B.t/c.A.t>1.3&&c.B.t/c.A.t<1.5);
  c=compare(A,await track(p,melody(moved(3))));assert.equal(c.shift,3);assert.ok(c.ok>=95,'trasposta: '+c.ok);
  c=compare(A,await track(p,melody(moved(-12))));assert.equal(c.shift,-12);assert.ok(c.ok>=95,'ottava sotto: '+c.ok);done(p)});

test('confronto: voci di estensione diversa: un uomo e una donna in tonalità lontane, e una voce acuta',async()=>{
  const p=await open(),{compare}=p.w.VoiceLoud.cf,low=await track(p,melody(M1)),high=await track(p,melody(moved(19)));
  let c=compare(high,low);assert.equal(c.shift,-19);assert.ok(c.ok>=95,'uomo su riferimento femminile: '+c.ok);
  c=compare(low,high);assert.equal(c.shift,19);assert.ok(c.ok>=95,'donna su riferimento maschile: '+c.ok);
  c=compare(high,await track(p,melody(moved(19).map((x,i)=>i===4?[78,x[1]]:x))));assert.equal(c.pts.length,1);assert.ok(Math.abs(c.pts[0].d-200)<30);done(p)});

test('confronto: vibrato e intonazione di partenza diversa non sono note sbagliate',async()=>{
  const p=await open(),{compare}=p.w.VoiceLoud.cf,A=await track(p,melody(M1));
  let c=compare(A,await track(p,melody(M1,{vib:{rate:5.5,cents:80}})));assert.ok(c.ok>=93,'con vibrato ampio: '+c.ok);assert.equal(c.pts.length,0);
  c=compare(A,await track(p,melody(moved(-.4))));assert.equal(c.shift,0);assert.ok(Math.abs(c.off+40)<=6,'tutta la frase più bassa: '+c.off);assert.ok(c.ok>=95);
  c=compare(A,await track(p,melody(moved(-12.5))));assert.equal(c.shift,-12,'ottava un po\' bassa, non 13 semitoni');assert.ok(Math.abs(c.off+50)<=6);assert.ok(c.ok>=95);done(p)});

test('confronto: trova la nota sbagliata, quella calante e quella non cantata, al posto giusto',async()=>{
  const p=await open(),{compare}=p.w.VoiceLoud.cf,A=await track(p,melody(M1));
  const alt=(i,m)=>M1.map((x,k)=>k===i?[m,x[1]]:x);
  let c=compare(A,await track(p,melody(alt(4,59))));assert.equal(c.shift,0);assert.ok(c.ok>55&&c.ok<85,'una nota su quattro sbagliata: '+c.ok);
  assert.equal(c.pts.length,1);assert.ok(Math.abs(c.pts[0].d-200)<30,'due semitoni sopra: '+c.pts[0].d);assert.equal(Math.round(c.pts[0].n),57);assert.ok(Math.abs(c.pts[0].a*.05-1.8)<.25,'punto a '+c.pts[0].a*.05);
  c=compare(A,await track(p,melody(alt(2,52.3))));assert.equal(c.pts.length,1);assert.ok(c.pts[0].d<-50&&c.pts[0].d>-90,'calante: '+c.pts[0].d);
  c=compare(A,await track(p,melody(alt(3,null))));assert.ok(c.pts.some(x=>x.d==null),'nota non cantata');assert.ok(c.ok<85);
  assert.equal(compare(A,await track(p,silence(2))).err,'b');assert.equal(compare(await track(p,silence(2)),A).err,'a');done(p)});

test('confronto: squillo, distorsione e vibrato diversi si vedono; il volume di registrazione non conta',async()=>{
  const p=await open(),{compare}=p.w.VoiceLoud.cf,t=x=>track(p,x),A=await t(voice({...P.pulita,f0:196,secs:2}));
  assert.ok(compare(A,await t(voice({...P.twang,secs:2}))).B.s-compare(A,A).A.s>=12,'più squillo');
  assert.ok(compare(A,await t(voice({...P.vibrato,secs:2}))).B.v>50,'vibrato');assert.ok(compare(A,A).B.v<5);
  const c=compare(await t(voice({...P.pulita,secs:2})),await t(voice({...P.distorta,secs:2})));assert.ok(c.B.d-c.A.d>=20,'più distorsione '+c.A.d+' '+c.B.d);
  const v=compare(await t(voice({...P.distorta,amp:.4,secs:2})),await t(voice({...P.distorta,amp:.05,secs:2})));assert.ok(Math.abs(v.A.d-v.B.d)<=3,'stesso suono più piano: '+v.A.d+' '+v.B.d);done(p)});

test('confronto: in un file lungo propone la prima frase e il tratto si può spostare',async()=>{
  const p=await open({fileMs:200}),{guess,envOf}=p.w.VoiceLoud.cf;
  p.nextFile(melody([[null,2],[50,3],[null,1],[53,20]]));setFile(p,'canzone.mp3');await until(p,()=>!p.$('cfe').hidden,'riferimento');
  const R=p.w.VoiceLoud.cf.ref;assert.equal(p.text('cfname'),'canzone.mp3');assert.ok(Math.abs(R.a-1.9)<.2,'inizio '+R.a);assert.ok(Math.abs(R.d-3.4)<.4,'durata '+R.d);
  p.$('cfa').value='6';p.$('cfa').dispatchEvent(new p.w.Event('input'));assert.equal(R.a,6);p.$('cfd').value='20';p.$('cfd').dispatchEvent(new p.w.Event('input'));assert.ok(R.a+R.d<=26.01&&R.d<=20);
  p.$('ccfe').dispatchEvent(new p.w.MouseEvent('click',{clientX:0,bubbles:true}));assert.equal(R.a,0,'il tocco sul grafico sposta l\'inizio');
  assert.deepEqual(Array.from(guess(new Float32Array(600).fill(.2),30)),[0,10],'senza pause: 10 secondi');assert.ok(envOf(R.buf).length>500);done(p)});

test('confronto: il tratto arriva a 60 secondi, e la frase proposta da sola resta breve',async()=>{
  const p=await open({fileMs:200}),x=new Float32Array(75*48000);for(let i=0;i<x.length;i++)x[i]=.2*Math.sin(i*.03);p.nextFile(x);setFile(p,'lungo.mp3');await until(p,()=>!p.$('cfe').hidden,'riferimento');
  const R=p.w.VoiceLoud.cf.ref,set=(id,v)=>{p.$(id).value=v;p.$(id).dispatchEvent(new p.w.Event('input'))};assert.equal(R.d,10,'senza pause propone 10 secondi');
  assert.equal(+p.$('cfd').max,60);set('cfa','5');set('cfd','60');assert.equal(R.d,60);assert.equal(p.text('cfdv'),'60 s');set('cfa','40');assert.ok(Math.abs(R.d-35)<.11,'non supera la fine del file: '+R.d);
  p.nextFile(x.subarray(0,45*48000));setFile(p,'medio.mp3');await until(p,()=>p.text('cfname')==='medio.mp3','secondo file');assert.equal(+p.$('cfd').max,45);assert.equal(p.w.VoiceLoud.cf.ref.d,10);done(p)});

test('confronto: 60 secondi cantati al doppio del tempo, l\'errore in fondo si trova al posto giusto',async()=>{
  const p=await open(),{compare}=p.w.VoiceLoud.cf,mk=(k,bad)=>{const m=[];for(let i=0;i<60;i++)for(let j=0;j<20*k;j++)m.push(j>=18*k?null:[50,53,55,57,52][i%5]+(i%7===0?2:0)+(i===bad?2:0));const z=m.map(()=>0);return{dt:.05,m,d:z,s:z,db:z,v:z}};
  const ok=compare(mk(1),mk(2));assert.equal(ok.ok,100);assert.equal(ok.pts.length,0);assert.ok(ok.A.t>59&&ok.B.t>118);
  const r=compare(mk(1),mk(2,52));assert.ok(r.ok>=97&&r.ok<100,'note giuste '+r.ok);assert.equal(r.pts.length,1);assert.ok(Math.abs(r.pts[0].a*.05-52)<.3,'punto a '+r.pts[0].a*.05);assert.ok(Math.abs(r.pts[0].d-200)<5);done(p)});

test('confronto: il riferimento si registra fino a 60 secondi, poi si ferma da solo',async()=>{
  const p=await open();p.mic(melody(M1));p.nextFile(melody(M1));p.click('cfrr');await until(p,()=>/Canta adesso/.test(p.text('cfmsg')),'registrazione');
  const now=p.w.performance.now.bind(p.w.performance);let più=50000;p.w.performance.now=()=>now()+più;await p.wait(500);assert.equal(p.w.VoiceLoud.cf.state,'rec','a 50 secondi registra ancora');
  più=61000;await until(p,()=>!p.$('cfe').hidden,'riferimento');assert.equal(p.w.VoiceLoud.cf.state,'');done(p)});

test('confronto: lo schermo resta acceso mentre ascolti e durante il calcolo, poi si libera',async()=>{
  const p=await open({fileMs:150});let on=0;const seen={};Object.defineProperty(p.w.navigator,'wakeLock',{configurable:true,value:{request:async()=>{on++;return{addEventListener(){},release:async()=>{on--}}}}});
  const id=p.w.setInterval(()=>{const s=p.w.VoiceLoud.cf.state;if(s)seen[s]=Math.max(seen[s]||0,on)},5);
  p.nextFile(melody(M1));setFile(p,'a.wav');await until(p,()=>!p.$('cfgo').disabled,'pronto');p.mic(melody(M1));p.nextFile(melody(M1));p.click('cfgo');
  await until(p,()=>p.w.VoiceLoud.cf.state==='rec'&&/Canta adesso/.test(p.text('cfmsg')),'registrazione');await p.wait(100);p.click('cfgo');await until(p,()=>!p.$('cfout').hidden,'risultato');await p.wait(30);p.w.clearInterval(id);
  assert.deepEqual(seen,{pre:1,rec:1,calc:1});assert.equal(on,0,'alla fine lo schermo può spegnersi');done(p)});

test('confronto: file, ascolto, canto e risultato; i pulsanti di ascolto funzionano e nulla va nello Storico',async()=>{
  const p=await open({fileMs:150});p.click('tab-conf');assert.equal(p.$('cfgo').disabled,true,'serve un riferimento');
  const A=melody(M1),B=melody(M1.map((x,i)=>i===4?[59,.8]:x));p.nextFile(A);setFile(p,'<b>frase</b>.wav');await until(p,()=>!p.$('cfgo').disabled,'pronto');assert.equal(p.text('cfname'),'<b>frase</b>.wav');
  p.click('cfpa');assert.equal(p.text('cfpa'),'Ferma l\'ascolto');p.click('cfpa');assert.equal(p.text('cfpa'),'Ascolta il riferimento');
  p.mic(B);p.nextFile(B);p.click('cfgo');assert.equal(p.w.VoiceLoud.cf.state,'pre');assert.match(p.text('cfgo'),/Salta/);
  await until(p,()=>/Ferma e confronta/.test(p.text('cfgo'))&&/Canta adesso/.test(p.text('cfmsg')),'registrazione');await p.wait(300);p.click('cfgo');
  await until(p,()=>!p.$('cfout').hidden,'risultato');const ok=parseInt(p.text('cfok'));assert.ok(ok>55&&ok<85,'note giuste '+ok);
  assert.match(p.text('cfpts'),/La2 a 2,\d s\s*hai cantato Si2 invece di La2/);assert.equal(p.d.querySelectorAll('#cftim .cft').length,4);assert.match(p.text('cfsum'),/tempi sono simili/);
  assert.equal(p.text('st'),'Fermo','il microfono si spegne');assert.equal(p.text('cfgo'),'Riprova la tua versione');
  let n=p.st.starts.length;p.click('cfab');await p.wait(700);assert.equal(p.st.starts.length-n,2,'prima il riferimento, poi la tua');
  n=p.st.starts.length;p.click('cfpb');await p.wait(50);assert.equal(p.st.starts.length-n,1);assert.equal(p.$('cfstop').hidden,false);p.click('cfstop');assert.equal(p.$('cfstop').hidden,true);
  n=p.st.starts.length;p.d.querySelector('#cfpts [data-i]').click();await p.wait(700);assert.equal(p.st.starts.length-n,2,'il punto si ascolta in tutti e due');
  n=p.st.starts.length;p.$('ccfg').dispatchEvent(new p.w.MouseEvent('click',{clientX:200,bubbles:true}));await p.wait(700);assert.equal(p.st.starts.length-n,2,'anche toccando il grafico');
  p.$('notaz').value='en';p.$('notaz').dispatchEvent(new p.w.Event('change'));assert.match(p.text('cfpts'),/A3/);
  assert.match(p.text('recs'),/Nessuna registrazione/);
  p.$('cfd').value='1';p.$('cfd').dispatchEvent(new p.w.Event('input'));assert.equal(p.$('cfout').hidden,true,'se cambi il tratto il vecchio confronto sparisce');done(p)});

test('confronto: microfono bloccato, silenzio e file illeggibile hanno un messaggio chiaro',async()=>{
  const p=await open({mic:'deny'});p.st.decodeFails=true;setFile(p,'x.txt');await p.wait(50);assert.match(p.text('cfmsg'),/Non riesco a leggere/);p.st.decodeFails=false;
  p.nextFile(melody(M1));setFile(p,'a.wav');await until(p,()=>!p.$('cfgo').disabled,'pronto');p.$('cfpre').checked=false;p.click('cfgo');await p.wait(100);assert.match(p.text('cfmsg'),/microfono non è disponibile/);assert.equal(p.w.VoiceLoud.cf.state,'');
  p.st.mic='ok';p.nextFile(silence(2));p.click('cfgo');await p.wait(100);p.click('cfgo');await until(p,()=>/Non ti ho sentito/.test(p.text('cfmsg')),'messaggio');assert.equal(p.$('cfout').hidden,true);assert.equal(p.$('cfgo').disabled,false);done(p)});

test('confronto: il riferimento registrato si salva, resta fuori dallo Storico, entra nella copia di sicurezza e si elimina',async()=>{
  const p=await open();p.mic(melody(M1));p.nextFile(melody(M1));p.click('cfrr');await p.wait(100);assert.equal(p.text('cfrr'),'Ferma');p.click('cfrr');await until(p,()=>!p.$('cfe').hidden,'riferimento');assert.match(p.text('cfname'),/Riferimento registrato/);
  p.click('cfsave');await p.wait(100);assert.match(p.text('cfmsg'),/salvato/);assert.equal(p.$('cfsave').hidden,true);assert.equal(p.d.querySelectorAll('#cfref optgroup option').length,1);assert.match(p.text('recs'),/Nessuna registrazione/);
  const o=await p.w.VoiceLoud.backup.make();assert.equal(o.recs.length,1);assert.match(o.recs[0].ref,/Riferimento registrato/);
  const q=await open();await q.w.VoiceLoud.backup.restore(JSON.parse(JSON.stringify(o)));await q.wait(50);assert.match(q.text('recs'),/Nessuna registrazione/);assert.equal(q.d.querySelectorAll('#cfref optgroup option').length,1,'ripristinato come riferimento');
  q.nextFile(melody(M1));q.$('cfref').value=q.d.querySelector('#cfref optgroup option').value;q.$('cfref').dispatchEvent(new q.w.Event('change'));await until(q,()=>!q.$('cfe').hidden,'riferimento salvato');
  q.click('cfdel');assert.match(q.text('cfdel'),/Conferma/);q.click('cfdel');await q.wait(50);assert.equal(q.$('cfe').hidden,true);assert.equal(q.d.querySelectorAll('#cfref optgroup').length,0);done(q);done(p)});

test('confronto in lezione: non salva nulla, la registrazione della lezione continua e alla fine le voci dell\'allievo si buttano',async()=>{
  const p=await open({storage:{'vl-allievi':AL0()}});p.mic(melody(M1));p.click('lgo');await p.wait(200);assert.ok(p.w.VoiceLoud.trk,'la lezione registra');
  p.nextFile(melody(M1));p.click('cfrr');await p.wait(200);p.click('cfrr');await until(p,()=>!p.$('cfe').hidden,'riferimento');assert.equal(p.$('cfsave').hidden,true,'in lezione non si salva');
  p.$('cfpre').checked=true;p.click('cfgo');await p.wait(50);p.click('cfgo');await p.wait(200);p.click('cfgo');await until(p,()=>!p.$('cfout').hidden,'risultato');assert.equal(parseInt(p.text('cfok')),100);
  assert.ok(p.w.VoiceLoud.trk,'la lezione registra ancora');assert.equal(p.text('st'),'Microfono attivo');const n=p.w.VoiceLoud.trk.m.length;await p.wait(300);assert.ok(p.w.VoiceLoud.trk.m.length>n);
  p.click('lend');await p.wait(200);assert.equal(p.w.VoiceLoud.cf.ref,null);assert.equal(p.w.VoiceLoud.cf.mine,null);assert.equal(p.$('cfout').hidden,true);done(p)});

test('confronto: l\'analisi non tocca i valori dal vivo',async()=>{
  const p=await live({...P.pulita,f0:220}),V=p.w.VoiceLoud,c=V.cf;let bad=0;const id=p.w.setInterval(()=>{if(Math.abs(V.S.m-57)>.3)bad++},3);
  await c.ana(voice({...P.pulita,f0:110,secs:2}),48000);p.w.clearInterval(id);assert.equal(bad,0);await p.wait(200);assert.equal(p.text('nn'),'La2');done(p)});

test('confronto: gli esempi pronti mostrano autore, licenza e fonte; una voce incompleta non compare',async()=>{
  const ok={file:'frase-1.mp3',titolo:'Frase <i>1</i>',voce:'femminile',cantante:'F1',da:57,a:69,autore:'Autrice Prova',licenza:'CC BY 4.0',licenzaUrl:'https://creativecommons.org/licenses/by/4.0/',fonte:'https://example.org/a'},urls=[];
  const p=await open({before:w=>{w.fetch=async u=>{urls.push(u);return{ok:true,json:async()=>[ok,{...ok,autore:''},{...ok,fonte:'javascript:alert(1)'},{...ok,file:'../x.mp3'}],blob:async()=>new w.Blob([new Uint8Array(8)])}}}});
  assert.equal(urls.length,0,'non si scarica nulla finché non si apre il Confronto');p.click('tab-conf');await p.wait(30);
  assert.equal(p.$('cfex').hidden,false);assert.deepEqual([...p.$('cfexs').options].map(o=>o.textContent),['Scegli un esempio','Frase <i>1</i> · La2–La3 · cantante F1']);assert.equal(p.$('cfexs').querySelector('optgroup').label,'Voce femminile');
  p.nextFile(melody(M1));p.$('cfexs').value='0';p.$('cfexs').dispatchEvent(new p.w.Event('change'));await until(p,()=>!p.$('cfe').hidden,'esempio');
  assert.ok(urls.includes('esempi/frase-1.mp3'));assert.match(p.text('cfcred'),/^Voce femminile · La2–La3Registrazione: Autrice Prova · licenza CC BY 4\.0 · fonte/);assert.equal(p.$('cfcred').querySelector('a').href,ok.licenzaUrl);assert.equal(p.$('cfsave').hidden,true);
  p.nextFile(melody(M1));setFile(p,'mio.wav');await until(p,()=>p.text('cfname')==='mio.wav','file');assert.equal(p.$('cfcred').hidden,true,'i crediti restano solo con l\'esempio');assert.equal(p.$('cfexs').value,'');done(p)});

test('movimenti da manuale: ogni passo ha una fonte vera e ogni sample con tecnica dichiarata ha la sua scheda',async()=>{
  const p=await open(),{MAN,FON,LIV}=p.w.VoiceLoud.cf,L=JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'..','esempi','esempi.json'),'utf8')),usate=new Set();
  for(const [k,m] of Object.entries(MAN)){assert.ok(m.t&&m.n&&m.s.length>=4,k);m.s.forEach((s,i)=>{const q=k+' '+(i+1);assert.ok(LIV[s.l],q);assert.ok(s.f.length||s.l==='nil',q+' senza fonte');s.f.forEach(f=>{assert.ok(FON[f],q+' '+f);usate.add(f)});if(s.l==='no')assert.ok(s.f.length>1||/(due|sei) /i.test(s.x),q);
    if(!m.s.slice(0,i+1).some(x=>/laringe (sale|può salire)/.test(x.t)))assert.ok(s.unk.includes('laringe'),q+': laringe disegnata senza fonte');assert.ok(s.unk.includes('velo'),q+': nessuna fonte dà la posizione del palato')})}
  assert.deepEqual([...usate].sort(),Object.keys(FON).sort());for(const f of Object.values(FON))assert.match(f.u,/^https:\/\//);
  assert.deepEqual([...new Set(L.map(x=>x.tecnica))].filter(t=>!Object.hasOwn(MAN,t)).sort(),['grunge','rock','rock ruvido'],'solo i brani senza tecnica dichiarata restano una stima');
  assert.doesNotMatch(JSON.stringify(MAN),/(Do|Re|Mi|Fa|Sol|La|Si)[♯♭]?\d/);done(p)});

test('movimenti da manuale: scheda passo per passo per l\'esempio, stima dichiarata per gli altri audio',async()=>{
  const ok={file:'a.mp3',titolo:'Scala',voce:'femminile',tecnica:'belting',autore:'X',licenza:'CC BY 4.0',licenzaUrl:'https://example.org/l',fonte:'https://example.org/a'};
  const p=await open({before:w=>{w.fetch=async()=>({ok:true,json:async()=>[ok,{...ok,file:'b.mp3',tecnica:'grunge'}],blob:async()=>new w.Blob([new Uint8Array(8)])})}}),cf=p.w.VoiceLoud.cf,ex=async v=>{p.nextFile(melody(M1));p.$('cfexs').value=v;p.$('cfexs').dispatchEvent(new p.w.Event('change'));await p.wait(80)};
  p.click('ar-studio');p.d.querySelector('#m-al [data-act=conf]').click();await p.wait(30);await ex('0');assert.equal(p.text('mnb'),'Guarda i movimenti da manuale');assert.equal(p.$('mnp').hidden,true);p.click('mnb');
  assert.match(p.text('mnp'),/Non mostra cosa ha fatto questo cantante/);assert.match(p.text('mns'),/^1 di 9\. Le corde restano chiuse a lungo/);assert.equal(p.$('mnp1').disabled,true);assert.ok(p.$('mns').querySelectorAll('a[href^="https://"]').length>=1);
  const calls=[];Object.defineProperty(p.$('mnfr'),'contentWindow',{value:{VoceVista:{manual:o=>calls.push(['m',o]),set:o=>calls.push(['s',o]),rest:()=>{}}}});
  for(let i=0;i<3;i++)p.click('mnn1');await p.wait(100);assert.match(p.text('mns'),/La laringe sale.*Le fonti non concordano/);assert.equal(calls.at(-1)[1].pose.lar,.8);assert.equal(calls.at(-1)[1].from,null);assert.deepEqual(Object.keys(calls.at(-1)[1].mus),[],'nessun muscolo acceso senza fonte');
  p.click('mnr1');await p.wait(100);assert.ok(calls.at(-1)[1].from);assert.notEqual(calls.at(-1)[1].from.lar,.8);p.click('mnp1');assert.match(p.text('mns'),/^3 di 9/);for(let i=0;i<9;i++)p.click('mnn1');assert.equal(p.$('mnn1').disabled,true);
  p.click('mna');assert.equal(p.text('cfpa'),'Ferma l\'ascolto');p.click('mna');assert.equal(p.text('cfpa'),'Ascolta il riferimento');
  // senza tecnica dichiarata: niente manuale, solo una stima chiamata stima
  await ex('1');assert.match(p.text('mnp'),/È una stima, non un manuale/);assert.ok(!p.$('mns'));assert.equal(p.text('mnb'),'Chiudi i movimenti');
  const cs=[];Object.defineProperty(p.$('mnfr'),'contentWindow',{value:{VoceVista:{manual:()=>cs.push('m'),set:o=>cs.push(o),rest:()=>{}}}});
  p.click('mne');await until(p,()=>!p.$('mna').hidden,'stima');assert.equal(cs.length,0,'fermo finché non si ascolta');p.click('mna');await p.wait(500);assert.ok(cs.some(o=>o.ct>0));assert.ok(!cs.includes('m'));assert.ok(cs.every(o=>o.nas===p.w.VoiceLoud.cf.man.Z.find(Boolean).nas),'il palato non si stima');
  setFile(p,'mio.wav');await until(p,()=>p.text('cfname')==='mio.wav','file');assert.match(p.text('mnp'),/È una stima/);
  p.click('mnb');assert.equal(p.$('mnp').hidden,true);assert.ok(!cf.man);assert.equal(p.text('mnb'),'Guarda i movimenti stimati dal suono');
  p.click('mnb');p.click('back');await p.wait(60);assert.ok(!cf.man,'uscendo il disegno si chiude');done(p)});

test('riprese reali: crediti e licenza per ogni video, abbinate alla tecnica, link CVI mai copiati, una sola cosa suona',async()=>{
  const ok={file:'a.mp3',titolo:'Scala',voce:'femminile',tecnica:'belting',autore:'X',licenza:'CC BY 4.0',licenzaUrl:'https://example.org/l',fonte:'https://example.org/a'},V=['belting','vocal fry','grunge'];
  const p=await open({before:w=>{w.fetch=async()=>({ok:true,json:async()=>V.map((t,i)=>({...ok,file:i+'.mp3',tecnica:t})),blob:async()=>new w.Blob([new Uint8Array(8)])})}}),{RIP,RIPL,RIPT,MAN}=p.w.VoiceLoud.cf,ex=async v=>{p.nextFile(melody(M1));p.$('cfexs').value=v;p.$('cfexs').dispatchEvent(new p.w.Event('change'));await p.wait(80)};
  assert.deepEqual(Object.keys(RIPT).sort(),Object.keys(MAN).sort());for(const [k,t] of Object.entries(RIPT)){assert.ok(t.v.length||t.l.length,k);t.v.forEach(x=>assert.ok(RIP[x],x));(t.l||[]).forEach(x=>assert.ok(RIPL[x],x))}
  for(const x of Object.values(RIP)){assert.ok(x.t&&x.x&&x.a);assert.match(x.u,/^https:\/\/(zenodo\.org|pmc\.ncbi|www\.ncbi)/)}for(const l of Object.values(RIPL))assert.match(l[1],/^https:\/\/(cvtresearch|completevocalinstitute)\.com\//);
  assert.doesNotMatch([...Object.values(RIP).map(x=>x.t+x.x),...Object.values(RIPT).map(x=>x.n)].join(' '),/\b(Do|Re|Mi|Fa|Sol|La|Si|[A-G])[♯♭]?\d/);
  p.click('ar-studio');p.d.querySelector('#m-al [data-act=conf]').click();await p.wait(30);await ex('0');p.click('mnb');const q=s=>[...p.$('mnrip').querySelectorAll(s)];
  assert.match(p.text('mnrip'),/non il cantante di questo audio/);assert.match(p.text('mnrip'),/Gli autori non la chiamano belting/);assert.equal(q('.rip').length,Object.keys(RIP).length);assert.equal(q(':scope>.rip').length,1);
  assert.ok(q('video').every(v=>v.preload==='none'&&v.controls&&v.getAttribute('poster')));assert.ok(q('.rip small').every(e=>/CC BY 4\.0.*fonte/.test(e.textContent)));assert.equal(q(':scope>ul a').length,2);
  // un video che parte ferma l'ascolto e gli altri video; l'ascolto ferma il video
  const [a,b]=q('video');for(const v of [a,b]){let z=true;Object.defineProperty(v,'paused',{get:()=>z});v.pause=()=>{z=true};v.go=()=>{z=false;v.dispatchEvent(new p.w.Event('play'))}}
  p.click('mna');assert.equal(p.text('cfpa'),'Ferma l\'ascolto');a.go();assert.equal(p.text('cfpa'),'Ascolta il riferimento');b.go();assert.equal(a.paused,true);assert.equal(b.paused,false);p.click('mna');await p.wait(100);assert.equal(b.paused,true);p.click('mna');
  a.dispatchEvent(new p.w.Event('error'));a.dispatchEvent(new p.w.Event('error'));assert.equal(q('.flag').length,1);
  a.go();p.click('mnb');assert.equal(a.paused,true,'chiudendo il pannello il video si ferma');
  await ex('1');p.click('mnb');assert.match(p.text('mnrip'),/Non ho trovato una ripresa del fry/);assert.equal(q(':scope>.rip').length,0);assert.match(q(':scope>ul a')[0].href,/creak/);
  await ex('2');assert.match(p.text('mnp'),/È una stima/);assert.equal(q('details .rip').length,Object.keys(RIP).length);done(p)});

test('confronto: senza rete il posto degli esempi sparisce, il resto funziona',async()=>{
  const p=await open({before:w=>{w.fetch=async()=>{throw new Error('offline')}}});p.click('tab-conf');await p.wait(30);assert.equal(p.$('cfex').hidden,true);assert.equal(p.$('cffile').disabled,false);done(p)});

test('compiti: dal compito si passa al confronto con il modello',async()=>{
  const p=await open();p.click('ccf');assert.equal(p.$('main').dataset.tab,'conf');done(p)});

// Login Google con Firebase simulato: email, esito del popup e rete decisi dal test.
const OK_MAIL='cantante@example.com',OK_UID='uid-aldo-123';
// o.docs: schede in Firestore ({uid:{ruolo,...}}); f.fsFail simula un database non raggiungibile o non attivo.
function fakeFb(o={}){const f={user:o.user||null,cbs:[],calls:[],signOuts:0,fail:o.fail,docs:o.docs||{},fsFail:o.fsFail,batches:0};
  const ck=id=>{if(f.prFail&&/^progressi/.test(id||''))throw Object.assign(new Error('x'),{code:f.prFail});if(f.fsFail)throw Object.assign(new Error('x'),{code:'permission-denied'})},snap=id=>({id,exists:()=>!!f.docs[id],data:()=>({...f.docs[id]})});
  f.load=async()=>{if(f.fail)throw new Error('offline');return{
    getFirestore:()=>({}),doc:(d,c,id)=>c==='utenti'?id:c+'/'+id,deleteDoc:async id=>{ck(id);delete f.docs[id]},collection:()=>({}),where:(k,op,v)=>[k,v],query:(c,w)=>({w}),
    getDoc:async id=>{ck(id);return snap(id)},setDoc:async(id,d)=>{ck(id);if(f.slow)await f.slow;f.docs[id]={...d};f.sets=(f.sets||0)+1},
    getDocs:async q=>{ck();return{docs:Object.keys(f.docs).filter(i=>!i.includes('/')).filter(i=>!q.w||f.docs[i][q.w[0]]===q.w[1]).map(snap)}},
    writeBatch:()=>{const L=[];return{update:(id,x)=>L.push(()=>Object.assign(f.docs[id],x)),delete:id=>L.push(()=>{delete f.docs[id]}),commit:async()=>{ck();f.batches++;L.forEach(g=>g())}}},
    initializeApp:c=>({c}),getAuth:()=>({}),getRedirectResult:async()=>null,
    onAuthStateChanged:(a,cb)=>{f.cbs.push(cb);setTimeout(()=>cb(f.user),0)},
    GoogleAuthProvider:class{setCustomParameters(p){this.p=p}},
    signInWithPopup:async(a,p)=>{f.calls.push(['popup',p.p]);if(o.popup)throw{code:o.popup};f.set(o.mail?{email:o.mail,uid:'uid-altro-9'}:{email:OK_MAIL,uid:OK_UID})},
    signInWithRedirect:async()=>{f.calls.push(['redirect'])},
    signOut:async()=>{f.signOuts++;f.set(null)}}};
  f.set=u=>{f.user=u;for(const cb of f.cbs)cb(u)};return f}
const withFb=(f,storage)=>({storage,before:w=>{w.__vlFbCfg={apiKey:'k',authDomain:'x.firebaseapp.com',projectId:'x',appId:'1'};w.__vlFirebase=f.load;w.__vlAllow=[OK_UID]}});
const locked=p=>p.d.documentElement.classList.contains('vl-lock');
const shown=(p,id)=>p.w.getComputedStyle(p.$(id)).display!=='none';

test('login: senza configurazione Firebase l\'app si apre come prima',async()=>{
  const p=await open();assert.equal(locked(p),false);assert.equal(shown(p,'gate'),false);assert.equal(p.$('accsec').hidden,true);done(p)});

test('login: prima dell\'accesso si vede solo la schermata Accedi con Google, poi l\'app',async()=>{
  const f=fakeFb();const p=await open(withFb(f));await p.wait(50);
  assert.equal(locked(p),true);assert.equal(shown(p,'gate'),true);
  for(const el of p.d.body.children)if(el.id!=='gate')assert.equal(p.w.getComputedStyle(el).display,'none','nascosto: '+(el.id||el.tagName));
  p.click('glogin');await p.wait(50);
  assert.equal(JSON.stringify(f.calls[0]),'["popup",{"prompt":"select_account"}]','sceglie sempre l\'account');
  assert.equal(locked(p),false);assert.equal(shown(p,'gate'),false);assert.equal(p.$('accsec').hidden,false);assert.match(p.text('gwho'),/cantante@example\.com/);
  assert.equal(p.w.localStorage.getItem('vl-auth'),OK_UID);done(p)});

test('login: un account nuovo resta fuori e crea una richiesta in attesa; dopo l\'ok dell\'admin entra con Ricontrolla',async()=>{
  const f=fakeFb({mail:'qualcuno@gmail.com'});const p=await open(withFb(f));await p.wait(50);
  p.click('glogin');await p.wait(50);
  assert.equal(locked(p),true);assert.match(p.text('gmsg'),/qualcuno@gmail\.com è stata inviata/);assert.equal(p.w.localStorage.getItem('vl-auth'),null);assert.equal(p.$('glogin').hidden,true);assert.equal(p.$('gwait').hidden,false);
  const d=f.docs['uid-altro-9'];assert.deepEqual([d.ruolo,d.ins,d.insNome,d.email],['attesa',null,null,'qualcuno@gmail.com']);
  p.click('gcheck');await p.wait(30);assert.equal(locked(p),true,'ancora in attesa');
  d.ruolo='studente';d.ins='i1';d.insNome='Anna';p.click('gcheck');await p.wait(30);assert.equal(locked(p),false);assert.match(p.text('gwho'),/Ruolo: studente\. Il tuo insegnante è Anna/);done(p)});
test('login: in attesa si può passare a un altro account',async()=>{
  const f=fakeFb({mail:'qualcuno@gmail.com'});const p=await open(withFb(f));await p.wait(50);p.click('glogin');await p.wait(50);p.click('gother');await p.wait(30);
  assert.equal(f.signOuts,1);assert.equal(p.$('glogin').hidden,false);assert.equal(p.$('gwait').hidden,true);assert.match(p.text('gmsg'),/Accedi con il tuo account/);done(p)});
test('login: se il database non risponde un account nuovo non entra, chi era già abilitato sì, l\'admin sempre',async()=>{
  let f=fakeFb({mail:'qualcuno@gmail.com',fsFail:true}),p=await open(withFb(f));await p.wait(50);p.click('glogin');await p.wait(50);assert.equal(locked(p),true);assert.match(p.text('gmsg'),/uid-altro-9/);done(p);
  const S=withFb(f=fakeFb({user:{email:'a@b.c',uid:'i1'},fsFail:true}),{'vl-auth':'i1','vl-ruolo':'insegnante'});p=await open(S);await p.wait(50);assert.equal(locked(p),false);assert.equal(p.d.documentElement.dataset.ruolo,'insegnante');done(p);
  f=fakeFb({fsFail:true});p=await open(withFb(f));await p.wait(50);p.click('glogin');await p.wait(50);assert.equal(locked(p),false);p.click('ubtn');await p.wait(30);assert.match(p.text('utm'),/Non riesco a leggere gli utenti/);done(p)});

// --- ruoli ---
const U=(nome,ruolo,ins=null,insNome=null)=>({nome,email:nome.toLowerCase()+'@example.com',ruolo,ins,insNome,creato:1}),AS=id=>({email:id+'@example.com',uid:id});
const DOCS=()=>({[OK_UID]:U('Capo','admin'),i1:U('Anna','insegnante'),i2:U('Bruno','insegnante'),s1:U('Carla','studente','i1','Anna'),n1:U('Dario','attesa')});
const card=(p,u)=>[...p.$('utl').children].find(c=>c.dataset.u===u),fld=(p,u,n)=>card(p,u).querySelector('[data-f='+n+']');
const choose=async(p,u,n,v)=>{const e=fld(p,u,n);e.value=v;e.dispatchEvent(new p.w.Event('change',{bubbles:true}));await p.wait(30)};
const asRole=async(id,docs=DOCS(),st)=>{const f=fakeFb({user:AS(id),docs}),p=await open(withFb(f,st));await p.wait(60);return{f,p}};

test('ruoli: solo l\'admin vede Utenti, lo studente non vede Insegno',async()=>{
  for(const[id,ut,le]of[[OK_UID,true,true],['i1',false,true],['s1',false,false]]){const{p}=await asRole(id);assert.equal(locked(p),false,id);assert.equal(shown(p,'ubtn'),ut,id+' Utenti');assert.equal(shown(p,'ar-lezioni'),le,id+' Insegno');
    p.$('utp').hidden=false;assert.equal(shown(p,'utp'),ut,id+' pannello');p.w.VoiceLoud.setArea('lezioni');assert.equal(p.w.VoiceLoud.area,le?'lezioni':'studio',id);
    if(!le){p.w.VoiceLoud.setTab('lezione');assert.notEqual(p.w.VoiceLoud.tab,'lezione')}done(p)}});
test('ruoli: uno studente che aveva Lezioni aperta torna in Studio, anche senza rete',async()=>{
  const{p}=await asRole('s1',DOCS(),{'vl-area':'lezioni','vl-tab-lez':'lezione'});assert.equal(p.w.VoiceLoud.area,'studio');assert.equal(p.w.VoiceLoud.scr,'home');done(p);
  const f=fakeFb({fail:true}),q=await open(withFb(f,{'vl-auth':'s1','vl-ruolo':'studente','vl-area':'lezioni'}));await q.wait(50);assert.equal(locked(q),false);assert.equal(q.w.VoiceLoud.area,'studio');done(q)});
test('ruoli: uno studente non raggiunge Insegno da nessun percorso',async()=>{
  const st={'vl-auth':'s1','vl-ruolo':'studente','vl-area':'lezioni','vl-tab-lez':'lezione','vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Vecchio',c:1}],les:[]})};
  const e=Buffer.from(JSON.stringify({g:'Legato',x:[{k:'arp',st:60,spd:'lento'}]})).toString('base64url');
  for(const f of[fakeFb({user:AS('s1'),docs:DOCS()}),fakeFb({fail:true}),fakeFb({user:AS('s1'),fsFail:true})]){const p=await open(withFb(f,st)),V=p.w.VoiceLoud,no=t=>{assert.equal(V.area,'studio',t);assert.equal(shown(p,'ar-lezioni'),false,t);assert.equal(shown(p,'m-in'),false,t);assert.doesNotMatch(p.text('mtit'),/Insegno/,t)};
    no('all\'apertura');await p.wait(60);no('dopo il controllo');p.click('ar-lezioni');no('tocco');V.setArea('lezioni');no('setArea');V.setTab('lezione');no('tab');V.go('stu');no('scheda');V.go('menu');no('elenco');
    p.w.location.hash='#compiti='+e;await p.wait(50);no('link dei compiti');
    for(const s of['menu','stu','act']){p.w.dispatchEvent(new p.w.PopStateEvent('popstate',{state:{s,a:'lezioni',t:'lezione',al:1}}));no('Indietro '+s)}done(p)}});
test('ruoli: da insegnante a studente, Insegno sparisce appena l\'app torna in primo piano o finisce la lezione',async()=>{
  let{f,p}=await asRole('i1');p.w.VL_AUTH.recheck=-1;p.click('ar-lezioni');assert.equal(p.w.VoiceLoud.area,'lezioni');f.docs.i1.ruolo='studente';
  p.d.dispatchEvent(new p.w.Event('visibilitychange'));await p.wait(40);assert.equal(p.w.VoiceLoud.area,'studio');assert.equal(p.w.VoiceLoud.scr,'home');assert.equal(shown(p,'ar-lezioni'),false);done(p);
  ({f,p}=await asRole('i1'));p.w.VL_AUTH.recheck=-1;await allievo(p);p.click('lgo');await p.wait(300);p.d.documentElement.dataset.ruolo='studente';p.w.dispatchEvent(new p.w.Event('vl-ruolo'));assert.ok(p.w.VoiceLoud.lez.les,'la lezione in corso non si perde');
  p.click('lend');await p.wait(100);assert.equal(p.w.VoiceLoud.area,'studio');assert.equal(p.w.VoiceLoud.scr,'home');assert.equal(JSON.parse(p.w.localStorage.getItem('vl-allievi')).les.length,1);done(p)});
test('ruoli: chi viene rimesso in attesa o rimosso resta fuori alla prossima apertura',async()=>{
  const D=DOCS();D.i1.ruolo='attesa';const{p}=await asRole('i1',D,{'vl-auth':'i1','vl-ruolo':'insegnante'});assert.equal(locked(p),true);assert.equal(p.w.localStorage.getItem('vl-ruolo'),null);done(p);
  const E=DOCS();delete E.i1;const r=await asRole('i1',E,{'vl-auth':'i1','vl-ruolo':'insegnante'});assert.equal(locked(r.p),true);assert.equal(r.f.docs.i1.ruolo,'attesa');done(r.p)});
test('utenti: chi è in attesa è in cima; l\'admin assegna ruolo e insegnante',async()=>{
  const{f,p}=await asRole(OK_UID);assert.match(p.text('ubtn'),/1 in attesa/);p.click('ubtn');await p.wait(30);assert.equal(p.$('utp').hidden,false);
  assert.equal(p.$('utl').children.length,5);assert.equal(p.$('utl').children[0].dataset.u,'n1');assert.equal(fld(p,OK_UID,'ruolo'),null,'il proprio ruolo non si cambia');assert.equal(fld(p,'n1','ins'),null);
  await choose(p,'n1','ruolo','studente');assert.equal(f.docs.n1.ruolo,'studente');assert.equal(p.text('ubn'),'Ruoli e insegnanti');
  assert.deepEqual([...fld(p,'n1','ins').options].map(o=>o.textContent),['Nessun insegnante','Anna','Bruno','Capo']);
  await choose(p,'n1','ins','i2');assert.deepEqual([f.docs.n1.ins,f.docs.n1.insNome],['i2','Bruno']);assert.equal(fld(p,'n1','ins').value,'i2');
  await choose(p,'n1','ins','');assert.deepEqual([f.docs.n1.ins,f.docs.n1.insNome],[null,null]);
  p.click('uclose');assert.equal(p.$('utp').hidden,true);done(p)});
test('utenti: diventare admin e rimuovere chiedono conferma',async()=>{
  const{f,p}=await asRole(OK_UID);p.click('ubtn');await p.wait(30);await choose(p,'i1','ruolo','admin');assert.equal(f.docs.i1.ruolo,'insegnante');assert.equal(fld(p,'i1','ok').hidden,false);
  fld(p,'i1','ok').click();await p.wait(30);assert.equal(f.docs.i1.ruolo,'admin');assert.equal(f.docs.s1.ins,'i1','un admin può ancora insegnare');
  fld(p,'n1','del').click();await p.wait(30);assert.ok(f.docs.n1);assert.match(fld(p,'n1','del').textContent,/Conferma/);fld(p,'n1','del').click();await p.wait(30);assert.equal(f.docs.n1,undefined);assert.equal(card(p,'n1'),undefined);done(p)});
test('utenti: chi smette di insegnare o viene rimosso libera i suoi studenti; chi non è più studente perde l\'insegnante',async()=>{
  let{f,p}=await asRole(OK_UID);p.click('ubtn');await p.wait(30);await choose(p,'i1','ruolo','studente');assert.equal(f.docs.s1.ins,null);assert.equal(f.docs.s1.insNome,null);done(p);
  ({f,p}=await asRole(OK_UID));p.click('ubtn');await p.wait(30);fld(p,'i1','del').click();fld(p,'i1','del').click();await p.wait(30);assert.equal(f.docs.s1.ins,null);done(p);
  ({f,p}=await asRole(OK_UID));p.click('ubtn');await p.wait(30);await choose(p,'s1','ruolo','insegnante');assert.equal(f.docs.s1.ins,null);done(p)});
test('utenti: se il salvataggio fallisce lo dice e rimette il valore di prima',async()=>{
  const{f,p}=await asRole(OK_UID);p.click('ubtn');await p.wait(30);f.fsFail=true;await choose(p,'n1','ruolo','studente');assert.match(p.text('utm'),/non salvata/);assert.equal(fld(p,'n1','ruolo').value,'attesa');assert.equal(f.docs.n1.ruolo,'attesa');done(p)});
test('utenti: un nome con codice HTML resta testo',async()=>{const D=DOCS();D.n1.nome='<img src=x onerror=alert(1)>';const{p}=await asRole(OK_UID,D);p.click('ubtn');await p.wait(30);assert.equal(p.$('utl').querySelector('img'),null);assert.match(p.text('utl'),/<img/);done(p)});
test('insegnante: vede gli studenti assegnati e crea la loro scheda una volta sola, col consenso',async()=>{
  const{p}=await asRole('i1');p.w.VoiceLoud.setArea('lezioni');assert.equal(p.$('stl').hidden,false);assert.match(p.text('stll'),/Carla/);assert.doesNotMatch(p.text('stll'),/Dario/);
  p.$('stll').querySelector('button').click();assert.equal(p.text('mmsg').includes('Carla'),true);assert.equal(p.$('lname').value,'Carla');p.click('lsave');assert.match(p.text('lmsg'),/consenso/);
  p.$('lcons').checked=true;p.click('lsave');const al=JSON.parse(p.w.localStorage.getItem('vl-allievi')).al;assert.equal(al.length,1);assert.equal(al[0].uid,'s1');assert.match(p.text('stll'),/scheda creata/);assert.equal(p.$('stll').querySelector('button').hidden,true);done(p)});

test('login: popup bloccato → accesso con redirect; popup chiuso → messaggio e si può riprovare',async()=>{
  let f=fakeFb({popup:'auth/popup-blocked'});let p=await open(withFb(f));await p.wait(50);p.click('glogin');await p.wait(50);
  assert.deepEqual(f.calls.map(c=>c[0]),['popup','redirect']);done(p);
  f=fakeFb({popup:'auth/popup-closed-by-user'});p=await open(withFb(f));await p.wait(50);p.click('glogin');await p.wait(50);
  assert.match(p.text('gmsg'),/Accesso annullato/);assert.equal(p.$('glogin').disabled,false);assert.equal(locked(p),true);done(p)});

test('login: dopo il primo accesso l\'app si apre subito anche senza rete; Esci la richiude',async()=>{
  const H=OK_UID;
  let f=fakeFb({fail:true});let p=await open(withFb(f,{'vl-auth':H}));await p.wait(50);
  assert.equal(locked(p),false,'senza rete e con accesso già fatto: app aperta');done(p);
  f=fakeFb({fail:true});p=await open(withFb(f));await p.wait(50);
  assert.equal(locked(p),true);p.click('glogin');await p.wait(50);assert.match(p.text('gmsg'),/Serve la connessione/);done(p);
  f=fakeFb({user:{email:OK_MAIL,uid:OK_UID}});p=await open(withFb(f,{'vl-auth':H}));await p.wait(50);
  assert.equal(locked(p),false);assert.equal(p.$('accsec').hidden,false);
  p.click('glogout');await p.wait(50);assert.equal(locked(p),true);assert.equal(f.signOuts,1);assert.equal(p.w.localStorage.getItem('vl-auth'),null);done(p);
  f=fakeFb({user:null});p=await open(withFb(f,{'vl-auth':H}));await p.wait(50);
  assert.equal(locked(p),true,'online Firebase dice che non c\'è accesso: si richiude');done(p)});

test('login: falsificare vl-auth con un valore qualsiasi non apre l\'app',async()=>{
  const f=fakeFb({fail:true});const p=await open(withFb(f,{'vl-auth':'abc'}));await p.wait(50);assert.equal(locked(p),true);done(p)});

test('compiti: un allievo che apre il link prima di essere autorizzato li ritrova dopo l\'accesso',async()=>{
  const e=Buffer.from(JSON.stringify({g:'Legato',x:[{k:'arp',st:60,spd:'lento'}]})).toString('base64url');
  const f=fakeFb({mail:'allievo@example.com'}),p=await open(withFb(f));await p.wait(50);p.w.location.hash='#compiti='+e;await p.wait(50);
  p.click('glogin');await p.wait(50);assert.equal(locked(p),true,'non ancora abilitato');assert.match(p.text('gmsg'),/richiesta di allievo@example/);
  const saved=p.w.localStorage.getItem('vl-comp');done(p);
  const g=fakeFb(),q=await open(withFb(g,{'vl-comp':saved}));await q.wait(50);q.click('glogin');await q.wait(50);
  assert.equal(locked(q),false);assert.equal(q.$('comp').hidden,false);assert.equal(q.text('cgoal'),'Obiettivo: Legato');done(q)});

// --- progressi condivisi con l'insegnante ---
const PK='progressi/s1',oggi=(p,n=0)=>{const d=new Date(2027,0,20-n,18);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const PIANO={v:1,d:1,w:8,g:4,t:'leggera',sx:'f',y:false,ob:'segreto di Carla',R:{bassa:{n:50},alta:{n:72},fiato:{t:10,st:20,h:0,sf:-30,cl:.5,vib:0}},log:[]};
const stuSt=(x={})=>({'vl-piano':JSON.stringify({...PIANO,log:[{d:oggi(0,9),w:1,s:0},{d:oggi(0,2),w:1,s:1},{d:oggi(0,1),w:1,s:2}]}),'vl-resp':JSON.stringify({v:1,log:[{d:oggi(0,1),k:'basso',t:120},{d:oggi(0,1),k:'s',t:14.2,sd:1,dr:0},{d:oggi(0,90),k:'basso',t:60}]}),'vl-days':JSON.stringify({[oggi(0,2)]:{v:300,x:1,h:0,n:{60:9},dv:0,dt:0,es:140,en:2}}),...x});
const studente=async(st,docs=DOCS(),fb={})=>{const f=Object.assign(fakeFb({user:AS('s1'),docs}),fb),o=withFb(f,st),b=o.before;o.before=w=>{b(w);w.setTimeout(()=>{w.VoiceLoud.setClock(()=>new w.Date(2027,0,20,18));w.VL_AUTH.attesa=10},0)};const p=await open(o);await p.wait(60);p.click('ar-studio');return{f,p}};
const cond=p=>JSON.parse(p.w.localStorage.getItem('vl-cond'));
test('condivisi: senza consenso non parte nulla; col consenso partono solo esercizi, mai obiettivo, Voice test o note',async()=>{
  const{f,p}=await studente(stuSt());assert.equal(shown(p,'shp'),true);assert.match(p.text('shst'),/Anna.*non vede nulla/);assert.match(p.text('shn'),/Mai registrazioni/);assert.match(p.text('shyes'),/Acconsento.*Anna/);
  p.w.VoiceLoud.pn.plan;p.w.dispatchEvent(new p.w.Event('vl-fatto'));await p.wait(50);assert.equal(f.docs[PK],undefined,'nulla prima del consenso');
  p.click('shyes');await p.wait(40);const d=f.docs[PK];assert.deepEqual(Object.keys(d).sort(),['agg','dati','dev','ins']);assert.equal(d.ins,'i1');
  assert.deepEqual(JSON.parse(d.dati),{v:1,p:{w:8,g:4,n:1},g:[{d:oggi(0,1),s:2,w:1,r:134,b:14.2},{d:oggi(0,2),s:1,w:1,x:2,m:70},{d:oggi(0,9),s:0,w:1}]},'niente più vecchio di 8 settimane e nessun altro dato');
  assert.match(p.text('shst'),/arrivano a Anna.*Ultimo invio/);assert.equal(p.$('shyes').hidden,true);done(p)});
test('condivisi: una sessione segnata dopo il consenso parte da sola, una volta; togliendola sparisce anche online',async()=>{
  const{f,p}=await studente(stuSt());p.click('shyes');await p.wait(40);const n=f.sets;p.d.querySelector('[data-act=piano]').click();
  p.d.querySelector('#pnout [data-s="1"]').click();await p.wait(60);assert.equal(JSON.parse(f.docs[PK].dati).g[0].d,oggi());assert.equal(f.sets,n+1);
  p.w.dispatchEvent(new p.w.Event('vl-fatto'));await p.wait(50);assert.equal(f.sets,n+1,'uguale a prima: nessun invio');
  p.click('pnundo');await p.wait(60);assert.equal(JSON.parse(f.docs[PK].dati).g[0].d,oggi(0,1));done(p)});
test('condivisi: smettere cancella i dati online, anche durante un invio o dopo un errore di rete',async()=>{
  let{f,p}=await studente(stuSt());p.click('shyes');await p.wait(40);let free;f.slow=new Promise(r=>free=r);p.w.VoiceLoud.rs;p.w.localStorage.setItem('vl-cond',JSON.stringify({...cond(p),last:'x'}));
  p.w.dispatchEvent(new p.w.Event('vl-fatto'));await p.wait(40);p.click('shno');free();await p.wait(60);assert.equal(f.docs[PK],undefined,'un invio in corso non ricrea i dati');assert.equal(cond(p),null);assert.match(p.text('shm'),/ho cancellato/);assert.equal(p.$('shyes').hidden,false);done(p);
  ({f,p}=await studente(stuSt()));p.click('shyes');await p.wait(40);f.prFail='unavailable';p.click('shno');await p.wait(40);assert.ok(f.docs[PK]);assert.match(p.text('shm'),/Non ho potuto cancellare/);assert.match(p.text('shst'),/fermata/);
  f.prFail=null;p.w.dispatchEvent(new p.w.Event('online'));await p.wait(60);assert.equal(f.docs[PK],undefined);assert.equal(cond(p),null);done(p)});
test('condivisi: se cambia insegnante il consenso non passa al nuovo',async()=>{
  const D=DOCS();D[PK]={ins:'i1',dev:'z',agg:1,dati:'{}'};D.s1.ins='i2';D.s1.insNome='Bruno';const{f,p}=await studente(stuSt({'vl-cond':JSON.stringify({u:'s1',ins:'i1',dev:'z'})}),D);
  assert.equal(f.docs[PK],undefined);assert.equal(cond(p),null);assert.match(p.text('shyes'),/Bruno/);assert.match(p.text('shm'),/insegnante è cambiato/);done(p)});
test('condivisi: tolta altrove non si riattiva da sola; da un altro dispositivo il primo smette di inviare',async()=>{
  for(const x of[null,{ins:'i1',dev:'altro',agg:1,dati:'{"v":1}'}]){const D=DOCS();if(x)D[PK]=x;const{f,p}=await studente(stuSt({'vl-cond':JSON.stringify({u:'s1',ins:'i1',dev:'z'})}),D);assert.deepEqual(f.docs[PK],x||undefined);assert.equal(cond(p),null);assert.equal(p.$('shyes').hidden,false);done(p)}});
test('condivisi: se il database rifiuta lo dice e non resta attiva; senza insegnante il riquadro non c\'è',async()=>{
  let{f,p}=await studente(stuSt(),DOCS(),{prFail:'permission-denied'});p.click('shyes');await p.wait(40);assert.match(p.text('shm'),/Non ho condiviso nulla/);assert.equal(cond(p),null);assert.equal(p.$('shyes').disabled,false);done(p);
  const D=DOCS();D.s1.ins=D.s1.insNome=null;({f,p}=await studente(stuSt(),D));assert.equal(p.$('shp').hidden,true);done(p);({p}=await asRole('i1'));assert.equal(p.$('shp').hidden,true);done(p)});
const dati=(g,p={w:8,g:4,n:2})=>({ins:'i1',dev:'z',agg:Date.now(),dati:JSON.stringify({v:1,p,g})});
const scheda=async(doc,al={uid:'s1'},fb={},who='i1',docs=DOCS())=>{if(doc)docs[PK]=doc;const f=Object.assign(fakeFb({user:AS(who),docs}),fb),o=withFb(f,{'vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Carla',c:1,...al}],les:[]})}),b=o.before;o.before=w=>{b(w);w.setTimeout(()=>w.VoiceLoud.setClock(()=>new w.Date(2027,0,20,18)),0)};
  const p=await open(o);await p.wait(60);p.click('ar-lezioni');p.$('lstud').querySelector('button').click();await p.wait(40);return{f,p}};
test('condivisi: l\'insegnante vede nella scheda il riepilogo della settimana e i giorni',async()=>{
  const{f,p}=await scheda(dati([{d:oggi(0,0),s:2,w:2,r:600,b:15},{d:oggi(0,1),s:2,w:2,x:3,m:80},{d:oggi(0,3),x:1,m:40},{d:oggi(0,8),s:1,w:1,r:60}]));assert.equal(shown(p,'sprg'),true);
  assert.match(p.text('sprx'),/Negli ultimi 7 giorni: 2 sessioni del piano su 4 previste \(2 faticose\), 10 minuti di respiro, 4 esercizi con 70 punti su 100 di media\. Giorni attivi: 3\./);assert.match(p.text('sprx'),/settimana 2 di 8/);assert.match(p.text('sprx'),/due sessioni sono state faticose/);assert.match(p.text('sprx'),/Aggiornato il/);
  const R=[...p.d.querySelectorAll('#sprx tbody tr')].map(r=>[...r.cells].map(c=>c.textContent));assert.deepEqual(R[0],['14/01–20/01','2','10 min','4 (70)']);assert.deepEqual(R[1],['07/01–13/01','1','1 min','–']);
  assert.doesNotMatch(p.w.localStorage.getItem('vl-allievi'),/faticose|"r":600/,'i dati dell\'allievo non si salvano qui');
  f.docs[PK]=dati([]);p.click('sprr');await p.wait(30);assert.match(p.text('sprx'),/nessun esercizio segnato/);delete f.docs[PK];p.click('sprr');await p.wait(30);assert.match(p.text('sprx'),/non condivide ancora/);done(p)});
test('condivisi: consenso mancante, rete assente e dati inventati hanno ognuno il suo messaggio',async()=>{
  let{f,p}=await scheda(null,{uid:'s1'},{prFail:'permission-denied'});assert.match(p.text('sprx'),/deve ancora darti il consenso/);assert.doesNotMatch(p.text('sprx'),/Firebase/);f.prFail='unavailable';p.click('sprr');await p.wait(30);assert.match(p.text('sprx'),/controlla la connessione/);done(p);
  ({p}=await scheda({...dati([]),dati:'<img src=x>'}));assert.match(p.text('sprx'),/non sono leggibili/);const c=p.w.VoiceLoud.pr.clean;
  assert.deepEqual(JSON.parse(JSON.stringify(c(JSON.stringify({p:{w:99,g:1,n:1},g:[{d:'2027-01-20',s:'<b>',r:-1,x:3,z:1},{d:'<img>',s:1},{d:'2027-01-20',s:1},null]})))),{v:1,p:null,g:[{d:'2027-01-20',x:3}]});assert.equal(c('null'),null);done(p);
  ({p}=await scheda(null,{uid:'via'}));assert.match(p.text('sprx'),/Non risulta tra gli studenti/);done(p)});
test('condivisi: una scheda creata a mano si collega all\'account dello studente, senza perdere nulla',async()=>{
  const{p}=await scheda(dati([{d:oggi(0,0),s:1,w:1}]),{pn:PIANO});assert.match(p.text('sprx'),/collega questa scheda/);assert.match(p.text('sprs'),/Carla/);p.click('sprb');await p.wait(40);
  const a=JSON.parse(p.w.localStorage.getItem('vl-allievi')).al;assert.equal(a.length,1);assert.equal(a[0].uid,'s1');assert.equal(a[0].pn.ob,PIANO.ob);assert.match(p.text('sprx'),/1 sessione del piano/);assert.equal(p.$('sprl').hidden,true);done(p)});
test('condivisi: rimuovendo un utente si cancellano anche i suoi progressi; se non riesce l\'utente si rimuove lo stesso',async()=>{
  for(const x of[null,'permission-denied']){const D=DOCS();D[PK]=dati([]);const{f,p}=await asRole(OK_UID,D);f.prFail=x;p.click('ubtn');await p.wait(30);fld(p,'s1','del').click();fld(p,'s1','del').click();await p.wait(40);assert.equal(f.docs.s1,undefined);assert.equal(!!f.docs[PK],!!x);done(p)}});

// --- Voice test ---
const hz=m=>440*2**((m-69)/12);
const prof=(sex,lo,hi,o={})=>({v:1,sex,young:!!o.young,old:o.old||[],R:{bassa:{n:lo,d:1},alta:{n:hi,d:1},...(o.hl?{leggera:{n:o.hl,d:1}}:{}),...(o.pas?{pas:{n:o.pas,j:3,d:1}}:{}),...(o.vtl?{parla:{n:46,vtl:o.vtl,d:1}}:{}),...o.R}});
const vst=(...a)=>({'vl-voce':JSON.stringify(prof(...a))});
const pick=(p,id,v)=>{const e=p.$(id);if(e.type==='checkbox')e.checked=v;else e.value=v;e.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
const vtwait=async(p,f,ms=15000)=>{for(let i=0;i<ms/50;i++){if(f())return true;await p.wait(50)}return false};
// Cantante finto: segue la nota suonata finché resta nella sua estensione, poi tace.
function singer(p,lo,hi,o={}){const V=p.w.VoiceLoud;let last=null;return setInterval(()=>{const v=V.vt.run;if(!v||v.ph!=='va'||v.tg==null||v.tg===last)return;last=v.tg;const m=v.tg+(o.off||0);
  p.mic(m>=lo&&m<=hi?voice({f0:hz(m),tilt:-6,amp:.2}):silence())},20)}

test('voice test: chiede il sesso prima di partire e il microfono bloccato ha un messaggio',async()=>{
  const p=await open({mic:'deny'});p.click('tab-test');p.click('vtall');assert.match(p.text('vtmsg'),/scegli il sesso/);assert.equal(p.$('vtrun').hidden,true);
  pick(p,'vtsex','f');assert.equal(p.w.VoiceLoud.vt.own.sex,'f');p.click('vtall');assert.equal(p.$('vtrun').hidden,false);assert.match(p.text('vtst'),/Prova 1 di 9 · Estensione/);assert.equal(p.$('vtsex').disabled,true);
  p.click('vtgo');await p.wait(100);assert.match(p.text('vtmsg'),/serve il microfono/);p.click('vtstop');assert.equal(p.$('vtrun').hidden,true);assert.equal(p.$('vtsex').disabled,false);done(p)});

test('voice test: solo estensione, dalla voce parlata alla nota più alta; esercizi, riscaldamento e Percorso si adattano',async()=>{
  const p=await open(),V=p.w.VoiceLoud,C=V.vt.CFG;C.tone=.05;C.retry=.8;p.click('tab-test');pick(p,'vtsex','m');
  V.vt.STEPS[0].max=3;p.mic(voice({...P.pulita,f0:hz(46)}));p.click('vtest');assert.match(p.text('vtst'),/1 di 4/);p.click('vtgo');
  assert.ok(await vtwait(p,()=>V.vt.run.ph==='fatto'));assert.match(p.text('vtd'),/Parli intorno a La♯1/);p.click('vtgo');
  const s=singer(p,41,65);p.click('vtgo');assert.ok(await vtwait(p,()=>V.vt.run.ph==='fatto',30000),'finisce da solo quando non arriva più voce');
  const lo=V.vt.own.R.bassa.n;assert.ok(lo>=41&&lo<=42,'più bassa '+lo);
  p.click('vtgo');p.click('vtgo');assert.ok(await vtwait(p,()=>V.vt.run.ph==='fatto',40000));const hi=V.vt.own.R.alta.n;assert.ok(hi>=64&&hi<=65,'più alta '+hi);
  p.click('vtgo');p.click('vtskip');clearInterval(s);assert.equal(p.$('vtrun').hidden,true);assert.equal(p.text('vttype'),'Baritono');
  assert.equal(p.$('xstart').value,String(lo+5),'partenza degli esercizi');assert.match(p.text('vtad'),/partenza consigliata/);
  assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-voce')).R.alta.n,hi,'salvato');done(p)});

test('voice test: un\'ottava sbagliata non allarga l\'estensione',async()=>{
  const p=await open(),V=p.w.VoiceLoud,C=V.vt.CFG;C.tone=.05;C.retry=.8;pick(p,'vtsex','m');p.click('tab-test');p.click('vtest');p.click('vtskip');
  const s=singer(p,28,60,{off:-12});p.click('vtgo');assert.ok(await vtwait(p,()=>V.vt.run.ph==='va',2000));assert.ok(await vtwait(p,()=>V.vt.run.ph!=='va',20000));clearInterval(s);
  assert.equal(V.vt.run.ph,'leggi');assert.match(p.text('vtd'),/Non ho sentito abbastanza voce/);assert.equal(p.text('vtgo'),'Riprova');assert.equal(V.vt.own.R.bassa,undefined);done(p)});

test('voice test: tipo di voce per uomini, donne e sesso non detto; in muta o con poca estensione non si sbilancia',async()=>{
  const p=await open(),{type,start,brk}=p.w.VoiceLoud.vt,t=(...a)=>{const T=type(prof(...a));return T&&T[0][0]};
  assert.equal(t('m',37,61),'basso');assert.equal(t('m',41,65),'baritono');assert.equal(t('m',46,70),'tenore');
  assert.equal(t('f',49,68,{hl:73}),'contralto');assert.equal(t('f',53,70,{hl:77}),'mezzo');assert.equal(t('f',57,72,{hl:82}),'soprano');
  assert.equal(t('x',57,72,{hl:82}),'soprano');assert.equal(t('x',37,61),'basso');assert.equal(type(prof('x',45,69)).length,6);
  assert.equal(t('m',41,60),'baritono','un principiante senza acuti non diventa basso');
  const a=type(prof('m',43,67)),b=type(prof('m',43,67,{pas:68}));const ten=L=>L.find(x=>x[0]==='tenore')[1];assert.ok(ten(b)>ten(a),'uno stacco alto sposta verso il tenore');
  assert.equal(type(prof('m',41,65,{young:true})),null);assert.equal(type(prof('m',50,57)),null);
  assert.equal(start(prof('f',57,79)),62);assert.equal(start(prof('m',41,65)),46);
  const gl=(j,n=400)=>Array.from({length:n},(_,i)=>[i*.02,45+i*.05+(j&&i>n/2?j:0)]);
  assert.equal(brk(gl(0)).b,null,'scivolo liscio');const z=brk(gl(4)).b;assert.ok(Math.abs(z.n-55)<=1&&Math.abs(z.d-4)<.6,JSON.stringify(z));assert.equal(brk(gl(12)).b,null,'salto d\'ottava ignorato');done(p)});

test('voice test: la candela misura durata e fermezza, l\'onda la dinamica, i tre colori il timbro',async()=>{
  const p=await open({storage:vst('m',41,65)}),V=p.w.VoiceLoud,C=V.vt.CFG;C.tone=.05;p.click('tab-test');const go=k=>{p.d.querySelector(`#vtres [data-v=${k}]`).click();p.click('vtgo')};
  p.mic(voice({...P.pulita,f0:hz(50)}));go('fiato');await p.wait(4000);p.mic(silence());assert.ok(await vtwait(p,()=>V.vt.run.ph==='fatto',4000));
  let r=V.vt.own.R.fiato;assert.ok(r.t>3&&r.t<4.6,'durata '+r.t);assert.ok(r.st<=5,'ferma '+r.st);assert.match(p.text('vtd'),/molto ferma/);p.click('vtgo');assert.match(p.text('vtres'),/Voce (forte|bilanciata|leggera), /);
  const w=voice({...P.pulita,f0:hz(50),secs:5,amp:.5});for(let i=0;i<w.length;i++)w[i]*=10**(-1.5*Math.abs(2*i/w.length-1));p.mic(w);go('onda');await p.wait(5000);p.click('vtdone');
  r=V.vt.own.R.onda;assert.ok(r&&r.db>=12&&r.db<=30,'dinamica '+JSON.stringify(r));assert.ok(Math.abs(r.dr)<10);p.click('vtgo');
  C.prep=.5;C.col=1.6;const seq=[{...P.pulita,f0:hz(50),tilt:-14},{...P.pulita,f0:hz(50)},{...P.twang,f0:hz(50)}].map(voice);let j=-1;const tm=setInterval(()=>{const v=V.vt.run;if(v&&v.j!==j&&v.j>=0&&v.j<3){j=v.j;p.mic(seq[j])}},20);
  go('col');assert.ok(await vtwait(p,()=>V.vt.run.ph==='fatto',12000));clearInterval(tm);r=V.vt.own.R.col;assert.deepEqual([r.ar,r.sq],[1,1]);assert.match(p.text('vtd'),/3 colori su 3/);done(p)});

test('voice test: l\'eco conta le note intonate e la tendenza a calare',async()=>{
  const p=await open({storage:vst('f',55,76)}),V=p.w.VoiceLoud;V.vt.CFG.tone=.05;p.click('tab-test');
  for(const[off,ok]of[[0,5],[-.4,0]]){let j=-1;const tm=setInterval(()=>{const v=V.vt.run;if(v&&v.ph==='va'&&v.j!==j&&v.j<5){j=v.j;p.mic(voice({...P.pulita,f0:hz(v.tg+off)}))}},15);
    p.d.querySelector('#vtres [data-v=eco]').click();p.click('vtgo');assert.ok(await vtwait(p,()=>V.vt.run.ph==='fatto',20000));clearInterval(tm);assert.equal(V.vt.own.R.eco.ok,ok,JSON.stringify(V.vt.own.R.eco));p.click('vtgo')}
  assert.match(p.text('vtres'),/tendi a calare/);assert.match(p.text('vtres'),/Orecchio: esercizio/);done(p)});

test('voice test: senza voce o fermando il microfono non salva nulla; cambiare tab interrompe',async()=>{
  const p=await open({storage:vst('m',41,65)}),V=p.w.VoiceLoud;V.vt.STEPS[0].max=1;p.click('tab-test');const go=()=>{p.d.querySelector('#vtres [data-v=parla]').click();p.click('vtgo')};
  p.mic(silence());go();assert.ok(await vtwait(p,()=>V.vt.run.ph==='va',2000));assert.ok(await vtwait(p,()=>V.vt.run.ph==='leggi',4000));assert.match(p.text('vtd'),/Non ho sentito/);assert.equal(V.vt.own.R.parla,undefined);
  p.click('vtgo');await p.wait(100);p.click('stop');await p.wait(200);assert.equal(V.vt.run,null);assert.match(p.text('vtmsg'),/microfono si è fermato/);
  go();await p.wait(100);p.click('tab-live');assert.equal(V.vt.run,null);done(p)});

test('voice test: il risultato di un soprano adatta avvisi, limite, riscaldamento, Percorso e laringe; cancellarlo riporta ai valori di partenza',async()=>{
  const p=await open({storage:{...vst('f',57,74,{hl:83,vtl:14.6}),'vl-path':JSON.stringify({v:2,lv:3,done:{}})}}),V=p.w.VoiceLoud;
  pick(p,'xsel','scala8');pick(p,'xstart','62');assert.doesNotMatch(p.text('xinfo'),/Attenzione/);pick(p,'xstart','72');assert.match(p.text('xinfo'),/sopra l'estensione misurata nel Voice test \(La2–Sol♯4\)/);pick(p,'xstart','50');assert.match(p.text('xinfo'),/sotto la nota più bassa/);
  p.mic(silence());p.click('wgo');await p.wait(100);p.click('wnext');assert.match(p.text('wph'),/parti da Fa♯3/,'52 + 14');p.click('wstop');
  assert.match(p.text('plist'),/Belting da La3 in su/);assert.match(p.text('plist'),/Belting da Do4 in su/);assert.equal(V.vt.base(),14.6);
  p.click('vtclr');assert.ok(V.vt.own,'serve la conferma');p.click('vtclr');assert.equal(V.vt.own,null);assert.equal(p.w.localStorage.getItem('vl-voce'),null);assert.match(p.text('plist'),/Belting da Do3 in su/);assert.equal(V.vt.base(),17);done(p)});

test('voice test: la calibrazione della laringe fatta a mano vince sul test; il test rifatto si confronta col precedente',async()=>{
  const p=await open({storage:{...vst('m',41,66,{vtl:16.2,old:[{d:1,lo:43,hi:64}]}),'vl-base':'18'}});assert.equal(p.w.VoiceLoud.vt.base(),18);assert.match(p.text('vtold'),/4 semitoni in più/);done(p)});

test('voice test in lezione: ogni allievo ha il suo risultato, quello del proprietario non cambia e non si usa',async()=>{
  const own=prof('m',41,65),st={'vl-voce':JSON.stringify(own),'vl-area':'lezioni','vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1},{id:2,n:'Luca',c:1}],les:[]})};
  const p=await open({storage:st}),V=p.w.VoiceLoud;assert.equal(V.vt.prof,null);assert.match(p.text('vtwho'),/Canta: Anna/);
  V.vt.STEPS[0].max=2.5;p.click('tab-test');pick(p,'vtsex','f');p.mic(voice({...P.pulita,f0:hz(55)}));const xs=p.$('xstart').value;p.click('vtest');p.click('vtgo');assert.ok(await vtwait(p,()=>V.vt.run.ph==='fatto',6000));
  p.click('vtstop');const al=JSON.parse(p.w.localStorage.getItem('vl-allievi')).al;assert.ok(Math.abs(al[0].vt.R.parla.n-55)<.3);assert.equal(al[1].vt,undefined);
  assert.equal(p.w.localStorage.getItem('vl-voce'),JSON.stringify(own));assert.equal(p.$('xstart').value,xs);
  pick(p,'lsel','2');assert.match(p.text('vtwho'),/Luca/);assert.equal(p.text('vtres'),'');p.click('ar-studio');assert.equal(p.text('vttype'),'Baritono');done(p)});

test('voice test in lezione: i compiti partono da una nota adatta all\'allievo',async()=>{
  const st={'vl-area':'lezioni','vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1,vt:prof('f',57,74,{hl:83})}],les:[{id:5,al:1,recs:[],marks:[],hw:{g:'',x:[],m:null}}]})};
  const p=await open({storage:st});p.d.querySelector('#lpast [data-l]').click();assert.equal(p.d.querySelector('#hwx [data-f=st]').value,'62');done(p)});

test('voice test: le note alte cantate con spinta non diventano il limite degli esercizi, ma contano per il tipo',async()=>{
  const q=prof('m',41,66);q.R.alta.str=64;const p=await open({storage:{'vl-voce':JSON.stringify(q)}});assert.match(p.text('vtad'),/limite Re♯3/);assert.match(p.text('vtres'),/Da Mi3 in su sentivo spinta/);
  assert.equal(p.w.VoiceLoud.vt.note(1),62);assert.equal(p.text('vttype'),'Baritono');done(p)});

// --- Piano di lavoro ---
// Risultati completi di un Voice test. forte: suono ricco e spinta in alto; leggera: suono morbido e voce piena che si ferma presto.
const pnR=(t,o={})=>{const d=1;return{parla:{n:46,vtl:17,d},bassa:{n:41,d},alta:{n:65,...(t==='forte'?{str:63}:{}),d},leggera:{n:72,d},pas:{n:61,j:4,d},fiato:{t:11,st:28,...{forte:{h:-7,sf:-9},leggera:{h:9,sf:-26},bilanciata:{h:4,sf:-19}}[t],cl:.95,vib:0,d},onda:{db:12,dr:0,d},eco:{c:30,ok:2,b:-20,d},col:{ar:1,sq:0,ds:2,d},...o}};
const pnP=(t,o={},x={})=>({v:1,sex:'m',young:false,R:pnR(t,o),old:[],...x});
const pnOwn=(t,o)=>({'vl-voce':JSON.stringify(pnP(t,o))});
const pnSt=(...L)=>({'vl-allievi':JSON.stringify({v:1,al:L,les:[]})});

test('piano: riconosce voce forte, leggera e bilanciata, dice da cosa, e con segnali opposti lascia decidere l\'orecchio',async()=>{
  const p=await open(),w=p.w.VoiceLoud.vt.weight;for(const t of['forte','leggera','bilanciata'])assert.equal(w(pnP(t)).k,t);
  assert.equal(w(prof('m',41,65)),null,'senza la candela non si sbilancia');assert.equal(w(pnP('forte',{},{young:true})).k,'bilanciata','voce in crescita');
  const m=w(pnP('forte',{fiato:{t:9,st:20,h:5,sf:-25,cl:.95,vib:0,d:1}}));assert.equal(m.sure,false);assert.ok(w(pnP('leggera')).sure);
  // Misure vere (tests/data/forte-leggera.json) riportate a come suonano da un telefono. Con le soglie di prima i belting "forti" erano 2 su 20.
  const F=require('./data/forte-leggera.json'),[dh,ds]=F.telefono,k=(h,sf)=>{const x=w(pnP('bilanciata',{fiato:{t:12,st:10,h,sf,cl:.97,vib:0,d:1}})).L[0][0];return x>=.35?'forte':x<=-.35?'leggera':'bilanciata'};
  const n=(L,t,a=dh,b=ds)=>L.filter(([h,sf])=>k(h+a,sf+b)===t).length;
  assert.ok(n(F.belting,'forte')>=16&&n(F.belting,'leggera')<=1,'belting');assert.ok(n(F.soffiata,'leggera')>=15&&n(F.soffiata,'forte')<=1,'soffiata');
  assert.equal(n(F.verifica.normale,'leggera',0,0),0,'altri cantanti, voce normale');assert.ok(n(F.verifica.soffiata,'leggera',0,0)>=4,'altri cantanti, soffiata');
  for(const t of['forte','leggera'])assert.ok(n(F.normale,t)<=F.normale.length/2,'voce normale quasi sempre '+t);
  // Chi inizia e riceve una breve lezione: la voce si rinforza almeno in qualcuno, quindi il giudizio non è uguale per tutti.
  assert.ok(n(F.principianti.dopo,'bilanciata',0,0)>=2);done(p)});

test('piano: cantando piano la voce risulta leggera, quindi la candela e il piano avvisano di cantare a voce piena',async()=>{
  const p=await open({storage:pnOwn('leggera')});assert.match(p.w.VoiceLoud.vt.STEPS.find(s=>s.k==='fiato').d,/a voce piena, non sottovoce/);p.click('ar-studio');p.d.querySelector('#m-al [data-act=piano]').click();
  assert.match(p.text('pnneed'),/rifalla a voce piena/);p.click('pnmk');assert.match(p.text('pnpiano'),/rifalla a voce piena/);done(p);
  const q=await open({storage:pnOwn('forte')});q.click('ar-studio');q.d.querySelector('#m-al [data-act=piano]').click();assert.doesNotMatch(q.text('pnneed'),/rifalla/);q.click('pnmk');assert.equal(q.$('pnpiano'),null);done(q)});

test('voice test: uno scivolo veloce non è uno stacco, uno stacco vero sì, e sotto la nota più bassa è solo rumore',async()=>{
  const p=await open(),V=p.w.VoiceLoud.vt,mk=(dt,f,T)=>Array.from({length:Math.floor(T/dt)},(_,i)=>[i*dt,f(i*dt)]);
  for(const dt of[.05,1/60]){for(const T of[.25,.4,.6,1]){const f=t=>45+12*Math.min(1,Math.max(0,(t-.6)/T));assert.equal(V.brk(mk(dt,f,2.4)).b,null,'scivolo in '+T+' s, passo '+dt)}
    const z=V.brk(mk(dt,t=>45+3*t+(t>1.5?4:0),3)).b;assert.ok(z&&Math.abs(z.d-4)<.8&&Math.abs(z.n-49)<=1,'stacco, passo '+dt+' '+JSON.stringify(z))}
  // Scivolo vero di un principiante (SingBAP, INEX-5), un valore ogni 0,05 s: un'ottava in meno di mezzo secondo, senza stacchi.
  const g=[53,53,53,54,54,55,56,58,60,62,63,63,64,65,65,65,65,65,65,64,63,60,58,57,55,54,54,53,53];assert.equal(V.brk(g.map((m,i)=>[i*.05,m])).b,null);
  const s=mk(.05,t=>t<.5?(t<.25?34:38):45+4*t,3),st=V.STEPS.find(x=>x.k==='pas');assert.equal(V.calc(st,{s},41).r.n,null);done(p)});

test('voice test: senza sesso indicato lo stacco non fa vincere le voci femminili',async()=>{
  const p=await open(),P=prof('x',45,65);P.R.pas={n:53,j:3,d:1};assert.match(p.w.VoiceLoud.vt.type(P)[0][0],/tenore|baritono/);done(p)});


test('piano: senza test, o con prove mancanti, dice cosa serve e porta al Voice test',async()=>{
  const p=await open();p.click('ar-studio');p.d.querySelector('#m-al [data-act=piano]').click();assert.equal(p.text('atit'),'Piano di lavoro');assert.match(p.text('pnneed'),/Prima serve il Voice test/);assert.equal(p.$('pnform').hidden,true);
  p.click('pntest');assert.equal(p.w.VoiceLoud.tab,'test');p.click('back');await p.wait(60);assert.equal(p.w.VoiceLoud.tab,'piano');done(p);
  const q=await open({storage:vst('m',41,65)});assert.match(q.text('pnneed'),/manca questa prova: La candela/);assert.equal(q.w.VoiceLoud.pn.plan,null);done(q)});

test('piano: ogni durata, tipo e voce dà settimane complete, con note dentro l\'estensione misurata',async()=>{
  const p=await open(),V=p.w.VoiceLoud,N=V.pn,voci=[['m',37,61,66],['m',41,65,72],['m',48,72,79],['f',53,70,77],['f',57,74,86],['x',45,54,57]];
  for(const[sx,lo,hi,hl]of voci)for(const t of['forte','leggera','bilanciata'])for(const w of[4,8,12])for(const y of[false,true]){
    const R=pnR(t,{bassa:{n:lo,d:1},alta:{n:hi,d:1},leggera:{n:hl,d:1},pas:{n:hi-1,j:3,d:1}}),P={w,g:4,t,sx,y,ob:'',R,log:[]},W=N.build(P),top=Math.max(hi,hl);
    assert.equal(W.length,w);assert.equal(W[w-1].test,'tutto');assert.equal(new Set(W.map(x=>x.f)).size,4,'quattro fasi');assert.equal(new Set(W.map(x=>x.foc)).size,w,'ogni settimana ha il suo tema');
    for(const x of W){assert.ok(x.br.length>=2&&x.voc.length>=3&&x.why&&x.goal&&x.song,'settimana completa');assert.ok(x.m>=12&&x.m<=35,'minuti '+x.m);assert.ok(!/undefined|null|NaN/.test(JSON.stringify(x,(k,v)=>v===undefined?'undefined':v)),'testi interi');
      for(const v of x.voc)if(v.k){const s=Math.max(...V.EXS[v.k][1]);assert.ok(v.st>=lo&&v.st+s<=top,`${sx} ${lo}-${hi} ${v.key}: ${v.st}+${s}`);if(v.key!=='ng')assert.ok(v.st+s<=Math.max(hi,hl-3),v.key+' troppo alto');if(y)assert.equal(v.up,false,'voce in crescita: niente salite')}}}
  const keys=t=>N.build({w:8,g:4,t,sx:'m',R:pnR(t),log:[]}).flatMap(x=>x.voc.map(v=>v.key));assert.ok(keys('forte').includes('gu')&&!keys('forte').includes('bab'));assert.ok(keys('leggera').includes('bab')&&!keys('leggera').includes('gu'));
  assert.deepEqual([...N.weak(pnR('forte'))],['eco','ng','ferma','onda','gne']);done(p)});

test('piano: creato dal Voice test mostra stato, percorso e traguardi; Inizia apre l\'esercizio pronto e Indietro torna al piano',async()=>{
  const p=await open({storage:pnOwn('forte')}),N=p.w.VoiceLoud.pn;p.mic(silence());p.click('ar-studio');assert.equal(p.text('mpn'),'Da creare, il test è pronto');p.d.querySelector('#m-al [data-act=test]').click();p.click('vtpn');assert.equal(p.w.VoiceLoud.tab,'piano');assert.match(p.text('pnneed'),/risulta forte/);
  p.$('pnob').value='Cantare <b>piano</b>';pick(p,'pnw','4');p.click('pnmk');assert.equal(p.text('pnty'),'Forte');assert.equal(p.d.querySelectorAll('.pnw').length,4);assert.match(p.text('pnev'),/spinta da Re♯3/);assert.match(p.text('pnobt'),/<b>piano<\/b>/);
  assert.match(p.text('pnres'),/Alla fine delle 4 settimane/);assert.match(p.d.querySelector('.pnt [data-k=spinta]').textContent,/libera fino a Fa3/);assert.match(p.d.querySelector('.pnt [data-k=eco]').textContent,/2 su 53 su 5/);
  const v=N.build(N.plan)[1].voc,i=v.findIndex(x=>x.key==='gu');p.d.querySelector(`[data-w="2"] [data-v="${i}"]`).click();await p.wait(150);
  assert.equal(p.w.VoiceLoud.tab,'allena');assert.equal(p.w.VoiceLoud.ex.p.st,v[i].st);assert.equal(p.w.VoiceLoud.ex.up,true);p.click('back');await p.wait(80);assert.equal(p.w.VoiceLoud.tab,'piano');assert.equal(p.w.VoiceLoud.ex,null,'esercizio fermato');assert.equal(p.$('stop').hidden,true,'microfono fermato');
  p.d.querySelector('[data-w="1"] [data-b=basso]').click();assert.equal(p.w.VoiceLoud.tab,'resp');assert.equal(p.text('rst'),'Respiro basso');p.click('back');await p.wait(80);assert.equal(p.w.VoiceLoud.tab,'piano');assert.equal(p.w.VoiceLoud.rs.run,null);
  p.click('back');await p.wait(60);assert.equal(p.w.VoiceLoud.scr,'menu');assert.match(p.text('mpn'),/Settimana 1 di 4, voce forte/);
  p.d.querySelector('#m-al [data-act=piano]').click();p.click('pndel');assert.ok(N.plan,'serve la conferma');p.click('pndel');assert.equal(N.plan,null);assert.equal(p.w.localStorage.getItem('vl-piano'),null);done(p)});

test('piano: le sessioni fanno avanzare le settimane, una al giorno; due faticose di fila alleggeriscono',async()=>{
  const p=await open({storage:pnOwn('leggera')}),V=p.w.VoiceLoud,N=V.pn;let g=1;V.setClock(()=>new Date(2027,0,g,18));const s=i=>p.d.querySelector(`#pnout [data-s="${i}"]`).click();
  pick(p,'pnw','4');pick(p,'png','3');p.click('pnmk');s(1);s(0);assert.equal(N.plan.log.length,1,'un giorno conta una volta');assert.equal(N.plan.log[0].s,0);p.click('pnundo');assert.equal(N.plan.log.length,0);
  s(1);g=2;s(1);g=5;s(1);assert.equal(N.week,2);assert.match(p.text('pnmsg'),/Settimana 1 completata/);
  const a=N.build(N.plan)[1].voc[1];g=6;s(2);g=7;s(2);assert.match(p.text('pnmsg'),/Due sessioni faticose/);const b=N.build(N.plan)[1].voc[1];assert.ok(b.st<a.st&&!b.up);
  for(g=8;g<30&&N.week<=4;g++)s(1);assert.equal(N.week,5);assert.match(p.text('pnmsg'),/Rifai il Voice test/);done(p)});

test('piano: il Voice test rifatto si confronta con la partenza',async()=>{
  const d=Date.now(),R=pnR('leggera'),pl={v:1,d:d-5e9,w:4,g:3,t:'leggera',sx:'m',y:false,ob:'',R,log:[]},new1={...R,fiato:{t:14,st:12,h:4,sf:-19,cl:.97,vib:0,d},eco:{c:12,ok:5,b:0,d}};
  const p=await open({storage:{'vl-piano':JSON.stringify(pl),'vl-voce':JSON.stringify(pnP('leggera',new1))}});assert.match(p.text('pnres'),/Dopo il nuovo test: [34] traguardi raggiunti/);
  assert.match(p.d.querySelector('.pnt [data-k=fiato]').textContent,/✓ 14 s/);assert.match(p.d.querySelector('.pnt [data-k=eco]').textContent,/✓ 5 su 5/);assert.match(p.d.querySelector('.pnt [data-k=alta]').textContent,/–$/,'prova non rifatta');done(p)});

test('piano in Insegno: sta nella scheda dell\'allievo, l\'insegnante può cambiare il tipo e i dati del proprietario non cambiano',async()=>{
  const own=pnOwn('forte'),p=await open({storage:{...own,'vl-xopt':'{"k":"arp"}',...pnSt({id:1,n:'Anna',c:1,vt:pnP('leggera')},{id:2,n:'Luca',c:1})}});p.click('ar-lezioni');p.d.querySelector('[data-al="1"]').click();p.click('spn');assert.match(p.text('pnwho'),/Anna/);
  pick(p,'pnt','bilanciata');p.click('pnmk');assert.equal(p.text('pnty'),'Bilanciata');assert.match(p.text('pnov'),/aveva proposto "leggera"/);p.mic(silence());p.d.querySelector('[data-w="1"] [data-v="0"]').click();await p.wait(100);
  const al=JSON.parse(p.w.localStorage.getItem('vl-allievi')).al;assert.equal(al[0].pn.t,'bilanciata');assert.equal(al[1].pn,undefined);assert.equal(p.w.localStorage.getItem('vl-piano'),null);assert.equal(p.w.localStorage.getItem('vl-xopt'),'{"k":"arp"}');assert.equal(p.w.localStorage.getItem('vl-voce'),own['vl-voce']);
  p.click('back');await p.wait(80);p.click('back');await p.wait(60);p.click('back');await p.wait(60);p.d.querySelector('[data-al="2"]').click();assert.equal(p.text('spnx'),'Nasce dal Voice test');p.click('spn');assert.equal(p.$('pnout').textContent,'');done(p)});

test('piano: il link porta il piano senza il nome; l\'allievo lo accetta, trova i suoi limiti e non perde nulla di suo',async()=>{
  const p=await open({storage:pnSt({id:1,n:'Annabella',c:1,vt:pnP('leggera')})});p.click('ar-lezioni');p.d.querySelector('[data-al]').click();p.click('spn');p.$('pnob').value='Ritornello';p.click('pnmk');let tx='';p.w.navigator.share=async o=>{tx=o.text};p.click('pnsend');await p.wait(30);
  assert.match(tx,/Settimana 8: /);assert.match(tx,/Obiettivo: Ritornello/);const h=/#piano=[\w-]+/.exec(tx)[0];assert.doesNotMatch(tx+Buffer.from(h.slice(7),'base64url'),/Annabella/);done(p);
  const q=await open();q.w.location.hash=h;q.w.dispatchEvent(new q.w.Event('hashchange'));await q.wait(50);assert.equal(q.w.VoiceLoud.tab,'piano');assert.equal(q.w.location.hash,'');assert.equal(q.$('pnin').hidden,false);assert.equal(q.w.VoiceLoud.pn.plan,null,'prima si accetta');
  q.click('pnyes');assert.equal(q.w.VoiceLoud.pn.plan.t,'leggera');assert.equal(q.w.VoiceLoud.vt.own.R.alta.n,65);assert.match(q.text('pnres'),/Alla fine delle 8 settimane/,'il test ricevuto non vale come nuovo');assert.equal(q.w.localStorage.getItem('vl-pianoin'),null);done(q);
  const o=pnOwn('forte'),r=await open({storage:o});r.w.location.hash=h;r.w.dispatchEvent(new r.w.Event('hashchange'));await r.wait(50);r.click('pnyes');assert.equal(r.w.localStorage.getItem('vl-voce'),o['vl-voce'],'il test di chi lo ha già resta');done(r)});

test('piano: un link rovinato o con valori inventati non entra nell\'app',async()=>{
  const p=await open(),N=p.w.VoiceLoud.pn,e=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),ok={w:8,g:4,t:'forte',sx:'m',y:0,ob:'',R:pnR('forte')};assert.ok(N.parse(e(ok)));
  for(const x of[{...ok,w:400},{...ok,t:'__proto__'},{...ok,R:null},{...ok,R:{...ok.R,bassa:{n:'<img src=x>'}}},{...ok,R:{...ok.R,fiato:{t:9}}},5,null])assert.equal(N.parse(e(x)),null,JSON.stringify(x).slice(0,60));
  const z=N.parse(e({...ok,ob:'<img src=x onerror=1>',R:{...ok.R,eco:{c:'<b>',ok:2,b:0},altro:{n:1}}}));assert.equal(z.R.eco,undefined);assert.equal(z.R.altro,undefined);
  p.w.location.hash='#piano=abc';p.w.dispatchEvent(new p.w.Event('hashchange'));await p.wait(50);assert.match(p.text('pnmsg'),/non è valido/);assert.equal(p.$('pnin').hidden,true);done(p)});

test('piano: la stampa apre tutte le settimane e poi le richiude',async()=>{
  const p=await open({storage:pnOwn('bilanciata')});p.click('pnmk');let n=0;p.w.print=()=>{n=p.d.querySelectorAll('.pnw[open]').length;assert.ok(p.d.documentElement.classList.contains('pnp'))};p.click('pnpr');assert.equal(n,8);p.w.dispatchEvent(new p.w.Event('afterprint'));assert.equal(p.d.querySelectorAll('.pnw[open]').length,1);assert.ok(!p.d.documentElement.classList.contains('pnp'));
  p.click('pnedit');assert.equal(p.$('pnnew').hidden,false);assert.ok(p.w.VoiceLoud.pn.plan,'il piano resta finché non se ne crea uno nuovo');p.click('pnback');assert.equal(p.$('pnnew').hidden,true);done(p)});

// --- Respiro ---
// Soffio finto: rumore acuto (una "s"), eventualmente con il volume che cala di drop dB o con una voce sotto (una "z").
function soffio({secs=1,amp=.05,drop=0,voce=null}={}){const n=48000*secs,x=voce?voice({...P.pulita,f0:voce,secs,amp:.15}):new Float32Array(n);let q=0,s=1;for(let i=0;i<n;i++){s=(s*16807)%2147483647;const r=s/1073741823.5-1;x[i]+=(r-q)*amp*10**(-drop*i/n/20);q=r}return x}
const rsGo=(p,k)=>{p.d.querySelector(`#rsres [data-r=${k}]`).click();p.click('rsgo')};
const rsLog=p=>JSON.parse(p.w.localStorage.getItem('vl-resp')||'{"log":[]}').log;

test('respiro: ogni esercizio guidato ha fasi sensate a ogni livello e la sospensione non supera 7 secondi',async()=>{
  const p=await open(),G=p.w.VoiceLoud.rs.EX.filter(x=>x.plan);assert.equal(G.length,4);
  for(const x of G){let prev=0;for(const l of [0,1,2]){const f=x.plan(l),tot=f.reduce((a,q)=>a+q.n,0);assert.equal(f[0].p,'in');assert.ok(['out'].includes(f.at(-1).p),x.k+' finisce espirando');assert.ok(tot>=30&&tot<=150,x.k+' dura '+tot);
    for(const q of f){assert.ok(['in','su','out','free'].includes(q.p)&&q.n>=1);if(q.p==='su')assert.ok(q.n<=7)}const mx=Math.max(...f.filter(q=>q.p==='out').map(q=>q.n));assert.ok(mx>prev,x.k+': il livello dopo è più lungo');prev=mx}}done(p)});

test('respiro: l\'esercizio guidato funziona senza microfono, segue le fasi, suona ai cambi e si salva solo alla fine',async()=>{
  const p=await open({mic:'none'}),R=p.w.VoiceLoud.rs;R.CFG.beat=.04;p.click('ar-studio');p.d.querySelector('[data-act=resp]').click();assert.equal(p.text('atit'),'Respiro');assert.equal(p.$('main').dataset.tab,'resp');
  const seen=[];p.d.querySelector('#rsres [data-r=sospeso]').click();assert.equal(p.text('rst'),'Inspira, sospendi, espira');assert.match(p.text('rsd'),/non chiudere la gola/);const p0=p.$('rsdia').getAttribute('d');p.click('rsgo');assert.equal(p.wl.req,1,'schermo acceso');
  let mosso=false;for(let i=0;i<400&&R.run&&R.run.ph==='va';i++){const t=p.text('rsph');if(!/^Circa/.test(t)&&seen.at(-1)!==t)seen.push(t);mosso=mosso||p.$('rsdia').getAttribute('d')!==p0;await p.wait(10)}
  assert.equal(R.run.ph,'fatto');assert.deepEqual(seen.slice(0,5),['Preparati','Inspira','Sospendi','Espira','Respira libero']);assert.ok(mosso,'il diaframma si muove');assert.equal(p.st.tones.length,15);
  const L=rsLog(p);assert.equal(L.length,1);assert.equal(L[0].k,'sospeso');assert.equal(L[0].t,57);p.click('rsgo');assert.equal(p.$('rsrun').hidden,true);assert.match(p.text('rsw'),/1 giorno, 1 minuto/);
  p.$('rssnd').checked=false;p.$('rssnd').dispatchEvent(new p.w.Event('change'));p.st.tones.length=0;rsGo(p,'basso');await p.wait(400);assert.equal(p.st.tones.length,0,'suono spento');
  p.click('rsstop');assert.equal(p.$('rsrun').hidden,true);assert.equal(rsLog(p).length,1,'interrotto: non conta');assert.ok(p.wl.rel>=1);done(p)});

test('respiro: il livello cambia le durate e si ricorda; la sessione completa passa da un esercizio all\'altro',async()=>{
  const p=await open(),R=p.w.VoiceLoud.rs;p.click('tab-resp');const t0=p.text('rsall');p.$('rslv').value='2';p.$('rslv').dispatchEvent(new p.w.Event('change'));assert.notEqual(p.text('rsall'),t0);assert.equal(JSON.parse(p.w.localStorage.getItem('vl-ropt')).lv,2);
  R.CFG.beat=.004;p.click('rsall');assert.match(p.text('rsst'),/Passo 1 di 5/);p.click('rsgo');for(let i=0;i<100&&R.run.ph==='va';i++)await p.wait(20);assert.equal(p.text('rsgo'),'Avanti');p.click('rsgo');assert.match(p.text('rsst'),/Passo 2 di 5/);
  p.click('rsskip');p.click('rsskip');p.click('rsskip');assert.equal(p.text('rst'),'La S lunga');p.click('rsskip');assert.equal(R.run,null);assert.match(p.text('rsmsg'),/Sessione finita/);
  const o=await open({storage:{'vl-ropt':'{"lv":2,"snd":false}'}});assert.equal(o.$('rslv').value,'2');assert.equal(o.$('rssnd').checked,false);done(p);done(o)});

test('respiro: la S lunga misura durata e costanza, un rumore breve non conta',async()=>{
  const p=await open(),R=p.w.VoiceLoud.rs;p.click('tab-resp');p.mic(soffio({amp:.0003}));rsGo(p,'s');await p.wait(1300);assert.equal(R.run.m,'via');
  p.mic(soffio());await p.wait(600);p.mic(soffio({amp:.0003}));await p.wait(900);assert.equal(R.run.ph,'va','un soffio di mezzo secondo si ignora');assert.equal(R.run.on,null);
  p.mic(soffio());await p.wait(3200);p.mic(soffio({amp:.0003}));for(let i=0;i<40&&R.run.ph==='va';i++)await p.wait(50);
  const r=rsLog(p)[0];assert.ok(r.t>2.7&&r.t<3.7,'durata '+r.t);assert.ok(r.sd<1.5,'costante '+r.sd);assert.match(p.text('rsd'),/molto costante/);assert.match(p.text('rsres'),/La S lunga · /);done(p)});

test('respiro: il calcolo riconosce il soffio che cala, che cresce e quello irregolare',async()=>{
  const p=await open(),{calc}=p.w.VoiceLoud.rs,s=f=>Array.from({length:400},(_,i)=>[i*.02,f(i*.02),0]);
  let r=calc(s(()=>-40));assert.deepEqual([r.t,r.sd,r.dr],[8,0,0]);r=calc(s(t=>-40-t));assert.ok(r.dr<-3&&r.sd>1.5);r=calc(s(t=>-40+t));assert.ok(r.dr>3);r=calc(s(t=>-40+6*Math.sin(t*5)));assert.ok(r.sd>3&&Math.abs(r.dr)<2);
  assert.equal(calc(s(()=>-40).slice(0,20)).sd,null,'troppo corto per dire se è costante');done(p)});

test('respiro: S e Z alterna le prove e dà il rapporto; una nota al posto della S si riconosce',async()=>{
  const p=await open(),R=p.w.VoiceLoud.rs;R.CFG.min=1;R.CFG.quiet=.3;p.click('tab-resp');p.mic(silence());rsGo(p,'sz');
  const suono=async(x,ms)=>{for(let i=0;i<60&&!(R.run.m==='via');i++)await p.wait(20);p.mic(x);await p.wait(ms);p.mic(silence());const j=R.run.j;for(let i=0;i<60&&R.run.j===j&&R.run.ph==='va';i++)await p.wait(20)};
  await suono(voice({...P.pulita,f0:220}),1600);assert.equal(R.run.ph,'leggi');assert.match(p.text('rsd'),/Ho sentito una nota/);assert.equal(p.text('rsgo'),'Riprova');p.click('rsgo');
  await suono(soffio(),2600);await suono(soffio({voce:200}),1600);await suono(soffio(),1600);await suono(soffio({voce:200}),1300);assert.equal(R.run.ph,'fatto',p.text('rsd'));
  const r=rsLog(p)[0];assert.ok(r.r>1.35&&r.r<2,'rapporto '+JSON.stringify(r));assert.match(p.text('rsd'),/rapporto \d,\d\d/);done(p)});

test('respiro: microfono bloccato, silenzio, microfono fermato e cambio di vista',async()=>{
  const n=await open({mic:'deny'});n.click('tab-resp');rsGo(n,'s');await n.wait(100);assert.match(n.text('rsmsg'),/serve il microfono/);assert.equal(n.$('rsgo').hidden,false);done(n);
  const p=await open(),R=p.w.VoiceLoud.rs;R.CFG.quiet=.1;R.CFG.wait=.4;p.click('tab-resp');p.mic(silence());rsGo(p,'s');await p.wait(1000);assert.match(p.text('rsd'),/Non ho sentito il soffio/);
  R.CFG.wait=15;p.click('rsgo');await p.wait(200);p.click('stop');await p.wait(100);assert.equal(R.run,null);assert.match(p.text('rsmsg'),/microfono si è fermato/);
  rsGo(p,'basso');await p.wait(60);p.click('tab-live');assert.equal(R.run,null,'uscire ferma l\'esercizio');assert.equal(rsLog(p).length,0);done(p)});

test('respiro in Insegno: i progressi vanno nella scheda dell\'allievo, non in quelli del proprietario',async()=>{
  const own=JSON.stringify({v:1,log:[{d:'2026-01-01',k:'s',t:12,sd:1,dr:0}]}),p=await open({storage:{'vl-resp':own,'vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1},{id:2,n:'Luca',c:1}],les:[]})}}),R=p.w.VoiceLoud.rs;R.CFG.beat=.004;
  p.click('ar-lezioni');p.d.querySelector('[data-al="1"]').click();assert.match(p.text('srsx'),/da fare/);p.click('srs');assert.match(p.text('rswho'),/Respira: Anna/);assert.doesNotMatch(p.text('rsres'),/12 s/);
  rsGo(p,'basso');for(let i=0;i<100&&R.run.ph==='va';i++)await p.wait(20);p.click('rsgo');const al=JSON.parse(p.w.localStorage.getItem('vl-allievi')).al;assert.equal(al[0].rs.log.length,1);assert.equal(al[1].rs,undefined);assert.equal(p.w.localStorage.getItem('vl-resp'),own);
  p.click('back');assert.match(p.text('srsx'),/1 giorno negli ultimi 7/);await p.wait(20);p.d.querySelector('#menu [data-up]').click();await p.wait(20);p.d.querySelector('[data-al="2"]').click();assert.match(p.text('srsx'),/da fare/);
  p.click('srs');assert.equal(p.$('rsclr'),null);p.w.VoiceLoud.setArea('studio','resp');assert.match(p.text('rsres'),/La S lunga · 12 s/);p.click('rsclr');assert.ok(p.w.localStorage.getItem('vl-resp'),'serve la conferma');p.click('rsclr');assert.equal(p.w.localStorage.getItem('vl-resp'),null);assert.equal(JSON.parse(p.w.localStorage.getItem('vl-allievi')).al[0].rs.log.length,1);done(p)});

test('respiro in lezione: la prova col microfono non ferma la registrazione della lezione',async()=>{
  const p=await open({storage:{'vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1}],les:[]})}});p.click('ar-lezioni');p.d.querySelector('[data-al="1"]').click();p.mic(silence());p.click('lgo');await p.wait(300);p.click('ltools');p.click('tab-resp');
  const l=p.w.VoiceLoud.lez.les,n=l.recs.length;rsGo(p,'s');await p.wait(200);assert.equal(p.w.VoiceLoud.rs.run.ph,'va');assert.equal(p.$('rec').classList.contains('on'),true,'registrazione ancora in corso');assert.equal(l.recs.length,n);p.click('lend');await p.wait(100);assert.equal(p.w.VoiceLoud.rs.run,null);done(p)});

// --- importazione di audio e video ---
const imp=(p,id,name,o={})=>{const f=Object.assign(new p.w.Blob(['x'],{type:o.type||'audio/mpeg'}));Object.defineProperty(f,'name',{value:name});if(o.size)Object.defineProperty(f,'size',{value:o.size});
  const i=p.$(id);Object.defineProperty(i,'files',{value:[f],configurable:true});i.dispatchEvent(new p.w.Event('change'))},impV=()=>voice({...P.pulita,f0:220});
const impAL=()=>JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1},{id:2,n:'Luca',c:1}],les:[]}),impLes=p=>JSON.parse(p.w.localStorage.getItem('vl-allievi')).les;

// Aspetta che l'analisi completa sia pronta.
const anFine=async p=>{for(let i=0;i<300&&!p.$('anbig');i++)await p.wait(50);assert.ok(p.$('anbig'),'analisi non pronta: '+p.text('anwt')+p.text('anmsg'))};
const cat=(...a)=>{const o=new Float32Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o};


test('importa in Mi alleno: salva col nome del file, si apre, si elimina e viaggia nella copia di sicurezza',async()=>{
  const p=await open();for(const id of['file','sfile','cffile'])for(const t of['audio/*','video/*','.mov','.opus'])assert.ok(p.$(id).accept.split(',').includes(t),id+' '+t);
  p.nextFile(impV());imp(p,'file','<b>prova</b>.mp3');await anFine(p);assert.equal(p.text('ant'),'<b>prova</b>.mp3');assert.equal(p.$('anp').hidden,false,'si apre subito l\'analisi, senza ascoltare');assert.equal(p.st.starts.length,0);p.click('anplay');await p.wait(50);assert.equal(p.text('pbt'),'<b>prova</b>.mp3');assert.equal(p.text('st'),'Analisi registrazione');
  assert.match(p.text('recs'),/<b>prova<\/b>\.mp3 importato il/);assert.match(p.$('recs').querySelector('a').download,/\.mp3$/);
  const c=await p.w.VoiceLoud.backup.make();assert.equal(c.recs[0].nome,'<b>prova</b>.mp3');
  const q=await open();await q.w.VoiceLoud.backup.restore(c);assert.match(q.text('recs'),/prova.*importato il/);done(q);
  p.click('stop');const del=()=>p.$('recs').querySelector('[data-d]').click();del();del();await p.wait(50);assert.match(p.text('recs'),/Nessuna registrazione/);done(p)});

test('importa: file troppo grande, troppo corto o illeggibile non lasciano nulla, e una registrazione in corso non si ferma',async()=>{
  const p=await open();p.nextFile(impV());imp(p,'file','film.mkv',{type:'video/x-matroska',size:4e8});await p.wait(100);assert.match(p.text('immsg'),/troppo grande/);
  p.nextFile(new Float32Array(4800));imp(p,'file','a.wav');await p.wait(100);assert.match(p.text('immsg'),/troppo corto/);
  p.st.decodeFails=true;imp(p,'file','a.amr');await p.wait(100);assert.match(p.text('immsg'),/Non riesco a leggere/);p.st.decodeFails=false;assert.equal(p.$('recs').querySelector('.rrow'),null);
  p.mic(impV());p.click('rec');await p.wait(200);p.nextFile(impV());imp(p,'file','base.mp3');await p.wait(200);assert.match(p.text('immsg'),/Importato: base\.mp3/);assert.match(p.text('rec'),/Ferma/,'continua a registrare');assert.equal(p.$('pb').hidden,true);
  p.click('rec');await p.wait(100);assert.equal(p.$('recs').querySelectorAll('.rrow').length,2);done(p)});

test('importa in Insegno: va all\'allievo scelto all\'inizio, mai ad Aldo, e sparisce con conferma',async()=>{
  const p=await open({storage:{'vl-allievi':impAL()}}),q=s=>p.d.querySelector(s);p.click('ar-lezioni');q('[data-al="1"]').click();
  p.nextFile(impV());imp(p,'sfile','frase <i>.mp4',{type:'video/mp4'});await p.wait(200);let l=impLes(p);assert.equal(l.length,1);assert.equal(l[0].al,1);assert.equal(l[0].recs.length,1);assert.equal(l[0].imp[0].n,'frase <i>.mp4');
  assert.equal(p.w.VoiceLoud.scr,'act');assert.match(p.text('ltit'),/^Audio importato il/);assert.match(p.text('limp'),/frase <i>\.mp4/);q('#limp [data-i]').click();await p.wait(100);assert.equal(p.text('st'),'Analisi registrazione');
  p.w.VoiceLoud.go('stu');assert.match(p.text('lpast'),/audio importato: frase/);
  // Allievo cambiato mentre il file si apre: resta al primo e non si apre la scheda sbagliata.
  imp(p,'sfile','due.mp3');p.$('lsel').value='2';p.$('lsel').onchange();await p.wait(200);l=impLes(p);assert.equal(l.length,2);assert.ok(l.every(x=>x.al===1));assert.equal(p.w.VoiceLoud.scr,'stu');
  p.$('lsel').value='1';p.$('lsel').onchange();q('#lpast [data-l]').click();q('#limp [data-k]').click();await p.wait(30);assert.equal(impLes(p).length,2,'serve la conferma');q('#limp [data-k]').click();await p.wait(50);assert.equal(impLes(p).length,1);assert.equal(p.w.VoiceLoud.scr,'stu');
  p.w.VoiceLoud.setArea('studio');await p.wait(50);assert.match(p.text('recs'),/Nessuna registrazione/);assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-days')||'{}'),{},'niente nei progressi di Aldo');done(p)});

test('importa durante una lezione: si aggiunge alla lezione senza fermarla',async()=>{
  const p=await open({storage:{'vl-allievi':impAL()}});p.click('ar-lezioni');p.d.querySelector('[data-al="1"]').click();p.mic(impV());p.click('lgo');await p.wait(300);
  p.nextFile(impV());imp(p,'file','casa.m4a');await p.wait(200);const l=impLes(p);assert.equal(l.length,1);assert.equal(l[0].imp.length,1);assert.equal(l[0].recs.length,2);assert.match(p.text('limp'),/casa\.m4a/);assert.ok(p.w.VoiceLoud.trk,'la lezione registra ancora');assert.equal(p.$('pb').hidden,true);
  p.click('lend');await p.wait(150);assert.match(p.text('limp'),/casa\.m4a/);assert.equal(impLes(p)[0].recs.length,2);done(p)});

// --- analisi completa ---
test('analisi: estensione, note con durata, punto più alto, frasi e volume di un file noto, senza ascoltarlo',async()=>{
  const p=await open(),n=(m,secs,o={})=>voice({...P.pulita,f0:hz(m),secs,...o});
  p.nextFile(cat(silence(.5),n(48,2),n(52,1),silence(.8),n(57,1.5),silence(.5)));imp(p,'file','scala.mp3');await anFine(p);const o=p.w.VoiceLoud.an.res.o;
  assert.deepEqual([...o.range],[48,57]);assert.deepEqual(Array.from(o.notes,x=>x.n),[57,52,48]);assert.ok(Math.abs(o.notes[2].t-2)<.3,'Do2 '+o.notes[2].t);assert.ok(Math.abs(o.notes[0].a-4.3)<.3,'La2 a '+o.notes[0].a);
  assert.equal(o.ph,2);assert.ok(Math.abs(o.pl[1]-3)<.3);assert.ok(o.dev<=5);assert.equal(o.vib,null);assert.equal(o.noisy,false);assert.ok(Math.abs(o.pk- -14)<1,'picco vero del file: '+o.pk);
  const t=p.text('anout');assert.match(t,/EstensioneDo2–La2/);assert.match(t,/9 semitoni/);assert.match(t,/Più alta: La2/);assert.match(t,/Nessuna distorsione/);assert.equal(p.$('annote').children.length,3);
  assert.equal(p.st.starts.length,0,'nessun ascolto');assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-days')||'{}'),{});
  p.$('anout').querySelector('[aria-label^="Ascolta la nota più alta"]').click();await p.wait(50);assert.ok(Math.abs(p.st.starts[0]-4.2)<.4,'parte da '+p.st.starts[0]);assert.equal(p.$('anp').hidden,false);assert.ok(p.w.VoiceLoud.player.until>4);
  p.d.querySelector('[data-z="0"]')?.click();for(const e of['pointerdown','pointerup'])p.$('can').dispatchEvent(new p.w.MouseEvent(e,{clientX:197,bubbles:true}));p.click('anplay');await p.wait(50);assert.ok(Math.abs(p.st.starts.at(-1)-3.15)<.2,'tocco a metà: '+p.st.starts.at(-1));
  p.$('notaz').value='en';p.$('notaz').dispatchEvent(new p.w.Event('change'));assert.match(p.text('anbig'),/C3–A3/);p.click('anclose');assert.equal(p.$('anp').hidden,true);assert.match(p.text('recs'),/Do2–La2/,'l\'estensione compare anche nell\'elenco');done(p)});

test('riascolto: la nota grande è quella dell\'analisi anche dove dal vivo se ne riconosce un\'altra, e il microfono torna a quella dal vivo',async()=>{
  const p=await open({fileMs:60000}),b=p.w.VoiceLoud;p.nextFile(voice({...P.pulita,f0:hz(59),secs:6}));imp(p,'file','urlo.mp3');await anFine(p);
  const T=b.an.res.t;for(let i=0;i<T.m.length;i++)T.m[i]=i<60?71:null; // come nel caso reale: l'analisi dice 71, dal vivo si riconosce altro
  p.click('anplay');await p.wait(400);assert.equal(p.text('nn'),'Si3');assert.match(p.text('hz'),/^49[34]/);assert.equal(p.text('annow').slice(0,3),p.text('nn'),'lettore e nota grande uguali');assert.equal(Math.round(b.S.m),71);
  p.$('anr').value=4;p.$('anr').dispatchEvent(new p.w.Event('input',{bubbles:true}));await p.wait(300);assert.equal(b.S.voiced,false,'dove l\'analisi non ha una nota');assert.ok(p.$('nn').classList.contains('off'));
  p.click('anclose');p.click('hclose');p.mic(voice({...P.pulita,f0:hz(59)}));p.click('mic');await p.wait(500);assert.equal(Math.round(b.S.m),59);done(p)});

// --- rapporto approfondito (VoiceLoud.rt) ---
const rtFine=async p=>{for(let i=0;i<600&&!p.$('rtq');i++)await p.wait(50);assert.ok(p.$('rtq'),'rapporto pronto: '+p.text('anmsg'))};
const rtDeep=async(p,x,m,o={})=>{const n=Math.floor(x.length/2400),c=(a,b)=>m(((a+.58)*.05)),T={dt:.05,m:Array.from({length:n},(_,i)=>c(i)),db:Array(n).fill(-20),d:Array(n).fill(0)};return p.w.VoiceLoud.rt.deep(Float32Array.from(x),48000,T,new Int16Array(n),['r'],{range:null,...o})};
test('rapporto: rumore, jitter, vibrato, fermezza, deriva e attacchi corrispondono a voci costruite con valori noti',async()=>{
  const p=await open(),v=(o)=>voice({...P.pulita,f0:196,secs:2,...o}),m=()=>55,hzs=f=>{let ph=0;const x=new Float32Array(96000);for(let i=0;i<x.length;i++){ph+=2*Math.PI*hz(f(i/48000))/48000;for(let k=1;k<9;k++)x[i]+=.1/k*Math.sin(k*ph)}return x};
  const pul=await rtDeep(p,v(),m);assert.ok(pul.hnr>30,'pulita '+pul.hnr);assert.ok(pul.jit<.05&&pul.shi<1,JSON.stringify([pul.jit,pul.shi]));assert.equal(pul.n.length,1);assert.ok(pul.n[0].s<=3&&Math.abs(pul.n[0].d)<=5&&Math.abs(pul.n[0].c)<=3);
  // Rumore bianco di potenza nota: 20 dB sotto la voce fa circa 20 dB, 10 sotto circa 10.
  for(const db of[20,10]){const x=v(),e=Math.sqrt(x.reduce((a,b)=>a+b*b,0)/x.length)*10**(-db/20);let z=5;for(let i=0;i<x.length;i++){z=(z*16807)%2147483647;x[i]+=(z/2147483647*2-1)*e*Math.sqrt(3)}const r=await rtDeep(p,x,m);assert.ok(Math.abs(r.hnr-db)<2,db+' dB: '+r.hnr)}
  const j=await rtDeep(p,v({jitter:{cents:40,ms:5}}),m);assert.ok(j.jit>.3,'jitter '+j.jit);
  const w=await rtDeep(p,v({vib:{rate:5.5,cents:60}}),t=>55+.6*Math.sin(2*Math.PI*5.5*t)),g=w.n[0].v;assert.equal(w.n.length,1);assert.ok(g&&Math.abs(g.r-5.5)<.2&&Math.abs(g.e-60)<6,JSON.stringify(g));assert.equal(w.n[0].s,undefined,'con il vibrato la fermezza non si misura');assert.ok(w.jit<.15,'il vibrato non è jitter: '+w.jit);
  const d=await rtDeep(p,hzs(t=>55-.3*t/2),t=>55-.3*t/2);assert.ok(Math.abs(d.n[0].d+25)<8,'cala: '+d.n[0].d);
  // Attacco da sotto: parte due semitoni sotto e arriva in 0,15 s.
  const f=t=>t<.15?53+2*t/.15:55,x=cat(silence(.5),hzs(f)),a=await rtDeep(p,x,t=>t<.5?null:f(t-.5));assert.ok(a.n[0].g<-100,'da sotto: '+JSON.stringify(a.n[0]));const q=await rtDeep(p,cat(silence(.5),v()),t=>t<.5?null:55);assert.ok(Math.abs(q.n[0].g)<15&&q.n[0].r<40,JSON.stringify(q.n[0]));assert.ok(q.fl<=-20);done(p)});

test('rapporto: punti forti e da curare seguono le misure, con il punto da riascoltare',async()=>{
  const p=await open(),G=p.w.VoiceLoud.rt.giudica,n=(a,o)=>({a,t:1,n:57,c:0,...o}),y={hnr:25,spr:-15,f:{x:3},n:[n(0,{s:5}),n(2,{s:8}),n(4,{s:9})]},o={range:[50,62],zone:[52,60],ty:{d:[]},dyn:12,voice:20,dev:5,pl:[0,3]};
  let r=G(y,o);assert.match(r.pro.map(x=>x[0]).join(),/Intonazione precisa.*Note ferme/);assert.equal(r.lav.length,0);assert.match(r.q.join(' '),/Re2 a Re3.*suono è pulito, e mediamente squillante.*senza vibrato/);
  r=G({...y,hnr:8,spr:-25,n:[n(0,{c:45,s:40}),n(2,{c:-30,s:50}),n(4,{c:10,s:30})]},{...o,dev:28,dyn:5,ty:{d:[{k:'dist',p:40}]}});const t=r.lav.map(x=>x[0]).join();assert.match(t,/28 cents.*La2, 45 cents fuori/);assert.match(t,/poco ferme: oscillano di ±40/);assert.match(t,/solo 5 dB/);assert.deepEqual([...r.lav[0][1]],[0,1]);assert.deepEqual([...r.lav[1][1]],[2,1]);assert.match(r.q[1],/ruvido, con distorsione per il 40% del tempo, e scuro/);
  r=G({...y,n:[0,2,4,6].map((a,i)=>n(a,{v:{r:7.5,e:50,d:.2,s:.2},g:i<2?-120:0,r:50}))},o);assert.match(r.lav.map(x=>x[0]).join(),/Vibrato veloce: 7,5.*2 attacchi su 4 arrivano alla nota da sotto/);assert.match(r.q.at(-1),/vibrato in gran parte/);
  r=G({...y,w:[{h:25,d:0,c:5,a:0},{},{h:18,d:0,c:20,a:30}]},o);assert.match(r.lav.map(x=>x[0]).join(),/meno pulito.*da 5 a 20 cents/);done(p)});

test('rapporto: da Mi alleno si sceglie il file e si legge, non conta nei progressi, resta salvato e fa riascoltare',async()=>{
  const p=await open({storage:{'vl-impst':'1'}}),b=p.w.VoiceLoud;let scelto=0;p.click('ar-studio');p.$('rfile').click=()=>scelto++;p.d.querySelector('#m-al [data-act=file]').click();assert.equal(scelto,1);assert.equal(b.scr,'menu');
  p.nextFile(cat(silence(.5),voice({...P.vibrato,secs:3}),silence(.6),voice({...P.pulita,f0:hz(60),secs:2}),silence(.6),voice({...P.distorta,f0:hz(48),secs:2})));imp(p,'rfile','strofa <b>.mp3');await rtFine(p);
  assert.equal(p.$('anv-app').getAttribute('aria-selected'),'true');assert.equal(p.$('anmom').hidden,true);assert.equal(p.$('ansto').checked,false,'può essere la voce di un altro');assert.equal(p.w.localStorage.getItem('vl-imp')||'{}','{}');
  const a=b.an.res,y=a.p,t=p.text('anrt');assert.match(p.text('rtq'),/La voce va da Do2 a Do3/);assert.ok(a.p.e.length>=1);assert.equal(p.$('rttin').children.length,5);assert.match(p.text('rtpsi'),/non una diagnosi.*meno di 10 secondi.*Chi ascolta può immaginare.*Quanto fidarsi/s);p.$('rtpsi').querySelector('.an1 button').click();await p.wait(50);assert.equal(p.$('anv-app').getAttribute('aria-selected'),'true');
  for(const h of['Punti forti','Da curare','Profilo psicologico della voce','Mappa della voce','Timbro medio','Come cambia salendo','Pulizia del suono','Note tenute','Attacchi','Vibrato','Frasi e fiato','Qualità del file'])assert.match(t,new RegExp(h));
  assert.equal(y.f.n,a.o.ph,'stesse frasi del Riepilogo');assert.equal(y.z.length,3);assert.ok(y.z[0].h<y.z[2].h,'la parte distorta è la meno pulita');assert.ok(Math.abs(y.ru[0]-6.7)<1.5,'punto più ruvido a '+y.ru[0]);assert.equal(y.mp.reduce((s,c)=>s+c[2],0),a.t.m.filter(v=>v!=null).length,'nella mappa c\'è tutta la voce');
  assert.equal(p.$('rtn').rows.length,y.n.length+1);assert.equal(p.$('anrt').querySelector('b b'),null,'nome del file senza HTML');p.$('rtn').querySelector('button').click();await p.wait(50);assert.ok(Math.abs(p.st.starts.at(-1)-.4)<.3);assert.equal(p.$('anv-app').getAttribute('aria-selected'),'true');
  // Stampa: si aprono i dettagli, poi tornano chiusi.
  let st=0;p.w.print=()=>{st=[...p.d.querySelectorAll('#anrt details')].every(d=>d.open)&&p.d.documentElement.classList.contains('rtp')};p.click('rtpr');assert.equal(st,true);p.w.dispatchEvent(new p.w.Event('afterprint'));assert.equal(p.d.documentElement.classList.contains('rtp'),false);assert.equal(p.$('anrt').querySelector('details').open,false);
  // Notazione cambiata: il rapporto si riscrive. Riaperto, non si ricalcola.
  p.click('anclose');assert.equal(p.$('histp').hidden,false,'si torna allo Storico, dove il file è salvato');p.$('recs').querySelector('[data-an]').click();await p.wait(20);assert.equal(p.$('anv-rie').getAttribute('aria-selected'),'true');p.click('anv-app');assert.ok(p.$('rtq'),'subito, senza ricalcolo');assert.equal(b.an.res.p,y);done(p)});

test('rapporto: silenzio, scheda chiusa a metà, altre viste durante il calcolo e file di un allievo',async()=>{
  const p=await open({storage:{'vl-allievi':impAL()}}),b=p.w.VoiceLoud;p.click('ar-studio');p.nextFile(silence(3));imp(p,'rfile','muto.mp3');for(let i=0;i<200&&!/non ho sentito una voce/.test(p.text('anout'));i++)await p.wait(50);assert.match(p.text('anout'),/non ho sentito una voce/);p.click('anclose');
  p.nextFile(voice({...P.pulita,secs:4}));imp(p,'file','a.mp3');await p.wait(50);await anFine(p);p.click('anv-app');assert.ok(p.$('rtw0'),'avanzamento');p.click('anv-rie');p.click('anv-app');await rtFine(p);assert.equal(p.d.querySelectorAll('#rtq').length,1);p.click('anclose');
  p.nextFile(voice({...P.pulita,secs:4}));imp(p,'rfile','b.mp3');await p.wait(50);await anFine(p);p.click('anclose');await p.wait(400);assert.equal(b.an.res,null);assert.equal(p.$('anout').innerHTML,'');p.click('hclose');
  b.go('home');p.click('ar-lezioni');assert.equal(p.$('m-al').hidden,true);p.d.querySelector('[data-al="1"]').click();p.nextFile(voice({...P.pulita,secs:3}));imp(p,'sfile','c.mp3');await p.wait(200);p.d.querySelector('#limp [data-an]').click();await anFine(p);p.click('anv-app');await rtFine(p);assert.equal(p.$('ansto'),null);assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-days')||'{}'),{});done(p)});

// --- studio di un brano (VoiceLoud.br) ---
const brP=(o={},x={})=>({v:1,sex:'m',old:[],R:{bassa:{n:41,d:1},alta:{n:65,d:1},...o},...x}),brT=L=>{const m=[],d=[];for(const[n,s,di]of L)for(let i=0;i<Math.round(s/.05);i++){m.push(n);d.push(di?90:0)}return{dt:.05,m,d,db:m.map(()=>-20)}},
  brA=(p,L)=>{const t=brT(L),N={};for(const v of t.m)if(v!=null)N[v]=(N[v]||0)+.05;const k=Object.keys(N).map(Number);return{t,o:{range:[Math.min(...k),Math.max(...k)],notes:k.map(n=>({n,t:N[n],a:0}))}}},brQ=x=>[...x.q].map(q=>q.k);
test('brano: la tonalità consigliata toglie le note fuori zona, sposta la base il meno possibile e vale per voci diverse',async()=>{
  const p=await open(),B=p.w.VoiceLoud.br,v=B.voce(brP()),N=(...a)=>a.map(n=>({n,t:2}));assert.deepEqual([v.lo,v.hi],[41,65]);
  assert.equal(B.tonalita(N(50,55,60),v),0,'comodo: resta originale');assert.equal(B.tonalita(N(50,55,63),v),0,'due semitoni sotto il limite vanno bene');assert.equal(B.tonalita(N(55,60,67),v),-4);
  assert.equal(B.tonalita(N(38,45,50),v),4,'troppo bassa: si alza');assert.equal(B.tonalita(N(67,72,76),v),-13,'una voce acuta si canta un\'ottava sotto');
  const s=B.voce({v:1,sex:'f',R:{bassa:{n:55},alta:{n:72},leggera:{n:81}}});assert.equal(s.hi,78);assert.equal(B.tonalita(N(67,72,76),s),0,'la stessa melodia per un soprano è comoda');assert.equal(B.tonalita(N(43,48,52),s),13);
  assert.equal(B.voce({v:1,sex:'m',R:{bassa:{n:41}}}),null);
  for(const[k,o,b]of[[0,0,0],[-4,0,-4],[6,0,6],[-6,0,-6],[7,1,-5],[-12,-1,0],[-13,-1,-1],[-18,-1,-6],[18,1,6]])assert.deepEqual({...B.parti(k)},{o,b},'k '+k);
  assert.equal(B.nomeK(-1),'Un semitono sotto l\'originale');assert.equal(B.nomeK(-12),'Un\'ottava sotto, nella tonalità originale');assert.equal(B.nomeK(-9),'Un\'ottava sotto, con la base 3 semitoni sopra');done(p)});

test('brano: riconosce acuti, note basse, salti, registro, fiato e distorsione; i ritornelli compaiono una volta sola',async()=>{
  const p=await open(),B=p.w.VoiceLoud.br,S=[null,1],go=(L,o,k=0)=>B.studia(brA(p,L),brP(o),k).P;
  let P=go([[55,1],[60,1],[69,1]]);assert.ok(brQ(P[0]).includes('fuori'));assert.match(P[0].q[0].t,/Arriva a La3, 4 semitoni oltre/);assert.ok(Math.abs(P[0].q[0].at-2)<.06,'punto dell\'acuto');
  assert.ok(brQ(go([[55,1],[60,1],[69,1]],{leggera:{n:72}})[0]).includes('leggera'));assert.ok(brQ(go([[55,1],[63,1],[64,1]],{alta:{n:65,str:62}})[0]).includes('spinta'));
  assert.ok(brQ(go([[55,1],[62,1],[65,1]])[0]).includes('limite'));assert.ok(brQ(go([[45,1],[38,1]])[0]).includes('sotto'));
  assert.ok(brQ(go([[50,.5],[59,.5],[57,.5]])[0]).includes('salto'));assert.equal(go([[50,.5],[55,.5],[57,.5]]).length,0,'una quarta non è un salto difficile');
  assert.ok(!go([[45,.5],[60,.5],[57,.5]]).some(x=>brQ(x).includes('salto')),'oltre l\'ottava è quasi sempre una nota letta male');
  assert.ok(brQ(go([[55,1],[62,1]],{pas:{n:60,j:4}})[0]).includes('registro'));assert.ok(brQ(go([[55,9]],{fiato:{t:10}})[0]).includes('fiato'));assert.equal(go([[55,5]],{fiato:{t:10}}).length,0);assert.ok(brQ(go([[55,2,1]])[0]).includes('distorta'));
  // Strofa facile, poi lo stesso ritornello due volte: un solo passaggio, con l'altro punto indicato.
  const R=[[60,.6],[64,.6],[69,1],[64,.6]];P=go([[50,2],[52,1],S,...R,S,[50,2],S,...R]);assert.equal(P.length,1);assert.equal(P[0].t0,4);assert.deepEqual([...P[0].anche],[10.8]);
  // Una frase di 20 s si divide nella pausa breve, ma il fiato si misura su quella intera.
  P=go([[62,9],[null,.25],[64,9]],{fiato:{t:12}});assert.equal(P.length,2);const f=P.flatMap(x=>[...x.q]).filter(q=>q.k==='fiato');assert.equal(f.length,1);assert.match(f[0].t,/18,3 s/);
  const a=brA(p,[[55,1],[60,1],[69,1]]);assert.ok(!B.studia(a,brP(),null).P.some(x=>brQ(x).includes('fuori')),'nella tonalità consigliata nessuna nota fuori portata');done(p)});

test('brano: esercizi e note da ripetere restano sempre dentro l\'estensione del Voice test',async()=>{
  const p=await open(),B=p.w.VoiceLoud.br,E=p.w.VoiceLoud.EXS,L=[[40,.5],[50,.5],[59,.5],[62,.5],[69,1],[74,.5]];
  for(const o of[{},{leggera:{n:72},pas:{n:60,j:3},fiato:{t:4}},{bassa:{n:48},alta:{n:58}},{bassa:{n:55},alta:{n:79}}])for(const k of[-12,-5,0,5,12]){const s=B.studia(brA(p,L),brP(o),k),top=Math.max(s.v.hi,s.v.leg);
    for(const e of s.E)if(e.k){assert.ok(e.st>=s.v.lo&&e.st+Math.max(...E[e.k][1])<=top,JSON.stringify([o,k,e.key,e.st]))}
    for(const x of s.P){const m=B.melodia(x,s.v,k);if(m)assert.ok(m.n.length<=8&&m.n.every(n=>n>=s.v.lo&&n<=s.v.hi),JSON.stringify([o,k,m]))}}
  const g=B.studia(brA(p,[[55,1],[60,1],[67,1]]),brP({},{young:true}),0).E.find(e=>e.key==='gu');assert.equal(g.up,false,'voce in crescita: niente salite');done(p)});

test('brano: da Mi alleno al file, tonalità provata e ricordata, esercizio con le note del passaggio e ritorno allo studio',async()=>{
  const p=await open({storage:{'vl-voce':JSON.stringify(brP()),'vl-impst':'1'}}),b=p.w.VoiceLoud;let scelto=0;p.click('ar-studio');p.$('rfile').click=()=>scelto++;p.d.querySelector('#m-al [data-act=brano]').click();assert.equal(scelto,1);
  const n=(m,s)=>voice({...P.pulita,f0:hz(m),secs:s});p.nextFile(cat(silence(.3),n(57,.8),n(62,.8),n(69,1),silence(.8),n(50,1.5)));imp(p,'rfile','canzone <b>.mp3');for(let i=0;i<300&&!p.$('brton');i++)await p.wait(50);
  const q=s=>p.$('anbr').querySelector(s),k=()=>b.br.k;assert.equal(p.$('anv-bra').getAttribute('aria-selected'),'true');assert.equal(p.$('ansto').checked,false,'canta un altro: non conta nei progressi');
  const best=k();assert.equal(best,-6);assert.match(p.text('brton'),/Tonalità consigliata.*6 semitoni sotto.*Nell'originale: 1(,1)? s troppo in alto.*imposta −6/s);assert.equal(p.$('brbest').disabled,true);
  for(let i=0;i<6;i++)q('[data-br="+"]').click();await p.wait(20);assert.equal(k(),0);assert.match(p.text('brton'),/stai provando.*Tonalità originale/s);assert.match(p.text('brp'),/1\. A 0:00.*Arriva a La3, 4 semitoni oltre/s);assert.equal(b.an.rec.ton,0);
  q('#brp [data-p]').click();await p.wait(60);assert.ok(b.player.playing,'si ascolta il passaggio');assert.equal(p.$('anv-bra').getAttribute('aria-selected'),'true');p.click('brmap');
  // Notazione cambiata: lo studio si riscrive con la stessa tonalità.
  p.$('notaz').value='en';p.$('notaz').dispatchEvent(new p.w.Event('change'));assert.match(p.text('brp'),/Arriva a A4/);assert.equal(k(),0);
  // Le note del passaggio: La2 Re3 La3, abbassate di 4 semitoni per stare nella zona.
  assert.match(q('.brm').textContent,/F3 A♯3 F4.*4 semitoni più in basso/s);p.mic(silence());p.st.tones.length=0;q('[data-br=mel]').click();await p.wait(1000);assert.equal(b.scr,'act');assert.equal(b.tab,'allena');assert.equal(p.$('anp').hidden,true);assert.equal(b.ex.k,'brano');assert.deepEqual([...b.ex.p.notes].map(x=>x.m),[53,58,65]);assert.ok(Math.abs(p.st.tones[0]-hz(53))<.1,'suona la prima nota');
  assert.equal(p.$('xsel').value,'brano');assert.equal(p.$('xbr').hidden,false);p.click('xbr');for(let i=0;i<40&&!p.$('brton');i++)await p.wait(50);assert.equal(k(),0,'tonalità ricordata');assert.equal(p.$('xbr').hidden,true);assert.equal(b.ex,null,'esercizio fermato');
  // Un esercizio mirato, poi uscendo il pulsante sparisce. Nei compiti l'esercizio del passaggio non compare.
  q('#bre [data-br=es]').click();await p.wait(100);assert.equal(b.ex.k,'scala5');assert.equal(p.$('xbr').hidden,false);p.click('back');await p.wait(80);assert.equal(p.$('xbr').hidden,true);assert.equal(b.ex,null);done(p)});

test('brano: senza Voice test lo chiede, e per un allievo usa la sua voce e non quella del proprietario',async()=>{
  const p=await open(),n=m=>voice({...P.pulita,f0:hz(m),secs:2}),pronto=async q=>{for(let i=0;i<300&&!q.$('anbr')?.firstChild;i++)await q.wait(50)};p.click('ar-studio');p.d.querySelector('#m-al [data-act=brano]').click();p.nextFile(n(57));imp(p,'rfile','a.mp3');await pronto(p);
  assert.match(p.text('brno'),/Prima serve il Voice test.*da La2 a La2/s);p.$('anbr').querySelector('[data-br=test]').click();assert.equal(p.w.VoiceLoud.tab,'test');assert.equal(p.$('anp').hidden,true);done(p);
  const al=JSON.parse(impAL());al.al[0].vt=brP({bassa:{n:55,d:1},alta:{n:79,d:1}},{sex:'f'});const q=await open({storage:{'vl-allievi':JSON.stringify(al),'vl-voce':JSON.stringify(brP())}});q.click('ar-lezioni');q.d.querySelector('[data-al="1"]').click();let c=0;q.$('sbfile').click=()=>c++;q.click('sbr');assert.equal(c,1);
  q.nextFile(cat(n(69),n(72)));imp(q,'sbfile','b.mp3');await pronto(q);assert.equal(q.w.VoiceLoud.br.s.v.lo,55);assert.equal(q.w.VoiceLoud.br.k,0);assert.equal(impLes(q)[0].al,1);assert.equal(q.w.localStorage.getItem('vl-imp')||'{}','{}');done(q)});

// --- prima e dopo ---
// Un brano di note tenute: note in MIDI, sc = cents di errore per nota, k semitoni di trasposizione, secs durata di ogni nota.
const brano=(N,o={})=>cat(silence(.5),...N.flatMap((n,i)=>[voice({...P.pulita,f0:hz(n+(o.k||0)+(o.sc?o.sc[i%o.sc.length]:0)/100),secs:o.secs||.9,seed:i+3}),silence(i%4===3?.7:.12)])),MEL=[48,52,55,53,50,57,55,52,50,48],MALE=[38,-36,30,-40,5,35,-30,40,-34,3],BENE=[4,-5,3,0,-4,5,2,-3,4,-2];
const pdFine=async p=>{for(let i=0;i<600&&(!p.$('pdw').hidden||!p.$('pdout').innerHTML);i++)await p.wait(50);assert.ok(p.$('pdout').innerHTML,'confronto non pronto: '+p.text('pdwt')+p.text('pdm'))};
// Nel simulatore la decodifica non guarda il file: gli audio si danno nell'ordine in cui vengono letti (importo i due, poi il confronto li rilegge).
const pdDue=async(p,a,b)=>{const q=[a,b,a,b];p.nextFile(()=>q.shift());for(const n of['prima.mp3','dopo.mp3']){imp(p,'pdfile',n);await p.wait(60)}p.click('pdgo');await pdFine(p)};
const esiti=p=>Object.fromEntries(Array.from(p.w.VoiceLoud.pd.res.R.v,v=>[v.k,v.e]));

test('prima e dopo: trova il tratto in comune anche in un pezzo, in un\'altra tonalità e a un\'altra velocità, e riconosce un brano diverso',async()=>{
  const p=await open(),b=p.w.VoiceLoud.pd,T=(N,secs=.9,k=0)=>{const m=[];for(const n of N){for(let i=0;i<secs*20;i++)m.push(n+k);m.push(null,null,null)}return{dt:.05,m}};
  let M=await b.allinea(T(MEL),T(MEL));assert.ok(M.same&&M.ok>.95&&M.pa>.95&&M.s===0);
  const lungo=[60,62,59,61,64,...MEL,45,47,43,46];M=await b.allinea(T(lungo),T(MEL));assert.ok(M.same);assert.ok(Math.abs(M.a[0]-5*1.05)<.5&&Math.abs(M.a[1]-15*1.05)<.5,JSON.stringify(M.a));assert.ok(M.pa<.7&&M.pb>.95);assert.ok(Math.abs(b.mappa(M)(5*1.05+4)-4)<.3);
  M=await b.allinea(T(MEL),T(MEL,1.2,3));assert.ok(M.same&&Math.round(M.s)===3,'tonalità '+M.s);assert.ok(Math.abs((M.b[1]-M.b[0])/(M.a[1]-M.a[0])-1.35/1.05)<.06);
  M=await b.allinea(T(MEL),T([60,49,58,47,61,50,46,59,48,56]));assert.ok(!M||!M.same,'brani diversi: '+(M&&M.ok*Math.max(M.pa,M.pb)));assert.equal(await b.allinea(T([48]),T(MEL)),null,'troppo corto');done(p)});

test('prima e dopo: i giudizi seguono le misure, una differenza incerta non è un progresso e il suono non è mai un giudizio',async()=>{
  const p=await open(),b=p.w.VoiceLoud.pd,t=i=>i*2,X=(c,o={},q={})=>({da:0,o:{range:[48,57],ty:{d:[{p:o.di||0}]},dyn:12,...o},p:{hnr:25,spr:-15,f:{n:8},n:c.map((v,i)=>({a:t(i),t:1.5,n:50+i%5,c:v,s:8})),...q}}),M={s:0,f:.1,sec:20,a:[0,20],b:[0,20],L:Array.from({length:200},(_,i)=>[i,i])},g=(a,c,m=M)=>{const R=b.giudica(a,c,m);return{e:Object.fromEntries(Array.from(R.v,v=>[v.k,v.e])),d:Array.from(R.diff,x=>x[0]).join(),R}};
  const A=X(MALE),B=X(BENE);let r=g(A,B);assert.deepEqual(r.e,{int:'su',fer:'pari',fia:'pari',vib:'nd'});assert.equal(r.R.cp.length,10);assert.ok(r.R.pt.length&&r.R.pt.every(x=>x.w<x.u));assert.equal(g(B,A).e.int,'giu');assert.deepEqual(g(A,A).e,{int:'pari',fer:'pari',fia:'pari',vib:'nd'});
  // Tutta la registrazione spostata di 11 o 13 cents non cambia nulla; una nota sola molto diversa non basta; tre note non bastano.
  assert.equal(g(X(BENE.map(v=>v+11)),X(BENE.map(v=>v-13))).e.int,'pari');assert.equal(g(B,X(BENE.map((v,i)=>i?v:45))).e.int,'pari');assert.equal(g(X(MALE.slice(0,3)),X(BENE.slice(0,3))).e.int,'nd');
  // Una nota diversa nello stesso punto non si abbina.
  const C=X(BENE);C.p.n[2].n+=3;assert.equal(g(A,C).R.cp.length,9);
  r=g(A,X(MALE,{dyn:20,di:40},{hnr:12,spr:-5,f:{n:5}}));assert.deepEqual(r.e,{int:'pari',fer:'pari',fia:'su',vib:'nd'});assert.match(r.d,/Tempo con distorsione,Suono più ruvido,Squillo più forte,Volume più vario/);assert.equal(r.R.mic,true);
  r=g(A,B,null);assert.equal(r.e.int,'su','anche senza abbinare');assert.equal(r.e.fia,'nd');assert.equal(r.R.pt.length,0);
  const v=(s)=>({...X(BENE),p:{...X(BENE).p,n:X(BENE).p.n.map(x=>({...x,s:undefined,v:{r:5.5,e:50,d:.1,s}}))}});assert.equal(g(v(.9),v(.2)).e.vib,'su');assert.equal(g(v(.2),v(.9)).e.vib,'giu');assert.match(g(A,v(.2)).d,/Note con vibrato/);done(p)});

test('prima e dopo: da Mi alleno si importano due file, si legge cosa è migliorato, si ascolta, si scambia e si stampa; nulla nei progressi',async()=>{
  const p=await open({storage:{'vl-impst':'1'}}),b=p.w.VoiceLoud;p.click('ar-studio');p.d.querySelector('#m-al [data-act=pd]').click();await p.wait(30);assert.equal(p.$('pdp').hidden,false);assert.equal(b.scr,'menu');assert.equal(p.$('pdgo').disabled,true);assert.match(p.text('pda'),/Nessuna registrazione/);
  await pdDue(p,brano(MEL,{sc:MALE}),brano(MEL,{sc:BENE}));assert.equal(p.$('anp').hidden,true,'l\'importazione da qui non apre l\'Analisi');assert.match(p.$('pda').selectedOptions[0].textContent,/^prima\.mp3/);assert.match(p.$('pdb').selectedOptions[0].textContent,/^dopo\.mp3/);
  assert.equal(esiti(p).int,'su',p.text('pdout'));assert.match(p.text('pdq'),/^Meglio: intonazione/);assert.match(p.text('pdsu'),/Intonazione.*Prima\d+ centsDopo\d cents/);assert.match(p.text('pdgiu'),/Niente è peggiorato/);assert.ok(b.pd.res.R.cp.length>=8);
  assert.match(p.text('pdpt'),/Do2, Mi2, Sol2, Fa2/);assert.equal(p.$('pddi'),null,'nessun altro cambiamento inventato');const q=p.$('pdpt').querySelectorAll('button');assert.ok(q.length>=2);assert.ok(q[0].dataset.k==='a'&&q[1].dataset.k==='b');const n=p.st.starts.length;q[0].click();await p.wait(30);assert.equal(p.st.starts.at(-1),+q[0].dataset.p);assert.match(q[0].textContent,/Ferma/);q[1].click();await p.wait(30);assert.match(q[0].textContent,/Prima/,'suona una cosa sola');assert.match(q[1].textContent,/Ferma/);q[1].click();assert.match(q[1].textContent,/Dopo/);assert.equal(p.st.starts.length,n+2);
  assert.equal(p.w.localStorage.getItem('vl-imp')||'{}','{}');assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-days')||'{}'),{});
  let st=0;p.w.print=()=>{st=p.$('pdlim').open&&p.d.documentElement.classList.contains('pdprn')};p.click('pdpr');assert.equal(st,true);p.w.dispatchEvent(new p.w.Event('afterprint'));assert.equal(p.$('pdlim').open,false);
  // Scambiando il giudizio si rovescia, e non si ricalcola niente: analisi e rapporto sono salvati.
  p.click('pdsw');assert.equal(p.$('pdout').innerHTML,'');const t0=Date.now();p.click('pdgo');await pdFine(p);assert.ok(Date.now()-t0<1500,'ricalcola');assert.equal(esiti(p).int,'giu');assert.match(p.text('pdq'),/^Peggio: intonazione/);
  p.$('pdb').value=p.$('pda').value;p.$('pdb').onchange();assert.equal(p.$('pdgo').disabled,true);assert.match(p.text('pdm'),/due volte la stessa/);
  p.$('pdx').click();await p.wait(50);assert.equal(p.$('pdp').hidden,true);assert.equal(b.pd.res,null);assert.equal(b.scr,'menu','chiudendo si resta nell\'elenco');
  // Dal Rapporto di una registrazione: è già messa come Dopo. Esc chiude solo questa scheda.
  p.d.querySelector('#m-al [data-act=prog]').click();await p.wait(30);p.$('recs').querySelector('[data-an]').click();await p.wait(50);p.click('anv-app');const id=String(b.an.rec.id);p.click('rtpd');await p.wait(30);assert.equal(p.$('anp').hidden,true);assert.equal(p.$('pdb').value,id);assert.equal(p.$('pda').value,'');
  p.d.body.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(p.$('pdp').hidden,true);assert.equal(p.$('histp').hidden,false);done(p)});

test('prima e dopo: brani diversi lo dice e si può forzare; silenzio, file illeggibile e chiusura a metà',async()=>{
  const p=await open(),b=p.w.VoiceLoud;p.click('ar-studio');b.pd.open();await p.wait(30);await pdDue(p,brano(MEL),brano([60,49,58,47,61,50,46,59,48,56],{secs:.7}));assert.match(p.text('pdalt'),/Non sembrano lo stesso brano/);assert.equal(p.$('pdsu'),null);
  p.click('pdfo');await pdFine(p);assert.match(p.text('pdout'),/brani sembrano diversi/);assert.ok(p.$('pdsu'));assert.equal(p.$('pdpt'),null);p.$('pdx').click();
  b.pd.open();await p.wait(30);p.nextFile(silence(3));imp(p,'pdfile','muto.mp3');await p.wait(60);p.$('pdb').value=p.$('pdb').options[2].value;p.$('pdb').onchange();p.click('pdgo');await pdFine(p);assert.match(p.text('pdout'),/registrazione di prima non ho sentito una voce/);
  const due=()=>{p.$('pda').value=p.$('pda').options[1].value;p.$('pdb').value=p.$('pdb').options[2].value;p.$('pdb').onchange()};
  p.nextFile(brano(MEL.slice(0,4)));imp(p,'pdfile','nuovo.mp3');await p.wait(60);due();p.st.decodeFails=true;p.click('pdgo');await pdFine(p);assert.match(p.text('pdout'),/non riesce a leggere/);p.st.decodeFails=false;
  p.click('pdgo');await p.wait(20);assert.equal(p.$('pda').disabled,true);b.go('home');assert.equal(p.$('pdp').hidden,true,'cambiando schermata si ferma');await p.wait(300);assert.equal(b.pd.res,null);assert.equal(p.$('pdout').innerHTML,'');done(p)});

test('prima e dopo in Insegno: solo le registrazioni dell\'allievo scelto, mai nei dati di Aldo, mai durante una lezione',async()=>{
  const p=await open({storage:{'vl-allievi':impAL()}}),b=p.w.VoiceLoud,opz=()=>[...p.$('pda').options].slice(1).map(o=>o.textContent.split(' · ')[0]);
  p.nextFile(impV());imp(p,'file','di aldo.mp3');await p.wait(80);p.click('ar-lezioni');p.d.querySelector('[data-al="1"]').click();p.click('spd');await p.wait(30);assert.deepEqual(opz(),[]);
  imp(p,'pdfile','anna uno.mp3');await p.wait(80);assert.deepEqual(opz(),['anna uno.mp3']);assert.equal(p.$('pdp').hidden,false);assert.equal(b.scr,'stu');const l=impLes(p);assert.equal(l.length,1);assert.equal(l[0].al,1);assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-days')||'{}'),{});
  b.go('menu');assert.equal(p.$('pdp').hidden,true,'cambiando schermata si chiude');p.d.querySelector('[data-al="2"]').click();b.pd.open();await p.wait(30);assert.deepEqual(opz(),[]);p.$('pdx').click();await p.wait(30);
  p.mic(impV());p.click('lgo');await p.wait(200);b.pd.open();assert.equal(p.$('pdp').hidden,true);p.click('lend');await p.wait(100);b.setArea('studio');b.pd.open();await p.wait(30);assert.deepEqual(opz(),['di aldo.mp3']);done(p)});

// --- profilo psicologico (dentro VoiceLoud.rt) ---
test('profilo: voce pulita e ferma calma, ruvida rabbia, nota mossa inquietudine; pezzi da 3-5 secondi',async()=>{
  const p=await open(),V=p.w.VoiceLoud.rt,top=e=>{const v=[...V.soft([0,3,...e])];assert.ok(Math.abs(v.reduce((a,b)=>a+b)-1)<1e-9);return V.TN[v.indexOf(Math.max(...v))][0]};
  assert.equal(top([-13,22,30,5]),'cal');assert.equal(top([-4,11,38,7.5]),'rab');assert.equal(top([-10,14,58,7]),'inq');assert.equal(top([-13,21,37,9.5]),'mal');assert.equal(top([-5,18,42,6]),'gio');
  // 10 s di voce, pausa, tre frasi da 1 s vicine, silenzio lungo, mezzo secondo isolato (troppo poco).
  const m=[...Array(1000).fill(57),...Array(300).fill(null)];for(let i=0;i<3;i++)m.push(...Array(100).fill(57),...Array(60).fill(null));m.push(...Array(400).fill(null),...Array(50).fill(57));
  const w=V.pezzi(m).map(c=>[c[0][0],c.at(-1)[1]]);assert.deepEqual(JSON.parse(JSON.stringify(w)),[[0,332],[333,665],[666,999],[1300,1719]]);done(p)});

test('profilo: tinte, perché, momenti, svolta e tratti seguono le misure; il ritratto parla di chi ascolta, non diagnostica',async()=>{
  const p=await open(),V=p.w.VoiceLoud.rt,cal=[-13,22,30,5],rab=[-4,11,38,7.5],J={sd:null,dev:null,att:[],sotto:[]},y=(L,o)=>({hnr:22,spr:-20,n:[],e:L.map((e,i)=>[i*4,3.5,...e]),...o});
  let X=V.animo(y([cal,cal,cal,cal,rab,rab,rab,rab]),J,0);assert.equal(X.sv.a,16);assert.equal(V.TN[X.sv.da][0]+V.TN[X.sv.x][0],'calrab');assert.equal(X.top.map(k=>V.TN[k][0]).join(),'cal,cal,cal,cal,rab,rab,rab,rab');for(const m of X.mom)if(V.TN[m.k][0]==='rab')assert.ok(m.a>=20);
  X=V.animo(y([cal,cal,cal,cal]),J,0);assert.equal(X.sv,null);assert.deepEqual([...X.why],['suono pulito','nota ferma']);assert.equal(X.R.find(r=>r[1]==='Mutevole')[2],0);assert.equal(X.R.some(r=>r[1]==='Istintiva'),false,'senza note tenute il controllo non si giudica');assert.equal(V.ritratto(X.R)[0],'Una voce intima');
  X=V.animo(y([rab,rab],{hnr:8,spr:-9,n:[1,2,3]}),{...J,sd:40,dev:35},50);assert.equal(X.R.some(r=>r[1]==='Mutevole'),false,'con due pezzi non si parla di cambiamenti');const t=V.ritratto(X.R);assert.equal(t[0],'Una voce combattiva');assert.match(t.join(' '),/Chi ascolta può immaginare.*istintiva/);
  assert.equal(V.animo(y([]),J,0),null);
  for(const e of[10,50,90])for(const g of[10,50,90])for(const c of[10,90])assert.doesNotMatch(V.ritratto([['','Espansiva',e],['','Grintosa',g],['','Istintiva',c],['','Mutevole',c]]).join(' '),/undefined|depress|ansios|disturb|sofferen/i);done(p)});

test('analisi: timbri con la parte di tempo e il tratto da riascoltare, vibrato, e voce spostata rispetto al La 440',async()=>{
  const p=await open();p.nextFile(cat(voice({...P.overdrive,secs:4}),silence(.6),voice({...P.distorta,secs:4})));imp(p,'file','a.mp3');await anFine(p);let o=p.w.VoiceLoud.an.res.o;
  assert.equal(o.ty.c[0].k,'overdrive');const d=o.ty.d[0];assert.ok(d&&d.p>=30&&d.p<=60,'distorsione '+JSON.stringify(d));assert.ok(d.a>4.4&&d.a<6.2,'inizia a '+d.a);assert.ok(p.$('anout').querySelector('[data-g=d] [data-k=dist] button'));
  p.nextFile(voice({...P.vibrato,secs:4}));imp(p,'file','b.mp3');await p.wait(50);await anFine(p);o=p.w.VoiceLoud.an.res.o;assert.ok(o.vib&&Math.abs(o.vib.r-5.5)<.6&&o.vib.t>2,JSON.stringify(o.vib));
  p.nextFile(cat(voice({...P.pulita,f0:hz(48.3),secs:2}),voice({...P.pulita,f0:hz(53.3),secs:2})));imp(p,'file','c.mp3');await p.wait(50);await anFine(p);o=p.w.VoiceLoud.an.res.o;assert.ok(Math.abs(o.off-30)<=4,'spostata '+o.off);assert.ok(o.dev2<=5);assert.match(p.text('anoff'),/cents sopra/);
  p.nextFile(silence(3));imp(p,'file','d.mp3');for(let i=0;i<100&&!/non ho sentito/.test(p.text('anout'));i++)await p.wait(50);assert.match(p.text('anout'),/non ho sentito una voce/);done(p)});

test('analisi: dalla registrazione appena fatta, dallo Storico e dal riascolto; si salva e si rifà solo se cambia la taratura',async()=>{
  const p=await open();p.mic(impV());p.click('rec');await p.wait(200);p.click('pban');assert.equal(p.$('anlast').hidden,true);const x=impV();p.nextFile(x);p.click('rec');await p.wait(100);assert.equal(p.$('anlast').hidden,false);
  p.click('anlast');await anFine(p);assert.match(p.text('anbig'),/La2–La2/);const a=p.w.VoiceLoud.an.res;p.click('anclose');
  p.click('hbtn');p.$('recs').querySelector('[data-an]').click();await p.wait(10);assert.equal(p.w.VoiceLoud.an.res,a,'già pronta, senza ricalcolo');p.w.document.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Escape'}));assert.equal(p.$('anp').hidden,true);assert.equal(p.$('histp').hidden,false,'torna allo Storico');
  p.$('recs').querySelector('[data-a]').click();await p.wait(200);assert.equal(p.$('pban').hidden,false);p.click('pban');await p.wait(50);assert.equal(p.$('anp').hidden,false);assert.equal(p.w.VoiceLoud.an.res,a);p.click('hbtn');assert.equal(p.$('anp').hidden,true);assert.equal(p.$('histp').hidden,false);
  p.w.VoiceLoud.train.belt=[1,1,1,1,1,1,1,1,1];p.$('recs').querySelector('[data-an]').click();await anFine(p);assert.notEqual(p.w.VoiceLoud.an.res,a,'taratura cambiata: si rifà');
  // Con una registrazione in corso l'analisi non parte e la registrazione non si ferma.
  p.click('anclose');p.click('rec');await p.wait(150);p.$('recs').querySelector('[data-an]').click();await p.wait(50);assert.equal(p.$('anp').hidden,true);assert.match(p.text('rec'),/Ferma/);assert.match(p.text('msg'),/Ferma prima/);done(p)});

test('analisi: chiudere a metà ferma il calcolo, e lo stato dal vivo non cambia; un file illeggibile lo dice',async()=>{
  const p=await open();p.click('ar-studio');p.d.querySelector('#m-al [data-act=prog]').click();p.nextFile(voice({...P.pulita,secs:8}));imp(p,'file','lungo.mp3');for(let i=0;i<40&&p.$('anw').hidden;i++)await p.wait(10);await p.wait(60);assert.equal(p.w.VoiceLoud.sr,48000);assert.equal(p.w.VoiceLoud.S.voiced,false);
  p.click('anclose');await p.wait(300);assert.equal(p.w.VoiceLoud.an.res,null);assert.equal(p.$('anout').innerHTML,'');p.st.decodeFails=true;p.$('recs').querySelector('[data-an]').click();await p.wait(50);assert.match(p.text('anmsg'),/non riesce a leggere/);assert.equal(p.$('anw').hidden,true);
  p.w.VoiceLoud.up();assert.equal(p.$('anp').hidden,true,'uscendo si chiude');done(p)});

test('analisi in Insegno: audio importati e lezioni registrate, con la voce dell\'allievo e mai nei dati di Aldo',async()=>{
  const p=await open({storage:{'vl-allievi':impAL()}}),q=s=>p.d.querySelector(s);p.click('ar-lezioni');q('[data-al="1"]').click();p.mic(impV());p.click('lgo');await p.wait(300);
  p.nextFile(impV());imp(p,'file','casa.m4a');await p.wait(200);assert.equal(q('#limp [data-an]'),null,'durante la lezione no');assert.equal(q('#recs [data-an]'),null);p.click('lend');await p.wait(150);
  assert.equal(p.$('anlast').hidden,true);const b=p.d.querySelectorAll('#limp [data-an]');assert.equal(b.length,2,'importato e registrazione');assert.match(p.text('limp'),/Registrazione delle \d\d:\d\d/);
  b[1].click();await p.wait(30);await anFine(p);assert.match(p.text('anbig'),/La2/);p.click('anplay');await p.wait(50);p.click('pban');await p.wait(50);assert.equal(p.$('anp').hidden,false);
  p.w.VoiceLoud.go('stu');assert.equal(p.$('anp').hidden,true);p.w.VoiceLoud.setArea('studio');await p.wait(50);assert.match(p.text('recs'),/Nessuna registrazione/);assert.deepEqual(JSON.parse(p.w.localStorage.getItem('vl-days')||'{}'),{});done(p)});

// Urlo distorto come nelle registrazioni vere: le false corde vibrano a un terzo della nota (sotto-armoniche a f/3 che vanno e vengono).
// Livelli misurati su una registrazione vera: sotto la nota quasi nulla, ottava parziale a -5 dB dalla sesta, decima a -14, le altre sotto -25.
const urlo=(m,secs)=>{const f=hz(m)/3,n=Math.round(48000*secs),x=new Float32Array(n);let k0=0;for(let i=0;i<n;i++){const t=i/48000,on=t%.5>.2?1:0;k0+=(on-k0)*.002;let v=0;
  for(let k=1;k<=24;k++){const h=k/3,a=Number.isInteger(h)?[0,.1,1,.45,.2,.1,.06,.04,.03][h]:k<4?.01*k0:k===8?.55*k0:k===10?.2*k0:.05*k0;v+=a*Math.sin(2*Math.PI*k*f*t+k*k*.7)}x[i]=v*.18}return x};
test('analisi: in un urlo distorto con sotto-armoniche la nota resta quella cantata, tenuta, e l\'estensione non sparisce',async()=>{
  const p=await open(),V=p.w.VoiceLoud,x=cat(urlo(72,2),silence(.4),urlo(69,1.5));p.nextFile(x);
  const raw=await V.cf.ana(Float32Array.from(x),48000),f=raw.m.filter(m=>m!=null);assert.ok(f.filter(m=>m<66||m>75).length/f.length>.2,'dal vivo la nota salta: il segnale riproduce il difetto');
  imp(p,'file','urlo.mp4');await anFine(p);const o=V.an.res.o;assert.deepEqual([...o.range],[69,72],JSON.stringify(o.notes));assert.deepEqual([...o.held],[69,72]);
  const n=o.notes.find(y=>y.n===72);assert.ok(n.t>1.6,'Do4 per '+n.t+' s');assert.match(p.text('anbig'),/La3–Do4/);
  assert.match(p.text('recs'),/La3–Do4/);p.click('anplay');await p.wait(50);assert.match(p.text('pbsum'),/estensione La3–Do4/);done(p)});

// Urlo tenuto coperto di rumore (caso reale: un Si4 letto Re♯5): le armoniche ci sono, ma tra 1 e 1,5 kHz il rumore è forte.
// Il rumore cresce dopo un secondo ed è fatto di toni a caso, sempre gli stessi.
const urloRumore=(m,secs)=>{const f=hz(m),n=Math.round(48000*secs),x=new Float32Array(n);let r=7;const rnd=()=>(r=r*16807%2147483647)/2147483647;
  const N=Array.from({length:Math.round(700*secs)},()=>[1000+500*rnd()**1.5,6.283*rnd()]);
  for(let i=0;i<n;i++){const t=i/48000,g=.15+.85*Math.min(1,Math.max(0,(t-1)*4));let v=0;[.12,1,.45,.12,.08,.05].forEach((a,h)=>{v+=a*Math.sin(6.2832*f*(h+1)*t)});let z=0;for(const[q,w]of N)z+=Math.sin(6.2832*q*t+w);x[i]=(v+g*z*3/Math.sqrt(N.length))*.06}return x};
test('analisi: un urlo coperto dal rumore resta sulla nota tenuta, e un acuto vero con rumore non si abbassa',async()=>{
  const p=await open(),V=p.w.VoiceLoud.an,W=async x=>{const R=await V.pitch(Float32Array.from(x),48000,Math.floor(x.length/2400),.05);return[...R.m].slice(6,-6)};
  const a=await W(urloRumore(71,3.5));assert.ok(a.every(m=>Math.abs(m-71)<.7),'Si4 tenuto: '+a.map(m=>m.toFixed(1)).join(' '));
  const b=await W(urloRumore(79,2.5));assert.ok(b.every(m=>Math.abs(m-79)<.7),'Sol5 tenuto: '+b.map(m=>m.toFixed(1)).join(' '));done(p)});

// Finale distorto (caso reale dell'1 gen 2027): un La4 con la sotto-armonica a un terzo letto Re4, una quinta sotto. Le righe a f/3 hanno i livelli in dB
// misurati lì. La voce sintetica non inganna la ricerca della nota come quella vera, perciò si prova il controllo da solo, partendo dalla nota sbagliata.
const LIV3=[-41,-34,-18,-18,-25,0,-14,-24,-17,-21,-14,-2,-11,-16,-14,-17,-20,-23,-31,-28,-27,-21,-21,-20];
test('analisi: con la sotto-armonica a un terzo la nota non resta una quinta sotto, e un Re4 con l\'ottava sotto resta Re4',async()=>{
  const p=await open(),u=4096/48000,riga=(f,dB)=>{const a=new Float32Array(514).fill(10**(-50/20));dB.forEach((v,k)=>{const c=f*(k+1)*u;for(let j=Math.floor(c)-1;j<=Math.floor(c)+2;j++)if(j<514)a[j]=Math.max(a[j],10**(v/20)*Math.max(0,1-Math.abs(j-c)/2))});return a};
  const C=(f,dB,m,n=20)=>{const R={m:new Array(n).fill(m),c:new Array(n).fill(.23),o:new Array(n).fill(0)};p.w.VoiceLoud.an.conferma(R,Array.from({length:n},()=>riga(f,dB)),u);return R};
  let R=C(hz(69.4)/3,LIV3,62.38);assert.ok(R.m.every(m=>Math.abs(m-69.4)<.1),'La4: '+R.m[9]);assert.ok(R.c.every(c=>c>0));
  const ott=Array.from({length:20},(_,k)=>k%2?-k:-8-k);R=C(hz(62)/2,ott,62);assert.ok(R.m.every(m=>m===62),'Re4: '+R.m[9]);done(p)});
// Soffio dopo la voce, forte quanto la voce (stesso caso): un rumore sopra 1 kHz dava un Fa5 o un Mi6 mai cantato.
test('analisi: il rumore dopo la voce non diventa una nota acuta, un acuto vero con lo stesso rumore sì',async()=>{
  const p=await open();let r=7;const rnd=()=>(r=r*16807%2147483647)/2147483647,N=Array.from({length:500},()=>[900+1500*rnd()**1.5,6.283*rnd()]);
  const ru=(secs,g)=>Float32Array.from({length:Math.round(48000*secs)},(_,i)=>{let z=0;for(const[q,w]of N)z+=Math.sin(6.2832*q*i/48000+w);return z*g/Math.sqrt(N.length)}),n=(m,secs)=>voice({...P.pulita,f0:hz(m),secs});
  const R=ru(.6,.15),ac=n(79,.6).map((v,i)=>v+R[i]*.5);
  p.nextFile(cat(n(69,1.5),R,silence(.6)));imp(p,'file','soffio.mp3');await anFine(p);let o=p.w.VoiceLoud.an.res.o;assert.deepEqual([...o.range],[69,69],JSON.stringify(o.notes));p.click('anclose');
  p.nextFile(cat(n(69,1.5),ac,silence(.6)));imp(p,'file','acuto.mp3');await anFine(p);o=p.w.VoiceLoud.an.res.o;assert.equal(o.range[1],79,JSON.stringify(o.notes));done(p)});

// Riverbero e residui dopo una parola (caso reale: Sol5 dopo la voce di uno speaker): la voce si ferma e resta un suono acuto che si spegne.
test('analisi: la coda che si spegne dopo la voce non è una nota nuova, ma una nota acuta cantata piano sì',async()=>{
  const p=await open(),n=(m,secs,g=1)=>voice({...P.pulita,f0:hz(m),secs}).map(v=>v*g),coda=n(79,.4,.2).map((v,i)=>v*10**(-70*i/48000/20));
  p.nextFile(cat(n(50,1.5),coda,silence(.6),n(52,1)));imp(p,'file','parlato.mp3');await anFine(p);let o=p.w.VoiceLoud.an.res.o;assert.deepEqual([...o.range],[50,52],JSON.stringify(o.notes));p.click('anclose');
  p.nextFile(cat(n(50,1.5),n(79,.3,.2),silence(.6),n(52,1)));imp(p,'file','piano.mp3');await p.wait(50);await anFine(p);o=p.w.VoiceLoud.an.res.o;assert.deepEqual([...o.range],[50,79],JSON.stringify(o.notes));done(p)});

test('analisi: una scala veloce, senza note tenute, ha la sua estensione',async()=>{
  const p=await open();p.nextFile(cat(...[48,50,52,53,55,57,59,60].map(m=>voice({...P.pulita,f0:hz(m),secs:.2}))));imp(p,'file','scala.mp3');await anFine(p);const o=p.w.VoiceLoud.an.res.o;
  assert.ok(Math.abs(o.range[0]-48)<=1&&Math.abs(o.range[1]-60)<=1,'estensione '+o.range);assert.equal(o.held,null);assert.match(p.text('anout'),/Nessuna nota tenuta/);
  assert.equal(p.$('annoisy'),null);done(p)});

test('analisi: Spettro e Anatomia si leggono a file fermo, nel momento scelto',async()=>{
  const p=await open(),L=[];p.nextFile(cat(silence(.5),voice({...P.pulita,f0:110,secs:2}),silence(1),voice({...P.distorta,f0:220,secs:1.5}),silence(.5)));imp(p,'file','due.mp3');await anFine(p);
  const an=p.$('anout'),vis=k=>!an.querySelector(`[data-v=${k}]`).hidden,rng=v=>{p.$('anr').value=v;p.$('anr').dispatchEvent(new p.w.Event('input',{bubbles:true}))};
  assert.deepEqual(['rie','spe','cor'].map(vis),[true,false,false]);assert.equal(p.$('anmus').querySelectorAll('.bar').length,4);assert.ok(p.$('anmom').hidden);assert.equal(p.$('anan'),null,'il disegno si carica solo quando serve');
  // Si parte da metà della nota tenuta più lunga.
  p.click('anv-spe');assert.deepEqual(['rie','spe','cor'].map(vis),[false,true,false]);assert.equal(p.$('anv-spe').getAttribute('aria-selected'),'true');assert.match(p.text('anmo'),/^0:01,\d di .*La1/);assert.match(p.text('anmt'),/F1 \/ F2\d+ \/ \d+ Hz/);
  rng(3);assert.match(p.text('anmo'),/silenzio/);assert.match(p.text('anff'),/non c'è voce/);assert.match(p.text('anmt'),/F1 \/ F2— Hz/);
  const chip=n=>[...p.$('anmom').querySelectorAll('button')].find(b=>b.textContent===n);chip('Nota più alta').click();assert.match(p.text('anmo'),/La2/);chip('Nota più bassa').click();assert.match(p.text('anmo'),/La1/);chip('Più distorta').click();assert.match(p.text('anmo'),/distorta \(\d+%\)/);
  p.$('ansp').dispatchEvent(new p.w.MouseEvent('click',{clientX:34+(p.$('ansp').getBoundingClientRect().width-34)*1.5/5.5,bubbles:true}));assert.match(p.text('anmo'),/^0:01.*La1/);
  assert.equal(p.st.starts.length,0,'nessun ascolto');
  // Lo spettro salvato ha il picco sulle armoniche della nota.
  const x=p.w.VoiceLoud.an.res.x,i=30;let k=0;for(let j=1;j*x.bw<400;j++)if(x.fq[i*x.B+j]>x.fq[i*x.B+k])k=j;const h=(k+.375)*x.bw/110;assert.ok(Math.abs(h-Math.round(h))<.15&&Math.round(h)>0,'picco a '+k*x.bw);
  // Anatomia: i valori arrivano al disegno; nel silenzio torna a riposo.
  p.click('anv-cor');const f=p.$('anan');assert.ok(f);Object.defineProperty(f,'contentWindow',{value:{VoceVista:{set:v=>L.push(v),rest:()=>L.push('riposo')}},configurable:true});
  chip('Più distorta').click();const d=L.at(-1);assert.ok(d.dist>.5,JSON.stringify(d));assert.ok(d.ct>0&&d.ct<=1&&d.op>=0);assert.ok(d.f1>0&&d.f2>d.f1&&d.cq>=.28&&d.cq<=.72);assert.ok(!('lar' in d)&&isFinite(d.st));assert.equal(d.velo,false,'da una registrazione il palato non si conosce');rng(3);assert.equal(L.at(-1),'riposo');assert.match(p.text('ananm'),/non c'è voce/);
  // L'ascolto parte dal momento scelto e lo segue; la vista resta aperta cambiando notazione.
  rng(1);p.click('anplay');await p.wait(50);assert.ok(Math.abs(p.st.starts.at(-1)-1)<.06,'parte da '+p.st.starts.at(-1));p.$('notaz').value='en';p.$('notaz').dispatchEvent(new p.w.Event('change'));assert.ok(vis('cor'));assert.match(p.text('anmo'),/A2|A1/);
  p.click('anclose');assert.equal(p.$('anan'),null);p.$('recs').querySelector('[data-an]').click();await p.wait(20);assert.ok(vis('rie'),'si riapre dal riepilogo');done(p)});

test('analisi: grafico, scheda ed elenco concordano; la nota non riconosciuta non si disegna ma resta voce',async()=>{
  // Una nota tenuta e, attaccato, uno schizzo di 0,16 s due ottave sopra: come la fine di un urlo.
  const p=await open(),n=(m,secs)=>voice({...P.pulita,f0:hz(m),secs});p.nextFile(cat(silence(.4),n(57,1.5),n(83,.16),silence(.5),n(60,1),silence(.4)));imp(p,'file','picco.mp3');await anFine(p);
  const {t,o}=p.w.VoiceLoud.an.res,m=[...t.m].filter(v=>v!=null).map(Math.round);assert.deepEqual([Math.min(...m),Math.max(...m)],[...o.range],'il grafico non esce dall\'estensione');assert.deepEqual([...o.range],[57,60]);
  const i=[...t.u].indexOf(1);assert.ok(i>30&&i<44,'momento segnato: '+i);assert.ok(Math.abs(p.w.VoiceLoud.tsum(t).voice-o.voice)<.01,'stessa durata della voce');
  p.click('anv-spe');p.$('anr').value=(i+.5)*t.dt;p.$('anr').dispatchEvent(new p.w.Event('input',{bubbles:true}));assert.match(p.text('anmo'),/nota non riconoscibile/);assert.match(p.text('anff'),/la nota non si riconosce/);assert.match(p.text('annow'),/nota non riconoscibile/);done(p)});

test('note: nessun nome fisso nella pagina, tutto segue la notazione scelta',async()=>{
  const p=await open(),it=/(^|[^\p{L}])(Do|Re|Mi|Fa|Sol|La|Si)[♯#]?[1-6](?![\p{L}\d])/u,set=v=>{p.$('notaz').value=v;p.$('notaz').dispatchEvent(new p.w.Event('change'))},page=()=>{const b=p.d.body.cloneNode(true);b.querySelectorAll('script,style,#notaz').forEach(e=>e.remove());return b.textContent};
  assert.match(page(),/da Do3 senza Voice test/);assert.match(p.text('plist')+p.w.VoiceLoud.LV.map(l=>l.tip).join(''),/\{72\}/);set('en');const m=page().match(it);assert.equal(m,null,m&&page().slice(m.index-40,m.index+30));assert.match(page(),/da C4 senza Voice test/);
  // Nemmeno nei testi che compaiono più tardi: nel codice le note si scrivono {numero}.
  const src=[...p.d.querySelectorAll('script:not([src])')].map(e=>e.textContent).join('\n').split('\n').map(l=>l.replace(/(^|[ ;{}])\/\/ .*$/,'')).filter(l=>it.test(l));assert.deepEqual(src,[]);done(p)});

test('storico vuoto: niente fascia che sembri un risultato, e i file importati hanno la loro Analisi',async()=>{
  const p=await open();assert.equal(p.$('chrvt').hidden,true);assert.match(p.text('prog'),/file importati che scegli di contare/);done(p);
  const q=await open({storage:{'vl-voce':JSON.stringify(prof('m',41,65))}});assert.equal(q.$('chrvt').hidden,false);assert.match(q.text('chrvt'),/Voice test \(.+–.+\)/);const a=q.text('chrvt');q.$('notaz').value='en';q.$('notaz').dispatchEvent(new q.w.Event('change'));assert.notEqual(q.text('chrvt'),a);done(q)});

test('importa: la casella decide se il file entra nei progressi; si cambia dall\'Analisi e si toglie eliminandolo',async()=>{
  const p=await open(),V=p.w.VoiceLoud,flag=(id,v)=>{p.$(id).checked=v;p.$(id).dispatchEvent(new p.w.Event('change',{bubbles:true}))},I=()=>JSON.parse(p.w.localStorage.getItem('vl-imp')||'{}');
  assert.equal(p.$('imst').checked,false,'di partenza non conta');p.nextFile(impV());imp(p,'file','altri.mp3');await anFine(p);assert.equal(p.$('ansto').checked,false);assert.deepEqual(I(),{});assert.match(p.text('hsum'),/Ancora nessun dato/);assert.equal(p.$('chrim').hidden,true);p.click('anclose');await p.wait(5);
  flag('imst',true);assert.equal(p.w.localStorage.getItem('vl-impst'),'1','ricorda la scelta');p.nextFile(cat(voice({...P.pulita,f0:112,secs:2}),voice({...P.pulita,f0:224,secs:2})));imp(p,'file','io.mp3');await p.wait(50);await anFine(p);
  assert.equal(p.$('ansto').checked,true);const o=V.an.res.o;assert.match(p.text('hsum'),/^Oggi: voce 0:0[34], distorta 0:00 · estensione La1–La2 \(12 semitoni\) · scarto medio \d+ cents · compreso un file importato\.$/);assert.equal(+p.text('hsum').match(/scarto medio (\d+)/)[1],o.dev,'stesso scarto della scheda');assert.ok(o.dev>25);p.click('anplay');await p.wait(50);assert.equal(+p.text('pbsum').match(/scarto medio (\d+)/)[1],o.dev,'stesso scarto nel riascolto');p.click('stop');assert.deepEqual([...o.range],[45,57]);assert.match(p.text('htab'),/La1–La2/);assert.equal(p.$('chrim').hidden,false);
  const rows=()=>[...p.$('recs').querySelectorAll('.rrow')].map(e=>e.textContent);assert.ok(/nei progressi/.test(rows().find(x=>/io\.mp3/.test(x)))&&!/nei progressi/.test(rows().find(x=>/altri/.test(x))));
  assert.deepEqual(JSON.parse(JSON.stringify(V.days)),{},'carico di oggi, limiti e Percorso non cambiano');
  // Riaprire o rifare l'analisi non lo conta due volte.
  const v=Object.values(I())[0].v;p.click('anclose');p.$('recs').querySelector('[data-an]').click();await p.wait(20);assert.equal(Object.values(I()).length,1);assert.equal(Object.values(I())[0].v,v);
  flag('ansto',false);assert.match(p.text('hsum'),/Ancora nessun dato/);await p.wait(20);assert.ok(!rows().some(x=>/nei progressi/.test(x)));flag('ansto',true);assert.match(p.text('hsum'),/compreso un file/);
  // Insieme al canto dal vivo dello stesso giorno le quantità si sommano.
  const k=Object.values(I())[0].k;V.days[k]={v:60,x:0,h:0,n:{62:5},dv:0,dt:0,es:0,en:0};V.hRender();assert.match(p.text('hsum'),/voce 1:0[34].*estensione La1–Re3/);delete V.days[k];
  p.click('anclose');const d=[...p.$('recs').querySelectorAll('.rrow')].find(e=>/io\.mp3/.test(e.textContent)).querySelector('[data-d]');d.click();d.click();await p.wait(50);assert.deepEqual(I(),{});assert.match(p.text('hsum'),/Ancora nessun dato/);done(p)});

test('importa: se l\'analisi non è ancora fatta il file entra nei progressi appena è pronta; Cancella storico toglie anche i file; mai la voce di un allievo',async()=>{
  const p=await open(),I=()=>JSON.parse(p.w.localStorage.getItem('vl-imp')||'{}');p.$('imst').checked=true;p.nextFile(voice({...P.pulita,secs:6}));imp(p,'file','io.mp3');for(let i=0;i<60&&p.$('anw').hidden;i++)await p.wait(10);p.click('anclose');
  assert.match(p.text('recs'),/nei progressi dopo l'Analisi/);assert.match(p.text('hsum'),/Ancora nessun dato/);p.$('recs').querySelector('[data-an]').click();await anFine(p);await p.wait(20);assert.match(p.text('hsum'),/compreso un file/);assert.doesNotMatch(p.text('recs'),/dopo l'Analisi/);
  p.click('hclr');p.click('hclr');await p.wait(20);assert.deepEqual(I(),{});assert.match(p.text('hsum'),/Ancora nessun dato/);assert.doesNotMatch(p.text('recs'),/nei progressi/);done(p);
  const q=await open({storage:{'vl-allievi':impAL(),'vl-impst':'1'}});assert.equal(q.$('imst').checked,true);q.click('ar-lezioni');q.d.querySelector('#lstud [data-al]').click();q.nextFile(impV());imp(q,'sfile','anna.mp3');for(let i=0;i<60&&!q.$('lview').querySelector('[data-an]');i++)await q.wait(20);
  q.$('lview').querySelector('[data-an]').click();await anFine(q);assert.equal(q.$('ansto'),null);assert.equal(q.w.localStorage.getItem('vl-imp'),null);done(q)});

test('taglio: togliere un tratto o tenerne uno solo cambia analisi, ascolto, progressi e file scaricato; l\'originale si rimette',async()=>{
  const p=await open(),V=p.w.VoiceLoud,I=()=>Object.values(JSON.parse(p.w.localStorage.getItem('vl-imp')||'{}')),set=(k,v)=>{p.$('anr').value=v;p.$('anr').dispatchEvent(new p.w.Event('input'));p.d.querySelector(`[data-qui="${k}"]`).click()},n=(m,secs)=>voice({...P.pulita,f0:hz(m),secs});
  const x=cat(n(45,2),n(52,2),n(57,2)),rifai=async()=>{await p.wait(30);await anFine(p)};p.$('imst').checked=true;p.nextFile(x);imp(p,'file','canzone.mp3');await anFine(p);
  assert.deepEqual([...V.an.res.o.range],[45,57]);assert.equal(p.$('cut').hidden,true);p.click('cutb');assert.equal(p.$('cut').hidden,false);assert.equal(p.$('cutb').getAttribute('aria-expanded'),'true');assert.equal(p.$('cutd'),null);const v0=I()[0].v;
  // I comandi non si incrociano, si spostano di mezzo secondo e non tolgono tutto.
  set(0,4);assert.equal(p.text('cuto1'),'0:04,0');assert.equal(p.text('cuto0'),'0:04,0');p.click('cutx');assert.match(p.text('cutm'),/Scegli prima/);p.d.querySelector('[data-cs="1"][data-by="0.5"]').click();assert.equal(p.text('cuto1'),'0:04,5');set(0,0);set(1,6);p.click('cutx');assert.match(p.text('cutm'),/almeno un secondo/);assert.equal(V.an.rec.tieni,undefined);
  p.click('anplay');await p.wait(30);set(1,2);p.click('cutx');assert.equal(p.$('pb').hidden,true,'ascolto fermato');await rifai();
  assert.deepEqual([...V.an.res.o.range],[52,57]);assert.ok(Math.abs(V.an.res.o.voice-4)<.2);assert.match(p.text('cutd'),/restano 0:04 su 0:06/);assert.ok(I()[0].v<v0-1.5,'progressi solo su ciò che resta');assert.match(p.text('recs'),/0:04 · tagliato · Mi2–La2 · nei progressi/);
  // Secondo taglio: i secondi sono quelli di ciò che resta.
  set(0,0);set(1,2);p.click('cutk');await rifai();assert.deepEqual([...V.an.res.o.range],[52,52]);assert.deepEqual(JSON.parse(JSON.stringify(V.an.rec.tieni)),[[2,4]]);
  p.click('anplay');await p.wait(30);assert.ok(Math.abs(V.player.dur-2)<.01);p.click('stop');
  let g=null;p.w.URL.createObjectURL=b=>{g=b;return'blob:x'};p.$('recs').querySelector('a[data-w]').click();await p.wait(30);assert.equal(g.size,44+2*48000*2,'scarica solo ciò che resta');assert.match(p.$('recs').querySelector('a[data-w]').download,/\.wav$/);
  const c=JSON.parse(JSON.stringify(await V.backup.make())).recs[0];assert.deepEqual(c.tieni,[[2,4]]);assert.equal(c.dur0,6);
  p.click('cutr');await rifai();assert.deepEqual([...V.an.res.o.range],[45,57]);assert.equal(p.$('cutd'),null);assert.equal(I()[0].v,v0);assert.ok(!/tagliato/.test(p.text('recs')));
  // Togliere un pezzo in mezzo lascia due tratti.
  set(1,4);set(0,2);p.click('cutx');await rifai();assert.deepEqual(JSON.parse(JSON.stringify(V.an.rec.tieni)),[[0,2],[4,6]]);assert.deepEqual([...V.an.res.o.notes.filter(y=>y.t>.3).map(y=>y.n)].sort(),[45,57]);done(p)});

test('taglio: resta possibile tornare indietro se ciò che rimane è silenzio; in Insegno cambia solo l\'audio dell\'allievo; le registrazioni fatte qui non si tagliano',async()=>{
  const p=await open({storage:{'vl-allievi':impAL()}}),q=s=>p.d.querySelector(s),set=(k,v)=>{p.$('anr').value=v;p.$('anr').dispatchEvent(new p.w.Event('input'));p.d.querySelector(`[data-qui="${k}"]`).click()};
  p.click('ar-lezioni');q('[data-al="1"]').click();p.nextFile(cat(silence(2),voice({...P.pulita,f0:110,secs:2})));imp(p,'sfile','casa.mp3');await p.wait(200);q('#limp [data-an]').click();await p.wait(30);await anFine(p);
  assert.doesNotMatch(p.text('cut'),/progressi/);set(0,2);set(1,4);p.click('cutx');for(let i=0;i<100&&!/non ho sentito/.test(p.text('anout'));i++)await p.wait(30);assert.match(p.text('limp'),/casa\.mp3 0:02/);assert.equal(impLes(p)[0].imp[0].d,2);
  p.click('cutr');await p.wait(30);await anFine(p);assert.match(p.text('limp'),/casa\.mp3 0:04/);assert.equal(p.w.localStorage.getItem('vl-imp'),null);done(p);
  const z=await open();z.mic(impV());z.click('rec');await z.wait(200);z.nextFile(impV());z.click('rec');await z.wait(100);z.click('anlast');await anFine(z);assert.equal(z.$('cut'),null);done(z)});

// Aldo, 31 dic 2026: due grafici uguali, nessun lettore e taglio introvabile.
test('analisi: lettore con play, pausa, stop, indietro e avanti; il grafico scorre, si ingrandisce e si trascina',async()=>{
  const p=await open({fileMs:60000}),V=p.w.VoiceLoud,n=(m,secs)=>voice({...P.pulita,f0:hz(m),secs});p.nextFile(cat(n(45,8),silence(4),n(57,8)));imp(p,'file','lungo.mp3');await anFine(p);
  const ev=(e,x)=>p.$('can').dispatchEvent(new p.w.MouseEvent(e,{clientX:x,bubbles:true})),pos=()=>+p.$('anr').value,z=v=>p.d.querySelector(`[data-z="${v}"]`);
  assert.equal(p.$('anpl').hidden,false);assert.equal(pos(),0,'si parte dall\'inizio');assert.equal(p.text('anpd'),'0:20');assert.equal(p.text('annow'),'La1');assert.equal(p.text('anpx'),'Play');assert.equal(p.$('anout').querySelectorAll('[data-v=rie] canvas').length,1,'un solo grafico');
  p.click('anplay');await p.wait(300);assert.equal(p.text('anpx'),'Pausa');assert.ok(pos()>.1);p.click('anplay');await p.wait(150);const t=pos();assert.equal(p.text('anpx'),'Play');assert.equal(V.player.playing,false);
  p.click('anfw');assert.ok(Math.abs(pos()-t-5)<.11,'avanti: '+pos());p.click('anfw');assert.equal(p.text('annow'),'silenzio');p.click('anfw');assert.equal(p.text('annow'),'La2');p.click('anbk');assert.ok(Math.abs(pos()-t-10)<.11);
  p.click('anplay');await p.wait(50);assert.ok(Math.abs(p.st.starts.at(-1)-t-10)<.11,'riprende da dove sei');p.click('anstop');await p.wait(120);assert.equal(pos(),0);assert.equal(V.player.playing,false);p.click('anbk');assert.equal(pos(),0);
  // Da vicino (10 s) trascinare fa scorrere; tutto intero il tocco porta al punto. 326 px utili nel finto schermo.
  assert.deepEqual([...p.d.querySelectorAll('[data-z]')].map(b=>b.textContent),['10 s','Tutto']);assert.equal(z(10).getAttribute('aria-pressed'),'true');
  ev('pointerdown',300);ev('pointermove',137);ev('pointerup',137);assert.ok(Math.abs(pos()-5)<.1,'trascinato: '+pos());z(0).click();assert.equal(z(0).getAttribute('aria-pressed'),'true');ev('pointerdown',34+163);ev('pointerup',34+163);assert.ok(Math.abs(pos()-10)<.1,'toccato: '+pos());assert.equal(V.player.playing,false,'il tocco non fa partire l\'ascolto');
  // Maniglie del taglio sul grafico: la fine parte a 2 s e si trascina a 8.
  p.click('cutb');assert.equal(p.text('cuto1'),'0:02,0');ev('pointerdown',34+33);ev('pointermove',34+33+98);ev('pointerup',34+33+98);assert.equal(p.text('cuto1'),'0:08,0');assert.equal(p.text('cuto0'),'0:00,0');assert.ok(Math.abs(pos()-10)<.1,'il punto di ascolto non si sposta');p.click('cutn');assert.equal(p.$('cut').hidden,true);
  // Chiudendo l'ascolto finisce e non resta un secondo lettore; Scomponi si raggiunge ancora.
  p.click('anplay');await p.wait(50);p.click('anclose');assert.equal(V.player,null);assert.equal(p.$('pb').hidden,true);assert.equal(p.$('anpl').hidden,true);
  p.$('recs').querySelector('[data-an]').click();await p.wait(50);p.click('anv-spe');p.click('andx');await p.wait(100);assert.equal(p.$('anp').hidden,true);assert.equal(p.$('pb').hidden,false);done(p)});

test('riascolto: nella barra in basso la nota è quella del grafico, e nel silenzio non resta quella di prima',async()=>{
  const p=await open({fileMs:60000});p.nextFile(cat(voice({...P.pulita,f0:110,secs:1}),silence(9)));imp(p,'file','a.mp3');await anFine(p);p.click('anclose');p.$('recs').querySelector('[data-a]').click();await p.wait(50);p.click('hbtn');await p.wait(400);assert.equal(p.text('mnn'),'La1');
  p.$('cpb').onclick({clientX:180});await p.wait(300);assert.match(p.text('pbnow'),/silenzio/);assert.equal(p.text('mnn'),'–');done(p)});

test('gola in realtà aumentata: si apre da Mi alleno e da Anatomia, si chiude uscendo, la correzione di un allievo non tocca quella di Aldo',async()=>{
  const p=await open({storage:{'vl-gola':'[1,0,0]'}}),{w,d,$}=p;let got=null;const finta=()=>{const c=$('gola').contentWindow;c.GolaAR={hook:{},setFix(f){got=f},set(o){c.o=o},rest(){},stop(){c.fermo=true}};return c.GolaAR};
  p.mic(voice({...P.pulita,f0:220}));p.click('ar-studio');d.querySelector('#m-al [data-act=gola]').click();await p.wait(50);assert.equal($('golap').hidden,false);assert.match($('gola').getAttribute('src'),/^gola\.html$/);assert.equal($('gola').getAttribute('allow'),'camera');
  let G=finta();const c=$('gola').contentWindow;await p.wait(900);assert.equal(p.text('golam'),'Ferma','il microfono parte da solo');assert.deepEqual([...got],[1,0,0]);assert.equal(c.o.nota,p.text('nn'));for(const k of ['st','f0','f1','f2','gap','cq','loud'])assert.equal(typeof c.o[k],'number',k);
  G.hook.fix([2,0,0]);assert.equal(w.localStorage.getItem('vl-gola'),'[2,0,0]');G.hook.fix(null);assert.equal(w.localStorage.getItem('vl-gola'),null);G.hook.fix([2,0,0]);
  p.click('golam');assert.equal(p.text('st'),'Fermo');p.click('back');await p.wait(30);assert.equal($('golap').hidden,true,'uscendo si chiude');assert.equal(c.fermo,true);assert.equal($('gola'),null);
  // Insegno: la correzione vale solo per quella persona e non va nel browser.
  p.click('back');await p.wait(20);p.click('ar-lezioni');$('lname').value='Anna';$('lcons').checked=true;p.click('lsave');await p.wait(30);p.click('lgo');await p.wait(30);p.click('ltools');p.click('tab-corpo');p.click('vG');got=null;G=finta();await p.wait(600);assert.equal(got,null,'parte senza correzione');
  G.hook.fix([3,0,0]);assert.equal(w.localStorage.getItem('vl-gola'),'[2,0,0]');p.click('golac');p.click('vG');finta();await p.wait(400);assert.deepEqual([...got],[3,0,0]);assert.deepEqual(p.errors,[]);done(p)});
test('gola in realtà aumentata: microfono negato, lo dice e non si blocca',async()=>{const p=await open({mic:'deny'});p.click('ar-studio');p.d.querySelector('#m-al [data-act=gola]').click();await p.wait(50);assert.match(p.text('golaf'),/microfono è bloccato/);p.d.documentElement.classList.add('vl-lock');await p.wait(300);assert.equal(p.$('golap').hidden,true,'accesso chiuso: si spegne anche la fotocamera');p.d.documentElement.classList.remove('vl-lock');p.click('vG');assert.equal(p.$('golap').hidden,false);p.click('golac');assert.equal(p.$('golap').hidden,true);done(p)});

// ---------- diario della voce ----------
const DI0=new Date(2027,0,20,9),diK=n=>{const d=new Date(2027,0,20-n,12);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
async function diOpen(g,dd={},st={}){const p=await open({storage:{...(g?{'vl-diario':JSON.stringify({v:1,g})}:{}),'vl-days':JSON.stringify(dd),...st}});p.w.VoiceLoud.setClock(()=>DI0);p.w.VoiceLoud.hRender();return p}
const diTap=(p,q,v)=>p.d.querySelector(`#diq [data-q=${q}][data-v="${v}"]`).click(),diDay=(v,x)=>({v,x,h:0,n:{},dv:0,dt:0,es:0,en:0});

test('diario: le tre domande si salvano al tocco, si cambiano, si tolgono e l\'elenco dice se oggi hai risposto',async()=>{
  const p=await diOpen(null),own=()=>JSON.parse(p.w.localStorage.getItem('vl-diario'));p.click('ar-studio');assert.match(p.text('mdi'),/tre domande al giorno/);
  p.d.querySelector('[data-act=diario]').click();assert.equal(p.text('atit'),'Diario della voce');assert.equal(p.text('ditod'),'Oggi, 20/01');assert.equal(p.$('diclr').hidden,true);
  diTap(p,'f',0);assert.match(p.text('mdi'),/manca ancora/);diTap(p,'r',1);diTap(p,'s',2);assert.deepEqual(own().g,{[diK(0)]:{f:0,r:1,s:2}});assert.match(p.text('mdi'),/hai risposto ✓/);
  assert.equal(p.d.querySelectorAll('#diq [aria-pressed=true]').length,3);assert.match(p.text('disel'),/^20\/01: voce riposata, voce un po' roca, sonno 7–8 ore\. Lavoro: nessun lavoro/);
  diTap(p,'r',0);assert.equal(own().g[diK(0)].r,0);assert.match(p.text('diadv'),/Nessun segnale/);diTap(p,'r',3);assert.match(p.text('diadv'),/niente distorsione/);
  diTap(p,'f',0);diTap(p,'r',3);diTap(p,'s',2);assert.equal(own(),null,'senza risposte non resta nulla');done(p)});

test('diario: accanto alle risposte c\'è il lavoro del giorno; toccare il grafico mostra quel giorno; i file importati non contano',async()=>{
  const p=await diOpen({[diK(1)]:{f:2,r:1,s:0}},{[diK(1)]:{...diDay(750,190),wu:1}},{'vl-imp':JSON.stringify({5:{k:diK(2),v:100,x:50,dv:0,dt:0,r:null}})});p.w.VoiceLoud.setArea('studio','diario');p.w.VoiceLoud.go('act');
  const tap=i=>clickAt(p,'cdi',50+(360-54)/14*(i+.5));tap(12);assert.match(p.text('disel'),/^19\/01: voce stanca, voce un po' roca, sonno meno di 5 ore\. Lavoro: voce 12:30, distorta 3:10 · riscaldamento fatto\.$/);
  tap(11);assert.match(p.text('disel'),/^18\/01: nessuna risposta\. Lavoro: nessun lavoro/);const r=[...p.d.querySelectorAll('#ditab tbody tr')].map(r=>[...r.cells].map(c=>c.textContent));
  assert.equal(r.length,14);assert.deepEqual(r[1],['19/01','Stanca','Un po\' roca','Meno di 5 ore','12:30','3:10']);done(p)});

test('diario: il confronto col giorno prima vuole abbastanza giorni e solo risposte date prima di cantare',async()=>{
  const g={},dd={};for(let i=1;i<=8;i++){g[diK(i)]={r:i<=4?1:0};dd[diK(i+1)]=diDay(900,i<=4?400:20)}
  let p=await diOpen(g,dd);p.w.VoiceLoud.setArea('studio','diario');p.w.VoiceLoud.go('act');assert.match(p.text('dilink'),/roca 4 volte su 4; dopo gli altri giorni 0 su 4\. .*non la prova di una causa/);done(p);
  g[diK(1)].p=1;p=await diOpen(g,dd);p.w.VoiceLoud.setArea('studio','diario');p.w.VoiceLoud.go('act');assert.match(p.text('dilink'),/^Quando avrai almeno 4 risposte .*\(ora 3\)/);
  p.w.VoiceLoud.days[diK(0)]=diDay(61,0);diTap(p,'s',1);assert.equal(p.w.VoiceLoud.di.log[diK(0)].p,undefined,'il sonno non dipende dal canto');diTap(p,'r',1);assert.equal(p.w.VoiceLoud.di.log[diK(0)].p,1);assert.match(p.text('disel'),/dopo aver cantato/);done(p)});

test('diario: voce roca da più di tre settimane indica il medico; una risposta Pulita o un lungo buco ricominciano il conto',async()=>{
  const run=(n,f=()=>1)=>{const g={};for(let i=0;i<=n;i+=2){const r=f(i);if(r!=null)g[diK(i)]={r}}return g};
  for(const[g,si]of[[run(22),true],[run(20),false],[run(30,i=>i===10?0:1),false],[run(30,i=>i>6&&i<14?null:1),false]]){const p=await diOpen(g);assert.equal(/medico/.test(p.w.VoiceLoud.di.advice()),si,p.w.VoiceLoud.di.streak()+' giorni');done(p)}});

test('diario: solo di chi lo scrive, mai in Insegno né nella scheda dell\'allievo; sta nella copia di sicurezza e si cancella con conferma',async()=>{
  const al=JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1}],les:[]}),p=await diOpen({[diK(0)]:{f:1,r:2,s:1}},{},{'vl-allievi':al,'vl-tab-lez':'diario'}),V=p.w.VoiceLoud,own=()=>p.w.localStorage.getItem('vl-diario');const o0=own();
  p.click('ar-lezioni');p.d.querySelector('[data-al="1"]').click();V.setTab('diario',true);assert.notEqual(V.tab,'diario','in Insegno non si apre');diTap(p,'r',0);assert.equal(own(),o0);assert.equal(p.w.localStorage.getItem('vl-allievi'),al);
  assert.equal((await V.backup.make()).ls['vl-diario'],o0);V.setArea('studio','diario');V.go('act');p.click('diclr');assert.equal(own(),o0,'serve la conferma');p.click('diclr');assert.equal(own(),null);assert.equal(p.$('diclr').hidden,true);done(p)});

test('diario: dati rovinati non bloccano l\'app e dopo mezzanotte si risponde per il giorno nuovo',async()=>{
  const p=await diOpen({[diK(1)]:{f:9,r:1},ieri:{f:1},[diK(2)]:null}),V=p.w.VoiceLoud;assert.deepEqual(JSON.parse(JSON.stringify(V.di.log)),{[diK(1)]:{r:1}});
  V.setArea('studio','diario');V.go('act');diTap(p,'f',1);V.setClock(()=>new Date(2027,0,21,0,5));diTap(p,'f',2);assert.equal(V.di.log[diK(0)].f,1);assert.equal(V.di.log[diK(-1)].f,2);assert.equal(p.text('ditod'),'Oggi, 21/01');done(p)});

// --- Mappa della voce ---
const mpC=(ns,bs,t,f=0)=>Object.fromEntries(ns.flatMap(n=>bs.map(b=>[n+','+b,[t,f]]))),seqN=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const mpOwn=k=>({'vl-mappa':JSON.stringify({v:1,da:Date.UTC(2026,10,1),pa:1,k})}),mpLS=p=>JSON.parse(p.w.localStorage.getItem('vl-mappa')||'null');
test('mappa: una nota comoda vuole tempo, piano e forte; spinta, nota che balla e il giudizio di chi canta la cambiano',async()=>{
  const p=await open(),M=p.w.VoiceLoud.mp,s=m=>M.somma({v:1,k:{'2027-01':m}},['2027-01']);
  let A=s({c:{...mpC(seqN(50,56),[-12,-8],2),...mpC([57],[-8],4),...mpC([58,59],[-8,-5],2,1),'60,-8':[.1,0]}});
  assert.deepEqual([...A.z],[50,56]);assert.equal(A.n[57].s,'boh','solo a un volume');assert.deepEqual([...A.no],[58,59]);assert.equal(A.n[60],undefined,'un attimo non basta');assert.deepEqual([...A.r],[50,59]);
  const c=mpC(seqN(50,56),[-12,-8],2),i=Object.fromEntries(seqN(50,56).map(n=>[n,[4,40,2]]));assert.deepEqual([...s({c,i:{...i,56:[4,160,2]}}).no],[56],'balla 4 volte il solito');assert.deepEqual([...s({c,i:{...i,56:[4,160,1]}}).no],[],'una volta sola non conta');assert.deepEqual([...s({c,i:{...i,56:[4,80,2]}}).no],[],'sotto 25 cents mai');
  assert.deepEqual([...s({c,g:{53:-1}}).z],[50,52],'faticosa per chi canta: spezza la zona');assert.equal(s({c:mpC([60],[-8],4,4),g:{60:1}}).n[60].s,'ok');done(p)});

test('mappa: il vibrato resta una nota sola, gli scivoli veloci no, e la voce distorta non allarga la mappa',async()=>{
  const p=await open(),M=p.w.VoiceLoud.mp,run=(f,secs,dt,dist=0,o={v:1,k:{}})=>{const z={g:null},put=(n,a,d)=>M.metti(o,'2027-01',n,a,d);for(let t=0;t<secs;t+=dt)M.feed(z,f(t),-24,false,dist,dt,put);M.chiudi(z,put);return o},N=o=>[...M.somma(o,['2027-01']).N];
  for(const dt of[1/60,.05]){const o=run(t=>60+1.1*Math.sin(2*Math.PI*5.5*t),3,dt);assert.deepEqual(N(o),[60],'vibrato ampio, passo '+dt);assert.ok(M.somma(o,['2027-01']).t>2.5)}
  assert.deepEqual(N(run(t=>48+24*t/.8,.8,1/60)),[]);
  const o=run(()=>55,2,1/60);run(()=>43,2,1/60,1,o);assert.deepEqual(N(o),[55],'sotto-armonica fuori');run(()=>59,2,1/60,0,o);run(()=>57,2,1/60,1,o);assert.deepEqual(N(o),[55,57,59]);done(p)});

test('mappa: si riempie cantando col microfono, si salva e non conta le note suonate dall\'app',async()=>{
  const p=await open(),V=p.w.VoiceLoud;p.mic(voice({...P.pulita,f0:hz(57)}));p.click('ar-studio');assert.match(p.text('mmp'),/comoda/);p.d.querySelector('#m-al [data-act=mappa]').click();assert.equal(p.text('atit'),'Mappa della voce');assert.equal(p.$('mpclr').hidden,true);
  p.click('mic');await p.wait(1500);assert.match(p.text('mplive'),/Adesso: La2, -\d+ dB/);p.click('stop');await p.wait(60);const k=Object.keys(mpLS(p).k);assert.equal(k.length,1);assert.ok(Object.keys(mpLS(p).k[k[0]].c).every(q=>/^57,-/.test(q)));assert.match(p.text('mpbig'),/Note cantateLa2–La2/);assert.equal(p.text('mplive'),'');done(p);
  const q=await open({storage:{'vl-voce':JSON.stringify({v:1,sex:'m',young:false,R:{parla:{n:46,d:1}},old:[]})}});q.mic(voice({...P.pulita,f0:hz(57)}));q.click('ar-studio');q.d.querySelector('#m-al [data-act=test]').click();q.d.querySelector('[data-v=bassa]').click();q.click('vtgo');await q.wait(700);q.click('stop');await q.wait(50);assert.equal(q.w.VoiceLoud.mp.mesi(mpLS(q)).length,0,'la nota di riferimento non è voce');done(q)});

test('mappa: mesi a confronto, nota scelta, giudizio e cancellazione con conferma',async()=>{
  const p=await open({storage:mpOwn({'2026-11':{c:mpC(seqN(48,58),[-12,-8],4)},'2027-01':{c:{...mpC(seqN(46,60),[-13,-8],4),...mpC([61,62],[-6,-4],4,2)}}})}),q=s=>p.d.querySelector(s);p.click('ar-studio');assert.equal(p.text('mmp'),'La♯1–Re3, comoda La♯1–Do3');q('[data-act=mappa]').click();
  assert.match(p.text('mpg'),/^Da novembre 2026 a gennaio 2027: 4 semitoni in più in alto, 2 semitoni in più in basso, 4 semitoni in più nella zona comoda\.$/);assert.equal(p.$('mpc').value,'2026-11');assert.equal(p.$('mpt').querySelectorAll('tbody tr').length,2);assert.match(p.text('mpbig'),/faticaDo♯3–Re3/);
  p.$('mpk').value='2026-11';p.$('mpk').dispatchEvent(new p.w.Event('change'));assert.match(p.text('mpbig'),/Note cantateDo2–La♯2/);assert.equal(p.$('mplc').hidden,true,'non si confronta con se stesso');p.$('mpk').value='';p.$('mpk').dispatchEvent(new p.w.Event('change'));
  await p.wait(60);const G=p.w.VoiceLoud.mp.geo;p.$('cmp').dispatchEvent(new p.w.MouseEvent('click',{clientX:G.L+(60-G.lo+.5)*G.cw,bubbles:true}));assert.match(p.text('mpnt'),/Do3.*Cantata per 8 secondi, da -39 a -24 dB/);
  q('#mpnt [data-g="-1"]').click();assert.equal(q('#mpnt [data-g="-1"]').getAttribute('aria-pressed'),'true');assert.equal(mpLS(p).k['2027-01'].g[60],-1);assert.match(p.text('mpbig'),/comodaLa♯1–Si2/);q('#mpnt [data-g="-1"]').click();assert.match(p.text('mpbig'),/comodaLa♯1–Do3/);q('#mpnt [data-p="1"]').click();assert.match(p.text('mpnt'),/Do♯3.*spinge spesso/);
  p.click('mpclr');assert.ok(mpLS(p).k['2026-11']);p.click('mpclr');assert.deepEqual(mpLS(p).k,{});assert.equal(p.$('mpm').hidden,true);done(p)});

test('mappa: le registrazioni di prima danno i mesi passati una volta sola, senza file importati né voci di allievi',async()=>{
  const T=m=>({dt:.05,m:Array(80).fill(m),db:Array(80).fill(-24),d:Array(80).fill(0),l:Array(80).fill(0),s:Array(80).fill(0),p:Array(80).fill(0)}),r=(d,m,x={})=>({id:+new Date(d),dur:4,type:'audio/webm',audio:'AAAA',track:T(m),...x});
  const ll=+new Date('2026-12-20T10:00'),p=await open({storage:{'vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1}],les:[{id:5,al:1,recs:[ll],marks:[],hw:{g:'',x:[],m:null}}]})}}),q=s=>p.d.querySelector(s);
  await p.w.VoiceLoud.backup.restore({app:'voiceloud',v:1,ls:{},recs:[r('2026-11-10T10:00',50),r('2026-12-10T10:00',55),r('2026-12-11T10:00',70,{nome:'canzone.mp3'}),r('2026-12-20T10:00',65)]});
  p.click('ar-studio');q('#m-al [data-act=mappa]').click();await p.wait(80);assert.match(p.text('mpbig'),/Note cantateRe2–Sol2/);assert.deepEqual(Object.keys(mpLS(p).k),['2026-11','2026-12']);const a=JSON.stringify(mpLS(p));p.click('back');await p.wait(40);q('#m-al [data-act=mappa]').click();await p.wait(60);assert.equal(JSON.stringify(mpLS(p)),a);
  p.click('back');await p.wait(30);p.d.querySelector('#menu [data-up]').click();await p.wait(30);p.click('ar-lezioni');q('#lstud [data-al="1"]').click();p.click('smp');await p.wait(80);assert.match(p.text('mpwho'),/Canta: Anna/);assert.match(p.text('mpbig'),/Note cantateFa3–Fa3/);assert.equal(JSON.stringify(mpLS(p)),a);done(p)});

test('mappa: in lezione si riempie quella dell\'allievo e mai quella del proprietario',async()=>{
  const p=await open({storage:{'vl-allievi':impAL()}}),q=s=>p.d.querySelector(s);p.mic(voice({...P.pulita,f0:hz(57)}));p.click('ar-lezioni');q('[data-al="1"]').click();p.click('lgo');await p.wait(1300);p.click('ltools');p.click('tab-mappa');await p.wait(40);assert.match(p.text('mpwho'),/Canta: /);p.click('lend');await p.wait(100);
  const al=JSON.parse(p.w.localStorage.getItem('vl-allievi')).al;assert.ok(al.find(a=>a.id===1).mp);assert.equal(Object.keys(al.find(a=>a.id===1).mp.k).length,1);assert.equal(mpLS(p),null);done(p)});

// --- Scala degli acuti ---
const acP=(alta,leggera,x={})=>({v:1,sex:'m',young:false,R:{bassa:{n:41,d:1},alta:{n:alta,d:1},...(leggera?{leggera:{n:leggera,d:1}}:{})},old:[],...x}),acD=i=>'2026-12-'+String(i).padStart(2,'0');
const acLog=(k,n,da,e=1,g=3)=>Array.from({length:g},(_,i)=>({d:acD(da+i),k,n,e})),acLS=p=>JSON.parse(p.w.localStorage.getItem('vl-acuti')||'null'),acB=(p,b)=>p.d.querySelector(`#accard [data-b=${b}]`);
const acOpen=async(log=[],x={})=>{const p=await open({storage:{'vl-voce':JSON.stringify(acP(64,70)),'vl-acuti':JSON.stringify({v:1,g:null,log}),...x}});p.w.VoiceLoud.setClock(()=>new Date(2026,11,28,12));p.click('ar-studio');p.d.querySelector('#m-al [data-act=acuti]').click();return p};
test('acuti: limiti dal Voice test per uomini, donne e voci in crescita, senza contare le note spinte',async()=>{
  const p=await open(),A=p.w.VoiceLoud.ac,L=(x,o)=>({...A.limiti(x,o)});
  assert.deepEqual(L(acP(64,70)),{a:64,l:70,lo:62,g:69,top:76,young:false});assert.equal(L(acP(64,70),{g:72}).g,72);assert.equal(L(acP(64,70),{g:99}).g,76,'traguardo entro il massimo');
  const f={...acP(71,81),sex:'f'};f.R.bassa.n=55;assert.equal(L(f).a,71,'donne: la voce piena, non quella di testa');assert.equal(L(f).g,76);
  assert.equal(L({...acP(66,70),R:{...acP(66,70).R,alta:{n:66,str:63,d:1}}}).a,62,'note spinte fuori');const y=L(acP(64,70,{young:true}));assert.equal(y.g,64);assert.equal(y.top,64);assert.equal(A.limiti({v:1,sex:'m',R:{}},null),null);done(p)});

test('acuti: un gradino si conquista in tre giorni facili, e leggera, piena e graffiata si aprono in ordine',async()=>{
  const p=await open(),A=p.w.VoiceLoud.ac,Z=A.limiti(acP(64,66),null),st=(log,d='2026-12-28',i='2026-12-27')=>A.stato({v:1,log},Z,d,i);
  let s=st([]);assert.deepEqual([...s.next],['L',65]);assert.equal(s.chiuso('P',65),'');assert.match(s.chiuso('P',66),/Prima serve Fa3 piena/);assert.equal(s.chiuso('L',67),'');assert.match(s.chiuso('L',68),/Sol3 leggera/);assert.match(s.chiuso('P',67),/Sol3 leggera/);assert.match(s.chiuso('G',62),/6 giorni di voce piena: finora 0/);
  s=st([{d:'2026-12-28',k:'L',n:65,e:1}]);assert.deepEqual([...s.next],['P',65]);s=st([{d:'2026-12-28',k:'L',n:65,e:3}]);assert.equal(s.next,null,'leggera faticosa: niente piena');
  s=st([{d:'2026-12-28',k:'L',n:65,e:1},{d:'2026-12-28',k:'P',n:65,e:1},{d:'2026-12-28',k:'P',n:65,e:1}]);assert.equal(s.gg('P',65),1,'un giorno vale uno');assert.equal(s.next,null,'per oggi basta');
  assert.equal(st([...acLog('P',65,1),{d:acD(9),k:'P',n:65,e:3}]).vinto('P',65),true,'conquistata resta');assert.equal(st([...acLog('P',65,1,1,2),{d:acD(9),k:'P',n:65,e:3}]).gg('P',65),1,'tanta fatica toglie un giorno');
  assert.equal(st([...acLog('P',65,1,2),...acLog('P',65,5,4)]).gg('P',65),0,'con fatica o in falsetto non conta');
  const sei=[...acLog('P',65,1),...acLog('P',66,5)];s=st(sei);assert.equal(s.chiuso('G',62),'');assert.match(s.chiuso('G',63),/Do♯?3|Re3 graffiata/);assert.match(st([...sei,...acLog('G',62,10)]).chiuso('G',63),/^$/);
  const g4=[...sei,...acLog('G',62,10),...acLog('G',63,14),...acLog('G',64,18)];assert.match(st(g4).chiuso('G',65),/Sol3 piena e pulita: il graffio va su note/);assert.match(st([...sei,{d:'2026-12-27',k:'G',n:62,e:1}]).chiuso('G',62),/Ieri hai già graffiato/);
  assert.match(st([...sei,...Array(8).fill({d:'2026-12-28',k:'G',n:62,e:2})]).chiuso('G',62),/Per oggi basta graffio/);
  const Y=A.limiti(acP(64,70,{young:true}),null),y=A.stato({v:1,log:sei},Y,'2026-12-28','2026-12-27');assert.match(y.chiuso('G',62),/voce in crescita/);assert.equal(y.next,null);assert.equal(y.tutto,true);done(p)});

test('acuti: la prova riesce solo con la nota tenuta e il suono giusto, e il motivo è chiaro',async()=>{
  const p=await open(),A=p.w.VoiceLoud.ac,run=(k,f,secs=4)=>{const r={k,n:72,t:0,voce:0,M:[],H:[],h:0,best:0,buco:0,x:0,s:0};let y='';for(let t=0;t<secs&&!y;t+=.02)y=A.passo(r,{ok:true,m:72,x:false,s:false,...f(t)},.02);return[y,y?r.t:A.motivo(r)]};
  let r=run('P',()=>({}));assert.equal(r[0],'ok');assert.ok(Math.abs(r[1]-2)<.05);assert.equal(run('P',t=>t%.6<.15?{ok:false}:{})[0],'ok','un buco breve non conta');assert.match(run('P',t=>t%1<.4?{ok:false}:{})[1],/durata 0,6 secondi: ne servono 2/);
  assert.match(run('P',()=>({x:true}))[1],/uscita graffiata/);assert.match(run('G',()=>({}))[1],/uscita pulita/);r=run('G',()=>({x:true}));assert.equal(r[0],'ok');assert.ok(Math.abs(r[1]-1)<.05);assert.match(run('P',()=>({s:true}))[1],/sembra spinto/);
  assert.match(run('P',()=>({ok:false,m:60}))[1],/un'ottava sotto/);assert.match(run('P',()=>({ok:false,m:70}))[1],/2 semitoni sotto/);assert.match(run('P',()=>({ok:false,m:null}))[1],/Non ti ho sentito/);assert.equal(run('P',t=>({x:t<1.5}))[0],'ok','si può ripulire la nota strada facendo');done(p)});

test('acuti: con la voce distorta la nota si riconosce dalle armoniche anche quando quella dal vivo salta',async()=>{
  // Come il Do5 del video di Aldo: prima armonica debole, seconda fortissima, righe a un terzo della nota.
  const N=48000*2,x=new Float32Array(N),f=hz(72);let s=5;const rnd=()=>(s=(s*16807)%2147483647)/2147483647-.5,L=[[1,0],[2,22],[3,15],[4,5],[5,-4],[6,0],[1/3,-2],[2/3,2],[4/3,-1],[5/3,4],[7/3,6]];
  for(let i=0;i<N;i++){let v=0;for(const[k,d]of L)v+=10**(d/20)*Math.sin(2*Math.PI*f*k*i/48000+k);x[i]=v*.012+rnd()*.05}
  const p=await open(),V=p.w.VoiceLoud,A=V.ac;p.mic(x);p.click('mic');await p.wait(700);assert.ok(Math.abs(V.S.m-72)>1,'dal vivo sbaglia: '+V.S.m);assert.equal(A.giusta(72),true);assert.equal(A.ruvida(72),true);for(const n of[60,65,67,79,84])assert.equal(A.pettine(n),false,'nota '+n);
  for(const[pr,n]of[['overdrive',60],['belt',64],['falsetto',69]]){p.mic(voice({...P[pr],f0:hz(n)}));await p.wait(500);assert.equal(A.giusta(n),true,pr);assert.equal(A.ruvida(n),false,pr+' è pulita');for(const d of[-12,-7,-5,5,7,12])assert.equal(A.giusta(n+d),false,pr+' '+d)}done(p)});

test('acuti: dalla domanda sulla voce alla prova col microfono, giudizio e registro; i tre falliti chiudono la nota per oggi',async()=>{
  const p=await acOpen();p.mic(voice({...P.pulita,f0:hz(65)}));assert.equal(p.text('atit'),'Scala degli acuti');assert.match(p.text('accard'),/com'è la voce oggi/);acB(p,'bene').click();assert.equal(acLS(p).ok,'2026-12-28');assert.match(p.text('accard'),/Leggera.*Fa3/);
  acB(p,'suona').click();assert.ok(Math.abs(p.st.tones.at(-1)-hz(65))<.5);acB(p,'via').click();await p.wait(300);assert.ok(p.w.VoiceLoud.ac.run);assert.match(p.text('accard'),/Ascolta la nota/);assert.equal(acLS(p).log.length,0);
  p.w.VoiceLoud.ac.CA.attesa=.2;for(let i=0;i<60&&!acB(p,'e1');i++)await p.wait(100);assert.match(p.text('accard'),/Fa3 leggera: riuscita/);assert.equal(acB(p,'e4'),null,'falsetto si chiede solo sulla piena');acB(p,'e1').click();
  assert.deepEqual(acLS(p).log,[{d:'2026-12-28',k:'L',n:65,e:1}]);assert.match(p.text('accard'),/Piena e pulita.*Fa3/);assert.ok(p.d.querySelector('[data-c=L65] i'),'provata oggi');
  p.mic(voice({...P.pulita,f0:hz(60)}));p.w.VoiceLoud.ac.CA.finestra=.6;for(let j=0;j<3;j++){acB(p,'via').click();await p.wait(50);for(let i=0;i<40&&p.w.VoiceLoud.ac.run;i++)await p.wait(60);assert.match(p.text('accard'),/5 semitoni sotto/)}
  assert.match(p.text('accard'),/Tre tentativi/);assert.deepEqual(acLS(p).log[1],{d:'2026-12-28',k:'P',n:65,e:0});acB(p,'ok').click();assert.match(p.text('accard'),/Per oggi basta/);
  p.d.querySelector('[data-c=P67]').click();assert.match(p.text('accard'),/Nota scelta.*Prima serve Fa♯3 piena/);assert.equal(acB(p,'via'),null);p.$('acg').value='72';p.$('acg').dispatchEvent(new p.w.Event('change'));assert.equal(acLS(p).g,72);assert.ok(p.d.querySelector('[data-c=G72]'));
  p.d.querySelector('[data-c=L65]').click();acB(p,'via').click();await p.wait(80);assert.ok(p.w.VoiceLoud.ac.run);p.click('back');await p.wait(60);assert.equal(p.w.VoiceLoud.ac.run,null,'uscendo si ferma');assert.match(p.text('mac'),/Piena fino a Mi3, traguardo Do4/);
  p.d.querySelector('#m-al [data-act=acuti]').click();p.click('acclr');assert.equal(acLS(p).log.length,2);p.click('acclr');assert.equal(acLS(p).log.length,0);done(p)});

test('acuti: voce roca, alcol o dolore chiudono la giornata e il motivo non viene mai salvato',async()=>{
  const p=await acOpen();for(const[b,t]of[['roca',/foniatra/],['alcol',/attenua il dolore/]]){acB(p,b).click();assert.match(p.text('accard'),/Per oggi la scala è chiusa/);assert.match(p.text('accard'),t);assert.deepEqual(Object.keys(acLS(p)).sort(),['g','log','st','v']);assert.doesNotMatch(p.w.localStorage.getItem('vl-acuti'),/roca|alcol|male/);acB(p,'riapri').click();assert.match(p.text('accard'),/com'è la voce/)}
  acB(p,'bene').click();p.mic(voice({...P.pulita,f0:hz(65)}));p.w.VoiceLoud.ac.CA.attesa=.1;acB(p,'via').click();for(let i=0;i<60&&!acB(p,'male');i++)await p.wait(100);acB(p,'male').click();assert.match(p.text('accard'),/chiusa.*dolore/);assert.equal(acLS(p).log.length,0);assert.equal(acLS(p).ok,undefined);
  p.w.VoiceLoud.setClock(()=>new Date(2026,11,29,12));p.click('back');await p.wait(40);p.d.querySelector('#m-al [data-act=acuti]').click();assert.match(p.text('accard'),/com'è la voce/,'il giorno dopo si riapre');done(p)});

test('acuti: senza Voice test lo chiede; la scala dell\'allievo resta separata da quella del proprietario',async()=>{
  const p=await open({storage:{'vl-allievi':JSON.stringify({v:1,al:[{id:1,n:'Anna',c:1,vt:{...acP(71,81),sex:'f'}}],les:[]})}});p.click('ar-studio');assert.equal(p.text('mac'),'Prima serve il Voice test');p.d.querySelector('#m-al [data-act=acuti]').click();assert.equal(p.$('acneed').hidden,false);assert.equal(p.$('acbody').hidden,true);p.click('actest');assert.equal(p.text('atit'),'Voice test');
  p.click('back');await p.wait(40);p.d.querySelector('#menu [data-up]').click();await p.wait(40);p.click('ar-lezioni');p.d.querySelector('#lstud [data-al="1"]').click();assert.match(p.text('sacx'),/Da Si3 verso Mi4/);p.click('sac');assert.match(p.text('acwho'),/Canta: Anna/);acB(p,'bene').click();
  assert.ok(JSON.parse(p.w.localStorage.getItem('vl-allievi')).al[0].ac.ok);assert.equal(acLS(p),null);done(p)});
