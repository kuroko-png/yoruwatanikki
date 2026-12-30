#version 300 es
precision highp float;
uniform vec2 R; uniform float SEED;
// ── 素材の番号 ──
#define IRON 1.
#define STEEL 2.
#define BRONZE 3.
#define GOLD 4.
#define CLAY 5.
#define DCLAY 6.
#define BONE 7.
#define WOOD 8.
#define LEATHER 9.
#define RED 10.
#define PURPLE 11.
#define STONE 12.
#define FLESH 13.
#define CRYV 14.
#define CRYB 15.
#define CRYG 16.
#define NAIL 17.
#define DIRT 18.
#define PAPER 19.
#define DARK 20.
#define EMBER 21.
#define SPIRIT 22.
#define SAND 23.
#define LACQ 24.
#define EYEM 25.
#define DIAL 26.
#define CRACK 27.
#define FEATHER 28.
#define RUNE 29.
#define SWIRL 30.
#define PI 3.14159265
// ── ざらつき ──
float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec3(3.1,1.7,5.3); a*=.5; } return s; }
float fb2(vec3 p){ return .5+(.6*vn(p)+.4*vn(p*2.1+4.)-.5)*.16; }  // 形のでこぼこ（アニメ調なので、ごく弱く）
float crk(vec3 p){ return abs(.68*vn(p)+.32*vn(p*2.2+7.)-.5); }  // ひび（0に近い所が線）
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
// ── 形の部品 ──
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float sph(vec3 p,float r){ return length(p)-r; }
float ell(vec3 p,vec3 r){ float k=length(p/r),k1=length(p/(r*r)); return k*(k-1.)/max(k1,1e-4); }
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
float capT(vec3 p,vec3 a,vec3 b,float r1,float r2){ vec3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(r1,r2,h); }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float cyl(vec3 p,float h,float r,float k){ vec2 d=vec2(length(p.xz)-r+k,abs(p.y)-h+k); return min(max(d.x,d.y),0.)+length(max(d,0.))-k; }
float cylz(vec3 p,float h,float r,float k){ return cyl(p.xzy,h,r,k); }
float tor(vec3 p,float a,float r){ return length(vec2(length(p.xz)-a,p.y))-r; }
float torz(vec3 p,float a,float r){ return tor(p.xzy,a,r); }
float ext(float d2,float z,float h,float k){ vec2 w=vec2(d2+k,abs(z)-h+k); return min(max(w.x,w.y),0.)+length(max(w,0.))-k; }
float octa(vec3 p,vec3 r){ p=abs(p)/r; return (p.x+p.y+p.z-1.)*.57*min(r.x,min(r.y,r.z)); }
// 壺（半径およそ1に収まる）。胴・首・口のふち・中のくぼみ
float jarS(vec3 p){ float d=ell(p-vec3(0,-.18,0),vec3(.80,.70,.80)); d=smax(d,-(p.y+.80),.12);
  d=smin(d,cyl(p-vec3(0,.46,0),.16,.44,.05),.16); d=smin(d,tor(p-vec3(0,.62,0),.46,.085),.05); return d; }
float jarH(vec3 p){ return cyl(p-vec3(0,.75,0),.42,.37,.05); }
float jarBand(vec3 p){ float b=0.; b+=smoothstep(.03,.0,abs(p.y-.17)); b+=smoothstep(.03,.0,abs(p.y+.02+.05*sin(atan(p.z,p.x)*9.))); b+=smoothstep(.03,.0,abs(p.y+.22)); return b; }
float jar(vec3 p){ float d=smax(jarS(p),-jarH(p),.06); d+=.012*jarBand(p)+.022*(fb2(p*5.)-.5); return d; }
void U(inout vec2 r,float d,float m){ if(d<r.x) r=vec2(d,m); }
float gBlade(vec3 p,float w,float y0,float y1,float tip,float th){ float hw=w*min(1.,(y1-p.y)/tip); float d2=max(abs(p.x)-hw,max(y0-p.y,p.y-y1)); float z=abs(p.z)+th*abs(p.x)/w*.75; return max(d2*.8,z-th)*.85; }
float chain(vec3 p,vec3 a,vec3 dir,int n,float s){ float d=1e3; for(int i=0;i<n;i++){ vec3 q=p-a-dir*float(i)*s*1.45; float an=atan(dir.x,-dir.y); q.xy*=rot(an); if(i%2==1) q.xz*=rot(1.5); q.y-=clamp(q.y,-s*.35,s*.35); d=min(d,torz(q,s*.42,s*.17)); } return d; }
float feather(vec3 p,float L,float w){ float y=clamp(p.y/L,0.,1.); float hw=w*pow(max(sin(PI*pow(y,.80)),0.),.50); p.z+=.10*p.x*p.x/w; float d2=max(abs(p.x)-hw,max(-p.y,p.y-L)); float sp=p.y*1.4-abs(p.x)*1.1; float d2n=.055*smoothstep(.72,.95,vn(vec3(sp*9.,sign(p.x)*3.,L*7.)))*smoothstep(.3,1.,abs(p.x)/max(hw,.01)); float d=ext(d2+d2n,p.z,.03,.02); d=min(d,capT(p,vec3(0,-.12,.02),vec3(0,L*.95,.02),.032,.010)); return d*.7; }
float heater(vec2 q){ q.x=abs(q.x); float a=q.y>.35? max(q.x-.75,q.y-.82) : length(vec2(q.x+.75,q.y-.35))-1.5; return a; }
float shieldS(vec3 p){ p.z+=.30*p.x*p.x+.06*p.y*p.y; float d2=heater(p.xy); return ext(d2,p.z,.055,.03); }
float skull(vec3 p){ float d=ell(p-vec3(0,.26,-.10),vec3(.555,.52,.66)); d=smin(d,ell(p-vec3(0,.16,.20),vec3(.47,.40,.42)),.12); d=smin(d,box(p-vec3(0,-.24,.28),vec3(.27,.28,.24),.13),.18); d=smin(d,ell(p-vec3(0,-.66,.24),vec3(.25,.15,.25)),.09);
  vec3 q=vec3(abs(p.x),p.yz); d=smin(d,capT(q,vec3(.24,-.13,.56),vec3(.47,-.02,.16),.085,.060),.07); d=smin(d,capT(q,vec3(.06,.13,.60),vec3(.40,.19,.42),.075,.060),.07); d=smin(d,capT(q,vec3(.40,-.10,.05),vec3(.27,-.62,.16),.085,.09),.08);
  d=smax(d,-ell(q-vec3(.225,.015,.60),vec3(.168,.150,.34)),.045); d=smax(d,-ell(q-vec3(.045,-.21,.66),vec3(.060,.115,.20)),.03); d=smax(d,-ell(q-vec3(.44,-.34,.36),vec3(.13,.17,.22)),.07); d=smax(d,-ell(q-vec3(.60,.20,.10),vec3(.10,.24,.28)),.10);
  float tz=smoothstep(.030,.0,abs(p.y+.505+.02*sin(p.x*9.))); float t=p.y<-.37&&p.y>-.64&&p.z>.30?1.:0.; d+=.030*tz*step(.25,p.z)+t*.020*smoothstep(.45,1.,cos(p.x*58.+.6*sin(p.x*23.))); d+=.030*(fb2(p*5.)-.5)+.010*(fb2(p*15.)-.5); return d; }
float sockets(vec3 p){ if(p.z<.18) return 0.; vec2 q=vec2(abs(p.x),p.y); float d=min(length((q-vec2(.228,.010))/vec2(.150,.132))-1.,length((q-vec2(.040,-.215))/vec2(.044,.090))-1.); return smoothstep(.06,-.04,d); }  // どくろの目と鼻の黒い所
float coin(vec3 p,float r){ float d=cyl(p,.045,r,.02); d+=.012*smoothstep(.05,.02,abs(length(p.xz)-r*.72)); return d; }
// ── 煙・炎（どれも白。返すのは濃さだけ） ──
struct P{ float v; float k; float e; float g; };
float smoke(vec2 uv,vec2 c,vec2 s,float z){ vec2 q=(uv-c)/s; if(q.y<0.||q.y>1.) return 0.; float o=0.; for(int i=0;i<3;i++){ float f=float(i),x=(f-1.)*.30*(.35+q.y)+.20*sin(q.y*6.5+z+f*2.1)*(.25+q.y); float w=.105*sin(PI*pow(q.y,.7))*(1.-.5*q.y)*(f==1.?1.25:.8); float top=f==1.?1.:.78; o=max(o,smoothstep(w,w-.03,abs(q.x-x))*step(q.y,top)*step(.005,w)); } return o; }
float flame(vec2 uv,vec2 c,float s,float z){ vec2 q=(uv-c)/s; float y=(q.y+.3)/2.1; if(y<0.||y>1.) return 0.; q.x+=.22*sin(q.y*3.2+z)*y; float w=.66*sqrt(y)*pow(1.-y,.85)*1.6; float o=smoothstep(w,w-.06,abs(q.x)); float y2=(q.y+.22)/1.15; float w2=y2>0.&&y2<1.?.40*sqrt(y2)*pow(1.-y2,.8)*1.5:0.; return o*(.62+.38*smoothstep(w2,w2-.06,abs(q.x))); }
