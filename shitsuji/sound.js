// 音：ぜんぶその場で計算して作る（音のファイルは使わない）。調は D の五音でそろえる
function makeSound(ac, clock) {
  const now = clock || (() => ac.currentTime), rnd = Math.random, SR = ac.sampleRate, master = ac.createGain(), hall = ac.createGain(), amb = ac.createGain();
  { // 出口：大きすぎる音をやわらかく抑える
    const cp = ac.createDynamicsCompressor(); cp.threshold.value = -15; cp.knee.value = 12; cp.ratio.value = 4; cp.attack.value = .003; cp.release.value = .18; master.connect(cp); cp.connect(ac.destination);
    // 石の広間のひびき（だんだん暗くなる残響）
    const n = SR * 2.6 | 0, ir = ac.createBuffer(2, n, SR);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((rnd() * 2 - 1) - l) * (.62 * Math.pow(1 - t, 1.6) + .05); d[i] = l * Math.pow(1 - t, 3.2) * (i < SR * .012 ? i / (SR * .012) : 1); } }
    const cv = ac.createConvolver(), g = ac.createGain(); cv.buffer = ir; g.gain.value = .9; hall.connect(cv); cv.connect(g); g.connect(master); amb.connect(master); amb.gain.value = 0;
  }
  const white = ac.createBuffer(1, SR * 2, SR); { const d = white.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }
  const soft = ac.createBuffer(2, SR * 6, SR); // 風のもと：つなぎ目のない、やわらかい雑音
  for (let c = 0; c < 2; c++) { const d = soft.getChannelData(c), n = d.length, f = SR * .5 | 0, e = new Float32Array(n + f); let l = 0; for (let i = 0; i < n + f; i++) { l = l * .985 + (rnd() * 2 - 1) * .06; e[i] = l; } for (let i = 0; i < n; i++) d[i] = i < f ? e[i] * (i / f) + e[n + i] * (1 - i / f) : e[i]; }
  const pan = x => { if (!ac.createStereoPanner) return ac.createGain(); const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, x || 0)); return p; };
  // 出し口：始まり・大きさ・立ち上がり・余韻・ひびきの量・左右
  const out = (t, v, a, dec, wet = .3, x = 0, to = master) => { const g = ac.createGain(), p = pan(x); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + dec); g.connect(p); p.connect(to); if (wet) { const w = ac.createGain(); w.gain.value = wet; p.connect(w); w.connect(hall); } return g; };
  const osc = (f, t, d, to, type = 'sine', f2, ft) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (ft || d)); o.connect(to); o.start(t); o.stop(t + d + .06); };
  const noise = (t, d, to, type, f, q, f2) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = white; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); s.connect(b); b.connect(to); s.start(t, rnd() * 1.5); s.stop(t + d + .06); };
  // ── 楽器 ──（hz＝五音の k 番目、st＝D から半音いくつ）
  const D4 = 293.66, P5 = [0, 2, 4, 7, 9], st = n => D4 * Math.pow(2, n / 12), hz = k => st(12 * Math.floor(k / 5) + P5[(k % 5 + 5) % 5]);
  const wood = (f, v, t, x = 0, len = 1, wet = .35) => { // 木：板の4つの響き＋当たりの音
    [[1, 1, .16], [2.42, .46, .085], [4.35, .24, .045], [6.9, .10, .025]].forEach(([r, a, d]) => osc(f * r * (1 + (rnd() - .5) * .012), t, d * len, out(t, v * a, .0012, d * len, wet, x)));
    noise(t, .03, out(t, v * .55, .0008, .022, wet * .6, x), 'bandpass', f * 5.2, .8);
  };
  const kalimba = (f, v, t, x = 0, wet = .75, to, len = 1) => { osc(f, t, 1.5 * len, out(t, v, .004, 1.35 * len, wet, x, to)); osc(f * 2.003, t, .7 * len, out(t, v * .22, .003, .6 * len, wet, x, to)); osc(f * 5.38, t, .09, out(t, v * .16, .001, .07, wet * .6, x, to)); };
  const bell = (f, v, t, x = 0, d = 2.6, wet = .9, to) => { [[1, 1, 1], [2, .42, .72], [3.01, .20, .5], [4.17, .11, .32], [5.43, .06, .2]].forEach(([r, a, k]) => osc(f * r, t, d * k, out(t, v * a, .003, d * k, wet, x, to))); };
  const pad = (F, v, t, d, wet = .6) => { // ふわっとした和音
    const b = ac.createBiquadFilter(), g = ac.createGain(), w = ac.createGain(); b.type = 'lowpass'; b.frequency.setValueAtTime(420, t); b.frequency.linearRampToValueAtTime(1500, t + d * .45); b.frequency.linearRampToValueAtTime(500, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .32); g.gain.setValueAtTime(v, t + d * .55); g.gain.linearRampToValueAtTime(0, t + d); b.connect(g); g.connect(master); w.gain.value = wet; g.connect(w); w.connect(hall);
    F.forEach((f, i) => [-.6, .6].forEach(c => { const o = ac.createOscillator(), p = pan(c * .7); o.type = 'triangle'; o.frequency.value = f; o.detune.value = c * 7 + i; o.connect(p); p.connect(b); o.start(t); o.stop(t + d + .05); }));
  };
  const music = typeof Music === 'undefined' ? null : Music.player(ac, master, hall); // 曲（music.js）
  // ── ① 何もしていない時：風・ろうそく・大祝福のうなり・しずく。曲があるので、ぽつぽつ鳴る親指ピアノはお休み ──
  let bed = null, nCrack = 0, nEvt = 0, foot = 0, busy = 0;
  function startBed(t) {
    const w = ac.createBufferSource(), bp = ac.createBiquadFilter(), wg = ac.createGain(); w.buffer = soft; w.loop = true; bp.type = 'bandpass'; bp.frequency.value = 380; bp.Q.value = .55; wg.gain.value = .050; w.connect(bp); bp.connect(wg); wg.connect(amb); w.start(t);
    for (const [f, a, to] of [[.071, 150, bp.frequency], [.113, .022, wg.gain]]) { const l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = f; g.gain.value = a; l.connect(g); g.connect(to); l.start(t); }
    const hum = ac.createGain(), hw = ac.createGain(); hum.gain.value = .0035; hum.connect(amb); hw.gain.value = .5; hum.connect(hw); hw.connect(hall);
    [[-24, 1], [-12, .8], [-5, .5], [0, .28], [4, .16]].forEach(([n, a], i) => { const o = ac.createOscillator(), g = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain(); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = st(n) * (1 + (i - 2) * .0009); g.gain.value = a; lf.frequency.value = .09 + i * .037; lg.gain.value = a * .45; lf.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(hum); o.start(t); lf.start(t); });
    const sea = ac.createBufferSource(), lp = ac.createBiquadFilter(), sg = ac.createGain(), sv = ac.createGain(); sea.buffer = soft; sea.loop = true; lp.type = 'lowpass'; lp.frequency.value = 520; sg.gain.value = .55; sv.gain.value = .02; sea.connect(lp); lp.connect(sg); sg.connect(sv); sv.connect(amb); sea.start(t, 2); // 波：寄せては返す
    for (const [f, a, to] of [[.083, .42, sg.gain], [.057, .20, sg.gain], [.083, 210, lp.frequency]]) { const l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = f; g.gain.value = a; l.connect(g); g.connect(to); l.start(t); }
    bed = { hum, sv }; nCrack = t + .3; nEvt = t + 5; amb.gain.setValueAtTime(0, t); amb.gain.linearRampToValueAtTime(1, t + 2.5);
  }
  // ── 森の鳥・浜辺の波（12/31 管理人）：ほのかに。g＝その場所にどれだけ近いか（0〜1） ──
  let nBird = 0, nWave = 0, shore = null;
  const chirp = (f, f2, t, d, v, x) => osc(f, t, d + .03, out(t, v, .014, d, .55, x, amb), 'sine', f2, d);
  function song(t, v, x) { // 鳥がひと声。高すぎない声だけ。鳴きおわる時刻を返す
    const f = st([31, 33, 36, 38][rnd() * 4 | 0]) * (1 + (rnd() - .5) * .03), k = rnd();
    if (k < .38) { const n = 3 + (rnd() * 3 | 0); for (let i = 0; i < n; i++) { const a = t + i * .235, w = v * (1 - .10 * i); chirp(f * 1.26, f * 1.18, a, .055, w * .7, x); chirp(f, f * .94, a + .085, .10, w, x); } return t + n * .235; } // ツピ、ツピ、ツピ
    if (k < .74) { let a = t; const n = 6 + (rnd() * 5 | 0); for (let i = 0; i < n; i++) { const g = f * [.89, 1, 1.12, 1.26, 1.33][rnd() * 5 | 0], d = .045 + .05 * rnd(); chirp(g, g * (rnd() < .5 ? 1.13 : .88), a, d, v * (.55 + .45 * Math.sin(Math.PI * (i + .5) / n)), x); a += d + .035 + .03 * rnd(); } return a; } // ちいさく、さえずる
    chirp(f * 1.06, f * .90, t, .30, v * .85, x); for (let i = 0; i < 3; i++) chirp(f * 1.2, f * 1.12, t + .46 + i * .10, .040, v * .55, x); return t + .8; // ピィー、チチチ
  }
  function birds(t, g) { const x = rnd() * 1.6 - .8, e = song(t + .02, (.024 + .016 * rnd()) * g, x); if (rnd() < .45) song(e + .25 + .7 * rnd(), .016 * g, x > 0 ? -.7 : .7); } // ときどき、遠くの鳥がこたえる
  function wave(t) { // 波がひとつ：寄せて、くずれて、さーっとひいていく
    const d = 5.4 + 1.8 * rnd(), v = .75 + .5 * rnd(), x = rnd() * .7 - .35, go = (buf, type, f, q, g, P) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(), p = pan(x); s.buffer = buf; s.loop = true; b.type = type; b.Q.value = q; f.forEach(([k, h], i) => i ? b.frequency.linearRampToValueAtTime(h, t + k * d) : b.frequency.setValueAtTime(h, t)); a.gain.setValueAtTime(0, t); P.forEach(([k, h]) => a.gain.linearRampToValueAtTime(h * v * g, t + k * d)); if (p.pan) p.pan.linearRampToValueAtTime(-x, t + d); s.connect(b); b.connect(a); a.connect(p); p.connect(shore); s.start(t, rnd() * 1.5); s.stop(t + d + .05); };
    go(soft, 'lowpass', [[0, 260], [.42, 900], [1, 320]], .3, .17, [[.20, .25], [.42, 1], [.62, .45], [1, 0]]); go(white, 'bandpass', [[0, 700], [.44, 1500], [1, 950]], .45, .013, [[.30, .06], [.46, 1], [.66, .50], [1, 0]]); return d;
  }
  const shutter = () => { const t = now(); wood(330, .05, t, 0, .6, .3); wood(250, .045, t + .07, 0, .6, .3); }; // 絵はがき：ことん、と低い木の音
  // 雨（12/31 管理人「1〜4」の3）：サーッという細かい音と、低い音をうすく重ねる。部屋の中では、屋根ごしにやわらかく。ときどき、しずくがひとつ
  let ame = null, nPota = 0; function rainBed(t) {
    const g = ac.createGain(), go = (buf, type, f, q, v) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = v; s.connect(b); b.connect(a); a.connect(g); s.start(t, rnd() * 1.5); return [b, a]; }; g.gain.value = 0; g.connect(amb); const [f, v] = go(white, 'lowpass', 1500, .2, .011); go(soft, 'bandpass', 620, .5, .16); for (const [hz_, a, to] of [[.061, .0022, v.gain], [.097, .0014, v.gain]]) { const l = ac.createOscillator(), k = ac.createGain(); l.frequency.value = hz_; k.gain.value = a; l.connect(k); k.connect(to); l.start(t); } ame = { g, f }; }
  // mori＝森の近さ・hama＝波打ちぎわの近さ（game.js の nature）
  function tick(s) { // 毎こま：s＝{ lit 直したわりあい, idle 止まっている秒, dt }
    const t = now(); if (!bed) startBed(t); const calm = s.idle > 1.2; busy = Math.max(0, busy - (s.dt || .016)); const q = (calm ? 1 : .55) * (busy > 0 ? .35 : 1); bed.hum.gain.setTargetAtTime(s.out > .9 ? .0004 : .0008 + .0010 * s.lit, t, 1.2); bed.sv.gain.setTargetAtTime(.045 + .11 * (s.out || 0), t, .8);
    if (t > nCrack && !(s.out > .9)) { const k = rnd(); noise(t, .02, out(t, (.016 + .06 * k * k * k) * (calm ? 1 : .6), .0006, .004 + .014 * rnd(), .12, rnd() * 1.4 - .7, amb), 'bandpass', 1400 + 3800 * rnd(), 1.6); nCrack = t + (rnd() < .3 ? .03 + .06 * rnd() : .12 + .75 * rnd()); }
    music?.tick(t, s); const m = s.mori || 0, h = s.hama || 0, r = s.ame || 0; if (r > .01 && !ame) rainBed(t); if (ame) { ame.g.gain.setTargetAtTime(r * (s.naka ? .56 : .76), t, .8); ame.f.frequency.setTargetAtTime(s.naka ? 900 : 2600, t, .6); if (r > .4 && t > nPota) { const f = 420 + 260 * rnd(), x = rnd() * 1.6 - .8; osc(f, t, .06, out(t, .011 * r, .002, .06, .9, x, amb), 'sine', f * 1.5, .05); nPota = t + .5 + 2.2 * rnd(); } }
    if (m < .04) nBird = Math.max(nBird, t + .8); else if (t > nBird) { birds(t, m * (busy > 0 ? .5 : 1)); nBird = t + 2.6 + 4.6 * rnd(); }
    if (h > .03 && !shore) { shore = ac.createGain(); shore.gain.value = 0; shore.connect(amb); } if (shore) shore.gain.setTargetAtTime(h, t, .9); if (h > .03 && t > nWave) nWave = t + wave(t) * (.62 + .22 * rnd());
    if (t > nEvt && Math.max(m, h) > .3) nEvt = t + 5; // 森と浜辺では、石の広間のしずくは鳴らさない
    if (t > nEvt) { const x = rnd() * 1.6 - .8; if (rnd() < .55) { osc(980, t, .05, out(t, .028, .002, .05, 1.6, x, amb), 'sine', 1750, .045); osc(1500, t + .055, .07, out(t + .055, .020, .002, .07, 1.6, x, amb), 'sine', 2300, .05); } else if (calm) [0, .11, .15].slice(0, rnd() < .5 ? 3 : 2).forEach((d, i) => wood(560 - 70 * i, .030, t + d, 0, .5, .4)); nEvt = t + 5 + 8 * rnd(); }
  }
  // ── 小さな音：足音・拾う ──
  const FOOT = [[.050, .055, 420, .55, .075], [.066, .040, 520, .7, .05], [.105, .050, 1050, .9, .03], [.040, .060, 780, .5, .09], [.060, .022, 380, .7, .04], [.115, .035, 700, .9, .03], [.105, .050, 1100, .9, .03]]; // [木の足, 地面の音, 音の高さ, はば, 長さ]
  const step = (k = 6) => { const t = now(), [w, g, f, q, d] = FOOT[k] || FOOT[6]; foot ^= 1; wood(foot ? 205 : 182, w, t, foot ? .08 : -.08, .45, .3); noise(t, d, out(t, g, k === 0 || k === 3 ? .012 : .001, d, .2), 'bandpass', f * (1 + .4 * rnd()), q); };
  const pick = () => { const t = now(), f = 270 * (1 + (rnd() - .5) * .04); wood(f, .17, t, .08, .7, .25); wood(f * .94, .09, t + .06, -.08, .55, .25); }; // 低めのコトッ。高い音・上がっていく音は入れない（12/30 管理人）
  // ── ② 椅子を直している時：木をすべらせて、コトッとはめる（高さはいつも同じ。上がっていく音は 12/30 管理人の希望で外した） ──
  const fit = () => { const t = now(); noise(t, .20, out(t, .060, .10, .10, .2, -.1), 'bandpass', 700, 1.1, 2600); };
  const put = () => { const t = now(), f = 246 * (1 + (rnd() - .5) * .03); busy = .8; wood(f, .36, t, 0, .9); wood(f * 2.02, .18, t + .052, .12, .6); noise(t + .052, .012, out(t + .052, .10, .0006, .010, .25, .12), 'highpass', 3200, .7); };
  // ── ③ たたいている時：木づちのトン・トン・トン（3回とも同じ音。上げないのは 12/30 管理人の希望） ──
  const swing = () => { const t = now(); busy = 1; noise(t, .13, out(t, .045, .09, .05, .1), 'bandpass', 420, .9, 1500); };
  const hit = () => { const t = now(), f = st(-7); busy = 1.2; wood(f, .58, t, 0, 1.3, .45); osc(118, t, .15, out(t, .42, .002, .14, .12), 'sine', 52, .11); noise(t, .018, out(t, .20, .0006, .016, .3), 'bandpass', 2600, .7); wood(f * 1.52, .10, t + .085, .15, .5, .5); };
  // ── ④ 色が戻っている時：短く控えめに。水がしみる広がり＋和音4つ＋小さなきらきら（n＝何脚目か。席ごとに和音が進む） ──
  const CH = [[0, 4, 7, 14], [-7, 0, 9, 12], [-3, 2, 9, 14], [-7, 5, 9, 12], [-5, 2, 7, 11], [-5, 2, 9, 14]];
  const bloom = n => {
    const t = now() + .08, c = CH[n]; busy = 2; music?.dip(now(), 1.7, .35); noise(t, 1.1, out(t, .075, .50, .60, .35, -.35), 'bandpass', 260, .8, 2000); noise(t + .06, 1.1, out(t + .06, .065, .55, .60, .35, .35), 'bandpass', 200, .8, 1600);
    pad(c.map(k => st(k - 12)), .030, t, 1.7, .35); c.forEach((k, i) => kalimba(st(k), .068 - .005 * i, t + .05 + i * .10, (i - 1.5) * .25, .5, undefined, .62));
    for (let i = 0; i < 5; i++) bell(hz(11 + rnd() * 6 | 0), .008, t + .35 + i * .15 + rnd() * .08, rnd() * 1.6 - .8, .55, .6);
  };
  const flower = x => { const t = now(), f = hz(9 + rnd() * 5 | 0); osc(f * .55, t, .09, out(t, .055, .004, .085, .5, x), 'sine', f, .05); };
  // ── ⑤ 全部直した時：ひとつの短い曲。4秒くらい（12/31 管理人。前は8秒） ──
  const all = () => {
    const t = now() + .08, b = .34; busy = 3.6; music?.rest(now(), 3.9);
    [[0, [-19, -7, -3, 0]], [2, [-17, -5, 2, 5]], [4, [-24, -12, -5, 4, 9]]].forEach(([k, c], i) => { pad(c.slice(1).map(st), .055, t + k * b, i === 2 ? 2.4 : 2 * b + .5); osc(st(c[0]), t + k * b, i === 2 ? 1.5 : 2 * b + .2, out(t + k * b, .15, .02, i === 2 ? 1.4 : 2 * b + .1, .3), 'triangle'); });
    // ふし：[拍, 半音, 強さ]
    [[0, 12, 1], [.75, 14, .8], [1.25, 16, .9], [2, 19, 1], [2.75, 17, .8], [3.25, 14, .8], [4, 16, 1.1]].forEach(([k, n, v]) => { kalimba(st(n), .17 * v, t + k * b, .12, .7, undefined, .9); bell(st(n + 12), .020 * v, t + k * b, -.25, 1.1, .8); });
    [[0, -3], [.5, 0], [1, 5], [1.5, 0], [2, -5], [2.5, 2], [3, 7], [3.5, 2]].forEach(([k, n], i) => kalimba(st(n), .062, t + k * b, i % 2 ? .4 : -.4, .6, undefined, .8));
    [0, 4, 7, 9, 12, 16, 19, 21, 24].forEach((n, i) => { kalimba(st(n), .080, t + 4.2 * b + i * .068, -.6 + i * .14, .5, undefined, .7); bell(st(n + 12), .011, t + 4.25 * b + i * .068, .6 - i * .14, .9, .6); });
    noise(t + 2.4 * b, 1.6 * b, out(t + 2.4 * b, .045, 1.5 * b, 1.0, .7), 'highpass', 4800, .5); bell(st(-24), .20, t + 4 * b, 0, 2.2, .5); bell(st(-12), .10, t + 4 * b, 0, 1.8, .5);
  };
  const crash = () => { const t = now(); busy = 1.5; noise(t, .30, out(t, .42, .002, .26, .5), 'bandpass', 620, .5, 240); osc(96, t, .26, out(t, .42, .002, .24, .3), 'sine', 40, .2); for (let i = 0; i < 13; i++) wood(170 + rnd() * 460, .30 * (1 - i / 16), t + .02 + i * .042 + rnd() * .05 + (i > 8 ? i * .03 : 0), rnd() * 1.6 - .8, .8, .5); noise(t + .25, .7, out(t + .25, .05, .1, .55, .4), 'lowpass', 900, .5); };
  // ── 夜渡り：走る足音・椅子がひとつ壊れる音・かけらが落ちる音（どれも低めの木の音だけ） ──
  const patter = (x, v = 1) => { const t = now(); wood(148 + rnd() * 26, .060 * v, t, x, .4, .3); };
  const smash = x => { const t = now(); busy = 1.2; noise(t, .20, out(t, .26, .002, .18, .4, x), 'bandpass', 560, .5, 230); osc(98, t, .20, out(t, .34, .002, .18, .2, x), 'sine', 44, .16); for (let i = 0; i < 5; i++) wood(165 + rnd() * 190, .22 * (1 - i / 8), t + .01 + i * .045 + rnd() * .03, x + rnd() * .4 - .2, .8, .45); };
  const knock = x => { const t = now(); wood(170 + rnd() * 90, .10, t, x, .6, .35); };
  // ── 扉・水やり・種・海鳥 ──
  const door = () => { const t = now(); busy = .8; wood(131, .22, t, -.1, 1.5, .6); wood(124, .10, t + .13, .1, 1.2, .6); noise(t, .55, out(t, .05, .28, .34, .5), 'lowpass', 300, .6, 900); };
  let wtr = null, wv = 0, nDrop = 0; const pour = v => { // 水：さらさら流れる音＋ときどき、低いしずく
    const t = now(); if (!wtr) { if (v <= 0) return; const s = ac.createBufferSource(), a = ac.createBiquadFilter(), b = ac.createBiquadFilter(), g = ac.createGain(), w = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(), m = ac.createGain(); s.buffer = white; s.loop = true; a.type = 'bandpass'; a.frequency.value = 760; a.Q.value = .9; b.type = 'lowpass'; b.frequency.value = 2100; m.gain.value = .8; l.frequency.value = 7.3; lg.gain.value = .22; l.connect(lg); lg.connect(m.gain); g.gain.value = 0; w.gain.value = .25; s.connect(a); a.connect(b); b.connect(m); m.connect(g); g.connect(master); g.connect(w); w.connect(hall); s.start(t); l.start(t); wtr = g; }
    if (v !== wv) { wtr.gain.setTargetAtTime(.085 * v, t, .06); wv = v; } if (v > .5 && t > nDrop) { const f = 330 + 130 * rnd(); osc(f, t, .06, out(t, .040, .002, .055, .4, rnd() * .6 - .3), 'sine', f * 1.35, .045); nDrop = t + .10 + .22 * rnd(); }
  };
  const plant = () => { const t = now(); busy = .8; osc(112, t, .14, out(t, .34, .003, .13, .15), 'sine', 62, .11); noise(t, .10, out(t, .16, .002, .09, .2), 'lowpass', 620, .6); wood(178, .10, t + .16, 0, .7, .3); };
  const sprout = () => { const t = now(); osc(196, t, .22, out(t, .12, .02, .19, .5), 'sine', 294, .18); kalimba(st(-5), .07, t + .10, 0, .6, undefined, .6); };
  const flap = () => { const t = now(); for (let i = 0; i < 7; i++) noise(t + .25 + i * .24, .10, out(t + .25 + i * .24, .030 + .008 * Math.min(i, 3), .05, .07, .4, -.7 + i * .16), 'bandpass', 430, .8, 260); };
  const garden = () => { // 依頼がすんだ時（庭の色が戻った・お線香がついた・部屋が片づいた）：4秒くらいの短い曲（12/31 管理人。前は7秒）
    const t = now() + .08, b = .34; busy = 3.6; music?.rest(now(), 3.9); [[0, [-17, -5, 2, 5]], [2, [-19, -7, 0, 4]], [4, [-24, -12, -5, 4, 9]]].forEach(([k, c], i) => { pad(c.slice(1).map(st), .055, t + k * b, i === 2 ? 2.4 : 2 * b + .5); osc(st(c[0]), t + k * b, i === 2 ? 1.5 : 2 * b + .2, out(t + k * b, .14, .02, i === 2 ? 1.4 : 2 * b + .1, .3), 'triangle'); });
    [[0, 5, 1], [.5, 9, .8], [1, 12, .9], [2, 14, .95], [2.75, 12, .8], [3.25, 9, .8], [4, 7, .9], [4.5, 9, .8], [5, 12, 1.05]].forEach(([k, n, v]) => { kalimba(st(n), .16 * v, t + k * b, .1, .7, undefined, .9); bell(st(n + 12), .012 * v, t + k * b, -.25, 1, .8); });
    [[0, -7], [.5, -3], [1, 2], [1.5, -3], [2, -5], [2.5, 0], [3, 4], [3.5, 0], [4, -5], [4.5, 0], [5, 4]].forEach(([k, n], i) => kalimba(st(n), .055, t + k * b, i % 2 ? .4 : -.4, .6, undefined, .8)); noise(t, 2.6, out(t, .045, 1.0, 1.6, .5), 'lowpass', 500, .5, 1300); };
  // ── 絵本：表紙がひらく・紙がめくれる・表紙が机につく（低い布と紙と木の音だけ） ──
  const hyoshi = () => { const t = now(); wood(150, .10, t, .1, .8, .3); noise(t + .05, .9, out(t + .05, .055, .40, .48, .3, -.1), 'lowpass', 380, .6, 760); };
  const mekuru = () => { const t = now(); noise(t, .55, out(t, .060, .22, .32, .25, .1), 'bandpass', 620, .7, 1250); noise(t + .34, .34, out(t + .34, .034, .10, .24, .25, -.3), 'bandpass', 1050, .8, 560); };
  const oku = () => { const t = now(); osc(104, t, .16, out(t, .20, .003, .15, .2, -.4), 'sine', 58, .12); wood(138, .10, t, -.4, .9, .3); };
  // ── 崩れる音（1/2）：石が、ぴしりと鳴る・遠くで、ごろごろと崩れていく。どちらも低く、やわらかく ──
  const kishimi = (p = 1) => { const t = now(); noise(t, .06, out(t, .17 * p, .001, .05, .6), 'bandpass', 520, .9, 260); wood(118, .16 * p, t, 0, .7, .5); osc(62, t + .02, .9, out(t + .02, .20 * p, .07, .75, .3), 'sine', 40, .7); for (let i = 0; i < 4; i++) { const a = t + .16 + i * .11 + rnd() * .08; noise(a, .04, out(a, .045 * p, .002, .05, .5, rnd() * 1.2 - .6), 'bandpass', 380 + 260 * rnd(), 1.1); } };
  function kuzure(sec = 5, p = 1) { const t = now(), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = soft; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(130, t); f.frequency.linearRampToValueAtTime(210, t + sec * .6); f.frequency.linearRampToValueAtTime(90, t + sec + 1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55 * p, t + Math.min(1.6, sec * .4)); g.gain.setValueAtTime(.55 * p, t + sec * .7); g.gain.linearRampToValueAtTime(0, t + sec + 1.2); s.connect(f); f.connect(g); g.connect(master); s.start(t, rnd() * 3); s.stop(t + sec + 1.3);
    for (let a = .3; a < sec; a += .24 + .34 * rnd()) { const q = t + a, x = rnd() * 1.4 - .7, v = p * (.05 + .07 * rnd()) * Math.min(1, a / 1.2); osc(84 + 30 * rnd(), q, .26, out(q, v, .004, .24, .45, x), 'sine', 42, .2); noise(q, .09, out(q, v * .55, .003, .11, .5, x), 'bandpass', 210 + 240 * rnd(), .8, 150); } }
  return { kishimi, kuzure, shutter, hyoshi, mekuru, oku, music, patter, smash, knock, door, pour, plant, sprout, flap, garden, master, amb, tick, step, pick, fit, put, swing, hit, bloom, flower, all, crash };
}
const Sound = (() => {
  const LV = .85; let ac = null, S = null, on = true; let song = 'seki'; try { on = localStorage.getItem('shitsuji-oto') !== '0'; song = localStorage.getItem('shitsuji-kyoku') || song; } catch { } if (!Music.SONGS[song]) song = 'seki';
  const start = () => { try { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); ac.onstatechange = () => document.dispatchEvent(new Event('oto')); S = makeSound(ac); S.master.gain.value = on ? LV : 0; S.music?.pick(song, 0); } if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => { }); } catch { } };
  document.addEventListener('visibilitychange', () => { if (ac) (document.hidden ? ac.suspend() : ac.resume()).catch(() => { }); });
  // マナーモード（iPhone）：開いた時は、マナーモードなら鳴らない。音のボタンで曲を選んだら、マナーモードでも鳴る（12/31 管理人）。電車などで急に鳴らないよう、開き直すたびに元へもどす
  // 音の種類を「聴く音」に変える。変えられない所（ほかのサイトの中に入っている時）は、無音の音声をうらで鳴らすと同じことになる
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; let loud = false, still = null;
  const silence = () => { const n = 44100, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))), u4 = (o, v) => b.setUint32(o, v, true), u2 = (o, v) => b.setUint16(o, v, true); w(0, 'RIFF'); u4(4, 36 + n * 2); w(8, 'WAVEfmt '); u4(16, 16); u2(20, 1); u2(22, 1); u4(24, n); u4(28, n * 2); u2(32, 2); u2(34, 16); w(36, 'data'); u4(40, n * 2); /* 中身は 0 のまま＝1秒の無音 */ const a = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny'); return a; };
  const manner = v => { if (!IOS) return; loud = v; const A = navigator.audioSession; try { if (A) A.type = v ? 'playback' : 'auto'; } catch { } let ok = false; try { ok = A?.type === 'playback'; } catch { } if (v && !ok) (still ||= silence()).play().catch(() => { }); else still?.pause(); if (v) setTimeout(start, 250); };
  document.addEventListener('visibilitychange', () => { if (!still || !loud) return; if (document.hidden) still.pause(); else still.play().catch(() => { }); });
  const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { } }, sw = v => { on = v; if (S) S.master.gain.setTargetAtTime(on ? LV : 0, ac.currentTime, .05); keep('shitsuji-oto', on ? '1' : '0'); };
  const api = { start, loudly() { api.choose(song); }, get on() { return on; }, get ac() { return ac; }, get S() { return S; }, get loud() { return loud; }, get out() { return on && (IOS ? loud : ac?.state === 'running'); }, // いま、たしかに音が出ているか（iPhone は、マナーモードかどうかを知れないので、ボタンで出した時だけ）
     get still() { return still; }, get song() { return on ? song : ''; }, // いま選ばれている曲（消している時は空）
    choose(id) { manner(!!id); if (!id) return sw(false); song = id; keep('shitsuji-kyoku', id); sw(true); S?.music?.pick(id, ac.currentTime); }, kyoku(id) { S?.music?.pick(id, ac.currentTime); } }; // kyoku＝えらんだ曲はそのままで、いまだけ、べつの曲にする（エンディング）
  for (const n of ['kishimi', 'kuzure', 'shutter', 'hyoshi', 'mekuru', 'oku', 'patter', 'smash', 'knock', 'door', 'pour', 'plant', 'sprout', 'flap', 'garden', 'tick', 'step', 'pick', 'fit', 'put', 'swing', 'hit', 'bloom', 'flower', 'all', 'crash']) api[n] = (...a) => { if (S && on && ac.state === 'running') try { S[n](...a); } catch (e) { console.warn(e); } };
  return api;
})();
