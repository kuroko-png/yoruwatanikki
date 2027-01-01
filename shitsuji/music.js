// 曲：2曲。設定（音のボタン）で選べる
//   seki＝「席がそろうまで（仮）」ニ長調・ゆっくりした三拍子／meguru＝「めぐる席（仮）」渡されたコード進行を土台にした四拍子・クリシェ入り
// 1音ずつの音（piano.mp3）を、楽譜どおりにその場で鳴らす（だから1回ごとに少しずつちがう）
const Music = (() => {
  // ── ピアノの音 ──  piano.mp3＝弦・ハンマー・響板の動きを計算して作った28音（作り方は 作る道具/game/piano.mjs）。[音（D4 から半音）, 0＝伴奏の弱い音 1＝ふしの音, 始まる秒, 長さ]
  const D4 = 293.66, ON = 0.10546, KEYS = [[-22,0,0.1,4.6],[-20,0,4.75998,4.6],[-19,0,9.41995,4.6],[-17,0,14.07993,4.6],[-15,0,18.73991,4.6],[-13,0,23.39989,4.6],[-12,0,28.05986,4.6],[-10,0,32.71984,3.7],[-8,0,36.47984,3.7],[-5,0,40.23984,3.7],[-3,0,43.99984,3.7],[-1,0,47.75984,3.7],[2,0,51.51984,3.7],[4,0,55.27984,3.7],[7,0,59.03984,3.7],[10,0,62.79984,3.7],[13,0,66.55984,3.7],[0,1,70.31984,5],[2,1,75.37984,3.9],[4,1,79.33984,5],[5,1,84.39984,3.9],[7,1,88.35984,3.9],[9,1,92.31984,3.9],[11,1,96.27984,3.9],[12,1,100.23984,5],[14,1,105.29984,3.9],[16,1,109.25984,3.9],[17,1,113.21984,3.9]];
  let file = null; const load = ab => { if (ab) file = Promise.resolve(ab); return file || (file = fetch(PIC + 'piano.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).catch(() => { file = null; return null; })); };
  const seki = (() => {
    // ── 楽譜 ──  和音＝[低い音, 中の音3つ]（D4 から半音いくつ）。ふし＝音の名前/拍
    // 和声の考え方（12/31 管理人の参考から、要素だけ）：ロ短調へ向かう F#7→Bm と、ト長調へ向かう D7→G を、かわるがわる置く。どちらも半音で寄りかかるだけで、ニ長調にはっきり終わらない。だから曲の終わりが、そのまま次の始まりへ流れこむ
    // 「A>B」＝3拍目で和音がかわる小節。B は [低い音（なければ null）, 半音で動く大事な音, もう1つ]
    const C = { D: [-12, -5, 2, 4], AC: [-13, -10, -5, 2], Bm: [-15, -8, -5, 0], FA: [-17, -8, -1, 2], G: [-19, -12, -3, 4], Gt: [-19, -12, -3, 0], DF: [-20, -12, -5, 2], Em: [-22, -15, -7, 0], As: [-17, -10, 0, -1], DC: [-14, -8, -5, 2], GB: [-15, -7, -3, 0], Gm: [-16, -7, 0, 2], DA: [-17, -8, 0, -1],
      AG: [-19, -10, -5, -1], Fm: [-20, -13, -5, 2], A7: [-17, -10, -7, -1], DM: [-12, -5, -1, 4], BD: [-11, -5, -3, 4], Eh: [-10, -3, 0, 5], FC: [-13, -8, -5, 2], Br: [-15, -8, -3, 0], D9: [-20, -12, -5, -2], Gn: [-19, -12, -4, 2], E9: [-22, -12, -7, 4], Cs: [-13, -7, -3, 2], Gs: [-18, -8, -3, 4],
      f7: [null, -4, -8], d7: [null, -2, 0], fa: [-16, -8, 2], as: [-17, -7, 2], da: [-17, -2, -8] };
    const ch = (g, z) => `D FC>f7 Br FA>d7 G DF Em As G AC>fa Bm D9 ${g} Gn Fm Bm>${z}`.split(' '); // 低い音は D C# B A G F# E A と下りて、後半は A#→B・F#→G と半音で上がる
    const SONG = {
      intro: { c: ['G', 'DF', 'E9', 'As'], m: '| | | -/2 A4/1' },
      a: { c: ch('G', 'as'), m: 'D5/2 C#5/1 | A4/2 E4/1 | F#4/1 A4/1 D5/1 | C#5/2 C5/1 | B4/2 A4/1 | F#4/2 D4/1 | G4/1.5 F#4/.5 E4/1 | E4/2 A4/1 | D5/2 C#5/1 | A4/1.5 B4/.5 C#5/1 | D5/1 E5/1 F#5/1 | E5/2 D5/1 | B4/2 D5/1 | Bb4/2 D5/1 | A4/1 F#4/1 E4/1 | D4/3' },
      a2: { c: ch('Gt', 'da'), m: 'D5/1.5 E5/.5 C#5/1 | A4/2 F#4/.5 E4/.5 | F#4/.5 A4/.5 B4/1 D5/1 | C#5/2 A4/1 | B4/1 D5/1 A4/1 | F#4/2 A4/1 | G4/1 B4/.5 A4/.5 G4/1 | E4/2 A4/1 | D5/1.5 E5/.5 F#5/1 | E5/1.5 D5/.5 C#5/1 | D5/1 F#5/2 | E5/1 D5/2 | G5/2 F#5/1 | D5/1.5 Bb4/.5 G4/1 | F#4/1 A4/1 C#5/1 | D5/3' },
      b: { c: 'E9 AG DF Bm Em A7 DM DC GB Cs Fm BD Eh Gm DA As'.split(' '), m: '-/1 B4/1 D5/1 | E5/2 C#5/1 | C#5/1.5 B4/.5 A4/1 | D5/2 B4/1 | G4/1 B4/1 D5/1 | C#5/2 B4/1 | A4/3 | -/1 A4/1 C5/1 | B4/1 D5/1 G5/1 | F#5/1 E5/2 | E5/1 C#5/1 A4/1 | B4/1 D#5/1 F#5/1 | E5/2 D5/1 | D5/1 Bb4/2 | A4/2 F#4/1 | G4/1 E4/1 A4/1' },
      end: { c: ['GB', 'Gm', 'DA', 'Gs', 'G', 'D9'], m: 'B4/2 D5/1 | Bb4/2 D5/1 | A4/1 F#4/1 E4/1 | D4/3 | -/1 A4/1 B4/1 | F#4/3' }, // 低い音が B B♭ A G# G F# と半音ずつ下りて、次の回の G へ
    }; SONG.a3 = { c: ch('G', 'da'), m: SONG.a.m };
    const NM = { C: -2, D: 0, E: 2, F: 3, G: 5, A: 7, B: 9 }, num = s => NM[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12 * (+s.at(-1) - 4);
    // 伴奏の形：[拍, 何番目の音, 強さ]
    const PAT = { harp: [[0, 0, .50], [1, 1, .30], [1.5, 2, .27], [2, 3, .30]], flow: [[0, 0, .50], [.5, 1, .25], [1, 2, .29], [1.5, 3, .27], [2, 2, .25], [2.5, 1, .22]], rest: [[0, 0, .46], [.06, 1, .26], [1.5, 2, .22], [1.56, 3, .22]] };
    // 1回ぶん（約3分20秒）を、音の一覧にする。k＝何回目か。2回目からは、ふしの下に和声の音を足したり、伴奏の形を変えたりする
    function pass(k, rnd = Math.random, order = [['intro', 'flow'], ['a', 'harp'], ['a2', 'flow'], ['b', 'flow'], ['a3', 'rest'], ['end', 'rest']]) {
      const E = [], beat = .90, odd = k % 2; let t = 0;
      order.forEach(([s, p0], si) => {
        const { c, m } = SONG[s], M = m.split('|');
        c.forEach((cn, bi) => {
          const [c1, c2] = cn.split('>'), tones = C[c1], alt = c2 ? C[c2] : null, pc = (x, y) => { const d = Math.abs(x - y) % 12; return Math.min(d, 12 - d); }, cut = x => alt && (alt[0] !== null && x === tones[0] || alt.some(y => y !== null && pc(x, y) === 1)), sus = tones[2] - tones[3] === 1, last = bi === c.length - 1, b = beat * (bi % 8 === 7 ? 1.05 : 1) * (s === 'end' ? 1.05 + .05 * bi : 1), swell = 1 + .14 * Math.sin(Math.PI * ((bi % 8) + .5) / 8), quiet = si === 4 && bi < 8 ? .86 : s === 'end' ? .84 - .05 * bi : 1;
          const p = si === 4 && bi >= 8 ? 'harp' : odd && s === 'a' && si === 1 ? 'rest' : odd && s === 'b' && bi < 8 ? 'harp' : p0;
          for (let [q, i, v] of PAT[p]) { if (s === 'end' && last && q > 1.6 || alt && q >= 2) continue; if (sus) { if (p === 'flow') i = q === 1.5 ? 1 : q === 2 ? 3 : i; if (p === 'rest' && i === 3) q = 2.1; } // 吊った音（レ→ド#）は、重ねずに順に鳴らす
            E.push({ t: t + q * b + rnd() * .014, n: tones[i], v: v * swell * quiet * (.92 + .16 * rnd()), off: sus && i === 2 ? t + (p === 'rest' ? 2.1 : 2) * b : cut(tones[i]) ? t + 2 * b + .04 : t + 3 * b + .16, k: i ? 'in' : 'low', lay: p === 'flow' && q % 1 ? 1 : 0 }); }
          if (alt) alt.forEach((n, i) => { if (n !== null && (i < 2 || p !== 'rest')) E.push({ t: t + [2, 2.02, 2.5][i] * b + rnd() * .014, n, v: [.36, .30, .23][i] * swell * quiet * (.92 + .16 * rnd()), off: t + 3 * b + .10, k: i ? 'in' : 'low', lay: 0 }); });
          let q = 0; for (const w of M[bi].trim().split(/\s+/).filter(Boolean)) {
            const [nm, d] = w.split('/'), L = +d; if (nm !== '-') { const n = num(nm), v = (.66 + .10 * Math.min(1, Math.max(0, (n - 4) / 12)) + (q === 0 ? .05 : 0)) * swell * quiet * (.95 + .1 * rnd()), at = t + q * b + .018 + rnd() * .016; E.push({ t: at, n, v, off: t + (q + L) * b + (last ? 1.6 : .22), k: 'mel' });
              if ((odd && si !== 4 || s === 'a2' && bi >= 8) && L >= 1 && q % 1 === 0) { const now = alt ? q >= 2 ? [...tones.filter(x => !cut(x)), ...alt.filter(x => x !== null)] : L > 2 - q ? tones.filter(x => !cut(x)) : tones : tones, u = (sus ? [tones[1]] : now.slice(1)).flatMap(x => [x, x + 12]).filter(x => n - x >= 3 && n - x <= 9 && !now.some(y => Math.abs(x - y) === 1)).sort((x, y) => y - x)[0]; if (u !== undefined) E.push({ t: at + .02, n: u, v: v * .42, off: t + (q + L) * b + .2, k: 'mel' }); } }
            q += L;
          }
          t += 3 * b;
        });
      });
      return { E: E.sort((x, y) => x.t - y.t), len: t + .1 };
    }
    return { name: '席がそろうまで', C, SONG, pass };
  })();
  const meguru = (() => {
    // ── 楽譜 ──  変ロ短調・四拍子。管理人が渡した進行をそのまま土台にする（G♭maj7→F7→B♭m7→D♭7 をめぐり、対照部は E♭m7→A♭→D♭maj7→B♭m7）。ふし・伴奏の形・和音の重ね方・つなぎは、自作
    // 和音＝[低い音, 5度, 中の音3つ, （3拍目で動く音：何番目, どこへ）]（D4 から半音いくつ）
    const C = { Gb: [-20, -13, -4, -1, 3], F: [-21, -9, -5, -1, 1, 3, -2], Bb: [-16, -9, -6, -1, 3], Db: [-13, -6, -3, 1, 4, 4, 3], Dn: [-13, -6, -3, 1, 3], Eb: [-23, -16, -8, -1, 3], Ab: [-18, -11, -8, -1, 3, 3, -2], DM: [-13, -6, -9, -2, 1],
      // クリシェ＝和音はそのまま、中の1音だけが半音ずつ下りる。L＝[拍, 音]、off＝あいだに鳴らす音
      BbL: { low: -16, L: [[0, -4], [1, -5], [2, -6], [3, -7]], off: [-1, 3] }, // B♭m → B♭m(maj7) → B♭m7 → B♭m6（シ♭ ラ ラ♭ ソ）
      DbL: { low: -13, L: [[0, -8], [2, -9]], off: [-3, 1] }, // つづけて ソ♭ → ファ
      DML: { low: -13, L: [[0, -1], [1, -2], [2, -3], [3, -4]], off: [-9, -6] }, // D♭ → D♭maj7 → D♭7 → D♭6（レ♭ ド ド♭ シ♭）
      m1: { low: -16, L: [[0, -4]], off: [-1, 3] }, m2: { low: -16, L: [[0, -5]], off: [-1, 3] }, m3: { low: -16, L: [[0, -6]], off: [-1, 3] }, m4: { low: -16, L: [[0, -7]], off: [-1, 3] } };
    const loop = 'Gb F Bb Db'.split(' '), turn = 'Eb Ab DM Bb'.split(' ');
    const SONG = {
      intro: { c: loop, m: '| | | ' },
      a: { c: ['Gb', 'F', 'BbL', 'DbL', ...loop], m: '-/1 F4/1 Bb4/1 Db5/1 | C5/3 A4/1 | Db5/3 Bb4/1 | Gb4/2 F4/2 | -/1 F4/1 Bb4/1 F5/1 | Eb5/1.5 Db5/.5 C5/2 | Db5/1 C5/1 Bb4/1 F4/1 | Ab4/3 -/1' },
      a2: { c: [...loop, ...loop], m: '-/.5 F4/.5 Bb4/1 Db5/1.5 Eb5/.5 | C5/2 A4/1 C5/1 | Bb4/1.5 C5/.5 Db5/1 F5/1 | Eb5/3 Db5/1 | Db5/2 Bb4/1 F5/1 | Gb5/1 F5/1 Eb5/1 C5/1 | Db5/2.5 C5/.5 Ab4/1 | Ab4/1 Bb4/1 F4/2' },
      b: { c: ['Eb', 'Ab', 'DML', 'Bb', ...turn], m: '-/.5 Gb4/.5 Bb4/1 Db5/1 F5/1 | F5/1.5 Eb5/.5 C5/2 | C5/1 Ab4/1 F4/2 | Ab4/1 Bb4/1 Db5/2 | -/.5 Gb4/.5 Bb4/1 Db5/1 Eb5/1 | F5/2 Eb5/1 C5/1 | Eb5/1.5 C5/.5 Ab4/2 | Db5/2 C5/1 Bb4/1' },
      a3: { c: ['Gb', 'F', 'BbL', 'DbL', ...loop], m: '-/1 F4/1 Bb4/1 Db5/1 | C5/3 A4/1 | Db5/3 Bb4/1 | Gb4/2 F4/2 | Db5/2 Bb4/1 F5/1 | Gb5/1 F5/1 Eb5/1 C5/1 | Db5/2.5 C5/.5 Ab4/1 | Bb4/1 Ab4/3' },
      mid: { c: ['m1', 'm2', 'm3', 'm4'], m: 'Bb4/2 F5/2 | A4/2 F5/2 | Ab4/2 F5/2 | G4/2 Db5/2' }, // 間奏：1小節に半音ずつ、ゆっくり下りるクリシェ。最後のソが、次の E♭m7 のソ♭へ
      end: { c: ['Gb', 'F', 'BbL', 'DbL'], m: 'Db5/2 Bb4/2 | A4/4 | Db5/4 | Ab4/4' }, // D♭7 のまま終わって、頭の G♭ へつながる
    };
    const NM = { C: -2, D: 0, E: 2, F: 3, G: 5, A: 7, B: 9 }, num = s => NM[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12 * (+s.at(-1) - 4);
    // 伴奏の形：[拍, 何番目の音, 強さ]（.56＝ほんの少しはねる）
    const PAT = { bare: [[0, 0, .48], [1, 2, .22], [1.05, 3, .21], [1.10, 4, .21], [2.56, 1, .20]], wave: [[0, 0, .50], [.56, 1, .24], [1, 2, .26], [1.56, 3, .24], [2, 4, .27], [2.56, 2, .20], [3, 3, .22]], sway: [[0, 0, .52], [1, 2, .25], [1.03, 3, .24], [1.06, 4, .24], [1.56, 1, .22], [2.56, 1, .24], [3, 2, .19], [3.03, 4, .18]] };
    function pass(k, rnd = Math.random) {
      const E = [], beat = .82, odd = k % 2, order = [['intro', 'bare'], ['a', 'wave'], ['a2', 'sway'], ['b', 'wave'], ['a3', 'sway'], ['mid', 'bare'], ['b', 'sway'], ['a2', 'wave'], ['end', 'bare']]; let t = 0;
      order.forEach(([s, p0], si) => {
        const { c, m } = SONG[s], M = m.split('|');
        c.forEach((cn, bi) => {
          const X = C[cn], cl = X.L ? X : null, tones = cl ? [cl.low, ...cl.off] : X.slice(0, 5), mv = X.length > 5 ? [X[5], X[6]] : null, last = s === 'end' && bi === c.length - 1, b = beat * (bi % 8 === 7 ? 1.03 : 1) * (s === 'end' ? 1 + .03 * bi : 1), len = c.length, swell = 1 + .13 * Math.sin(Math.PI * (bi + .5) / len), quiet = s === 'intro' ? .82 : s === 'mid' ? .78 : s === 'end' ? .84 - .05 * bi : si === 6 ? 1.05 : 1, p = odd && s === 'a' ? 'sway' : odd && s === 'a3' ? 'wave' : p0;
          const end = t + 4 * b + .14, cut = i => mv && i === mv[0] ? t + 2 * b + .03 : end; let moved = false;
          if (cl) { // クリシェの小節：下りていく音を少しだけ前に出して、つなげて弾く
            const add = (q, n, v, off, kk) => E.push({ t: t + q * b + rnd() * .012, n, v: v * swell * quiet * (.94 + .12 * rnd()), off, k: kk, lay: 0 }); add(0, cl.low, .48, end, 'low');
            cl.L.forEach(([q, n], i) => add(q + .01, n, cl.L.length > 1 ? .37 : .30, i + 1 < cl.L.length ? t + (cl.L[i + 1][0] + .02) * b : end, 'in')); const few = p === 'bare'; for (const [q, i] of few ? [[1, 0], [1.56, 1], [3, 0]] : [[.56, 0], [1.56, 1], [2.56, 0], [3.56, 1]]) add(q, cl.off[i], few ? .20 : .19, end, 'in'); }
          else for (const [q, i, v] of PAT[p]) { let n = tones[i]; if (mv && i === mv[0] && q >= 1.99) { n = mv[1]; if (moved) continue; moved = true; }
            E.push({ t: t + q * b + rnd() * .014, n, v: v * swell * quiet * (.92 + .16 * rnd()), off: q < 1.99 ? cut(i) : end, k: i ? 'in' : 'low', lay: p === 'wave' && q % 1 ? 1 : 0 }); }
          if (mv && !moved) E.push({ t: t + 2 * b + rnd() * .012, n: mv[1], v: .25 * swell * quiet, off: end, k: 'in', lay: 0 }); // 和音の中の1つだけが、半音でとける
          if (s === 'b' && bi === 7) E.push({ t: t + 3 * b, n: -18, v: .34 * quiet, off: end, k: 'low', lay: 0 }); // 低い音が B♭→A♭→G♭ と下りて、めぐりへもどる
          let q = 0; for (const w of (M[bi] || '').trim().split(/\s+/).filter(Boolean)) {
            const [nm, d] = w.split('/'), L = +d; if (nm !== '-') { const n = num(nm), sw = q % 1 === .5 ? .06 : 0, v = (.64 + .10 * Math.min(1, Math.max(0, (n - 4) / 12)) + (q === 0 ? .04 : 0)) * swell * quiet * (.95 + .1 * rnd()), at = t + (q + sw) * b + .018 + rnd() * .016; E.push({ t: at, n, v, off: t + (q + L) * b + (last ? 1.2 : .20), k: 'mel' });
              if (!cl && (si === 6 || odd && si > 1 && s !== 'mid') && L >= 1 && q % 1 === 0) { const now = tones.map((x, i) => mv && i === mv[0] && q >= 2 ? mv[1] : x), bad = mv && q < 2 && L > 2 - q ? [mv[1]] : [], u = now.slice(1).flatMap(x => [x, x + 12]).filter(x => n - x >= 3 && n - x <= 9 && !(mv && x % 12 === tones[mv[0]] % 12 && q < 2 && L > 2 - q) && ![...now, ...bad].some(y => Math.abs(x - y) === 1 || Math.abs(x - y) === 13)).sort((x, y) => y - x)[0]; if (u !== undefined) E.push({ t: at + .02, n: u, v: v * .42, off: t + (q + L) * b + .18, k: 'mel' }); } }
            q += L;
          }
          t += 4 * b;
        });
      });
      for (const e of E) e.n += 1; // 譜面は変ロ短調のまま書いてある。鳴らす時に半音上げて、効果音（ニ長調）とそろえる
      return { E: E.sort((x, y) => x.t - y.t), len: t + .1 };
    }
    return { name: 'めぐる席', C, SONG, pass };
  })();
  const SONGS = { seki, meguru }, MORE = { owari: { pass: (k, r) => k ? { E: [], len: 60 } : seki.pass(0, r, [['intro', 'flow'], ['a', 'harp'], ['a2', 'flow'], ['end', 'rest']]) } }; // owari＝エンディング用に、みじかくした1回（約2分）。そのあとは、波の音だけ
  // ── 鳴らす ──  dest＝出口・hall＝石の広間のひびき
  function player(ac, dest, hall) {
    const bus = ac.createGain(), warm = ac.createBiquadFilter(), wet = ac.createGain(), room = ac.createConvolver(), rg = ac.createGain(); const LEVEL = .44;
    { // ピアノのまわりの小さな部屋：左右でちがう短いひびき
      const n = ac.sampleRate * .5 | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; l += ((Math.random() * 2 - 1) - l) * (.42 * Math.exp(-t * 5) + .06); d[i] = t < .004 ? 0 : l * Math.exp(-t * 11); } } room.buffer = ir; }
    warm.type = 'lowpass'; warm.frequency.value = 5200; warm.Q.value = .4; wet.gain.value = .34; rg.gain.value = .55; bus.gain.value = 0; bus.connect(warm); warm.connect(dest); warm.connect(wet); wet.connect(hall); warm.connect(room); room.connect(rg); rg.connect(dest);
    let P = null, k = 0, i = 0, t0 = 0, hush = 0, lit = 0, tape = null, shift = 0, song = seki, voice = ac.createGain(); voice.connect(bus); // voice＝いまの曲だけの通り道（曲をかえる時に、前の曲だけ消す）
    const ready = (async () => { const ab = await load(); if (!ab) return; const b = await new Promise((ok, ng) => { const p = ac.decodeAudioData(ab.slice(0), ok, ng); p?.catch?.(ng); }), d = b.getChannelData(0), n = b.sampleRate * .6 | 0; let m = 0, j = 0; for (let q = 0; q < n * 1.6; q++) m = Math.max(m, Math.abs(d[q])); while (j < n && Math.abs(d[j]) < m * .12) j++; shift = Math.max(-.02, Math.min(.12, j / b.sampleRate - ON)); tape = b; })().catch(() => { });
    function note(e, t) { // いちばん近い音を選んで鳴らす。離す時は、フェルトが弦を止めるように消える
      const L = e.k === 'mel' && e.v > .42 ? 1 : 0; let b = null, q = 99; for (const s of KEYS) { const d = Math.abs(s[0] - e.n) + (s[1] === L ? 0 : 1.6); if (d < q) { q = d; b = s; } } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(), r = 2 ** ((e.n - b[0]) / 12);
      s.buffer = tape; s.playbackRate.value = r; f.type = 'lowpass'; f.frequency.value = 1500 + 6500 * e.v; f.Q.value = .3; g.gain.setValueAtTime(e.v * (e.lay ? .4 + .6 * lit : 1) * .5, t); const off = t + e.off - e.t; g.gain.setTargetAtTime(0, off, e.n < -10 ? .16 : .11); if (p.pan) p.pan.value = Math.max(-.4, Math.min(.4, e.n / 55)); s.connect(f); f.connect(g); g.connect(p); p.connect(voice); s.start(t, b[2] + shift, b[3]); s.stop(off + 1); s.onended = () => p.disconnect();
    }
    return { bus, ready, from(n) { k = n; P = null; }, get k() { return k; }, get len() { return P?.len; }, // 毎こま呼ぶ。少し先の音まで予約する
      tick(t, s = {}) {
        if (!tape) return; lit += ((s.lit || 0) - lit) * .02;
        if (hush) { if (t < hush) return; hush = 0; P = null; } if (!P) { P = song.pass(k); i = 0; t0 = t + (k ? .6 : 1.6); bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(LEVEL, t, .5); }
        if (i < P.E.length && t0 + P.E[i].t < t - .12) t0 = t - P.E[i].t + .05; // 画面が止まっていた時は、続きから
        while (i < P.E.length && t0 + P.E[i].t < t + .30) { const e = P.E[i++], at = Math.max(t, t0 + e.t); note(e, at); } if (i >= P.E.length && t > t0 + P.len) { k++; P = null; }
      },
      pick(id, t) { const s = SONGS[id] || MORE[id]; if (!s || s === song) return; song = s; k = 0; P = null; voice.gain.setTargetAtTime(0, t, .22); voice = ac.createGain(); voice.connect(bus); }, // 曲をかえる：前の曲はすっと消えて、新しい曲が頭から
      rest(t, sec) { hush = t + sec; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(0, t, .28); }, // 短い曲（全部直した時・庭が戻った時）の間は休む
      dip(t, sec, v) { if (hush) return; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(LEVEL * v, t, .12); bus.gain.setTargetAtTime(LEVEL, t + sec, .7); } };
  }
  return { load, player, SONGS, KEYS, pass: seki.pass, C: seki.C, SONG: seki.SONG };
})();
