/* Change this content revision together with the bundled atlas or app. */
const prefix='zhang-injection-planner-';
const cacheName=prefix+'46122a5b8cbe1277';
const base=new URL('./',self.location.href);
const shell=['index.html','planner.css','geometry.js','planner.js','data/atlas.js','data/catalog.js','data/tracer-green/178486243.webp'];
const paths=new Set(shell.map(path=>new URL(path,base).href));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const prior=(await caches.keys()).some(key=>key.startsWith(prefix));
    const cache=await caches.open(cacheName);
    await cache.addAll([...paths].map(url=>new Request(url,{cache:prior?'reload':'force-cache'})));
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(!url.href.startsWith(base.href))return;
  const relative=url.pathname.slice(base.pathname.length);
  const key=relative===''||relative==='index.html'?new URL('index.html',base).href:url.href;
  if(!paths.has(key)&&!/^data\/tracer-green\/\d+\.webp$/.test(relative))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName),hit=await cache.match(key);
    if(hit)return hit;
    const response=await fetch(request);
    if(response.ok){
      try{await cache.put(key,response.clone());}catch{/* Storage quotas do not block display. */}
    }
    return response;
  })());
});
