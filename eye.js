'use strict';
{
const COMMON=`precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;precision highp sampler2DArray;
layout(std140) uniform Frame{
  mat4 uVP,uSK,uSC,uEye;
  vec4 uCam;    // camera xyz, time
  vec4 uCamR;   // right, tan(half fov x)
  vec4 uCamU;   // up, tan(half fov y)
  vec4 uCamF;   // forward, focus distance
  vec4 uLid;    // upper height, lower height, blink, crease shift
  vec4 uGaze;   // gaze direction, lash lag
  vec4 uKey;    // key direction, intensity
  vec4 uKeyC;   // key colour, glitch
  vec4 uCur;    // cursor light position, intensity
  vec4 uCurC;   // cursor light colour, hold
  vec4 uPup;    // pupil radius, irritation, wetness, interior light
  vec4 uMisc;   // zoom, heartbeat, spin, frame
  vec4 uRes;    // width, height, blur scale, boot
  vec4 uZm;     // units per drawn pixel, magnification, how deep (0..1), how much small movement is left
  vec4 uW[8];   // sharp maps that follow the view: centre, 1/half size. old and new for skin, eye surface, iris, retina
  vec4 uWa,uWb; // their weights
  vec4 uWc,uWd; // how much of the texture each one fills: all of it, or half while things are moving
  vec4 uRt;     // retina: centre of view, scale from pupil plane, amount
  vec4 uRq;     // pupil plane point at the centre of the view, vessel clock
};
/* inside a sharp map? 1 well inside, 0 outside */
float wIn(vec2 q){vec2 a=abs(q);return smoothstep(1.,.965,max(a.x,a.y));}
// highlights are compressed before the MSAA resolve and expanded after it, so bright edges stay smooth
vec3 enc(vec3 c){c=clamp(c,0.,400.);return c/(1.+max(c.r,max(c.g,c.b))*.25);}
vec3 dec(vec3 c){return max(c,0.)/max(1.-max(c.r,max(c.g,c.b))*.25,.003);}
#define PI 3.14159265359
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h13(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+17.3;a*=.5;}return s;}
float smx(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*h*k/6.;}
// sphere cap that carries on along its tangent instead of dropping off
float cap(vec2 p,float R,float r0){float r=length(p);if(r<r0)return sqrt(R*R-r*r);float z=sqrt(R*R-r0*r0);return z-(r-r0)*r0/z;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}

/* ---- lid anatomy. Unit = globe radius (12 mm). Anterior lid edge curves ---- */
const float HX=2.6,DU=4.4; // mesh half width, width of the unwrapped skin map
const float FB=1.; // how much face there is around the globe
const float XM=-1.47,XL=1.07,TH=.112;
float lidu(float x){return sat((x-XM)/(XL-XM));}
float bell(float u,float a,float b){float m=a/(a+b);
  return pow(max(u,1e-5),a)*pow(max(1.-u,1e-5),b)/(pow(m,a)*pow(1.-m,b));}
float cantY(float x){float u=(x-XM)/(XL-XM);return -.125+.17*smoothstep(-.25,1.25,u)-.10*smoothstep(1.,1.9,u)+(.05*(vn(vec2(x*4.3,1.))-.5)+.016*(vn(vec2(x*15.,6.))-.5))*(smoothstep(1.0,1.3,x)+smoothstep(-1.42,-1.7,x));}
float fUp(float u){return bell(u,.86,.76);}
float fLo(float u){return bell(u,1.10,.84);}
float edgeU(float x){float u=lidu(x);return cantY(x)+fUp(u)*uLid.x*(1.-uLid.z)-fLo(u)*.402*uLid.z;}
float edgeL(float x){float u=lidu(x);return cantY(x)-fLo(u)*mix(uLid.y,.375,uLid.z);}
float thick(float x){float u=lidu(x);return TH*smoothstep(0.,.13,u)*smoothstep(1.,.84,u);}
float creaseY(float x){float u=sat((x+1.62)/3.2);return cantY(x)+.02+bell(u,.52,.50)*(.68+uLid.w)+.030*(vn(vec2(x*2.3+7.,2.))-.5)+.013*(vn(vec2(x*7.1,5.))-.5)+.006*(vn(vec2(x*19.,8.))-.5);}
// skin that hides in the fold while the eye is open is left out of the unwrapped map
float gapU(float x){float u=lidu(x);return fUp(u)*.425+fLo(u)*.37;}
float creaseV(float x){return .30+1.25*vn(vec2(x*2.6+3.,11.))*(.7+.6*vn(vec2(x*8.,15.)));}
float creaseK(float x){return smoothstep(-1.62,-1.05,x)*smoothstep(1.62,1.0,x);}
/* anterior surface of the draped tissue */
float faceZ(vec2 p){
  float b=0.;
  b+=.80*smoothstep(-1.20,-2.9,p.x);
  b-=.55*smoothstep(.85,2.9,p.x);
  b+=.62*smoothstep(.66,1.75,p.y)*(1.-.35*smoothstep(.6,2.2,p.x));
  b+=.22*smoothstep(-.75,-1.8,p.y);
  b-=.05*exp(-pow((p.y+.72-.28*p.x)/.16,2.))*smoothstep(.1,-1.1,p.x)*smoothstep(-2.1,-1.3,p.x);
  b*=FB;
  // globe under the lid, relaxing into the orbit like stretched tissue
  float r=length(p),g=r<.86?sqrt(1.288-r*r):.7406-.4180*(1.-exp(-(r-.86)*2.778));
  vec3 c=uGaze.xyz*.445;vec2 q=p-c.xy;
  float cz=c.z+sqrt(max(.6162-dot(q,q),0.)+1e-5);
  g=smx(g,cz,.10);
  return g+b;
}
vec3 upperS(vec2 p){ // plate and fold share this height field; the fold rolls softly over the plate
  float z=faceZ(p),yc=creaseY(p.x),e=p.y-yc,k=creaseK(p.x)*creaseV(p.x),o=1.-smoothstep(.0,.92,uLid.z); // as the lid comes down the fold unrolls completely; only a shallow line stays behind
  z-=k*.0085*(1.-o)*exp(-e*e/.0011);
  if(e>0.){z+=k*o*.082*(1.-exp(-e/.075))*exp(-e/.52);p.y-=k*o*.030*exp(-e/.10)*(1.-exp(-e/.03));}
  else z-=k*o*(.030*(exp(e/.05)-0.)-.010*exp(-pow((e+.13)/.08,2.)));
  z+=k*o*(.010*exp(-pow((e-.115)/.035,2.))-.012*exp(-pow((e-.165)/.022,2.)))*smoothstep(.4,.75,vn(vec2(p.x*1.7,31.)));
  return vec3(p,z);
}
vec3 lowerS(vec2 p){
  float e=cantY(p.x)-bell(sat((p.x+1.9)/3.45),1.7,1.4)*mix(uLid.y,.40,uLid.z)-p.y,z=faceZ(p),k=smoothstep(-1.6,-.9,p.x)*smoothstep(1.7,.9,p.x);
  z+=k*(.020*exp(-pow((e-.13)/.085,2.))-.020*exp(-pow((e-.34)/.06,2.))+.022*exp(-pow((e-.52)/.13,2.)));
  return vec3(p,z);
}
/* strip 0 upper margin+plate, 1 fold, 2 lower margin+cheek. b runs from the globe outward. info=(edge distance, margin param) */
const float MB=.22;
vec3 skinP(int s,float x,float b,out vec2 uv,out vec2 info){
  float u=lidu(x),yn;
  if(s==1){float yc=creaseY(x),t=b*b*.75+b*.25;yn=mix(yc,2.7,t);uv=vec2(x,yn-gapU(x));info=vec2(yn-edgeU(x),1.);return upperS(vec2(x,yn));}
  float ye=s==0?edgeU(x):edgeL(x),sg=s==0?1.:-1.,th=thick(x);
  vec3 A=s==0?upperS(vec2(x,ye)):lowerS(vec2(x,ye));
  float base=s==0?cantY(x)-fLo(u)*.37:cantY(x)-fLo(u)*.52;
  float RC=.0015+.0545*smoothstep(0.,.05,th);
  if(b<MB){float m=b/MB; // one rounded, slightly uneven lip from the globe out to the lash line
    vec3 d=normalize(vec3(A.x*.95,A.y*(s==0?.30:.80),.95)),I=A-d*(th+.03*smoothstep(0.,.03,th));
    vec2 q=vec2(x,ye+sg*RC);vec3 O=s==0?upperS(q):lowerS(q);float wb=(vn(vec2(x*8.+float(s)*9.,3.))-.5)*.012+(vn(vec2(x*27.,float(s)))-.5)*.004;
    vec3 K=A+(d*.10+vec3(0,-sg,0)*.10)*th;K+=d*wb*th/TH;vec3 c=mix(mix(I,K,m),mix(K,O,m),m);
    float e=mix(-th,RC,m);uv=vec2(x,base+sg*e);info=vec2(max(e,0.),m);return c;}
  float t=(b-MB)/(1.-MB);
  if(s==0){float yc=creaseY(x);yn=mix(ye+RC,max(yc,ye+RC+.002),t);uv=vec2(x,base+yn-ye);info=vec2(yn-ye,1.);return upperS(vec2(x,yn));}
  t=t*t*.7+t*.3;yn=mix(ye-RC,-2.7,t);uv=vec2(x,base-(ye-yn));info=vec2(ye-yn,1.);return lowerS(vec2(x,yn));
}
/* root frame for lashes: the root sits exactly on the lip */
void lashRoot(float x,float s,float row,out vec3 P,out vec3 N,out vec3 B,out vec3 T){
  float th=thick(x),RC=.004+.052*smoothstep(0.,.05,th),m=clamp((.026+row+th)/(RC+th),0.,1.);int k=s>0.?0:2;vec2 a,b;
  float ed=s>0.?edgeU(x):edgeL(x),q=.026+row-RC,tt=s>0.?q/max(creaseY(x)-ed-RC,.002):q/(2.7+ed-RC);if(s<0.)tt=(-.3+sqrt(.09+2.8*max(tt,0.)))/1.4;
  float bb=q<0.?m*MB:MB+(1.-MB)*sat(tt);P=skinP(k,x,bb,a,b);
  float y=s>0.?edgeU(x):edgeL(x),x2=x+.01,y2=s>0.?edgeU(x2):edgeL(x2);T=normalize(vec3(.01,(y2-y)*.6,faceZ(vec2(x2,y2))-faceZ(vec2(x,y))));
  N=normalize(vec3(P.x*.75,P.y,max(P.z,.25)));N=normalize(N-T*dot(N,T));
  B=normalize(cross(N,T));B*=s*sign(B.y+1e-4);
}
`;
const LIGHT=`uniform sampler2DShadow tSK,tSC;uniform sampler2D tSKd,tSCd;uniform sampler2D tEnv;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 vogel(int i,float n,float a){float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996+a;return r*vec2(cos(t),sin(t));}
// A 128 x 128 map of the nearest blocker per cell says at once whether anything can shade a point.
// Only then is the full map read: a few taps for lit or dark, the full count for the soft edge.
#if HQ
#define K1 6
#define KF 26
#define C1 4
#define CF 14
#else
#define K1 4
#define KF 9
#define C1 3
#define CF 5
#endif
#define CELL .0078125
uniform sampler2D tSKm,tSCm;
vec3 sPos(mat4 M,vec3 p){vec4 h=M*vec4(p,1.);return h.xyz/h.w*.5+.5;}
/* how the receiving surface itself recedes across the map, so slopes do not shade themselves */
vec2 sSlope(mat4 M,vec3 p,vec3 N,vec3 q){vec3 t=normalize(abs(N.z)<.9?cross(N,vec3(0,0,1)):cross(N,vec3(1,0,0))),b=cross(N,t),a=sPos(M,p+t*.02)-q,c=sPos(M,p+b*.02)-q;
  float D=a.x*c.y-a.y*c.x;return abs(D)<1e-9?vec2(0):clamp(vec2(a.z*c.y-c.z*a.y,a.x*c.z-c.x*a.z)/D,-1.5,1.5);}
/* contact-hardening shadow */
float shadowK2(vec3 P,vec3 N,bool thin){
  vec3 p0=P+N*.010,q=sPos(uSK,p0);if(any(greaterThan(abs(q-.5),vec3(.499))))return 1.;
  vec2 g=sSlope(uSK,p0,N,q);float z=q.z-.0005,tol=(abs(g.x)+abs(g.y))*CELL*.5,s=0.,c=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y)*CELL,e=abs(fract((q.xy+o)/CELL)-.5+vec2(x,y));float d=textureLod(tSKm,q.xy+o,0.).r;
    if(d<z+dot(g,o)-tol){float w=max(1.55-e.x,.02)*max(1.55-e.y,.02);s+=d*w;c+=w;}}
  // the eyeball sits so close under the lid that the coarse test cannot tell them apart: there, look anyway
  if(c<=0.&&!thin)return 1.;
  float a=6.283*fract(ign(gl_FragCoord.xy)+uMisc.w*.618),w=c<=0.?.0016:clamp((z-s/c)*8.*.16/5.2,.0016,.0115);if(!thin)w=max(w-.0009,.0007);s=0.;
  for(int i=0;i<K1;i++){vec2 o=vogel(i*KF/K1+KF/K1/2,float(KF),a)*w;s+=textureLod(tSK,vec3(q.xy+o,z+dot(g,o)),0.);}
  if(s<.01||s>float(K1)-.01)return s/float(K1);s=0.;
  int n=uZm.y>3.?KF*5/8:KF;for(int i=0;i<n;i++){vec2 o=vogel(i,float(n),a)*w;s+=textureLod(tSK,vec3(q.xy+o,z+dot(g,o)),0.);}
  return s/float(n);}
float shadowK(vec3 P,vec3 N){return shadowK2(P,N,false);}
float shadowC(vec3 P,vec3 N){
  vec3 p0=P+N*.012;if((uSC*vec4(p0,1.)).w<.05)return 1.;vec3 q=sPos(uSC,p0);if(any(greaterThan(abs(q-.5),vec3(.499))))return 1.;
  vec2 g=sSlope(uSC,p0,N,q);float z=q.z-.0008,tol=(abs(g.x)+abs(g.y))*CELL*.5,c=0.;
  for(int i=0;i<4;i++){vec2 o=(vec2(i&1,i>>1)-.5)*.0084;c+=step(textureLod(tSCm,q.xy+o,0.).r,z+dot(g,o)-tol);}
  if(c<.5)return 1.;
  float a=6.283*fract(ign(gl_FragCoord.xy+7.)+uMisc.w*.618),s=0.;
  for(int i=0;i<C1;i++){vec2 o=vogel(i*CF/C1+CF/C1/2,float(CF),a)*.0042;s+=textureLod(tSC,vec3(q.xy+o,z+dot(g,o)),0.);}
  if(s<.01||s>float(C1)-.01)return s/float(C1);s=0.;
  for(int i=0;i<CF;i++){vec2 o=vogel(i,float(CF),a)*.0042;s+=textureLod(tSC,vec3(q.xy+o,z+dot(g,o)),0.);}
  return s/float(CF);}
/* hairs are thinner than any penumbra: one filtered tap */
float shadowKh(vec3 P,vec3 N){vec4 h=uSK*vec4(P+N*.010,1.);vec3 q=h.xyz*.5+.5;return any(greaterThan(abs(q-.5),vec3(.499)))?1.:textureLod(tSK,vec3(q.xy,q.z-.0006),0.);}
float shadowKs(vec3 P){vec4 h=uSK*vec4(P,1.);vec3 q=h.xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.498))))return 1.;float s=0.;for(int i=0;i<6;i++)s+=textureLod(tSK,vec3(q.xy+vogel(i,6.,1.)*.0011,q.z-.0006),0.);return s/6.;}
float shadowCh(vec3 P,vec3 N){vec4 h=uSC*vec4(P+N*.012,1.);if(h.w<.05)return 1.;vec3 q=h.xyz/h.w*.5+.5;return any(greaterThan(abs(q-.5),vec3(.499)))?1.:textureLod(tSC,vec3(q.xy,q.z-.0009),0.);}
/* widen a highlight where the normal turns faster than the pixel grid can follow */
float calmR(vec3 n,float r){vec3 a=dFdx(n),b=dFdy(n);return sqrt(sqrt(min(r*r*r*r+min(.7*(dot(a,a)+dot(b,b)),.30),1.)));}
float facing(vec3 n,vec3 v){float d=max(dot(n,v),0.);return max(d,min(fwidth(d)*1.6,.6));}
float ggx(float nh,float a){a*=a;float d=nh*nh*(a*a-1.)+1.;return a*a/(PI*d*d);}
float vis(float nl,float nv,float a){float k=a*.5;return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k));}
float spec(vec3 N,vec3 V,vec3 L,float r,float f0){vec3 H=normalize(V+L);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.02);
  float f=f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.);return ggx(max(dot(N,H),0.),r)*vis(nl,nv,r*r)*f*nl;}
/* eye white, shared by the globe and the conjunctiva that carries it into the corners */
vec3 scleraA(vec2 p){float r=length(p);vec3 a=mix(vec3(.650,.590,.505),vec3(.640,.625,.590),smoothstep(.95,.52,r));
  a=mix(a,vec3(.60,.47,.375),.50*smoothstep(.70,1.05,abs(p.x)));return mix(a,vec3(.52,.335,.275),.8*smoothstep(-.80,-1.03,p.x));}
float scleraO(vec3 w){float eU=edgeU(w.x*1.135)-w.y*1.135,eL=w.y*1.135-edgeL(w.x*1.135);
  return mix(mix(.22,.55,smoothstep(.80,1.02,abs(w.x))),1.,smoothstep(-.02,.30,eU))*mix(mix(.40,.7,smoothstep(.85,1.05,abs(w.x))),1.,smoothstep(-.02,.13,eL))*mix(.74,1.,smoothstep(1.10,.76,w.x))*mix(.62,1.,smoothstep(-1.12,-.80,w.x));}
/* room / street reflected in wet surfaces: stereographic around +z */
vec3 env(vec3 d,float lod){vec2 u=d.xy/(1.25+max(d.z,-.55))*.9;return textureLod(tEnv,.5+.5*u,lod).rgb;}
`;
// vertex shaders shared by both eyes
const VS_QUAD=`out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`;
// pass: 0 camera, 1 key shadow, 2 cursor shadow
const VS_PASS=`uniform int uPass;
uniform mat4 uMV;
vec4 fish(vec4 v){float l=length(v.xyz),z=-v.z/l;return z<-.55?vec4(9.,9.,9.,1.):vec4(v.xy/l/(1.+z)/1.8,l*.6-1.,1.);} // stereographic, wider than a half sphere
vec4 proj(vec3 p){vec4 w=vec4(p,1.);return uPass==0?uVP*w:uPass==1?uSK*w:uPass==2?uSC*w:fish(uMV*w);}
`;
const VS_SKIN=VS_PASS+`
layout(location=0) in vec3 g; // x in 0..1, b, strip
out vec3 P,N,Tg;out vec2 U;out vec2 I;flat out int S;
void main(){
  S=int(g.z);float x=mix(-HX,HX,g.x);vec2 u2,i2;
  float e=.0035,f=S==1?.004:.0025,gy=S!=1&&thick(x)<.004?max(g.y,MB+.03):g.y;vec3 X=vec3(0),Y=vec3(0);vec2 a,b;
  for(int i=0,n=uPass==0?5:1;i<n;i++){vec3 q=skinP(S,x+(i==1?e:i==2?-e:0.),i==0?g.y:i==3?min(gy+f,1.):i==4?max(gy-f,0.):gy,a,b);if(i==0){P=q;U=a;I=b;}else if(i==1)X=q;else if(i==2)X-=q;else if(i==3)Y=q;else Y-=q;}
  if(uPass==0){
    if(S==2)Y=-Y;vec3 n=cross(X,Y);float l=length(n);
    N=l>1e-11?n/l:vec3(0,0,1);if(N.z<-.6)N=-N;Tg=normalize(X);
  }else{N=vec3(0,0,1);Tg=vec3(1,0,0);}
  gl_Position=proj(P);
}`;
const VS_FLOOR=VS_PASS+`layout(location=0) in vec3 g;out vec3 P,N;out vec2 U;
float fl(vec2 p){
  float z=faceZ(p)-mix(.175,.118,smoothstep(-1.0,-1.25,p.x)),y=p.y+.115;
  float c=exp(-pow(length(vec2((p.x+1.255)/.135,y/.098)),3.2));
  z+=.105*c+.018*c*(vn(p*34.)-.5)+.007*c*vn(p*80.);
  float pl=p.x+1.045+.9*y*y-.05*y;
  z+=.036*exp(-pow(pl/.045,2.))-.012*exp(-pow((pl+.066)/.030,2.));
  z-=.030*smoothstep(-1.02,-1.2,p.x);
  z+=.006*(vn(p*18.)-.5);float zg=cap(p,1.,.86),k=.22,h=max(k-abs(z-zg),0.)/k;
  z=mix(max(z,zg)+h*h*h*k/6.,zg,smoothstep(1.0,.84,abs(p.x+.02)));z-=.03*smoothstep(.84,.76,length(p));
  return z;}
void main(){vec2 p=vec2(mix(-1.62,1.3,g.x),mix(-.6,.55,g.y));U=p;float e=.004;
  P=vec3(p,fl(p));N=normalize(vec3(fl(p-vec2(e,0))-fl(p+vec2(e,0)),fl(p-vec2(0,e))-fl(p+vec2(0,e)),2.*e));
  gl_Position=proj(P);}`;
const VS_GLOBE=VS_PASS+`layout(location=0) in vec3 g;out vec3 P,Pe;
void main(){ // front cap of globe with corneal dome, in eye space
  float a=g.x*2.*PI,f=g.y*1.75,r;vec3 q=vec3(cos(a)*sin(f),sin(a)*sin(f),cos(f));
  float k=dot(q,vec3(0,0,.445)),d=k*k-.198025+.4225;r=max(1.,q.z>.8?k+sqrt(max(d,0.)):1.);
  Pe=q*r;P=mat3(uEye)*Pe;gl_Position=proj(P);}`;
const VS_LASH=VS_PASS+`layout(location=0) in vec2 g; // along, side
layout(location=1) in vec4 a; // root x, side of lid, row, length
layout(location=2) in vec4 b; // lift at root, lift at tip, sideways lean at root, extra lean at tip
layout(location=3) in vec4 c; // radius, phase, tone, waviness
out vec3 P,T;out vec3 W,Nt;out vec2 U;flat out vec3 K;out vec3 G; // sides of a tube are numbered from 2 up, the two edges of a flat ribbon -1 and 1
void main(){
  vec3 R,N,B,X;lashRoot(a.x,a.y,a.z,R,N,B,X);
  float t=g.x*mix(1.,g.x,.45),L=a.w,lag=uGaze.w*(a.y>0.?1.:.25),sw=.02*sin(uCam.w*1.3+c.y*6.3)*uZm.w;
  // the shaft leaves the skin low, does most of its bending in the first two thirds, then runs out nearly straight
  float y0=clamp(b.z+c.w*sin(c.y),-1.4,1.4);vec3 C=R-(cos(y0)*(cos(b.x)*N+sin(b.x)*B)+sin(y0)*X)*.034,D=N,Q=B;const int n=9;
  for(int i=0;i<=n;i++){float q=i==n?t:t*(float(i)+.5)/float(n),k=1.-pow(1.-min(q,1.),1.75),ph=b.x+(b.y-b.x)*k+(lag*1.1+sw)*q,y=clamp(b.z+b.w*q*(.55+.45*q)+c.w*sin(q*4.2+c.y),-1.4,1.4);
    D=cos(y)*(cos(ph)*N+sin(ph)*B)+sin(y)*X;Q=cos(ph)*B-sin(ph)*N;if(i<n)C+=D*L*t/float(n);}
  float e=.034/L,r=c.x*(.80+.34*smoothstep(0.,.32,t))*sqrt(smoothstep(e-.004/L,e+.012/L,t)*.92+.08)*(uPass==0||uPass==3?1.:smoothstep(.05,.16,t))*pow(max(1.-t,0.),.60);
  G=vec3(t*L,r,0.);r+=uPass==0?max(.00016-r*.03,.45*uZm.x):0.;
  vec3 V=normalize(uPass==0?uCam.xyz-C:uPass==1?uKey.xyz:uPass==2?uCur.xyz-C:mat3(uEye)*vec3(0.,0.,1.1)-C);
  W=normalize(cross(D,V));P=C+W*r*g.y;T=D;Nt=V;
  if(g.y>1.5){float th=(g.y-2.)*6.2831853;Q=normalize(Q-D*dot(Q,D));vec3 Z=cross(D,Q);Nt=cos(th)*Q+sin(th)*Z;P=C+Nt*r;G.z=th;} // the seam runs along the hidden, hollow side
  U=vec2(t,g.y);K=vec3(c.z,c.y,a.y);
  gl_Position=proj(P);}`;
// downy hair that grows out of the skin itself
const VS_FUZZ=VS_PASS+`layout(location=0) in vec2 g;layout(location=1) in vec4 a; // x, b, strip, length
layout(location=2) in vec4 b; // angle, lift, phase, tone
out vec3 P,N,W;out vec2 U;flat out float K;
void main(){vec2 u,i;int s=int(a.z);float bb=a.y;if(s==0){float ye=edgeU(a.x),RC=.056,yc=max(creaseY(a.x),ye+RC+.002);bb=MB+(1.-MB)*(a.y-RC)/(yc-ye-RC);}
  vec3 R,X,Y;for(int j=0,m=s+4;j<min(m,3);j++){vec3 q=skinP(s,a.x+(j==1?.006:0.),clamp(bb,0.,1.)+(j==2?.004:0.),u,i);if(j==0)R=q;else if(j==1)X=q-R;else Y=q-R;}if(bb>1.||bb<MB)R.z-=5.;
  if(s==2)Y=-Y;vec3 n=normalize(cross(X,Y)+1e-9);if(n.z<0.)n=-n;vec3 T=normalize(X),B=cross(n,T);
  vec3 D=T*cos(b.x)+B*sin(b.x);float t=g.x;vec3 C=R+a.w*(D*t+n*(b.y*t-b.y*.75*t*t)+T*.25*sin(b.z)*t*t);
  vec3 V=normalize(uCam.xyz-C);W=cross(D+n*(b.y-b.y*1.5*t),V);{float l=length(W);W=l>1e-3?W/l:T;}P=C+W*g.y*.00080*sqrt(max(1.-t,0.))*smoothstep(-.02,.08,t);N=n;U=g;K=b.w;gl_Position=proj(P);}`;
// the lids and lashes as the cornea sees them
const VS_MSKIN=`uniform mat4 uMV;
vec4 fish(vec4 v){float l=length(v.xyz),z=-v.z/l;return z<-.55?vec4(9.,9.,9.,1.):vec4(v.xy/l/(1.+z)/1.8,l*.6-1.,1.);}
layout(location=0) in vec3 g;out vec3 P,N;flat out int S;void main(){S=int(g.z);float x=mix(-HX,HX,g.x);vec2 a,b;vec3 X,Y;for(int j=0,m=S+4;j<min(m,3);j++){vec3 q=skinP(S,x+(j==1?.006:0.),j==2?min(g.y+.006,1.):g.y,a,b);if(j==0)P=q;else if(j==1)X=q-P;else Y=q-P;}if(S==2)Y=-Y;N=normalize(cross(X,Y)+1e-9);P.z-=.55*smoothstep(-1.15,-2.,P.x)+.10*smoothstep(.55,.9,P.y);gl_Position=fish(uMV*vec4(P,1.));}`;
const FS_MSKIN=`in vec3 P,N;flat in int S;layout(location=0) out vec4 o;void main(){vec3 n=normalize(N);float k=sat(dot(n,uKey.xyz)*.8+.2);o=vec4((vec3(.52,.33,.26)*(uKeyC.rgb*uKey.w*k*.30+.05)+vec3(.02,.008,.005))*.55,1.);}`;
const FS_MLASH=`in vec3 P,T;in vec3 W;in vec2 U;flat in vec3 K;layout(location=0) out vec4 o;void main(){o=vec4(vec3(.018,.011,.008)*(1.+U.x),1.);}`;

// ---------- lens and film ----------
// blur is measured in pixels, so its limits grow with the drawing size
const BLUR=`#define RS max(1.,uRes.y/1440.)
#if HQ
#define DN 64
#define FN 14
#else
#define DN 23
#define FN 8
#endif
`;
// nearest blocker in each block of the map one step up
const FS_SMIN=`out vec4 o;uniform sampler2D tS;uniform vec2 uN;void main(){ivec2 n=textureSize(tS,0)/ivec2(uN),b=ivec2(gl_FragCoord.xy)*n;float d=1.;for(int y=0;y<n.y;y++)for(int x=0;x<n.x;x++)d=min(d,texelFetch(tS,b+ivec2(x,y),0).r);o=vec4(d);}`;
const FS_COC=BLUR+`in vec2 v;out vec4 o;uniform sampler2D tS;
float coc(float z){return clamp(z*uRes.z,-26.*RS,26.*RS);}
void main(){vec2 e=.5/vec2(textureSize(tS,0));vec4 a=texture(tS,v+e*vec2(-1,-1)),b=texture(tS,v+e*vec2(1,-1)),c=texture(tS,v+e*vec2(-1,1)),d=texture(tS,v+e);  vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b))));
  vec3 s=(a.rgb*w.x+b.rgb*w.y+c.rgb*w.z+d.rgb*w.w)/dot(w,vec4(1));
  float n=max(max(a.a,b.a),max(c.a,d.a));o=vec4(min(max(s,0.),vec3(400.)),coc(n)*.5);}`;
const FS_DOF=BLUR+`in vec2 v;out vec4 o;uniform sampler2D tC;
void main(){vec2 px=1./vec2(textureSize(tC,0));vec4 c=textureLod(tC,v,0.);float cc=abs(c.a);vec3 s=c.rgb;float w=1.,mx=cc;
  float R=13.*RS;for(int i=1;i<DN;i++){float f=float(i),r=sqrt(f/float(DN))*R,a=f*2.39996323;vec4 t=textureLod(tC,v+vec2(cos(a),sin(a))*r*px,0.);
    float k=abs(t.a);if(t.a<c.a+.5)k=min(k,cc*1.6);float q=smoothstep(r-1.2,r+1.2,k);s+=t.rgb*q;w+=q;mx=max(mx,k*step(.5,q)*step(c.a,t.a));}
  o=vec4(s/w,mx);}`;
// second, smaller disc closes the gaps between the first one's taps
const FS_FILL=BLUR+`in vec2 v;out vec4 o;uniform sampler2D tC;void main(){vec2 px=1./vec2(textureSize(tC,0));vec4 c=textureLod(tC,v,0.);float r=c.a*1.3/sqrt(float(DN));vec3 s=c.rgb;float w=1.;
  if(r>.35)for(int i=0;i<FN;i++){float a=float(i)*2.39996+.7,k=sqrt((float(i)+.7)/float(FN))*r;vec4 t=textureLod(tC,v+vec2(cos(a),sin(a))*k*px,0.);float q=smoothstep(.2,.7,t.a/max(c.a,.01));s+=t.rgb*q;w+=q;}
  o=vec4(s/w,c.a);}`;
const FS_DOWN=`in vec2 v;out vec4 o;uniform sampler2D tS;uniform float uFirst;
vec3 S(vec2 u){vec3 c=min(max(texture(tS,u).rgb,0.),vec3(240.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.04):c;}
void main(){vec2 e=1./vec2(textureSize(tS,0));
  vec3 a=S(v)*.125;a+=(S(v+e*vec2(-2,-2))+S(v+e*vec2(2,-2))+S(v+e*vec2(-2,2))+S(v+e*vec2(2,2)))*.03125;
  a+=(S(v+e*vec2(-2,0))+S(v+e*vec2(2,0))+S(v+e*vec2(0,-2))+S(v+e*vec2(0,2)))*.0625;
  a+=(S(v+e*vec2(-1,-1))+S(v+e*vec2(1,-1))+S(v+e*vec2(-1,1))+S(v+e*vec2(1,1)))*.125;o=vec4(a,1);}`;
const FS_UP=`in vec2 v;out vec4 o;uniform sampler2D tS,tB;uniform float uK;
void main(){vec2 e=1./vec2(textureSize(tS,0));vec3 a=texture(tS,v).rgb*4.;
  a+=(texture(tS,v+vec2(e.x,0)).rgb+texture(tS,v-vec2(e.x,0)).rgb+texture(tS,v+vec2(0,e.y)).rgb+texture(tS,v-vec2(0,e.y)).rgb)*2.;
  a+=texture(tS,v+e).rgb+texture(tS,v-e).rgb+texture(tS,v+vec2(e.x,-e.y)).rgb+texture(tS,v+vec2(-e.x,e.y)).rgb;
  o=vec4(mix(texture(tB,v).rgb,a/16.,uK),1);}`;
const FILM=BLUR+`in vec2 v;out vec4 o;uniform sampler2D tS,tD,tB;
uniform float uSh,uSS;
// drawn larger than the screen: every screen pixel is a weighted average of the drawn ones, bright glints held back so edges stay smooth
vec4 shrink(vec2 u){vec2 z=vec2(textureSize(tS,0)),p=u*z;ivec2 b=ivec2(floor(p)),m=ivec2(z)-1;vec4 s=vec4(0);float w=0.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 i=b+ivec2(x,y);vec2 d=(vec2(i)+.5-p)/uSS;vec4 t=texelFetch(tS,clamp(i,ivec2(0),m),0);t.rgb=max(t.rgb,0.);float k=exp(-dot(d,d)*3.4)*step(dot(d,d),1.3);s+=vec4(t.rgb/(1.+max(t.r,max(t.g,t.b))*.35),t.a)*k;w+=k;}
  s/=w;s.rgb/=max(1.-max(s.r,max(s.g,s.b))*.35,.02);return s;}
vec3 scene(vec2 u){vec4 s=uSS>1.1?shrink(u):texture(tS,u);if(uSh>.01){vec2 e=1./vec2(textureSize(tS,0));vec3 a=texture(tS,u+vec2(e.x,0.)).rgb,b=texture(tS,u-vec2(e.x,0.)).rgb,c=texture(tS,u+vec2(0.,e.y)).rgb,d=texture(tS,u-vec2(0.,e.y)).rgb,mn=min(min(a,b),min(c,d)),mx=max(max(a,b),max(c,d));s.rgb=clamp(s.rgb+(s.rgb-(a+b+c+d)*.25)*uSh,min(mn,s.rgb),max(mx,s.rgb));}vec4 d=texture(tD,u);float c=max(abs(clamp(s.a*uRes.z,-26.*RS,26.*RS))*.5,d.a);
  return mix(max(s.rgb,0.),d.rgb,smoothstep(.45,1.5,c));}
vec3 plain(vec2 u){vec4 s=texture(tS,u);vec4 d=texture(tD,u);float c=max(abs(clamp(s.a*uRes.z,-26.*RS,26.*RS))*.5,d.a);return mix(max(s.rgb,0.),d.rgb,smoothstep(.45,1.5,c));}
vec3 tone(vec3 x){ // filmic curve with a soft highlight desaturation
  float p=max(x.r,max(x.g,x.b));x=mix(x,vec3(dot(x,vec3(.25,.6,.15))),.55*smoothstep(1.5,14.,p));
  x*=.92;vec3 a=x*(2.51*x+.03),b=x*(2.43*x+.59)+.14;return sat(a/b);}
vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
float tri(vec2 p){float a=h21(p+fract(uMisc.w*.137)*91.),b=h21(p+47.+fract(uMisc.w*.137)*91.);return a+b-1.;}
`;
// light that entered the skin leaves it blurred, red furthest: six gaussians measured on real skin
const FS_SSSD=`in vec2 v;out vec4 o;uniform sampler2D tS;uniform float uL;vec4 S(vec2 u){return textureLod(tS,u,uL);}
void main(){vec2 e=1./vec2(textureSize(tS,int(uL)));vec4 a=S(v)*.125;a+=(S(v+e*vec2(-2,-2))+S(v+e*vec2(2,-2))+S(v+e*vec2(-2,2))+S(v+e*vec2(2,2)))*.03125;
  a+=(S(v+e*vec2(-2,0))+S(v+e*vec2(2,0))+S(v+e*vec2(0,-2))+S(v+e*vec2(0,2)))*.0625;a+=(S(v+e*vec2(-1,-1))+S(v+e*vec2(1,-1))+S(v+e*vec2(-1,1))+S(v+e*vec2(1,1)))*.125;o=max(a,0.);}`;
// the wide, soft part is worked out at half size: nothing in it is finer than a few pixels
const FS_SSSB=`in vec2 v;out vec4 o;uniform sampler2D tDc;
vec4 bic(float l){vec2 s=vec2(textureSize(tDc,int(l))),p=v*s-.5,f=fract(p);p-=f;vec2 a=(1.-f)*(1.-f)*(1.-f)/6.,d=f*f*f/6.,b=(4.-6.*f*f+3.*f*f*f)/6.,c=1.-a-b-d,g0=a+b,g1=c+d;vec2 h0=(p-.5+b/g0)/s,h1=(p+1.5+d/g1)/s;
  return (textureLod(tDc,vec2(h0.x,h0.y),l)*g0.x+textureLod(tDc,vec2(h1.x,h0.y),l)*g1.x)*g0.y+(textureLod(tDc,vec2(h0.x,h1.y),l)*g0.x+textureLod(tDc,vec2(h1.x,h1.y),l)*g1.x)*g1.y;}
float lv(float px){return clamp(log2(max(px*1.15,1.))-1.,0.,7.);}
vec3 G(float px){float l=lv(px),f=floor(l);vec4 a=mix(bic(f),bic(min(f+1.,7.)),l-f);return a.rgb/max(a.a,.02);}
vec3 L(float px){float l=lv(px);vec2 e=.35*exp2(l)/vec2(textureSize(tDc,0));vec4 a=textureLod(tDc,v+e,l)+textureLod(tDc,v-e,l)+textureLod(tDc,v+vec2(e.x,-e.y),l)+textureLod(tDc,v+vec2(-e.x,e.y),l);return a.rgb/max(a.a,.02);}
void main(){if(textureLod(tDc,v,3.).a<.002){o=vec4(0);return;}float u=uRes.y/(2.*uCamU.w*7.15)/12.;vec3 k=vec3(0.); // pixels per millimetre
#if HQ
    k+=L(.080*u)*vec3(.143,.215,.289)+L(.22*u)*vec3(.150,.316,.324)+L(.433*u)*vec3(.207,.198,.024)+G(.753*u)*vec3(.180,.027,.003)+G(1.41*u)*vec3(.170,.004,0.)+G(2.72*u)*vec3(.050,0.,0.);
#else
    k+=L(.080*u)*vec3(.143,.215,.289)+L(.22*u)*vec3(.150,.316,.324)+L(.433*u)*vec3(.207,.198,.024)+L(.753*u)*vec3(.180,.027,.003)+G(1.5*u)*vec3(.220,.004,0.);
#endif
  o=vec4(k,1.);}`;
const FS_SSS=`in vec2 v;out vec4 o;uniform sampler2D tS,tD0,tK;void main(){vec4 s=texture(tS,v),d=texture(tD0,v);vec3 c=dec(s.rgb);if(d.a>.003){vec3 r0=vec3(.10,.24,.36),r1=mix(r0,vec3(.66,.72,.78),uZm.z);c+=d.rgb*r1+textureLod(tK,v,0.).rgb*d.a*(1.-r1)/(1.-r0);}o=vec4(min(c,vec3(400.)),s.a);}`;

const FS_FILM=FILM.replace('x*=.92;vec3 a=x*(2.51*x+.03),b=x*(2.43*x+.59)+.14;return sat(a/b);','x*=.86;vec3 a=x*(2.40*x+.075),b=x*(2.36*x+.62)+.155;return sat(a/b);')+`void main(){vec2 q=v-.5;float asp=uRes.x/uRes.y;float r2=dot(q*vec2(asp,1.),q*vec2(asp,1.));
  vec2 ca=q*r2*.00055;vec3 c=scene(v);if(r2>.10){vec3 p0=plain(v);c.r=max(c.r+plain(v+ca).r-p0.r,0.);c.b=max(c.b+plain(v-ca).b-p0.b,0.);}
  c*=1.-.13*smoothstep(.15,1.35,r2);c*=1.08*uRes.w;c=tone(c);float l=dot(c,vec3(.3,.6,.1));c=mix(c,c*c*(3.-2.*c),.34);
  c=srgb(c);vec2 g=gl_FragCoord.xy;vec3 n=vec3(tri(g),tri(g+31.),tri(g+57.));c+=(n*.0045+tri(g*.5+9.)*.0035)*(1.25-l); // sensor noise, a little chroma
  o=vec4(c+tri(g+13.)/255.,1.);}`;

// ---------- iris and vessel bakes ----------
const IRIS_COMMON=`uniform vec4 uCr[30];uniform float uSeed;
// strands part round a crypt; each keeps to the side it started on. The deepest ones run on underneath and form its floor
float push(float th,float r,float b,float k){
  for(int i=0;i<30;i++){vec4 c=uCr[i];float d=th-c.x;d-=6.2831853*floor(d/6.2831853+.5);
    float e=exp(-pow(abs((r-c.y)/c.w),2.4));float w=c.z*e*k,s0=b-c.x;s0-=6.2831853*floor(s0/6.2831853+.5);
    th+=(s0<0.?-1.:1.)*w*exp(-pow(d/(1.9*c.z+1e-4),2.));}
  return th;}
`;
const VS_IRIS=IRIS_COMMON+`uniform vec4 uQ,uRr;uniform float uC2;uniform vec4 uA,uB;uniform vec2 uC; // A: count,r0,r1,width  B: h0,h1,wander,colour bias  C: jitter r, kind
out float s;out vec4 D;out float R;out float H;out float Wd;flat out float Id;
void main(){
  int id=gl_InstanceID;float f=float(id);vec3 q=h13(f+uSeed*17.+uA.y*900.),q2=h13(f*1.7+uSeed*5.+311.);
  float n=uC2,t=float(gl_VertexID/2)/n;float side=float(gl_VertexID&1)*2.-1.;
  float r0=uA.y+(q.x-.5)*uC.x,r1=uA.z+(q.y-.5)*uC.x,k0=0.,k1=1.;
  float ad=6.2831853*(f+q.z)/uA.x-uRr.z;ad=abs(ad-6.2831853*floor(ad/6.2831853+.5));if(ad>uRr.w){gl_Position=vec4(3.,3.,3.,1.);return;}
  if(uC.y<.5){k0=sat((uRr.x-r0)/(r1-r0));k1=sat((uRr.y-r0)/(r1-r0));if(k1<=k0){gl_Position=vec4(3.,3.,3.,1.);return;}t=mix(k0,k1,t);}
  vec2 p[3];
  float dt_=.012*max(k1-k0,.002);for(int k=0;k<3;k++){float tt=t+(float(k)-1.)*dt_;float r=mix(r0,r1,tt);
    float th=6.2831853*(f+q.z)/uA.x;
    if(uC.y>.5)th+=(tt-.5)*(.16+.2*q2.y);
    if(uC.y>.5)r=uA.y+(q.x-.5)*uC.x+.022*sin(th*21.+uSeed)+.016*sin(th*47.+2.)+.03*(vn(vec2(th*3.,uSeed))-.5);
    th+=uB.z*(sin(r*(6.+6.*q2.x)+q2.y*6.3)*.55+sin(r*(17.+11.*q2.z)+q.x*6.3)*.18+(vn(vec2(th*7.,r*3.+uSeed))-.5)*2.0+(q2.z-.5)*4.*(r-.3)*step(uB.y,.6)+(q2.z-.5)*1.2*r);
    float wv=(uC.y<.5?1.:0.)*smoothstep(.34,.72,r)*smoothstep(1.02,.90,r)*(.0021+.0032*q2.x)*sin(r*(70.+34.*vn(vec2(th*2.6,uSeed+8.)))+6.*vn(vec2(th*6.,r*2.+uSeed))+1.1*q.x+q2.y*.9)*(.45+1.1*vn(vec2(th*2.2,uSeed+4.)));
    th=push(th,r,6.2831853*(f+q.z)/uA.x,uB.x<.12?.25:uB.x<.18?.55:1.);th+=wv;
    float R=mix(.2,1.,r);p[k]=R*vec2(cos(th),sin(th));if(k==1)D.w=r;}
  vec2 tg=normalize(p[2]-p[0]+1e-9);
  float w=uA.w*(.55+.9*q2.x)*(.35+.65*sin(PI*sat(t*.97+.015)))*(1.+.35*sin(t*17.+q.x*9.))*smoothstep(0.,.055,t)*smoothstep(1.,.93,t);
  s=side*w;Wd=w;Id=f+uA.y*977.+uA.x;H=mix(uB.x,uB.y,q2.z)*(.82+.18*sin(t*6.+q.y*6.3));R=D.w;D.xyz=vec3(q.y,q2.y,uB.w);
  gl_Position=vec4((p[1]+vec2(-tg.y,tg.x)*w*side-uQ.xy)/uQ.zw,-H,1.);}`;
const FS_IRIS=`in float s;in float Wd;float S_(){return clamp(s/max(Wd,1e-9),-1.,1.);}float s_;
#define s s_
in vec4 D;in float R,H;flat in float Id;uniform vec4 uQ,uRes2;uniform float uUm;
/* inside a strand: collagen bundles about 5 um across, each a rope of finer fibrils, all winding slowly along it */
float rid(float x,float y){return 1.-abs(2.*vn(vec2(x,y))-1.);}
float rope(){float a=smoothstep(5.,2.,uUm);if(a<=0.)return .5;float y=s*Wd*5000.,l=R*4000.,g=y+2.6*sin(l/47.+Id)+1.3*sin(l/19.+Id*3.);
  float f=rid(g/5.4+Id*7.,l/130.+Id),b=smoothstep(1.4,.55,uUm),c=smoothstep(.35,.12,uUm);f=mix(.5,f,a);if(b>0.)f+=b*.34*(rid(g/1.35+Id*3.+.5*sin(l/23.),l/46.)-.5);if(c>0.)f+=c*.20*(rid(g/.31+Id,l/15.)-.5);return sat(f);}
layout(location=0) out vec4 c;uniform vec3 uFib,uDeep,uCol,uPig;uniform vec4 uMix;uniform float uSeed;uniform vec2 uKind; // height pass?, opacity
float gold(vec2 p,float r){float a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float n=fbm(q*2.6+r*1.7+uSeed)-.5,m=fbm(q*8.+r*5.+uSeed*2.)-.5;return smoothstep(uMix.x+uMix.y,uMix.x-uMix.y*.6,r+n*.62+m*.26);}
void main(){s_=S_();float g=exp(-s*s*2.6);
  float ro=rope(),rk=smoothstep(5.,2.,uUm);
  if(uKind.x>.5){c=vec4(H*(.45+.55*g)*smoothstep(1.,.6,abs(s))+(ro-.5)*.022*rk*smoothstep(1.,.7,abs(s))*(.3+.7*smoothstep(2.,.2,uUm)*.0+.7),0.,0.,1.);return;}
  vec2 p=uQ.xy+(gl_FragCoord.xy/uRes2.xy*2.-1.)*uQ.zw;float col=sat(gold(p,R)+.30*(D.x-.5));
  vec3 f=mix(uFib*vec3(1.04,1.,.93),uFib*vec3(.90,.96,1.02),D.x);f=mix(f,uCol*(.80+.4*D.y),col*(.72+.28*D.x));
  f=mix(uDeep,f,sat((H-.10)*1.35+D.z));f*=(.78+.40*D.y)*mix(1.,.58+.84*ro,rk);
  float al=uKind.y*g*(.55+.45*D.y);al=mix(al,min(al*1.35,1.),rk);c=vec4(sqrt(sat(f*uMix.w))*al,al);}`;
const FS_IRISBG=`in vec2 v;layout(location=0) out vec4 c;uniform vec3 uFib,uDeep,uCol;uniform vec4 uMix,uQ;uniform float uSeed;uniform vec2 uKind;
void main(){vec2 p=uQ.xy+(v*2.-1.)*uQ.zw;float r=(length(p)-.2)/.8,a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float n=fbm(q*5.+r*3.+uSeed)*.6+.4*fbm(vec2(a*16.,r*3.));
  if(uKind.x>.5){c=vec4(.05+.12*n,0.,0.,1.);return;}
  vec3 d=mix(uDeep*.45,uDeep*1.1,n);d=mix(d,uCol*.30,smoothstep(uMix.x+.2,uMix.x-.1,r+(fbm(q*2.6+uSeed)-.5)*.6)*.75);c=vec4(sqrt(sat(d*uMix.w)),1.);}`;
const FS_IRISN=`uniform float uSeed;
in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 c2;uniform sampler2D tH,tC;uniform vec3 uPig,uFib,uCol;uniform vec4 uMix,uQ;uniform vec4 uSpot[8];uniform float uUm;
float gold(vec2 p,float r){float a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float n=fbm(q*2.6+r*1.7+uSeed)-.5,m=fbm(q*8.+r*5.+uSeed*2.)-.5;return smoothstep(uMix.x+uMix.y,uMix.x-uMix.y*.6,r+n*.62+m*.26);}
vec2 at(vec2 u){return uQ.xy+(u*2.-1.)*uQ.zw;}
float R_(vec2 p){return (length(p)-.2)/.8;}
// position on the resting iris in micrometres, so cells come out round
vec2 rest(vec2 p){float r=max(R_(p),0.);return p/max(length(p),1e-4)*(.17+.335*pow(r,.904))*12000.;}
float H(vec2 u,float base){vec2 p=at(u);float r=R_(p),a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float h=base;
  // contraction furrows
  float f=0.;for(int i=0;i<5;i++){float fi=float(i);float rr=.47+.098*fi+.030*sin(a*(1.+mod(fi,3.))+fi*2.+uSeed)+.018*sin(a*5.+fi*4.);
    f+=exp(-pow((r-rr)/.024,2.))*smoothstep(.50,.82,vn(q*2.2+fi*7.+uSeed));}
  h-=.15*f;
  // pupillary ruff: the pigment epithelium turns forward in a row of small folds
  float b=abs(fract(a*70./6.2831853+.3*vn(vec2(a*20.,1.)))-.5)*2.;h+=.45*exp(-pow((r-.004)/.017,2.))*(1.-.55*b*b);
  return h*smoothstep(1.06,.93,r);}
/* branching pigment cells of the stroma and border layer: a slim body with a few long wavy arms. x: cover, y: height, z: body */
vec3 melano(vec2 m,float dens,float s0){vec2 g=m/s0,i=floor(g);vec3 k=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),h=h22(c+uSeed);if(h21(c+3.7)>dens)continue;
    vec2 d=(g-c-.15-.7*h)*s0;float l=length(d);if(l>s0*.95)continue;vec2 cp=(c+.15+.7*h)*s0;float a0=atan(cp.y,cp.x)+1.5*(h21(c+11.)-.5);mat2 M=rot(a0);vec2 e=M*d;e+=1.8*vec2(vn(m*.16)-.5,vn(m*.16+7.)-.5);
    // slim, lying along the fibres, arms mostly from the two ends
    float bd=length(e/vec2(12.+5.*h21(c+60.),3.6+2.4*h21(c+61.))),co=smoothstep(1.05,.50,bd),z=co;
    for(int j=0;j<6;j++){float fj=float(j),q=h21(c+fj*5.1+20.),en=mod(fj,2.),a=en*3.1416+(q-.5)*1.9,L=(18.+42.*h21(c+fj*3.3+40.))*step(.22,h21(c+fj*2.7+50.));vec2 u=rot(a)*(e-vec2(en<.5?7.:-7.,0.));if(u.x<-2.||u.x>L)continue;
      float w=2.5*pow(max(1.-u.x/L,0.),1.5)+.55,yy=u.y+(3.4*sin(u.x/9.+q*6.)+1.5*sin(u.x/3.7+q*19.))*smoothstep(0.,16.,u.x);
      float arm=(.80-.55*u.x/L)*smoothstep(w,w*.2,abs(yy))*smoothstep(-2.,1.,u.x);co=max(co,arm);z=max(z,arm*.4);}
    {float ed=smoothstep(.95,.72,l/s0);co*=ed;z*=ed;}if(co>k.x)k=vec3(co,z,smoothstep(1.,.7,bd));}return k;}
void main(){vec2 sz=vec2(textureSize(tH,0)),e=vec2(1./sz.x,0.),e2=vec2(0.,1./sz.y);float h0=textureLod(tH,v,0.).r,h=H(v,h0);vec2 p=at(v);float r=R_(p),a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));
  vec2 g=vec2(H(v+e,textureLod(tH,v+e,0.).r)-H(v-e,textureLod(tH,v-e,0.).r),H(v+e2,textureLod(tH,v+e2,0.).r)-H(v-e2,textureLod(tH,v-e2,0.).r))/(2.*uQ.zw*vec2(e.x,e2.y)*2.)*2.; // per unit of the map
  vec2 e3=e*3.,e4=e2*3.;vec2 g2=vec2(textureLod(tH,v+e3,1.).r-textureLod(tH,v-e3,1.).r,textureLod(tH,v+e4,1.).r-textureLod(tH,v-e4,1.).r)/(6.*uQ.zw*vec2(e.x,e2.y)*2.)*2.;
  float tx=uQ.z/sz.x,ao=0.;for(int i=0;i<2;i++){float o0=i==0?.0039:.0156,rad=min(o0,tx*(i==0?14.:60.));ao+=sat((textureLod(tH,v,log2(rad/tx)).r-h)*(i==0?1.5:1.2)*min(pow(o0/rad,.45),6.))*(i==0?.6:.4);}
  vec3 c=textureLod(tC,v,0.).rgb;c*=c;
  float ru=smoothstep(.034,.0,r);c=mix(c,vec3(.030,.014,.007),ru*.95);
  for(int i=0;i<8;i++){vec4 s=uSpot[i];float d=length((p-s.xy)*(1.+.5*vn(p*30.)))/max(s.z,1e-4);c=mix(c,uPig*(.6+.8*vn(p*60.)),s.w*smoothstep(1.,.45,d));}
  c*=(.72+.56*fbm(q*3.4+r*2.6+uSeed))*mix(.42,1.,smoothstep(.12,.50,h));
  c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.06,1.03,.94),.22*smoothstep(.35,.7,fbm(q*2.+r*4.+uSeed+9.))); // milky stroma
  // cells, once they are large enough to see
  float vis=smoothstep(4.5,1.6,uUm);vec2 dg=vec2(0);if(vis>0.){float sunk=.30+.70*smoothstep(-.012,.030,textureLod(tH,v,min(log2(.0022/tx),6.)).r-h0);vec2 m=rest(p);float go=gold(p,r),de=.16+.56*go,on=vis*smoothstep(.02,.06,r)*smoothstep(1.02,.94,r);
    vec3 M=melano(m,de,58.),M2=melano(m*1.13+700.,de*.8,43.);if(M2.x*.8>M.x)M=M2*.8;float gr=smoothstep(.45,.12,uUm),dots=gr>0.?mix(1.,.62+.76*smoothstep(.35,.75,vn(m*1.15)*.65+vn(m*2.4+9.)*.35),gr):1.;
    vec3 br=mix(uPig*2.,uCol*.62,.35+.5*go)*dots;c=mix(c,br,M.x*on*mix(.22,.56,go)*sunk);
    float dx=tx*24000.;vec3 Mx=melano(rest(at(v+e)),de,58.),My=melano(rest(at(v+e2)),de,58.);dg=vec2(Mx.y-M.y,My.y-M.y)*on*sunk*.009/(uQ.zw*vec2(e.x,e2.y));
    // clump cells: round, packed with pigment, near the sphincter
    vec2 k=m/210.,ki=floor(k),kh=h22(ki+uSeed*2.);float kr=(9.+17.*kh.x)/210.,kd=length(k-ki-.2-.6*kh)/kr;
    kd+=.45*(vn(m*.11+3.)-.5);float ck=smoothstep(1.,.62,kd)*step(h21(ki+77.),.42)*smoothstep(.42,.12,r)*on;c=mix(c,uPig*.55*(.6+.8*vn(m*.9)),ck*.9);
    // the ruff is a sheet of tightly packed black-brown cells
    if(ru>0.){vec2 w=m/13.,wi=floor(w),wf=w-wi;float A=9.,B=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 gg=vec2(x,y),d=gg+.15+.7*h22(wi+gg)-wf;float l=dot(d,d);if(l<A){B=A;A=l;}else if(l<B)B=l;}c*=mix(1.,.65+.75*smoothstep(0.,.25,sqrt(B)-sqrt(A)),ru*vis);}
  }
  float hm=textureLod(tH,vec2(.5),99.).r;
  o=vec4(mix(g*.18+g2*.82,g*.72+g2*.28,smoothstep(5.,1.2,uUm))*.0059+dg*.02,1.-sat(ao),uUm>0.&&uQ.z<.999?(h-hm)*.0832/uQ.z:h);
  c2=vec4(sqrt(sat(c)),1.);}`;
const VS_VEIN=`layout(location=0) in vec4 p;layout(location=1) in vec2 q;out float s;out float w;out float e;uniform float uS;
void main(){s=p.z;w=p.w;e=q.x;gl_Position=vec4(p.xy*uS,0.,1.);}`;
const FS_VEIN=`in float s,w,e;out vec4 o;uniform vec4 uM;void main(){float k=pow(max(1.-s*s,0.),1.3);o=uM*k*w;}`;
const VS_VEINW=`layout(location=0) in vec4 p;layout(location=1) in vec4 q;out vec4 a;flat out vec4 K;uniform vec4 uM;out float k;void main(){a=vec4(q.x,p.z,q.y,q.z);k=p.w;K=uM;gl_Position=vec4(p.xy,0.,1.);}`;
const FS_VEINW=`in vec4 a;in float k;flat in vec4 K;uniform float uKind;out vec4 o;void main(){float s=min(abs(a.y),1.);if(uKind>.5){o=a;return;}
  // blood fills a round tube, so it looks deepest along the middle; the wall is clear
  float d=sqrt(max(1.-s*s,0.));o=K*k*mix(pow(d,1.3),smoothstep(0.,.5,d)*(.55+.45*d),smoothstep(.0004,.0016,a.z));}`;
/* the surface of the white: collagen bundles below, living skin on top, goblet cells, and the ridges where it meets the cornea */
const FS_CONJ=`in vec2 v;out vec4 o;uniform vec4 uQ;uniform float uUm;
float rid(vec2 p){return 1.-abs(2.*vn(p)-1.);}
vec2 at(vec2 u){return (uQ.xy+(u*2.-1.)*uQ.zw-.5)*3.5;}
// interlaced bundles: every patch runs its own way, neighbours overlap
vec2 weave(vec2 q,float st){vec2 i=floor(q),f=q-i;float s=0.,w=0.,h=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=i+g,j=h22(c+4.);vec2 d=f-g-.5-.7*(j-.5);float a=h21(c+9.)*3.1416;vec2 u=rot(a)*d;float k=exp(-dot(u*vec2(.85,1.75),u*vec2(.85,1.75))*2.6)*(.25+h21(c+15.));k*=k;
    float l=rid(vec2(u.x*1.1+c.x*3.7,(u.y+.07*sin(u.x*5.+j.x*6.))*st+c.y*5.1));s+=k*l;h+=k*(.6*l+.8*h21(c+15.));w+=k;}return vec2(s,h)/max(w,1e-4);}
vec4 epi(vec2 q){vec2 i=floor(q),f=q-i;float A=9.,B=9.;vec2 d0=vec2(0);float t=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),d=g+.10+.80*h22(i+g+2.)-f;float l=dot(d,d);if(l<A){B=A;A=l;d0=d;t=h21(i+g+8.);}else if(l<B)B=l;}return vec4(sqrt(B)-sqrt(A),t,sqrt(A),d0.x);}
vec2 gob(vec2 m,out float in_){vec2 q=m/86.,i=floor(q);float h=0.,b=0.;in_=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),j=h22(c+31.);if(h21(c+6.)>.80)continue;float r=length((q-c-.1-.8*j)*86.)/(9.+4.5*j.x);float dm=smoothstep(1.04,.62,r);h=max(h,dm*(1.-.55*r*r)*2.2-1.5*smoothstep(.42,.22,r)*step(.5,j.y));b=max(b,dm*(.7+.3*r)-.55*smoothstep(.40,.24,r)*step(.5,j.y));in_=max(in_,dm);}return vec2(h,b);}
// height in micrometres, brightness, ridge or pigment
vec3 surf(vec2 u){vec2 p=at(u),m=p*12000.;float r=sin(length(p)),um=uUm,h=0.,b=.5,w=0.,a=atan(p.y,p.x);
  float s0=smoothstep(42.,16.,um),s1=smoothstep(12.,4.5,um),s2=smoothstep(5.5,2.,um),s3=smoothstep(.40,.14,um);
  b+=s0*.13*(fbm(p*26.)-.5)+.40*s0*(weave(p*95.,3.6).x-.5)*mix(1.,.75,s2);
  if(s1>0.)b+=s1*.34*(weave(p*330.+3.,5.).x-.5);if(um<2.5)b+=smoothstep(2.5,.9,um)*.22*(weave(p*1250.+3.,6.).x-.5);
  if(s2>0.){vec4 c=epi(m/20.5);float fl=.45+.9*c.y;h+=s2*smoothstep(0.,.42,c.x)*(.62+.55*(c.y-.5)+.40*exp(-c.z*c.z*22.));
    b+=s2*(.060*(c.y-.5)-.050*smoothstep(.10,.0,c.x)+.050*smoothstep(.34,.20,c.z)-.055*smoothstep(.20,.12,c.z)*c.y);
    if(s3>0.){vec2 z=m*1.35+1.6*vec2(vn(m*.55),vn(m*.55+9.));float l=rid(z)*.6+.4*rid(z*2.1+3.);h+=s3*.115*l*smoothstep(.02,.12,c.x);b+=s3*.040*(l-.5);}
    float gi;vec2 g=gob(m,gi);h+=s2*g.x;b+=s2*(.26*g.y*gi-.05*smoothstep(.0,.6,gi)*(1.-gi));}
  // limbus: ridges about 30 um wide run outward, deepest above and below
  float pz=smoothstep(.492,.505,r)*smoothstep(.560,.535,r)*smoothstep(.35,.75,abs(sin(a)))*s0;if(pz>0.){float t=a*62.+.5*vn(vec2(a*30.,r*40.))+.9*vn(vec2(a*9.,r*13.)),i=floor(t),f=abs(t-i-.5-.25*(h11(i)-.5));float k=smoothstep(.22,.10,f*(1.+.5*h11(i+3.)))*step(.18,h11(i+9.));w+=pz*k*.85;h+=pz*k*5.;}
  if(um<22.){vec2 q=m/170.,i=floor(q),j=h22(i+40.);float on=step(h21(i+50.),.34*smoothstep(.62,.50,r));float d=length(q-i-.2-.6*j)*(1.+.6*vn(m/9.));w-=on*smoothstep(.075,.03,d)*.8;}
  return vec3(h,b,w);}
void main(){vec2 e=vec2(1./float(textureSize(tNil,0).x),0.);e=vec2(1./uTexN.x,1./uTexN.y);vec3 c=surf(v),x=surf(v+vec2(e.x,0.)),y=surf(v+vec2(0.,e.y));
  float d=2.*e.x*uQ.z*3.5*12000.;o=vec4((x.x-c.x)/d,(y.x-c.x)/d,sat(c.y),clamp(c.z,-1.,1.));}`.replace("vec2 e=vec2(1./float(textureSize(tNil,0).x),0.);e=","vec2 e=").replace('uniform float uUm;','uniform float uUm;uniform vec2 uTexN;');

// ---------- skin, built up in layers of real height (unit = 12 mm) ----------
// tension field: lines run round the eye like ripples and splay over the cheek
const FIELD=`// offset from the closed slit between the lids: no centre point, so no whorl
vec2 slit(vec2 p){float x=p.x+.2,o=sqrt(max(abs(x)-.95,0.)*max(abs(x)-.95,0.)+.0004)-.02;float u=lidu(p.x);return vec2(sign(x)*o+.10*x,(p.y-(cantY(p.x)-fLo(u)*.44))*1.25);}
float tens(vec2 p){vec2 q=slit(p);float a=atan(q.x,abs(q.y)+.02)*(q.y>0.?-1.:1.);return a+.38*(fbm(p*1.3+3.)-.5)*2.+.22*(fbm(p*4.1)-.5);}
float lidNear(vec2 p){float u=lidu(p.x),yu=cantY(p.x)-fLo(u)*.37,yl=cantY(p.x)-fLo(u)*.52;return (p.y>yu?smoothstep(.80,.34,p.y-yu):smoothstep(.62,.12,yl-p.y))*smoothstep(-1.92,-1.45,p.x)*smoothstep(1.80,1.22,p.x);}
// where on the wet edge of the lid: distance from its line, 0 at the globe .. 1 at the lash line
vec3 margin(vec2 p){float u=lidu(p.x),yu=cantY(p.x)-fLo(u)*.37,yl=cantY(p.x)-fLo(u)*.52,mid=(yu+yl)*.5,th=thick(p.x),RC=.0015+.0545*smoothstep(0.,.05,th),e=p.y>mid?p.y-yu:yl-p.y;
  float m=(e+th)/(RC+th),has=smoothstep(.01,.08,th);return vec3(e,m,has);}
float smooth3(sampler2D t,vec2 u){vec2 s=vec2(textureSize(t,0)),p=u*s-.5,f=fract(p);p-=f;vec2 a=(1.-f)*(1.-f)*(1.-f)/6.,d=f*f*f/6.,b=(4.-6.*f*f+3.*f*f*f)/6.,c=1.-a-b-d,g0=a+b,g1=c+d,h0=(p-.5+b/g0)/s,h1=(p+1.5+d/g1)/s;
  return (textureLod(t,vec2(h0.x,h0.y),0.).r*g0.x+textureLod(t,vec2(h1.x,h0.y),0.).r*g1.x)*g0.y+(textureLod(t,vec2(h0.x,h1.y),0.).r*g0.x+textureLod(t,vec2(h1.x,h1.y),0.).r*g1.x)*g1.y;}
`;
// furrows: thousands of short crossing strokes that follow the field
const VS_FUR=FIELD+`uniform vec4 uF,uW1; // count, turn from field, jitter, seed | half width, depth, length, lid only/not
out float s;out float t;out float D;
void main(){float id=float(gl_InstanceID);vec3 h=h13(id*1.37+uF.w*71.),g=h13(id*2.11+uF.w*37.+500.);vec2 p=(h.xy-.5)*DU;float L=lidNear(p);
  float keep=uW1.w>.5?L:uW1.w<-.5?1.-L:1.;keep*=.45+1.1*vn(p*2.6+uF.w*5.);
  t=float(gl_VertexID/2)/20.;s=float(gl_VertexID&1)*2.-1.;float len=uW1.z*(.35+1.3*g.x*g.x)*mix(1.,.72,L);int n=gl_VertexID/2;bool cr=uW1.w>1.5;
  #define CY(x) (creaseY(x)-gapU(x))
  if(cr){p.x=mix(-1.35,1.25,h.x);p.y=CY(p.x)+(h.y-.5)*(h.y-.5)*sign(h.y-.5)*.46+.012*sign(h.y-.5);keep=1.1;}float ds=len/20.,off=uF.y+(g.y-.5)*uF.z,a=0.;
  for(int i=0;i<n;i++){a=(cr?atan(CY(p.x+.02)-CY(p.x-.02),.04):tens(p))+off+1.1*(vn(p*17.+h.z*9.)-.5);p+=vec2(cos(a),sin(a))*ds;}a=(cr?atan(CY(p.x+.02)-CY(p.x-.02),.04):tens(p))+off+1.1*(vn(p*17.+h.z*9.)-.5);
  float w=uW1.x*(.55+.9*g.z)*(.6+.8*vn(vec2(t*6.+h.z*30.,id)));D=uW1.y*(.35+1.1*h.z)*smoothstep(0.,.40,t)*smoothstep(1.,.58,t)*mix(1.,cr?1.:.62,L);
  if(cr)D*=smoothstep(1.24,.92,p.x)*smoothstep(-1.48,-1.2,p.x);
  if(h11(id+uF.w)>keep)D=0.;
  gl_Position=D<=0.?vec4(2.,2.,2.,1.):vec4((p+vec2(-sin(a),cos(a))*w*s)/(DU*.5),0.,1.);}`;
const FS_FUR=`in float s,t,D;out vec4 o;void main(){float k=max(1.-abs(s),0.);o=vec4(D*(k*k*(3.-2.*k)*.6+k*.4)*100.,0.,0.,1.);}`;
// pits, follicles and small blemishes stamped one by one
const VS_PIT=`layout(location=0) in vec4 a;layout(location=1) in vec4 b;out vec2 q;flat out vec4 K;uniform vec4 uQ;void main(){vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)*2.-1.;q=c*2.2;K=b;gl_Position=vec4((a.xy-uQ.xy+c*2.2*a.z)/uQ.zw,0.,1.);}`;
const FS_PIT=`in vec2 q;flat in vec4 K;layout(location=0) out vec4 o; // K: depth, rim, kind, seed
void main(){vec2 p=q*mat2(1.,.25*sin(K.w*9.),0.,1.+.35*sin(K.w*5.));float a=atan(p.y,p.x),r=length(p)*(1.+.16*sin(a*2.+K.w*7.)+.10*sin(a*3.+K.w*3.)+.12*(vn(p*3.+K.w*9.)-.5));
  float pit=exp(-pow(r/.78,3.2)),rim=exp(-pow((r-1.18)/.38,2.)),dome=exp(-r*r*.55);
  o=K.z<.5?vec4((-K.x*pit+K.y*rim)*100.,pit*.9,0.,0.):vec4((K.y*1.7*dome*(1.-.8*smoothstep(.62,.20,r))-K.x*exp(-pow(r/.40,2.)))*100.,exp(-pow(r/.36,2.)),dome*.55,exp(-pow(r/.46,2.)));o*=smoothstep(2.15,1.2,length(q));}`;
/* the surface itself, at whatever magnification is asked for. Heights are in hundredths of a unit (120 um).
   glyphic net: furrows join neighbouring points of an uneven triangular lattice, so plateaus come out as
   triangles and lozenges, as they do on real skin; finer nets fill the plateaus */
const FS_SKINH=FIELD+`in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 x2;uniform sampler2D tF,tC,tP;uniform vec4 uQ,uCl;uniform float uTx;
const float CF=370.,UM=1./120.; // corneocytes per unit, one micrometre of height
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*sat(dot(q,d)/dot(d,d)));}
vec2 lp(vec2 c,float s){vec2 h=h22(c+s)-.5;return vec2(c.x+c.y*.5,c.y*.8660254)+h*.66;}
// x: how deep in a furrow, y: how close to one (both 0..1, no kinks where lines meet)
vec2 net(vec2 z,float s,float w,float miss){vec2 i=floor(vec2(z.x-z.y*.57735,z.y*1.1547));float f=1.,D=1.;
  for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 c=i+vec2(x,y),A=lp(c,s);for(int k=0;k<3;k++){vec2 h=h22(c*1.7+s*3.+float(k)*17.31);if(h.x<miss)continue;
    vec2 B=lp(c+(k==0?vec2(1,0):k==1?vec2(0,1):vec2(-1,1)),s);float d=seg(z,A,B);if(d>.55)continue;float k_=.35+.65*(h.x-miss)/(1.-miss),a=max(1.-pow(d/(w*(.85+1.35*h.y)),2.),0.),b=max(1.-d*d/.30,0.);f*=1.-k_*a*a*a;D*=1.-.8*k_*b*b*b;}}
  return vec2(1.-f,1.-D);}
vec2 along(vec2 p){vec2 q=slit(p);float r=length(q),sd=smoothstep(.05,.5,abs(q.x));vec2 z=vec2(mix(p.x,p.y*sign(q.x),sd),r);return z+.022*vec2(vn(p*9.)-.5,vn(p*9.+31.)-.5)+.0085*vec2(vn(p*31.+3.)-.5,vn(p*31.+57.)-.5)+.0034*vec2(vn(p*83.+3.)-.5,vn(p*83.+57.)-.5)+.0013*vec2(vn(p*247.+3.)-.5,vn(p*247.+57.)-.5)+.00045*vec2(vn(p*760.+3.)-.5,vn(p*760.+57.)-.5)+.00014*vec2(vn(p*2300.+3.)-.5,vn(p*2300.+57.)-.5);}
// horny cells: flat, five or six sided, stacked like shingles; a few edges curl up. returns height (um), distance to the edge, tone, curl
vec4 corneo(vec2 q){vec2 i=floor(q),f=q-i;float p1=-1.,p2=-1.,h1=0.,h2=0.,e1=0.,t1=0.,l1=0.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 g=vec2(x,y),id=uCl.xy+i+g,h=h22(id+.5),d=f-g-.5-.50*(h-.5);float l=length(d);if(l>1.15)continue;
    float a=atan(d.y,d.x),k=h21(id+91.),n6=5.+floor(k*2.99),hx=.90/cos(mod(a+h.x*6.3,6.28318/n6)-3.14159/n6),r=(.70+.20*k)*mix(1.,hx,.75)*(1.+.045*sin(a*3.+h.y*6.3)+.020*sin(a*11.+k*20.)+.012*sin(a*23.+k*50.)),e=r-l;if(e<=0.)continue;
    float pr=h21(id+7.),li=pow(h21(id+53.),6.);vec2 tl=h22(id+23.)-.5;
    float z=pr*1.0+dot(d,tl)*1.9+(.24+.4*h.y)*exp(-e*13.)+li*4.2*smoothstep(.30,.0,e)*sat(.25+dot(d/l,normalize(tl+1e-4)));
    if(pr>p1){p2=p1;h2=h1;p1=pr;h1=z;e1=e;t1=k;l1=li;}else if(pr>p2){p2=pr;h2=z;}}
  return vec4(mix(h2,h1,smoothstep(0.,max(.014,uTx*CF*2.8),e1)),e1,t1,l1*smoothstep(.30,.02,e1));}
vec2 poly(vec2 p,float s){vec2 i=floor(p),f=p-i;float A=9.,B=9.,t=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),d=g+.12+.76*h22(i+g+s)-f;float l=dot(d,d);if(l<A){B=A;A=l;t=h21(i+g+s+9.);}else if(l<B)B=l;}return vec2(sqrt(B)-sqrt(A),t);}
float rid(vec2 p){return 1.-abs(2.*vn(p)-1.);}
void main(){vec2 d=(v*2.-1.)*uQ.zw,p=uQ.xy+d,u=.5+p/DU;float L=lidNear(p),um=uTx*12000.;vec3 mg=margin(p);float mar=mg.z*smoothstep(.90,.62,mg.y),dry=1.-mar;
  float f=smooth3(tF,u),c=smooth3(tC,u),h=0.;vec2 z=along(p);
  float s1=mix(27.,37.,L),s2=mix(84.,104.,L);vec2 n1=net(z*s1,3.,mix(.145,.115,L),.20),n2=net(z*s2+7.,11.,.17,.16);
  float am=.45+1.1*vn(p*2.7+8.),cut=max(max(n1.x*mix(.25,.175,L)*am,n2.x*mix(.105,.088,L)*(.6+.8*vn(p*13.))),f*mix(.70,.80,L));
  h=-cut-mix(.085,.055,L)*n1.y-mix(.032,.026,L)*n2.y; // plateaus are gently domed
  h=h*dry-c;h+=(.085*(fbm(p*vec2(38.,52.))-.5)+.040*(vn(p*150.)-.5))*dry+.42*(fbm(p*8.)-.5);
  float vis=smoothstep(7.,2.6,um);vec4 k=vec4(0);float ba=0.;
  if(um<16.&&dry>.01){vec2 n3=net(z*s2*2.7+3.,29.,.17,.25);h-=(n3.x*.020+n3.y*.006)*dry*smoothstep(16.,6.,um);}
  if(vis>0.&&dry>.01){vec2 q=uCl.zw+d*CF+.42*vec2(vn(p*110.)-.5,vn(p*110.+9.)-.5);k=corneo(q);float w=k.x;
    float f1=smoothstep(.9,.25,um),f2=smoothstep(.22,.07,um);
    if(f1>0.){vec2 r=rot(k.z*40.)*q+.085*vec2(vn(q*5.3)-.5,vn(q*5.3+9.)-.5);w+=f1*(.36*rid(r*vec2(7.,3.2)+k.z*30.)*rid(r*2.1+5.)+.17*rid(r*vec2(23.,15.)));}
    if(f2>0.){w+=f2*(.090*rid(q*62.)*vn(q*17.)+.040*vn(q*171.));
      // a few cocci live in the furrows, just under a micrometre each
      float col=smoothstep(.80,.90,vn(p*300.+5.)*.8+.2*vn(p*2600.))*smoothstep(.02,.08,cut);if(col>0.){vec2 b=(uCl.zw+d*CF)*36.,bi=floor(b);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=bi+vec2(x,y),j=h22(g+3.);if(h21(g+8.)>col*.72)continue;float r2=dot(b-g-.2-.6*j,b-g-.2-.6*j)*4.2;if(r2<1.){float hb=sqrt(1.-r2)*.42;ba=max(ba,hb*2.4);w+=hb;}}}}
    h+=w*UM*vis*dry;}
  // the wet edge: smooth living cells, and the mouths of the oil glands
  if(mar>.01){vec2 q=p*vec2(60.,75.);h+=mar*(.22*(vn(q)-.5)+.05*(vn(p*vec2(230.,260.))-.5)+1.1*(vn(p*vec2(7.,5.))-.5)*.25+.05*(vn(p*vec2(34.,210.))-.5));
    float gx=p.x*17.+.7*vn(vec2(p.x*6.,1.)),id=floor(gx);vec2 g=vec2((fract(gx)-.5)/17.,(mg.y-.45-.10*(h11(id+3.)-.5))*.150);float r=length(g*vec2(1.,1.+.3*h11(id)))/(.0040+.0016*h11(id+7.));
    float on=step(.08,h11(id+20.)),oil=h11(id+31.);h+=on*mar*(.085*exp(-pow((r-1.25)/.42,2.))-.26*exp(-pow(r/.86,4.))+oil*.30*exp(-r*r*1.4));x2.a=on*mar*exp(-pow(r/1.05,4.));
    float e=smoothstep(4.,1.3,um);if(e>0.){vec2 c2=poly(p*860.,3.);h+=mar*e*UM*smoothstep(0.,.30,c2.x)*(.55+.5*c2.y);k.z=mix(k.z,c2.y,mar);k.y=mix(k.y,c2.x,mar);float g2=smoothstep(.16,.05,um);if(g2>0.)h+=mar*g2*UM*.20*rid(p*21000.+4.*vn(p*5000.));}}
  else x2.a=0.;
  h+=smooth3(tP,v);o=vec4(h,0,0,1);x2=vec4(k.z,k.w,sat(cut*2.2),x2.a);if(ba>0.)x2.g=-1.;x2.rgb=x2.rgb*.5+.5;}`;
const FS_SKINN=FIELD+`in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 c;uniform sampler2D tH,tX,tV,tP;uniform vec4 uQ;uniform float uTx;
float vb(vec2 u,int ch){vec4 a=vec4(0);vec2 e=.7/vec2(textureSize(tV,0));for(int i=0;i<4;i++)a+=textureLod(tV,u+(vec2(i&1,i>>1)*2.-1.)*e,0.);return a[ch]*.25;}
void main(){vec2 sz=vec2(textureSize(tH,0)),e=vec2(1./sz.x,0.),e2=vec2(0.,1./sz.y);float h=textureLod(tH,v,0.).r,k=.01/(2.*uTx),um=uTx*12000.;
  vec2 g=vec2(textureLod(tH,v+e,0.).r-textureLod(tH,v-e,0.).r,textureLod(tH,v+e2,0.).r-textureLod(tH,v-e2,0.).r)*k;
  // how sunken a point is, against its surroundings at three radii
  float cav=.62;for(int i=0;i<3;i++){float r=i==0?.012:i==1?.034:min(.012,uTx*26.);float l=log2(r/uTx);if(l>7.5)continue;cav+=(h-textureLod(tH,v,l).r)*(i==0?.0105:i==1?.0090:.0075)/r*smoothstep(7.5,5.5,l);}
  vec4 X=textureLod(tX,v,0.);X.rgb=X.rgb*2.-1.;float ba=X.g<-.3?1.:0.;X.g=max(X.g,0.);
  o=vec4(g,sat(cav)+min(X.g*1.6,.98),(h-textureLod(tH,vec2(.5),99.).r)*.01/uQ.z);
  vec2 p=uQ.xy+(v*2.-1.)*uQ.zw,uv=.5+p/DU;vec3 mg=margin(p);float x=p.x,yu=mg.x,mid=cantY(x)-fLo(lidu(x))*.445,up=step(mid,p.y),dd=abs(yu),L=lidNear(p);if(yu<0.)dd=0.;vec4 pt=textureLod(tP,v,0.);
  // melanin: broad drifts, a few soft lentigines. blood: blotches, margins, inner corner, hollow
  float mel=.150+.085*(fbm(p*1.7+5.)-.5)+.060*(fbm(p*6.+1.)-.5)+.050*(fbm(p*24.)-.5)+.020*L;
  for(int i=0;i<4;i++){float s=2.6+float(i)*2.3;vec2 q=p*s+float(i)*13.7+.25*vec2(vn(p*9.),vn(p*9.+5.)),ic=floor(q),r=h22(ic);float on=step(.74,h21(ic+5.)),z=.05+.13*h21(ic+8.);mel+=on*(.05+.14*h21(ic+2.))*smoothstep(z,z*.25,length(q-ic-.2-.6*r)+.05*(vn(p*60.)-.5));}
  float bl=.205+.26*(fbm(p*2.4+9.)-.45)+.19*(fbm(p*9.+2.)-.5)+.13*(fbm(p*34.)-.5)+.12*L;
  bl+=.24*exp(-dd/.050)*smoothstep(1.42,1.05,abs(x+.2))+.32*exp(-pow(length((p-vec2(-1.50,-.13))*vec2(1.,1.3))/.30,2.));
  bl+=.09*(1.-up)*smoothstep(.10,.34,dd)*smoothstep(.95,.40,dd)*smoothstep(.9,-.7,x);
  for(int i=0;i<2;i++){vec2 q=p*(1.9+float(i)*1.7)+21.+float(i)*7.,ic=floor(q);float on=step(.80,h21(ic));bl+=on*.20*exp(-pow(length(q-ic-.25-.5*h22(ic))/.085,2.));}
  // looped capillaries in the papillae show as a faint red stipple
  float dz=smoothstep(14.,5.,um)*smoothstep(.7,1.4,um)*(1.-mg.z*smoothstep(.95,.7,mg.y));if(dz>0.){vec2 q=p*112.,ic=floor(q);float w=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g2=ic+vec2(i,j),r=h22(g2+2.);w+=(.3+.7*r.x)*exp(-dot(q-g2-.15-.7*r,q-g2-.15-.7*r)*26.);}bl+=dz*.13*w;}
  bl+=pt.b*.50;mel+=pt.g*.10+pt.a*.80;
  vec2 vv=vec2(vb(uv,0),vb(uv,1));bl+=vv.x*.34*(.25+.55*L);float vein=vv.y*.62*(.40+.60*L)+.10*(1.-up)*smoothstep(.10,.34,dd)*smoothstep(.95,.40,dd)*smoothstep(.9,-.7,x);
  float oil=sat(.34+.95*(fbm(p*3.3+17.)-.42)+.25*(1.-L)*smoothstep(-.9,-1.8,x)+pt.g*.35+.22*(fbm(p*70.)-.5));
  mel+=(X.r-.5)*mix(.035,.13,smoothstep(3.,.6,um))*smoothstep(7.,2.6,um);oil=mix(oil,oil*(.45+.8*X.r),smoothstep(7.,2.6,um)*.7);
  if(ba>0.){mel=.22;bl=.02;oil=.8;}mel=mix(mel,.42,X.a*.55);bl*=1.-.6*X.a; // gland mouths hold straw-coloured oil
  c=vec4(sat(mel),sat(bl*.8),sat(vein),oil);}`;
/* what a lit skin pixel reads: the coarse whole-face map, then up to two sharp maps laid over it */
const SKINMAP=`uniform sampler2D tN,tA;uniform sampler2DArray tWN,tWA;
float wF(float a){return max(abs(a)-1.,0.);}float wL(float a){return a<0.?1.:0.;}
void maps(vec2 U,vec2 dx,vec2 dy,out vec4 n,out vec4 m,out vec4 rf){vec2 q0=(U-uW[0].xy)*uW[0].zw,q1=(U-uW[1].xy)*uW[1].zw;float f0=uWa.x*wIn(q0),f1=wF(uWb.x)*wIn(q1),l1=wL(uWb.x);
  n=vec4(0);m=vec4(0);rf=vec4(0.,0.,0.,-1.);
  if(f0<1.&&f1<1.){n=textureGrad(tN,.5+U/DU,dx,dy);m=textureGrad(tA,.5+U/DU,dx,dy);n.w=0.;}
  if(f0>0.&&f1<1.){n=mix(n,textureLod(tWN,vec3((.5+.5*q0)*uWc.x,1.-l1),0.),f0);m=mix(m,textureLod(tWA,vec3((.5+.5*q0)*uWc.x,1.-l1),0.),f0);rf=vec4(q0,1./uW[0].z,1.-l1);}
  if(f1>0.){n=mix(n,textureLod(tWN,vec3((.5+.5*q1)*uWd.x,l1),0.),f1);m=mix(m,textureLod(tWA,vec3((.5+.5*q1)*uWd.x,l1),0.),f1);if(f1>.5||f0<=0.)rf=vec4(q1,1./uW[1].z,l1);}}
// small-scale shadows: walk toward the light over the relief itself
float relief(vec4 rf,vec2 asp,vec2 l,float D){if(rf.w<0.)return 1.;float fl=abs(rf.w-wL(uWb.x))<.5?uWd.x:uWc.x,h0=textureLod(tWN,vec3((.5+.5*rf.xy)*fl,rf.w),0.).w*rf.z,s=0.;
  for(int i=0;i<9;i++){float t=D*(float(i)+.6)/9.;vec2 q=rf.xy+l*t*asp;if(max(abs(q.x),abs(q.y))>.99)break;s=max(s,(textureLod(tWN,vec3((.5+.5*q)*fl,rf.w),0.).w*rf.z-h0-t)/(D*.07+t*.30));}return 1.-sat(s);}
`;
const FS_SKIN=SKINMAP+`in vec3 P,N,Tg;in vec2 U;in vec2 I;flat in int S;layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
void main(){
  vec4 n,m,rf;vec2 dx=dFdx(U)/DU,dy=dFdy(U)/DU;maps(U,dx,dy,n,m,rf);
  // a closing lid shows skin that was tucked away: near the fold, carry on with the map of the skin above it, so no seam appears
  if(S==0){float x=P.x,dU=cantY(x)+fUp(lidu(x))*.425-edgeU(x),w=smoothstep(.34,.03,creaseY(x)-P.y)*smoothstep(.002,.02,abs(dU));if(w>0.){vec4 n2,m2,r2;maps(U-vec2(0.,dU),dx,dy,n2,m2,r2);n=mix(n,n2,w);m=mix(m,m2,w);if(w>.5)rf=r2;}}
float curl=sat(n.z-1.);n.z=min(n.z,1.);
  vec3 Ng=normalize(N),T=normalize(Tg-Ng*dot(Ng,Tg)),B=cross(Ng,T),V=normalize(uCam.xyz-P);
  float has=S==1?0.:smoothstep(.01,.08,thick(P.x))*(1.-.8*smoothstep(.85,1.,uLid.z)),mar=has*smoothstep(.86,.58,I.y),wet=has*smoothstep(.70,.50,I.y);
  vec2 sl=n.xy*mix(1.,.55,mar);
  vec3 Nd=normalize(Ng-(T*sl.x+B*sl.y));
  float e=I.x,hot=uPup.y,dp=uZm.z;
  // chromophores
  float mel=m.r,bl=m.g*1.25+hot*.5*exp(-e/.12)*smoothstep(1.42,1.05,abs(U.x+.2)),ve=m.b;
  mel=mix(mel,(S==0?.04:.07)+.10*(vn(U*vec2(9.,30.))-.5)+max(m.r-.25,0.),mar);bl=mix(bl,(S==0?.26:.40)+.62*(fbm(U*vec2(13.,30.))-.5),mar);ve=mix(ve,.02,mar);
  vec3 a=vec3(.875,.815,.775)*exp(-mel*vec3(.62,1.35,2.25)-bl*vec3(.12,1.02,.84)-ve*vec3(.62,.38,.12));
  a=mix(a,vec3(.80,.72,.66),curl*.50); // a lifted flake has air beneath it and turns pale
  // occlusion
  float yc=creaseY(P.x),k=creaseK(P.x)*(1.-.97*smoothstep(0.,.92,uLid.z))*creaseV(P.x),dc=P.y-yc,ao=1.,fold=S==1?exp(-dc/.030):S==0?exp(min(dc,0.)/.055):0.;
  ao*=1.-min(k*.21*fold,.5);if(S==0)ao*=mix(1.,.62,mar*smoothstep(.9,.2,I.y));ao*=1.-.22*exp(-pow(length((P.xy-vec2(-1.46,-.12))*vec2(1.,1.6))/.10,2.));
  float cav=mix(n.z,.62,mar*(1.-dp)),cao=mix(1.,smoothstep(-.12,.74,cav),.80);
  vec3 L=uKey.xyz,K=uKeyC.rgb*uKey.w;float sh=shadowK(P,Ng);sh=mix(sh,1.,.12*k*fold);float pool=exp(-dot(P.xy-vec2(-.35,.12),P.xy-vec2(-.35,.12))*.085);K*=pool;
  vec3 cl=uCur.xyz-P;float d2=dot(cl,cl);cl/=sqrt(d2);float at=uCur.w/(d2+.12),sc=shadowC(P,Ng);vec3 C=uCurC.rgb*at;
  if(uZm.y>1.7){float vw=uZm.x*uRes.x,D=clamp(vw*.022,.00006,.0034);vec2 ai=rf.w<0.?vec2(0):uW[abs(rf.w-wL(uWb.x))<.5?1:0].zw;
    vec2 l1=vec2(dot(L,T),dot(L,B))/max(dot(L,Ng),.22),l2=vec2(dot(cl,T),dot(cl,B))/max(dot(cl,Ng),.22);float on=smoothstep(1.7,3.,uZm.y);sh*=mix(1.,relief(rf,ai,l1,D),on*.88);sc*=mix(1.,relief(rf,ai,l2,D),on*.80);}
  // the window is wide, so its light wraps a little even before scattering
  float wr=mix(.12,.0,dp),dk=max(dot(Nd,L)*(1.-wr)+wr,0.),dcu=max(dot(Nd,cl),0.);K*=mix(1.,.80,dp);
  vec3 am=mix(vec3(.100,.092,.086),vec3(.092,.094,.098),Nd.y*.5+.5)*1.15+vec3(.028,.024,.020)*max(Nd.x,0.);
  vec3 E=(K*dk*sh+C*dcu*sc)/PI+am*ao;
  E+=vec3(.34,.27,.24)*K*(.16+(S==0?.16:0.)*smoothstep(1.,.3,I.y))*mar/PI; // light carried through thin wet tissue
  vec3 dif=a*E*ao*cao;
  // sharp surface reflection: an oily lobe and a dry one, both from the room itself
  float oil=mix(m.a,1.,wet),r1=calmR(Nd,mix(mix(.47,.29,oil),.17,wet)),r2=calmR(Nd,mix(.62,.30,wet)),nv=facing(Nd,V);vec3 R=reflect(-V,Nd);
  float f1=.028+.972*pow(1.-nv,5.)*mix(.35,.9,wet),so=mix(cao*cao,1.,wet)*ao,win=mix(.16,1.,sh);
  vec3 sp=(env(R,mix(1.5,6.6,sqrt(r1)))*mix(.16+.52*oil*oil,1.0,wet)+env(R,mix(2.,7.4,sqrt(r2)))*.34)*f1*(uKey.w/2.6)*win*so*pool;
  sp+=C*sc*so*(spec(Nd,V,cl,r1,.028)*(.35+.6*oil)+spec(Nd,V,cl,r2,.028)*.45);
  sp=mix(min(sp,vec3(1.6)),sp,wet)*mix(1.,.62,dp*wet);
  o=vec4(enc(sp),P.z-uCamF.w);dO=vec4(dif,1.);}`;
/* a lash: tapered shaft under 6 to 8 layers of overlapping scales whose free edges point to the tip */
const FS_LASH=`in vec3 P,T;in vec3 Nt;in vec2 U;flat in vec3 K;in vec3 G;layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
// x: distance down the shaft in scale rows, y: round the shaft in scale widths
vec3 cut(vec2 q){vec2 i=floor(q);float e=9.,t=0.,e2=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=3;x++){vec2 g=i+vec2(x,y),h=h22(g+K.y*31.);float b=q.y-g.y-.5-.55*(h.x-.5)-.5*mod(g.x,2.);if(abs(b)>.95)continue;
    float ed=g.x+1.1*h.y+.55-.95*b*b+.10*sin(b*19.+h.x*40.)+.05*sin(b*47.+h.y*60.)-q.x;if(ed>0.&&ed<e){e2=e;e=ed;t=h21(g+5.);}else if(ed>0.&&ed<e2)e2=ed;}return vec3(e,t,e2);}
void main(){vec3 V=normalize(uCam.xyz-P),t=normalize(T),N0=normalize(Nt),N=N0,W=normalize(cross(t,N0));float s=length(cross(V,N0));
  float um=uZm.x*12000.,fine=smoothstep(3.2,1.1,um),edge=0.,tone=.5;
  if(fine>0.){vec2 q=vec2(G.x*12000./6.6,G.z*G.y*12000./30.+K.x*50.);vec3 c=cut(q);edge=smoothstep(max(.16,um*.35),0.,c.x);tone=c.y;
    float f2=smoothstep(.30,.10,um),w=f2>0.?(vn(q*vec2(9.,60.))-.5+.5*(vn(q*vec2(31.,170.))-.5)):0.;
    // each scale rises toward its free edge, then drops
    N=normalize(N+t*fine*(-.13+.95*edge)+W*fine*.10*(tone-.5)+W*f2*.10*w);}
  float tip=smoothstep(.45,1.,U.x);vec3 a=mix(vec3(.013,.0080,.0054),vec3(.036,.0195,.0110),K.x)*(1.+fine*(.9*(tone-.5)+2.2*edge));vec3 tr=mix(vec3(.022,.0095,.004),vec3(.110,.056,.027),tip);
  vec3 L=uKey.xyz;float sh=shadowKs(P+L*.016),sc=shadowCh(P+normalize(uCur.xyz-P)*.016,N0*.2);vec3 k=uKeyC.rgb*uKey.w*sh,c=(a*.5+tr*.10)*vec3(.075,.075,.078)*2.;
  float tv=dot(t,V),cv=sqrt(max(1.-tv*tv,0.)),tl=dot(t,L),cL=sqrt(max(1.-tl*tl,0.));
  float r=pow(sat(cL*cv-tl*tv+.055),70.),trt=pow(sat(cL*cv-tl*tv-.035),16.),tt=pow(sat(dot(-V,L)*.5+.5),2.)*(1.-abs(s)*.4);
  c+=k*(a*cL*(.30+.70*sat(dot(N,L)))/1.2+vec3(.020)*r+tr*.16*trt+tr*tt*.55*mix(.15,1.,tip));
  vec3 cl=uCur.xyz-P;float d2=dot(cl,cl);cl/=sqrt(d2);float at=uCur.w/(d2+.12);tl=dot(t,cl);cL=sqrt(max(1.-tl*tl,0.));r=pow(sat(cL*cv-tl*tv+.055),70.);trt=pow(sat(cL*cv-tl*tv-.035),16.);
  c+=uCurC.rgb*at*sc*(a*cL*(.3+.7*sat(dot(N,cl)))/1.2+vec3(.026)*r+tr*.45*trt);
  // the shaft is glossy: the window runs down it as a bright line
  float nv=max(dot(N,V),0.),fr=.046+.954*pow(1.-nv,5.)*.55;vec3 R=reflect(-V,N),ev=env(R,mix(3.4,2.4,fine));ev*=smoothstep(.6,5.,max(ev.r,ev.b));
  c+=ev*mix(.10,.38,fine)*fr*(uKey.w/2.6)*mix(.18,1.,sh)*mix(1.,.55,tip);c+=C_*spec(N,V,cl,.34,.046);
  o=vec4(enc(c*smoothstep(-.02,.06,U.x+.02)),P.z-uCamF.w);dO=vec4(0);}`.replace('C_','uCurC.rgb*at*sc*.8');
const FS_FUZZ=`in vec3 P,N;in vec2 U;in vec3 W;flat in float K;layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
void main(){vec3 L=uKey.xyz,cl=uCur.xyz-P,V=normalize(uCam.xyz-P);float d2=dot(cl,cl);cl/=sqrt(d2);float s=shadowKh(P+L*.022,N*.4),sc=shadowCh(P+cl*.022,N*.4),y=clamp(U.y,-1.,1.),dp=smoothstep(3.,14.,uZm.y);
  vec3 a=mix(vec3(.31,.225,.165),vec3(.56,.440,.340),K),n=normalize(W*y+normalize(cross(W,cross(V,W)))*sqrt(1.-y*y));n=normalize(mix(N,n,.25+.75*dp));
  float um=uZm.x*12000.,f=smoothstep(3.,1.,um);if(f>0.){float x=U.x*K*90.+.6*vn(vec2(y*2.5,U.x*40.));a*=1.+f*.30*(smoothstep(.75,1.,fract(x*3.))-.2);}
  vec3 c=a*(uKeyC.rgb*uKey.w*s*sat(dot(n,L)*.6+.4)+uCurC.rgb*uCur.w/(d2+.12)*sc*sat(dot(n,cl)*.6+.4)+vec3(.20,.17,.15))/PI*1.15;
  c+=(env(reflect(-V,n),4.)*.05*(uKey.w/2.6)*mix(.2,1.,s)+uCurC.rgb*uCur.w/(d2+.12)*sc*spec(n,V,cl,.4,.046)*.5)*mix(.55,1.,dp);
  o=vec4(enc(c),P.z-uCamF.w);dO=vec4(0);}`;
const FS_PROBE=`in vec3 P;in vec2 U;layout(location=0) out vec4 o;layout(location=1) out vec4 c;void main(){o=vec4(1.,U,P.z);c=vec4(0);}`;

// ---------- the living eyeball ----------
// back of the eye. 1 unit = 12 mm; fovea at MC, optic disc (1.86 x 1.75 mm) 4.4 mm to its nasal side
const FS_FUND=`in vec2 v;out vec4 o;uniform sampler2D tV;uniform vec4 uQ;uniform float uUm,uWin;
const vec2 MC=vec2(.100,-.012),DC=vec2(-.262,.030);
float rid(vec2 p){return 1.-abs(2.*vn(p)-1.);}
// nearest cell of a loose honeycomb: distance to centre, to border, random tone
vec3 hon(vec2 q,float j){q=vec2(q.x,q.y*1.1547);vec2 i=floor(q);float A=9.,B=9.,t=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),h=h22(c+2.),d=vec2(c.x+.5*mod(c.y,2.)+.25+j*(h.x-.5)-q.x,(c.y+.5+j*(h.y-.5)-q.y)*.866);float l=dot(d,d);if(l<A){B=A;A=l;t=h21(c+7.);}else if(l<B)B=l;}return vec3(sqrt(A),sqrt(B)-sqrt(A),t);}
// photoreceptors: cones 2.4 um apart in the centre, wider outward; rods fill the gaps from about 0.18 mm out
vec2 mosaic(vec2 m,float ec){float sp=2.4*(1.+ec*2.35),l=log(sp/2.4)/log(1.22),i=floor(l),f=smoothstep(.42,.58,l-i),b=0.,rod=0.;for(int k=0;k<2;k++){float w=k==0?1.-f:f;if(w<=0.)continue;float n=i+float(k),s=2.4*pow(1.22,n);vec3 c=hon(rot(n*.7)*m/s,.34);
    float in_=mix(.60,3.1/s*.62,smoothstep(.10,.55,ec)),sc=step(c.z,.07)*step(.05,ec),d=c.x/max(in_*(1.+.18*sc),.18),cn=smoothstep(1.,.45,d)*(.52+.62*fract(c.z*17.3))*(1.-.35*sc);cn+=.35*exp(-d*d*9.)*fract(c.z*7.7);
    vec3 r=hon(rot(n*1.3+1.)*m/2.05+9.,.5);float ro=smoothstep(1.02,1.25,d)*smoothstep(.52,.22,r.x)*(.30+.40*r.z)*smoothstep(.12,.30,ec);b+=w*(cn+ro);}return vec2(b,0.);}
void main(){vec2 p=uQ.xy+(v*2.-1.)*uQ.zw;float n=fbm(p*7.),ch=fbm(p*vec2(26.,22.)+n*4.),um=uUm;vec2 dc=p-DC,mc=p-MC;float a=atan(dc.y,dc.x),r=length(dc),ec=length(mc)*12.;
  vec3 c=mix(vec3(.52,.105,.022),vec3(.88,.250,.062),n);c*=.80+.40*smoothstep(.15,.85,ch);
  // pigment epithelium gives a fine even grain; choroidal vessels glow through it
  c*=1.+.16*(vn(p*420.)-.5)+.12*(vn(p*900.)-.5);c=mix(c,c*vec3(1.16,1.24,1.1),.5*smoothstep(.55,.85,rid(p*vec2(17.,13.)+2.*n))*smoothstep(.10,.5,length(mc)));
  // nerve fibre layer: silky bundles fan out of the disc and arch round the macula
  float side=p.y>MC.y?1.:-1.,arch=mix(a,atan(mc.y,mc.x)*.8,smoothstep(.15,.30,p.x-DC.x)*smoothstep(.34,.10,length(mc)));vec2 nf=vec2(arch*70.+1.5*vn(p*22.),r*3.2);float st=rid(nf)*.6+.4*rid(nf*vec2(3.1,1.4)+5.);
  if(um<7.)st=mix(st,rid(vec2(arch*r*12000./9.+2.*vn(p*300.),r*22.))*.6+.4*rid(vec2(arch*r*12000./3.1,r*60.)),smoothstep(7.,2.5,um)*.8);
  float nfa=exp(-r*3.4)*smoothstep(.03,.11,length(mc)*(1.+.6*smoothstep(0.,.2,mc.x)));c+=vec3(.155,.105,.070)*st*nfa*1.5;
  vec4 V=textureLod(tV,v,0.);if(uWin<.5){c*=exp(-V.r*vec3(.50,2.2,2.5)-V.g*vec3(1.05,2.8,2.7)-(V.b+V.a)*vec3(.07,.40,.42));c+=vec3(.34,.13,.06)*pow(V.r,6.)*.5;}
  // yellow macular pigment, darker centre, the tiny reflex of the foveal pit
  float m2=dot(mc,mc);c*=mix(vec3(1),vec3(.66,.50,.34),exp(-m2*150.))*mix(vec3(1),vec3(.70,.60,.55),exp(-m2*900.));c+=vec3(.55,.36,.18)*exp(-m2/(.0065*.0065))*.55*smoothstep(.0,.9,um*.5);
  c+=vec3(.10,.07,.045)*exp(-pow((sqrt(m2)-.062)/.006,2.))*smoothstep(.2,.8,vn(vec2(atan(mc.y,mc.x)*2.,3.)))*smoothstep(3.,14.,um); // ring reflex on the foveal rim
  // cells
  float cv_=smoothstep(1.7,.55,um);if(cv_>0.&&r>.079){vec2 k=mosaic(p*12000.,ec);c*=mix(1.,.30+1.55*k.x,cv_*.92);c+=vec3(.10,.055,.02)*k.x*cv_*.5;}
  float d=length(dc*vec2(1.29,1.37)*10.)+.012*sin(a*3.)+.006*sin(a*7.+1.);float dk=smoothstep(1.03,.94,d);
  if(dk>0.){float cup=smoothstep(.46,.18,length((dc-vec2(.010,.0))*13.));vec3 dz=mix(vec3(1.30,.74,.44),vec3(1.62,1.34,1.0),cup);dz*=.84+.26*vn(p*60.);dz*=mix(1.,.80+.36*rid(vec2(a*r*12000./16.,r*40.)),smoothstep(12.,4.,um)*(1.-cup)); // fibres dive over the rim
    // sieve plate at the bottom of the cup
    vec3 s=hon(p*12000./44.,.7);dz*=mix(vec3(1),vec3(.62,.50,.44),cup*smoothstep(.34,.20,s.x)*.75*smoothstep(26.,9.,um));
    if(uWin<.5)dz*=exp(-(V.r*vec3(.5,1.9,2.2)+V.g*vec3(1.,2.4,2.6)));c=mix(c,dz,dk);}
  c*=1.+.34*exp(-pow((d-1.07)/.05,2.))*vec3(-.8,-.8,-.7)*smoothstep(-.6,.6,cos(a)+.2);
  o=vec4(c,1.);}`;
const RBC=`
/* red cells in a vessel. f: distance along (units), across (-1..1), half width (units), speed. Discs 7.5 um wide with a pale centre:
   single file and folded in capillaries, tumbling in sliding lanes in anything wider */
float rbc(vec4 f,float t,float um){float R=f.z*12000.,e=f.x*12000.,y=f.y*R;if(R<.5)return 0.;
  float tube=.24+.16*smoothstep(.62,.98,abs(f.y)); // plasma and wall
  if(R<6.){float x=(e-f.w*t*70.)/10.,i=floor(x),k=mod(i,24.),j=h11(k+3.1);if(j<.14)return tube;float u=(x-i-.5-.25*(h11(k+9.)-.5))*10.,w=min(R*.82,3.7);u+=.20*y*y/w*sign(f.w); // pushed into a parachute
    float d=length(vec2(u/2.9,y/w));return mix(tube,1.,smoothstep(1.+um*.3,.90-um*.2,d))*(.62+.38*smoothstep(.05,.62,d));}
  float n=max(floor(2.*R/5.6),2.),h=2.*R/n,l=floor((y+R)/h),a=0.;
  for(int o=-1;o<=1;o++){float L=l+float(o);if(L<0.||L>=n)continue;float yc=(L+.5)*h-R,s=yc/R,v=f.w*(1.08-.78*s*s)*(60.+R*2.2),x=(e-v*t)/7.5+h11(L*3.7+n)*32.,i=floor(x);
    for(int m=-1;m<=1;m++){float c=i+float(m),k=mod(c,32.),r=h21(vec2(k,L+n*7.)),q=h21(vec2(k+50.,L));vec2 d=vec2((x-c-.5-.5*(r-.5))*7.5,y-yc-(q-.5)*h*.5);float g=q*6.3+t*.6*(r-.5);d=mat2(cos(g),sin(g),-sin(g),cos(g))*d;
      float tilt=mix(.34,1.,smoothstep(.25,.75,fract(r*7.3))),z=length(vec2(d.x/3.75,d.y/(3.75*tilt)));a=max(a,smoothstep(1.+um*.25,.88-um*.2,z)*(.58+.42*smoothstep(.08,.65,z))*mix(1.25,1.,tilt));}}
  return max(a,tube*.9);}
`;
const FS_GLOBE=RBC+`in vec3 P;
#ifdef FLOOR
in vec3 N;in vec2 U;
#else
in vec3 Pe;
#endif
layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
uniform sampler2D tIC,tIN,tVe,tFu,tMir;uniform sampler2DArray tGN,tGA,tGF;
vec3 E2W(vec3 a){return mat3(uEye)*a;}vec3 W2E(vec3 a){return a*mat3(uEye);}
const float MISS=1e9;
float sph(vec3 ro,vec3 rd,vec3 c,float r){vec3 q=ro-c;float b=dot(q,rd),h=b*b-dot(q,q)+r*r;return h<0.?MISS:-b-sqrt(h);}
const float IR=.505,ZI=.812,HH=.042;const vec3 CC=vec3(0,0,.445);
vec2 irisUV(vec2 p,out float rho){
  float r=length(p),pu=uPup.x;float a=atan(p.y,p.x);
  pu*=1.+.016*sin(a*3.+1.)+.010*sin(a*7.+2.);rho=(r-pu)/(IR-pu);
  float k=mix(1.25,.80,sat((uPup.x-.09)/.25));float q=rho>0.?pow(rho,k):rho;return .5+.5*p/max(r,1e-4)*mix(.2,1.,q);}
/* the sharp maps: which two are laid over the coarse one here, and how strongly */
struct Wn{vec2 q0,q1;float f0,f1,l,c0,c1;};
Wn win(vec2 p,int i){vec4 a=uW[i*2],b=uW[i*2+1];float w=uWb[i];Wn r;r.q0=(p-a.xy)*a.zw;r.q1=(p-b.xy)*b.zw;r.f0=uWa[i]*wIn(r.q0);r.f1=max(abs(w)-1.,0.)*wIn(r.q1);r.l=w<0.?1.:0.;r.c0=uWc[i];r.c1=uWd[i];return r;}
vec4 lay(sampler2DArray t,Wn w,float b,vec4 v){if(w.f0>0.&&w.f1<1.)v=mix(v,textureLod(t,vec3((.5+.5*w.q0)*w.c0,b+1.-w.l),0.),w.f0);if(w.f1>0.)v=mix(v,textureLod(t,vec3((.5+.5*w.q1)*w.c1,b+w.l),0.),w.f1);return v;}
vec4 top(sampler2DArray t,Wn w,float b){return w.f1>.5||w.f0<=0.?textureLod(t,vec3((.5+.5*w.q1)*w.c1,b+w.l),0.):textureLod(t,vec3((.5+.5*w.q0)*w.c0,b+1.-w.l),0.);}
#ifndef PROBE
float walk(vec2 q,float ly,float fl,vec2 inv,vec2 l,float D){float h0=textureLod(tGN,vec3((.5+.5*q)*fl,ly),0.).w/inv.x,s=0.;
  for(int i=0;i<9;i++){float t=D*(float(i)+.6)/9.;vec2 u=q+l*t*inv;if(max(abs(u.x),abs(u.y))>.99)break;s=max(s,(textureLod(tGN,vec3((.5+.5*u)*fl,ly),0.).w/inv.x-h0-t)/(D*.10+t*.35));}return 1.-sat(s);}
#endif
/* the caruncle: a small mound of moist flesh with grape-like oil glands. x height, y yellow glands, z small vessels */
vec3 flesh(vec2 p,float um){float h=0.,yl=0.;vec2 q=p*27.+.9*vec2(vn(p*17.)-.5,vn(p*17.+7.)-.5);vec2 i=floor(q),f=q-i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),j=h22(i+g+6.),d=g+.15+.7*j-f;float k=pow(max(1.-dot(d,d)*(.72+.5*j.x),0.),3.);h+=k*(.5+.8*j.y);yl=max(yl,k*step(.66,h21(i+g+2.)));}
  h*=.0088;h+=.0030*vn(p*64.)+.0009*vn(p*170.+3.);if(um<9.)h+=.00026*vn(p*460.);if(um<3.5)h+=.00008*vn(p*1300.);if(um<1.2)h+=.000022*vn(p*3900.);
  float a=abs(vn(p*vec2(26.,38.)+2.6*vn(p*24.)+4.)-.5),b=abs(vn(p*vec2(61.,74.)+2.*vn(p*50.)+9.)-.5);return vec3(h,yl,max(smoothstep(.030,.004,a),.6*smoothstep(.028,.004,b)));}
void main(){
  vec3 rdW=normalize(P-uCam.xyz),rd=W2E(rdW);
#ifdef FLOOR
  vec3 pe=W2E(P);
#else
  vec3 pe=Pe;
#endif
  // rays start on the mesh, a hair from the true surface, so nothing is lost to rounding even at a thousand times
  float tg=sph(pe,rd,vec3(0),1.),tc=sph(pe,rd,CC,.65);
  vec3 pg=pe+rd*tg,pc=pe+rd*tc;bool cor=tc<1e8&&length(pc.xy)<.4925&&pc.z>.6;
  vec3 p=cor?pc:(tg<1e8?pg:pe);float r=length(p.xy);
  vec3 nc=normalize(p-CC),ng=normalize(p),n=normalize(mix(nc,ng,smoothstep(.435,.585,r)));
  n=normalize(n-normalize(vec3(p.xy,0.)+1e-5)*.16*exp(-pow((r-.51)/.035,2.))); // limbal sulcus
  vec3 pw=E2W(p),nw=E2W(n),V=-rdW;
#ifdef FLOOR
  pw=P;p=pe;r=length(p.xy);if(p.z<0.)r=1.4;nw=normalize(N);float tisM=smoothstep(-.955,-1.09,P.x+.05*sin(P.y*9.)),cor2=smoothstep(.90,1.04,P.x);
#else
  float tisM=smoothstep(-.955,-1.09,pw.x+.05*sin(pw.y*9.)),cor2=smoothstep(.90,1.04,pw.x);
#endif
  float lw=.026+.040*vn(p.xy*4.+1.),lim=smoothstep(.489-lw,.503+lw*.62,r+.016*(fbm(p.xy*7.+3.)-.5));
#ifdef FLOOR
  lim=1.;
#endif
  float ph=atan(length(p.xy),p.z);vec2 ve=.5+.5*normalize(p.xy+1e-6)*ph/1.75;
  // ---- where the ray meets the iris ----
  vec3 rr=refract(rd,nc,1./1.376),q=p;float rho=1.,lod=0.,h0=.5;vec2 uv=vec2(.5);
  if(lim<1.){
    float tt=(ZI+HH-p.z)/rr.z;q=p+rr*max(tt,0.);uv=irisUV(q.xy,rho);
    lod=max(0.,log2(uZm.x*1.25*float(textureSize(tIN,0).x)/(2.*IR)));
    if(uZm.y<3.){
      vec3 st=rr*(HH*1.5/-rr.z)/14.;vec3 q0=q;
      for(int i=0;i<14;i++){q0=q;q+=st;uv=irisUV(q.xy,rho);float h=ZI+HH*textureLod(tIN,uv,lod).w;if(q.z<h)break;}
      vec3 a0=q0,b0=q;for(int i=0;i<4;i++){vec3 m=(a0+b0)*.5;uv=irisUV(m.xy,rho);float h=ZI+HH*textureLod(tIN,uv,lod).w;if(m.z<h)b0=m;else a0=m;}
      q=b0;uv=irisUV(q.xy,rho);
    }else{ // close up the surface is nearly flat within one pixel's reach: settle onto it in a few steps
      for(int i=0;i<4;i++){float h=textureLod(tIN,uv,max(lod,1.2)).w;q=p+rr*((ZI+HH*h-p.z)/rr.z);uv=irisUV(q.xy,rho);}
    }
  }
  vec2 qp=(p+rr*((ZI-p.z)/rr.z)).xy; // the same ray on the plane of the pupil
#ifdef PROBE
  o=vec4(2.,ve,lim);dO=vec4(lim<.996?3.:0.,uv,rho);
#else
  float ex=clamp(pw.x*1.115,XM,XL),eU=edgeU(ex)-pw.y*1.115,eL=pw.y*1.115-edgeL(ex),dp=uZm.z,um=uZm.x*12000.;
  // occlusion from lids and lash curtain
  float ao=max(scleraO(pw),.60*tisM);
  float sh=mix(shadowK2(pw,nw,true),1.,.30*tisM),sc=shadowC(pw,nw);
  vec3 K=uKeyC.rgb*uKey.w,cl=uCur.xyz-pw;float d2=dot(cl,cl);cl/=sqrt(d2);vec3 CL=uCurC.rgb*uCur.w/(d2+.12);
  Wn we=win(ve,1);vec4 en=vec4(0.,0.,.5,0.);
  vec3 fs=vec3(0);vec2 fg=vec2(0);if(tisM>.01){float fe=max(uZm.x*1.6,.00012);fs=flesh(pw.xy,um);fg=vec2(flesh(pw.xy+vec2(fe,0.),um).x-fs.x,flesh(pw.xy+vec2(0.,fe),um).x-fs.x)/fe;}
  // ---- sclera ----
  vec3 col=vec3(0);
  if(lim>.0){
    vec4 v0=vec4(0);if(we.f1<1.&&we.f0<1.){v0=texture(tVe,ve);v0.a=0.;}v0=lay(tGA,we,0.,v0)*(1.-.9*tisM);en=mix(lay(tGN,we,0.,en),vec4(0.,0.,.5,0.),tisM);
    float irr=uPup.y,pul=1.+.10*uMisc.y,blood=1.;
    if(um<1.9&&max(we.f0,we.f1)>.01){vec4 fl=top(tGF,we,0.);if(abs(fl.y)<1.3&&fl.z>0.)blood=mix(1.,rbc(fl,uRq.z,um)*1.55,smoothstep(1.9,.75,um));}
    vec3 a=mix(vec3(.640,.592,.520),vec3(.655,.640,.612),smoothstep(.95,.52,r));a=mix(a,vec3(.62,.52,.40),.16*fbm(p.xy*3.1)+.10*smoothstep(.7,1.,abs(p.x)));
    a*=.93+.13*fbm(p.xy*6.)+.05*(vn(p.xy*70.)-.5);a*=.62+.76*en.z;
    vec3 pink=mix(vec3(.60,.355,.300),vec3(.585,.300,.245),smoothstep(-1.10,-1.22,pw.x));pink*=(.86+.30*fbm(pw.xy*19.))*(.70+24.*fs.x);pink=mix(pink,vec3(.70,.46,.34),.30*fs.y);pink*=exp(-fs.z*vec3(.07,.50,.46)*.75);
    float vf=1.-.75*smoothstep(-.88,-1.02,pw.x),deep=v0.g*vf,fine=v0.r*vf*blood,cap=v0.b*blood,mic=v0.a*blood*vf;
    float bed=.10*smoothstep(.62,1.02,abs(pw.x))+.05*fbm(p.xy*2.3+5.); // diffuse flush toward the corners
    a*=exp(-(deep*vec3(.30,.40,.26)*.75+fine*vec3(.24,1.25,1.15)*(.62+1.0*irr+.5*dp)*pul+cap*vec3(.10,.95,.88)*(.16+1.1*irr+.75*dp)+mic*vec3(.10,.95,.88)*(.25+.75*dp)+bed*vec3(.10,.95,.90)*(1.+3.*irr)));
    a=mix(a,a*vec3(1.,.70,.66),irr*.45);
    a=mix(a,vec3(.300,.285,.262),.55*smoothstep(.600,.500,r)*(1.-tisM));
    a=mix(a,vec3(.70,.655,.585),max(en.w,0.)*.55);a*=mix(vec3(1),vec3(.60,.42,.28),max(-en.w,0.)*.75); // pale ridges at the limbus, a few pigment specks
    pink*=exp(-vec3(.08,.9,.85)*.5*smoothstep(.45,.75,fbm(pw.xy*vec2(11.,17.)+7.)));
    a=mix(a,pink*(.7+.6*en.z),tisM);a=mix(a,mix(a,vec3(.56,.375,.315),.7),cor2);
    vec3 nb=normalize(nw+.05*vec3(vn(p.xy*26.)-.5,vn(p.xy*26.+9.)-.5,0.)-E2W(vec3(en.xy,0.))*.8-tisM*vec3(fg,0.)*.9);
    vec3 wr=vec3(.50,.36,.30);
    vec3 d1=max((dot(nb,uKey.xyz)+wr)/(1.+wr),0.),dd=max((dot(nb,cl)+wr)/(1.+wr),0.);
    vec3 s3=vec3(mix(sh,sqrt(sh),.6),mix(sh,sqrt(sh),.25),mix(sh,sqrt(sh),.2)),c3=vec3(mix(sc,sqrt(sc),.6),mix(sc,sqrt(sc),.25),sc);
    vec3 ao3=pow(vec3(ao),vec3(.90,1.03,1.06));
    col=a*(d1*s3*K/PI+dd*c3*CL/PI+vec3(.085,.083,.081)*(1.+1.1*smoothstep(.72,1.,pw.x)))*ao3;
  }
  // ---- through the cornea ----
  float al=0.;
  if(lim<1.){
    Wn wi=win(uv,2);vec4 nb=textureLod(tIN,uv,max(lod,uZm.y<3.?0.:.6)),nh=nb;vec4 ab=textureLod(tIC,uv,lod);float full=max(wi.f0,wi.f1);
    nh.xy=mix(nh.xy,textureLod(tIN,uv,lod+1.8).xy,.55);
    if(full>0.){nh=vec4(lay(tGN,wi,4.,nh).xyz,nb.w);ab=lay(tGA,wi,2.,ab);}
    vec3 a=ab.rgb,a3=textureLod(tIC,uv,lod+2.6).rgb,a5=textureLod(tIC,uv,lod+4.4).rgb;float ka=mix(.52,.86,dp);a=a*a*ka+(a3*a3*.62+a5*a5*.38)*(1.-ka); // light spreads inside the stroma
    a*=mix(vec3(1.),vec3(1.50,1.32,1.22),dp);a=max(mix(vec3(dot(a,vec3(.3,.6,.1))),a,1.+.30*dp),0.);
    vec3 ni=normalize(vec3(-nh.xy*mix(mix(.22,1.,smoothstep(.30,.62,nh.w)),1.25,dp),1.));
    vec3 lk=W2E(uKey.xyz),lc=W2E(cl);vec3 k1=normalize(lk+vec3(0,0,.45)),k2=normalize(lc+vec3(0,0,.55));
    // self shadow in the fibre relief
    float s1=0.,s2=0.,jit=.5,near=smoothstep(2.6,4.,uZm.y)*full;
    if(near<1.){for(int i=1;i<=7;i++){float f=(float(i)-jit+.5)/7.;float r2;vec2 u1=irisUV(q.xy+k1.xy/k1.z*HH*f*.9,r2);s1=max(s1,(textureLod(tIN,u1,lod+.5).w-nh.w-f*.9)*(1.4-f));
      u1=irisUV(q.xy+k2.xy/k2.z*HH*f*.9,r2);s2=max(s2,(textureLod(tIN,u1,lod+.5).w-nh.w-f*.9)*(1.4-f));}}
    s1=exp(-s1*1.7);s2=exp(-s2*1.7);
    if(near>0.){bool nw_=wi.f1>.5||wi.f0<=0.;float D=clamp(uZm.x*uRes.x*.030,.00008,.020);vec2 iv=nw_?uW[5].zw:uW[4].zw,qw=nw_?wi.q1:wi.q0;float ly=4.+(nw_?wi.l:1.-wi.l),fl=nw_?wi.c1:wi.c0;
      s1=mix(s1,mix(.30,1.,walk(qw,ly,fl,iv,k1.xy/k1.z,D)),near);s2=mix(s2,mix(.30,1.,walk(qw,ly,fl,iv,k2.xy/k2.z,D)),near);}
    // corneal caustic: light pools on the side opposite the source
    vec2 e=q.xy/IR;float c1=.50+1.75*pow(sat(.5-.62*dot(e,lk.xy/max(length(lk.xy),.2))*length(lk.xy)*1.2),2.),c2=.60+2.2*pow(sat(.5-.62*dot(e,lc.xy)),2.);
    float aoi=nh.z;aoi*=mix(1.,.55,smoothstep(.80,1.0,rho))*mix(.55,1.,smoothstep(-.02,.10,rho));
    vec3 l1=K*sh*s1*(sat(dot(ni,k1))*.85+.15)*c1,l2=CL*sc*s2*(sat(dot(ni,k2))*.85+.15)*c2;
    vec3 ic=a*((l1+l2)*1.05/PI*.86+vec3(.085,.085,.086)*aoi)*mix(aoi,1.,.30);ic+=a*(K*sh*c1+CL*sc*c2)*mix(.085,.030,dp)*(1.-.6*nh.w); // light diffusing inside the stroma
    ic+=(l1+l2)*pow(sat(dot(ni,normalize(k2+W2E(V)))),22.)*mix(.012,.030,dp)*aoi;
    // ---- pupil and what lies behind it ----
    float edge=smoothstep(.004,-.010,rho);if(uZm.y>4.)edge=smoothstep(.0012,-.0006,rho);
    vec3 pu=vec3(.0009,.0010,.0014);vec2 pp=qp/max(uPup.x,.02);
    if(uRt.w>.001&&edge>0.){
      vec2 f=uRt.xy+uRt.z*(qp-uRq.xy);Wn wr=win(f,3);float fr=max(wr.f0,wr.f1);
      vec3 fu=fr<1.?textureLod(tFu,.5+.5*f,max(0.,log2(uZm.x*uRt.z*float(textureSize(tFu,0).x)*.5))).rgb:vec3(0);
      if(fr>0.){vec3 c=lay(tGN,wr,0.,vec4(0)).rgb;vec4 v=lay(tGA,wr,0.,vec4(0));float um2=um*uRt.z,b=1.;if(um2<1.9){vec4 fl=top(tGF,wr,0.);if(abs(fl.y)<1.3&&fl.z>0.)b=mix(1.,rbc(fl,uRq.z,um2)*1.55,smoothstep(1.9,.75,um2));}
        c*=exp(-b*(v.r*vec3(.50,2.2,2.5)+v.g*vec3(1.05,2.8,2.7)+(v.b+v.a)*vec3(.22,1.10,1.15)));c+=vec3(.34,.13,.06)*pow(v.r,6.)*.5*smoothstep(1.,4.,um2);fu=mix(fu,c,fr);}
      fu*=smoothstep(1.02,.86,length(f));float vg=mix(smoothstep(1.08,.25,length(pp)),1.,smoothstep(9.,26.,uZm.y));
      pu+=fu*uPup.w*.66*mix(.12,1.,vg)*(1.+.06*uMisc.y);}
    pu+=vec3(.75,.085,.02)*uCurC.a*.030*exp(-dot(pp-cl.xy*.5,pp-cl.xy*.5)*2.6)*(1.-sat(uPup.w*2.)); // red reflex
    {float an=atan(q.y,q.x);vec2 qa=vec2(cos(an),sin(an));float wv=fbm(qa*2.3+4.);ic*=1.-(.52+.34*wv)*smoothstep(.36+.06*wv,.500,r+.012*(fbm(qa*9.)-.5));} // limbal ring, uneven in width and depth
    ic=mix(ic,pu,edge);
    al=(HH*(nh.w-.55))*.55*(1.-edge)*smoothstep(4.,12.,uZm.y); // relief, for the focus
    col=mix(ic,col,lim);
  }
  // ---- tear film ----
  float through=uRt.w*(1.-lim),gz=(1.-.9*through)*mix(1.,mix(.16,.50,lim),dp)*mix(1.,.0,through*smoothstep(5.,11.,uZm.y));
  float wet=uPup.z,hx=(.0205+.007*(vn(vec2(pw.x*5.,2.))-.5)+.004*(vn(vec2(pw.x*17.,4.))-.5))*(1.+.7*wet),me=sat(1.-(eL-.004)/hx),mu=sat(1.-(eU-.004)/(hx*.6));
  float mL=me*me*(3.-2.*me)*smoothstep(1.05,.85,abs(pw.x+.1)),mU=mu*mu*smoothstep(1.05,.85,abs(pw.x+.1));
  float ti=max(lim,tisM);
  vec2 dn=vec2(vn(p.xy*15.+uCam.w*.12)-.5,vn(p.xy*15.+50.-uCam.w*.10)-.5)*mix(.007,.040,ti)+vec2(vn(p.xy*52.)-.5,vn(p.xy*52.+20.)-.5)*mix(.0012,.030,ti)+vec2(vn(p.xy*190.)-.5,vn(p.xy*190.+20.)-.5)*mix(.0003,.016,ti);
  dn-=en.xy*lim*.9;
  dn=mix(dn,-fg*1.1,tisM);
  dn.y+=mL*(.20*(vn(vec2(pw.x*22.,uCam.w*.1))-.5)+.16*(vn(vec2(pw.x*61.,3.))-.5));
  vec3 nf=normalize(nw+E2W(vec3(dn,0.))+vec3(0,1,.25)*mL*1.25-vec3(0,1,-.2)*mU*.8);
  vec3 R=reflect(rdW,nf);float fr=.024+.976*pow(1.-facing(nf,V),5.);
  // same lashes, seen from the cornea
  vec3 A0=E2W(vec3(0,0,1.10)),mq=pw+R*.42-A0;vec3 md=normalize(mq);vec4 mr=vec4(0);{vec2 mu2=vec2(-md.x,md.y)/max(1.+md.z,.4)/1.8;if(max(abs(mu2.x),abs(mu2.y))<1.)mr=textureLod(tMir,.5+.5*mu2,mix(mix(.5,2.5,lim),4.2,tisM));}
  float lodE=mix(mix(.6,2.6,lim),2.6,tisM);vec3 rf=env(R,lodE)*(uKey.w/2.6);
  // the oily top layer of the tears is a fraction of a wavelength thick and tints the reflection
  float oil=fbm(p.xy*vec2(3.2,6.5)+vec2(uCam.w*.015,-uCam.w*.03))*2.1+fbm(p.xy*17.+4.)*.5;rf*=1.+(1.-lim)*.085*cos(6.2832*(oil*vec3(1.,1.18,1.42)+vec3(.0,.1,.2)));
  rf=rf*(1.-mr.a)+mr.rgb;
  float br=mix(1.,smoothstep(.25,.62,vn(vec2(pw.x*13.,7.))*.6+.4*vn(vec2(pw.x*41.,1.))),mL); // the tear line breaks up
  col+=gz*rf*fr*mix(1.,.80,ti)*mix(.45,1.,smoothstep(-.02,.10,eU))*br*(1.-.35*tisM);
  // the shaded lamp that travels with the pointer
  vec3 lv=uCur.xyz-pw;float tl=dot(lv,R);if(tl>0.){vec3 q=R*tl-lv;vec2 l=q.xy/vec2(.15,.115);float tp=l.x*(1.+.35*l.y),d=max(abs(tp),abs(l.y)),sd=smoothstep(1.02,.90,d);
    vec3 lc=vec3(1.,.66,.36)*(sd*(1.3+5.5*exp(-dot(l-vec2(0.,-.55),l-vec2(0.,-.55))*2.2))+3.2*smoothstep(.10,.0,abs(l.y+1.03))*step(abs(l.x),.72))+vec3(1.,.55,.24)*.34*exp(-length(l)*.75);
    col+=gz*mix(1.,.25,dp)*lc*uCur.w*1.05*fr*(1.-mr.a)*br*smoothstep(.92,.74,abs(pw.x))*(1.-tisM);}
  col+=K*sh*spec(nf,V,uKey.xyz,calmR(nf,.22),.03)*.35*lim*(1.-tisM)*gz;
  dO=vec4(0);
  o=vec4(enc(col),mix(.86+al,pw.z,ti)-uCamF.w);
#endif
}`;

// ---------- the room: one tall window, sheer curtains, light falling off across plaster ----------
const FS_ENV=`in vec2 v;out vec4 o;
float bx(vec2 p,vec2 c,vec2 h,float s){vec2 d=abs(p-c)-h;return smoothstep(s,-s,max(d.x,d.y));}
void main(){
  vec2 u=(v*2.-1.)/.9;float r=length(u);const vec2 wc=vec2(-.275,.135);
  vec2 w=rot(.030)*(u-wc);w*=1.+.05*dot(w,w);vec2 hs=vec2(.205,.290);vec2 d=abs(w)-hs;float od=length(max(d,0.));
  // plaster wall: inverse-square falloff from the opening, corner of the room, ceiling, floor
  float fall=1./(1.+26.*od*od+4.*od),wall=.80+.30*fbm(u*3.);vec3 c=vec3(.95,.94,.92)*(.40*fall)*wall+vec3(.020,.019,.018);
  c*=mix(1.,.62,smoothstep(.20,.26,u.x+.03*u.y));c*=mix(1.,.72,smoothstep(.56,.62,u.y));c+=vec3(.05,.045,.040)*smoothstep(.62,.95,u.y);
  c=mix(c,vec3(.060,.042,.028)*(.6+1.6*exp(-pow((u.x+.28)/.25,2.)))*(.8+.4*vn(vec2(u.x*30.,u.y*3.))),smoothstep(-.44,-.50,u.y)); // boards catching the light
  // doorway, a frame, a shelf
  c*=1.-.72*bx(u,vec2(.74,-.05),vec2(.115,.42),.012);c+=vec3(.05,.046,.04)*bx(u,vec2(.74,-.05),vec2(.128,.433),.004)*(1.-bx(u,vec2(.74,-.05),vec2(.115,.42),.004));
  c=mix(c,vec3(.045,.036,.028),bx(u,vec2(.42,.235),vec2(.082,.105),.004));c=mix(c,vec3(.16,.155,.15)*(.6+.8*fbm(u*9.)),bx(u,vec2(.42,.235),vec2(.066,.088),.004));
  // sky, a far roofline, bare branches, all soft with distance
  float cl=fbm(w*vec2(4.,7.)+4.);vec3 s=mix(vec3(.80,.89,1.04),vec3(1.05,1.03,1.),smoothstep(.3,.7,cl))*(8.5+7.*cl)*(.70+.85*smoothstep(-.29,.29,w.y));
  float roof=-.205+.034*smoothstep(-.05,.03,w.x)-.05*smoothstep(.05,.16,w.x)+.012*vn(vec2(w.x*18.,2.));s=mix(s,vec3(.42,.42,.43)*3.,smoothstep(.022,-.022,w.y-roof));
  float br=0.;for(int i=0;i<7;i++){float f=float(i);vec2 q=rot(-.75+f*.21+.1*sin(f*4.))*(w-vec2(.13-.02*f,-.24));q.x+=.018*sin(q.y*16.+f*3.)+.006*sin(q.y*41.+f);br=max(br,smoothstep(.0060,.0,abs(q.x)-.0022*(1.-q.y*2.))*step(0.,q.y)*smoothstep(.40-.03*f,.20,q.y));}s*=1.-.30*br;
  float bar=max(smoothstep(.0098,.0055,abs(w.x+.004)),smoothstep(.0075,.0042,abs(abs(w.y+.002)-.094)));vec3 wood=vec3(.34,.33,.31)*(.5+.5*smoothstep(.01,-.01,w.x));s=mix(s,wood,bar);
  // sheers gathered at both sides: folds, uneven hem, light glowing through
  float hem=.62+.10*vn(vec2(w.y*5.,1.))+.06*sin(w.y*9.),cu=smoothstep(hem-.10,hem+.22,abs(w.x+.012)/hs.x+.05*(w.y/hs.y)),fd=.5+.5*sin(w.x*230.+7.*vn(vec2(w.x*20.,w.y*3.)));
  s=mix(s,s*vec3(.46,.44,.41)*(.45+.75*fd)+vec3(.5,.47,.43)*(.5+.5*fd),cu*.93);
  float in_=smoothstep(.016,-.014,max(d.x,d.y));c=mix(c,s,in_);
  // casing and sill lit by bounce
  float cs=max(d.x,d.y);c=mix(c,vec3(.85,.83,.80)*(.55+.35*step(w.x,0.)),smoothstep(.030,.024,cs)*smoothstep(.006,.012,cs));c+=vec3(1.9,1.85,1.78)*smoothstep(.013,.004,abs(w.y+hs.y+.030))*smoothstep(hs.x+.05,hs.x+.03,abs(w.x));
  c+=vec3(1.,.985,.96)*(1.5*exp(-max(cs,0.)*16.)+.42*exp(-max(cs,0.)*4.5))*(1.-in_);
  // whoever holds the camera
  float ph=smoothstep(.02,-.02,min(length((u-vec2(.14,-.12))*vec2(1.,.86))-.070,max(abs(u.x-.14)-.16-.10*smoothstep(-.28,-.50,u.y),u.y+.215)));c=mix(c,c*.72,ph*.5);
  o=vec4(c*smoothstep(1.35,.9,r),1.);
}`;

// ---------- GL plumbing ----------
const cv=document.querySelector('canvas');
const note=()=>{const n=document.createElement('p');n.textContent='This browser is not using your graphics card, so the live eye is paused. Turn on graphics (hardware) acceleration in the browser settings, restart the browser, and open this page again.';n.style.cssText='position:absolute;left:0;right:0;bottom:24px;margin:0 auto;max-width:34em;padding:0 16px;text-align:center;color:#fff;font:15px/1.5 system-ui,sans-serif;text-shadow:0 0 6px #000,0 1px 3px #000';document.body.append(n);};
const gl=cv.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'});
if(!gl||!gl.getExtension('EXT_color_buffer_float')){cv.remove();note();throw new Error('WebGL 2 with float targets is not available; the still stays up.');}
const F32L=!!gl.getExtension('OES_texture_float_linear'),F32B=!!gl.getExtension('EXT_float_blend');
const psc=gl.getExtension('KHR_parallel_shader_compile'),aniso=gl.getExtension('EXT_texture_filter_anisotropic');
const tq=gl.getExtension('EXT_disjoint_timer_query_webgl2');
const coarse=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const GPU_NAME=(()=>{const d=gl.getExtension('WEBGL_debug_renderer_info');return String(gl.getParameter(d?d.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||'');})();
const LITE=coarse||/swiftshader|llvmpipe|softpipe|basic render|software/i.test(GPU_NAME);
// how far to go: ?fast and ?max in the address override the guess; a lost context steps down one level by itself
let DOWN=0;try{DOWN=+(sessionStorage.eyeDown||0);}catch{}
const ULTRA=!LITE&&!DOWN&&!/[?&]fast/.test(location.search)&&(/[?&]max/.test(location.search)||/RTX (?:PRO |A)?\d{4}|Radeon(?:\(TM\))? RX [679]\d{3}|Arc\(TM\) [AB][57]\d0|Apple M\d (?:Pro|Max|Ultra)/i.test(GPU_NAME));
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();let again=false;try{if(DOWN<2){sessionStorage.eyeDown=DOWN+1;again=true;}}catch{}if(again)location.reload();else cv.remove();});
const Q=Object.assign({wa:0},LITE||DOWN>1?{win:1536,wing:1280,iris:2048,skin:2048,tile:1024,mir:256,cube:512,rain:1024,vein:2048,env:1024,shadow:1024,gx:300,gm:200,px:9e5,max:1}:{win:3456,wing:3072,iris:4096,skin:4096,tile:2048,mir:512,cube:1024,rain:2048,vein:4096,env:2048,shadow:2048,gx:560,gm:260,px:2.6e6,max:1.2},
  ULTRA?{hq:1,iris:4096,skin:4096,mir:2048,vein:4096,env:4096,shadow:4096,fund:4096,fb:4096,win:6144,wing:6144,gx:760,gm:260,px:20.5e6,max:2}:{},self.EYE_Q||{});
{const m=gl.getParameter(gl.MAX_TEXTURE_SIZE);for(const k of ['skin','iris','vein','alb','win','wing'])if(Q[k])Q[k]=Math.min(Q[k],m);}
{const t=new URLSearchParams(location.search).get('q');if(t)for(const s of t.split(',')){const [k,v]=s.split(':');if(k in Q&&isFinite(+v))Q[k]=+v;}} // ?q=gm:400,shadow:2048 for tuning
const progs=[];
// lit shaders read their noise from two small textures instead of computing it for every pixel
const NOISE_T=`uniform sampler2D tNz,tFb;
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);return textureLod(tNz,(i+f+.5)/256.,0.).r;}
float fbm(vec2 p){return textureLod(tFb,mat2(.8,.6,-.6,.8)*p/32.,0.).r;}
`;
const FS_NZ=`out vec4 o;void main(){vec2 i=floor(gl_FragCoord.xy);i-=256.*step(128.,i);o=vec4(h21(i));}`; // same lattice as vn()
const FS_FB=`in vec2 v;out vec4 o;float pn(vec2 p,float n){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
  #define H(a) h21(mod(i+a,n)+n*.37)
  return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1)),f.x),f.y);}
void main(){vec2 p=v*32.;float a=.5,s=0.,n=32.;for(int k=0;k<5;k++){s+=a*pn(p,n);p*=2.;n*=2.;a*=.5;}o=vec4(s);}`;
let _cf=null;const commonFast=()=>_cf||(_cf=COMMON.replace(/float vn\(vec2 p\)\{[^]*?\n[^]*?\}\n/,'').replace(/float fbm\(vec2 p\)\{.*\n/,'').replace('#define PI ',NOISE_T+'#define PI '));
const NZ={t:null,f:null};
function bakeNoise(){const a=prog(VS_QUAD,FS_NZ),b=prog(VS_QUAD,FS_FB);ready(a);ready(b);NZ.t=tex(256,256,gl.R16F,0,0,1);into(fbo([NZ.t]));use(a,{});quad();{const n=Q.fb||1024;NZ.f=tex(n,n,gl.R16F,0,0,1);}into(fbo([NZ.f]));use(b,{});quad();}
// big one-off textures are drawn in tiles, so the graphics card is never busy for long
function quadT(w,h,k=4){gl.enable(gl.SCISSOR_TEST);const a=Math.ceil(w/k),b=Math.ceil(h/k);for(let i=0;i<k*k;i++){gl.scissor((i%k)*a,Math.floor(i/k)*b,a,b);quad();gl.flush();}gl.disable(gl.SCISSOR_TEST);}
function prog(vs,fs){
  const fast=/shadowK\(|\/\*fast\*\//.test(fs);
  const p=gl.createProgram();
  for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,'#version 300 es\n#define HQ '+(Q.hq|0)+'\n'+(fast&&t===gl.FRAGMENT_SHADER?commonFast():COMMON)+s);gl.compileShader(h);gl.attachShader(p,h);}
  gl.linkProgram(p);const o={p,u:null};progs.push(o);return o;
}
function ready(o){
  if(!gl.getProgramParameter(o.p,gl.LINK_STATUS)){for(const s of gl.getAttachedShaders(o.p))console.error(gl.getShaderInfoLog(s));throw new Error('link '+gl.getProgramInfoLog(o.p));}
  o.u={};let unit=0;gl.useProgram(o.p);
  const b=gl.getUniformBlockIndex(o.p,'Frame');if(b!==gl.INVALID_INDEX)gl.uniformBlockBinding(o.p,b,0);
  for(let i=0,n=gl.getProgramParameter(o.p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(o.p,i),l=gl.getUniformLocation(o.p,a.name);if(!l)continue;
    const k=a.name.replace('[0]',''),e={l,t:a.type,d:a.type===gl.SAMPLER_2D_ARRAY?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D};if(a.type===gl.SAMPLER_2D||a.type===gl.SAMPLER_2D_SHADOW||a.type===gl.SAMPLER_2D_ARRAY){e.unit=unit++;gl.uniform1i(l,e.unit);}o.u[k]=e;}
}
function use(o,vals){
  gl.useProgram(o.p);
  for(const [k,x] of [['tNz',NZ.t],['tFb',NZ.f]]){const e=o.u[k];if(e){gl.activeTexture(gl.TEXTURE0+e.unit);gl.bindTexture(gl.TEXTURE_2D,x.t);gl.bindSampler(e.unit,null);}}
  for(const k in vals){const e=o.u[k];if(!e)continue;const x=vals[k];
    if(e.unit!==undefined){gl.activeTexture(gl.TEXTURE0+e.unit);gl.bindTexture(e.d,x.t||x);gl.bindSampler(e.unit,e.t===gl.SAMPLER_2D_SHADOW?cmpS:null);}
    else if(e.t===gl.FLOAT)gl.uniform1f(e.l,x);else if(e.t===gl.INT)gl.uniform1i(e.l,x);
    else if(e.t===gl.FLOAT_VEC2)gl.uniform2fv(e.l,x);else if(e.t===gl.FLOAT_VEC3)gl.uniform3fv(e.l,x);else if(e.t===gl.FLOAT_MAT4)gl.uniformMatrix4fv(e.l,false,x);else gl.uniform4fv(e.l,x);}
}
const cmpS=gl.createSampler();
gl.samplerParameteri(cmpS,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.samplerParameteri(cmpS,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.samplerParameteri(cmpS,f,gl.LINEAR);
for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.samplerParameteri(cmpS,f,gl.CLAMP_TO_EDGE);
function tex(w,h,fmt,mips,near,rep){
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);const L=mips?Math.floor(Math.log2(Math.max(w,h)))+1:1;gl.texStorage2D(gl.TEXTURE_2D,L,fmt,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,near?gl.NEAREST:mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,near?gl.NEAREST:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  if(rep){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);}
  if(mips&&aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Q.hq?16:8);
  return {t,w,h};
}
// a stack of equal textures; layer() draws into one of them
function texArr(w,h,n,fmt){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,fmt,w,h,n);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D_ARRAY,f,gl.LINEAR);for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D_ARRAY,f,gl.CLAMP_TO_EDGE);return {t,w,h,n};}
function layer(...ls){const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);ls.forEach(([a,i],k)=>a.n?gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,a.t,0,i):gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,gl.TEXTURE_2D,a.t,0));
  gl.drawBuffers(ls.map((_,k)=>gl.COLOR_ATTACHMENT0+k));return {f,w:ls[0][0].w,h:ls[0][0].h};}
function fbo(cols,depth){
  const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);
  cols.forEach((c,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,c.t,0));
  if(depth)gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth.t,0);
  gl.drawBuffers(cols.length?cols.map((c,i)=>gl.COLOR_ATTACHMENT0+i):[gl.NONE]);
  const r=cols[0]||depth;return {f,w:r.w,h:r.h,c:cols};
}
function into(f){gl.bindFramebuffer(gl.FRAMEBUFFER,f?f.f:null);gl.viewport(0,0,f?f.w:cv.width,f?f.h:cv.height);}
const emptyVAO=gl.createVertexArray();
function quad(){gl.bindVertexArray(emptyVAO);gl.drawArrays(gl.TRIANGLES,0,3);}
function mips(t){gl.bindTexture(gl.TEXTURE_2D,t.t);gl.generateMipmap(gl.TEXTURE_2D);}
function vao(attrs,index){
  const v=gl.createVertexArray();gl.bindVertexArray(v);
  for(const [loc,size,data,div,stride,off] of attrs){let b=data;if(!(data instanceof WebGLBuffer)){b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);}
    gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,(stride||0)*4,(off||0)*4);if(div)gl.vertexAttribDivisor(loc,div);}
  if(index){const b=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);}
  gl.bindVertexArray(null);return {v,n:index?index.length:0};
}
// ---------- maths ----------
const {sin,cos,exp,abs,min,max,sqrt,PI,floor,hypot,atan2,random}=Math;
const clamp=(x,a,b)=>min(max(x,a),b),mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const norm=a=>{const l=hypot(...a)||1;return a.map(x=>x/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
function mul(a,b){const r=new Float32Array(16);for(let c=0;c<4;c++)for(let i=0;i<4;i++)r[c*4+i]=a[i]*b[c*4]+a[4+i]*b[c*4+1]+a[8+i]*b[c*4+2]+a[12+i]*b[c*4+3];return r;}
function view(e,t,up){const f=norm([e[0]-t[0],e[1]-t[1],e[2]-t[2]]),r=norm(cross(up,f)),u=cross(f,r);return [r[0],u[0],f[0],0,r[1],u[1],f[1],0,r[2],u[2],f[2],0,-dot(r,e),-dot(u,e),-dot(f,e),1];}
const persp=(tx,ty,n,f)=>[1/tx,0,0,0,0,1/ty,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0],ortho=(s,n,f)=>[1/s,0,0,0,0,1/s,0,0,0,0,2/(n-f),0,0,0,(f+n)/(n-f),1];

// ---------- frame constants ----------
const F=new Float32Array(16*4+4*29),ubo=gl.createBuffer();gl.bindBuffer(gl.UNIFORM_BUFFER,ubo);gl.bufferData(gl.UNIFORM_BUFFER,F.byteLength,gl.DYNAMIC_DRAW);gl.bindBufferBase(gl.UNIFORM_BUFFER,0,ubo);
const SLOT={cam:64,camR:68,camU:72,camF:76,lid:80,gaze:84,key:88,keyC:92,cur:96,curC:100,pup:104,misc:108,res:112,zm:116,w:120,wa:152,wb:156,wc:160,wd:164,rt:168,rq:172};
const put=(k,a,b,c,d)=>{const i=SLOT[k];F[i]=a;F[i+1]=b;F[i+2]=c;F[i+3]=d;};
const pushFrame=()=>{gl.bindBuffer(gl.UNIFORM_BUFFER,ubo);gl.bufferSubData(gl.UNIFORM_BUFFER,0,F);};

// ---------- meshes ----------
const u32=a=>new Uint32Array(a);
function grid(nx,ny,z){const p=[],ix=[];for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)p.push(i/nx,j/ny,z);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i;ix.push(a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1);}return {p,ix};}
function skinMesh(gx){const p=[],ix=[];let base=0;
  for(const [s,ny] of [[0,floor(gx*.15)],[1,floor(gx*.17)],[2,floor(gx*.24)]]){const g=grid(gx,ny,s);for(const v of g.p)p.push(v);for(const i of g.ix)ix.push(i+base);base+=g.p.length/3;}
  return vao([[0,3,new Float32Array(p)]],u32(ix));}
// triangles smaller than a few pixels cost several times their share, so the mesh only gets finer when you zoom in
const mSkinHi=skinMesh(Q.gx),mSkinMid=skinMesh(Q.gm),mSkinLo=skinMesh(120);
const sheet=(a,b)=>{const g=grid(a,b,0);return vao([[0,3,new Float32Array(g.p)]],u32(g.ix));},mFloorHi=sheet(220,130),mFloorMid=Q.hq?mFloorHi:sheet(80,46),mGlobe=Q.hq?sheet(96,80):sheet(56,44);
function hairMesh(list,seg){const g=[],ix=[];for(let i=0;i<=seg;i++){g.push(i/seg,-1,i/seg,1);if(i<seg){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}}
  const d=new Float32Array(list.flat()),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);
  const m=vao([[0,2,new Float32Array(g)],[1,4,b,1,12,0],[2,4,b,1,12,4],[3,4,b,1,12,8]],u32(ix));m.count=list.length;return m;}
function tubeMesh(list,seg,sides){const g=[],ix=[];for(let i=0;i<=seg;i++)for(let j=0;j<=sides;j++){g.push(i/seg,2+j/sides);if(i<seg&&j<sides){const a=i*(sides+1)+j,b=a+sides+1;ix.push(a,a+1,b,a+1,b+1,b);}}
  const d=new Float32Array(list.flat()),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);const m=vao([[0,2,new Float32Array(g)],[1,4,b,1,12,0],[2,4,b,1,12,4],[3,4,b,1,12,8]],u32(ix));m.count=list.length;return m;}
// the lid curves again, for placing things on the unwrapped skin
const LX=-1.47,RX=1.07,lidU=x=>clamp((x-LX)/(RX-LX),0,1),bell=(u,a,b)=>{const m=a/(a+b);return Math.pow(max(u,1e-5),a)*Math.pow(max(1-u,1e-5),b)/(Math.pow(m,a)*Math.pow(1-m,b));};
const cantY=x=>{const u=(x-LX)/(RX-LX);return -.125+.17*ss(-.25,1.25,u)-.10*ss(1,1.9,u);},fLoJ=u=>bell(u,1.10,.84),upB=x=>cantY(x)-fLoJ(lidU(x))*.37,loB=x=>cantY(x)-fLoJ(lidU(x))*.52,crJ=x=>cantY(x)+.02+bell(clamp((x+1.62)/3.2,0,1),.52,.50)*.68;
const lidNear=(x,y)=>(y>upB(x)?ss(.80,.34,y-upB(x)):ss(.62,.12,loB(x)-y))*ss(-1.92,-1.45,x)*ss(1.80,1.22,x);
const gapU=x=>{const u=lidU(x);return bell(u,.86,.76)*.425+fLoJ(u)*.37;}; // skin that hides in the fold is left out of the map
function lashes(seed){
  const R=rng(seed),L=[],W=RX-LX,N=()=>(R()+R()+R()-1.5)/1.5;
  // lashes stand in untidy groups whose tips lean together; neighbouring groups cross, some spots stay bare, no two are alike
  const row=(side,n,u0,u1,o)=>{let u=u0;const step=(u1-u0)/n;
    while(u<u1){const big=R(),m=big<.22?1:big<.55?2+floor(R()*2):3+floor(R()*4),cu=min(u+m*step*.5,u1),cx=LX+cu*W,ln=o.len(cu)*(.80+.36*R()),lean=o.lean(cx)+N()*o.wild,tx=cx+Math.sin(lean)*ln*.62,curl=N()*.24,lift=N()*.16,tight=.45+.55*R();
      for(let i=0;i<m&&u<u1;i++){u+=step*(.35+1.3*R());const x=LX+u*W,l=ln*(i&&R()<.18?.45+.25*R():.78+.30*R()),y0=o.lean(x)*.45+N()*.14,odd=R()<.12?N()*.55:0;
        // extra lean that carries this tip to where the group meets
        const want=Math.asin(clamp((tx-x)/(l*.62),-.92,.92)),y1=clamp(mix(lean*1.1-y0+N()*.3,(want-y0)*1.75,tight)+odd,-1.5,1.5);
        L.push([x,side,o.band*R()*(.35+.65*R()),l,o.a0+lift+N()*.16,o.a1+curl+N()*.13+odd*.4,y0,y1,o.rad*(.74+.46*Math.sqrt(R())),R()*6.28,R(),N()*.10]);}
      if(R()<o.bare)u+=step*(1+2.2*R());}};
  row(1,118,.080,.985,{len:u=>.70*(.34+.70*ss(.02,.55,u)-.12*ss(.88,1,u)),rad:.00425,a0:-.40,a1:1.34,lean:x=>(x+.30)*.62,wild:.20,band:.062,bare:.16});
  row(1,38,.10,.975,{len:u=>.44*(.34+.66*ss(.02,.55,u)),rad:.0031,a0:-.20,a1:1.20,lean:x=>(x+.30)*.55,wild:.34,band:.080,bare:.40});
  row(-1,66,.17,.965,{len:u=>.43*(.40+.62*ss(.03,.6,u)-.10*ss(.9,1,u)),rad:.0034,a0:.02,a1:1.30,lean:x=>(x+.22)*.62,wild:.26,band:.055,bare:.34});
  row(-1,20,.22,.94,{len:u=>.25*(.5+.5*ss(.05,.6,u)),rad:.0025,a0:.10,a1:1.05,lean:x=>(x+.22)*.5,wild:.40,band:.070,bare:.5});
  return L;
}
// ---------- vessels: branching random walks turned into ribbons ----------
function ribbons(paths,wm=0){const a=[];
  for(let p of paths){if(wm)p=p.map(P=>P.w<wm?{...P,k:P.k*P.w/wm,w:wm}:P);for(let i=0;i<p.length-1;i++){const A=p[i],B=p[i+1],P0=p[max(i-1,0)],P3=p[min(i+2,p.length-1)];
    let n0=[A.y-B.y+P0.y-A.y,B.x-A.x+A.x-P0.x],n1=[A.y-B.y+B.y-P3.y,B.x-A.x+P3.x-B.x];const l0=hypot(...n0)||1,l1=hypot(...n1)||1;n0=[n0[0]/l0*A.w,n0[1]/l0*A.w];n1=[n1[0]/l1*B.w,n1[1]/l1*B.w];
    const v=(P,n,s,k)=>a.push(P.x+n[0]*s,P.y+n[1]*s,s,k,P.e||0,0);
    v(A,n0,-1,A.k);v(A,n0,1,A.k);v(B,n1,-1,B.k);v(A,n0,1,A.k);v(B,n1,1,B.k);v(B,n1,-1,B.k);}}
  const d=new Float32Array(a),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);
  const m=vao([[0,4,b,0,6,0],[1,2,b,0,6,4]]);m.n=d.length/6;m.b=b;return m;}
function grow(R,out,x,y,a,w,k,o,depth=0){
  const p=[],kids=[],me=o.occ&&{},cell=(x,y)=>floor(x*o.oq)*8192+floor(y*o.oq);let da=0,steps=o.steps*(.6+.8*R())*(o.short?.62**depth:1),f=R()*9;
  for(let i=0;i<steps;i++){if(o.occ){const c=cell(x,y);let hit=false;if(i>(depth?14:3)&&!(o.clear&&o.clear(x,y)))for(const [u,v] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const z=o.occ.get(cell(x+u/o.oq*.7,y+v/o.oq*.7));if(z&&z!==me)hit=true;}if(hit)break;if(!o.occ.has(c))o.occ.set(c,me);}
    p.push({x,y,w:max(w,o.minw),k:k*min(1,w/o.minw)*min(1,(steps-i)/10)});
    da+=(R()-.5)*o.kink;da*=.80;const t=o.dir(x,y,a);a+=da+t+sin(i*.55+f)*o.wave;x+=cos(a)*o.ds;y+=sin(a)*o.ds;w*=o.taper;
    if(o.stop(x,y))break;
    if(depth<o.depth&&R()<o.branch){const q=[R,out,x,y,a+(R()<.5?-1:1)*(.45+.5*R()),w*(.55+.3*R()),k,o,depth+1];if(o.later){if(i>5)kids.push(q);}else grow(...q);}}
  if(o.fadeIn&&!depth)for(let i=0;i<5&&i<p.length;i++)p[i].k*=i/5;
  if(o.occ&&p.length<(depth?7:o.minp||4))return;if(o.later)o.later.push(...kids);const n=min(12,p.length>>1);for(let i=0;i<n;i++){const q=p[p.length-1-i],t=(i+.3)/n;q.k*=min(1,t*1.6);q.w*=.35+.65*sqrt(t);} // ends thin away instead of stopping
  if(p.length>2){p.sp=o.sp||1;out.push(p);}
}
const wrapA_=0,wrapA=d=>d-2*PI*Math.round(d/(2*PI));
function scleraVessels(seed){
  // a handful of trunks enter from the corners, fork, thin out and sink; most of the white stays clear.
  // real calibres: visible vessels 20 to 90 um across, arcades and capillaries 7 to 12
  const R=rng(seed),fine=[],deep=[],cap=[],mic=[],inward=g=>(x,y,a)=>wrapA(atan2(-y,-x)-a)*g,sg=()=>R()<.5?1:-.8;
  const trunk=(out,side,spread,r0,w,k,len,o)=>{const t=(side>0?0:PI)+(R()-.5)*spread;grow(R,out,cos(t)*r0,sin(t)*r0,t+PI+(R()-.5)*.35,w,k,{ds:.0100,kink:.25,wave:.105,taper:.985,minw:.0005,branch:.055,depth:3,short:1,steps:len,dir:inward(.022),stop:(x,y)=>hypot(x,y)<.555,sp:sg(),...o});};
  for(const [s,n] of [[1,5],[-1,6]])for(let i=0;i<n;i++)trunk(fine,s,1.15,1.42+.2*R(),.0042*(.5+.8*R()),.62+.38*R(),66+44*R(),{});
  for(let i=0;i<7;i++)trunk(fine,R()<.5?1:-1,3.2,1.40,.0027,.6,64,{});
  for(let i=0;i<9;i++)trunk(deep,R()<.5?1:-1,2.6,1.5,.0095*(.5+R()),.62,70,{kink:.08,wave:.02,minw:.003,branch:.03,depth:2});
  for(let i=0;i<190;i++){const s=R()<.5?0:PI,t=s+(R()+R()-1)*1.0,r=.70+R()*.80;grow(R,cap,cos(t)*r,sin(t)*r,t+PI+(R()-.5)*2.2,.0011*(.6+R()),.45+.5*R()*ss(.7,1.2,r),{steps:32,ds:.0070,kink:.36,wave:.17,taper:.985,minw:.0005,branch:.07,depth:1,short:1,sp:sg(),dir:inward(.02),stop:(x,y)=>hypot(x,y)<.535});}
  // marginal arcades: hairpin loops that feed the edge of the cornea
  for(let i=0;i<330;i++){const t=i/330*2*PI+R()*.012,r0=.560+.018*R(),r1=.497+.018*R(),w=.0022+.0035*R(),b=(R()-.5)*.03,p=[],m=11;for(let j=0;j<=2*m;j++){const u=j<=m?j/m:2-j/m,sd=(j-m)/m,r=r0+(r1-r0)*(1-(1-u)**1.6),a=t+b*u+(w*sd*(1-.0*u))/r+.0016*sin(j*1.7+i);p.push({x:cos(a)*r,y:sin(a)*r,w:.00036+.00012*R(),k:.75});}p.sp=1;cap.push(p);}
  // the capillary net between the visible vessels
  for(let i=0;i<1700;i++){const t=R()*2*PI,r=.55+.62*sqrt(R());grow(R,mic,cos(t)*r,sin(t)*r,R()*6.28,.00030+.00014*R(),.62+.3*R(),{steps:44,ds:.0034,kink:.42,wave:.16,taper:1,minw:.0002,branch:.05,depth:1,short:1,sp:sg(),dir:()=>0,stop:(x,y)=>hypot(x,y)<.545});}
  return [[deep,[0,1,0,0],1.1],[fine,[1,0,0,0],1.1],[cap,[0,0,1,0],1.1],[mic,[0,0,0,1],0]];
}
function skinVessels(seed){
  const R=rng(seed),a=[],b=[];const o={steps:60,ds:.014,kink:.40,wave:.12,taper:.985,minw:.0016,branch:.07,depth:2,dir:()=>0,stop:()=>false};
  for(let i=0;i<34;i++){const x=-1.35+2.5*R(),u=(x+1.47)/2.64,up=R()<.55,y=up?-.42*4*u*(1-u)*.8+.02+.75*R():-.62*4*u*(1-u)*.85-.12-.45*R();grow(R,a,x,y,R()*6.28,.0026*(.6+R()),.55,o);}
  for(let i=0;i<16;i++){const x=-1.3+2.4*R(),y=(R()<.6?.05+.6*R():-.75-.4*R());grow(R,b,x,y,(R()<.5?0:PI)+(R()-.5)*1.6,.016*(.6+R()),.6,{...o,steps:70,ds:.02,kink:.16,wave:.03,minw:.006});}
  return [[a,[1,0,0,0]],[b,[0,1,0,0]]];
}
function fundusVessels(seed){
  // central artery and vein split at the disc into four arcades; arteries about 100 um, veins 130, both thinning to capillaries
  const R=rng(seed),art=[],ven=[],mic=[],oA=new Map(),oV=new Map(),later=[];const dx=-.262,dy=.030,mx=.100,my=-.012;
  for(const [out,w0,off,sp] of [[art,.0044,.0,1],[ven,.0058,.14,-.8]])
    for(const [a0,q] of [[1.15,1],[-1.15,1],[2.25,.8],[-2.25,.8],[.55,.36],[-.50,.36],[2.95,.4],[-2.85,.34]]){
      const a=a0+off*(a0>0?1:-1)+(R()-.5)*.14;
      // temporal vessels arc around the macula; everything else fans outward
      const dir=(x,y,h)=>{const ux=x-mx,uy=y-my,r=hypot(ux,uy);if(x<dx+.05&&abs(a0)>2)return wrapA(atan2(y-dy,x-dx)-h)*.035;
        const side=y>dy?1:-1,tan=atan2(uy,ux)-side*PI/2,out=atan2(uy,ux),k=clamp((.36-r)/.25,-1,1);return wrapA(tan+side*k*.75-h)*(r<.18?.20:.055)+(r<.15?wrapA(out-h)*.05:0);};
grow(R,out,dx-.006+cos(a)*.004,dy+sin(a)*.004,a,w0*q,.95,{fadeIn:1,later,clear:(x,y)=>hypot(x-dx,y-dy)<.095,steps:150,ds:.0085,kink:.10,wave:.034,taper:.986,minw:.00055,branch:.060,depth:3,short:1,sp,occ:out===art?oA:oV,oq:42,dir,stop:(x,y)=>hypot(x,y)>1||hypot(x-mx,y-my)<.052||x>.34&&abs(y-my)<.05});}
  while(later.length)grow(...later.shift()); // side branches fill what the main arcades leave free
  // small branches run in from the arcades toward the fovea and stop at the capillary-free zone, half a millimetre across
  for(let i=0;i<30;i++){const t=i/30*2*PI+R()*.12;if(abs(wrapA(t-PI))<.35)continue;const r=.125+.05*R();grow(R,i%2?art:ven,mx+cos(t)*r,my+sin(t)*r,t+PI+(R()-.5)*.5,.0011,.9,{fadeIn:1,minp:16,later,steps:44,ds:.0042,kink:.17,wave:.05,taper:.972,minw:.00034,branch:.07,depth:2,short:1,sp:i%2?1:-.8,occ:i%2?oA:oV,oq:110,dir:(x,y,h)=>wrapA(atan2(my-y,mx-x)-h)*.07,stop:(x,y)=>hypot(x-mx,y-my)<.0235});}
  while(later.length)grow(...later.shift());
  const faz=a=>1+.08*sin(a*3+1)+.06*sin(a*7);
  {const p=[];for(let j=0;j<=150;j++){const a=j/150*2*PI,r=.0212*(faz(a)+.03*sin(a*17));p.push({x:mx+cos(a)*r,y:my+sin(a)*r,w:.00034,k:.9});}p.sp=1;mic.push(p);}
  // the capillary bed is a mesh of small polygons, about 80 um across near the centre
  {const A=.0068,node=(i,j,q)=>{const r=rng(i*7919+j*104729+q*31+5),x=(i+j*.5+(q?.5:0))*A,y=(j*.866+(q?.289:0))*A;r();return [x+(r()-.5)*A*.62,y+(r()-.5)*A*.62];};
    for(let j=-58;j<=58;j++)for(let i=-80;i<=80;i++){const n=node(i,j,0);if(hypot(...n)>.335)continue;for(const [u,v] of [[0,0],[-1,0],[0,-1]]){if(R()<.13)continue;const m=node(i+u,j+v,1);if([n,m].some(q=>hypot(...q)<.0215*faz(atan2(q[1],q[0]))))continue;
      const dx=m[0]-n[0],dy=m[1]-n[1],b=(R()-.5)*.55,c=(R()-.5)*.4,w=.00028+.00013*R(),k=.62+.38*R(),p=[];for(let s=0;s<=6;s++){const t=s/6,e=b*sin(PI*t)+c*sin(2*PI*t);p.push({x:mx+n[0]+dx*t-dy*e,y:my+n[1]+dy*t+dx*e,w,k});}p.sp=R()<.5?1:-1;mic.push(p);}}}
  return [[art,[1,0,0,0],1.1],[ven,[0,1,0,0],1.1],[mic,[0,0,1,0],.0]];
}
// ---------- the same vessels again for one window: only what falls inside, redrawn as smooth curves around the window's own centre ----------
function prep(sets){const L=[];for(const [paths,m,b] of sets)for(const p of paths){const n=p.length,x=new Float64Array(n),y=new Float64Array(n),w=new Float32Array(n),k=new Float32Array(n),e=new Float64Array(n);let a=1e9,c=1e9,d=-1e9,f=-1e9,l=0;
    for(let i=0;i<n;i++){x[i]=p[i].x;y[i]=p[i].y;w[i]=p[i].w;k[i]=p[i].k;if(i)l+=hypot(x[i]-x[i-1],y[i]-y[i-1]);e[i]=l;a=min(a,x[i]);c=min(c,y[i]);d=max(d,x[i]);f=max(f,y[i]);}L.push({n,x,y,w,k,e,m,mic:!b,sp:p.sp||1,b:[a,c,d,f]});}return L;}
const RB={a:new Float32Array(8*6*24000),n:0,b:null,v:null};
function ribWin(list,r,tx,draw){ // r: centre and half size in vessel units; tx: one texel
  if(!RB.b){RB.b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,RB.b);gl.bufferData(gl.ARRAY_BUFFER,RB.a.byteLength,gl.DYNAMIC_DRAW);RB.v=vao([[0,4,RB.b,0,8,0],[1,4,RB.b,0,8,4]]);}
  const A=RB.a,X=1.10,PER=.02;let cur=null;const flush=()=>{if(RB.n){gl.bindBuffer(gl.ARRAY_BUFFER,RB.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,A.subarray(0,RB.n));gl.bindVertexArray(RB.v.v);draw(cur,RB.n/8);RB.n=0;}};
  const q=new Float64Array(8),q2=new Float64Array(8),put=(z,s)=>{const o=RB.n;A[o]=(z[0]+z[2]*z[4]*s)/r.hx;A[o+1]=(z[1]+z[3]*z[4]*s)/r.hy;A[o+2]=s;A[o+3]=z[5];A[o+4]=z[6];A[o+5]=z[7];A[o+6]=0;A[o+7]=0;RB.n+=8;};
  for(const p of list){if(p.mic&&r.hx>.16)continue;const b=p.b,mg=.02;if(b[0]>r.x+r.hx+mg||b[2]<r.x-r.hx-mg||b[1]>r.y+r.hy+mg||b[3]<r.y-r.hy-mg)continue;if(p.m!==cur){flush();cur=p.m;}
    const {x,y,w,k,e,n}=p;let e0=null;
    for(let i=0;i<n-1;i++){const W=max(w[i],w[i+1])*1.4;if(min(x[i],x[i+1])-W>r.x+r.hx+.004||max(x[i],x[i+1])+W<r.x-r.hx-.004||min(y[i],y[i+1])-W>r.y+r.hy+.004||max(y[i],y[i+1])+W<r.y-r.hy-.004)continue;
      if(e0===null)e0=Math.round(e[i]/PER)*PER;const a=max(i-1,0),d=min(i+2,n-1),len=hypot(x[i+1]-x[i],y[i+1]-y[i]),m=clamp(Math.ceil(len/(r.hx*.045)),2,40);
      const at=(t,z)=>{const t2=t*t,t3=t2*t,h=(u)=>.5*(2*u[i]+(u[i+1]-u[a])*t+(2*u[a]-5*u[i]+4*u[i+1]-u[d])*t2+(3*u[i]-u[a]-3*u[i+1]+u[d])*t3),g=u=>.5*((u[i+1]-u[a])+2*(2*u[a]-5*u[i]+4*u[i+1]-u[d])*t+3*(3*u[i]-u[a]-3*u[i+1]+u[d])*t2),gx=g(x),gy=g(y),l=hypot(gx,gy)||1,ww=w[i]+(w[i+1]-w[i])*t,wm=max(ww,tx*.55);z[0]=h(x)-r.x;z[1]=h(y)-r.y;z[2]=-gy/l;z[3]=gx/l;z[4]=wm;z[5]=(k[i]+(k[i+1]-k[i])*t)*ww/wm;z[6]=e[i]+len*t-e0;z[7]=ww;};
      at(0,q);for(let j=1;j<=m;j++){at(j/m,q2);if(RB.n+48>A.length)flush();const o=RB.n;put(q,-X);put(q,X);put(q2,-X);put(q,X);put(q2,X);put(q2,-X);for(let c=0;c<6;c++)A[o+c*8+6]=p.sp;q.set(q2);}}}
  flush();}

// ---------- staged detail: sharp maps that follow the view ----------
// The coarse maps cover everything. Whatever is on screen is drawn again into a window the size of the view, at the scale of the view,
// from the same strokes and formulas plus whatever becomes visible at that size. A few steps per frame, then it fades in over the last one.
const WIN={};let WA=2;
// as many texels as the view has drawn pixels, within what the card will hold
function winSize(cap){WA=Q.wa||clamp(W/H,1.2,2.4);const d=self.devicePixelRatio||1,full=max(W,Q.fixed?0:screen.width*d)*min(Q.max,2);let w=min(cap,Q.fixed?cap:max(1024,full*.9));w*=min(1,sqrt(16.2e6/(w*w/WA)));w=256*max(3,Math.round(w/256));return [w,2*Math.round(w/WA/2)];}
// try, and settle for less when the card runs out of room
function fit(cap,make){for(let i=0;i<4;i++){while(gl.getError());const [w,h]=winSize(cap),r=make(w,h);if(gl.getError()===0)return {...r,w,h};for(const k in r)gl.deleteTexture(r[k].t);cap=w*.72;}throw new Error('not enough graphics memory');}
function addWin(key,i,w,h,base,steps){WIN[key]={key,i,w,h,base,steps,ly:0,rect:[null,null],old:null,cur:null,fade:1,job:null,next:null};}
const fr=Math.fround;
// While the view is moving a quarter-size sketch is enough and takes a quarter of the time; the full drawing follows as soon as it rests.
function ask(d,box,moving,rest){ // box: centre and half size that must be covered
  if(!d||d.job||d.fade<1)return;const a=d.w/d.h,need=max(box.hx,box.hy*a),c=d.cur,out=S.zoomT<S.zoom-.002;
  const has=c&&abs(box.x-c.x)+box.hx<c.hx*.965&&abs(box.y-c.y)+box.hy<c.hy*.965,draft=moving||!rest&&!has;
  let hx=need*(draft?out?1.75:1.22:1.07),s=draft?.5:1;const lim=d.base*.80*d.w*s/2;if(hx>lim){hx=lim;if(hx<need*1.03)return;}
  const tx=2*hx/(d.w*s);if(has&&(draft?c.tx<tx*1.6:c.tx<tx*1.12))return;
  const r={x:fr(box.x),y:fr(box.y),hx:fr(hx),hy:fr(hx/a),tx,s};d.next=r;d.job=d.steps(r,1-d.ly);}
function runWin(dt,ms){let left=ms;
  for(const k in WIN){const d=WIN[k];
    if(d.job){gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);while(d.job.length&&left>0){const s=d.job.shift();s();left-=s.cost||1;}if(!d.job.length){d.job=null;d.old=d.cur;d.cur=d.next;d.ly=1-d.ly;d.fade=d.old?0:.02;}}
    else if(d.fade<1)d.fade=ms>1e6?1:min(1,d.fade+dt/(d.cur.s<1?.07:.16));
    const o=SLOT.w+d.i*8,p=(r,j)=>{F[o+j]=r?r.x:0;F[o+j+1]=r?r.y:0;F[o+j+2]=r?1/r.hx:0;F[o+j+3]=r?1/r.hy:0;};p(d.old,0);p(d.cur,4);
    F[SLOT.wa+d.i]=d.old&&d.fade<1?1:0;F[SLOT.wb+d.i]=d.cur?(d.ly?-1:1)*(1+d.fade):0;F[SLOT.wc+d.i]=d.old?d.old.s:1;F[SLOT.wd+d.i]=d.cur?d.cur.s:1;}
  return left;}
const busy=()=>Object.values(WIN).some(d=>d.job||d.fade<1);
// tiles of one big pass, each its own step
const tiled=(w,h,nx,ny,cost,fn)=>Array.from({length:nx*ny},(_,i)=>{const s=()=>{fn(i===0);const a=Math.ceil(w/nx),b=Math.ceil(h/ny);gl.enable(gl.SCISSOR_TEST);gl.scissor((i%nx)*a,floor(i/nx)*b,a,b);quad();gl.disable(gl.SCISSOR_TEST);};s.cost=cost;return s;});
// what is on screen? the scene drawn very small, writing map coordinates instead of light, read back without waiting
const PB={w:40,h:18,wait:null,buf:null,a:new Float32Array(40*18*4),b:new Float32Array(40*18*4),out:null,key:''};
function probeDraw(){
  if(!PB.f){PB.f=fbo([tex(PB.w,PB.h,gl.RGBA32F,0,1),tex(PB.w,PB.h,gl.RGBA32F,0,1)],tex(PB.w,PB.h,gl.DEPTH_COMPONENT24,0,1));PB.buf=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,PB.buf);gl.bufferData(gl.PIXEL_PACK_BUFFER,PB.w*PB.h*32,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
  into(PB.f);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  draw(mSkinLo,P.pSkin,{uPass:0});if(S.blink<.99)draw(mGlobe,P.pGlobe,{uPass:0,...T.eye});
  const read=(k,o)=>{gl.readBuffer(gl.COLOR_ATTACHMENT0+k);gl.readPixels(0,0,PB.w,PB.h,gl.RGBA,gl.FLOAT,o);};
  return read;}
function probeParse(){const sk=[],box={},add=(k,x,y)=>{const b=box[k]||(box[k]=[1e9,1e9,-1e9,-1e9,0]);b[0]=min(b[0],x);b[1]=min(b[1],y);b[2]=max(b[2],x);b[3]=max(b[3],y);b[4]++;};
  for(let i=0;i<PB.w*PB.h;i++){const a=PB.a,b=PB.b,j=i*4;if(a[j]===1)sk.push([a[j+1],a[j+2],hypot(i%PB.w/PB.w*2-1-S.px,floor(i/PB.w)/PB.h*2-1-S.py)]);else if(a[j]===2){if(a[j+3]>.004)add('E',a[j+1],a[j+2]);if(b[j]===3)add('I',b[j+1],b[j+2]);}}
  // folds hide skin, so the map can jump within one view: keep the piece the pointer is on
  if(sk.length){sk.sort((p,q)=>p[1]-q[1]);const lim=max(.02,vw()/max(W/H,1)*.45),near=sk.reduce((p,q)=>q[2]<p[2]?q:p);let i=sk.indexOf(near),j=i;while(i>0&&sk[i][1]-sk[i-1][1]<lim)i--;while(j<sk.length-1&&sk[j+1][1]-sk[j][1]<lim)j++;for(;i<=j;i++)add('S',sk[i][0],sk[i][1]);}
  const r={};for(const k in box){const b=box[k],hx=(b[2]-b[0])/2,hy=(b[3]-b[1])/2,px=vw()/PB.w*(k==='S'?1:.5);r[k]={x:(b[0]+b[2])/2,y:(b[1]+b[3])/2,hx:hx+px,hy:hy+px,n:b[4]};}return r;}
const vw=()=>2*camInfo.tx*7.2; // width of the view in units
function probe(sync){
  if(PB.wait){const s=sync?gl.clientWaitSync(PB.wait,gl.SYNC_FLUSH_COMMANDS_BIT,0):gl.clientWaitSync(PB.wait,0,0);if(s===gl.TIMEOUT_EXPIRED)return;gl.deleteSync(PB.wait);PB.wait=null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,PB.buf);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,PB.a);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,PB.w*PB.h*16,PB.b);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);PB.out=probeParse();return;}
  const key=[S.zoom,...S.pan,F[SLOT.cam],F[SLOT.cam+1],F[SLOT.gaze],F[SLOT.gaze+1],F[SLOT.lid],F[SLOT.lid+1],F[SLOT.lid+2]].map(x=>x.toPrecision(5)).join();if(key===PB.key&&!sync)return;PB.key=key;
  const read=probeDraw();if(sync){read(0,PB.a);read(1,PB.b);PB.out=probeParse();return;}
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER,PB.buf);read(0,0);read(1,PB.w*PB.h*16);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);PB.wait=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);}
let restT=0;
function windows(dt,sync){
  probe(sync);const b=PB.out,moving=!sync&&(abs(S.zoomT-S.zoom)>.02||S.panning||S.dive!==0);restT=moving?0:restT+dt;const rest=sync||restT>.10;
  // the retina and the white of the eye are never both in view up close, so they take turns with the same memory
  const ret=S.ret>.02&&S.z>5.5;if(ret!==PB.ret&&WIN.R){const d=WIN[PB.ret?'R':'E'];if(!d.job){Object.assign(d,{old:null,cur:null,fade:1});PB.ret=ret;}}
  if(b)for(const k of ['S','E','I'])if(b[k]&&WIN[k]&&b[k].n>1&&!(k==='E'&&(ret||PB.ret)))ask(WIN[k],b[k],moving,rest);
  if(WIN.R&&ret&&PB.ret)ask(WIN.R,THEME.retBox(),moving,rest);
  runWin(dt,sync?1e9:moving?9:5);}
// for stills and tests: finish everything now
function settleWin(){for(let i=0;i<3;i++){for(const k in WIN){WIN[k].fade=1;}setup();pushFrame();windows(0,true);runWin(0,1e9);runWin(0,1e9);pushFrame();}}
// drivers finish some shaders only when they are first used: use them all once while the still is up, so the first zoom does not stutter
async function warm(idle){const keep={...S,pan:[...S.pan],fc:[...S.fc],qc:[...S.qc]};
  for(const [x,y,z] of [[.02,0,9],[-.55,.02,9],[.36,.45,12]]){S.zoom=S.zoomT=Math.log(z);S.z=z;S.pan=[x+.17,y+.02];S.px=S.py=0;S.last=S.t;step(.004);S.pan=[x+.17,y+.02];setup();pushFrame();
    for(const k in WIN)Object.assign(WIN[k],{cur:null,old:null,job:null,fade:1});PB.key='';probe(true);const b=PB.out;for(const k in b)ask(WIN[k],b[k],true,false);if(S.ret>.02){Object.assign(WIN.E,{job:null});ask(WIN.R,THEME.retBox(),true,false);}runWin(0,1e9);await idle();pushFrame();render();await idle();}
  Object.assign(S,keep);for(const k in WIN)Object.assign(WIN[k],{cur:null,old:null,job:null,fade:1});PB.key='';PB.ret=false;}

// ---------- the eye itself ----------
const IRIS=[ // fibre, deep stroma, collarette, pigment, [collarette radius, spread, -, brightness], freckle amount
  {f:[.248,.246,.180],d:[.036,.040,.025],c:[.300,.168,.066],p:[.130,.055,.022],m:[.34,.20,0,1.10],s:1,n:'hazel'},
  {f:[.42,.52,.57],d:[.040,.080,.120],c:[.47,.315,.155],p:[.17,.080,.03],m:[.27,.19,0,1.05],s:.8,n:'storm blue, amber heart'},
  {f:[.66,.69,.70],d:[.12,.145,.17],c:[.62,.62,.58],p:[.15,.12,.10],m:[.22,.08,0,1.05],s:.3,n:'pale silver'},
  {f:[.36,.165,.060],d:[.070,.025,.010],c:[.50,.22,.06],p:[.06,.02,.008],m:[.45,.35,0,1.0],s:.5,n:'dark umber'},
  {f:[.33,.55,.38],d:[.025,.085,.070],c:[.66,.52,.18],p:[.20,.10,.03],m:[.34,.12,0,1.05],s:.6,n:'sea green'},
  {f:[.72,.40,.09],d:[.17,.050,.010],c:[.80,.55,.16],p:[.12,.03,.01],m:[.30,.30,0,1.05],s:.4,n:'wolf amber'},
  {f:[.50,.055,.040],d:[.095,.008,.010],c:[.74,.30,.12],p:[.05,.004,.004],m:[.26,.12,0,1.15],s:.2,n:'blood moon'}];
const IT={};
// the iris is thousands of strands in overlapping layers; drawn whole for the coarse map, or any small piece for a sharp one
function irisJobs(fC,fH,q,rr,um){const mp=fC.w*fC.h/15.7e6,L=[
    // deep, wide and soft first; finer and crisper toward the surface
    [420,.05,1.04,.0130,.10,.24,.055,-.06,.20,.42],[900,.04,1.04,.0075,.16,.34,.050,-.02,.30,.46],[260,.12,0,.0050,.20,.40,0,.06,.21,.34,1],[1500,.03,1.03,.0046,.26,.46,.042,.02,.50,.50],
    [1700,.10,1.02,.0034,.38,.62,.036,.06,.60,.52],[1100,.20,.98,.0042,.48,.74,.036,.10,.50,.55],[520,.24,.90,.0056,.58,.86,.040,.14,.44,.60],[150,.26,.78,.0082,.68,.92,.044,.18,.30,.55],
    [900,-.01,.34,.0044,.30,.52,.016,.0,.10,.50],[1500,-.01,.33,.0024,.42,.66,.014,.05,.12,.55],[420,.0,.36,.0036,.54,.78,.018,.10,.14,.60]];
  const ns=clamp(Math.ceil((min(rr[1],1.05)-max(rr[0],0))*(um<9?430:170)),26,um<9?300:149),deep=um<1.2,jobs=[],step=(f,c)=>{f.cost=c;jobs.push(f);};for(const h of [0,1]){const f=h?fH:fC,op=()=>{gl.enable(gl.BLEND);gl.blendEquation(h?gl.MAX:gl.FUNC_ADD);gl.blendFunc(gl.ONE,h?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);},U=IT.U;
    step(()=>{into(f);gl.disable(gl.BLEND);use(P.irisBg,{...U,uQ:q,uKind:[h,1]});quad();},1*mp);
    for(let i=0;i<L.length;i++)step(()=>{into(f);op();gl.bindVertexArray(emptyVAO);for(const [cnt,r0,r1,w,h0,h1,wan,b,j,o,k] of L.slice(i,i+1)){use(P.iris,{...U,uQ:q,uRr:rr,uUm:um,uRes2:[f.w,f.h,0,0],uC2:ns,uKind:[h,o],uA:[cnt,r0,r1,w],uB:[h0,h1,wan,b],uC:[j,k||0]});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*ns+2,cnt);}gl.blendEquation(gl.FUNC_ADD);gl.disable(gl.BLEND);},.4+L[i][0]*L[i][3]*.8*mp);}
  return jobs;}
let mLash,mFuzz,mLashMid,mLashHi,mFuzzHi;
const THEME={presets:IRIS.length,seed:41.7,axis:[-.085,.0],retBox:()=>({x:S.fc[0],y:S.fc[1],hx:S.fw[0]*1.04,hy:S.fw[1]*1.04}),frame:.80,dof:12,clickLight:true,key:[-.46,.50,.80],
  keyI:s=>3.0*(1+1.30*s.lamp)*(1+(calm?0:.03)*sin(s.t*.23)),keyC:()=>[1.,.992,.975],curI:s=>.34*(1+.9*s.lamp),curC:()=>[1.,.74,.50],
  programs:()=>({env:prog(VS_QUAD,FS_ENV),irisBg:prog(VS_QUAD,FS_IRISBG),iris:prog(VS_IRIS,FS_IRIS),irisN:prog(VS_QUAD,FS_IRISN),vein:prog(VS_VEIN,FS_VEIN),veinW:prog(VS_VEINW,FS_VEINW),conj:prog(VS_QUAD,FS_CONJ),fur:prog(VS_FUR,FS_FUR),pit:prog(VS_PIT,FS_PIT),
    skinH:prog(VS_QUAD,FS_SKINH),skinN:prog(VS_QUAD,FS_SKINN),fund:prog(VS_QUAD,FS_FUND),fuzz:prog(VS_FUZZ,LIGHT+FS_FUZZ),pSkin:prog(VS_SKIN,FS_PROBE),pGlobe:prog(VS_GLOBE,'#define PROBE\n'+LIGHT+FS_GLOBE)}),
  bakes(){
    const n=Q.skin,drop=(...x)=>x.forEach(t=>gl.deleteTexture(t.t)),blendMax=on=>{if(on){gl.enable(gl.BLEND);gl.blendEquation(gl.MAX);gl.blendFunc(gl.ONE,gl.ONE);}else{gl.blendEquation(gl.FUNC_ADD);gl.disable(gl.BLEND);}};
    const veins=(sets,size,s)=>{const t=tex(size,size,gl.RGBA8,1),f=fbo([t]);into(f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);blendMax(1);
      for(const [p,m,b] of sets){if(b===0)continue;const r=ribbons(p,(b||0)*1.75/s/size*(s>.9?.6:1));use(P.vein,{uM:m,uS:s});gl.bindVertexArray(r.v);gl.drawArrays(gl.TRIANGLES,0,r.n);gl.deleteBuffer(r.b);gl.deleteVertexArray(r.v);}
      blendMax(0);mips(t);gl.deleteFramebuffer(f.f);return t;};
    const strokes=(t,sets)=>{into(fbo([t]));gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);blendMax(1);gl.bindVertexArray(emptyVAO);for(const [c,off,jit,w,d,l,reg] of sets){use(P.fur,{uF:[c,off,jit,THEME.seed+off*3+w*900],uW1:[w,d,l,reg]});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,42,c);}blendMax(0);};
    let vs,vf,tF,tC;const R=rng(77),LL=lashes(21),pores=[],pit=[],fold=x=>crJ(x)-gapU(x);
    // pores: sparse and tiny on the lids, larger toward brow, nose and cheek; every lash has its follicle
    for(let i=0;i<11000;i++){const x=(R()-.5)*4.4,y=(R()-.5)*4.4,L=lidNear(x,y);if(R()>mix(.62,.16,L)||y>upB(x)-.05&&y<upB(x)+.09||y<loB(x)+.05&&y>loB(x)-.08&&abs(x+.2)<1.3)continue;
      const z=mix(.0026+.0052*R()*R(),.0016+.0014*R(),L)*(1+.35*ss(-.9,-1.9,x)+.25*ss(.6,1.4,y));pit.push([x,y,z,0,z*mix(.55,.35,L),z*.10,0,R()*6.28]);pores.push([x,y,L]);}
    for(const l of LL){const e=.026+l[2],s=l[1];pit.push([l[0],s>0?upB(l[0])+e:loB(l[0])-e,l[8]*2.6,0,l[8]*.9,l[8]*.75,1,R()*6.28]);}
    for(let i=0;i<9;i++){const x=(R()-.5)*3.6,y=(R()-.5)*1.7;if(lidNear(x,y)<.5)pit.push([x,y,.008+.009*R(),0,.0,.0032,1,R()*6]);}
    const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(pit.flat()),gl.STATIC_DRAW);const pv=vao([[0,4,pb,1,8,0],[1,4,pb,1,8,4]]);
    const pits=(f,q)=>{into(f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);use(P.pit,{uQ:q});gl.bindVertexArray(pv.v);gl.drawArraysInstanced(gl.TRIANGLES,0,6,pit.length);gl.disable(gl.BLEND);};
    const CF=370,cells=r=>{const x=r.x*CF,y=r.y*CF;return [floor(x),floor(y),x-floor(x),y-floor(y)];};
    return [
      ()=>{T.env=tex(Q.env,Q.env,gl.RGBA16F,1);into(fbo([T.env]));use(P.env,{});quad();mips(T.env);T.mir=tex(Q.mir,Q.mir,gl.RGBA16F,1);T.mirF=fbo([T.mir],tex(Q.mir,Q.mir,gl.DEPTH_COMPONENT24,0,1));},
      ()=>{const sv=scleraVessels(17);T.eye={tVe:veins(sv,Q.vein,1/1.75)};
        // sharp maps for the eyeball share two stacks: detail (16 bit) and colour (8 bit); flow needs full precision
        const {w,h,N,A,G}=fit(Q.wing,(w,h)=>({N:texArr(w,h,6,gl.RGBA16F),A:texArr(w,h,4,gl.RGBA8),G:texArr(w>>1,h>>1,2,F32L?gl.RGBA32F:gl.RGBA16F)}));Object.assign(T.eye,{tGN:N,tGA:A,tGF:G});
        const fV=[0,1].map(i=>layer([A,i])),fF=[0,1].map(i=>layer([G,i])),fD=[0,1].map(i=>layer([N,i])),sL=prep(sv);
        const part=(f,r)=>{into(f);gl.viewport(0,0,f.w*r.s,f.h*r.s);};
        const blood=(list,r,tx,ly,um)=>()=>{for(const f of [fV[ly],fF[ly]]){part(f,r);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
          ribWin(list,r,tx,(m,n)=>{part(fV[ly],r);blendMax(1);use(P.veinW,{uM:m,uKind:0});gl.drawArrays(gl.TRIANGLES,0,n);blendMax(0);if(um<4){part(fF[ly],r);use(P.veinW,{uM:m,uKind:1});gl.drawArrays(gl.TRIANGLES,0,n);}});};
        addWin('E',1,w,h,1/Q.vein,(r,ly)=>{const um=r.tx*42000;return [blood(sL,{x:(r.x-.5)*3.5,y:(r.y-.5)*3.5,hx:r.hx*3.5,hy:r.hy*3.5,s:r.s},r.tx*3.5,ly,um),...tiled(w*r.s,h*r.s,r.s<1?2:4,2,r.s<1?1.7:3.6,()=>{part(fD[ly],r);use(P.conj,{uQ:[r.x,r.y,r.hx,r.hy],uUm:um,uTexN:[w*r.s,h*r.s]});})];});
        const fL=prep(fundusVessels(3));
        addWin('R',3,w,h,2/(Q.fund||2048),(r,ly)=>{const um=r.tx*12000;return [blood(fL,r,r.tx,ly,um),...tiled(w*r.s,h*r.s,r.s<1?3:6,r.s<1?2:4,r.s<1?3.4:3.4,()=>{part(fD[ly],r);use(P.fund,{tV:T.eye.tFu,uQ:[r.x,r.y,r.hx,r.hy],uUm:um,uWin:1});})];});
        const tmp=[1,2].map(k=>{const W=w/k,H_=h/k,wC=tex(W,H_,gl.RGBA8,0),wH=tex(W,H_,F32B?gl.R32F:gl.R16F,1);return {w:W,h:H_,wC,wH,fC:fbo([wC]),fH:fbo([wH])};}),fI=[0,1].map(i=>layer([N,4+i],[A,2+i]));
        addWin('I',2,w,h,1/Q.iris,(r,ly)=>{const c=[2*r.x-1,2*r.y-1],q=[...c,2*r.hx,2*r.hy],dx=max(abs(c[0])-q[2],0),dy=max(abs(c[1])-q[3],0),far=hypot(abs(c[0])+q[2],abs(c[1])+q[3]),um=2*r.tx*5000,t=tmp[r.s<1?1:0],mp=t.w*t.h/15.7e6,near=hypot(dx,dy),half=near<.03?9:Math.atan(hypot(q[2],q[3])/max(hypot(...c),.05))+.42+.05/near;
          const jobs=irisJobs(t.fC,t.fH,q,[(near-.2)/.8-.02,(far-.2)/.8+.02,atan2(c[1],c[0]),half],um);
          return [...jobs,()=>mips(t.wH),...tiled(t.w,t.h,r.s<1?2:3,2,3.4*mp,()=>{into(fI[ly]);gl.viewport(0,0,t.w,t.h);use(P.irisN,{...IT.U,uQ:q,uUm:um,tH:t.wH,tC:t.wC});})];});},
      ()=>{vs=veins(skinVessels(5),n>>1,2/4.4);vf=veins(fundusVessels(3),Q.fund||2048,1);},
      ()=>{tF=tex(n,n,gl.R16F,0);const k=.0034; // half width, depth, length
        strokes(tF,[[13000,0,.40,.0030,k*.50,.15,0],[8000,1.02,.40,.0028,k*.36,.11,0],[8000,-1.02,.40,.0028,k*.36,.11,0],
          [26000,0,.45,.0024,k*.62,.17,1],[12000,1.57,.7,.0020,k*.40,.075,1]]);},
      ()=>{tC=tex(n>>1,n>>1,gl.R16F,0);strokes(tC,[[380,0,.22,.0070,.0032,.46,1],[40,0,.35,.0110,.0012,.60,0],[300,0,.50,.0048,.0012,.24,0],[46,0,.16,.0095,.0062,.62,2]]);},
      ()=>{const q=[0,0,2.2,2.2],tx=4.4/n,tP=tex(n,n,gl.RGBA16F,0),tH=tex(n,n,gl.R32F,1),tX=tex(n,n,gl.RGBA8,0);pits(fbo([tP]),q);into(fbo([tH,tX]));use(P.skinH,{tF,tC,tP,uQ:q,uTx:tx,uCl:[0,0,0,0]});quadT(n,n,Q.hq?8:4);mips(tH);
        const N=tex(n,n,gl.RGBA16F,1),a=tex(n,n,gl.RGBA8,1);into(fbo([N,a]));use(P.skinN,{tH,tX,tV:vs,tP,uQ:q,uTx:tx});quadT(n,n,Q.hq?8:4);mips(N);mips(a);drop(tH,tX,tP);
        T.skin={tN:N,tA:a};
        // the same drawing again, for a small piece at a time
        const {w,h,wP,wH,wX,wP2,wH2,wX2,wn,wa}=fit(Q.win,(w,h)=>({wP:tex(w>>1,h>>1,gl.RGBA16F,0),wH:tex(w,h,gl.R32F,1),wX:tex(w,h,gl.RGBA8,0),wP2:tex(w>>2,h>>2,gl.RGBA16F,0),wH2:tex(w>>1,h>>1,gl.R32F,1),wX2:tex(w>>1,h>>1,gl.RGBA8,0),wn:texArr(w,h,2,gl.RGBA16F),wa:texArr(w,h,2,gl.RGBA8)})),tmp=[[wP,wH,wX],[wP2,wH2,wX2]].map(([P,H,X])=>({P,H,X,w:H.w,h:H.h,fP:fbo([P]),fH:fbo([H,X])}));T.skin.tWN=wn;T.skin.tWA=wa;const fN=[0,1].map(i=>layer([T.skin.tWN,i],[T.skin.tWA,i]));
        addWin('S',0,w,h,4.4/n,(r,ly)=>{const d=r.s<1,t=tmp[d?1:0],q=[r.x,r.y,r.hx,r.hy],u={tF,tC,tP:t.P,uQ:q,uTx:r.tx,uCl:cells(r)};return [()=>pits(t.fP,q),...tiled(t.w,t.h,d?3:5,d?2:4,2.8,()=>{into(t.fH);use(P.skinH,u);}),()=>mips(t.H),...tiled(t.w,t.h,2,d?1:2,d?1:2,()=>{into(fN[ly]);gl.viewport(0,0,t.w,t.h);use(P.skinN,{tH:t.H,tX:t.X,tV:vs,tP:t.P,uQ:q,uTx:r.tx});})];});},
      ()=>{const t=tex(Q.fund||2048,Q.fund||2048,gl.RGBA16F,1);into(fbo([t]));use(P.fund,{tV:vf,uQ:[0,0,1,1],uUm:24000/(Q.fund||2048),uWin:0});quad();mips(t);T.eye.tFu=t;drop(vf);},
      ()=>{const f=[]; // vellus hair rises out of some of the pores
        for(const [x,y,L] of pores){if(R()>.42||abs(x)>2.15)continue;let s,b;if(y>fold(x)+.02){s=1;const t=(y-fold(x))/(2.7-crJ(x));b=(-.25+sqrt(.0625+3*t))/1.5;}else if(y>upB(x)){if(abs(x+.2)>1.1)continue;s=0;b=y-upB(x);}else{s=2;const e=loB(x)-y;if(e<.10)continue;const t=(e-.056)/(2.7+loB(x)-.056);b=.22+.78*(-.3+sqrt(.09+2.8*t))/1.4;}
          const dn=s===2?-1:1,a=(x>-.15?0:PI)+(x>-.15?1:-1)*dn*(.35+.7*R())*(s===1?.6:1);f.push([x,b,s,(.035+.075*R()*R())*mix(1,.6,L),a+(R()-.5)*.5,.35+.5*R(),R()*6.28,R(),0,0,0,0]);}
        mFuzz=hairMesh(f,6);mFuzzHi=hairMesh(f,24);mLash=hairMesh(LL,26);mLashMid=tubeMesh(LL,Q.hq?34:26,Q.hq?8:6);mLashHi=tubeMesh(LL,76,14);}];
  },
  iris(i,seed){
    const c=IRIS[i],R=rng(floor(seed*977)),n=Q.iris;
    if(!IT.h){IT.c=tex(n,n,gl.RGBA8,0);IT.h=tex(n,n,gl.R16F,1);IT.fc=fbo([IT.c]);IT.fh=fbo([IT.h]);IT.n=tex(n,n,gl.RGBA16F,1);IT.a=tex(n,n,gl.RGBA8,1);IT.g=fbo([IT.n,IT.a]);}
    // crypts crowd one or two sectors and vary from pinholes to wide lozenges
    const cr=new Float32Array(120),s0=R()*6.28;for(let k=0;k<30;k++){const near=k<13,r=near?.33+.17*R():.55+.27*R(),big=R();cr.set([s0+(R()<.6?(R()-.5)*3.4:R()*6.283),r,near?.010+.075*big*big*big:.005+.022*R(),near?.05+.13*R():.05+.08*R()],k*4);}
    const sp=new Float32Array(32);for(let k=0;k<8;k++){const a=R()*6.283,r=.42+.50*R();sp.set([cos(a)*r,sin(a)*r,.008+.026*R()*R(),R()<c.s*.7?.45+.35*R():0],k*4);}
    const U={uCr:cr,uSeed:seed%50,uFib:c.f,uDeep:c.d,uCol:c.c,uPig:c.p,uMix:[c.m[0],c.m[1],n,c.m[3]]};
    IT.U={...U,uSpot:sp};gl.disable(gl.DEPTH_TEST);const q=[0,0,1,1],um=10000/n;
    for(const j of irisJobs(IT.fc,IT.fh,q,[-.3,1.1,0,9],um))j();
    mips(IT.h);into(IT.g);use(P.irisN,{...IT.U,uQ:q,uUm:um,tH:IT.h,tC:IT.c});quad();mips(IT.n);mips(IT.a);if(WIN.I)Object.assign(WIN.I,{old:null,cur:null,job:null,fade:1});T.eye.tIC=IT.a;T.eye.tIN=IT.n;},
  // a quiet room, a pulse, wet lids
  holdF:46,holdV:.0,holdTone(c,o,g,out){o.type='sawtooth';const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=190;o.connect(f).connect(g).connect(out);},
  drone(c,out,noise){const s=c.createBufferSource(),b=c.createBiquadFilter(),g=c.createGain();s.buffer=noise;s.loop=true;b.type='lowpass';b.frequency.value=240;g.gain.value=.030;s.connect(b).connect(g).connect(out);s.start();},
  sBlink(t,h){h(900,.8,.07,.030,.012,420);},sMove(){},sPoke(t,h){h(700,1,.10,.018,.01,400);},sChange(t,h){h(180,.7,.9,.05,.10,60);}
};

// ---------- sound: starts on the first click, M mutes ----------
const AU=(()=>{let c,out,on=true,hum,humG,noise;
  const env=(g,t,a,d,v)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d);};
  const tone=(f0,f1,d,v,type='sine',a=.004)=>{if(!c||!on)return;const t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(max(f1,1),t+d);env(g,t,a,d,v);o.connect(g).connect(out);o.start(t);o.stop(t+a+d+.05);};
  const hiss=(f,q,d,v,a=.01,f1=f)=>{if(!c||!on)return;const t=c.currentTime,s=c.createBufferSource(),b=c.createBiquadFilter(),g=c.createGain();s.buffer=noise;s.loop=true;b.type='bandpass';b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(f1,t+a+d);b.Q.value=q;env(g,t,a,d,v);s.connect(b).connect(g).connect(out);s.start(t,random());s.stop(t+a+d+.05);};
  return {start(){if(c)return;try{c=new (self.AudioContext||self.webkitAudioContext)();}catch{return;}
      out=c.createGain();out.gain.value=0;const comp=c.createDynamicsCompressor();out.connect(comp).connect(c.destination);out.gain.linearRampToValueAtTime(.8,c.currentTime+3);
      noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=random()*2-1;
      THEME.drone(c,out,noise);hum=c.createOscillator();humG=c.createGain();humG.gain.value=0;THEME.holdTone(c,hum,humG,out);hum.start();
      setInterval(()=>{if(humG)humG.gain.setTargetAtTime(S.hold*THEME.holdV,c.currentTime,.08);hum.frequency.setTargetAtTime(THEME.holdF*(1+.5*S.hold+.6*S.zm),c.currentTime,.1);},60);c.resume?.();},
    mute(){on=!on;if(out)out.gain.setTargetAtTime(on?.8:0,c.currentTime,.1);},
    beat(){const v=.16+.5*S.irr+.22*S.hold;tone(62,38,.13,v);setTimeout(()=>tone(54,34,.12,v*.6),150);},
    blink(){THEME.sBlink(tone,hiss);},move(e){THEME.sMove(tone,hiss,e);},poke(){THEME.sPoke(tone,hiss);},change(){THEME.sChange(tone,hiss);}};
})();

// ---------- programs ----------
const P={
  skin:prog(VS_SKIN,LIGHT+FS_SKIN),floor:prog(VS_FLOOR,'#define FLOOR\n'+LIGHT+FS_GLOBE),lash:prog(VS_LASH,LIGHT+FS_LASH),globe:prog(VS_GLOBE,LIGHT+FS_GLOBE),
  mSkin:prog(VS_MSKIN,FS_MSKIN),mLash:prog(VS_LASH,FS_MLASH),sssd:prog(VS_QUAD,FS_SSSD),sss:prog(VS_QUAD,FS_SSS),sssb:prog(VS_QUAD,FS_SSSB),
  sSkin:prog(VS_SKIN,'void main(){}'),sLash:prog(VS_LASH,'void main(){}'),
  smin:prog(VS_QUAD,FS_SMIN),coc:prog(VS_QUAD,FS_COC),dof:prog(VS_QUAD,FS_DOF),fill:prog(VS_QUAD,FS_FILL),film:prog(VS_QUAD,FS_FILM),
  ...THEME.programs()
};
// ---------- render targets ----------
const shK=tex(Q.shadow,Q.shadow,gl.DEPTH_COMPONENT24,0,1),shC=tex(min(2048,Q.shadow),min(2048,Q.shadow),gl.DEPTH_COMPONENT24,0,1),fK=fbo([],shK),fC=fbo([],shC);
const cells=()=>{const a=tex(512,512,gl.R32F,0,1),b=tex(128,128,gl.R32F,0,1);return {a,b,fa:fbo([a]),fb:fbo([b])};},cK=cells(),cC=cells();
const T={};let RT=null,scale=1;
function targets(){
  const w=max(2,Math.round(cv.width*scale)),h=max(2,Math.round(cv.height*scale));if(RT&&RT.w===w&&RT.h===h)return;
  if(RT)for(const k of RT.kill)k();
  const kill=[],tx=(...a)=>{const t=tex(...a);kill.push(()=>gl.deleteTexture(t.t));return t;},fb=c=>{const f=fbo(c);kill.push(()=>gl.deleteFramebuffer(f.f));return f;};
  const ms=gl.createFramebuffer(),rc=gl.createRenderbuffer(),rd=gl.createRenderbuffer();kill.push(()=>{gl.deleteFramebuffer(ms);gl.deleteRenderbuffer(rc);gl.deleteRenderbuffer(rd);});
  const n=min(scale>2.01?2:Q.msaa||4,(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[0])[0]||0);
  gl.bindRenderbuffer(gl.RENDERBUFFER,rc);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA16F,w,h);
  gl.bindRenderbuffer(gl.RENDERBUFFER,rd);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,ms);const r2=gl.createRenderbuffer();kill.push(()=>gl.deleteRenderbuffer(r2));gl.bindRenderbuffer(gl.RENDERBUFFER,r2);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA16F,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rc);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.RENDERBUFFER,r2);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rd);
  const hw=max(1,w>>1),hh=max(1,h>>1),R=gl.RGBA16F;
  RT={w,h,kill,ms:{f:ms,w,h},s:fb([tx(w,h,R)]),df:fb([tx(w,h,R)]),m:fb([tx(w,h,R)]),c:fb([tx(hw,hh,R)]),k:fb([tx(hw,hh,R)]),d:fb([tx(hw,hh,R)]),e:fb([tx(hw,hh,R)]),b:[],u:[]};
  // scattering pyramid, one texture with hand-filtered levels
  RT.dc=tx(hw,hh,R,1);gl.bindTexture(gl.TEXTURE_2D,RT.dc.t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);RT.df_=[];RT.nl=min(8,floor(Math.log2(max(hw,hh)))+1);
  for(let i=0;i<RT.nl;i++){const f=gl.createFramebuffer();kill.push(()=>gl.deleteFramebuffer(f));gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,RT.dc.t,i);RT.df_.push({f,w:max(1,hw>>i),h:max(1,hh>>i)});}
}
let W=0,H=0;
function resize(){const d=Q.dpr||self.devicePixelRatio||1,r=cv.getBoundingClientRect();const w=max(1,Math.round((r.width||innerWidth)*d)),h=max(1,Math.round((r.height||innerHeight)*d));
  if(w!==W||h!==H){W=cv.width=w;H=cv.height=h;}}
addEventListener('resize',resize);

// ---------- state ----------
const S={t:0,frame:0,yaw:0,pit:0,sac:null,lastSac:0,micro:0,mx:0,my:0,drift:[0,0],
  pupil:.17,pv:0,light:.3,hold:0,irr:.06,wet:.15,startle:0,squint:0,sleep:0,arouse:0,beat:0,beatT:0,
  zoom:0,zoomT:0,z:1,zm:0,dive:0,fc:[0,0],fB:3.6,qc:[0,0],retA:0,ret:0,f0:null,dragP:null,mvd:0,panning:0,dt:.016,orbit:[0,0],orbitT:[0,0],cam:[0,0],blink:1,bl:null,nextBlink:3,lag:0,lagV:0,pb:1,boot:0,awake:false,glitch:0,spin:0,spinV:0,
  px:.12,py:-.08,sx:0,sy:0,down:0,downT:0,drag:null,last:-99,speed:0,idleTo:0,idle:[0,0],inside:true,preset:0,change:null,cur:[0,0,2.4],pan:[0,0],focus:.86,focusT:.86,mv:null,lamp:0,flash:0,lag2:[],still:0,stare:0};
const blink=(o={})=>{if(S.bl&&!o.force)return;S.bl={t:0,close:o.close||.075,hold:o.hold||.025,open:o.open||.20,amp:o.amp||1,then:o.then,from:S.blink};AU.blink();};

// ---------- eye movements ----------
function moveGaze(dt){
  const now=S.t,act=now-S.last<5&&S.inside,near=ss(2,5.5,S.z),small=1/(1+(S.z-1)*.25);let ty,tp;
  if(act){ty=atan2(S.cur[0],2.75);tp=atan2(S.cur[1],2.75);}
  else if(calm){ty=tp=0;}
  else{if(now>S.idleTo){S.idleTo=now+.35+2.6*random()**2;if(random()<.28)S.idle=[atan2(S.cur[0],2.75),atan2(S.cur[1],2.75)];else S.idle=[(random()-.5)*.95,(random()-.55)*.42];}
    [ty,tp]=S.idle;}
  ty=mix(clamp(ty,-.62,.62),S.yaw,near);tp=mix(clamp(tp,-.36,.36),S.pit,near);
  if(THEME.starts&&S.stare>.01){ty*=1-S.stare;tp*=1-S.stare;}
  if(S.sleep>.6){ty=sin(now*2.1)*.25*(sin(now*.7)>.2?1:.1);tp=-.10+.08*sin(now*1.7);}
  const ey=ty-S.yaw,ep=tp-S.pit,e=hypot(ey,ep);
  if(S.sac){const s=S.sac;s.p+=dt/s.d;const u=min(s.p,1),k=u*u*u*(10-15*u+6*u*u),o=1+.035*sin(PI*min(1,u*1.0))*u;
    S.yaw=s.a[0]+(s.b[0]-s.a[0])*k*o;S.pit=s.a[1]+(s.b[1]-s.a[1])*k*o;if(s.p>=1){S.sac=null;S.lastSac=now;}}
  else{
    if(e>.085&&now-S.lastSac>.07){S.sac={a:[S.yaw,S.pit],b:[S.yaw+ey*.97,S.pit+ep*.97],p:0,d:.022+.135*e};AU.move(e);
      if(!THEME.blinkGap&&e>.38&&random()<.45&&now>S.boot+2)blink({close:.06,open:.15,amp:.9});}
    else{const k=1-exp(-dt/.070);S.yaw+=ey*k;S.pit+=ep*k;}
    // fixation is never still: tremor, drift, microsaccades
    if(now>S.micro){S.micro=now+.35+random()*1.1;const q=(calm?.3:1)*small;S.mx=(random()-.5)*.018*q;S.my=(random()-.5)*.012*q;}
  }
  const k=1-exp(-dt/.012);S.drift[0]+=(S.mx+small*(.0022*sin(now*3.1)+.0006*sin(now*170))-S.drift[0])*k;S.drift[1]+=(S.my+small*(.0018*sin(now*2.3+1)+.0006*sin(now*190))-S.drift[1])*k;
}
function moveLids(dt){
  if(S.z>4.5)S.nextBlink=max(S.nextBlink,S.t+1.2);if(S.awake&&!S.bl&&S.t>S.nextBlink&&S.sleep<.5){S.nextBlink=S.t+(THEME.blinkGap?THEME.blinkGap():(1.8+random()*5.2)*(1-.55*S.irr));if(!(S.stare>.1))blink(THEME.blinkOpt||{});if(!THEME.blinkGap&&random()<.14)S.nextBlink=S.t+.38;}
  let b=0;const rest=ss(.25,1,S.sleep);
  if(S.bl){const q=S.bl;q.t+=dt;let t=q.t;
    if(t<q.close){let u=t/q.close;if(THEME.hitch)u=u<.5?u*1.24:u<.70?.62:.62+(u-.70)*1.267;b=mix(q.from,q.amp,u*u*(3-2*u));}
    else{if(q.then){const f=q.then;q.then=null;f();}
      t-=q.close;if(t<q.hold)b=q.amp;else{t=(t-q.hold)/q.open;if(t>=1){S.bl=null;b=0;}else{if(THEME.hitch)t=t<.42?t*.9:t<.55?.378:.378+(t-.55)*1.382;const u=1-t;b=q.amp*u*u*(1+.6*t);}}}}
  if(!S.awake)b=1;
  S.blink=max(b,rest);
  const v=(S.blink-S.pb)/max(dt,1e-4);S.pb=S.blink;S.lagV+=(-S.lag*420-S.lagV*24+clamp(v,-16,16)*9)*dt;S.lag=clamp(S.lag+S.lagV*dt,-.5,.5);
}
const kd=(a,b,dt,t)=>a+(b-a)*(1-exp(-dt/t));
function moveBody(dt){
  const act=S.t-S.last,slow=dt/(1+max(S.z-3,0)*.5),far=S.z<3;S.stare=clamp(S.stare+(THEME.starts&&act>8?dt*.16:-dt*1.6),0,1);THEME.tick?.(S,dt);
  S.hold=kd(S.hold,S.down&&!S.drag&&S.t-S.downT>.13?1:0,dt,S.down?.16:.30);
  S.sleep=act>45&&far&&!THEME.starts?min(1,S.sleep+dt*.14):max(0,S.sleep-dt*2.2);
  S.startle=kd(S.startle,0,dt,.55);S.glitch=kd(S.glitch,0,dt,.16);
  S.irr=clamp(S.irr+(S.hold*.055-(S.irr>.06?.020:0))*slow,.04,1);S.wet=kd(S.wet,.15+.85*S.irr,slow,2.5);
  S.speed=kd(S.speed,0,dt,.25);S.arouse=kd(S.arouse,clamp(S.speed*.25,0,1),dt,.8);
  S.squint=kd(S.squint,.75*S.hold+.25*S.irr,far?dt:0,.12);
  // light reflex: quick to close, slow to open, never quite steady
  const cd=hypot(S.cur[0]-sin(S.yaw),S.cur[1]-sin(S.pit)),near=exp(-cd*cd*2.2);
  S.flash=kd(S.flash,0,dt,.55);S.lamp=kd(S.lamp,max(S.hold,S.flash),dt,.07);
  S.lag2.push([S.t,THEME.clickLight?S.lamp:S.hold]);while(S.lag2.length>2&&S.lag2[1][0]<S.t-.2)S.lag2.shift();
  const L=clamp(.34+(THEME.clickLight?.10:.26)*near+1.0*S.lag2[0][1]-.30*S.arouse-.20*S.startle-.35*ss(.3,.8,S.zm),0,1);
  S.light=kd(S.light,L,dt,L>S.light?.16:.85);
  const hip=.006*sin(S.t*1.27)+.005*sin(S.t*2.31+1)+.003*sin(S.t*4.7),tg=mix(.315,THEME.minPupil||.082,Math.pow(S.light,.72))+hip+.006*S.beat,hold=ss(4,8,S.z);
  S.pv+=((tg-S.pupil)*95*(1-hold)-S.pv*(17+60*hold))*dt;S.pupil=clamp(S.pupil+S.pv*dt,.07,.34);
  const bpm=THEME.bpm?THEME.bpm(S):58+46*S.irr+24*S.arouse+34*S.hold;S.beatT+=dt*bpm/60;if(S.beatT>=1){S.beatT-=1;AU.beat();}
  const p=S.beatT;S.beat=exp(-p*p*160)+.55*exp(-((p-.24)**2)*190);
  {const A=W/max(H,1),h0=frameH(A),o=h0*exp(-S.zoom);if(S.dive){S.zoomT=clamp(S.zoomT+S.dive*dt*.62,0,LZ);if(S.zoomT===0||S.zoomT===LZ)S.dive=0;}
    const f0=S.retA>.001&&atRet(S.px,S.py);S.zoom=kd(S.zoom,S.zoomT,dt,.20);if(abs(S.zoom-S.zoomT)<1e-5)S.zoom=S.zoomT;S.z=exp(S.zoom);S.zm=min(1,S.zoom/LZ0);S.f0=f0||null;const n=h0*exp(-S.zoom),mx=(h0-n)*A,my=h0-n; // whatever is under the pointer stays under it
    S.pan[0]=clamp(S.pan[0]+S.px*(o-n)*A,-mx,mx);S.pan[1]=clamp(S.pan[1]+S.py*(o-n),-my,my);if(S.dragP){S.pan[0]=clamp(S.pan[0]-S.dragP[0]*n*A,-mx,mx);S.pan[1]=clamp(S.pan[1]-S.dragP[1]*n,-my,my);}retina(dt,n);S.dragP=null;}
  for(const i of [0,1]){if(!S.drag)S.orbitT[i]=kd(S.orbitT[i],0,dt,2.2);S.orbit[i]=kd(S.orbit[i],S.orbitT[i],dt,.12);}
  S.cam[0]=kd(S.cam[0],calm?0:S.sx*.16,dt,.5);S.cam[1]=kd(S.cam[1],calm?0:S.sy*.10,dt,.5);
  S.focus=kd(S.focus,mix(.86,S.focusT,ss(.02,.12,S.zm)),dt,.16);
  S.spinV=kd(S.spinV,.10+2.4*S.hold+.5*S.arouse,dt,.4);S.spin+=S.spinV*dt;
  S.sx=kd(S.sx,S.px,dt,.018);S.sy=kd(S.sy,S.py,dt,.018);
}
// ---------- camera, lights, constants ----------
const LZ=Math.log(1000),LZ0=Math.log(15),frameH=a=>{const f=THEME.frame;return a>1.62?f:min(f*1.62/a,1.5*f/.8);};
let camInfo={};
// where a screen point lands on the pupil plane, bent by the cornea on the way in
function trace(x,y){const {e,f,r,u,tx,ty}=S.ray,E=S.eye,d=norm([0,1,2].map(i=>f[i]+r[i]*tx*x+u[i]*ty*y)),ro=E.map(a=>dot(e,a)),rd=E.map(a=>dot(d,a)),q=[ro[0],ro[1],ro[2]-.445],b=dot(q,rd),h=b*b-dot(q,q)+.4225;if(h<0)return null;
  const t=-b-sqrt(h),p=ro.map((v,i)=>v+rd[i]*t),n=[p[0]/.65,p[1]/.65,(p[2]-.445)/.65],m=1/1.376,c=dot(n,rd),k=sqrt(1-m*m*(1-c*c)),a=rd.map((v,i)=>m*v-(m*c+k)*n[i]),s=(.812-p[2])/a[2];return [p[0]+a[0]*s,p[1]+a[1]*s];}
const atRet=(x,y)=>{const q=S.ray&&trace(x,y);return q?[S.fc[0]+S.fB*(q[0]-S.qc[0]),S.fc[1]+S.fB*(q[1]-S.qc[1])]:null;};
// the view of the back of the eye: tied to the pupil until you are through it, then steered by the pointer like everything else
function retina(dt,hh){if(!S.ray)return;const A=W/max(H,1),D=8,ty=hh/(D-.15),x0=S.ray.e[0],R=S.ray;
  const e=[(A<1?0:-.17)+S.pan[0]-R.f[0]*D,-.02+S.pan[1]-R.f[1]*D,.78-R.f[2]*D];S.ray={...R,e,tx:ty*A,ty};
  const q=trace(0,0);if(!q){S.retA=S.ret=0;return;}const z=S.z,dq=[q[0]-S.qc[0],q[1]-S.qc[1]],near=ss(8,16,z),ds=hypot(...q)/S.pupil,B=.62/S.pupil*Math.pow(max(z/10,1),-.28);
  S.retA=ss(5,9.5,z)*ss(mix(1.2,1.04,near),mix(.55,.94,near),ds);
  const ab=[THEME.axis[0]+B*q[0],THEME.axis[1]+B*q[1]];
  if(z<=10||!S.f0||S.retA<.02){const k=z<=10?1-exp(-dt/.12):1;S.fc=z<=10&&S.ret>.02?[mix(S.fc[0]+B*dq[0],ab[0],k),mix(S.fc[1]+B*dq[1],ab[1],k)]:ab;}
  else{const p=trace(S.px,S.py)||q;S.fc=[S.f0[0]-B*(p[0]-q[0]),S.f0[1]-B*(p[1]-q[1])];if(S.dragP){S.fc[0]-=S.dragP[0]*hh*A*B/1.12;S.fc[1]-=S.dragP[1]*hh*B/1.12;}}
  S.fB=B;S.qc=q;S.ret=S.retA;S.fw=[hh*A*B,hh*B];}
function setup(){
  const a=cv.width/cv.height,z=S.z,hh=frameH(a)/z,D=8;
  const g=[sin(S.yaw+S.drift[0])*cos(S.pit+S.drift[1]),sin(S.pit+S.drift[1]),cos(S.yaw+S.drift[0])*cos(S.pit+S.drift[1])];
  const zk=ss(.02,.35,S.zm),tg=[(a<1?0:-.17)+S.pan[0],-.02+S.pan[1],.78];
  const oy=S.orbit[0]+S.cam[0]/z,op=S.orbit[1]+S.cam[1]/z;
  const e=[tg[0]+D*sin(oy)*cos(op),tg[1]+D*sin(op),tg[2]+D*cos(oy)*cos(op)],f=norm([tg[0]-e[0],tg[1]-e[1],tg[2]-e[2]]),r=norm(cross(f,[0,1,0])),u=cross(r,f);
  const ty=hh/(D-.15),tx=ty*a,V=view(e,tg,[0,1,0]);
  F.set(mul(persp(tx,ty,3,14),V),0);
  // cursor light sits exactly under the pointer, in front of the eye
  const dz=mix(1.65,1.25,zk),k=(D-dz)*1,cx=S.sx*tx*k,cy=S.sy*ty*k,cur=[0,1,2].map(i=>e[i]+f[i]*k+r[i]*cx+u[i]*cy);
  S.cur=cur;const L=THEME.light?THEME.light(S,cur):cur;
  const kdv=norm(THEME.key),kc=[-.15,0,.55];F.set(mul(ortho(2.6,1,9),view(kc.map((c,i)=>c+kdv[i]*5),kc,[0,1,0])),16);
  F.set(mul(persp(1.55,1.55,.25,7),view(L,[L[0]*.30-.05,L[1]*.30,.35],[0,1,0])),32);
  const X=norm(cross([0,1,0],g)),Y=cross(g,X);F.set([...X,0,...Y,0,...g,0,0,0,0,1],48);
  put('cam',...e,S.t);put('camR',...r,tx);put('camU',...u,ty);
  put('camF',...f,S.focus);
  S.eye=[X,Y,g];S.ray={e,f,r,u,tx,ty};const wide=(S.startle*.10-S.squint*.15);
  put('lid',.425+(S.pit>0?.42:.60)*S.pit+wide,.505-.20*S.pit-S.squint*.13+S.startle*.03,S.blink,.06*S.pit-.02*S.squint);
  put('gaze',...g,S.lag);
  put('key',...kdv,THEME.keyI(S));put('keyC',...THEME.keyC(S),S.glitch);
  put('cur',...L,THEME.curI(S)*mix(1,.55,zk));put('curC',...THEME.curC(S),S.hold);
  put('pup',S.pupil,ss(.05,1,S.irr),S.wet,S.retA*(1+.5*S.hold));
  put('misc',S.zm,S.beat,THEME.starts?S.stare:S.spin,S.frame%1024);
  put('res',RT.w,RT.h,(RT.h/1440)*THEME.dof*Math.pow(min(z,12),.72)*Math.pow(max(z/12,1),.60),S.boot);
  put('zm',2*tx*(D-.15)/RT.w,z,ss(Math.log(7),Math.log(70),S.zoom),1/(1+(z-1)*.3));put('rt',S.fc[0],S.fc[1],S.fB,S.retA);put('rq',S.qc[0],S.qc[1],S.t%4096,0);
  const A0=[g[0]*1.1,g[1]*1.1,g[2]*1.1];S.mv=new Float32Array(view(A0,[A0[0],A0[1],A0[2]+1],[0,1,0]));camInfo={tx,ty};
}
// ---------- autofocus: read the depth under the pointer without stalling ----------
let afB=null,afS=null,afZ=0;const afD=new Float32Array(4);
function autofocus(){
  if(!afB){afB=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,afB);gl.bufferData(gl.PIXEL_PACK_BUFFER,16,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
  if(afS){const s=gl.clientWaitSync(afS,0,0);if(s===gl.TIMEOUT_EXPIRED)return;gl.deleteSync(afS);afS=null;gl.bindBuffer(gl.PIXEL_PACK_BUFFER,afB);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,afD);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);const d=afD[3]+afZ;if(afD[3]!==0&&d>-1&&d<2.2)S.focusT=d;return;}
  if(S.zm<.02)return;afZ=S.focus;gl.bindFramebuffer(gl.FRAMEBUFFER,RT.s.f);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,afB);gl.readPixels(clamp(floor((S.px*.5+.5)*RT.w),0,RT.w-1),clamp(floor((S.py*.5+.5)*RT.h),0,RT.h-1),1,1,gl.RGBA,gl.FLOAT,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);afS=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
}
// ---------- one frame ----------
function draw(m,o,vals,n){use(o,vals);gl.bindVertexArray(m.v);if(n)gl.drawElementsInstanced(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0,n);else gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0);}
const memo={};const moved=(k,v,e)=>{const b=memo[k];if(b&&v.every((x,i)=>abs(x-b[i])<e))return false;memo[k]=v;return true;};
function render(){
  resize();targets();setup();pushFrame();if(!self.EYE_MANUAL)windows(S.dt||.016);pushFrame();
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.depthMask(true);
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);
  const pose=[F[SLOT.lid],F[SLOT.lid+1],F[SLOT.lid+2]*1.5,F[SLOT.lid+3],F[SLOT.gaze]*.6,F[SLOT.gaze+1]*.6,S.lag*.2,scale];
  for(const [f,i] of [[fK,1],[fC,2]]){if(!moved(i,i===1?pose:[...pose,F[SLOT.cur]*.4,F[SLOT.cur+1]*.4,F[SLOT.cur+2]*.4],.0035))continue;into(f);gl.clear(gl.DEPTH_BUFFER_BIT);draw(mSkinLo,P.sSkin,{uPass:i,...T.sskin});draw(mLash,P.sLash,{uPass:i},mLash.count);THEME.cast?.(i);
    const c=i===1?cK:cC;gl.disable(gl.DEPTH_TEST);into(c.fa);use(P.smin,{tS:i===1?shK:shC,uN:[512,512]});quad();into(c.fb);use(P.smin,{tS:c.a,uN:[128,128]});quad();gl.enable(gl.DEPTH_TEST);}
  gl.disable(gl.POLYGON_OFFSET_FILL);
  // what the cornea sees: the same lids and lashes, from its own apex
  if(moved(3,pose,.005)){into(T.mirF);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);draw(mSkinLo,P.mSkin,{uMV:S.mv});draw(mLash,P.mLash,{uPass:3,uMV:S.mv},mLash.count);mips(T.mir);}
  gl.clearColor(0,0,0,0);into(RT.ms);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const L={uPass:0,tSK:shK,tSC:shC,tSKm:cK.b,tSCm:cC.b,tEnv:T.env,tMir:T.mir};
  const hi=S.z>1.8;draw(hi?mSkinHi:mSkinMid,P.skin,{...L,...T.skin});{const m=S.z>5?mLashHi:mLashMid,f=S.z>8?mFuzzHi:mFuzz;draw(m,P.lash,L,m.count);draw(f,P.fuzz,L,f.count);}
  if(S.blink<.995){draw(mGlobe,P.globe,{...L,...T.eye});draw(hi?mFloorHi:mFloorMid,P.floor,{...L,...T.eye});}
  gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,RT.ms.f);for(const [k,t] of [[0,RT.s],[1,RT.df]]){gl.readBuffer(gl.COLOR_ATTACHMENT0+k);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,t.f);gl.blitFramebuffer(0,0,RT.w,RT.h,0,0,RT.w,RT.h,gl.COLOR_BUFFER_BIT,gl.NEAREST);}gl.readBuffer(gl.COLOR_ATTACHMENT0);
  autofocus();
  const pass=(o,to,v)=>{into(to);use(o,v);quad();};
  pass(P.sssd,RT.df_[0],{tS:RT.df.c[0],uL:0});
  for(let i=1;i<RT.nl;i++){gl.bindTexture(gl.TEXTURE_2D,RT.dc.t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_BASE_LEVEL,i-1);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,i-1);pass(P.sssd,RT.df_[i],{tS:RT.dc,uL:0});}
  gl.bindTexture(gl.TEXTURE_2D,RT.dc.t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_BASE_LEVEL,0);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,RT.nl-1);
  pass(P.sssb,RT.k,{tDc:RT.dc});pass(P.sss,RT.m,{tS:RT.s.c[0],tD0:RT.df.c[0],tK:RT.k.c[0]});
  pass(P.coc,RT.c,{tS:RT.m.c[0]});pass(P.dof,RT.d,{tC:RT.c.c[0]});pass(P.fill,RT.e,{tC:RT.d.c[0]});
  pass(P.film,null,{uSh:.55*ss(1.05,.60,scale),uSS:RT.w/W,tS:RT.m.c[0],tD:RT.e.c[0]});
}
function step(dt){S.dt=dt;for(let n=max(1,Math.ceil(dt/.006)),i=0;i<n;i++){const h=dt/n;S.t+=h;moveGaze(h);moveLids(h);moveBody(h);}
  if(S.awake)S.boot=min(1,S.boot+dt/1.4);S.frame++;}

// ---------- pacing: as many pixels as the graphics card can draw at a smooth rate ----------
const soft=/swiftshader|llvmpipe|softpipe|basic render|software/i.test(GPU_NAME);
const STEPS=[.22,.27,.33,.40,.48,.57,.67,.80,1,1.2,1.45,1.7,2,2.4,3],ONE=STEPS.indexOf(1);
const gov={ref:16.7,iv:[],gpu:0,g:[],q:[],k:0,top:0,settle:1.6,cap:99,capT:0,hold:5,fps:0,man:false};
const snap=s=>{let b=0;STEPS.forEach((x,i)=>{if(x<=s+.001)b=i;});return b;};
const fits=k=>max(W,H)*STEPS[k]<=min(16384,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
function setScale(k){gov.k=k;scale=STEPS[k];gov.iv=[];gov.g=[];gov.gpu=0;gov.settle=.5;}
function govTop(){let k=snap(min(Q.max,max(1,sqrt(Q.px/(W*H)))));while(k>0&&!fits(k))k--;return k;}
function govStart(){resize();setScale(Q.fixed?ONE:Q.hq?govTop():min(ONE,snap(sqrt(Q.px/(W*H)))));if(Q.scale)scale=Q.scale;gov.settle=1.6;}
const budget=()=>max(gov.ref,4.1);
// Only what reaches the screen counts: a run of late frames lowers the size, steady ones raise it again. The card's own timer is used to predict, never to cut.
function govern(ms){
  gov.fps=gov.fps?mix(gov.fps,1000/ms,.06):1000/ms;if(Q.fixed||gov.man)return;
  gov.settle-=ms/1000;if(gov.settle>0)return;gov.iv.push(ms);if(gov.iv.length>45)gov.iv.shift();const n=gov.iv.length;if(n<(ms>60?5:30))return;
  const med=[...gov.iv].sort((a,b)=>a-b)[n>>1],top=govTop(),limit=max(21,gov.ref*1.3);
  // a covered or background window is held to a few frames a second by the browser: that is not the card being slow
  if(gov.gpu?gov.gpu<med*.45&&med>limit:abs(med-1000)<25){gov.iv=[];return;}
  if(gov.k>top)setScale(top);
  else if(med>limit&&gov.k>0){gov.cap=gov.k-1;gov.capT=S.t;gov.hold=min(gov.hold*2,60);setScale(max(0,gov.k-4,min(gov.k-1,snap(scale*sqrt(16/med)))));}
  else if(gov.k<top&&med<max(16.9,gov.ref*1.1)){if(gov.cap<99&&S.t-gov.capT>gov.hold)gov.cap=99;const nk=gov.k+1,want=gov.gpu?gov.gpu*(STEPS[nk]/scale)**2:0;if(nk<=gov.cap&&want<17)setScale(nk);}}
function timeGPU(fn){
  if(!tq||S.frame%3||gov.q.length>3){fn();return;}
  const q=gl.createQuery();gl.beginQuery(tq.TIME_ELAPSED_EXT,q);fn();gl.endQuery(tq.TIME_ELAPSED_EXT);gov.q.push([q,scale]);
  while(gov.q.length&&gl.getQueryParameter(gov.q[0][0],gl.QUERY_RESULT_AVAILABLE)){const [x,sc]=gov.q.shift();if(sc===scale&&!gl.getParameter(tq.GPU_DISJOINT_EXT)){const m=gl.getQueryParameter(x,gl.QUERY_RESULT)/1e6;if(m>.05){gov.g.push(m);if(gov.g.length>11)gov.g.shift();gov.gpu=[...gov.g].sort((a,b)=>a-b)[gov.g.length>>2];}}gl.deleteQuery(x);}
}
function nudge(d){if(!d){gov.man=false;gov.cap=99;gov.hold=5;setScale(Q.hq?govTop():min(gov.k,ONE));}else{const k=clamp(gov.k+d,3,STEPS.length-1);if(k!==gov.k&&fits(k)){setScale(k);gov.man=true;}}if(!box)toggleStats();box.t=0;}
// P shows the numbers: handy when something feels slow
let box=null;function stats(){if(!box)return;if(S.t<box.t)return;box.t=S.t+.25;box.textContent=GPU_NAME.replace(/^ANGLE \(|\)$/g,'').slice(0,90)+(soft?'  << no graphics card in use: turn on hardware acceleration in the browser settings':'')+`\n${gov.fps.toFixed(0)} fps, graphics card ${gov.gpu?gov.gpu.toFixed(1)+' ms':'time not available'}, drawing ${RT.w} x ${RT.h} for a ${W} x ${H} screen (${scale}x${gov.man?', set by hand':''})\n+ and - change the resolution, 0 is automatic, P hides this`;}
function toggleStats(){if(box){box.remove();box=null;return;}box=document.createElement('pre');box.t=0;box.style.cssText='position:absolute;left:12px;top:10px;margin:0;color:#fff;font:13px/1.5 ui-monospace,Consolas,monospace;text-shadow:0 0 4px #000,0 1px 2px #000;pointer-events:none;white-space:pre-wrap';document.body.append(box);}

// ---------- input: everything happens on the eye itself ----------
let hideT=0;
function point(e){const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*2-1,y=1-(e.clientY-r.top)/r.height*2;
  const d=hypot(x-S.px,y-S.py);S.speed=min(6,S.speed+d*2.2);if(S.sleep>.3)wake();
  if(S.down&&S.z>1.4&&!S.drag){S.mvd+=d;if(S.mvd>.012||S.panning){S.panning=1;const q=S.dragP||[0,0];S.dragP=[q[0]+x-S.px,q[1]+y-S.py];S.hold=0;S.downT=S.t;}}
  if(S.drag){S.orbitT[0]=clamp(S.orbitT[0]-(x-S.px)*1.1,-.75,.75);S.orbitT[1]=clamp(S.orbitT[1]-(y-S.py)*.7,-.42,.42);}
  S.px=x;S.py=y;S.last=S.t;S.inside=true;}
function wake(){S.sleep=min(S.sleep,.24);S.startle=1;S.last=S.t;S.glitch=1;}
const next=n=>{if(S.change!==null)return;S.change=n;blink({force:true,close:.085,hold:.16,open:.30,then:()=>{S.preset=((n%THEME.presets)+THEME.presets)%THEME.presets;THEME.iris(S.preset,random()*1000);S.change=null;S.startle=.7;S.glitch=1;AU.change();}});};
const ptr=new Map();let pinch=0,tap=0;
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('pointerdown',e=>{AU.start();ptr.set(e.pointerId,e);try{cv.setPointerCapture(e.pointerId);}catch{}point(e);
  if(ptr.size===2){const [a,b]=[...ptr.values()];pinch=hypot(a.clientX-b.clientX,a.clientY-b.clientY);S.down=0;return;}
  if(e.button===2||e.button===1||e.shiftKey){S.drag=1;e.preventDefault();return;}
  S.down=1;S.downT=S.t;S.mvd=0;S.panning=0;S.dive=0;});
addEventListener('pointermove',e=>{if(ptr.has(e.pointerId))ptr.set(e.pointerId,e);
  if(ptr.size===2){const [a,b]=[...ptr.values()],d=hypot(a.clientX-b.clientX,a.clientY-b.clientY);S.zoomT=clamp(S.zoomT+(d-pinch)*.0085,0,LZ);S.dive=0;pinch=d;const c=[(a.clientX+b.clientX)/2/innerWidth*2,-(a.clientY+b.clientY)/2/innerHeight*2];if(S.pc)S.dragP=[c[0]-S.pc[0],c[1]-S.pc[1]];S.pc=c;S.px=c[0]-1;S.py=c[1]+1;S.last=S.t;return;}
  point(e);},{passive:true});
const lift=e=>{ptr.delete(e.pointerId);S.pc=null;S.drag=null;if(!S.down)return;S.down=0;if(S.panning){S.panning=0;return;}
  if(S.t-S.downT<.22&&e.type==='pointerup'){ // a poke
    if(S.t-tap<.33){tap=-9;next(S.preset+1);return;}tap=S.t;
    if(THEME.click){THEME.click();return;}
    S.flash=1;S.irr=min(1,S.irr+.07);AU.poke();}
  else S.startle=.35;};
addEventListener('pointerup',lift);addEventListener('pointercancel',lift);
document.addEventListener('pointerleave',()=>{S.inside=false;S.idleTo=S.t+.9;S.idle=[atan2(S.cur[0]*1.3,2.75),atan2(S.cur[1]*1.3,2.75)];});
cv.addEventListener('wheel',e=>{e.preventDefault();const k=e.deltaMode===1?28:1;S.zoomT=clamp(S.zoomT-e.deltaY*k*.0021,0,LZ);S.dive=0;S.last=S.t;},{passive:false});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();S.last=S.t;AU.start();
  if(k===' '){e.preventDefault();blink({hold:.12});}else if(k==='f'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{});}
  else if(k==='z'){S.dive=S.dive?0:S.zoomT>LZ-.05?-1:1;}else if(k==='x'){S.dive=S.dive?0:-1;}else if(k==='arrowup'||k==='arrowdown'){e.preventDefault();S.dive=0;S.zoomT=clamp(S.zoomT+(k==='arrowup'?.28:-.28),0,LZ);}
  else if(k==='m')AU.mute();else if(k==='p')toggleStats();else if(k==='+'||k==='=')nudge(1);else if(k==='-'||k==='_')nudge(-1);else if(k==='0')nudge(0);else if(k>='1'&&k<='9')next(+k-1);});

// ---------- boot ----------
// wait until the card has finished what it was given, so loading never freezes the browser
const idle=async()=>{const f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();for(let i=0;i<900;i++){await new Promise(r=>setTimeout(r,4));if(gl.clientWaitSync(f,0,0)!==gl.TIMEOUT_EXPIRED)break;}gl.deleteSync(f);};
async function boot(){
  if(soft&&!self.EYE_Q&&!/[?&]run/.test(location.search)){cv.remove();note();return;}
  govStart();
  const need=[...progs],pend=()=>psc&&need.some(o=>!gl.getProgramParameter(o.p,psc.COMPLETION_STATUS_KHR));
  const pt={};while(pend()){for(const k in P)if(!pt[k]&&psc&&gl.getProgramParameter(P[k].p,psc.COMPLETION_STATUS_KHR))pt[k]=Math.round(performance.now());await new Promise(r=>setTimeout(r,16));}
  for(const o of need){ready(o);if(!psc)await new Promise(r=>setTimeout(r));}
  put('lid',.425,.505,0,0);put('gaze',0,0,1,0);put('res',1,1,1,1);pushFrame();
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);bakeNoise();
  const T0=performance.now(),took=[];for(const job of THEME.bakes()){const t=performance.now();job();gl.flush();await idle();took.push(Math.round(performance.now()-t));}
  THEME.iris(0,THEME.seed);await idle();resize();targets();setup();pushFrame();await warm(idle);resize();setup();pushFrame();PB.key='';settleWin();await idle();self.EYE_T={pt,compiled:Math.round(T0),bakes:took,ready:Math.round(performance.now())};
  let last=performance.now();
  // at most two frames on their way to the screen, so the picture keeps up with the mouse and the rest of the PC stays smooth
  const sync=[];let seen=last,gaps=[],away=false;document.addEventListener('visibilitychange',()=>{away=true;});
  const go=t=>{requestAnimationFrame(go);if(self.EYE_MANUAL)return;const gap=t-seen;seen=t;if(gap>1&&gap<60){gaps.push(gap);if(gaps.length>40){gaps.sort((a,b)=>a-b);gov.ref=clamp(gaps[8],2,34);gaps=[];}}
    if(away||gap>4000){away=false;last=t-16;gov.iv=[];gov.settle=.6;} // back from another tab; a slow frame is not that
    while(sync.length&&gl.clientWaitSync(sync[0],0,0)!==gl.TIMEOUT_EXPIRED)gl.deleteSync(sync.shift());if(sync.length>1)return;
    const ms=t-last;if(ms<budget()*.86)return;last=t;if(busy())gov.iv=[];else govern(ms);step(min(ms/1000,.05));timeGPU(render);sync.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0));gl.flush();stats();};
  self.EYE={gl,P,S,T,WIN,PB,settle:settleWin,busy,step,render,setup,next,blink,gov,get scale(){return scale;}};
  // the page opens on a still of this same frame, so the live eye starts open and simply takes over
  Object.assign(S,{awake:true,blink:0,pb:0,boot:1,nextBlink:S.t+2.6,last:S.t});let shown=0;const reveal=()=>{if(++shown<4)return requestAnimationFrame(reveal);document.documentElement.classList.add('live');};
  if(!self.EYE_MANUAL)requestAnimationFrame(reveal);
  requestAnimationFrame(go);
}
boot().catch(e=>{console.warn(e);self.EYE_ERR=String(e);cv.remove();});

}
