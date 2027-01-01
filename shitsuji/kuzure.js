// 崩れる（1/2 管理人「ちゃんと壊そ」）：床も建物も、まわりから順に割れて、海へ落ちていく。ふだんは止まっていて、重さは0
// 絵のほうは shaders.js の VS_LAY・FS_LAY。画面のますごとに、いつ落ちるかを決めて、ふぞろいな石のかけらにして落とす。ここは、いつ・どこから・どこまで崩すかと、上にのっている物・土けむり・ゆれ
'use strict';
const Kuzure = (() => {
  let on = 0, c = [0, 0], R = 0, v = 1, t = 0, rm = 0, old = null, hibi = 0, hg = 0, wait = 14, kemu = 0, gy = 0, yw = 0, ys = 1.22; // c＝さいごに落ちる所（画面の横・縦）、R＝はじめに無事な広さ、v＝崩れが近づく速さ、rm＝落ちずにのこる広さ、old＝前に残っていた所、hibi＝床のひびの広さ、yw＝ゆれの強さ、ys＝たての縮み（床だけをのこす時は、大きく）
  const far = (x, y, p) => Math.hypot(x - p[0], (y - p[1]) * ys), at = (x, z, y = Nav.h(x, z)) => [dot(x, y, z, RT), dot(x, y, z, UP)];
  const tau = (x, y) => { if (!on) return -9; if (old && far(x, y, old) > old[2]) return 99; const d = far(x, y, c); return d < rm ? -9 : t - (R - d) / v; }; // 落ちはじめてから、何秒か
  function start(o) { on = 1; c = o.c; R = o.R; v = o.v; rm = o.rm || 0; t = o.t || 0; old = o.old || null; gy = o.y || 0; ys = o.ys || 1.22; kemu = 0; }
  function stop() { on = 0; old = null; hibi = hg = 0; wait = 14; yw = 0; }
  function yure(p) { if (!calm) cam.kick = Math.max(cam.kick, .055 * p); Sound.kishimi(p); buzz(12); if (calm || room !== 'entaku' || Owari.roll) return; for (let i = 0; i < 4; i++) { const a = rnd() * TAU, r = 1.6 + rnd() * 1.5; puffs.push({ x: r * Math.cos(a), y: .05, z: r * Math.sin(a), t: -i * .07, r: .22 + .14 * rnd(), s: rnd() }); } } // ゆれ：石が鳴って、土けむりが立つ
  function step(dt) {
    if (!Owari.on) hg = Owari.mada ? told.seki ? 4.9 : 3.7 : 0; if (!hg) hibi = 0; else if (hibi !== hg) hibi += clamp(hg - hibi, -dt * 1.4, dt * 1.4);
    if (Owari.mada) Sora.hare(); if (Owari.mada && !Owari.on && room === 'entaku' && !People.scene && !Hagaki.on && (wait -= dt) < 0) { wait = 15 + rnd() * 16; yure(.45 + .3 * rnd()); if (sayT <= 0 && !People.chat) once('hibi', '円卓の床に、ひびが入っているようだ', 4.5); }
    if (!on) return; t += dt; const r = R - v * t; if (!calm && r > rm && t > 0) { cam.kick = Math.max(cam.kick, .016 * yw); if ((kemu -= dt) < 0) { kemu = .07; const a = rnd() * TAU, x = c[0] + Math.cos(a) * r, y = c[1] + Math.sin(a) * r / ys, V = World.view(.3); if (x > V[0] && x < V[2] && y > V[1] && y < V[3] && !(old && far(x, y, old) > old[2])) { const d = (y * UP[1] - gy) / -FW[1], p = i => RT[i] * x + UP[i] * y + FW[i] * d; puffs.push({ x: p(0), y: gy + .05, z: p(2), t: 0, r: .26 + .30 * rnd(), s: rnd() }); } } }
  }
  // 上にのっている物：足もとの石といっしょに落ちる。花は、空へのぼっていく
  const HANA = /^[fk]\d|^g(d|f)/;
  function drop(o) {
    if (o.b[2] === 99) return true; if (Owari.nozoku(o)) return false; const a = tau(o.b[0], o.b[1]) - .12; if (a <= 0) return true; const q = Math.abs(Math.sin(o.b[0] * 12.9 + o.b[1] * 78.2) * 43758.5) % 1;
    if (HANA.test(o.n)) { if (a > 3.4) return false; const u = a * (.55 + .5 * q) + .32 * a * a; o.b[0] += Math.sin(a * 2.1 + q * 6) * .16 * Math.min(1, a) + .1 * a; o.b[1] += u; o.b[2] -= 1.5; o.r += Math.sin(a * 2.6 + q * 9) * .6 * Math.min(1, a); o.al *= clamp((3.4 - a) / 1.2, 0, 1); return true; }
    if (a > 1.7) return false; const s = calm ? 1 : 1 - .45 * clamp(a / 1.7, 0, 1); if (!calm) { o.b[1] -= 2.6 * a * a; o.b[0] += (q - .5) * .5 * a; o.r += (q - .5) * 2.4 * a; } o.x *= s; o.y *= s; o.al *= clamp((1.7 - a) / .9, 0, 1); return true;
  }
  function uniforms(p) { gl.uniform4f(p.u('uKz'), c[0], c[1], R, v); gl.uniform4f(p.u('uKt'), t, rm, hibi, on ? calm ? 2 : 1 : 0); gl.uniform4f(p.u('uKo'), ...(old || [0, 0, 0]), ys); }
  return { start, stop, step, yure, drop, uniforms, tau, at, get on() { return !!on; }, get t() { return t; }, set ware(v) { hg = v; }, set yw(v) { yw = v; }, get hibi() { return hibi; } };
})();
