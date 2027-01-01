// 執事人形の1日：つながった円卓の試作品（間取りは rooms.js、歩く計算は nav.js、絵の並びは world.js、庭は garden.js、手入れは te.js）
'use strict';
const $ = id => document.getElementById(id), cv = $('cv'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const back = t => { const c = 1.9; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };

const NAME = ['脚', '座面', '背もたれ', '手すり'];

// ── いまいる場所（立っている位置できまる） ──
let room = 'entaku', done = { entaku: 0 }; for (const g of CHAIN) done[g] = 0;
const freeAt = Nav.free, push = Nav.push, findPath = Nav.path, onSeat = (x, z) => SEAT.some(s => Math.hypot(s.x - x, s.z - z) < .44) || !!told.seki && Math.hypot(Seki.POS.x - x, Seki.POS.z - z) < .44, clearAt = (x, z) => freeAt(x, z) && Nav.clean(x, z) && !onSeat(x, z); // clearAt＝立ちどまる所・物を置く所（椅子や小さい物・人の上はさける）
function slide(ux, uz, l) { // 向き (ux,uz) へ l だけ進む。ふちに当たったら、ふちに沿って同じ速さで進む
  let [x, z] = push(me.x + ux * l, me.z + uz * l), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
  if (d < l * .94 && d > l * .10) { const [X, Z] = push(me.x + dx / d * l * .94, me.z + dz / d * l * .94), D = Math.hypot(X - me.x, Z - me.z); if (D > d && (X - me.x) * dx + (Z - me.z) * dz > 0) { x = X; z = Z; dx = X - me.x; dz = Z - me.z; d = D; } }
  if (d < l * .10) return 0; me.x = x; me.z = z; turn(Math.atan2(dz, dx), l); return d;
}
const turn = (t, l) => { let a = (t - me.h) % TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; me.h += a * Math.min(1, l * 9.5); };
// 指の向きへ歩く。何かに引っかかって進めないときは、その先まで自分で回り込む
function guide(ux, uz, l) {
  const D = me.det; if (D && (!D.path.length || D.ux * ux + D.uz * uz < .64)) me.det = null;
  if (me.det) { const [x, z] = D.path[0], dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); if (d > .01) turn(Math.atan2(dz, dx), l); if (d <= l) { me.x = x; me.z = z; D.path.shift(); return d; } me.x += dx / d * l; me.z += dz / d * l; return l; }
  const m = slide(ux, uz, l); if (m > l * .35) { me.jam = 0; return m; } me.wait -= l; if (++me.jam < 4 || me.wait > 0) return m;
  for (const r of [1.5, 2, 1.1, .8]) { const P = findPath(me.x, me.z, me.x + ux * r, me.z + uz * r), e = P[P.length - 1]; if (!e) continue; let len = 0, x = me.x, z = me.z; for (const p of P) { len += Math.hypot(p[0] - x, p[1] - z);[x, z] = p; } if ((e[0] - me.x) * ux + (e[1] - me.z) * uz > .30 && len < 3.2) { me.det = { path: P, ux, uz }; me.jam = 0; return m; } }
  me.wait = .25; me.jam = 0; return m;
}

// ── 進みぐあい ──
let chairs, pieces, flowers, flights, puffs, marks, me, carry, plays = 0, mode = 'cover', told = {}, tally = {}, T = 0; // tally＝日誌に書く数（直した椅子・摘んだ花）
let KEY = NIKKI ? 'shitsuji-1' : 'shitsuji-shisaku-1'; const R0 = 2.35, START = [7.45, 14.25]; // 控え室の、寝台のそばから（12/31 管理人）
const rnd = (() => { let s = (Date.now() ^ 0x5bd1e995) >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
function scatter() { // かけらを床に散らす：それぞれの席のまわり
  pieces = []; SEAT.forEach(s => { for (let k = 0; k < 4; k++) { const q = litter(s); pieces.push({ k, v: rnd() * 3 | 0, x: q.x, z: q.z, st: 0, t0: rnd() }); } });
}
function litter(s) { // 席のまわりの、あいている床をひとつえらぶ
  let best = null; for (let n = 0; n < 220; n++) { const a = rnd() * TAU, r = .55 + rnd() * (.55 + n * .008), x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; if (!clearAt(x, z) || x > 2.95 || z > 2.95 || Math.abs(Math.hypot(x, z) - 2.40) > .62 /* 歩く道から手がとどく所だけ */ || Math.hypot(x - People.SPOT.x, z - People.SPOT.z) < .5) continue; const near = Math.min(9, ...pieces.map(p => Math.hypot(p.x - x, p.z - z)), Math.hypot(me.x - x, me.z - z) - .25); if (!best || near > best.near) best = { near, x, z }; if (near > .62) break; } return best;
}
function newRound(first) {
  chairs = SEAT.map(() => ({ has: [0, 0, 0, 0], pop: [9, 9, 9, 9], ok: 0, hits: 0, R: 0, goal: 0, shake: 9 })); flowers = []; flights = []; puffs = []; marks = []; carry = [];
  if (first) tally = {}; if (first) me = { x: START[0], z: START[1], y: 0, h: CAM, path: [], ph: 0, mv: 0, idle: 0, ham: -1, goHam: -1, want: -1, det: null, jam: 0, wait: 0, sw: 9, auto: -1 }; me.path = []; me.ham = me.goHam = me.want = -1; if (first) { Niwa.load(); Kiroku.load(); Hyo.load(); Pan.load(); Mise.load(); Ningyo.load(); Senseki.load(); Minna.load(); Yoru.load(); Ake.load(); } scatter();
}
const pack = () => ({ v: 4, plays, told, tally, room, done, garden: Garden.pack(), bag: Bag.pack(), pp: People.pack(), care: Care.pack(), nw: Niwa.pack(), se: Senseki.pack(), ki: Kiroku.pack(), hy: Hyo.pack(), pa: Pan.pack(), mi: Mise.pack(), ni: Ningyo.pack(), mt: Mote.pack(), kk: Kiki.pack(), am: Ame.pack(), yo: Yoru.pack(), ak: Ake.pack(), sv: Sora.mode, me: [me.x, me.z, me.h], ch: chairs.map(c => [c.has.join(''), c.ok]), pc: pieces.map(p => [p.k, p.v, +p.x.toFixed(2), +p.z.toFixed(2), p.st === 1 || p.st === 3 ? 1 : p.st === 4 ? 0 : p.st]), fl: flowers.map(f => [f.v, +f.x.toFixed(2), +f.z.toFixed(2)]) });
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch { } };
function renew3(o) { // 試作12までの続き：間取りが変わったので、南の部屋と浜辺にいた物をずらす。頼みごとの順番も変わったので、来た人の頼みはすんだことにして、つぎの人から新しい順番
  const S6 = ['reihai', 'hikae', 'michi', 'nishi', 'hama', 'misaki'], P = o.bag?.p || {}; for (const r of S6) if (P[r]) P[r] = P[r].map(f => [f[0], f[1], f[2], +(f[3] + 6.5).toFixed(3)]); if (S6.includes(o.room)) o.me[1] += 6.5; else if (o.me[1] > 12.4) o.me = [1.55, 2.55, o.me[2]];
  const d = o.done || {}; o.care = null; if (!d.entaku) return; o.told = { ...o.told, meet: 1 }; const c = (o.pp?.c || []).filter(k => k), out = o.pp?.s > 0 && !o.pp.t?.[o.pp.s] ? o.pp.s : -1; // out＝これから依頼を話す人：もう一度、来てもらう
  const m = c.filter(k => k !== out), n = { entaku: 1 }; if (d.teien || m.length) n.senko = n.teien = 1; for (const k of m) n[ASK[k]] = 1; o.done = n; if (o.pp) { o.pp.c = o.pp.c.filter(k => k !== out); o.pp.s = -1; o.pp.q = -1; if (!m.includes(1)) { delete n.senko; } if (o.pp.a?.length) { o.pp.a = []; o.pp.tl = {}; } if (o.pp.w?.[0] === 1 || o.pp.w?.[0] === 2) o.pp.w = [0, 0, 0]; }
}
function renew4(o) { // 12/31 夕方までの続き：だれが何を頼むかが変わった。片づいた場所はそのまま、その場所の人は、もう話がすんで来ていることにする
  const d = o.done, p = o.pp ||= {}; if (!d?.entaku) return; p.t ||= {}; p.c ||= []; if (d.teien) p.t[0] = 1; if (p.t[3] && p.c.includes(3)) d.misaki = 1; else delete d.misaki; let n = -1; CHAIN.forEach((g, i) => { if (d[g] || BY[g] && p.t[BY[g]] && p.c.includes(BY[g]) && p.q !== BY[g]) n = i; }); // n＝ここまでは、すんでいる
  for (const g of CHAIN.slice(0, n + 1)) { d[g] = 1; const k = BY[g]; if (!k) { p.t[g] = 1; continue; } if (!p.c.includes(k)) p.c.push(k); p.t[k] = 1; if (p.s === k) p.s = -1; } if (p.c.includes(4)) p.c = p.c.filter(k => k); else if (!p.c.includes(0)) p.c.unshift(0);
}
function renew(o) { // 試作9までの続き：片づいた数と、来た人数だけを引きついで、新しい順番に直す
  const p = o.pp; if (!p || p.f || !o.done?.teien) return; let m = p.c.filter(k => k).length, n = Math.max(1, m, o.v === 1 ? 0 : Object.keys(o.done).filter(k => k !== 'entaku' && o.done[k]).length); if (ORDER[m - 1] === 4) m--;
  const c = ORDER.slice(0, m), t = { 0: 1 }, s = m && m < 10 && m === n ? c[m - 1] : -1; for (const k of c) if (k !== s) t[k] = 1; o.done = { entaku: 1 }; o.done.teien = 1; o.care = null;
  o.pp = { f: 1, c: c.includes(4) ? c : [0, ...c], a: [], t, w: [c.includes(4) ? 3 : 0, 0, 0], tl: {}, s }; o.ch = o.ch.map(() => ['1111', 1]); o.pc = [];
}
const chairs_ = o => Math.max(o.ch.filter(c => c[1]).length, (o.plays || 0) * 3);
function load(o) {
  try {
    if (!o || !(o.v >= 1 && o.v <= 4) || o.ch.length !== 6) return false; renew(o); if (o.v < 3) renew3(o); if (o.v < 4) renew4(o); const br = o.pp?.br || []; for (const i of br) if (o.ch[i]) o.ch[i] = ['0000', 0]; const old = o.v === 1; plays = o.plays || 0; told = o.told || {}; tally = o.tally || { chair: chairs_(o) };[me.x, me.z, me.h] = o.me; Sora.mode = o.sv | 0; if (old && ROOM[o.room]) { me.x += ROOM[o.room].o[0]; me.z += ROOM[o.room].o[1]; }
    chairs.forEach((c, i) => { c.has = [...o.ch[i][0]].map(Number); c.ok = o.ch[i][1]; if (c.ok) c.R = c.goal = R0; }); if (chairs.every(c => c.ok)) chairs.forEach(c => c.R = c.goal = 9); done.entaku = o.done ? o.done.entaku : plays > 0 || chairs.every(c => c.ok) ? 1 : 0; for (const g of CHAIN) done[g] = o.done?.[g] || 0; tally.times ??= !done.entaku ? 0 : done.teien || tally.chair >= 8 ? 2 : 1; // 前の版の続き：何回目かを、進みぐあいから決める
    Care.load(o.care); Bag.load(o.bag, old); Garden.load(o.garden, old); Niwa.load(o.nw); Kiroku.load(o.ki); Hyo.load(o.hy); Pan.load(o.pa); Mise.load(o.mi); Ningyo.load(o.ni); Mote.load(o.mt); Kiki.load(o.kk); Ame.load(o.am); Ake.load(o.ak); People.load(o.pp); Minna.load(); Yoru.load(o.yo); Senseki.load(o.se);
    pieces = o.pc.map(p => ({ k: p[0], v: p[1], x: p[2], z: p[3], st: p[4], t0: rnd() })); carry = pieces.filter(p => p.st === 1).slice(0, 4); flowers = o.fl.map(f => ({ v: f[0], x: f[1], z: f[2], t: 9 })); for (const i of br) for (let k = 0; k < 4; k++) { const q = litter(SEAT[i]); pieces.push({ k, v: rnd() * 3 | 0, x: q.x, z: q.z, st: 0, t0: rnd() }); } return true;
  } catch (e) { console.warn(e); return false; }
}

// ── ことば ──
let sayT = 0; const say = (s, sec = 3.4) => { Kumi.set($('say'), s, { w: () => innerWidth - 50, mid: 1 }); $('say').classList.add('on'); sayT = sec; };
const once = (k, s, sec) => { if (!told[k]) { told[k] = 1; say(s, sec); return true; } };
const icons = () => { // 左上：円卓では椅子の数、ほかは場所の名前（手入れの途中なら、のこりの数も）
  if (room === 'teien' && !done.teien) return Garden.icons(); const e = $('seats'), g = AREA[room].g; if (room !== 'entaku') { const n = Care.todo(g) ? Care.S[g] : []; e.innerHTML = `<b>${AREA[room].name}</b>` + (n.length ? `<span class="dots">${n.map(s => `<i class="${s.ok ? 'on' : ''}"></i>`).join('')}</span>` : ''); n.length ? e.setAttribute('aria-label', `${AREA[room].name}。手入れ ${n.filter(s => s.ok).length}／${n.length}`) : e.removeAttribute('aria-label'); return; }
  e.innerHTML = chairs.map(c => `<svg viewBox="0 0 24 30" class="${c.ok ? 'ok' : ''}"><path class="w" d="M6 3.5q3 1.5 6-1 3 2.500 6 1V17H6z"/><path class="r" d="M4.500 16.500h15v4h-15z"/><path d="M6.500 20.500L17 28M17.500 20.500L7 28"/></svg>`).join(''); e.setAttribute('aria-label', `直した椅子 ${chairs.filter(c => c.ok).length}／6`);
};
const buzz = ms => { try { navigator.vibrate?.(ms); } catch { } };

// ── 拾う・置く・たたく ──
const hands = i => { const c = Math.cos(me.h), s = Math.sin(me.h); return [me.x + c * .44, me.y + .74 + i * .15, me.z + s * .44]; };
const GRAB = .95; // かけらに手がとどく広さ（12/31 管理人「拾いづらい」。前は .40）
function pickUp(p) { // いくつも一度にとどく時は、ひとつずつ順に拾う（音を重ねない）
  p.st = 3; const i = carry.length, w = flights.reduce((m, f) => f.p.st === 3 ? Math.min(m, f.t - .15) : m, 0); carry.push(p); flights.push({ p, t: w, d: .34, from: [p.x, .02, p.z], hand: i, end() { p.st = 1; Sound.pick(i); buzz(6); } });
  if (!once('pick', '腕は4本。いちどに4つまで持てる')) if (carry.length === 4) once('full', '席のあるところへ、運ぼう');
}
function putDown(ci) {
  const c = chairs[ci]; let n = 0; for (const p of [...carry]) if (p.st === 1 && !c.has[p.k]) {
    c.has[p.k] = 2; const from = hands(carry.indexOf(p)); carry.splice(carry.indexOf(p), 1); p.st = 2; const s = SEAT[ci];
    flights.push({ p, t: -n * .20, d: .36, from, start() { Sound.fit(); }, to: [s.x, .12 + .1 * p.k, s.z], end() { c.has[p.k] = 1; c.pop[p.k] = 0; c.shake = 0; Sound.put(); buzz(10); puffs.push({ x: s.x, y: .2, z: s.z, t: 0, r: .34, s: rnd() }); if (full(c) && !easy()) me.want = ci; save(); } }); n++;
  }
}
const outward = () => { const k = areaAt(me.x + (Math.abs(me.x) > 3.05 ? Math.sign(me.x) * .5 : 0), me.z + (Math.abs(me.z) > 3.05 ? Math.sign(me.z) * .5 : 0)); return !!k && k !== 'entaku' && World.opened(k); };
function leaveBits() { // 持っているかけらを、戸口の内がわへ置く
  flights = flights.filter(f => f.hand === undefined); carry.forEach((p, i) => { const h = hands(i); let q = null; for (let n = 0; n < 60 && !q; n++) { const a = rnd() * TAU, r = .75 + rnd() * .9, x = clamp(me.x, -2.7, 2.7) + Math.cos(a) * r, z = clamp(me.z, -2.5, 2.7) + Math.sin(a) * r; if (Math.abs(x) < 2.8 && z > -2.6 && z < 2.9 && Math.hypot(x - me.x, z - me.z) > .7 && clearAt(x, z)) q = { x, z }; } q ||= { x: 1.7, z: 2.2 }; p.st = 4; p.x = q.x; p.z = q.z; flights.push({ p, t: -i * .05, d: .34, from: h, to: [q.x, 0, q.z], end() { p.st = 0; Sound.knock(dot(q.x, 0, q.z, RT) / 4); } }); }); carry = []; if (sayT <= 0) say('かけらは、置いていこう', 2.2); save();
}
function hamSpot(ci) { // 椅子のわき：人形が見える側をえらぶ
  const s = SEAT[ci]; let b = null; for (let k = 0; k < 48; k++) { const a = k / 48 * TAU, x = s.x + Math.cos(a) * .80, z = s.z + Math.sin(a) * .80; if (!freeAt(x, z)) continue; const side = Math.abs(dot(s.x - x, 0, s.z - z, RT)) / .8, dist = Math.hypot(me.x - x, me.z - z), front = dot(x - s.x, 0, z - s.z, FW); const v = side * 4 - dist * .18 - Math.abs(front - .1) * 1.6; if (!b || v > b.v) b = { v, x, z }; } return b || { x: me.x, z: me.z };
}
function walkToHam(ci, go = 0) { const p = hamSpot(ci); me.path = findPath(me.x, me.z, p.x, p.z); me.goHam = ci; me.goHit = go; me.want = me.ham = -1; } // go＝着いたら、そのまま叩きはじめる
const BEAT = .56; // 叩く間（秒）
const easy = () => (tally.times || 0) >= 2; // 椅子直しの3回目から：4つはめるだけで、ひとりでに直る（12/31 管理人）。tally.times＝席がそろった回数
function hit() { // さわるのは1回。なおるまで、ひとりでに3回叩く（12/31 管理人）
  const ci = me.ham; if (ci < 0 || chairs[ci].ok || me.auto === ci) return; me.auto = ci; swing();
}
function swing() { me.sw = 0; me.struck = false; Sound.swing();
}
function struck() {
  const ci = me.ham, c = chairs[ci], s = SEAT[ci]; if (!c || c.ok) return; c.hits++; c.shake = 0; Sound.hit(c.hits - 1); buzz(c.hits > 2 ? [20, 30, 40] : 16); marks.push({ kind: 3, x: s.x, y: .52, z: s.z, t: 0, d: .30, r: .62 }); if (!calm) cam.kick = .05; sayT = Math.min(sayT, .2);
  if (c.hits >= 3) { me.ham = me.auto = -1; me.rest = .9; look(s.x * .7, s.z * .7, 2.6, .55); mended(ci); }
}
function mended(ci, soft) { // 椅子がひとつ直った。soft＝叩かずに直った時（人形は歩いたままでよい）
  const c = chairs[ci], s = SEAT[ci]; c.ok = 1; tally.chair = (tally.chair || 0) + 1; c.goal = R0; const n = chairs.filter(k => k.ok).length; if (n === 6) tally.times = (tally.times || 0) + 1; icons(); Sound.bloom(n - 1); if (soft) { c.shake = 0; buzz([10, 30, 16]); }
  for (let i = 0, k = 0; i < 90 && k < 6; i++) { const a = rnd() * TAU, r = .50 + rnd() * .80, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; if (Math.hypot(x, z) < 1.5 || x > 3.1 || z > 3.1 || x < -2.8 || z < -2.8 || Nav.sd(x, z) < -.05 || !Nav.clean(x, z) || SEAT.some(q => Math.hypot(q.x - x, q.z - z) < .44) || flowers.some(f => Math.hypot(f.x - x, f.z - z) < .40)) continue; flowers.push({ v: [0, 1, 2, 3, 5, 6, 7][rnd() * 7 | 0], x, z, t: -.35 - r * .55 - rnd() * .2 }); k++; }
  setTimeout(() => { if (n < 6 && soft && once('easy', '直すのに、なれてきたようだ。もう、叩かなくていい', 4.5)) me.told = T + 4; else if (n < 6 && !(T < me.told)) say(done.entaku ? `あと、${['ひとつ', 'ふたつ', 'みっつ', 'よっつ', 'いつつ'][5 - n]}` : ['ひとつめの席が、もどった', 'ふたつめの席が、もどった', '半分。部屋がすこし、あたたかい', 'よっつめの席が、もどった', 'あと、ひとつ'][n - 1], 3.2); }, 900);
  if (n === 6) setTimeout(() => { chairs.forEach(k => k.goal = 9); if (room === 'entaku') { look(0, 0, 6.5, 1); me.path = findPath(me.x, me.z, 1.7, 2.55); me.bow = 1; } Sound.all(); gathered(); save(); }, 2300);
  save();
}
const gathered = () => { const g = People.req >= 0 ? People.ask(People.req) : null, first = !done.entaku; Bag.hush(6); if (first) clear('entaku'); say(!first && g && !done[g] ? `席がそろった。つぎは、${nameOf(g)}だ` : '席がそろった', 3); People.thank(); };
function mend() { // 試作用：椅子を、ぜんぶ直す
  for (const p of carry) p.st = 2; carry = []; flights = []; pieces = []; me.ham = me.goHam = me.want = me.auto = -1; if (!chairs.every(c => c.ok)) tally.times = (tally.times || 0) + 1; chairs.forEach(c => { c.has = [1, 1, 1, 1]; c.ok = 1; c.goal = 9; }); icons(); Sound.all(); gathered(); save();
}
function clear(k) { // ひとつの場所が片づいた
  if (done[k]) return; done[k] = 1; save(); People.settle(); Bag.hush(k === 'entaku' ? 3 : 7.6);
  if (k === 'entaku') { World.spread(0, 0, 5.4, .3); return; }
  if (k === 'senko') { Sound.garden(); World.spread(-2.7, -1.7, 2.4); for (let i = 0; i < 3; i++) puffs.push({ x: -2.47, y: 1.15 + i * .3, z: -1.70, t: -i * .16, r: .24, s: rnd() }); look(-1.6, -.9, 3.6, .5); icons(); setTimeout(() => say('お線香の煙が、ゆっくりのぼっていく', 4.5), 700); setTimeout(() => { if (!People.chat && !People.scene && !chairs.every(c => c.ok)) say('円卓の椅子も、直しておこう', 4); }, 6200); return; }
  World.unveil(k, me.x, me.z, .05); World.fill(k, me.x, me.z); Sound.garden(); buzz([12, 40, 20]); const a = AREA[k], b = areaAt(me.x, me.z) && AREA[room].g === k ? AREA[room] : a, B = b.B[0]; look(lerp((B[0] + B[1]) / 2, me.x, .5), lerp((B[2] + B[3]) / 2, me.z, .5), 6.0, 1); icons(); setTimeout(() => say(k === 'teien' ? '庭に、色がもどった' : k === 'hikae' ? 'ジャーナルと控え室に、色がもどった' : k === 'hama' ? '大講堂と浜辺に、色がもどった' : k === 'oka' ? '廊下と丘に、色がもどった' : `${a.name}に、色がもどった`, 5), 900); setTimeout(() => { if (room !== 'entaku' && !People.chat) say(k === 'mori' && chairs.every(c => c.ok) ? '円卓のほうで、何かが光ったようだ' : chairs.every(c => c.ok) ? '円卓のほうが、さわがしいようだ' : '円卓の椅子も、直しておこう', 4.5); }, 6800);
}
// ── 場所が変わる ──
function arriveAt(k) { const from = room; room = k; People.enter(from); Garden.enter(k); icons(); Garden.skip(); $('cv').setAttribute('aria-label', `${AREA[k].name}。指を置いてずらした向きに人形が歩く。矢印キーでも歩ける`); if (mode === 'play' && AREA[k].hello && !told['in_' + k] && (!done[AREA[k].g] || AREA[k].late)) { told['in_' + k] = 1; setTimeout(() => { if (room === k && !People.chat) say(AREA[k].hello, 5); }, 500); } }
// 森の鳥と浜辺の波が、どれだけ聞こえるか（0〜1）：となりの場所まで、うっすらとどく。部屋の中では小さい
const nature = () => {
  if (mode === 'cover') return {}; if (Owari.nami !== null) return { ame: 0, naka: 0, mori: 0, hama: Owari.nami }; const wall = AREA[room].in ? .4 : 1, d = Math.min(...AREA.mori.B.map(b => Math.hypot(Math.max(b[0] - me.x, 0, me.x - b[1]), Math.max(b[2] - me.z, 0, me.z - b[3]))));
  return { ame: Ame.r, naka: AREA[room].in ? 1 : 0, mori: (1 - Sora.night) * (1 - .85 * Ame.r) * Math.pow(clamp(1 - d / 5.5, 0, 1), 1.5) * wall, hama: Math.max({ hama: .75, misaki: .7, michi: .4, nishi: .35, higashi: .35 }[room] || 0, Math.pow(clamp(1 - (29.5 - me.z) / 15, 0, 1), 1.4)) * wall };
};
const where = () => { const k = areaAt(me.x, me.z); if (k && k !== room && areaAt(me.x, me.z, .14) === k) { arriveAt(k); save(); } };
// カメラを、しばらくほかへ向ける（z＝0いつもの近さ 1場所の全体）
const look = (x, z, sec, zoom = 0) => { cam.at = [x, z]; cam.wide = sec; cam.far = calm ? Math.min(zoom, .3) : zoom; }, peek = (x, z, sec) => look(x, z, sec, .35);

// ── さわる ──
const cam = { x: 0, y: 1.1, s: 0, wide: 0, at: [0, 0], far: 0, out: 0, kick: 0, view: 0, back: 0, px: 0, py: 0 }; let W = 0, H = 0, dpr = 1, q = 1, hold = null;
const toS = e => [cam.x + (e.clientX * dpr - W / 2) / cam.s, cam.y - (e.clientY * dpr - H / 2) / cam.s];
const onChair = (i, sx, sy, r) => { const s = SEAT[i]; return Math.hypot(sx - dot(s.x, .5, s.z, RT), (sy - dot(s.x, .5, s.z, UP)) * .8) < r; };
const full = c => c.has.every(h => h === 1);
const halt = () => { People.stop(); Bag.stop(); Care.stop(); Niwa.stop(); };
function tapAt(sx, sy) { // ちょんとさわる：飾る所をえらんでいる時はそこへ。ふだんは椅子・土と花・飾った花・人
  if (Bag.placing >= 0) return Bag.place(sx, sy); if (Niwa.tool) return Niwa.tap(sx, sy);
  let b = -1, m = 9; if (room === 'entaku') for (let i = 0; i < 6; i++) { const c = chairs[i], s = SEAT[i]; if (c.ok || (full(c) ? easy() : !carry.some(p => !c.has[p.k]))) continue; const d = Math.hypot(sx - dot(s.x, .5, s.z, RT), (sy - dot(s.x, .5, s.z, UP)) * .8); if (d < .55 && d < m) { m = d; b = i; } }
  if (b < 0) { People.tap(sx, sy) || Garden.tap(sx, sy) || Care.tap(sx, sy) || Bag.tap(sx, sy) || Niwa.tap(sx, sy); return; } halt(); me.ham = -1; const s = SEAT[b]; if (full(chairs[b])) walkToHam(b, 1); else { me.want = -1; const p = hamSpot(b); me.path = findPath(me.x, me.z, p.x, p.z); me.goHam = -1; } marks.push({ kind: 4, x: s.x, y: 0, z: s.z, t: 0, d: .45, r: .42 });
}
const DEAD = 9, REACH = 44, knob = $('stick'); // 起点から DEAD より離れたら歩く。REACH で全速
function showStick() { const h = hold; knob.classList.toggle('on', !!(h && h.on)); if (h && h.on) { knob.style.transform = `translate(${h.ox}px,${h.oy}px)`; const l = Math.hypot(h.dx, h.dy), k = Math.min(1, REACH / (l || 1)); knob.firstElementChild.style.transform = `translate(${h.dx * k}px,${h.dy * k}px)`; } }
cv.addEventListener('pointerdown', e => {
  if (mode !== 'play' || People.chat || Yoru.lock) return; e.preventDefault(); if (cam.view === 2) { Sound.start(); try { cv.setPointerCapture(e.pointerId); } catch { } if (!hold) hold = { id: e.pointerId, pan: 1, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 }; return; } if (People.scene) return; if (Bag.open) return Bag.close(); Sound.start(); try { cv.setPointerCapture(e.pointerId); } catch { }
  let used = false; if (me.ham >= 0 && onChair(me.ham, ...toS(e), 1.05)) { hit(); used = true; }
  if (hold) { if (!used) tapAt(...toS(e)); return; } hold = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0, on: false, used, t: performance.now() };
});
cv.addEventListener('pointermove', e => {
  const h = hold; if (!h || h.id !== e.pointerId) return; if (h.pan) { cam.px -= (e.clientX - h.ox) * dpr / cam.s; cam.py += (e.clientY - h.oy) * dpr / cam.s; h.ox = e.clientX; h.oy = e.clientY; cam.drag = 1; return; } h.dx = e.clientX - h.ox; h.dy = e.clientY - h.oy; const l = Math.hypot(h.dx, h.dy);
  if (!h.on && l > (h.used ? 22 : DEAD)) { h.on = true; halt(); me.path = []; me.goHam = -1; me.bow = 0; if (me.ham >= 0) { me.ham = -1; me.want = -1; } }
  if (l > REACH * 1.5) { const k = 1 - REACH * 1.5 / l; h.ox += h.dx * k; h.oy += h.dy * k; h.dx = e.clientX - h.ox; h.dy = e.clientY - h.oy; } showStick(); // 大きくずらしたら起点もついてくる（折り返しがすぐ効く）
});
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { const h = hold; Sound.start(); if (!h || h.id !== e.pointerId) return; hold = null; if (h.pan) return; showStick(); if (n === 'pointerup' && !h.on && !h.used && performance.now() - h.t < 450) tapAt(...toS(e)); });
cv.addEventListener('contextmenu', e => e.preventDefault());
const keys = new Set(); addEventListener('keydown', e => { if (mode !== 'play' || e.target.closest?.('button') && /^( |Enter)$/.test(e.key)) return; const k = e.key.toLowerCase(); if (k === ' ' || k === 'enter') { e.preventDefault(); if (e.repeat) return; if (People.chat) People.next(); else if (Yoru.lock) { } else if (me.ham < 0 && Bag.act()) { } else if (me.ham < 0 && People.nearby() >= 0) People.call(People.nearby()); else hit(); } else if (k === 'escape') { Bag.close(1); Niwa.close(); } else if (/^(arrow(up|down|left|right)|[wasd])$/.test(k)) { e.preventDefault(); keys.add(k); } }); addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { keys.clear(); hold = null; showStick(); });
// 音のボタン：曲を選ぶ・音を消す（12/31 管理人「設定で変更できるように」）。選んだものは、この端末がおぼえる
const songUi = open => { const b = $('bSnd'); b.classList.toggle('mute', !Sound.on); b.setAttribute('aria-expanded', open); $('song').hidden = !open; for (const e of $('song').querySelectorAll('button:not(.kaeru)')) e.setAttribute('aria-pressed', e.dataset.e ? +e.dataset.e === Gura.lv : e.dataset.s ? Sound.on && e.dataset.s === Sound.song : !Sound.on); $('song').querySelector('p').textContent = Gura.NOTE[Gura.lv]; goUi(); };
const goUi = () => { const o = !!Sound.out; $('go').classList.toggle('out', o); $('go').lastElementChild.textContent = o ? '音を消す' : '音を出す'; }; document.addEventListener('oto', goUi); // 表紙の音のボタン（音だけ。本をさわると始まる。12/31 管理人）
$('song').firstElementChild.innerHTML = '<h2>音</h2>' + [...Object.entries(Music.SONGS).map(([id, s]) => [id, s.name]), ['', '音を消す']].map(([id, n]) => `<button data-s="${id}">${n}</button>`).join('') + '<h2>グラフィック</h2><div class="gura">' + Gura.NAME.map((n, i) => `<button data-e="${i}">${n}</button>`).join('') + '</div><p></p><p class="wifi">高・最高は、<br>Wi-Fiと充電中がおすすめ</p>' + (NIKKI ? '<button class="kaeru">日記へもどる</button>' : '');
$('song').onclick = e => { const b = e.target.closest('button'); if (b?.className === 'kaeru') return kaeru(); if (b?.dataset.e) { Gura.choose(+b.dataset.e); return songUi(true); } if (!b && e.target.closest('.box')) return; if (b) { Sound.start(); Sound.choose(b.dataset.s); } songUi(!!b && Sound.on); }; // 曲を選んだ時は、聴きくらべられるように開いたまま。外をさわると閉じる
$('bSnd').onclick = () => { Sound.start(); hold = null; showStick(); keys.clear(); songUi($('song').hidden); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !$('song').hidden) songUi(false); });
// 曲は、ページに来た時から（12/31 管理人）。さわるまで音を出せない端末では、どこかをさわった時から鳴る
for (const n of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(n, () => Sound.start(), { capture: true, passive: true });
if (NIKKI) { $('kaeru').hidden = false; $('kaeru').onclick = () => kaeru(); }
songUi(false); setTimeout(() => Sound.start(), 0); const early = setInterval(() => { if (last) return clearInterval(early); Sound.tick({ lit: 0, out: .4, idle: 0, dt: .1 }); }, 100);
// 見えかた：0＝引き（ふだん。12/31 管理人「最初から引きで」）・1＝近く・2＝島ぜんぶの地図。地図は別のボタン
const setView = v => { if (v < 2) cam.back = v; cam.view = v; cam.soft = 1.6; cam.px = clamp(cam.x, -14, 12); cam.py = clamp(cam.y, -16, 9); hold = null; showStick(); const near = cam.back === 1, map = v === 2; $('bView').setAttribute('aria-pressed', near); $('bView').setAttribute('aria-label', near ? '引いて見る' : '近くで見る'); $('bMap').setAttribute('aria-pressed', map); $('bMap').setAttribute('aria-label', map ? '地図をとじる' : '島の地図'); document.body.classList.toggle('map', map); if (map) { halt(); me.path = []; Bag.close(1); Niwa.close(); if (!told.map) once('map', '指でずらすと、見わたせる。名前をさわると、そこへ歩く', 5); } People.ui(); };
$('bView').onclick = () => { Sound.start(); setView(cam.back ? 0 : 1); }; $('bMap').onclick = () => { Sound.start(); if (!People.scene && !Yoru.lock) setView(cam.view === 2 ? cam.back : 2); };
$('names').onclick = e => { const k = e.target.dataset?.k; if (!k) return; Sound.start(); const a = AREA[k].at, n = Nav.near(...a); setView(cam.back); if (n < 0 || People.scene) return; me.ham = me.goHam = me.want = -1; me.bow = 0; me.det = null; me.path = findPath(me.x, me.z, gx(n % GN), gz(n / GN | 0)); say(`${AREA[k].name}へ`, 1.8); };

// ── 1こまの動き ──
function step(dt) {
  T += dt; if (me.nod > 0) me.nod -= dt; if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.remove('on');
  let sx = 0, sy = 0, sp = 1; const X0 = me.x, Z0 = me.z; if (mode === 'play' && cam.view < 2 && !People.scene && !People.chat && !Yoru.lock && !Hagaki.on) { if (hold && hold.on) { const l = Math.hypot(hold.dx, hold.dy); if (l > DEAD) { sx = hold.dx / l; sy = -hold.dy / l; sp = lerp(.5, 1, clamp((l - DEAD) / (REACH - DEAD), 0, 1)); } } else if (keys.size) { sx = (keys.has('arrowright') || keys.has('d')) - (keys.has('arrowleft') || keys.has('a')); sy = (keys.has('arrowup') || keys.has('w')) - (keys.has('arrowdown') || keys.has('s')); } }
  const push_ = sx || sy; if (push_) { halt(); me.path = []; me.goHam = -1; me.bow = 0; if (keys.size) { me.ham = -1; } }
  // 歩く
  let left = dt * 2.15 * (Niwa.busy ? 1.45 + (Mise.fast - 1) * .4 : Mise.fast), moved = 0; if (me.rest > 0) me.rest -= dt;
  if (!push_) me.det = null;
  if (push_ && me.ham < 0) { // 画面で見た向きのまま、床の上の向きに直す（奥ゆきは画面では縮んで見えるぶん、少し速く）
    const k = 2, x = RT[0] * sx + FW[0] / .896 * sy * k, z = RT[2] * sx + FW[2] / .896 * sy * k, l = Math.hypot(x, z), v = (me.ux = x / l, me.uz = z / l, 2.31) * Mise.fast * sp * (1 + .22 * Math.abs(sy) / Math.hypot(sx, sy)); for (let n = Math.ceil(v * dt / .03), i = 0; i < n; i++) moved += guide(x / l, z / l, v * dt / n); if (me.rest > 0) me.rest = 0;
  }
  while (left > 0 && me.path.length && me.ham < 0) { const [x, z] = me.path[0], dx = x - me.x, dz = z - me.z, l = Math.hypot(dx, dz); if (l > .02) turn(Math.atan2(dz, dx), Math.min(l, dt * 2.15)); if (l <= left) { me.x = x; me.z = z; left -= l; moved += l; me.path.shift(); } else { me.x += dx / l * left; me.z += dz / l * left; moved += left; left = 0; } }
  if (moved > 0 && carry.length && mode === 'play' && !People.scene && (Math.abs(me.x) > 3.05 || Math.abs(me.z) > 3.05) && outward()) leaveBits(); // 椅子のかけらは、円卓の間の外へは持っていかない
  if (moved > 0) { const o = Math.floor(me.ph * 2); me.ph += moved / 1.62; if (Math.floor(me.ph * 2) !== o) Sound.step(AREA[room].in && room !== 'hall' ? 6 : Nav.floor(me.x, me.z)); me.mv = .08; me.idle = 0; } else { me.mv -= dt; me.idle += dt; }
  me.y = Nav.h(me.x, me.z); if (moved > 0) where();
  if (push_ && Math.hypot(me.x - X0, me.z - Z0) < dt * .8 && sayT <= 0 && !(T < (me.quiet || 0))) { const a = me.x + me.ux * .6, b = me.z + me.uz * .6, k = areaAt(a, b); if (k && !World.opened(k)) { me.quiet = T + 7; say(!done.entaku ? chairs.every(c => c.ok) ? 'この先は、霧でふさがっているようだ' : 'この先は、霧でふさがっているようだ' : 'この先は、まだ霧の中のようだ', 3.2); } }
  if (mode === 'play') { Ame.step(dt); Yoru.step(dt); Seki.step(dt); Owari.step(dt); Kuzure.step(dt); Minna.step(dt); People.step(dt); Bag.step(dt); Care.step(dt); Garden.step(dt, moved); Niwa.step(dt, moved); Kiroku.step(dt); Hyo.step(dt); Pan.step(dt); Mise.step(dt); } World.soak(dt); World.stream(dt); tend(dt);
  if (mode === 'play' && room === 'entaku' && !People.scene) {
    if ((moved > 0 || me.idle < .3) && (told.meet || done.entaku)) { for (const p of pieces) if (p.st === 0 && carry.length < 4 && Math.hypot(p.x - me.x, p.z - me.z) < GRAB) pickUp(p); }
    if (me.ham < 0) for (let i = 0; i < 6; i++) { const s = SEAT[i]; if (!chairs[i].ok && Math.hypot(s.x - me.x, s.z - me.z) < .92 && carry.some(p => p.st === 1 && !chairs[i].has[p.k])) putDown(i); }
    if (me.want >= 0) { const s = SEAT[me.want], d = Math.hypot(s.x - me.x, s.z - me.z); if (chairs[me.want].ok || d > 1.5) me.want = -1; else if (!push_ && !flights.length) { if (me.ham < 0 && !(me.goHam >= 0 && me.goHit)) walkToHam(me.want); /* さわった椅子へ向かう時・叩いている時は、そちらが先 */ } else if (push_ && !flights.length) once('tapham', 'そろった椅子は、さわると直せる'); }
    if (me.goHam >= 0 && !me.path.length && me.ham < 0) { const c = chairs[me.goHam], s = SEAT[me.goHam]; if (!c.ok && c.has.every(h => h === 1) && Math.hypot(s.x - me.x, s.z - me.z) < 1.0) { me.ham = me.goHam; me.auto = -1; me.sw = 9; me.h = Math.atan2(s.z - me.z, s.x - me.x); if (me.goHit) hit(); else say('椅子をさわると、木づちで直す', 6); } me.goHam = -1; }
  }
  if (mode === 'play' && !People.scene && easy() && !(T < me.next)) { const i = chairs.findIndex(c => !c.ok && full(c) && c.pop.every(p => p > .28)); if (i >= 0) { me.next = T + .5; me.want = me.goHam = me.ham = -1; mended(i, 1); } }
  if (me.bow && !me.path.length) { me.bow = 0; me.h = CAM; }
  Sound.tick({ ...nature(), lit: room === 'entaku' ? lit : 0, out: AREA[room].in ? room === 'shokudo' || room === 'hall' ? .5 : .25 : 1, idle: mode === 'cover' || me.ham >= 0 ? 0 : me.idle, dt });
  // 木づち
  if (me.ham >= 0) { me.sw += dt; if (!me.struck && me.sw > .13 && me.sw < 1) { me.struck = true; struck(); } if (me.ham >= 0 && me.auto === me.ham && me.sw >= BEAT) swing(); }
  for (const f of flights) { if (f.t <= 0 && f.t + dt > 0) f.start?.(); f.t += dt; if (f.t >= f.d) { f.done = 1; f.end(); } } flights = flights.filter(f => !f.done);
  for (const l of [puffs, marks]) for (const f of l) f.t += dt; puffs = puffs.filter(f => f.t < .75); marks = marks.filter(f => f.t < f.d); for (const f of flowers) { if (f.t <= 0 && f.t + dt > 0) Sound.flower(dot(f.x, 0, f.z, RT) / 4); f.t += dt; }
  chairs.forEach(c => { c.R += (c.goal - c.R) * (1 - Math.exp(-dt * (c.goal > c.R ? (c.goal > 5 ? .75 : 1.25) : 3.2))); if (c.goal === 0 && c.R < .03) c.R = 0; c.shake += dt; for (let k = 0; k < 4; k++) c.pop[k] += dt; });
  // カメラ
  const fit = Math.min(W / 4.5, H / 6.2), all = Math.min(W / 9.7, H / 8.3); cam.out += ((AREA[room].in ? 0 : 1) - cam.out) * (1 - Math.exp(-dt * 1.4)); let s = fit * .86 * (1 - .20 * cam.out), x = dot(me.x, me.y + .95, me.z, RT), y = dot(me.x, me.y + 1.0, me.z, UP) + .25 * (1 - cam.out); if (cam.wide > 0) cam.wide -= dt;
  if (mode === 'cover' && !Hon.zoom) { const [x0, y0, x1, y1] = coverB, v = Hon.view(); s = Math.min(v.w * dpr / (x1 - x0 + .4), v.h * dpr / (y1 - y0 + .4)); x = (x0 + x1) / 2 - v.dx * dpr / s; y = (y0 + y1) / 2 + v.dy * dpr / s; cam.soft = 2.2; } /* 本の窓に、解放した場所ぜんぶがおさまるように */ else if (Hagaki.on) { s = Hagaki.s; x = Hagaki.x; y = Hagaki.y; } else if (cam.view === 2) { s = Math.max(Math.min(W / 47, H / 39), Math.min(W / 33, H / 26)); const a = Math.max(0, 23.5 - W / 2 / s), b = Math.max(0, 19.5 - H / 2 / s); cam.px = clamp(cam.px, -a, a); cam.py = clamp(cam.py, -b - 3.4, b - 3.4); x = cam.px; y = cam.py; } else if (Owari.view() || Minna.view() || Yoru.view() || Seki.view() || Ame.view()) { const v = Owari.view() || Minna.view() || Yoru.view() || Seki.view() || Ame.view(); s = v.s; x = v.x; y = v.y - (v.up ?? 74) * dpr / s; } else if (People.chat) { const w = People.pl(People.chat.k), a = (me.x + w.x) / 2, b = (me.z + w.z) / 2, c = (me.y + w.y) / 2 + .95; s = fit * .94; x = dot(a, c, b, RT); y = dot(a, c, b, UP) - 66 * dpr / s; } else if (cam.wide > 0) { const h = Nav.h(...cam.at); s = s * Math.pow(all / s, cam.far); x = dot(cam.at[0], h + .6, cam.at[1], RT); y = dot(cam.at[0], h + .8, cam.at[1], UP) + .2; } else if (!cam.view) { s = all; y -= .2; }
  if ((mode === 'play' || Hon.zoom) && cam.view < 2 && !People.chat && !Hagaki.on && !Owari.roll) y += (Niwa.tool ? -44 : Math.min(56, vh() * .07)) * dpr / s; // 上に字幕の場所をあけるため、景色ぜんたいを1cmくらい下げる
  const k = cam.s ? 1 - Math.exp(-dt * (cam.drag ? 30 : cam.wide > 0 || cam.view === 2 || cam.soft > 0 ? 2.4 : 4.2)) : 1; cam.drag = 0; if (cam.wide > 0) cam.soft = 1.2; else if (cam.soft > 0) cam.soft -= dt; cam.s = cam.s ? cam.s * Math.pow(s / cam.s, k) : s; cam.x += (x - cam.x) * k; cam.y += (y - cam.y) * k; cam.kick *= Math.exp(-dt * 11);
}

// ── 絵を出す ──
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: true, powerPreference: 'high-performance' }), SIZE = {}; let P = {}, X = {};
// 前と同じ値・同じ絵なら、渡さない（1こまに3000回あった受け渡しを、へらす）
if (gl) { for (const [n, k] of [['uniform1f', 1], ['uniform1i', 1], ['uniform2f', 2], ['uniform3f', 3], ['uniform4f', 4]]) { const f = gl[n].bind(gl); gl[n] = k < 2 ? (l, a) => { if (l && l.a !== a) { l.a = a; f(l, a); } } : k < 3 ? (l, a, b) => { if (l && (l.a !== a || l.b !== b)) { l.a = a; l.b = b; f(l, a, b); } } : k < 4 ? (l, a, b, c) => { if (l && (l.a !== a || l.b !== b || l.c !== c)) { l.a = a; l.b = b; l.c = c; f(l, a, b, c); } } : (l, a, b, c, d) => { if (l && (l.a !== a || l.b !== b || l.c !== c || l.d !== d)) { l.a = a; l.b = b; l.c = c; l.d = d; f(l, a, b, c, d); } }; }
  let un = -1, pr = null; const bd = [], A = gl.activeTexture.bind(gl), B = gl.bindTexture.bind(gl), D = gl.deleteTexture.bind(gl), U = gl.useProgram.bind(gl); gl.activeTexture = u => { if (u !== un) A(un = u); }; gl.bindTexture = (k, t) => { if (un < 0 || bd[un] !== t) { B(k, t); bd[un] = t; } }; gl.deleteTexture = t => { D(t); for (const u in bd) if (bd[u] === t) bd[u] = null; }; gl.useProgram = p => { if (p !== pr) U(pr = p); }; }
function noise() { // もやもやの模様の作り置き：赤＝1段目、緑＝2段目（たての重なり用に、ずらして入れておく）
  const N = 256, a = new Uint8Array(N * N * 2), fr = v => v - Math.floor(v), h = (x, y) => { let p = fr(x * .1031), q = fr(y * .1031), r = p; const d = p * (q + 33.33) + q * (r + 33.33) + r * (p + 33.33); p += d; q += d; r += d; return fr((p + q) * r); }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 2; a[k] = h(x, y) * 255; a[k + 1] = h((x + 37) % N, (y + 17) % N) * 255; }
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, N, N, 0, gl.RG, gl.UNSIGNED_BYTE, a); for (const w of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, w, gl.LINEAR); gl.activeTexture(gl.TEXTURE0);
}
function prog(v, f) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); if (!noise.on) { noise.on = 1; noise(); } { const l = gl.getUniformLocation(p, 'tN'); if (l) { gl.useProgram(p); gl.uniform1i(l, 7); } } const u = {}; return { p, u: n => n in u ? u[n] : u[n] = gl.getUniformLocation(p, n) }; }
function texture(im, mip, near, one) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!mip && !one); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); if (one) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); if (mip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2); gl.generateMipmap(gl.TEXTURE_2D); } gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); im.close?.(); return t; }
function use(p) { gl.useProgram(p.p); gl.uniform2f(p.u('uCam'), cam.x + (cam.kick > .002 ? Math.sin(T * 91) * cam.kick : 0), cam.y + (cam.kick > .002 ? Math.cos(T * 77) * cam.kick : 0)); gl.uniform2f(p.u('uRes'), W, H); gl.uniform1f(p.u('uScale'), cam.s); gl.uniform1f(p.u('uT'), T % 600); { const l = p.u('uC'); if (l) { let v = 0; for (let i = 0; i < 6; i++) v = v * 31.7 + chairs[i].R; if (l.v !== v) { l.v = v; const c = new Float32Array(18); chairs.forEach((k, i) => { c[i * 3] = SEAT[i].x; c[i * 3 + 1] = SEAT[i].z; c[i * 3 + 2] = k.R; }); gl.uniform3fv(l, c); } } } gl.uniform1f(p.u('uLit'), lit); gl.uniform1f(p.u('uSea'), seaV); gl.uniform1f(p.u('uYH'), 19.5); gl.uniform1f(p.u('uVs'), .8); gl.uniform1f(p.u('uLow'), Gura.lv ? 0 : 1); gl.uniform1i(p.u('uMode'), 1); gl.uniform1i(p.u('tW'), 4); gl.uniform1i(p.u('tMask'), 3); }
function bindTex(p, a, b, c) { [[a, 'tInk'], [b, 'tCol'], [c, 'tDep']].forEach(([t, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u(n), i); }); }
const HOME = {}; for (const [s, t] of Object.entries(ATLAS.t)) for (const n in t) HOME[n] = s; let L = []; const spr = (n, x, y, z, o = {}) => { const s = HOME[n]; L.push({ s, n, a: ATLAS.t[s][n], b: [dot(x, y, z, RT), dot(x, y, z, UP), dot(x, y, z, FW)], x: 1, y: 1, al: 1, k: 0, f: 1, r: 0, bias: 0, ...o }); };
const fx = (p, kind, cx, cy, hx, hy, d, a = [], g = [0, 0]) => { if (Kuzure.on && kind !== 2 && !fx.free && Kuzure.tau(cx, cy) > 0) return; if (kind === 1) Sora.lamp(cx, cy, hx, a[1], 1 - (a[2] || 0)); gl.uniform1i(p.u('uKind'), kind); gl.uniform4f(p.u('uQ'), cx, cy, hx, hy); gl.uniform4f(p.u('uP'), a[0] || 0, a[1] || 0, a[2] || 0, a[3] || 0); gl.uniform1f(p.u('uD'), d); gl.uniform2f(p.u('uG'), g[0], g[1]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
const carryBias = () => { const f = Math.cos(CAM - me.h); return f > .3 ? -.16 : f < -.3 ? .22 : -.02; };
function doll(ghost) { if (Seki.sit) return; // 人形：向き（5方向＋左右の反転）と、歩き・手ぶら・荷物・木づち
  let r = (CAM - me.h) * 180 / Math.PI % 360; if (r > 180) r -= 360; if (r < -180) r += 360; const f = r < -11 ? -1 : 1, a = Math.min(180, Math.round(Math.abs(r) / 45) * 45), po = carry.length && X.b1 ? 1 : 0; let n, sq = 1; const jug = !po && X.b2 && !done.teien && (People.jug() || People.chat?.jug);
  if (me.ham >= 0 || me.rest > 0) { const t = me.sw; n = `h_${Math.min(a, 90)}_${t < .10 ? 2 : t < .24 ? 0 : 1}`; } else if (me.mv > 0) n = `w${jug ? 3 : po}_${a}_${Math.floor(me.ph * 8) % 8}`; else { n = jug && Garden.pouring > .3 ? `p3_${a}` : `i${jug ? 3 : po}_${a}`; sq = calm ? 1 : 1 + .007 * Math.sin(T * 2.1); } if (me.nod > 0) sq *= 1 - .045 * Math.sin((.7 - me.nod) / .7 * TAU) ** 2;
  if (HOME[n] && !X[HOME[n]]) n = `i0_${a}`; spr(n, me.x, me.y, me.z, { f, y: sq, bias: me.ham >= 0 || me.rest > 0 ? -.22 : 0, ...(ghost ? { ghost: 1, al: .26 } : {}) });
}
let lit = 0, seaV = 0;
let coverB = [-4.95, -2.9, 4.95, 4.7]; // 最初の画面で見せる広さ：解放した場所ぜんぶ（12/31 管理人）
const FAR = (n, x, y, k, al, f = 1, r = 0) => L.push({ s: HOME[n], a: ATLAS.t[HOME[n]][n], b: [x, y, 99], x: k, y: k, al, k: 1, f, r, bias: 0, ghost: 1 }); // 海の遠くのもの
function flush() { // ためた絵を、奥から順に出す
  if (Kuzure.on) L = L.filter(Kuzure.drop);
  L.sort((a, b) => b.b[2] - a.b[2] || (a.ghost ? 1 : 0) - (b.ghost ? 1 : 0)); const S = P.spr; use(S); let cur = '';
  for (const o of L) { if (!X[o.s]) continue; if (o.s !== cur) { cur = o.s; bindTex(S, X[cur], X[cur + '_c'] || X.it_c, X[cur + '_d'] || X.white); gl.uniform2f(S.u('uAS'), ...ATLAS.s[cur]); gl.uniform1f(S.u('uU'), ATLAS.u[cur]); gl.uniform1f(S.u('uWash'), /^(it|te|mo|ki|ni|hy|do)$/.test(cur) ? 1 : 0); gl.uniform1i(S.u('uMode'), /^(te|mo|ki|ni|hy|do)$/.test(cur) ? 3 : 1); gl.uniform1f(S.u('uMist'), cur === 'mo' ? 1 : 0); } gl.uniform1f(S.u('uOut'), o.out || 0); gl.uniform4f(S.u('uTint'), ...(o.tint || [0, 0, 0, 0])); const a = o.a; gl.uniform4f(S.u('uA'), a[0], a[1], a[2], a[3]); gl.uniform2f(S.u('uOff'), a[4], a[5]); gl.uniform2f(S.u('uBase'), o.b[0], o.b[1]); gl.uniform2f(S.u('uSq'), o.x, o.y); gl.uniform1f(S.u('uFlip'), o.f); gl.uniform1f(S.u('uRot'), o.r); gl.uniform1f(S.u('uSway'), o.n ? Hi.sway(o.n, o.b) : 0); gl.uniform1f(S.u('uD'), o.b[2] + o.bias); gl.uniform1f(S.u('uAl'), o.al); gl.uniform1f(S.u('uK'), o.k); gl.depthMask(!o.ghost); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  L = [];
}
function horizon() { // 水平線の船と塔・空をわたる海鳥
  if (cam.y + H / 2 / cam.s < 15) return; const px = cam.x * .75, up = 11.8; FAR('v1', -3.55 + px, 7.42 + up, .62, .30); FAR('v0', 2.5 + px + .5 * Math.sin(T * .021), 7.36 + up + (calm ? 0 : .02 * Math.sin(T * .7)), .46, .42); if (calm || Ame.r > .3) return;
  for (let i = 0; i < 3; i++) { const u = ((T * (.030 + .006 * i) + i * .37) % 1.5) / 1.5 * 2 - 1, d = i === 1 ? -1 : 1, fl = Math.sin(T * .9 + i * 2) > .1; if (Math.abs(u) > .98) continue; FAR('b' + (fl ? [0, 1, 2, 1][Math.floor(T * 7 + i) % 4] : 1), u * d * 7.5 + cam.x * .5, 5.0 + up + i * .85 + .35 * Math.sin(T * .5 + i * 3), .50 - .08 * i, .85, d, -.06 * d * Math.cos(T * .5 + i * 3)); }
}
function draw() {
  lit = chairs.reduce((s, c) => s + clamp(c.R / R0, 0, 1), 0) / 6; const inT = Math.hypot(cam.x, cam.y) < 9 + W / cam.s; { const n = CHAIN.filter(g => done[g]).length; seaV += ((done.entaku ? .4 : lit * .3) + (n ? .3 + .03 * n : Garden.part() * .3) - seaV) * .02; }
  Sora.light(); Hi.begin(); gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); Garden.mask(gl);
  World.draw(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); L = []; horizon(); flush(); gl.depthMask(false);
  use(P.fx); const F = P.fx, V = World.view(1.2);
  const shade = (x, z, r, len, al) => { const c = [x - .25 * len, z - .28 * len], h = Nav.h(x, z), X_ = dot(c[0], h, c[1], RT), Y = dot(c[0], h, c[1], UP); if (X_ < V[0] || X_ > V[2] || Y < V[1] || Y > V[3]) return; fx(F, 0, X_, Y, r + len * .5 + .12, (r + len * .5) * .62 + .10, h, [r, len, al, Math.abs(h) > .02 || Math.abs(x) > 3.3 ? .13 : .05], [x, z]); };
  if (!Seki.sit) shade(me.x, me.z, .21, .78, 1); if (told.seki && !Owari.hama) shade(Seki.POS.x, Seki.POS.z, .30, .5, .9); Owari.shadows(shade); People.shadows(shade); if (inT) { chairs.forEach((c, i) => { const n = c.has.filter(h => h === 1).length; if (n) shade(SEAT[i].x, SEAT[i].z, .36, .55 * n / 4, .35 + .16 * n); }); for (const p of pieces) if (p.st === 0) shade(p.x, p.z, p.k ? .24 : .17, .12, .8); } Bag.shadows(shade); Garden.shadows(shade); Care.shadows(shade); Niwa.shadows(shade); Hyo.shadows(shade);
  // 椅子・かけら・花・人形
  L = []; doll(); Seki.sprites(spr); Owari.sprites(spr); People.sprites(spr); Niwa.sprites(spr); Bag.sprites(spr); Garden.sprites(spr); Care.sprites(spr); Hyo.sprites(spr); Pan.sprites(spr); Mise.sprites(spr);
  if (inT) {
    chairs.forEach((c, i) => { const s = SEAT[i], w = c.shake < .4 && !calm ? Math.sin(c.shake * 46) * .035 * (1 - c.shake / .4) : 0, near = Math.hypot(s.x - me.x, s.z - me.z) < 1.5; const B = Owari.bara(i); if (B) { B(spr); return; } for (let k = 0; k < 4; k++) if (c.has[k] === 1) { const t = c.pop[k] / .26, g = t < 1 ? 1 + .16 * Math.sin(t * Math.PI) : 1; spr(`c${i}_${k}`, s.x, 0, s.z, { x: g, y: g * (1 - Math.abs(w) * 1.4), r: w * .6, k: 1 }); } else spr(`c${i}_${k}`, s.x, 0, s.z, { al: near ? .30 : .17, ghost: 1 }); }); // k＝1：かけらとはめた所は、まわりがまっしろでも茶色（12/31 管理人）
    for (const p of pieces) if (p.st === 0) spr(`l${p.k}_${p.v}`, p.x, 0, p.z, { k: 1 });
    carry.forEach((p, i) => { if (p.st === 1) { const [x, y, z] = hands(i), b = me.mv > 0 ? .02 * Math.cos(me.ph * TAU * 2) : 0; spr(`l${p.k}_${p.v}`, x, y + b, z, { x: .74, y: .74, bias: carryBias() - i * .02, k: 1 }); } });
    for (const f of flights) { const t = clamp(f.t / f.d, 0, 1), a = f.from, b = f.to || hands(f.hand), e = ease(t), g = lerp(f.to ? .74 : 1, f.to ? 1 : .74, e); spr(`l${f.p.k}_${f.p.v}`, lerp(a[0], b[0], e), lerp(a[1], b[1], e) + Math.sin(t * Math.PI) * .55, lerp(a[2], b[2], e), { x: g, y: g, r: Math.sin(t * Math.PI) * .5, bias: -.35, k: 1 }); }
    for (const f of flowers) if (f.t > 0) { const g = f.t < .5 ? back(f.t / .5) : 1, w = calm ? 0 : Math.sin(T * 1.7 + f.x * 5) * .03; spr(`f${f.v}`, f.x, 0, f.z, { x: g, y: g, r: w }); }
  }
  L = L.filter(o => o.b[0] > V[0] - 1 && o.b[0] < V[2] + 1 && o.b[1] > V[1] - 2.5 && o.b[1] < V[3] + 1); flush(); gl.depthMask(false);
  if (mode === 'play' && cam.view < 2 && !(Math.hypot(me.x, me.z) < 3.4)) { L = []; doll(1); gl.depthFunc(gl.GREATER); flush(); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); } // 木や壁のかげに入った時は、うすく見える
  Hi.light(); Sora.dark(); Ame.sky(); use(F); gl.uniform3f(F.u('uAmb'), ...Sora.dim()); World.glows(F); Sora.hotaru(F, fx);
  fx.free = 1; if (inT) {
    if (!(Owari.hikari <= 0)) { const h = Sora.time; fx(F, 6, 0, 2.55, 1.7, 2.2, 0, [lit * Owari.hikari, clamp((h - 4.6) / .8, 0, 1) * clamp((10 - h) / 1.6, 0, 1)], [0, .62]); } // 2つめ＝朝：まわりが明るくて、まぶしいので、玉をへらして、うすく（12/31 管理人「朝、光がちょっと多いかも」）
    if (!calm) for (let i = 0; i < 24; i++) { const a = Math.sin(i * 12.9) * .5 + .5, b = Math.abs(Math.sin(i * 78.2)), h = (b + T * (.030 + .045 * a)) % 1, x = (a - .5) * 1.9 * (.4 + h) + .08 * Math.sin(T * 1.5 + i), y = .75 + h * 3.4, r = (.016 + .022 * b) * (1 - h * .6); fx(F, 7, x, y, r, r, -.5 * y - .3, [clamp(h * 8, 0, 1) * (1 - h) * clamp(Owari.hikari, 0, 1)]); }
    for (const p of pieces) if (p.st === 0) fx(F, 5, dot(p.x + .08, .22, p.z, RT), dot(p.x + .08, .22, p.z, UP), .13, .13, dot(p.x, .3, p.z, FW) - .2, [p.t0]);
  }
  Owari.effects(F, fx); fx.free = 0; People.effects(F, fx); Garden.effects(F, fx); Niwa.effects(F, fx); Kiroku.effects(F, fx); Hyo.effects(F, fx); Pan.effects(F, fx); if (cam.view < 2) Care.effects(F); Minna.effects(F, fx); Seki.effects(F, fx); Ame.effects(F, fx); Yoru.effects(F, fx);
  for (const f of puffs) if (f.t > 0) fx(F, 2, dot(f.x, f.y, f.z, RT), dot(f.x, f.y, f.z, UP) + f.t * .3, f.r, f.r, dot(f.x, f.y, f.z, FW) - .5, [f.t / .75, f.s]);
  for (const f of marks) fx(F, f.kind, dot(f.x, f.y, f.z, RT), dot(f.x, f.y, f.z, UP), f.r, f.kind === 4 ? f.r * .444 : f.r, dot(f.x, f.y, f.z, FW) - .7, [f.t / f.d]);
  if (inT) {
    for (let i = 0; i < 6; i++) if (!chairs[i].ok && full(chairs[i]) && me.ham !== i && !easy()) { const s = SEAT[i]; fx(F, 4, dot(s.x, .46, s.z, RT), dot(s.x, .46, s.z, UP), .55, .30, 0, [T * .6 % 1]); }
    if (me.ham >= 0 && me.auto !== me.ham && me.sw > .7) { const s = SEAT[me.ham]; fx(F, 4, dot(s.x, .46, s.z, RT), dot(s.x, .46, s.z, UP), .55, .30, 0, [T * .9 % 1]); }
  }
  Ame.rain();
}

// ── 画面の大きさ・動かす ──
// W・H＝中で描く絵の大きさ、CW・CH＝画面の大きさ。高・最高は、細かさ（q）が変わっても画面の大きさは変えない。画面の大きさを変えると、いったんまっ黒になるため、変えるのは、つぎのこまを描く直前だけ（12/31 管理人「一瞬黒くなる」）
let CW = 0, CH = 0, want_ = 0; function resize(k) { dpr = k > 0 ? k : Gura.dpr * q; W = Math.round(innerWidth * dpr); H = Math.round(vh() * dpr); const full = Gura.lv > 1 && !Hi.dead; CW = full ? Math.round(innerWidth * Gura.dpr) : W; CH = full ? Math.round(vh() * Gura.dpr) : H; if (cv.width !== CW) cv.width = CW; if (cv.height !== CH) cv.height = CH; cam.s = 0; }
const refit = () => { const s = cam.s, o = dpr, w = want_; want_ = 0; resize(); if (w < 2) cam.s = s * dpr / o; }; // 1＝見える広さはそのまま、2＝画面の大きさが変わった
addEventListener('resize', () => { want_ = 2; }); let last = 0;
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!document.hidden) Gura.lost(); save(); setTimeout(glBack, 2500); }); const glBack = () => { if (!document.hidden && gl.isContextLost()) location.reload(); }; /* 端末がもどしてくれない時も、開き直す */ cv.addEventListener('webglcontextrestored', () => location.reload()); addEventListener('visibilitychange', () => { if (document.hidden && me && mode === 'play') save(); setTimeout(glBack, 1200); });
// 1秒に60こまを保つ見張り役。遅れが続いたら、絵の細かさ（q）を下げる。長く安定したら、少しもどす。それでも重い時だけ、グラフィックを1段下げる
const Tempo = (() => {
  let n = 0, sum = 0, late = 0, bad = 0, good = 0, skip = 0, quick = true, was = null, top = 1, wait = 20, stuck = 0, held = 0, up = 0, worst = 0, heavy = 0, n30 = 0;
  const KEY = 'shitsuji-ko', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, keep = () => { try { const o = read(); o[Gura.lv] = +q.toFixed(3); localStorage.setItem(KEY, JSON.stringify(o)); } catch { } }, low = () => Math.min(1, 1.5 / Gura.dpr), clear = s => { n = sum = late = n30 = 0; skip = s; };
  const to = v => { q = v; want_ ||= 1; clear(14); };
  function reset() { const v = +read()[Gura.lv]; q = v ? clamp(v, low(), 1) : 1; clear(20); bad = good = heavy = stuck = up = worst = 0; quick = true; was = null; top = 1; wait = 20; } // 前にちょうどよかった細かさから始める
  function tick(raw) {
    if (mode !== 'play' || document.hidden || Hon.going || Hon.zoom) return clear(20); if (raw > .3) { if (Gura.lv > 1 && ++heavy > 5) Gura.down(); return clear(8); } if (skip > 0) return void skip--;
    n++; sum += raw; if (raw > .0205) late++; if (raw > .0305 && raw < .0365) n30++; if (n < (quick ? 24 : 50)) return; const a = sum / n, slow = a > .0186 || late > n * .16, cap = (worst = Math.max(worst, a)) < .036 && n30 > n * .92; clear(0);
    if (stuck) { if (slow && Math.abs(a / stuck - 1) < .12 && (held += a * 50) < 600) return; stuck = 0; } // 下げてもむだと分かっている間は、さわらない
    if (was) { if (slow && a > was.a * .90) { if (q > low() + .01) return to(Math.max(low(), q * .76)); const w = was; was = null; to(w.q); stuck = a; held = 0; keep(); if (!cap && a > .0225) Gura.down(); return; } was = null; } // いちばん下げても変わらない：画面が30こまの設定（省電力など）か、絵のせいではないので、もどす
    if (up && slow && quick) { top = q = up; up = 0; to(q); quick = false; wait = Math.min(320, wait * 2); good = 0; return; } /* もどしすぎた：ひとつ前の細かさへ */ if (!slow) { bad = up = 0; quick = false; good += a * 50; if (q < 1 && good > wait) { good = 0; const v = Math.min(top, q * 1.10); if (v > q * 1.02) { up = q; to(v); quick = true; } else if (wait > 300) top = 1; else wait *= 2; } else if (good > 6) keep(); return; }
    good = 0; if (!quick && ++bad < 2) return; bad = 0; const lo = low(); if (q <= lo + .01) { if (++heavy > 2 && a > .0225 && Gura.lv > 1) { heavy = 0; Gura.down(); } return; }
    top = Math.min(top, q * .98); was = { q, a }; quick = true; to(Math.max(lo, q * clamp(Math.sqrt(.0146 / a), .74, .93))); keep();
  }
  return { tick, reset, get q() { return q; } };
})();
const tune = raw => Tempo.tick(raw);
// 「低」だけ、じっとしている時は1秒に30こまで休ませる（電池のため）。ほかは、いつも60こま。120こまの画面でも、60こままで
let still_ = 0, was_ = [0, 0, 0], rest_ = false; const wakeUp = () => { still_ = 0; }; for (const n of ['pointerdown', 'pointermove', 'keydown', 'resize']) addEventListener(n, wakeUp, { passive: true });
const quiet_ = dt => { const m = Math.abs(cam.x - was_[0]) * cam.s + Math.abs(cam.y - was_[1]) * cam.s + Math.abs(cam.s / (was_[2] || 1) - 1) * W * .3; was_ = [cam.x, cam.y, cam.s]; if (m > 1.2 || me.mv > 0 || me.path.length || me.ham >= 0 || cam.kick > .002 || flights.length || People.actors.length || People.scene || Mise.busy || Sora.turning || Hon.going || Hon.zoom) still_ = 0; else still_ += dt; return still_ > .8; };
const shoot = () => { const s = cam.s, o = dpr, k = Gura.lv < 2 ? Math.min(3, 980 / Hagaki.rect.w) : 0; if (k > dpr * 1.1) { resize(k); cam.s = s * dpr / o; draw(); Hi.end(); } Hagaki.grab(CW / innerWidth); if (dpr !== o) { resize(o); cam.s = s; draw(); Hi.end(); } }; // 絵はがき：低・中の時は、その1枚だけ、こまかく描く
function frame(t) { if (last && !want_ && (t - last < 10.5 || rest_ && t - last < 30)) return requestAnimationFrame(frame); if (want_) refit(); const raw = (t - last) / 1000; last = t; Kazoe.step(raw); feed(raw); { const n60 = Math.round(raw * 60), d = clamp(n60 && Math.abs(raw * 60 - n60) < .16 ? n60 / 60 : raw, .001, .05); /* 時計の細かいずれを、ならす */ Sora.step(d); step(d); Garden.soak(d); Niwa.soak(d); } draw(); Hi.end(); if (Hagaki.shot) shoot(); Garden.tags(); Bag.hud(); Niwa.hud(); Hagaki.ui(); People.mark(); World.names(); const r = rest_; rest_ = !Gura.lv && quiet_(raw); if (!r && !rest_) tune(raw); requestAnimationFrame(frame); }

// ── 絵の読みこみ：人形と小物・島ぜんぶの小さい絵は、ずっと持つ。近くのこまかい絵は world.js が出し入れする ──
const KB = { b0: 818, b0_d: 133, b1: 621, b1_d: 100, b2: 711, b2_d: 115, gd: 98, gd_d: 21, it: 200, it_c: 27, it_d: 39, te: 136, te_c: 17, te_d: 28, lr: 54, mo: 257, mo_c: 31, mo_d: 48, l_soto: 420, l_soto_c: 67, l_soto_d: 282 }, BASE = ['b0', 'b0_d', 'it', 'it_c', 'it_d', 'lr'], SOON = ['gd', 'gd_d', 'te', 'te_c', 'te_d', 'mo', 'mo_c', 'mo_d'], INK = new Set(['l_kari', ...World.LO, ...World.LAY.flatMap(l => [l.n, 'm_' + l.n, 'x_' + l.n])]), wait_ = {}, got = {};
const LITE = /^(it|mo|ni|b[012]|n([1-5]|[789]|10))$/, FINE = new Set(['it', 'te', 'mo', 'ki', 'hy', 'do', 'ni', 'gd', 'sk', 'b0', 'b1', 'b2'].flatMap(n => [n, n + '_c'])), fileOf = n => Gura.none.has(n) || !(FINE.has(n) || /^[nrj]\d+$/.test(n)) ? n : Gura.lv > 2 ? 'x_' + n : Gura.lv || !LITE.test(n) ? n : 'y_' + n; // 同じ並びのまま、最高はこまかい絵、低は小さい絵
// 遊んでいる間に届いた絵は、1こまに1きれずつ渡す（大きい絵を一度に渡すと、歩いている時に一瞬止まる。12/31 管理人「60FPSは欲しい」）
const line_ = []; const feed = raw => { const t0 = performance.now(), n = raw > .0205 ? 1 : rest_ || me.mv <= 0 ? 4 : 3; for (let i = 0; i < n && line_.length && performance.now() - t0 < 3; i++) line_.shift()(); }, turn1 = f => new Promise((ok, ng) => line_.push(() => { try { ok(f()); } catch (e) { ng(e); } })); // 余裕がある時は、3〜4きれまで
async function bit(im, mip, near, one) {
  const w = im.width, h = im.height, S = Math.max(64, Math.round(42e4 / w)), t = gl.createTexture(), pre = mip && !one, o = { premultiplyAlpha: pre ? 'premultiply' : 'none', colorSpaceConversion: 'none' }, F = one ? [gl.R8, gl.RED] : [gl.RGBA8, gl.RGBA], tie = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); };
  try { await turn1(() => { tie(); gl.texStorage2D(gl.TEXTURE_2D, mip ? 3 : 1, F[0], w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
    for (let y = 0; y < h; y += S) { const c = await createImageBitmap(im, 0, y, w, Math.min(S, h - y), o); await turn1(() => { tie(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pre); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, F[1], gl.UNSIGNED_BYTE, c); c.close(); }); }
    if (mip) await turn1(() => { tie(); gl.generateMipmap(gl.TEXTURE_2D); }); return t;
  } catch (e) { gl.deleteTexture(t); throw e; }
}
const load1 = (n, again) => X[n] && !again ? Promise.resolve() : wait_[n] ||= (async () => {
  const mip = !/_[dc]$/.test(n), one = mip ? INK.has(n) : /_d$/.test(n) && !World.owns(n) /* 人や小物の奥行きは1色でたりる */, f = fileOf(n); let im; try { const r = await fetch(`${PIC}img/${f}.webp`); if (!r.ok) throw 0; im = await createImageBitmap(await r.blob(), { premultiplyAlpha: mip && !one ? 'premultiply' : 'none', colorSpaceConversion: 'none' }); } catch { im = await new Promise((ok, ng) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ng(new Error(n)); i.src = `${PIC}img/${f}.webp`; }); } const near = /_d$/.test(n), sz = [im.width || im.naturalWidth, im.height || im.naturalHeight]; let t = 0; if (mode === 'play' && !document.hidden && im.close && sz[0] * sz[1] > 6e5) try { t = await bit(im, mip, near, one); } catch { } t ||= texture(im, mip, near, one); const old = X[n]; SIZE[n] = sz; X[n] = t; X[n].f = f; if (old) gl.deleteTexture(old); got[n] = 1; im.close?.();
})().finally(() => { delete wait_[n]; });
let tt = 0, bad_ = {}; const SH = /^(b[12]|[nrj]\d+)(_d)?$/;
function tend(dt) { // 人形の持ち方・夜渡りの絵：いるものだけを持つ
  if ((tt -= dt) > 0) return; tt = .4; People.ui(); const w = new Set([...SOON, ...People.files(), ...Niwa.files(), ...Ningyo.files(), ...Hyo.files(), ...Pan.files(), ...Mise.files(), ...Seki.files(), ...Yoru.files(), ...Minna.files(), ...Owari.files()]); if (Math.hypot(me.x, me.z) < 7 && !(done.entaku && chairs.every(c => c.ok) && !People.scene && !People.team.length)) { w.add('b1'); w.add('b1_d'); } if (People.jug() || People.chat?.k === 0 && !done.teien) { w.add('b2'); w.add('b2_d'); }
  if (Object.keys(wait_).length < 3) for (const n in X) if (X[n].f && !wait_[n] && X[n].f !== fileOf(n) && !(bad_[n] > performance.now()) && !World.owns(n)) { load1(n, 1).catch(() => { if (fileOf(n) !== n) Gura.none.add(n); bad_[n] = performance.now() + 4000; }); break; }
  for (const n of w) if (!X[n] && !wait_[n] && !(bad_[n] > performance.now())) load1(n).catch(() => { bad_[n] = performance.now() + 4000; }); for (const n in X) if (SH.test(n) && !w.has(n) && !People.busy) { gl.deleteTexture(X[n]); delete X[n]; }
}
async function fetchAll() {
  const w = document.createElement('canvas'); w.width = w.height = 1; const c = w.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 1, 1); X.white = texture(w, false, false); const F = [...BASE, ...World.LO, ...(Math.hypot(me.x, me.z) < 7 && !chairs.every(c => c.ok) ? ['b1', 'b1_d'] : [])], sz = n => KB[n] || (/^l_/.test(n) ? /_c$/.test(n) ? 11 : /_d$/.test(n) ? 32 : 74 : 200), sum = F.reduce((a, n) => a + sz(n), 0); const bar = setInterval(() => { $('bar').firstElementChild.style.width = Math.min(100, F.reduce((a, n) => a + (got[n] ? sz(n) : 0), 0) / sum * 100) + '%'; }, 80); try { await Promise.all(F.map(n => load1(n).catch(() => load1(n)))); } finally { clearInterval(bar); }
}
function everything() { // 試作用：ぜんぶ片づいて、みんながいる島を歩く（続きの記録とは別にしておく）
  KEY = 'shitsuji-shisaku-1-all'; let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch { } if (o && load(o)) return; newRound(true); done.entaku = 1; for (const g of CHAIN) done[g] = 1; pieces = []; chairs.forEach(c => { c.has = [1, 1, 1, 1]; c.ok = 1; c.R = c.goal = 9; }); told = { pick: 1, full: 1, half: 1, seed: 1, plant: 1, vase: 1 }; const c = ORDER.slice(), t = {}; c.forEach(k => t[k] = 1); t[0] = 1; tally = { chair: 60, cut: 12, times: 20 }; for (const id of ['maru', 'maru', 'shidare', 'toga', 'shige', 'ho', 'kai', 'toro']) Niwa.add(id); Care.load(); Garden.load({}); Bag.load({ s: [1, 1, 1, 1, 1], f: [2, 2, 2, 2, 2] }); Mote.load(); Kiki.load(); Ame.load(); People.load({ f: 1, c, t, w: [3, 0, 0] }); Minna.load(); Yoru.load(); told.meet = 1; me.x = 1.55; me.z = 2.55; plays = 1;
}
async function boot(kept) {
  try {
    if (!gl) throw new Error('webgl2'); newRound(true); let o = kept && kept.v ? kept : null; if (!o) try { o = JSON.parse(localStorage.getItem(KEY)); } catch { } let fresh = 0; try { fresh = sessionStorage.getItem('shitsuji-fresh'); sessionStorage.removeItem('shitsuji-fresh'); } catch { } if (fresh) o = null; Utsushi.kyou(o); let read_ = load(o); if (!read_ && !fresh && (o = Utsushi.spare())) read_ = load(o); /* 続きがこわれていたら、1日1回の控えから */ const cont = read_ && (chairs.some(c => c.ok || c.has.some(h => h)) || carry.length || done.entaku); World.restore(); { if (!freeAt(me.x, me.z)) { const n = Nav.near(me.x, me.z); me.x = gx(n % GN); me.z = gz(n / GN | 0); } me.y = Nav.h(me.x, me.z); room = areaAt(me.x, me.z) || 'entaku'; icons(); coverB = World.bounds(Object.keys(AREA).filter(World.opened)); }
    P = { sea: prog(VS_FULL, FS_SEA), lay: prog(VS_LAY, FS_LAY), spr: prog(VS_SPR, FS_SPR), fx: prog(VS_FX, FS_FX), lum: prog(VS_LUM, FS_LUM), yoru: prog(VS_FULL, FS_YORU), hoshi: prog(VS_FULL, FS_HOSHI) }; gl.bindVertexArray(gl.createVertexArray()); Tempo.reset(); resize(); Hi.warm(); await fetchAll(); try { sessionStorage.removeItem('shitsuji-retry'); } catch { } $('bar').hidden = true; $('go').hidden = false; $('allIn').hidden = $('fresh').hidden = $('hikaeB').hidden = !cont; $('btns').classList.toggle('hajime', !cont); $('hint').textContent = cont ? '本をさわると、つづきから' : '本をさわると、はじまる'; $('hint').hidden = false; Hon.ready(cont);
    seaV = (done.entaku ? .4 : 0) + (done.teien ? .3 + .03 * CHAIN.filter(g => done[g]).length : 0); requestAnimationFrame(t => { last = t; frame(t); });
    const play = () => { Hon.end(); mode = 'play'; Gura.flag(); setTimeout(Gura.tell, 5200); cam.soft = 2.2; $('cover').classList.add('off'); $('cover').inert = true; document.body.classList.add('play'); Garden.enter(room); Garden.skip(); People.ui(); if (!told.meet && !done.entaku) return wake(); if (room !== 'entaku') { if (AREA[room].hello && !told['in_' + room] && (!done[AREA[room].g] || AREA[room].late)) once('in_' + room, AREA[room].hello, 5); else say(AREA[room].name, 2.4); } else if (chairs.every(c => c.ok)) { if (People.asked('teien') && !told.in_shoko) say('西の扉が、ひらいている', 4.5); } else if (People.came.some(k => k)) say('夜渡りが、また椅子を壊していった。', 3.6); else say('床のかけらを、拾おう', 3.4); };
    // いちばん最初：控え室で目をさます → 歩き方 → 大祝福のある円卓へ（12/31 管理人）
    const wake = () => { const still = () => mode === 'play' && !told.meet && !People.chat && me.ph === 0, later = (ms, s, sec) => setTimeout(() => { if (still()) say(s, sec); }, ms); if (room !== 'hikae' || me.ph) return say(AREA[room].name, 2.4); told.in_hikae = 1; Bag.hush(9); say('あれ……？　ここは、どこだ……？', 3.6); setTimeout(() => { if (mode === 'play' && !told.meet && !People.chat && room === 'hikae') say('私は……？', 2.8); }, 4000); later(7400, '指を置いて、ずらした向きに歩く', 6); later(20000, '指を置いて、ずらした向きに歩く', 6); };
    let sure = 0; $('fresh').onclick = () => { if (!sure) { sure = 1; $('fresh').textContent = 'もう一度さわると、最初から'; $('allIn').hidden = $('hikaeB').hidden = true; setTimeout(() => { sure = 0; $('fresh').textContent = '最初から'; $('allIn').hidden = $('hikaeB').hidden = false; }, 4000); return; } Utsushi.stash(); try { sessionStorage.setItem('shitsuji-fresh', '1'); localStorage.removeItem(KEY); } catch { } location.reload(); };
    const begin = () => { if (mode !== 'cover' || Hon.going) return; $('btns').inert = true; const first = !cont && !/-all$/.test(KEY); Hon.open(first ? 'だれもいない部屋で、人形がひとり。' : `${AREA[room].name}の、つづき。`, first, play); };
    $('allIn').onclick = () => { if (Hon.going) return; Sound.start(); everything(); World.restore(); me.y = Nav.h(me.x, me.z); room = areaAt(me.x, me.z) || 'entaku'; icons(); coverB = World.bounds(Object.keys(AREA).filter(World.opened)); begin(); }; $('hon').onclick = () => { Sound.start(); begin(); }; $('hon').onkeydown = e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); $('hon').click(); }; // 始めるのは、本をさわった時だけ（音は、いまの設定のまま）
    let was = null; for (const n of ['pointerdown', 'keydown']) $('go').addEventListener(n, () => was = !!Sound.out); // さわった瞬間の状態で決める（さわったことで鳴りはじめるので）
    $('go').onclick = () => { if (Hon.going) return; const o = was ?? !!Sound.out; was = null; Sound.start(); if (o) Sound.choose(''); else Sound.loudly(); songUi(false); }; // 音だけ。マナーモードでも、音を消していた時でも鳴らす（12/31 管理人）
    if (kept && kept.on) play(); // 遊んでいる間にページが新しくなった時は、そのまま続ける
  } catch (e) { console.error(e); if (!gl || gl.isContextLost()) try { if (!sessionStorage.getItem('shitsuji-retry')) { sessionStorage.setItem('shitsuji-retry', '1'); setTimeout(() => location.reload(), 700); return; } } catch { } // 絵の用意がまだの時は、一度だけ開き直す
    $('bar').hidden = true; $('sub').textContent = navigator.onLine === false ? '電波の届く所で、\nもう一度ひらいてください' : gl && !gl.isContextLost() ? '絵を、読みこめませんでした。\nすこしたってから、もう一度ひらいてください' : 'この端末では、絵を出せませんでした'; }
}
{ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Klee+One:wght@600&display=swap'; document.head.append(l); } // 文字の形は後から届いてよい（待たない）
const hot = window.claude?.hot; if (hot?.snapshot) hot.snapshot(() => me && !/-all$/.test(KEY) ? { ...pack(), on: mode === 'play' } : {}); hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
