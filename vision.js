/* On-phone picture checks. Plain image arithmetic: nothing is sent anywhere. */
const Vision=(()=>{
const med=a=>{const b=Float32Array.from(a).sort();return b.length?b[b.length>>1]:0};
const pct=(a,p)=>{const b=Float32Array.from(a).sort();return b.length?b[Math.min(b.length-1,Math.floor(b.length*p))]:0};
/* src: canvas or image. Returns pixels with the long side = n. */
function px(src,n){const w0=src.naturalWidth||src.width,h0=src.naturalHeight||src.height,k=n/Math.max(w0,h0),w=Math.max(1,Math.round(w0*k)),h=Math.max(1,Math.round(h0*k));
  let s=src,sw=w0,sh=h0;const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  while(sw>w*2){const c=cv(sw>>1,sh>>1);c.getContext('2d').drawImage(s,0,0,c.width,c.height);s=c;sw=c.width;sh=c.height}
  const c=cv(w,h),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(s,0,0,w,h);return g.getImageData(0,0,w,h)}
function gray(d){const o=new Float32Array(d.width*d.height),p=d.data;for(let i=0;i<o.length;i++)o[i]=.299*p[i*4]+.587*p[i*4+1]+.114*p[i*4+2];return o}
function boxblur(a,w,h,r){const t=new Float32Array(a.length),o=new Float32Array(a.length);
  for(let y=0;y<h;y++){let s=0,n=0;for(let x=-r;x<w;x++){if(x+r<w){s+=a[y*w+x+r];n++}if(x-r-1>=0){s-=a[y*w+x-r-1];n--}if(x>=0)t[y*w+x]=s/n}}
  for(let x=0;x<w;x++){let s=0,n=0;for(let y=-r;y<h;y++){if(y+r<h){s+=t[(y+r)*w+x];n++}if(y-r-1>=0){s-=t[(y-r-1)*w+x];n--}if(y>=0)o[y*w+x]=s/n}}
  return o}

/* Is the photo good enough to judge? */
function quality(src){const d=px(src,640),w=d.width,h=d.height,g=gray(d),q=boxblur(g,w,h,1),bad=[];
  let m=0,hot=0;for(const v of g){m+=v;if(v>252)hot++}m/=g.length;
  const B=32,s=[];for(let y=1;y+B<h;y+=B)for(let x=1;x+B<w;x+=B){let a=0,b=0;for(let j=0;j<B;j++)for(let i=0;i<B;i++){const k=(y+j)*w+x+i,l=4*q[k]-q[k-1]-q[k+1]-q[k-w]-q[k+w];a+=l;b+=l*l}s.push(b/(B*B)-(a/(B*B))**2)}
  const sharp=pct(s,.97);
  if(m<45)bad.push('Too dark. Add light and take it again.');
  if(sharp<40)bad.push('Blurry. Hold still, tap the item to focus, and take it again.');
  if(hot/g.length>.35&&m>235)bad.push('Too bright. Move away from the strong light.');
  return{bad,mean:m,sharp}}

/* ---------- Compare with photos of good items ---------- */
const N=192,C=12,G=6;
function feat(src){const d=px(src,N),w=d.width,h=d.height,g=boxblur(gray(d),w,h,1),m=boxblur(g,w,h,14),v=new Float32Array(g.length);
  for(let i=0;i<g.length;i++)v[i]=(g[i]-m[i])**2;const s=boxblur(v,w,h,14),f=new Float32Array(g.length);
  for(let i=0;i<g.length;i++)f[i]=Math.max(-3,Math.min(3,(g[i]-m[i])/Math.sqrt(s[i]+144)));
  const r=new Float32Array(g.length),b=new Float32Array(g.length),p=d.data;for(let i=0;i<g.length;i++){const t=p[i*4]+p[i*4+1]+p[i*4+2]+30;r[i]=p[i*4]/t;b[i]=p[i*4+2]/t}
  const R=boxblur(r,w,h,2),Bl=boxblur(b,w,h,2),mr=med(R),mb=med(Bl);for(let i=0;i<g.length;i++){R[i]-=mr;Bl[i]-=mb}
  return{w,h,f,r:R,b:Bl,g:gray(d)}}
/* position in B for (x,y) in A under T={s,a,x,y} */
function ncc(A,B,T,step){const c=Math.cos(T.a)*T.s,q=Math.sin(T.a)*T.s,cx=A.w/2,cy=A.h/2;let ab=0,aa=0,bb=0,n=0;
  for(let y=step;y<A.h;y+=step)for(let x=step;x<A.w;x+=step){const u=Math.round(c*(x-cx)-q*(y-cy)+B.w/2+T.x),v=Math.round(q*(x-cx)+c*(y-cy)+B.h/2+T.y);if(u<0||v<0||u>=B.w||v>=B.h)continue;
    const p=A.f[y*A.w+x],r=B.f[v*B.w+u];ab+=p*r;aa+=p*p;bb+=r*r;n++}
  return n*step*step<A.w*A.h*.55?-1:ab/Math.sqrt(aa*bb+1e-6)}
const soft=F=>({...F,f:boxblur(F.f,F.w,F.h,3)});
function align(A,B){const a=soft(A),b=soft(B);let best={k:-2};
  const R=Math.PI/180;
  for(const s of[.86,.93,1,1.08,1.16])for(const r of[-8,-4,0,4,8])for(let y=-30;y<=30;y+=5)for(let x=-30;x<=30;x+=5){const T={s,a:r*R,x,y},k=ncc(a,b,T,5);if(k>best.k)best={k,T}}
  let T=best.T,k=ncc(a,b,T,3),d={s:.035,a:2*R,x:3,y:3};
  for(let i=0;i<7;i++){for(const q of['x','y','s','a','x','y'])for(const e of[-1,1]){const U={...T,[q]:T[q]+e*d[q]},z=ncc(i<3?a:A,i<3?b:B,U,2);if(i===3&&q==='x'&&e===-1)k=ncc(A,B,T,2);if(z>k){k=z;T=U}}for(const q in d)d[q]*=.62}
  return{T,k:ncc(a,b,T,2)}}
/* difference per cell, allowing a small local shift */
function cells(A,B,T){const nx=Math.floor((A.w-C)/G)+1,ny=Math.floor((A.h-C)/G)+1,o=new Float32Array(nx*ny).fill(NaN),c=Math.cos(T.a)*T.s,q=Math.sin(T.a)*T.s;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let best=1e9;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){let s=0,col=0,n=0;
      for(let y=j*G;y<j*G+C;y++)for(let x=i*G;x<i*G+C;x++){const u=Math.round(c*(x-A.w/2)-q*(y-A.h/2)+B.w/2+T.x+dx),v=Math.round(q*(x-A.w/2)+c*(y-A.h/2)+B.h/2+T.y+dy);if(u<0||v<0||u>=B.w||v>=B.h)continue;
        const p=y*A.w+x,r=v*B.w+u;s+=Math.abs(A.f[p]-B.f[r]);col+=Math.abs(A.r[p]-B.r[r])+Math.abs(A.b[p]-B.b[r]);n++}
      if(n>C*C*.7)best=Math.min(best,s/n+6*col/n)}
    if(best<1e9)o[j*nx+i]=best}
  return{o,nx,ny}}
function group(hit,nx,ny){const seen=new Uint8Array(hit.length),out=[];
  for(let i=0;i<hit.length;i++)if(hit[i]&&!seen[i]){const st=[i];seen[i]=1;let x0=nx,y0=ny,x1=0,y1=0,n=0;while(st.length){const k=st.pop(),x=k%nx,y=k/nx|0;n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const X=x+a,Y=y+b,z=Y*nx+X;if(X>=0&&Y>=0&&X<nx&&Y<ny&&hit[z]&&!seen[z]){seen[z]=1;st.push(z)}}}
    out.push({x:x0,y:y0,w:x1-x0+1,h:y1-y0+1,n})}
  return out.sort((a,b)=>b.n-a.n)}
/* refs: images of good items. Returns {state:'ok'|'look'|'cant', msg, marks:[{x,y,w,h} as fractions]} */
function compare(src,refs){
  if(!refs.length)return{state:'cant',msg:'No good examples yet, so the phone has nothing to compare with.',marks:[]};
  const A=feat(src),R=refs.map(feat),al=R.map(r=>Math.sign(A.w-A.h)===Math.sign(r.w-r.h)?align(A,r):{k:-1});
  const use=al.map((x,i)=>({...x,i})).filter(x=>x.k>.4).sort((a,b)=>b.k-a.k).slice(0,4);
  if(!use.length)return{state:'cant',msg:'This does not line up with your good examples. Take it from the same side and distance. If you did, look closely: it may be the wrong item.',marks:[],k:Math.max(...al.map(x=>x.k))};
  let nx,ny,sc=null;for(const m of use){const c=cells(A,R[m.i],m.T);nx=c.nx;ny=c.ny;sc=sc?sc.map((v,i)=>isNaN(v)?c.o[i]:isNaN(c.o[i])?v:Math.min(v,c.o[i])):c.o}
  /* how much good items differ from each other sets how strict to be */
  let lim=.62;
  if(R.length>2){const t=[];for(let i=0;i<Math.min(R.length,4);i++){const o=R.map((r,j)=>j).filter(j=>j!==i).slice(0,3);let s=null;for(const j of o){const z=align(R[i],R[j]);if(z.k<=.4)continue;const c=cells(R[i],R[j],z.T);s=s?s.map((v,q)=>isNaN(v)?c.o[q]:isNaN(c.o[q])?v:Math.min(v,c.o[q])):c.o}if(s)t.push(pct(s.filter(v=>!isNaN(v)),.985))}
    if(t.length)lim=Math.min(1.1,Math.max(.5,1.25*Math.max(...t)))}
  const hit=Array.from(sc,v=>v>lim),g=group(hit,nx,ny).filter(z=>z.n>1||sc[z.y*nx+z.x]>lim*1.25).slice(0,6);
  const marks=g.map(z=>({x:z.x*G/A.w,y:z.y*G/A.h,w:((z.w-1)*G+C)/A.w,h:((z.h-1)*G+C)/A.h}));
  if(hit.filter(Boolean).length>hit.length*.4)return{state:'look',msg:'Very different from your good examples. Wrong item, wrong side, or badly damaged?',marks:[],lim};
  const max=pct(sc.filter(v=>!isNaN(v)),1);
  return marks.length?{state:'look',msg:'Differs from your good examples here.',marks,max,lim}:{state:'ok',msg:'Matches your good examples.',marks,max,lim}}

/* ---------- Shrink tube: needs no examples ---------- */
function fit(ys,ok){/* robust y=a+bx+cx² on x in -1..1 */
  const n=ys.length,X=i=>2*i/(n-1)-1;let use=ok.slice(),p=[0,0,0];
  for(let it=0;it<5;it++){const M=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];for(let i=0;i<n;i++)if(use[i]){const x=X(i),v=[1,x,x*x];for(let a=0;a<3;a++){for(let b=0;b<3;b++)M[a][b]+=v[a]*v[b];M[a][3]+=v[a]*ys[i]}}
    for(let a=0;a<3;a++){let q=a;for(let r=a+1;r<3;r++)if(Math.abs(M[r][a])>Math.abs(M[q][a]))q=r;[M[a],M[q]]=[M[q],M[a]];const z=M[a][a]||1e-9;for(let k=0;k<4;k++)M[a][k]/=z;for(let r=0;r<3;r++)if(r!==a){const f=M[r][a];for(let k=0;k<4;k++)M[r][k]-=f*M[a][k]}}
    p=M.map(r=>r[3]);const res=ys.map((y,i)=>Math.abs(y-(p[0]+p[1]*X(i)+p[2]*X(i)**2))),t=Math.max(.8,3*med(res.filter((_,i)=>ok[i])));use=ok.map((o,i)=>o&&res[i]<t)}
  return i=>p[0]+p[1]*X(i)+p[2]*X(i)**2}
function runs(flag,min){const o=[];let s=-1;for(let i=0;i<=flag.length;i++){if(flag[i]&&s<0)s=i;if(!flag[i]&&s>=0){if(i-s>=min)o.push([s,i-1]);s=-1}}return o}
/* goods: metrics saved from good tubes. printed: skip the surface check. */
function tube(src,goods=[],printed=false){
  const d=px(src,720),w=d.width,h=d.height,p=d.data,g=boxblur(gray(d),w,h,1),e=[[],[],[]],bd=Math.max(3,Math.round(Math.min(w,h)*.04));
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2)if(x<bd||y<bd||x>=w-bd||y>=h-bd)for(let k=0;k<3;k++)e[k].push(p[(y*w+x)*4+k]);
  const bg=e.map(med),D=new Float32Array(w*h);for(let i=0;i<D.length;i++)D[i]=Math.hypot(p[i*4]-bg[0],p[i*4+1]-bg[1],p[i*4+2]-bg[2]);
  const E=boxblur(D,w,h,1),H=new Float64Array(256);for(const v of E)H[Math.min(255,v/1.74|0)]++;
  let tot=E.length,sum=0,sb=0,wb=0,bv=-1,th=0;for(let i=0;i<256;i++)sum+=i*H[i];for(let i=0;i<256;i++){wb+=H[i];if(!wb||wb===tot)continue;sb+=i*H[i];const v=wb*(tot-wb)*((sb/wb)-((sum-sb)/(tot-wb)))**2;if(v>bv){bv=v;th=i}}
  th=(th+.5)*1.74;const cant=m=>({state:'cant',msg:m,marks:[]});
  if(th<22)return cant('Cannot find the tube. Lay it on plain paper: white paper for dark tube, dark paper for white or clear tube.');
  const lab=new Int32Array(w*h),comps=[];
  for(let i=0;i<E.length;i++)if(E[i]>th&&!lab[i]){const id=comps.length+1,q=[i];lab[i]=id;for(let k=0;k<q.length;k++){const z=q[k],x=z%w;if(x&&E[z-1]>th&&!lab[z-1]){lab[z-1]=id;q.push(z-1)}if(x<w-1&&E[z+1]>th&&!lab[z+1]){lab[z+1]=id;q.push(z+1)}if(z>=w&&E[z-w]>th&&!lab[z-w]){lab[z-w]=id;q.push(z-w)}if(z<E.length-w&&E[z+w]>th&&!lab[z+w]){lab[z+w]=id;q.push(z+w)}}comps.push(q)}
  const marks=[],why=new Set(),stat={edge:0,surf:0,color:null};let n=0,curved=false;
  const mark=(a,b,t)=>{const x0=Math.min(a[0],b[0]),y0=Math.min(a[1],b[1]),x1=Math.max(a[0],b[0]),y1=Math.max(a[1],b[1]),m=8;marks.push({x:Math.max(0,(x0-m)/w),y:Math.max(0,(y0-m)/h),w:Math.min(w,x1-x0+2*m)/w,h:Math.min(h,y1-y0+2*m)/h});why.add(t)};
  const eLim=Math.max(.055,1.25*Math.max(0,...goods.map(x=>x.edge||0))),sLim=Math.max(16,1.25*Math.max(0,...goods.map(x=>x.surf||0)));
  for(let ci=0;ci<comps.length;ci++){const q=comps[ci];if(q.length<w*h*.008)continue;
    let mx=0,my=0;for(const z of q){mx+=z%w;my+=z/w|0}mx/=q.length;my/=q.length;let xx=0,yy=0,xy=0;for(const z of q){const a=z%w-mx,b=(z/w|0)-my;xx+=a*a;yy+=b*b;xy+=a*b}
    const an=.5*Math.atan2(2*xy,xx-yy),ux=Math.cos(an),uy=Math.sin(an),big=(xx+yy)/2+Math.hypot((xx-yy)/2,xy),sm=(xx+yy)/2-Math.hypot((xx-yy)/2,xy);
    if(Math.sqrt(big/Math.max(sm,1))<2.2)continue;
    let s0=1e9,s1=-1e9;for(const z of q){const s=(z%w-mx)*ux+((z/w|0)-my)*uy;s0=Math.min(s0,s);s1=Math.max(s1,s)}
    const L=Math.floor(s1-s0)+1,top=new Array(L).fill(1e9),bot=new Array(L).fill(-1e9);
    for(const z of q){const a=z%w-mx,b=(z/w|0)-my,s=Math.min(L-1,Math.max(0,Math.round(a*ux+b*uy-s0))),t=-a*uy+b*ux;if(t<top[s])top[s]=t;if(t>bot[s])bot[s]=t}
    /* sub-pixel edge: where the difference from the paper crosses the threshold */
    const at=(s,t)=>[mx+(s+s0)*ux-t*uy,my+(s+s0)*uy+t*ux],val=(M,s,t)=>{const[x,y]=at(s,t),X=Math.min(w-2,Math.max(0,Math.floor(x))),Y=Math.min(h-2,Math.max(0,Math.floor(y))),f=Math.min(1,Math.max(0,x-X)),k=Math.min(1,Math.max(0,y-Y));return(M[Y*w+X]*(1-f)+M[Y*w+X+1]*f)*(1-k)+(M[Y*w+w+X]*(1-f)+M[Y*w+w+X+1]*f)*k};
    const W=med(bot.map((b,i)=>b-top[i]).filter(v=>v>0));if(W<10){continue}
    n++;const pad=Math.min(L*.2,Math.max(6,W*.25)),inside=(s,t)=>{const c=at(s,t);return c[0]>5&&c[1]>5&&c[0]<w-6&&c[1]<h-6};
    let e0=0,e1=L-1;while(e0<L*.3&&bot[e0]-top[e0]<W*.92)e0++;while(e1>L*.7&&bot[e1]-top[e1]<W*.92)e1--;
    const ok=top.map((_,i)=>i>e0+pad&&i<e1-pad&&bot[i]>top[i]&&inside(i,top[i])&&inside(i,bot[i]));if(ok.filter(Boolean).length<L*.3){n--;continue}
    for(let i=0;i<L;i++)if(ok[i])for(const[A,sg]of[[top,-1],[bot,1]]){let t=A[i]-sg*3;for(let k=0;k<12;k++,t+=sg*.5)if(val(E,i,t)<=th){A[i]=t;break}}
    const T=fit(top,ok),B=fit(bot,ok),rt=top.map((v,i)=>ok[i]?v-T(i):0),rb=bot.map((v,i)=>ok[i]?v-B(i):0);
    const mid=i=>(T(i)+B(i))/2,bow=Math.abs(mid(L>>1)-(mid(0)+mid(L-1))/2);if(bow>L*.12)curved=true;
    for(const[r,F]of[[rt,T],[rb,B]]){const sm=r.map((v,i)=>med(r.slice(Math.max(0,i-1),i+2)));stat.edge=Math.max(stat.edge,...sm.map(v=>Math.abs(v)/W));
      for(const[a,b]of runs(sm.map(v=>Math.abs(v)>Math.max(1.8,eLim*W)),3)){const k=F(a+b>>1),m=Math.max(...sm.slice(a,b+1).map(Math.abs));mark(at(a,k-m),at(b,k+m),'The edge is not smooth: possible nick, bulge or crease.')}}
    /* ends */
    for(const s of[0,1]){const z0=s?L-1:0;if(![T(z0),mid(z0),B(z0)].every(t=>inside(z0,t)))continue;const K=12,pr=[];for(let k=0;k<K;k++){const f=.18+.64*k/(K-1);let i=s?L-1:0;const st=s?-1:1,lim=Math.min(L/2,W*1.2);let c2=0;while(c2<lim){const t=T(i)+f*(B(i)-T(i));if(val(E,i,t)>th)break;i+=st;c2++}pr.push(c2)}
      const idx=pr.map((_,i)=>i),a=idx.reduce((z,i)=>z+i,0)/K,b=pr.reduce((z,v)=>z+v,0)/K,sl=idx.reduce((z,i)=>z+(i-a)*(pr[i]-b),0)/idx.reduce((z,i)=>z+(i-a)**2,0),dev=Math.max(...pr.map((v,i)=>Math.abs(v-b-sl*(i-a)))),tilt=Math.abs(sl*(K-1)/.64);
      if(dev>Math.max(3,.09*W))mark(at(s?L-1:0,T(0)),at(s?L-1-W*.3:W*.3,B(0)),'An end looks ragged.');else if(tilt>.32*W)mark(at(s?L-1:0,T(0)),at(s?L-1-W*.3:W*.3,B(0)),'An end is not cut straight.')}
    /* surface: along a clean tube, brightness hardly changes from one step to the next */
    const V=Math.max(8,Math.min(40,Math.round(W*.7))),S=[];for(let v=0;v<V;v++){const f=.15+.7*v/(V-1),r=new Float32Array(L);for(let i=0;i<L;i++)r[i]=val(g,i,T(i)+f*(B(i)-T(i)));S.push(r)}
    const col=[0,0,0];let cn=0;for(let v=0;v<V;v+=2)for(let i=pad|0;i<L-pad;i+=3){const[x,y]=at(i,T(i)+(.15+.7*v/(V-1))*(B(i)-T(i))),z=(Math.min(h-1,Math.max(0,Math.round(y)))*w+Math.min(w-1,Math.max(0,Math.round(x))))*4;for(let k=0;k<3;k++)col[k]+=p[z+k];cn++}
    if(cn&&!stat.color)stat.color=col.map((c,k)=>Math.min(1.5,c/cn/Math.max(30,Math.max(...bg)<90?160:bg[k])));
    if(!printed){const half=Math.round(Math.max(18,W*1.1)),a=Math.max(0,ok.indexOf(true)),z=ok.lastIndexOf(true),hit=new Uint8Array(V*L),R=S.map(r=>{const o=new Float32Array(L);for(let i=a;i<z;i++)o[i]=r[i]-med(r.subarray(Math.max(a,i-half),Math.min(z,i+half+1)));return o});
      const all=[];for(const r of R)for(let i=a;i<z;i+=2)all.push(Math.abs(r[i]));const lim=Math.max(sLim,6*med(all));
      let top3=pct(all,.999);stat.surf=Math.max(stat.surf,top3);
      for(let v=0;v<V;v++)for(let i=a;i<z;i++)if(Math.abs(R[v][i])>lim)hit[v*L+i]=1;
      for(const k of group(hit,L,V).filter(k=>k.n>=5).slice(0,5)){const f=v=>.15+.7*v/(V-1),F=(i,v)=>at(i,T(i)+f(v)*(B(i)-T(i)));mark(F(k.x,k.y),F(k.x+k.w,Math.min(V-1,k.y+k.h)),'Mark on the surface: dirt, scratch, hole or crack.')}}
  }
  if(!n)return cant('Cannot find a straight tube. Lay one or a few pieces flat on plain paper, not touching, and fill the photo.');
  const gc=goods.map(x=>x.color).filter(Boolean);if(gc.length&&stat.color){const dc=Math.min(...gc.map(c=>Math.hypot(...c.map((v,k)=>v-stat.color[k]))));stat.dc=dc;if(dc>.28)why.add('The color differs from your good examples.')}
  const m=why.size?[...why].join(' '):`Found ${n} ${n===1?'piece':'pieces'}. Edges and surface look even.`;
  return{state:why.size?'look':curved?'cant':'ok',msg:!why.size&&curved?'The tube is bent, so the phone cannot judge it well. Lay it straighter.':m,marks:marks.slice(0,10),stat,n}}

/* ---------- Label text ---------- */
const norm=s=>String(s).toUpperCase().normalize('NFKC').replace(/[^\p{L}\p{N}.:\/]/gu,'').replace(/[.:\/]+(?!\d)/g,'').replace(/(^|\D)[.:\/]+/g,'$1');
function lev(a,b){let p=Array.from({length:b.length+1},(_,j)=>j);for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}return p[b.length]}
function label(text,want){const words=text.split(/\s+/).map(norm).filter(Boolean),t=words.join('');
  /* A match must start and end at a word edge, so 6MM is not found inside 16MM. */
  const starts=new Set([0]);let k=0;for(const x of words){k+=x.length;starts.add(k)}
  return want.map(s=>{const a=norm(s);if(!a)return null;for(let i=t.indexOf(a);i>=0;i=t.indexOf(a,i+1))if(starts.has(i)&&starts.has(i+a.length))return{want:s,state:'ok'};
    let m=1e9,read='';for(let i=0;i<words.length;i++)for(let j=i+1,x='';j<=words.length;j++){x+=words[j-1];if(x.length>a.length*1.5+1)break;const z=lev(a,x);if(z<m){m=z;read=words.slice(i,j).join(' ')}}
    if(m<=Math.max(1,Math.floor(a.length*.25)))return{want:s,state:'near',read};return{want:s,state:'no'}}).filter(Boolean)}
return{px,quality,compare,tube,label,norm}})();
if(typeof module!=='undefined')module.exports=Vision;
