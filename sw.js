// Service worker: l'app si apre anche senza rete. Prima prova la rete (versione più nuova), poi la copia salvata.
const CACHE='voiceloud-v1';
const FILES=['./','./index.html','./anatomia.html','./gola.html','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-180.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.filter(f=>!/anatomia|gola/.test(f))).then(()=>Promise.all(['./anatomia.html','./gola.html'].map(f=>c.add(f).catch(()=>{}))))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // Salva solo risposte vere dell'app: mai il rimando alla pagina di login (Cloudflare Access) o un errore.
  // I file in vendor/ hanno la versione nel nome e non cambiano mai: dopo il primo uso si leggono dal telefono.
  if(u.pathname.includes('/vendor/')){e.respondWith(caches.match(e.request).then(m=>m||fetch(e.request).then(r=>{if(cacheable(r)){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c))}return r})));return}
  e.respondWith(fetch(e.request).then(r=>{if(cacheable(r)){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
function cacheable(r){return r.ok&&r.type==='basic'&&!r.redirected&&r.status===200}
