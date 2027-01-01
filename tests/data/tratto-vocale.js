// Da dove vengono OM, M1, M2 e FT in anatomia.html. `node tests/data/tratto-vocale.js` li ristampa.
// Aree (cm²) del tratto vocale di un adulto in risonanza magnetica: Story 2008, "Comparison of magnetic resonance imaging-based vocal tract area functions
// obtained from the same speaker in 1994 and 2002", J Acoust Soc Am 123(1):327-335, tabella I, https://pmc.ncbi.nlm.nih.gov/articles/PMC2377017/
// 44 sezioni dalle corde alle labbra. La tabella è stata trascritta da un lettore automatico della pagina: la riprova è che le formanti calcolate qui
// stanno entro il 7% di quelle calcolate nell'articolo per i, a, u, o, æ (F1, F2, F3).
const V=['i','a','u','o','ae','e'],LEN={i:16.9,a:17.09,u:19.59,o:18.33,ae:16.11,e:17},CARTA={i:[325,2139,2976],a:[694,942,2948],u:[314,702,2298],o:[499,768,2421],ae:[810,1655,2310]};
const A={};`
0.51,0.56,0.54,0.38,0.31,0.37
0.59,0.62,0.61,0.45,0.21,0.30
0.62,0.66,0.66,0.57,0.18,0.24
0.72,0.78,0.75,0.77,0.23,0.23
1.24,0.97,1.13,1.31,0.33,0.29
2.30,1.16,1.99,1.92,0.50,0.41
3.30,1.12,2.83,1.74,0.78,0.58
3.59,0.82,2.90,1.11,0.96,0.82
3.22,0.55,2.52,0.75,0.85,0.97
2.86,0.45,2.40,0.59,0.63,0.82
3.00,0.37,2.83,0.57,0.46,0.62
3.61,0.29,3.56,0.68,0.36,0.54
4.39,0.21,3.99,0.73,0.33,0.54
4.95,0.15,3.89,0.67,0.46,0.68
5.17,0.16,3.50,0.58,0.73,1.09
5.16,0.25,3.04,0.49,1.00,1.62
5.18,0.34,2.64,0.44,1.30,2.03
5.26,0.43,2.44,0.42,1.66,2.35
5.20,0.54,2.31,0.49,1.97,2.51
5.02,0.61,2.07,0.53,2.06,2.39
4.71,0.67,1.80,0.38,2.03,2.22
4.13,0.98,1.52,0.30,2.01,2.13
3.43,1.76,1.14,0.45,1.89,2.00
2.83,2.75,0.74,0.61,1.66,1.78
2.32,3.52,0.42,0.71,1.49,1.58
1.83,4.08,0.22,0.79,1.42,1.43
1.46,4.74,0.14,0.86,1.37,1.31
1.23,5.61,0.20,1.01,1.34,1.23
1.08,6.60,0.47,1.41,1.41,1.24
0.94,7.61,0.89,2.09,1.58,1.38
0.80,8.48,1.15,3.00,1.82,1.61
0.67,9.06,1.42,4.10,2.19,1.82
0.55,9.29,2.17,5.16,2.63,1.96
0.46,9.26,3.04,6.22,2.97,2.01
0.40,9.06,3.69,7.34,3.17,2.00
0.36,8.64,4.70,8.15,3.40,1.95
0.35,7.91,5.74,8.61,3.56,1.77
0.35,6.98,5.41,8.37,3.57,1.48
0.38,6.02,3.82,6.76,3.58,1.30
0.51,5.13,2.34,4.37,3.44,1.21
0.74,4.55,1.35,2.30,3.15,1.10
0.92,4.52,0.65,1.06,3.38,0.99
0.96,4.71,0.29,0.58,3.99,0.91
0.91,4.72,0.16,0.47,4.17,0.78
`.trim().split("\n").forEach(l=>l.split(",").forEach((x,j)=>(A[V[j]]=A[V[j]]||[]).push(+x)));
// catena di tubi con perdite semplici e radiazione alle labbra; formanti = massimi di |U labbra / U glottide|
const c=35000,rho=.00114;
function H(a,L,f){const w=2*Math.PI*f,dx=L/a.length;let k=w/c; // stato (P,U) dalle labbra: P=Zr U
  const aL=a[a.length-1],r=Math.sqrt(aL/Math.PI),kr=k*r,Z0=rho*c/aL;let Ur=1,Ui=0,Pr=Z0*kr*kr/4,Pi=Z0*kr*.8;
  for(let i=a.length-1;i>=0;i--){const z=rho*c/a[i],al=.0007*Math.sqrt(f)/Math.sqrt(a[i])*.3+.0004,g=[al*dx,k*dx]; // gamma=al+jk
    const ch=[Math.cosh(g[0])*Math.cos(g[1]),Math.sinh(g[0])*Math.sin(g[1])],sh=[Math.sinh(g[0])*Math.cos(g[1]),Math.cosh(g[0])*Math.sin(g[1])];
    const P2r=ch[0]*Pr-ch[1]*Pi+z*(sh[0]*Ur-sh[1]*Ui),P2i=ch[0]*Pi+ch[1]*Pr+z*(sh[0]*Ui+sh[1]*Ur),U2r=ch[0]*Ur-ch[1]*Ui+(sh[0]*Pr-sh[1]*Pi)/z,U2i=ch[0]*Ui+ch[1]*Ur+(sh[0]*Pi+sh[1]*Pr)/z;
    Pr=P2r;Pi=P2i;
    // pareti cedevoli: ammettenza in parallelo per unita' di lunghezza (Sondhi-like massa)
    const per=2*Math.sqrt(Math.PI*a[i])*dx, m=1.5,b=1600, den=b*b+(w*m)**2,Yr=per*b/den,Yi=-per*w*m/den;
    Ur=U2r+Yr*Pr-Yi*Pi;Ui=U2i+Yr*Pi+Yi*Pr}
  return 1/(Ur*Ur+Ui*Ui)}
function form(a,L,n=3){const o=[];let p=0,q=H(a,L,150);for(let f=160;f<5000&&o.length<n;f+=10){const h=H(a,L,f);if(q>p&&q>=h&&f>170){const y0=Math.log(p),y1=Math.log(q),y2=Math.log(h);o.push(f-10+5*(y0-y2)/(y0-2*y1+y2))}p=q;q=h}return o}
function modi(){const N=44,D=V.map(v=>A[v].map(a=>Math.sqrt(a*4/Math.PI))),O=Array.from({length:N},(_,i)=>D.reduce((s,d)=>s+d[i],0)/V.length),X=D.map(d=>d.map((x,i)=>x-O[i]));
  let G=X.map(a=>X.map(b=>a.reduce((s,x,i)=>s+x*b[i],0)));const P=[],tot=G.reduce((s,r,i)=>s+r[i],0);let q=0;
  for(let k=0;k<2;k++){let v=X.map((_,i)=>1+i*.3*(k+1)),l=0;for(let it=0;it<5000;it++){const w=G.map(r=>r.reduce((s,g,j)=>s+g*v[j],0));l=Math.hypot(...w);v=w.map(x=>x/l)}q+=l/tot;P.push(O.map((_,i)=>X.reduce((s,x,j)=>s+x[i]*v[j],0)/Math.sqrt(l)));G=G.map((r,i)=>r.map((g,j)=>g-l*v[i]*v[j]))}
  return{O,P,quota:q}}
function tabella(){const{O,P}=modi(),T=[];for(let i=0;i<15;i++)for(let j=0;j<13;j++)T.push(...form(O.map((o,k)=>{const x=Math.max(.25,o+(i-7)*P[0][k]+(j/1.5-4)*P[1][k]);return x*x*Math.PI/4}),17));return T}
module.exports={V,LEN,CARTA,A,form,modi,tabella};
if(require.main===module){const r=(a,k)=>JSON.stringify(a.map(x=>Math.round(x*k))),{O,P,quota}=modi();console.error('variazione spiegata',quota);console.log('const OM='+r(O,1e3)+',\nM1='+r(P[0],1e3)+',\nM2='+r(P[1],1e3)+',\nFT='+r(tabella(),1)+';')}
