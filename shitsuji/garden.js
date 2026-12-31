// 庭園：水をやって歩くと色がもどる → 海鳥が種を運んでくる → 土に植えると、時間で育つ（アプリを閉じていても）→ 摘んで、好きな所にかざる（bag.js）
'use strict';
const FLOWER = ['白い花', '青い花', '赤い花', '黄色い花', '桃色の花'], TINT = ['#fffdf6', '#7288d6', '#d9483a', '#eeb02c', '#f2a0b2'];
// キラキラ：落ちている種・懐中時計。まわりで順に光る
const glitter = (F, fx, x, y, z, ph) => { const X_ = dot(x, y, z, RT), Y = dot(x, y, z, UP), D = dot(x, y, z, FW) - .35; fx(F, 15, X_, Y, .50, .46, D + .55, [calm ? .8 : .85 + .15 * Math.sin(T * 2.6 + ph * 9)]); for (let i = 0; i < 6; i++) { const a = i * 2.4 + ph * 5, r = .17 + .06 * (i % 3), s = .105 + .035 * (i % 3); fx(F, 14, X_ + Math.cos(a) * r, Y + .04 + Math.sin(a) * r * .95, s, s, D - .05, [(ph + i * .37) % 1]); } };
const Garden = (() => {
  const N = 64, SZ = 6.9, at = i => (i + .5) / N * SZ - SZ / 2 + OG[0], az = j => (j + .5) / N * SZ - SZ / 2 + OG[1], id = x => clamp(Math.floor(((x - OG[0]) / SZ + .5) * N), 0, N - 1), iz = z => clamp(Math.floor(((z - OG[1]) / SZ + .5) * N), 0, N - 1), HOUR = 3600e3;
  const GROW = [0, 2.5, 7, 12]; // 芽・若葉・つぼみ・花になるまでの時間
  const PIC = (k, s) => s < 1 ? 'g0' : s < 2 ? 'g1' : k === 4 ? 'g' + (13 + s) : `g${2 + 2 * k + (s - 2)}`;
  const reach = new Uint8Array(N * N), wet = new Uint8Array(N * N), val = new Float32Array(N * N), wait = new Float32Array(N * N), px = new Uint8Array(N * N); let total = 0, count = 0, dirty = true;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = at(i), z = az(j); if (Math.abs(x - OG[0]) > 3.2 || Math.abs(z - OG[1]) > 3.2) continue; let ok = Nav.free(x, z); for (let k = 0; k < 12 && !ok; k++) ok = Nav.free(x + Math.cos(k / 12 * TAU) * .27, z + Math.sin(k / 12 * TAU) * .27); if (ok) { reach[j * N + i] = 1; total++; } }
  let plots = Array(6).fill(null), ground = [], next = 0, got = 0, bag = [], fl = [], drops = [], rings = [], bird = null, plant = null, fall = null, pour = 0, trail = 0, spill = 0, petal = -1, all = false;
  const stage = p => { const h = (Date.now() - p.t) / HOUR, g = GROW; let s = 0; while (s < 3 && h >= g[s + 1]) s++; return s; }, part = () => count / total;
  const newKind = () => { if (!bag.length) bag = [0, 1, 2, 3, 4].sort(() => rnd() - .5); return bag.pop(); };
  const fresh = () => { count = 0; for (let k = 0; k < N * N; k++) if (wet[k] && reach[k]) count++; };
  function splash(f, r) { // 前へ f・半径 r の丸に水がかかる
    const x = me.x + Math.cos(me.h) * f, z = me.z + Math.sin(me.h) * f; let n = 0; for (let j = iz(z - r); j <= iz(z + r); j++) for (let i = id(x - r); i <= id(x + r); i++) { const k = j * N + i, l = Math.hypot(at(i) - x, az(j) - z); if (l < r && !wet[k]) { wet[k] = 1; wait[k] = l * .35; if (reach[k]) { count++; n++; } } } return n;
  }
  function dry() { // まだ水のかかっていない所がかたまっている所（8×8 のます目でかぞえる）
    let b = null; for (let v = 0; v < N; v += 8) for (let u = 0; u < N; u += 8) { let n = 0, x = 0, z = 0; for (let j = v; j < v + 8; j++) for (let i = u; i < u + 8; i++) { const k = j * N + i; if (reach[k] && !wet[k]) { n++; x += at(i); z += az(j); } } if (n < 3) continue; x /= n; z /= n; const s = n / (1.2 + Math.hypot(x - me.x, z - me.z)); if (!b || s > b.s) b = { s, x, z }; } return b;
  }
  function bloomAll() { // 色がぜんぶ戻った
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (!wet[k]) { wet[k] = 1; wait[k] = .2 + Math.hypot(at(i) - me.x, az(j) - me.z) * .22; } } count = total; next = Date.now() + 11e3; clear('teien'); icons(); me.det = null; buzz([12, 40, 20]);
    for (let i = 0; i < 60 && fl.length < 26; i++) sprout(OG[0] + rnd() * 5.6 - 2.7, OG[1] + rnd() * 5.4 - 2.6, -.8 - rnd() * 2.2);
  }
  const hides = (x, z) => PLOT.some(p => Math.hypot(p[0] - x, p[1] - z) < .62 || (Math.abs(dot(x - p[0], 0, z - p[1], RT)) < .50 && (d => d < .1 && d > -.62)(dot(x - p[0], 0, z - p[1], UP)))); // 土の手前には生やさない（植えた花がかくれる）
  function sprout(x, z, t) { const X_ = x - OG[0], Z = z - OG[1]; if (Math.abs(X_) < 3.05 && Math.abs(Z) < 3.05 && Nav.free(x, z) && !hides(x, z) && !fl.some(f => Math.hypot(f.x - x, f.z - z) < .52) && !(Math.abs(X_ - .55) < .45 && Z > -1.2) && Math.abs(Z + 1.05) > .40) { fl.push({ v: rnd() * 10 | 0, x, z, t }); return true; } }
  function spot(r0, r1) { // 種の落ちる、あいた所
    let x = 0, z = 0; for (let n = 0; n < 200; n++) { const a = rnd() * TAU, r = r0 + rnd() * r1; x = me.x + Math.cos(a) * r; z = me.z + Math.sin(a) * r; if (Math.abs(x - OG[0]) < 2.5 && Math.abs(z - OG[1]) < 2.4 && Nav.free(x, z) && !PLOT.some(p => Math.hypot(p[0] - x, p[1] - z) < .60) && !ground.some(d => Math.hypot(d.x - x, d.z - z) < .5)) break; } return [x, z];
  }
  function callBird() { // 海鳥が種を落としていく
    const [x, z] = spot(1.0, .9); bird = { t: 0, x, z, k: newKind(), d: 0 }; Sound.flap(); say('海鳥が何かを運んでくれたようだ', 4.5);
  }
  const birdAt = t => { const u = t / 2.6 - 1, h = 2.35 + 1.5 * u * u; return [bird.x + RT[0] * u * 5.2, h, bird.z + RT[2] * u * 5.2]; };
  function step(dt, moved) {
    // 水やり
    const inn = room === 'teien', on = inn && !done.teien && moved > 0; pour = clamp(pour + (on ? dt * 7 : -dt * 5), 0, 1); if (inn || pour > 0) Sound.pour(pour);
    if (pour > .5 && on) {
      const n = splash(1.38, .60) + splash(.80, .56) + splash(.15, .40); trail += moved; if (n && trail > .62 && fl.length < 18) { const a = me.h + (rnd() - .5) * 1.7, r = .75 + rnd() * .75; if (sprout(me.x + Math.cos(a) * r, me.z + Math.sin(a) * r, -.35 - rnd() * .3)) trail = 0; }
      if ((spill -= dt) < 0) { spill = .045; const f = 1.22, c = Math.cos(me.h), s = Math.sin(me.h), a = rnd() * TAU, v = .35 + rnd() * .55; drops.push({ x: me.x + c * f, y: .05, z: me.z + s * f, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1.1 + rnd() * 1.0, r: .016 + rnd() * .018, t: 0 }); if (rnd() < .22) rings.push({ x: me.x + c * f, z: me.z + s * f, t: 0 }); }
      const p = Math.min(5, Math.floor(part() / .93 * 5)); if (p !== petal) { petal = p; icons_(); if (p === 3) once('half', '庭が、息をふきかえしていく', 3); } if (part() > .93) bloomAll();
    }
    for (const d of drops) { d.t += dt; d.vy -= 6.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; } drops = drops.filter(d => d.y > 0 && d.t < 1); for (const r of rings) r.t += dt; rings = rings.filter(r => r.t < .7);
    for (const f of fl) { if (f.t <= 0 && f.t + dt > 0) Sound.flower(dot(f.x, 0, f.z, RT) / 4); f.t += dt; }
    if (!done.teien) return;
    // 海鳥と種
    if (inn && !bird && !fall && ground.length < 3 && Date.now() >= next && cam.wide <= 0) callBird();
    if (bird) { bird.t += dt; if (!bird.d && bird.t >= 2.6) { bird.d = 1; fall = { x: bird.x, z: bird.z, k: bird.k, t: 0 }; } if (bird.t > 5.6) bird = null; }
    if (fall) { fall.t += dt; if (fall.t > .95) { ground.push({ x: fall.x, z: fall.z, k: fall.k, t0: rnd() }); fall = null; got++; next = Date.now() + (got < 3 ? 25e3 : 4 * HOUR); Sound.pick(); save(); } }
    for (const d of ground) if (Math.hypot(d.x - me.x, d.z - me.z) < .46) { d.got = 1; Bag.seed[d.k]++; told.seed = 1; Sound.pick(); buzz(6); say(`${FLOWER[d.k]}の種を、ひろった`, 3.4); } if (ground.some(d => d.got)) { ground = ground.filter(d => !d.got); save(); }
    if (plant && (plant.t += dt) > .42) { const p = PLOT[plant.i]; plots[plant.i] = { k: plant.k, t: Date.now(), s: 0, pop: -1.5 }; plant = null; Sound.plant(); buzz(12); puffs.push({ x: p[0], y: .1, z: p[1], t: 0, r: .30, s: rnd() }); setTimeout(() => once('plant', '種を植えた。時がたつと、ひとりでに育つ', 5), 700); skip(); save(); }
    plots.forEach((p, i) => { if (!p) return; const o = p.pop; p.pop += dt; if (o <= 0 && p.pop > 0 && inn) Sound.flower(dot(PLOT[i][0], 0, PLOT[i][1], RT) / 4); const s = stage(p); if (s > p.s && p.pop > 0) { p.s = s; p.pop = 0; if (inn) { Sound.sprout(); if (s === 3) say(`${FLOWER[p.k]}が、咲いた`, 3.4); } save(); } });
  }
  // 植える・摘む：そばまで歩いてから
  const ripe = i => !!plots[i] && plots[i].pop > 0 && plots[i].s > 2, idle = i => !plots[i] && !(plant && plant.i === i);
  function sow(i, k) { if (!idle(i) || plant || !Bag.seed[k]) return; Bag.go(...PLOT[i], () => { if (!idle(i) || plant || !Bag.seed[k]) return; Bag.seed[k]--; plant = { i, k, t: 0, from: hands(0) }; }, .34, .95); }
  function harvest(i) { if (!ripe(i)) return; Bag.go(...PLOT[i], () => { if (!ripe(i)) return; const k = plots[i].k, [x, z] = PLOT[i]; plots[i] = null; Bag.flower[k] += 3; tally.cut = (tally.cut || 0) + 3; for (let n = 0; n < 3; n++) Bag.fly({ n: 'k' + k, from: [x + (n - 1) * .12, .35, z], t: -n * .09, d: .42 }); puffs.push({ x, y: .1, z, t: 0, r: .28, s: rnd() }); Sound.plant(); buzz(10); told.cut = 1; say(`${FLOWER[k]}を、3本つんだ`, 3.4); skip(); save(); }, .34, .95); }
  function tap(sx, sy) { // 土・育っている花・落ちている種をさわる
    if (!done.teien || Math.hypot(me.x - OG[0], me.z - OG[1]) > 8) return false; for (const d of ground) if (Math.hypot(sx - dot(d.x, .1, d.z, RT), sy - dot(d.x, .1, d.z, UP)) < .30) { Bag.go(d.x, d.z, null, 0, .1); return true; }
    let b = -1, m = 9; PLOT.forEach((p, i) => { const dx = Math.abs(sx - dot(p[0], 0, p[1], RT)), dy = sy - dot(p[0], 0, p[1], UP), h = plots[i] ? [.22, .30, .52, .74][plots[i].s] : .20; if (dx < .40 && dy > -.24 && dy < h && dx + Math.abs(dy) * .3 < m) { m = dx + Math.abs(dy) * .3; b = i; } }); if (b < 0) return false;
    if (ripe(b)) harvest(b); else if (plots[b]) say(`${FLOWER[plots[b].k]}。${left(plots[b])}で咲く`, 3); else if (idle(b)) { if (Bag.total(Bag.seed)) Bag.sowAt(b); else say('植える種を、持っていない', 2.6); } return true;
  }
  const skip = () => { $('skip').hidden = !(mode === 'play' && (room === 'teien' && plots.some(p => p) || Niwa.outk(room) && Niwa.growing() || room === 'hall' && done.hama && Kiroku.old() < 6 || room === 'hama' && Hyo.waiting())); };
  document.getElementById('skip').onclick = () => { Sound.start(); Kiroku.skip(6); flow(6); };
  const flow = h => { for (const p of plots) if (p) p.t -= h * HOUR; if (next > Date.now() + 60e3) next -= h * HOUR; Niwa.skip(h); Hyo.skip(h); Pan.skip(h); Bag.skip(h); skip(); save(); }, rain = h => { const n = plots.filter((p, i) => p && !ripe(i)).length; for (const p of plots) if (p) p.t -= h * HOUR; Niwa.skip(h); skip(); return n; }, wait_ = () => plots.some((p, i) => p && !ripe(i)), soon = h => plots.filter((p, i) => p && !ripe(i) && (Date.now() - p.t) / HOUR + h >= GROW[3]).length; // 時間をすすめる（砂時計・試作用のボタン）
  // 庭にいるときの左上：花びら5枚が、色のもどったぶんだけ染まる。種を持っていれば種
  function icons_() {
    const e = $('seats'); if (room !== 'teien') return; if (done.teien) return; const p = Math.max(0, Math.min(5, Math.floor(part() / .93 * 5)));
    e.innerHTML = `<b>庭園</b><svg viewBox="0 0 30 30" class="petals">${[0, 1, 2, 3, 4].map(i => `<ellipse cx="15" cy="7.500" rx="4" ry="5.500" transform="rotate(${i * 72} 15 15)" class="${i < p ? 'on' : ''}"/>`).join('')}<circle cx="15" cy="15" r="3"/></svg>`; e.setAttribute('aria-label', `もどった色 ${Math.round(part() * 100)}パーセント`);
  }
  let tex = null; function mask(gl) { // 水のしみた所の絵（64×64）
    if (!tex) { tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, N, N); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); dirty = true; }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex); if (dirty) { for (let k = 0; k < N * N; k++) px[k] = val[k] * 255; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, px); dirty = false; }
  }
  function soak(dt) { for (let k = 0; k < N * N; k++) if (wet[k] && val[k] < 1) { if (wait[k] > 0) { wait[k] -= dt; continue; } val[k] = Math.min(1, val[k] + dt * 1.05); dirty = true; } }
  function sprites(spr) {
    for (const f of fl) if (f.t > 0) { const g = f.t < .5 ? back(f.t / .5) : 1, w = calm ? 0 : Math.sin(T * 1.7 + f.x * 5) * .03; const v = f.v % 5, u = f.v > 4 ? -1 : 1, q = [.92, .80, .86, .78, .84][v] * g; spr(['g3', 'g3', 'g2', 'g1', 'g3'][v], f.x, .02, f.z, { x: q, y: q, r: w, k: 1, f: u }); }
    plots.forEach((p, i) => { if (!p) return; const [x, z] = PLOT[i]; spr('g14', x, .05, z, { k: 1 }); if (p.pop > 0) { const g = p.pop < .6 ? back(p.pop / .6) : 1, w = calm ? 0 : Math.sin(T * 1.3 + x * 5) * .025; spr(PIC(p.k, p.s), x, .09, z, { x: g, y: g, r: w, k: 1, bias: -.05 }); } });
    for (const d of ground) spr('s' + d.k, d.x, .03 + (calm ? 0 : .04 * Math.abs(Math.sin(T * 2.4 + d.t0 * 6))), d.z, { x: 1.15, y: 1.15, k: 1, bias: -.05 });
    if (fall) { const t = fall.t / .95; spr('s' + fall.k, fall.x + (calm ? 0 : .12 * Math.sin(t * 9)), 2.2 * (1 - t * t), fall.z, { x: 1.15, y: 1.15, k: 1, r: Math.sin(t * 9) * .5, bias: -.3 }); }
    if (plant) { const t = clamp(plant.t / .42, 0, 1), a = plant.from, p = PLOT[plant.i]; spr('s' + plant.k, lerp(a[0], p[0], t), lerp(a[1], .1, t) + Math.sin(t * Math.PI) * .4, lerp(a[2], p[1], t), { k: 1, r: t * 3, x: .8, y: .8, bias: -.35 }); }
    if (bird) { const p = birdAt(bird.t), f = [0, 1, 2, 1][Math.floor(T * 8.5) % 4]; spr('b' + (bird.t > 1.2 && bird.t < 2.3 ? 1 : f), ...p, { x: 1.25, y: 1.25, r: bird.t < 2.6 ? -.10 : .12, k: 1, bias: -.4 }); }
  }
  function effects(F, fx) {
    const c = Math.cos(me.h), s = Math.sin(me.h);
    for (const r of rings) fx(F, 4, dot(r.x, .02, r.z, RT), dot(r.x, .02, r.z, UP), .34, .34 * .444, dot(r.x, .1, r.z, FW) - .1, [r.t / .7]);
    if (pour > .05 && done.teien === 0) { const m = [me.x + c * .925, .98, me.z + s * .925], g = [dot(...m, RT), dot(...m, UP)], f = [dot(c, 0, s, RT), dot(c, 0, s, UP)]; fx(F, 10, g[0] + f[0] * .15, g[1] + f[1] * .15 - .44, .5, .58, dot(m[0] + c * .1, .55, m[2] + s * .1, FW) - .06, [f[0] * .34, f[1] * .34, .87, pour], g); }
    for (const d of drops) fx(F, 11, dot(d.x, d.y, d.z, RT), dot(d.x, d.y, d.z, UP), d.r, d.r, dot(d.x, d.y, d.z, FW) - .1, [1]);
    for (const d of ground) glitter(F, fx, d.x, .17, d.z, d.t0); if (fall) { const t = fall.t / .95; for (let i = 0; i < 4; i++) { const u = Math.max(0, t - i * .07); glitter(F, fx, fall.x + .12 * Math.sin(u * 9), 2.2 * (1 - u * u) + .12, fall.z, i * .23); } }
    plots.forEach((p, i) => { if (p && p.s > 2 && p.pop > 1) for (let j = 0; j < 2; j++) { const x = PLOT[i][0], z = PLOT[i][1]; fx(F, 14, dot(x, .46, z, RT) + (j ? .22 : -.18), dot(x, .46, z, UP) + (j ? .14 : -.02), .10, .10, dot(x, .4, z, FW) - .4, [i * .17 + j * .5]); } });
    if (Bag.total(Bag.seed)) PLOT.forEach((p, i) => { if (idle(i) && Math.hypot(p[0] - me.x, p[1] - me.z) < 3) fx(F, 4, dot(p[0], .05, p[1], RT), dot(p[0], .05, p[1], UP), .55, .25, 0, [(T * .6 + i * .13) % 1]); });
  }
  function shadows(shade) { plots.forEach((p, i) => { if (p && p.pop > 0 && p.s > 0) shade(PLOT[i][0], PLOT[i][1], .2, .2, .8); }); if (bird) { const p = birdAt(bird.t); if (Math.abs(p[0] - OG[0]) < 3 && Math.abs(p[2] - OG[1]) < 3) shade(p[0], p[2], .22, .05, .7); } }
  // 咲くまでの時間の札：土の手前に小さく出す。全体を見ている時は短く
  const left = (p, short) => { const m = (GROW[3] * HOUR - (Date.now() - p.t)) / 60e3; if (m <= 0) return ''; if (m <= 60) return (short ? '' : 'あと') + Math.ceil(m) + '分'; const h = Math.ceil(m / 60), d = Math.floor(h / 24); return (short ? '' : 'あと') + (d ? d + '日' + (h % 24 && !short ? h % 24 + '時間' : '') : h + '時間'); };
  let tag = null; function tags() {
    const box = document.getElementById('tags'); if (!tag) tag = PLOT.map(() => { const e = document.createElement('p'); e.innerHTML = '<em></em><span></span><i><b></b></i>'; e.hidden = true; box.append(e); return { e, s: '', w: -1, k: -1 }; }); const on = room === 'teien' && mode === 'play' && cam.view < 2; box.className = cam.s < W / 6.5 ? 'far' : '';
    tag.forEach((g, i) => { const p = plots[i], s = on && p && p.pop > 0 ? left(p, cam.s < W / 6.5) : ''; if (s !== g.s) { g.s = s; g.e.hidden = !s; g.e.children[1].textContent = s; } if (!s) return; if (p.k !== g.k) { g.k = p.k; g.e.firstChild.style.background = TINT[p.k]; } const w = Math.round(clamp((Date.now() - p.t) / HOUR / GROW[3], 0, 1) * 100); if (w !== g.w) { g.w = w; g.e.lastChild.firstChild.style.width = w + '%'; } const x = PLOT[i][0], z = PLOT[i][1], k = innerWidth / W; g.e.style.transform = `translate(${((dot(x, 0, z, RT) - cam.x) * cam.s + W / 2) * k}px,${(H / 2 - (dot(x, 0, z, UP) - .20 - cam.y) * cam.s) * k}px) translateX(-50%)`; });
  }
  const enter = k => { petal = -1; if (k === 'teien' && done.teien && next && got > 2) { const n = Math.floor((Date.now() - next) / (4 * HOUR)); for (let i = 0; i < n && ground.length < 2; i++) { const [x, z] = spot(.9, 1.8); ground.push({ x, z, k: newKind(), t0: rnd() }); } } /* 留守のあいだに、海鳥が落としていった種 */ icons_(); skip(); if (k === 'teien' && done.teien && next < Date.now() + 3500) next = Date.now() + 3500; };
  const pack = () => { let w = ''; if (!done.teien && wet) for (let k = 0; k < N * N; k += 4) w += (wet[k] | wet[k + 1] << 1 | wet[k + 2] << 2 | wet[k + 3] << 3).toString(16); return { w, p: plots.map(p => p ? [p.k, p.t, p.s] : 0), q: plant ? [plant.k] : [], d: [...ground, ...(fall ? [fall] : [])].map(d => [+d.x.toFixed(2), +d.z.toFixed(2), d.k]), n: next, g: got, f: fl.map(f => [f.v, +f.x.toFixed(2), +f.z.toFixed(2)]) }; };
  function load(o, old) { if (!o) return; const [ox, oz] = old ? OG : [0, 0]; if (done.teien) { wet.fill(1); val.fill(1); count = total; } else if (o.w) { for (let i = 0; i < o.w.length; i++) { const v = parseInt(o.w[i], 16); for (let b = 0; b < 4; b++) if (v >> b & 1) { wet[i * 4 + b] = 1; val[i * 4 + b] = 1; } } fresh(); } dirty = true; plots = (o.p || []).map(p => p ? { k: p[0], t: Math.min(p[1], Date.now()), s: p[2], pop: 9 } : null); while (plots.length < 6) plots.push(null); for (const k of [...(o.s || []), ...(o.q || [])]) Bag.seed[k]++; ground = (o.d ? Array.isArray(o.d[0]) ? o.d : o.d.length ? [o.d] : [] : []).map(d => ({ x: d[0] + ox, z: d[1] + oz, k: d[2], t0: rnd() })); next = o.n || 0; got = o.g || 0; fl = (o.f || []).map(f => ({ v: f[0], x: f[1] + ox, z: f[2] + oz, t: 9 })).filter(f => !hides(f.x, f.z)); }
  return { rain, flow, wait: wait_, soon, step, soak, dry, finish: () => bloomAll(), tags, left, icons: icons_, mask, sprites, effects, shadows, enter, pack, load, skip, part, get pouring() { return pour; }, get plots() { return plots; }, ripe, idle, sow, harvest, tap, get ground() { return ground; }, get drop() { return ground[0]; }, get bird() { return bird; }, set next(v) { next = v; }, get next() { return next; } };
})();
