// 壺渡りの遺物37個の形。並びは relics の絵の並び（1段目＝叩く力など・2段目＝心得・3段目＝極意・4段目＝真髄。夜渡りは HIRE の順）
// a＝後ろの白い光の強さ  s＝形（map）と、いるときだけ matp（素材の座標）・special（素材の細工）・behind/front/soft（後ろの炎・手前の煙・ぼんやりした光）
const LIGHT = .34;
const HAND = `vec3 hold(vec3 p,float a,float b,float c){ p.xy*=rot(a); p.xz*=rot(b); p.yz*=rot(c); return p; }\n`;
const OBJ = [
// ───── 叩く力など ─────
{ n: '砥がれた指先', a: 0, s: `
vec3 L(vec3 p){ return hold(p,.62,.55,.15)/1.10+vec3(0,-.10,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 A=vec3(.05,-.98,-.05),B=vec3(.02,-.38,.10),C=vec3(-.02,.16,.12),D=vec3(0,.55,-.02);
 float d=capT(p,A,B,.27,.225); d=smin(d,capT(p,B,C,.215,.185),.05); d=smin(d,capT(p,C,D,.185,.135),.05); d=smin(d,ell(p-B-vec3(0,0,.03),vec3(.262,.20,.25)),.09); d=smin(d,ell(p-C-vec3(0,0,.03),vec3(.225,.16,.215)),.07);
 float w=exp(-pow((p.y-B.y)*5.5,2.))+exp(-pow((p.y-C.y)*6.5,2.))+.12; d+=.007*sin(p.y*88.+9.*vn(p*4.))*w+.075*(fb2(vec3(p.x*8.,p.y*2.2,p.z*8.))-.5)+.02*(fb2(p*14.)-.5);
 d=smax(d,-(p.y+.92+.10*vn(p*9.)),.03); U(r,d*.8,FLESH); U(r,capT(p,vec3(.05,-1.12,-.05),vec3(.04,-.8,-.03),.10,.10)+.03*(fb2(p*9.)-.5),BONE);
 vec3 q=p-vec3(0,.52,.10); q.x*=.82; float n=capT(q,vec3(0,-.12,.0),vec3(.0,.30,.05),.125,.085); n=smin(n,capT(q,vec3(.0,.28,.05),vec3(.02,.66,-.10),.085,.012),.03); n=smax(n,-(q.z+.02+q.y*.12),.04); U(r,n*.8+.005*sin(q.x*90.),NAIL); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '重たい握り拳', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.12,.50,-.30); return p*1.03+vec3(0,.04,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float d=box(p-vec3(0,.08,.0),vec3(.68,.46,.36),.22);
 for(int i=0;i<4;i++){ float x=(float(i)-1.5)*.345, k=i==0||i==3?-.05:.0; float f=capT(p,vec3(x,.46+k,.10),vec3(x,.40+k,.46),.185,.185); f=smin(f,capT(p,vec3(x,.40+k,.46),vec3(x,-.08,.52),.18,.165),.04); f=smin(f,capT(p,vec3(x,-.08,.52),vec3(x,-.16,.28),.165,.15),.04); d=smin(d,f,.045); }
 float th=capT(p,vec3(-.66,-.22,.16),vec3(-.30,-.36,.62),.20,.175); th=smin(th,capT(p,vec3(-.30,-.36,.62),vec3(.20,-.27,.70),.17,.13),.05); d=smin(d,th,.03);
 vec3 q=p; q.z*=1.18; d=smin(d,capT(q,vec3(0,-.30,-.05),vec3(.02,-1.05,-.12),.42,.38),.14); d+=.045*(fb2(p*4.2)-.5)+.02*(fb2(p*13.)-.5); d=smax(d,-(p.y+.98+.08*vn(p*8.)),.03); U(r,d*.75,IRON); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '商人の勘', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.38,.3,.18); return (p-vec3(0,.02,0)); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float y=clamp((p.y+.78)/1.0,0.,1.); float R0=.30+.42*pow(1.-y,2.0)+.05*smoothstep(.12,.0,y); float q=length(p.xz);
 float o=max((q-R0)*.72,max(-(p.y+.78),p.y-.24)); o=smin(o,ell(p-vec3(0,.20,0),vec3(.31,.19,.31)),.06); float in_=max((q-R0+.07)*.72,p.y-.16); float d=smax(o,-in_,.02);
 d-=.020*smoothstep(.030,.012,abs(p.y+.62))+.016*smoothstep(.026,.010,abs(p.y+.06))+.016*smoothstep(.026,.010,abs(p.y+.0)); d+=.016*(fb2(p*6.)-.5);
 d=smin(d,torz(p-vec3(0,.56,0),.17,.060),.05); U(r,d*.75,BRONZE); U(r,sph(p-vec3(.03,-.80,.05),.135),IRON); U(r,cap(p,vec3(.0,.0,.0),vec3(.03,-.78,.05),.03),IRON);
 float tw=.010*sin(p.y*46.+atan(p.z,p.x)*2.); U(r,capT(p,vec3(-.03,.66,.10),vec3(-.13,.98,.02),.055,.05)+tw,LEATHER); U(r,capT(p,vec3(-.13,.98,.02),vec3(.10,1.08,.0),.05,.05)+tw,LEATHER); U(r,capT(p,vec3(.10,1.08,.0),vec3(.05,.66,-.10),.05,.05)+tw,LEATHER); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '常夜の嗅覚', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.06,.4,.22); return (p-vec3(0,-.30,0))/.80; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); U(r,jar(p)*.70,DCLAY); U(r,ell(p-vec3(0,.44,0),vec3(.36,.05,.36))*.7,SWIRL); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==SWIRL){ s.v=.30; } else s.e=max(s.e,smoothstep(.026,.014,crk(p*2.7+7.))); }
void front(vec2 uv,inout float a){ a=smoke(uv,vec2(.02,.16),vec2(.55,.84),2.); }` },
{ n: '黄金の壺打ち', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.72,.35,.12); return p-vec3(0,.08,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=p-vec3(0,.52,0); float R0=.36+.05*cos(q.x*2.1); float d=cylz(q.yzx,.66,.40,.05); d=smin(d,1e3,.01); vec3 e=q.yxz; d=max(length(e.xz)-R0,abs(q.x)-.66); d=smax(d,box(q,vec3(.66,.5,.5),.05),.05);
 float ax=abs(q.x); d-=.032*smoothstep(.055,.03,abs(ax-.56))+.024*smoothstep(.035,.018,abs(ax-.38)); float an=atan(q.y,q.z); d-=.018*smoothstep(.2,.9,cos(an*6.))*smoothstep(.33,.24,ax); d+=.022*(fb2(p*5.)-.5); U(r,d*.75,GOLD);
 float h=cyl(p-vec3(0,-.42,0),.72,.095,.02); h-=.016*smoothstep(.2,1.,sin(p.y*34.+atan(p.z,p.x)))*step(p.y,-.22); U(r,h*.8,p.y<-.22?LEATHER:WOOD); U(r,ell(p-vec3(0,-1.16,0),vec3(.15,.11,.15)),GOLD); U(r,cyl(p-vec3(0,.11,0),.06,.135,.02),GOLD); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '留守番の小壺', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.07,.35,.16); return (p-vec3(0,.0,0))/.92; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); U(r,jar(p)*.72,CLAY); float c=ell(p-vec3(0,.60,0),vec3(.40,.115,.40))+.016*sin(p.x*21.+p.z*9.+4.*vn(p*4.))+.03*(fb2(p*6.)-.5); U(r,c*.6,RED);
 float w=.05*(fb2(p*9.)-.5); float s=sign(p.x); vec3 q=vec3(abs(p.x),p.yz); float d=capT(q,vec3(.70,.02,.18),vec3(.98,-.34,.36),.105,.080); d=smin(d,capT(q,vec3(.98,-.34,.36),vec3(.52,-.55,.80),.080,.065),.05); d=smin(d,sph(q-vec3(.72,.0,.2),.14),.05);
 for(int i=0;i<3;i++){ float a=float(i)*.10; d=smin(d,capT(q,vec3(.52,-.55,.80),vec3(.24,-.47-a*1.3,.90-a*.3),.05,.026),.03); } U(r,(d+w)*.75,WOOD);
 float f=capT(q,vec3(.32,-.74,.40),vec3(.42,-.93,.70),.13,.10); U(r,(f+w)*.75,WOOD); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '夜明けの一撃', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.42,.25,.1); return p; }
float cut(vec3 p){ return p.y-.05+.16*(vn(p*3.1+2.)-.5)+.07*(vn(p*9.)-.5); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float w=.13*(fb2(p*2.7+1.)-.5)+.035*(fb2(p*10.)-.5); vec3 u=p-vec3(.10,.13,0); float a=max(sph(u,.80)+w,-cut(u)+.02), b=max(sph(p+vec3(0,.10,0),.82)+w,cut(p+vec3(0,.10,0))+.02); U(r,min(a,b)*.6,CRACK); U(r,sph(p,.66)*.8,EMBER); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==CRACK){ s.v=.66; s.e=smoothstep(.030,.016,crk(p*2.3+3.)); s.e=max(s.e,smoothstep(.055,.035,abs(cut(p)))); } else s.e=1.; }
void soft(vec2 uv,inout float a){ vec2 q=uv; q*=rot(.42); a=.55*exp(-abs(q.y-.05)*7.)*exp(-abs(q.x)*1.6)*smoothstep(1.,.5,length(uv)); }` },
// ───── 心得（使い古した鉄・骨・木） ─────
{ n: '追跡者の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.62,.35,.30); return p*1.08-vec3(0,.18,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=p; float a=atan(q.z,q.x),k=2.*PI/3.; a=mod(a+k*.5,k)-k*.5; float l=length(q.xz); q.x=l*cos(a); q.z=l*sin(a);
 float d=capT(q,vec3(.05,-.10,0),vec3(.46,.10,0),.13,.105); d=smin(d,capT(q,vec3(.46,.10,0),vec3(.58,.48,0),.105,.080),.06); d=smin(d,capT(q,vec3(.58,.48,0),vec3(.24,.98,0),.082,.012),.05); d=smin(d,cyl(p-vec3(0,-.24,0),.24,.16,.04),.08); d-=.02*smoothstep(.04,.02,abs(p.y+.34)); d+=.03*(fb2(p*7.)-.5); U(r,d*.75,IRON);
 U(r,torz(p-vec3(0,-.60,0),.13,.055),IRON); U(r,chain(p,vec3(.02,-.86,0),normalize(vec3(.25,-1.,.1)),2,.30),IRON); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '守護者の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.14,.48,.08); return (p-vec3(0,.06,0))/1.0; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=p; q.z+=.30*p.x*p.x+.06*p.y*p.y; float h=heater(p.xy); float d=ext(h,q.z,.055,.03); d+=.05*(fb2(p*3.)-.5)*.6+.012*(fb2(p*11.)-.5); float gr=abs(sin(p.x*9.4)); d+=.012*smoothstep(.12,.0,gr); U(r,d*.7,WOOD);
 float rim=max(abs(h+.065)-.075,abs(q.z)-.10); rim=min(rim,max(min(abs(p.x)-.060,abs(p.y-.18)-.060),max(h,abs(q.z-.03)-.075))); vec2 rv=vec2(abs(p.x),p.y); U(r,rim*.6+.010*(fb2(p*9.)-.5),IRON); U(r,ell(q-vec3(0,.18,.08),vec3(.22,.22,.18))*.7+.01*(fb2(p*9.)-.5),BRONZE); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '鉄の目の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.62,.30,.05); return p*1.06-vec3(.02,0,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float y=abs(p.y); float d=length(vec2(length(p.xy-vec2(-1.21,0))-1.46,p.z))-mix(.130,.078,smoothstep(.1,1.1,y)); d=smax(d,y-1.17,.03); d+=.016*smoothstep(.030,.012,abs(y-1.03)); U(r,d*.85,WOOD);
 float g=length(vec2(length(p.xy-vec2(-1.21,0))-1.46,p.z))-.148+.016*sin(p.y*62.+p.z*9.); U(r,max(g,y-.20)*.75,BONE);
 for(int i=0;i<2;i++){ float yy=i==0?.52:.62; U(r,(length(vec2(length(vec2(length(p.xy-vec2(-1.21,0))-1.46,p.z))-.108,y-yy))-.030)*.8,BONE); }
 U(r,cap(vec3(p.x,y,p.z),vec3(-.235,0,0),vec3(-.235,1.05,0),.033),EMBER); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: 'レディの心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.18,.42,-.22); return p*1.04-vec3(-.06,-.18,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float d=cylz(p,.13,.74,.06); d=smin(d,torz(p-vec3(0,0,.11),.69,.060),.03); d=smax(d,-cylz(p-vec3(0,0,.20),.13,.62,.02),.02); d+=.012*(fb2(p*8.)-.5); d-=.010*smoothstep(.5,1.,cos(atan(p.y,p.x)*40.))*step(.70,length(p.xy)); U(r,d*.8,STEEL); U(r,cylz(p-vec3(0,0,.05),.05,.63,.01),DIAL);
 vec3 q=p-vec3(0,0,.125); U(r,capT(q,vec3(-.03,-.10,0),vec3(.13,.36,0),.034,.014),DARK); U(r,capT(q,vec3(.08,.03,0),vec3(-.32,-.10,0),.040,.018),DARK); U(r,sph(q,.05),BRONZE);
 U(r,cyl(p-vec3(0,.84,0),.10,.10,.03)+.01*cos(atan(p.z,p.x)*12.),STEEL); U(r,torz(p-vec3(0,1.05,0),.15,.040),STEEL); U(r,chain(p,vec3(.18,1.12,0),normalize(vec3(1.,-.55,.0)),3,.20),STEEL); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==DIAL){ float t=atan(p.y,p.x),l=length(p.xy); s.v=1.; s.k=max(smoothstep(.90,.94,cos(t*12.))*smoothstep(.02,.0,abs(l-.50)-.055),smoothstep(.016,.008,abs(l-.40))*.55); } }` },
{ n: '無頼漢の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.48,.5,.28); return p/.94; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float d=jar(p); U(r,d*.65,CLAY); float a=atan(p.z,p.x); float tw=.016*sin(a*26.+p.y*36.);
 float ro=tor(p-vec3(0,.36,0),.50,.062); ro=min(ro,tor(p-vec3(0,.27,0),.55,.062)); U(r,(ro+tw)*.7,BONE); vec3 h=p-vec3(-.20,.31,.52); U(r,(ell(h,vec3(.15,.13,.12))+tw)*.7,BONE); U(r,(capT(p,vec3(-.18,.26,.60),vec3(-.24,-.20,.84),.055,.040)+tw)*.7,BONE); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==BONE) s.v=.80; else { s.k=0.; float t=atan(p.x,p.z)/1.05,id=floor(t),u=(fract(t)-.5)*.80,y=p.y,lo=-.42-.22*fract(id*.61+.3); float zg=.075*(abs(fract(y*2.6+id*.37)-.5)*4.-1.)+.05*sin(id*3.); float wd=.026*smoothstep(lo,lo+.35,y); float ck=smoothstep(wd,wd-.012,abs(u-zg))*step(lo,y)*step(y,.14); float br=smoothstep(.018,.008,abs((u-zg)-(y+.12)*.9))*step(0.,u-zg)*step(u-zg,.17); s.k=max(max(ck,br),smoothstep(.45,.75,jarBand(p))*step(.1,p.y)); } }` },
{ n: '復讐者の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.10,.55,.02); return (p-vec3(0,.02,.0))/1.10; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float d=skull(p); U(r,d*.65,BONE); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==BONE) s.k=max(s.k,sockets(p)); }` },
{ n: '隠者の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.42,.3,.1); return p*1.06-vec3(-.02,-.02,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float g=.05*(fb2(vec3(p.x*9.,p.y*3.,p.z*9.))-.5); float d=capT(p,vec3(.06,-1.10,0),vec3(-.05,-.55,.02),.070,.095); d=smin(d,capT(p,vec3(-.05,-.55,.02),vec3(.04,.02,0),.095,.115),.06); d=smin(d,capT(p,vec3(.04,.02,0),vec3(-.34,.34,.05),.115,.090),.06); d=smin(d,capT(p,vec3(-.34,.34,.05),vec3(-.36,.76,.02),.090,.070),.06); d=smin(d,capT(p,vec3(-.36,.76,.02),vec3(-.02,1.06,0),.070,.035),.05);
 d=smin(d,capT(p,vec3(.04,.02,0),vec3(.38,.30,-.02),.105,.075),.06); d=smin(d,capT(p,vec3(.38,.30,-.02),vec3(.42,.70,.0),.075,.045),.05); d=smin(d,capT(p,vec3(.42,.70,0),vec3(.26,.92,.04),.045,.018),.04); d=smin(d,capT(p,vec3(-.02,-.35,.0),vec3(.20,-.18,.10),.06,.02),.05); U(r,(d+g)*.75,WOOD);
 vec3 q=p-vec3(.03,.52,.02); q.xz*=rot(.5); U(r,octa(q,vec3(.23,.42,.23))-.01,CRYV); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '執行者の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.72,.30,.12); p.x+=.16*p.y*p.y-.10; return p-vec3(0,-.02,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float w=.115; float tip=clamp((1.28-p.y)/.24,0.,1.); float x=p.x; float d2=max(max(x-w,-x-w+(1.-tip)*.23),max(-.42-p.y,p.y-1.28)); float th=mix(.052,.006,smoothstep(-.02,.115,-x*1.+0.)); float d=max(d2,abs(p.z)-th)*.7; d+=.006*(fb2(p*9.)-.5); U(r,d,STEEL);
 U(r,cyl(p-vec3(0,-.45,0),.035,.215,.02)-.0,BRONZE); vec3 q=p-vec3(0,-.86,0); q.x*=.82; float g=cyl(q,.38,.105,.03); float a=atan(q.z,q.x); g-=.020*smoothstep(-.2,.6,sin(p.y*30.+a*2.)*sin(p.y*30.-a*2.)); U(r,g*.75,LEATHER); U(r,cyl(p-vec3(0,-1.26,0),.05,.12,.03),BRONZE); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==STEEL){ float h=p.x+.02+.035*sin(p.y*9.)+.02*sin(p.y*23.); s.v=mix(.66,1.,smoothstep(.01,-.01,h)); s.g=0.; } }` },
{ n: '学者の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.72,.40,.10); return p-vec3(0,.36,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float a=atan(p.y,p.x); float d=torz(p,.60,.095); d=min(d,max(abs(length(p.xy)-.60)-.05,abs(p.z)-.13)); d-=.012*smoothstep(.6,1.,cos(a*24.)); d+=.012*(fb2(p*8.)-.5); U(r,d*.8,BRONZE);
 U(r,cyl(p-vec3(0,-.78,0),.11,.085,.03),BRONZE); U(r,cyl(p-vec3(0,-.90,0),.035,.13,.02),BRONZE); float h=cyl(p-vec3(0,-1.24,0),.34,.115+.02*cos(p.y*9.),.05); U(r,h*.85,WOOD); U(r,ell(p-vec3(0,-1.60,0),vec3(.12,.08,.12)),BRONZE); U(r,ell(p,vec3(.575,.575,.09)),CRYG); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==CRYG){ float d=p.x+p.y*.8+.10; s.v=.56; s.g=0.; s.e=max(smoothstep(.09,.07,abs(d)),smoothstep(.035,.02,abs(d-.22)))*.85; } }` },
{ n: '葬儀屋の心得', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,2.42,.45,.10); return p-vec3(0,.02,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=p-vec3(0,.66,0); q.z+=.30*q.x*q.x-.05-.10*q.y*q.y; float w=q.y>.12? .36*sqrt(max(1.-pow((q.y-.12)/.50,2.),0.001)) : .36; float d2=max(abs(q.x)-w,max(-q.y-.36,q.y-.62)); float d=ext(d2,q.z,.040,.02); d=smin(d,capT(p,vec3(0,.12,-.02),vec3(0,.72,.05),.090,.030),.08); d+=.022*(fb2(p*7.)-.5); U(r,d*.6,IRON);
 float h=capT(p,vec3(.0,.22,-.02),vec3(.02,-1.02,0),.075,.070)+.025*(fb2(vec3(p.x*9.,p.y*2.,p.z*9.))-.5); U(r,h*.85,WOOD); float t=cap(p,vec3(-.24,-1.08,0),vec3(.26,-1.06,0),.075); U(r,t+.02*(fb2(p*8.)-.5),WOOD); U(r,cyl(p-vec3(0,.20,-.02),.07,.105,.02),IRON);
 vec3 e=p-vec3(.04,1.02,.13); float s=ell(e,vec3(.27,.24,.13))+.16*(fb2(p*6.)-.5)+.05*(fb2(p*15.)-.5); U(r,(.15*(vn(p*7.)-.5)+s*.55)*.6,DIRT); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
// ───── 極意（青銅・銀。ほのかに力を帯びる） ─────
{ n: '追跡者の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.10,.35,.20); return p*1.02-vec3(0,.02,0); }
vec3 J(vec3 p){ return (p-vec3(0,-.40,0))/.62; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); U(r,jar(J(p))*.45,CLAY); vec3 q=p; float a=atan(q.z,q.x)+.5,k=2.*PI/4.; a=mod(a+k*.5,k)-k*.5; float l=length(q.xz); q.x=l*cos(a); q.z=l*sin(a);
 float d=capT(q,vec3(.04,.62,0),vec3(.50,.40,0),.115,.095); d=smin(d,capT(q,vec3(.50,.40,0),vec3(.66,-.05,0),.095,.080),.06); d=smin(d,capT(q,vec3(.66,-.05,0),vec3(.60,-.48,0),.080,.055),.05); d=smin(d,capT(q,vec3(.60,-.48,0),vec3(.38,-.74,0),.055,.012),.04); d=smin(d,cyl(p-vec3(0,.70,0),.12,.17,.04),.06); d+=.022*(fb2(p*7.)-.5); U(r,d*.75,STEEL); U(r,torz(p-vec3(0,.93,0),.12,.048),STEEL); return r; }
vec3 matp(vec3 p,float m){ p=L(p); return m==CLAY?J(p):p; }` },
{ n: '守護者の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.10,-.42,.10); return p; }
vec3 J(vec3 p){ p=(p-vec3(.34,-.52,.46))/.50; p.xy*=rot(.12); return p; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); U(r,jar(J(p))*.36,CLAY); vec3 s=(p-vec3(-.08,.16,-.10))/1.02; vec3 q=s; q.z+=.30*s.x*s.x+.06*s.y*s.y; float h=heater(s.xy); float d=ext(h,q.z,.055,.03); d+=.010*(fb2(s*8.)-.5); float o=abs(length(s.xy-vec2(0,.12))-.40); d-=.022*smoothstep(.05,.02,o); U(r,d*.7,STEEL);
 float rim=max(abs(h+.07)-.075,abs(q.z)-.10); U(r,rim*.6,BRONZE); U(r,ell(q-vec3(0,.12,.07),vec3(.20,.20,.16))*.7,BRONZE); float an=atan(s.y-.12,s.x); float sp=max(max(abs(sin(an*2.))*length(s.xy-vec2(0,.12))-.055,length(s.xy-vec2(0,.12))-.40),abs(q.z-.04)-.055); U(r,sp*.6,BRONZE); return r; }
vec3 matp(vec3 p,float m){ p=L(p); return m==CLAY?J(p):p; }` },
{ n: '鉄の目の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.52,.25,.12); return p*1.14-vec3(0,.06,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); for(int i=0;i<3;i++){ float f=float(i)-1.; vec3 q=p-vec3(0,-.25,.07*abs(f)-.03); q.xy*=rot(f*.24); q.y-=.03*f; float a=f*1.1; vec3 h=q; h.xz*=rot(.5+a);
  U(r,cap(q,vec3(0,-1.0,0),vec3(0,.98,0),.042)+.006*(fb2(q*9.)-.5),WOOD); float y=q.y-1.02; float w=.19*clamp((.42-y)/.42,0.,1.)*smoothstep(-.12,.02,y); float d=max(abs(h.x)-w,max(-y-.10,y-.42)); d=max(d,abs(h.z)-.05*(1.-abs(h.x)/.2)); U(r,d*.6,STEEL); U(r,cyl(q-vec3(0,.90,0),.07,.062,.01),BRONZE);
  float yy=q.y+.72; vec3 g=q; float b=max(abs(g.x)-.17*smoothstep(-.32,-.16,yy)*smoothstep(.34,.0,yy),abs(g.z)-.022); b=max(b,abs(yy)-.33); float b2=max(abs(g.z)-.17*smoothstep(-.32,-.16,yy)*smoothstep(.34,.0,yy),abs(g.x)-.022); b2=max(b2,abs(yy)-.33); U(r,min(b,b2)*.6,FEATHER); }
 float t=cyl(p-vec3(0,-.30,.0),.13,.165,.05)-.014*sin(p.y*70.); vec3 e=p; U(r,t*.7,LEATHER); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: 'レディの極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.10,.22,.12); return p/1.22; }
void dag(inout vec2 r,vec3 p){ p.x+=.10*p.y*p.y-.04; float hw=.150*min(1.,(1.10-p.y)/.55); float d2=max(abs(p.x)-hw,max(-p.y-.16,p.y-1.10)); float d=max(d2,abs(p.z)-.055*(1.-abs(p.x)/.18)-.004); d+=.016*smoothstep(.030,.012,abs(p.x))*step(p.y,.72); U(r,d*.65,STEEL);
 float g=capT(vec3(abs(p.x),p.yz),vec3(0,-.20,0),vec3(.30,-.10,0),.075,.045); U(r,g*.9,BRONZE); float h=capT(p,vec3(0,-.24,0),vec3(0,-.72,0),.075,.085)-.012*sin(p.y*62.+atan(p.z,p.x)); U(r,h*.8,PURPLE); U(r,sph(p-vec3(0,-.80,0),.105),BRONZE); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 a=p-vec3(-.02,-.10,.09); a.xy*=rot(-.62); dag(r,a); vec3 b=p-vec3(.02,-.10,-.09); b.x=-b.x; b.xy*=rot(-.62); dag(r,b); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '無頼漢の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.04,-.30,.42); return p-vec3(0,.06,0); }
vec3 J(vec3 p){ p=(p-vec3(-.30,.10,-.12))/.74; p.xy*=rot(1.92); return p; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=J(p); float d=jar(q); d=smax(d,-sph(q-vec3(-.55,-.30,.62),.36)-.10*(vn(q*6.)-.5),.02); U(r,d*.5,CLAY);
 for(int i=0;i<15;i++){ float f=float(i); vec3 o=vec3(.20+.62*h1(vec3(f,1.,3.)),-.56+.05*mod(f,4.)+.10*h1(vec3(f,5.,1.)),-.20+.85*h1(vec3(f,2.,7.))); if(i<4) o=vec3(.40+.09*f,-.12-.13*f,.05*f); vec3 c=p-o; c.xy*=rot(1.4*(h1(vec3(f,9.,2.))-.5)+(i<4?.9:0.)); c.yz*=rot(1.5*(h1(vec3(f,4.,8.))-.35)); U(r,coin(c,.185)*.85,GOLD); } return r; }
vec3 matp(vec3 p,float m){ p=L(p); return m==CLAY?J(p):p; }` },
{ n: '復讐者の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.02,.25,.10); return p-vec3(0,-.20,0); }
vec3 S(vec3 p,int i){ vec3 o=i==0?vec3(-.42,-.40,.16):i==1?vec3(.44,-.42,.04):vec3(.02,.22,.0); float a=i==0?.45:i==1?-.40:.06; p=(p-o)/.56; p.xz*=rot(a); p.xy*=rot(a*.3); return p; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); for(int i=0;i<3;i++){ vec3 q=S(p,i); U(r,skull(q)*.38,BONE); vec3 e=vec3(abs(q.x),q.yz); U(r,ell(e-vec3(.225,.0,.38),vec3(.050,.050,.04))*.45,SPIRIT); } return r; }
vec3 matp(vec3 p,float m){ p=L(p); vec3 b=S(p,0); for(int i=1;i<3;i++){ vec3 q=S(p,i); if(skull(q)<skull(b)) b=q; } return b; }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==BONE) s.k=max(s.k,sockets(p)); }
void behind(vec2 uv,inout float a){ a=max(flame(uv,vec2(.0,.18),.42,3.),max(flame(uv,vec2(-.40,-.18),.32,5.),flame(uv,vec2(.44,-.20),.32,8.))); }` },
{ n: '隠者の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.30,.2,.42); return p; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); U(r,(sph(p,.40)+.03*(fb2(p*5.)-.5))*.8,SWIRL); for(int i=0;i<9;i++){ float f=float(i),a=f*.698+.3*h1(vec3(f,2.,2.)),l=.74+.30*h1(vec3(f,3.,1.)); vec3 q=p-vec3(cos(a)*l,.20*(h1(vec3(f,7.,1.))-.5),sin(a)*l); q.xy*=rot(f*1.7); q.yz*=rot(f*.9); float s=.13+.12*h1(vec3(f,5.,5.)); U(r,(octa(q,vec3(s*.75,s*1.6,s*.7))-.008)*.8,CRYV); }
 vec3 q=p; float a=atan(q.z,q.x); U(r,tor(q,.62+.02*sin(a*3.),.032),STEEL); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==SWIRL){ float t=atan(p.z,p.x); s.v=mix(.48,1.,smoothstep(.47,.50,vn(vec3(cos(t+p.y*7.)*1.5,p.y*5.,sin(t+p.y*7.)*1.5)))); s.g=1.; } }` },
{ n: '執行者の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.72,.34,.10); p.x+=.13*p.y*p.y-.08; return p-vec3(0,-.02,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=p; q.x*=.74; float s=cyl(q-vec3(0,-.50,0),.86,.115,.05); s+=.006*(fb2(p*9.)-.5); U(r,s*.75,LACQ); U(r,cyl(q-vec3(0,-1.32,0),.10,.130,.04),BRONZE); U(r,cyl(q-vec3(0,.30,0),.075,.132,.03),BRONZE); U(r,cyl(p-vec3(0,.42,0),.035,.225,.02),BRONZE);
 vec3 g=p-vec3(0,.80,0); g.x*=.82; float a=atan(g.z,g.x); float h=cyl(g,.34,.105,.03)-.020*smoothstep(-.2,.6,sin(p.y*30.+a*2.)*sin(p.y*30.-a*2.)); U(r,h*.75,LEATHER); U(r,cyl(p-vec3(0,1.17,0),.05,.12,.03),BRONZE);
 for(int i=0;i<4;i++){ vec3 c=q-vec3(0,.05-float(i)*.085,0); c.y+=.10*c.x*(i%2==0?1.:-1.); U(r,(tor(c,.125,.034)+.008*sin(a*22.))*.8,RED); } U(r,(capT(p,vec3(.14,-.05,.10),vec3(.36,-.36,.18),.042,.036)+.01*sin(p.y*60.))*.8,RED); U(r,(capT(p,vec3(.36,-.36,.18),vec3(.24,-.74,.20),.036,.062)+.012*sin(p.y*60.))*.8,RED); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '学者の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,.26,.62,.34); return p; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float c=box(p-vec3(0,0,.19),vec3(.66,.90,.045),.035); c=min(c,box(p-vec3(0,0,-.19),vec3(.66,.90,.045),.035)); vec3 q=p-vec3(-.62,0,0); float sp=max(length(vec2(q.x*.75,q.z))-.235,max(q.x-.06,abs(p.y)-.90)); sp-=.028*smoothstep(.05,.02,abs(abs(p.y)-.50)); c=smin(c,sp,.03); c+=.014*(fb2(p*7.)-.5); float o=length(p.xy)-.0; c-=.016*smoothstep(.03,.012,abs(o-.34))*step(.1,p.z); c-=.012*smoothstep(.02,.01,abs(max(abs(p.x)-.52,abs(p.y)-.76)))*step(.1,p.z); U(r,c*.7,LEATHER);
 U(r,box(p-vec3(.0,0,0),vec3(.60,.84,.155),.02),PAPER); vec3 k=vec3(p.x-.60,abs(p.y)-.82,abs(p.z)-.19); float cn=max(box(k,vec3(.13,.13,.062),.02),-(k.x+k.y+.10)*.7); U(r,cn,BRONZE); U(r,box(p-vec3(.52,.05,.0),vec3(.20,.10,.255),.03),LEATHER); U(r,box(p-vec3(.46,.05,.25),vec3(.10,.13,.035),.02),BRONZE);
 vec3 e=p-vec3(.0,.0,.235); U(r,ell(e,vec3(.13,.13,.06)),CRYG); U(r,torz(e,.145,.030),BRONZE); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '葬儀屋の極意', a: 0, s: `
vec3 L(vec3 p){ p=hold(p,-.30,.55,.16); return p/1.06; }
float hx(vec2 p,float g){ float y=p.y,x=abs(p.x); float a=(x-.50-g)*.0; float up=dot(vec2(x-.50,y-.46),normalize(vec2(.50,.20))), dn=dot(vec2(x-.50,y-.46),normalize(vec2(1.42,-.22))); return max(max(up,dn),max(y-1.0,-y-1.0))-g; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float w=.02*(fb2(vec3(p.x*8.,p.y*2.,p.z*8.))-.5); float b=ext(hx(p.xy,.0),p.z+.08,.20,.03)+w; U(r,b*.75,WOOD); vec3 q=p; q.xy*=rot(-.05); q.x-=.03; float l=ext(hx(q.xy,.045),q.z-.17,.055,.03)+w; l=min(l,ext(hx(q.xy,-.10),q.z-.23,.050,.03)+w); l+=.010*smoothstep(.10,.0,abs(sin(q.x*8.5))); U(r,l*.7,WOOD);
 float bd=max(hx(q.xy,.065),max(min(abs(q.y-.46),abs(q.y+.62))-.055,abs(q.z-.10)-.20)); U(r,bd*.7,BRONZE); vec3 e=q-vec3(0,.06,.285); float cr=min(box(e-vec3(0,-.03,0),vec3(.040,.30,.03),.012),box(e-vec3(0,.10,0),vec3(.155,.040,.03),.012)); U(r,torz(e-vec3(0,.10,0),.105,.028),BRONZE); U(r,box(e-vec3(0,-.10,0),vec3(.036,.26,.03),.012),BRONZE); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
// ───── 真髄（黄金。追憶のような光） ─────
{ n: '追跡者の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,-.66,.30,.08); return p-vec3(0,-.10,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float hw=.205*min(1.,(1.32-p.y)/.34); float d2=max(abs(p.x)-hw,max(-p.y-.30,p.y-1.32)); float d=max(d2,abs(p.z)-.075*(1.-abs(p.x)/.24)-.003); d+=.024*smoothstep(.062,.040,abs(p.x))*step(p.y,.95); d+=.010*(fb2(p*8.)-.5); U(r,d*.65,abs(p.x)<.055&&p.y<.95?GOLD:STEEL);
 vec3 q=vec3(abs(p.x),p.yz); float g=capT(q,vec3(0,-.34,0),vec3(.34,-.30,0),.105,.075); g=smin(g,capT(q,vec3(.34,-.30,0),vec3(.50,-.14,0),.075,.050),.05); g=smin(g,ell(p-vec3(0,-.33,.06),vec3(.14,.14,.10)),.03); U(r,g*.85,GOLD); U(r,(cyl(p-vec3(0,-.72,0),.32,.078,.02)-.014*sin(p.y*58.+atan(p.z,p.x)))*.8,LEATHER); U(r,ell(p-vec3(0,-1.10,0),vec3(.14,.13,.14)),GOLD); U(r,sph(p-vec3(0,-.33,.13),.062),CRYB); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '守護者の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,.0,.24,.05); return p; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); for(int i=0;i<5;i++){ float f=float(i); vec3 q=vec3(abs(p.x)-.16-.03*f,p.y+.42-.10*f,p.z+.16+.045*f); q.xy*=rot(-(1.42-.27*f)); U(r,feather(q,.92+.13*f-.018*f*f,.155)*.9,FEATHER); }
 vec3 s=(p-vec3(0,-.06,.12))/.70; vec3 q=s; q.z+=.30*s.x*s.x+.06*s.y*s.y; float h=heater(s.xy); float d=ext(h,q.z,.075,.04); float k=1e3; k=min(k,abs(dot(s.xy-vec2(-.2,.3),normalize(vec2(.8,.5))))+step(.30,length(s.xy-vec2(-.2,.3)))); k=min(k,abs(dot(s.xy-vec2(.25,.05),normalize(vec2(.9,.35))))+step(.36,length(s.xy-vec2(.25,.05)))); k=min(k,abs(dot(s.xy-vec2(-.1,-.35),normalize(vec2(.6,.7))))+step(.26,length(s.xy-vec2(-.1,-.35)))); d+=.050*smoothstep(.035,.0,k); d+=.018*(fb2(s*6.)-.5); d-=.03*smoothstep(.08,.03,abs(h+.12)); U(r,d*.45,GOLD); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '鉄の目の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,-.60,.28,.05); return p*1.13-vec3(-.12,0,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=vec3(p.x,abs(p.y),p.z); q.z*=.85; float d=capT(q,vec3(.40,0,0),vec3(.34,.22,0),.090,.092); d=smin(d,capT(q,vec3(.34,.22,0),vec3(.40,.62,0),.092,.080),.12); d=smin(d,capT(q,vec3(.40,.62,0),vec3(.12,1.02,0),.080,.055),.12); d=smin(d,capT(q,vec3(.12,1.02,0),vec3(-.16,1.10,0),.055,.045),.04); d=smin(d,capT(q,vec3(-.16,1.10,0),vec3(-.24,1.26,0),.045,.022),.04); d+=.012*(fb2(p*8.)-.5)-.014*smoothstep(.05,.02,abs(q.y-.40))-.014*smoothstep(.05,.02,abs(q.y-.78)); U(r,d*.85,GOLD); U(r,(cyl(p-vec3(.385,0,0),.18,.112,.03)-.010*sin(p.y*60.))*.85,LEATHER);
 U(r,cap(q,vec3(-.60,0,0),vec3(-.17,1.12,0),.026),EMBER); U(r,cap(p,vec3(-.62,0,0),vec3(.86,0,0),.036),WOOD); float x=p.x-.86; float w=.155*clamp((.36-x)/.36,0.,1.); U(r,max(max(abs(p.y)-w,abs(p.z)-.045*(1.-abs(p.y)/.17)),max(-x,x-.36))*.65,STEEL); float yy=p.x+.44; U(r,max(max(abs(p.y)-.13*smoothstep(-.2,-.08,yy)*smoothstep(.22,.0,yy),abs(p.z)-.02),abs(yy)-.2)*.6,FEATHER); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: 'レディの真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,-.26,.35,.14); return p/1.02; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 y=vec3(p.x,abs(p.y),p.z); float d=cyl(y-vec3(0,.90,0),.075,.56,.03); d=smin(d,cyl(y-vec3(0,.78,0),.05,.46,.03),.03); d-=.014*smoothstep(.03,.01,abs(length(p.xz)-.50)); for(int i=0;i<3;i++){ float a=float(i)*2.094+.55; d=min(d,cyl(p-vec3(cos(a)*.47,0,sin(a)*.47),.80,.050+.018*cos(p.y*13.),.01)); } d+=.010*(fb2(p*8.)-.5); U(r,d*.85,GOLD); U(r,torz(p.xzy.xzy-vec3(0,0,0),50.,.1),GOLD);
 float g=min(ell(y-vec3(0,.40,0),vec3(.36,.37,.36)),1e3); g=smin(g,cyl(p,.12,.055,.02),.10); U(r,g,DIAL); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==DIAL){ float t=p.y<0.? smoothstep(-.30,-.32,p.y+.10*(1.-length(p.xz)*2.5)) : smoothstep(.36,.34,p.y); s.v=mix(.66,1.,t); s.g=0.; s.e=smoothstep(.05,.03,length(p.xz))*step(abs(p.y),.5); } }` },
{ n: '無頼漢の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,-.40,.30,.08); return p*1.05-vec3(.0,.05,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec2 q=vec2(abs(p.x),p.y-.50); float d2=max(length(vec2(q.x+.14,q.y))-.94,.56-length(vec2(q.x-.42,abs(q.y)-.88))); d2=max(d2,.0-q.x); float th=mix(.115,.012,clamp(q.x/.80,0.,1.)); float d=max(d2,abs(p.z)-th); d+=.010*(fb2(p*7.)-.5); float e=length(vec2(q.x+.14,q.y)); d-=.016*smoothstep(.03,.012,abs(e-.70)); U(r,d*.65,e>.74?STEEL:GOLD);
 float h=cyl(p-vec3(0,-.18,0),1.06,.078,.03); h-=.016*smoothstep(.2,1.,sin(p.y*30.+atan(p.z,p.x)))*step(p.y,-.45); U(r,h*.8,p.y<-.45?LEATHER:WOOD); U(r,cyl(p-vec3(0,.50,0),.30,.125,.04),GOLD); U(r,ell(p-vec3(0,.95,0),vec3(.10,.20,.10)),GOLD); U(r,ell(p-vec3(0,-1.24,0),vec3(.13,.12,.13)),GOLD); U(r,ell(p-vec3(0,.50,.11),vec3(.11,.11,.07)),GOLD); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '復讐者の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,-.16,.38,.10); return (p-vec3(0,-.03,0))/1.02; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 q=vec3(abs(p.x),p.yz); float d=capT(q,vec3(.0,-.70,0),vec3(.42,-.52,0),.17,.150); d=smin(d,capT(q,vec3(.42,-.52,0),vec3(.60,-.10,0),.150,.095),.08); d=smin(d,capT(q,vec3(.60,-.10,0),vec3(.46,.38,0),.095,.078),.06); d=smin(d,capT(q,vec3(.46,.38,0),vec3(.62,.80,0),.078,.062),.05); d=smin(d,capT(q,vec3(.62,.80,0),vec3(.86,.86,0),.062,.035),.04); d=smin(d,tor((q-vec3(.80,.74,0)).xzy,.085,.030),.03); d-=.014*smoothstep(.05,.02,abs(q.y-.10)); d+=.012*(fb2(p*8.)-.5); U(r,d*.85,GOLD); U(r,cap(q,vec3(0,.56,.02),vec3(.60,.56,.02),.058),GOLD); U(r,ell(p-vec3(0,-.66,.12),vec3(.12,.12,.09)),CRYB);
 for(int i=0;i<5;i++){ float x=(float(i)-2.)*.155; U(r,cap(p,vec3(x*.8,-.60,.06),vec3(x,.56,.06),.022),EMBER); U(r,sph(p-vec3(x,.56,.09),.040),BRONZE); } return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '隠者の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,.10,.15,.28); return (p-vec3(-.04,-.04,0))/1.0; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); float a=atan(p.z,p.x); vec3 b=p-vec3(0,-.52+.07*sin(a*2.+.6)+.04*sin(a*5.),0); float d=ell(b,vec3(1.12,.085,1.0)); float c=capT(p,vec3(0,-.50,0),vec3(-.02,.02,0),.56,.36); c=smin(c,capT(p,vec3(-.02,.02,0),vec3(.10,.42,-.02),.35,.20),.12); c=smin(c,capT(p,vec3(.10,.42,-.02),vec3(.40,.70,.0),.19,.10),.10); c=smin(c,capT(p,vec3(.40,.70,0),vec3(.66,.60,.06),.10,.030),.06); c+=.030*sin(p.y*15.+3.*vn(p*3.)+a)*smoothstep(-.35,.1,p.y); c=max(c,-(p.y+.56)); d=smin(d,c,.10); d+=.05*(fb2(p*3.6)-.5); U(r,d*.55,PURPLE);
 vec3 h=p-vec3(0,-.32,0); h.xy*=rot(.04); float g=max(abs(length(h.xz)-.475)-.045,abs(h.y)-.085); g-=.012*smoothstep(.03,.01,abs(abs(h.y)-.06)); U(r,g*.6,GOLD); vec3 k=p-vec3(-.10,-.31,.50); k.xy*=rot(.785); U(r,box(k,vec3(.12,.12,.05),.02),GOLD); U(r,octa(k.xyz-vec3(0,0,.04),vec3(.11,.11,.08)),CRYV); return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '執行者の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,-.03,.40,.24); return p/.90; }
const vec3 N=vec3(-.4226,.9063,0.);
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 a=p+vec3(.05,.10,0), b=p-vec3(.24,.24,.0); float da=dot(a,N)-.08, db=dot(b,N)-.08; float x=smax(jarS(a)+.02*(fb2(a*5.)-.5),da,.015), y=smax(jar(b),-db,.015); U(r,x*.65,abs(da)<.022&&jarS(a)<-.045?EMBER:LACQ); U(r,y*.65,abs(db)<.022?EMBER:LACQ); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==LACQ) s.k=smoothstep(.45,.75,jarBand(p)); else s.e=1.; }
void front(vec2 uv,inout float a){ vec2 q=uv-vec2(-.02,.09); q*=rot(.46); float w=.040*(1.-smoothstep(.1,1.02,abs(q.x))); a=smoothstep(w,w-.010,abs(q.y))*step(.004,w); }` },
{ n: '学者の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ return hold(p,.18,.2,.25); }
float band(vec3 p,float R0,float w){ return max(abs(length(p.xz)-R0)-.030,abs(p.y)-w)-.008; }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec3 a=p; a.yz*=rot(1.25); a.xy*=rot(.25); float d=band(a,.98,.075); d-=.010*smoothstep(.4,1.,cos(atan(a.z,a.x)*36.)); vec3 b=p; b.xy*=rot(1.05); b.yz*=rot(.35); d=min(d,band(b,.84,.060)); vec3 c=p; c.xy*=rot(-.55); c.yz*=rot(-.30); d=min(d,band(c,.70,.055)); d+=.008*(fb2(p*9.)-.5); U(r,d*.8,GOLD); vec3 e=p; e.xy*=rot(.40); U(r,cyl(e,1.12,.026,.01),GOLD); U(r,octa(vec3(e.x,abs(e.y)-1.12,e.z),vec3(.07,.13,.07)),GOLD); U(r,sph(p,.30)+.015*(fb2(p*6.)-.5),CRYG); for(int i=0;i<3;i++){ float t=float(i)*2.3+.6; vec3 o=vec3(cos(t),0,sin(t)); vec3 q=i==0?a:i==1?b:c; float R0=i==0?.98:i==1?.84:.70; U(r,sph(q-o*R0,.085),i==1?STEEL:GOLD); } return r; }
vec3 matp(vec3 p,float m){ return L(p); }` },
{ n: '葬儀屋の真髄', a: LIGHT, s: `
vec3 L(vec3 p){ p=hold(p,.07,-.40,.22); return p*1.10-vec3(.08,.02,0); }
vec2 map(vec3 p){ p=L(p); vec2 r=vec2(1e3,0); vec2 q=p.xy-vec2(0,.30); float a=q.y>0.? length(q)-.54 : abs(q.x)-.54; a=max(a,-p.y-.86); float w=.07*(fb2(p*3.4)-.5)+.03*(fb2(p*10.)-.5); float d=ext(a,p.z,.17,.05)+w; float i=q.y>0.? length(q)-.40 : abs(q.x)-.40; d+=.04*smoothstep(.0,-.03,max(i,-p.y-.62))*step(0.,p.z); d=smax(d,-(length(p-vec3(.60,.86,.1))-.30)-w,.03); U(r,d*.7,STONE); U(r,(box(p-vec3(0,-.92,.08),vec3(.80,.12,.42),.05)+w)*.7,STONE);
 vec3 c=p-vec3(-.62,-.80,.44); U(r,(cyl(c-vec3(0,.18,0),.26,.115,.04)+.03*(fb2(p*7.)-.5))*.8,BONE); U(r,(ell(c-vec3(.03,-.03,.02),vec3(.20,.06,.19))+.02*(fb2(p*7.)-.5))*.8,BONE); U(r,cap(c,vec3(0,.42,0),vec3(.01,.52,0),.016),DARK); return r; }
vec3 matp(vec3 p,float m){ return L(p); }
void special(float m,vec3 p,vec3 n,inout P s){ if(m==STONE&&p.z>.05&&p.y>-.7){ float g=0.; for(int i=0;i<4;i++){ float y=.40-float(i)*.21; float len=i==3?.17:.27-.03*float(i%2); float w=abs(p.y-y-.018*sin(p.x*40.+float(i)*2.)); g=max(g,smoothstep(.036,.022,w)*step(abs(p.x),len)*step(.24,vn(vec3(p.x*13.,float(i)*3.,2.)))); } s.k=max(s.k,g); } }
void front(vec2 uv,inout float a){ a=flame(uv,vec2(-.265,-.275),.150,4.); }
void soft(vec2 uv,inout float a){ a=.55*exp(-length(uv-vec2(-.265,-.175))*4.6); }` },
];
