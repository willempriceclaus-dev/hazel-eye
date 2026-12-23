// more test helpers, never shipped
(()=>{const g=self,nap=(m=0)=>new Promise(r=>setTimeout(r,m));
g.K=(k,t='keydown')=>dispatchEvent(new KeyboardEvent(t,{key:k}));
g.P=(ty,x,y,b=0)=>{const e=new PointerEvent(ty,{clientX:x,clientY:y,button:b,pointerId:1,bubbles:true});(ty==='pointerdown'?EYE.gl.canvas:window).dispatchEvent(e);};
g.ED_=async(h,k=[0,0,1])=>{location.hash=h;await nap(300);await run(1.6);return see(...k);};
g.light=async(x,y)=>{const S=EYE.S,l=Math.hypot(x,y),z=Math.sqrt(Math.max(1-l*l,.04)),n=Math.hypot(x,y,z);S.keyT=[x/n,y/n,z/n];await run(1);};
g.pf=async(n=120)=>{const {gl,S,render,step}=EYE,x=gl.getExtension('EXT_disjoint_timer_query_webgl2');const r=[];for(let i=0;i<n;i++){S.last=S.t;S.nextBlink=1e9;step(1/60);const q=gl.createQuery();g.EYE_MANUAL=0;gl.beginQuery(x.TIME_ELAPSED_EXT,q);render();gl.endQuery(x.TIME_ELAPSED_EXT);g.EYE_MANUAL=1;gl.flush();while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await nap(1);r.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);}r.sort((a,b)=>a-b);return [r[2],r[n*.1|0],r[n*.25|0],r[n>>1]].map(v=>v.toFixed(2)).join('/');};
})();
// audit helpers, never shipped
(()=>{const g=self,nap=(m=0)=>new Promise(r=>setTimeout(r,m));
g.shot=()=>{const v=EYE.gl.canvas,c=document.createElement('canvas');EYE.render();c.width=v.width;c.height=v.height;c.getContext('2d').drawImage(v,0,0);return c;};
g.app_=async(x,y,k,n=24)=>{const S=EYE.S;await see(x,y,k);const l=Math.log(k);S.zoom=S.zoomT=l;S.z=k;S.pan=k>1?[x+.17,y-EYE.viewY()]:[0,0];const pp=[...S.pan],g0=[S.yaw,S.pit],q0=[S.px,S.py,S.sx,S.sy];if(k>1.01)S.px=S.py=S.sx=S.sy=0;for(let i=0;i<n;i++){S.last=S.t;S.nextBlink=1e9;EYE.step(1e-5);S.yaw=g0[0];S.pit=g0[1];S.zoom=S.zoomT=l;S.z=k;S.pan=[...pp];EYE.TA.dt=.0042;S.focus=S.focusT??S.focus;EYE.setup();EYE.render();if(i%6===5){EYE.gl.finish();await nap();}}const c=shot();S.zoom=S.zoomT=0;S.z=1;S.pan=[0,0];[S.px,S.py,S.sx,S.sy]=q0;return c;};
g.vv=async(list,cols=3,n=16)=>{const o=[];for(const v of list)o.push([v[0],await app_(v[1],v[2],v[3],n),...(v.slice(4))]);g.LV=o;return sheet(o,cols);};
g.conv=async(k=24,dt=1/240)=>{for(let i=0;i<k;i++){const S=EYE.S;S.last=S.t;S.nextBlink=1e9;EYE.step(dt);EYE.TA.dt=dt;EYE.tears.tears(dt);EYE.render();}EYE.gl.finish();return shot();};
g.wall=async(n=60)=>{EYE.gl.finish();const t=performance.now();for(let i=0;i<n;i++){EYE.S.last=EYE.S.t;EYE.S.nextBlink=1e9;EYE.step(1/240);EYE.tears.tears(1/240);EYE.render();}EYE.gl.finish();const px=new Uint8Array(4);EYE.gl.bindFramebuffer(EYE.gl.READ_FRAMEBUFFER,null);EYE.gl.readPixels(0,0,1,1,EYE.gl.RGBA,EYE.gl.UNSIGNED_BYTE,px);return +((performance.now()-t)/n).toFixed(2);};
g.asleep=async(on=1)=>{const S=EYE.S;if(!on){S.sleep=0;await run(2);return;}for(let i=0;i<60;i++){S.sleep=1;await run(.05);}S.sleep=1;};
g.slp=async(x,y,k,n=16)=>{EYE.S.sleep=1;const c=await app_(x,y,k,n);EYE.S.sleep=1;return c;};
g.vary=async(key,fn)=>{const g=EYE.gl,o=EYE.P[key];if(!o.src){const [a,b]=g.getAttachedShaders(o.p),V=g.getShaderParameter(a,g.SHADER_TYPE)===g.VERTEX_SHADER?a:b,Fr=V===a?b:a;o.vs=g.getShaderSource(V);o.src=g.getShaderSource(Fr);}
const p=g.createProgram();const s2=fn(o.src);if(s2===o.src)return 'nochange';for(const [t,s] of [[g.VERTEX_SHADER,o.vs],[g.FRAGMENT_SHADER,s2]]){const h=g.createShader(t);g.shaderSource(h,s);g.compileShader(h);g.attachShader(p,h);}g.linkProgram(p);const X=g.getExtension('KHR_parallel_shader_compile');while(X&&!g.getProgramParameter(p,X.COMPLETION_STATUS_KHR))await nap(50);if(!g.getProgramParameter(p,g.LINK_STATUS))return g.getAttachedShaders(p).map(h=>g.getShaderInfoLog(h)).join().slice(0,500);const n={p,u:{},tl:o.tl,src:o.src,vs:o.vs,orig:o.orig||o};let unit=0;g.useProgram(p);const b=g.getUniformBlockIndex(p,'Frame');if(b!==g.INVALID_INDEX)g.uniformBlockBinding(p,b,0);for(let i=0,m=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i<m;i++){const a=g.getActiveUniform(p,i),l=g.getUniformLocation(p,a.name);if(!l)continue;const k=a.name.replace('[0]',''),e={l,t:a.type,d:a.type===g.SAMPLER_2D_ARRAY?g.TEXTURE_2D_ARRAY:g.TEXTURE_2D};if(a.type===g.SAMPLER_2D||a.type===g.SAMPLER_2D_SHADOW||a.type===g.SAMPLER_2D_ARRAY){e.unit=unit++;g.uniform1i(l,e.unit);}n.u[k]=e;}EYE.P[key]=n;return 'ok';};
g.back=k=>{const o=EYE.P[k];if(o.orig){o.orig.src=o.src;o.orig.vs=o.vs;EYE.P[k]=o.orig;}};
// 2d looks: gray, blur, saturate, mirror, tiny
g.fx2=(c,f,m)=>{const d=document.createElement('canvas');d.width=c.width;d.height=c.height;const x=d.getContext('2d');x.filter=f||'none';if(m){x.translate(c.width,0);x.scale(-1,1);}x.drawImage(c,0,0);return d;};
g.keep=async(n,c,w=1720)=>{};
})();
