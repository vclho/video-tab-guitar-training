'use strict';
(()=>{
const $=id=>document.getElementById(id), enc=new TextEncoder(),dec=new TextDecoder();
const keyText=location.hash.slice(1);
const strings=$('strings');
for(let i=0;i<6;i++){
 const line=document.createElementNS('http://www.w3.org/2000/svg','path');
 line.setAttribute('d',`M-22 ${286+i*12} C355 ${160+i*12} 650 ${442+i*12} 1014 ${308+i*12} S1420 ${215+i*12} 1550 ${280+i*12}`);
 strings.append(line)
}
window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
window.addEventListener('hashchange',()=>location.reload());
if('serviceWorker' in navigator)navigator.serviceWorker.register('./offline.js',{scope:'./'}).catch(()=>{});
if(!/^[a-zA-Z0-9_-]{43}$/.test(keyText)){$('missing').hidden=false;return}
$('gate').hidden=false;
const text=b=>JSON.parse(dec.decode(b));
const aes=(v,uses)=>crypto.subtle.importKey('raw',v,'AES-GCM',false,uses);
const from64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const decrypt=(key,src,name)=>crypto.subtle.decrypt({name:'AES-GCM',iv:src.slice(0,12),additionalData:enc.encode(name)},key,src.slice(12));
async function bytes(url){
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!r.ok)throw Error('載入失敗，請檢查網絡連線後再試。');
 return new Uint8Array(await r.arrayBuffer())
}
async function download(k,files){
 const pieces=[];let completed=0,cursor=0;
 async function queue(){
   while(cursor<files.length){
     const i=cursor++,path=files[i];
     let cache;
     try{cache=await caches.open('stringsea-locked-1')}catch{}
     const old=await cache?.match(path).catch(()=>null);
     let view=old?new Uint8Array(await old.arrayBuffer()):await bytes(path);
     try{pieces[i]=await decrypt(k,view,path)}catch{await cache?.delete(path);throw Error('檔案不完整，請重新載入。')}
     if(!old&&cache)await cache.put(path,new Response(view)).catch(()=>{});
     $('meter').value=Math.round(100*++completed/files.length);
     $('go').textContent='載入練習室　'+$('meter').value+'%';
   }
 }
 await Promise.all([queue(),queue(),queue()]);
 return new Blob(pieces,{type:'video/mp4'})
}
let db=null,lesson=null,current=null,uk=null,player=null,builtIn,entries=[],picked={},objectURLs=[];
async function vault(){
 db=await new Promise((resolve,reject)=>{
  const o=indexedDB.open('stringsea-browser-v1',1);
  o.onupgradeneeded=()=>o.result.createObjectStore('data');
  o.onblocked=()=>reject(Error('裝置儲存空間未能開啟。'));
  o.onsuccess=()=>resolve(o.result);o.onerror=()=>reject(o.error)
 });
}
function request(mode,op){
 return new Promise((resolve,reject)=>{
  if(!db)return reject(Error('瀏覽器儲存空間未開啟。'));
  const tx=db.transaction('data',mode),r=op(tx.objectStore('data'));
  tx.oncomplete=()=>resolve(r?.result);
  tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)
 })
}
async function seal(v,name){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},uk,v);
 return new Blob([iv,data])
}
async function read(name,json=false){
 const v=await request('readonly',s=>s.get(name));
 if(!v)return null;
 const s=await decrypt(uk,new Uint8Array(await v.arrayBuffer()),name);
 return json?text(s):s
}
const sealJSON=(x,k)=>seal(enc.encode(JSON.stringify(x)),k);
async function saveJSON(x,k){
 if(!db)return;
 const bytes=await sealJSON(x,k);
 await request('readwrite',s=>s.put(bytes,k))
}
const urlFor=blob=>{let url=URL.createObjectURL(blob);objectURLs.push(url);return url};
const fileKey=(id,kind)=>id+'/'+kind;
async function render(id){
 const song=entries.find(e=>e.id===id)||entries[0];
 const media={...song.files},assets={},prefs=await read('prefs/'+song.id,true).catch(()=>null)||{};
 const urls=objectURLs;objectURLs=[];
 let tab=null,lyrics;
 if(song.id==='sky'){
   media.video=builtIn;assets.poster=lesson.poster;tab=lesson.tab;
 }else for(let key of ['audio','video','score']){
    if(!media[key])continue;
    const bin=await read(fileKey(song.id,key));
    if(!bin)throw Error('檔案已遺失，請重新加入。');
    if(key==='score'&&media.score==='score.json'){tab=text(bin);continue}
    if(key==='score'&&media.score==='score.txt'){lyrics=dec.decode(bin);continue}
    media[key]=urlFor(new Blob([bin],{type:song.types[key]}))
 }
 player?.remove();urls.forEach(u=>URL.revokeObjectURL(u));
 current=song;
 const frame=document.createElement('iframe');
 frame.id='app';frame.title='弦海 · 指彈練習室';frame.setAttribute('allow','autoplay; fullscreen');frame.allowFullscreen=true;
 const data={song:{...song,files:media},settings:prefs,library:entries,tab,flow:prefs.continuous??true,text:lyrics,...assets};
 const buffer=enc.encode(JSON.stringify(data));let raw='';
 for(let i=0;i<buffer.length;i+=24000)raw+=String.fromCharCode(...buffer.subarray(i,i+24000));
 frame.srcdoc=lesson.reader.replace('__LIBRARY_BASE64__',btoa(raw));
 player=frame;document.body.append(frame);$('cover').hidden=true;
 picked={}
}
const types={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',m4a:'audio/mp4',mp3:'audio/mpeg',aac:'audio/aac',wav:'audio/wav',flac:'audio/flac',ogg:'audio/ogg',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',txt:'text/plain',pdf:'application/pdf',json:'application/json',html:'text/html'};
const ext=f=>f.name.split('.').pop().toLowerCase();
function pick(){
 const input=document.createElement('input');input.type='file';input.multiple=true;
 input.accept=Object.keys(types).map(e=>'.'+e).join(',');
 input.onchange=()=>{
   const files={},names={};
   for(const f of input.files){
     const t=types[ext(f)];
     if(!t)return player.contentWindow.formError('未支援這個檔案格式。');
     const kind=t.startsWith('video/')?'video':t.startsWith('audio/')?'audio':'score';
     if(files[kind])return player.contentWindow.formError('每首歌可選一份錄音、一條影片及一份琴譜。');
     files[kind]=f;names[kind]=f.name
   }
   Object.assign(picked,files);player.contentWindow.filesChosen(names)
 };
 input.hidden=true;document.body.append(input);
 input.addEventListener('cancel',()=>input.remove());input.addEventListener('change',()=>input.remove());input.click()
}
function checkTab(q){
 const bad=()=>{throw Error('請選擇弦海格式的互動譜。')};
 const str=v=>typeof v==='string'&&v.length<95&&!/[<>"'&]/.test(v);
 if(!q||!Array.isArray(q.bars)||!q.bars.length||q.bars.length>1600||!Array.isArray(q.sections)||!q.wave?.length||!q.wave.every(Number.isFinite))bad();
 let end=0;
 for(const b of q.bars){
   if(!Number.isFinite(b.t)||b.t<end-.001||!Number.isFinite(b.end)||b.end<=b.t||!Number.isInteger(b.n)||b.n<1||b.n>16||!b.e?.length||b.e.length>128)bad();
   let p=-1,time=b.t-.02;
   for(const [t,f,k,n] of b.e){
    if(!Number.isFinite(t)||t<=time||t>=b.end||!Number.isInteger(n)||n<=p||n>=8*b.n||!str(k)||!Array.isArray(f)||!f.length||f.length>6)bad();
    for(const [s,fret] of f)if(!Number.isInteger(s)||s<1||s>6||typeof fret!=='string'||!/^(x|\d{1,2})$/.test(fret))bad();
    p=n;time=t
   }
   for(const [j,c] of b.c)if(!Number.isInteger(j)||j<0||j>=b.e.length||!str(c))bad();
   end=b.end
 }
 let start=0;
 for(const s of q.sections){
  if(!str(s.name)||!Number.isFinite(s.t)||!Number.isFinite(s.until)||s.start!==start||!Number.isInteger(s.end)||s.end<=start||s.end>q.bars.length)bad();
  start=s.end
 }
 if(start!==q.bars.length)bad();
 return new Blob([JSON.stringify({bars:q.bars,sections:q.sections,wave:q.wave})],{type:'application/json'})
}
function duration(blob){
 return new Promise((resolve,reject)=>{
   const v=document.createElement('video'),url=URL.createObjectURL(blob);
   function done(){clearTimeout(timeout);URL.revokeObjectURL(url);if(v.duration>0&&Number.isFinite(v.duration))resolve(v.duration);else reject(Error('此裝置未能播放檔案，請改用 MP3 或 H.264 MP4。'))}
   const timeout=setTimeout(done,14000);
   v.onloadedmetadata=done;v.onerror=done;v.preload='metadata';v.src=url
 })
}
async function save(input){
 if(!db)throw Error('無法儲存。請檢查瀏覽器是否允許網站資料。');
 const old=input.edit?current:null;
 const song=old?structuredClone(old):{id:crypto.randomUUID(),names:{},files:{},types:{},pages:0,duration:0};
 song.title=input.title;song.artist=input.artist;song.capo=input.capo;song.tempo=input.tempo;
 const fresh={},changed={};
 if(song.id!=='sky'){
   for(const k of ['video','audio','score']){
     if(input[k]==='keep')continue;
     delete song.names[k];delete song.files[k];delete song.types[k];changed[k]=true;
     if(input[k]!=='new')continue;
     let f=picked[k];
     if(!f)throw Error('請重新選擇檔案。');
     let x=ext(f);song.names[k]=f.name;
     if(x==='html'){
       const doc=await f.text(),a='const {bars,sections,wave}=',j=doc.indexOf(a),z=doc.indexOf(';\nconst $=',j);
       if(j<0||z<0)throw Error('請選擇弦海格式的 HTML 譜。');
       f=checkTab(JSON.parse(doc.slice(j+a.length,z)));x='json';
       if(!song.files.video&&!song.files.audio){
        const tag='<script id="performance" type="application/octet-stream">',l=doc.indexOf(tag),r=doc.indexOf('</script>',l),pieces=[];
        if(l<0||r<=l)throw Error('請配對影片或錄音使用。');
        for(let i=l+tag.length;i<r;i+=524288)pieces.push(from64(doc.slice(i,Math.min(i+524288,r))));
        fresh.video=new Blob(pieces,{type:'video/mp4'});song.files.video='video.mp4';song.names.video='內附影片';song.types.video='video/mp4';changed.video=true
       }
     }else if(x==='json')f=checkTab(JSON.parse(await f.text()));
     song.files[k]=k+'.'+x;song.types[k]=types[x];fresh[k]=f.slice(0,f.size,types[x])
   }
   song.pages=song.files.score==='score.pdf'?1:0;
   const lead=song.files.video?'video':song.files.audio?'audio':null;
   if(lead==='video'&&fresh.audio)await duration(fresh.audio);
   if(!lead&&song.files.score==='score.json')throw Error('請配對影片或錄音使用。');
   if(!lead)song.duration=0;
   else if(fresh[lead]||changed.video)song.duration=await duration(fresh[lead]||new Blob([await read(fileKey(song.id,lead))],{type:song.types[lead]}));
 }
 const next=[song,...entries.filter(s=>s.id!==song.id)],catalog=await sealJSON(next,'catalog'),packed={};
 for(const [k,b] of Object.entries(fresh))packed[k]=await seal(await b.arrayBuffer(),fileKey(song.id,k));
 await request('readwrite',store=>{
   for(const k of Object.keys(changed)){
     const key=fileKey(song.id,k);
     if(packed[k])store.put(packed[k],key);else store.delete(key)
   }
   store.put(catalog,'catalog')
 });
 entries=next;await render(song.id)
}
window.studioAction=async d=>{
 if(!current||d.source!==current.id)return;
 try{
  switch(d.action){
   case 'reset':picked={};break;
   case 'pick':pick();break;
   case 'select':await render(d.id);break;
   case 'prefs':await saveJSON(d.value,'prefs/'+current.id);break;
   case 'save':await save(d);break;
   case 'print':player.contentWindow.print();break;
   case 'lock':location.reload();break;
   case 'remove':{
    if(current.id==='sky'||!confirm('移除此瀏覽器中的歌曲副本？原有檔案會保留。'))return;
    const next=entries.filter(s=>s.id!==current.id),catalog=await sealJSON(next,'catalog');
    await request('readwrite',store=>{
      for(const k of ['audio','video','score'])store.delete(fileKey(current.id,k));
      store.delete('prefs/'+current.id);store.put(catalog,'catalog')
    });entries=next;await render('sky');break
   }
  }
 }catch(e){
    const msg=e.name==='QuotaExceededError'?'瀏覽器儲存空間不足。':e.name==='SyntaxError'?'樂譜格式無法識別。':e.message;
    if(d.action==='prefs')return;
    if(player.contentDocument.getElementById('editor').open)player.contentWindow.formError(msg);else alert(msg)
 }
};
$('gate').onsubmit=async e=>{
 e.preventDefault();if($('go').disabled)return;
 const pin=$('pin').value,quality=$('gate').elements.quality.value;
 $('go').disabled=true;$('go').textContent='正在解鎖…';$('message').textContent='';$('pin').value='';
 try{
   if(!crypto.subtle)throw Error('請用 HTTPS 開啟練習室。');
   const payload=await bytes('./lesson.bin');
   const base=await crypto.subtle.importKey('raw',enc.encode(keyText+'\n'+pin),'PBKDF2',false,['deriveKey']);
   const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:payload.slice(0,16),iterations:650000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
   try{lesson=text(await decrypt(k,payload.subarray(16),'lesson-v1'))}
   catch{throw Error('密碼或專用連結不正確，請再試一次。')}
   $('meter').value=0;$('meter').hidden=false;
   const mk=await aes(from64(lesson.mk),['decrypt']);
   uk=await aes(from64(lesson.uk),['encrypt','decrypt']);
   await vault().catch(()=>{});
   try{entries=await read('catalog',true)||[lesson.song]}
   catch{db?.close();db=null;entries=[lesson.song]}
   builtIn=URL.createObjectURL(await download(mk,lesson[quality]));
   await render('sky')
 }catch(err){
   $('message').textContent=err.message==='Failed to fetch'?'無法連線。請檢查網絡或選擇曾載入的版本。':err.message;
   $('pin').focus();
 }finally{
   $('go').disabled=false;$('go').textContent='開始練習';$('meter').hidden=true
 }
};
})();
