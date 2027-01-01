// 空：遊んでいる時刻に合わせて、朝・昼・夕方・夜になる（12/31 管理人「全部やろう」の5）
// 昼は何もしない。それ以外は、小さい「明かりの地図」（まわりの暗さ＋ろうそくや灯籠の光）を作り、絵ぜんたいに掛ける。星・月・ほたるは、そのあとに足す
'use strict';
const VS_LUM = GL_HEAD + `uniform vec4 uQ; out vec2 vL; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vL=c; gl_Position=vec4((uQ.xy+c*uQ.zw-uCam)*uScale*2./uRes,0,1); }`;
const FS_LUM = GL_HEAD + `uniform vec4 uP; in vec2 vL; out vec4 o; void main(){ float l=max(0.,1.-dot(vL,vL)); o=vec4(uP.rgb*l*l*.5,1.); }`;
const FS_YORU = GL_HEAD + `uniform sampler2D tLum; uniform vec3 uSky,uAmb; in vec2 vS; out vec4 o; // 明かりの地図を、絵に掛ける（出る色＝2×絵×ここの値）
void main(){ vec3 L=texture(tLum,gl_FragCoord.xy/uRes).rgb*2.,cap=max(vec3(1.13,1.02,.90),uAmb+.07)-uAmb; vec3 m=(uAmb+cap*(1.-exp(-max(L-uAmb,0.)*1.15/cap)))*.5; m*=mix(vec3(1.),uSky,smoothstep(-2.6,2.4,vS.y-19.5)*(1.-.45*smoothstep(3.,9.,vS.y-19.5))); m*=1.+.07*(n2(vS*2.3)*.6+n2(vS*7.)*.4-.5); m+=(h2(gl_FragCoord.xy)-.5)/200.; o=vec4(m,1.); }`;
const FS_HOSHI = GL_HEAD + `uniform float uStar; uniform vec2 uMoon; in vec2 vS; out vec4 o; // 星と月と、海にうつる月の光（空と海にだけ出る）
void main(){ vec3 c=vec3(0); float v=vS.y-19.5; vec2 s=vec2(vS.x-uCam.x*.75,vS.y);
  if(v>.15){ for(int i=0;i<2;i++){ float g=i==0?.62:.37; vec2 q=s/g+float(i)*17.,n=floor(q),f=fract(q)-.5; float a=h2(n+3.),b=h2(n+41.); if(a>.60){ vec2 p=f-(vec2(b,h2(n+7.))-.5)*.7; float r=(i==0?.050:.034)*(.6+.8*b)/g*.62; float tw=.62+.38*sin(uT*(.7+b)+a*60.); vec2 k=abs(p); float st=smoothstep(r,r*.35,length(p))+(a>.93?.8*smoothstep(r*3.6,0.,k.x+k.y*5.)+.8*smoothstep(r*3.6,0.,k.y+k.x*5.):0.); c+=mix(vec3(.80,.86,1.),vec3(1.,.93,.74),b)*st*tw*(i==0?.95:.60); } } c*=smoothstep(.2,2.2,v);
    vec2 m=vS-uMoon; float r=length(m),w=.012*(n2(vec2(atan(m.y,m.x)*3.,1.))-.5); float cr=smoothstep(.560,.535,r+w); c=mix(c,vec3(.98,.95,.84)*(.90-.16*smoothstep(.45,.60,n2(m*4.6+3.))),cr); c=mix(c,vec3(.36,.36,.42),smoothstep(.035,.010,abs(r+w-.548))*.7); c+=vec3(.60,.66,.86)*.30*exp(-max(0.,r-.54)*1.25)*(1.-cr); }
  else { float d=-v; for(int i=0;i<2;i++){ float N=i==0?13.:19.,Q=log(d+.45)*N,r=floor(Q),f=fract(Q)*2.-1.,a=h2(vec2(r,3.+float(i)*9.)),b=h2(vec2(r,8.+float(i)*5.)); float rh=(d+.45)/N,wd=.16+.10*d,x=vS.x-uMoon.x-(a-.5)*wd*1.7,ln=(.10+.10*b)*(.7+.22*d); float al=.35+.65*smoothstep(-.3,.7,sin(uT*(.7+a)+b*40.)); float y=f+.30*sin(x*3.1/ln*.5+a*6.); c+=vec3(.92,.92,.84)*smoothstep(.34,.10,abs(y))*smoothstep(1.,.55,abs(x)/ln)*al*.46*exp(-d*.085)*smoothstep(0.,.3,d); }
    vec2 q=vec2(vS.x-uCam.x*.75*(1.-clamp(d*.064,0.,1.)),vS.y)/.95,n=floor(q),f=fract(q)-.5; float a=h2(n+13.),b=h2(n+51.); if(a>.72){ vec2 p=f-(vec2(b,h2(n+17.))-.5)*.7; p.y*=1.9; c+=vec3(.82,.88,1.)*smoothstep(.052,.018,length(p))*max(0.,sin(uT*(.5+b)+a*70.))*.55; } }
  o=vec4(c*uStar,0.); }`;
const Sora = (() => {
  // 時刻ごとの、まわりの明るさ（赤・緑・青。1＝昼）・灯りの強さ・星・空の色・上の紙の色
  const D = [1, 1, 1], S = [ // [時, まわり, 灯り, 星, 空, 紙]
    [0, [.47, .54, .84], 1, 1, [.80, .84, 1], [199, 206, 226]], [4.4, [.47, .54, .84], 1, 1, [.80, .84, 1], [199, 206, 226]], [5.4, [.74, .70, .88], .50, .35, [1.12, .92, .92], [226, 214, 220]], [6.3, [.98, .91, .85], .08, 0, [1.14, 1.0, .90], [248, 230, 212]], [7.6, D, 0, 0, D, [244, 236, 217]],
    [15.4, D, 0, 0, D, [244, 236, 217]], [16.6, [1.07, .92, .74], .35, 0, [1.12, .92, .70], [250, 228, 194]], [17.4, [.98, .73, .64], .75, .05, [1.30, .90, .74], [247, 212, 190]], [18.3, [.66, .60, .80], 1, .5, [1.10, .82, .96], [216, 204, 222]], [19.2, [.47, .54, .84], 1, 1, [.80, .84, 1], [199, 206, 226]], [24, [.47, .54, .84], 1, 1, [.80, .84, 1], [199, 206, 226]]];
  const MODE = [['いまの時刻', null], ['夕方', 17.3], ['夜', 22], ['朝', 6], ['昼', 12], ['雨', null]]; let mode_ = 0, hold = null, now = null, bg = '', bt = 0, fb = null, tx = null, fw = 0, fh = 0, cand = [], next_ = [], rec = 0, spots = null, room_ = null;
  const hour = () => { if (Owari.sky !== null) return Owari.sky; if (Minna.sky !== null) return Minna.sky; if (Yoru.sky !== null) return Yoru.sky; if (hold !== null) return hold; if (MODE[mode_][1] !== null) return MODE[mode_][1]; const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const at = h => { let i = 0; while (i < S.length - 2 && S[i + 1][0] <= h) i++; const a = S[i], b = S[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), m = (x, y) => x.map((v, j) => lerp(v, y[j], t)); return { a: m(a[1], b[1]), l: lerp(a[2], b[2], t), s: lerp(a[3], b[3], t), k: m(a[4], b[4]), c: m(a[5], b[5]) }; }, at_ = h => Yoru.tint(Ame.tint(at(h)));
  let turn = 0, time = 12; const whirl = () => { if (!calm) turn = 1e-6; }; // 砂時計：空が、ひとまわりする
  function step(dt) { let h = hour(); if (turn) { turn += dt / 2.2; if (turn >= 1) turn = 0; else h = (h + 24 * ease(turn)) % 24; } time = h; const g = at_(h); if (!now) now = g; else { const k = 1 - Math.exp(-dt * (turn ? 11 : 1.5)), m = (x, y) => x.map((v, j) => Math.abs(y[j] - v) < .0015 ? y[j] : lerp(v, y[j], k)), s = (x, y) => Math.abs(x - y) < .002 ? y : lerp(x, y, k); now = { a: m(now.a, g.a), l: s(now.l, g.l), s: s(now.s, g.s), k: m(now.k, g.k), c: m(now.c, g.c) }; } if ((bt -= dt) <= 0) { bt = .2; const c = now.c.map(Math.round).join(','); if (c !== bg) { bg = c; document.documentElement.style.setProperty('--sora', c); } } }
  const on = () => !!now && (now.l > 0 || now.a.some(v => v !== 1));
  // 部屋のろうそくは、近いものどうしをひとつの光にまとめておく
  const rooms = () => room_ ||= Object.fromEntries(Object.entries(ATLAS.f).map(([k, F]) => { const G = []; for (const f of F) { const g = G.find(g => g.b === f[3] && Math.hypot(g.x / g.n - f[0], g.y / g.n - f[1]) < .85); if (g) { g.x += f[0]; g.y += f[1]; g.n++; } else G.push({ x: f[0], y: f[1], n: 1, b: f[3] }); } return [k, G.map(g => [g.x / g.n, g.y / g.n, g.n, g.b])]; }));
  const WARM = [1, .60, .26], COOL = [.42, .62, 1];
  function light() { // 画面のたて横それぞれ8分の1の大きさで、光を足していく
    if (!on()) return; const w = Math.max(8, Math.ceil(W / 8)), h = Math.max(8, Math.ceil(H / 8)); gl.activeTexture(gl.TEXTURE0);
    if (!fb || w !== fw || h !== fh) { if (tx) gl.deleteTexture(tx); fb ||= gl.createFramebuffer(); tx = gl.createTexture(); fw = w; fh = h; gl.bindTexture(gl.TEXTURE_2D, tx); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.clearColor(now.a[0] * .5, now.a[1] * .5, now.a[2] * .5, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const p = P.lum; use(p); const V = World.view(2.6), fl = calm ? 1 : .94 + .06 * Math.sin(T * 5.3) * Math.sin(T * 3.1 + 1);
    const put = (x, y, r, c, a) => { if (x < V[0] || x > V[2] || y < V[1] || y > V[3]) return; a *= now.l; gl.uniform4f(p.u('uQ'), x, y, r, r * .86); gl.uniform4f(p.u('uP'), c[0] * a, c[1] * a, c[2] * a, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    for (const k in ROOM) { if (!World.opened(k.replace('2', ''))) continue; const l = World.room_[k], a = .62 + .38 * clamp((l.cut - .46) / 3, 0, 1); if (l.rc[2] < V[0] || l.rc[0] > V[2] || l.rc[3] < V[1] || l.rc[1] > V[3]) continue; for (const [x, y, n, b] of rooms()[k]) put(l.o[0] + x, l.o[1] + y - .25, 1.9 + .22 * Math.min(5, n), b ? COOL : WARM, a * (.30 + .09 * Math.min(5, n)) * fl); }
    for (const [x, y, r, b, a] of cand) put(x, y - .2, 1.6 + r * 2.8, b ? COOL : WARM, .92 * a * fl); cand = next_; next_ = [];
    if (me) put(dot(me.x, me.y + 1.1, me.z, RT), dot(me.x, me.y + 1.1, me.z, UP), 2.3, WARM, .50 * fl); // 人形の頭のろうそく
    const g = .25 + .75 * lit; put(0, 1.5, 6.6, [1, .70, .34], .74 * g); put(0, 1.2, 3.0, [1, .78, .44], .34 * g); // 大祝福
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST);
  }
  function dark() { // 絵を出し終わったら、明かりの地図を掛ける。そのあとに星と月
    if (!on()) return; gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR); const p = P.yoru; use(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(p.u('tLum'), 0); gl.uniform3f(p.u('uSky'), ...now.k); gl.uniform3f(p.u('uAmb'), ...now.a); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (now.s > .01) { const q = P.hoshi; use(q); gl.depthFunc(gl.EQUAL); gl.uniform1f(q.u('uStar'), now.s); gl.uniform2f(q.u('uMoon'), cam.x * .75 - 1.4, 23.1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LEQUAL); }
  }
  const lamp = (x, y, r, b, a) => { if (rec && a > .02) next_.push([x, y, r, b, a]); }; // ろうそくの絵（fx の1）を出すたびに、次の場面の光として覚える
  const dim = () => on() ? now.a : D;
  function hotaru(F, fx) { // 夜の草地に、ほたる
    if (calm || !now || now.s < .4 || cam.view === 2 || Ame.r > .1) return; if (!spots) { spots = []; for (const k of ['mori', 'teien', 'oka', 'misaki']) for (const b of AREA[k]?.B || []) { const n = Math.round((b[1] - b[0]) * (b[3] - b[2]) / 7); for (let i = 0; i < n; i++) { const r = j => { const s = Math.sin((i + 1) * j + b[0] * 3.1) * 43758.5; return s - Math.floor(s); }, x = lerp(b[0], b[1], r(12.98)), z = lerp(b[2], b[3], r(78.23)); if (Nav.sd(x, z) > .05) spots.push([x, z, Nav.h(x, z), r(37.7), k]); } } }
    const V = World.view(.3); for (const [x, z, h, a, k] of spots) { if (!World.opened(k)) continue; const t = T * (.10 + .08 * a) + a * 50, x1 = x + .8 * Math.sin(t * 1.7) + .3 * Math.sin(t * 4.1), z1 = z + .8 * Math.cos(t * 1.3), y = h + .45 + .5 * a + .25 * Math.sin(t * 3.3), X_ = dot(x1, y, z1, RT), Y = dot(x1, y, z1, UP); if (X_ < V[0] || X_ > V[2] || Y < V[1] || Y > V[3]) continue; const g = Math.max(0, Math.sin(T * (.55 + .5 * a) + a * 40)) ** 1.6; if (g < .03) continue; const w = dot(x1, y, z1, FW) - .1, s = now.s * g; fx(F, 16, X_, Y, .25, .25, w, [s]); }
  }
  const label = () => { const b = $('sora'); if (b) b.firstChild.textContent = `空：${MODE[mode_][0]}`; };
  const hare = () => { if (mode_ !== 5) return; mode_ = 0; Ame.force = false; label(); save(); }; // 「雨」をえらんだままなら、やめる（夜が明けたあとは、席にすわるまで雨がふらない）
  document.getElementById('sora').onclick = () => { Sound.start(); if (Owari.mada) return say('朝の空が、ひろがっている', 3); mode_ = (mode_ + 1) % MODE.length; hold = null; Ame.force = mode_ === 5; label(); save(); };
  return { hare, whirl, get time() { return time; }, get turning() { return turn > 0; }, step, light, dark, lamp, dim, hotaru, on, set rec(v) { rec = v; }, get night() { return now ? now.s : 0; }, get now() { return now; }, jump() { now = null; }, set hold(h) { hold = h; now = null; }, get mode() { return mode_; }, set mode(m) { mode_ = MODE[m] && m !== 5 ? m : 0; label(); } };
})();
