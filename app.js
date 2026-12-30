'use strict';
{
/* ===== Words and steps. Edit these to change what people see. ===== */
const STEPS=[
 {id:'box',name:'Box',cam:'Fill the screen with one side of the box.',ask:'Is the real box good?',
  eye:['No tears, holes or crushed corners','Dry, clean and taped shut'],why:['Torn or hole','Crushed','Wet or dirty','Badly taped']},
 {id:'label',name:'Label',cam:'Hold the phone straight above the label. Get close.',ask:'Is the real label good?',
  eye:['Customer, size, color and quantity match the order','Lot number matches the tube','Stuck down and easy to read'],why:['Wrong words','Wrong quantity','Hard to read','Coming off']},
 {id:'tube',name:'Tube',cam:'Lay 1 to 4 pieces straight on plain paper, not touching.',ask:'Is the real tube good?',
  eye:['No splits, holes, cracks or hard creases','Not flat, melted or stuck together','Clean and open inside the ends','A spare piece shrinks evenly when heated'],why:['Split or hole','Creased or flat','Dirty','Wrong size or color','Does not shrink well']}];
const FINAL={ok:'OK to ship',fix:'Fix it, then check again',stop:'Do not ship',open:'Not finished'};
const NEXT={ok:'Everything was marked good.',fix:'Fix the box or label first.',stop:'Keep this one here. The tube has a problem.',open:'Some parts are not checked yet.'};
const HEAD={ok:'Nothing unusual found',look:'Look at this',cant:'The phone is not sure'};

const $=i=>document.getElementById(i),m=$('m');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const when=t=>new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const key=s=>String(s||'').trim().toLowerCase();
const svg=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const YES=svg('<path d="M4 13l5 5L20 6"/>'),NO=svg('<path d="M6 6l12 12M18 6L6 18"/>'),CAM=svg('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>'),WAIT=svg('<path d="M12 7v6M12 17v.1"/><circle cx="12" cy="12" r="10"/>');
const ART=`<svg class="art" viewBox="0 0 640 190" role="img" aria-label="Box, label, tube"><g stroke-linejoin="round"><path d="M20 60 110 30l90 30v90l-90 30-90-30z" fill="#c4935d"/><path d="M110 90 200 60v90l-90 30z" fill="#a67646"/><path d="M20 60 110 30l90 30-90 30z" fill="#d9ad7a"/><path d="M58 47 148 77v26l14-5V73L73 42z" fill="#efdcb8"/><path d="M250 44h140v104H250z" fill="#fff" stroke="#1240e0" stroke-width="4"/><path d="M266 62h74M266 80h100M266 96h58" stroke="#10131c" stroke-width="7"/><path d="M268 112v22m8-22v22m6-22v22m11-22v22m7-22v22m12-22v22m6-22v22m9-22v22m10-22v22m6-22v22" stroke="#10131c" stroke-width="4"/><path d="M452 62h146v66H452a13 33 0 0 1 0-66z" fill="#20242f"/><path d="M448 74h150v9H444z" fill="#6d7486"/><ellipse cx="598" cy="95" rx="14" ry="33" fill="#4a5060"/><ellipse cx="598" cy="95" rx="10" ry="27" fill="#0b0d13"/></g></svg>`;

/* ===== Storage: only in this browser, on this phone ===== */
const blank=()=>({id:uid(),order:'',type:'',by:me,want:'',printed:false,s:{box:{shots:[]},label:{shots:[]},tube:{shots:[]}}});
let db=null,recs=[],refs=[],types={},me='',d,view='home',open=null,edit=null,busy=false;
const openDb=()=>new Promise((y,n)=>{const r=indexedDB.open('shipment-photo-check',1);r.onupgradeneeded=()=>{r.result.createObjectStore('recs',{keyPath:'id'});r.result.createObjectStore('refs',{keyPath:'id'});r.result.createObjectStore('kv')};r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)});
const tx=(st,mode,f)=>new Promise((y,n)=>{if(!db)return n(Error('none'));const t=db.transaction(st,mode),r=f(t.objectStore(st));t.oncomplete=()=>y(r?.result);t.onerror=t.onabort=()=>n(t.error)});
const put=(st,v,k)=>tx(st,'readwrite',s=>k===undefined?s.put(v):s.put(v,k)),del=(st,k)=>tx(st,'readwrite',s=>s.delete(k)),all=st=>tx(st,'readonly',s=>s.getAll()),kv=k=>tx('kv','readonly',s=>s.get(k));
const warn=s=>{$('warn').textContent=s;$('warn').hidden=!s};
let mt;const say=s=>{$('msg').textContent=s;$('msg').hidden=false;clearTimeout(mt);mt=setTimeout(()=>$('msg').hidden=true,5000)};
const keep=()=>{if(db)put('kv',d,'draft').catch(()=>warn('This phone is out of space, so this check is not being kept.'))};
const good=st=>refs.filter(r=>r.step===st&&r.type===key(d.type));
const started=()=>!!(d.type||d.order||STEPS.some(s=>d.s[s.id].shots.length));
function result(r){const v=STEPS.map(s=>r.s[s.id].v);return r.s.tube.v==='bad'?'stop':v.includes('bad')?'fix':v.every(x=>x==='good')?'ok':'open'}

/* ===== The phone's own check of a photo ===== */
let ocr=null;
function reader(){return ocr??=(async()=>{for(let i=0;!window.Tesseract;i++){if(i>200)throw Error('reader');await new Promise(r=>setTimeout(r,100))}
  const r=await fetch('ocr/eng.txt');if(!r.ok)throw Error('reader');const b=atob(await r.text()),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
  const at=p=>new URL(p,document.baseURI).href;
  return Tesseract.createWorker([{code:'eng',data:u}],1,{workerPath:at('ocr/worker.min.js'),corePath:at('ocr'),workerBlobURL:true,cacheMethod:'none',errorHandler:()=>{}})})().catch(e=>{ocr=null;throw e})}
const slow=(p,ms)=>Promise.race([p,new Promise((_,n)=>setTimeout(()=>n(Error('time')),ms))]);
const pic=u=>new Promise((y,n)=>{const i=new Image();i.onload=()=>y(i);i.onerror=n;i.src=u});
async function judge(st,sh){
  const im=await pic(sh.img),ql=Vision.quality(im);
  if(ql.bad.length)return{state:'cant',msg:ql.bad.join(' '),marks:[],retake:true};
  if(st==='tube')return Vision.tube(im,good('tube').map(r=>r.stat).filter(Boolean),d.printed);
  const ex=await Promise.all(good(st).map(r=>pic(r.img))),w=d.want.split('\n').map(s=>s.trim()).filter(Boolean);
  const c=ex.length?Vision.compare(im,ex):{state:'cant',msg:'It has no good photos to compare with yet. Use your eyes this time.',marks:[]};
  if(st==='box'||!w.length)return c;
  let t;try{const R=await slow(reader(),90000);t=(await slow(R.recognize(sh.img),60000)).data.text}catch{return{...c,state:c.state==='look'?'look':'cant',msg:'The phone could not read the label. '+(ex.length?c.msg:'Use your eyes this time.')}}
  const words=Vision.label(t,w),miss=words.some(x=>x.state!=='ok');
  return{state:miss||c.state==='look'?'look':'ok',msg:miss?'Some words are different or missing.':c.state==='look'?'The words match, but the label looks different here.':'The words on the label match.',marks:c.marks,words}}
async function check(st,src){busy=true;const to=d,k=Math.min(1,1600/Math.max(src.width,src.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(src.width*k));c.height=Math.max(1,Math.round(src.height*k));c.getContext('2d').drawImage(src,0,0,c.width,c.height);
  const sh={id:uid(),img:c.toDataURL('image/jpeg',.82)};to.s[st].shots.push(sh);go(st);await new Promise(r=>setTimeout(r,50));
  try{sh.r=await judge(st,sh)}catch{sh.r={state:'cant',msg:'Use your eyes this time.',marks:[]}}
  busy=false;if(d===to){keep();if(view===st)draw()}}

/* ===== Camera: opens by itself, and falls back to the phone's own camera button ===== */
let stream=null,camFor=null,camOff=window.top!==window,camTry=0;// inside another page, use the phone’s own camera button
function stopCam(){camTry++;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('live').hidden=true;m.inert=false}
async function startCam(st){camFor=st;const s=STEPS.find(x=>x.id===st),n=++camTry;
  if(camOff||!navigator.mediaDevices?.getUserMedia){camOff=true;return draw()}
  $('cam-title').textContent=s.name;$('cam-how').textContent=s.cam;$('snap').disabled=true;$('live').hidden=false;m.inert=true;
  try{const g=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1440}}});
    if(n!==camTry)return g.getTracks().forEach(t=>t.stop());
    stream=g;const v=$('video');v.srcObject=g;await v.play();if(n===camTry){$('snap').disabled=false;$('snap').focus({preventScroll:true})}}
  catch{if(n!==camTry)return;stopCam();camOff=true;draw()}}
$('snap').onclick=()=>{const v=$('video');if(!v.videoWidth)return;const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);stopCam();check(camFor,c)};
$('cam-back').onclick=()=>{stopCam();if(d.s[camFor].shots.length)draw();else back(camFor)};
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(!$('live').hidden){stopCam();camFor&&(camFor='*'+camFor)}}else if(camFor?.[0]==='*'){const s=camFor.slice(1);if(view===s)startCam(s)}});
const back=st=>{const i=STEPS.findIndex(s=>s.id===st);go(i?STEPS[i-1].id:'start')};

/* ===== Screens ===== */
const shot=sh=>`<div class="pic"><img src="${esc(sh.img)}" alt="Your photo">${(sh.r?.marks||[]).map(k=>`<i style="left:${+k.x*100}%;top:${+k.y*100}%;width:${+k.w*100}%;height:${+k.h*100}%"></i>`).join('')}</div>`;
const said=r=>`<div><p class="verd ${r.state}">${r.retake?'Take the photo again':HEAD[r.state]}</p><p>${esc(r.msg)}</p>${r.words?`<ul>${r.words.filter(w=>w.state!=='ok').map(w=>`<li>Should say <b>${esc(w.want)}</b>${w.read?`, but the phone read <b class="bad">${esc(w.read)}</b>`:', but the phone did not find it'}</li>`).join('')}</ul>`:''}</div>`;
const shoot=(t,c)=>camOff?`<label class="btn big ${c}">${CAM}${t}<input type="file" id="cam" accept="image/*" capture="environment"></label>`:`<button class="big ${c}" data-act="cam">${CAM}${t}</button>`;
const bar=(l,i)=>`<div class="bar"><button data-act="${l}">Back</button>${i===undefined?'':`<span class="dots">${STEPS.map((_,k)=>`<i class="${k<=i?'on':''}"></i>`).join('')} ${i+1} of 3</span>`}</div>`;
function draw(){
  const i=STEPS.findIndex(s=>s.id===view);
  if(view==='name')m.innerHTML=`<h1>What is your name?</h1><p>It is saved with each check. You only do this once.</p><input type="text" id="i-me" aria-label="Your name" value="${esc(me)}" autocomplete="given-name"><button class="big main" data-act="setname">Continue</button>`;
  else if(view==='home')m.innerHTML=`<h1>Shipment check</h1>${ART}
    ${started()?`<button class="big main" data-act="resume">Continue ${esc(d.order||d.type||'last check')}</button><button class="big" data-act="new">${CAM}Start a new check</button>`:`<button class="big main" data-act="new">${CAM}Start a check</button>`}
    <button class="big" data-go="list">Past checks</button><div class="push"><button data-go="setup" style="width:100%">Setup</button></div>`;
  else if(view==='start'){const T=Object.entries(types);
    m.innerHTML=`${bar('home')}<label class="f">Order number<input type="text" id="i-order" value="${esc(d.order)}" autocomplete="off" enterkeyhint="done"></label>
    <h2>${T.length?'Tap the tube you are sending':'Which tube are you sending?'}</h2><div class="stack">${T.map(([k,t])=>`<button class="big${key(d.type)===k?' main':''}" data-type="${esc(k)}">${esc(t.name)}</button>`).join('')}<button data-act="newtype">${T.length?'A different tube':'Add a tube'}</button></div>`}
  else if(view==='type'){const t=types[edit]||{name:'',want:'',printed:false};
    m.innerHTML=`${bar(edit||fromSetup?'setup':'start')}<h1>${edit?'Change tube':'Add a tube'}</h1><label class="f">Name of the tube<span>Such as 2:1, 6 mm, black</span><input type="text" id="t-name" value="${esc(t.name)}" autocomplete="off"></label>
    <label class="f">Words its label must have<span>One per line, in English letters and numbers. Leave out things that change, such as the lot number.</span><textarea id="t-want" rows="4">${esc(t.want)}</textarea></label>
    <label class="tick"><input type="checkbox" id="t-printed"${t.printed?' checked':''}>The tube has printing on it</label><button class="big main" data-act="savetype">Save</button>${edit?'<button data-act="deltype">Delete this tube</button>':''}`}
  else if(i>=0){const s=STEPS[i],x=d.s[s.id],h=x.shots.at(-1);
    if(!h)m.innerHTML=`${bar('prev',i)}<h1>${s.name}</h1><p>${s.cam}</p>${shoot('Take photo','main')}`;
    else if(!h.r)m.innerHTML=`${bar('prev',i)}<h1>${s.name}</h1>${shot(h)}<p class="verd">Checking…</p><progress></progress>`;
    else if(why)m.innerHTML=`${bar('unwhy',i)}<h1>What is wrong?</h1><div class="stack">${s.why.map(w=>`<button class="big" data-why="${esc(w)}">${esc(w)}</button>`).join('')}<button class="big" data-why="Something else">Something else</button></div>`;
    else m.innerHTML=`${bar('prev',i)}<h1>${s.name}</h1>${shot(h)}${said(h.r)}${h.r.retake?shoot('Take it again','main'):''}
      <div class="eye"><h2>${s.ask}</h2><ul>${s.eye.map(e=>`<li>${e}</li>`).join('')}</ul></div>
      <div class="two"><button class="big good" data-v="good">${YES}Good</button><button class="big prob" data-v="bad">${NO}Problem</button></div>
      ${h.r.retake?'':shoot(s.id==='tube'?'Photo of more pieces':s.id==='box'?'Photo of another side':'Take another photo','')}`}
  else if(view==='done'){const v=result(d);
    m.innerHTML=`${bar('undone')}<div class="final ${v}">${v==='ok'?YES:v==='stop'?NO:WAIT}${FINAL[v]}</div><p>${NEXT[v]}</p><div>${lines(d,true)}</div>${v==='open'?'':'<button class="big main" data-act="save">Finish</button>'}`}
  else if(view==='list')m.innerHTML=`${bar('home')}<h1>Past checks</h1><input type="text" id="i-q" placeholder="Search" aria-label="Search past checks"><div id="rows"></div>`,rows('');
  else if(view==='one'){const r=recs.find(x=>x.id===open);if(!r)return go('list');const v=result(r);
    m.innerHTML=`${bar('list')}<div class="final ${v}">${v==='ok'?YES:v==='stop'?NO:WAIT}${FINAL[v]}</div><div><h2>${esc(r.order||'No order number')}</h2><p>${esc(r.type)}</p><p class="dim">${esc([r.by,when(r.saved)].filter(Boolean).join(', '))}</p></div><div>${lines(r)}</div>${STEPS.map(s=>r.s[s.id].shots.map(shot).join('')).join('')}<button data-act="del">Delete this check</button>`}
  else if(view==='setup')m.innerHTML=`${bar('home')}<h1>Setup</h1><h2>Tubes</h2><div class="stack">${Object.entries(types).map(([k,t])=>`<button data-edit="${esc(k)}">${esc(t.name)}</button>`).join('')}<button data-act="addtype">Add a tube</button></div>
    <button data-go="refs">Good photos (${refs.length})</button>
    <h2>Copy to another phone</h2><p class="dim">Send your tubes and good photos to family. They save the file, open this app, and tap Load a file here.</p>
    <button data-act="share">Send my setup</button><label class="btn">Load a file<input type="file" id="load" accept=".json,application/json"></label>
    <h2>Keep a copy</h2><p class="dim">Checks are kept only on this phone. Clearing Safari’s data or removing the app can delete them.</p><button data-act="backup">Save a copy of everything</button>
    <button data-go="name">Name: ${esc(me)}</button>`;
  else if(view==='refs')m.innerHTML=`${bar('setup')}<h1>Good photos</h1><p>New photos are compared with these. Remove any that show a bad or blurry item.</p>${refs.length?Object.entries(refs.reduce((g,r)=>((g[r.type]??=[]).push(r),g),{})).map(([t,l])=>`<h2>${esc(types[t]?.name||t||'No name')}</h2><div class="thumbs">${l.map(r=>`<div><img src="${esc(r.img)}" alt="Good ${esc(r.step)}"><button data-ref="${esc(r.id)}">Remove</button></div>`).join('')}</div>`).join(''):'<p class="eye">None yet. The first photos you mark Good are kept here by themselves.</p>'}`;
}
const lines=(r,tap)=>STEPS.map(s=>{const x=r.s[s.id],c=x.v==='good'?'ok':x.v?'bad':'cant',t=x.v==='good'?'Good':x.v?'Problem':'Not checked',lk=x.shots.some(h=>h.r?.state==='look');return `<${tap?`button data-go="${s.id}"`:'div'} class="row"><span><b>${s.name}</b>${x.v==='bad'&&x.note?`<br>${esc(x.note)}`:''}${lk&&x.v==='good'?'<br><span class="dim">The phone marked something here</span>':''}</span><b class="${c}">${t}</b></${tap?'button':'div'}>`}).join('');
function rows(q){const l=recs.filter(r=>!q||[r.order,r.type,r.by].some(s=>key(s).includes(q)));
  $('rows').innerHTML=l.slice(0,200).map(r=>{const v=result(r);return `<button class="row" data-rec="${esc(r.id)}"><span><b>${esc(r.order||'No order number')}</b><br><span class="dim">${esc([r.type,when(r.saved)].filter(Boolean).join(', '))}</span></span><b class="${v}">${v==='ok'?'OK':v==='fix'?'Fix':v==='stop'?'Do not ship':'Open'}</b></button>`}).join('')+(l.length>200?'<p class="dim">Showing the newest 200. Search to find older ones.</p>':'')||`<p class="eye">${recs.length?'Nothing found.':'No checks yet.'}</p>`}
let why=false,fromSetup=false;
const go=v=>{stopCam();camFor=null;view=v;why=false;$('msg').hidden=true;draw();scrollTo(0,0)};
/* Opens a step, with the camera already on if it has no photo yet. */
const step=st=>{go(st);if(!d.s[st].shots.length)startCam(st)};
const onward=()=>{const s=STEPS.find(s=>!d.s[s.id].v);s?step(s.id):go('done')};
let sure;const twice=(b,f)=>{if(b.dataset.sure){clearTimeout(sure);return f()}b.dataset.sure=1;const t=b.textContent;b.textContent='Tap again to delete';sure=setTimeout(()=>{delete b.dataset.sure;b.textContent=t},4000)};
function useType(k){const t=types[k],ch=key(d.type)!==k||d.want!==t.want||d.printed!==t.printed;d.type=t.name;d.want=t.want;d.printed=t.printed;
  if(ch)for(const s of STEPS)d.s[s.id]={shots:[]};/* another tube means new photos and answers */
  keep();onward()}

const ACT={
  setname(){me=$('i-me').value.trim();if(!me)return say('Type your name first.');put('kv',me,'me').catch(()=>{});d.by=me;go('home')},
  home:()=>go('home'),setup:()=>go('setup'),start:()=>go('start'),list:()=>go('list'),
  new(){if(started()&&view==='home'&&!confirmNew){confirmNew=true;return say('This removes the unfinished check. Tap again to start a new one.')}confirmNew=false;d=blank();keep();go('start')},
  resume(){d.type?onward():go('start')},
  prev(){back(view)},undone(){step('tube')},unwhy(){why=false;draw()},
  cam(){startCam(view)},
  newtype(){fromSetup=false;edit=null;go('type')},addtype(){fromSetup=true;edit=null;go('type')},
  async savetype(){const name=$('t-name').value.trim(),k=key(name);if(!name)return say('Type the name of the tube first.');if(k!==edit&&types[k])return say('You already have a tube with that name.');
    const old=edit,moved=old&&old!==k;if(moved)delete types[old];types[k]={name,want:$('t-want').value.trim(),printed:$('t-printed').checked};
    try{if(moved)for(const r of refs.filter(r=>r.type===old)){r.type=k;await put('refs',r)}await put('kv',types,'types')}catch{return warn('This tube was not saved. The phone may be out of space, or private browsing is on.')}
    if(edit||fromSetup)go('setup');else useType(k)},
  deltype(b){twice(b,async()=>{for(const r of refs.filter(r=>r.type===edit))await del('refs',r.id).catch(()=>{});refs=refs.filter(r=>r.type!==edit);delete types[edit];await put('kv',types,'types').catch(()=>{});go('setup')})},
  del(b){twice(b,async()=>{try{await del('recs',open);recs=recs.filter(r=>r.id!==open);go('list')}catch{say('Could not delete it.')}})},
  save,share:()=>send(false),backup:()=>send(true)};
let confirmNew=false;
document.addEventListener('click',e=>{const b=e.target.closest('main button');if(!b)return;const D=b.dataset;if(D.act!=='new')confirmNew=false;
  if(busy&&(D.act==='cam'||D.v||D.why))return;
  if(D.act)ACT[D.act](b);
  else if(D.go)STEPS.some(s=>s.id===D.go)?step(D.go):go(D.go);
  else if(D.type!==undefined)useType(D.type);
  else if(D.edit!==undefined){edit=D.edit;fromSetup=true;go('type')}
  else if(D.v==='good'){d.s[view].v='good';d.s[view].note='';keep();onward()}
  else if(D.v==='bad'){why=true;draw();scrollTo(0,0)}
  else if(D.why){d.s[view].v='bad';d.s[view].note=D.why;keep();onward()}
  else if(D.rec){open=D.rec;go('one')}
  else if(D.ref)twice(b,async()=>{await del('refs',D.ref).catch(()=>{});refs=refs.filter(r=>r.id!==D.ref);draw()})});
m.addEventListener('input',e=>{if(e.target.id==='i-order'){d.order=e.target.value.trim();keep()}if(e.target.id==='i-q')rows(key(e.target.value))});
m.addEventListener('change',async e=>{const t=e.target,f=t.files?.[0];if(!f)return;t.value='';if(t.id==='load')return load(f);
  if(busy)return;const st=view,u=URL.createObjectURL(f);try{const i=await pic(u);const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);check(st,c)}catch{say('Could not open that photo. Try again.')}finally{URL.revokeObjectURL(u)}});

async function save(b){b.disabled=true;const r=JSON.parse(JSON.stringify(d)),t=key(d.type);r.saved=Date.now();
  try{await put('recs',r)}catch{b.disabled=false;return warn('This check was NOT saved. The phone may be out of space, or private browsing is on. Take a screenshot of this page.')}
  recs.unshift(r);
  /* The first few photos a person marks good become the examples for that tube. */
  try{for(const s of STEPS){if(d.s[s.id].v!=='good')continue;for(const h of d.s[s.id].shots){if(good(s.id).length>=6||!h.r||h.r.retake)continue;const x={id:uid(),type:t,step:s.id,img:h.img,stat:h.r.stat||null,at:Date.now()};await put('refs',x);refs.push(x)}}}catch{warn('The check was saved, but its good photos could not be kept. The phone may be out of space.')}
  d=blank();keep();go('home');say('Saved.')}

/* ===== Moving data between phones, by a file the person sends ===== */
async function send(everything){
  const f=new File([JSON.stringify({app:'shipment-photo-check',types,refs,recs:everything?recs:[]})],everything?'shipment-check-copy.json':'shipment-check-setup.json',{type:'application/json'});
  try{if(navigator.canShare?.({files:[f]})){await navigator.share({files:[f]});return}}catch(e){if(e.name==='AbortError')return}
  const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
/* Rebuilds everything from known fields, since a file can come from anywhere. */
const S=(v,n=300)=>typeof v==='string'?v.slice(0,n):'',N=v=>Number.isFinite(v)?v:0,IMG=v=>typeof v==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v);
const stat=s=>s&&typeof s==='object'?{edge:N(s.edge),surf:N(s.surf),color:Array.isArray(s.color)&&s.color.length===3?s.color.map(N):null}:null;
function cleanRec(r){if(!r||!S(r.id)||!Number.isFinite(r.saved)||Math.abs(r.saved)>8e15)return null;const o={id:S(r.id),saved:r.saved,order:S(r.order),type:S(r.type),by:S(r.by),want:S(r.want,3000),printed:!!r.printed,s:{}};
  for(const s of STEPS){const x=r.s?.[s.id]||{};o.s[s.id]={v:['good','bad'].includes(x.v)?x.v:'',note:S(x.note),shots:(Array.isArray(x.shots)?x.shots:[]).filter(h=>IMG(h?.img)).map(h=>({id:uid(),img:h.img,r:{state:['ok','look','cant'].includes(h.r?.state)?h.r.state:'cant',msg:S(h.r?.msg,600),marks:(Array.isArray(h.r?.marks)?h.r.marks:[]).slice(0,20).map(k=>({x:N(k?.x),y:N(k?.y),w:N(k?.w),h:N(k?.h)}))}}))}}return o}
async function load(f){let j;try{j=JSON.parse(await f.text());if(j.app!=='shipment-photo-check')throw 0}catch{return say('That is not a file from this app.')}
  try{let n=0;for(const t of Object.values(j.types&&typeof j.types==='object'?j.types:{})){const name=S(t?.name).trim();if(!name||types[key(name)])continue;types[key(name)]={name,want:S(t.want,3000),printed:!!t.printed};n++}
    await put('kv',types,'types');let p=0,c=0;
    for(const r of Array.isArray(j.refs)?j.refs:[]){if(!r||!S(r.id)||!IMG(r.img)||!STEPS.some(s=>s.id===r.step)||refs.some(x=>x.id===r.id))continue;const x={id:S(r.id),type:key(S(r.type)),step:r.step,img:r.img,stat:stat(r.stat),at:N(r.at)};if(refs.filter(y=>y.type===x.type&&y.step===x.step).length>=8)continue;await put('refs',x);refs.push(x);p++}
    for(const r of (Array.isArray(j.recs)?j.recs:[]).map(cleanRec)){if(!r||recs.some(x=>x.id===r.id))continue;await put('recs',r);recs.push(r);c++}
    recs.sort((a,b)=>b.saved-a.saved);draw();say(n+p+c?`Added. Tubes: ${n}. Good photos: ${p}. Past checks: ${c}.`:'You already have everything in that file.')}
  catch{say('Some of the file could not be saved. The phone may be out of space.')}}

(async()=>{d=blank();
  try{db=await openDb();[recs,refs]=await Promise.all([all('recs'),all('refs')]);recs.sort((a,b)=>b.saved-a.saved);types=await kv('types')||{};d=await kv('draft')||d;me=await kv('me')||d.by||'';navigator.storage?.persist?.().catch(()=>{})}
  catch{warn('This browser is not letting the app keep records. Turn off private browsing, or open it in Safari.')}
  STEPS.forEach(s=>{d.s[s.id].shots=d.s[s.id].shots.filter(h=>h.r)});d.by||=me;
  go(me?'home':'name');
  if('serviceWorker'in navigator&&isSecureContext&&window.top===window)navigator.serviceWorker.register('sw.js').catch(()=>{})})();
}
