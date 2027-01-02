// Apre index.html in jsdom con microfono, audio, canvas e registratore simulati.
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const HTML=fs.readFileSync(process.env.HTML||process.env.HTML||process.env.HTML||process.env.HTML||path.join(__dirname,'..','index.html'),'utf8');
function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
  for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len;for(let i=0;i<n;i+=len)for(let j=0;j<len/2;j++){const c=Math.cos(a*j),s=Math.sin(a*j),k=i+j+len/2,vr=re[k]*c-im[k]*s,vi=re[k]*s+im[k]*c;re[k]=re[i+j]-vr;im[k]=im[i+j]-vi;re[i+j]+=vr;im[i+j]+=vi}}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pages=new Set();
function closeAll(){for(const w of pages){try{w.close()}catch(e){}}pages.clear()}
async function open(opt={}){
  const wl={req:0,rel:0},errors=[],feed={sig:new Float32Array(48000),mic:new Float32Array(48000),pos:0},files={},st={mic:opt.mic??'ok',decodeFails:false,rec:opt.recorder!==false,tones:[],starts:[],buffers:[]};
  const dom=new JSDOM(HTML,{url:'https://test.local/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
    if(opt.storage)for(const[k,v]of Object.entries(opt.storage))w.localStorage.setItem(k,v);
    if(!w.crypto||!w.crypto.subtle)Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});if(!w.TextEncoder)w.TextEncoder=TextEncoder;
    w.__vlFbCfg=null; // login spento salvo nei test del login
    if(opt.before)opt.before(w);
    w.ResizeObserver=class{constructor(cb){this.cb=cb}observe(e){w.setTimeout(()=>this.cb([{target:e}]),0)}unobserve(){}disconnect(){}};
    w.HTMLCanvasElement.prototype.getContext=function(){return new Proxy({},{get:(o,k)=>k==='createImageData'?(a,b)=>({data:new Uint8ClampedArray(a*b*4)}):(k in o?o[k]:()=>{}),set:(o,k,v)=>{o[k]=v;return true}})};
    w.HTMLElement.prototype.getBoundingClientRect=()=>({width:360,height:200,top:0,left:0});
    w.scrollTo=()=>{};w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder; // nei browser ci sono, in jsdom no
    const read=n=>{const s=feed.sig,o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=s[(feed.pos+i)%s.length];return o};
    class An{constructor(){this.fftSize=8192}getFloatTimeDomainData(a){a.set(read(a.length))}
      getFloatFrequencyData(a){const n=a.length*2,x=read(n),re=new Float64Array(n),im=new Float64Array(n);for(let i=0;i<n;i++)re[i]=x[i]*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));fft(re,im);
        for(let i=0;i<a.length;i++)a[i]=20*Math.log10(Math.hypot(re[i],im[i])/n*2+1e-12);feed.pos=(feed.pos+800)%feed.sig.length}
      connect(){}disconnect(){}}
    w.AudioContext=class{constructor(){this.sampleRate=48000;this.state='running';this.destination={}}get currentTime(){return w.performance.now()/1000}resume(){}createAnalyser(){return new An()}
      createMediaStreamSource(){feed.sig=feed.mic;feed.pos=0;return{connect(){},disconnect(){}}}
      async decodeAudioData(buf){if(st.decodeFails)throw new Error('bad');const d=typeof files.next==='function'?files.next():files.next;return{duration:d.length/48000,data:d,sampleRate:48000,length:d.length,numberOfChannels:1,getChannelData:()=>d}}
      createBuffer(ch,n,rate){const d=new Float32Array(n);st.buffers.push({rate,data:d});return{sampleRate:rate,length:n,duration:n/rate,numberOfChannels:ch,data:d,getChannelData:()=>d,copyToChannel(a){d.set(a)}}}
      createOscillator(){const o={type:'',frequency:{value:0},connect(){},start(){st.tones.push(o.frequency.value)},stop(){}};return o}
      createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){}}}
      createBufferSource(){const s={buffer:null,onended:null,connect(){},disconnect(){},start(when,off){off=off||0;st.starts.push(off);feed.sig=s.buffer.data;feed.pos=Math.round(off*48000)%feed.sig.length;s.t=w.setTimeout(()=>s.onended&&s.onended(),Math.max(0,(opt.fileMs||2500)-off*1000))},stop(){w.clearTimeout(s.t);s.onended&&s.onended()}};return s}};
    w.navigator.wakeLock={request:async()=>{wl.req++;return{addEventListener(){},release:async()=>{wl.rel++}}}};
    if(st.mic==='none')delete w.navigator.mediaDevices;
    else w.navigator.mediaDevices={getUserMedia:async()=>{if(st.mic==='deny')throw new Error('NotAllowedError');return{getTracks:()=>[{stop(){}}]}}};
    if(st.rec)w.MediaRecorder=class{static isTypeSupported(t){return t==='audio/webm'}constructor(s,o){this.mimeType=o&&o.mimeType;this.state='inactive'}start(){this.state='recording'}
      stop(){this.state='inactive';this.ondataavailable({data:new w.Blob([new Uint8Array(4000)],{type:'audio/webm'})});this.onstop()}};
    w.Blob.prototype.arrayBuffer=async function(){return new ArrayBuffer(8)};
    let u=0;w.URL.createObjectURL=()=>'blob:test/'+(u++);w.URL.revokeObjectURL=()=>{};
    w.addEventListener('error',e=>errors.push(e.message));
    w.console.error=(...a)=>errors.push(a.join(' '));
  }});
  const w=dom.window,d=w.document,$=id=>d.getElementById(id);pages.add(w);
  await sleep(30);
  return{w,d,$,errors,st,wl,
    mic(x){feed.mic=x;feed.sig=x;feed.pos=0},
    nextFile(x){files.next=x},
    text:id=>$(id).textContent.trim(),
    click:id=>$(id).click(),
    wait:sleep,
    close(){w.close()}};
}
module.exports={open,sleep,closeAll};
