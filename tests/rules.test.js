// Regole Firestore vere, provate nell'emulatore di Google (serve Java 25): npm run test:rules
const {test,beforeEach}=require('node:test');const assert=require('node:assert/strict');
const PROJ='demo-voiceloud',HOST='http://'+(process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8085'),DB=`/v1/projects/${PROJ}/databases/(default)/documents`;
const ROOT='2wFHA2qaIpZ3CEZxAB5earFaiwO2',b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const tok=u=>u==='owner'?'owner':`${b({alg:'none',typ:'JWT'})}.${b({sub:u,user_id:u,aud:PROJ,iss:'https://securetoken.google.com/'+PROJ,iat:0,exp:4e9,email:u+'@example.com',email_verified:true})}.`;
const val=v=>v===null?{nullValue:null}:typeof v==='number'?{integerValue:String(v)}:{stringValue:v},fields=o=>({fields:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,val(v)]))});
async function call(who,method,url,body){const r=await fetch(HOST+url,{method,headers:{'content-type':'application/json',...(who?{authorization:'Bearer '+tok(who)}:{})},body:body&&JSON.stringify(body)});const j=await r.json().catch(()=>null);
  assert.ok([200,403,404].includes(r.status),`${method} ${url}: ${r.status} ${JSON.stringify(j)}`);return{s:r.status,j}}
const doc=(u,ruolo='attesa',ins=null,x={})=>({nome:u,email:u+'@example.com',ruolo,ins,insNome:ins?'Ins':null,creato:1,...x});
const create=(who,u,d)=>call(who,'POST',`${DB}/utenti?documentId=${u}`,fields(d)).then(r=>r.s);
const read=(who,u)=>call(who,'GET',`${DB}/utenti/${u}`).then(r=>r.s);
const upd=(who,u,o)=>call(who,'PATCH',`${DB}/utenti/${u}?currentDocument.exists=true&`+Object.keys(o).map(k=>'updateMask.fieldPaths='+k).join('&'),fields(o)).then(r=>r.s);
const del=(who,u)=>call(who,'DELETE',`${DB}/utenti/${u}`).then(r=>r.s);
const list=(who,ins)=>call(who,'POST',`${DB}:runQuery`,{structuredQuery:{from:[{collectionId:'utenti'}],...(ins?{where:{fieldFilter:{field:{fieldPath:'ins'},op:'EQUAL',value:val(ins)}}}:{})}}).then(r=>r.s===200?r.j.filter(x=>x.document).length:r.s);
beforeEach(async()=>{await call('owner','DELETE',`/emulator/v1/projects/${PROJ}/databases/(default)/documents`);
  for(const d of[[ROOT,'admin'],['ad2','admin'],['ins1','insegnante'],['ins2','insegnante'],['stu1','studente','ins1'],['stu2','studente','ins2'],['att','attesa']])assert.equal(await create('owner',d[0],doc(...d)),200)});

test('regole: chi accede crea solo la propria scheda, in attesa',async()=>{
  assert.equal(await create('nuovo','nuovo',doc('nuovo','admin')),403,'non può nominarsi admin');
  assert.equal(await create('nuovo','nuovo',doc('nuovo','studente')),403);
  assert.equal(await create('nuovo','nuovo',doc('nuovo','attesa','ins1')),403,'non può scegliersi l\'insegnante');
  assert.equal(await create('nuovo','nuovo',doc('nuovo','attesa',null,{email:'altro@example.com'})),403,'email di un altro');
  assert.equal(await create('nuovo','nuovo',doc('nuovo','attesa',null,{altro:'x'})),403);
  assert.equal(await create('nuovo','finto',doc('nuovo')),403);assert.equal(await create(null,'nuovo',doc('nuovo')),403);
  assert.equal(await create('nuovo','nuovo',doc('nuovo')),200);assert.equal(await read('nuovo','nuovo'),200)});
test('regole: l\'amministratore principale entra come admin anche col database vuoto',async()=>{await del('owner',ROOT);
  assert.equal(await read(ROOT,ROOT),404);assert.equal(await create(ROOT,ROOT,doc(ROOT,'admin')),200);assert.ok(await list(ROOT)>=7)});
test('regole: solo un admin cambia i ruoli, e nessuno tocca l\'amministratore principale',async()=>{
  for(const u of['att','stu1','ins1',null]){assert.equal(await upd(u,'att',{ruolo:'studente'}),403,String(u));assert.equal(await del(u,'stu1'),403)}
  assert.equal(await upd('stu1','stu1',{ruolo:'admin'}),403);assert.equal(await upd('stu1','stu1',{ins:'ins2',insNome:'x'}),403);
  assert.equal(await upd(ROOT,'att',{ruolo:'insegnante'}),200);assert.equal(await upd('ad2','att',{ruolo:'studente'}),200);
  assert.equal(await upd(ROOT,'att',{ruolo:'capo'}),403);assert.equal(await upd(ROOT,'att',{email:'x'}),403);
  assert.equal(await upd('ad2',ROOT,{ruolo:'studente'}),403);assert.equal(await del('ad2',ROOT),403);assert.equal(await upd(ROOT,ROOT,{ruolo:'attesa'}),403);
  assert.equal(await upd(ROOT,'ad2',{ruolo:'studente'}),200);assert.equal(await upd('ad2','att',{ruolo:'admin'}),403,'chi non è più admin perde subito il permesso');
  assert.equal(await del(ROOT,'att'),200)});
test('regole: si assegna solo uno studente a un insegnante vero',async()=>{
  assert.equal(await upd(ROOT,'stu1',{ins:'ins2',insNome:'B'}),200);assert.equal(await upd(ROOT,'stu1',{ins:ROOT,insNome:'A'}),200,'anche un admin può insegnare');
  assert.equal(await upd(ROOT,'stu1',{ins:'stu2',insNome:'B'}),403);assert.equal(await upd(ROOT,'stu1',{ins:'nessuno',insNome:'B'}),403);
  assert.equal(await upd(ROOT,'ins1',{ins:'ins2',insNome:'B'}),403,'un insegnante non è studente');
  assert.equal(await upd(ROOT,'stu1',{ruolo:'insegnante'}),403,'cambiando ruolo si toglie l\'assegnazione');assert.equal(await upd(ROOT,'stu1',{ruolo:'insegnante',ins:null,insNome:null}),200)});
test('regole: ognuno vede solo ciò che gli spetta',async()=>{
  assert.equal(await list(ROOT),7);assert.equal(await list('ad2'),7);
  for(const u of['ins1','stu1','att',null])assert.equal(await list(u),403,String(u));
  assert.equal(await list('ins1','ins1'),1);assert.equal(await list('ins1','ins2'),403);assert.equal(await list('stu1','ins1'),403);
  assert.equal(await read('ins1','stu1'),200);assert.equal(await read('ins1','stu2'),403);assert.equal(await read('stu1','stu2'),403);assert.equal(await read('stu1','ins1'),403);assert.equal(await read('stu1','stu1'),200);
  await upd(ROOT,'ins1',{ruolo:'attesa'});assert.equal(await list('ins1','ins1'),403,'un ex insegnante non vede più gli studenti');
  assert.equal((await call(ROOT,'POST',`${DB}/altro?documentId=x`,fields({a:1}))).s,403,'nessun\'altra raccolta')});

// Progressi condivisi: li scrive solo lo studente per il suo insegnante, li legge solo quell'insegnante finché è assegnato.
const P=(ins,x={})=>({ins,dev:'d1',agg:1,dati:'{"v":1}',...x}),purl=u=>`${DB}/progressi/${u}`;
const pset=(who,u,d)=>call(who,'PATCH',purl(u),fields(d)).then(r=>r.s),pget=(who,u)=>call(who,'GET',purl(u)).then(r=>r.s),pdel=(who,u)=>call(who,'DELETE',purl(u)).then(r=>r.s);
test('regole: i progressi li scrive solo lo studente, per il proprio insegnante e con soli i campi previsti',async()=>{
  for(const[w,u,d]of[['stu2','stu1',P('ins1')],['ins1','stu1',P('ins1')],[ROOT,'stu1',P('ins1')],[null,'stu1',P('ins1')],['stu1','stu1',P('ins2')],['stu1','stu1',P('ins1',{nome:'x'})],['stu1','stu1',P('ins1',{dati:'x'.repeat(8001)})],['stu1','stu1',P('ins1',{dati:1})],['att','att',P(null)],['ins1','ins1',P('ins1')]])assert.equal(await pset(w,u,d),403,w+' '+JSON.stringify(d).slice(0,80));
  assert.equal(await pget('stu1','stu1'),404);assert.equal(await pset('stu1','stu1',P('ins1')),200);assert.equal(await pset('stu1','stu1',P('ins1',{agg:2})),200)});
test('regole: i progressi li legge solo l\'insegnante del consenso, finché lo studente è suo',async()=>{
  assert.equal(await pget('ins1','stu1'),404,'non ancora condivisi');assert.equal(await pget('ins2','stu1'),403);await pset('stu1','stu1',P('ins1'));
  assert.equal(await pget('ins1','stu1'),200);assert.equal(await pget('stu1','stu1'),200);for(const u of['ins2','stu2','att','ad2',ROOT,null])assert.equal(await pget(u,'stu1'),403,String(u));
  for(const u of['ins1',ROOT])assert.equal((await call(u,'POST',`${DB}:runQuery`,{structuredQuery:{from:[{collectionId:'progressi'}]}})).s,403);
  await upd(ROOT,'stu1',{ins:'ins2',insNome:'B'});assert.equal(await pget('ins1','stu1'),403,'non è più il suo insegnante');assert.equal(await pget('ins2','stu1'),403,'il consenso non passa al nuovo');
  await upd(ROOT,'stu1',{ins:'ins1',insNome:'A'});await upd(ROOT,'ins1',{ruolo:'attesa'});assert.equal(await pget('ins1','stu1'),403,'non insegna più')});
test('regole: i progressi li cancella lo studente, sempre, o un admin',async()=>{
  await pset('stu1','stu1',P('ins1'));for(const u of['ins1','stu2',null])assert.equal(await pdel(u,'stu1'),403,String(u));
  await upd(ROOT,'stu1',{ruolo:'attesa',ins:null,insNome:null});assert.equal(await pdel('stu1','stu1'),200);
  await upd(ROOT,'stu2',{ins:'ins2',insNome:'B'});assert.equal(await pset('stu2','stu2',P('ins2')),200);assert.equal(await pdel(ROOT,'stu2'),200)});
