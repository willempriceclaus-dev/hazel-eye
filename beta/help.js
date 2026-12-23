// test helpers, never shipped
(()=>{const g=self;const E=()=>g.EYE,nap=(m=0)=>new Promise(r=>setTimeout(r,m));let ov=null;
g.still=()=>{const S=E().S;Object.assign(S,{awake:true,bl:null,blink:0,pb:0,boot:1,nextBlink:1e9,inside:true,idleTo:1e9});};
g.gaze=(x=.12,y=-.08)=>{const S=E().S;S.px=x;S.py=y;};
g.run=async(s,o={})=>{const {S,step,setup,tears:T,gl}=E();const n=Math.round(s*60);for(let i=0;i<n;i++){S.last=S.t;if(!o.blink)S.nextBlink=1e9;step(1/60);setup();T.tears(1/60);if(o.each)o.each(i);if(i%4===3){gl.finish();if(i%40===39)await nap();}}};
g.see=async(x=0,y=0,k=1)=>{const {S,step,setup,tears:T,settle,render,gl}=E(),C=T.CR;const z0=S.zoom,p0=[...S.pan],q0=[S.px,S.py,S.sx,S.sy];const l=Math.log(k);S.zoom=S.zoomT=l;S.z=k;S.pan=k>1?[x+.17,y-(E().viewY?E().viewY():-.02-.42*C.cam)]:[0,0];const pp=[...S.pan];if(k>1.01){S.px=S.py=S.sx=S.sy=0;}
  for(let i=0;i<10;i++){S.last=S.t;const g0=[S.yaw,S.pit];step(1e-5);S.yaw=g0[0];S.pit=g0[1];S.zoom=S.zoomT=l;S.z=k;if(k>1)S.pan=[...pp];setup();}settle();for(let i=0;i<5;i++){render();gl.finish();await nap(3);S.focus=S.focusT;}render();
  const c=document.createElement('canvas');const cv=gl.canvas;c.width=cv.width;c.height=cv.height;c.getContext('2d').drawImage(cv,0,0);S.zoom=S.zoomT=z0;S.z=Math.exp(z0);S.pan=p0;[S.px,S.py,S.sx,S.sy]=q0;return c;};
// tiles: [[label,canvas,cx,cy,w]] drawn as a sheet over the page
g.sheet=(list,cols=2,W=innerWidth,H=innerHeight)=>{if(!ov){ov=document.createElement('canvas');ov.style.cssText='position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:99';document.body.append(ov);}ov.style.display='';const d=devicePixelRatio||1;ov.width=W*d;ov.height=H*d;const c=ov.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,ov.width,ov.height);const rows=Math.ceil(list.length/cols),w=ov.width/cols,h=ov.height/rows;c.imageSmoothingQuality='high';
  list.forEach(([t,a,x=.5,y=.5,f=1],i)=>{const X=(i%cols)*w,Y=Math.floor(i/cols)*h,sw=Math.min(a.width*f,a.height*f*w/h),sh=sw*h/w;c.drawImage(a,Math.max(0,Math.min(a.width-sw,a.width*x-sw/2)),Math.max(0,Math.min(a.height-sh,a.height*y-sh/2)),sw,sh,X+1,Y+1,w-2,h-2);c.font=14*d+'px sans-serif';c.fillStyle='#fff';c.strokeStyle='#000';c.lineWidth=3*d;c.strokeText(t,X+8*d,Y+18*d);c.fillText(t,X+8*d,Y+18*d);});return 'ok';};
g.views=async(l,c=2)=>{const o=[];for(const v of l)o.push([v[0],await see(v[1],v[2],v[3])]);return sheet(o,c);};
g.hide=()=>{if(ov)ov.style.display='none';};
g.err=()=>E().gl.getError();
g.cry=async s=>{const C=E().tears.CR;C.down();await run(s);C.up();};
g.perf=async(n=40)=>{const {gl,S,render,step}=E(),x=gl.getExtension('EXT_disjoint_timer_query_webgl2');if(!x)return 'no timer';const r=[];for(let i=0;i<n;i++){S.last=S.t;S.nextBlink=1e9;step(1/60);const q=gl.createQuery();const M=g.EYE_MANUAL;g.EYE_MANUAL=0;gl.beginQuery(x.TIME_ELAPSED_EXT,q);render();gl.endQuery(x.TIME_ELAPSED_EXT);g.EYE_MANUAL=M;gl.flush();while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await nap(1);r.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);}r.sort((a,b)=>a-b);return {med:r[n>>1].toFixed(2),p90:r[Math.floor(n*.9)].toFixed(2)};};
})();
// more test helpers, never shipped
(()=>{const g=self,nap=(m=0)=>new Promise(r=>setTimeout(r,m));
g.K=(k,t='keydown')=>dispatchEvent(new KeyboardEvent(t,{key:k}));
g.P=(ty,x,y,b=0)=>{const e=new PointerEvent(ty,{clientX:x,clientY:y,button:b,pointerId:1,bubbles:true});(ty==='pointerdown'?EYE.gl.canvas:window).dispatchEvent(e);};
g.ED_=async(h,k=[0,0,1])=>{location.hash=h;await nap(300);await run(1.6);return see(...k);};
g.light=async(x,y)=>{const S=EYE.S,l=Math.hypot(x,y),z=Math.sqrt(Math.max(1-l*l,.04)),n=Math.hypot(x,y,z);S.keyT=[x/n,y/n,z/n];await run(1);};
g.pf=async(n=120)=>{const {gl,S,render,step}=EYE,x=gl.getExtension('EXT_disjoint_timer_query_webgl2');const r=[];for(let i=0;i<n;i++){S.last=S.t;S.nextBlink=1e9;step(1/60);const q=gl.createQuery();g.EYE_MANUAL=0;gl.beginQuery(x.TIME_ELAPSED_EXT,q);render();gl.endQuery(x.TIME_ELAPSED_EXT);g.EYE_MANUAL=1;gl.flush();while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await nap(1);r.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);}r.sort((a,b)=>a-b);return [r[2],r[n*.1|0],r[n*.25|0],r[n>>1]].map(v=>v.toFixed(2)).join('/');};
})();
