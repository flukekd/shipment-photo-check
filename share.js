'use strict';
/* Shares checks between a family's phones through their own free Firebase project.
   Everything is locked (AES-GCM) on the phone before it is sent. The key travels only inside the family code,
   so neither this website nor the storage service can read the checks. Nothing here is secret: no code or key is in this file. */
const Share=(()=>{
const HOST='https://firestore.googleapis.com/v1/';
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const url64=u=>b64(u).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),unurl=s=>un64(s.replace(/-/g,'+').replace(/_/g,'/'));
const rnd=n=>url64(crypto.getRandomValues(new Uint8Array(n)));
let cfg=null,H=null,key=null,running=false,again=false,status={state:'off',left:0};
const code=c=>['SC1',c.p,c.f,c.k].join('.');
function parse(s){const m=/SC1\.([a-z][a-z0-9-]{4,29})\.([\w-]{22})\.([\w-]{43})/.exec(String(s).replace(/\s/g,''));return m?{p:m[1],f:m[2],k:m[3]}:null}
const rules=f=>`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /families/${f}/{part}/{id} {
      allow read, write: if part in ['items', 'photos'];
    }
  }
}`;
class Fail extends Error{constructor(kind){super(kind);this.kind=kind}}
async function call(c,path,body){let r;const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),45000);
  try{r=await fetch(HOST+`projects/${c.p}/databases/(default)/documents`+path,{method:'POST',headers:{'content-type':'text/plain'},body:JSON.stringify(body),signal:ctl.signal});
    if(r.ok){const j=await r.json(),e=Array.isArray(j)&&j[0]?.error;if(!e)return j;r={status:e.code}}}catch{throw new Fail('offline')}finally{clearTimeout(t)}
  throw new Fail(r.status===403||r.status===401?'denied':r.status===404?'missing':r.status===429?'full':r.status>=500?'offline':'bad')}
const root=c=>`projects/${c.p}/databases/(default)/documents/families/${c.f}`;
const getKey=c=>crypto.subtle.importKey('raw',unurl(c.k),'AES-GCM',false,['encrypt','decrypt']);
/* The document's name is bound into the lock, so locked data cannot be swapped between places. */
async function lock(k,name,v){const iv=crypto.getRandomValues(new Uint8Array(12)),e=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(name)},k,new TextEncoder().encode(JSON.stringify(v))));const o=new Uint8Array(12+e.length);o.set(iv);o.set(e,12);return b64(o)}
async function unlock(k,name,s){const u=un64(s);return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.subarray(0,12),additionalData:new TextEncoder().encode(name)},k,u.subarray(12))))}
const write=async(c,k,name,v)=>({update:{name:root(c)+'/'+name,fields:{d:{bytesValue:await lock(k,name,v)}}},updateTransforms:[{fieldPath:'u',setToServerValue:'REQUEST_TIME'}]});
const query=(c,after)=>call(c,`/families/${c.f}:runQuery`,{structuredQuery:{from:[{collectionId:'items'}],orderBy:[{field:{fieldPath:'u'}},{field:{fieldPath:'__name__'}}],limit:10,...(after?{startAt:{before:false,values:[{timestampValue:after.u},{referenceValue:after.n||root(c)+'/items/0'}]}}:{})}});
async function docName(kind,id){if(kind!=='type')return'items/'+kind+'-'+id;const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cfg.k+'|'+id)));return'items/type-'+[...h.subarray(0,12)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const tell=(state,left=status.left)=>{const ch=state!==status.state||left!==status.left;status={state,left};if(ch)H.status(status)};

/* Connects with a code. Checks that it works and that strangers are kept out before anything is sent. */
async function test(c){const k=await getKey(c);await call(c,':commit',{writes:[await write(c,k,'items/hello',{k:'hello'})]});
  const r=await query(c);for(const x of r)if(x.document?.fields?.d){const n='items/'+x.document.name.split('/').pop();try{await unlock(k,n,x.document.fields.d.bytesValue)}catch{throw new Fail('key')}}
  let isOpen=true;try{await query({...c,f:rnd(16)})}catch(e){if(e.kind!=='denied')throw e;isOpen=false}
  if(isOpen)throw new Fail('open')}
async function connect(c){await test(c);cfg={...c,first:true};key=await getKey(cfg);await H.set('share',cfg);await H.set('cur',null);tell('busy');sync()}
async function leave(){cfg=null;key=null;await H.set('share',null);await H.set('cur',null);await H.clearOut();tell('off',0)}

async function pull(seen){let cur=await H.get('cur'),pos=cur?{u:new Date(Date.parse(cur)-90000).toISOString()}:null;/* look back a little: writes can arrive out of order */
  for(;;){const c=cfg,r=(await query(c,pos)).filter(x=>x.document);if(cfg!==c)return;
    for(const{document:D}of r){const n='items/'+D.name.split('/').pop(),u=D.fields.u?.timestampValue;pos={u,n:D.name};if(done.get(n)===u){seen?.add(n);continue}
      let v;try{v=await unlock(key,n,D.fields.d.bytesValue)}catch{continue}/* not ours: ignore it */
      await H.apply(v);seen?.add(n);done.set(n,u)}
    if(pos?.u&&(!cur||Date.parse(pos.u)>Date.parse(cur))){cur=pos.u;await H.set('cur',cur)}
    if(r.length<10)return}}
const done=new Map();
async function push(){let left=(await H.out()).length;if(left)tell('busy',left);
  for(const o of await H.out()){const w=[],n=await docName(o.kind,o.id);
    if(o.del){for(const p of o.photos||[])w.push({delete:root(cfg)+'/photos/'+p});w.push(await write(cfg,key,n,{k:'del',t:o.kind,id:o.id}))}
    else{const v=await H.load(o);if(!v){await H.sent(o);continue}
      for(const p of v.photos||[])await call(cfg,':commit',{writes:[await write(cfg,key,'photos/'+p.id,{img:p.img})]});
      w.push(await write(cfg,key,n,{k:o.kind,id:o.id,v:v.v}))}
    await call(cfg,':commit',{writes:w});await H.sent(o);tell('busy',--left)}}
async function sync(){if(!cfg||!key)return;if(running){again=true;return}running=true;
  try{do{again=false;if(cfg.first){const seen=new Set(),c=cfg;await pull(seen);if(cfg!==c)return;for(const o of await H.everything())if(!seen.has(await docName(o.kind,o.id)))await H.queue(o);cfg={...c,first:false};await H.set('share',cfg)}
      else await pull();
      await push()}while(again&&cfg);if(cfg)tell('ok',0)}
  catch(e){if(cfg){const left=(await H.out().catch(()=>[])).length;tell(e.kind||'bad',left)}}finally{running=false}}
async function photo(id){if(!cfg)return null;const n='photos/'+id,r=await call(cfg,':batchGet',{documents:[root(cfg)+'/'+n]}),D=r.find(x=>x.found)?.found;return D?(await unlock(key,n,D.fields.d.bytesValue)).img:null}
async function start(hooks){H=hooks;cfg=await H.get('share')||null;if(!cfg)return;key=await getKey(cfg);tell('busy',(await H.out()).length);sync()}
addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});setInterval(()=>{if(!document.hidden)sync()},60000);
return{start,connect,leave,sync,photo,parse,rules,fresh:()=>({f:rnd(16),k:rnd(32)}),code:()=>cfg?code(cfg):'',on:()=>!!cfg,status:()=>status}})();
