// more test helpers, never shipped
(()=>{const g=self,nap=(m=0)=>new Promise(r=>setTimeout(r,m));
g.K=(k,t='keydown')=>dispatchEvent(new KeyboardEvent(t,{key:k}));
g.P=(ty,x,y,b=0)=>{const e=new PointerEvent(ty,{clientX:x,clientY:y,button:b,pointerId:1,bubbles:true});(ty==='pointerdown'?EYE.gl.canvas:window).dispatchEvent(e);};
g.ED_=async(h,k=[0,0,1])=>{location.hash=h;await nap(300);await run(1.6);return see(...k);};
g.light=async(x,y)=>{const S=EYE.S,l=Math.hypot(x,y),z=Math.sqrt(Math.max(1-l*l,.04)),n=Math.hypot(x,y,z);S.keyT=[x/n,y/n,z/n];await run(1);};
g.pf=async(n=120)=>{const {gl,S,render,step}=EYE,x=gl.getExtension('EXT_disjoint_timer_query_webgl2');const r=[];for(let i=0;i<n;i++){S.last=S.t;S.nextBlink=1e9;step(1/60);const q=gl.createQuery();g.EYE_MANUAL=0;gl.beginQuery(x.TIME_ELAPSED_EXT,q);render();gl.endQuery(x.TIME_ELAPSED_EXT);g.EYE_MANUAL=1;gl.flush();while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await nap(1);r.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);}r.sort((a,b)=>a-b);return [r[2],r[n*.1|0],r[n*.25|0],r[n>>1]].map(v=>v.toFixed(2)).join('/');};
})();
