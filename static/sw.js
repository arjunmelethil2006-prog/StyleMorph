const CACHE="stylemorph-shell-v4";
const ASSETS=["/","/manifest.webmanifest","/static/style.css?v=4","/static/studio.mjs?v=4","/static/geometry.mjs?v=4","/static/rank.mjs?v=4",
  "/static/vendor/bootstrap.min.css","/static/icon-192.png","/static/icon-512.png",
  ...["hero","textured-quiff","french-crop","low-taper","side-part","crew-cut","curly-taper","brush-back","curtains"].map(x=>"/static/looks/"+x+".svg")];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(
  keys.filter(k=>k.startsWith("stylemorph-shell-")&&k!==CACHE).map(k=>caches.delete(k))
)).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=="GET"||url.origin!==location.origin)return;
  if(event.request.mode==="navigate"&&url.pathname==="/"){
    event.respondWith(fetch(event.request).then(response=>{
      if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put("/",copy)));}
      return response;
    }).catch(()=>caches.match("/")));return;
  }
  if(url.pathname.startsWith("/static/") && ASSETS.includes(url.pathname+url.search))
    event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
