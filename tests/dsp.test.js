// Test degli algoritmi di analisi (nota e formanti) su segnali sintetici con valori noti.
const test=require('node:test');const assert=require('node:assert/strict');
const {open}=require('./harness');const {voice}=require('./synth');
let p,V;
test.before(async()=>{p=await open();V=p.w.VoiceLoud});
test.after(()=>p.close());
const last=(x,n=2048)=>x.subarray(x.length-n);

test('nota: YIN riconosce le frequenze da Mi1 a Sol5 entro 0,5%',()=>{
  for(const f of [82.41,98,110,130.81,146.83,196,220,261.63,329.63,392,440,523.25,659.26,783.99]){
    const r=V.yin(last(voice({f0:f,secs:.2})));
    assert.ok(Math.abs(r.f/f-1)<.005,`atteso ${f} Hz, trovato ${r.f.toFixed(2)}`);
    assert.ok(r.clar>.9,`chiarezza bassa su ${f} Hz: ${r.clar}`)}});

test('nota: un suono di solo rumore ha chiarezza bassa',()=>{
  const x=voice({f0:150,secs:.2,amp:.001,noise:300});const r=V.yin(last(x));assert.ok(r.clar<.6,'chiarezza '+r.clar)});

for(const [nome,F1,F2] of [['a',700,1200],['e',400,2000],['o',450,850]])
  test(`formanti: vocale ${nome} (F1 ${F1}, F2 ${F2}) stimata entro il 15%`,()=>{
    const x=voice({f0:110,secs:.2,formants:[[F1,80],[F2,100,-4],[2600,150,-16]]});
    const L=V.lpc(last(x));assert.ok(L&&L.F.length>=2,'formanti non trovati');
    assert.ok(Math.abs(L.F[0]/F1-1)<.15,`F1 atteso ${F1}, trovato ${Math.round(L.F[0])}`);
    assert.ok(Math.abs(L.F[1]/F2-1)<.15,`F2 atteso ${F2}, trovato ${Math.round(L.F[1])}`)});

test('formanti: il silenzio non produce formanti',()=>{assert.equal(V.lpc(new Float32Array(2048)),null)});
test('pesatura A: valori della norma a 50 Hz, 100 Hz, 1 kHz e 10 kHz',()=>{
  const aw=V.aw;
  assert.ok(Math.abs(aw(1000))<.1,'1 kHz '+aw(1000));assert.ok(Math.abs(aw(100)+19.1)<.2,'100 Hz '+aw(100));assert.ok(Math.abs(aw(10000)+2.5)<.2,'10 kHz '+aw(10000));
  assert.ok(Math.abs(aw(50)+30.2)<.3,'50 Hz '+aw(50))});

test('nota: voce piena con fondamentale debole (Overdrive, Edge) resta nell\'ottava giusta',()=>{
  // Nei sample CVT di Overdrive la prima armonica è anche 20 dB sotto la seconda e YIN sceglieva l'ottava sopra.
  for(const f of [146.83,196,261.63,329.63,440])for(const h1 of [-12,-20]){
    const r=V.yin(last(voice({f0:f,tilt:-3,h1,formants:[[650,100],[1300,110],[2600,160,-10]],secs:.2})));
    assert.ok(Math.abs(r.f/f-1)<.01,`atteso ${f} Hz con H1 ${h1} dB, trovato ${r.f.toFixed(1)}`)}});
