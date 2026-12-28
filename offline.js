'use strict';
importScripts('./pack-info.js');
const release=self.practiceFiles, root=self.registration.scope;
const url=path=>new URL(path,root).href;
const shell=new Map([...Object.keys(release.shell),'pack-info.js'].map(path=>[url(path),path]));
// Both the bookmarked directory and index.html load the same verified offline page.
shell.set(root,'index.html');
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
async function fetchClean(path){
 const r=await fetch(url(path),{cache:'reload',credentials:'omit',referrerPolicy:'no-referrer'});
 if(!r.ok||r.redirected)throw Error('Unavailable file');
 const data=await r.clone().arrayBuffer();
 if(path==='pack-info.js'){
   if(new TextDecoder().decode(data).trim()!=='self.practiceFiles='+JSON.stringify(release)+';')throw Error('Release changed')
 }else{
   const [len,digest]=release.shell[path];
   if(data.byteLength!==len||hex(await crypto.subtle.digest('SHA-256',data))!==digest)throw Error('Incomplete file')
 }
 return r
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 // Never retire the previous working copy unless the new one is complete.
 const cache=await caches.open(release.cache);
 await Promise.all([...new Set(shell.values())].map(async path=>cache.put(url(path),await fetchClean(path))));
 await self.skipWaiting()
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 for(const key of await caches.keys()){
  if(key.startsWith('stringsea-web-')&&key!==release.cache)await caches.delete(key)
 }
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const address=new URL(event.request.url);address.hash='';address.search='';
 const path=shell.get(address.href);if(!path)return;
 event.respondWith((async()=>{
   const cache=await caches.open(release.cache),saved=await cache.match(url(path));
   if(saved)return saved;
   const fresh=await fetchClean(path);
   await cache.put(url(path),fresh.clone()).catch(()=>{});
   return fresh
 })())
});
