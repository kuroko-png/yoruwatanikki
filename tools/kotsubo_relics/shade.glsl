// ── 白ベースのアニメ調（12/26 てち）：色は付けない。面は「光・影・濃い影」の3段だけ。線は render.html の2回目の描画で引く ──
layout(location=0) out vec4 oN; layout(location=1) out vec4 oT; layout(location=2) out vec4 oF;
const vec3 L1=normalize(vec3(-.62,.74,.60)), L2=normalize(vec3(.88,.10,-.30));
P mat(float m,vec3 p){ // v＝面の白さ  k＝墨（線・黒い所）  e＝光っている所（影を付けない）  g＝つや
  P o=P(.92,0.,0.,0.);
  if(m==IRON){ o.v=.78; o.g=.8; } else if(m==STEEL){ o.v=.93; o.g=1.; } else if(m==BRONZE){ o.v=.82; o.g=.9; } else if(m==GOLD){ o.v=.95; o.g=1.; }
  else if(m==CLAY){ o.v=.93; o.k=smoothstep(.45,.75,jarBand(p)); } else if(m==DCLAY){ o.v=.70; } else if(m==LACQ){ o.v=.80; o.g=.8; }
  else if(m==BONE){ o.v=.98; } else if(m==WOOD){ o.v=mix(.84,.66,smoothstep(.60,.66,vn(vec3(p.x*13.,p.y*1.3,p.z*13.)+SEED))); } else if(m==LEATHER){ o.v=.76; }
  else if(m==RED){ o.v=.70; } else if(m==PURPLE){ o.v=.80; } else if(m==STONE){ o.v=.94; } else if(m==FLESH){ o.v=.88; } else if(m==NAIL){ o.v=1.; o.g=.7; }
  else if(m==DIRT){ o.v=.66; } else if(m==PAPER){ o.v=mix(.98,.72,step(.0,sin(p.z*70.))); } else if(m==DARK){ o.k=1.; }
  else if(m==EMBER||m==SPIRIT){ o.e=1.; } else if(m==SAND){ o.v=.95; } else if(m==CRYV||m==CRYB||m==CRYG){ o.v=.86; o.g=1.; } else if(m==FEATHER){ o.v=1.; }
  return o; }
vec3 nrm(vec3 p,float e){ vec2 k=vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x); }
float curv(vec3 p,float e){ float d=map(p).x,s=0.; vec2 k=vec2(e,0); s+=map(p+k.xyy).x+map(p-k.xyy).x+map(p+k.yxy).x+map(p-k.yxy).x+map(p+k.yyx).x+map(p-k.yyx).x; return (s-6.*d)/(6.*e); }
float ao(vec3 p,vec3 n){ float o=0.,s=1.; for(int i=1;i<=5;i++){ float h=.045*float(i)*float(i)*.55; o+=max(0.,h-map(p+n*h).x)*s; s*=.72; } return clamp(1.-1.9*o,0.,1.); }
float shadow(vec3 p,vec3 l){ float t=.04,k=1.; for(int i=0;i<40;i++){ float d=map(p+l*t).x; k=min(k,12.*d/t); t+=clamp(d,.02,.16); if(k<.01||t>2.8) break; } return clamp(k,0.,1.); }
float st(float a,float x){ return smoothstep(a-.025,a+.025,x); }
void main(){
  vec2 uv=(gl_FragCoord.xy*2.-R)/R.y; oN=vec4(0,0,0,99.); oT=vec4(0); oF=vec4(0);
  behind(uv,oF.x); front(uv,oF.y); soft(uv,oF.z); float r=length(uv); oF.z=max(oF.z,AURA*pow(max(1.-r,0.),1.6));
  vec3 ro=vec3(0,0,6.),rd=normalize(vec3(uv*1.22,-6.)); float t=4.2; vec2 h; bool hit=false;
  for(int i=0;i<170;i++){ h=map(ro+rd*t); if(h.x<.0012){ hit=true; break; } t+=h.x*.62; if(t>8.) break; }
  if(!hit) return;
  vec3 p=ro+rd*t,n=nrm(p,.012),n0=nrm(p,.004),v=-rd,mp=matp(p,h.y); P s=mat(h.y,mp); special(h.y,mp,n,s);
  float cav=clamp(-curv(p,.030)*1.5,0.,1.); s.k=max(s.k,smoothstep(.50,.72,cav));
  float a=ao(p,n),sh=shadow(p+n*.015,L1),lv=dot(n,L1)-(1.-sh)*.55-(1.-a)*.45;
  float w=mix(.64,1.,st(.12,lv))*mix(.72,1.,st(-.42,lv));
  w*=mix(.42,1.,st(.24,a));  // 深いくぼみ（どくろの目など）は、もう1段暗く
  float hi=st(.945,dot(n,normalize(L1+v)))*s.g, ref=reflect(rd,n).y; // つや：白い光と、金属の帯
  w*=1.-.20*s.g*st(.10,.16-abs(ref+.12));
  float rim=st(.62,1.-max(dot(n,v),0.))*st(.25,dot(n,L2))*.9; w=max(w,rim*.86);
  float tone=mix(s.v*w,1.,max(s.e,hi*.95));
  oN=vec4(n0,t); oT=vec4(tone,s.k,h.y,s.e>.9?.8:1.); }  // .8＝線を引かない（弦・光）
