// Generatore di voci sintetiche per i test: nessun audio reale, segnali con caratteristiche note.
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const res=(f,F,bw)=>1/Math.sqrt(1+((f-F)/bw)**2);
/**
 * opzioni: f0 (Hz), formants [[F,bw]], tilt (dB per ottava della sorgente), boost [[F,bw,dB]],
 * amp (picco 0..1), noise (rumore rispetto al picco), sub (subarmonica f0/2), vib {rate,cents}, secs, sr
 * jitter {cents,ms}: la nota salta a caso di ±cents ogni ms millisecondi (voce instabile)
 * h1: dB aggiunti alla prima armonica (negativo = fondamentale debole, come nelle voci piene Overdrive ed Edge dei sample CVT)
 * env {period,depth}: il volume crolla di depth (0..1) in period secondi e poi riparte (volume che crolla)
 */
function voice(o={}){
  const sr=o.sr||48000,secs=o.secs||3,N=Math.round(sr*secs),x=new Float32Array(N),r=rng(o.seed||7);
  const f0=o.f0||130,F=o.formants||[[700,90],[1200,110,-4],[2600,160,-16]],tilt=o.tilt??-6,boost=o.boost||[];
  const K=Math.max(1,Math.floor(7000/f0)),g=[0];
  for(let k=1;k<=K;k++){const f=k*f0;let vt=.04;F.forEach(([a,b,db=0])=>vt+=10**(db/20)*res(f,a,b));boost.forEach(([a,b,db])=>vt+=10**(db/20)*res(f,a,b));g[k]=10**(tilt*Math.log2(k)/20)*vt}
  if(o.h1)g[1]*=10**(o.h1/20);
  let ph=0,jc=0;const jn=o.jitter?Math.round(sr*o.jitter.ms/1000):0;
  for(let i=0;i<N;i++){const t=i/sr;if(jn&&i%jn===0)jc=(r()*2-1)*o.jitter.cents;const f=f0*2**(((o.vib?o.vib.cents*Math.sin(2*Math.PI*o.vib.rate*t):0)+jc)/1200);ph+=2*Math.PI*f/sr;
    let v=0;for(let k=1;k<=K;k++)v+=g[k]*Math.sin(k*ph+k*.7);
    if(o.sub)v+=o.sub*g[1]*Math.sin(ph/2)*(1+Math.sin(ph));
    x[i]=v}
  let m=0;for(let i=0;i<N;i++)m=Math.max(m,Math.abs(x[i]));
  const amp=o.amp??.3;for(let i=0;i<N;i++){x[i]=x[i]/m*amp+(o.noise?(r()-.5)*2*o.noise*amp:0);if(o.env)x[i]*=1-o.env.depth*((i/sr)%o.env.period)/o.env.period}
  return x}
const silence=(secs=1,sr=48000)=>new Float32Array(Math.round(secs*sr));
function wav(x,sr=48000){const b=Buffer.alloc(44+x.length*2);b.write('RIFF',0);b.writeUInt32LE(36+x.length*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
  b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(x.length*2,40);
  for(let i=0;i<x.length;i++)b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,x[i]))*32767),44+i*2);return b}
// Profili di voce usati nei test. Rappresentano le caratteristiche acustiche che l'app usa, non voci reali.
const P={
  pulita:{f0:130,tilt:-6,amp:.2},
  falsetto:{f0:300,tilt:-20,amp:.15,formants:[[600,120],[1100,140,-6],[2600,200,-20]]},
  twang:{f0:196,tilt:-8,amp:.25,boost:[[3000,250,14]],h1:-10},
  belt:{f0:330,tilt:-4,amp:.6,boost:[[3000,300,6]],formants:[[800,100],[1300,110],[2800,160]]},
  soffiato:{f0:150,tilt:-16,amp:.03,noise:1.2},
  distorta:{f0:130,tilt:-3,amp:.4,h1:-15,formants:[[650,100],[1300,110],[2600,160,-10]],noise:.3,sub:.06}, // Overdrive con Distortion
  vibrato:{f0:196,tilt:-6,amp:.25,vib:{rate:5.5,cents:60}},
  pressata:{f0:196,tilt:2,amp:.8,h1:-26}, // H1–H2 sotto -24 dB: oltre quello dell'Overdrive sano dei sample CVT
  growl:{f0:130,tilt:-12,amp:.35,noise:.5,sub:.3}, // scuro come i death growl del dataset EMVD (baricentro sotto 750 Hz)
  rasp:{f0:130,tilt:-6,amp:.4,noise:.35,sub:.06,boost:[[3000,300,8]]}, // brillante come gli scream del dataset EMVD
  curbing:{f0:196,tilt:-6,amp:.3,h1:-10}, // Curbing: metal parziale, H1–H2 sotto lo zero come nei sample CVT
  pulita220:{f0:220,tilt:-6,amp:.2},
  overdrive:{f0:196,tilt:-3,amp:.6,h1:-18,formants:[[650,100],[1300,110],[2600,160,-10]]}, // Overdrive: fondamentale debole (H1–H2 circa -15 dB nei sample CVT), F1 alto
  stretta_instabile:{f0:130,tilt:-8,amp:.4,noise:.5,sub:.06,jitter:{cents:80,ms:25}},
  stretta_crollo:{f0:130,tilt:-8,amp:.4,noise:.5,sub:.06,env:{period:.6,depth:.75}},
  stretta_rumore:{f0:130,tilt:-8,amp:.4,noise:.8,sub:.06},
  nasale220:{f0:220,tilt:-6,amp:.2,formants:[[700,150],[1200,110,-4],[2600,160,-16]],boost:[[260,50,6]]}
};
module.exports={voice,silence,wav,P};
