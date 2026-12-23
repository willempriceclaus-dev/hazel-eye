// loads a build by its commit on the test page. Never shipped
(()=>{const g=self,R='willempriceclaus-dev/hazel-eye';
g.ld=async(sha,dir='beta')=>{const t0=performance.now(),B=s=>`https://raw.githubusercontent.com/${R}/${s}/`,T=u=>fetch(u).then(r=>{if(!r.ok)throw Error(r.status+' '+u);return r.text();});
  const e=await T(B(sha)+dir+'/eye.js'),h=await T(B(g.HS||sha)+'beta/help.js'),h2=await T(B(g.HS||sha)+'beta/help2.js');
  document.body.innerHTML='<canvas aria-hidden="true"></canvas>';const s=document.createElement('style');s.textContent='html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{position:absolute;inset:0;display:block;width:100%;height:100%}';document.head.append(s);document.documentElement.className='live';
  g.EYE_MANUAL=1;(0,eval)(e);while(!g.EYE)await new Promise(r=>setTimeout(r,60));(0,eval)(h);(0,eval)(h2);still();gaze();await run(.5);return 'ready '+Math.round(performance.now()-t0)+' '+innerWidth+'x'+devicePixelRatio;};
g.go=async(sha,dir)=>{g.lr=0;g.lp=ld(sha,dir).then(r=>g.lr=r,e=>g.lr='E '+e);return more();};
g.more=async()=>{await Promise.race([g.lp,new Promise(r=>setTimeout(r,26000))]);return g.lr||'loading';};
g.gw=()=>fetch(`https://api.github.com/repos/${R}/commits/wip?x=${Math.random()}`).then(r=>r.json()).then(j=>{g.HS=j.sha;return go(j.sha);});
g.one=async(l,x=0,y=0,k=1)=>sheet([[l,await see(x,y,k)]],1);
g.orb=(x,y)=>{const S=EYE.S;S.orbit=[x,y];S.orbitT=[x,y];S.drag=x||y?1:null;};
})();
