// 手入れ：場所ごとに3〜5つ。そばでボタンを押すと、木づちや手で直して、まわりから色がもどる。中身は仮のもの
'use strict';
const Care = (() => {
  // 種類：前の絵・後の絵・ボタンの言葉・案内の言葉・直した時の一言・直したあとの太さ
  const KIND = [
    ['そろえる', '散らばった本を、そろえる', .16], ['灯す', 'たおれた燭台を、立てて灯す', .10], ['手入れ', '枯れた茂みを、手入れする', .22], ['立てる', 'たおれた灯籠を、立てる', .18],
    ['組む', '流木を集めて、腰かけを組む', .34], ['巻きなおす', 'ほどけた巻藁を、巻きなおす', .26], ['たたむ', '散らばった衣を、たたむ', .24], ['しまう', '散らばった紙を、しまう', .22],
    ['入れかえる', '戦闘人形の電池を、入れかえる', .30], ['焚く', '祭壇に、お線香を焚く', 0], ['巻きなおす', 'ほどけた巻藁を、巻きなおす', .26],
  ];
  const S = { senko: [[-2.47, -1.70, 9, .49]], shoko: [[-6.35, -1.15, 0], [-7.15, 0.55, 0], [-5.45, 1.95, 0], [-6.75, 5.55, 0]], shokudo: [[-14.1, -0.85, 1], [-10.25, 1.75, 1], [-14.8, 2.78, 1]], mori: [[-19.45, -8.46, 2], [-26.37, -9.45, 2], [-22.41, -4.11, 2], [-19.9, -3.2, 2]], oka: [[-1.15, -6.6, 3], [0.63, -11.93, 3], [-1.25, -16.8, 3], [1.35, -21.4, 3]], hama: [[-1.45, 7, 3], [1.75, 12.9, 3], [9.2, 28.1, 4], [13.2, 29.8, 4], [5.2, 30.7, 4]], misaki: [[20.6, 22.4, 3], [20.9, 19.6, 3], [18.5, 23.4, 2]], kunren: [[9.24, -8.67, 5], [10.09, -9.28, 10], [10.94, -9.89, 5], [12.10, -7.35, 8]], kigae: [[13.7, -1.0, 6], [13.5, 5.3, 6], [13.4, 8.7, 6]], hikae: [[6.65, 0.95, 7], [8.55, -0.25, 7], [7.3, 7.2, 7], [6.55, 14.75, 7]], reihai: [[-7.05, 15.1, 1], [-3.9, 13.5, 1], [-5.45, 10.85, 1], [-7.75, 11.05, 1]] }; // 通り道をふさがない所
  for (const g in S) S[g] = S[g].map(([x, z, k, up = 0]) => ({ g, x, z, k, up, ok: 0, t: 9 }));
  const each = f => { for (const g in S) for (const s of S[g]) f(s, g); }, todo = g => !!S[g] && !done[g] && World.turn(g), left = g => S[g] ? S[g].filter(s => !s.ok).length : 0;
  each(s => { s.y = Nav.h(s.x, s.z) + s.up; }); const seen = g => g === 'senko' ? People.came.includes(1) || !!done.senko : World.open(g); // お線香の香炉は、追跡者が来た時から祭壇にある
  // 調べる：ジャーナルの机（日誌）と、礼拝堂の入口の小壺商人。いつでもさわれる
  const count = () => { const n = Bag.total(Bag.flower) + Bag.all().length; return `直した椅子は${tally.chair || 0}こ、摘んだ花は${tally.cut || 0}本。${n ? `いま、花は${n}本ある` : People.night().length ? `円卓には、${People.night().length}人が来た` : 'まだ、まっしろに近い'}`; };
  const JAR = ['小壺商人は、今日は店じまいのようだ', '壺の中から、こつこつと音がする。……返事のようだ', '小壺商人は、木の体をめずらしそうに見ているようだ', '人形が手をふると、壺もすこしゆれた', '背中の荷物は、自分よりも大きいようだ', '小壺商人は、花の絵の額をだいじにしているようだ']; let jar = 0;
  const SEE = [{ g: 'hikae', x: 4.64, z: 2.30, y: .85, t: '日誌を読む', r: 1.45, see: count }, { g: 'shoko', x: -8.30, z: 8.55, y: .80, t: '話しかける', r: 1.45, see: () => JAR[jar++ % JAR.length] }];
  SEE[0].run = () => Senseki.open(); SEE[1].run = () => done.teien ? Mise.open() : say(JAR[jar++ % JAR.length], 5); SEE.push(...Yoru.see(S.oka), Seki.SEE, ...Kiroku.see, ...Hyo.see, Pan.see, { g: 'kunren', x: 12.10, z: -7.35, y: 1.10, by: -.12, t: '話しかける', r: 1.9, r1: 1.5, nin: 1, see: 1, on: Ningyo.on, run: Ningyo.talk });
  let near = null, job = null, gt = 0; const live = s => World.open(s.g) && (!s.on || s.on());
  const solids = () => { const L = []; each((s, g) => { if (s.ok || done[g]) L.push([s.x, s.z, KIND[s.k][2]]); }); return L; };
  function start(s) { if (s.nin) { const b = People.beside(s, [1.25, 1.45, 1.65], 1.05, 3); if (b) return Bag.go(b.x, b.z, () => { me.nod = .5; s.run(); }, 0, .5); } if (s.see) return Bag.go(s.x, s.z, () => { me.nod = .5; Sound.patter(0, .8); if (s.run) return s.run(); say(s.see(), 5); }, .55, s.r1 || 1.4); if (job || s.ok || !todo(s.g)) return; Bag.go(s.x, s.z, () => { job = { s, t: 0, n: 0 }; }, s.k === 8 ? .95 : .55, s.k === 8 ? 1.4 : .95); }
  function step(dt) {
    each(s => { if (s.t < 9) s.t += dt; }); if (job) {
      const j = job, s = j.s; j.t += dt; me.h = Math.atan2(s.z - me.z, s.x - me.x); if (j.t > .15 + j.n * .42 && j.n < 3) { j.n++; me.nod = .36; Sound.fit(); buzz(8); puffs.push({ x: s.x + (rnd() - .5) * .3, y: s.y + .15, z: s.z + (rnd() - .5) * .3, t: 0, r: .26, s: rnd() }); }
      if (j.t > 1.45) { job = null; finish(s); }
    }
    if ((gt -= dt) < 0) { gt = .12; near = null; const here = areaAt(me.x, me.z); if (!job && !carry.length) for (const g in S) if (todo(g)) for (const s of S[g]) if (!s.ok) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < (s.up ? 1.45 : s.k === 8 ? 1.75 : 1.25) && (!near || d < near.d) && (areaAt(s.x, s.z) === here || Nav.sight(me.x, me.z, s.x, s.z))) near = { d, s }; } if (!near && !job && !Kiroku.busy && !Hyo.busy && done.entaku) for (const s of SEE) if ((sayT <= 0 || s.now) && live(s)) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < s.r && (!near || d < near.d)) near = { d, s }; } }
  }
  function finish(s) {
    s.ok = 1; s.t = 0; Sound.put(); buzz([10, 30, 14]); World.spread(s.x, s.z, 2.7); for (let i = 0; i < 3; i++) puffs.push({ x: s.x + (rnd() - .5) * .5, y: s.y + .1 + i * .15, z: s.z + (rnd() - .5) * .5, t: -i * .05, r: .34, s: rnd() }); People.settle(); const n = left(s.g); icons(); setTimeout(() => Sound.flower(0), 160);
    if (n) say(n === 1 ? 'あと、ひとつ' : `あと、${['', '', 'ふたつ', 'みっつ', 'よっつ'][n]}`, 2.4); else setTimeout(() => clear(s.g), 700); save(); if (s.k === 9) World.spread(s.x, s.z, 1.2);
  }
  function all(g) { for (const s of S[g] || []) if (!s.ok) { s.ok = 1; s.t = 0; } People.settle(); clear(g); }
  function tap(sx, sy) { let b = null, m = 9; for (const g in S) if (todo(g)) for (const s of S[g]) if (!s.ok) { const d = Math.hypot(sx - dot(s.x, s.y + .15, s.z, RT), sy - dot(s.x, s.y + .15, s.z, UP)); if (d < (s.k === 8 ? .90 : .55) && d < m) { m = d; b = s; } } if (!b) for (const s of SEE) if (live(s) && Math.hypot(sx - dot(s.x, s.y, s.z, RT), sy - dot(s.x, s.y, s.z, UP)) < .60) b = s; if (b) start(b); return !!b; }
  function sprites(spr) { each((s, g) => { if (!seen(g)) return; const o = s.ok || done[g]; if (s.k === 8) return Ningyo.sprites(spr, s, o); const q = s.t < .5 ? back(s.t / .5) : 1, w = job && job.s === s && !calm ? Math.sin(T * 38) * .02 : 0; spr('t' + (s.k * 2 + (o ? 1 : 0)), s.x, s.y, s.z, { x: q, y: q, r: w, k: o ? 1 : 0, bias: s.up ? -.10 : o ? 0 : -.05 }); }); }
  function shadows(shade) { each((s, g) => { if (World.open(g) && !s.up) shade(s.x, s.z, s.k === 8 && !s.ok ? .55 : .26, s.ok ? s.k === 8 ? .85 : .45 : .10, .8); }); }
  function effects(F) { // まだの所は、きらりと光る。灯りのついた物は、ぼうっと明るい
    if ((done.senko || S.senko[0].ok) && Math.hypot(me.x, me.z) < 11) { const s = S.senko[0], y = s.y + .50; fx(F, 13, dot(s.x, y, s.z, RT), dot(s.x, y, s.z, UP) + .82, .42, .84, dot(s.x, y + .1, s.z, FW) - .7, [1]); } // お線香のけむり
    each((s, g) => { if (!seen(g)) return; if (!s.ok && todo(g)) for (let i = 0; i < 3; i++) { const a = i * 2.1 + s.x; fx(F, 14, dot(s.x, s.y + .28, s.z, RT) + Math.cos(a) * .26, dot(s.x, s.y + .28, s.z, UP) + Math.sin(a) * .20, .09, .09, dot(s.x, s.y + .3, s.z, FW) - .4, [(i * .33 + s.z) % 1]); } const y = s.k === 1 ? 1.24 : s.k === 3 ? .76 : s.k === 0 ? .46 : s.k === 9 ? .50 : 0; if (y && (s.ok || done[g]) && !Yoru.off(s)) fx(F, 1, dot(s.x, s.y + y, s.z, RT), dot(s.x, s.y + y, s.z, UP), s.up ? .26 : .42, s.up ? .26 : .42, dot(s.x, s.y + y, s.z, FW) - .3, [s.x, 0]); if (s.k === 8) Ningyo.effects(F, s, s.ok || done[g]); });
  }
  const goal = g => { const s = S[g].filter(s => !s.ok).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; return s ? { t: KIND[s.k][1], x: s.x, y: s.up ? s.y + .55 : .75, z: s.z } : null; };
  const pack = () => Object.fromEntries(Object.entries(S).map(([g, L]) => [g, L.map(s => s.ok).join('')])), load = o => { for (const g in S) S[g].forEach((s, i) => { s.ok = +(o?.[g]?.[i] || 0) || (done[g] ? 1 : 0); s.t = 9; }); };
  return { S, SEE, KIND, at: s => !!job && job.s === s, each, todo, left, solids, start, step, tap, sprites, shadows, effects, goal, all, pack, load, count, stop() { job = null; Kiroku.stop(); Hyo.stop(); }, get near() { return near; }, get busy() { return !!job || Kiroku.busy || Hyo.busy; } };
})();
