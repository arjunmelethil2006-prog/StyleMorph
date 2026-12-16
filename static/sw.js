const CACHE="stylemorph-shell-v14";
const ASSETS=["/","/multi-angle/","/static/multi-angle.mjs?v=2","/static/multi-assets.mjs?v=1","/static/multi-angle.css?v=1","/manifest.webmanifest","/static/style.css?v=9","/static/studio.mjs?v=11","/static/tryon.mjs?v=9","/static/try-fit.mjs?v=7","/static/selfie-hair.mjs?v=1","/static/avatar-3d.mjs?v=1","/static/avatar-geometry.mjs?v=1","/static/avatar-3d.css?v=1","/static/geometry.mjs?v=4","/static/rank.mjs?v=4",
  "/static/angle-sheet.mjs?v=1","/static/angle-sheet.css?v=1","/static/account.css","/static/vendor/bootstrap.min.css","/static/icon-192.png","/static/icon-512.png",
  ...["hero","textured-quiff","french-crop","low-taper","side-part","crew-cut","curly-taper","brush-back","curtains"].map(x=>"/static/looks/"+x+".svg")];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(
  keys.filter(k=>k.startsWith("stylemorph-shell-")&&k!==CACHE).map(k=>caches.delete(k))
)).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=="GET"||url.origin!==location.origin)return;
  if(event.request.mode==="navigate"&&(["/","/multi-angle/"].includes(url.pathname)||/^\/reference\/[a-z0-9-]+\/$/.test(url.pathname))){
    event.respondWith(fetch(event.request).then(response=>{
      if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(url.pathname,copy)));}
      return response;
    }).catch(()=>caches.match(url.pathname)));return;
  }
  if(/^\/static\/(?:spins|try-cuts|multi-cuts)\/[a-z0-9-]+\.webp$/.test(url.pathname)){
    event.respondWith(caches.open(CACHE).then(async cache=>{
      const cached=await cache.match(event.request);
      if(cached)return cached;
      const response=await fetch(event.request);
      if(response.ok)await cache.put(event.request,response.clone()).catch(()=>{});
      return response;
    }));return;
  }
  if(url.pathname.startsWith("/static/") && ASSETS.includes(url.pathname+url.search))
    event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
