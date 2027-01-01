// Vista anatomica: la forma disegnata deve dare davvero le formanti ricevute, e le stime delle corde devono ordinare bene le voci vere.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),TV=require('./data/tratto-vocale.js');
const R=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),H=R('anatomia.html');
const ART=new Function(H.split('/*ART*/')[1].split('/*/ART*/')[0]+';return ART')();
const suona=(a,b)=>TV.form(ART.dia(a,b).map(d=>d*d*Math.PI/4),17);
test('tratto vocale: la tabella trascritta ridà le formanti calcolate nell\'articolo',()=>{for(const v in TV.CARTA)TV.form(TV.A[v],TV.LEN[v]).forEach((f,i)=>assert.ok(Math.abs(f/TV.CARTA[v][i]-1)<.07,v+' F'+(i+1)+' '+f))});
test('tratto vocale: le costanti della pagina vengono dalla tabella',()=>{const {O}=TV.modi();assert.ok(H.includes('OM='+JSON.stringify(O.map(x=>Math.round(x*1e3)))));assert.ok(H.includes('FT='+JSON.stringify(TV.tabella().map(Math.round))))});
test('tratto vocale: la forma disegnata, calcolata come un tubo, suona come la voce misurata',()=>{
  for(const[v,f1,f2]of[['i',325,2140],['e',450,1950],['a',730,1100],['o',530,800],['u',330,715]]){const F=suona(...ART.inv(f1,f2));assert.ok(Math.abs(F[0]/f1-1)<.08&&Math.abs(F[1]/f2-1)<.08,v+': chiesti '+[f1,f2]+', ottenuti '+F.map(Math.round))}});
test('tratto vocale: dalle sole F1 e F2 ritrova le forme misurate in risonanza',()=>{const cor=(a,b)=>{const m=x=>x.reduce((s,y)=>s+y)/x.length,p=m(a),q=m(b);let s=0,t=0,u=0;a.forEach((x,i)=>{s+=(x-p)*(b[i]-q);t+=(x-p)**2;u+=(b[i]-q)**2});return s/Math.sqrt(t*u)};
  for(const v of TV.V){const F=TV.form(TV.A[v],17),r=cor(ART.dia(...ART.inv(F[0],F[1])),TV.A[v].map(a=>Math.sqrt(a*4/Math.PI)));assert.ok(r>.75,v+' '+r)}});
test('tratto vocale: lingua e gola si muovono nel verso giusto',()=>{const m=(d,a,b)=>d.slice(a,b).reduce((s,x)=>s+x)/(b-a),d=(x,y)=>ART.dia(...ART.inv(x,y)),i=d(325,2140),a=d(730,1000),u=d(330,715);
  assert.ok(m(i,12,20)>2*m(a,12,20),'gola larga nella i, stretta nella a');assert.ok(m(a,31,38)>2*m(i,31,38),'bocca aperta nella a');assert.ok(u[43]<.6*a[43],'labbra strette nella u')});
const I=R('index.html'),C0=I.indexOf('function corpo(S){'),corpo=new Function('cl','vRange','vp',I.slice(C0,I.indexOf('// Lunghezza del tratto per',C0))+';return corpo')((v,a,b)=>Math.max(a,Math.min(b,v)),p=>p,()=>null);
test('corde: la voce soffiata non risulta più chiusa del belting; prima una soffiata vera risultava chiusa al 100%',()=>{
  // Mediane misurate dall'app sugli esempi VocalSet (scala-soffiata-f3, scala-soffiata-m3, scala-belting-f2, scala-belting-m2).
  const s=[{m:67.4,h1h2:-4.22,sf:-22.5,F:[700,1300]},{m:52,h1h2:1.3,sf:-28,F:[600,1200]}].map(corpo),b=[{m:67.2,h1h2:-3.35,sf:-12,F:[700,1300]},{m:54.8,h1h2:-.3,sf:-6.2,F:[600,1200]}].map(corpo);
  for(const x of s)for(const y of b){assert.ok(x.cq<y.cq-.08,JSON.stringify([x,y]));assert.ok(x.ta<y.ta)}assert.ok(s[1].gap>.1);assert.ok(b.every(y=>y.gap===0&&y.cq>.5))});
test('corde: il cricotiroideo cresce con la nota',()=>{const c=m=>corpo({m,h1h2:3,sf:-18,F:[600,1200]}).ct;assert.ok(c(50)<c(60)&&c(60)<c(70))});
