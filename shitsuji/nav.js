// 島を歩く計算：物にぶつかる・道をさがす・地面の高さ・目的地への案内
'use strict';
const GN = WALK.n, GS = .1, GX0 = -32.5, GZ0 = -27.5, PAD = .12;
const gx = i => GX0 + (i + .5) * GS, gz = j => GZ0 + (j + .5) * GS, gi = x => clamp(Math.floor((x - GX0) / GS), 0, GN - 1), gj = z => clamp(Math.floor((z - GZ0) / GS), 0, GN - 1);
const Nav = (() => {
  const un = s => { const b = atob(s), o = []; for (let i = 0; i < b.length; i++) { const v = b.charCodeAt(i); if (v === 128) { const n = b.charCodeAt(++i), w = b.charCodeAt(++i); for (let k = 0; k < n; k++) o.push(w << 24 >> 24); } else o.push(v << 24 >> 24); } return o; };
  const SD = Float32Array.from(un(WALK.sd), v => v / 200), HT = Float32Array.from(un(WALK.h), v => v / 60), FL = Uint8Array.from(un(WALK.f)), HN = GN / 2;
  // 小さい物（草・椅子・本・燭台・茂みなど）には、ぶつからない（12/31 管理人「壁や大きいもの以外で引っ掛かりがないように」）。どれを残すかは mkwalk2.js。clean＝小さい物も何もない所（物を置く・立ちどまる所をえらぶ時に使う）
  const SMALL = Uint8Array.from(un(WALK.m), v => v ? 1 : 0), soft = L => { soft_ = L; }, clean = (x, z) => !SMALL[gj(z) * GN + gi(x)] && soft_.every(o => Math.hypot(o[0] - x, o[1] - z) > o[2] + PAD); let soft_ = [];
  const grid = new Uint8Array(GN * GN); let dyn = [], shut = [], reach = null;
  const bil = (A, n, u, v) => { u = clamp(u, 0, n - 1.001); v = clamp(v, 0, n - 1.001); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + n] * (1 - a) + A[k + n + 1] * a) * b; };
  const sd = (x, z) => bil(SD, GN, (x - GX0) / GS - .5, (z - GZ0) / GS - .5), h = (x, z) => bil(HT, HN, (x - GX0) / .2 - .5, (z - GZ0) / .2 - .5), floor = (x, z) => FL[clamp((z - GZ0) / .2 | 0, 0, HN - 1) * HN + clamp((x - GX0) / .2 | 0, 0, HN - 1)];
  // 立っている人（丸）と、まだ開いていない場所（四角）を重ねて、歩けるます目を作り直す
  function rebuild(people, closed) {
    dyn = people; shut = closed; for (let k = 0; k < grid.length; k++) grid[k] = SD[k] < 0 ? 1 : 0;
    for (const o of dyn) { const r = o[2] + PAD; for (let j = gj(o[1] - r); j <= gj(o[1] + r); j++) for (let i = gi(o[0] - r); i <= gi(o[0] + r); i++) if (Math.hypot(gx(i) - o[0], gz(j) - o[1]) < r) grid[j * GN + i] = 1; }
    for (const b of shut) for (let j = gj(b[2]); j <= gj(b[3]); j++) for (let i = gi(b[0]); i <= gi(b[1]); i++) { const x = gx(i), z = gz(j); if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) grid[j * GN + i] = 1; }
    if (!reach) { reach = new Uint8Array(GN * GN); } reach.fill(0); const st = [gj(2.55) * GN + gi(1.55)]; if (grid[st[0]]) st[0] = near(1.55, 2.55); reach[st[0]] = 1; while (st.length) { const c = st.pop(); for (const d of [1, -1, GN, -GN]) { const n = c + d; if (n >= 0 && n < grid.length && !reach[n] && !grid[n]) { reach[n] = 1; st.push(n); } } } for (let k = 0; k < grid.length; k++) if (!reach[k]) grid[k] = 1; flows = {};
  }
  const free = (x, z) => !grid[gj(z) * GN + gi(x)];
  const near = (x, z) => { let b = -1, m = 1e9; const I = gi(x), J = gj(z); for (let R = 12; b < 0 && R < 1200; R *= 3) for (let j = Math.max(0, J - R); j <= Math.min(GN - 1, J + R); j++) for (let i = Math.max(0, I - R); i <= Math.min(GN - 1, I + R); i++) { const k = j * GN + i; if (!grid[k]) { const d = (gx(i) - x) ** 2 + (gz(j) - z) ** 2; if (d < m) { m = d; b = k; } } } return b; };
  // ぶつかったら外へ押し出す（丸い卓や椅子のふちを、すべるように回れる）
  function push(x, z) {
    for (let n = 0; n < 5; n++) {
      const s = sd(x, z); if (s < 0) { const e = .06, a = sd(x + e, z) - sd(x - e, z), b = sd(x, z + e) - sd(x, z - e), l = Math.hypot(a, b) || 1; x -= a / l * s; z -= b / l * s; }
      for (const o of dyn) { const dx = x - o[0], dz = z - o[1], l = Math.hypot(dx, dz) || 1e-4, r = o[2] + PAD; if (l < r) { x += dx / l * (r - l); z += dz / l * (r - l); } }
      for (const b of shut) if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) { const d = [x - b[0], b[1] - x, z - b[2], b[3] - z], m = Math.min(...d); if (m > .8) continue; if (d[0] === m) x = b[0]; else if (d[1] === m) x = b[1]; else if (d[2] === m) z = b[2]; else z = b[3]; } if (s >= 0 && !n && !dyn.length && !shut.length) break;
    }
    return [x, z];
  }
  const sight = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .05); for (let i = 1; i < n; i++) if (!free(lerp(ax, bx, i / n), lerp(az, bz, i / n))) return false; return true; };
  const G = new Float32Array(GN * GN), FR = new Int32Array(GN * GN); let used = [];
  function path(ax, az, bx, bz) {
    const ok = free(bx, bz), t = ok ? gj(bz) * GN + gi(bx) : near(bx, bz), s = free(ax, az) ? gj(az) * GN + gi(ax) : near(ax, az), tx = t % GN, tz = t / GN | 0; if (!ok) { bx = gx(tx); bz = gz(tz); } if (sight(ax, az, bx, bz)) return [[bx, bz]];
    for (const k of used) G[k] = 0; used = [s]; const H = [], h_ = k => Math.hypot(k % GN - tx, (k / GN | 0) - tz) * 1.001;
    const put = (f, k) => { let i = H.length; H.push([f, k]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } } return r[1]; };
    G[s] = 1; FR[s] = -1; put(h_(s), s); let hit = false; // G は 1 から数える（0＝まだ）
    while (H.length) { const k = pop(); if (k === t) { hit = true; break; } const x = k % GN, y = k / GN | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { if (!a && !b) continue; const X = x + a, Y = y + b, n = Y * GN + X; if (X < 0 || Y < 0 || X >= GN || Y >= GN || grid[n] || a && b && (grid[y * GN + X] || grid[Y * GN + x])) continue; const c = G[k] + (a && b ? 1.414 : 1); if (!G[n] || c < G[n] - 1e-4) { if (!G[n]) used.push(n); G[n] = c; FR[n] = k; put(c + h_(n), n); } } }
    if (!hit) return []; let P = [[bx, bz]]; for (let k = FR[t]; k >= 0 && k !== s; k = FR[k]) P.push([gx(k % GN), gz(k / GN | 0)]); P.reverse();
    const out = []; let cx = ax, cz = az, i = -1; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 160); while (j > i + 1 && !sight(cx, cz, P[j][0], P[j][1])) j -= j - i > 24 ? 6 : 1; [cx, cz] = P[j]; out.push(P[j]); i = j; } return out;
  }
  // 夜渡りが歩く時：ぶつかりはしないけれど、よけて通る物（円卓の椅子）をさけた道
  const round = (av, ...a) => { const M = []; for (const [x, z, r] of av) for (let j = gj(z - r); j <= gj(z + r); j++) for (let i = gi(x - r); i <= gi(x + r); i++) { const k = j * GN + i; if (!grid[k] && Math.hypot(gx(i) - x, gz(j) - z) < r) { grid[k] = 1; M.push(k); } } const p = path(...a); for (const k of M) grid[k] = 0; return p; };
  // 目的地までの道しるべ：.2ごとの荒います目で、目的地からの遠さを1回だけ数えておく
  let flows = {}; const CN = GN / 2;
  function flow(x, z) {
    const key = Math.round(x * 2) + ',' + Math.round(z * 2); if (flows[key]) return flows[key]; if (Object.keys(flows).length > 5) flows = {}; const D = new Float32Array(CN * CN).fill(1e9), F = i => { const u = i % CN * 2, v = (i / CN | 0) * 2, k = v * GN + u; return !(grid[k] && grid[k + 1] && grid[k + GN] && grid[k + GN + 1]); }; const n = near(x, z); let cur = [(n / GN >> 1) * CN + (n % GN >> 1)], g = 0; D[cur[0]] = 0; const B = [cur]; // 遠さは .2 と .283 の2種類なので、ます数×5・×7 の箱に分けて順に広げる
    for (let q = 0; q < B.length; q++) { const L = B[q]; if (!L) continue; B[q] = null; for (const c of L) { if (D[c] !== q) continue; const X = c % CN, Y = c / CN | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { if (!a && !b) continue; const u = X + a, v = Y + b, m = v * CN + u; if (u < 0 || v < 0 || u >= CN || v >= CN || !F(m)) continue; const w = q + (a && b ? 7 : 5); if (w < D[m]) { D[m] = w; (B[w] ||= []).push(m); } } } } return flows[key] = D;
  }
  function lead(ax, az, tx, tz, far) { // いまの所から道しるべをたどって far だけ先の点と、のこりの長さ
    const D = flow(tx, tz); let c = (gj(az) >> 1) * CN + (gi(ax) >> 1); if (D[c] > 1e8) { let m = 1e9; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const n = c + b * CN + a; if (D[n] < m) { m = D[n]; c = n; } } } const d0 = D[c]; if (!(d0 < 1e8)) return null; let l = 0; while (l < far && D[c] > 0) { let b_ = c; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const n = c + b * CN + a; if (D[n] < D[b_]) b_ = n; } if (b_ === c) break; l += (D[c] - D[b_]) * .04; c = b_; } return { x: GX0 + (c % CN + .5) * .2, z: GZ0 + ((c / CN | 0) + .5) * .2, left: d0 * .04, end: D[c] === 0 };
  }
  return { SD, grid, sd, h, floor, rebuild, free, clean, soft, near, push, sight, path, round, lead, get dyn() { return dyn; }, get shut() { return shut; } };
})();
