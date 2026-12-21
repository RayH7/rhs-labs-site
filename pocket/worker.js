const CACHE="rylto-pocket-3";
const local=["index.html","remote.html","remote.js","app.js","app.css","app.webmanifest","icon-192.png","icon-512.png"].map(s=>new URL(s,self.registration.scope).href);
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(local))));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(names=>Promise.all(names.filter(k=>k.startsWith("rylto-pocket-")&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||!local.includes(event.request.url))return;
 event.respondWith(caches.open(CACHE).then(c=>c.match(event.request)).then(hit=>hit||fetch(event.request)));
});
