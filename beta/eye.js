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
  vec4 uRq;     // pupil plane point at the centre of the view
  vec4 uRb,uRs; // the picture of the retina: the box it covers, how much of its texture is used
  vec4 uLf;     // the pointer's lamp over the retina: place, height, strength
  vec4 uCb,uBv; // the picture of the blood cells in the white: its box. how far cells are resolved: retina, stream clock, white
  vec4 uRo;     // the window has been moved: how far the room is turned sideways and tilted (cosine and sine of each)
  vec4 uEx;     // expression: slant of the upper lid, slant of the lower lid, bags, -
  vec4 uFx;     // camera flash seen in the pupil, dry patches in the tear film, their place, how squeezed the lids are
  vec4 uRub;    // a finger on the lid: where, how far it has dragged the skin
  vec4 uRu2;    // how hard it presses, redness it leaves, where
  vec4 uLa,uLb; // a loose lash on the eye: place, angle, bend, length, there or not, in water, -
  vec4 uEd[10]; // what the editor sets, see fx.js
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
// columns of the skin mesh stand closer together at the inner corner, where the edge turns sharply
float colX(float g){float x=mix(-HX,HX,g),e=max(abs(x)-2.30,0.);x+=sign(x)*e*e*75.; /* the last columns reach far out, so a camera swung to the side still sees face */ return x-.052*tanh((x-XM-.02)/.065);}
float lidu(float x){return sat((x-XM)/(XL-XM));}
float bell(float u,float a,float b){float m=a/(a+b);
  return pow(max(u,1e-5),a)*pow(max(1.-u,1e-5),b)/(pow(m,a)*pow(1.-m,b));}
float cantY(float x){float u=(x-XM)/(XL-XM);return -.125+.17*smoothstep(-.25,1.25,u)-.10*smoothstep(1.,1.9,u)-.050*smoothstep(-1.02,-1.45,x)+(.05*(vn(vec2(x*4.3,1.))-.5)+.016*(vn(vec2(x*15.,6.))-.5))*(smoothstep(1.0,1.3,x)+smoothstep(-1.42,-1.7,x));}
/* the opening does not end in a point: past the tear duct openings, 6 mm from the corner, the lids run almost side by side round a small rounded bay */
float bay(float u){float t=sat(u*2.54/.085);return sqrt(max(1.-(1.-t)*(1.-t),0.))*smoothstep(.62,.12,u);}
float fUpM(float u){return bell(u,1.90,1.70);}float fLoM(float u){return bell(u,1.90,1.70);} // smooth stand-ins the skin map is laid out with
float fUp(float u){return mix(bell(u,1.22,.76),bell(u,.86,.76),smoothstep(.10,.60,u))+.165*bay(u);}
float fLoB(float u){return mix(bell(u,1.42,.84),bell(u,1.10,.84),smoothstep(.10,.60,u));}
float fLo(float u){return fLoB(u)+.150*bay(u);}
float edgeU(float x){float u=lidu(x);return cantY(x)+fUp(u)*uLid.x*(1.+uEx.x*(1.-2.*u))*(1.-uLid.z)-(fLoB(u)*.390+.02*bay(u))*uLid.z;}
float edgeL(float x){float u=lidu(x);return cantY(x)-mix(fLo(u)*uLid.y*(1.+uEx.y*(1.-2.*u)),fLoB(u)*.386+.02*bay(u),uLid.z);}
// where the two lid edges lie on the skin map
float upB(float x){float u=lidu(x);return cantY(x)-fLoM(u)*.37+(fUp(u)-fUpM(u))*.425;}
float loB(float x){return cantY(x)-fLo(lidu(x))*.505;}
// the openings of the tear ducts: each at the top of a small mound
const float PU=-.965,PL=-.925;float papil(float x,float c){float d=(x-c)/.052;return exp(-d*d);}
// the rim keeps its thickness all the way round both corners and only runs out in the little crease beyond them
float thick(float x){return TH*(.80+.42*vn(vec2(x*2.1+5.,3.)))*(.55*smoothstep(XM-.075,XM+.012,x)+.45*smoothstep(.06,.22,lidu(x)))*mix(1.,.44,smoothstep(XL-.95,XL-.12,x))*smoothstep(XL+.05,XL-.006,x);}
// where the rim no longer lies on the eyeball but slopes down into the bay of the corner
float corK(float x){return max(smoothstep(XM+.34,XM+.10,x),smoothstep(XL-.19,XL-.05,x));}
// from the outer edge of the rim to where the skin proper begins, and how far beyond the edge the first lashes stand
float LR(float s){return s>0.?.036:.046;}float rimC(float th){return .0015+.0725*smoothstep(0.,.05,th);}
float globeZ(vec2 p){float r=dot(p,p),z=sqrt(1.-min(r,.80))-max(r-.80,0.)*.9;vec3 c=uGaze.xyz*.445;vec2 q=p-c.xy;float k=.4225-dot(q,q);if(k>0.)z=smx(z,c.z+sqrt(k),.012);return z;}
// the floor of the corners: lining that hangs a little over a millimetre below the skin
float bayZ(vec2 p);
float creaseY(float x){float u=sat((x+1.62)/3.2);return cantY(x)+.02+bell(u,.52,.50)*(.485+uLid.w+uEx.x*.16*(1.-2.*u))+.030*(vn(vec2(x*2.3+7.,2.))-.5)+.007*(vn(vec2(x*7.1,5.))-.5)+.0022*(vn(vec2(x*19.,8.))-.5);}
// skin that hides in the fold while the eye is open is left out of the unwrapped map
float gapU(float x){float u=lidu(x);return fUpM(u)*.425+fLoM(u)*.37;}
float creaseV(float x){return .82+.36*vn(vec2(x*1.7+3.,11.));} // one fold, all the way across
float lowC(float x){return .185+.225*smoothstep(-1.45,.75,x)+.050*(vn(vec2(x*2.3,21.))-.5)+.010*(vn(vec2(x*9.,25.))-.5);}float lowK(float x){return smoothstep(-1.42,-.95,x)*smoothstep(.95,-.35,x)*smoothstep(.12,.62,vn(vec2(x*1.9+.7,33.))+.30);} // the shallow fold under the lower lid: comes and goes
float creaseK(float x){return smoothstep(-1.62,-1.05,x)*smoothstep(1.62,1.0,x);}
/* anterior surface of the draped tissue */
float faceZ(vec2 p){
  float b=0.;
  {float dy=p.y-cantY(p.x)+(p.x>0.?.10:.02)*max(abs(p.x+.2)-1.27,0.);b-=(.030*smoothstep(XM+.02,XM-.03,p.x)*smoothstep(XM-.26,XM-.04,p.x)+.034*smoothstep(XL-.03,XL+.03,p.x)*smoothstep(XL+.36,XL+.05,p.x))*exp(-dy*dy/(.0011+.012*max(abs(p.x+.2)-1.27,0.)));} // past each corner the two lids meet in a soft crease that fades out
  b+=.60*smoothstep(-.95,-3.2,p.x);
  b-=.50*smoothstep(.70,3.1,p.x);
  b+=.62*smoothstep(.55,1.95,p.y)*(1.-.35*smoothstep(.6,2.2,p.x));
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
float bayZ(vec2 p){return max(globeZ(p),faceZ(p)-mix(.180,.104,smoothstep(-1.02,-1.38,p.x))*mix(1.,.72,smoothstep(.80,1.05,p.x)));}
vec3 upperS(vec2 p){ // plate and fold share this height field; the fold rolls softly over the plate
  float z=faceZ(p),yc=creaseY(p.x),e=p.y-yc,k=creaseK(p.x)*creaseV(p.x),o=1.-smoothstep(.0,.92,uLid.z); // as the lid comes down the fold unrolls completely; only a shallow line stays behind
  z-=k*.0085*(1.-o)*exp(-e*e/.0011);
  if(e>0.){z+=k*o*.122*(1.-exp(-e/.036))*exp(-e/.50);p.y-=k*o*.082*exp(-e/.15)*(1.-exp(-e/.014));} // the skin above hangs over the plate like an awning
  else z-=k*o*(.044*exp(e/.055)-.012*exp(-pow((e+.15)/.09,2.)));
  z+=k*o*(.007*exp(-pow((e-.115)/.045,2.))-.005*exp(-pow((e-.165)/.034,2.)))*smoothstep(.4,.75,vn(vec2(p.x*1.7,31.)));
  return vec3(p,z);
}
vec3 lowerS(vec2 p){
  float e=cantY(p.x)-bell(sat((p.x+1.9)/3.45),1.7,1.4)*mix(uLid.y,.40,uLid.z)-p.y,z=faceZ(p),k=smoothstep(-1.6,-.9,p.x)*smoothstep(1.7,.9,p.x);
  z+=k*uEx.z*(.060*exp(-pow((e-.40)/.17,2.))-.040*exp(-pow((e-.66)/.10,2.))); // bags
  float lc=e-lowC(p.x),lk=lowK(p.x)*(1.-.5*uLid.z);z+=k*(.024*exp(-pow((e-.13)/.085,2.))-.008*exp(-pow((e-.34)/.06,2.))+.022*exp(-pow((e-.52)/.13,2.)));
  z+=lk*(-.008*exp(-lc*lc/.0009)+(lc>0.?.016*(1.-exp(-lc/.026))*exp(-lc/.16):0.));
  return vec3(p,z);
}
/* strip 0 upper margin+plate, 1 fold, 2 lower margin+cheek. b runs from the globe outward. info=(edge distance, margin param) */
const float MB=.22;
// a finger drags the skin along: everything near it follows, the skin ahead of it bunches up and it sinks in a little
vec3 rubbed(vec3 r){vec2 q=(r.xy-uRub.xy)*vec2(1.,1.25);float g=exp(-dot(q,q)/.130),l=length(uRub.zw);vec2 d=l>1e-5?uRub.zw/l:vec2(0.);float ah=dot(q,d);
  r.z+=uRu2.x*(-.026*exp(-dot(q,q)/.095)+.006*exp(-pow((length(q)-.36)/.16,2.)))+l*g*(.42*smoothstep(-.02,.34,ah)*smoothstep(.62,.30,ah)+.085*smoothstep(.0,.30,ah)*sin(ah*62.+3.*vn(r.xy*7.)));r.xy+=uRub.zw*g;return r;}
vec3 skinP0(int s,float x,float b,out vec2 uv,out vec2 info){
  float u=lidu(x),yn;
  if(s==1){float yc=creaseY(x),t=b*b*.75+b*.25;yn=mix(yc,2.7,t);uv=vec2(x,yn-gapU(x));info=vec2(yn-edgeU(x),1.);return upperS(vec2(x,yn));}
  float ye=s==0?edgeU(x):edgeL(x),sg=s==0?1.:-1.,th=thick(x),base=s==0?upB(x):loB(x),RC=rimC(th);
  if(b<MB){float m=b/MB,w=smoothstep(0.,.05,th),cl=smoothstep(.45,1.,uLid.z);
    /* the rim has the real thickness of the lid. From the eye outward: a tight inner edge that turns in against the eyeball, a narrow, nearly flat margin,
       a rounded outer edge that runs into the skin where the lashes stand. It stands square to the lid plate, so how much of it shows follows from the curve of the lid, the gaze and the camera */
    float ins=smoothstep(XM-.004,XM+.030,x)*smoothstep(XL+.004,XL-.030,x),wb=((vn(vec2(x*8.+float(s)*9.,3.))-.5)*.010+(vn(vec2(x*27.,float(s)))-.5)*.0016)*w*(1.-cl)*ins;
    vec2 pa=vec2(x,ye+sg*((s==0?.007:.010)*w*(1.-cl)*ins+wb)),q=vec2(x,ye+sg*RC);vec3 A=s==0?upperS(pa):lowerS(pa),O=s==0?upperS(q):lowerS(q);
    vec3 n=normalize(vec3(A.x*.90,A.y*(s==0?.20:.92-.45*smoothstep(.1,.9,x))*(1.-.94*cl),A.z)) /* the upper rim faces down, so from the front it is all but hidden; the lower one faces up and shows as a narrow ledge */,v=normalize(vec3(0.,sg,0.)-n*(sg*n.y)),I=A-n*th;I.z=mix(I.z,globeZ(I.xy)+.0012,w);
    I+=vec3(0.,-sg*.016,-.012)*max(s==2?1.-smoothstep(0.,.03,th):0.,1.-ins); // past the corners the lids overlap, so no hairline of background shows between them
    vec3 C0=I+v*.05*w;C0.z=mix(C0.z,globeZ(C0.xy)-.006,w);
    float kc=corK(x)*w;if(kc>0.){float h=.007,e_=(s==0?edgeU(x+h)-edgeU(x-h):edgeL(x+h)-edgeL(x-h))/(2.*h);vec2 in_=normalize(vec2(sg*e_,-sg)),pi_=A.xy+in_*(x<0.?.040:.030)*(1.-cl);vec3 J=vec3(pi_,mix(bayZ(pi_)+.0015,A.z-.06,cl)),J0=vec3(pi_+in_*.022,0.);J0.z=mix(bayZ(J0.xy)-.020,J.z-.03,cl);I=mix(I,J,kc);C0=mix(C0,J0,kc);}vec3 M=A-I;float l=length(M)+1e-5;M/=l;float ri=min(.022,.3*l),ro=min(mix(.036,.046,corK(x)),.42*l);vec3 Q0=I+M*ri,Q1=A-M*ro,c;
    if(m<.16){float t=m/.16;c=mix(mix(C0,I,t),mix(I,Q0,t),t);}else if(m<.66){float t=(m-.16)/.5;c=mix(Q0,Q1,t)-v*.0035*sin(3.14159*t)*w;}else{float t=(m-.66)/.34;c=mix(mix(Q1,A,t),mix(A,O,t),t);}
    c-=v*.013*papil(x,s==0?PU:PL)*sin(3.14159*sat(m*1.25))*(1.-uLid.z*.5);
    float e=mix(-th,RC,m);uv=vec2(x,base+sg*e);info=vec2(max(e,0.),m);return c;}
  float t=(b-MB)/(1.-MB);
  if(s==0){float yc=creaseY(x);yn=mix(ye+RC,max(yc,ye+RC+.002),t);uv=vec2(x,base+yn-ye);info=vec2(yn-ye,1.);return upperS(vec2(x,yn));}
  t=t*t*.7+t*.3;yn=mix(ye-RC,-2.7,t);uv=vec2(x,base-(ye-yn));info=vec2(ye-yn,1.);return lowerS(vec2(x,yn));
}
vec3 skinP(int s,float x,float b,out vec2 uv,out vec2 info){vec3 r=skinP0(s,x,b,uv,info);return uRu2.x+abs(uRub.z)+abs(uRub.w)>1e-5?rubbed(r):r;}
/* root frame for lashes: the root sits exactly on the lip */
void lashRoot(float x,float s,float row,out vec3 P,out vec3 N,out vec3 B,out vec3 T,out vec3 Ns){
  float th=thick(x),RC=rimC(th),m=clamp((LR(s)+row+th)/(RC+th),0.,1.);int k=s>0.?0:2;vec2 a,b;
  float ed=s>0.?edgeU(x):edgeL(x),q=LR(s)+row-RC,tt=s>0.?q/max(creaseY(x)-ed-RC,.002):q/(2.7+ed-RC);if(s<0.)tt=(-.3+sqrt(.09+2.8*max(tt,0.)))/1.4;
  float bb=q<0.?m*MB:MB+(1.-MB)*sat(tt);P=skinP(k,x,bb,a,b);
  {vec3 X=skinP(k,x+.006,bb,a,b)-P,Y=skinP(k,x,bb+.004,a,b)-P;Ns=normalize(cross(X,Y)*(k==2?-1.:1.)+vec3(0,0,1e-9));if(Ns.z<-.5)Ns=-Ns;} // which way the skin really faces here
  float y=s>0.?edgeU(x):edgeL(x),x2=x+.01,y2=s>0.?edgeU(x2):edgeL(x2);T=normalize(vec3(.01,(y2-y)*.6,faceZ(vec2(x2,y2))-faceZ(vec2(x,y))));
  N=normalize(vec3(P.x*.75,P.y,max(P.z,.25)));N=normalize(N-T*dot(N,T));
  B=normalize(cross(N,T));B*=s*sign(B.y+1e-4);
}
// the edge of water on skin is never smooth: it catches on every pore and fold
vec2 wob(vec2 p){return .030*vec2(vn(p*6.3+3.)-.5,vn(p*6.3+41.)-.5)+.0085*vec2(vn(p*15.)-.5,vn(p*15.+17.)-.5)+.0040*vec2(vn(p*37.+5.)-.5,vn(p*37.+29.)-.5)+.0020*vec2(vn(p*97.)-.5,vn(p*97.+9.)-.5);}
`;
const LIGHT=`uniform sampler2DShadow tSK,tSC;uniform sampler2D tSKd,tSCd;uniform sampler2D tEnv;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
#if TA
float ignT(vec2 p){return ign(p+5.588238*mod(uMisc.w,64.));} // another pattern every frame, so the average comes out smooth
#else
#define ignT ign
#endif
vec2 vogel(int i,float n,float a){float r=sqrt((float(i)+fract(a*1.7))/n),t=float(i)*2.39996+a;return r*vec2(cos(t),sin(t));}
// A 128 x 128 map of the nearest blocker per cell says at once whether anything can shade a point.
// Only then is the full map read: a few taps for lit or dark, the full count for the soft edge.
#if TA
// the last few frames are averaged, each with its own set of taps, so each can do with fewer
#define K1 5
#define KR 4
#define KF 5
#define C1 4
#define CF 3
#elif HQ
#define K1 6
#define KR 5
#define KF 14
#define C1 4
#define CF 8
#else
#define K1 6
#define KR 5
#define KF 9
#define C1 4
#define CF 5
#endif
#define CELL .0078125
uniform sampler2D tSKm,tSCm;
// first look: evenly spaced round the rim of the blur, then a few inside it
vec2 rim(int i,int n,float a){bool o=i<n;float t=a+(o?float(i)*6.2831853/float(n):float(i-n)*6.2831853/float(max(K1-KR,1))+.5);return (o?.95:.48)*vec2(cos(t),sin(t));}
vec3 sPos(mat4 M,vec3 p){vec4 h=M*vec4(p,1.);return h.xyz/h.w*.5+.5;}
/* how the receiving surface itself recedes across the map, so slopes do not shade themselves */
vec2 sSlope(mat4 M,vec3 p,vec3 N,vec3 q){vec3 t=normalize(abs(N.z)<.9?cross(N,vec3(0,0,1)):cross(N,vec3(1,0,0))),b=cross(N,t),a=sPos(M,p+t*.02)-q,c=sPos(M,p+b*.02)-q;
  float D=a.x*c.y-a.y*c.x;return abs(D)<1e-9?vec2(0):clamp(vec2(a.z*c.y-c.z*a.y,a.x*c.z-c.x*a.z)/D,-1.5,1.5);}
/* contact-hardening shadow */
float shadowK2(vec3 P,vec3 N,bool thin){
  vec3 p0=P+N*.010,q=sPos(uSK,p0);if(any(greaterThan(abs(q-.5),vec3(.499))))return 1.;
  vec2 g=sSlope(uSK,p0,N,q);float z=q.z-.0005,tol=(abs(g.x)+abs(g.y))*CELL*.5,s=0.,c=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y)*CELL,e=abs(fract(q.xy/CELL)-.5-vec2(x,y));float d=textureLod(tSKm,q.xy+o,0.).r;
    float df=z+dot(g,o)-tol-d;if(df>0.){float w=max(1.5-e.x,0.)*max(1.5-e.y,0.)*min(df*260.,1.)+1e-5;s+=d*w;c+=w;}}
  // the eyeball sits so close under the lid that the coarse test cannot tell them apart: there, look anyway
  if(c<=0.&&!thin)return 1.;
  float a=6.283*fract(ign(gl_FragCoord.xy)+uMisc.w*.618),w=c<=0.?.0016:mix(.0016,clamp((z-s/c)*8.*.16/5.2,.0016,.0115),smoothstep(0.,1.1,c));if(!thin)w=max(w-.0009,.0007);s=0.;
  for(int i=0;i<K1;i++){vec2 o=rim(i,KR,a)*w;s+=textureLod(tSK,vec3(q.xy+o,z+dot(g,o)),0.);}
  if(s<.01||s>float(K1)-.01)return s/float(K1);s*=.6;
  int n=uZm.y>3.?KF*5/8:KF;for(int i=0;i<n;i++){vec2 o=vogel(i,float(n),a)*w;s+=textureLod(tSK,vec3(q.xy+o,z+dot(g,o)),0.);}
  return s/(float(n)+.6*float(K1));}
float shadowK(vec3 P,vec3 N){return shadowK2(P,N,false);}
float shadowC(vec3 P,vec3 N){
  vec3 p0=P+N*.012;if((uSC*vec4(p0,1.)).w<.05)return 1.;vec3 q=sPos(uSC,p0);if(any(greaterThan(abs(q-.5),vec3(.499))))return 1.;
  vec2 g=sSlope(uSC,p0,N,q);float z=q.z-.0008,tol=(abs(g.x)+abs(g.y))*CELL*.5,c=0.;
  for(int i=0;i<4;i++){vec2 o=(vec2(i&1,i>>1)-.5)*.0084;c+=step(textureLod(tSCm,q.xy+o,0.).r,z+dot(g,o)-tol);}
  if(c<.5)return 1.;
  float a=6.283*fract(ign(gl_FragCoord.xy+7.)+uMisc.w*.618),s=0.;
  for(int i=0;i<C1;i++){vec2 o=rim(i,C1,a)*.0042;s+=textureLod(tSC,vec3(q.xy+o,z+dot(g,o)),0.);}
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
float scleraO(vec3 w){float xo=max(w.x-.70,0.),xs=w.x*1.135-xo*xo*1.15,eU=edgeU(xs)-w.y*1.135,eL=w.y*1.135-edgeL(xs); /* the lids are looked up a little further out, but never past the corner */
  return mix(mix(.34,.62,smoothstep(.80,1.02,abs(w.x))),1.,smoothstep(-.02,.30,eU))*mix(mix(.50,.74,smoothstep(.85,1.05,abs(w.x))),1.,smoothstep(-.02,.13,eL))*mix(.84,1.,smoothstep(1.10,.76,w.x))*mix(.84,1.,smoothstep(-1.12,-.80,w.x));}
/* room / street reflected in wet surfaces: stereographic around +z */
vec3 env(vec3 d,float lod){{float z=d.z*uRo.x+d.x*uRo.y,x=d.x*uRo.x-d.z*uRo.y,y=d.y*uRo.z+z*uRo.w;z=z*uRo.z-d.y*uRo.w;d=vec3(x*.86691-z*.49847,y,z*.86691+x*.49847);}vec2 u=d.xy/(1.25+max(d.z,-.55))*.9;return textureLod(tEnv,.5+.5*u,lod).rgb;}
`;
// vertex shaders shared by both eyes
const VS_QUAD=`out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`;
// pass: 0 camera, 1 key shadow, 2 cursor shadow
const VS_PASS=`uniform int uPass;
uniform mat4 uMV;uniform vec4 uDm;
vec4 fish(vec4 v){float l=length(v.xyz),z=max(-v.z/l,-.80);return vec4(v.xy/l/(1.+z)/1.8,l*.6-1.,1.);} // stereographic, wider than a half sphere
vec4 proj(vec3 p){vec4 w=vec4(p,1.);if(uPass==4)return vec4((p.xy-uDm.xy)/uDm.zw*2.-1.,-p.z*.3,1.);return uPass==0?uVP*w:uPass==1?uSK*w:uPass==2?uSC*w:fish(uMV*w);}
`;
const VS_SKIN=VS_PASS+`
layout(location=0) in vec3 g; // x in 0..1, b, strip
out vec3 P,N,Tg;out vec2 U;out vec2 I;flat out int S;out float Cn;
void main(){
  S=int(g.z);Cn=0.;float x=colX(g.x);vec2 u2,i2;
  float e=.0035,f=S==1?.004:.0025,gy=S!=1?mix(max(g.y,MB+.03),g.y,smoothstep(.002,.022,thick(x))):g.y;vec3 X=vec3(0),Y=vec3(0);vec2 a,b;
  for(int i=0,n=uPass==0?5:1;i<n;i++){vec3 q=skinP(S,x+(i==1?e:i==2?-e:0.),i==0?g.y:i==3?min(gy+f,1.):i==4?max(gy-f,0.):gy,a,b);if(i==0){P=q;U=a;I=b;}else if(i==1)X=q;else if(i==2)X-=q;else if(i==3)Y=q;else Y-=q;}
  if(uPass==0){
    if(S==2)Y=-Y;vec3 n=cross(X,Y);float l=length(n);
    N=l>1e-11?n/l:vec3(0,0,1);if(N.z<-.6)N=-N;Tg=normalize(X);
  }else{N=vec3(0,0,1);Tg=vec3(1,0,0);}
  gl_Position=proj(P);
}`;
/* the inner corner: a bay of tears with the caruncle in it (an oval lump of modified skin, about 3.5 x 2.8 mm showing) and, between that and the white,
   the plica: a crescent fold whose free edge lies hollow toward the cornea */
const CORNER=`const vec2 CC0=vec2(-1.292,-.193);
float plE(float y){return -1.036+3.1*y*y-.10*y+.007*sin(y*23.+1.)+.0022*sin(y*61.);}
float midY(vec2 p){return p.y-cantY(p.x)+.012;}
// x: distance from the middle of the caruncle (1 at its foot), y: distance past the edge of the plica
vec2 corn(vec2 p){vec2 q=(p-CC0)/vec2(.128,.100);q.y+=.20*q.x-.10*q.x*q.x;q.x+=.10*q.y*q.y;float a=atan(q.y,q.x);return vec2(length(q)*(1.+.055*sin(a*3.+.8)+.035*sin(a*5.+2.)+.02*sin(a*9.)),p.x-plE(midY(p)));}
float domeC(float r){float k=max(1.-pow(min(r/1.42,1.),1.9),0.);return k*k*(1.75-.75*k);}
float fl(vec2 p){vec2 c=corn(p);float t=c.y;
  float z=faceZ(p)-mix(.180,.104,smoothstep(-1.02,-1.38,p.x))*mix(1.,.72,smoothstep(.80,1.05,p.x)),zg=cap(p,1.,.86),k=.085,h=max(k-abs(z-zg),0.)/k;z=max(z,zg)+h*h*h*k/6.;
  float d=domeC(c.x);z+=.094*d+.010*d*(vn(p*13.)-.5)+.0022*d*(vn(p*41.+3.)-.5);
  float pe=t<0.?exp(-pow(t/.070,2.)):exp(-pow(t/.034,2.));z+=.017*pe*(.8+.4*vn(p*vec2(9.,14.)))-.009*exp(-pow((t+.100)/.030,2.))+.004*exp(-pow((t+.135)/.012,2.))*smoothstep(.2,.7,vn(p*vec2(7.,12.)+3.));
  z=mix(z,zg,smoothstep(1.0,.90,p.x<0.?-p.x+.045:0.)*step(p.x,0.));if(p.x>0.)z=mix(z,zg,smoothstep(1.0,.84,p.x+.02));z-=.03*smoothstep(.84,.76,length(p));
  if(p.x>.7){float dy=p.y-cantY(p.x),q=p.x+1.7*dy*dy+.012*sin(dy*31.)+.016*(vn(vec2(p.y*9.,3.))-.5);z+=(.0075*exp(-pow((q-.955)/.034,2.))-.0070*exp(-pow((q-1.010)/.026,2.)))*(.75+.5*vn(vec2(p.y*17.,8.)));} // outer corner: the lining gathers in one soft crescent
  z-=.12*smoothstep(.835,.866,dot(normalize(vec3(p,zg)),mat3(uEye)*vec3(0.,0.,1.))); // the cornea slides past in front of the lining of the corner, never behind it
  return z;}
`;
const VS_FLOOR=VS_PASS+CORNER+`layout(location=0) in vec3 g;out vec3 P,N;out vec2 U;
void main(){vec2 p=vec2(g.x<.62?mix(-1.56,-.86,g.x/.62):mix(-.86,1.3,(g.x-.62)/.38),mix(-.6,.55,g.y));if(g.x<.62)p.y=mix(p.y,cantY(p.x)+mix(-.30,.34,g.y),smoothstep(.62,.50,g.x));U=p;float e=.0022;
  P=vec3(p,fl(p));N=normalize(vec3(fl(p-vec2(e,0))-fl(p+vec2(e,0)),fl(p-vec2(0,e))-fl(p+vec2(0,e)),2.*e));
  gl_Position=proj(P);}`;
const VS_GLOBE=VS_PASS+`layout(location=0) in vec3 g;out vec3 P,Pe;
void main(){ // front cap of globe with corneal dome, in eye space
  float a=g.x*2.*PI,f=g.y*1.75,r;vec3 q=vec3(cos(a)*sin(f),sin(a)*sin(f),cos(f));
  float k=dot(q,vec3(0,0,.445)),d=k*k-.198025+.4225;r=max(1.,q.z>.8?k+sqrt(max(d,0.)):1.);
  Pe=q*r;P=mat3(uEye)*Pe;gl_Position=proj(P);}`;
// the line a lash follows: it leaves the skin low, does most of its bending in the first two thirds, then runs out nearly straight
const SHAFT=`vec3 shaft(vec4 a,vec4 b,vec4 c,vec4 wt,float t,out vec3 D,out vec3 Q,out vec3 R,out vec3 X,out vec3 Ns){vec3 N,B;lashRoot(a.x,a.y,a.z,R,N,B,X,Ns);N=normalize(mix(N,Ns,.45));N=normalize(N-X*dot(N,X));B=normalize(B-N*dot(B,N));
  float L=a.w*uEd[4].x,BL=min(.034,.07*L),e=BL/L,cl=a.y>0.?smoothstep(.12,1.,uLid.z):0.,lag=uGaze.w*(a.y>0.?1.:.25),sw=.02*sin(uCam.w*1.3+c.y*6.3)*uZm.w,y0=clamp(b.z+c.w*sin(c.y),-1.4,1.4);
  vec2 rq=(R.xy-uRub.xy-uRub.zw)*vec2(1.,1.1),rb=uRub.zw*exp(-dot(rq,rq)/.30);float pr=uRu2.x*exp(-dot(rq,rq)/.16); // a finger bends the lashes it runs over and presses them flat
  vec3 C=R-(cos(y0)*(cos(b.x)*N+sin(b.x)*B)+sin(y0)*X)*BL;D=N;Q=B;const int n=9;
  for(int i=0;i<=n;i++){float q=i==n?t:t*(float(i)+.5)/float(n),k=1.-pow(1.-min(q,1.),a.y>0.?1.45:1.75),ph=b.x-.26*cl+(b.y-b.x-.72*cl+uEd[4].y)*k+(lag*1.1+sw+wt.z+rb.y*4.2-pr*.9)*q,y=clamp(b.z+(b.w+wt.x+rb.x*6.5)*q*(.55+.45*q)+c.w*sin(q*4.2+c.y),-1.4,1.4);
    D=cos(y)*(cos(ph)*N+sin(ph)*B)+sin(y)*X;Q=cos(ph)*B-sin(ph)*N;if(i<n)C+=D*L*t/float(n);}
  return C-Ns*.012*(1.-smoothstep(.0,.8,t/e));}
`;
const VS_LASH=VS_PASS+SHAFT+`layout(location=0) in vec2 g; // along, side
layout(location=1) in vec4 a; // root x, side of lid, row, length
layout(location=2) in vec4 b; // lift at root, lift at tip, sideways lean at root, extra lean at tip
layout(location=3) in vec4 c; // radius, phase, tone, waviness
layout(location=4) in vec4 wt; // wet: pull sideways, how wet, droop
flat out float Wt;
out vec3 P,T;out vec3 W,Nt;out vec2 U;flat out vec3 K;out vec3 G; // sides of a tube are numbered from 2 up, the two edges of a flat ribbon -1 and 1
void main(){
  float t=g.x*mix(1.,g.x,.45),L=a.w*uEd[4].x,e=.034/L;vec3 R,X,Ns,D,Q,C=shaft(a,b,c,wt,t,D,Q,R,X,Ns);Wt=wt.y;float r=c.x*uEd[4].z*(1.+uEd[3].y*(.30+.35*t))*(.84-.07*smoothstep(.02,.34,t))*mix(mix(.62,1.,smoothstep(.02,.16,t)),1.,smoothstep(4.,9.,uZm.y))*(uPass==0||uPass==3?1.:.45+.55*smoothstep(.0,.05,t))*pow(max(1.-t,0.),.72);
  G=vec3(t*L+.034-min(.034,.07*L),r,0.);r+=uPass==0?max(.00016-r*.03,.45*uZm.x):0.;
  vec3 V=normalize(uPass==0?uCam.xyz-C:uPass==1?uKey.xyz:uPass==2?uCur.xyz-C:mat3(uEye)*vec3(0.,0.,1.1)-C);
  W=normalize(cross(D,V));P=C+W*r*g.y;T=D;Nt=V;
  if(g.y>1.5){float th=(g.y-2.)*6.2831853;Q=normalize(Q-D*dot(Q,D));vec3 Z=cross(D,Q);Nt=cos(th)*Q+sin(th)*Z;P=C+Nt*r;G.z=th;} // the seam runs along the hidden, hollow side
  U=vec2(t,g.y);K=vec3(c.z,c.y,a.y);
  gl_Position=fract(c.y*7.77)>uEd[4].w?vec4(9.,9.,9.,1.):proj(P);}`;
/* a lash that has come out and lies on the eye: it follows the curve of the eyeball, or of the lid once tears have carried it over the edge */
const VS_LOOSE=VS_PASS+`layout(location=0) in vec2 g;flat out float Wt;out vec3 P,T;out vec3 W,Nt;out vec2 U;flat out vec3 K;out vec3 G;
vec3 mid(float t){float s=(t-.5)*uLa.w,L2=uLa.w*uLa.w,k=uLb.x;vec2 q=uLa.xy+rot(uLa.z)*vec2(s,k*(s*s-L2/12.)+k*s*s*s*.9);float e=edgeL(q.x),o=smoothstep(e+.050,e+.004,q.y),z=mix(bayZ(q),lowerS(q).z,o);return vec3(q,z+.0045+.016*smoothstep(.65,1.,t)*(1.-o)*(1.-uLb.z)+.02*o*(1.-o));}
void main(){float t=g.x;vec3 C=mid(t),D=normalize(mid(t+.012)-mid(t-.012)),Q=normalize(vec3(C.xy,max(C.z,.2)));Q=normalize(Q-D*dot(Q,D));vec3 Z=cross(D,Q);float th=(g.y-2.)*6.2831853,r=.0036*uEd[4].z*(.5+.5*smoothstep(.0,.05,t))*pow(max(1.-t,0.),.6)+(uPass==0?max(.00016,.42*uZm.x):0.);
  Nt=cos(th)*Q+sin(th)*Z;P=C+Nt*r;T=D;W=Z;U=vec2(t,g.y);K=vec3(.35,1.7,1.);G=vec3(t*uLa.w+.12,r,th);Wt=.55;gl_Position=proj(P);}`;
// the mouth of the follicle every lash comes out through: the skin rises a little toward the hair, rounds over in a soft lip and turns down into a narrow, dark canal.
// Its foot lies exactly on the skin, so the skin's own map runs on over it without a break
const VS_SLEEVE=VS_PASS+SHAFT+`layout(location=0) in vec2 g;layout(location=1) in vec4 a;layout(location=2) in vec4 b;layout(location=3) in vec4 c;layout(location=4) in vec4 wt;
out vec3 P,N,Tg;out vec2 U;out vec2 I;flat out int S;out float Cn;
// distance from the axis and height over the skin, both in hair radii
vec2 lipP(float u,float H){return u<.52?vec2(mix(3.3,1.46,u/.52),H*pow(smoothstep(0.,1.,u/.52),1.6)):u<.76?vec2(1.30+.16*cos((u-.52)/.24*2.6),H+.15*sin((u-.52)/.24*2.6)):vec2(mix(1.163,1.07,(u-.76)/.24),H+.077-(u-.76)/.24*2.6);}
void main(){float th=(g.y-2.)*6.2831853,L=a.w*uEd[4].x,s1=a.y>0.?1.:-1.;S=a.y>0.?0:2;vec3 R,X,Ns,D,Q,C=shaft(a,b,c,wt,min(.034/L,.07),D,Q,R,X,Ns);float rh=c.x*uEd[4].z*.86;
  // the skin around the root, bent as it really is
  float x=a.x,tk=thick(x),RC=rimC(tk),q=LR(a.y)+a.z-RC,tt=S==0?q/max(creaseY(x)-edgeU(x)-RC,.002):q/(2.7+edgeL(x)-RC);if(S==2)tt=(-.3+sqrt(.09+2.8*max(tt,0.)))/1.4;
  float bb=q<0.?clamp((LR(a.y)+a.z+tk)/(RC+tk),0.,1.)*MB:MB+(1.-MB)*sat(tt),db=q<0.?.011:.010;vec2 u0,u1,u2,i0,i1,i2;skinP(S,x,bb,u0,i0);vec3 P1=skinP(S,x,bb+db,u1,i1)-R,P2=skinP(S,x,bb-db,u2,i2)-R,tb=normalize(P1-P2);tb=normalize(tb-Ns*dot(tb,Ns));vec3 tx=normalize(cross(tb,Ns));if(tx.x<0.)tx=-tx;
  float a1=dot(P1,tb),a2=dot(P2,tb),h1=dot(P1,Ns),h2=dot(P2,Ns),dn=max(dot(D,Ns),.30);vec3 O=C-D*dot(C-R,Ns)/dn; // where the axis passes through the skin
  Q=normalize(Q-D*dot(Q,D));vec3 Z=cross(D,Q),dir=cos(th)*Q+sin(th)*Z;
  float w=.30*sin(th*2.+c.y*5.)+.18*sin(th*3.+c.y*11.)+.10*sin(th*7.+c.y*3.)+.05*sin(th*13.+c.y*8.),H=(.42+.30*fract(c.y*7.))*(1.+.45*w)*mix(.42,.12,a.y>0.?smoothstep(.3,.9,uLid.z):0.),u=g.x;vec2 p0=lipP(u,H),pA=lipP(min(u+.01,1.),H),pB=lipP(max(u-.01,0.),H);
  p0.x+=.10*w*smoothstep(.25,.5,u)*smoothstep(.80,.6,u);
  vec3 f=dir*p0.x*rh;f-=D*dot(f,Ns)/dn;float al=dot(O+f-R,tb),ax=dot(O+f-R,tx),zz=h1*al*(al-a2)/(a1*(a1-a2))+h2*al*(al-a1)/(a2*(a2-a1)); // on the bent skin
  P=R+tb*al+tx*ax+Ns*(zz+.00002)+mix(Ns,D,smoothstep(.1,.5,u))*p0.y*rh;
  vec2 t2=normalize(pA-pB);vec3 rd=normalize(f-Ns*dot(f,Ns));vec3 ns=normalize(Ns-tb*(h1*(2.*al-a2)/(a1*(a1-a2))+h2*(2.*al-a1)/(a2*(a2-a1))));N=normalize(ns*(-t2.x)+rd*t2.y);N=normalize(mix(ns,N,smoothstep(.0,.18,u)));
  Cn=max(smoothstep(.70,.86,u),.001);Tg=normalize(X);float k=al/(a1-a2);U=vec2(x+ax,u0.y+(u1.y-u2.y)*k);I=mix(i0+(i1-i2)*k,vec2(i0.x,1.),smoothstep(.2,.5,u));gl_Position=fract(c.y*7.77)>uEd[4].w?vec4(9.,9.,9.,1.):proj(P);}`;
// downy hair that grows out of the skin itself
const VS_FUZZ=VS_PASS+`layout(location=0) in vec2 g;layout(location=1) in vec4 a; // x, b, strip, length
layout(location=2) in vec4 b; // angle, lift, phase, tone
out vec3 P,N,W;out vec2 U;flat out float K;
void main(){vec2 u,i;int s=int(a.z);float bb=a.y;if(s==0){float ye=edgeU(a.x),RC=.074,yc=max(creaseY(a.x),ye+RC+.002);bb=MB+(1.-MB)*(a.y-RC)/(yc-ye-RC);}
  vec3 R,X,Y;for(int j=0,m=s+4;j<min(m,3);j++){vec3 q=skinP(s,a.x+(j==1?.006:0.),clamp(bb,0.,1.)+(j==2?.004:0.),u,i);if(j==0)R=q;else if(j==1)X=q-R;else Y=q-R;}if(bb>1.||bb<MB)R.z-=5.;
  if(s==2)Y=-Y;vec3 n=normalize(cross(X,Y)+1e-9);if(n.z<0.)n=-n;vec3 T=normalize(X),B=cross(n,T);
  vec3 D=T*cos(b.x)+B*sin(b.x);float t=g.x;vec3 C=R+a.w*(D*t+n*(b.y*t-b.y*.75*t*t)+T*.25*sin(b.z)*t*t);
  vec3 V=normalize(uCam.xyz-C);W=cross(D+n*(b.y-b.y*1.5*t),V);{float l=length(W);W=l>1e-3?W/l:T;}P=C+W*g.y*.00080*sqrt(max(1.-t,0.))*smoothstep(-.02,.08,t);N=n;U=g;K=b.w;gl_Position=proj(P);}`;
const VS_CHAIR=VS_PASS+CORNER+`layout(location=0) in vec2 g;layout(location=1) in vec4 a;layout(location=2) in vec4 b;out vec3 P,N,W;out vec2 U;flat out float K;
void main(){vec2 r=CC0+a.xy*vec2(.128,.100);float e=.004;vec3 R=vec3(r,fl(r)+.001),n=normalize(vec3(fl(r-vec2(e,0))-fl(r+vec2(e,0)),fl(r-vec2(0,e))-fl(r+vec2(0,e)),2.*e));
  vec3 D=normalize(vec3(cos(a.z),sin(a.z),0.)-n*dot(vec3(cos(a.z),sin(a.z),0.),n));float t=g.x;vec3 C=R+a.w*(D*t*.8+n*(b.x*t-b.x*.55*t*t)+vec3(-D.y,D.x,0.)*.3*sin(b.y)*t*t);
  vec3 V=normalize(uCam.xyz-C);W=normalize(cross(D+n*(b.x-1.1*b.x*t),V)+1e-6);P=C+W*g.y*.00062*sqrt(max(1.-t,0.))*smoothstep(-.04,.10,t);N=n;U=g;K=b.z;gl_Position=proj(P);}`;
// the lids and lashes as the cornea sees them
const VS_MSKIN=`uniform mat4 uMV;
vec4 fish(vec4 v){float l=length(v.xyz),z=max(-v.z/l,-.80);return vec4(v.xy/l/(1.+z)/1.8,l*.6-1.,1.);}
layout(location=0) in vec3 g;out vec3 P,N;flat out int S;void main(){S=int(g.z);float x=colX(g.x);vec2 a,b;vec3 X,Y;for(int j=0,m=S+4;j<min(m,3);j++){vec3 q=skinP(S,x+(j==1?.006:0.),j==2?min(g.y+.006,1.):g.y,a,b);if(j==0)P=q;else if(j==1)X=q-P;else Y=q-P;}if(S==2)Y=-Y;N=normalize(cross(X,Y)+1e-9);P.z-=.55*smoothstep(-1.15,-2.,P.x)+.10*smoothstep(.55,.9,P.y);gl_Position=fish(uMV*vec4(P,1.));}`;
const FS_MSKIN=`in vec3 P,N;flat in int S;layout(location=0) out vec4 o;void main(){vec3 n=normalize(N);float k=sat(dot(n,uKey.xyz)*.8+.2);o=vec4((vec3(.52,.33,.26)*(uKeyC.rgb*uKey.w*k*.30+.05)+vec3(.02,.008,.005))*.55,1.);}`;
// whoever sits in front of the screen, as a faint picture in the wet front of the eye. Seen by the webcam, so left and right are turned back
const FS_MCAM=`in vec2 v;out vec4 o;uniform sampler2D tS;uniform vec4 uK;void main(){vec2 m=(v*2.-1.)*1.8;float d=dot(m,m),z=(1.-d)/(1.+d);if(z<.2)discard;vec2 q=vec2(-m.x,m.y)*2./(1.+d)/z,u=(q-vec2(0.,uK.w))/uK.xy;u=-u;float e=smoothstep(1.02,.55,max(abs(u.x),abs(u.y)));if(e<=0.)discard;vec3 c=textureLod(tS,vec2(.5+.5*u.x,.5+.5*u.y),0.).rgb;c*=c;o=vec4(c*uK.z*e,0.);}`;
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
/* every frame looks through each pixel at a slightly different spot, and what the last few frames saw is kept: many samples a pixel for the price of one.
   The older picture is moved along with the camera, and held to what the pixel's surroundings show now, so nothing smears */
const FS_TAA=`in vec2 v;out vec4 o;uniform sampler2D tS,tH;uniform mat4 uPM;uniform vec4 uA; // uA: share of the new frame, camera moved, change of focus
vec3 tm(vec3 c){c=max(c,0.);return c/(1.+max(c.r,max(c.g,c.b)));}
vec4 cat(vec2 u){vec2 s=vec2(textureSize(tH,0)),p=u*s,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,q=(c+w2/w)/s,a=(c-1.)/s,b=(c+2.)/s;
  vec4 r=textureLod(tH,q,0.)*w.x*w.y+textureLod(tH,vec2(a.x,q.y),0.)*w0.x*w.y+textureLod(tH,vec2(b.x,q.y),0.)*w3.x*w.y+textureLod(tH,vec2(q.x,a.y),0.)*w.x*w0.y+textureLod(tH,vec2(q.x,b.y),0.)*w.x*w3.y;
  return r/(w.x*w.y+(w0.x+w3.x)*w.y+w.x*(w0.y+w3.y));}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(tS,0)-1;vec4 c=texelFetch(tS,p,0);vec3 k=tm(c.rgb),a=k,b=k*k;float z0=c.a,z1=c.a;
  for(int i=0;i<4;i++){vec4 t=texelFetch(tS,clamp(p+(i<2?ivec2(i*2-1,0):ivec2(0,i*2-5)),ivec2(0),m),0);vec3 q=tm(t.rgb);a+=q;b+=q*q;z0=min(z0,t.a);z1=max(z1,t.a);}
  a/=5.;vec3 s=sqrt(max(b/5.-a*a,0.))*(uA.y>.5?1.35:1.9)+.0015;vec2 u=v;vec4 h;
  if(uA.y>.5){vec2 n=v*2.-1.;vec3 d=uCamF.xyz+uCamR.xyz*n.x*uCamR.w+uCamU.xyz*n.y*uCamU.w;vec4 q=uPM*vec4(uCam.xyz+d*((c.a+uCamF.w-uCam.z)/d.z),1.);u=q.xy/q.w*.5+.5;h=max(cat(u),vec4(vec3(0.),-99.));}else h=texelFetch(tH,p,0);
  if(any(greaterThan(abs(u-.5),vec2(.5)))){o=c;return;}
  vec3 H=clamp(tm(h.rgb),a-s,a+s),r=mix(H,k,uA.x);o=vec4(r/max(1.-max(r.r,max(r.g,r.b)),.003),mix(clamp(h.a+uA.z,z0,z1),c.a,uA.x));}`;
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
vec3 scene(vec2 u){vec4 s=uSS>1.1?shrink(u):texture(tS,u);if(uSh>.01){vec2 e=1./vec2(textureSize(tS,0));vec3 a=texture(tS,u+vec2(e.x,0.)).rgb,b=texture(tS,u-vec2(e.x,0.)).rgb,c=texture(tS,u+vec2(0.,e.y)).rgb,d=texture(tS,u-vec2(0.,e.y)).rgb,mn=min(min(a,b),min(c,d)),mx=max(max(a,b),max(c,d));s.rgb=clamp(s.rgb+(s.rgb-(a+b+c+d)*.25)*uSh,min(mn,s.rgb),max(mx,s.rgb));}if(uRes.z<=.05)return max(s.rgb,0.);vec4 d=texture(tD,u);float c=max(abs(clamp(s.a*uRes.z,-26.*RS,26.*RS))*.5,d.a);
  return mix(max(s.rgb,0.),d.rgb,smoothstep(.45,1.5,c));}
vec3 plain(vec2 u){vec4 s=texture(tS,u);if(uRes.z<=.05)return max(s.rgb,0.);vec4 d=texture(tD,u);float c=max(abs(clamp(s.a*uRes.z,-26.*RS,26.*RS))*.5,d.a);return mix(max(s.rgb,0.),d.rgb,smoothstep(.45,1.5,c));}
vec3 tone(vec3 x){ // filmic curve with a soft highlight desaturation
  float p=max(x.r,max(x.g,x.b));x=mix(x,vec3(dot(x,vec3(.25,.6,.15))),.55*smoothstep(1.5,14.,p));
  x*=.92;vec3 a=x*(2.51*x+.03),b=x*(2.43*x+.59)+.14;return sat(a/b);}
vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
float tri(vec2 p){float a=h21(p+fract(uMisc.w*.137)*91.),b=h21(p+47.+fract(uMisc.w*.137)*91.);return a+b-1.;}
`;
// light that entered the skin leaves it blurred, red furthest: six gaussians measured on real skin
const FS_SSSD=`in vec2 v;out vec4 o;uniform sampler2D tS;uniform float uL;vec4 S(vec2 u){return min(max(textureLod(tS,u,uL),0.),40.);}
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
    k+=L(.080*u)*vec3(.155,.215,.289)+L(.22*u)*vec3(.185,.306,.319)+L(.433*u)*vec3(.250,.198,.029)+G(.753*u)*vec3(.180,.037,.003)+G(1.41*u)*vec3(.105,.004,0.)+G(2.72*u)*vec3(.025,0.,0.);
#else
    k+=L(.080*u)*vec3(.143,.215,.289)+L(.22*u)*vec3(.150,.316,.324)+L(.433*u)*vec3(.207,.198,.024)+L(.753*u)*vec3(.180,.027,.003)+G(1.5*u)*vec3(.220,.004,0.);
#endif
  o=vec4(k,1.);}`;
const FS_SSS=`in vec2 v;out vec4 o;uniform sampler2D tS,tD0,tK;void main(){vec4 s=texture(tS,v),d=texture(tD0,v);vec3 c=dec(s.rgb);if(d.a>.003){vec3 r0=vec3(.10,.24,.36),r1=mix(r0,vec3(.66,.72,.78),uZm.z);c+=d.rgb*r1+textureLod(tK,v,0.).rgb*pow(vec3(d.a),vec3(.86,1.06,1.03))*(1.-r1)/(1.-r0);}o=vec4(min(c,vec3(400.)),s.a);}`;

const FS_FILM=FILM.replace('x*=.92;vec3 a=x*(2.51*x+.03),b=x*(2.43*x+.59)+.14;return sat(a/b);','x*=.86;vec3 a=x*(2.40*x+.075),b=x*(2.36*x+.62)+.155;return sat(a/b);')+`void main(){vec2 q=v-.5;float asp=uRes.x/uRes.y;float r2=dot(q*vec2(asp,1.),q*vec2(asp,1.));
  vec2 ca=q*r2*.00055;vec3 c=scene(v);if(r2>.10){vec3 p0=plain(v);c.r=max(c.r+plain(v+ca).r-p0.r,0.);c.b=max(c.b+plain(v-ca).b-p0.b,0.);}
  c*=1.-.13*smoothstep(.15,1.35,r2);c*=1.08*uRes.w;c=tone(c);float l=dot(c,vec3(.3,.6,.1));c=mix(c,c*c*(3.-2.*c),.34);l=dot(c,vec3(.3,.6,.1));c=mix(l*vec3(1.05,.985,.95),c,mix(.72,1.,smoothstep(.01,.13,l))); // deep shade loses color, on film and to the eye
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
const VS_IRIS=IRIS_COMMON+`uniform vec4 uQ,uRr;uniform float uC2;uniform vec4 uA,uB;uniform vec2 uC;uniform float uUm; // A: count,r0,r1,width  B: h0,h1,wander,colour bias  C: jitter r, kind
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
    float wv=(uC.y<.5?1.:0.)*smoothstep(.34,.72,r)*smoothstep(1.02,.90,r)*(.0003+.0007*q2.x*q2.x)*sin(r*(70.+34.*vn(vec2(th*2.6,uSeed+8.)))+6.*vn(vec2(th*6.,r*2.+uSeed))+4.1*q.x+q2.y*3.4)*(.45+1.1*vn(vec2(th*2.2,uSeed+4.)));
    th=push(th,r,6.2831853*(f+q.z)/uA.x,uB.x<.12?.25:uB.x<.18?.55:1.);th+=wv;
    float R=mix(.2,1.,r);p[k]=R*vec2(cos(th),sin(th));if(k==1)D.w=r;}
  vec2 tg=normalize(p[2]-p[0]+1e-9);
  float w=uA.w*(.55+.9*q2.x)*(.35+.65*sin(PI*sat(t*.97+.015)))*(1.+.35*sin(t*17.+q.x*9.))*smoothstep(0.,.055,t)*smoothstep(1.,.93,t)*(1.+1.15*smoothstep(4.2,1.4,uUm)*smoothstep(.0085,.0050,uA.w)*(uC.y<.5?1.:0.)); /* seen closer, strands turn out to be soft cords that touch, not separate hairs */
  s=side*w;Wd=w;Id=f+uA.y*977.+uA.x;H=mix(uB.x,uB.y,q2.z)*(.82+.18*sin(t*6.+q.y*6.3));R=D.w;D.xyz=vec3(q.y,q2.y,uB.w);
  gl_Position=vec4((p[1]+vec2(-tg.y,tg.x)*w*side-uQ.xy)/uQ.zw,-H,1.);}`;
const FS_IRIS=`in float s;in float Wd;float S_(){return clamp(s/max(Wd,1e-9),-1.,1.);}float s_;
#define s s_
in vec4 D;in float R,H;flat in float Id;uniform vec4 uQ,uRes2;uniform float uUm;
/* inside a strand: collagen bundles about 5 um across, each a rope of finer fibrils, all winding slowly along it */
float rid(float x,float y){return 1.-abs(2.*vn(vec2(x,y))-1.);}
float rope(){float a=smoothstep(1.0,.45,uUm);if(a<=0.)return .5;float y=s*Wd*5000.,l=R*4000.,g=y+2.6*sin(l/47.+Id)+1.3*sin(l/19.+Id*3.);
  float f=rid(g/5.4+Id*7.,l/130.+Id),b=smoothstep(1.4,.55,uUm),c=smoothstep(.35,.12,uUm);f=mix(.5,f,a);if(b>0.)f+=b*.24*(rid(g/1.35+Id*3.+.5*sin(l/23.),l/46.)-.5);if(c>0.)f+=c*.20*(rid(g/.31+Id,l/15.)-.5);return sat(f);}
layout(location=0) out vec4 c;uniform vec3 uFib,uDeep,uCol,uPig;uniform vec4 uMix;uniform float uSeed;uniform vec2 uKind; // height pass?, opacity
float gold(vec2 p,float r){float a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float n=fbm(q*2.6+r*1.7+uSeed)-.5,m=fbm(q*8.+r*3.+uSeed*2.)-.5,k=vn(vec2(a*23.,r*1.3+uSeed))-.5;return smoothstep(uMix.x+uMix.y*.85,uMix.x-uMix.y*.5,r+n*.58+m*.34+k*.17);}
void main(){s_=S_();float g=exp(-s*s*2.6);
  float ro=rope(),rk=smoothstep(1.0,.45,uUm),sf=smoothstep(4.2,1.4,uUm);
  if(uKind.x>.5){c=vec4(H*(.45+.55*g)*smoothstep(1.,.6,abs(s))+(ro-.5)*.014*rk*smoothstep(1.,.7,abs(s))*(.3+.7*smoothstep(2.,.2,uUm)*.0+.7),0.,0.,1.);return;}
  vec2 p=uQ.xy+(gl_FragCoord.xy/uRes2.xy*2.-1.)*uQ.zw;float col=sat(gold(p,R)+.30*(D.x-.5)*(1.-.6*sf));
  vec3 f=mix(uFib*vec3(1.04,1.,.93),uFib*vec3(.90,.96,1.02),D.x)*mix(1.,.72+.95*D.y*D.y*D.y,smoothstep(.30,.55,R)*(1.-.5*sf));f=mix(f,uCol*(.80+.4*D.y),col*(.72+.28*D.x));
  f=mix(f,uCol*vec3(.80,.52,.36),col*smoothstep(.26,.03,R+.10*(D.x-.5))*.62);f=mix(uDeep,f,sat((H-.10)*1.35+D.z));f*=mix(.78+.40*D.y,.93+.13*D.y,sf)*mix(1.,.86+.28*ro,rk);
  float al=uKind.y*g*(.55+.45*D.y);al=mix(al,min(al*.82,1.),sf);c=vec4(sqrt(sat(f*uMix.w))*al,al);}`;
const FS_IRISBG=`in vec2 v;layout(location=0) out vec4 c;uniform vec3 uFib,uDeep,uCol;uniform vec4 uMix,uQ;uniform float uSeed;uniform vec2 uKind;
void main(){vec2 p=uQ.xy+(v*2.-1.)*uQ.zw;float r=(length(p)-.2)/.8,a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float n=fbm(q*5.+r*3.+uSeed)*.6+.4*fbm(vec2(a*16.,r*3.));
  if(uKind.x>.5){c=vec4(.05+.12*n,0.,0.,1.);return;}
  vec3 d=mix(uDeep*.45,uDeep*1.1,n);d=mix(d,uCol*.30,smoothstep(uMix.x+.2,uMix.x-.1,r+(fbm(q*2.6+uSeed)-.5)*.6)*.75);c=vec4(sqrt(sat(d*uMix.w)),1.);}`;
const FS_IRISN=`uniform float uSeed,uUm;
// the front layer is a web: strands that part, meet again and run on. Here and there, most of all round the collarette, a mesh of it stands open and shows the dark floor. x: strand, y: open
vec2 web(float a,float r){float w=0.,op=0.;a+=.034*sin(r*29.+3.*vn(vec2(a*5.,2.))+uSeed)+.070*(vn(vec2(a*9.,r*8.+uSeed))-.5)+.009*(vn(vec2(a*27.,r*21.))-.5);float th_=a;r+=.022*(vn(vec2(a*7.+3.,uSeed))-.5)+.016*(vn(vec2(a*61.,r*34.))-.5);a+=.012*(vn(vec2(a*83.+5.,r*47.))-.5);for(int k=0;k<2;k++){float N=k==0?40.:74.,M=k==0?5.6:10.;vec2 q=vec2(a/6.2831853*N,r*M+float(k)*3.7),i=floor(q),f=q-i,id=i;float A=9.,B=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=i+g;c.x=mod(c.x,N);vec2 d=g+.10+.80*h22(c+uSeed*3.+float(k)*50.)-f;float l=dot(d,d);if(l<A){B=A;A=l;id=c;}else if(l<B)B=l;}
  float e=sqrt(B)-sqrt(A);w=max(w,smoothstep(.20,.02,e)*(k==0?1.:.55));float th=(k==0?.95:.985)-.40*exp(-pow((r-.40)/.090,2.))-.12*exp(-pow((r-.64)/.11,2.)),h=h21(id+9.+uSeed);if(h>th)op=max(op,smoothstep(.05,mix(.20,.52,smoothstep(.8,5.,uUm)),e)*(.50+.50*smoothstep(th,1.,h)));}
  {float v1=vn(vec2(th_*96.,r*7.)),v2=vn(vec2(th_*41.+9.,r*5.));op*=1.-.55*smoothstep(.52,.78,v1)-.30*smoothstep(.62,.80,v2);} /* single strands still bridge the gaps */
  float m=smoothstep(.17,.32,r)*smoothstep(.97,.82,r);return vec2(w,op)*m;}
in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 c2;uniform sampler2D tH,tC;uniform vec3 uPig,uFib,uCol,uDeep;uniform vec4 uMix,uQ;uniform vec4 uSpot[8];
float gold(vec2 p,float r){float a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float n=fbm(q*2.6+r*1.7+uSeed)-.5,m=fbm(q*8.+r*3.+uSeed*2.)-.5,k=vn(vec2(a*23.,r*1.3+uSeed))-.5;return smoothstep(uMix.x+uMix.y*.85,uMix.x-uMix.y*.5,r+n*.58+m*.34+k*.17);}
vec2 at(vec2 u){return uQ.xy+(u*2.-1.)*uQ.zw;}
/* from close by, an opening is where only the strands that stand highest still run across, and between them the next layer down is in view: finer strands in the shade. x: those, y: how much of the floor shows here */
float ridg(float x,float y){return 1.-abs(2.*vn(vec2(x,y))-1.);}
vec3 below(float a,float r,float op,float h0){float cl=smoothstep(6.5,2.4,uUm);if(cl<=0.||op<=.01)return vec3(0.);
  float w=.9*vn(vec2(a*13.,r*5.+uSeed)),f=.52*ridg(a*118.+w*2.6,r*3.1+uSeed)+.30*ridg(a*263.+w*4.+7.,r*6.7)+.18*ridg(a*610.+w*7.,r*13.);
  float n=.05*(vn(vec2(a*150.,r*60.))-.5)+.03*(vn(vec2(a*420.,r*160.))-.5);float T=mix(.10,.60,smoothstep(.02,.55,op))+n;return vec3(f,cl*(1.-smoothstep(T-.17,T+.08,h0)),cl);}
float R_(vec2 p){return (length(p)-.2)/.8;}
// position on the resting iris in micrometres, so cells come out round
vec2 rest(vec2 p){float r=max(R_(p),0.);return p/max(length(p),1e-4)*(.17+.335*pow(r,.904))*12000.;}
float H(vec2 u,float base){vec2 p=at(u);float r=R_(p),a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));float h=base;{vec2 k=web(a,r);float nz=mix(.30,1.,smoothstep(1.2,3.5,uUm));h+=(.15*k.x-.05)*nz;vec3 lo=below(a,r,k.y,base);h-=.43*k.y*min(h,1.)*(1.-lo.z);h=mix(h,min(h,.04+.34*lo.x),lo.y);}
  // contraction furrows
  float f=0.;for(int i=0;i<5;i++){float fi=float(i);float rr=.47+.098*fi+.030*sin(a*(1.+mod(fi,3.))+fi*2.+uSeed)+.018*sin(a*5.+fi*4.);
    f+=exp(-pow((r-rr)/.024,2.))*smoothstep(.50,.82,vn(q*2.2+fi*7.+uSeed));}
  h-=.15*f;
  // pupillary ruff: the pigment epithelium turns forward in a row of small folds
  float b=abs(fract(a*70./6.2831853+.3*vn(vec2(a*20.,1.)))-.5)*2.;h+=.45*exp(-pow((r-.004)/.017,2.))*(1.-.55*b*b);
  return h*smoothstep(1.06,.93,r);}
/* branching pigment cells of the stroma and border layer: a slim body with a few long wavy arms. x: cover, y: height, z: body */
vec3 melano(vec2 m,float dens,float s0){vec2 g=m/s0,i=floor(g);vec3 k=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),h=h22(c+uSeed);if(h21(c+3.7)>dens)continue;
    vec2 d=(g-c-.15-.7*h)*s0;float l=length(d);if(l>s0*.95)continue;vec2 cp=(c+.15+.7*h)*s0;float a0=atan(cp.y,cp.x)+1.5*(h21(c+11.)-.5);mat2 M=rot(-a0);vec2 e=M*d;e+=1.8*vec2(vn(m*.16)-.5,vn(m*.16+7.)-.5);
    // slim, lying along the fibres, arms mostly from the two ends
    float bd=length(e/vec2(12.+5.*h21(c+60.),3.6+2.4*h21(c+61.))),co=smoothstep(1.35,.25,bd)*.9,z=co;
    for(int j=0;j<6;j++){float fj=float(j),q=h21(c+fj*5.1+20.),en=mod(fj,2.),a=en*3.1416+(q-.5)*1.9,L=(18.+42.*h21(c+fj*3.3+40.))*step(.22,h21(c+fj*2.7+50.));vec2 u=rot(a)*(e-vec2(en<.5?7.:-7.,0.));if(u.x<-2.||u.x>L)continue;
      float w=2.5*pow(max(1.-u.x/L,0.),1.5)+.55,yy=u.y+(3.4*sin(u.x/9.+q*6.)+1.5*sin(u.x/3.7+q*19.))*smoothstep(0.,16.,u.x);
      float arm=(.80-.55*u.x/L)*smoothstep(w*1.5,0.,abs(yy))*smoothstep(-2.,1.,u.x);co=max(co,arm);z=max(z,arm*.4);}
    {float ed=smoothstep(.95,.72,l/s0);co*=ed;z*=ed;}if(co>k.x)k=vec3(co,z,smoothstep(1.,.7,bd));}return k;}
void main(){vec2 sz=vec2(textureSize(tH,0)),e=vec2(1./sz.x,0.),e2=vec2(0.,1./sz.y);float h0=textureLod(tH,v,0.).r,h=H(v,h0);vec2 p=at(v);float r=R_(p),a=atan(p.y,p.x);vec2 q=vec2(cos(a),sin(a));
  vec2 g=vec2(H(v+e,textureLod(tH,v+e,0.).r)-H(v-e,textureLod(tH,v-e,0.).r),H(v+e2,textureLod(tH,v+e2,0.).r)-H(v-e2,textureLod(tH,v-e2,0.).r))/(2.*uQ.zw*vec2(e.x,e2.y)*2.)*2.; // per unit of the map
  vec2 e3=e*3.,e4=e2*3.;vec2 g2=vec2(textureLod(tH,v+e3,1.).r-textureLod(tH,v-e3,1.).r,textureLod(tH,v+e4,1.).r-textureLod(tH,v-e4,1.).r)/(6.*uQ.zw*vec2(e.x,e2.y)*2.)*2.;
  float tx=uQ.z/sz.x,ao=0.;for(int i=0;i<2;i++){float o0=i==0?.0039:.0156,rad=min(o0,tx*(i==0?14.:60.));ao+=sat((textureLod(tH,v,log2(rad/tx)).r-h)*(i==0?1.5:1.2)*min(pow(o0/rad,.45),6.))*(i==0?.6:.4);}
  vec3 c=textureLod(tC,v,0.).rgb;c*=c;
  float ru=smoothstep(.034,.0,r);c=mix(c,vec3(.030,.014,.007),ru*.95);
  for(int i=0;i<8;i++){vec4 s=uSpot[i];float d=length((p-s.xy)*(1.+.5*vn(p*30.)))/max(s.z,1e-4);c=mix(c,uPig*(.6+.8*vn(p*60.)),s.w*smoothstep(1.,.45,d));}
  c*=(.72+.56*fbm(q*3.4+r*2.6+uSeed))*mix(.42,1.,smoothstep(.12,.50,h));{vec2 k=web(a,r);float w=k.x*mix(.30,1.,smoothstep(1.2,3.5,uUm));vec3 lo=below(a,r,k.y,h0);c*=1.-.44*k.y*(1.-lo.z);c=mix(c,c*1.22+mix(uFib,uCol,gold(p,r)*.8)*.20,w*.70*(1.-lo.y));float gd=gold(p,r);vec3 dk=mix(uFib,uCol,gd*.8)*mix(vec3(.15,.125,.10),vec3(.86,.80,.72),pow(sat((lo.x-.22)/.62),1.5));dk*=mix(1.,.62,smoothstep(.25,.6,k.y));c=mix(c,dk,lo.y*.90);}
  c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.06,1.03,.94),.22*smoothstep(.35,.7,fbm(q*2.+r*4.+uSeed+9.))); // milky stroma
  // cells, once they are large enough to see
  float vis=smoothstep(4.5,1.6,uUm);vec2 dg=vec2(0);if(vis>0.){float sunk=.30+.70*smoothstep(-.012,.030,textureLod(tH,v,min(log2(.0022/tx),6.)).r-h0);vec2 m=rest(p);float go=gold(p,r),de=.16+.56*go,on=vis*smoothstep(.02,.06,r)*smoothstep(1.02,.94,r);
    vec3 M=melano(m,de,58.),M2=melano(m*1.13+700.,de*.8,43.);if(M2.x*.8>M.x)M=M2*.8;float gr=smoothstep(.45,.12,uUm),dots=gr>0.?mix(1.,.62+.76*smoothstep(.35,.75,vn(m*1.15)*.65+vn(m*2.4+9.)*.35),gr):1.;
    M.x*=.55+.75*smoothstep(.2,.8,vn(m*.22+40.));c=mix(c,c*mix(vec3(.62,.42,.26),vec3(.52,.34,.20),dots-.4),M.x*on*mix(.40,.80,go)*sunk); // the cells lie inside the clear tissue, so they only stain what is over and under them
    float dx=tx*24000.;vec3 Mx=melano(rest(at(v+e)),de,58.),My=melano(rest(at(v+e2)),de,58.);dg=vec2(Mx.y-M.y,My.y-M.y)*on*sunk*.0025/(uQ.zw*vec2(e.x,e2.y));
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
  float pz=smoothstep(.492,.505,r)*smoothstep(.560,.535,r)*smoothstep(.35,.75,abs(sin(a)))*s0;if(pz>0.){float t=a*62.+.5*vn(vec2(a*30.,r*40.))+.9*vn(vec2(a*9.,r*13.)),i=floor(t),f=abs(t-i-.5-.25*(h11(i)-.5));float k=smoothstep(.22,.10,f*(1.+.5*h11(i+3.)))*step(.18,h11(i+9.));k*=smoothstep(.40,.72,vn(vec2(a*4.3,3.)))*(.35+.65*h11(i+13.));w+=pz*k*.40;h+=pz*k*2.5;}
  if(um<22.){vec2 q=m/170.,i=floor(q),j=h22(i+40.);float on=step(h21(i+50.),.34*smoothstep(.62,.50,r));float d=length(q-i-.2-.6*j)*(1.+.6*vn(m/9.));w-=on*smoothstep(.075,.03,d)*.8;}
  return vec3(h,b,w);}
void main(){vec2 e=vec2(1./float(textureSize(tNil,0).x),0.);e=vec2(1./uTexN.x,1./uTexN.y);vec3 c=surf(v),x=surf(v+vec2(e.x,0.)),y=surf(v+vec2(0.,e.y));
  float d=2.*e.x*uQ.z*3.5*12000.;o=vec4((x.x-c.x)/d,(y.x-c.x)/d,sat(c.y),clamp(c.z,-1.,1.));}`.replace("vec2 e=vec2(1./float(textureSize(tNil,0).x),0.);e=","vec2 e=").replace('uniform float uUm;','uniform float uUm;uniform vec2 uTexN;');

// ---------- skin, built up in layers of real height (unit = 12 mm) ----------
// tension field: lines run round the eye like ripples and splay over the cheek
const FIELD=`// offset from the closed slit between the lids: no centre point, so no whorl
vec2 slit(vec2 p){float x=p.x+.2,o=sqrt(max(abs(x)-.95,0.)*max(abs(x)-.95,0.)+.0004)-.02;return vec2(sign(x)*o+.10*x,(p.y-(cantY(p.x)-fLoM(lidu(p.x))*.44))*1.25);}
float tens(vec2 p){vec2 q=slit(p);float a=atan(q.x,abs(q.y)+.02)*(q.y>0.?-1.:1.);return a+.38*(fbm(p*1.3+3.)-.5)*2.+.22*(fbm(p*4.1)-.5);}
float lidNear(vec2 p){float k_=fLoM(lidu(p.x)),yu=cantY(p.x)-k_*.35,yl=cantY(p.x)-k_*.50;return (p.y>yu?smoothstep(.80,.34,p.y-yu):smoothstep(.62,.12,yl-p.y))*smoothstep(-1.92,-1.45,p.x)*smoothstep(1.80,1.22,p.x);}
// where on the wet edge of the lid: distance from its line, 0 at the globe .. 1 at the lash line
vec3 margin(vec2 p){float yu=upB(p.x),yl=loB(p.x),mid=(yu+yl)*.5,th=thick(p.x),RC=rimC(th),e=p.y>mid?p.y-yu:yl-p.y;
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
  if(cr){p.x=mix(-1.35,1.25,h.x);p.y=CY(p.x)+(h.y-.5)*(h.y-.5)*sign(h.y-.5)*.46+.012*sign(h.y-.5);keep=1.1;}float cq=cr?0.:smoothstep(.92,1.30,abs(p.x+.2)),ds=len*(1.-.35*cq)/20.,off=uF.y+(g.y-.5)*(uF.z+2.6*cq),a=0.; /* past the corners the lines lose their common direction, or the skin looks combed */
  for(int i=0;i<n;i++){a=(cr?atan(CY(p.x+.02)-CY(p.x-.02),.04):tens(p))+off+1.1*(vn(p*17.+h.z*9.)-.5);p+=vec2(cos(a),sin(a))*ds;}a=(cr?atan(CY(p.x+.02)-CY(p.x-.02),.04):tens(p))+off+1.1*(vn(p*17.+h.z*9.)-.5);
  float w=uW1.x*(.55+.9*g.z)*(.6+.8*vn(vec2(t*6.+h.z*30.,id)));D=uW1.y*(.35+1.1*h.z)*smoothstep(0.,.40,t)*smoothstep(1.,.58,t)*mix(1.,cr?1.:.62,L);
  if(cr)D*=smoothstep(1.24,.92,p.x)*smoothstep(-1.48,-1.2,p.x);else if(uW1.w>.5)D*=smoothstep(XL,XL-.22,p.x);
  D*=1.-.30*cq;if(h11(id+uF.w)>keep)D=0.;
  gl_Position=D<=0.?vec4(2.,2.,2.,1.):vec4((p+vec2(-sin(a),cos(a))*w*s)/(DU*.5),0.,1.);}`;
const FS_FUR=`in float s,t,D;out vec4 o;void main(){float k=max(1.-abs(s),0.);o=vec4(D*(k*k*(3.-2.*k)*.6+k*.4)*100.,0.,0.,1.);}`;
// pits, follicles and small blemishes stamped one by one
const VS_PIT=`layout(location=0) in vec4 a;layout(location=1) in vec4 b;out vec2 q;flat out vec4 K;uniform vec4 uQ;void main(){vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)*2.-1.;q=c*2.2;K=b;gl_Position=vec4((a.xy-uQ.xy+c*2.2*a.z)/uQ.zw,0.,1.);}`;
const FS_PIT=`in vec2 q;flat in vec4 K;layout(location=0) out vec4 o; // K: depth, rim, kind, seed
void main(){vec2 p=q*mat2(1.,.25*sin(K.w*9.),0.,1.+.35*sin(K.w*5.));float a=atan(p.y,p.x),r=length(p)*(1.+.16*sin(a*2.+K.w*7.)+.10*sin(a*3.+K.w*3.)+.12*(vn(p*3.+K.w*9.)-.5));
  float pit=exp(-pow(r/.78,3.2)),rim=exp(-pow((r-1.18)/.38,2.)),dome=exp(-r*r*.55);
  if(K.z>1.5){r=length(q*vec2(1.,K.x));o=vec4(K.y*(.5*exp(-pow((r-.70)/.34,2.))-2.3*exp(-r*r*.36))*100.,0.,exp(-r*r*.8)*.30,.42*exp(-r*r*2.2)+.06*exp(-r*r*.8)+2.6*smoothstep(.36,.27,r))*smoothstep(2.15,1.2,length(q));return;} // a lash root: a shallow dent, a thin collar round the shaft, darker skin where the shaft shows through
  o=K.z<.5?vec4((-K.x*pit+K.y*rim)*100.,pit*.9,0.,0.):vec4((K.y*1.7*dome*(1.-.8*smoothstep(.62,.20,r))-K.x*exp(-pow(r/.40,2.)))*100.,exp(-pow(r/.36,2.)),dome*.55,exp(-pow(r/.46,2.)));o*=smoothstep(2.15,1.2,length(q));}`;
/* the surface itself, at whatever magnification is asked for. Heights are in hundredths of a unit (120 um).
   glyphic net: furrows join neighbouring points of an uneven triangular lattice, so plateaus come out as
   triangles and lozenges, as they do on real skin; finer nets fill the plateaus */
const FS_SKINH=FIELD+`in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 x2;uniform sampler2D tF,tC,tP;uniform vec4 uQ,uCl;uniform float uTx;
const float CF=440.,UM=1./120.; // corneocytes per unit, one micrometre of height
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*sat(dot(q,d)/dot(d,d)));}
vec2 lp(vec2 c,float s){vec2 h=h22(c+s)-.5;return vec2(c.x+c.y*.5,c.y*.8660254)+h*.66;}
// x: how deep in a furrow, y: how close to one (both 0..1, no kinks where lines meet)
vec2 net(vec2 z,float s,float w,float miss){vec2 i=floor(vec2(z.x-z.y*.57735,z.y*1.1547));float f=1.,D=1.;
  for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 c=i+vec2(x,y),A=lp(c,s);for(int k=0;k<3;k++){vec2 h=h22(c*1.7+s*3.+float(k)*17.31);if(h.x<miss)continue;
    vec2 B=lp(c+(k==0?vec2(1,0):k==1?vec2(0,1):vec2(-1,1)),s);float d=seg(z,A,B);if(d>.55)continue;float k_=.35+.65*(h.x-miss)/(1.-miss),a=max(1.-pow(d/(w*(.85+1.35*h.y)),2.),0.),b=max(1.-d*d/.30,0.);f*=1.-k_*a*a*(1.6*a-.6*a*a*a);D*=1.-.8*k_*b*b*b;}}
  return vec2(1.-f,1.-D);}
vec2 along(vec2 p){vec2 z=vec2(p.x,p.y*1.125);return z+.022*vec2(vn(p*9.)-.5,vn(p*9.+31.)-.5)+.0048*vec2(vn(p*31.+3.)-.5,vn(p*31.+57.)-.5)+.0016*vec2(vn(p*83.+3.)-.5,vn(p*83.+57.)-.5)+.0013*vec2(vn(p*247.+3.)-.5,vn(p*247.+57.)-.5)+.00045*vec2(vn(p*760.+3.)-.5,vn(p*760.+57.)-.5)+.00014*vec2(vn(p*2300.+3.)-.5,vn(p*2300.+57.)-.5);}
// horny cells: flat, five or six sided, stacked like shingles; a few edges curl up. returns height (um), distance to the edge, tone, curl
vec4 corneo(vec2 q){vec2 i=floor(q),f=q-i;float p1=-1.,p2=-1.,h1=0.,h2=0.,e1=0.,t1=0.,l1=0.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 g=vec2(x,y),id=uCl.xy+i+g,h=h22(id+.5),d=f-g-.5-.50*(h-.5);float l=length(d);if(l>1.15)continue;
    float a=atan(d.y,d.x),k=h21(id+91.),n6=5.+floor(k*2.99),hx=.90/cos(mod(a+h.x*6.3,6.28318/n6)-3.14159/n6),r=(.70+.20*k)*mix(1.,hx,.75)*(1.+.045*sin(a*3.+h.y*6.3)+.020*sin(a*11.+k*20.)+.012*sin(a*23.+k*50.)),e=r-l;if(e<=0.)continue;
    float pr=h21(id+7.),li=pow(h21(id+53.),9.);vec2 tl=h22(id+23.)-.5;
    float z=pr*.9+dot(d,tl)*1.15+(.24+.4*h.y)*exp(-e*13.)+li*1.7*smoothstep(.30,.0,e)*sat(.25+dot(d/l,normalize(tl+1e-4)));
    if(pr>p1){p2=p1;h2=h1;p1=pr;h1=z;e1=e;t1=k;l1=li;}else if(pr>p2){p2=pr;h2=z;}}
  return vec4(mix(h2,h1,smoothstep(0.,max(.014,uTx*CF*2.8),e1)),e1,t1,l1*smoothstep(.30,.02,e1));}
vec2 poly(vec2 p,float s){vec2 i=floor(p),f=p-i;float A=9.,B=9.,t=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),d=g+.12+.76*h22(i+g+s)-f;float l=dot(d,d);if(l<A){B=A;A=l;t=h21(i+g+s+9.);}else if(l<B)B=l;}return vec2(sqrt(B)-sqrt(A),t);}
float rid(vec2 p){return 1.-abs(2.*vn(p)-1.);}
void main(){vec2 d=(v*2.-1.)*uQ.zw,p=uQ.xy+d,u=.5+p/DU;float L=lidNear(p),um=uTx*12000.;vec3 mg=margin(p);float mar=mg.z*smoothstep(.80,.48,mg.y),dry=1.-mar;
  float f=smooth3(tF,u),c=smooth3(tC,u),h=0.;vec2 z=along(p);
  float cl=smoothstep(3.2,.7,um); // close up, the strokes drawn for the whole face give way to the net of furrows and the cells themselves
  float s1=48.,s2=142.; /* one size everywhere: letting it change with the place stretched the net into waves beside the corners */vec2 n1=net(z*s1,3.,mix(.145,.115,L),.20),n2=net(z*s2+7.,11.,.17,.16);
  float am=(.45+1.1*vn(p*2.7+8.))*(1.-.38*smoothstep(-1.35,-1.9,p.x)),cut=max(max(n1.x*mix(.112,.058,L)*am,n2.x*mix(.056,.034,L)*(.6+.8*vn(p*13.))),f*mix(.54,.62,L)*(1.-.62*cl));
  h=-cut*(1.-.30*cl)-(mix(.072,.036,L)*(1.-.42*smoothstep(-1.35,-1.9,p.x))*(.25+1.5*smoothstep(.2,.8,vn(p*4.3+2.)))*n1.y+mix(.023,.018,L)*n2.y)*(1.-.35*cl); // plateaus are gently domed
  h=h*dry-c;h+=(.060*(fbm(p*vec2(61.,83.))-.5)+.030*(vn(p*240.)-.5))*dry+.60*(fbm(p*7.)-.5)+.20*(vn(p*17.+4.)-.5)*(1.-.5*L);
  {vec2 q=z*vec2(23.,50.)+.9*(vec2(vn(p*13.+3.),vn(p*13.+47.))-.5);h+=dry*mix(1.,.72,L)*(.44*(vn(q)-.5)+.19*(vn(q*vec2(1.9,2.13)+5.)-.5)+.05*(vn(q*4.3+9.)-.5))*(.55+.9*vn(p*5.1+21.));} /* the ground between the furrows is itself uneven: soft swellings, wider along the lines of the skin than across them */
  float vis=smoothstep(7.,2.6,um);vec4 k=vec4(0);float ba=0.;
  if(um<16.&&dry>.01){vec2 n3=net(z*s2*2.45+3.,29.,.17,.25);h-=(n3.x*.020+n3.y*.006)*dry*smoothstep(16.,6.,um);}
  if(vis>0.&&dry>.01){vec2 q=uCl.zw+d*CF+.42*vec2(vn(p*110.)-.5,vn(p*110.+9.)-.5);k=corneo(q);k.w*=.30*dry;float w=k.x;
    float f1=smoothstep(.9,.25,um),f2=smoothstep(.22,.07,um);
    if(f1>0.){vec2 r=rot(k.z*40.)*q+.085*vec2(vn(q*5.3)-.5,vn(q*5.3+9.)-.5);w+=f1*(.36*rid(r*vec2(7.,3.2)+k.z*30.)*rid(r*2.1+5.)+.17*rid(r*vec2(23.,15.)));}
    if(f2>0.){w+=f2*(.090*rid(q*62.)*vn(q*17.)+.040*vn(q*171.));
      // a few cocci live in the furrows, just under a micrometre each
      float col=smoothstep(.80,.90,vn(p*300.+5.)*.8+.2*vn(p*2600.))*smoothstep(.02,.08,cut);if(col>0.){vec2 b=(uCl.zw+d*CF)*36.,bi=floor(b);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=bi+vec2(x,y),j=h22(g+3.);if(h21(g+8.)>col*.72)continue;float r2=dot(b-g-.2-.6*j,b-g-.2-.6*j)*4.2;if(r2<1.){float hb=sqrt(1.-r2)*.42;ba=max(ba,hb*2.4);w+=hb;}}}}
    h+=w*UM*vis*dry*.36;}
  // the wet edge: smooth living cells, and the mouths of the oil glands
  if(mar>.01){vec2 q=p*vec2(60.,75.);h+=mar*(.22*(vn(q)-.5)+.05*(vn(p*vec2(230.,260.))-.5)+1.1*(vn(p*vec2(7.,5.))-.5)*.25+.05*(vn(p*vec2(34.,210.))-.5));
    float gx=p.x*12.5+.45*vn(vec2(p.x*5.,1.)),id=floor(gx);vec2 g=vec2((fract(gx)-.5-.16*(h11(id+5.)-.5))/12.5,(mg.y-.46-.045*(h11(id+3.)-.5)-.04*(vn(vec2(p.x*2.7,4.))-.5))*.186);float r=length(g*vec2(1.,1.+.3*h11(id)))/(.0040+.0016*h11(id+7.));
    float on=step(.08,h11(id+20.)),oil=h11(id+31.);h+=on*mg.z*(.026*exp(-pow((r-1.35)/.55,2.))-.080*exp(-pow(r/.86,4.))+oil*.050*exp(-r*r*1.4));x2.a=on*mg.z*exp(-pow(r/1.05,4.));
    float e=smoothstep(4.,1.3,um);if(e>0.){vec2 c2=poly(p*860.,3.);h+=mar*e*UM*smoothstep(0.,.30,c2.x)*(.55+.5*c2.y);k.z=mix(k.z,c2.y,mar);k.y=mix(k.y,c2.x,mar);float g2=smoothstep(.16,.05,um);if(g2>0.)h+=mar*g2*UM*.20*rid(p*21000.+4.*vn(p*5000.));}}
  else x2.a=0.;
  h*=mix(1.,.66,smoothstep(9.,2.2,um))*mix(1.,.55,smoothstep(1.3,.30,um)); /* living skin is plump: up close the furrows are shallow and the ground between them is smooth; seen this close, horny cells are thin clear plates, nearly flat */
  h+=smooth3(tP,v);o=vec4(h,0,0,1);x2=vec4(k.z,k.w,sat(cut*2.2),x2.a);if(ba>0.)x2.g=-1.;x2.rgb=x2.rgb*.5+.5;}`;
const FS_SKINN=FIELD+`in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 c;uniform sampler2D tH,tX,tV,tP;uniform vec4 uQ;uniform float uTx;
float vb(vec2 u,int ch){vec4 a=vec4(0);vec2 e=.7/vec2(textureSize(tV,0));for(int i=0;i<4;i++)a+=textureLod(tV,u+(vec2(i&1,i>>1)*2.-1.)*e,0.);return a[ch]*.25;}
void main(){vec2 sz=vec2(textureSize(tH,0)),e=vec2(1./sz.x,0.),e2=vec2(0.,1./sz.y);float h=textureLod(tH,v,0.).r,k=.01/(2.*uTx),um=uTx*12000.;
  vec2 g=vec2(textureLod(tH,v+e,0.).r-textureLod(tH,v-e,0.).r,textureLod(tH,v+e2,0.).r-textureLod(tH,v-e2,0.).r)*k;
  // how sunken a point is, against its surroundings at three radii
  float cav=.62;for(int i=0;i<3;i++){float r=i==0?.012:i==1?.034:min(.012,uTx*26.);float l=log2(r/uTx);if(l>7.5)continue;cav+=(h-textureLod(tH,v,l).r)*(i==0?.0105:i==1?.0090:.0075)/r*smoothstep(7.5,5.5,l);}
  vec4 X=textureLod(tX,v,0.);X.rgb=X.rgb*2.-1.;float ba=X.g<-.3?1.:0.;X.g=max(X.g,0.);
  o=vec4(g,sat(cav)+min(X.g*1.6,.98),(h-textureLod(tH,vec2(.5),99.).r)*.01/uQ.z);
  vec2 p=uQ.xy+(v*2.-1.)*uQ.zw,uv=.5+p/DU;vec3 mg=margin(p);float x=p.x,yu=mg.x,mid=(upB(x)+loB(x))*.5,up=step(mid,p.y),dd=abs(yu),L=lidNear(p);if(yu<0.)dd=0.;vec4 pt=textureLod(tP,v,0.);
  // melanin: broad drifts, a few soft lentigines. blood: blotches, margins, inner corner, hollow
  float mel=.150+.120*(fbm(p*1.7+5.)-.5)+.060*(fbm(p*6.+1.)-.5)+.050*(fbm(p*24.)-.5)+.020*L;
  for(int i=0;i<4;i++){float s=2.6+float(i)*2.3;vec2 q=p*s+float(i)*13.7+.25*vec2(vn(p*9.),vn(p*9.+5.)),ic=floor(q),r=h22(ic);float on=step(.74,h21(ic+5.)),z=.05+.13*h21(ic+8.);mel+=on*(.05+.14*h21(ic+2.))*smoothstep(z,z*.25,length(q-ic-.2-.6*r)+.05*(vn(p*60.)-.5));}
  float bl=.185+.34*(fbm(p*2.4+9.)-.45)+.24*(fbm(p*9.+2.)-.5)+.16*(fbm(p*34.)-.5)+.10*L;
  bl+=.24*exp(-dd/.050)*smoothstep(1.42,1.05,abs(x+.2))+.32*exp(-pow(length((p-vec2(-1.50,-.13))*vec2(1.,1.3))/.30,2.));
  bl+=L*(.20*(smoothstep(.36,.66,fbm(p*vec2(4.6,6.8)+31.))-.45)+.20*(vn(p*vec2(17.,23.)+3.)-.5));
  bl+=.03*(1.-up)*smoothstep(.10,.34,dd)*smoothstep(.95,.40,dd)*smoothstep(.9,-.7,x);
  for(int i=0;i<2;i++){vec2 q=p*(1.9+float(i)*1.7)+21.+float(i)*7.,ic=floor(q);float on=step(.80,h21(ic));bl+=on*.20*exp(-pow(length(q-ic-.25-.5*h22(ic))/.085,2.));}
  // looped capillaries in the papillae show as a faint red stipple
  float dz=smoothstep(14.,5.,um)*smoothstep(.7,1.4,um)*(1.-mg.z*smoothstep(.95,.7,mg.y));if(dz>0.){vec2 q=p*112.,ic=floor(q);float w=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g2=ic+vec2(i,j),r=h22(g2+2.);w+=(.3+.7*r.x)*exp(-dot(q-g2-.15-.7*r,q-g2-.15-.7*r)*26.);}bl+=dz*.13*w;}
  bl+=pt.b*.28;mel+=pt.g*.10+min(pt.a,.42)*.15+max(pt.a-.42,0.)*.80;
  vec2 vv=vec2(vb(uv,0),vb(uv,1));bl+=vv.x*.46*(.22+.75*L);float vein=vv.y*.62*(.40+.60*L)+.17*L*smoothstep(.46,.74,fbm(p*3.7+50.))+.10*(1.-up)*smoothstep(.10,.34,dd)*smoothstep(.95,.40,dd)*smoothstep(.9,-.7,x);
  float oil=sat(.34+.95*(fbm(p*3.3+17.)-.42)+.25*(1.-L)*smoothstep(-.9,-1.8,x)+pt.g*.35+.22*(fbm(p*70.)-.5));
  mel+=(X.r-.5)*mix(.035,.13,smoothstep(3.,.6,um))*smoothstep(7.,2.6,um);oil=mix(oil,oil*(.45+.8*X.r),smoothstep(7.,2.6,um)*.7);
  if(ba>0.){mel=.22;bl=.02;oil=.8;}mel=mix(mel,.42,X.a*.55);bl*=1.-.6*X.a; // gland mouths hold straw-coloured oil
  c=vec4(sat(mel),sat(bl*.8),sat(vein),oil);}`;
/* what a lit skin pixel reads: the coarse whole-face map, then up to two sharp maps laid over it */
const SKINMAP=`uniform sampler2D tN,tA;uniform sampler2DArray tWN,tWA;
float wF(float a){return max(abs(a)-1.,0.);}float wL(float a){return a<0.?1.:0.;}
void maps(vec2 U,vec2 dx,vec2 dy,out vec4 n,out vec4 m,out vec4 rf){vec2 q0=(U-uW[0].xy)*uW[0].zw,q1=(U-uW[1].xy)*uW[1].zw;float f0=uWa.x*wIn(q0),f1=wF(uWb.x)*wIn(q1),l1=wL(uWb.x);
  n=vec4(0);m=vec4(0);rf=vec4(0.,0.,0.,-1.);
  if(f0<1.&&f1<1.){n=textureGrad(tN,.5+U/DU,dx,dy);m=textureGrad(tA,.5+U/DU,dx,dy);n.w=0.;
    float ex=abs(U.x)-DU*.5+.20;if(ex>0.){float ph=mod(ex+.32,.64),mr_=ph<.32?1.:-1.;vec2 u2=.5+vec2(sign(U.x)*(DU*.5-.20-abs(ph-.32)),U.y+.22*ex)/DU;ex=smoothstep(0.,.18,ex);n=mix(n,textureGrad(tN,u2,dx,dy)*vec4(mr_,1.,1.,1.),ex);m=mix(m,textureGrad(tA,u2,dx,dy),ex);n.w=0.;}} // past the edge of the map the skin carries on with a piece from elsewhere

  if(f0>0.&&f1<1.){n=mix(n,textureLod(tWN,vec3((.5+.5*q0)*uWc.x,1.-l1),0.),f0);m=mix(m,textureLod(tWA,vec3((.5+.5*q0)*uWc.x,1.-l1),0.),f0);rf=vec4(q0,1./uW[0].z,1.-l1);}
  if(f1>0.){n=mix(n,textureLod(tWN,vec3((.5+.5*q1)*uWd.x,l1),0.),f1);m=mix(m,textureLod(tWA,vec3((.5+.5*q1)*uWd.x,l1),0.),f1);if(f1>.5||f0<=0.)rf=vec4(q1,1./uW[1].z,l1);}}
// small-scale shadows: walk toward the light over the relief itself
float relief(vec4 rf,vec2 asp,vec2 l,float D){if(rf.w<0.)return 1.;float fl=abs(rf.w-wL(uWb.x))<.5?uWd.x:uWc.x,h0=textureLod(tWN,vec3((.5+.5*rf.xy)*fl,rf.w),0.).w*rf.z,s=0.;
  for(int i=0;i<9;i++){float t=D*(float(i)+.6)/9.;vec2 q=rf.xy+l*t*asp;if(max(abs(q.x),abs(q.y))>.99)break;s=max(s,(textureLod(tWN,vec3((.5+.5*q)*fl,rf.w),0.).w*rf.z-h0-t)/(D*.07+t*.30));}return 1.-sat(s);}
`;
const FS_SKIN=SKINMAP+`uniform highp sampler2D tWet;
// the water grid read smoothly: x thickness, y how much of the neighbourhood is under water, z film
vec4 soft9(vec2 u){vec2 s=vec2(textureSize(tWet,0)),p=u*s-.5,b=floor(p+.5),f=p-b;vec4 r=vec4(0.);vec3 wx=vec3(.5*(.5-f.x)*(.5-f.x),.75-f.x*f.x,.5*(.5+f.x)*(.5+f.x)),wy=vec3(.5*(.5-f.y)*(.5-f.y),.75-f.y*f.y,.5*(.5+f.y)*(.5+f.y));ivec2 m=ivec2(s)-1;
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){vec4 t=texelFetch(tWet,clamp(ivec2(b)+ivec2(i-1,j-1),ivec2(0),m),0);r+=wx[i]*wy[j]*vec4(t.x,step(.0008,t.x),t.z,0.);}return r;}
float twig(vec2 p,float w){float e=.02;vec2 q=p+.55*vec2(vn(p*2.3+5.),vn(p*2.3+41.));float a=vn(q),l=length(vec2(vn(q+vec2(e,0.))-a,vn(q+vec2(0.,e))-a))/e;return smoothstep(w,w*.25,abs(a-.5)/max(l,.35));} // thin lines of even width
uniform sampler2D tMir,tOn;uniform vec4 uDm;in vec3 P,N,Tg;in vec2 U;in vec2 I;in float Cn;flat in int S;layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
#define I max(I,0.)
void main(){ // I: at the rim of a sliver of a triangle the card reads this from outside the triangle, and below zero the falloffs further down would run away
  vec4 n,m,rf;vec2 dx=dFdx(U)/DU,dy=dFdy(U)/DU;maps(U,dx,dy,n,m,rf);
  // a closing lid shows skin that was tucked away: near the fold, carry on with the map of the skin above it, so no seam appears
  if(S==0){float x=P.x,dU=cantY(x)+fUp(lidu(x))*.425-edgeU(x),w=smoothstep(.085,.014,creaseY(x)-P.y)*smoothstep(.002,.02,abs(dU))*smoothstep(.118,.150,U.y-dU-upB(x));if(w>0.){vec4 n2,m2,r2;maps(U-vec2(0.,dU),dx,dy,n2,m2,r2);n=mix(n,n2,w);m=mix(m,m2,w);if(w>.5)rf=r2;}}
float curl=sat(n.z-1.);n.z=min(n.z,1.);
  vec3 Ng=normalize(N),T=normalize(mix(normalize(Tg-Ng*dot(Ng,Tg)),normalize(vec3(1.,0.,0.)-Ng*Ng.x),smoothstep(.80,1.,I.y))); /* the relief is drawn square to the face, not to the rows of the mesh, which run steeply at the ends of the fold */
  vec3 B=cross(Ng,T),V=normalize(uCam.xyz-P);
  float has=S==1?0.:smoothstep(.01,.08,thick(P.x))*(1.-smoothstep(.55,.97,uLid.z)),un=has>0.&&I.y<1.?.10*(vn(U*vec2(7.,2.)+float(S)*5.)-.5)+.05*(vn(U*vec2(31.,19.))-.5):0.,rm=has*smoothstep(.98,.70,I.y),mar=has*smoothstep(S==0?.66:.74,S==0?.24:.26,I.y+un),wet=has*smoothstep(.40,.16,I.y+un*.6); // rm: anywhere on the rim. mar: moist lining rather than skin. wet: under the tear film
  vec2 sl=n.xy*mix(mix(1.-.46*smoothstep(.35,3.2,uZm.x*12000.)*(1.+.45*smoothstep(-1.1,-2.2,P.x)),.60,rm),.14,wet)*(1.+uEd[0].z*1.25+uFx.w*.35)*mix(mix(.52,.38,smoothstep(.75,1.7,P.x)),.80,smoothstep(1.6,4.5,uZm.y));float line=0.; /* from a normal distance living skin reads as smooth: the light inside it fills the relief, only the shine shows it */
  if(uEd[0].z>.05&&S!=1){vec2 q=vec2(P.x*.9,P.y*1.2-.35*P.x*P.x)*vec2(13.,47.)+1.3*vec2(vn(P.xy*7.),vn(P.xy*7.+9.));float h0=abs(2.*vn(q)-1.),k=uEd[0].z*smoothstep(.10,.16,I.x)*smoothstep(1.7,.9,abs(P.x+.1))*(S==2?smoothstep(.95,.25,I.x):1.);sl+=k*vec2(abs(2.*vn(q+vec2(.10,0.))-1.)-h0,(abs(2.*vn(q+vec2(0.,.10))-1.)-h0)*2.2)*2.2;line+=k*.40*smoothstep(.20,.0,h0);} // thin old skin creases like crepe
  {float am=max(uEd[0].z,uFx.w*.75);if(am>.01&&P.x>.80){vec2 c=P.xy-vec2(.86,cantY(1.06)-.01);float rr=length(c),an=atan(c.y,c.x)+.13*(vn(vec2(rr*4.,3.))-.5)*2.+.05*(vn(c*17.)-.5);for(int i=0;i<15;i++){float f=float(i),k=h11(f*1.7+5.),big=smoothstep(.30,.90,k),a0=-.92+.138*f+.15*(h11(f+3.)-.5),d=(an-a0-(h11(f+21.)-.5)*.55*(rr-.3))*rr+.0045*(vn(c*41.+f*3.)-.5),w=mix(.0065,.0190,big)*(.7+.6*vn(vec2(rr*11.,f))),l0=mix(.20,.25,h11(f+1.)),l1=mix(.50,1.05,big)*(.55+.45*am)+.16*h11(f+8.),m=smoothstep(l0,l0+.05,rr)*smoothstep(l1,l1-.22,rr)*smoothstep(.0,.35,am-.30*(1.-big)*h11(f+13.))*am*mix(.72,1.,big)*(.55+.45*smoothstep(.22,.55,vn(vec2(rr*8.+f*5.,f*2.))));float g=exp(-d*d/(w*w)),g2=exp(-d*d/(w*w*12.));sl-=vec2(-c.y,c.x)/rr*(d/w)*(g*1.9+g2*.22)*m;line+=(g*.30+g2*.24)*m*mix(.7,1.,big);}} // lines that fan out from the outer corner
   if(am>.01&&S==2){float e0=cantY(P.x)-bell(sat((P.x+1.9)/3.45),1.7,1.4)*.45-P.y;for(int i=0;i<4;i++){float f=float(i),y0=.105+.085*f+.020*(vn(vec2(P.x*2.3+f*7.,f))-.5)*2.+.02*P.x*(f-1.),d=e0-y0+.004*(vn(vec2(P.x*21.,f))-.5),w=.0060+.0035*f,m=am*smoothstep(-1.25,-.85,P.x+.10*f)*smoothstep(.95,.35,P.x-.06*f)*(.35+.65*vn(vec2(P.x*3.1+f*5.,9.)));float g=exp(-d*d/(w*w));sl.y+=(d/w)*g*m*.95;line+=g*m*.55;}}} // and under the lower lid
  // tear duct opening: 0.3 mm across, pale rim, dark inside
  float pun=0.,pr=0.;if(S!=1&&has>0.){vec2 q=vec2((P.x-(S==0?PU:PL))/.0135,(I.y-.40)/.075);q.x*=1.+.12*sin(q.y*2.);float r=length(q);if(r<4.){pun=smoothstep(1.05,.62,r);pr=exp(-pow((r-1.45)/.55,2.));sl+=q/max(r,.2)*(.70*exp(-pow((r-1.0)/.34,2.))-.22*exp(-pow((r-1.9)/.50,2.)));}}
  float wf=0.,wh=0.,wet0=wet;if(uBv.w>.5){vec2 wu=(P.xy-uDm.xy)/uDm.zw;if(min(wu.x,wu.y)>0.&&max(wu.x,wu.y)<1.&&textureLod(tOn,wu,0.).g>.5){vec2 wj=wob(P.xy);vec4 w4=soft9(wu+wj/uDm.zw);wh=smoothstep(.0006,.0030,w4.x);float f=max(w4.z*mix(1.,smoothstep(.22,.62,.62*vn(P.xy*vec2(12.,4.5)+7.)+.38*vn(P.xy*vec2(41.,23.))),1.-mar),w4.y);wf=smoothstep(.04,.80,f+.30*(vn(P.xy*70.)-.5)*step(.01,f)-.10*(1.-f));wet=max(wet,.90*wf);}}
  sl*=1.-.42*wf*(1.-mar);vec3 Nd=normalize(Ng-(T*sl.x+B*sl.y));
  float e=I.x,hot=uPup.y,dp=uZm.z;
  // chromophores
  float rt=S==1||I.x>.16?0.:max(m.r-.34,0.)*mix(.25,1.,smoothstep(.45,.95,uEd[4].w)),mel=min(m.r-rt*.95,mix(I.x<.16&&S!=1?.22:1.,1.,smoothstep(.45,.95,uEd[4].w))),hole=Cn>0.?0.:smoothstep(.34,.56,rt)*smoothstep(4.,9.,uZm.y);
#if TA
  if(Cn<=0.&&uZm.y>3.){hole*=.12;rt=mix(rt,min(rt,.10),smoothstep(3.,9.,uZm.y));}
#endif
 if(Cn>0.)rt=min(rt,.10);float bl=min(m.g*1.25,mix(I.x<.16&&S!=1?.42:9.,9.,smoothstep(.45,.95,uEd[4].w)))+hot*.5*exp(-e/.12)*smoothstep(1.42,1.05,abs(U.x+.2)),ve=m.b;
  mel=mix(mel,.030+.05*(vn(U*vec2(9.,30.))-.5)+max(m.r-.25,0.),mar);bl=mix(bl,.22+.30*smoothstep(.50,.10,I.y)+.55*(fbm(U*vec2(13.,30.))-.5),mar);ve=mix(ve,.02,mar);
  if(uRu2.y>0.){vec2 rq=(P.xy-uRu2.zw)*vec2(1.,1.15);bl+=uRu2.y*.74*(1.05*exp(-dot(rq,rq)/.18)+.40*exp(-dot(rq,rq)/.60))*(.62+.80*fbm(U*8.+3.));} // rubbed skin flushes in blotches
  float dkn=uEd[0].x*(1.-.62*mar)*(.86+.28*fbm(U*3.1+7.))+max(uEd[0].x,0.)*.9*max(mel-.15,0.);mel=max(mel+min(dkn,0.),.012);dkn=max(dkn,0.);bl*=uEd[0].y*(1.-.30*min(dkn,1.));float age=uEd[0].z;
  if(age>0.){for(int i=0;i<3;i++){float s=1.9+float(i)*1.6;vec2 q=U*s+float(i)*9.7+.22*vec2(vn(U*8.),vn(U*8.+5.)),ic=floor(q);mel+=age*step(.55,h21(ic+41.))*(.10+.12*h21(ic+47.))*smoothstep(.17,.02,length((q-ic-.25-.5*h22(ic+3.))*vec2(1.,.75+.6*h21(ic+9.)))+.07*(vn(U*47.)-.5)+.10*(fbm(U*17.)-.5))*(1.-mar);}ve+=age*.10*(1.-mar)*smoothstep(.5,.75,fbm(U*5.+2.));}
  vec3 a=vec3(.915,.806,.742)*exp(-mel*vec3(.62,1.35,2.25)-bl*vec3(.12,1.02,.84)-ve*vec3(.62,.38,.12)-dkn*vec3(1.02,1.50,1.86));
  a*=mix(vec3(.90,.79,.765),vec3(1.),max(mar,min(dkn,1.)));
  if(S==0)a*=mix(vec3(1.),vec3(.985,1.085,1.150),smoothstep(.02,.10,I.x)*(1.-min(dkn,1.))*.9);if(S==2)a*=mix(vec3(1.),vec3(1.02,1.10,1.18),rm*(1.-min(dkn,1.)));
  if(S==2){float z=smoothstep(.05,.11,I.x)*smoothstep(.47,.27,I.x)*smoothstep(-1.5,-1.,P.x)*smoothstep(1.4,.9,P.x);a*=mix(vec3(1.),vec3(.95,1.05,1.115),z);} /* thin skin over dark muscle: cooler, not more orange */
  float cpv=0.,mjv=0.;if(mar>0.){float cp=twig(vec2(U.x*21.,I.y*1.9+3.),.030)*smoothstep(.25,.7,vn(vec2(U.x*8.,4.)))+.6*twig(vec2(U.x*47.+9.,I.y*3.1+8.),.055)*smoothstep(.35,.7,vn(vec2(U.x*13.,9.))),mj=exp(-pow((I.y-.27-.06*(vn(vec2(U.x*14.,1.))-.5))/.055,2.));cpv=cp;mjv=mj;a*=mix(vec3(1.),S==0?vec3(.955,.940,.955):vec3(.985,.950,.835),mar);} // living rim: fine vessels across it, a pinker line where skin turns into mucosa
  // how dark each point is after the light has spread through the tissue: turning under, contact with the eye, and what lies near the surface
  float ps=1.;if(rm>0.){ps=(1.-(S==0?.26*smoothstep(.25,-.75,Nd.y)+.34*smoothstep(.85,.12,I.y):.10*smoothstep(.6,.1,I.y))*rm)*(1.-.40*rm*exp(-I.y/.085))*(1.-mar*(.24*cpv+.12*mjv))*(1.-rm*.16*(fbm(U*vec2(74.,131.))-.45));}
  ps*=1.-min(1.5*rt,.68)*mix(.42,1.,smoothstep(3.,8.,uZm.y));ps*=1.-.30*hole; /* the skin hugs the shaft: a soft red shade, not a black hole */
  {float gd_l=dot(Ng,uKey.xyz),rl=(dot(Nd,uKey.xyz)-gd_l)/max(gd_l,.40);ps*=clamp(1.+rl*.22*(1.-rm)*(1.-uZm.z*.6),.6,1.2)*mix(1.,.66+.44*smoothstep(.15,.80,n.z),.20*(1.-rm));} /* light that has only just gone in comes out again close by, so the fine relief is seen by its own shading too; what lies deep looks darker and redder */ // shade in the mouth of each follicle
  ps*=1.-mix(.45,.90,smoothstep(3.,8.,uZm.y))*Cn;
  float gap=edgeU(P.x)-edgeL(P.x); // how far apart the lids stand here
  if(S!=1){float ox=abs(P.x+.2)-1.262,cx=smoothstep(-.022,.004,ox)*(P.x>0.?smoothstep(.30,.0,ox)*(.62+.38*smoothstep(.3,.7,vn(P.xy*vec2(23.,5.)))):.62*(1.-.55*uLid.z)*smoothstep(.14,.0,ox));if(cx>0.){float cy=P.y-cantY(P.x)+(P.x>0.?.10:.02)*max(ox,0.),w=.0050+.018*max(ox,0.),q=abs(cy)/w;ps*=1.-cx*(.50*exp(-q*q)+.26*exp(-abs(cy)/.030));}} // beyond each corner the lids lie against each other: a fine dark crease that opens out and fades
  a=mix(a,pow(a,vec3(1.05))*.965,wf*(1.-mar)*(1.-.62*wh)); // water fills the roughness, so less light is scattered straight back
  a=mix(a,vec3(.80,.72,.66),curl*.50); // a lifted flake has air beneath it and turns pale
  a=mix(a,a*vec3(1.08,1.12,1.10),pr*.8);a*=mix(vec3(1.),vec3(.42,.20,.17),pun);
  // make-up
  float ink=0.,shad=0.;
  if(uEd[1].w>0.&&S!=2){float h=S==0?I.x/max(creaseY(P.x)-edgeU(P.x),.06):1.+(P.y-creaseY(P.x))/.27;shad=uEd[1].w*smoothstep(.03,.075,I.x)*smoothstep(1.62,.62,h+.10*(fbm(U*7.)-.5))*smoothstep(-1.42,-1.08,P.x)*smoothstep(1.42,1.02,P.x)*(.90+.20*(vn(U*900.)-.5));}
  if(uEd[2].w>0.||uEd[3].w>0.){float u_=lidu(P.x),jt=.0035*(vn(vec2(U.x*57.,1.))-.5)+.0022*(vn(U*210.)-.5),t=uEd[2].w*(.030+.085*smoothstep(.05,.92,u_)),e=I.x+jt;if(S==0&&uEd[2].w>0.)ink=smoothstep(.040+t+.0035,.040+t-.0035,e)*smoothstep(.012,.026,e)*smoothstep(.06,.17,u_)*smoothstep(XL+.004,XL-.030,P.x);
    if(S==2&&uEd[3].w>0.){float t2=.034*uEd[3].w;ink=max(ink,uEd[3].w*smoothstep(.056+t2+.010,.056+t2-.008,e)*smoothstep(.026,.044,e)*smoothstep(.22,.42,u_)*smoothstep(XL-.010,XL-.060,P.x));}
    if(uEd[3].x>0.){float wg=uEd[3].x,x0=XL-.16-.20*wg;vec2 A=vec2(x0,edgeU(x0)+.046+.095*uEd[2].w),C=vec2(XL-.030,edgeU(XL-.030)+.018),B=vec2(XL+.10+.46*wg,cantY(XL)+.075+.36*wg),q=P.xy;float tb=sat((q.x-A.x)/(B.x-A.x)),tl=sat((q.x-C.x)/(B.x-C.x));float top=mix(A.y,B.y,tb)-.085*wg*sin(tb*3.1416)*(1.-.35*tb)-q.y,bot=q.y-(q.x<C.x?edgeU(q.x)+.020:mix(C.y,B.y,tl)-.040*wg*sin(tl*3.1416));ink=max(ink,smoothstep(-.0026,.0030,min(top,bot)+jt*.7)*step(q.x,B.x)*step(A.x,q.x)*(S==0?smoothstep(.012,.026,e):1.));}
    ink=sat(ink);}
  float cov=max(1.-pow(1.-min(shad,.985),2.5),ink*.985); // pigment lies on top: what it covers never gets to see the light that wanders about under the skin
  ps*=1.-min(line,1.)*.30;a*=mix(vec3(1.),vec3(.76,.71,.68),min(line,1.));ps*=(1.-cov)*(1.-.85*cov*cov);
  // occlusion
  float yc=creaseY(P.x),k=creaseK(P.x)*(1.-.97*smoothstep(0.,.92,uLid.z))*creaseV(P.x),dc=P.y-yc,ao=1.,fold=S==1?exp(-dc/.030):S==0?exp(min(dc,0.)/.055):0.;
  ao*=1.-min(k*.21*fold,.5);
  if(S!=1)ao*=1.-.80*smoothstep(.80,1.,uLid.z)*exp(-I.x/.0085)*smoothstep(.0,.03,thick(P.x)); // shut: one fine dark line where the lids meet
 ao*=1.-.22*exp(-pow(length((P.xy-vec2(-1.46,-.12))*vec2(1.,1.6))/.10,2.));
  // the big shapes: the hollow under the brow, the side of the nose, the turn of the face
  ao*=(1.-.16*smoothstep(.05,.95,P.y-yc)*step(0.,P.y-yc))*(1.-.08*smoothstep(-1.15,-2.4,P.x))*(1.-.10*smoothstep(1.2,2.6,P.x));
  if(S!=2)ao*=1.-.13*smoothstep(.3,1.,uLid.z)*smoothstep(1.5,.6,length(P.xy));
  // where the fold hangs over the plate it is dark, and its lip turns away from the light
  float pf=1.,fv=1.,fw=1.;if(S!=2&&k>.01&&abs(dc)<.12){fv=(.42+.90*vn(vec2(P.x*4.3,51.)))*(.72+.56*vn(vec2(P.x*29.,53.)));fw=.55+.9*vn(vec2(P.x*7.9,57.));}if(S==0)pf=(1.-.72*k*(.7+.3*fv)*exp(min(dc,0.)/(.011*fw+.004)))*(1.-.30*k*exp(min(dc,0.)/.045));if(S==1){float ec=max(I.x-(yc-edgeU(P.x)),0.);float d2=ec-.050-.045*vn(vec2(P.x*2.7,61.)),k2=.4*k*smoothstep(.40,.95,vn(vec2(P.x*2.3,67.)));pf=(1.-k*(.60*(.6+.4*fv)*exp(-ec/(.009*fw+.003))+.30*smoothstep(.05,-.70,Ng.y)*exp(-ec/.07)))*(1.-.12*k*exp(-ec/.30))*(1.-k2*(.26*exp(-d2*d2/.00006)+.10*exp(-abs(d2)/.022)));}
  if(S==2&&abs(I.x-lowC(P.x))<.24){float lc=I.x-lowC(P.x),lk=lowK(P.x);pf=1.-lk*(.26*exp(-lc*lc/(lc>0.?.00010:.0006))+.07*exp(-lc*lc/.006));lc-=.105+.03*sin(P.x*3.);pf*=1.-lk*smoothstep(-.35,-.8,P.x)*.13*exp(-lc*lc/(lc>0.?.00008:.0005));}ps*=pf;
  ao*=1.-.62*pun;
  float cav=mix(n.z,.62,mar*(1.-dp)),cao=mix(1.,smoothstep(-.12,.74,cav),.80);
  vec3 L=uKey.xyz,K=uKeyC.rgb*uKey.w;float sh=shadowK(P,Ng);sh=mix(sh,1.,.12*k*fold);float pool=exp(-dot(P.xy-vec2(-.35,.12),P.xy-vec2(-.35,.12))*.030);K*=pool;
  vec3 cl=uCur.xyz-P;float d2=dot(cl,cl);cl/=sqrt(d2);float at=uCur.w/(d2+.12),sc=shadowC(P,Ng);vec3 C=uCurC.rgb*at;
  if(uZm.y>1.7){float vw=uZm.x*uRes.x,D=clamp(vw*.022,.00006,.0034);vec2 ai=rf.w<0.?vec2(0):uW[abs(rf.w-wL(uWb.x))<.5?1:0].zw;
    vec2 l1=vec2(dot(L,T),dot(L,B))/max(dot(L,Ng),.22),l2=vec2(dot(cl,T),dot(cl,B))/max(dot(cl,Ng),.22);float on=smoothstep(1.7,3.,uZm.y);sh*=mix(1.,relief(rf,ai,l1,D),on*.88*(1.-.45*smoothstep(14.,70.,uZm.y)));sc*=mix(1.,relief(rf,ai,l2,D),on*.80*(1.-.45*smoothstep(14.,70.,uZm.y)));}
  // the window is wide, so its light wraps a little even before scattering
  vec3 Nm=normalize(Nd+vec3(Ng.xy*.46*(1.-rm)*(1.-.7*dp),0.));float wr=mix(.34,.0,dp),dk=max(dot(Nm,L)*(1.-wr)+wr,0.),dcu=max(dot(Nm,cl),0.);K*=mix(.80,.80,dp);
  vec3 am=mix(vec3(.222,.216,.214),vec3(.226,.226,.230),Nd.y*.5+.5)+vec3(.028,.026,.024)*max(Nd.x,0.)+vec3(.092,.082,.077)*max(-Nm.y,0.)*(S==2?1.:.4); // light from the rest of the room, neutral, so shade is not only what red light leaks into it
  vec3 E=(K*dk*sh+C*dcu*sc)/PI+am*ao;
  E+=(vec3(.26,.14,.12)*.075+(S==0?vec3(.088,.086,.086)*sat(-Nd.y*.8+.35):vec3(0.)))*K*rm/PI; // a little light comes through the thin edge from the skin side
  vec3 dif=a*E*ao*cao*pow(vec3(ps),mix(vec3(.60,1.13,1.06),vec3(.92,1.03,1.01),S==1?0.:max(smoothstep(.085,.030,I.x),step(.001,Cn))*(1.-mar)));
  vec3 lay=cov>0.?mix(mix(vec3(dot(uEd[1].rgb,vec3(.3,.6,.1))),uEd[1].rgb,.76)*(.92+.22*(fbm(U*31.)-.5)),uEd[2].rgb,ink)*E*ao*cao*cov*mix(1.,pf,.85):vec3(0.);
  if(cov>0.){float q=ps*(1.-.45*pun);lay=max(lay-cov*a*E*ao*vec3(max(pow(q,.86)-pow(q,1.06),0.),0.,0.)*1.15,lay*.25);} /* red light reaches furthest under the skin and would tint every colour laid on top */
  // sharp surface reflection: an oily lobe and a dry one, both from the room itself
  float oil=mix(m.a*(1.-.65*max(shad,ink)),1.,wet),r1=calmR(Nd,mix(mix(.47,.29,oil),mix(.17,.16,wf),wet)),r2=calmR(Nd,mix(.62,.30,wet)),nv=facing(Nd,V);vec3 R=reflect(-V,Nd);
  float f1=.028+.972*pow(1.-nv,5.)*mix(.22,.9,wet),so=mix(cao*cao,1.,wet)*ao,win=mix(.16,1.,sh);
  float dr=(1.-wet0)*(1.-rm)*(1.-.7*max(shad,ink)); /* a film of tears on skin is thin: it follows the relief and breaks the window up just as dry skin does, only more brightly */
  vec3 sp=dr>.985&&wf<.01?env(R,5.6)*(.35+.40*oil*oil)*f1*(uKey.w/2.6)*win*so*pool*.09:(env(R,mix(1.5,6.6,sqrt(r1)))*mix(.13+.40*oil*oil,1.0,wet)+env(R,mix(2.,7.4,sqrt(r2)))*.22)*f1*(uKey.w/2.6)*win*so*pool;
  if(dr<=.985||wf>=.01)sp*=mix((S==2?.50:.64)*vec3(1.,.965,.93),vec3(1.),max(wet0,rm)); /* dry skin is matt between its fine oily spots */
  if(dr<=.985||wf>=.01)sp*=mix(1.,.13-.05*wf,dr);
  if(dr>.01&&dot(Ng,normalize(L+V))>.64){ /* where skin is oilier: the inner cheek, beside the nose, over the brow, the lid itself, between the lower lash roots; never evenly */
    vec2 z1=(P.xy-vec2(-.75,-1.02))*vec2(.95,1.9),z2=(P.xy-vec2(-1.45,-.30))*vec2(2.2,1.7),z3=(P.xy-vec2(-.55,.92))*vec2(.9,2.2);float zo=.24+.95*exp(-dot(z1,z1))+.42*exp(-dot(z2,z2))+.50*exp(-dot(z3,z3))+(S==0?.70:0.)+(S==2?.75*smoothstep(.22,.09,I.x):0.);
    zo*=(.30+1.15*smoothstep(.20,.66,m.a))*(1.-.6*sat(uEd[0].x));
    zo=mix(zo,max(zo,.55)*1.35,wf);vec2 tl=(uZm.y<18.&&abs(U.x)<DU*.5-.20?mix(textureGrad(tN,.5+U/DU,vec2(.0058/DU,0.),vec2(0.,.0026/DU)).xy,n.xy,mix(.20,1.,smoothstep(4.,18.,uZm.y))):n.xy)*mix(3.6,2.5,wf); /* the same mirrors at every distance: about 70 by 30 um */vec3 nf=normalize(Ng-(T*tl.x+B*tl.y)),Rf=reflect(-V,nf);float ff=.034+.5*pow(1.-max(dot(nf,V),0.),5.),mk=smoothstep(.10,.70,n.z)*(.25+1.3*vn(U*vec2(41.,83.)+9.));
    vec3 fw_=min(max(env(Rf,2.9)*(uKey.w/2.6)-1.6,0.)*1.7,15.)*win*pool,cf=C*sc*pow(sat(dot(nf,normalize(cl+V))),420.)*5.;
    sp+=(fw_*vec3(1.,.985,1.02)+cf)*ff*mk*zo*so*dr*mix(1.3,.46,smoothstep(4.,14.,uZm.y));}
  sp+=C*sc*so*(spec(Nd,V,cl,r1,.028)*(.35+.6*oil)+spec(Nd,V,cl,r2,.028)*.45)*mix(1.,.35,dr);
  if(uEd[3].z>0.&&shad>.01){vec2 gq=U*(uZm.y>2.5?1500.:700.),gi=floor(gq);vec2 gh=h22(gi+5.);vec3 gn=normalize(Nd+vec3(gh-.5,0.)*1.1);float gg=pow(sat(dot(gn,normalize(L+V))),260.)*step(.55,h21(gi+77.));sp+=uEd[3].z*shad*(uEd[1].rgb*1.4+.25)*(gg*30.*K*sh*mix(smoothstep(2.6,1.2,uZm.y)*.5+.5,1.,.5)+.030*K*sh*pow(sat(dot(Nd,normalize(L+V))),7.));} // shimmer: tiny plates lying every which way
  if(uRu2.x>0.){vec2 rq=(P.xy-uRub.xy-uRub.zw)*vec2(1.,1.2);sp*=1.-.88*sat(uRu2.x)*exp(-dot(rq,rq)/.085);} /* a pressed dish of skin would throw the whole window back as one white spot; the finger is in the way of that light */
  // the wet rim faces the other lid, so that is what it mirrors, not the open room
  if(rm>.01){vec3 md=normalize(P+R*.42-mat3(uEye)*vec3(0,0,1.10));vec2 m2=vec2(-md.x,md.y)/max(1.+md.z,.4)/1.8;float oc=max(abs(m2.x),abs(m2.y))<1.?textureLod(tMir,.5+.5*m2,3.).a:0.;sp*=mix(1.,mix(1.,.12,oc)*mix(1.,.30,smoothstep(.15,.75,R.y)),rm*(1.-wf))*mix(1.,mix(.05,1.,smoothstep(.06,.70,gap))*mix(1.,.30+.70*smoothstep(.35,.62,.6*vn(vec2(U.x*8.,3.+float(S)))+.4*vn(vec2(U.x*33.,9.))),S==2?1.:.5),rm)*mix(vec3(1.),vec3(1.,.95,.89),rm);}
  if(has>0.){float wl=has*exp(-pow((I.y-.19-.02*(vn(vec2(U.x*31.,2.))-.5))/.036,2.))*smoothstep(.34,.86,.72*vn(vec2(U.x*9.,7.+float(S)*3.))+.28*vn(vec2(U.x*31.,float(S))));sp+=wl*smoothstep(.14,.75,gap)*(S==0?.13:.10)*vec3(.94,.97,1.)*uKey.w/2.6;if(S==2){float w_=.012+.034*vn(vec2(U.x*6.,31.)),pc=.72*vn(vec2(U.x*3.4+.6,17.))+.28*vn(vec2(U.x*23.,19.));sp+=has*(1.-wf)*smoothstep(-1.02,-.72,P.x)*smoothstep(.14,.75,gap)*exp(-pow((I.y-.235-.05*(vn(vec2(U.x*9.,23.))-.5))/w_,2.))*smoothstep(.44,.66,pc)*(.40+.45*vn(vec2(U.x*41.,37.)))*win*vec3(.97,.985,1.)*uKey.w/2.6;}} // the brim of the tear line: a white ribbon, never one piece
  if(S==2&&rm>.01&&uZm.y<9.){float bk=.60*vn(vec2(U.x*23.,4.))+.40*vn(vec2(U.x*61.,8.)),fl=vn(U*vec2(190.,240.));sp+=has*exp(-pow((I.y-.80-.10*(vn(vec2(U.x*13.,12.))-.5))/.13,2.))*smoothstep(.40,.80,bk)*(.10+.90*smoothstep(.50,.82,fl))*sat(dot(Nd,normalize(L+V)))*K*sh*.050*(1.-wf);} // moist, uneven
  sp=mix(min(sp,vec3(.85)),sp,wet)*mix(1.,.62,dp*wet)*mix(1.,.66,wf*(1.-mar))*(1.-.90*wh*(1.-mar)); // under standing water the skin itself has no shine left, only the water has
  sp+=lay;o=vec4(enc(sp*(1.-.8*pun)*(1.-.97*max(Cn,hole))),P.z-uCamF.w);dO=vec4(dif,ps*(1.-.45*pun)*(S==1?1.:1.-.86*smoothstep(.80,1.,uLid.z)*exp(-I.x/.0085)*smoothstep(.0,.03,thick(P.x))));o=min(max(o,-99.),99.);dO=min(max(dO,0.),40.);}`;
/* a lash: a dark glossy shaft under 6 to 8 layers of thin flat scales. Each lies almost level and overlaps the next like a roof tile, free edge toward the tip,
   so the shine runs on as one streak and only stumbles at the edges */
const FS_LASH=`flat in float Wt;in vec3 P,T;in vec3 Nt;in vec2 U;flat in vec3 K;in vec3 G;layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
// q.x: distance along in rows, q.y: round the shaft in scale widths. x how far below the edge above, y tone, z how close the next edge is, w tilt
vec4 cut(vec2 q,float f2){vec2 i=floor(q);float e=9.,t=0.,w=0.,e2=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=3;x++){vec2 g=i+vec2(x,y),h=h22(g+K.y*31.);float b=q.y-g.y-.5-.62*(h.x-.5)-.5*mod(g.x,2.);if(abs(b)>1.05)continue;
    float ed=g.x+.46*h.y+.50-.34*b*b-.16*b*b*b*b+.40*(vn(vec2(b*1.7+h.x*30.,g.x*3.1+K.y))-.5)+.13*(vn(vec2(b*6.3+h.y*30.,g.x*1.7))-.5)+f2*.05*(vn(vec2(b*31.+h.y*70.,g.x))-.5)-3.2*pow(max(abs(b)-.66,0.),2.)-q.x;
    if(ed>0.&&ed<e){e2=e;e=ed;t=h21(g+5.);w=h.x-.5;}else if(ed>0.&&ed<e2)e2=ed;}return vec4(e,t,e2,w);}
void main(){vec3 V=normalize(uCam.xyz-P),t=normalize(T),N0=normalize(Nt),N=N0,W=normalize(cross(t,N0));float s=length(cross(V,N0));
  float um=uZm.x*12000.,fine=smoothstep(3.4,.9,um),edge=0.,tone=.5,lip=0.,f2=smoothstep(.34,.10,um);
  if(fine>0.){vec2 q=vec2(G.x*12000./8.2,G.z*G.y*12000./41.+K.x*50.);vec4 c=cut(q,f2);float aa=um/8.2;edge=smoothstep(.13+aa*1.6,aa*.2,c.x);lip=smoothstep(.34+aa,.04,c.x);tone=c.y;
    // nearly flat, a touch of tilt to each plate, a small roll-off at the free edge, fine lengthwise streaks from the fibres below
    float gr=vn(vec2(q.x*.35,q.y*13.+c.y*40.))-.5,g2=f2>0.?vn(vec2(q.x*1.7,q.y*47.+c.y*90.))-.5:0.,pit=f2>0.?vn(q*vec2(9.,33.))-.5:0.;
    N=normalize(N+t*fine*(-.040+.055*(c.w)+.34*edge)+W*fine*(.030*(tone-.5)+.10*gr+f2*.07*g2)+f2*.035*pit*t);}
  fine*=1.-.55*Wt;edge*=1.-.6*Wt;float tip=smoothstep(.45,1.,U.x),nv0=max(dot(N0,V),0.);
  vec3 a=mix(vec3(.022,.0128,.0080),vec3(.064,.0320,.0160),K.x*K.x)*(1.+.30*fine)*(1.+fine*(.22*(tone-.5)-.50*lip+.62*edge)+fine*.10*(vn(vec2(G.x*12000./23.,G.z*5.+K.y*9.))-.5)),tr=vec3(0.);a=mix(a,vec3(.088,.048,.026),.50*tip*tip)*mix(.84,.30,sat(uEd[0].x));a=mix(a,uEd[5].rgb*(.55+.9*K.x)*(1.+.8*tip),uEd[5].w);a=mix(a,vec3(.0035,.0033,.0036),uEd[3].y*.92);tr=mix(vec3(.026,.0110,.0046),vec3(.120,.060,.028),tip)*mix(1.,.35,sat(uEd[0].x));tr=mix(tr,uEd[5].rgb*(1.+1.5*tip),uEd[5].w)*(1.-.94*uEd[3].y)*mix(vec3(1.),vec3(.46,.50,.56),fine*(1.-uEd[5].w));
  vec3 L=uKey.xyz;float sh=mix(shadowKs(P+L*.016),1.,.45*(1.-smoothstep(3.,8.,uZm.y))),sc=shadowCh(P+normalize(uCur.xyz-P)*.016,N0*.2);vec3 k=uKeyC.rgb*uKey.w*sh,c=(a*.5+tr*.10)*vec3(.075,.075,.078)*2.;
  float tv=dot(t,V),cv=sqrt(max(1.-tv*tv,0.)),tl=dot(t,L),cL=sqrt(max(1.-tl*tl,0.));
  vec3 tb=normalize(t+(N-N0)*.9*fine);float bv=dot(tb,V),bc=sqrt(max(1.-bv*bv,0.)),bl=dot(tb,L),bs=sqrt(max(1.-bl*bl,0.));
  float r=pow(sat(bs*bc-bl*bv+.03),mix(70.,150.,fine))*mix(1.,pow(sat(dot(N0,normalize(L+V))),22.),fine),trt=pow(sat(cL*cv-tl*tv-.035),16.),tt=pow(sat(dot(-V,L)*.5+.5),2.)*(1.-abs(s)*.4);
  float bnd=mix(smoothstep(.20,.75,cv),1.,fine); /* where a lash points straight at you there is no long streak to see */
  c+=k*(a*cL*(.30+.70*sat(dot(N,L)))/1.2+vec3(1.,.88,.74)*(.022+.048*fine)*r*bnd+tr*.26*trt+tr*tt*.55*mix(.15,1.,tip));
  // light that enters the shaft comes out again along its rim, warm brown
  float rim=pow(1.-nv0,2.2)*fine;c+=tr*rim*(k*(.18+.55*sat(dot(N0,L)*.6+.4))+vec3(.10))*.9*(.75+.5*tone);
  vec3 cl=uCur.xyz-P;float d2=dot(cl,cl);cl/=sqrt(d2);float at=uCur.w/(d2+.12);tl=dot(t,cl);cL=sqrt(max(1.-tl*tl,0.));bl=dot(tb,cl);bs=sqrt(max(1.-bl*bl,0.));r=pow(sat(bs*bc-bl*bv+.03),mix(70.,150.,fine))*mix(1.,pow(sat(dot(N0,normalize(cl+V))),30.),fine);trt=pow(sat(cL*cv-tl*tv-.035),16.);
  c+=uCurC.rgb*at*sc*(a*cL*(.3+.7*sat(dot(N,cl)))/1.2+vec3(.026+.060*fine)*r+tr*.45*trt+tr*rim*.5);
  // the window runs down it as one long streak
  float nv=facing(N,V),fr=.046+.954*pow(1.-nv,5.)*.42,ro=calmR(N,mix(.24,.20,f2));vec3 R=reflect(-V,N),ev=env(R,mix(3.4,mix(1.6,5.6,sqrt(ro)),fine));ev=mix(ev*smoothstep(.6,5.,max(ev.r,ev.b)),ev*smoothstep(.1,3.,max(ev.r,ev.b)),fine);
  c+=ev*bnd*vec3(1.,.90,.80)*mix(.058,.22,fine)*mix(1.,smoothstep(.02,.30,nv0),fine)*fr*(uKey.w/2.6)*mix(.18,1.,sh)*mix(1.,.55,tip)*(1.-.30*edge*fine);c*=mix(1.,.72,Wt);c+=Wt*(k*mix(.025,.08,fine)*pow(sat(dot(N0,normalize(L+V))),mix(8.,90.,fine))+.06*min(env(R,2.5)*(uKey.w/2.6),vec3(3.))*(.02+.45*pow(sat(1.-nv0),5.))*mix(.18,1.,sh));c+=uCurC.rgb*at*sc*spec(N,V,cl,calmR(N,.30),.046)*.7;
#ifdef LOOSE
  c=mix(c,(a*.9+tr*.35)*(k*(.35+.65*sat(dot(N,L)))+vec3(.10)),.80); /* it lies in the tear film, so the water has the shine, not the hair */
#endif
  // where it leaves the skin it stands in its own shade and a little oil
  float up=smoothstep(.034,.085,G.x);{float mz=smoothstep(3.,9.,uZm.y);c*=mix(mix(.62,.74,mz),1.,smoothstep(mix(.034,.031,mz),mix(.078,.039,mz),G.x))*mix(mix(.70,1.,up),1.,mz);}// it sinks into the skin over a few pixels instead of ending in a cap
  #if TA
  /* the averaged frames turn this dither into real see-through: the last stretch of the shaft lies under clear skin and shows less and less */
  {float zz=smoothstep(3.5,9.,uZm.y),fd=mix(clamp(uZm.x*15.,.00002,.016),.013,zz);if((G.x-mix(.034,.0285,zz))/fd+mix(.12,.0,zz)<ignT(gl_FragCoord.xy))discard;}
  #else
  {float fd=clamp(uZm.x*15.,.00002,.016);if((G.x-mix(.034,.020,smoothstep(3.5,6.,uZm.y)))/fd+.12<ignT(gl_FragCoord.xy))discard;}
  #endif
  c+=(a*1.6+tr*.5)*vec3(1.,.56,.46)*.20*exp(-max(G.x-.028,0.)/.045)*(uKey.w/2.6)*(1.-.8*uEd[3].y); /* pink light thrown back by the skin it stands in */
  c*=mix(1.,mix(.30,1.,smoothstep(.0,.26,nv0)),fine);c=mix(min(c,vec3(.16)),c,max(1.-fine,smoothstep(.12,.42,nv0))); // no glitter along the outline
  o=vec4(enc(c),P.z-uCamF.w);dO=vec4(0);}`;
const FS_FUZZ=`uniform highp sampler2D tWet;uniform vec4 uDm;in vec3 P,N;in vec2 U;in vec3 W;flat in float K;layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
void main(){if(uBv.w>.5){vec2 w=(P.xy-uDm.xy)/uDm.zw;if(min(w.x,w.y)>0.&&max(w.x,w.y)<1.&&textureLod(tWet,w,0.).z>.35)discard;} // down lies flat in water
vec3 L=uKey.xyz,cl=uCur.xyz-P,V=normalize(uCam.xyz-P);float d2=dot(cl,cl);cl/=sqrt(d2);float s=mix(.40,1.,shadowKh(P+L*.022,N*.4)),sc=mix(.40,1.,shadowCh(P+cl*.022,N*.4)),y=clamp(U.y,-1.,1.),dp=smoothstep(3.,14.,uZm.y);
  vec3 a=mix(vec3(.31,.225,.165),vec3(.56,.440,.340),K)*mix(vec3(1.),vec3(.26,.22,.20),sat(uEd[0].x*1.1)),n=normalize(W*y+normalize(cross(W,cross(V,W)))*sqrt(1.-y*y));n=normalize(mix(N,n,.25+.75*dp));
  float um=uZm.x*12000.,f=smoothstep(3.,1.,um);if(f>0.){float x=(U.x*K*90.+.27*vn(vec2(y*1.7+K*41.,U.x*K*47.))+.12*vn(vec2(y*7.,U.x*K*170.)))*3.,fx=fract(x);a*=1.+f*(.13*smoothstep(.62,1.,fx)*(.35+.9*vn(vec2(floor(x)*3.7,y*1.4)))-.07*smoothstep(.16,.0,fx)-.02);}
  vec3 c=a*(uKeyC.rgb*uKey.w*s*sat(dot(n,L)*.6+.4)+uCurC.rgb*uCur.w/(d2+.12)*sc*sat(dot(n,cl)*.6+.4)+mix(vec3(.105,.098,.093),vec3(.150,.142,.136),dp))/PI*1.12;
  c+=(env(reflect(-V,n),4.)*.02*(uKey.w/2.6)*mix(.2,1.,s)+uCurC.rgb*uCur.w/(d2+.12)*sc*spec(n,V,cl,.4,.046)*.2)*mix(.55,1.,dp);
  o=vec4(enc(c),P.z-uCamF.w);dO=vec4(0);}`;
const FS_PROBE=`in vec3 P;in vec2 U;layout(location=0) out vec4 o;layout(location=1) out vec4 c;void main(){o=vec4(1.,U,P.z);c=vec4(0);}`;

// ---------- the living eyeball ----------
const FS_GLOBE=CORNER+`in vec3 P;
#ifdef FLOOR
in vec3 N;in vec2 U;
#else
in vec3 Pe;
#endif
layout(location=0) out vec4 o;layout(location=1) out vec4 dO;
uniform sampler2D tIC,tIN,tVe,tFu,tMir,tCl;uniform sampler2DArray tGN,tGA;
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
// height of the fibres without the corners of its grid: those would saw the edges of everything seen through them
float hC(vec2 u){const float L=2.;vec2 s=vec2(textureSize(tIN,2)),p=u*s-.5,f=fract(p);p-=f;vec2 a=(1.-f)*(1.-f)*(1.-f)/6.,d=f*f*f/6.,b=(4.-6.*f*f+3.*f*f*f)/6.,c=1.-a-b-d,g0=a+b,g1=c+d,h0=(p-.5+b/g0)/s,h1=(p+1.5+d/g1)/s;
  return (textureLod(tIN,vec2(h0.x,h0.y),L).w*g0.x+textureLod(tIN,vec2(h1.x,h0.y),L).w*g1.x)*g0.y+(textureLod(tIN,vec2(h0.x,h1.y),L).w*g0.x+textureLod(tIN,h1,L).w*g1.x)*g1.y;}
vec4 top(sampler2DArray t,Wn w,float b){return w.f1>.5||w.f0<=0.?textureLod(t,vec3((.5+.5*w.q1)*w.c1,b+w.l),0.):textureLod(t,vec3((.5+.5*w.q0)*w.c0,b+1.-w.l),0.);}
#ifndef PROBE
float walk(vec2 q,float ly,float fl,vec2 inv,vec2 l,float D){float h0=textureLod(tGN,vec3((.5+.5*q)*fl,ly),0.).w/inv.x,s=0.;
  for(int i=0;i<9;i++){float t=D*(float(i)+.6)/9.;vec2 u=q+l*t*inv;if(max(abs(u.x),abs(u.y))>.99)break;s=max(s,(textureLod(tGN,vec3((.5+.5*u)*fl,ly),0.).w/inv.x-h0-t)/(D*.10+t*.35));}return 1.-sat(s);}
#endif
/* the flesh of the corner. caruncle: grape-like oil glands under moist skin; plica and bay: smooth, thin, finely creased. x height, y yellow glands, z small vessels */
vec3 flesh(vec2 p,float um){vec2 c=corn(p);float cw=smoothstep(1.22,.70,c.x),h=0.,yl=0.;
  if(cw>0.){vec2 q=p*43.+.9*vec2(vn(p*23.)-.5,vn(p*23.+7.)-.5);vec2 i=floor(q),f=q-i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),j=h22(i+g+6.),d=g+.15+.7*j-f;float k=pow(max(1.-dot(d,d)*(.72+.6*j.x),0.),3.);h+=k*(.35+.9*j.y);yl=max(yl,k*step(.50,h21(i+g+2.))*(.5+.5*j.x));}
    vec2 q2=p*112.+3.;i=floor(q2);f=q2-i;float s=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),d=g+.15+.7*h22(i+g+16.)-f;s=max(s,max(1.-dot(d,d)*1.7,0.));}h=(h*.0020+s*s*.00035)*cw;yl*=cw;}
  float t=c.y;h+=(1.-cw)*(.0013*vn(vec2(t*62.,p.y*19.))+.0008*vn(vec2(t*140.+4.,p.y*47.)));
  h+=.0008*vn(p*118.)+.0004*vn(p*270.+3.);if(um<9.)h+=.00022*vn(p*460.);if(um<3.5)h+=.00007*vn(p*1300.);if(um<1.2)h+=.000020*vn(p*3900.);
  float a=abs(vn(p*vec2(26.,38.)+2.6*vn(p*24.)+4.)-.5),b=abs(vn(p*vec2(61.,74.)+2.*vn(p*50.)+9.)-.5),e=abs(vn(vec2(t*44.+1.6*vn(p*21.),p.y*17.)+30.)-.5);return vec3(h,yl,max(max(smoothstep(.030,.004,a),.6*smoothstep(.028,.004,b))*mix(.55,1.,cw),.8*smoothstep(.030,.004,e)*(1.-cw)));}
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
  pw=P;p=pe;r=length(p.xy);if(p.z<0.)r=1.4;nw=normalize(N);{float k=P.x<0.?smoothstep(-1.045,-.935,P.x):smoothstep(1.035,.90,P.x);nw=normalize(mix(nw,normalize(vec3(P.xy,sqrt(max(1.-dot(P.xy,P.xy),.05)))),k));} /* where the lining leaves the eyeball it is stretched over it and takes its curve: no flat strip there that could catch the light on its own */float tisM=smoothstep(.026,-.040,P.x-plE(midY(P.xy))+.030*(vn(P.xy*vec2(21.,27.))-.5)),cor2=smoothstep(.90,1.04,P.x);
#else
  float tisM=smoothstep(.026,-.040,pw.x-plE(midY(pw.xy))+.030*(vn(pw.xy*vec2(21.,27.))-.5)),cor2=smoothstep(.90,1.04,pw.x);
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
      for(int i=0;i<4;i++){float h=hC(uv);q=p+rr*((ZI+HH*h-p.z)/rr.z);uv=irisUV(q.xy,rho);}
    }
  }
  vec2 qp=(p+rr*((ZI-p.z)/rr.z)).xy; // the same ray on the plane of the pupil
#ifdef PROBE
  o=vec4(2.,ve,lim);dO=vec4(lim<.996?3.:0.,uv,rho);
#else
  float xo=max(pw.x-.70,0.),ex=clamp(pw.x*1.115-xo*xo,XM,XL),eU=edgeU(ex)-pw.y*1.115,eL=pw.y*1.115-edgeL(ex),dp=uZm.z,um=uZm.x*12000.;
  // occlusion from lids and lash curtain
  float ao=max(scleraO(pw),.74*tisM);vec2 cn=corn(pw.xy);float carW=smoothstep(1.25,.70,cn.x)*tisM;
  if(pw.x<-.8)ao*=(1.-.26*exp(-pow((cn.x-1.22)/.20,2.))*tisM)*(1.-.10*exp(-max(cn.y,0.)/.030)*(1.-tisM))*(1.-.22*exp(-pow((cn.y+.100)/.030,2.))*tisM)*(1.-.24*smoothstep(-1.37,-1.47,pw.x));
  vec3 pS=pw;
#ifdef FLOOR
  pS.z+=.035*smoothstep(.70,.86,pw.x)*smoothstep(1.08,.98,pw.x); // where the lining only just leaves the eyeball it must not shade itself
#endif
  float sh=mix(shadowK2(pS,nw,true),1.,.30*tisM),sc=shadowC(pw,nw);
  vec3 K=uKeyC.rgb*uKey.w,cl=uCur.xyz-pw;float d2=dot(cl,cl);cl/=sqrt(d2);vec3 CL=uCurC.rgb*uCur.w/(d2+.12);
  Wn we=win(ve,1);vec4 en=vec4(0.,0.,.5,0.);
  vec3 fs=vec3(0);vec2 fg=vec2(0);if(tisM>.01){float fe=max(uZm.x*1.6,.00012);fs=flesh(pw.xy,um);fg=vec2(flesh(pw.xy+vec2(fe,0.),um).x-fs.x,flesh(pw.xy+vec2(0.,fe),um).x-fs.x)/fe;}
  // ---- sclera ----
  vec3 col=vec3(0);
  if(lim>.0){
    vec4 v0=vec4(0);if(we.f1<1.&&we.f0<1.){v0=texture(tVe,ve);v0.a=0.;}v0=lay(tGA,we,0.,v0)*(1.-.9*tisM);en=mix(lay(tGN,we,0.,en),vec4(0.,0.,.5,0.),tisM);
    float irr=uPup.y,pul=1.+.10*uMisc.y,blood=1.;
    if(uBv.z>0.){vec2 q=((ve-.5)*3.5-uCb.xy)*uCb.zw;if(max(abs(q.x),abs(q.y))<1.){vec4 k=textureLod(tCl,.5+.5*q,0.);blood=mix(1.,k.a>.01?mix(.30,1.70-1.05*dot(k.rgb/k.a,vec3(.8,.3,.3)),k.a):.30,uBv.z);}}
    vec3 a=mix(vec3(.640,.592,.520),vec3(.655,.640,.612),smoothstep(.95,.52,r));a=mix(a,vec3(.62,.52,.40),.16*fbm(p.xy*3.1)+.10*smoothstep(.7,1.,abs(p.x)));
    a*=.93+.13*fbm(p.xy*6.)+.014*(vn(p.xy*118.)-.5)+.010*(vn(p.xy*260.)-.5);{float cz=smoothstep(2.,7.,uZm.y);en.xy*=mix(.25,1.,max(cz,lim<1.?0.:0.));a*=mix(1.,.62+.76*en.z,mix(.22,1.,cz));} /* from a normal distance the clear, wet surface hides the weave below */
    vec3 pink=mix(mix(vec3(.600,.265,.225),vec3(.670,.375,.330),smoothstep(-.115,-.03,cn.y)),mix(vec3(.735,.385,.330),vec3(.790,.480,.390),.55*fs.y),carW);pink=mix(pink,vec3(.70,.45,.40),.30*exp(-pow((cn.y+.006)/.020,2.)));pink*=(.84+.32*fbm(pw.xy*19.))*(.78+14.*fs.x);pink*=exp(-fs.z*vec3(.07,.62,.56)*.15);
    if(irr>.05){vec4 v2=textureLod(tVe,ve,2.3)+.6*textureLod(tVe,ve,3.6);v0.r+=v2.r*irr*1.15;v0.g+=v2.g*irr*.55;} /* swollen vessels are wider, not only darker */float vf=1.-.75*tisM,deep=v0.g*vf,fine=v0.r*vf*blood,cap=v0.b*blood,mic=v0.a*blood*vf;
    float bed=.10*smoothstep(.62,1.02,abs(pw.x))+.22*smoothstep(.14,.0,cn.y)*smoothstep(-.60,-.86,pw.x)+.05*fbm(p.xy*2.3+5.); // diffuse flush toward the corners
    a*=exp(-(deep*vec3(.30,.40,.26)*(.75+.5*irr)+fine*vec3(.24,1.25,1.15)*(.95+2.0*irr+.22*dp)*pul+cap*vec3(.10,.95,.88)*(.16+1.7*irr+.42*dp)+mic*vec3(.10,.95,.88)*(.25+.38*dp)+bed*vec3(.10,.95,.90)*(1.+4.4*irr)));
    a=mix(a,a*vec3(1.,.66,.62),irr*.55);a*=mix(vec3(1.),vec3(.99,.90,.70),uEd[7].w);
    a=mix(a,vec3(.300,.285,.262),.55*smoothstep(.600,.500,r)*(1.-tisM));
    a=mix(a,vec3(.70,.655,.585),max(en.w,0.)*.55);a*=mix(vec3(1),vec3(.60,.42,.28),max(-en.w,0.)*.75); // pale ridges at the limbus, a few pigment specks
    pink*=exp(-vec3(.08,.9,.85)*.34*smoothstep(.45,.75,fbm(pw.xy*vec2(11.,17.)+7.)));
    a=mix(a,pink*(.7+.6*en.z),tisM);{float ou=smoothstep(.845,.985,pw.x+.035*(vn(pw.xy*vec2(13.,21.)+3.)-.5));if(ou>0.){vec3 li=mix(vec3(.690,.400,.350),vec3(.745,.520,.470),fbm(pw.xy*vec2(9.,15.)+2.));float vv=smoothstep(.030,.006,abs(vn(pw.xy*vec2(37.,26.)+2.2*vn(pw.xy*21.))-.5))+.6*smoothstep(.030,.006,abs(vn(pw.xy*vec2(74.,58.)+1.8*vn(pw.xy*44.)+9.)-.5));li*=exp(-vv*vec3(.06,.50,.46)*.55);li*=.86+.28*vn(pw.xy*83.);a=mix(a,li,ou*.90);ao*=mix(1.,.56+.44*smoothstep(-.005,.060,min(eU,eL)),ou);}} // the outer corner is lined with moist pink tissue in shade, not with bare white
    vec3 nb=normalize(nw+.05*vec3(vn(p.xy*26.)-.5,vn(p.xy*26.+9.)-.5,0.)-E2W(vec3(en.xy,0.))*.8-tisM*vec3(fg,0.)*.9);
    vec3 wr=vec3(.50,.36,.30);
    vec3 d1=max((dot(nb,uKey.xyz)+wr)/(1.+wr),0.),dd=max((dot(nb,cl)+wr)/(1.+wr),0.);
    vec3 s3=.13+.87*vec3(mix(sh,sqrt(sh),.6),mix(sh,sqrt(sh),.35),mix(sh,sqrt(sh),.3)),c3=vec3(mix(sc,sqrt(sc),.6),mix(sc,sqrt(sc),.25),sc);
    vec3 ao3=pow(vec3(mix(ao,1.,.10+.30*uLid.z)),vec3(.96,1.01,1.03));
    col=a*(d1*s3*K/PI+dd*c3*CL/PI+vec3(.205,.207,.212)*(1.+1.5*smoothstep(.62,.95,pw.x))*(1.+.7*uLid.z))*ao3;
  }
  // ---- through the cornea ----
  float al=0.;
  if(lim<1.){
    Wn wi=win(uv,2);vec4 nb=textureLod(tIN,uv,max(lod,uZm.y<3.?0.:.6)),nh=nb;vec4 ab=textureLod(tIC,uv,lod);float full=max(wi.f0,wi.f1);
    nh.xy=mix(nh.xy,textureLod(tIN,uv,lod+1.8).xy,.55);
    if(full>0.){nh=vec4(lay(tGN,wi,4.,nh).xyz,nb.w);ab=lay(tGA,wi,2.,ab);}
    float hw=0.;if(uEd[9].w>0.){float ha=atan(q.y,q.x)-uEd[8].x;ha=abs(ha-6.2831853*floor(ha/6.2831853+.5));vec2 hd=q.xy/max(length(q.xy),1e-4);float hm=smoothstep(uEd[8].y+.33,uEd[8].y-.33,ha+1.15*(fbm(q.xy*7.+4.)-.48)+.30*(vn(hd*19.+q.xy*9.)-.5)+.16*(vn(hd*67.+q.xy*7.)-.5)+.55*(nh.w-.5));if(uEd[8].y>3.1)hm=1.;hm*=mix(1.,smoothstep(uEd[8].z+.10,uEd[8].z-.10,rho+.16*(vn(hd*23.)-.5)),step(.001,uEd[8].z));hw=hm*uEd[9].w;} // a second colour in part of the iris
    vec3 a=ab.rgb,a3=textureLod(tIC,uv,lod+2.6).rgb,a5=textureLod(tIC,uv,lod+4.4).rgb;if(hw>0.){vec3 lw=vec3(.40,.48,.12),hc=mix(vec3(dot(uEd[9].rgb,vec3(.3,.6,.1))),uEd[9].rgb,.80)*.66;float m=1./max(dot(a5*a5,lw),.012);a=mix(a,sqrt(hc*min(dot(a*a,lw)*m,3.)),hw);a3=mix(a3,sqrt(hc*min(dot(a3*a3,lw)*m,2.)),hw);a5=mix(a5,sqrt(hc),hw);}float ka=mix(.52,.50,dp),fgk=full*smoothstep(3.5,9.,uZm.y),dpt=fgk*smoothstep(.78,.36,nh.w);a=a*a*ka+(a3*a3*.62+a5*a5*.38)*(1.-ka);a=mix(a,a3*a3*.42+a5*a5*.46,dpt*.74+.16*fgk);if(fgk>.01){float vl=smoothstep(.36,.64,.7*fbm(q.xy*29.+7.)+.3*vn(q.xy*79.));a=mix(a,a3*a3*.40+a5*a5*.44,vl*.58*fgk);dpt=max(dpt,vl*.80*fgk);} /* the tissue is clear jelly: only the front strands are sharp, the deeper they lie the more they drown in it */ // light spreads inside the stroma
    a*=mix(vec3(1.),vec3(1.24,1.18,1.15),dp);a=max(mix(vec3(dot(a,vec3(.3,.6,.1))),a,1.+.06*dp),0.);{float zc=smoothstep(.95,.22,uZm.x*12000.);a=mix(a,vec3(dot(a,vec3(.3,.6,.1)))*vec3(1.05,1.,.92),.46*zc)*(1.-.24*zc);} /* single collagen fibres are clear and nearly colorless; the hazel comes from the pigment between them */
    vec3 ni=normalize(vec3(-nh.xy*mix(mix(.22,1.,smoothstep(.30,.62,nh.w)),.72,dp)*(1.-.72*dpt),1.));
    vec3 lk=W2E(uKey.xyz),lc=W2E(cl);vec3 k1=normalize(lk+vec3(0,0,.45)),k2=normalize(lc+vec3(0,0,.55));
    // self shadow in the fibre relief
    float s1=0.,s2=0.,jit=.5,near=smoothstep(2.6,4.,uZm.y)*full;
    if(near<1.){for(int i=1;i<=7;i++){float f=(float(i)-jit+.5)/7.;float r2;vec2 u1=irisUV(q.xy+k1.xy/k1.z*HH*f*.9,r2);s1=max(s1,(textureLod(tIN,u1,lod+.5).w-nh.w-f*.9)*(1.4-f));
      u1=irisUV(q.xy+k2.xy/k2.z*HH*f*.9,r2);s2=max(s2,(textureLod(tIN,u1,lod+.5).w-nh.w-f*.9)*(1.4-f));}}
    s1=exp(-s1*1.7);s2=exp(-s2*1.7);
    if(near>0.){bool nw_=wi.f1>.5||wi.f0<=0.;float D=clamp(uZm.x*uRes.x*.030,.00008,.020);vec2 iv=nw_?uW[5].zw:uW[4].zw,qw=nw_?wi.q1:wi.q0;float ly=4.+(nw_?wi.l:1.-wi.l),fl=nw_?wi.c1:wi.c0;
      s1=mix(s1,mix(.56+.30*dpt,1.,walk(qw,ly,fl,iv,k1.xy/k1.z,D)),near);s2=mix(s2,mix(.50+.34*dpt,1.,walk(qw,ly,fl,iv,k2.xy/k2.z,D)),near);}
    // corneal caustic: light pools on the side opposite the source
    vec2 e=q.xy/IR;float c1=.50+1.75*pow(sat(.5-.62*dot(e,lk.xy/max(length(lk.xy),.2))*length(lk.xy)*1.2),2.),c2=.60+2.2*pow(sat(.5-.62*dot(e,lc.xy)),2.);
    float aoi=nh.z;aoi*=mix(1.,.55,smoothstep(.80,1.0,rho))*mix(.55,1.,smoothstep(-.02,.10,rho));
    vec3 l1=K*sh*s1*(sat(dot(ni,k1))*.85+.15)*c1,l2=CL*sc*s2*(sat(dot(ni,k2))*.85+.15)*c2;
    vec3 ic=a*((l1+l2)*1.05/PI*.86+vec3(.085,.085,.086)*aoi)*mix(aoi,1.,.30);ic+=a*(K*sh*c1+CL*sc*c2)*mix(.085,.105,dp)*(1.-.6*nh.w); // light diffusing inside the stroma
    ic+=(l1+l2)*pow(sat(dot(ni,normalize(k2+W2E(V)))),22.)*mix(.012,.030,dp)*aoi;
    ic=pow(max(ic,0.),vec3(1.10))*.86; // a real iris is darker than the skin round it
    // ---- pupil and what lies behind it ----
    float edge=smoothstep(.004,-.010,rho);if(uZm.y>4.)edge=smoothstep(.0012,-.0006,rho);
    vec3 pu=vec3(.0036,.0040,.0048);vec2 pp=qp/max(uPup.x,.02);
    if(max(uRt.w,uFx.x)>.001&&edge>0.){
      vec2 f=uRt.xy+uRt.z*(qp-uRq.xy),q2=(f-uRb.xy)*uRb.zw;vec3 fu=max(abs(q2.x),abs(q2.y))<1.?textureLod(tFu,(.5+.5*q2)*uRs.xy,0.).rgb:vec3(0);float vg=mix(smoothstep(1.08,.25,length(pp)),1.,smoothstep(9.,26.,uZm.y));
      pu+=fu*uPup.w*.66*mix(.12,1.,vg)*(1.+.06*uMisc.y);if(uFx.x>0.){float ro=smoothstep(1.12,.35,length(pp));pu+=uFx.x*vec3(.66,.020,.012)*(.16+.84*ro*ro)*(.34+2.3*dot(fu,vec3(.5,.35,.15)));}}
    pu+=vec3(.75,.085,.02)*uCurC.a*.030*exp(-dot(pp-cl.xy*.5,pp-cl.xy*.5)*2.6)*(1.-sat(uPup.w*2.)); // red reflex
    {float an=atan(q.y,q.x);vec2 qa=vec2(cos(an),sin(an));float wv=fbm(qa*2.3+4.);ic*=1.-(.52+.34*wv)*smoothstep(.36+.06*wv,.500,r+.012*(fbm(qa*9.)-.5));} // limbal ring, uneven in width and depth
    if(uEd[7].z>0.){float bd=exp(-pow((r-.452-.012*fbm(q.xy*7.))/.026,2.));ic=mix(ic,vec3(.36,.38,.38)*((l1+l2)/PI+vec3(.10)),uEd[7].z*bd*(.55+.9*fbm(q.xy*5.+8.)));} // the pale ring that comes with age
    if(uEd[6].w>0.){vec2 lp=p.xy-vec2(.004,.016*uMisc.z);float rl=length(lp);vec2 ld=lp/max(rl,1e-4);float fi=.50*vn(ld*13.+rl*3.)+.32*vn(ld*37.+vec2(rl*7.,3.))+.18*vn(ld*96.+vec2(9.,rl*15.)),dt=.5+.5*vn(lp*310.),cv=smoothstep(.185,.250,rl+.05*(fi-.5))*smoothstep(.512,.492,rl)*smoothstep(.26,.50,fi+.34*smoothstep(.22,.42,rl)-.10*dt);
      vec3 lc=mix(vec3(dot(uEd[6].rgb,vec3(.3,.6,.1))),uEd[6].rgb,.86)*(.30+.92*fi)*(.74+.46*dt);lc=mix(lc,lc*vec3(.10,.10,.12),.9*smoothstep(.425,.490,rl+.02*(fi-.5)));ic=mix(ic,lc*((l1+l2)*.72/PI+vec3(.09)),cv*uEd[6].w);} // a printed lens: the pattern lies on the cornea, not in the iris
    ic=mix(ic,pu,edge);
    al=(HH*(nh.w-.55))*.55*(1.-edge)*smoothstep(4.,12.,uZm.y); // relief, for the focus
    col=mix(ic,col,lim);
  }
  // ---- tear film ----
  float through=uRt.w*(1.-lim),gz=(1.-.9*through)*mix(1.,mix(.16,.50,lim),dp)*mix(1.,.0,through*smoothstep(5.,11.,uZm.y));
  float wet=uPup.z,hx=(.0205+.007*(vn(vec2(pw.x*5.,2.))-.5)+.004*(vn(vec2(pw.x*17.,4.))-.5))*(1.+.7*wet),me=sat(1.-(eL-.004)/hx),mu=sat(1.-(eU-.004)/(hx*.6));
  float mL=me*me*(3.-2.*me)*smoothstep(1.05,.85,abs(pw.x+.1))*(1.-uBv.w),mU=mu*mu*smoothstep(1.05,.85,abs(pw.x+.1))*(1.-uBv.w);
  float ti=max(lim,tisM);
  vec2 dn=vec2(vn(p.xy*15.+uCam.w*.12)-.5,vn(p.xy*15.+50.-uCam.w*.10)-.5)*mix(.007,.040,ti)+vec2(vn(p.xy*52.)-.5,vn(p.xy*52.+20.)-.5)*mix(.0012,.030,ti)+vec2(vn(p.xy*190.)-.5,vn(p.xy*190.+20.)-.5)*mix(.0003,.016,ti);
  dn-=en.xy*lim*.9;
  dn=mix(dn,-fg*1.1,tisM);
  dn.y+=mL*(.20*(vn(vec2(pw.x*22.,uCam.w*.1))-.5)+.16*(vn(vec2(pw.x*61.,3.))-.5));
  if(uMisc.z>0.){float y=pw.y*34.+uCam.w*7.+2.6*vn(vec2(pw.x*3.1,pw.y*5.+uCam.w*.7));dn+=uMisc.z*(1.-tisM)*vec2(.010*(vn(vec2(pw.x*9.,pw.y*14.+uCam.w*3.))-.5),.019*sin(y)+.010*sin(y*2.3+pw.x*4.));} // the lid has just drawn a fresh film: it ripples upward and settles
  float dry=0.,lash=0.;
  if(uFx.y>0.){vec2 pd=p.xy*mat2(.80,.60,-.60,.80);pd+=.085*(vec2(vn(p.xy*7.3+3.),vn(p.xy*7.3+41.))-.5)+.030*(vec2(vn(pd*23.+7.),vn(pd*23.+19.))-.5)+.010*(vec2(vn(p.xy*71.),vn(p.xy*71.+5.))-.5);vec2 pe=pd*mat2(.36,.93,-.93,.36);float nz=.52*vn(pd*vec2(3.3,4.6)+uFx.z)+.29*vn(pe*vec2(10.3,8.1)+uFx.z*2.)+.13*vn(pd*23.+9.)+.06*vn(pe*57.),th=mix(.90,.33,uFx.y),wl=exp(-pow((nz-th+.012)/.016,2.))*step(tisM,.5);dry=smoothstep(th,th+.030,nz)*(1.-tisM);
    vec2 gz=vec2(dFdx(nz),dFdy(nz));gz/=max(length(gz),1e-6);dn+=gz*wl*.16*min(uFx.y*3.,1.)+dry*(.060*vec2(vn(pd*96.)-.5,vn(pe*83.+9.)-.5)+.045*vec2(vn(pe*230.)-.5,vn(pd*260.+31.)-.5));} // the film tears open: a raised lip round each hole, bare rough cells inside
  if(uLb.y>0.){vec2 q=(pw.xy-uLa.xy)*rot(uLa.z);float s=clamp(q.x,-.5*uLa.w,.5*uLa.w);vec2 e=vec2(q.x-s,q.y-uLb.x*(s*s-uLa.w*uLa.w/12.)-uLb.x*s*s*s*.9);float d=length(e);lash=exp(-d/.0075);dn-=(rot(uLa.z)*(e/max(d,1e-5)))*.62*exp(-pow(d/.0125,2.))*smoothstep(.0,.0035,d);} // tears climb up both sides of it
  if(uEd[7].x>0.){vec2 lp=p.xy-vec2(.004,.016*uMisc.z);float rl=length(lp),er=(rl-.592)/.0042;dn+=lp/max(rl,1e-4)*uEd[7].x*(.42*exp(-er*er)-.16*exp(-pow((rl-.604)/.007,2.)));col*=1.-uEd[7].x*.10*exp(-er*er*.5);}
  vec3 nf=normalize(nw+E2W(vec3(dn,0.))+vec3(0,1,.25)*mL*1.25-vec3(0,1,-.2)*mU*.8);
  vec3 R=reflect(rdW,nf);float fr=.024+.976*pow(1.-facing(nf,V),5.);fr=mix(fr,min(fr,.13),lim*(1.-dp));
  // same lashes, seen from the cornea
  vec3 A0=E2W(vec3(0,0,1.10)),mq=pw+R*.42-A0;vec3 md=normalize(mq);vec4 mr=vec4(0);{vec2 mu2=vec2(-md.x,md.y)/max(1.+md.z,.4)/1.8;if(max(abs(mu2.x),abs(mu2.y))<1.)mr=textureLod(tMir,.5+.5*mu2,mix(mix(.5,2.5,lim),3.4,tisM));}
  float lodE=mix(mix(.9,4.1,lim),mix(1.7,1.1,carW),tisM)+dry*3.4;vec3 rf=env(R,lodE)*(uKey.w/2.6);
  // the oily top layer of the tears is a fraction of a wavelength thick and tints the reflection
  float oil=fbm(p.xy*vec2(3.2,6.5)+vec2(uCam.w*.015,-uCam.w*.03))*2.1+fbm(p.xy*17.+4.)*.5;rf*=1.+(1.-lim)*.085*cos(6.2832*(oil*vec3(1.,1.18,1.42)+vec3(.0,.1,.2)));
  if(carW>0.)fr*=1.+1.7*carW; /* always under a film of tears */
  rf=rf*(1.-mr.a)+mr.rgb*mix(2.4,1.5,lim);rf*=mix(1.,.30+.34*vn(p.xy*vec2(11.,4.)+3.),0.);rf*=mix(1.,.62+.62*vn(p.xy*vec2(5.,3.)+3.),lim*(1.-tisM)); /* the white is rougher than the cornea: the window falls apart on it into a dim, streaky shine */rf*=(1.-.86*smoothstep(.80,.93,pw.x))*(1.-.80*smoothstep(-.80,-.95,pw.x)); // in the outer corner the two lids stand in front of the window
  float br=mix(1.,smoothstep(.25,.62,vn(vec2(pw.x*13.,7.))*.6+.4*vn(vec2(pw.x*41.,1.))),mL); // the tear line breaks up
  rf*=1.-.62*dry;col=mix(col,col*.93+vec3(.012,.012,.0115)*(uKey.w/2.6),dry*.8);col*=1.-.50*lash;
  col+=gz*rf*fr*mix(1.,.80,ti)*mix(.45,1.,smoothstep(-.02,.10,eU))*br*mix(1.,.55+.75*ao,tisM);
  // the shaded lamp that travels with the pointer
  vec3 lv=uCur.xyz-pw;float tl=dot(lv,R);if(tl>0.){vec3 q=R*tl-lv;vec2 l=q.xy/vec2(.15,.115);float tp=l.x*(1.+.35*l.y),d=max(abs(tp),abs(l.y)),sd=smoothstep(1.02,.90,d);
    vec3 lc=vec3(1.,.66,.36)*(sd*(1.3+5.5*exp(-dot(l-vec2(0.,-.55),l-vec2(0.,-.55))*2.2))+3.2*smoothstep(.10,.0,abs(l.y+1.03))*step(abs(l.x),.72))+vec3(1.,.55,.24)*.34*exp(-length(l)*.75);
    col+=gz*mix(1.,.25,dp)*lc*uCur.w*1.05*fr*(1.-mr.a)*br*smoothstep(.92,.74,abs(pw.x))*(1.-tisM);}
  col+=K*sh*spec(nf,V,uKey.xyz,calmR(nf,.22),.03)*.35*lim*(1.-tisM)*gz;
  if(carW>.01)col+=K*mix(sh,1.,.35)*(spec(nf,V,uKey.xyz,calmR(nf,.30),.035)*.30+spec(nf,V,uKey.xyz,calmR(nf,.52),.035)*.46)*carW;if(tisM>.02&&uZm.y<30.){vec3 n2=normalize(nf+vec3(vn(pw.xy*34.)-.5,vn(pw.xy*34.+9.)-.5,0.)*.55+vec3(vn(pw.xy*83.+3.)-.5,vn(pw.xy*83.+17.)-.5,0.)*.42);col+=K*mix(sh,1.,.35)*spec(n2,V,uKey.xyz,calmR(n2,.15),.03)*.34*max(carW,.40*tisM);} /* wet and bumpy: many small glints, not one patch */ // the bump is always wet
  // while the lids close, what is left of the opening lies between two wet rims and takes their colour; it never turns into a black slot
  if(uLid.z>.35){float gp=smoothstep(.35,.95,uLid.z)*exp(-max(min(eU,eL),0.)/mix(.02,.06,uLid.z));col=mix(col,vec3(.155,.066,.054)*(.65+.5*vn(pw.xy*vec2(31.,60.))),gp*.85);}
  dO=vec4(0);
  o=vec4(enc(col),mix(.86+al,pw.z,ti)-uCamF.w);
#endif
}`;

// ---------- the back of the eye ----------
// 1 unit = 12 mm; fovea at MC, optic disc (1.86 x 1.75 mm) 4.4 mm to its nasal side.
// Two sheets are drawn, so they can slide over each other as the view moves: what lies behind the vessels (choroid, pigment cells, rods and cones)
// and what lies among them (nerve fibres, nerve cells). Every structure is there at every distance: small ones first show as the grain they make together.
const FS_FUND=`in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 o2;uniform vec4 uQ;uniform float uUm,uWin;
const vec2 MC=vec2(.100,-.012),DC=vec2(-.262,.030);
float rid(vec2 p){return 1.-abs(2.*vn(p)-1.);}
// how much of a pattern this fine survives at the current scale
float see(float size,float um){return smoothstep(.42,.17,um/size);}
/* one uneven lattice holds every receptor. In the centre all are cones, 2.4 um apart; outward cones grow and stand apart and rods fill in around them.
   Growing cones push their neighbours aside: distance is measured to each cell's edge. returns d (0 centre, 1 edge), gap to the next cell, tone, kind (1 cone) and local position */
vec4 receptors(vec2 m,float ec,out vec2 lp,out float R){float sp=mix(2.35,2.15,smoothstep(.0,.5,ec)),pc=1.-smoothstep(.05,.42,ec),ps=mix(1.,.55,smoothstep(.8,3.5,ec)),gr=smoothstep(.08,.9,ec);vec2 q=rot(.47)*m/sp;q.y*=1.1547;vec2 i=floor(q);float A=99.,B=99.;vec4 r=vec4(0);lp=vec2(0);R=1.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 c=i+vec2(x,y),h=h22(mod(c,4096.)+3.);vec2 d=vec2(c.x+.5*mod(c.y,2.)+.25+.50*(h.x-.5)-q.x,(c.y+.5+.50*(h.y-.5)-q.y)*.866)*sp;float t=h21(mod(c,4096.)+7.);vec2 bl=floor(c/3.),bj=h22(mod(bl,4096.)+19.);float far_=float(all(equal(c-bl*3.,floor(bj*2.))))*step(fract(bj.x*37.),ps),k=max(step(t,pc),far_),rr=k*gr*(1.15+.95*fract(t*571.)),l=length(d)-rr;
    if(l<A){B=A;A=l;r=vec4(l+rr,0.,fract(t*91.7),k);lp=d;R=rr+sp*.5;}else if(l<B)B=l;}
  r.y=B-A;r.x/=R;return r;}
vec3 hon(vec2 q,float j){q=vec2(q.x,q.y*1.1547);vec2 i=floor(q);float A=9.,B=9.,t=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),h=h22(c+2.),d=vec2(c.x+.5*mod(c.y,2.)+.25+j*(h.x-.5)-q.x,(c.y+.5+j*(h.y-.5)-q.y)*.866);float l=dot(d,d);if(l<A){B=A;A=l;t=h21(c+7.);}else if(l<B)B=l;}return vec3(sqrt(A),sqrt(B)-sqrt(A),t);}
// interlaced ropes: x height of the nearest one, y which
vec2 rope(vec2 p){p+=.38*vec2(vn(p*.9+3.),vn(p*.9+17.));float a=abs(2.*vn(p)-1.),b=abs(2.*vn(p*1.13+31.7)-1.);float A=sqrt(max(1.-a*a*9.,0.)),B=sqrt(max(1.-b*b*12.,0.))*.82;return A>B?vec2(A,.3):vec2(B,.7);}
/* nerve fibres leave the disc and stream round the fovea like water round a post: phase and distance along, plus how tightly they are packed */
vec3 stream(vec2 p){vec2 a=p-DC,c=p-MC,dm=DC-MC,zi=MC+.0034*dm/dot(dm,dm),b=p-zi;vec2 g=a/dot(a,a)+b/max(dot(b,b),1e-6)-c/max(dot(c,c),1e-6);
  return vec3(atan(a.y,a.x)+atan(b.y,b.x)-atan(c.y,c.x),.5*log(dot(a,a)*dot(b,b)/max(dot(c,c),1e-8)),length(g));}
float hp(float i,float j,float n){return h21(vec2(mod(i,n),j)+n*.137);}
// round strands at one scale: brightness, height
vec2 strands(vec3 f,float n,float s){float x=f.x/6.2831853*n,y=f.y/6.2831853*n/16.;x+=.55*(vn(vec2(f.y*9.+s,s*3.))-.5)*min(n/60.,1.6)*2.;float i=floor(x),b=0.,h=0.;for(int k=-1;k<=1;k++){float j=i+float(k),r=hp(j,1.,n),yy=y*(1.+r)+r*40.,yi=floor(yy),yf=yy-yi;yf=yf*yf*(3.-2.*yf);float a=mix(hp(j,yi,n),hp(j,yi+1.,n),yf),d=(x-j-.5-.55*(r-.5))/(.30+.36*r),t=sqrt(max(1.-d*d,0.))*smoothstep(.18,.62,a);
    h=max(h,t);b=max(b,t*(.45+.75*a));}return vec2(b,h);}
void main(){vec2 p=uQ.xy+(v*2.-1.)*uQ.zw,m=p*12000.;float um=uUm;vec2 dc=p-DC,mc=p-MC;float a=atan(dc.y,dc.x),r=length(dc),lm=length(mc),ec=lm*12.,h=0.;
  // ---- choroid: ropes of blood in dark pigmented tissue, glowing through everything above
  float n=fbm(p*6.),pg=smoothstep(.28,.72,fbm(p*3.1+4.)+.35*smoothstep(.45,.0,lm));vec2 v1=rope(p*vec2(15.,12.)+n),v2=rope(p*vec2(31.,27.)+7.+n*2.),v3=rope(p*vec2(74.,66.)+3.);
  vec3 c=mix(vec3(.200,.040,.014),vec3(.33,.075,.026),n);
  c=mix(c,mix(vec3(.80,.200,.058),vec3(.62,.130,.045),v1.y)*(.55+.75*v1.x),smoothstep(0.,.35,v1.x)*(1.-.62*pg));c=mix(c,vec3(.92,.300,.095)*(.50+.80*v2.x),smoothstep(0.,.4,v2.x)*.55*(1.-.72*pg));c=mix(c,vec3(1.,.36,.13)*(.5+.7*v3.x),smoothstep(0.,.5,v3.x)*.26*(1.-.4*pg)*see(60.,um));
  c=mix(c,vec3(.56,.135,.040),.36+.22*pg);
  // the same grain at every size, so that coming closer only ever adds to it
  float g0=0.,ga=.17;for(int i=0;i<5;i++){float L=360./pow(2.15,float(i));g0+=ga*(vn(m/L+float(i)*9.3)-.5)*see(L*1.6,um);}
  c*=1.+1.15*g0;
  // ---- pigment cells, 14 um, six-sided, dusted with melanin
  float s1=see(14.,um);vec3 hx=hon(rot(1.1)*m/14.,.34);float edge=smoothstep(.02,.20,hx.y);c*=mix(1.,(.52+.62*edge)*(.72+.56*hx.z),s1*.85);
  if(um<1.2)c*=1.-.45*see(1.4,um)*smoothstep(.60,.80,vn(m*1.05))*edge;h-=2.2*(1.-edge)*s1;
  // ---- rods and cones stand on them like glass posts
  float s2=smoothstep(.36,.13,um/2.6),pres=smoothstep(.082,.090,r);
  float cl=.5+.9*(vn(m/9.)-.5)*see(12.,um)+.8*(vn(m/23.+5.)-.5)*see(30.,um); // neighbours tend to be bright or dark together
  vec3 far=c*1.42+vec3(.150,.070,.024)*(.6+.8*cl);
  if(s2>0.&&pres>0.){vec2 lp;float R;vec4 k=receptors(m,ec,lp,R);float tone=clamp(.25+.55*k.z+.75*(cl-.5),0.,1.),d=k.x,in_=smoothstep(-.02,.55,k.y),dome=sqrt(max(1.-d*d*.86,0.))*in_;in_*=mix(1.,smoothstep(1.32,.86,d),.8);
    float glo=exp(-d*d*(k.w>.5?4.2:3.0)),ring=exp(-pow((d-.66)/.15,2.));
    vec3 cc=mix(vec3(.86,.30,.075),vec3(1.,.66,.29),tone);if(k.w>.5)cc=mix(cc,fract(k.z*13.7)<.07?vec3(.40,.50,.86):fract(k.z*13.7)<.40?vec3(.66,.74,.24):vec3(1.05,.42,.17),.34);
    vec3 near=c*(.16+.50*in_)+cc*(.07*in_+(.10+1.05*tone)*glo*(k.w>.5?1.:.66)+.15*ring*(.4+tone));
    float s3=see(.55,um);if(s3>0.){vec2 q=lp/R;vec2 lm2=rot(k.z*6.)*lp+.12*vec2(vn(lp*2.3+k.z*9.),vn(lp*2.3+20.));vec3 mc3=hon(lm2*vec2(3.1,1.75)+k.z*50.,.8);float mt=smoothstep(.44,.10,mc3.x)*smoothstep(.80,.35,d)*step(.30,mc3.z); // packed mitochondria light up inside
      near+=s3*cc*.26*mt*(.25+tone)*mc3.z;near*=1.+s3*(.10*sin(d*24.)*smoothstep(.95,.55,d)*smoothstep(.12,.3,d)+.20*(vn(lp*11.)-.5)-.07*smoothstep(.12,.0,mc3.y)*smoothstep(.80,.4,d));h+=s3*mt*.012;
      float fr=smoothstep(.10,.0,abs(k.y-.13))*smoothstep(.45,.75,vn(vec2(atan(q.y,q.x)*7.,k.z*30.)));near+=s3*vec3(.55,.30,.13)*fr*.35;}
    c=mix(far,near*1.30,s2*pres);h=mix(h,h+dome*R*.95+glo*.5,s2*pres);}
  else c=far;
  // yellow pigment of the macula, deeper toward the pit
  float m2=lm*lm;c*=mix(vec3(1),vec3(.66,.50,.34),exp(-m2*130.))*mix(vec3(1),vec3(.72,.58,.50),exp(-m2*900.));
  // ---- optic disc: a pale rim of diving fibres round a cup with a sieve at its floor
  float d=length(dc*vec2(1.29,1.37)*10.)+.012*sin(a*3.)+.006*sin(a*7.+1.)+.03*(vn(p*90.)-.5),dk=smoothstep(1.05,.93,d),cup=smoothstep(.50,.16,length((dc-vec2(.010,.0))*13.));
  c*=1.-.40*exp(-pow((d-1.09)/.055,2.))*smoothstep(-.6,.6,cos(a)+.2);
  if(dk>0.){ // pink rim of living fibres, paler floor; the sieve is only a scatter of soft grey dots where the floor shows through
    float soft=.5+.5*fbm(p*38.),fl=smoothstep(.62,.0,length((dc-vec2(.010,.0))*13.));vec3 dz=mix(vec3(.93,.40,.215),vec3(.97,.70,.50),cup)*(.70+.42*soft);
    dz*=1.+.16*(vn(m/31.)-.5)*see(40.,um)+.12*(vn(m/9.)-.5)*see(12.,um)+.10*(vn(m/2.6)-.5)*see(3.4,um);
    vec3 s=hon(m/47.+.5*vec2(vn(m/70.),vn(m/70.+9.)),.9);float por=smoothstep(.40,.10,s.x*(1.+.5*s.z)+.10*(vn(m/11.)-.5))*(.45+.55*s.z)*see(60.,um);dz=mix(dz,dz*vec3(.62,.56,.55),fl*por*.80);
    h=mix(h,-3.5*por*fl,dk);c=mix(c,dz,dk);}
  o=vec4(c,uWin>.5?h/12000./(2.*uQ.z):h*.0001);
  // ---- second sheet: fibres and nerve cells. x silk, y height, z cell bodies, w how solid
  vec3 st=stream(p);float pack=st.z,thick_=exp(-r*2.9)*smoothstep(.020,.115,lm)+.30*exp(-r*1.5)*smoothstep(.05,.20,lm);thick_*=mix(1.,.62*(1.-.92*cup)*smoothstep(.020,.060,r),dk);thick_=min(thick_,1.);float sk=0.,hf=0.,sum=0.;
  if(thick_>.01){float w0=6.2831853/max(pack,.02)*12000.,k0=log2(w0/110.)/1.07;for(int i=0;i<7;i++){float k=floor(k0)+float(i)+1.,N=floor(pow(2.1,k));if(N<3.)continue;float W=w0/N,w=see(W,um)*smoothstep(120.,56.,W)*smoothstep(.55,1.5,W);if(w<=0.)continue;vec2 s=strands(st,N,k*7.7);float A=mix(.80,1.,smoothstep(1.,14.,W))*mix(1.,.70,smoothstep(20.,70.,W));sk+=w*A*(s.x-.36);hf+=w*s.y*W*.20;sum+=w*A;}
    sk=.40+sk/max(sum,1.)*1.55;sk=max(sk,0.);}
  // nerve cells: 8 to 20 um across, thick on the ground round the fovea, scarce far out; each with a clear nucleus and one dark dot
  float dn=smoothstep(.20,.55,ec)*exp(-max(ec-.8,0.)*.42)*.92+.10,s4=see(16.,um)*smoothstep(1.0,1.12,d),so=0.,sh=0.;
  if(s4>0.){vec2 q=m/19.;vec2 i=floor(q);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=i+vec2(x,y),j=h22(g+61.);float t=h21(g+83.);if(t>dn)continue;vec2 e=(q-g-.18-.64*j)*19.;float an=atan(e.y,e.x),R=(5.2+5.5*fract(t*71.)*fract(t*37.))*(1.+.07*sin(an*2.+j.x*6.)+.05*sin(an*3.+j.y*9.)),l=length(e)/R;if(l>1.25)continue;
      float z=sqrt(max(1.-l*l,0.)),cv=smoothstep(1.,.90-um*.03,l),nu=length(e-R*.16*(j-.5))/(R*.52),dt=length(e-R*.25*(j.yx-.5))/(R*.15);float b=cv*(.40+.30*z+.22*(vn(e*1.7+j*30.)-.5)*see(1.,um))+cv*(.26*smoothstep(1.,.86,nu)-.16*smoothstep(.12,.0,abs(nu-.95))-.42*smoothstep(1.,.7,dt));if(z*R>sh||so==0.){so=max(b,.001);sh=max(sh,z*R*.9);}}}
  so*=s4;sh*=s4;
  o2=vec4(sk*thick_,uWin>.5?max(hf*thick_,sh)/12000./(2.*uQ.z):max(hf*thick_,sh)*.0001,so,thick_);}`;
/* puts the sheets, the vessels and the blood together, for the part that can be seen through the pupil */
const FS_RET=`/*fast*/in vec2 v;out vec4 o;uniform sampler2D tB0,tF0,tV0,tV1,tCl;uniform sampler2DArray tGN,tGV,tGF;uniform vec4 uBx,uPx; // box; texel size, sideways lean, how much of the cells is in
struct Wn{vec2 q0,q1;float f0,f1,l,c0,c1;};
Wn win(vec2 p){vec4 a=uW[6],b=uW[7];float w=uWb.w;Wn r;r.q0=(p-a.xy)*a.zw;r.q1=(p-b.xy)*b.zw;r.f0=uWa.w*wIn(r.q0);r.f1=max(abs(w)-1.,0.)*wIn(r.q1);r.l=w<0.?1.:0.;r.c0=uWc.w;r.c1=uWd.w;return r;}
vec4 lay(sampler2DArray t,Wn w,float b,vec4 v){if(w.f0>0.&&w.f1<1.)v=mix(v,textureLod(t,vec3((.5+.5*w.q0)*w.c0,b+1.-w.l),0.),w.f0);if(w.f1>0.)v=mix(v,textureLod(t,vec3((.5+.5*w.q1)*w.c1,b+w.l),0.),w.f1);return v;}
vec4 top(sampler2DArray t,Wn w,float b){return w.f1>.5||w.f0<=0.?textureLod(t,vec3((.5+.5*w.q1)*w.c1,b+w.l),0.):textureLod(t,vec3((.5+.5*w.q0)*w.c0,b+1.-w.l),0.);}
vec4 layH(Wn w,float b,vec4 v,vec4 m){if(w.f0>0.&&w.f1<1.)v=mix(v,textureLod(tGN,vec3((.5+.5*w.q0)*w.c0,b+1.-w.l),0.)*mix(vec4(1),vec4(2./max(uW[6].z,1e-3)),m),w.f0);if(w.f1>0.)v=mix(v,textureLod(tGN,vec3((.5+.5*w.q1)*w.c1,b+w.l),0.)*mix(vec4(1),vec4(2./max(uW[7].z,1e-3)),m),w.f1);return v;}
float lodc,lodv;vec4 back(vec2 f){Wn w=win(f);vec4 c=vec4(0);if(max(w.f0,w.f1)<1.){c=textureLod(tB0,.5+.5*f,lodc);c.w*=.83333;}return layH(w,0.,c,vec4(0,0,0,1));}
vec4 front(vec2 f){Wn w=win(f);vec4 c=vec4(0);if(max(w.f0,w.f1)<1.){c=textureLod(tF0,.5+.5*f,lodc);c.y*=.83333;}return layH(w,2.,c,vec4(0,1,0,0));}
void ves(vec2 f,out vec4 a,out vec4 b){Wn w=win(f);a=b=vec4(0);if(max(w.f0,w.f1)<1.){a=textureLod(tV0,.5+.5*f,lodv);b=textureLod(tV1,.5+.5*f,lodv);}a=lay(tGV,w,0.,a);b=lay(tGV,w,2.,b);}
vec3 fld(vec4 a,vec4 b){return log(vec3(a.x,a.z,b.x)+.0019305)*.2;} // artery, vein, capillary
vec3 Lk,Lp;float Al;float see(float size,float um){return smoothstep(.42,.17,um/size);}
float lit(vec3 n){return max(dot(n,Lk),0.);}
/* a glass-clear tube with blood in it */
void tubeOn(inout vec3 c,float ph,vec2 g,float cov,float px,vec3 plasma,vec4 cel,float big,vec3 wallc,float sh,vec3 wt){
  float l=length(g),aa=max(l*px*.9,1e-4),m=smoothstep(-aa,aa,ph)*cov;if(m<=0.)return;float s2=clamp(1.-ph,0.,1.),z=sqrt(clamp(ph,0.,1.));vec2 dir=-g/max(l,1e-6);vec3 n=vec3(dir*sqrt(s2),z+.02);n.xy+=vec2(-dir.y,dir.x)*wt.x+dir*wt.y;n=normalize(n);wallc*=1.+wt.z;
  float lu=mix(.34,.19,big),inn=smoothstep(lu-aa*1.5-.05,lu+aa*1.5+.03,ph); // the hollow, inside the wall
  vec3 bg=c*mix(vec3(.96,.84,.78),vec3(.70,.30,.22),big*.9);
  vec3 blood=mix(mix(bg*plasma,plasma*.42,big),cel.rgb,cel.a);
  float nl=dot(n,Lk)*.5+.5,np=dot(n,Lp)*.5+.5;
  vec3 w=mix(bg,wallc*(.20+.85*nl*nl+.8*Al*np*np),mix(.34,.62,big));w*=mix(1.,.62,smoothstep(.10,.0,ph));
  vec3 t=mix(w,blood*mix(1.,.80+.30*nl,.6),inn);
  t+=wallc*pow(1.-z,1.5)*(.05+.34*pow(sat(dot(n,Lk)),2.)+.34*Al*pow(sat(dot(n,Lp)),2.)); // the wall catches light along its edge
  t+=wallc*exp(-pow((ph-lu)/(.045+aa),2.))*.085*(.3+nl);
  vec3 h=normalize(Lk+vec3(0,0,1)),h2=normalize(Lp+vec3(0,0,1));float nh=max(dot(n,h),0.),n2=max(dot(n,h2),0.);
  t+=vec3(1.,.93,.86)*(mix(.50,.34,big)*pow(nh,mix(90.,240.,big))+.030*pow(nh,14.))*(.35+.65*sh)+Al*vec3(1.,.82,.60)*(mix(.60,.30,big)*pow(n2,mix(160.,320.,big))+mix(.07,.025,big)*pow(n2,16.));
  c=mix(c,t,m);}
void main(){vec2 f=uBx.xy+(v*2.-1.)*uBx.zw;float rr=length(f);if(rr>1.03){o=vec4(0);return;}
  float px=uPx.x,hv=uBx.z,um=px*12000.;lodc=max(0.,log2(px*float(textureSize(tB0,0).x)*.5));lodv=max(0.,lodc-1.);
  Lk=normalize(vec3(-.50,.58,.66));vec3 lv=vec3(uLf.xy-f,uLf.z);float dl=dot(lv,lv)/(uLf.z*uLf.z);Lp=normalize(lv);Al=uLf.w/(1.+dl*.42);
  // the deeper sheet slides under the upper one
  vec2 fb=f+(f-uRt.xy)*.045-uPx.yz;float e=px*1.4;vec4 b=back(fb);vec3 c=b.rgb;
  float bx=back(fb+vec2(e,0.)).w,by=back(fb+vec2(0.,e)).w;vec3 n=normalize(vec3(-(bx-b.w)/e,-(by-b.w)/e,1.15));
  vec4 va,vb;ves(f,va,vb);vec3 ph=fld(va,vb);
  // shadows the vessels throw on what is behind them
  vec4 sa,sb;ves(f+vec2(-.50,.58)*clamp(hv*.030,.0004,.0050),sa,sb);vec3 sp=fld(sa,sb);float sw=max(smoothstep(-1.1,.55,sp.x),smoothstep(-1.1,.55,sp.y)),sc=smoothstep(-1.15,.6,sp.z)*(sb.y/max(sb.x,.002)),sh=(1.-.74*sw)*(1.-.50*sc);
  float con=smoothstep(-1.2,.2,ph.z)*.22+max(smoothstep(-1.2,.1,ph.x),smoothstep(-1.2,.1,ph.y))*.42;sh*=1.-con;
  float nl=lit(n);vec3 h0=normalize(Lk+vec3(0,0,1)),h1=normalize(Lp+vec3(0,0,1));
  c*=vec3(.24)*mix(1.,.70,1.-sh)+sh*(.80*nl+Al*1.28*max(dot(n,Lp),0.)*vec3(1.,.86,.70));c+=sh*(vec3(1.,.86,.70)*.16*pow(max(dot(n,h0),0.),46.)+Al*vec3(1.,.80,.56)*.30*pow(max(dot(n,h1),0.),60.))*smoothstep(2.4,.5,um);
  // nerve cells and fibres float above
  vec4 fr=front(f);float fx=front(f+vec2(e,0.)).y,fy=front(f+vec2(0.,e)).y;vec3 nf=normalize(vec3(-(fx-fr.y)/e,-(fy-fr.y)/e,1.1));
  float so=min(fr.z,1.);if(so>0.){float cv=smoothstep(.02,.22,so),nl2=dot(nf,Lk)*.5+.5,np=dot(nf,Lp)*.5+.5;float rm=pow(1.-nf.z,1.35);vec3 jel=c*mix(vec3(1.),vec3(1.12,.86,.66),.75)*(.72+.75*so*so)+vec3(1.,.62,.34)*(.050+.42*rm)*(.25+nl2*nl2+1.1*Al*np*np)*(.35+so);jel+=vec3(1.,.9,.78)*(.26*pow(max(dot(nf,h0),0.),46.)+Al*.40*pow(max(dot(nf,h1),0.),70.));c=mix(c,jel*(.45+.55*sh),cv*.92);}
  float silk=fr.x*mix(.30,1.,smoothstep(.05,.22,um)),op=fr.w;vec3 sc3=vec3(1.,.80,.58);float t0=dot(nf.xy,Lk.xy);
  vec3 fib=sc3*silk*(.105+.36*pow(max(dot(nf,h0),0.),7.)+Al*.38*pow(max(dot(nf,h1),0.),9.))+vec3(1.,.93,.84)*silk*(.16*pow(max(dot(nf,h0),0.),50.)+Al*.22*pow(max(dot(nf,h1),0.),50.));
  c=c*(1.-.40*min(silk,1.4)*op)+fib*(.40+.60*sh);
  // vessels, from the deepest up: capillaries, veins, arteries
  vec3 col=c;float ev=max(px*1.1,hv*.0006);vec4 cel=textureLod(tCl,v*uRs.xy,0.);cel.rgb*=cel.rgb;cel.rgb/=max(cel.a*cel.a,.02);cel.rgb*=1.;float lodb=uBv.x;
  vec4 xa,xb,ya,yb;if(max(ph.x,max(ph.y,ph.z))>-.6){ves(f+vec2(ev,0.),xa,xb);ves(f+vec2(0.,ev),ya,yb);vec3 gx=(fld(xa,xb)-ph)/ev,gy=(fld(ya,yb)-ph)/ev;
    // too far away to tell cells apart: grains of them still stream past
    vec4 fl=top(tGF,win(f),0.);float gm=1.;if(lodb<1.&&fl.z>0.&&max(ph.x,ph.y)>-.2){vec2 q=vec2(fl.x*12000.-fl.w*uBv.y,fl.y*fl.z*12000.)/8.5;gm=.62+.50*vn(q)+.34*vn(q*2.+9.)*smoothstep(6.,2.,um);}
    vec3 wl=vec3(0);if(fl.z>0.&&um<3.){float e_=fl.x*12000.,s_=asin(clamp(fl.y,-1.,1.))*fl.z*12000.,k1=see(5.,um),k2=see(22.,um);float b1=vn(vec2(e_/3.4,s_/21.))-.5,b2=vn(vec2(e_/8.3+5.,s_/30.))-.5,nu=smoothstep(.70,.86,vn(vec2(e_/17.+3.,s_/6.5)));wl=vec3(.34*b1*k1+.20*b2*k2,.12*(vn(vec2(e_/26.,s_/8.))-.5)*k2,.55*b1*k1+.35*b2*k2+.45*nu*k2);} // muscle bands round the wall, long nuclei of its lining
    vec4 ca=mix(vec4(vec3(.52,.030,.018)*gm,1.),cel,lodb),cv=mix(vec4(vec3(.275,.014,.016)*gm,1.),cel,lodb),cc=mix(vec4(vec3(.62,.090,.045),.72),cel,lodb);
    float dpt=sat(vb.z/max(vb.x,.002));cc.rgb*=1.-.38*dpt;tubeOn(col,ph.z,vec2(gx.z,gy.z),sat(vb.y/max(vb.x,.002))*(1.-.20*dpt)*mix(1.,.55,smoothstep(1.5,6.,um)),px,vec3(1.02,.74,.52),cc,0.,vec3(1.,.66,.50),sh,vec3(0.));
    tubeOn(col,ph.y,vec2(gx.y,gy.y),sat(va.w/max(va.z,.002)),px,vec3(.42,.055,.045),cv,1.,vec3(.72,.24,.19),1.,wl*vec3(.35,1.,.8));
    tubeOn(col,ph.x,vec2(gx.x,gy.x),sat(va.y/max(va.x,.002)),px,vec3(.60,.080,.045),ca,1.,vec3(1.,.42,.28),1.,wl);
    col+=fib*.42*smoothstep(-.1,.3,max(ph.x,ph.y))*smoothstep(.05,.10,length(f-vec2(-.262,.030)));} // a few fibres run over the top
  // where the two great vessels come up out of the nerve: the floor closes round them and they sink into shade
  float dv=min(length((f-vec2(-.258,.028))*vec2(1.,.8)),length((f-vec2(-.274,.032))*vec2(1.,.8)));col*=mix(vec3(1.),vec3(.66,.52,.50),exp(-dv*dv/.00020));
  c=col;
  // the smooth inner skin of the retina shimmers where it bends toward the light
  float s1=fbm(f*9.+3.)+.5*fbm(f*31.),wv=vn(f*vec2(58.,40.)+2.*s1);c+=vec3(1.,.90,.76)*(.050+.13*Al)*pow(smoothstep(.55,.95,wv*.55+.45*s1),3.)*op;
  vec2 mc=f-vec2(.100,-.012);float lm=length(mc);c+=vec3(1.,.80,.52)*(exp(-lm*lm/(.0060*.0060))*.30+.10*exp(-pow((lm-.058)/.007,2.))*smoothstep(.3,.8,vn(vec2(atan(mc.y,mc.x)*2.,3.))))*smoothstep(.6,3.,um);
  c*=smoothstep(1.02,.84,rr);o=vec4(max(c,0.),1.);if(!(o.r+o.g+o.b<1e4))o=vec4(0.,0.,0.,1.);}`;

/* once the whole view lies inside the pupil nothing else needs drawing: the same rays, straight to the picture of the retina */
const FS_DEEP=`in vec2 v;out vec4 o;uniform sampler2D tFu;
void main(){vec2 s=v*2.-1.;vec3 rd=normalize(uCamF.xyz+uCamR.xyz*uCamR.w*s.x+uCamU.xyz*uCamU.w*s.y)*mat3(uEye),ro=uCam.xyz*mat3(uEye),q=ro-vec3(0,0,.445);float b=dot(q,rd),h=b*b-dot(q,q)+.4225;vec3 p=ro+rd*(-b-sqrt(max(h,0.))),n=(p-vec3(0,0,.445))/.65,r=refract(rd,n,1./1.376);
  vec2 qp=(p+r*((.812-p.z)/r.z)).xy,f=uRt.xy+uRt.z*(qp-uRq.xy),q2=(f-uRb.xy)*uRb.zw;vec3 fu=max(abs(q2.x),abs(q2.y))<1.?textureLod(tFu,(.5+.5*q2)*uRs.xy,0.).rgb:vec3(0);
  o=vec4(vec3(.0009,.0010,.0014)+fu*uPup.w*.66*(1.+.06*uMisc.y),0.);}`;

// ---------- water ----------
// One layer of water with real thickness over everything the front view can see: eye, lid rims, corner, cheek. Lengths are in scene units (12 mm), time in seconds.
// The surface always settles toward the shape surface tension and gravity allow; its edge only moves when it stands steeper than it can hold, and only draws back when it lies too flat.
const TWAT=`uniform highp sampler2D tH,tB,tU,tL,tD;uniform vec4 uDm,uWk;uniform float uDt,uTm,uHl,uSp; // domain: corner, size
// between the lid and the cheek a thin film passes next to nothing, so the pool is not drawn down the trail nor the drop drawn back up
float valve(vec2 p,float id,float h){return id>.5&&id<1.5?mix(.06,1.,max(smoothstep(.12,.20,edgeL(p.x)-p.y),smoothstep(.014,.042,h))):1.;}
float mob(float h){return smoothstep(.0,.014,h)*.985+.015;} // a film a few microns thick hardly flows
const float LC2=.0317,GG=817.,ST=25.9; // capillary length squared, gravity, surface tension over density
ivec2 sz_(){return textureSize(tH,0);}
vec4 H(ivec2 c){return texelFetch(tH,clamp(c,ivec2(0),sz_()-1),0);}vec4 Bs(ivec2 c){return texelFetch(tB,clamp(c,ivec2(0),sz_()-1),0);}
vec2 wp(ivec2 c){return uDm.xy+(vec2(c)+.5)/vec2(sz_())*uDm.zw;}
bool skin_(float id){return id>.5&&id<1.5||id>4.5;}
// how steep the water's edge can stand here before it creeps forward (slope at the rim of the drop); pores, creases and oil make it patchy
float grip(vec2 p){return .98+.50*vn(p*vec2(21.,17.)+3.)+.30*(vn(p*61.+9.)-.5)+.22*(vn(p*140.)-.5);}
/* the shallow fold under the lid: water crosses it, it does not dam up along it */
float foldAt(vec2 p){float l=edgeL(p.x)-.074-p.y-lowC(p.x);return exp(-l*l/.011)*smoothstep(.05,.4,lowK(p.x));}
float slopeA(vec2 p,float id,float film){float w=sat(film*2.);if(id<1.5&&id>.5||id>4.5){float g=grip(p)*(1.-.55*foldAt(p)),l=edgeL(p.x)-.074-p.y;if(id<1.5&&l<.045){float wk=0.;for(int i=0;i<3;i++){float e=(p.x-uWk[i])/.055;wk=max(wk,exp(-e*e));}g*=1.+uWk.w*(1.-wk)*(.55+.75*vn(vec2(p.x*4.2+3.,uTm*.13)))*(1.-w);g*=mix(1.,.72,wk);g*=1.+1.6*smoothstep(-1.22,-1.38,p.x)*(1.-w);}return mix(4.2*g,id<1.5&&l<.045?1.15+uWk.w*.6:2.*g,w);}return id>3.5?2.2:id>2.5?.62:.34;}
float slopeR(vec2 p,float id){return id<1.5&&id>.5||id>4.5?1.15*(.88+.24*vn(p*17.+5.))*mix(.45,1.,smoothstep(.02,.09,edgeL(p.x)-.074-p.y)):.0;}
`;
// only the parts of the grid that hold water are worked on, in squares of 16 cells
const TILE=`uniform sampler2D tOn;uniform float uAll;bool awake(int k){return uAll>.5||texelFetch(tOn,ivec2(k&63,k>>6),0).r>.5;}
`;
const VS_TQ=TILE+`out vec2 v;void main(){int k=gl_InstanceID;v=(vec2(k&63,k>>6)+vec2(gl_VertexID&1,gl_VertexID>>1))/vec2(64.,32.);gl_Position=awake(k)?vec4(v*2.-1.,0.,1.):vec4(9.,9.,0.,1.);}`;
const FS_TON=`uniform highp sampler2D tA;uniform vec4 uDab[8],uDm;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy);float a=0.,f=0.,w=0.;for(int y=-1;y<=3;y++)for(int x=-1;x<=1;x++){ivec2 n=c+ivec2(x,y);if(n.x<0||n.y<0||n.x>63||n.y>31)continue;vec4 q=texelFetch(tA,n,0);if(q.x>0.){a=1.;if(y<=2)w=1.;}if(y<=1&&q.z>0.)f=1.;}
  vec2 p=uDm.xy+(vec2(c)+.5)/vec2(64.,32.)*uDm.zw;for(int i=0;i<8;i++)if(uDab[i].w!=0.&&max(abs(p.x-uDab[i].x),abs(p.y-uDab[i].y))<.18)a=w=1.;o=vec4(a,max(w,f),w,0.);}`; // r awake: water next to it, or up to three squares above, because it runs down. g wet skin, b water to be drawn
const REFZ=`float refz(vec2 p){float r=dot(p,p),z=sqrt(1.-min(r,.75))-max(r-.75,0.);vec3 c=mat3(uEye)*vec3(0.,0.,.445);float q=.4225-dot(p-c.xy,p-c.xy);if(q>0.)z=smx(z,c.z+sqrt(q),.012);return z;}
`;
const FS_TBS=`in vec3 P;in vec2 U;in vec2 I;flat in int S;out vec4 o;void main(){o=vec4(P.z,U,S==2?(I.y>.86?1.:2.):S==0&&I.y<.86?4.:5.);}`;
const FS_TBG=`in vec3 P,Pe;out vec4 o;void main(){float r2=dot(P.xy,P.xy),z=sqrt(max(1.-r2,1e-3));vec3 c=mat3(uEye)*vec3(0.,0.,.445);float q=.4225-dot(P.xy-c.xy,P.xy-c.xy);if(q>0.)z=smx(z,c.z+sqrt(q),.012);o=vec4(r2<.96?z:P.z,0.,0.,3.);}`;
const FS_TBF=`in vec3 P;out vec4 o;void main(){o=vec4(P.z,0.,0.,3.);}`;
// how high the rim of the lower lid stands in front of each point behind it
const FS_TLIP=TWAT+`uniform int uK;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy);if(uK==0){vec4 b=Bs(c);o=vec4(b.w>1.5&&b.w<3.5?b.x:-9.);return;}o=vec4(max(texelFetch(tD,c,0).x,texelFetch(tD,max(c-ivec2(0,uK),ivec2(0)),0).x));}`;
// ---- motion of whole drops: averages over about a millimetre
const FS_TPRE=TWAT+`layout(location=0) out vec4 o;layout(location=1) out vec4 o2;void main(){ivec2 c=ivec2(gl_FragCoord.xy)*4;vec4 a=vec4(0),b=vec4(0);float d=uDm.z/float(sz_().x);
  for(int y=0;y<4;y++)for(int x=0;x<4;x++){ivec2 i=c+ivec2(x,y);vec4 s=H(i),g=Bs(i);float m=step(1e-7,s.x);vec2 p=wp(i);
    float e=0.,ed=0.;if(m>0.){for(int k=0;k<4;k++){ivec2 n=i+ivec2(k==0?1:k==1?-1:0,k==2?1:k==3?-1:0);vec4 q=H(n);if(q.x<=1e-7&&n.y>3){float gr=skin_(Bs(n).w)?grip(wp(n))*mix(1.,.20,sat(q.z*2.)):.05;e+=gr;if(k==3)ed+=gr;}}}
    a+=vec4(m,s.x,e*.785,s.z*m);b+=vec4(s.x*s.x,0.,s.x*texture(tU,(vec2(i)+.5)/vec2(sz_())).xy);}
  a/=16.;b/=16.;a.z/=d; // edge length per area
  o=a;o2=b;}`;
const FS_TBLUR=`uniform highp sampler2D tA,tA2;uniform ivec4 uK;layout(location=0) out vec4 o;layout(location=1) out vec4 o2;void main(){ivec2 c=ivec2(gl_FragCoord.xy),s=textureSize(tA,0)-1;vec4 a=vec4(0),b=vec4(0);float w=0.;for(int i=-uK.z;i<=uK.z;i++){float g=exp(-float(i*i)/float(uK.w));ivec2 n=clamp(c+uK.xy*i,ivec2(0),s);a+=g*texelFetch(tA,n,0);b+=g*texelFetch(tA2,n,0);w+=g;}o=a/w;o2=b/w;}`;
const FS_TVEL=TWAT+`uniform highp sampler2D tA,tA2;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(tA,c,0),g=texelFetch(tA2,c,0);if(a.x<.004){o=vec4(0);return;}vec2 uv=(vec2(c)+.5)/vec2(textureSize(tA,0));
  vec4 u0=texture(tU,uv);u0.xy=g.zw/max(a.y,1e-6);float hm=.78*g.x/max(a.y,1e-7),la=a.z/a.x;vec2 p=uDm.xy+uv*uDm.zw,U=u0.xy; // thickness, speed and grip of the drop as a whole
  float d=uDm.z/float(sz_().x);ivec2 k=c*4+2;float bx=clamp((Bs(k+ivec2(24,0)).x-Bs(k-ivec2(24,0)).x)/(48.*d),-.8,.8),by=clamp((Bs(k+ivec2(0,24)).x-Bs(k-ivec2(0,24)).x)/(48.*d),-.8,.8);vec2 gt=vec2(bx*by,-1.-bx*bx)/(1.+bx*bx+by*by); // gravity along the skin
  // what the edge can hold against the weight, per unit of mass (Furmidge)
  float hold=.246*ST*.68*a.z/max(a.y,1e-6);vec2 f=GG*gt;
  f.x+=GG*(.44*(vn(p*vec2(3.1,6.3)+7.)-.5)+.34*(vn(p*vec2(5.,13.)+2.)-.5)-.13*sin((p.x+.12)*8.378)*smoothstep(-.72,-1.02,p.y)); // tracks draw together lower down
  // the skin is never even, so it wanders
  hold*=(.46+.62*vn(p*vec2(9.,3.6)+11.)+.46*vn(vec2(p.x*17.+5.,p.y*2.1))) /* streaks that run down, not bands across: bands made tears stop side by side and join into a string */*uHl*mix(.12,1.,smoothstep(-1.50,-1.37,p.y));{float lz=edgeL(p.x)-p.y;hold*=mix(.30,1.,max(smoothstep(.27,.40,lz),smoothstep(.09,.05,lz)));}hold*=1.-.72*foldAt(p); /* nothing lingers between the lashes: a tear slips through them and slows down on the cheek */
  float s=length(U),fm=length(f);vec2 dir=s>.02?U/s:f/max(fm,1e-3);float hk=s>.02?hold*.74:hold;
  float c_=620.*uSp*pow(.067/clamp(hm,.012,.13),1.05)*mix(1.,.45,sat(a.w/a.x*1.5));
  if(s<=.02&&fm<hk)U=vec2(0);else{vec2 n=(U+uDt*(f-dir*hk))/(1.+uDt*c_);if(dot(n,dir)<0.&&fm<hold)n=vec2(0);U=n;float mx=mix(2.3,7.,smoothstep(.30,.10,la*.03));U*=min(1.,mx/max(length(U),1e-3));}
  o=vec4(U,a.y/a.x,la);}`;
// how far each bit of water goes this step, in cells: x sideways, y down
const FS_TDSP=TWAT+REFZ+`uniform highp sampler2D tZ,tA;uniform vec4 uMv;out vec4 o; // uMv: jolt of a closing lid, seed, push toward the inner corner
// how far the pool's smooth surface stands above the rim in front of it
float over(ivec2 c){c=clamp(c,ivec2(0),sz_()-1);vec4 q=texelFetch(tZ,c,0);return q.z>.5?refz(wp(c))+q.x-texelFetch(tD,c,0).x:H(c).x>0.?Bs(c).x+H(c).x-texelFetch(tD,c,0).x:-.03;}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=H(c),b=Bs(c);o=vec4(0);if(s.x<=1e-7)return;vec2 uv=(vec2(c)+.5)/vec2(sz_());vec4 u=texture(tU,uv);float d=uDm.z/float(sz_().x);
  float z=b.x+s.x,slow=smoothstep(.0,.42,s.x/max(u.z,1e-4))*(b.w<1.5?1.-.985*smoothstep(.80,.86,vn(wp(c)*13.+7.))*smoothstep(.042,.020,s.x):1.),dn=-u.y*uDt/d*slow,sd=u.x*uDt/d*slow;
  if(b.w>1.5&&b.w<3.5){float hy=wp(c).y-edgeL(wp(c).x)-.012,nr=smoothstep(.17,.11,hy),ov=over(c);float open=smoothstep(.014,.030,ov)*nr*step(uWk.w,5.);float fr_=b.w>2.5?smoothstep(.13,.30,hy):0.;dn=max(max(dn,.55*uDt/d*sat(s.x/.01))*fr_,max(dn,ov>0.?sqrt(2.*GG*ov)*uDt/d*.42:0.)*open);{float f=0.,px=1./float(sz_().x),x=wp(c).x;for(int k=1;k<=4;k++){float j=float(k)*6.;f+=95.*(texture(tA,uv-vec2(j*px,0.)).y-texture(tA,uv+vec2(j*px,0.)).y)+1.1*(edgeL(x-j*d)-edgeL(x+j*d));}sd=sd*open+clamp(f*.25,-1.5,1.5)*uDt*180.*smoothstep(.0006,.005,s.x)*nr;} /* along the lid water runs from where there is more to where there is less, and a little downhill */} // behind the lid rim only what stands above the rim can leave
  if(b.w>3.5)dn=max(dn,6.*step(b.w,4.5)+3.); // pushed ahead by the closing lid
  dn=clamp(dn,0.,8.);sd=clamp(sd,-1.6,1.6);
  if(!skin_(b.w))for(int k=1;k<=9;k++){if(float(k)>dn+1.)break;if(H(c-ivec2(0,k)).x<=0.&&c.y-k>=4){dn=min(dn,float(k)-1.);break;}}
  int e=sd>0.?1:-1;if(!skin_(b.w)&&wp(c).y>edgeL(wp(c).x)+.055)for(int k=1;k<=2;k++)if(H(c+ivec2(e*k,0)).x<=0.){sd=float(e)*min(abs(sd),float(k)-1.);break;}
  if(skin_(b.w)){float h=s.x,f=min(14000.*h*h*smoothstep(.016,.007,h),.6)*uDt/d*(b.w<4.5?smoothstep(.14,.24,edgeL(wp(c).x)-wp(c).y):1.);for(int k=1;k<=6;k++){if(float(k)>f+1.)break;if(H(c-ivec2(0,k)).x<=0.){f=min(f,float(k)-1.);break;}}dn=min(dn+f,8.);} // a film drains under its own weight, the thicker the faster, and feeds the drop below
  if(skin_(b.w)&&s.x<d){for(int k=1;k<=8;k++){if(float(k)>dn+1.)break;if(H(c-ivec2(0,k)).x<=0.){dn=min(dn,float(k)-1.);break;}}int e2=sd>0.?1:-1;if(H(c+ivec2(e2,0)).x<=0.)sd=0.;} // only a full, steep front rolls onto dry skin; a thin edge waits, so a tear keeps its shape
  if(uMv.x>0.&&skin_(b.w)){vec2 p=wp(c);float l=edgeL(p.x)-p.y,a=uMv.x*exp(-l*l/.026)*smoothstep(.003,.024,s.x);sd=clamp(sd+a*4.6*(vn(p*vec2(27.,13.)+uMv.y)-.5),-1.9,1.9);dn=clamp(dn+a*(3.2*vn(p*vec2(33.,19.)+uMv.y+9.)-.5),0.,8.);} // beads close to the lid are jolted apart; further down they hardly notice
  else if(uMv.z>0.&&b.w<3.5)sd=clamp(sd+uMv.z*(wp(c).x<-.25?-1.:.45),-1.9,1.9); // the lids meet from the outside in, so the pool is wiped toward the inner corner
  o=vec4(sd,dn,0.,0.);}`;
// the lower lid moves, and what lies on it moves with it: every column of water is shifted by as much as the skin beneath it
const FS_TADV=TWAT+`uniform vec4 uL0;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec2 p=wp(c);float u=lidu(p.x),e1=edgeL(p.x),e0=cantY(p.x)-mix(fLo(u)*uL0.y*(1.+uEx.y*(1.-2.*u)),fLoB(u)*.386+.02*bay(u),uL0.z),D=e1-e0,k=2.7+e1,w=p.y<e1?(p.y+2.7)/k:smoothstep(.26,.03,p.y-e1),j=p.y<e1?1.-D/k:1.;
  float f=float(c.y)-D*w/uDm.w*float(sz_().y),i=floor(f);f-=i;vec4 a=H(ivec2(c.x,int(i))),b=H(ivec2(c.x,int(i)+1));o=mix(a,b,f);o.x=max(o.x,0.)*j;}`;
const FS_TMOV=TWAT+`uniform highp sampler2D tM;uniform int uK;uniform vec4 uSrc[8],uDab[8];uniform vec4 uEv;uniform highp sampler2D tS0,tS1;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy),s=sz_();vec4 h=H(c);float a=0.,v=0.;
  if(uK==0){for(int k=0;k<=9;k++){ivec2 n=c+ivec2(0,k);if(n.y>=s.y)break;float w=max(1.-abs(float(k)-texelFetch(tM,n,0).y),0.);if(w>0.){vec4 q=H(n);a+=q.x*w;v+=q.y*q.x*w;}}}
  else{for(int k=-2;k<=2;k++){ivec2 n=c+ivec2(k,0);if(n.x<0||n.x>=s.x)continue;float w=max(1.-abs(float(-k)-texelFetch(tM,c+ivec2(k,0),0).x),0.);if(w>0.){vec4 q=H(n);a+=q.x*w;v+=q.y*q.x*w;}}}
  v=a>0.?v/a:0.;h.x=a;h.y=v;
  if(uK==1){vec2 p=wp(c);float id=Bs(c).w;
    ivec2 vq=c*textureSize(tS0,0)/s;vec4 V0=texelFetch(tS0,vq,0),V1=texelFetch(tS1,vq,0);bool sk=skin_(id);float dv=sk?V0.x-V1.x:V0.z-V1.z,dm=sk?V1.y:V1.w;if(dm>0.&&h.x>0.)h.x=max(h.x+clamp(dv/dm,-.004,.004)*mob(h.x),h.x*.5); // what the settling lost or gained is given back
    for(int i=0;i<8;i++){vec4 q=uSrc[i];if(q.z<=0.)continue;float e=(p.x-q.x)/q.y;if(abs(e)>3.)continue;float yj=edgeL(p.x)+.074;if(id<1.5||id>3.5||p.x<XM+.10||p.x>XL-.05)continue;float t=(p.y-yj)/.014;h.x+=(q.y>.2?smoothstep(-1.30,-1.02,p.x):1.)*q.z*exp(-.5*(e*e+t*t))/(6.2832*q.y*.014);}
    for(int i=0;i<8;i++){vec4 q=uDab[i];if(q.w==0.)continue;float e=length(p-q.xy)/q.z;if(e>2.6)continue;float a=q.w*exp(-e*e)/(3.1416*q.z*q.z);h.x=max(h.x+a,a<0.?h.x*.5:0.);} // drops that land, and what the lashes take up
    {float e=length((p-vec2(PL+.004,edgeL(PL)-.02))/vec2(.05,.05));h.x-=min(h.x,uEv.x*exp(-e*e)/(3.1416*.0025));} // the tear duct
    if(!skin_(id)){float wk=0.;for(int i=0;i<3;i++){float e=(p.x-uWk[i])/.17;wk=max(wk,exp(-e*e));}h.x*=1.-uEv.w*(uWk.x>-8.?.55+2.2*wk:1.);} // blinking pumps the lake away through both ducts
    if(skin_(id)){float lz=edgeL(p.x)-p.y;lz=smoothstep(.055,.075,lz)*smoothstep(.21,.15,lz)*smoothstep(.024,.010,h.x);h.x=max(h.x-uEv.y*(1.+9.*smoothstep(.014,.004,h.x)+34.*lz),0.);} /* what is left between the roots is drawn away by the lashes, so no thin line stays behind */if(h.x>0.&&skin_(id))h.z=1.;float w=0.;for(int k=0;k<4;k++)w+=step(H(c+ivec2(k==0?1:k==1?-1:0,k==2?1:k==3?-1:0)).z,.02);
    if(h.x<=0.&&uEv.z>0.)h.z=max(h.z-uEv.z*(.35+1.3*vn(p*24.)+1.1*w),0.); // the film dries from its edges, unevenly
    if(p.y<uDm.y+.085)h.x*=1.-.04*smoothstep(.085,.05,p.y-uDm.y);if(p.x>XL-.055)h.x*=.91;if(c.y<3)h.x=0.;}
  o=h;}`;
// ---- settling
const LAP=`float lap(ivec2 c,float z,float d){float s=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){if(x==0&&y==0)continue;ivec2 n=c+ivec2(x,y);vec4 B4=Bs(n);float b=B4.x,q=H(n).x,zn=b+max(q,0.);if(B4.w>3.5&&q<=0.)zn=z;zn=clamp(zn,z-d*6.,z+d*(q>0.?6.:1.3));s+=(x==0||y==0?4.:1.)*(zn-z);}return s/6.;}
`;
const FS_TLAM=TWAT+LAP+`uniform sampler2D tOn;uniform float uAll;uniform int uK;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy)*uK;if(uAll<.5&&texelFetch(tOn,c*64/sz_().x,0).r<.5){o=vec4(0);return;}float d=uDm.z/float(sz_().x),m=0.,f=0.;for(int y=0;y<uK;y++)for(int x=0;x<uK;x++){ivec2 i=c+ivec2(x,y);float h=H(i).x;if(h<=0.)continue;float M=mob(max(h,.7*max(max(H(i+ivec2(1,0)).x,H(i-ivec2(1,0)).x),max(H(i+ivec2(0,1)).x,H(i-ivec2(0,1)).x))));M*=valve(wp(i),Bs(i).w,h);m+=M;f+=M*clamp(lap(i,Bs(i).x+h,d)-d*d*wp(i).y/LC2,max(-h*2.5,-d*3.),d*3.);}o=vec4(m,f,0.,0.)/float(uK*uK);}`;
const FS_TLB=`uniform highp sampler2D tA;uniform int uK;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy),s=textureSize(tA,0)-1;vec4 q=texelFetch(tA,c,0);float a=0.,w=0.;for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){float g=exp(-float(x*x+y*y)/5.5);a+=g*(uK==0?texelFetch(tA,clamp(c+ivec2(x,y),ivec2(0),s),0).x:texelFetch(tA,clamp(c+ivec2(x,y),ivec2(0),s),0).y);w+=g;}a/=w;o=uK==0?vec4(q.x,a>1e-4?q.y/a:0.,0.,0.):vec4(-a);}`;
const FS_TREL=TWAT+LAP+`uniform int uK;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=H(c),b=Bs(c);vec2 p=wp(c);float d=uDm.z/float(sz_().x),z=b.x+max(s.x,0.),id=b.w;
  float up=-9.,nw=0.,hi=0.,h4=0.;for(int k=0;k<8;k++){ivec2 q=ivec2(k<3?-1:k<5?0:1,k==0||k==3||k==5?-1:k==1||k==6?0:1);float l=q.x!=0&&q.y!=0?1.4142:1.;vec4 n=H(c+q);if(n.x>0.){nw+=1.;up=max(up,(Bs(c+q).x+n.x-b.x)/(d*l)*(q.y<1&&skin_(id)?.60:1.));hi=max(hi,n.x/l);if(l<1.1)h4=max(h4,n.x);}}
  if(s.x<=0.){s.y=0.;s.x=0.;s.w=0.;if(uK==0&&nw>1.&&up>slopeA(p,id,s.z)*(nw>3.?.8:nw<2.5?1.25:1.))s.x=.03*d;o=s;return;}
  float f=valve(p,id,s.x)*mob(max(s.x,.7*h4))*(clamp(lap(c,z,d)-d*d*p.y/LC2,max(-s.x*2.5,-d*3.),d*3.)+texture(tL,(vec2(c)+.5)/vec2(sz_())).x);
  s.y=clamp(s.y*.80+.21*f,max(-d*1.8,-s.x*.8),d*1.8);s.x+=s.y;
  if(nw<7.5&&skin_(id)){if(hi/d<slopeR(p,id)*1.15&&s.x<1.7*d&&(vn(p*13.+7.)<.83||s.x<.005*d)){s.x=0.;s.y=0.;s.z=1.;}else s.x=max(s.x,.004*d);} // held at the edge until it lies too flat
  if(!skin_(id)&&s.x<(nw<7.5?(id>2.5&&id<3.5?.00045:.0004):.0004)){s.x=0.;s.y=0.;}s.x=min(s.x,.30);s.w=s.x>0.?mob(s.x):0.;o=s;}`;
// what stands in the eye and what stands on the skin are counted apart, or the settling would quietly move one into the other
const FS_TSUM=TWAT+`out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy);float h=max(H(c).x,0.),m=h>0.?mob(h):0.;o=skin_(Bs(c).w)?vec4(h,m,0.,0.):vec4(0.,0.,h,m);}`;
const FS_TONE=`in vec2 v;uniform highp sampler2D tA;out vec4 o;void main(){o=vec4(textureLod(tA,v,log2(float(textureSize(tA,0).x)/16.)).xy,textureLod(tA,vec2(.5),20.).zw);}`; // on the skin the books are kept for every 3 mm by itself, so one tear cannot feed another
// ---- light that passes through the water: every little facet of the surface throws its patch of light onto the skin; where patches pile up it is bright, where they are spread it is dark
const VS_TCAU=TILE+`uniform highp sampler2D tH,tB;uniform vec4 uDm,uLd;uniform ivec4 uG;out float A;flat out float W;
float hh(ivec2 c){return texelFetch(tH,clamp(c,ivec2(0),textureSize(tH,0)-1),0).x;}
void main(){if(!awake(gl_InstanceID)){gl_Position=vec4(9.,9.,9.,1.);A=0.;W=0.;return;}int q=gl_VertexID/6,v=gl_VertexID%6;ivec2 s=textureSize(tH,0),g=ivec2(q%uG.x,q/uG.x)+ivec2(gl_InstanceID&63,gl_InstanceID>>6)*uG.x;int st=uG.z;ivec2 c=g*st;float d=uDm.z/float(s.x),any=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)any+=hh(c+ivec2(st/2)+ivec2(x,y)*st);
  if(any<=0.){gl_Position=vec4(9.,9.,9.,1.);A=0.;W=0.;return;}
  vec2 k=vec2(v==1||v==2||v==4,v==2||v==4||v==5);vec2 o[3];vec2 P0=vec2(0);
  int t=v/3*3;vec2 pp[3];for(int i=0;i<3;i++){int u=t+i;vec2 kk=vec2(u==1||u==2||u==4,u==2||u==4||u==5);ivec2 n=c+ivec2(kk)*st;float h=hh(n),h0=hh(n+ivec2(1,1)),h1=hh(n+ivec2(-1,1)),h2=hh(n+ivec2(1,-1)),h3=hh(n-ivec2(1,1));vec2 sl=(vec2(hh(n+ivec2(2,0))-hh(n-ivec2(2,0)),hh(n+ivec2(0,2))-hh(n-ivec2(0,2)))+vec2(h0-h1+h2-h3,h0+h1-h2-h3))/(8.*d);
    vec3 N=normalize(vec3(-sl,1.)),L=normalize(uLd.xyz),T=h>0.?refract(-L,N,1./1.337):-L;T.z=min(T.z,-.25);pp[i]=(vec2(n)+.5)*d+T.xy/-T.z*h*.92;}
  vec2 a=pp[1]-pp[0],b=pp[2]-pp[0];float ar=abs(a.x*b.y-a.y*b.x),ar0=float(st*st)*d*d;W=clamp(ar0/max(ar,ar0*.03),0.,30.);A=1.;
  gl_Position=vec4((pp[v-t])/uDm.zw*2.-1.,0.,1.);}`;
const FS_TCAU=`in float A;flat in float W;out vec4 o;void main(){o=vec4(W,0.,0.,1.);}`;
/* the surface itself, as one smooth sheet. Behind the lid it is measured from the globe, so neither the step from lid to eye nor the grid can show in it */
const FS_TSUR=TWAT+REFZ+`uniform int uK;uniform highp sampler2D tA,tA2;layout(location=0) out vec4 o;layout(location=1) out vec4 o2;void main(){ivec2 c=ivec2(gl_FragCoord.xy),s=sz_()-1;float d=uDm.z/float(s.x+1),s1=.0088/d,s2=1.55;int R=int(ceil(s1*2.4));vec4 a=vec4(0),b=vec4(0);
  for(int i=-R;i<=R;i++){float x=float(i),g=exp(-.5*x*x/(s1*s1)),g2=exp(-.5*x*x/(s2*s2));
    if(uK==0){ivec2 n=clamp(c+ivec2(i,0),ivec2(0),s);vec4 h=H(n),B=Bs(n);float eye=B.w>2.5&&B.w<3.5?1.:0.,w=max(eye,B.w>1.5&&h.x>0.?smoothstep(.0,.010,h.x):0.);a+=g*vec4((B.x+h.x-refz(wp(n)))*w,w,eye,B.w>1.5&&B.w<4.5?1.:0.);b+=vec4(g2*max(h.x,0.),g2,g,g*max(h.x,0.));}
    else{ivec2 n=clamp(c+ivec2(0,i),ivec2(0),s);vec4 q=texelFetch(tA,n,0),r=texelFetch(tA2,n,0);a+=g*q;b+=vec4(g2*r.x,g2*r.y,g*r.z,g*r.w);}}
  if(uK==0){o=a;o2=b;}else o=vec4(a.y>1e-5?a.x/a.y:0.,a.w/b.z,smoothstep(.02,.30,a.z/b.z),mix(b.x/b.y,b.w/b.z,smoothstep(.25,.8,a.w/b.z)));}`; // on the rim the average is taken wider, or every cell of the grid would glint by itself
// how the sheet leans, worked out once on the grid
const FS_TGRD=TWAT+REFZ+`uniform highp sampler2D tZ;out vec4 o;vec4 z(ivec2 c){return texelFetch(tZ,clamp(c,ivec2(0),sz_()-1),0);}void main(){ivec2 c=ivec2(gl_FragCoord.xy);float d=uDm.z/float(sz_().x),k=z(c).z;ivec2 e[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));float s[4],h[4];for(int i=0;i<4;i++){ivec2 n=c+e[i];vec4 q=z(n);h[i]=q.w;s[i]=mix(Bs(n).x+q.w,refz(wp(n))+q.x,k);}
  o=vec4(clamp(vec2(s[0]-s[1],s[2]-s[3])/(2.*d),-2.2,2.2),vec2(h[0]-h[1],h[2]-h[3])/(2.*d));}`;
/* the water as the camera sees it: find where the ray meets the surface, bend it, follow it to the skin behind, take the finished picture from there */
const WATER=REFZ+`uniform sampler2D tOn;uniform highp sampler2D tH,tB,tZ,tG;uniform sampler2D tS,tCa,tMir,tD0;uniform vec4 uDm,uEn,uMu;
vec4 cub(float t){float a=1.-t;return vec4(a*a*a,3.*t*t*t-6.*t*t+4.,3.*a*a*a-6.*a*a+4.,t*t*t)/6.;}
// smooth surface through the grid: four taps give a value without corners, so nothing of the grid shows when you come close
vec4 bi(highp sampler2D t,vec2 u){vec2 s=vec2(textureSize(t,0)),p=u*s-.5,f=fract(p);p-=f;vec4 x=cub(f.x),y=cub(f.y);vec2 g0=vec2(x.x+x.y,y.x+y.y),g1=vec2(x.z+x.w,y.z+y.w),h0=(p-.5+vec2(x.y,y.y)/g0)/s,h1=(p+1.5+vec2(x.w,y.w)/g1)/s;
  return (textureLod(t,h0,0.)*g0.x+textureLod(t,vec2(h1.x,h0.y),0.)*g1.x)*g0.y+(textureLod(t,vec2(h0.x,h1.y),0.)*g0.x+textureLod(t,h1,0.)*g1.x)*g1.y;}
vec2 dom(vec2 p){return (p-uDm.xy)/uDm.zw;}
vec2 scr(vec3 p){vec4 q=uVP*vec4(p,1.);return q.xy/q.w*.5+.5;}
// light gathered shows warm and bright; where it is taken away the skin only goes a shade darker, never brown
vec3 cau(float c){if(c>1.)c=1.+(c-1.)/(1.+.42*(c-1.));return c<1.?mix(vec3(1.),vec3(max(c,.30)),vec3(.36,.40,.42)):mix(vec3(1.),vec3(c),vec3(.34,.44,.47)*uEn.x);}
float frD(float c,float n){float g=sqrt(max(n*n-1.+c*c,0.)),a=(g-c)/(g+c),b=(c*(g+c)-1.)/(c*(g-c)+1.);return .5*a*a*(1.+b*b);}
`;
const FS_WATER=WATER+`in vec2 v;out vec4 o;
void main(){vec4 s=texture(tS,v);vec2 q=v*2.-1.;vec3 rd=normalize(uCamF.xyz+uCamR.xyz*uCamR.w*q.x+uCamU.xyz*uCamU.w*q.y),ro=uCam.xyz;float zb=s.a+uCamF.w;o=s;
  vec3 p=ro+rd*((zb-ro.z)/rd.z);vec2 u=dom(p.xy);if(min(u.x,u.y)<.002||max(u.x,u.y)>.998)return;if(textureLod(tOn,u,0.).b<.5)return;
  float ca=textureLod(tCa,u+wob(p.xy)/uDm.zw*step(textureLod(tZ,u,0.).z,.5),0.).r;float near=textureLod(tH,u,0.).x;
  float d=uDm.z/float(textureSize(tH,0).x);
  // light gathered or taken away by water close by falls on dry skin too
  float cs=textureLod(tCa,u+(wob(p.xy)+vec2(-.011,.013))/uDm.zw,0.).g*step(.3,textureLod(tD0,v,0.).a)*smoothstep(.02,.0,near);
  vec3 base=s.rgb*cau(ca)*mix(vec3(1.),vec3(.56,.47,.46),sat(cs*1.25));
  vec4 Z=bi(tZ,u);vec2 wj=wob(p.xy)/uDm.zw*(1.-smoothstep(.0,.5,Z.z))*smoothstep(.25,.0,max(Z.y-.3,0.));u+=wj;Z=bi(tZ,u);near=max(near,Z.w);if(near<=1e-6&&Z.z<.01){o=vec4(base,s.a);return;}
  if(textureLod(tD0,v,0.).a<.30&&zb>max(textureLod(tB,u,0.).x+near,refz(p.xy)+Z.x*Z.z)+.014){o=s;return;} // a lash in front of the water
  // walk along the ray to the surface itself
  float hz=0.;for(int i=0,m=uZm.y>1.6?2:1;i<m;i++){float rz=refz(p.xy),dz0=rz-zb;dz0=dz0<0.?dz0*smoothstep(.003,.012,-dz0):dz0*smoothstep(-.80,-.92,p.x);hz=mix(Z.w,dz0+Z.x,Z.z);p=ro+rd*((mix(zb+max(hz,0.),max(rz+Z.x,zb),Z.z)-ro.z)/rd.z);u=dom(p.xy)+wj;Z=bi(tZ,u);}
  float px=uZm.x,wt=smoothstep(.25,.8,Z.y);
  // skin has relief of its own: the water lies in its furrows and stops at its ridges, which is what makes the outline crisp and uneven
  float re=.0011*(vn(p.xy*83.)-.5)+.0008*(vn(p.xy*190.+5.)-.5)+.00040*(vn(p.xy*520.)-.5)*smoothstep(60.,12.,px*12000.)+.00018*(vn(p.xy*1500.)-.5)*smoothstep(18.,4.,px*12000.);
  float he=hz-mix(.0010+re*1.1,.0003,wt),kc=1.;if(wt<1.&&he>0.){float c_=.0085*(1.-wt)*smoothstep(.10,.60,textureLod(tCa,u,0.).g),q=sqrt(he*he+2.*he*c_);kc=mix(clamp((he+c_)/max(q,1e-5),1.,2.7),1.,wt);he=q;} // the grid blurs the last hair's breadth of every edge; a drop really stands up from its contact line at a steep angle
  float ed=max(px*1.1,.00004),e=d*.55;
  vec4 G=bi(tG,u);vec2 gs=G.xy,gx=G.zw;
  float gl2=length(gx),cov=mix(smoothstep(0.,ed*max(gl2,.25),he),smoothstep(.0012,.0068,he),wt);if(cov<=0.){o=vec4(base,s.a);return;}
  // a true contact angle: the last hair's breadth rounds down to the skin
  float rim=exp(-he/.0032)*(1.-wt);vec2 g=gs+gx*(.35*rim+kc-1.);{float th=exp(-max(he,0.)/.0055)*(1.-wt),rp=(1.-wt)*smoothstep(.003,.016,he)*uEn.z*.040;g+=th*(.024*vec2(vn(p.xy*71.)-.5,vn(p.xy*71.+20.)-.5)+.010*vec2(vn(p.xy*163.+3.)-.5,vn(p.xy*163.+50.)-.5)); // a thin sheet still follows the skin beneath it; a running one is never flat
    g+=rp*(vec2(.46,.40)*vec2(vn(vec2(p.x*17.,p.y*4.6+uCam.w*4.))-.5,vn(vec2(p.x*13.+7.,p.y*6.+uCam.w*5.))-.5)+.10*vec2(vn(vec2(p.x*37.,p.y*10.+uCam.w*9.))-.5,vn(vec2(p.x*31.+7.,p.y*13.+uCam.w*10.))-.5));}
  if(uEn.w>0.&&wt>.5&&he>.003){vec2 w=p.xy*vec2(11.,12.)+vec2(uCam.w*.05,0.),ic=floor(w),r2=h22(ic+7.);if(h21(ic+3.)>1.-.11*uEn.w){vec2 b=w-ic-.3-.4*r2;float r=.05+.13*r2.x*r2.y+.03*r2.x,l=length(b)/r;if(l<1.6)g+=b/max(length(b),1e-4)*(.75*exp(-pow((l-1.)/.20,2.))-.15*exp(-l*l*2.));}} // a few bubbles ride in the pool
  {float ne=uMu.y*wt*smoothstep(.13,-.03,p.y-edgeL(p.x));g+=ne*vec2(.46*(vn(vec2(p.x*9.,p.y*6.+uCam.w*.25))-.5)+.26*(vn(vec2(p.x*21.+4.,p.y*9.-uCam.w*.2))-.5),.26*(vn(vec2(p.x*13.+9.,p.y*8.+uCam.w*.2))-.5));} // held up by every lash root along the rim, the brim is never level
  g+=.022*uEn.y*vec2(vn(p.xy*31.+uCam.w*2.1)-.5,vn(p.xy*31.+40.-uCam.w*1.7)-.5);
  vec3 N=normalize(vec3(-g,1.)),V=-rd;float nv=max(dot(N,V),.001),F=frD(nv,1.337);
  // refraction: down through the water to the skin and back to the finished picture there
  vec3 T=refract(rd,N,1./1.337);T.z=min(T.z,-.12);float dz=max(he,0.);vec3 a=p+T/-T.z*dz;{float hb=mix(bi(tZ,dom(a.xy)+wj).w,dz,wt);a=p+T/-T.z*mix(dz,(dz+max(hb,0.))*.5,.5);}
  vec2 uv=clamp(scr(a),vec2(.001),vec2(.999));{float zl=p.z+.014-uCamF.w;bool sk=max(a.y,p.y)<edgeL(p.x)+.015,la=p.y<edgeL(p.x)+.015&&textureLod(tD0,v,0.).a<.40;if(la)uv=mix(v,uv,.10);for(int i=1;i<=7&&!la&&(textureLod(tS,uv,0.).a>zl||sk&&textureLod(tD0,uv,0.).a<.92);i++)uv.x+=(i%2==0?-1.:1.)*float(i)*.0042/(2.*uZm.x*uRes.x);} // what stands in front is not seen through it; a lash that rises out of the water stays where it is
vec3 bg=vec3(textureLod(tS,mix(uv,v,-.012),0.).r,textureLod(tS,uv,0.).g,textureLod(tS,mix(uv,v,.012),0.).b); // water splits colours a little
  float c2=textureLod(tCa,dom(a.xy)+wj,0.).r;bg*=cau(c2);
  float lum=dot(bg,vec3(.3,.6,.1));bg=max(mix(vec3(lum),bg,1.02),0.)*.965; // wet skin: a little darker and deeper
  // what it mirrors: the window with its bars, the lids and lashes around it, the lamp
  vec3 R=reflect(rd,N);vec3 A0=mat3(uEye)*vec3(0,0,1.10),mq=p+R*.42-A0,md=normalize(mq);vec4 mr=vec4(0);{vec2 m2=vec2(-md.x,md.y)/max(1.+md.z,.4)/1.8;if(max(abs(m2.x),abs(m2.y))<1.)mr=textureLod(tMir,.5+.5*m2,1.2);}
  mr*=smoothstep(-.62,-.38,p.y);float cv=length(fwidth(N));vec3 rf=env(R,clamp(log2(cv*700.+1.)+3.2*exp(-max(he,0.)/.0055)*(1.-wt),.2,6.))*(uKey.w/2.6);rf*=smoothstep(-.55,-.10,R.z*.5+R.y*.5+.35);rf=rf*(1.-mr.a)+mr.rgb;rf*=mix(.82*smoothstep(.0008,.0060,he),.86,wt);
  if(wt>.3){float up=smoothstep(.05,.60,R.y),bk=.55*vn(vec2(p.x*7.,p.y*3.+4.))+.45*vn(vec2(p.x*29.+3.,p.y*9.)),ln=smoothstep(.36,.62,bk);rf*=mix(vec3(1.),mix(.10,.80,ln)*mix(vec3(1.),vec3(1.,.93,.88),.5),up*wt*smoothstep(.10,.0,p.y-edgeL(p.x)-.045));rf=mix(rf,min(rf,vec3(1.6)),wt*up);} // along the brim most of the window is hidden behind the upper lid and its lashes: it shows as short, broken glints
  vec3 lv=uCur.xyz-p;float tl=dot(lv,R);if(tl>0.){vec3 w=R*tl-lv;vec2 l=w.xy/vec2(.15,.115);float tp=l.x*(1.+.35*l.y),dd=max(abs(tp),abs(l.y)),sd=smoothstep(1.02,.90,dd);rf+=vec3(1.,.66,.36)*sd*(1.3+5.5*exp(-dot(l-vec2(0.,-.55),l-vec2(0.,-.55))*2.2))*uCur.w*1.05*(1.-mr.a);}
  if(uMu.x>0.&&wt>.4){float el=edgeL(p.x),mk=0.;for(int i=0;i<3;i++){float f=float(i),x0=-.62+.34*f,xx=(p.x-x0)/(.17+.05*f);if(abs(xx)>1.)continue;float yc=el+.030+.016*f+.018*sin(p.x*11.+f*2.+uCam.w*.11)+.009*sin(p.x*29.+f*5.),wd=.0032*(.5+1.1*vn(vec2(p.x*34.+f*9.,f)))*(1.-xx*xx);mk+=smoothstep(wd*1.9,0.,abs(p.y-yc))*(.45+.55*vn(vec2(p.x*61.,p.y*90.)));}
    {vec2 w=p.xy*vec2(17.,23.)+vec2(uCam.w*.03,0.),ic=floor(w),r2=h22(ic+31.);if(h21(ic+12.)>.86)mk+=.8*smoothstep(1.,.2,length((w-ic-.3-.4*r2)*vec2(1.,1.6))/(.05+.09*r2.x))*smoothstep(.16,.05,p.y-el);}
    bg=mix(bg,(dot(bg,vec3(.3,.6,.1))*.55+.10)*vec3(1.,.95,.84),sat(mk)*.42*uMu.x);} // fine threads and flecks of mucus, milky and half clear
  vec3 col=bg*(1.-F)*mix(1.,.62,rim*.9*smoothstep(.004,.020,Z.w))+rf*F;
  o=vec4(mix(base,min(col,vec3(400.)),cov),mix(s.a,p.z-uCamF.w,cov*step(.004,he)));}`;

// untouched skin counts as 1; the window is wide, so its light is soft: the patches are blurred with distance through the water
const FS_TCAB=`uniform highp sampler2D tH;uniform sampler2D tA;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy),s=textureSize(tH,0);float a=0.,w=0.,hm=0.,hs=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){float h=texelFetch(tH,clamp(c+ivec2(x,y)*3,ivec2(0),s-1),0).x;hm=max(hm,h);hs+=h*exp(-float(x*x+y*y)*.42);}
  if(hm<=0.){o=vec4(1.,0.,1.,1.);return;}float d=3.88/float(s.x),r=clamp(1.7+hm*.26/d,2.1,4.0);int R=r>2.8?6:4;for(int y=-R;y<=R;y++)for(int x=-R;x<=R;x++){if(x*x+y*y>R*R)continue;ivec2 n=clamp(c+ivec2(x,y),ivec2(0),s-1);float g=exp(-float(x*x+y*y)/(r*r));vec4 q=texelFetch(tA,n,0);a+=g*(q.a>0.?q.r:texelFetch(tH,n,0).x>0.?.25:1.);w+=g;}o=vec4(clamp(a/w,0.,6.),smoothstep(.0,.030,hs/7.),1.,1.);}`;

// closes hairline gaps where two pieces of the face meet, and keeps the groove behind the lid no deeper than the lid is thick
const FS_TFIX=`uniform highp sampler2D tA;out vec4 o;vec4 b(ivec2 c){return texelFetch(tA,clamp(c,ivec2(0),textureSize(tA,0)-1),0);}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 q=b(c),l=q;float n=0.,s=0.,mx=-9.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec4 a=b(c+ivec2(x,y));if(a.w<.5)continue;s+=a.x;n+=1.;if(a.x>mx){mx=a.x;l=a;}}
  vec4 L=b(c-ivec2(2,0)),R=b(c+ivec2(2,0)),U=b(c+ivec2(0,2)),D=b(c-ivec2(0,2));if(q.w<.5){q=l;q.x=n>0.?s/n:.3;}else if(q.x<min(L.x,R.x)-.02&&q.x<min(U.x,D.x)-.02)q=vec4((L.x+R.x+U.x+D.x)*.25,q.yzw);o=q;}`;

// a small overview for the processor: mean depth, depth in the groove, film, depth on skin
const FS_TSEE=TWAT+`uniform ivec4 uG;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy)*uG.x;vec4 a=vec4(0);for(int y=0;y<uG.x;y+=2)for(int x=0;x<uG.x;x+=2){ivec2 i=c+ivec2(x,y);vec4 s=H(i);float id=Bs(i).w,h=max(s.x,0.);a+=vec4(h,id>1.5&&id<3.5?h:0.,s.z,skin_(id)?h:0.);}o=a*4./float(uG.x*uG.x);}`;
/* a hanging or falling drop: a clear solid. The ray is bent going in, bent again coming out, and carries on to the finished picture behind, which is why it shows the world upside down */
const VS_BEAD=`layout(location=0) in vec4 a;layout(location=1) in vec4 b;out vec2 q;flat out vec4 A,B_;void main(){q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.3;A=a;B_=b;vec3 p=a.xyz+uCamR.xyz*q.x*a.w*max(1.,b.x)+uCamU.xyz*(q.y*a.w*(b.x<.01?1.:b.x));gl_Position=uVP*vec4(p,1.);gl_Position.z=0.;}`; // b: length over width, neck, blur, seed
const FS_BEAD=WATER+`in vec2 q;flat in vec4 A,B_;out vec4 o;
float bd(vec3 p){float y=p.y/B_.x,w=1.-(.10+.34*B_.y)*smoothstep(-.35,1.05,y)*(1.+.4*y);vec3 k=vec3(p.x/w,y,p.z/w);return (length(k)-1.)*.82+.018*uEn.y*sin(p.y*5.+B_.w*40.+uCam.w*9.)*sin(p.x*4.+B_.w*9.);}
vec3 bn(vec3 p){vec2 e=vec2(.01,0.);float d=bd(p);return normalize(vec3(bd(p+e.xyy)-d,bd(p+e.yxy)-d,bd(p+e.yyx)-d)+1e-6);}
void main(){if(B_.x<.01){vec4 s=texelFetch(tS,ivec2(gl_FragCoord.xy),0);if(s.a+uCamF.w>A.z+.05)discard;float d=dot(q,q),a=.30*exp(-d*2.1)*B_.z,c=.22*exp(-dot(q-vec2(.12,-.10),q-vec2(.12,-.10))*22.)*B_.z;o=vec4(s.rgb*c,a*(1.-c));return;} // its shadow on the cheek, with the light it gathers in the middle
  vec2 px=gl_FragCoord.xy/uRes.xy,s_=px*2.-1.;vec3 rd=normalize(uCamF.xyz+uCamR.xyz*uCamR.w*s_.x+uCamU.xyz*uCamU.w*s_.y),ro=(uCam.xyz-A.xyz)/A.w;float t=dot(-ro,rd)-1.8,d=1.,mn=9.;vec3 p=ro+rd*t;for(int i=0;i<26;i++){d=bd(p);mn=min(mn,d);if(d<.003)break;p+=rd*max(d*.75,.006);if(dot(p,p)>12.)break;}
  float aa=uZm.x*1.3/A.w,cov=smoothstep(aa,0.,mn);if(cov<=0.)discard;vec3 N=bn(p),V=-rd;float nv=max(dot(N,V),.001),F=frD(nv,1.337);
  vec3 T=refract(rd,N,1./1.337),e=p;float l=0.;for(int i=0;i<20;i++){l+=.11;e=p+T*l;if(bd(e)>0.)break;}{float a=l-.11,b=l;for(int i=0;i<7;i++){float m=(a+b)*.5;if(bd(p+T*m)>0.)b=m;else a=m;}e=p+T*b;}vec3 M=-bn(e),T2=refract(T,M,1.337);bool tir=dot(T2,T2)<.1;if(tir)T2=reflect(T,M);
  vec3 w=A.xyz+e*A.w;float zb=faceZ(w.xy)-.02,k=T2.z<-.05?clamp((zb-w.z)/T2.z,0.,2.6):2.6;vec3 hit=w+T2*k;vec2 uv=clamp(scr(hit),vec2(.002),vec2(.998));vec3 bg=textureLod(tS,uv,0.).rgb;if(T2.z>-.05)bg=max(env(T2,2.)*(uKey.w/2.6)*.8,textureLod(tS,clamp(scr(w),vec2(.002),vec2(.998)),5.).rgb*.66); /* seen sideways through a drop there is more skin, not the dark of the room */
  vec3 R=reflect(rd,N),rf=mix(textureLod(tS,uv,5.).rgb*.55,env(R,.6)*(uKey.w/2.6),smoothstep(-.25,.30,R.z));vec3 lv=uCur.xyz-w,lr=normalize(lv);rf+=vec3(1.,.66,.36)*uCur.w*smoothstep(.985,.995,dot(R,lr))*3.;
  vec3 c=bg*(1.-F)*mix(.94,.55,smoothstep(.50,.08,nv))+rf*F;vec4 b0=texelFetch(tS,ivec2(gl_FragCoord.xy),0);if(b0.a+uCamF.w>A.z+A.w*1.2)discard;
  o=vec4(c*cov*B_.z,cov*B_.z);}`;

// where the tip of every lash is right now, one pixel each
const VS_TIP=VS_PASS+SHAFT+`layout(location=1) in vec4 a;layout(location=2) in vec4 b;layout(location=3) in vec4 c;layout(location=4) in vec4 wt;uniform float uN;flat out vec4 K;void main(){vec3 D,Q,R,X,Ns;K=vec4(shaft(a,b,c,wt,.06+.182*float(gl_InstanceID),D,Q,R,X,Ns),1.);gl_Position=vec4((float(gl_VertexID)+.5)/uN*2.-1.,(float(gl_InstanceID)+.5)/3.-1.,0.,1.);gl_PointSize=1.;}`;
const FS_TIP=`flat in vec4 K;out vec4 o;void main(){o=K;}`;

/* when wet lids part, water clings to both: a thin sheet with a thicker rim, drawn in at the waist until it snaps; a thread of mucus holds out longer */
const VS_LIDF=`layout(location=0) in vec4 a;layout(location=1) in vec4 b;out vec2 w;flat out vec4 A,B_;void main(){A=a;B_=b;float l=edgeL(a.x),u=edgeU(a.x),x=a.x+(float(gl_VertexID&1)*2.-1.)*(a.y*1.7+.05),y=mix(l-.03,u+.03,float(gl_VertexID>>1));w=vec2(x,y);float z=mix(faceZ(vec2(a.x,l)),faceZ(vec2(a.x,u)),float(gl_VertexID>>1));gl_Position=uVP*vec4(x,y,z,1.);gl_Position.z=0.;}`; // a: middle, half width, how far stretched (1 snaps), seed. b: time since it snapped, kind
const FS_LIDF=WATER+`in vec2 w;flat in vec4 A,B_;out vec4 o;void main(){float l=edgeL(w.x),u=edgeU(w.x),t=(w.y-l)/max(u-l,1e-4);if(t<0.||t>1.)discard;float m=2.*t-1.,s=sat(A.z),br=B_.x,k=1.-pow(s,1.4);
  float hw=A.y*(k*.8+(1.-k*.8)*pow(abs(m),1.7))+.0012;if(br>0.){float g=sat(br);if(abs(m)<g)discard;hw*=(1.-g)*sqrt(sat((abs(m)-g)*4.));}
  float x=w.x-A.x-(.05*sin(A.w*40.)*(1.-m*m)+.012*sin(t*9.+A.w*20.+uCam.w*30.)*(1.-m*m)*s),d=abs(x)-hw,aa=uZm.x*1.2,cov=smoothstep(aa,-aa,d);if(cov<=0.)discard;
  float rb=min(.016,hw),e=sat(1.+d/rb);vec3 N=normalize(vec3(sign(x)*e*e*1.1+.10*(vn(w*31.+A.w*9.)-.5),m*.12+.10*(vn(w*27.+A.w*5.)-.5),1.)),V=-normalize(uCamF.xyz+uCamR.xyz*uCamR.w*(gl_FragCoord.x/uRes.x*2.-1.)+uCamU.xyz*uCamU.w*(gl_FragCoord.y/uRes.y*2.-1.));
  float F=min(frD(max(dot(N,V),.02),1.337)*1.8,1.);vec2 uv=gl_FragCoord.xy/uRes.xy-N.xy*e*.020/(2.*uZm.x*uRes.xy);vec3 bg=textureLod(tS,clamp(uv,vec2(.002),vec2(.998)),0.).rgb,R=reflect(-V,N),c=bg*(1.-F)*(1.-.30*e*(1.-e)*4.*step(B_.y,.5))+env(R,1.)*(uKey.w/2.6)*F;
  if(B_.y>.5)c=mix(c,(dot(bg,vec3(.3,.6,.1))*.6+.14)*vec3(1.,.95,.86),.45);o=vec4(c*cov,cov);}`;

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
  float hem=.62+.10*vn(vec2(w.y*5.,1.))+.06*sin(w.y*9.),cu=smoothstep(hem-.10,hem+.22,abs(w.x+.012)/hs.x+.05*(w.y/hs.y)+.34*smoothstep(.0,.16,w.x)),fd=.5+.5*sin(w.x*230.+7.*vn(vec2(w.x*20.,w.y*3.)));
  s=mix(s,s*vec3(.46,.44,.41)*(.72+.38*fd)+vec3(.5,.47,.43)*(.62+.30*fd),cu*.93);
  float in_=smoothstep(.016+.022*step(0.,w.x),-.014-.030*step(0.,w.x),max(d.x,d.y));s*=1.-.42*smoothstep(.06,.205,w.x);c=mix(c,s,in_);
  // casing and sill lit by bounce
  float cs=max(d.x,d.y);c=mix(c,vec3(.85,.83,.80)*(.16+.74*step(w.x,0.)),smoothstep(.030,.024,cs)*smoothstep(.006,.012,cs));c+=vec3(1.9,1.85,1.78)*smoothstep(.013,.004,abs(w.y+hs.y+.030))*smoothstep(hs.x+.05,hs.x+.03,abs(w.x));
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
  ULTRA?{hq:1,iris:4096,skin:6144,mir:2048,vein:4096,env:4096,shadow:4096,fund:4096,fb:4096,win:6144,wing:6144,gx:760,gm:260,px:20.5e6,max:2}:{},self.EYE_Q||{});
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
  for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,'#version 300 es\n#define HQ '+(Q.hq|0)+'\n#define TA '+(Q.taa|0)+'\n'+(fast&&t===gl.FRAGMENT_SHADER?commonFast():COMMON)+s);gl.compileShader(h);gl.attachShader(p,h);}
  gl.linkProgram(p);const o={p,u:null,tl:vs===VS_TQ};progs.push(o);return o;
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
    else if(e.t===gl.INT_VEC4)gl.uniform4iv(e.l,x);else if(e.t===gl.FLOAT_VEC2)gl.uniform2fv(e.l,x);else if(e.t===gl.FLOAT_VEC3)gl.uniform3fv(e.l,x);else if(e.t===gl.FLOAT_MAT4)gl.uniformMatrix4fv(e.l,false,x);else gl.uniform4fv(e.l,x);}
}
const cmpS=gl.createSampler();
gl.samplerParameteri(cmpS,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.samplerParameteri(cmpS,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.samplerParameteri(cmpS,f,gl.LINEAR);
for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.samplerParameteri(cmpS,f,gl.CLAMP_TO_EDGE);
function tex(w,h,fmt,mips,near,rep){
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);const L=mips?Math.floor(Math.log2(Math.max(w,h)))+1:1;gl.texStorage2D(gl.TEXTURE_2D,L,fmt,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,near?gl.NEAREST:mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,near?gl.NEAREST:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  if(rep){const R=rep===2?gl.MIRRORED_REPEAT:gl.REPEAT;gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,R);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,R);}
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
  const r=cols[0]||depth;return {f,w:r.w,h:r.h,c:cols,d:depth};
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
const F=new Float32Array(16*4+4*50),ubo=gl.createBuffer();gl.bindBuffer(gl.UNIFORM_BUFFER,ubo);gl.bufferData(gl.UNIFORM_BUFFER,F.byteLength,gl.DYNAMIC_DRAW);gl.bindBufferBase(gl.UNIFORM_BUFFER,0,ubo);
const SLOT={cam:64,camR:68,camU:72,camF:76,lid:80,gaze:84,key:88,keyC:92,cur:96,curC:100,pup:104,misc:108,res:112,zm:116,w:120,wa:152,wb:156,wc:160,wd:164,rt:168,rq:172,rb:176,rs:180,lf:184,cb:188,bv:192,ro:196,ex:200,fx:204,rub:208,ru2:212,la:216,lb:220,ed:224};
const put=(k,a,b,c,d)=>{const i=SLOT[k];F[i]=a;F[i+1]=b;F[i+2]=c;F[i+3]=d;};
const pushFrame=()=>{gl.bindBuffer(gl.UNIFORM_BUFFER,ubo);gl.bufferSubData(gl.UNIFORM_BUFFER,0,F);};

// ---------- meshes ----------
const u32=a=>new Uint32Array(a);
function grid(nx,ny,z){const p=[],ix=[];for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)p.push(i/nx,j/ny,z);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i;ix.push(a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1);}return {p,ix};}
function skinMesh(gx){const p=[],ix=[];let base=0;
  for(const [s,ny,rim] of [[0,floor(gx*.17),.42],[1,floor(gx*.14),0],[2,floor(gx*.24),.32]]){const g=grid(gx,ny,s);
    // the rim is small but strongly curved: it gets a good share of the rows
    if(rim){const k=Math.round(ny*rim)/ny;for(let i=1;i<g.p.length;i+=3){const t=g.p[i];g.p[i]=t<=k?t/k*.22:.22+(t-k)/(1-k)*.78;}}
    for(const v of g.p)p.push(v);for(const i of g.ix)ix.push(i+base);base+=g.p.length/3;}
  return vao([[0,3,new Float32Array(p)]],u32(ix));}
// triangles smaller than a few pixels cost several times their share, so the mesh only gets finer when you zoom in
const mSkinHi=skinMesh(Q.gx),mSkinMid=skinMesh(Q.gm),mSkinLo=skinMesh(120);
const sheet=(a,b)=>{const g=grid(a,b,0);return vao([[0,3,new Float32Array(g.p)]],u32(g.ix));},mFloorHi=sheet(460,200),mFloorMid=Q.hq?sheet(260,110):sheet(80,46),mGlobe=Q.hq?sheet(96,80):sheet(56,44);
function hairMesh(list,seg,wb){const g=[],ix=[];for(let i=0;i<=seg;i++){g.push(i/seg,-1,i/seg,1);if(i<seg){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}}
  const d=new Float32Array(list.flat()),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);
  const m=vao([[0,2,new Float32Array(g)],[1,4,b,1,12,0],[2,4,b,1,12,4],[3,4,b,1,12,8],...(wb?[[4,4,wb,1,4,0]]:[])],u32(ix));m.count=list.length;m.ib=b;return m;}
// the few lashes nearest to the view get far more geometry when you are close. Two buffers hold all lashes sorted by distance: the first eight are drawn fine, the rest as usual
const NEAR=8;function nearMesh(seg,sides,off,bufs){const g=[],ix=[];for(let i=0;i<=seg;i++)for(let j=0;j<=sides;j++){g.push(i/seg,2+j/sides);if(i<seg&&j<sides){const a=i*(sides+1)+j,b=a+sides+1;ix.push(a,a+1,b,a+1,b+1,b);}}
  const o=off*48;return vao([[0,2,new Float32Array(g)],[1,4,bufs[0],1,12,o/4],[2,4,bufs[0],1,12,o/4+4],[3,4,bufs[0],1,12,o/4+8],[4,4,bufs[1],1,4,off*4]],u32(ix));}
function tubeMesh(list,seg,sides,wb){const g=[],ix=[];for(let i=0;i<=seg;i++)for(let j=0;j<=sides;j++){g.push(i/seg,2+j/sides);if(i<seg&&j<sides){const a=i*(sides+1)+j,b=a+sides+1;ix.push(a,a+1,b,a+1,b+1,b);}}
  const d=new Float32Array(list.flat()),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);const m=vao([[0,2,new Float32Array(g)],[1,4,b,1,12,0],[2,4,b,1,12,4],[3,4,b,1,12,8],...(wb?[[4,4,wb,1,4,0]]:[])],u32(ix));m.count=list.length;return m;}
// the lid curves again, for placing things on the unwrapped skin
const LX=-1.47,RX=1.07,lidU=x=>clamp((x-LX)/(RX-LX),0,1),bell=(u,a,b)=>{const m=a/(a+b);return Math.pow(max(u,1e-5),a)*Math.pow(max(1-u,1e-5),b)/(Math.pow(m,a)*Math.pow(1-m,b));};
const cantY=x=>{const u=(x-LX)/(RX-LX);return -.125+.17*ss(-.25,1.25,u)-.10*ss(1,1.9,u)-.050*ss(-1.02,-1.45,x);},bayJ=u=>{const t=clamp(u*2.54/.085,0,1);return sqrt(max(1-(1-t)*(1-t),0))*ss(.62,.12,u);},fLoJ=u=>bell(u,1.90,1.70),fUpN=u=>mix(bell(u,1.22,.76),bell(u,.86,.76),ss(.10,.60,u))+.165*bayJ(u),fLoN=u=>mix(bell(u,1.42,.84),bell(u,1.10,.84),ss(.10,.60,u))+.150*bayJ(u),upB=x=>{const u=lidU(x);return cantY(x)-fLoJ(u)*.37+(fUpN(u)-bell(u,1.90,1.70))*.425;},loB=x=>cantY(x)-fLoN(lidU(x))*.505,crJ=x=>cantY(x)+.02+bell(clamp((x+1.62)/3.2,0,1),.52,.50)*.485;
const lidNear=(x,y)=>(y>cantY(x)-fLoJ(lidU(x))*.35?ss(.80,.34,y-cantY(x)+fLoJ(lidU(x))*.35):ss(.62,.12,cantY(x)-fLoJ(lidU(x))*.50-y))*ss(-1.92,-1.45,x)*ss(1.80,1.22,x);
const gapU=x=>{const u=lidU(x);return bell(u,1.90,1.70)*.425+fLoJ(u)*.37;}; // skin that hides in the fold is left out of the map
function lashes(seed){
  let R=rng(seed),was=true;const L=[],W=RX-LX,N=()=>(R()+R()+R()-1.5)/1.5;
  // lashes stand in untidy groups whose tips lean together; neighbouring groups cross, some spots stay bare, no two are alike
  const row=(side,n,u0,u1,o)=>{let u=u0;const step=(u1-u0)/n;
    while(u<u1){const big=R(),m=!was?(big<.14?1:big<.34?2:4+floor(R()*5)):big<.20?1:big<.48?2+floor(R()*2):3+floor(R()*5),cu=min(u+m*step*.5,u1),cx=LX+cu*W,ln=o.len(cu)*(was?.80+.36*R():.70+.46*R()),lean=o.lean(cx)+N()*o.wild*(R()<.2?2.1:1),tx=cx+Math.sin(lean)*ln*.62,curl=N()*.24,lift=N()*.16,tight=was?.45+.55*R():.72+.34*R();
      for(let i=0;i<m&&u<u1;i++){u+=step*(R()<.22?.10+.25*R():.35+1.55*R()*R()+.35*R());const x=LX+u*W+N()*.006,l=ln*(i&&R()<.18?.45+.25*R():.78+.30*R()),y0=o.lean(x)*.45+N()*.14,odd=R()<(was?.24:.30)?(R()<.5?-1:1)*(.22+.55*R()):0;
        // extra lean that carries this tip to where the group meets
        const want=Math.asin(clamp((tx-x)/(l*.62),-.92,.92)),y1=clamp(mix(lean*1.1-y0+N()*.3,(want-y0)*1.75,tight)+odd*1.1,-1.5,1.5);
        L.push([x,side,o.band*R()*(.35+.65*R()),l,o.a0+lift+N()*.16,o.a1+curl+N()*.13+odd*.4,y0,y1,o.rad*(.74+.46*Math.sqrt(R())),R()*6.28,R(),N()*.10]);}
      if(R()<o.bare)u+=step*(.8+2.6*R()*R()+.6*R());}};
  row(1,112,.195,.985,{len:u=>.70*(.26+.78*ss(.10,.55,u)-.12*ss(.88,1,u)),rad:.0038,a0:-.40,a1:1.34,lean:x=>(x+.30)*.62,wild:.27,band:.078,bare:.26});
  row(1,34,.205,.975,{len:u=>.44*(.34+.66*ss(.02,.55,u)),rad:.0029,a0:-.20,a1:1.20,lean:x=>(x+.30)*.55,wild:.46,band:.092,bare:.40});
  L.length=0; // (keeps the lower lashes as they were)
  // lower: they leave the edge outward and a little up, hook over and hang down, more and more sideways toward the outer corner
  row(-1,58,.215,.975,{len:u=>.34*(.40+.62*ss(.03,.55,u)),rad:.0033,a0:-.42,a1:1.40,lean:x=>(x+.42)*.86,wild:.34,band:.050,bare:.36});
  row(-1,22,.225,.95,{len:u=>.19*(.5+.5*ss(.05,.6,u)),rad:.0024,a0:-.20,a1:1.15,lean:x=>(x+.42)*.7,wild:.55,band:.070,bare:.5});
  R=rng(seed+9);was=false;
  // upper: two or three rows. Each leaves the edge forward and down, over the opening, then sweeps up, so from the front most of its length points at you
  row(1,112,.185,.99,{len:u=>.66*(.34+.70*ss(.06,.50,u)),rad:.0045,a0:-.90,a1:.90,lean:x=>(x+.22)*.72,wild:.46,band:.026,bare:.22});
  row(1,54,.195,.985,{len:u=>.52*(.36+.66*ss(.04,.50,u)),rad:.0038,a0:-.84,a1:1.0,lean:x=>(x+.22)*.68,wild:.55,band:.036,bare:.28});
  row(1,30,.205,.975,{len:u=>.36*(.40+.60*ss(.02,.55,u)),rad:.0030,a0:-.6,a1:1.0,lean:x=>(x+.22)*.6,wild:.6,band:.046,bare:.36});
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
function grow(R,out,x,y,a,w,k,o,depth=0,lead=0){
  const p=[],kids=[],me=o.occ&&{},cell=(x,y)=>floor(x*o.oq)*8192+floor(y*o.oq);let da=0,steps=o.steps*(.6+.8*R())*(o.short?.62**depth:1),f=R()*9;
  for(let i=0;i<steps;i++){if(o.occ){const c=cell(x,y);let hit=false;if(i>(depth?14:3)&&!(o.clear&&o.clear(x,y)))for(const [u,v] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const z=o.occ.get(cell(x+u/o.oq*.7,y+v/o.oq*.7));if(z&&z!==me)hit=true;}if(hit)break;if(!o.occ.has(c))o.occ.set(c,me);}
    p.push({x,y,w:max(w,o.minw),k:o.solid?1:k*min(1,w/o.minw)*min(1,(steps-i)/10)});
    da+=(R()-.5)*o.kink;da*=.80;const t=o.dir(x,y,a);a+=da+t+sin(i*.55+f)*o.wave;x+=cos(a)*o.ds;y+=sin(a)*o.ds;w*=o.taper;
    if(o.stop(x,y))break;
    if(depth<o.depth&&R()<o.branch){const q=[R,out,x,y,a+(R()<.5?-1:1)*(.45+.5*R()),w*(.55+.3*R()),k,o.kid||o,depth+1,w];if(o.later){if(i>5)kids.push(q);}else grow(...q);}}
  if(o.fadeIn&&!depth)for(let i=0;i<5&&i<p.length;i++)p[i].k*=i/5;
  if(o.occ&&p.length<(depth?7:o.minp||4))return;if(o.later)o.later.push(...kids);const n=min(o.solid?16:12,p.length>>1);for(let i=0;i<n;i++){const q=p[p.length-1-i],t=(i+.3)/n;if(o.solid){q.w=mix(.00031,q.w,Math.pow(t,.8));continue;}q.k*=min(1,t*1.6);q.w*=.35+.65*sqrt(t);} // ends thin away instead of stopping
  if(p.length>2){p.sp=o.sp||1;p.lead=lead;out.push(p);}
}
const wrapA_=0,wrapA=d=>d-2*PI*Math.round(d/(2*PI));
function scleraVessels(seed){
  // a handful of trunks enter from the corners, fork, thin out and sink; most of the white stays clear.
  // real calibres: visible vessels 20 to 90 um across, arcades and capillaries 7 to 12
  const R=rng(seed),fine=[],deep=[],cap=[],mic=[],inward=g=>(x,y,a)=>wrapA(atan2(-y,-x)-a)*g,sg=()=>R()<.5?1:-.8;
  const trunk=(out,side,spread,r0,w,k,len,o)=>{const t=(side>0?0:PI)+(R()-.5)*spread;grow(R,out,cos(t)*r0,sin(t)*r0,t+PI+(R()-.5)*.35,w,k,{ds:.0100,kink:.25,wave:.105,taper:.985,minw:.0005,branch:.055,depth:3,short:1,steps:len,dir:inward(.022),stop:(x,y)=>hypot(x,y)<.555,sp:sg(),...o});};
  for(const [s,n] of [[1,5],[-1,6]])for(let i=0;i<n;i++)trunk(fine,s,1.15,1.42+.2*R(),.0034*(.5+.8*R()),.62+.38*R(),66+44*R(),{});
  for(let i=0;i<7;i++)trunk(fine,R()<.5?1:-1,3.2,1.40,.0021,.6,64,{});
  for(let i=0;i<9;i++)trunk(deep,R()<.5?1:-1,2.6,1.5,.0095*(.5+R()),.62,70,{kink:.08,wave:.02,minw:.003,branch:.03,depth:2});
  for(let i=0;i<190;i++){const s=R()<.5?0:PI,t=s+(R()+R()-1)*1.0,r=.70+R()*.80;grow(R,cap,cos(t)*r,sin(t)*r,t+PI+(R()-.5)*2.2,.0011*(.6+R()),.45+.5*R()*ss(.7,1.2,r),{steps:32,ds:.0070,kink:.36,wave:.17,taper:.985,minw:.0005,branch:.07,depth:1,short:1,sp:sg(),dir:inward(.02),stop:(x,y)=>hypot(x,y)<.535});}
  // marginal arcades: hairpin loops that feed the edge of the cornea
  for(let i=0;i<330;i++){const t=i/330*2*PI+R()*.045,q_=.5+.5*sin(t*3.1+1.3)*sin(t*7.3+.4)+.35*sin(t*17.+2.),on=R()<.25+.6*q_,r0=.548+.045*R(),r1=.500+.030*R()*R(),w=.0022+.0035*R(),b=(R()-.5)*.03,p=[],m=11;for(let j=0;j<=2*m;j++){const u=j<=m?j/m:2-j/m,sd=(j-m)/m,r=r0+(r1-r0)*(1-(1-u)**1.6),a=t+b*u+(w*sd*(1-.0*u))/r+.0016*sin(j*1.7+i);p.push({x:cos(a)*r,y:sin(a)*r,w:.00030+.00014*R(),k:(.22+.40*ss(.1,.9,q_))*(j<3||j>19?.5:1)});}p.sp=1;if(on)cap.push(p);}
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
  // central artery and vein split at the disc into four arcades; arteries about 100 um, veins 130, both thinning down to the width of a capillary, where they open into the mesh
  const R=rng(seed),art=[],ven=[],oA=new Map(),oV=new Map(),oS=new Map(),later=[];const dx=-.262,dy=.030,mx=.100,my=-.012,Q2=110;
  // one artery and one vein rise through the cup, side by side; each splits up and down at once, and those halves split again toward nose and temple
  for(const [out,w0,px,py,off,sp] of [[ven,.0060,dx+.004,dy-.002,.10,-.8],[art,.0047,dx-.012,dy+.002,.0,1]])for(const s of [1,-1]){
    const W=w0*1.12,L=.050+.012*R(),lean=(out===art?-.006:.010)+.006*(R()-.5),st=[];for(let i=0;i<=12;i++){const t=i/12;st.push({x:px+(lean+.013)*t*t,y:py+s*(L*t-.0022),w:W*(1-.10*t),k:1});}
    const at=t=>st[Math.round(t*12)],go=(a0,q,t,main)=>{const a=(a0+off*.6)*s+(R()-.5)*.12;
      // temporal vessels arc around the macula; everything else fans outward
      const dir=(x,y,h)=>{const ux=x-mx,uy=y-my,r=hypot(ux,uy);if(x<dx+.05&&a0>2)return wrapA(atan2(y-dy,x-dx)-h)*.035;
        const side=y>dy?1:-1,tan=atan2(uy,ux)-side*PI/2,out=atan2(uy,ux),k=clamp((.36-r)/.25,-1,1);return wrapA(tan+side*k*.75-h)*(r<.18?.20:.055)+(r<.15?wrapA(out-h)*.05:0);};
      const o={solid:1,later,clear:(x,y)=>hypot(x-dx,y-dy)<.105,steps:150,ds:.0085,kink:.10,wave:.034,taper:.986,minw:.00055,branch:.085,depth:3,short:1,sp,dir,stop:(x,y)=>hypot(x,y)>1||hypot(x-mx,y-my)<.052||x>.34&&abs(y-my)<.05};
      const q0=at(t),n=out.length;grow(R,out,q0.x,q0.y,main?a*.6+s*PI/2*.4:a,w0*q,.95,{...o,occ:out===art?oA:oV,oq:42,kid:{...o,occ:oS,oq:Q2}},0,main?0:q0.w);
      if(main&&out.length>n){const p=out[out.length-1],z=[...st.slice(0,-1),...p];z.sp=p.sp;z.lead=.0031;out[out.length-1]=z;}};
    go(1.12,1,1,true);go(2.20,.78,.72);go(.52,.34,.45);go(2.92,.40,.30);}
  const mark=l=>{for(const p of l)for(const q of p){const c=floor(q.x*Q2)*8192+floor(q.y*Q2);if(!oS.has(c))oS.set(c,p);}};mark(art);mark(ven);
  while(later.length)grow(...later.shift()); // side branches fill what the main arcades leave free
  // small branches run in from the arcades toward the fovea and stop at the capillary-free zone, half a millimetre across
  {const pick=(l,t)=>{let b=null,bd=9;for(const p of l)for(let i=4;i<p.length-6;i+=2){const q=p[i],d=hypot(q.x-mx,q.y-my);if(d<.13||d>.42||q.w<.0008)continue;const s=abs(wrapA(atan2(q.y-my,q.x-mx)-t))*.34+abs(d-.24)*.35;if(s<bd){bd=s;b=q;}}return b;};
  for(let i=0;i<30;i++){const t=i/30*2*PI+R()*.14;if(abs(wrapA(t-PI))<.30)continue;const l=i%2?art:ven,q=pick(l,t);if(!q)continue;const d=hypot(q.x-mx,q.y-my);
    grow(R,l,q.x,q.y,atan2(my-q.y,mx-q.x)+(R()-.5)*.8,min(q.w*.7,.00135),.9,{lead_:q.w,solid:1,minp:10,later,steps:92,ds:.0042,kink:.15,wave:.05,taper:.984,minw:.00045,branch:.075,depth:2,short:1,sp:i%2?1:-.8,occ:oS,oq:Q2,dir:(x,y,h)=>wrapA(atan2(my-y,mx-x)-h)*.035,stop:(x,y)=>hypot(x-mx,y-my)<.0265});}}
  while(later.length)grow(...later.shift());
  // where they begin: a branch that started out of nowhere is tied to the mesh at both ends
  const ends=[],wx=p=>p.reduce((m,q)=>max(m,q.w),0);for(const [l,p_] of [[art,1],[ven,0]])for(const p of l){const z=p[p.length-1];if(hypot(z.x,z.y)<.985){const y=p[max(0,p.length-4)],l=hypot(z.x-y.x,z.y-y.y)||1;ends.push({x:z.x+(z.x-y.x)/l*.0045,y:z.y+(z.y-y.y)/l*.0045,p:p_,path:p});}}
  const M=capNet([...art,...ven].filter(p=>wx(p)>.0016),ends);
  for(const e of ends)if(e.node!==undefined&&hypot(e.nx-e.x,e.ny-e.y)<.014)e.path.push({x:e.nx,y:e.ny,w:.00031,k:1});
  // a large vessel hands over to the small ones where it has thinned to about 18 um: both are drawn for a short stretch, one fading into the other
  const T0=.00078,cut=l=>{const big=[],sm=[];for(const p of l){if(wx(p)<=.00098){sm.push(p);continue;}let i=p.length-1;while(i>0&&p[i].w<T0)i--;if(i>=p.length-3){big.push(p);continue;}const b=p.slice(0,min(i+4,p.length)).map(q=>({...q}));b.sp=p.sp;b.lead=p.lead;for(let j=0;j<3;j++)b[b.length-1-j].k=j/3;big.push(b);const s=p.slice(max(i-2,0));s.sp=p.sp;sm.push(s);}return [big,sm];},[ab,as]=cut(art),[vb,vs]=cut(ven);
  return {M,sets:[[as,[0,0,1,0],2],[vs,[0,0,1,0],4],[vb,[0,1,0,0],1],[ab,[1,0,0,0],0]]};
}
// ---------- the same vessels again for one window: only what falls inside, redrawn as smooth curves around the window's own centre ----------
const RB={a:new Float32Array(8*6*24000),n:0,b:null,v:null};
function ribWin(list,r,tx,draw,X=1.10,PER=.02){ // r: centre and half size in vessel units; tx: one texel
  if(!RB.b){RB.b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,RB.b);gl.bufferData(gl.ARRAY_BUFFER,RB.a.byteLength,gl.DYNAMIC_DRAW);RB.v=vao([[0,4,RB.b,0,8,0],[1,4,RB.b,0,8,4]]);}
  const A=RB.a;let cur=null;const flush=()=>{if(RB.n){gl.bindBuffer(gl.ARRAY_BUFFER,RB.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,A.subarray(0,RB.n));gl.bindVertexArray(RB.v.v);draw(cur,RB.n/8);RB.n=0;}};
  const q=new Float64Array(9),q2=new Float64Array(9),put=(z,s)=>{const o=RB.n;A[o]=(z[0]+z[2]*z[4]*s)/r.hx;A[o+1]=(z[1]+z[3]*z[4]*s)/r.hy;A[o+2]=s;A[o+3]=z[5];A[o+4]=z[6];A[o+5]=z[7];A[o+6]=z[8];A[o+7]=0;RB.n+=8;};
  for(const p of list){if(p.g===5&&r.hx>.30)continue;const b=p.b,mg=.02;if(b[0]>r.x+r.hx+mg||b[2]<r.x-r.hx-mg||b[1]>r.y+r.hy+mg||b[3]<r.y-r.hy-mg)continue;if(p!==cur&&(!cur||p.g!==cur.g)){flush();}cur=p;
    const {x,y,w,k,e,n}=p;let e0=null;
    for(let i=0;i<n-1;i++){const W=max(w[i],w[i+1])*1.4;if(min(x[i],x[i+1])-W>r.x+r.hx+.004||max(x[i],x[i+1])+W<r.x-r.hx-.004||min(y[i],y[i+1])-W>r.y+r.hy+.004||max(y[i],y[i+1])+W<r.y-r.hy-.004)continue;
      if(e0===null)e0=PER?Math.round(e[i]/PER)*PER:0;const a=max(i-1,0),d=min(i+2,n-1),len=hypot(x[i+1]-x[i],y[i+1]-y[i]),m=clamp(Math.ceil(len/(r.hx*.045)),2,40);
      const at=(t,z)=>{const t2=t*t,t3=t2*t,h=(u)=>.5*(2*u[i]+(u[i+1]-u[a])*t+(2*u[a]-5*u[i]+4*u[i+1]-u[d])*t2+(3*u[i]-u[a]-3*u[i+1]+u[d])*t3),g=u=>.5*((u[i+1]-u[a])+2*(2*u[a]-5*u[i]+4*u[i+1]-u[d])*t+3*(3*u[i]-u[a]-3*u[i+1]+u[d])*t2),gx=g(x),gy=g(y),l=hypot(gx,gy)||1,ww=w[i]+(w[i+1]-w[i])*t,wm=max(ww,tx*.55);z[0]=h(x)-r.x;z[1]=h(y)-r.y;z[2]=-gy/l;z[3]=gx/l;z[4]=wm;z[5]=(k[i]+(k[i+1]-k[i])*t)*ww/wm;z[6]=e[i]+len*t-e0;z[7]=ww;z[8]=p.at?p.at[i]+(p.at[i+1]-p.at[i])*t:0;};
      at(0,q);const cap=(z,s)=>{if(RB.n+48>A.length)flush();const o=RB.n,ux=z[3]*z[4]*s*X,uy=-z[2]*z[4]*s*X,f=[z[0]+ux,z[1]+uy,z[2],z[3],z[4],z[5],z[6],z[7],z[8]];put(z,-X);put(z,X);put(f,-X);put(z,X);put(f,X);put(f,-X);for(const c of [2,4,5])A[o+c*8+7]=X;};if(X>1.2&&i===0)cap(q,-1);for(let j=1;j<=m;j++){at(j/m,q2);if(RB.n+48>A.length)flush();const o=RB.n;put(q,-X);put(q,X);put(q2,-X);put(q,X);put(q2,X);put(q2,-X);if(p.g>=3&&p.g!==4||!p.src)for(let c=0;c<6;c++)A[o+c*8+6]=p.sp;q.set(q2);}if(X>1.2&&i===n-2)cap(q,1);}}
  flush();}

// ---------- one vessel network, and the cells that travel through it ----------
// Paths (arteries, veins, their branches) are smooth curves in a texture; capillaries are a mesh in which every tube meets others at both ends.
// Pressure is solved over that mesh once, so each cell has somewhere to come from and somewhere to go: it follows the flow, picks a branch at every fork, waits behind the one in front.
const hsh=(a,b,c)=>{let h=Math.imul(a|0,374761393)+Math.imul(b|0,668265263)+Math.imul(c|0,2147483647-9871)|0;h=Math.imul(h^h>>>13,1274126177);h=Math.imul(h^h>>>15,-2048144789);return ((h^h>>>13)>>>0)/4294967296;};
const spline=(u,i,t)=>{const n=u.length-1,a=u[max(i-1,0)],b=u[i],c=u[min(i+1,n)],d=u[min(i+2,n)];return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);};
// even steps along the curve, so a cell's place is simply how far it has come
function even(p,ds){const X=p.map(q=>q.x),Y=p.map(q=>q.y),o=[];let l=0,next=0,px=X[0],py=Y[0];const S_=8,tot=[];
  for(let i=0;i<p.length-1;i++)for(let j=0;j<S_;j++){const t=(j+1)/S_,x=spline(X,i,t),y=spline(Y,i,t),d=hypot(x-px,y-py);tot.push([l,l+d,i,j]);l+=d;px=x;py=y;}
  const n=max(2,Math.round(l/ds)),st=l/n;let k=0;for(let m=0;m<=n;m++){next=min(m*st,l);while(k<tot.length-1&&tot[k][1]<next)k++;const [a,b,i,j]=tot[k],t=(j+(b>a?(next-a)/(b-a):0))/S_;o.push({x:spline(X,i,t),y:spline(Y,i,t),w:mix(p[i].w,p[i+1].w,t),k:mix(p[i].k,p[i+1].k,t)});}
  o.ds=st;o.len=l;return o;}
const PT={W:2048};
// where a branch leaves its parent: how deep each of its first points still lies inside the parent (at: 1 on the parent's axis, 0 at its wall), so that the branch only counts
// from the wall outward, and a mouth that widens like the bell of a trumpet instead of a pipe stuck into a pipe
function joints(L){const side=g=>g===0||g===2?0:g===1||g===4?1:-1;for(const p of L){if(side(p.g)<0||p.n<6)continue;const X=p.x[0],Y=p.y[0];let q=null,bw=0;
    for(const r of L){if(r===p||side(r.g)!==side(p.g)||(r.g>1)!==(p.g>1)||r.wx<p.wx*.8)continue;const b=r.b,m=r.wx*1.3;if(X<b[0]-m||X>b[2]+m||Y<b[1]-m||Y>b[3]+m)continue;for(let i=0;i<r.n;i++){const w=r.w[i]+r.ds*.6;if(abs(r.x[i]-X)<w&&abs(r.y[i]-Y)<w&&r.w[i]>bw&&i>0){bw=r.w[i];q=r;}}}
    if(!q)continue;const at=new Float32Array(p.n);let out=-1,ux=1,uy=0;for(let i=0;i<min(p.n,60);i++){let bd=9,w=bw,jj=0;for(let j=0;j<q.n-1;j++){const ax=q.x[j],ay=q.y[j],bx=q.x[j+1]-ax,by=q.y[j+1]-ay;if(abs(ax-p.x[i])>bw*2+q.ds*2||abs(ay-p.y[i])>bw*2+q.ds*2)continue;const t=clamp(((p.x[i]-ax)*bx+(p.y[i]-ay)*by)/(bx*bx+by*by),0,1),e=hypot(ax+bx*t-p.x[i],ay+by*t-p.y[i]);if(e<bd){bd=e;w=q.w[j];jj=j;}}if(!i){ux=q.x[jj+1]-q.x[jj];uy=q.y[jj+1]-q.y[jj];const l=hypot(ux,uy)||1;ux/=l;uy/=l;}
      at[i]=max(0,1-(bd/w)**2);if(at[i]<=.02){out=i;break;}}
    if(out<0)continue;const s0=out*p.ds;{const dx=p.x[out]-p.x[0],dy=p.y[out]-p.y[0],k=dx*ux+dy*uy,fx=k*ux-dx,fy=k*uy-dy;if(-fx*dy+fy*dx<0)for(let i=0;i<=out;i++)at[i]=-at[i];}p.at=at; /* the sign tells which flank of the branch faces the far wall of its parent */p.lead=s0*12000;const w0=p.w[out],fl=.55*clamp(bw*1.5/s0,0,1)**2;for(let i=0;i<p.n;i++){const s=abs(i*p.ds-s0);if(i>out&&s>w0*7)break;p.w[i]=min(p.w[i]*(1+fl*Math.exp(-s/(w0*1.25))),bw*.95);}p.wx=max(p.wx,...p.w.slice(0,out+4));}}
// sets: [paths, mask, group]; returns the list ribWin draws from and the texture the cells ride on
function pathTex(sets,ds){const L=[];let off=0;const d=[];for(const [paths,m,g] of sets)for(const p of paths){if(p.length<3)continue;const e=even(p,ds),n=e.length,x=new Float64Array(n),y=new Float64Array(n),w=new Float32Array(n),k=new Float32Array(n),E=new Float64Array(n);let a=1e9,c=1e9,b=-1e9,f=-1e9,wx=0;
    for(let i=0;i<n;i++){const q=e[i];x[i]=q.x;y[i]=q.y;w[i]=q.w;k[i]=q.k;E[i]=i*e.ds;wx=max(wx,q.w);a=min(a,q.x);c=min(c,q.y);b=max(b,q.x);f=max(f,q.y);d.push(q.x,q.y,q.w,q.k);}
    L.push({n,x,y,w,k,e:E,m,g,mic:false,sp:p.sp||1,b:[a,c,b,f],off,ds:e.ds,wx,lead:(p.lead||0)*12000,id:L.length,src:p});off+=n;}
  joints(L);for(const p of L)if(p.at)for(let i=0;i<p.n;i++)d[(p.off+i)*4+2]=p.w[i];
  const h=Math.ceil(off/PT.W),t=tex(PT.W,h,gl.RGBA32F,0,1),a=new Float32Array(PT.W*h*4);a.set(d);gl.bindTexture(gl.TEXTURE_2D,t.t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,PT.W,h,gl.RGBA,gl.FLOAT,a);return {L,t};}

// ---------- capillary mesh of the retina: a loose honeycomb about 80 um across ----------
const NET={A:.0068,C:150,J:172};
function capNet(big,ends){ // big: paths to keep clear of, ends: [x,y,pressure] where arterioles and venules open into it
  const {A,C,J}=NET,W=2*C+1,H=2*J+1,N=W*H,mx=.100,my=-.012,P_=new Float32Array(N*4),on=new Uint8Array(N*2),ed=new Float32Array(N*3*4),deg=new Uint8Array(N*2),G=.0035,near=new Set(),key=(x,y)=>floor(x/G)*4096+floor(y/G);
  for(const p of big)for(const q of p){const r=q.w+.0016;if(q.w<.0016)continue;for(let y=-r;y<=r;y+=G*.8)for(let x=-r;x<=r;x+=G*.8)if(x*x+y*y<r*r)near.add(key(q.x+x,q.y+y));}
  const faz=a=>.0215*(1+.08*sin(a*3+1)+.06*sin(a*7)+.05*sin(a*11+2));
  for(let j=-J;j<=J;j++)for(let c=-C;c<=C;c++){const o=(j+J)*W+c+C,par=j&1?.5:0;for(const q of [0,1]){const x=mx+(c+par+(q?.5:0)+(hsh(c,j,q*7+1)-.5)*.64)*A,y=my+(j*.866+(q?.289:0)+(hsh(c,j,q*7+2)-.5)*.64)*A;P_[o*4+q*2]=x;P_[o*4+q*2+1]=y;
      on[o*2+q]=hypot(x,y)<1.0&&hypot(x-mx,y-my)>faz(atan2(y-my,x-mx))&&hypot(x+.262,y-.030)>.085&&!near.has(key(x,y))?1:0;}}
  const nb=(o,k)=>{const j=floor(o/W)-J;return k===0?o:k===1?o-1:j&1?o-W:o-W-1;}; // cell whose second node this edge runs to
  for(let o=W+1;o<N;o++)for(let k=0;k<3;k++){const b=nb(o,k);if(b<0||!on[o*2]||!on[b*2+1]||hsh(o,k,5)<.10)continue;const dx=P_[b*4+2]-P_[o*4],dy=P_[b*4+3]-P_[o*4+1];if(hypot(dx,dy)>A*1.5)continue;ed[(o*3+k)*4]=.00027+.00013*hsh(o,k,8);ed[(o*3+k)*4+1]=(hsh(o,k,3)-.5)*.50;ed[(o*3+k)*4+2]=(hsh(o,k,4)-.5)*.30;deg[o*2]++;deg[b*2+1]++;}
  // openings: the nearest living node takes over from the end of each small branch
  const p=new Float32Array(N*2).fill(.5),fix=new Uint8Array(N*2),nodeAt=(x,y)=>{const j0=Math.round((y-my)/A/.866),c0=Math.round((x-mx)/A);let b=-1,bd=9;for(let j=max(-J+1,j0-3);j<=min(J,j0+3);j++)for(let c=max(-C+1,c0-3);c<=min(C,c0+3);c++){const o=(j+J)*W+c+C;for(const q of [0,1])if(on[o*2+q]&&deg[o*2+q]>1&&!fix[o*2+q]){const d=hypot(P_[o*4+q*2]-x,P_[o*4+q*2+1]-y);if(d<bd){bd=d;b=o*2+q;}}}return b;};
  for(const e of ends){const b=nodeAt(e.x,e.y);if(b<0)continue;fix[b]=1;p[b]=e.p;e.node=b;e.nx=P_[(b>>1)*4+(b&1)*2];e.ny=P_[(b>>1)*4+(b&1)*2+1];}
  // no dead ends: tubes that lead nowhere are taken out until none are left
  const edges=n=>{const o=n>>1,r=[];if(n&1){for(let k=0;k<3;k++){const a=k===0?o:k===1?o+1:(((floor(o/W)+1)-J)&1?o+W:o+W+1);if(a<N&&ed[(a*3+k)*4]>0)r.push(a*3+k);}}else for(let k=0;k<3;k++)if(ed[(o*3+k)*4]>0)r.push(o*3+k);return r;};
  const other=(e,n)=>{const o=floor(e/3),b=nb(o,e%3)*2+1;return n===o*2?b:o*2;};
  const q=[];for(let n=0;n<N*2;n++)if(deg[n]===1&&!fix[n])q.push(n);while(q.length){const n=q.pop();if(deg[n]!==1||fix[n])continue;const e=edges(n)[0];if(e===undefined)continue;const m=other(e,n);ed[e*4]=0;deg[n]--;deg[m]--;if(deg[m]===1&&!fix[m])q.push(m);}
  // pressure: every node settles to the mean of its neighbours, held high at arterioles and low at venules
  const E0=new Int32Array(N*2*3).fill(-1);for(let n=0;n<N*2;n++)if(deg[n]&&!fix[n]){const l=edges(n);for(let i=0;i<l.length;i++)E0[n*3+i]=other(l[i],n);}
  for(let it=0;it<90;it++)for(let n=it&1?1:0,z=0;z<2;z++,n^=1)for(let i=n;i<N*2;i+=2){const a=E0[i*3];if(a<0)continue;const b=E0[i*3+1],c=E0[i*3+2];let s=p[a],k=1;if(b>=0){s+=p[b];k++;}if(c>=0){s+=p[c];k++;}p[i]+=(s/k-p[i])*1.62;}
  let sum=0,cnt=0;for(let e=0;e<N*3;e++)if(ed[e*4]>0){const o=floor(e/3),d=p[o*2]-p[nb(o,e%3)*2+1];ed[e*4+3]=d;sum+=abs(d);cnt++;}
  const mean=sum/max(cnt,1);for(let e=0;e<N*3;e++)if(ed[e*4]>0){const d=ed[e*4+3];ed[e*4+3]=(d<0?-1:1)*clamp(sqrt(abs(d)/mean),.45,1.7);}
  const tn=tex(W,H,gl.RGBA32F,0,1),te=tex(W*3,H,gl.RGBA32F,0,1);for(const [t,w,a] of [[tn,W,P_],[te,W*3,ed]]){gl.bindTexture(gl.TEXTURE_2D,t.t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,H,gl.RGBA,gl.FLOAT,a);}
  // how venous each node is, for the colour of the blood
  return {P:P_,ed,p,W,H,N,nb,edges,other,tn,te,cnt,fix};}
// the part of the mesh inside a box: first column, first row, columns, rows
function capRange(b,m){const {A,C,J}=NET,c0=clamp(floor((b.x-b.hx-.100)/A-m),-C+1,C),c1=clamp(Math.ceil((b.x+b.hx-.100)/A+m),-C+1,C),j0=clamp(floor((b.y-b.hy+.012)/A/.866-m),-J+1,J),j1=clamp(Math.ceil((b.y+b.hy+.012)/A/.866+m),-J+1,J);return [c0+C,j0+J,c1-c0+1,j1-j0+1];}

// ---------- traffic in the capillaries ----------
const TR={act:new Map(),r:'',out:new Float32Array(8*26000),n:0,b:null,v:null};
const um_=1/12000;
function edgePt(M,e,s,o){ // point and direction s um down an edge, measured with the flow
  const k=(e/3)|0,b=M.nb(k,e%3),x0=M.P[k*4],y0=M.P[k*4+1],dx=M.P[b*4+2]-x0,dy=M.P[b*4+3]-y0,B=M.ed[e*4+1],D=M.ed[e*4+2],f=M.ed[e*4+3]>0,L=hypot(dx,dy)*12000,t0=s/L,t=f?t0:1-t0,h=B*sin(PI*t)+D*sin(2*PI*t),g=PI*B*cos(PI*t)+2*PI*D*cos(2*PI*t);
  o[0]=x0+dx*t-dy*h;o[1]=y0+dy*t+dx*h;const tx=dx-dy*g,ty=dy+dx*g,l=hypot(tx,ty)*(f?1:-1);o[2]=tx/l;o[3]=ty/l;return L;}
const eL=(M,e)=>{const k=(e/3)|0,b=M.nb(k,e%3);return hypot(M.P[b*4+2]-M.P[k*4],M.P[b*4+3]-M.P[k*4+1])*12000;};
function traffic(M,box,dt){const r=capRange(box,2.5),key=r.join(),W=M.W;
  if(key!==TR.r){TR.r=key;const keep=new Map();for(let j=r[1];j<r[1]+r[3];j++)for(let c=r[0];c<r[0]+r[2];c++)for(let k=0;k<3;k++){const e=(j*W+c)*3+k;if(!(M.ed[e*4]>0))continue;let a=TR.act.get(e);
      if(!a){const L=eL(M,e);a={L,c:[],gap:10+16*random()};let s=random()*16;while(s<L){a.c.unshift(newCell(s));s+=10.5+17*random()*random()+3*random();}}keep.set(e,a);}TR.act=keep;}
  const p=[0,0,0,0],q=[0,0,0,0],O=TR.out;TR.n=0;const put=(x,y,a,R,c,pv)=>{const o=TR.n*8;if(o+8>O.length)return;O[o]=(x-box.x)/box.hx;O[o+1]=(y-box.y)/box.hy;O[o+2]=a;O[o+3]=R;O[o+4]=c.h;O[o+5]=c.w;O[o+6]=pv;O[o+7]=c.a;TR.n++;};
  for(const [e,a] of TR.act){const v=abs(M.ed[e*4+3])*52,R=M.ed[e*4]*12000,L=a.L,C_=a.c,o=(e/3)|0,b=M.nb(o,e%3)*2+1,f=M.ed[e*4+3]>0,dn=f?b:o*2,un=f?o*2:b;let lim=1e9;
    for(let i=0;i<C_.length;i++){const c=C_[i],g=c.w>.5?13:9;let s=c.s+v*dt*(c.w>.5?.45:.86+.28*c.h);if(s>lim-g)s=max(c.s,lim-g);c.a=min(1,c.a+dt*6);
      if(s>L-5&&c.nx<0){let best=-1,sum=0;for(const n of M.edges(dn)){if(n===e)continue;const k=(n/3)|0,nf=M.ed[n*4+3]>0,nu=nf?k*2:M.nb(k,n%3)*2+1;if(nu!==dn)continue;const w=abs(M.ed[n*4+3])**2;sum+=w;if(random()*sum<w)best=n;}c.nx=best<0?-2:best;}
      if(s>=L){const t=c.nx>=0?TR.act.get(c.nx):null;if(!t){C_.splice(i--,1);continue;}const last=t.c[t.c.length-1];if(last&&last.s<g){s=L;}else{c.pr=e;c.nx=-1;c.s=s-L;t.c.push(c);C_.splice(i--,1);continue;}}
      lim=s;c.s=s;
      // round off the corners: average a little way behind and ahead
      const d=4.5;let l0=s-d,l1=s+d;if(l0<0&&c.pr>=0&&TR.act.has(c.pr)){edgePt(M,c.pr,max(0,TR.act.get(c.pr).L+l0),p);}else edgePt(M,e,max(l0,0),p);if(l1>L&&c.nx>=0)edgePt(M,c.nx,l1-L,q);else edgePt(M,e,min(l1,L),q);
      const X=(p[0]+q[0])/2,Y=(p[1]+q[1])/2;let tx=p[2]+q[2],ty=p[3]+q[3];if(hypot(tx,ty)<.2){tx=q[2];ty=q[3];}if(abs(X-box.x)<box.hx+.0009&&abs(Y-box.y)<box.hy+.0009)put(X,Y,atan2(ty,tx),R,c,M.p[un]);}
    // cells arrive from upstream; where that lies outside the picture they are made here
    let fed=false;if(!M.fix[un])for(const n of M.edges(un))if(n!==e&&TR.act.has(n)){fed=true;break;}
    if(!fed){const last=C_[C_.length-1];if(!last||last.s>a.gap){const c=newCell(0);c.a=0;C_.push(c);a.gap=10+17*random()*random()+3*random();}}}
  return TR.n;}
const newCell=s=>({s,h:random(),w:random()<.006?1:random()<.03?.3:0,nx:-1,pr:-1,a:1});

// ---------- drawing ----------
// tubes as a smooth field: 1 on the axis, 0 at the wall, falling on outside. Fields are added as exponentials, so tubes that meet flow into each other
const TUBE=`const float KT=5.,E0=.0019305;
void tube(float s,float c,float k,vec4 M,int g,float in_,out vec4 a,out vec4 b){float ph=1.-s*s-c*c;float E=max(exp(KT*max(ph,-1.25))-E0,0.)*exp(-KT*1.2*abs(in_)*(1.+1.9*max(s*sign(in_),0.)));a=g==0?vec4(E,E*k,0.,0.):g==1?vec4(0.,0.,E,E*k):vec4(0);b=g==2?vec4(E,E*k,E*M.x,0.):vec4(0);}`;
const VS_TUBE=`layout(location=0) in vec4 p;layout(location=1) in vec4 q;out vec4 a;out float k,t;void main(){a=vec4(q.x,p.z,q.y,q.w);k=p.w;t=q.z;gl_Position=vec4(p.xy,0.,1.);}`;
const FS_TUBE=TUBE+`in vec4 a;in float k,t;uniform vec4 uM;uniform int uG;layout(location=0) out vec4 o;layout(location=1) out vec4 o2;void main(){tube(a.y,a.w,k,uM,uG,t,o,o2);}`;
const FS_FLOW=`in vec4 a;in float k,t;uniform vec4 uM;out vec4 o;void main(){if(abs(a.y)>1.02||a.w!=0.||abs(t)>.30)discard;o=vec4(a.xyz,uM.y);}`;
// one capillary of the mesh, straight from its textures
const VS_CAPT=`uniform sampler2D tNo,tEd;uniform ivec4 uR;uniform vec4 uQ;uniform float uTx;out vec2 a;flat out float K;out float Ve;
void main(){int id=gl_InstanceID,k=id%3,n=id/3;ivec2 c=uR.xy+ivec2(n%uR.z,n/uR.z);vec4 e=texelFetch(tEd,ivec2(c.x*3+k,c.y),0);int j=c.y-172;ivec2 b=k==0?c:k==1?c-ivec2(1,0):(j&1)!=0?c-ivec2(0,1):c-ivec2(1,1);
  if(e.x<=0.){gl_Position=vec4(9.,9.,9.,1.);return;}vec2 A=texelFetch(tNo,c,0).xy,B=texelFetch(tNo,b,0).zw,D=B-A;
  int i=gl_VertexID/2;float s=float(gl_VertexID&1)*2.-1.,t=clamp((float(i)-1.)/float(uR.w),0.,1.),w=e.x,h=e.y*sin(PI*t)+e.z*sin(2.*PI*t),g=PI*e.y*cos(PI*t)+2.*PI*e.z*cos(2.*PI*t);vec2 T=normalize(D+vec2(-D.y,D.x)*g),p=A+D*t+vec2(-D.y,D.x)*h;
  w*=1.+.13*sin(t*9.+e.y*40.)*sin(PI*t)+.10*sin(t*21.+e.z*50.)*sin(PI*t);float wm=max(w,uTx*.55),cp=i==0?-1.5:i==uR.w+2?1.5:0.;p+=T*cp*wm+vec2(-T.y,T.x)*s*1.5*wm;a=vec2(s*1.5,cp);K=w/wm;Ve=smoothstep(.42,.72,vn(p*75.)*.7+.3*vn(p*210.));gl_Position=vec4((p-uQ.xy)/uQ.zw,0.,1.);}`;
const FS_CAPT=TUBE+`in vec2 a;flat in float K;in float Ve;layout(location=0) out vec4 o;layout(location=1) out vec4 o2;void main(){tube(a.x,a.y,K,vec4(Ve),2,0.,o,o2);}`;

/* blood cells as solids. A red cell is a dented disc 7.8 um wide (the profile measured by Evans and Fung); squeezed into a capillary it becomes a parachute.
   p is in cell radii, seen along z */
const CELL=`
float prof(float r){return r>=1.?0.:.5*sqrt(1.-r)*(.207+2.003*r-1.123*r*r);}
float smx2(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
float body(vec3 p,vec4 k,vec3 D){ // k: kind (0 disc, 1 parachute, 2 white cell, 3 platelet), half width in the tube, seed, stretch
  if(k.x<.5){float a=dot(p,D),r=dot(p,p)-a*a;a-=.10*sin(k.z*40.)*(r-.4);return abs(a)-prof(r)-.018;}
  if(k.x<1.5){float b=k.y,l=k.w;vec3 q=vec3(p.x/l,p.yz/b);q.x-=.10*sin(k.z*17.)*q.y;float o=length(vec3(q.x,q.yz*(1.+.10*q.x)))-1.;vec3 d=vec3((q.x+1.22)/1.02,(q.yz-vec2(.24*sin(k.z*31.),.15*cos(k.z*23.)))/.66);return smx2(o,1.-length(d),.34);}
  float n=k.x<2.5?.075*sin(p.x*7.+k.z*20.)*sin(p.y*8.+k.z*11.)*sin(p.z*7.+k.z*5.)+.022*sin(p.x*19.+k.z*9.)*sin(p.y*17.)*sin(p.z*18.+2.):.10*sin(p.x*5.+k.z*30.)*sin(p.y*6.+k.z*9.);
  return length(p*vec3(1./k.w,1./k.y,1./k.y))-1.+n;}
vec4 cell(vec2 q,vec4 k,vec3 D,float px,float art,float dep,vec3 lp){
  vec3 L=normalize(vec3(-.50,.58,.72)),Lp=normalize(lp);float r2=dot(q,q),ed=1.;vec3 n;float cov,th;
  float mx=k.x<.5?1.08:max(k.w,k.y)*1.14;if(r2>mx*mx)discard;
  if(px>.085&&k.x<.5){ // small on screen: the outline and one shaded normal are enough
    float c=abs(D.z),s=sqrt(max(1.-c*c,0.));vec2 e=s>.01?D.xy/s:vec2(1.,0.);float u=dot(q,e),w=dot(q,vec2(-e.y,e.x)),b=max(c,.36),R=length(vec2(u/b,w));cov=smoothstep(1.+px*.8,1.-px*.8,R);n=normalize(vec3(q*(.6*R*R*R-.35*(1.-R))*1.4+D.xy*.4,.8));th=.5+.5*smoothstep(.0,.7,R);}
  else{float zt=sqrt(max(mx*mx-r2,0.)),z=zt,ns=px<.02?27.:13.,st=2.*zt/ns,f=1.,f0=1.;bool hit=false;for(int i=0;i<28;i++){if(float(i)>ns+.5)break;f0=f;f=body(vec3(q,z),k,D);if(f<0.){hit=true;break;}z-=st;}
    float mn=1e3;if(!hit){for(int i=0;i<7;i++)mn=min(mn,body(vec3(q,zt*(1.-(float(i)+.5)/3.5)),k,D));cov=smoothstep(px*.8,-.0,mn);if(cov<=0.)discard;z=0.;}else{cov=1.;float a=z+st,b=z;for(int i=0;i<9;i++){float m=(a+b)*.5;if(body(vec3(q,m),k,D)<0.)b=m;else a=m;}z=b;}
    vec3 p=vec3(q,z);float e=.012,c=body(p,k,D);n=vec3(body(p+vec3(e,0,0),k,D)-c,body(p+vec3(0,e,0),k,D)-c,body(p+vec3(0,0,e),k,D)-c);n=normalize(n+vec3(0,0,1e-5));if(!hit){n=normalize(vec3(n.xy*.8,.5));ed=0.;}
    float zb=-zt,sb=2.*zt/8.;for(int i=0;i<8;i++){if(body(vec3(q,zb),k,D)<0.)break;zb+=sb;}{float a=zb-sb,b=zb;for(int i=0;i<5;i++){float m=(a+b)*.5;if(body(vec3(q,m),k,D)<0.)b=m;else a=m;}zb=b;}th=clamp((z-zb)*.62,.05,1.);}
  float nl=dot(n,L)*.5+.5,np=dot(n,Lp)*.5+.5,at=1./(1.+dot(lp,lp)*.12),nv=max(n.z,0.),rim=pow(1.-nv,2.6);
  vec3 c;
  if(k.x<1.5){vec3 deep=mix(vec3(.200,.004,.012),vec3(.40,.010,.008),art),thin=mix(vec3(.50,.030,.030),vec3(.92,.105,.036),art);vec3 b=mix(thin,deep,smoothstep(.08,.95,th));
    c=b*(.16+.86*nl*nl+.78*at*np*np*vec3(1.,.90,.80))+thin*rim*.20*ed+b*pow(sat(dot(-n.xy,L.xy)*.7+.35),3.)*.50;} // light that has passed through comes out on the far side
  else{vec3 b=k.x<2.5?vec3(.72,.62,.56):vec3(.62,.42,.34);float nu=k.x<2.5?smoothstep(.62,.40,length(q-vec2(.18,.05))*.9)+smoothstep(.42,.25,length(q+vec2(.30,.16)))+smoothstep(.36,.2,length(q-vec2(-.10,.40))):0.;b=mix(b,vec3(.46,.32,.50),.62*sat(nu));c=b*(.22+.75*nl*nl+.75*at*np*np)+vec3(.5,.42,.38)*rim*.5;}
  vec3 h=normalize(L+vec3(0,0,1)),h2=normalize(Lp+vec3(0,0,1));c+=ed*vec3(1.,.90,.84)*(.42*pow(max(dot(n,h),0.),42.)+.10*pow(max(dot(n,h),0.),9.)*.6)+ed*at*vec3(1.,.82,.62)*(.55*pow(max(dot(n,h2),0.),60.));
  c*=dep*mix(.62,1.,ed);return vec4(sqrt(clamp(c,0.,1.))*cov,cov);}
`;
// in arteries and veins: many lanes, each a row of cells that slides at its own speed. Rows are numbered from deep to shallow
const VS_LANE=`uniform highp sampler2D tPT;uniform ivec4 uL;uniform vec4 uE,uB,uRr,uLp;uniform vec4 uPh[8];
out vec2 q;flat out vec4 K;flat out vec3 D;flat out vec4 G;out vec3 Lp;
vec4 pt(int i){i=clamp(i,0,uL.y-1)+uL.x;return texelFetch(tPT,ivec2(i%2048,i/2048),0);}
void main(){int nk=uL.w,j=gl_InstanceID/nk,k=gl_InstanceID%nk;float fj=float(j),N=float(uL.z);
  float dn=(fj+.5)/N,s=2.*fract(fj*.61803399+uRr.w)-1.,z=mix(-.05,.93,dn)*sqrt(1.-s*s),rr=s*s+z*z,rank=mod(fj*abs(uRr.z)+3.,N);
  int cl=int(clamp((1.-.72*rr)*8.,0.,7.));vec4 ph=uPh[cl];float sp=uE.y,seed=fj*17.31+uRr.w*91.;
  int kk=int(floor((uE.x-ph.y)/sp))+k;int id=kk-int(ph.x);vec3 h=h13(mod(float(id),4096.)*1.317+seed),g=h13(mod(float(id),4096.)*2.71+seed+77.);
  float e=(float(kk)+.5+.62*(h.x-.5)+h11(seed+3.))*sp+ph.y;
  float x=e/uE.z;int i=int(floor(x));float t=x-float(i);if(x<0.||x>float(uL.y-1)){gl_Position=vec4(9.,9.,9.,1.);return;}
  vec4 a=pt(i-1),b=pt(i),c=pt(i+1),d=pt(i+2);vec4 P=.5*(2.*b+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t);vec2 T=.5*((c.xy-a.xy)+2.*(2.*a.xy-5.*b.xy+4.*c.xy-d.xy)*t+3.*(3.*b.xy-a.xy-3.*c.xy+d.xy)*t*t);T=normalize(T*sign(uRr.z));
  float R=P.z*12000.,lum=R*.90,want=max(1.,2.7*(2.*lum-9.6)/4.3),on=smoothstep(h.x*.92,h.x*.92+.08,want-rank)*smoothstep(0.,6.,min(x*uE.z*12000.-uPh[0].z*(.05+.75*h.y),(float(uL.y-1)-x)*uE.z*12000.))*smoothstep(0.,.25,P.w);if(on<=.02){gl_Position=vec4(9.,9.,9.,1.);return;}
  float kind=0.,sz=3.9*(.95+.09*h.y);vec2 half_=vec2(1.);float slim=smoothstep(6.2,4.4,lum);if(g.x<.0045&&slim<.5){kind=2.;sz=5.6;}else if(g.x>.978){kind=3.;sz=1.35;}else if(slim>.5)kind=1.;
  float wall=max(lum-sz*(kind==1.?1.:.55),0.);vec2 pos=P.xy+vec2(-T.y,T.x)*(s*wall+(g.y-.5)*min(wall,2.2))/12000.;
  float aa=kind==1.?atan(T.y,T.x):h.z*6.2832+uE.w*(g.z-.5)*2.;float tl=mix(.08,1.25,g.y*g.y)+.35*sin(uE.w*(.3+g.x)+h.x*6.3);D=normalize(vec3(cos(aa)*sin(tl),sin(aa)*sin(tl),cos(tl)));
  vec2 ax=kind==1.?T:vec2(1.,0.);if(kind==1.)half_=vec2(1.22,min(lum/3.9*.92,1.));vec2 v=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(kind==0.?1.1:kind==1.?1.42:1.25);q=v;
  sz*=on;vec2 off=(ax*v.x+vec2(-ax.y,ax.x)*v.y)*sz/12000.;K=vec4(kind,half_.y,h.y,half_.x);
  if(kind==1.){D=vec3(1.,0.,0.);}float dep=mix(.34,1.,smoothstep(0.,.75,dn))*mix(.72,1.,sqrt(max(1.-s*s*.92,0.)));G=vec4(uB.z*0.+uRr.x*12000./sz,uRr.y,mix(dep,1.,slim),0.);
  Lp=vec3((uLp.xy-pos)*12000./sz,uLp.z*12000./sz)*(1./max(uLp.z*12000./sz,1.));if(kind==1.){Lp.xy=vec2(dot(Lp.xy,T),dot(Lp.xy,vec2(-T.y,T.x)));}
  gl_Position=vec4((pos+off-uB.xy)*uB.zw,0.,1.);}`;
const FS_LANE=CELL+`in vec2 q;flat in vec4 K;flat in vec3 D;flat in vec4 G;in vec3 Lp;out vec4 o;void main(){o=cell(q,K,D,G.x,G.y,G.z,Lp);}`;
const VS_CAPC=`layout(location=0) in vec4 a;layout(location=1) in vec4 b;uniform vec4 uB,uRr,uLp;out vec2 q;flat out vec4 K;flat out vec3 D;flat out vec4 G;out vec3 Lp;
void main(){float R=a.w*.86,kind=b.y>.5?2.:b.y>.1?3.:1.,sz=kind==3.?1.4:3.9;vec2 T=vec2(cos(a.z),sin(a.z));float hb=min(R/3.9,1.)*(.93-.10*fract(b.x*7.));
  K=vec4(kind,kind==2.?min(R/3.9*1.02,1.35):kind==3.?.8:hb,b.x,kind==2.?1.75:kind==3.?1.:mix(1.02,1.36,smoothstep(1.,.72,hb))*(.95+.12*fract(b.x*13.)));D=vec3(1.,0.,0.);sz*=b.w;
  vec2 v=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(kind==2.?2.1:1.5);q=v;vec2 pos=uB.xy+a.xy/uB.zw,off=(T*v.x+vec2(-T.y,T.x)*v.y)*sz/12000.;if(kind==3.)pos+=vec2(-T.y,T.x)*(fract(b.x*37.)-.5)*R/12000.;
  G=vec4(uRr.x*12000./sz,mix(.95,.30,smoothstep(.75,.25,b.z)),1.,0.);Lp=vec3((uLp.xy-pos)*12000./sz,uLp.z*12000./sz)*(1./max(uLp.z*12000./sz,1.));Lp.xy=vec2(dot(Lp.xy,T),dot(Lp.xy,vec2(-T.y,T.x)));
  gl_Position=vec4((a.xy+off*uB.zw),0.,1.);}`;
// the inside of a large vessel, before its cells: covers whatever runs behind it
const VS_LUM=`uniform highp sampler2D tPT;uniform ivec4 uL;uniform vec4 uB,uRr;out float s;out float A;vec4 pt(int i){i=clamp(i,0,uL.y-1)+uL.x;return texelFetch(tPT,ivec2(i%2048,i/2048),0);}
void main(){int i=uL.z+gl_VertexID/2;s=float(gl_VertexID&1)*2.-1.;vec4 a=pt(i-1),b=pt(i),c=pt(i+1);vec2 T=normalize(c.xy-a.xy);A=smoothstep(3.5,8.,b.z*12000.)*b.w*(uL.w>0?smoothstep(.80,1.30,float(i)*100./float(uL.w)):1.);vec2 p=b.xy+vec2(-T.y,T.x)*s*b.z*1.12;s*=1.12;gl_Position=vec4((p-uB.xy)*uB.zw,0.,1.);}`;
const FS_LUM=`in float s;in float A;uniform vec4 uRr;out vec4 o;void main(){float d=sqrt(max(1.-s*s,0.));vec3 c=mix(vec3(.085,.003,.008),vec3(.170,.006,.006),uRr.y)*(.35+.75*d);o=vec4(sqrt(c)*A,A);}`;

const CT={clk:0,rot:0,f:null,n:0};
// draws every cell that is inside the box into a picture of that box. set: paths and mesh; px: size of one texel
function drawCells(set,box,px,to,dt,lamp){const cw=7.8/12000/px,lod=ss(6,13,cw);CT.n=0;if(lod<=0)return 0;
  // time runs slower the closer you look, so there is something to see
  const v=S.flow;CT.clk+=dt*v;CT.rot=(CT.rot+dt*v*.8)%6283.1853;
  into(to.f);gl.viewport(0,0,to.w,to.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const B=[box.x,box.y,1/box.hx,1/box.hy],lp=lamp||[box.x-box.hx*.3,box.y+box.hy*.4,box.hx*.4,1];
  if(set.M){const n=traffic(set.M,box,dt*v);if(n){if(!TR.b){TR.b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,TR.b);gl.bufferData(gl.ARRAY_BUFFER,TR.out.byteLength,gl.DYNAMIC_DRAW);TR.v=vao([[0,4,TR.b,1,8,0],[1,4,TR.b,1,8,4]]);}
      gl.bindBuffer(gl.ARRAY_BUFFER,TR.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,TR.out.subarray(0,n*8));use(P.capC,{uB:B,uRr:[px,1,1,0],uLp:lp});gl.bindVertexArray(TR.v.v);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);CT.n+=n;}}
  gl.bindVertexArray(emptyVAO);const ph=new Float32Array(32),SP=9.4/12000;
  for(const p of set.L){const b=p.b,m=p.wx*1.2+.0008;if(b[0]>box.x+box.hx+m||b[2]<box.x-box.hx-m||b[1]>box.y+box.hy+m||b[3]<box.y-box.hy-m)continue;
    let i=0;const {n,x,y}=p,M=m+p.ds;while(i<n){while(i<n&&(abs(x[i]-box.x)>box.hx+M||abs(y[i]-box.y)>box.hy+M))i++;if(i>=n)break;const a=max(i-1,0);let wm=0;while(i<n&&abs(x[i]-box.x)<=box.hx+M&&abs(y[i]-box.y)<=box.hy+M){wm=max(wm,p.w[i]);i++;}const z=min(i,n-1);
      const R=p.wx*12000,lum=R*.90,N=max(1,Math.ceil(2.7*(2*lum-9.6)/4.3)),dir=p.sp<0?-1:1,art=p.g===1?.12:p.g===4?.30:p.g>=3?.75:1;
      let pr=5;while(N%pr===0&&pr>1)pr=pr===5?7:pr===7?11:pr===11?13:1;if(N<5)pr=1;const L={tPT:set.t,uB:B,uRr:[px,art,dir*pr,(p.id*.618)%1],uLp:lp};ph[2]=p.lead;if(wm*12000>3.5){use(P.lum,{...L,uL:[p.off,n,a,Math.round(p.lead/12000/p.ds*100)]});gl.drawArrays(gl.TRIANGLE_STRIP,0,2*(z-a+1));}
      const e0=a*p.ds,sp=R<6?SP*1.55:SP,nk=Math.ceil((z-a)*p.ds/sp)+2,v0=dir*(R<6?52:90+R*2.1)/12000;for(let c=0;c<8;c++){const q=CT.clk*v0*(c+.6)/8/sp,f=floor(q);ph[c*4]=((f%4096)+4096)%4096;ph[c*4+1]=(q-f)*sp;}
      use(P.lane,{...L,uL:[p.off,n,N,nk],uE:[e0,sp,p.ds,CT.rot],uPh:ph});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,N*nk);CT.n+=N*nk;}}
  gl.disable(gl.BLEND);return lod;}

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
  let hx=need*(draft?out?1.75:1.22:S.z>=WIDE&&S.z<5?1.20:1.07),s=draft?.5:1;const lim=d.base*.80*d.w*s/2;if(hx>lim){hx=lim;if(hx<need*1.03)return;}
  const tx=2*hx/(d.w*s);if(has&&(draft?c.tx<tx*1.6:c.tx<tx*1.12))return;
  const r={x:fr(box.x),y:fr(box.y),hx:fr(hx),hy:fr(hx/a),tx,s};d.next=r;d.job=d.steps(r,1-d.ly);}
function runWin(dt,ms){let left=ms;
  for(const k in WIN){const d=WIN[k];
    if(d.job){gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);while(d.job.length&&left>0){const s=d.job.shift();s();left-=s.cost||1;}if(!d.job.length){d.job=null;d.old=d.cur;d.cur=d.next;d.ly=1-d.ly;d.fade=d.old?0:.02;}}
    else if(d.fade<1)d.fade=ms>1e6?1:min(1,d.fade+dt/(d.cur.s<1?.17:.45));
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
// with the whole eye in view one set of maps covers every way it can look, so nothing has to be drawn again as it looks around or blinks
const WIDE=1.6,WBOX={S:{x:0,y:-.10,hx:2.04,hy:.80},E:{x:.5,y:.5,hx:.31,hy:.128}};
function windows(dt,sync){
  const wide=S.z<WIDE;if(!wide)probe(sync);const b=wide?WBOX:PB.out,moving=!sync&&(abs(S.zoomT-S.zoom)>.02||S.panning||S.dive!==0);restT=moving?0:restT+dt;const rest=sync||restT>.10;
  // the retina and the white of the eye are never both in view up close, so they take turns with the same memory
  const ret=S.ret>.02&&S.z>5.5;if(ret!==PB.ret&&WIN.R){const d=WIN[PB.ret?'R':'E'];if(!d.job){Object.assign(d,{old:null,cur:null,fade:1});PB.ret=ret;}}
  if(b&&(wide||sync||S.blink<.02))for(const k of ['S','E','I'])if(b[k]&&WIN[k]&&(wide||b[k].n>1)&&!(k==='E'&&(ret||PB.ret))&&!(k==='I'&&S.inP))ask(WIN[k],b[k],moving,rest);
  if(WIN.R&&ret&&PB.ret)ask(WIN.R,THEME.retBox(),moving,rest);
  runWin(dt,sync?1e9:moving?5.5:3);}
// for stills and tests: finish everything now
function settleWin(){for(let i=0;i<3;i++){for(const k in WIN){WIN[k].fade=1;}setup();pushFrame();windows(0,true);runWin(0,1e9);runWin(0,1e9);pushFrame();}}
// drivers finish some shaders only when they are first used: use them all once while the still is up, so the first zoom does not stutter
async function warm(idle){const keep={...S,pan:[...S.pan],fc:[...S.fc],qc:[...S.qc]};
  for(const [x,y,z] of [[.02,0,9],[-.55,.02,9],[.36,.45,12]]){S.zoom=S.zoomT=Math.log(z);S.z=z;S.pan=[x+.17,y+.02];S.px=S.py=0;S.last=S.t;step(.004);S.pan=[x+.17,y+.02];setup();pushFrame();
    for(const k in WIN)Object.assign(WIN[k],{cur:null,old:null,job:null,fade:1});PB.key='';probe(true);const b=PB.out;for(const k in b)ask(WIN[k],b[k],true,false);if(S.ret>.02){Object.assign(WIN.E,{job:null});ask(WIN.R,THEME.retBox(),true,false);}runWin(0,1e9);await idle();pushFrame();render();await idle();}
  Object.assign(S,keep);for(const k in WIN)Object.assign(WIN[k],{cur:null,old:null,job:null,fade:1});PB.key='';PB.ret=false;}

// ---------- the water: simulation ----------
const NO32=new Float32Array(32),NO4=[0,0,0,0];const TR_={wk:[-.05,-9,-9,2.4],n:0,on:false,X0:-2.10,Y0:-1.60,W:3.88,H:1.94,acc:0,t:0};
const DM=()=>[TR_.X0,TR_.Y0,TR_.W,TR_.H];
const UL=1/1728; // one microlitre in cubic scene units (12 mm cubed = 1728)
function tearInit(){const w=Q.tear||(Q.hq?1024:512),h=w>>1,q=w>>2,F=gl.RGBA32F,pp=()=>[0,1].map(()=>fbo([tex(w,h,F,1)])),n=(w,h,f=F)=>fbo([tex(w,h,f,0)]);
  Object.assign(TR_,{n:w,w,h,A:pp(),B:n(w,h),B0:n(w,h),Bd:fbo([],tex(w,h,gl.DEPTH_COMPONENT24,0,1)),D:[n(w,h,gl.R32F),n(w,h,gl.R32F)],M:n(w,h,gl.RG32F),
    pre:[0,1].map(()=>fbo([tex(q,q>>1,F,0),tex(q,q>>1,F,0)])),U:[n(q,q>>1),n(q,q>>1)],L:[[n(q,q>>1),n(q,q>>1)],[n(q>>2,q>>3),n(q>>2,q>>3)]],S:[n(16,8),n(16,8)],Q:fbo([tex(w,h,F,1)])});into(TR_.Q);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  TR_.Bf=fbo([TR_.B0.c[0]],TR_.Bd.d);for(const f of [...TR_.A,...TR_.U,...TR_.S]){into(f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}}
const tp=(o,to,v)=>{into(to);use(o,{uDm:DM(),uTm:TR_.t,uWk:TR_.wk,uHl:TR_.hl??1,uSp:TR_.sp??1,uMv:TR_.mv||NO4,tOn:TR_.On,uAll:TR_.all?1:0,...v});if(!o.tl)return quad();gl.bindVertexArray(emptyVAO);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,2048);};
// which squares are awake
function tearOn(dab=NO32){const T_=TR_;if(!T_.O){T_.O=fbo([tex(64,32,gl.RGBA32F,0,1)]);T_.O2=fbo([tex(64,32,gl.RGBA8,0,1)]);T_.On=T_.O2.c[0];}tp(P.tsee,T_.O,{tH:top_(),tB:T_.B.c[0],uG:[T_.w/64,0,0,0]});tp(P.ton,T_.O2,{tA:T_.O.c[0],uDab:dab});}
function tearBase(){const T_=TR_;into(T_.Bf);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  draw(mSkinMid,P.tbs,{uPass:4,uDm:DM()});draw(mGlobe,P.tbg,{uPass:4,uDm:DM()});draw(mFloorHi,P.tbf,{uPass:4,uDm:DM()});gl.disable(gl.DEPTH_TEST);tp(P.tfix,T_.B,{tA:T_.B0.c[0]});
  let i=0;tp(P.tlip,T_.D[0],{tH:T_.A[0].c[0],tB:T_.B.c[0],uK:0});for(const k of [1,2,4,8,16,32]){tp(P.tlip,T_.D[1-i],{tH:T_.A[0].c[0],tD:T_.D[i].c[0],uK:k});i=1-i;}T_.lip=T_.D[i];}
const cur=()=>TR_.A[0].c[0],flip=a=>{[a[0],a[1]]=[a[1],a[0]];};
function relax(n){const T_=TR_,B=T_.B.c[0];let L=null;for(let i=0;i<n;i++){if(i%(n>4?3:4)===0){const k=n>4?+(i%6===0):T_.par=T_.par?0:1; // wide and narrow averages take turns
    L=T_.L[k];tp(P.tlam,L[0],{tH:cur(),tB:B,uK:k?16:4});tp(P.tlb,L[1],{tA:L[0].c[0],uK:0});tp(P.tlb,L[0],{tA:L[1].c[0],uK:1});}
    tp(P.trel,T_.A[1],{tH:cur(),tB:B,tL:L[0].c[0],uK:i%3});flip(T_.A);}}
function tearStep(dt,src,ev,n,dab=NO32,wk=[-9,-9,-9,7]){const T_=TR_,B=T_.B.c[0];T_.t+=dt;T_.wk=wk;
  tp(P.tpre,T_.pre[0],{tH:cur(),tB:B,tU:T_.U[0].c[0]});for(const k of [[1,0],[0,1],[3,0],[0,3]]){tp(P.tblur,T_.pre[1],{tA:T_.pre[0].c[0],tA2:T_.pre[0].c[1],uK:[...k,k[0]+k[1]>1?6:3,k[0]+k[1]>1?16:5]});flip(T_.pre);}
  tp(P.tvel,T_.U[1],{tH:cur(),tB:B,tU:T_.U[0].c[0],tA:T_.pre[0].c[0],tA2:T_.pre[0].c[1],uDt:dt});flip(T_.U);
  tp(P.tdsp,T_.M,{tH:cur(),tB:B,tU:T_.U[0].c[0],tA:T_.pre[0].c[0],tD:T_.lip.c[0],tZ:T_.Z.c[0],uDt:dt});
  const s=new Float32Array(32);src.slice(0,8).forEach((q,i)=>s.set(q,i*4));
  for(const k of [0,1]){tp(P.tmov,T_.A[1],{tH:cur(),tB:B,tM:T_.M.c[0],uK:k,uSrc:s,uDab:dab,uEv:ev,tS0:T_.S[0].c[0],tS1:T_.S[1].c[0]});flip(T_.A);}
  for(const k of [0,1]){tp(P.tsum,T_.Q,{tH:cur(),tB:B});mips(T_.Q.c[0]);tp(P.tone,T_.S[k],{tA:T_.Q.c[0]});if(!k)relax(n);}}
// microlitres on the face, for tests
function tearVol(){into(TR_.S[1]);const a=new Float32Array(512);gl.readPixels(0,0,16,8,gl.RGBA,gl.FLOAT,a);let s=0;for(let i=0;i<512;i+=4)s+=a[i]/128;return (s+a[2])*TR_.W*TR_.H/UL;}

// where the window's light ends up once it has gone through the water
function tearLight(now){const T_=TR_;T_.all=0;if(!T_.C){const f=gl.RGBA16F;T_.C=fbo([tex(T_.w,T_.h,f,0)]);T_.C2=fbo([tex(T_.w,T_.h,f,0)]);into(T_.C2);gl.clearColor(1,0,1,1);gl.clear(gl.COLOR_BUFFER_BIT);}const st=T_.w>700?2:1,gx=floor(T_.w/st),gy=floor(T_.h/st);
  T_.lk=(T_.lk||0)+1;if(T_.lk%2===1||now){into(T_.C);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);use(P.tcau,{uDm:DM(),tH:top_(),tB:T_.B.c[0],tOn:T_.On,uAll:0,uLd:[...S.key,0],uG:[T_.w/64/st,T_.w/64/st,st,0]});gl.bindVertexArray(emptyVAO);gl.drawArraysInstanced(gl.TRIANGLES,0,(T_.w/64/st)**2*6,2048);gl.disable(gl.BLEND);
  tp(P.tcab,T_.C2,{tH:top_(),tA:T_.C.c[0]});}
  if(!T_.Z0){T_.Z0=fbo([tex(T_.w,T_.h,gl.RGBA32F,0),tex(T_.w,T_.h,gl.RGBA32F,0)]);T_.G=fbo([tex(T_.w,T_.h,gl.RGBA32F,0)]);}
  tp(P.tsur,T_.Z0,{tH:top_(),tB:T_.B.c[0],tA:T_.B.c[0],tA2:T_.B.c[0],uK:0});tp(P.tsur,T_.Z,{tH:top_(),tB:T_.B.c[0],tA:T_.Z0.c[0],tA2:T_.Z0.c[1],uK:1});tp(P.tgrd,T_.G,{tH:top_(),tB:T_.B.c[0],tZ:T_.Z.c[0]});}
// only the part of the picture with water in it is worked on: that part is copied aside and drawn back over the original
function waterBox(){const s=TR_.see,c=CR;if(!s)return null;let x0=64,x1=-1,y0=32,y1=-1;for(let i=0;i<2048;i++)if(s[i*4]>0){const x=i&63,y=i>>6;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}if(x1<0)return null;
  let b=[TR_.X0+(x0-3)/64*TR_.W,TR_.Y0+(y0-5)/32*TR_.H,TR_.X0+(x1+4)/64*TR_.W,TR_.Y0+(y1+5)/32*TR_.H];const add=(x,y)=>{b=[min(b[0],x-.35),min(b[1],y-.35),max(b[2],x+.35),max(b[3],y+.35)];};for(const d of c.drops)add(d.x,d.y);for(const k of c.cl)if(k.V>.004||k.rn&&k.rn.length)add(k.x,edJ(k.x)-.2);if(c.fb&&c.fb.length)add(0,.3);
  let u0=1e9,v0=1e9,u1=-1e9,v1=-1e9;for(const x of [b[0],b[2]])for(const y of [b[1],b[3]])for(const z of [.2,1.2]){const w=F[3]*x+F[7]*y+F[11]*z+F[15],u=(F[0]*x+F[4]*y+F[8]*z+F[12])/w,v=(F[1]*x+F[5]*y+F[9]*z+F[13])/w;u0=min(u0,u);u1=max(u1,u);v0=min(v0,v);v1=max(v1,v);}
  const X=clamp(floor((u0*.5+.5)*RT.w)-2,0,RT.w),Y=clamp(floor((v0*.5+.5)*RT.h)-2,0,RT.h),X1=clamp(Math.ceil((u1*.5+.5)*RT.w)+2,0,RT.w),Y1=clamp(Math.ceil((v1*.5+.5)*RT.h)+2,0,RT.h);return X1>X&&Y1>Y?[X,Y,X1-X,Y1-Y]:null;}
function water(pass){const T_=TR_,b=waterBox();if(!b)return RT.m;if(!RT.wa)RT.wa=RT.extra();gl.bindFramebuffer(gl.READ_FRAMEBUFFER,RT.m.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,RT.wa.f);gl.blitFramebuffer(b[0],b[1],b[0]+b[2],b[1]+b[3],b[0],b[1],b[0]+b[2],b[1]+b[3],gl.COLOR_BUFFER_BIT,gl.NEAREST);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(...b);pass(P.water,RT.m,{uDm:DM(),tH:top_(),tB:T_.B.c[0],tZ:T_.Z.c[0],tG:T_.G.c[0],tS:RT.wa.c[0],tCa:T_.C2.c[0],tMir:T.mir,tEnv:T.env,tOn:T_.On,uEn:[T_.gain??1.75,T_.shiver||0,ss(.12,.5,CR.I),TR_.bub||0],uMu:[T_.muc||0,ss(2.8,5.4,CR.pool),0,0],tD0:RT.df.c[0]});beads(RT.m);lidFilm(RT.m);gl.disable(gl.SCISSOR_TEST);return RT.m;}
// ---------- crying ----------
// C fills the eye. How long it is held sets how fast, on one smooth curve; everything after that is up to the water.
const CR={hold:false,t:0,q:0,I:0,act:0,tap:null,pool:5,skin:0,see:null,spots:[.25,-.35,.62],sT:0,drops:[],wet:null,wb:null,LL:null,seeT:0,dabs:[],lastB:0,quiv:0,
  lash(LL){this.LL=LL;this.wb=gl.createBuffer();this.wd=new Float32Array(LL.length*4);gl.bindBuffer(gl.ARRAY_BUFFER,this.wb);gl.bufferData(gl.ARRAY_BUFFER,this.wd,gl.DYNAMIC_DRAW);
    // which neighbours a film of water would draw together: three to six in a bunch, tips meeting
    const by=[[],[]];LL.forEach((l,i)=>by[l[1]>0?0:1].push(i));const R=rng(9);this.st=LL.map(()=>({w:0,pull:0,droop:0,cl:null}));this.cl=[];for(const L of by){L.sort((a,b)=>LL[a][0]-LL[b][0]);for(let i=0;i<L.length;){const n=3+floor(R()*4),g=L.slice(i,i+n),tip=k=>LL[k][0]+sin(LL[k][6]+LL[k][7])*LL[k][3]*.62,ld=g.reduce((s,k)=>LL[k][3]>LL[s][3]?k:s,g[0]),m=tip(ld),c={g,ld,x:g.reduce((s,k)=>s+LL[k][0],0)/g.length,up:LL[g[0]][1]>0,w:0,V:0,hang:0};for(const k of g){this.st[k].cl=c;this.st[k].to=clamp(Math.asin(clamp((m-LL[k][0])/(LL[k][3]*.62),-.95,.95))-LL[k][6]-LL[k][7],-1.1,1.1);}this.cl.push(c);i+=n;}}},
  down(){if(!this.hold&&!this.arm)this.arm=S.t+1e-6;}, // a tap is one drop, holding is crying: it takes a moment to know which
  up(k){const t=this.arm;this.arm=0;if(t&&k==='c')LT.add();this.hold=false;},
  // one tear: so much water, let over the rim at one spot in so many seconds. The first places are at the inner corner, where the water gathers; the later ones follow the lid outward
  em:[],fill:0,tr:[-1.03,-.86,-1.13,-.68,-.47,-.22,.08,.40,.70],tl:[],nx:.9,shed(j,V,T,d){this.tl[j]=S.t;this.em.push({x:this.tr[j]+(random()+random()-1)*.035,V,T,t:0,d:d||0,w:0});}};
const tearRate=t=>min(3.3,.75*ss(.4,1.1,t)+.13*Math.pow(t,1.15)); // tears a second after t seconds of holding: harder crying is more tears, not bigger ones
function tearSee(now){const T_=TR_,g=T_.w/64;if(!T_.pb){T_.pb=[0,1,2].map(()=>{const b=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,b);gl.bufferData(gl.PIXEL_PACK_BUFFER,64*32*16,gl.STREAM_READ);return {b,f:null};});gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
  const got=()=>{let p=0,s=0;const c=T_.W*T_.H/2048/UL;for(let i=0;i<2048;i++){p+=T_.see[i*4+1];s+=T_.see[i*4+3];}CR.pool=p*c;CR.skin=LT.n?max(0,s*c-LT.vol*1.25-.4):s*c;};
  if(now){into(T_.O);T_.see=T_.see||new Float32Array(8192);gl.readPixels(0,0,64,32,gl.RGBA,gl.FLOAT,T_.see);return got();}
  let last=null;for(const q of T_.pb)if(q.f&&gl.clientWaitSync(q.f,0,0)!==gl.TIMEOUT_EXPIRED){gl.deleteSync(q.f);q.f=null;if(!last||q.k>last.k)last=q;}
  if(last){gl.bindBuffer(gl.PIXEL_PACK_BUFFER,last.b);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,T_.see);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);got();}
  const q=T_.pb.find(q=>!q.f);if(!q)return;into(T_.O);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,q.b);gl.readPixels(0,0,64,32,gl.RGBA,gl.FLOAT,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);q.f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);q.k=T_.t;}
const seeAt=(x,y,k)=>{const T_=TR_,i=clamp(floor((x-T_.X0)/T_.W*64),0,63),j=clamp(floor((y-T_.Y0)/T_.H*32),0,31);return T_.see?T_.see[(j*64+i)*4+k]:0;};
// what the body does: called with the rest of the eye's behaviour
function cryBody(dt){const c=CR;
  if(c.arm&&S.t-c.arm>.26){c.arm=0;c.hold=true;}LT.step(dt);
  if(c.hold)c.t=min(c.t+dt,30);else c.t=max(0,c.t-dt*2.2);
  c.I=kd(c.I,clamp(Math.pow(c.t/22,.62),0,1)*(c.hold||c.t>.3?1:0),dt,c.hold?.5:2.2);
  // tears come one by one, from a few places along the lid, never evenly; with time more places join in
  if(c.hold){c.nx-=dt*tearRate(c.t)*(1+.45*sin(S.t*1.7)*ss(5,14,c.t));if(c.nx<=0){const n=2+floor(7*ss(1.5,13,c.t)+.6*random());let j=floor(n*Math.pow(random(),1.55));for(let k=0;k<n&&S.t-(c.tl[j]??-9)<.30;k++)j=(j+1)%n;if(S.t-(c.tl[j]??-9)>=.30){c.nx=.4+1.2*random();c.shed(j,2.3+1.5*Math.pow(random(),1.6)+.5*c.I,max(.34,.62+.5*random()-.34*c.I));}}}else c.nx=min(c.nx,.9);
  // a lone tear hesitates under the lashes, then lets go
  c.tapT=max(0,(c.tapT||0)-dt);TR_.hl=c.tapT>0?mix(.6,.25,ss(3.6,2.4,c.tapT)):c.hold?mix(.33,.22,c.I):mix(mix(.26,.95,ss(.1,1.3,c.off)),.20,ss(5,12,c.off));c.off=c.hold?0:min(20,(c.off??20)+dt);TR_.sp=mix(2.1,.85,ss(0,.35,c.I));
  const low=TR_.full&&c.pool<.42;c.low=low||c.low&&c.pool<.58;const any=c.low||c.hold||c.em.length||c.skin>.03||c.pool>4||c.drops.length;c.act=any?1.2:max(0,c.act-dt);
  const I=c.I;if(I>.004||c.em.length){S.irr=clamp(S.irr+dt*(.018+.10*I),.04,1);S.wet=min(1,S.wet+dt*(.5+I));}
  c.quiv=I>.02?I*(.018*sin(S.t*31)+.014*sin(S.t*47+1)):0;
  if(I>.05&&!S.bl)S.nextBlink=min(S.nextBlink,S.t+(.5+2.2*(1-I))*(.6+.8*random()));
  lashes_(dt);drops_(dt);}
function lashes_(dt){const c=CR,D=c.wd;if(!D)return;let ch=false;
  for(const k of c.cl){const y=k.up?0:loB(k.x)+0,wx=k.x,ed=k.up?S.edU?.(wx)??.3:edJ(wx),here=k.up?(S.blink>.7&&c.pool>3.4&&c.act>0?1:0):max(seeAt(wx,ed-.10,3),seeAt(wx,ed-.16,3));const wetT=k.up?here:ss(.0012,.010,here);
    if(wetT>k.w)k.w=kd(k.w,wetT,dt,k.up?.22:.35);else k.w=max(0,k.w-dt/28*(k.w>.02?1:3));
    // Water standing at the roots creeps onto the longest lash of the bunch, slides down it as a small bead and stops at the tip. Bead after bead the drop there grows, until it is too heavy
    if(!k.up){const rn=k.rn||(k.rn=[]);if(here>.004&&c.act>0&&c.sh&&k.V<4&&fract_(k.x*53.3+.2)>.30){k.src=(k.src||0)+dt*min(.62,.12+here*9)*(.30+.95*fract_(k.x*91.7));if(k.src>=(k.v0||.14)&&!rn.some(r=>r.s<.34)){rn.push({s:0,V:k.src,a:0,q:random()});c.dabs.push([wx,ed-.085,.035,-k.src*UL]);k.src=0;k.v0=.10+.17*random();}}
      for(let i=rn.length-1;i>=0;i--){const r=rn[i];r.a+=dt;r.s+=dt*(.20+1.45*r.s)*(.75+1.5*r.V)*ss(.12,.55,r.a);if(r.s>=1){k.V+=r.V;k.kick=max(k.kick||0,.22);rn.splice(i,1);}}
      if(k.V>.01){k.hang=(k.hang||0)+dt;const off=c.hold||c.I>.04?0:1;k.V=max(0,k.V-dt*(.006+.040*off));k.cap=(1-.30*off)*(1.10+1.05*fract_(k.x*37.1+(k.nd||0)*.37));if(k.V>k.cap&&k.hang>.6){const p=tipOf(k);c.drops.push({x:p[0],y:p[1]-.05,z:p[2],vx:0,vy:0,V:k.V*.86,t:0,s:random()});k.V*=.12;k.Vs=k.V;k.hang=0;k.kick=1;k.nd=(k.nd||0)+1;}}
      if(k.V>.05&&c.tips)for(const m of c.cl){if(m===k||m.up||m.V>k.V||m.V<=.01)continue;const a=c.tips,i=k.ld*4,j=m.ld*4,r=(Math.cbrt(k.V*UL*.2387)+Math.cbrt(m.V*UL*.2387))*.92;if(abs(a[i]-a[j])<r&&hypot(a[i]-a[j],a[i+1]-a[j+1])<r){const v=min(m.V,dt*m.V*8+.004);k.V+=v;m.V-=v;}} // drops that touch run together
      k.Vs=kd(k.Vs||0,k.V,dt,.11);}
    k.kick=(k.kick||0)*Math.exp(-dt*7);const dr=-.034*(k.Vs||0)+.10*k.kick*sin(S.t*60);
    for(const i of k.g){const s=c.st[i],p=s.to*ss(.05,.8,k.w)*.92,o=i*4;s.pull=kd(s.pull,p,dt,.25);s.droop=kd(s.droop,k.up?0:dr,dt,.06);if(abs(D[o]-s.pull)+abs(D[o+1]-k.w)+abs(D[o+2]-s.droop)>.0008){D[o]=s.pull;D[o+1]=k.w;D[o+2]=s.droop;ch=true;}}}
  if(ch){gl.bindBuffer(gl.ARRAY_BUFFER,c.wb);gl.bufferSubData(gl.ARRAY_BUFFER,0,D);memo[1]=memo[2]=memo[3]=null;}}
const fract_=x=>x-floor(x);
// lid edge as it stands now
const edJ=x=>{const u=lidU(x),L=F[SLOT.lid+1]||.478,b=S.blink;return cantY(x)-mix(fLoN(u)*L,(fLoN(u)-.150*bayJ(u))*.386+.02*bayJ(u),b);};
const fzJ=(x,y)=>{const r=hypot(x,y);let b=.60*ss(-.95,-3.2,x)-.50*ss(.70,3.1,x)+.22*ss(-.75,-1.8,y);const g=r<.86?sqrt(1.288-r*r):.7406-.4180*(1-exp(-(r-.86)*2.778));return g+b;};
// where the tips of a bunch hang; the graphics card works it out, one frame behind
function tipOf(k){const t=CR.tips;if(!t){const y=edJ(k.x)-.3;return [k.x,y,fzJ(k.x,y)+.2];}const i=k.ld*4;return [t[i],t[i+1],t[i+2]];}
// a point along the shaft of a lash: 0 at the root, 1 at the tip
function along_(i,s){const c=CR,n=c.LL.length,f=clamp(s,0,1)*5,j=min(4,floor(f)),u=f-j,a=(j*n+i)*4,b=a+n*4,t=c.sh;return [0,1,2].map(q=>mix(t[a+q],t[b+q],u));}
function tipSee(){const c=CR,n=c.LL.length;if(!c.tO){c.tO=fbo([tex(n,6,gl.RGBA32F,0,1)]);c.tV=vao([1,2,3].map(i=>[i,4,c.ib,0,12,(i-1)*4]).concat([[4,4,c.wb,0,4,0]]));c.tB=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,c.tB);gl.bufferData(gl.PIXEL_PACK_BUFFER,n*96,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);c.tT=new Float32Array(n*24);}
  if(c.tF){if(gl.clientWaitSync(c.tF,0,0)===gl.TIMEOUT_EXPIRED)return;gl.deleteSync(c.tF);c.tF=null;gl.bindBuffer(gl.PIXEL_PACK_BUFFER,c.tB);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,c.tT);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);c.sh=c.tT;c.tips=c.tT.subarray(n*20);}
  into(c.tO);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);use(P.ttip,{uN:n,uPass:0});gl.bindVertexArray(c.tV.v);gl.drawArraysInstanced(gl.POINTS,0,n,6);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,c.tB);gl.readPixels(0,0,n,6,gl.RGBA,gl.FLOAT,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);c.tF=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);}
function drops_(dt){const c=CR,g=817;for(let i=c.drops.length-1;i>=0;i--){const d=c.drops[i];d.t+=dt;d.vy-=g*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=(d.vz||0)*dt;if(d.vz&&d.z<fzJ(d.x,d.y)+.01&&d.y>TR_.Y0+.05){c.dabs.push([d.x,d.y,max(.012,.5*Math.cbrt(d.V*UL)),d.V*UL]);c.drops.splice(i,1);continue;}if(d.y<TR_.Y0-.5||abs(d.x)>3)c.drops.splice(i,1);}}
// what a closing lid does to the water: it squeezes the pool along the lid and over the edge, a little everywhere, most at the inner corner, some into the lashes. All of it comes out of the pool
function squeeze(vb,dt){const c=CR,T_=TR_,m=T_.mv||(T_.mv=[0,0,0,0]);
  if(S.blink>.30&&!c.sq&&vb>.5&&TR_.full){c.sq=1;const am=S.bl?S.bl.amp:1,sp=clamp(vb/13,.25,1.4),vol=max(0,c.pool-.7),hard=am*sp*ss(.4,5,vol+c.skin*.35);m[1]=random()*40;c.hard=hard;
    if(vol>.4&&c.act>0){const V=vol*(.06+.20*hard),n=1+floor(3.2*hard*(.6+.6*random())),w=[];let s=0;for(let i=0;i<n;i++)s+=w[i]=.25+random();
      for(let i=0;i<n;i++){const v=V*w[i]/s;c.em.push({x:c.tr[min(8,floor(9*random()**1.7))]+.03*(random()-.5),V:v,T:.09+.10*random(),t:0,d:.02+.05*random(),w:0,q:1});}}}
  if(S.blink<.15)c.sq=0;
  const on=c.sq&&vb>.5?1:0;m[0]=on?(c.hard||0)*clamp(vb/13,0,1.3):m[0]*Math.exp(-dt/.035);if(m[0]<.02)m[0]=0;m[2]=on&&S.blink>.35?.9*clamp(vb/13,0,1.2):0;}
// a blink on a full eye throws a little of it
function spray(){const c=CR;for(const k of c.cl)if(k.V>.7&&random()<.18&&c.tips){const p=tipOf(k);c.drops.push({x:p[0],y:p[1]-.03,z:p[2],vx:(random()-.5)*1.5,vy:-1,V:k.V*.9,t:0,s:random()});k.V*=.1;k.hang=0;k.kick=1.3;k.nd=(k.nd||0)+1;}if(c.pool<4)return;const n=floor(min(6,(c.pool-3)*1.6)*random()*c.I*1.4);for(let i=0;i<n;i++){const x=-1.1+2*random(),y=edJ(x)-.02,V=.004+.16*random()**4,a=-1.9+1.6*random();c.drops.push({x,y,z:fzJ(x,y)+.06,vx:cos(a)*(6+22*random()),vy:-4+16*random(),vz:-2-7*random(),V,t:0,s:random(),m:1});c.lost=(c.lost||0)+V;}}
function tears(dt){const T_=TR_,c=CR;if(!T_.n){tearInit();T_.Z=fbo([tex(T_.w,T_.h,gl.RGBA32F,0)]);into(T_.Z);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);T_.all=1;tearOn();tearBase();T_.all=0;}
  if(!T_.full){if(!S.awake||S.blink>.02)return; // the resting tear is poured once the lids are open
    tearBase();T_.all=1;for(let i=0;i<8;i++)tearStep(1/240,[[-.27,.42,.056*UL,0]],[0,0,0,0],6);T_.all=0;tearOn();tearLight(true);for(let i=0;i<40;i++)tearStep(1/240,[[-.27,.42,.009*UL,0]],[0,0,0,0],6);tearOn();tearLight(true);for(let i=0;i<24;i++){tearStep(1/240,[],[0,0,0,0],12);if(i%8===7)tearOn();}
    T_.all=1;relax(6);T_.all=0;tearOn();tearSee(true);tearLight(true);T_.on=T_.full=true;c.warm=1;}
  const mv=moved('tb',[F[SLOT.lid],F[SLOT.lid+1],F[SLOT.lid+2]*2,F[SLOT.gaze]*.35,F[SLOT.gaze+1]*.35],c.act>0?.0020:.0045);if(mv){const l=[F[SLOT.lid],F[SLOT.lid+1],F[SLOT.lid+2],0];if(T_.l0&&abs(l[1]-T_.l0[1])+abs(l[2]-T_.l0[2])>1e-4){if(c.act>0)tearOn();tp(P.tadv,T_.A[1],{tH:cur(),tB:T_.B.c[0],uL0:T_.l0});flip(T_.A);}T_.l0=l;tearBase();}
  const vb=(S.blink-(c.b1??S.blink))/max(dt,1e-4);c.b1=S.blink;squeeze(vb,dt);
  if(S.blink>.93&&c.lastB<=.93&&c.act>0){spray();cling();}if(S.blink>.8)c.shut=1;if(c.shut&&S.blink<.55){c.shut=0;S.film=1;}S.film=S.film>.01?S.film*Math.exp(-dt/.26):0;c.lastB=S.blink;stretch(dt);if(c.warm===1&&S.blink<.5){c.warm=2;c.fb=[{x:-5,hw:.01,g:1e9,s:0,b:0,r:0,m:0}];c.drops.push({x:-5,y:0,z:.5,vx:0,vy:0,V:.5,t:0,s:0});}T_.muc=kd(T_.muc||0,ss(.25,.6,c.I),dt,c.hold?4:14);if(T_.muc<.01)T_.muc=0;
  let n=0;if(c.act>0){T_.acc=min(T_.acc+dt,.025);n=floor(T_.acc*180+1e-6);T_.acc-=n/180;}else if(mv)n=2;
  if(S.z>12&&S.inP)n=0;const h=1/180;T_.dry=(T_.dry||0)+dt;let tick=false;if(T_.dry>.125&&(c.act>0||T_.film>0)){tick=true;if(!n)n=1;if(c.act>0)T_.film=45;else T_.film-=T_.dry;}
  let out=c.lost||0;c.lost=0;const wk=[-9,-9,-9,7];let nk=0; // a spill starts as a bulge on the brim, grows until the edge gives way, then rolls over the rim and out between the lashes
  for(let i=c.em.length-1;i>=0;i--){const e=c.em[i];if(e.d>0){e.d-=dt;continue;}if(!e.q&&e.t===0&&c.pool<2.2&&e.w<2){e.w+=dt;continue;}const a=ss(0,1,e.t/e.T);e.t+=dt;const s=e.t/e.T,b=ss(0,1,s),v=e.V*(b-a),y=edJ(e.x)+mix(.030,-.105,ss(.10,.80,s));out+=v;if(nk<3)wk[nk++]=e.x;c.dabs.unshift([e.x+.006*sin(s*9+e.x*40),y,e.q?.022:mix(.040,.034,s),v*UL]);if(e.t>=e.T)c.em.splice(i,1);}
  const fill=min(c.fill||0,dt*4.8);c.fill=(c.fill||0)-fill;if(c.fill<.01)c.fill=0;
  // the gland keeps the lid brimming and makes up for what has gone over
  c.fl=c.hold||c.fill>0?min(6,(c.fl||0)+dt):max(0,(c.fl||0)-dt*.6);const brim=c.hold?mix(2.6,5.8,ss(0,6,c.t)):0,q=max(0,(c.hold?clamp((brim-c.pool)*4,-60,20):0)+out/max(dt,1e-3)*(c.hold?1:.35)+fill/max(dt,1e-3));c.q=q;
  if(n){const b=new Float32Array(32);c.dabs.slice(0,8).forEach((e,j)=>b.set(e,j*4));tearOn(b);}
  for(let i=0;i<n;i++){const src=[],full=tick&&i===0;T_.all=full?1:0;
    {const w=ss(.5,3.4,c.fl||0),ks=mix(1,.34,w);if(q>0)src.push([-1.10,.065,q*ks*h*UL,0],...(T_.pn%4===0?[[-1.02+.80*w,.10+.45*w,q*(1-ks)*4*h*UL,0]]:[]));else if(c.low&&T_.pn%30===0)src.push([-.80+1.12*random(),.13,.60*30*h*UL,0]);T_.pn=(T_.pn||0)+1;} // tears arrive at the inner corner first and spread outward along the lid; the gland never quite stops
    const d=i?[]:c.dabs.splice(0,8),b=new Float32Array(32);d.forEach((e,j)=>b.set(e,j*4));
    tearStep(h,src,[.05*h*UL*(c.pool>.75?1:0),(c.hold||c.tapT>0?2.2e-4:1.4e-3)*h,full?T_.dry/42:0,(c.pool>.75?min(3.6,(c.pool-.55)*.20)*(c.hold?.2:1)*h/c.pool:0)+out/n/max(c.pool,2)],4,b,wk);if(full)T_.dry=0;T_.all=0;}
  if(LT.n||LT.was){if(LT.n)LT.put();LT.was=LT.n;tearOn();}
  if(n||mv||LT.n||LT.w2){LT.w2=LT.n;tearLight();tearSee(self.EYE_MANUAL===1);}if(c.act>0||c.cl.some(k=>k.V>.004||k.rn&&k.rn.length))tipSee();T_.bub=kd(T_.bub||0,ss(.35,.8,c.I)*.5*ss(3.6,6.5,c.pool),dt,c.hold?1.5:9);T_.shiver=clamp(c.I*1.2+S.speed*.05+(S.bl?.8:0),0,1.6)*(c.act>0?1:.15);T.skin.tWet=top_();T.skin.tOn=T_.On;}
// where the closed lids are wet, water joins them; how far it is stretched follows the gap
function cling(){const c=CR;c.fb=[];if(c.pool<2.8||S.bl&&S.bl.amp<.9)return;const n=1+floor(random()*2.4);for(let i=0;i<n;i++){const x=-.78+1.5*(i+random())/n;c.fb.push({x,hw:.07+.13*random(),g:.20+.26*random(),s:0,b:0,r:random(),m:0});}if(c.I>.3&&random()<.75)c.fb.push({x:-.85+.9*random(),hw:.010,g:.42+.34*random(),s:0,b:0,r:random(),m:1});}
function stretch(dt){const l=CR.fb;if(!l||!l.length)return;for(let i=l.length-1;i>=0;i--){const q=l[i],u=lidU(q.x),L=F[SLOT.lid]*fUpN(u)*(1-S.blink)+cantY(q.x)-(fLoN(u)-.150*bayJ(u))*.390*S.blink-edJ(q.x);q.s=max(q.s,L/q.g);if(S.blink<.6)q.s+=dt*(q.m?1.3:4);if(q.s>=1)q.b+=dt/(q.m?.11:.06);if(q.b>=1)l.splice(i,1);}}
function lidFilm(to){const l=CR.fb;if(!l||!l.length||S.blink>.985)return;const A=new Float32Array(64);l.slice(0,8).forEach((q,i)=>A.set([q.x,q.hw,q.s,q.r,q.b,q.m,0,0],i*8));if(!BD.f){BD.f=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,BD.f);gl.bufferData(gl.ARRAY_BUFFER,256,gl.DYNAMIC_DRAW);BD.g=vao([[0,4,BD.f,1,8,0],[1,4,BD.f,1,8,4]]);}
  gl.bindBuffer(gl.ARRAY_BUFFER,BD.f);gl.bufferSubData(gl.ARRAY_BUFFER,0,A);into(to);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);use(P.lidf,{tS:RT.wa.c[0],tEnv:T.env,uDm:DM()});gl.bindVertexArray(BD.g.v);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,min(8,l.length));gl.disable(gl.BLEND);}
const BD={n:0,b:null,v:null,a:new Float32Array(8*160)};
function beads(to){const c=CR,A=BD.a;let n=0;const put=(x,y,z,V,len,neck,al,s)=>{if(n>=160)return;A.set([x,y,z,Math.cbrt(V*UL*3/(4*PI)),len,neck,al,s],n*8);n++;};
  const L=S.key,list=[];
  for(const k of c.cl){if((k.Vs||0)>.012){const p=tipOf(k),V=k.Vs,f=clamp(V/(k.cap||2),0,1),r=Math.cbrt(V*UL*.2387);list.push([p[0],p[1]-r*(.35+.35*f),p[2],V,1.08+.42*f*f,.25+.50*f,ss(.012,.05,V),fract_(k.x*7.3),r]);}
    if(k.rn&&c.sh)for(const q of k.rn){const V=q.V*(.25+.75*ss(0,.45,q.a)),p=along_(k.ld,q.s),r=Math.cbrt(V*UL*.2387);list.push([p[0],p[1]-r*.25,p[2]+r*.35,V,1.30,.35,ss(0,.22,q.a),q.q,r]);}}
  for(const d of c.drops){const r=Math.cbrt(d.V*UL*.2387),st=min(4.5,1+max(0,abs(d.vy)-3)*.0026/r);list.push([d.x,d.y,d.z,d.V,st,0,1/Math.sqrt(st),d.s,r]);}
  for(const q of list){const h=q[2]-fzJ(q[0],q[1])-.01;if(h<0||q[8]<.012)continue;const t=h/max(L[2],.3),x=q[0]-L[0]*t,y=q[1]-L[1]*t,R=q[8]*(1.25+h*1.6);put(x,y,fzJ(x,y)+.01,4/3*PI*R*R*R/UL,0,0,q[6]*q[6]*min(1,q[8]*q[8]/(R*R)*2.2)*.8,0);}
  for(const q of list)put(...q.slice(0,8));
  if(!n)return;if(!BD.b){BD.b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,BD.b);gl.bufferData(gl.ARRAY_BUFFER,A.byteLength,gl.DYNAMIC_DRAW);BD.v=vao([[0,4,BD.b,1,8,0],[1,4,BD.b,1,8,4]]);}
  gl.bindBuffer(gl.ARRAY_BUFFER,BD.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,A.subarray(0,n*8));into(to);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);use(P.bead,{tS:RT.wa.c[0],tEnv:T.env,uDm:DM(),uEn:[1,0,1,0]});gl.bindVertexArray(BD.v.v);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);gl.disable(gl.BLEND);}

// ---------- one drop ----------
// A tap of C lets go of a single fat tear. It is not left to the flow: it swells on the lid, wobbles, thinks about it, and makes its slow way down the cheek, while the eye looks after it.
const FS_TLONE=TWAT+`uniform vec4 uA[4],uB[4];uniform int uN;out vec4 o; // uA: x, y, radius, how far it is stretched. uB: where its track starts, seed, how wet the track still is, thickness
float path(float y,float y0,float s){return (1.-exp(-max(y0-y,0.)*6.))*(.038*sin(y*5.1+s)+.015*sin(y*13.7+s*2.3));}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 h=H(c);vec2 p=wp(c);float id=Bs(c).w;
  if(id>.5)for(int i=0;i<uN;i++){vec4 A=uA[i],B=uB[i];float x0=A.x-path(A.y,B.x,B.y);
    if(A.z>0.&&(id<2.5||id>4.5)){vec2 d=(p-A.xy)/A.z;float k=sqrt(A.w);d=vec2(d.x*k,d.y/k);float up=max(d.y,0.);d.x*=1.+.55*up*smoothstep(.95,1.5,A.w)+.10*up;d.y*=d.y>0.?.86:1.04;d+=.035*vec2(vn(p*31.+B.y)-.5,vn(p*31.+B.y+7.)-.5);
      float q=dot(d,d);if(q<1.){h.x=max(h.x,B.w*pow(1.-q,.60)*(1.-.14*d.y));h.z=1.;}}
    if(B.z>.01&&p.y>A.y&&p.y<B.x){float w=.021*(.55+.9*vn(vec2(p.y*17.,B.y)))*(.6+.4*B.z),e=(p.x-x0-path(p.y,B.x,B.y))/w,g=vn(vec2(p.y*23.+B.y,3.)),t=max(1.-e*e,0.);
      if(t>0.&&g>.62*(1.-B.z)+.12){h.x=max(h.x,(.0036+.0085*smoothstep(.70,.92,g))*B.z*t);h.z=1.;}}}
  o=h;}`;
const LT={l:[],n:0,vol:0,look:null,lk:0,down:0,
  add(){const L=this.l;if(L.filter(d=>!d.gone).length>=4)return;const at=[-.30,.10,-.56,.34],x0=at.find(x=>!L.some(d=>!d.gone&&d.ph<2&&abs(d.x0-x)<.2))??at[0];if(L.length>=4)L.splice(L.findIndex(d=>d.gone),1);
    L.push({x0:x0+(random()-.5)*.06,s:random()*6.28,t:0,ph:0,x:x0,y:0,y0:9,v:0,st:1,sv:0,r:0,R:.112+.016*random(),tr:0,wait:0,go:0,run:0,stop:[.10+.05*random(),.30+.10*random(),.56+.12*random()],gone:0});S.last=S.t;S.nextBlink=max(S.nextBlink,S.t+3);},
  path(y,y0,s){return (1-exp(-max(y0-y,0)*6))*(.038*sin(y*5.1+s)+.015*sin(y*13.7+s*2.3));},
  // where the picture ends, so the drop is only let go of once nobody can see it
  floor(){return max(TR_.Y0+.06,viewY()+(S.z>1.05?0:S.pan[1])-frameH(W/max(H,1))*1.04);},
  step(dt){const L=this.l;let lead=null;
    for(let i=L.length-1;i>=0;i--){const d=L[i];d.t+=dt;
      if(d.gone){d.gone+=dt;d.tr=max(0,1-d.gone/7);d.r=0;if(d.tr<=0)L.splice(i,1);continue;}
      const e=edJ(d.x0);
      if(d.ph===0){const g=ss(0,1.8,d.t);d.r=d.R*(.30+.70*g);d.y=e+mix(.030,-.030,g*g);d.y0=e-.045;d.st=mix(.80,.98,g);d.st+=.045*g*sin(d.t*11)*exp(-abs(d.t-1.7)*1.6);if(d.t>1.9){d.ph=1;d.t=0;d.sv=1.6;}}
      else if(d.ph===1){const g=ss(0,1.25,d.t);d.y=e-.030-.115*g*g;d.y0=e-.045;d.sv+=((1.30-d.st)*150-d.sv*6)*dt;d.st+=d.sv*dt;d.tr=g*.8;if(d.t>1.25){d.ph=2;d.t=0;d.ys=d.y;d.wait=.45;d.sv-=1.5;}}
      else{ // it stops, quivers, changes its mind, slips a little faster, and slows down again
        const went=d.ys-d.y;if(d.stop.length&&went>d.stop[0]){d.stop.shift();d.wait=.65+.75*random();d.sv-=2.4;}
        if(d.wait>0){d.wait-=dt;if(d.wait<=0){d.go=.38;d.sv+=1.3;}}d.go=max(0,d.go-dt);
        const to=d.wait>0?.003:d.go>0?.34:.105;d.v=kd(d.v,to,dt,d.wait>0?.05:.12);d.y-=d.v*dt;
        d.sv+=((1.08+1.15*d.v+(d.wait>0?.05*sin(S.t*23)*min(1,d.wait*2):0)-d.st)*190-d.sv*6.5)*dt;d.st=clamp(d.st+d.sv*dt,.74,1.65);d.tr=1;d.r=max(d.R*.80,d.r-dt*.0014);
        if(d.y<this.floor()-d.r*1.3){d.gone=1e-3;AU.plip?.();this.end=S.t;if(!L.some(o=>!o.gone)){S.nextBlink=S.t+4;FX.again.push([S.t+.30,{close:.07,hold:.05,open:.20}],[S.t+.72,{close:.06,open:.18}]);}}}
      d.x=d.x0+this.path(d.y,d.y0,d.s);if(!d.gone&&(!lead||d.y<lead.y))lead=d;}
    this.n=L.length;this.vol=L.reduce((s,d)=>s+(d.r>0?2.0*d.r**3*.60/UL:0),0);const on=lead&&lead.t>(lead.ph?0:1.1);this.lk=kd(this.lk,on?1:0,dt,.18);if(lead)this.look=[lead.x,lead.y];
    if(lead){S.last=S.t;S.nextBlink=max(S.nextBlink,S.t+.6);}},
  put(){const T_=TR_;if(!T_.X)T_.X=fbo([tex(T_.w,T_.h,gl.RGBA32F,0)]);const a=new Float32Array(16),b=new Float32Array(16);this.l.forEach((d,i)=>{a.set([d.x,d.gone?-9:d.y,d.r,d.st],i*4);b.set([d.y0,d.s,d.tr,d.r*.66],i*4);if(d.gone){a[i*4]=d.x;a[i*4+1]=d.y;}});tp(P.tlone,T_.X,{tH:cur(),tB:T_.B.c[0],uA:a,uB:b,uN:this.n});}};
// the water as it is drawn: what flows, and the lone drop on top of it
const top_=()=>LT.n&&TR_.X?TR_.X.c[0]:cur();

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
    [420,.05,1.04,.0130,.10,.24,.055,-.06,.20,.42],[1300,.04,1.04,.0063,.16,.34,.050,-.02,.30,.46],[260,.12,0,.0050,.20,.40,0,.06,.21,.34,1],[2300,.03,1.03,.0038,.26,.46,.042,.02,.50,.50],
    [2900,.10,1.02,.0027,.38,.62,.024,.06,.60,.52],[1900,.18,1.00,.0032,.48,.74,.024,.10,.50,.55],[820,.22,.96,.0042,.58,.86,.027,.14,.44,.60],[210,.24,.86,.0060,.68,.92,.032,.18,.30,.55],
    [1400,-.01,.34,.0036,.30,.52,.016,.0,.10,.50],[2300,-.01,.33,.0020,.42,.66,.014,.05,.12,.55],[600,.0,.36,.0027,.54,.78,.018,.10,.14,.60]];
  const ns=clamp(Math.ceil((min(rr[1],1.05)-max(rr[0],0))*(um<9?430:170)),26,um<9?300:149),deep=um<1.2,jobs=[],step=(f,c)=>{f.cost=c;jobs.push(f);};for(const h of [0,1]){const f=h?fH:fC,op=()=>{gl.enable(gl.BLEND);gl.blendEquation(h?gl.MAX:gl.FUNC_ADD);gl.blendFunc(gl.ONE,h?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);},U=IT.U;
    step(()=>{into(f);gl.disable(gl.BLEND);use(P.irisBg,{...U,uQ:q,uKind:[h,1]});quad();},1*mp);
    for(let i=0;i<L.length;i++)step(()=>{into(f);op();gl.bindVertexArray(emptyVAO);for(const [cnt,r0,r1,w,h0,h1,wan,b,j,o,k] of L.slice(i,i+1)){use(P.iris,{...U,uQ:q,uRr:rr,uUm:um,uRes2:[f.w,f.h,0,0],uC2:ns,uKind:[h,o],uA:[cnt,r0,r1,w],uB:[h0,h1,wan,b],uC:[j,k||0]});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*ns+2,cnt);}gl.blendEquation(gl.FUNC_ADD);gl.disable(gl.BLEND);},.4+L[i][0]*L[i][3]*.8*mp);}
  return jobs;}
let mSleeve,mSleeveLo,mNear,mChair,mLash,mFuzz,mLashMid,mLashHi,mFuzzHi;
const THEME={presets:IRIS.length,seed:41.7,axis:[-.085,.0],retBox:()=>({x:S.rb[0],y:S.rb[1],hx:S.rb[2]*1.09,hy:S.rb[3]*1.09}),frame:.92,dof:12,clickLight:true,key:[-.46,.50,.80],
  keyI:s=>3.0*(1+1.30*s.lamp)*(1+(calm?0:.03)*sin(s.t*.23)),keyC:()=>[1.,.992,.975],curI:s=>.34*(1+.9*s.lamp),curC:()=>[1.,.74,.50],
  programs:()=>({env:prog(VS_QUAD,FS_ENV),irisBg:prog(VS_QUAD,FS_IRISBG),iris:prog(VS_IRIS,FS_IRIS),irisN:prog(VS_QUAD,FS_IRISN),vein:prog(VS_VEIN,FS_VEIN),veinW:prog(VS_VEINW,FS_VEINW),conj:prog(VS_QUAD,FS_CONJ),tube:prog(VS_TUBE,FS_TUBE),flow:prog(VS_TUBE,FS_FLOW),capT:prog(VS_CAPT,FS_CAPT),lane:prog(VS_LANE,FS_LANE),capC:prog(VS_CAPC,FS_LANE),lum:prog(VS_LUM,FS_LUM),ret:prog(VS_QUAD,FS_RET),deep:prog(VS_QUAD,FS_DEEP),tbs:prog(VS_SKIN,FS_TBS),tbg:prog(VS_GLOBE,FS_TBG),tbf:prog(VS_FLOOR,FS_TBF),tlip:prog(VS_QUAD,FS_TLIP),tfix:prog(VS_QUAD,FS_TFIX),tpre:prog(VS_TQ,FS_TPRE),tblur:prog(VS_TQ,FS_TBLUR),tvel:prog(VS_TQ,FS_TVEL),tdsp:prog(VS_TQ,FS_TDSP),tmov:prog(VS_TQ,FS_TMOV),tadv:prog(VS_TQ,FS_TADV),tlam:prog(VS_TQ,FS_TLAM),tlb:prog(VS_TQ,FS_TLB),trel:prog(VS_TQ,FS_TREL),tone:prog(VS_QUAD,FS_TONE),tlone:prog(VS_QUAD,FS_TLONE),tcau:prog(VS_TCAU,FS_TCAU),tcab:prog(VS_TQ,FS_TCAB),water:prog(VS_QUAD,'/*fast*/'+LIGHT+FS_WATER),tsee:prog(VS_QUAD,FS_TSEE),tsur:prog(VS_TQ,FS_TSUR),tsum:prog(VS_TQ,FS_TSUM),tgrd:prog(VS_TQ,FS_TGRD),ton:prog(VS_QUAD,FS_TON),ttip:prog(VS_TIP,FS_TIP),lidf:prog(VS_LIDF,LIGHT+FS_LIDF),bead:prog(VS_BEAD,'/*fast*/'+LIGHT+FS_BEAD),fur:prog(VS_FUR,FS_FUR),pit:prog(VS_PIT,FS_PIT),
    skinH:prog(VS_QUAD,FS_SKINH),skinN:prog(VS_QUAD,FS_SKINN),fund:prog(VS_QUAD,FS_FUND),fuzz:prog(VS_FUZZ,LIGHT+FS_FUZZ),chair:prog(VS_CHAIR,LIGHT+FS_FUZZ),sleeve:prog(VS_SLEEVE,LIGHT+FS_SKIN),loose:prog(VS_LOOSE,'#define LOOSE\n'+LIGHT+FS_LASH),sLoose:prog(VS_LOOSE,'void main(){}'),mcam:prog(VS_QUAD,FS_MCAM),pSkin:prog(VS_SKIN,FS_PROBE),pGlobe:prog(VS_GLOBE,'#define PROBE\n'+LIGHT+FS_GLOBE)}),
  bakes(){
    const n=Q.skin,drop=(...x)=>x.forEach(t=>gl.deleteTexture(t.t)),blendMax=on=>{if(on){gl.enable(gl.BLEND);gl.blendEquation(gl.MAX);gl.blendFunc(gl.ONE,gl.ONE);}else{gl.blendEquation(gl.FUNC_ADD);gl.disable(gl.BLEND);}};
    const veins=(sets,size,s)=>{const t=tex(size,size,gl.RGBA8,1),f=fbo([t]);into(f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);blendMax(1);
      for(const [p,m,b] of sets){if(b===0)continue;const r=ribbons(p,(b||0)*1.75/s/size*(s>.9?.6:1));use(P.vein,{uM:m,uS:s});gl.bindVertexArray(r.v);gl.drawArrays(gl.TRIANGLES,0,r.n);gl.deleteBuffer(r.b);gl.deleteVertexArray(r.v);}
      blendMax(0);mips(t);gl.deleteFramebuffer(f.f);return t;};
    const strokes=(t,sets)=>{into(fbo([t]));gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);blendMax(1);gl.bindVertexArray(emptyVAO);for(const [c,off,jit,w,d,l,reg] of sets){use(P.fur,{uF:[c,off,jit,THEME.seed+off*3+w*900],uW1:[w,d,l,reg]});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,42,c);}blendMax(0);};
    let vs,tF,tC;const R=rng(77),LL=lashes(21),pores=[],pit=[],fold=x=>crJ(x)-gapU(x);
    // pores: sparse and tiny on the lids, larger toward brow, nose and cheek; every lash has its follicle
    for(let i=0;i<17000;i++){const x=(R()-.5)*4.4,y=(R()-.5)*4.4,L=lidNear(x,y);if(R()>mix(.62,.16,L)||y>upB(x)-.05&&y<upB(x)+.09||y<loB(x)+.05&&y>loB(x)-.08&&abs(x+.2)<1.3)continue;
      const z=mix(.0022+.0044*R()*R(),.0013+.0013*R(),L)*(1+.35*ss(-.9,-1.9,x)+.25*ss(.6,1.4,y));pit.push([x,y,z,0,z*mix(.33,.28,L),z*.025,0,R()*6.28]);pores.push([x,y,L]);}
    for(const l of LL){const s=l[1],e=(s>0?.036:.046)+l[2];pit.push([l[0],s>0?upB(l[0])+e:loB(l[0])-e,l[8]*2.6,0,e>.072?1.02:1.36,l[8]*.42,2,R()*6.28]);}
    for(let i=0;i<9;i++){const x=(R()-.5)*3.6,y=(R()-.5)*1.7;if(lidNear(x,y)<.5)pit.push([x,y,.008+.009*R(),0,.0,.0032,1,R()*6]);}
    const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(pit.flat()),gl.STATIC_DRAW);const pv=vao([[0,4,pb,1,8,0],[1,4,pb,1,8,4]]);
    const pits=(f,q)=>{into(f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);use(P.pit,{uQ:q});gl.bindVertexArray(pv.v);gl.drawArraysInstanced(gl.TRIANGLES,0,6,pit.length);gl.disable(gl.BLEND);};
    const CF=440,cells=r=>{const x=r.x*CF,y=r.y*CF;return [floor(x),floor(y),x-floor(x),y-floor(y)];};
    return [
      ()=>{T.env=tex(Q.env,Q.env,gl.RGBA16F,1);into(fbo([T.env]));use(P.env,{});quad();mips(T.env);T.mir=tex(Q.mir,Q.mir,gl.RGBA16F,1);T.mirF=fbo([T.mir],tex(Q.mir,Q.mir,gl.DEPTH_COMPONENT24,0,1));},
      ()=>{const sv=scleraVessels(17);T.eye={tVe:veins(sv,Q.vein,1/1.75)};
        // sharp maps for the eyeball share two stacks: detail (16 bit) and colour (8 bit); flow needs full precision
        const {w,h,N,A,G,V}=fit(Q.wing,(w,h)=>({N:texArr(w,h,6,gl.RGBA16F),A:texArr(w,h,4,gl.RGBA8),V:texArr(w>>1,h>>1,4,gl.RGBA16F),G:texArr(w>>1,h>>1,2,F32L?gl.RGBA32F:gl.RGBA16F)}));Object.assign(T.eye,{tGN:N,tGA:A});
        const fV=[0,1].map(i=>layer([A,i])),fF=[0,1].map(i=>layer([G,i])),fD=[0,1].map(i=>layer([N,i])),fT=[0,1].map(i=>layer([V,i],[V,2+i])),fR=[0,1].map(i=>layer([N,i],[N,2+i]));
        const white=pathTex(sv.map(([p,m,b],i)=>[p,m,[1,0,3,5][i]]),.0034),sL=white.L;T.white=white;
        const part=(f,r)=>{into(f);gl.viewport(0,0,f.w*r.s,f.h*r.s);};
        const add=on=>{if(on){gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);}else gl.disable(gl.BLEND);};
        const blood=(list,r,tx,ly)=>()=>{part(fV[ly],r);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
          ribWin(list,r,tx,(p,n)=>{part(fV[ly],r);blendMax(1);use(P.veinW,{uM:p.m.map(x=>x*(p.g===5?ss(.30,.13,r.hx):1)),uKind:0});gl.drawArrays(gl.TRIANGLES,0,n);blendMax(0);});};
        // tubes of the retina: added up as a field, so every junction is one continuous surface
        const tubes=(ft,ff,r,tx,q)=>[()=>{part(ft,r);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);if(ff){part(ff,r);gl.clear(gl.COLOR_BUFFER_BIT);}
            ribWin(T.ret.L,q,tx,(p,n)=>{part(ft,r);add(1);use(P.tube,{uM:[0,0,0,0],uG:p.g<2?p.g:2});gl.drawArrays(gl.TRIANGLES,0,n);add(0);if(ff&&p.g<2){part(ff,r);use(P.flow,{uM:[0,p.sp<0?-1:1,0,0]});gl.drawArrays(gl.TRIANGLES,0,n);}},1.5,0);},
          ()=>{part(ft,r);add(1);const R=capRange(q,1.5),sg=q.hx>.3?5:q.hx>.05?10:26;use(P.capT,{tNo:T.ret.M.tn,tEd:T.ret.M.te,uR:[R[0],R[1],R[2],sg],uQ:[q.x,q.y,q.hx,q.hy],uTx:tx});gl.bindVertexArray(emptyVAO);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*sg+6,R[2]*R[3]*3);add(0);}];
        addWin('E',1,w,h,1/Q.vein,(r,ly)=>{const um=r.tx*42000;return [blood(sL,{x:(r.x-.5)*3.5,y:(r.y-.5)*3.5,hx:r.hx*3.5,hy:r.hy*3.5,s:r.s},r.tx*3.5,ly),...tiled(w*r.s,h*r.s,r.s<1?3:6,r.s<1?2:4,r.s<1?1.1:1.2,()=>{part(fD[ly],r);use(P.conj,{uQ:[r.x,r.y,r.hx,r.hy],uUm:um,uTexN:[w*r.s,h*r.s]});})];});
        {const f=fundusVessels(3),{L,t}=pathTex(f.sets,.0028);T.ret={L,t,M:f.M,tGN:N,tGV:V,tGF:G};}
        {const n=Q.fund||2048,m=n>>1,q={x:0,y:0,hx:1,hy:1},b0=tex(n,n,gl.RGBA16F,1),f0=tex(n,n,gl.RGBA16F,1),v0=tex(m,m,gl.RGBA16F,1),v1=tex(m,m,gl.RGBA16F,1);
          for(const j of tubes({...fbo([v0,v1])},null,{s:1},2/m,q))j();mips(v0);mips(v1);into(fbo([b0,f0]));use(P.fund,{uQ:[0,0,1,1],uUm:24000/n,uWin:0});quadT(n,n,Q.hq?6:3);mips(b0);mips(f0);Object.assign(T.ret,{tB0:b0,tF0:f0,tV0:v0,tV1:v1});}
        addWin('R',3,w,h,2/(Q.fund||2048),(r,ly)=>{const um=r.tx*12000;return [...tubes(fT[ly],fF[ly],r,r.tx*2,r),...tiled(w*r.s,h*r.s,r.s<1?6:10,r.s<1?3:6,1.5,()=>{part(fR[ly],r);use(P.fund,{uQ:[r.x,r.y,r.hx,r.hy],uUm:um,uWin:1});})];});
        const tmp=[1,2].map(k=>{const W=w/k,H_=h/k,wC=tex(W,H_,gl.RGBA8,0),wH=tex(W,H_,F32B?gl.R32F:gl.R16F,1);return {w:W,h:H_,wC,wH,fC:fbo([wC]),fH:fbo([wH])};}),fI=[0,1].map(i=>layer([N,4+i],[A,2+i]));
        addWin('I',2,w,h,1/Q.iris,(r,ly)=>{const c=[2*r.x-1,2*r.y-1],q=[...c,2*r.hx,2*r.hy],dx=max(abs(c[0])-q[2],0),dy=max(abs(c[1])-q[3],0),far=hypot(abs(c[0])+q[2],abs(c[1])+q[3]),um=2*r.tx*5000,t=tmp[r.s<1?1:0],mp=t.w*t.h/15.7e6,near=hypot(dx,dy),half=near<.03?9:Math.atan(hypot(q[2],q[3])/max(hypot(...c),.05))+.42+.05/near;
          const jobs=irisJobs(t.fC,t.fH,q,[(near-.2)/.8-.02,(far-.2)/.8+.02,atan2(c[1],c[0]),half],um);
          return [...jobs,()=>mips(t.wH),...tiled(t.w,t.h,r.s<1?3:5,r.s<1?2:3,(r.s<1?2.3:1.4)*mp,()=>{into(fI[ly]);gl.viewport(0,0,t.w,t.h);use(P.irisN,{...IT.U,uQ:q,uUm:um,tH:t.wH,tC:t.wC});})];});},
      ()=>{vs=veins(skinVessels(5),n>>1,2/4.4);},
      ()=>{tF=tex(n,n,gl.R16F,0);const k=.0034; // half width, depth, length
        strokes(tF,[[24000,0,1.15,.0019,k*.27,.095,0],[15000,1.02,.95,.0018,k*.23,.075,0],[15000,-1.02,.95,.0018,k*.23,.075,0],
          [44000,0,.70,.0016,k*.40,.110,1],[22000,1.57,.7,.0014,k*.29,.058,1]]);},
      ()=>{tC=tex(n>>1,n>>1,gl.R16F,0);strokes(tC,[[640,0,.17,.0040,.0031,.42,1],[60,0,.35,.0080,.0009,.52,0],[520,0,.50,.0032,.0009,.19,0]]);},
      ()=>{const q=[0,0,2.2,2.2],tx=4.4/n,tP=tex(n,n,gl.RGBA16F,0),tH=tex(n,n,gl.R32F,1),tX=tex(n,n,gl.RGBA8,0);pits(fbo([tP]),q);into(fbo([tH,tX]));use(P.skinH,{tF,tC,tP,uQ:q,uTx:tx,uCl:[0,0,0,0]});quadT(n,n,Q.hq?8:4);mips(tH);
        const N=tex(n,n,gl.RGBA16F,1,0,2),a=tex(n,n,gl.RGBA8,1,0,2);into(fbo([N,a]));use(P.skinN,{tH,tX,tV:vs,tP,uQ:q,uTx:tx});quadT(n,n,Q.hq?8:4);mips(N);mips(a);drop(tH,tX,tP);
        T.skin={tN:N,tA:a};
        // the same drawing again, for a small piece at a time
        const {w,h,wP,wH,wX,wP2,wH2,wX2,wn,wa}=fit(Q.win,(w,h)=>({wP:tex(w>>1,h>>1,gl.RGBA16F,0),wH:tex(w,h,gl.R32F,1),wX:tex(w,h,gl.RGBA8,0),wP2:tex(w>>2,h>>2,gl.RGBA16F,0),wH2:tex(w>>1,h>>1,gl.R32F,1),wX2:tex(w>>1,h>>1,gl.RGBA8,0),wn:texArr(w,h,2,gl.RGBA16F),wa:texArr(w,h,2,gl.RGBA8)})),tmp=[[wP,wH,wX],[wP2,wH2,wX2]].map(([P,H,X])=>({P,H,X,w:H.w,h:H.h,fP:fbo([P]),fH:fbo([H,X])}));T.skin.tWN=wn;T.skin.tWA=wa;const fN=[0,1].map(i=>layer([T.skin.tWN,i],[T.skin.tWA,i]));
        addWin('S',0,w,h,4.4/n,(r,ly)=>{const d=r.s<1,t=tmp[d?1:0],q=[r.x,r.y,r.hx,r.hy],u={tF,tC,tP:t.P,uQ:q,uTx:r.tx,uCl:cells(r)};return [()=>pits(t.fP,q),...tiled(t.w,t.h,d?4:8,d?3:5,1.4,()=>{into(t.fH);use(P.skinH,u);}),()=>mips(t.H),...tiled(t.w,t.h,d?2:4,d?1:2,1,()=>{into(fN[ly]);gl.viewport(0,0,t.w,t.h);use(P.skinN,{tH:t.H,tX:t.X,tV:vs,tP:t.P,uQ:q,uTx:r.tx});})];});},
      ()=>{const f=[]; // vellus hair rises out of some of the pores
        for(const [x,y,L] of pores){if(R()>.42||abs(x)>2.15)continue;let s,b;if(y>fold(x)+.02){s=1;const t=(y-fold(x))/(2.7-crJ(x));b=(-.25+sqrt(.0625+3*t))/1.5;}else if(y>upB(x)){if(abs(x+.2)>1.1)continue;s=0;b=y-upB(x);}else{s=2;const e=loB(x)-y;if(e<.10)continue;const t=(e-.056)/(2.7+loB(x)-.056);b=.22+.78*(-.3+sqrt(.09+2.8*t))/1.4;}
          const dn=s===2?-1:1,a=(x>-.15?0:PI)+(x>-.15?1:-1)*dn*(.35+.7*R())*(s===1?.6:1);f.push([x,b,s,(.035+.075*R()*R())*mix(1,.6,L),a+(R()-.5)*.5,.35+.5*R(),R()*6.28,R(),0,0,0,0]);}
        {const c=[];for(let i=0;i<11;i++){const a=R()*6.28,r=.15+.62*sqrt(R());c.push([cos(a)*r,sin(a)*r,(R()-.5)*2.4+(cos(a)<0?PI:0)*.7+.4,.022+.040*R(),.6+.8*R(),R()*6.28,.35+.6*R(),0,0,0,0,0]);}mChair=hairMesh(c,14);}mFuzz=hairMesh(f,6);mFuzzHi=hairMesh(f,24);CR.lash(LL);const wb=CR.wb;mLash=hairMesh(LL,26,wb);CR.ib=mLash.ib;mLashMid=tubeMesh(LL,Q.hq?34:26,Q.hq?8:6,wb);mLashHi=tubeMesh(LL,76,22,wb);mSleeve=tubeMesh(LL,16,24,wb);mSleeveLo=tubeMesh(LL,8,9,wb);
          {const bufs=[0,1].map(i=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,LL.length*(i?16:48),gl.DYNAMIC_DRAW);return b;}),n=LL.length;
            mNear={bufs,LL,n,a:new Float32Array(n*12),w:new Float32Array(n*4),lx:nearMesh(260,96,0,bufs),lr:nearMesh(76,22,NEAR,bufs),sx:nearMesh(72,160,0,bufs),sr:nearMesh(16,24,NEAR,bufs)};}}];
  },
  iris(i,seed){
    const c=IRIS[i],R=rng(floor(seed*977)),n=Q.iris;
    if(!IT.h){IT.c=tex(n,n,gl.RGBA8,0);IT.h=tex(n,n,gl.R16F,1);IT.fc=fbo([IT.c]);IT.fh=fbo([IT.h]);IT.n=tex(n,n,gl.RGBA16F,1);IT.a=tex(n,n,gl.RGBA8,1);IT.g=fbo([IT.n,IT.a]);}
    // crypts crowd one or two sectors and vary from pinholes to wide lozenges
    const cr=new Float32Array(120),s0=R()*6.28;for(let k=0;k<30;k++){const near=k<13,r=near?.33+.17*R():.55+.27*R(),big=R();cr.set([s0+(R()<.6?(R()-.5)*3.4:R()*6.283),r,near?.010+.050*big*big*big:.005+.018*R(),near?.05+.13*R():.05+.08*R()],k*4);}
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
    plip(){tone(480,1050,.075,.11);setTimeout(()=>tone(760,1500,.05,.05),75);},
    beat(){const v=.16+.5*S.irr+.22*S.hold;tone(62,38,.13,v);setTimeout(()=>tone(54,34,.12,v*.6),150);},
    blink(){THEME.sBlink(tone,hiss);},move(e){THEME.sMove(tone,hiss,e);},poke(){THEME.sPoke(tone,hiss);},change(){THEME.sChange(tone,hiss);}};
})();

// ---------- the editor: hidden until E is pressed; everything it sets lives in the address, so a link is a saved eye ----------
const ED=(()=>{
  const D={p:0,seed:0,outer:'',inner:'',ring:.34,pupil:0,second:'#7fa8c9',amount:0,where:140,width:80,middle:0,yellow:0,red:0,age:0,skin:0,flush:1,length:1,curl:0,thick:1,many:1,lashcol:'#6b3f22',tint:0,mascara:0,shade:'#8c5648',shadow:0,shimmer:0,line:'#0f0c0c',liner:0,wing:0,under:0,lens:'#3f86c8',lensamt:0,edge:0,lx:0,ly:0};
  // what each slider may be: least, most
  const R={p:[0,6],seed:[0,999],ring:[.18,.62],pupil:[-.06,.10],amount:[0,1],where:[0,360],width:[10,180],middle:[0,1],yellow:[0,1],red:[0,1],age:[0,1],skin:[-.10,1.5],flush:[.35,1.9],length:[.3,1.6],curl:[-.7,.8],thick:[.6,1.8],many:[.05,1],tint:[0,1],mascara:[0,1],shadow:[0,1],shimmer:[0,1],liner:[0,1],wing:[0,1],under:[0,1],lensamt:[0,1],edge:[0,1],lx:[-1,1],ly:[-1,1]};
  const PLACE=[['Iris',[['p','Color',IRIS.map(i=>i.n)],['outer','Outer color'],['inner','Inner color'],['ring','Inner ring size'],['pupil','Pupil size'],['seed','New pattern',1]]],
    ['Second iris color',[['second','Color'],['amount','Strength'],['where','Where'],['width','How wide'],['middle','Only near the pupil']]],
    ['Eye',[['age','Age'],['red','Redness'],['yellow','Yellowing']]],['Skin',[['skin','Skin tone'],['flush','Pinkness']]],
    ['Lashes',[['length','Length'],['curl','Curl'],['thick','Thickness'],['many','How many'],['lashcol','Color'],['tint','Color strength'],['mascara','Mascara']]],
    ['Makeup',[['shade','Eyeshadow'],['shadow','Shadow strength'],['shimmer','Shimmer'],['line','Eyeliner'],['liner','Liner thickness'],['wing','Wing'],['under','Under the eye']]],
    ['Contact lens',[['lens','Color'],['lensamt','Color strength'],['edge','Visible edge']]]];
  const v={...D},u=new Float32Array(40),t=new Float32Array(40),hex=/^#[0-9a-f]{6}$/i,rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),lin=h=>rgb(h).map(x=>Math.pow(x,2.2));
  const goal=()=>{const a=v.age,gr=ss(.45,1,a)*.75,lc=lin(v.lashcol).map((x,i)=>mix(x*.55,[.30,.285,.27][i],gr));t.set([v.skin,v.flush,a,0,...lin(v.shade),v.shadow,...lin(v.line).map(x=>x*.8),v.liner,v.liner>0?v.wing:0,v.mascara,v.shimmer,v.under,v.length*(1-.20*a),v.curl-.15*a,v.thick*(1-.14*a),v.many*(1-.22*a),...lc,max(v.tint,gr),...lin(v.lens),v.lensamt,max(v.edge,v.lensamt*.55),0,ss(.40,1,a)*.62,min(1,v.yellow*.8+.38*a),v.where*PI/180-PI,v.width>=180?3.3:v.width*PI/360,v.middle?mix(.85,.28,v.middle):0,0,...lin(v.second),v.amount]);};
  goal();u.set(t);
  return {D,R,PLACE,v,u,t,hex,rgb,goal,pose:[0,0,0,0],open:false,el:null,on:false};
})();
function edGlide(dt){const k=1-exp(-dt/.11);for(let i=0;i<40;i++)ED.u[i]=abs(ED.t[i]-ED.u[i])<1e-4?ED.t[i]:mix(ED.u[i],ED.t[i],k);ED.pose=[ED.u[16]*.3,ED.u[17]*.2,ED.u[18]*.03,ED.u[19]*.2];}
let edT=0,edW=0;
function edIris(now){clearTimeout(edT);edT=setTimeout(()=>{const v=ED.v,b=IRIS[v.p]||IRIS[0];let n=v.p;if(v.outer||v.inner||v.ring!==ED.D.ring){const f=v.outer?ED.rgb(v.outer).map(x=>x*.80):b.f,c=v.inner?ED.rgb(v.inner).map(x=>x*.85):b.c;n=THEME.presets;IRIS[n]={f,d:v.outer?f.map(x=>x*.17):b.d,c,p:v.inner?c.map(x=>x*.42):b.p,m:[v.ring,b.m[1]*(.6+v.ring*1.2),0,b.m[3]],s:b.s};}S.preset=v.p;THEME.iris(n,v.seed?v.seed*3.17:THEME.seed);},now?0:140);}
// into the address, and back out of it
function edSave(){const v=ED.v,D=ED.D,o=[];{const l=S.keyT,d=K0;v.lx=v.ly=0;if(hypot(l[0]-d[0],l[1]-d[1])>.01){v.lx=+l[0].toFixed(3);v.ly=+l[1].toFixed(3);}}for(const k in D)if(v[k]!==D[k]&&v[k]!=='')o.push(k+'='+(typeof v[k]==='number'?+v[k].toFixed(3):v[k].replace('#','')));
  clearTimeout(edW);edW=setTimeout(()=>{try{history.replaceState(null,'',location.pathname+location.search+(o.length?'#'+o.join('&'):''));}catch{}},250);}
function edLoad(first){const v=ED.v,q=new URLSearchParams(location.hash.slice(1)),old=[v.p,v.seed,v.outer,v.inner,v.ring].join();Object.assign(v,ED.D);for(const [k,x] of q){if(!(k in ED.D))continue;if(ED.R[k]){const n=parseFloat(x),[a,b]=ED.R[k];if(isFinite(n))v[k]=k==='p'||k==='seed'?Math.round(clamp(n,a,b)):clamp(n,a,b);}else if(ED.hex.test('#'+x))v[k]='#'+x.toLowerCase();}
  if(v.lx||v.ly){const r=v.lx*v.lx+v.ly*v.ly;S.keyT=norm3([v.lx,v.ly,sqrt(max(1-r,.04))]);}else S.keyT=[...K0];ED.goal();if(first){ED.u.set(ED.t);S.key=[...S.keyT];}if([v.p,v.seed,v.outer,v.inner,v.ring].join()!==(first?'0,0,,,0.34':old))edIris(true);if(ED.el)edShow();}
function edSet(k,x){ED.v[k]=x;if(k==='p'){ED.v.outer=ED.v.inner='';ED.v.ring=ED.D.ring;}if(['p','seed','outer','inner','ring'].includes(k))edIris();if((k==='second')&&!ED.v.amount)ED.v.amount=.9;if(k==='shade'&&!ED.v.shadow)ED.v.shadow=.6;if(k==='line'&&!ED.v.liner)ED.v.liner=.4;if(k==='lens'&&!ED.v.lensamt)ED.v.lensamt=.85;if(k==='lashcol'&&!ED.v.tint)ED.v.tint=.9;ED.goal();edSave();edShow();}
function edShow(){if(!ED.el)return;const b=IRIS[ED.v.p]||IRIS[0],hx=(c,g)=>'#'+c.map(x=>Math.round(clamp(x/g,0,1)*255).toString(16).padStart(2,'0')).join('');for(const i of ED.el.querySelectorAll('[data-k]')){const k=i.dataset.k;if(i===document.activeElement&&i.type==='color')continue;i.value=ED.v[k]===''?hx(k==='outer'?b.f:b.c,k==='outer'?.80:.85):ED.v[k];}}
function edRandom(){const v=ED.v,r=random,pick=a=>a[floor(r()*a.length)],h=(a,s,l)=>{const f=n=>{const k=(n+a/30)%12;return Math.round(255*(l-s*min(l,1-l)*max(-1,min(k-3,9-k,1)))).toString(16).padStart(2,'0');};return '#'+f(0)+f(8)+f(4);};Object.assign(v,ED.D,{p:floor(r()*7),seed:1+floor(r()*998),skin:r()<.45?.2*r()-.05:r()*1.4,flush:.7+.7*r(),length:.7+.7*r(),curl:-.2+.6*r(),many:.55+.45*r(),age:r()<.35?r():0,pupil:-.02+.06*r()});
  if(r()<.4){v.outer=h(pick([28,38,95,150,195,210,265]),.15+.5*r(),.30+.28*r());v.inner=h(pick([22,32,42,48]),.45+.4*r(),.26+.22*r());}if(r()<.3){v.second=h(pick([25,45,200,120]),.5,.45);v.amount=.9;v.where=Math.round(r()*360);v.width=40+Math.round(r()*110);}if(r()<.45){v.shade=h(r()*360,.3+.4*r(),.28+.3*r());v.shadow=.35+.5*r();v.shimmer=r()<.5?r():0;}if(r()<.5){v.liner=.2+.6*r();v.wing=r()<.6?r():0;v.mascara=.5+.5*r();}if(r()<.2){v.lens=h(pick([200,270,150,0,45]),.7,.45);v.lensamt=.9;}
  ED.goal();edIris();edSave();edShow();}
function edToggle(){ED.open=!ED.open;if(!ED.el){const st=document.createElement('style');st.textContent=`.ed{position:fixed;top:14px;right:14px;bottom:14px;width:min(310px,calc(100vw - 28px));display:flex;flex-direction:column;box-sizing:border-box;background:rgba(27,21,19,.86);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:#f4ebe5;font:13px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;border-radius:12px;overflow:hidden;cursor:default;user-select:none;z-index:5}
.ed[hidden]{display:none}.ed header,.ed footer{display:flex;gap:8px;align-items:center;padding:12px 14px}.ed header{justify-content:space-between;font-size:15px;font-weight:600}.ed main{overflow-y:auto;flex:1;padding:0 14px 6px;scrollbar-width:thin;scrollbar-color:#7a675d transparent}
.ed h2{font-size:13px;font-weight:600;margin:16px 0 6px;color:#e6b98c}.ed section:first-child h2{margin-top:2px}.ed label{display:grid;grid-template-columns:122px 1fr;align-items:center;min-height:30px;gap:10px}.ed input[type=range]{width:100%;margin:0;accent-color:#d99a5b;cursor:pointer}.ed input[type=color]{width:46px;height:24px;padding:0;border:1px solid #6d5b52;border-radius:6px;background:none;cursor:pointer}
.ed select,.ed button{font:inherit;color:inherit;background:#43362f;border:1px solid #66544a;border-radius:7px;padding:6px 10px;cursor:pointer}.ed select{width:100%;box-sizing:border-box;padding:5px 6px}.ed button:hover{background:#544338}.ed button[aria-pressed=true]{background:#d99a5b;color:#20160f;border-color:#d99a5b}.ed :focus-visible{outline:2px solid #ffd2a1;outline-offset:1px}.ed .do{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.ed footer{border-top:1px solid #46382f}.ed footer button{flex:1;padding:8px 6px}.ed .x{padding:2px 9px;line-height:1.4}.ed p{margin:8px 0 2px;color:#cbb9ae}`;document.head.append(st);
    const el=ED.el=document.createElement('aside');el.className='ed';el.setAttribute('aria-label','Eye editor');const row=([k,n,o])=>{const r=ED.R[k];return o===1?`<label><span>Pattern</span><button data-new="1">${n}</button></label>`:`<label><span>${n}</span>${o?`<select data-k="${k}">${o.map((x,i)=>`<option value="${i}">${x[0].toUpperCase()+x.slice(1)}</option>`).join('')}</select>`:r?`<input type="range" data-k="${k}" min="${r[0]}" max="${r[1]}" step="${(r[1]-r[0])/200}">`:`<input type="color" data-k="${k}">`}</label>`;};
    const acts=[['a','Affection'],['s','Sadness'],['t','Tiredness'],['u','Suspicion'],['g','Fear'],['h','Pain']],does=[['b','Camera flash'],['k','Loose lash'],['w','Webcam reflection'],['n','React to claps']];
    el.innerHTML=`<header><span>Eye editor</span><button class="x" data-x="1" aria-label="Close the editor">Close</button></header><main>${ED.PLACE.map(([h,r])=>`<section><h2>${h}</h2>${r.map(row).join('')}</section>`).join('')}<section><h2>Feelings</h2><div class="do">${acts.map(([k,n])=>`<button data-do="${k}">${n}</button>`).join('')}</div></section><section><h2>Reactions</h2><div class="do">${does.map(([k,n])=>`<button data-do="${k}">${n}</button>`).join('')}</div><p>The webcam and microphone stay on this computer.</p></section></main><footer><button data-r="1">Random</button><button data-z="1">Reset</button><button data-c="1">Copy link</button></footer>`;
    el.addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;edSet(k,k==='p'?+e.target.value:ED.R[k]?+e.target.value:e.target.value);});
    el.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.x)edToggle();else if(d.new)edSet('seed',1+floor(random()*998));else if(d.r)edRandom();else if(d.z){Object.assign(ED.v,ED.D);S.keyT=[...K0];ED.goal();edIris();edSave();edShow();}else if(d.do){await FXK[d.do]();edLit();}else if(d.c){edSave();await new Promise(r=>setTimeout(r,280));let ok=true;try{await navigator.clipboard.writeText((self.EYE_WEB||location.href.split('#')[0])+location.hash);}catch{ok=false;}b.textContent=ok?'Copied':'Copy the address';setTimeout(()=>{b.textContent='Copy link';},1800);}});
    for(const t of ['pointerdown','pointerup','pointermove','wheel','contextmenu'])el.addEventListener(t,e=>e.stopPropagation());document.body.append(el);}
  ED.el.hidden=!ED.open;edShow();edLit();if(ED.open)ED.el.querySelector('select').focus({preventScroll:true});}
function edLit(){if(!ED.el)return;for(const b of ED.el.querySelectorAll('[data-do]')){const k=b.dataset.do,n={a:'affection',s:'sadness',t:'tiredness',u:'suspicion',g:'fear',h:'pain'}[k];if(n||k==='w'||k==='n')b.setAttribute('aria-pressed',n?FX.mood===n:k==='w'?!!CAM.on:!!MIC.on);}}
addEventListener('hashchange',()=>edLoad());

// ---------- feelings, reflexes, touch ----------
// A feeling is only ever lids, blinks, pupil and gaze. Every number below is an offset from the resting eye, and all of them glide, so one feeling melts into the next.
// u, l: upper and lower lid; sk, ls: slant (plus is higher toward the nose); c: crease; p: pupil; gap, close, hold, open: blinking; gy: looks down; slow: how lazily it follows
const EXPR={affection:{u:-.030,l:-.088,sk:.03,p:.055,gap:1.3,close:.15,hold:.07,open:.44,slow:.45,bags:.35},
  sadness:{u:-.066,l:-.010,sk:.19,ls:-.05,c:.015,p:.012,gap:1.15,close:.12,hold:.06,open:.34,gy:-.105,slow:.7,wet:.5,weep:1},
  tiredness:{u:-.128,l:-.004,sk:.05,p:-.012,gap:.62,close:.18,hold:.13,open:.55,gy:-.05,slow:.8,droop:1,irr:.20,bags:1},
  suspicion:{u:-.106,l:-.118,sk:-.15,ls:.08,c:-.035,p:-.014,gap:2.1,close:.07,hold:.02,open:.17,slow:.35,side:1},
  fear:{u:.135,l:.016,sk:.13,c:.055,p:.050,gap:.60,close:.055,hold:.01,open:.13,dart:1,shake:.45,rush:.8},
  pain:{u:-.150,l:-.150,sk:-.13,ls:.05,c:-.05,p:.022,gap:.60,close:.07,hold:.40,open:.36,squeeze:1,shake:1,irr:.26,wet:.7,rush:.55}};
const EX0={u:0,l:0,sk:0,ls:0,c:0,p:0,gap:1,close:.075,hold:.025,open:.20,gy:0,slow:0,wet:0,weep:0,droop:0,irr:0,bags:0,side:0,dart:0,shake:0,rush:0,squeeze:0},EX={...EX0};
const FX={mood:null,weepT:0,weeping:false,nod:0,nodT:6,sq:0,dx:0,dy:0,dT:0,glT:0,glance:0,
  app:0,pt:0,pd:9,fT:0,hab:0,cur:0,kick:[0,0], // startle
  flT:-9,le:0,red:0,glare:0,again:[],         // camera flash
  dryK:false,dry:0,dryT:0,                    // dry eye
  lightK:false,tapL:-9,eye:[0,0]};
const norm3=v=>{const l=hypot(...v)||1;return v.map(x=>x/l);},wob1=(t,s)=>sin(t*1.7+s)*.5+sin(t*2.9+s*2.3)*.3+sin(t*5.3+s*3.1)*.2;
// a point on the screen, on the plane the front of the eye lies in
const under=()=>{const A=W/max(H,1),hh=frameH(A)*exp(-S.zoom);return [(A<1?0:-.17)+S.pan[0]+S.px*hh*A,viewY()+S.pan[1]+S.py*hh];};
const eUJ=x=>{const u=lidU(x),b=S.blink;return cantY(x)+(F[SLOT.lid]||.286)*fUpN(u)*(1+EX.sk*(1-2*u))*(1-b)-(fLoN(u)-.150*bayJ(u))*.390*b;};
function mood(k){FX.mood=FX.mood===k?null:k;FX.weepT=0;if(FX.weeping){FX.weeping=false;CR.up();}S.last=S.t;if(FX.mood==='pain')blink({force:true,close:.06,hold:.34,open:.40});if(FX.mood==='fear'){S.startle=1;S.arouse=1;}}
// something came at it, or something banged. It gets used to it: every start in a row is weaker
function flinch(k=1){if(S.t<FX.fT||S.sleep>.3&&(wake(),0))return;FX.fT=S.t+.9;const a=k*(1-.65*FX.hab);FX.hab=min(1,FX.hab+.30);S.startle=max(S.startle,a);S.arouse=max(S.arouse,.7*a);S.nextBlink=S.t+2+2*random();
  blink({force:true,close:.042,hold:.05+.09*a,open:.20,amp:.72+.28*a});FX.kick=[(random()<.5?-1:1)*(.10+.12*random())*a,.10*a];if(a>.6)FX.again.push([S.t+.42+.1*random(),{close:.05,open:.16,amp:.8}]);}
function approach(x,y){const n=performance.now()/1000,dt=clamp(n-FX.pt,.001,.2),A=W/max(H,1),d=hypot((x-FX.eye[0])*A,y-FX.eye[1]);if(n-FX.pt<.2&&!S.down&&!S.drag&&!FX.lightK){FX.app=max(0,FX.app*exp(-dt/.085)+FX.pd-d);if(FX.app>.80&&d<.95&&S.z<2.6){FX.app=0;flinch(1);}}else FX.app=0;FX.pt=n;FX.pd=d;}
// a camera flash: straight from the front, so it comes back out of the pupil red before the lids can shut
function snap_(){if(S.t-FX.flT<1.6)return;if(S.sleep>.3)wake();FX.flT=S.t;FX.glare=1;S.last=S.t;AU.shutter?.();FX.again=[[S.t+.13,{force:true,close:.055,hold:.07,open:.15}],[S.t+.50,{close:.05,hold:.03,open:.14,amp:.92}],[S.t+.84,{close:.05,hold:.02,open:.18,amp:.85}]];S.nextBlink=S.t+3;}
// ---------- a loose lash ----------
const LO={on:0,x:0,y:0,a:0,k:0,L:.5,w:0,s:0,gx:0,gy:0,b:0,over:0,vy:0};
function shed1(){const o=LO;blink({force:true,close:.07,hold:.06,open:.22,then:()=>{Object.assign(o,{on:1,x:-.30+.55*random(),y:.02+.20*random(),a:(random()-.5)*1.5+(random()<.5?PI:0),k:(random()<.5?-1:1)*(.55+.55*random()),L:.46+.14*random(),w:0,s:0,over:0,vy:0,b:1,gx:S.yaw,gy:S.pit});}});S.last=S.t;}
function driftLash(dt){const o=LO;if(!o.on)return;
  if(!o.over){ // half of every eye movement is passed on through the film
    o.x+=(S.yaw-o.gx)*.42;o.y+=(S.pit-o.gy)*.42;const top=eUJ(o.x)-.020,bot=edJ(o.x)+.030,closing=S.blink>o.b;
    if(o.y>top){const d=o.y-top;o.y=top;o.x-=d*.10;o.a+=d*.55*sin(o.a*2+o.k);o.s=(.30+.55*random())*(1-.92*o.w);}else if(!closing&&o.s>0&&S.blink>.02){const up=min(max(top-o.y,0),dt*7)*o.s*(1-.85*o.w);o.y+=up;o.x-=up*.05;o.s=max(0,o.s-up*1.1);}
    const wet=CR.act>0?max(ss(2,4.6,CR.pool),.9*ss(.05,.35,CR.I)):0;o.w=kd(o.w,wet,dt,.5);o.y-=dt*(.004+.34*o.w);o.x-=dt*.0012; // it sinks slowly, and is carried toward the nose
    if(o.w>.35){let to=-.35;for(const e of [...CR.em.map(e=>e.x),...CR.spots])if(abs(e-o.x)<abs(to-o.x))to=e;o.x+=clamp((to-o.x)*4,-1,1)*dt*.34*o.w;o.a+=sin(S.t*1.3+o.k)*dt*.25;if(o.y<bot+.05&&abs(to-o.x)<.22&&(CR.em.length||CR.I>.2)&&S.blink<.3)o.over=.001;}
    if(o.x<-1.02){o.x=-1.02;o.y=kd(o.y,cantY(o.x),dt,.8);}o.y=max(o.y,bot);if(S.blink<.5)o.y=min(o.y,max(top,bot));
    S.irr=min(.42,S.irr+dt*.018);
  }else{ // over the edge and down the cheek in a tear; once the water is gone it stays where it is
    o.over+=dt;const e=edJ(o.x);o.vy=kd(o.vy,CR.act>0?(o.y>e-.10?.16:.20+.55*CR.I)*(.55+.45*sin(S.t*2.1+o.x*9)**2):0,dt,.25);o.y-=o.vy*dt;o.x+=.05*sin(o.y*8+o.k*3)*o.vy*dt;o.w=kd(o.w,CR.act>0?1:0,dt,2);o.a+=clamp(sin(-PI/2-o.a),-1,1)*o.vy*dt*2.2;if(o.y<-1.75||o.over>60&&(o.L-=dt*.2)<.02)o.on=0;}
  o.gx=S.yaw;o.gy=S.pit;o.b=S.blink;}
let mLoose=null;const loose=p=>{if(!LO.on)return;if(!mLoose){const g=[],ix=[],n=72,m=12;for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){g.push(i/n,2+j/m);if(i<n&&j<m){const a=i*(m+1)+j,b=a+m+1;ix.push(a,a+1,b,a+1,b+1,b);}}mLoose=vao([[0,2,new Float32Array(g)]],u32(ix));}p(mLoose);};
// ---------- rubbing ----------
const RU={on:0,arm:null,c:[0,.4],d:[0,0],v:[0,0],p:0,cl:0,wait:0,red:0,rc:[0,.35],o:[0,0]};
function rubStart(q){RU.on=1;RU.c=[...q];RU.d=[0,0];RU.v=[0,0];S.hold=0;S.last=S.t;}
function rubStep(dt){const r=RU;if(r.on){const q=under(),t=[q[0]-r.c[0],q[1]-r.c[1]],l=hypot(...t),m=.27;if(l>m){for(const i of [0,1]){const s=t[i]*(1-m/l);r.c[i]+=s;t[i]*=m/l;}}
    const o=[r.c[0]+r.d[0],r.c[1]+r.d[1]];for(const i of [0,1])r.d[i]=kd(r.d[i],t[i],dt,.035);const n=[r.c[0]+r.d[0],r.c[1]+r.d[1]],mv_=hypot(n[0]-o[0],n[1]-o[1]),near=ss(1.5,.9,hypot(n[0]*.8+.1,n[1]));r.p=kd(r.p,1,dt,.07);r.cl=kd(r.cl,.985*near,dt,.075);r.wait=.16;
    r.red=min(1,r.red+mv_*.30*near);if(mv_>0)for(const i of [0,1])r.rc[i]=kd(r.rc[i],n[i],mv_,.5);S.irr=min(.75,S.irr+mv_*.022*near);S.last=S.t;S.nextBlink=S.t+.9;
    if(LO.on&&!LO.over&&mv_>0){LO.x+=(n[0]-o[0])*.3;LO.a+=mv_*.8;}}
  else{r.p=kd(r.p,0,dt,.09);for(const i of [0,1]){r.v[i]+=(-r.d[i]*620-r.v[i]*26)*dt;r.d[i]+=r.v[i]*dt;if(abs(r.d[i])<1e-5&&abs(r.v[i])<1e-3)r.d[i]=r.v[i]=0;}if((r.wait-=dt)<0)r.cl=r.cl<.004?0:kd(r.cl,0,dt,.13);r.red=max(0,r.red-dt*(.012+.030*r.red));if(r.p<1e-4)r.p=0;}}
// ---------- the window can be moved ----------
const K0=norm3(THEME.key);
function lightStep(dt){if(FX.lightK){const q=under(),n=[q[0]/1.06,q[1]/1.06],l=hypot(...n),m=.64;if(l>m){n[0]*=m/l;n[1]*=m/l;}const z=sqrt(1-n[0]*n[0]-n[1]*n[1]);S.keyT=norm3([2*z*n[0],2*z*n[1],max(2*z*z-1,.20)]);S.last=S.t;}
  const a=S.key,b=S.keyT;if(abs(a[0]-b[0])+abs(a[1]-b[1])+abs(a[2]-b[2])>1e-5)S.key=norm3(a.map((v,i)=>kd(v,b[i],dt,.075)));}
// ---------- webcam and microphone: off until asked for, nothing is kept or sent ----------
const CAM={on:0,busy:0,v:null,s:null,c:null,x:null,tx:null,n:0,t:0,last:-1,g:null,face:null,ft:-9};
async function camToggle(){if(CAM.busy)return;if(CAM.on){CAM.s.getTracks().forEach(t=>t.stop());CAM.on=0;CAM.n++;CAM.face=null;return;}CAM.busy=1;
  try{const s=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:320},height:{ideal:240},frameRate:{ideal:24},facingMode:'user'},audio:false}),v=document.createElement('video');v.muted=v.playsInline=true;v.srcObject=s;await v.play();if(!CAM.c){CAM.c=document.createElement('canvas');CAM.c.width=256;CAM.c.height=192;CAM.x=CAM.c.getContext('2d',{willReadFrequently:true});CAM.tx=tex(256,192,gl.RGBA8,0);}Object.assign(CAM,{s,v,on:1,last:-1});s.getVideoTracks()[0].onended=()=>{CAM.on=0;CAM.n++;};}catch(e){}CAM.busy=0;}
function camStep(){const c=CAM;if(!c.on||c.v.readyState<2||c.v.currentTime===c.last||S.t-c.t<.045)return;c.t=S.t;c.last=c.v.currentTime;const vw=c.v.videoWidth||4,vh=c.v.videoHeight||3,k=min(vw/4,vh/3);c.x.drawImage(c.v,(vw-4*k)/2,(vh-3*k)/2,4*k,3*k,0,0,256,192);
  gl.bindTexture(gl.TEXTURE_2D,c.tx.t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,c.c);c.n++;
  // where something moves in front of the camera is where it looks when the pointer rests
  if(c.n%2===0){const d=c.x.getImageData(0,0,256,192).data,g=new Float32Array(32*24);for(let y=0;y<24;y++)for(let x=0;x<32;x++){let s=0;for(let j=2;j<8;j+=4)for(let i=2;i<8;i+=4){const o=((y*8+j)*256+x*8+i)*4;s+=d[o]+d[o+1]+d[o+2];}g[y*32+x]=s/12;}
    if(c.g){let w=0,X=0,Y=0;for(let i=0;i<768;i++){const q=max(abs(g[i]-c.g[i])-9,0);w+=q;X+=q*(i%32+.5);Y+=q*((i>>5)+.5);}if(w>140){const f=[-(X/w/16-1)*.42,-(Y/w/12-1)*.26];c.face=c.face?[mix(c.face[0],f[0],.25),mix(c.face[1],f[1],.25)]:f;c.ft=S.t;}}c.g=g;}}
const MIC={on:0,busy:0,s:null,a:null,b:null,ctx:null,avg:.02,lev:0};
async function micToggle(){if(MIC.busy)return;if(MIC.on){MIC.s.getTracks().forEach(t=>t.stop());MIC.ctx.close();MIC.on=0;return;}MIC.busy=1;
  try{const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false},video:false}),c=new (self.AudioContext||self.webkitAudioContext)(),a=c.createAnalyser();a.fftSize=1024;c.createMediaStreamSource(s).connect(a);await c.resume();Object.assign(MIC,{on:1,s,ctx:c,a,b:new Float32Array(1024),avg:.05,lev:0});}catch(e){}MIC.busy=0;}
function micStep(dt){if(!MIC.on)return;MIC.a.getFloatTimeDomainData(MIC.b);let p=0;for(const v of MIC.b)p=max(p,abs(v));if(p>.16&&p>MIC.avg*3.6)flinch(clamp(.55+p,.6,1));MIC.avg=kd(MIC.avg,p,dt,p>MIC.avg?.9:1.6);MIC.lev=kd(MIC.lev,p,dt,.2);}
// ---------- all of it, once per step ----------
function fxStep(dt){
  const now=S.t,E=FX.mood?EXPR[FX.mood]:EX0;for(const k in EX0)EX[k]=kd(EX[k],E[k]??EX0[k],dt,E[k]===undefined?.55:k==='u'||k==='l'?.42:.60);
  FX.hab=kd(FX.hab,0,dt,7);FX.cur=kd(FX.cur,S.inside&&now-S.last<1.2&&S.speed>.01&&S.speed<.9&&FX.pd<.95?1:0,dt,1.1);
  for(const i of [0,1])FX.kick[i]=kd(FX.kick[i],0,dt,.16);
  while(FX.again.length&&FX.again[0][0]<=now)blink(FX.again.shift()[1]);
  // fear: the eyes dart. suspicion: a look away and back
  if(EX.dart>.05&&now>FX.dT){FX.dT=now+.16+.75*random()**2;FX.dx=(random()-.5)*.26*EX.dart;FX.dy=(random()-.5)*.13*EX.dart;}else if(EX.dart<=.05)FX.dx=FX.dy=0;
  if(EX.side>.3&&now>FX.glT){FX.glance=FX.glance?0:(random()<.5?-1:1)*(.22+.16*random());FX.glT=now+(FX.glance?.7+.7*random():2.5+4*random());}else if(EX.side<=.3)FX.glance=0;
  // tiredness: the lids sink, and sink, and are pulled up again
  if(EX.droop>.4){if((FX.nodT-=dt)<0){const t=-FX.nodT;FX.nod=t<2.3?.86*ss(0,2.3,t)**1.4:t<2.5?.86:.86*(1-ss(2.5,2.74,t));if(t>2.74){FX.nodT=4+6*random();FX.nod=0;S.startle=max(S.startle,.35);}}}else{FX.nod=kd(FX.nod,0,dt,.15);FX.nodT=max(FX.nodT,3);}
  FX.sq=EX.squeeze*ss(-.05,.55,wob1(now*1.15,2.1));
  // sadness: after a while the brim fills, runs over for a few seconds, and it catches itself again
  if(EX.weep>.6){FX.weepT+=dt;if(!FX.weeping&&FX.weepT>4.5&&!CR.hold){FX.weeping=true;CR.down();}if(FX.weeping&&FX.weepT>11){FX.weeping=false;CR.up();FX.weepT=-3-4*random();}}
  // flash
  const f=now-FX.flT;FX.le=f<.050?1:f<.6?exp(-(f-.050)/.040):0;FX.red=f<.085?1:f<.9?exp(-(f-.085)/.075):0;if(FX.red<.004)FX.red=0;FX.glare=kd(FX.glare,0,dt,1.5);
  // lids held open: the film thins, breaks, and stings; in the end they shut whether you like it or not
  if(FX.dryK){FX.dryT+=dt;S.nextBlink=max(S.nextBlink,now+.5);if(!S.bl)FX.dry=min(1.3,FX.dry+dt*(.050+.030*FX.dry));S.irr=min(.9,S.irr+dt*.045*FX.dry);if(FX.dry>=1.3)dryEnd();}
  edGlide(dt);rubStep(dt);lightStep(dt);driftLash(dt);camStep();micStep(dt);}
function dryEnd(){if(!FX.dryK)return;FX.dryK=false;const d=min(FX.dry,1);S.last=S.t;blink({force:true,close:.085,hold:.06+.30*d,open:.34,amp:1,then:()=>{FX.dry=0;S.film=1;}});if(d>.35){FX.again=[[S.t+.95+.3*d,{close:.06,hold:.05,open:.20}],[S.t+1.5+.3*d,{close:.06,hold:.03,open:.20}]];CR.fill=max(CR.fill||0,1.4*d);}S.nextBlink=S.t+3.4;}
function fxPut(){const h=RU,q=[0,.03,.9],w=F[3]*q[0]+F[7]*q[1]+F[11]*q[2]+F[15];FX.eye=[(F[0]*q[0]+F[4]*q[1]+F[8]*q[2]+F[12])/w,(F[1]*q[0]+F[5]*q[1]+F[9]*q[2]+F[13])/w];
  const l=hypot(S.key[0],S.key[2]),dp=Math.asin(K0[1])-Math.asin(S.key[1]);put('ro',S.key[2]/l,S.key[0]/l,cos(dp),sin(dp));
  put('ex',EX.sk,EX.ls,EX.bags*.5+(ED.v.age||0)*.9,0);put('fx',FX.red,ss(.10,1.05,FX.dry)*(1-ss(.5,.9,S.blink)*0),3.7,max(EX.squeeze*.55+.45*FX.sq,ss(.985,1,S.blink)*(S.bl&&S.bl.hold>.2?.7:0)));
  put('rub',h.c[0],h.c[1],h.d[0],h.d[1]);put('ru2',h.p,ss(0,1,h.red),h.rc[0],h.rc[1]);put('la',LO.x,LO.y,LO.a,LO.L);put('lb',LO.k,LO.on,LO.w,0);F.set(ED.u,SLOT.ed);}

// ---------- programs ----------
const P={
  skin:prog(VS_SKIN,LIGHT+FS_SKIN),floor:prog(VS_FLOOR,'#define FLOOR\n'+LIGHT+FS_GLOBE),lash:prog(VS_LASH,LIGHT+FS_LASH),globe:prog(VS_GLOBE,LIGHT+FS_GLOBE),
  mSkin:prog(VS_MSKIN,FS_MSKIN),mLash:prog(VS_LASH,FS_MLASH),sssd:prog(VS_QUAD,FS_SSSD),sss:prog(VS_QUAD,FS_SSS),sssb:prog(VS_QUAD,FS_SSSB),
  sSkin:prog(VS_SKIN,'void main(){}'),sLash:prog(VS_LASH,'void main(){}'),
  smin:prog(VS_QUAD,FS_SMIN),...(Q.taa?{taa:prog(VS_QUAD,FS_TAA)}:{}),coc:prog(VS_QUAD,FS_COC),dof:prog(VS_QUAD,FS_DOF),fill:prog(VS_QUAD,FS_FILL),film:prog(VS_QUAD,FS_FILM),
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
  const n=min(scale>1.9?2:Q.msaa||(Q.taa?2:4),(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[0])[0]||0);
  gl.bindRenderbuffer(gl.RENDERBUFFER,rc);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA16F,w,h);
  gl.bindRenderbuffer(gl.RENDERBUFFER,rd);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,ms);const r2=gl.createRenderbuffer();kill.push(()=>gl.deleteRenderbuffer(r2));gl.bindRenderbuffer(gl.RENDERBUFFER,r2);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA16F,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rc);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.RENDERBUFFER,r2);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rd);
  const hw=max(1,w>>1),hh=max(1,h>>1),R=gl.RGBA16F,extra=()=>fb([tx(w,h,R)]);
  RT={w,h,kill,extra,wa:null,ms:{f:ms,w,h},s:fb([tx(w,h,R)]),df:fb([tx(w,h,R)]),m:fb([tx(w,h,R)]),c:fb([tx(hw,hh,R)]),k:fb([tx(hw,hh,R)]),d:fb([tx(hw,hh,R)]),e:fb([tx(hw,hh,R)]),b:[],u:[]};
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
  zoom:0,zoomT:0,z:1,zm:0,dive:0,fc:[0,0],fB:3.6,qc:[0,0],retA:0,ret:0,rb:[0,0,1,1],rpx:1,flow:1,fclk:0,f0:null,dragP:null,mvd:0,panning:0,dt:.016,orbit:[0,0],orbitT:[0,0],cam:[0,0],blink:1,bl:null,nextBlink:3,lag:0,lagV:0,pb:1,boot:0,awake:false,glitch:0,spin:0,spinV:0,
  px:.12,py:-.08,sx:0,sy:0,down:0,downT:0,drag:null,last:-99,speed:0,idleTo:0,idle:[0,0],inside:true,preset:0,change:null,cur:[0,0,2.4],pan:[0,0],focus:.86,focusT:.86,mv:null,lamp:0,flash:0,lag2:[],still:0,stare:0,key:norm(THEME.key),keyT:norm(THEME.key)};
const blink=(o={})=>{if(S.bl&&!o.force)return;S.bl={t:0,close:o.close||EX.close,hold:o.hold||EX.hold,open:o.open||EX.open,amp:o.amp||1,then:o.then,from:S.blink};AU.blink();};

// ---------- eye movements ----------
function moveGaze(dt){
  const now=S.t,act=now-S.last<5&&S.inside,near=ss(2,5.5,S.z),small=1/(1+(S.z-1)*.25);let ty,tp;
  if(act){ty=atan2(S.cur[0],2.75);tp=atan2(S.cur[1],2.75);}
  else if(CAM.face&&now-CAM.ft<6){[ty,tp]=CAM.face;}
  else if(calm){ty=tp=0;}
  else{if(now>S.idleTo){S.idleTo=now+.35+2.6*random()**2;if(random()<.28)S.idle=[atan2(S.cur[0],2.75),atan2(S.cur[1],2.75)];else S.idle=[(random()-.5)*.95,(random()-.55)*.42];}
    [ty,tp]=S.idle;}
  ty+=FX.dx+FX.glance+FX.kick[0];tp+=FX.dy+FX.kick[1]+EX.gy*(1-.5*S.hold);
  if(LT.lk>.01&&LT.look){const w=.92*LT.lk;ty=mix(ty,atan2(LT.look[0],2.0),w);tp=mix(tp,atan2(LT.look[1]+.10,1.75),w);} // it watches its own tear go
  ty=mix(clamp(ty,-.62,.62),S.yaw,near);tp=mix(clamp(tp,-.36,.36),S.pit,near);
  if(THEME.starts&&S.stare>.01){ty*=1-S.stare;tp*=1-S.stare;}
  if(S.sleep>.6){ty=sin(now*2.1)*.25*(sin(now*.7)>.2?1:.1);tp=-.10+.08*sin(now*1.7);}
  const ey=ty-S.yaw,ep=tp-S.pit,e=hypot(ey,ep);
  if(S.sac){const s=S.sac;s.p+=dt/s.d;const u=min(s.p,1),k=u*u*u*(10-15*u+6*u*u),o=1+.035*sin(PI*min(1,u*1.0))*u;
    S.yaw=s.a[0]+(s.b[0]-s.a[0])*k*o;S.pit=s.a[1]+(s.b[1]-s.a[1])*k*o;if(s.p>=1){S.sac=null;S.lastSac=now;}}
  else{
    if(e>.085&&now-S.lastSac>.07){S.sac={a:[S.yaw,S.pit],b:[S.yaw+ey*.97,S.pit+ep*.97],p:0,d:.022+.135*e};AU.move(e);
      if(!THEME.blinkGap&&e>.38&&random()<.45&&now>S.boot+2)blink({close:.06,open:.15,amp:.9});}
    else{const k=1-exp(-dt/(.070*(1+5*EX.slow)));S.yaw+=ey*k;S.pit+=ep*k;}
    // fixation is never still: tremor, drift, microsaccades
    if(now>S.micro){S.micro=now+.35+random()*1.1;const q=(calm?.3:1)*small*(1+2.2*CR.I);S.mx=(random()-.5)*.018*q;S.my=(random()-.5)*.012*q;}
  }
  const k=1-exp(-dt/.012);S.drift[0]+=(S.mx+small*(.0022*sin(now*3.1)+.0006*sin(now*170))-S.drift[0])*k;S.drift[1]+=(S.my+small*(.0018*sin(now*2.3+1)+.0006*sin(now*190))-S.drift[1])*k;
}
function moveLids(dt){
  if(S.z>4.5)S.nextBlink=max(S.nextBlink,S.t+1.2);if(S.awake&&!S.bl&&S.t>S.nextBlink&&S.sleep<.5){S.nextBlink=S.t+(THEME.blinkGap?THEME.blinkGap():(1.8+random()*5.2)*(1-.55*S.irr)*EX.gap*(LO.on&&!LO.over?.42:1)*(1+.4*FX.cur));if(!(S.stare>.1))blink(THEME.blinkOpt||{});if(!THEME.blinkGap&&random()<.14)S.nextBlink=S.t+.38;}
  let b=0;const rest=ss(.25,1,S.sleep);
  if(S.bl){const q=S.bl;q.t+=dt;let t=q.t;
    if(t<q.close){let u=t/q.close;if(THEME.hitch)u=u<.5?u*1.24:u<.70?.62:.62+(u-.70)*1.267;b=mix(q.from,q.amp,u*u*(3-2*u));}
    else{if(q.then){const f=q.then;q.then=null;f();}
      t-=q.close;if(t<q.hold)b=q.amp;else{t=(t-q.hold)/q.open;if(t>=1){S.bl=null;b=0;}else{if(THEME.hitch)t=t<.42?t*.9:t<.55?.378:.378+(t-.55)*1.382;const u=1-t;b=q.amp*u*u*(1+.6*t);}}}}
  if(!S.awake)b=1;
  S.blink=max(b,rest,RU.cl,FX.nod*(1-S.stare));
  const v=(S.blink-S.pb)/max(dt,1e-4);S.pb=S.blink;S.lagV+=(-S.lag*420-S.lagV*24+clamp(v,-16,16)*9)*dt;S.lag=clamp(S.lag+S.lagV*dt,-.5,.5);
}
const kd=(a,b,dt,t)=>a+(b-a)*(1-exp(-dt/t));
function moveBody(dt){
  const act=S.t-S.last,slow=dt/(1+max(S.z-3,0)*.5),far=S.z<3;fxStep(dt);S.stare=clamp(S.stare+(THEME.starts&&act>8?dt*.16:-dt*1.6),0,1);THEME.tick?.(S,dt);
  S.hold=kd(S.hold,S.down&&!S.drag&&!RU.on&&S.t-S.downT>.13?1:0,dt,S.down?.16:.30);
  S.sleep=act>45&&far&&!THEME.starts?min(1,S.sleep+dt*.14):max(0,S.sleep-dt*2.2);
  S.startle=kd(S.startle,0,dt,.55);S.glitch=kd(S.glitch,0,dt,.16);
  S.irr=clamp(S.irr+(S.hold*.055+(S.irr<EX.irr?.09:0)+0-(S.irr>max(.06,EX.irr)?(CR.act>0?.004:.013):0))*slow,.04,1);S.wet=kd(S.wet,min(1,.15+.85*S.irr+EX.wet*.6)*(1-.7*min(FX.dry,1)),slow,2.5);
  S.red=kd(S.red||0,ED.v.red,dt,.10);S.speed=kd(S.speed,0,dt,.25);S.arouse=kd(S.arouse,clamp(S.speed*.25+EX.rush,0,1),dt,.8);
  S.squint=kd(S.squint,.75*S.hold+.25*S.irr+.62*CR.I+.55*FX.glare+.5*FX.sq,far?dt:0,.12);
  // light reflex: quick to close, slow to open, never quite steady
  const cd=hypot(S.cur[0]-sin(S.yaw),S.cur[1]-sin(S.pit)),near=exp(-cd*cd*2.2);
  S.flash=kd(S.flash,0,dt,.55);S.lamp=kd(S.lamp,max(S.hold,S.flash),dt,.07);
  S.lag2.push([S.t,max(S.lamp,1.25*FX.glare)]);while(S.lag2.length>2&&S.lag2[1][0]<S.t-.2)S.lag2.shift();
  const L=clamp(.34+(THEME.clickLight?.10:.26)*near+1.0*S.lag2[0][1]-.30*S.arouse-.20*S.startle-.35*ss(.3,.8,S.zm),0,1);
  S.light=kd(S.light,L,dt,L>S.light?.16:.85);
  cryBody(dt);
  const hip=.006*sin(S.t*1.27)+.005*sin(S.t*2.31+1)+.003*sin(S.t*4.7),tg=mix(.315,THEME.minPupil||.082,Math.pow(S.light,.72))+hip*(1+1.6*EX.droop)+.006*S.beat+(EX.p+.020*FX.cur+ED.v.pupil)*(1-.8*min(1,FX.glare*1.4)),hold=ss(4,8,S.z);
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
const LZ=Math.log(1000),LZ0=Math.log(15),frameH=a=>{const f=THEME.frame;return (a>1.62?f:min(f*1.62/a,1.5*f/.8));},viewY=()=>-.17; // the cheek is in the picture from the start, so the camera can stay where it is when tears come
let camInfo={};
// where a screen point lands on the pupil plane, bent by the cornea on the way in
function trace(x,y){const {e,f,r,u,tx,ty}=S.ray,E=S.eye,d=norm([0,1,2].map(i=>f[i]+r[i]*tx*x+u[i]*ty*y)),ro=E.map(a=>dot(e,a)),rd=E.map(a=>dot(d,a)),q=[ro[0],ro[1],ro[2]-.445],b=dot(q,rd),h=b*b-dot(q,q)+.4225;if(h<0)return null;
  const t=-b-sqrt(h),p=ro.map((v,i)=>v+rd[i]*t),n=[p[0]/.65,p[1]/.65,(p[2]-.445)/.65],m=1/1.376,c=dot(n,rd),k=sqrt(1-m*m*(1-c*c)),a=rd.map((v,i)=>m*v-(m*c+k)*n[i]),s=(.812-p[2])/a[2];return [p[0]+a[0]*s,p[1]+a[1]*s];}
const atRet=(x,y)=>{const q=S.ray&&trace(x,y);return q?[S.fc[0]+S.fB*(q[0]-S.qc[0]),S.fc[1]+S.fB*(q[1]-S.qc[1])]:null;};
// the view of the back of the eye: tied to the pupil until you are through it, then steered by the pointer like everything else
function retina(dt,hh){if(!S.ray)return;const A=W/max(H,1),D=8,ty=hh/(D-.15),x0=S.ray.e[0],R=S.ray;
  const e=[(A<1?0:-.17)+S.pan[0]-R.f[0]*D,viewY()+S.pan[1]-R.f[1]*D,.78-R.f[2]*D];S.ray={...R,e,tx:ty*A,ty};
  const q=trace(0,0);if(!q){S.retA=S.ret=0;return;}const wasRet=S.ret;const z=S.z,dq=[q[0]-S.qc[0],q[1]-S.qc[1]],near=ss(8,16,z),ds=hypot(...q)/S.pupil,B=.62/S.pupil*Math.pow(max(z/10,1),-.28);
  {const c=ss(mix(1.2,1.04,near),mix(.55,.94,near),ds);S.retA=Math.pow(ss(5.6,11.5,z),1.15)*mix(1,c,near);S.ret=ss(6,10.5,z)*c;}
  const ab=[THEME.axis[0]+B*q[0],THEME.axis[1]+B*q[1]];
  if(z<=10||!S.f0||S.ret<.02){const k=z<=10?1-exp(-dt/.12):1;S.fc=z<=10&&wasRet>.02?[mix(S.fc[0]+B*dq[0],ab[0],k),mix(S.fc[1]+B*dq[1],ab[1],k)]:ab;}
  else{const p=trace(S.px,S.py)||q;S.fc=[S.f0[0]-B*(p[0]-q[0]),S.f0[1]-B*(p[1]-q[1])];if(S.dragP){S.fc[0]-=S.dragP[0]*hh*A*B/1.12;S.fc[1]-=S.dragP[1]*hh*B/1.12;}}
  S.fB=B;S.qc=q;S.fw=[hh*A*B,hh*B];
  // the part of the retina that can be seen: the screen, cut to the opening of the pupil
  let far=0,u0=1e9,v0=1e9,u1=-1e9,v1=-1e9;const P_=S.pupil*1.05,lim=v=>clamp(v,-P_,P_);for(const [u,v] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]){const w=trace(u,v)||[u*9,v*9];far=max(far,hypot(...w));u0=min(u0,w[0]);u1=max(u1,w[0]);v0=min(v0,w[1]);v1=max(v1,w[1]);}
  S.inP=far<S.pupil*.96;u0=lim(u0);u1=lim(u1);v0=lim(v0);v1=lim(v1);S.rb=[S.fc[0]+B*((u0+u1)/2-q[0]),S.fc[1]+B*((v0+v1)/2-q[1]),max(B*(u1-u0)/2,1e-6)*1.03,max(B*(v1-v0)/2,1e-6)*1.03];
  S.rpx=2*hh*B/1.10/max(RT?RT.h:H,1);S.flow=clamp(sqrt(hh*A*B*2*12000/260),.34,6);S.fclk=(S.fclk+dt*S.flow*100)%2176;}
const TA={n:0,on:true,ok:false,m:new Float32Array(16),p:new Float32Array(16),fo:0,i:0,f:null,rt:null};
const halt=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b);}return r;};
function setup(){
  const a=cv.width/cv.height,z=S.z,hh=frameH(a)/z,D=8;
  const g=[sin(S.yaw+S.drift[0])*cos(S.pit+S.drift[1]),sin(S.pit+S.drift[1]),cos(S.yaw+S.drift[0])*cos(S.pit+S.drift[1])];
  const zk=ss(.02,.35,S.zm),tg=[(a<1?0:-.17)+S.pan[0],viewY()+S.pan[1],.78];
  const oy=S.orbit[0]+S.cam[0]/z,op=S.orbit[1]+S.cam[1]/z;
  const e=[tg[0]+D*sin(oy)*cos(op),tg[1]+D*sin(op),tg[2]+D*cos(oy)*cos(op)],f=norm([tg[0]-e[0],tg[1]-e[1],tg[2]-e[2]]),r=norm(cross(f,[0,1,0])),u=cross(r,f);
  const ty=hh/(D-.15),tx=ty*a,V=view(e,tg,[0,1,0]);
  F.set(mul(persp(tx,ty,3,14),V),0);if(Q.taa){TA.m.set(F.subarray(0,16));const j=TA.on?TA.n%8+1:0,jx=j?(halt(j,2)-.5)*2/RT.w:0,jy=j?(halt(j,3)-.5)*2/RT.h:0;for(let i=0;i<4;i++){F[i*4]+=jx*F[i*4+3];F[i*4+1]+=jy*F[i*4+3];}}
  // cursor light sits exactly under the pointer, in front of the eye
  const dz=mix(1.65,1.25,zk),k=(D-dz)*1,cx=S.sx*tx*k,cy=S.sy*ty*k,cur=[0,1,2].map(i=>e[i]+f[i]*k+r[i]*cx+u[i]*cy);
  S.cur=cur;const L=FX.le>.003?[e[0]+.42,e[1]+.34,6.0]:cur;
  const kdv=S.key,kc=[-.15,0,.55];F.set(mul(ortho(2.6,1,9),view(kc.map((c,i)=>c+kdv[i]*5),kc,[0,1,0])),16);
  F.set(mul(persp(1.55,1.55,.25,7),view(L,[L[0]*.30-.05,L[1]*.30,.35],[0,1,0])),32);
  const X=norm(cross([0,1,0],g)),Y=cross(g,X);F.set([...X,0,...Y,0,...g,0,0,0,0,1],48);
  put('cam',...e,S.t);put('camR',...r,tx);put('camU',...u,ty);
  put('camF',...f,S.focus);
  S.eye=[X,Y,g];S.ray={e,f,r,u,tx,ty};const shake=EX.shake*(.0035*sin(S.t*47)+.003*sin(S.t*71+1))+.004*min(FX.dry,1)**2*sin(S.t*53),wide=S.startle*.13-S.squint*.12+EX.u+.018*FX.cur+(FX.dryK?.045*ss(0,.25,FX.dryT):0)+shake-(ED.v.age||0)*.045;
  put('lid',max(.07,.286+(S.pit>0?.42:.60)*S.pit+wide),max(.20,.478-.20*S.pit-S.squint*.13+S.startle*.03+CR.quiv+EX.l-.03*FX.sq+shake*.6),S.blink,.06*S.pit-.02*S.squint+EX.c);fxPut();
  put('gaze',...g,S.lag);
  put('key',...kdv,THEME.keyI(S));put('keyC',...THEME.keyC(S),S.glitch);
  put('cur',...L,FX.le>.003?165*FX.le:THEME.curI(S)*mix(1,.55,zk));put('curC',...(FX.le>.003?[1,.965,.93]:THEME.curC(S)),S.hold);
  put('pup',S.pupil,max(.72*ss(.05,1,S.irr),Math.pow(S.red||0,.6)),S.wet,S.retA*(1+.5*S.hold));
  put('misc',S.zm,S.beat,S.film||0,S.frame%1024);
  put('res',RT.w,RT.h,(RT.h/1440)*THEME.dof*(.26*ss(1,1.6,z)+.40*ss(1.1,6,z)+.34*ss(6,20,z))*Math.pow(min(z,12),.72)*Math.pow(max(z/12,1),.60),S.boot);
  put('zm',2*tx*(D-.15)/RT.w,z,ss(Math.log(7),Math.log(70),S.zoom),1/(1+(z-1)*.3));put('rt',S.fc[0],S.fc[1],S.fB,S.retA);put('rq',S.qc[0],S.qc[1],0,0);
  const A0=[g[0]*1.1,g[1]*1.1,g[2]*1.1];S.mv=new Float32Array(view(A0,[A0[0],A0[1],A0[2]+1],[0,1,0]));camInfo={tx,ty};
}
// ---------- autofocus: read the depth under the pointer without stalling ----------
let afB=null,afS=null,afZ=0;const afD=new Float32Array(324),afM=new Float32Array(81);
function autofocus(){
  if(!afB){afB=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,afB);gl.bufferData(gl.PIXEL_PACK_BUFFER,1296,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
  if(afS){const s=gl.clientWaitSync(afS,0,0);if(s===gl.TIMEOUT_EXPIRED)return;gl.deleteSync(afS);afS=null;gl.bindBuffer(gl.PIXEL_PACK_BUFFER,afB);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,afD);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);/* the middle depth of a small patch, so one hair crossing the pointer does not throw the picture out of focus */ for(let i=0;i<81;i++)afM[i]=afD[i*4+3];afM.sort();const m=afM[40],d=m+afZ;if(m!==0&&d>-1&&d<2.2&&abs(d-S.focusT)>.0015)S.focusT=d;return;}
  if(S.zm<.02)return;afZ=S.focus;gl.bindFramebuffer(gl.FRAMEBUFFER,RT.s.f);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,afB);gl.readPixels(clamp(floor((S.px*.5+.5)*RT.w)-4,0,RT.w-9),clamp(floor((S.py*.5+.5)*RT.h)-4,0,RT.h-9),9,9,gl.RGBA,gl.FLOAT,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);afS=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
}
// ---------- one frame ----------
// which lashes stand nearest to the middle of the picture right now
function nearLash(){const q=mNear;if(!q)return false;const L=q.LL,d=q.d||(q.d=L.map((l,i)=>[0,i]));for(const e of d){const l=L[e[1]],x=l[0],u=lidU(x),y=l[1]>0?cantY(x)+F[SLOT.lid]*fUpN(u)*(1-S.blink)-(fLoN(u)-.150*bayJ(u))*.390*S.blink+.036+l[2]:edJ(x)-.046-l[2],z=fzJ(x,y)+.03,w=F[3]*x+F[7]*y+F[11]*z+F[15];e[0]=hypot((F[0]*x+F[4]*y+F[8]*z+F[12])/w*RT.w/RT.h,(F[1]*x+F[5]*y+F[9]*z+F[13])/w);}
  d.sort((a,b)=>a[0]-b[0]);const W=CR.wd;for(let k=0;k<q.n;k++){const i=d[k][1];q.a.set(L[i],k*12);for(let j=0;j<4;j++)q.w[k*4+j]=W[i*4+j];}
  gl.bindBuffer(gl.ARRAY_BUFFER,q.bufs[0]);gl.bufferSubData(gl.ARRAY_BUFFER,0,q.a);gl.bindBuffer(gl.ARRAY_BUFFER,q.bufs[1]);gl.bufferSubData(gl.ARRAY_BUFFER,0,q.w);return true;}
function draw(m,o,vals,n){use(o,vals);gl.bindVertexArray(m.v);if(n)gl.drawElementsInstanced(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0,n);else gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0);}
const memo={};const moved=(k,v,e)=>{const b=memo[k];if(b&&v.every((x,i)=>abs(x-b[i])<e))return false;memo[k]=v;return true;};
// ---------- what lies behind the pupil gets its own picture, so it can be as elaborate as it likes ----------
const RI={w:0,h:0};
function eyeBox(){ // which part of the white is on screen, in the units its vessels are laid out in
  const {e,f,r,u,tx,ty}=S.ray,E=S.eye;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const [a,b] of [[-1,-1],[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1],[1,1]]){const d=norm([0,1,2].map(i=>f[i]+r[i]*tx*a+u[i]*ty*b)),ro=E.map(k=>dot(e,k)),rd=E.map(k=>dot(d,k)),B=dot(ro,rd),h=B*B-dot(ro,ro)+1;if(h<0)return null;const t=-B-sqrt(h),p=ro.map((v,i)=>v+rd[i]*t),l=hypot(p[0],p[1])||1e-9,k=atan2(l,p[2])/l;x0=min(x0,p[0]*k);x1=max(x1,p[0]*k);y0=min(y0,p[1]*k);y1=max(y1,p[1]*k);}
  return {x:(x0+x1)/2,y:(y0+y1)/2,hx:(x1-x0)/2*1.02,hy:(y1-y0)/2*1.02};}
function inside(dt){
  if(RI.w!==RT.w||RI.h!==RT.h){for(const f of [RI.p,RI.c])if(f){gl.deleteTexture(f.c[0].t);gl.deleteFramebuffer(f.f);}Object.assign(RI,{w:RT.w,h:RT.h,p:fbo([tex(RT.w,RT.h,gl.RGBA16F)]),c:fbo([tex(RT.w,RT.h,gl.RGBA8)])});}
  T.eye.tFu=RI.p.c[0];T.eye.tCl=RI.c.c[0];put('bv',0,S.fclk,0,TR_.on?1:0);if(S.blink>.99)return;
  if(S.retA>.001||FX.red>0){const b={x:S.rb[0],y:S.rb[1],hx:S.rb[2],hy:S.rb[3]},w=min(RT.w,Math.ceil(2*b.hx/S.rpx)),h=min(RT.h,Math.ceil(2*b.hy/S.rpx)),px=2*b.hx/w,hv=max(b.hx,b.hy*1.2),l=atRet(S.sx,S.sy)||[b.x,b.y],lamp=[l[0],l[1],hv*.42,.80+1.1*S.lamp];
    const lod=drawCells(T.ret,b,px,{f:RI.c,w,h},dt,lamp);put('bv',lod,S.fclk,0,TR_.on?1:0);put('rb',b.x,b.y,1/b.hx,1/b.hy);put('rs',w/RT.w,h/RT.h,0,0);put('lf',...lamp);pushFrame();
    gl.disable(gl.DEPTH_TEST);into(RI.p);gl.viewport(0,0,w,h);use(P.ret,{...T.ret,tPT:T.ret.t,tCl:RI.c.c[0],uBx:[b.x,b.y,b.hx,b.hy],uPx:[px,S.sx*hv*.030,S.sy*hv*.030,1]});quad();}
  if(S.ret<=.02&&S.z>20){const b=eyeBox(),px=2*b?.hx/RT.w;if(b){const lod=drawCells(T.white,b,px,{f:RI.c,w:RT.w,h:RT.h},dt,null);put('cb',b.x,b.y,1/b.hx,1/b.hy);put('bv',F[SLOT.bv],S.fclk,lod,TR_.on?1:0);}}}
function render(){
  resize();targets();setup();pushFrame();if(!self.EYE_MANUAL)windows(S.dt||.016);inside(self.EYE_MANUAL?0:S.dt||.016);if(!self.EYE_MANUAL)tears(S.dt||.016);pushFrame();
  const pass=(o,to,v)=>{into(to);use(o,v);quad();};
  if(S.inP&&S.z>12&&S.retA>.9995&&S.blink<.01){gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);S.focusT=S.focus=.86;pass(P.deep,RT.m,{tFu:T.eye.tFu});finish(pass,RT.m,1);return;}
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.depthMask(true);
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);
  const pose=[F[SLOT.lid],F[SLOT.lid+1],F[SLOT.lid+2]*1.5,F[SLOT.lid+3],F[SLOT.gaze]*.6,F[SLOT.gaze+1]*.6,S.lag*.2,scale,S.key[0],S.key[1],EX.sk,EX.ls,RU.d[0],RU.d[1],RU.p*.1,LO.on?LO.x:9,LO.on?LO.y:9,LO.a,...ED.pose];
  for(const [f,i] of [[fK,1],[fC,2]]){if(!moved(i,i===1?pose:[...pose,F[SLOT.cur]*.4,F[SLOT.cur+1]*.4,F[SLOT.cur+2]*.4],.0035))continue;into(f);gl.clear(gl.DEPTH_BUFFER_BIT);draw(mSkinLo,P.sSkin,{uPass:i,...T.sskin});draw(mLash,P.sLash,{uPass:i},mLash.count);loose(m=>draw(m,P.sLoose,{uPass:i}));
    const c=i===1?cK:cC;gl.disable(gl.DEPTH_TEST);into(c.fa);use(P.smin,{tS:i===1?shK:shC,uN:[512,512]});quad();into(c.fb);use(P.smin,{tS:c.a,uN:[128,128]});quad();gl.enable(gl.DEPTH_TEST);}
  gl.disable(gl.POLYGON_OFFSET_FILL);
  // what the cornea sees: the same lids and lashes, from its own apex
  if(moved(3,[...pose,CAM.n],.005)){into(T.mirF);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);if(CAM.on&&CAM.n){gl.disable(gl.DEPTH_TEST);use(P.mcam,{tS:CAM.tx,uK:[.88,.66,CAM.gain??7,.02]});quad();gl.enable(gl.DEPTH_TEST);}draw(mSkinLo,P.mSkin,{uMV:S.mv});draw(mLash,P.mLash,{uPass:3,uMV:S.mv},mLash.count);mips(T.mir);}
  gl.clearColor(0,0,0,0);into(RT.ms);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const L={uPass:0,tSK:shK,tSC:shC,tSKm:cK.b,tSCm:cC.b,tEnv:T.env,tMir:T.mir};
  const hi=S.z>1.8;draw(hi?mSkinHi:mSkinMid,P.skin,{...L,...T.skin,uDm:DM()});{const m=S.z>5?mLashHi:mLashMid,f=S.z>8?mFuzzHi:mFuzz,K={...L,...T.skin,uDm:DM()};if(S.z>7&&nearLash()){const q=mNear,r=q.n-NEAR;draw(q.lx,P.lash,L,NEAR);draw(q.lr,P.lash,L,r);draw(q.sx,P.sleeve,K,NEAR);draw(q.sr,P.sleeve,K,r);}else{draw(m,P.lash,L,m.count);if(S.z>1.8||Q.hq){const s=S.z>2.6?mSleeve:mSleeveLo;draw(s,P.sleeve,K,s.count);}}draw(f,P.fuzz,{...L,...T.skin,uDm:DM()},f.count);if(S.blink<.6)draw(mChair,P.chair,{...L,...T.skin,uDm:DM()},mChair.count);}
  loose(m=>draw(m,P.loose,L));
  if(S.blink<.995){draw(mGlobe,P.globe,{...L,...T.eye});draw(hi?mFloorHi:mFloorMid,P.floor,{...L,...T.eye});}
  gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,RT.ms.f);for(const [k,t] of [[0,RT.s],[1,RT.df]]){gl.readBuffer(gl.COLOR_ATTACHMENT0+k);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,t.f);gl.blitFramebuffer(0,0,RT.w,RT.h,0,0,RT.w,RT.h,gl.COLOR_BUFFER_BIT,gl.NEAREST);}gl.readBuffer(gl.COLOR_ATTACHMENT0);
  autofocus();
  pass(P.sssd,RT.df_[0],{tS:RT.df.c[0],uL:0});
  for(let i=1;i<RT.nl;i++){gl.bindTexture(gl.TEXTURE_2D,RT.dc.t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_BASE_LEVEL,i-1);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,i-1);pass(P.sssd,RT.df_[i],{tS:RT.dc,uL:0});}
  gl.bindTexture(gl.TEXTURE_2D,RT.dc.t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_BASE_LEVEL,0);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,RT.nl-1);
  pass(P.sssb,RT.k,{tDc:RT.dc});pass(P.sss,RT.m,{tS:RT.s.c[0],tD0:RT.df.c[0],tK:RT.k.c[0]});
  finish(pass,TR_.on&&S.blink<1.01?water(pass):RT.m);
}
// share of a new frame: about a hundredth of a second of memory, whatever the frame rate
function steadyPic(pass,src,flat){if(TA.rt!==RT){TA.rt=RT;TA.f=[RT.extra(),RT.extra()];TA.ok=false;}TA.n++;if(!TA.on||flat){TA.ok=false;return src;}
  const to=TA.f[TA.i],old=TA.f[TA.i^1];let mv=0;for(let i=0;i<16;i++)mv=max(mv,abs(TA.m[i]-TA.p[i]));
  const w=TA.ok&&S.dt<.1?clamp(1-Math.exp(-(TA.dt||S.dt)/(mv>1e-7?.013:.042)),mv>1e-7?.14:.07,1):1;pass(P.taa,to,{tS:src.c[0],tH:old.c[0],uPM:TA.p,uA:[w,mv>1e-7?1:0,TA.fo-S.focus,0]});TA.p.set(TA.m);TA.fo=S.focus;TA.ok=true;TA.i^=1;return to;}
function finish(pass,src=RT.m,flat){
  if(Q.taa)src=steadyPic(pass,src,flat);
  if(F[SLOT.res+2]>.05){pass(P.coc,RT.c,{tS:src.c[0]});pass(P.dof,RT.d,{tC:RT.c.c[0]});pass(P.fill,RT.e,{tC:RT.d.c[0]});} // from a normal distance all of the eye is sharp, as in a real portrait
  pass(P.film,null,{uSh:max(.55*ss(1.05,.60,scale),Q.taa?.95*ss(1.75,1.,scale):0),uSS:RT.w/W,tS:src.c[0],tD:RT.e.c[0]});
}
function step(dt){S.dt=dt;for(let n=max(1,Math.ceil(dt/.006)),i=0;i<n;i++){const h=dt/n;S.t+=h;moveGaze(h);moveLids(h);moveBody(h);}
  if(S.awake)S.boot=min(1,S.boot+dt/1.4);S.frame++;}

// ---------- pacing: as many pixels as the graphics card can draw at a smooth rate ----------
const soft=/swiftshader|llvmpipe|softpipe|basic render|software/i.test(GPU_NAME);
const STEPS=Q.app?[.33,.40,.48,.57,.67,.72,.77,.82,.87,.93,1,1.07,1.15,1.23,1.32,1.45,1.6,1.8,2,2.4,3]:[.22,.27,.33,.40,.48,.57,.67,.80,.9,1,1.1,1.2,1.45,1.7,2,2.4,3],ONE=STEPS.indexOf(1);
const gov={ref:16.7,iv:[],gpu:0,g:[],q:[],k:0,top:0,settle:1.6,cap:99,capT:0,hold:5,fps:0,man:false};
const snap=s=>{let b=0;STEPS.forEach((x,i)=>{if(x<=s+.001)b=i;});return b;};
const fits=k=>max(W,H)*STEPS[k]<=min(16384,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
function setScale(k){gov.k=k;scale=STEPS[k];gov.iv=[];gov.g=[];gov.gpu=0;gov.settle=.5;}
function govTop(){let k=snap(min(Q.max,max(1,sqrt(Q.px/(W*H)))));while(k>0&&!fits(k))k--;return k;}
function govStart(){resize();setScale(Q.fixed||Q.app?ONE:Q.hq?govTop():min(ONE,snap(sqrt(Q.px/(W*H)))));if(Q.scale)scale=Q.scale;gov.settle=1.6;}
// in the app the screen's own refresh rate is the goal, and what is left over goes into sharpness. mode: 0 smooth, 1 sharp, 2 no limit
const APP={on:!!Q.app,hz:0,mode:0,bg:false,up:0};
const budget=()=>APP.on?(APP.bg?15:0):max(gov.ref,4.1);
function governApp(ms){gov.fps=gov.fps?mix(gov.fps,1000/ms,.06):1000/ms;if(Q.fixed||gov.man||APP.bg)return;
  gov.settle-=ms/1000;if(gov.settle>0)return;gov.iv.push(ms);if(gov.iv.length<40)return;
  const med=[...gov.iv].sort((a,b)=>a-b)[20],hz=APP.hz>30?APP.hz:1000/gov.ref,goal=APP.mode===1?max(1000/hz,1000/46):1000/hz;gov.iv=[];
  if(APP.mode===2){if(gov.k!==ONE)setScale(ONE);return;}
  const cost=gov.gpu||(med>goal*1.15?med:0);if(!cost)return;const lo=snap(.67),hi=APP.mode===1?max(govTop(),snap(2)):govTop(),est=k=>cost*(.16+.84*(STEPS[k]/scale)**2);
  let k=hi;while(k>lo&&est(k)>goal*(APP.mode===1?.95:k>gov.k?.84:.90))k--;while(k>lo&&!fits(k))k--;
  if(k<gov.k||k>gov.k&&S.t>APP.up){if(k<gov.k)APP.up=S.t+6;setScale(k);}}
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
  const d=hypot(x-S.px,y-S.py);S.speed=min(6,S.speed+d*2.2);if(S.sleep>.3)wake();approach(x,y);
  if(S.down&&!RU.on&&RU.arm&&hypot(x-RU.arm[2],y-RU.arm[3])>.018)rubStart(RU.arm);
  if(S.down&&S.z>1.4&&!S.drag&&!RU.on){S.mvd+=d;if(S.mvd>.012||S.panning){S.panning=1;const q=S.dragP||[0,0];S.dragP=[q[0]+x-S.px,q[1]+y-S.py];S.hold=0;S.downT=S.t;}}
  if(S.drag){S.orbitT[0]=clamp(S.orbitT[0]-(x-S.px)*1.1,-.68,.68);S.orbitT[1]=clamp(S.orbitT[1]-(y-S.py)*.7,-.42,.42);}
  S.px=x;S.py=y;S.last=S.t;S.inside=true;}
function wake(){S.sleep=min(S.sleep,.24);S.startle=1;S.last=S.t;S.glitch=1;}
const next=n=>{if(S.change!==null)return;S.change=n;blink({force:true,close:.085,hold:.16,open:.30,then:()=>{S.preset=((n%THEME.presets)+THEME.presets)%THEME.presets;Object.assign(ED.v,{p:S.preset,seed:1+floor(random()*998),outer:'',inner:'',ring:ED.D.ring});THEME.iris(S.preset,ED.v.seed*3.17);edSave();edShow();S.change=null;S.startle=.7;S.glitch=1;AU.change();}});};
const ptr=new Map();let pinch=0,tap=0;
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('pointerdown',e=>{AU.start();ptr.set(e.pointerId,e);try{cv.setPointerCapture(e.pointerId);}catch{}point(e);
  if(ptr.size===3){S.down=0;edToggle();return;}
  if(ptr.size===2){const [a,b]=[...ptr.values()];pinch=hypot(a.clientX-b.clientX,a.clientY-b.clientY);S.down=0;return;}
  if(e.button===2||e.button===1||e.shiftKey){S.drag=1;e.preventDefault();return;}
  S.down=1;S.downT=S.t;S.mvd=0;S.panning=0;S.dive=0;
  // on the skin round the eye, pressing and dragging is a finger; R makes it one anywhere
  const q=under(),out=q[1]>eUJ(q[0])+.03||q[1]<edJ(q[0])-.03||q[0]<-1.5||q[0]>1.1;RU.arm=S.rubK||S.z<=1.4&&out&&abs(q[0]+.1)<1.75&&abs(q[1])<1.0?[...q,S.px,S.py]:null;if(S.rubK)rubStart(q);});
addEventListener('pointermove',e=>{if(ptr.has(e.pointerId))ptr.set(e.pointerId,e);
  if(ptr.size===2){const [a,b]=[...ptr.values()],d=hypot(a.clientX-b.clientX,a.clientY-b.clientY);S.zoomT=clamp(S.zoomT+(d-pinch)*.0085,0,LZ);S.dive=0;pinch=d;const c=[(a.clientX+b.clientX)/2/innerWidth*2,-(a.clientY+b.clientY)/2/innerHeight*2];if(S.pc)S.dragP=[c[0]-S.pc[0],c[1]-S.pc[1]];S.pc=c;S.px=c[0]-1;S.py=c[1]+1;S.last=S.t;return;}
  point(e);},{passive:true});
const lift=e=>{ptr.delete(e.pointerId);S.pc=null;S.drag=null;if(!S.down)return;S.down=0;RU.arm=null;if(RU.on){RU.on=0;return;}if(S.panning){S.panning=0;return;}
  if(S.t-S.downT<.22&&e.type==='pointerup'){ // a poke
    if(S.t-tap<.33){tap=-9;next(S.preset+1);return;}tap=S.t;
    if(THEME.click){THEME.click();return;}
    S.flash=1;S.irr=min(1,S.irr+.07);AU.poke();}
  else S.startle=.35;};
addEventListener('pointerup',lift);addEventListener('pointercancel',lift);
document.addEventListener('pointerleave',()=>{S.inside=false;S.idleTo=S.t+.9;S.idle=[atan2(S.cur[0]*1.3,2.75),atan2(S.cur[1]*1.3,2.75)];});
cv.addEventListener('wheel',e=>{e.preventDefault();const k=e.deltaMode===1?28:1;S.zoomT=clamp(S.zoomT-e.deltaY*k*.0021,0,LZ);S.dive=0;S.last=S.t;},{passive:false});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(e.target.closest?.('.ed')&&!/^[a-z]$/.test(k)||/^(text|search)$/.test(e.target.type||''))return;if(k==='c'){if(e.ctrlKey||e.metaKey||e.altKey)return;if(!e.repeat)CR.down();S.last=S.t;AU.start();return;}S.last=S.t;AU.start();
  if(!(e.ctrlKey||e.metaKey||e.altKey)&&FXK[k]){if(!e.repeat){const q=FXK[k]();if(ED.el)Promise.resolve(q).then(edLit);}return;}
  if(k===' '){e.preventDefault();blink({hold:.12});}else if(k==='f'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{});}
  else if(k==='z'){S.dive=S.dive?0:S.zoomT>LZ-.05?-1:1;}else if(k==='x'){S.dive=S.dive?0:-1;}else if(k==='arrowup'||k==='arrowdown'){e.preventDefault();S.dive=0;S.zoomT=clamp(S.zoomT+(k==='arrowup'?.28:-.28),0,LZ);}
  else if(k==='m')AU.mute();else if(k==='p')toggleStats();else if(k==='+'||k==='=')nudge(1);else if(k==='-'||k==='_')nudge(-1);else if(k==='0')nudge(0);else if(k>='1'&&k<='9')next(+k-1);});

const FXK={a:()=>mood('affection'),s:()=>mood('sadness'),t:()=>mood('tiredness'),u:()=>mood('suspicion'),g:()=>mood('fear'),h:()=>mood('pain'),b:snap_,k:shed1,w:camToggle,n:micToggle,e:()=>edToggle(),r:()=>{S.rubK=1;},
  d:()=>{if(!FX.dryK){FX.dryK=true;FX.dryT=0;if(S.sleep>.3)wake();}},l:()=>{FX.lightK=true;if(S.t-FX.tapL<.35){S.keyT=[...K0];FX.lightK=false;FX.tapL=-9;}else FX.tapL=S.t;}};
const drop=k=>{if(k==='c'||!k)CR.up(k);if(k==='d'||!k)dryEnd();if(k==='l'||!k){if(FX.lightK&&k)edSave();FX.lightK=false;}if(k==='r'||!k)S.rubK=0;if(!k&&RU.on)RU.on=0;};
addEventListener('keyup',e=>drop(e.key.toLowerCase()));addEventListener('blur',()=>drop());document.addEventListener('visibilitychange',()=>{if(document.hidden)drop();});
// ---------- boot ----------
// wait until the card has finished what it was given, so loading never freezes the browser
const idle=async()=>{const f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();for(let i=0;i<900;i++){await new Promise(r=>setTimeout(r,4));if(gl.clientWaitSync(f,0,0)!==gl.TIMEOUT_EXPIRED)break;}gl.deleteSync(f);};
async function boot(){
  if(soft&&!self.EYE_Q&&!/[?&]run/.test(location.search)){cv.remove();note();return;}
  govStart();
  const need=[...progs],pend=()=>psc&&need.some(o=>!gl.getProgramParameter(o.p,psc.COMPLETION_STATUS_KHR));
  const pt={};while(pend()){for(const k in P)if(!pt[k]&&psc&&gl.getProgramParameter(P[k].p,psc.COMPLETION_STATUS_KHR))pt[k]=Math.round(performance.now());await new Promise(r=>setTimeout(r,16));}
  for(const o of need){ready(o);if(!psc)await new Promise(r=>setTimeout(r));}
  put('lid',.286,.478,0,0);put('gaze',0,0,1,0);put('res',1,1,1,1);pushFrame();
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);bakeNoise();
  const T0=performance.now(),took=[];for(const job of THEME.bakes()){const t=performance.now();job();gl.flush();await idle();took.push(Math.round(performance.now()-t));}
  THEME.iris(0,THEME.seed);edLoad(true);await idle();resize();targets();setup();pushFrame();await warm(idle);resize();setup();pushFrame();PB.key='';settleWin();await idle();self.EYE_T={pt,compiled:Math.round(T0),bakes:took,ready:Math.round(performance.now())};
  let last=performance.now();
  // at most two frames on their way to the screen, so the picture keeps up with the mouse and the rest of the PC stays smooth
  const sync=[];let seen=last,gaps=[],away=false;document.addEventListener('visibilitychange',()=>{away=true;});
  // movement runs on an even clock: frames reach the screen at slightly uneven moments, and passing that on to the eye would make it judder
  let pace=16.7,owed=0;const even=ms=>{pace+=(min(ms,50)-pace)*(ms>pace*2?.03:.10);owed=clamp(owed+ms-pace,-25,25);const d=owed*.10;owed-=d;return clamp(pace+d,1,50);};
  const go=t=>{requestAnimationFrame(go);if(self.EYE_MANUAL)return;const gap=t-seen;seen=t;if(gap>1&&gap<60){gaps.push(gap);if(gaps.length>40){gaps.sort((a,b)=>a-b);gov.ref=clamp(gaps[8],2,34);gaps=[];}}
    if(away||gap>4000){away=false;last=t-16;gov.iv=[];gov.settle=.6;} // back from another tab; a slow frame is not that
    while(sync.length&&gl.clientWaitSync(sync[0],0,0)!==gl.TIMEOUT_EXPIRED)gl.deleteSync(sync.shift());if(sync.length>1)return;
    const ms=t-last;if(ms<budget()*.86)return;last=t;TA.dt=ms/1000;if(busy())gov.iv=[];else (APP.on?governApp:govern)(ms);step(even(ms)/1000);timeGPU(render);sync.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0));gl.flush();stats();};
  self.EYE={APP,TA,viewY,ED,FX,EX,LO,RU,CAM,MIC,gl,P,S,T,F,WIN,PB,CT,TR,inside,tears:{TR_,tearInit,tearBase,tearStep,tearVol,relax,cur,UL,tearLight,CR,tears,water},settle:settleWin,busy,step,render,setup,next,blink,gov,get RT(){return RT;},get scale(){return scale;}};
  // the page opens on a still of this same frame, so the live eye starts open and simply takes over
  Object.assign(S,{awake:true,blink:0,pb:0,boot:1,nextBlink:S.t+2.6,last:S.t});let shown=0;const reveal=()=>{if(++shown<4)return requestAnimationFrame(reveal);document.documentElement.classList.add('live');};
  if(!self.EYE_MANUAL)requestAnimationFrame(reveal);
  requestAnimationFrame(go);
}
boot().catch(e=>{console.warn(e);self.EYE_ERR=String(e);cv.remove();});

}
