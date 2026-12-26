const CACHE='htl-praxis-v8.0.27-release';
const ASSETS=['./','./index.html','./styles.css','./app.js','./subgroups826.js','./group-transitions.js','./extra.js','./pdf-lib-bundle.js','./report-pdf823.js','./laufzettel-template824.js','./laufzettel824.js','./room.js','./general7521.js','./general-class.js','./deadlines801.js','./classes805.js','./patch806.js','./dashboard807.js','./patch809.js','./repair811.js','./unit-checklists.js','./media755.js','./pages756.js','./lesson757.js','./school-calendar825.js','./planning7528.js','./timepicker7528.js','./clipboard7528.js','./random7536.js','./lottery7538.js','./student-tasks7539.js','./ui7544.js','./config.js','./msal-browser.min.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)));
});

self.addEventListener('activate',event=>{
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('htl-praxis-')&&k!==CACHE).map(k=>caches.delete(k))))
  ]));
});

self.addEventListener('message',event=>{
  if(event.data?.type==='SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  if(url.pathname.endsWith('/version.json')){
    event.respondWith(fetch(event.request,{cache:'no-store'}));
    return;
  }
  // Microsoft Graph and signed OneDrive download URLs go directly through the browser.
  if(url.origin!==self.location.origin)return;
  // Prefer fresh files while online; keep offline support as fallback.
  event.respondWith(fetch(event.request).then(resp=>{
    if(resp && resp.ok){const copy=resp.clone();caches.open(CACHE).then(c=>c.put(event.request,copy));}
    return resp;
  }).catch(()=>caches.match(event.request).then(hit=>hit||caches.match(event.request,{ignoreSearch:true}))));
});
