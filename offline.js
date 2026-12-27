'use strict';
const version='stringsea-web-v2';
const root=self.registration.scope;
const urls=['./','index.html','cover.css','entrance.js','icon.png','lesson.bin'].map(name=>new URL(name,root).href);
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting()
 })())
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith('stringsea-web-')&&k!==version).map(k=>caches.delete(k)));
  await self.clients.claim()
 })())
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);url.hash='';
 if(!urls.includes(url.href))return;
 event.respondWith((async()=>{
   const cache=await caches.open(version);
   if(url.pathname.endsWith('/lesson.bin')){
     try{
       const response=await fetch(new Request(req,{cache:'no-cache'}));
       if(response.ok){
         await cache.put(url.href,response.clone()).catch(()=>{});
         return response
       }
     }catch{}
   }
   return (await cache.match(url.href))||fetch(req)
 })())
});
