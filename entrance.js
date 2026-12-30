'use strict';
(()=>{
// An update can take over while the page is still loading, which leaves an older page with this newer script.
// Load the page again, once. Raise the number here and in index.html whenever this script needs a changed page.
let again=document.documentElement.dataset.page!=='2';
try{
 if(!again)sessionStorage.removeItem('sea-again');
 else if(sessionStorage.getItem('sea-again'))again=false;
 else sessionStorage.setItem('sea-again','1')
}catch{again=false}
if(again){location.reload();return}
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
const pack=self.practiceFiles,mediaStore='stringsea-locked-1';
const address=path=>new URL(path,location.href).href;
const sw=navigator.serviceWorker;
if(sw)sw.register('./offline.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
const validKey=v=>/^[a-zA-Z0-9_-]{43}$/.test(v);
if(!validKey(keyText)){
 $('missing').hidden=false;
 $('pair').onsubmit=e=>{
   e.preventDefault();
   try{
     const link=new URL($('linkText').value.trim()),v=link.hash.slice(1);
     if(link.origin!==location.origin||new URL('./',link).href!==address('./')||!validKey(v))throw Error();
     $('linkText').value='';location.replace('#'+v)
   }catch{$('message').textContent='請貼上練習室嘅完整私人連結。'}
 };
 return
}
$('gate').hidden=false;
const text=b=>JSON.parse(dec.decode(b));
const aes=(v,uses)=>crypto.subtle.importKey('raw',v,'AES-GCM',false,uses);
const from64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const decrypt=(key,src,name)=>crypto.subtle.decrypt({name:'AES-GCM',iv:src.slice(0,12),additionalData:enc.encode(name)},key,src.slice(12));
const quality=()=>$('gate').elements.quality.value;
const select=q=>{$('gate').elements.quality.value=q};
const label=q=>q==='light'?'540p':'1080p';
const choices=['light','full'];
const other=q=>q==='light'?'full':'light';
const hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let busy=false,selected=false,checks={shell:false},generation=0,screenQuality='',offlineButton=null;
const storageError='離線檔案未能儲存。請檢查裝置空間同網站資料設定，再試一次。';
const networkError='下載未完成。請連線後再試，已儲存嘅部分會保留。';
try{if(localStorage.getItem('sea-quality')==='full')select('full')}catch{}
function remember(q){try{localStorage.setItem('sea-quality',q)}catch{}}
async function consistent(data,info){
 return !!info&&data.byteLength===info[0]&&hex(await crypto.subtle.digest('SHA-256',data))===info[1]
}
async function bytes(path){
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),30000);
 try{
   const r=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer',signal:control.signal,cache:'no-cache'});
   if(!r.ok)throw Error();
   return new Uint8Array(await r.arrayBuffer())
 }catch{throw Error(networkError)}
 finally{clearTimeout(timer)}
}
async function openCache(name){try{return await caches.open(name)}catch{return null}}
async function fromCache(cache,path){
 try{const r=await cache?.match(address(path));if(r?.ok)return new Uint8Array(await r.arrayBuffer())}catch{}
 return null
}
async function shellOK(restore=false){
 if(!sw||!pack||!sw.controller)return false;
 const cache=await openCache(pack.cache);
 if(!cache)return false;
 // Check the exact shell used on a fresh navigation, not just a saved flag.
 for(const [path,info] of Object.entries({...pack.shell,'pack-info.js':null})){
   const valid=async data=>data&&(info?await consistent(data,info):dec.decode(data).trim()==='self.practiceFiles='+JSON.stringify(pack)+';');
   if(await valid(await fromCache(cache,path)))continue;
   if(!restore)return false;
   await cache.delete(address(path));
   const response=await fetch(path,{cache:'reload',credentials:'omit'});
   if(!response.ok||!await valid(new Uint8Array(await response.clone().arrayBuffer())))return false;
   await cache.put(address(path),response);
   if(!await valid(await fromCache(cache,path)))return false
 }
 return true
}
async function countSaved(q,cache){
 if(!pack)return {count:0,total:0,mb:0,ok:false,tracks:[]};
 const parts=Object.entries(pack.media[q]),saved=[];
 let size=0;
 for(const [path,info] of parts){
   const data=await fromCache(cache,path);
   saved.push(!!data&&await consistent(data,info));
   size+=info[0]
 }
 const groups=pack.groups?.[q]||[parts.map((_,i)=>i)];
 const tracks=groups.map(group=>group.every(i=>saved[i]));
 const count=saved.filter(Boolean).length;
 return {count,total:parts.length,mb:Math.round(size/1000000),ok:count===parts.length&&count>0,tracks}
}
const ready=q=>checks.shell&&checks[q]?.ok;
const hasTrack=(q,i)=>!!(checks.shell&&checks[q]?.tracks[i]);
const available=q=>checks.shell&&checks[q]?.tracks.some(Boolean);
function state(tag,message){
 $('offlineState').dataset.status=tag;$('offlineState').textContent=message
}
function showStatus(){
 if(busy)return;
 const q=quality(),item=checks[q],alt=other(q);
 for(const k of choices){
   const el=$(k+'Status'),item=checks[k];
   el.classList.toggle('saved',!!ready(k));
   if(item?.total)el.textContent=ready(k)?'✓ 已下載':available(k)?'已存 '+item.tracks.filter(Boolean).length+'/'+item.tracks.length+' 首':item.count?'已存 '+item.count+'/'+item.total:item.mb+' MB'
 }
 $('saveOffline').hidden=!!ready(q);
 $('saveLabel').textContent=item?.count&&item.count<item.total?'繼續下載離線版':'下載離線版';
 $('go').textContent=navigator.onLine?'開始練習':'離線練習';
 $('pickSong').textContent='揀歌練習';
 if(ready(q))state('ready','✓ 已可離線練習 · 全部歌曲 · '+label(q));
 else if(available(q))state('ready','✓ 已可離線練習 · '+item.tracks.filter(Boolean).length+' / '+item.tracks.length+' 首 · '+label(q));
 else if(!navigator.onLine)state('error','呢個畫質未下載。'+(available(alt)?'請轉用 '+label(alt)+'。':'請先連線下載離線版。'));
 else if(!sw||!pack||!window.isSecureContext)state('error','未能啟用離線功能，請用 Safari 開啟完整連結。');
 else if(item?.count&&item.count<item.total)state('partial','已儲存 '+item.count+' / '+item.total+' 部分，可繼續下載。');
 else if(item?.ok&&!checks.shell)state('partial','影片已儲存，請完成離線設定。');
 else state('available','下載離線版包括全部內置歌曲、影片同彩色指法譜。');
 if(offlineButton){
   offlineButton.textContent=hasTrack(screenQuality,indexOfTrack(current.id))?'✓ 離線可用':'↓ 離線版';
   offlineButton.title=label(screenQuality)+' · 呢首歌嘅離線狀態';
 }
}
async function inspect({auto=false,restore=false,only=null}={}){
 const n=++generation,result={...checks,shell:false};
 try{
   const cache=await openCache(mediaStore);
   for(const q of only?[only]:choices)result[q]=await countSaved(q,cache);
   result.shell=await shellOK(restore)
 }catch{result.shell=false}
 if(n!==generation)return;
 checks=result;
 const q=quality();
 if(auto&&!busy&&!selected&&!available(q)&&available(other(q)))select(other(q));
 showStatus()
}
$('gate').querySelector('fieldset').onchange=()=>{selected=true;$('message').textContent='';showStatus()};
for(const event of ['online','offline'])window.addEventListener(event,()=>{
 if(!busy){selected=false;inspect({auto:true})}
});
sw?.addEventListener('controllerchange',()=>{if(!busy)inspect({auto:true})});
inspect({auto:true});
async function prepareDevice(){
 if(!sw||!pack)throw Error('未能啟用離線功能，請用 Safari 重新開啟。');
 if(!sw.controller){
   await Promise.race([sw.ready.then(async()=>{for(let i=0;i<25&&!sw.controller;i++)await sleep(80)}),sleep(14000)])
 }
 if(!sw.controller||!await shellOK(true))throw Error('未能儲存練習室，請連線重新整理再試。')
}
function persistRequest(){
 try{navigator.storage?.persist?.().catch(()=>{})}catch{}
}
async function lessonBytes(){
 if(pack){
   const cache=await openCache(pack.cache);
   const data=await fromCache(cache,'lesson.bin');
   if(data&&await consistent(data,pack.shell['lesson.bin']))return data;
   if(data)await cache.delete(address('lesson.bin'))
 }
 return bytes('lesson.bin')
}
async function download(k,q,files,save=false,onProgress){
 const cache=await openCache(mediaStore);
 if(save&&!cache)throw Error(storageError);
 const pieces=[];let completed=0,cursor=0,failed;
 async function queue(){
   while(!failed&&cursor<files.length){
     const i=cursor++,path=files[i];
     try{
       let data=await fromCache(cache,path),plain=null;
       if(data){
         try{plain=await decrypt(k,data,path)}catch{await cache?.delete(address(path)).catch(()=>{})}
       }
       if(!plain){
         data=await bytes(path);
         try{plain=await decrypt(k,data,path)}catch{throw Error('檔案不完整，請連線後再試。')}
         if(cache){
           try{await cache.put(address(path),new Response(data))}
           catch{if(save)throw Error(storageError)}
         }
       }
       if(!save)pieces[i]=plain;
       if(!failed)onProgress(Math.round(100*++completed/files.length))
     }catch(e){failed=e}
   }
 }
 await Promise.all([queue(),queue(),queue()]);
 if(failed)throw failed;
 if(save){
   onProgress(100,true);
   await inspect({only:q,restore:true});
   if(!ready(q))throw Error(storageError);
   return
 }
 return new Blob(pieces,{type:'video/mp4'})
}
let db=null,lesson=null,current=null,uk=null,player=null,tracks=[],entries=[],picked={},objectURLs=[];
const indexOfTrack=id=>tracks.findIndex(track=>track.song.id===id);
const allFiles=q=>[...new Set(tracks.flatMap(track=>track[q]))];
function mergeCatalog(saved){
 // Keep local imports and per-user labels on upgrades. New built-ins need no database migration.
 const catalog=Array.isArray(saved)?saved:[];
 const builtIn=tracks.map(({song})=>{
   const old=catalog.find(s=>s.id===song.id);
   return old?{...song,title:old.title,artist:old.artist}:song
 });
 return [...builtIn,...catalog.filter(s=>indexOfTrack(s.id)<0)]
}
function chooseTrack(q){
 const dialog=$('songChooser'),list=$('songChoices');
 return new Promise(resolve=>{
   let selected=null;
   for(const [i,{song}] of tracks.entries()){
     const item=entries.find(e=>e.id===song.id);
     const button=document.createElement('button');
     const title=document.createElement('strong'),artist=document.createElement('small'),badge=document.createElement('span');
     const stored=hasTrack(q,i)?q:hasTrack(other(q),i)?other(q):null;
     const use=!navigator.onLine&&stored?stored:q;
     const mb=Math.round(tracks[i][use].reduce((bytes,file)=>bytes+(pack?.media[use][file]?.[0]||0),0)/1e6);
     title.textContent=item.title;artist.textContent=item.artist;
     badge.textContent=hasTrack(use,i)?'✓ '+label(use):navigator.onLine?(mb?mb+' MB':'載入'):'未下載';
     button.disabled=!navigator.onLine&&!stored;
     button.append(title,artist,badge);
     button.onclick=()=>{selected=song.id;dialog.close()};
     list.append(button)
   }
   $('closeChoices').onclick=()=>dialog.close();
   dialog.addEventListener('close',()=>{list.replaceChildren();resolve(selected)},{once:true});
   dialog.showModal()
 })
}
async function openTrack(i,q,progress){
 const mk=await aes(from64(lesson.mk),['decrypt']);
 const files=tracks[i];
 let use=q,blob;
 if(!navigator.onLine&&!hasTrack(q,i)&&hasTrack(other(q),i))use=other(q);
 try{blob=await download(mk,use,files[use],false,progress)}
 catch(err){
   use=other(use);
   await inspect({only:use});
   if(!hasTrack(use,i))throw err;
   blob=await download(mk,use,files[use],false,progress)
 }
 screenQuality=use;select(use);remember(use);
 return blob
}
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
  tx.onabort=tx.onerror=e=>reject(tx.error||e.target?.error||Error(storageError))
 })
}
async function seal(v,name){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},uk,v);
 const packet=new Uint8Array(iv.byteLength+data.byteLength);
 packet.set(iv);packet.set(new Uint8Array(data),iv.byteLength);
 return packet.buffer
}
async function read(name,json=false){
 const v=await request('readonly',s=>s.get(name));
 if(!v)return null;
 const s=await decrypt(uk,new Uint8Array(v instanceof Blob?await v.arrayBuffer():v),name);
 return json?text(s):s
}
const sealJSON=(x,k)=>seal(enc.encode(JSON.stringify(x)),k);
async function saveJSON(x,k){
 if(!db)return;
 const bytes=await sealJSON(x,k);
 await request('readwrite',s=>s.put(bytes,k))
}
function savedView(){
 try{const v=JSON.parse(localStorage.getItem('sea-view'));return v&&typeof v==='object'?v:{}}catch{return {}}
}
// This page follows the switch between light and dark in the player.
function paintTheme(){
 const dark=savedView().dark===true;
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name=theme-color]').content=dark?'#0e1b22':'#ebf5f5'
}
const urlFor=blob=>{let url=URL.createObjectURL(blob);objectURLs.push(url);return url};
const fileKey=(id,kind)=>id+'/'+kind;
async function render(id,progress=()=>{}){
 const song=entries.find(e=>e.id===id)||entries[0];
 const media={...song.files},assets={},prefs=await read('prefs/'+song.id,true).catch(()=>null)||{};
 const urls=objectURLs;
 const i=indexOfTrack(song.id);
 let tab=null,lyrics;
 if(i>=0){
   const blob=await openTrack(i,quality(),progress);
   objectURLs=[];
   media.video=urlFor(blob);assets.poster=tracks[i].poster;tab=tracks[i].tab;
   await saveJSON(song.id,'lastTrack').catch(()=>{})
 }else{
   objectURLs=[];
   for(let key of ['audio','video','score']){
    if(!media[key])continue;
    const bin=await read(fileKey(song.id,key));
    if(!bin)throw Error('檔案已遺失，請重新加入。');
    if(key==='score'&&media.score==='score.json'){tab=text(bin);continue}
    if(key==='score'&&media.score==='score.txt'){lyrics=dec.decode(bin);continue}
    media[key]=urlFor(new Blob([bin],{type:song.types[key]}))
   }
 }
 player?.remove();urls.forEach(u=>URL.revokeObjectURL(u));
 current=song;
 const frame=document.createElement('iframe');
 frame.id='app';frame.title='弦海 · 指彈練習室';frame.setAttribute('allow','autoplay; fullscreen');frame.allowFullscreen=true;
 const data={song:{...song,files:media},settings:prefs,library:entries,tab,flow:prefs.continuous??true,view:savedView(),text:lyrics,pdf:!!tracks[i]?.sheet,...assets};
 const buffer=enc.encode(JSON.stringify(data));let raw='';
 for(let i=0;i<buffer.length;i+=24000)raw+=String.fromCharCode(...buffer.subarray(i,i+24000));
 const page=lesson.reader.replace('__LIBRARY_BASE64__',btoa(raw));
 // Dark, and without the panel on the left, from the first moment, so that nothing flashes.
 frame.srcdoc=page.replace('<html ','<html '+(data.view.dark===true?'data-theme="dark" ':'')+(data.view.menu===false?'data-menu="away" ':''));
 offlineButton=null;
 frame.addEventListener('load',()=>attachOffline(frame));
 player=frame;document.body.append(frame);$('cover').hidden=true;
 picked={}
}
const types={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',m4a:'audio/mp4',mp3:'audio/mpeg',aac:'audio/aac',wav:'audio/wav',flac:'audio/flac',ogg:'audio/ogg',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',txt:'text/plain',pdf:'application/pdf',json:'application/json',html:'text/html'};
const ext=f=>f.name.split('.').pop().toLowerCase();
// The colour PDF: page images to read here, and the real file to keep.
const scoreView=$('scoreView'),scorePages=$('scorePages'),zoomSteps=[75,100,125,150,200,250,300];
let scoreTurn=0,scoreFile=null,scoreURL='',pageURLs=[],scoreZoom=100;
function sizeScore(next){
 const across=(scorePages.scrollLeft+scorePages.clientWidth/2)/scorePages.scrollWidth,down=(scorePages.scrollTop+scorePages.clientHeight/2)/scorePages.scrollHeight;
 scoreZoom=next;scorePages.style.setProperty('--zoom',next/100);
 $('scoreSize').textContent=next+'%';
 $('scoreSmaller').disabled=next===zoomSteps[0];$('scoreBigger').disabled=next===zoomSteps.at(-1);
 scorePages.scrollLeft=across*scorePages.scrollWidth-scorePages.clientWidth/2;
 scorePages.scrollTop=down*scorePages.scrollHeight-scorePages.clientHeight/2
}
$('scoreSmaller').onclick=()=>sizeScore(zoomSteps[Math.max(0,zoomSteps.indexOf(scoreZoom)-1)]);
$('scoreBigger').onclick=()=>sizeScore(zoomSteps[Math.min(zoomSteps.length-1,zoomSteps.indexOf(scoreZoom)+1)]);
$('closeScore').onclick=()=>scoreView.close();
scoreView.addEventListener('close',()=>{
 // Keep the PDF itself until the next one opens, in case it is still being saved.
 scoreTurn++;scorePages.replaceChildren();pageURLs.forEach(u=>URL.revokeObjectURL(u));pageURLs=[]
});
function scoreNote(message){$('scoreNote').textContent=message;$('scoreNote').hidden=!message}
$('scoreSave').onclick=e=>{
 // An app opened from the iPhone or iPad Home Screen has no downloads, so hand the file to the share sheet.
 if(!scoreFile||navigator.standalone!==true||!navigator.canShare?.({files:[scoreFile]}))return;
 e.preventDefault();
 navigator.share({files:[scoreFile]}).catch(err=>{if(err?.name!=='AbortError')scoreNote('未能儲存。請用 Safari 開啟練習室再下載。')})
};
async function openScore(custom){
 const file=tracks[indexOfTrack(current.id)]?.sheet;
 if(!file||scoreView.open)return;
 const turn=++scoreTurn,save=$('scoreSave');
 URL.revokeObjectURL(scoreURL);scoreURL='';scoreFile=null;save.removeAttribute('href');
 $('scoreTitle').textContent=current.title+' · PDF';
 scoreNote('載入中…');scoreView.showModal();scorePages.focus();sizeScore(100);
 try{
   const key=await aes(from64(lesson.mk),['decrypt']);
   const box=new Uint8Array(await decrypt(key,await bytes(file),file));
   const start=4+new DataView(box.buffer).getUint32(0),info=text(box.subarray(4,start));
   if(turn!==scoreTurn)return;
   let at=start;
   const part=(size,type)=>new Blob([box.subarray(at,at+=size)],{type});
   scoreFile=new File([part(info.pdf,'application/pdf')],info.name,{type:'application/pdf'});
   scoreURL=URL.createObjectURL(scoreFile);save.href=scoreURL;save.download=info.name;
   scorePages.replaceChildren(...info.pages.map((page,i)=>{
     const img=new Image(page.width,page.height),url=URL.createObjectURL(part(page.size,'image/png'));
     pageURLs.push(url);img.alt='第 '+(i+1)+' 頁，共 '+info.pages.length+' 頁';img.src=url;
     return img
   }));
   scorePages.scrollTop=0;
   scoreNote(custom>0?'PDF 係原本嘅指法，未包括你改過嘅 '+custom+' 個音。想要自己嘅版本，可以喺 iPad 或者電腦用列印。':'')
 }catch{if(turn===scoreTurn)scoreNote('未能載入 PDF。請連線後再試。')}
}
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
    if(!Number.isFinite(t)||t<=time||t>=b.end||!Number.isInteger(n)||n<=p||n>=8*b.n||!str(k)||!Array.isArray(f)||f.length>6)bad();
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
 if(indexOfTrack(song.id)<0){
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
   case 'select':{
     if(busy)return;
     const doc=player.contentDocument,dialog=doc.getElementById('collection'),total=doc.getElementById('total');
     const label=total.textContent;
     const prevent=e=>e.preventDefault();
     busy=true;dialog.inert=true;dialog.addEventListener('cancel',prevent);
     try{
       total.textContent='載入中…';
       await render(d.id,n=>{total.textContent='載入中 '+n+'%'})
     }finally{
       dialog.inert=false;dialog.removeEventListener('cancel',prevent);
       total.textContent=label;busy=false;
       await inspect({only:screenQuality})
     }
     break
   }
   case 'prefs':
     // Which panels are open is the same for every song.
     if(d.value?.view)try{localStorage.setItem('sea-view',JSON.stringify(d.value.view));paintTheme()}catch{}
     await saveJSON(d.value,'prefs/'+current.id);break;
   case 'save':await save(d);break;
   case 'print':player.contentWindow.print();break;
   case 'pdf':await openScore(d.custom);break;
   case 'lock':location.reload();break;
   case 'remove':{
    if(indexOfTrack(current.id)>=0||!confirm('移除此瀏覽器中的歌曲副本？原有檔案會保留。'))return;
    const next=entries.filter(s=>s.id!==current.id),catalog=await sealJSON(next,'catalog');
    await request('readwrite',store=>{
      for(const k of ['audio','video','score'])store.delete(fileKey(current.id,k));
      store.delete('prefs/'+current.id);store.put(catalog,'catalog')
    });entries=next;await render('sky');break
   }
  }
 }catch(e){
    const msg=e?.name==='QuotaExceededError'?'瀏覽器儲存空間不足。':e?.name==='SyntaxError'?'樂譜格式無法識別。':e?.message||storageError;
    if(d.action==='prefs')return;
    if(player.contentDocument.getElementById('editor').open)player.contentWindow.formError(msg);else alert(msg)
 }
};
function attachOffline(frame){
 if(frame!==player||indexOfTrack(current.id)<0)return;
 const doc=frame.contentDocument,bar=doc.getElementById('libraryBar');
 if(!bar||doc.getElementById('offlineAction'))return;
 const button=doc.createElement('button');
 button.id='offlineAction';button.style.cssText='font-size:12px;color:#006b68;padding-inline:5px;gap:3px';
 button.textContent='檢查離線版…';
 bar.insertBefore(button,doc.getElementById('quickAdd'));offlineButton=button;
 const dialog=doc.createElement('dialog');
 dialog.id='offlinePanel';
 dialog.innerHTML='<h3>離線練習</h3><p id="saveNote" role="status"></p><p>日後用同一個書籤或主畫面圖示開啟，輸入原本嘅密碼。請保留私人連結。</p><div style="display:flex;justify-content:flex-end;align-items:center;gap:24px;margin-top:20px"><button id="doneOffline" style="min-height:44px">關閉</button><button class="cta" id="storeMedia">下載離線版</button></div>';
 doc.body.append(dialog);
 const note=dialog.querySelector('#saveNote'),store=dialog.querySelector('#storeMedia'),done=dialog.querySelector('#doneOffline');
 done.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 function refreshPanel(){
  const ok=ready(screenQuality);
  const here=hasTrack(screenQuality,indexOfTrack(current.id));
  note.textContent=label(screenQuality)+(ok?' · 已可離線練習，全部內置歌曲、影片同彩色指法譜已儲存。':(here?' · 呢首歌已可離線練習。':' · ')+'下載全部內置歌曲，已儲存嘅部分唔會重複下載。');
  store.hidden=!!ok
 }
 button.onclick=async()=>{
   doc.getElementById('media').pause();dialog.showModal();note.textContent='檢查離線檔案…';store.hidden=true;
   await inspect({only:screenQuality});refreshPanel()
 };
 store.onclick=async()=>{
   if(busy)return;
   persistRequest();busy=done.disabled=store.disabled=true;
   try{
     note.textContent='準備下載…';await prepareDevice();
     const mk=await aes(from64(lesson.mk),['decrypt']);
     await download(mk,screenQuality,allFiles(screenQuality),true,(n,checking)=>{note.textContent=checking?'核對檔案…':'下載中　'+n+'%'});
     remember(screenQuality);refreshPanel()
   }catch(err){note.textContent=err.message||storageError}
   finally{busy=done.disabled=store.disabled=false;showStatus()}
 };
 showStatus()
}
$('gate').onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const save=e.submitter===$('saveOffline'),pick=e.submitter===$('pickSong'),target=save?$('saveLabel'):pick?$('pickSong'):$('go');
 if(save)persistRequest();
 const q=quality(),pin=$('pin').value;
 busy=true;++generation;
 $('gate').querySelector('fieldset').disabled=true;
 $('go').disabled=$('pickSong').disabled=$('saveOffline').disabled=true;
 $('message').textContent='';$('pin').value='';
 target.textContent='正在解鎖…';
 state('checking',save?'請保持畫面開啟，直到完成下載。':'正在開啟練習室…');
 let message='',failed=false;
 try{
   if(!crypto.subtle)throw Error('請用 HTTPS 開啟練習室。');
   const payload=await lessonBytes();
   const base=await crypto.subtle.importKey('raw',enc.encode(keyText+'\n'+pin),'PBKDF2',false,['deriveKey']);
   const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:payload.slice(0,16),iterations:650000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
   let bundle;
   try{bundle=text(await decrypt(k,payload.subarray(16),'lesson-v1'))}
   catch{throw Error('密碼或專用連結不正確，請再試一次。')}
   lesson=bundle;
   tracks=[bundle,...(bundle.additional||[])];
   $('meter').value=0;$('meter').hidden=false;
   const progress=(n,checking)=>{
      $('meter').value=n;
      target.textContent=checking?'核對檔案…':(save?'下載中　':'載入練習室　')+n+'%'
   };
   if(save){
     await prepareDevice();
     const mk=await aes(from64(bundle.mk),['decrypt']);
     await download(mk,q,allFiles(q),true,progress);
     remember(q);
     return
   }
   uk=await aes(from64(lesson.uk),['encrypt','decrypt']);
   if(!db)await vault().catch(()=>{});
   try{entries=mergeCatalog(await read('catalog',true))}
   catch{db?.close();db=null;entries=mergeCatalog([])}
   let id=await read('lastTrack',true).catch(()=>null);
   if(indexOfTrack(id)<0)id=tracks[0].song.id;
   if(pick||!navigator.onLine)await inspect();
   if(pick){
     target.textContent='揀歌練習';$('meter').hidden=true;
     id=await chooseTrack(q);
     if(!id)return;
     $('meter').hidden=false
   }else if(!navigator.onLine){
     const usable=i=>hasTrack(q,i)||hasTrack(other(q),i);
     if(!usable(indexOfTrack(id)))id=tracks.find((_,i)=>usable(i))?.song.id||id
   }
   await render(id,progress)
 }catch(err){
   failed=true;
   message=err.name==='QuotaExceededError'?storageError:(err.message||'未能完成，請檢查連線再試。');
   $('pin').focus()
 }finally{
   if(!player){lesson=uk=null;tracks=[];entries=[]}
   busy=false;
   $('go').disabled=$('pickSong').disabled=$('saveOffline').disabled=$('gate').querySelector('fieldset').disabled=false;
   $('meter').hidden=true;
   $('message').textContent=message;
   if(failed||!save)await inspect({only:failed?null:screenQuality});
   showStatus();
   if(save&&!failed&&ready(q))state('ready','✓ 已可離線練習 · '+label(q)+'　輸入密碼即可開始。')
 }
};
})();
