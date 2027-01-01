// 大講堂の勝者の記録（5分に1つずつ光が消えて、人形が書き替える）・小壺商人のバザー・戦闘人形との会話（12/31 管理人）
// 「勝者の記録」「小壺商人のバザー」「マーク」は神攻略wiki で確かめた名前。値段と品ぞろえは仮のもの
'use strict';
let mark_ = 0; // 持っているマーク
// ── 勝者の記録 ──
const Kiroku = (() => {
  const SPOT = [[-1.55, 8.0], [1.45, 8.5], [-1.35, 12.4], [1.55, 13.6], [-1.45, 16.6], [1.40, 17.3]], EVERY = 5 * 60e3 /* 1つ消えるまで（1/1 管理人「1つ5分で」。前は6時間に3つ） */, PAY = 100, LV = [0, 0, 0, 0, 0, 0]; // LV＝光の強さ（絵だけ。0＝灰色）
  let rec = [], next = 0, job = null, used = 0, wrote = [0, 0, 0, 0, 0, 0]; /* wrote＝書いた時刻 */ // rec＝[古いか, 夜の王, 夜渡り…]、used＝もう書いた自分の戦績（createdAt）
  const make = () => { const r = Senseki.runs().filter(r => r.result === 'win' && r.createdAt > used).pop(); if (r) { used = r.createdAt; return [0, Senseki.LORD.indexOf(r.lordId), Senseki.ID[r.charId], ...(r.party === 'solo' ? [] : (r.mates || []).map(m => Senseki.ID[m]).filter(m => m))].slice(0, 5); } const L = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], o = [0, rnd() * Tales.BOSS.length | 0]; for (let i = 0; i < 3; i++) o.push(L.splice(rnd() * L.length | 0, 1)[0]); return o; };
  const text = r => `${r.slice(2).map(k => People.WHO[k].n).join('・')}が、『${Tales.BOSS[r[1]]}』を討った`, old = () => rec.filter(r => r[0]).length, on = () => !!done.hama;
  function fade(n) { const q = SPOT.map(rnd), L = rec.map((r, i) => r[0] ? -1 : i).filter(i => i >= 0).sort((a, b) => wrote[a] - wrote[b] || q[a] - q[b]); for (const i of L.slice(0, n)) rec[i][0] = 1; } // 古く書いた記録から、光が消える
  function step(dt) {
    if (!on()) return; const now = Date.now(); if (!rec.length) { rec = SPOT.map(() => { const L = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], o = [0, rnd() * Tales.BOSS.length | 0]; for (let i = 0; i < 3; i++) o.push(L.splice(rnd() * L.length | 0, 1)[0]); return o; }); fade(3); next = now + EVERY; save(); }
    if (next > now + EVERY) next = now + EVERY; /* 前の版（6時間）の続き */ if (now >= next) { const n = 1 + Math.floor((now - next) / EVERY), o = old(); fade(n); next += n * EVERY; if (old() !== o) save(); } SPOT.forEach((s, i) => { LV[i] += ((rec[i][0] ? 0 : 1) - LV[i]) * (1 - Math.exp(-dt * 2.4)); });
    if (room === 'hall' && old() && !told.kiroku && sayT <= 0) once('kiroku', '記録の光が消えて、灰色になっているようだ', 5);
    if (job) { const j = job; j.t += dt; me.h = Math.atan2(SPOT[j.i][1] - me.z, SPOT[j.i][0] - me.x); if (j.t > .15 + j.n * .30 && j.n < 5) { j.n++; me.nod = .26; Sound.patter(0, .7); const [x, z] = SPOT[j.i]; puffs.push({ x: x + (rnd() - .5) * .3, y: .35, z: z + (rnd() - .5) * .2, t: 0, r: .16, s: rnd() }); } if (j.t > 1.8) { job = null; write(j.i); } }
  }
  function write(i) { rec[i] = make(); wrote[i] = Date.now(); mark_ += PAY; tally.rec = (tally.rec || 0) + 1; Sound.put(); buzz([10, 30, 14]); say(`${text(rec[i])}。マークを${PAY}もらった`, 5.5); if (!told.mark) { told.mark = 1; setTimeout(() => { if (mode === 'play' && !People.chat) say('マークは、小壺商人のバザーで使える', 4.5); }, 5800); } save(); }
  const see = SPOT.map(([x, z], i) => ({ g: 'hama', x, z, y: .32, r: 1.25, now: 1, on: () => on() && !!rec[i], get t() { return rec[i]?.[0] ? '書き替える' : '読む'; }, see: 1, run() { if (rec[i][0]) job = { i, t: 0, n: 0 }; else { me.nod = .5; say(text(rec[i]), 5); } } }));
  function effects(F, fx) { if (!World.open('hama') || Math.hypot(me.x, me.z - 12) > 15) return; for (const [i, [x, z]] of SPOT.entries()) { const y = Nav.h(x, z) + .22, p = dot(x, y, z, RT), q = dot(x, y, z, UP), w = dot(x, y, z, FW), l = rec.length ? LV[i] : 1, a = .45 + .55 * l; if (l > .02) fx(F, 1, p, q, .62 * a, .46 * a, w - .5, [i * 1.7, 0, 1 - l]); for (let j = 0; j < 3; j++) { if (l < .3 + j * .2 && j) continue; const u = (T * .16 + j / 3 + i * .21) % 1; fx(F, 14, p + Math.sin(i * 3 + j * 2.4 + u * 2) * .42, q - .05 + u * .75, .055, .055, w - .9, [(j * .33 + i * .2) % 1]); } if (rec[i]?.[0]) for (let j = 0; j < 3; j++) { const b = j * 2.1 + i; fx(F, 14, p + Math.cos(b) * .30, q + .04 + Math.sin(b) * .18, .13, .13, w - .9, [(j * .33 + T * .1) % 1, 1]); } } }
  const goal = () => { if (!on() || !rec.length) return null; const L = SPOT.filter((s, i) => rec[i][0]).sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.z) - Math.hypot(b[0] - me.x, b[1] - me.z))[0]; return L ? { t: '勝者の記録を、書き替える', grp: 'kiroku', x: L[0], y: .9, z: L[1] } : null; };
  const ash = () => SPOT.flatMap(([x, z], i) => [x, z, rec.length ? 1 - LV[i] : 0, Nav.h(x, z)]); // 灰色のこさ（地面の絵の計算へ）
  return { SPOT, see, step, effects, ash, goal, old, text, on, stop() { job = null; }, get busy() { return !!job; }, get rec() { return rec; }, skip(h) { if (next) next -= h * 3600e3; }, pack: () => ({ r: rec, n: next, u: used, m: mark_, w: wrote }), load(o) { job = null; rec = Array.isArray(o?.r) && o.r.length === 6 ? o.r : []; next = o?.n || 0; used = o?.u || 0; mark_ = o?.m | 0; wrote = Array.isArray(o?.w) && o.w.length === 6 ? o.w : [0, 0, 0, 0, 0, 0]; rec.forEach((r, i) => LV[i] = r[0] ? 0 : 1); } };
})();
// ── 小壺商人のバザー ──
const Mise = (() => {
  const $ = i => document.getElementById(i), TANE = { n: '花の種', s: ['s1'] }, thing = id => id === 'tane' ? TANE : GOODS[id], pc = (id, h) => { const s = thing(id).s[0]; return Niwa.pic(s, h); };
  // ── 道具：足が速くなる油（ずっと・3段）と、時間をすすめる砂時計。砂時計は、勝者の記録にはきかない（きくと、マークで時間を買って、マークがふえつづけるため） ──
  const ABURA = [400, 800, 1200], FAST = [1, 1.15, 1.30, 1.45], SUNA = [{ n: '小さな砂時計', h: 3, p: 200 }, { n: '砂時計', h: 6, p: 400 }, { n: '大きな砂時計', h: 12, p: 600 }]; let lv = 0, own = [0, 0, 0], spin = null, undo = null, seen = new Set();
  // [品, 値段, この場所が片づいたら並ぶ, いくつ]
  const BUY = [['tane', 90, , 3], ['ho', 80], ['kai', 80, 'hama', 2], ['shige', 120], ['hana', 200], ['hon', 200, 'shoko'], ['hako', 250, 'kigae'], ['maru', 300], ['isu', 300, 'hama'], ['maki', 300, 'kunren'], ['shokudai', 350, 'shokudo'], ['toga', 400, 'mori'], ['toro', 400, 'oka'], ['shidare', 500, 'mori'], ['tsubo', 600]];
  const SWAP = [[0, 3, 'shige'], [1, 4, 'shidare'], [2, 3, 'hana'], [3, 3, 'tane', 3], [4, 4, 'maru'], ['nryu', 2, 'isu'], ['iwa', 3, 'toro']], SELL = { nmori: 60, nki: 60, nkare: 40, iwa: 30, nhana: 30, nshige: 30, nshida: 20, nryu: 30, nfune: 100, ho: 20, kai: 10, shige: 30, hana: 50, hon: 50, hako: 60, maru: 75, isu: 60, maki: 75, shokudai: 80, toro: 90, toga: 90, shidare: 90, tsubo: 150 }, FL = 10, SE = 5; // 花・片づけた物と交換／売る値段（買う値段の4分の1くらい）。交換でもらえる品は、花1本あたり22マークまで（これより高いと、砂時計とあわせてマークがふえつづける）。ここに書いていない物は売れない＝夜渡りにもらった品・浜辺の品・歯車
  const cost = id => id[0] === 'F' ? FL : id[0] === 'S' ? SE : SELL[id], stock_ = id => id[0] === 'F' ? Bag.flower[+id[1]] : id[0] === 'S' ? Bag.seed[+id[1]] : Niwa.count(id), name = id => id[0] === 'F' ? FLOWER[+id[1]] : id[0] === 'S' ? FLOWER[+id[1]] + 'の種' : GOODS[id].n, face = id => id[0] === 'F' ? Niwa.pic('k' + id[1], 46) : id[0] === 'S' ? Niwa.pic('s' + id[1], 40) : pc(id, 46), LIST = [...FLOWER.flatMap((f, i) => ['F' + i]), ...FLOWER.map((f, i) => 'S' + i), ...Object.keys(SELL)];
  const HI = ['小壺商人は、荷物をひろげてみせた', '壺の中から、こつこつと音がする。……いらっしゃい、のようだ', '小壺商人は、木の体をめずらしそうに見ているようだ', '人形が手をふると、壺もすこしゆれた', '小壺商人は、花の絵の額をだいじにしているようだ'], OK = ['小壺商人は、うれしそうにゆれた', '壺の中で、マークがちゃりんと鳴った', '小壺商人は、ていねいに包んでくれた', '……まいど、と聞こえた気がする'], NO = 'まだ、足りないようだ';
  let tab = 'buy', msg = '', n = 0, open_ = false; const gain = (id, c = 1) => { if (id === 'tane') for (let i = 0; i < c; i++) Bag.seed[rnd() * 5 | 0]++; else for (let i = 0; i < c; i++) Niwa.add(id); };
  const have = a => typeof a === 'number' ? Bag.flower[a] : Niwa.count(a), nm = a => typeof a === 'number' ? FLOWER[a] : GOODS[a].n, img = a => typeof a === 'number' ? Niwa.pic('k' + a, 34) : pc(a, 34), M = v => `<i class="mk" aria-hidden="true"></i>${v}`;
  function draw() {
    const box = $('mise').firstElementChild, y = box.querySelector('.list')?.scrollTop || 0; let h = '';
    if (tab === 'buy') h = `<div class="g">${BUY.filter(([, , g]) => !g || done[g]).map(([id, p, , c]) => `<button data-buy="${id}" ${mark_ < p ? 'class="no"' : ''} aria-label="${thing(id).n} ${p}マーク"><span>${pc(id, 46)}</span><small>${thing(id).n}${c ? '×' + c : ''}</small><b>${M(p)}</b></button>`).join('')}</div>`;
    if (tab === 'swap') h = `<div class="r">${SWAP.map(([a, c, id, k], i) => `<button data-swap="${i}" ${have(a) < c ? 'class="no"' : ''} aria-label="${nm(a)}${c}こを、${thing(id).n}と交換"><span>${img(a)}</span><small>${nm(a)}×${c}<br><i>もち ${have(a)}</i></small><em aria-hidden="true">→</em><span>${pc(id, 38)}</span><small>${thing(id).n}${k ? '×' + k : ''}</small></button>`).join('')}</div>`;
    if (tab === 'dogu') h = `<div class="d"><button data-abura ${lv > 2 ? 'class="full"' : mark_ < ABURA[lv] ? 'class="no"' : ''} aria-label="歯車の油 ${lv}段め${lv > 2 ? '' : ` ${ABURA[lv]}マーク`}"><span>${Niwa.pic('d3', 50)}</span><small>歯車の油<i class="lv" aria-hidden="true">${[0, 1, 2].map(i => `<i${i < lv ? ' class="on"' : ''}></i>`).join('')}</i><br><i>歩くのが、速くなる</i></small><b>${lv > 2 ? '十分' : M(ABURA[lv])}</b></button>${SUNA.map((s, i) => `<button data-suna="${i}" ${mark_ < s.p ? 'class="no"' : ''} aria-label="${s.n} ${s.p}マーク${own[i] ? ` ${own[i]}こ持っている` : ''}"><span>${Niwa.pic('d' + i, 50)}${own[i] ? `<i class="n">${own[i]}</i>` : ''}</span><small>${s.n}<br><i>${s.h}時間ぶん、育つ</i></small><b>${M(s.p)}</b></button>`).join('')}</div>`;
    if (tab === 'sell') { const L = LIST.filter(id => stock_(id) || seen.has(id)); h = L.length ? `<div class="g">${L.map(id => `<button data-sell="${id}" ${stock_(id) ? '' : 'class="no"'} aria-label="${name(id)}を、${cost(id)}マークで売る"><span>${face(id)}</span><i class="n">${stock_(id)}</i><small>${name(id)}</small><b>${M('+' + cost(id))}</b></button>`).join('')}</div>` : '<p class="none">売れる物は、まだないようだ</p>'; }
    box.innerHTML = `<button class="x" aria-label="とじる">×</button><h2>小壺商人のバザー<span class="have">${M(mark_)}</span></h2><div class="ms"><p class="msg" role="status">${msg}</p>${undo ? '<button data-undo>もどす</button>' : ''}</div><div class="tab">${[['buy', '買う'], ['dogu', '道具'], ['swap', '交換'], ['sell', '売る']].map(([k, t]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div><div class="list">${h}</div>`; box.querySelector('.list').scrollTop = y; for (const p of box.querySelectorAll('.msg,.none')) p.textContent = Kumi.fold(p.textContent, p, { mid: p.className === 'none' });
  }
  function open() { msg = HI[n++ % HI.length]; undo = null; seen.clear(); open_ = true; told.mise = 1; Bag.close(1); halt(); hold = null; showStick(); $('mise').hidden = false; document.body.classList.add('bagging'); Sound.patter(0, .8); draw(); }
  function close() { open_ = false; $('mise').hidden = true; document.body.classList.remove('bagging'); }
  const got = () => { msg = OK[n++ % OK.length]; Sound.pick(); buzz(8); save(); };
  $('mise').onclick = e => { const b = e.target.closest('button'), d = b?.dataset; Sound.start(); if (e.target === $('mise') || b?.className === 'x') return close(); if (!b) return; const back = undo; undo = null; if (d.tab) { tab = d.tab; seen.clear(); msg = tab === 'swap' ? '花や片づけた物と、交換できる' : tab === 'sell' ? 'さわると、ひとつ売る。夜渡りにもらった品は、売らない' : tab === 'dogu' ? '砂時計で、花や木が育つ。使うのは、持ち物から' : HI[n++ % HI.length]; Sound.patter(0, .6); $('mise').querySelector('.list').scrollTop = 0; }
    else if (d.buy) { const [id, p, , c] = BUY.find(x => x[0] === d.buy); if (mark_ < p) msg = NO; else { mark_ -= p; gain(id, c); got(); } } else if (d.swap) { const [a, c, id, k] = SWAP[+d.swap]; if (have(a) < c) msg = NO; else { if (typeof a === 'number') Bag.flower[a] -= c; else for (let i = 0; i < c; i++) Niwa.drop(a); gain(id, k); got(); } } else if (d.sell) { const id = d.sell, i = +id[1]; if (stock_(id)) { seen.add(id); const v = id[0] === 'F' ? Bag.flower[i]-- : id[0] === 'S' ? Bag.seed[i]-- : Niwa.drop(id); mark_ += cost(id); got(); msg = `${name(id)}を、${cost(id)}マークで売った`; undo = { id, i, v }; } else undo = back; }
    else if (d.undo !== undefined && back) { const { id, i, v } = back; mark_ -= cost(id); if (id[0] === 'F') Bag.flower[i]++; else if (id[0] === 'S') Bag.seed[i]++; else Niwa.add(id, v); Sound.pick(); msg = `${name(id)}を、手にもどした`; save(); }
    else if (d.abura !== undefined) { if (lv > 2) msg = 'もう、十分に速いようだ'; else if (mark_ < ABURA[lv]) msg = NO; else { mark_ -= ABURA[lv++]; got(); msg = lv > 2 ? '歯車が、なめらかにまわる。これで、いちばん速い' : '歯車に、油をさした。足が、軽くなったようだ'; } }
    else if (d.suna) { const i = +d.suna; if (mark_ < SUNA[i].p) msg = NO; else { mark_ -= SUNA[i].p; own[i]++; told.seed = 1; got(); } } draw(); };
  // ── 砂時計を使う：頭の上でひっくりかえすと、空がひとまわりして、時間がすすむ ──
  const later = h => { const a = Garden.soon(h), b = Niwa.soon(h), c = Hyo.soon(h), L = []; if (a) L.push(`花が${a}つ咲く`); if (b) L.push(`木が${b}本育つ`); if (c) L.push(`漂着物が${c}つかわく`); return L.length ? L : [Garden.wait() || Niwa.growing() ? 'まだ咲かないが、すこし育つ' : 'いまは、育てている物がないようだ']; };
  const shelf = () => own.some(x => x) ? `<h2>道具<small>　さわると、使う</small></h2><div class="row mono">${SUNA.map((s, i) => own[i] ? `<button data-suna="${i}" aria-label="${s.n} ${own[i]}こ">${Niwa.pic('d' + i, 46)}<b>${own[i]}</b><small>${s.n.replace('な', 'な<br>')}</small></button>` : '').join('')}</div>` : '';
  const ask = i => `<div class="ask">${Niwa.pic('d' + i, 92)}<p>${SUNA[i].n}を、ひっくりかえす？</p><p class="s"><small>${SUNA[i].h}時間ぶん、時間がすすむ</small></p>${later(SUNA[i].h).map(s => `<p class="s"><small>${s}</small></p>`).join('')}<div><button data-no>やめる</button><button data-go="${i}">使う</button></div></div>`;
  function use(i) { if (spin || !own[i] || People.chat || People.scene) return; own[i]--; halt(); me.path = []; spin = { i, t: 0, n: 0 }; Sound.swing(); save(); }
  function step(dt) { if (!spin) return; const s = spin; s.t += dt; if (!s.n && s.t > .55) { s.n = 1; Sound.put(); buzz([10, 40, 10]); Sora.whirl(); } if (s.n === 1 && s.t > 1.5) { s.n = 2; Garden.flow(SUNA[s.i].h); } if (s.t > 2.9) { spin = null; say('砂が落ちて、時間がすぎたようだ', 3.6); } }
  function sprites(spr) { if (!spin) return; const { i, t } = spin, k = .30 * [.80, .95, 1.12][i], a = Math.PI * ease(clamp((t - .5) / .55, 0, 1)), p = ease(clamp(t / .4, 0, 1)) * (1 - ease(clamp((t - 2.5) / .4, 0, 1))), h = me.y + 1.55 + .42 * p + k, x = Math.sin(a) * k, y = k - Math.cos(a) * k; spr('d' + i, me.x + RT[0] * x + UP[0] * (y - k), h + UP[1] * (y - k), me.z + RT[2] * x + UP[2] * (y - k), { x: p, y: p, r: a, bias: -.45 }); }
  return { open, close, BUY, SWAP, SELL, SUNA, ABURA, shelf, ask, use, step, sprites, get fast() { return FAST[lv]; }, get lv() { return lv; }, get own() { return own; }, get busy() { return !!spin; }, files: () => own.some(x => x) || spin ? ['do', 'do_c', 'do_d'] : [], pack: () => ({ a: lv, s: own }), load(o) { spin = undo = null; lv = clamp(o?.a | 0, 0, 3); own = [0, 1, 2].map(i => Math.max(0, o?.s?.[i] | 0)); }, get isOpen() { return open_; } };
})();
// ── 戦闘人形：夜渡りとは話せないけれど、人形とだけは話せる ──
const Ningyo = (() => {
  const K = 20, ME = { n: '戦闘人形', room: 'kunren', x: 12.10, z: -7.35, y: 0, h: 0, r: .3, line: '' };
  const FIRST = [[0, '戦闘人形の目に、ぽっと灯りがともった'], [1, '……キコエルノカ。ワタシノ、声ガ'], [0, '人形は、こくりとうなずいた', 'nod'], [1, 'ハジメテダ。……夜渡リニハ、ダレニモ、キコエナイ'], [1, 'オマエモ、木ト歯車ダカラ、ダロウカ'], [1, '電池ヲ、アリガトウ。……マタ、話シニ、来テクレ']];
  const GIFT = [[1, 'オマエニ、ワタス物ガ、アル'], [1, 'ワタシノ、予備ノ歯車ダ。……ヒトツ、持ッテイテクレ'], [0, '小さな歯車を受け取った', 'gift'], [1, 'コレデ、オソロイダ']];
  const TALK = [ // [その夜渡りが来ていたら（0＝いつでも）, 1周め, 2周め＝だれも見ていない時のこと, 3周め＝夜渡りが、返事のない相手にだけ話していった、人形への気持ち]。「人形は」で始まる行は地の文（3周ぶん＝12/31 夜 管理人）
    [0, ['ワタシノ仕事ハ、タタカレルコトダ。……ワルクナイ。手ノクセデ、ダレカ、ワカル'],
      ['キズヲ、カゾエテミタ。……三百ト、スコシ', 'フカイノハ、無頼漢。ホソイノハ、執行者。……ミンナ、チガウ', '人形は、いちばん浅いきずを、そっとなでた', 'ソレハ、オマエガ、ホウキヲ、ブツケタ、キズダ'],
      ['ナゼ、タタカレルノガ、イヤデナイカ、ワカッタ', 'ココデ、タクサン、空ブリシタ者ハ、夜ニ、ハズサナイ', 'ワタシガ、タタカレルホド、ミンナ、帰ッテクル', 'オマエノ、灯籠ト、オナジダ。……イイ仕事ダロウ', '人形は、胸をはった']],
    [1, ['追跡者ハ、朝イチバンニ来ル。……終ワルト、カナラズ、頭ヲサゲテイク'],
      ['追跡者ガ、ワタシノ槍ヲ、ミガイテクレタ', 'ヨゴレテイルト、稽古ニナラナイ、ト言ッテイタ', 'ソノアト、ジブンノ剣ヲ、忘レテ、帰ッタ', '人形は、肩をゆらして笑った', '昼ニ、取リニ来タ。……ナニモ言ワズニ、頭ヲ、サゲテイッタ'],
      ['追跡者ガ、稽古ノアトニ、独リ言ヲ、言ッテイタ', '席ガアルト、思エバ、足ガ、マエニ出ル。……アイツガ、直シタ席ダ、ト', 'アイツ、トハ、オマエノコトダ', '人形は、しばらく動かなかった', '……電池ガ、切レタノカト、思ッタ']],
    [5, ['無頼漢ハ、オワルト、酒ヲ、カケテクル', '……サビルカラ、トメテクレ'],
      ['無頼漢ガ、キョウハ、酒ヲ、カケナカッタ', 'カワリニ、油ヲ、モッテキタ。……サビルト、ダレカニ、聞イタラシイ', '人形は、そっぽを向いた', 'オマエダナ', '……イイ油ダッタ。アリガトウ'],
      ['無頼漢ガ、酔ッテ、ワタシニ、腕ズモウヲ、イドンダ', 'ワタシノ腕ハ、四本アル。……ワタシノ、勝チダ', '負ケタアト、ココニ、スワッテ、言ッテイタ', 'コノ円卓ハ、アッタケエナ。……アノチビガ、イルカラダ、ト', '人形は、自分の背の高さを、気にしているようだ', 'チビ、ハ、ホメ言葉ダト、思ウ']],
    [0, ['夜渡リタチハ、ワタシニ、ヨク話シカケル。……返事ガ、トドカナイノガ、スコシ、サミシイ'],
      ['夜渡リニ、返事ヲスル方法ヲ、考エタ', '槍ヲ、スコシダケ、カタムケル。……コレガ、「ハイ」ダ', 'ダガ、ダレモ、気ヅカナイ', '人形は、頭をすこしだけ、かたむけた', '……ソウダ。ソレダ。オマエハ、話ガ、ハヤイ'],
      ['声ガ、トドカナイノモ、モウ、サミシクナイ', 'トドカナイカラ、ミンナ、ココデ、本当ノコトヲ、話シテイク', '泣イタ者モ、イル。……ダレカハ、言ワナイ', 'ソレニ、トドク者ガ、ヒトリ、イル。……ジュウブンダ', '人形は、そばに、そっと寄りそった']],
    [6, ['復讐者モ、人形ダ。……ダガ、ワタシノ声ハ、キコエナイラシイ。オマエダケガ、特別ダ', 'ダレモイナイ時ニ、ワタシノ埃ヲ、ハラッテイッタ。……ナイショダ'],
      ['復讐者ガ、ココデ、竪琴ヲ、弾イタ', '聞イテイルナラ、動クナ、ト命ジラレタ', 'サイゴマデ、動カナカッタ。……イイ曲ダッタ', '拍手ガ、デキナイノガ、クヤシイ。オマエ、カワリニ、シテオイテクレ', '人形は、ぱちぱちと手をたたいた'],
      ['復讐者ガ、ワタシノ前ニ、スワリコンダ', 'アレガ直シタ椅子ハ、ネムクナル。人形ナノニ、オカシイ、ト言ウ', 'アレ、トハ、オマエダ', 'ソレカラ、ダレニモ言ウナ、命令ダ、トモ言ッテイタ', '人形は、口の前に、指を一本立てた', 'ウム。……ナイショダ']],
    [2, ['守護者ハ、突ク前ニ、カナラズ、アヤマル。……アヤマラナクテ、イイノニ'],
      ['守護者ノ羽根ガ、一枚、ワタシノ兜ニ、ノッテイタ', '三日、ソノママニ、シテオイタ。……スコシ、エラクナッタ気ガシタ', '人形は、羽根を、まっすぐに直した', '……ウム。ニアウカ'],
      ['守護者ガ、雨ノ日ニ、翼ヲ、カサニシテクレタ', '見張リハ、オタガイサマダ、ト言ッテイタ', 'ソレカラ、コウモ言ッタ。……ワタシハ、扉ヲ守ルダケダ', 'ココヲ、帰リタイ場所ニ、シテイルノハ、アノ人形ダ、ト', '人形は、ふかくおじぎをした', '……ソレハ、本人ニ、シテヤッテクレ']],
    [0, ['オマエガ、椅子ヲ直ス音ハ、ココマデ、キコエル。……スキナ音ダ'],
      ['椅子ヲ直ス音デ、オマエノ調子ガ、ワカル', 'トントントン、ハ、イツモドオリ。……トン、トン、トン、ハ、ネムイ時ダ', '人形は、木づちを、うしろにかくした', 'カクサナクテ、イイ。……ドチラモ、スキナ音ダ'],
      ['夜渡リタチガ、ナゼ、椅子ヲ壊スノカ、考エテイタ', '直ラナイ物ハ、ダレモ、壊サナイ。……コワイカラダ', 'オマエガ、カナラズ直スト、知ッテイル。ダカラ、フザケテイラレル', 'アレハ、アマエテイルノダ。……許シテヤッテクレ', '人形は、こくりとうなずいた', '……ツギニ壊シタラ、ワタシガ、槍デ、オドカシテオク']],
    [3, ['鉄ノ目ハ、遠クカラ射ル。……当タルマデ、来テイタコトニ、気ヅカナカッタ'],
      ['鉄ノ目ノ矢ガ、ドコカラ来ルカ、カゾエテミタ', '木ノ上。岩ノカゲ。屋根。……ソレカラ、食堂', '人形は、首をかしげた', 'オヤツヲ、食ベナガラ、射タラシイ。……矢ニ、パンクズガ、ツイテイタ'],
      ['鉄ノ目ガ、メズラシク、ソバマデ来タ', '遠クカラダト、ヨク見エル。アイツガ通ルト、灯リガ、フエル、ト言ウ', 'オマエノコトダ。……岬カラ、イツモ、見テイルラシイ', '人形は、岬のほうへ、大きく手をふった', '……イマ、岬ノ灯籠ガ、チカチカシタ。返事ダロウ']],
    [8, ['執行者ノ刀ハ、寸前デ、トマル。……風ダケガ、当タル'],
      ['執行者ガ、ワタシノ絵ヲ、描イテクレタ', '絵ノナカノワタシハ、花ヲ、持ッテイタ', '持ッテイナイ、ト言イタカッタガ、声ガ、トドカナイ', '人形は、槍のそばに、花を一輪置いた', '……コレデ、絵ト、オナジニナッタ'],
      ['執行者ガ、刀ヲ、抜カズニ、立ッテイタ', '斬ルモノノナイ日ハ、イイ日ダ、ト言ッテイタ', 'アノ人形ガ、目ヲサマシテカラ、ソウイウ日ガ、フエタ、トモ', '人形は、うれしそうに、くるりとまわった', 'ワタシハ、ヒマダッタ。……ダガ、イイ日ダッタ']],
    [0, ['電池ガ切レテイタ間ノコトハ、オボエテイナイ。……目ガサメタラ、オマエガイタ'],
      ['電池ヲ、カエテモラッテカラ、調子ガイイ', 'トコロデ、オマエハ、ナニデ、動イテイル', '人形は、自分の胸を、のぞきこんだ', '人形は、首をかしげた', 'ワカラナイノカ。……イイナ。フシギデ'],
      ['モシ、マタ、電池ガ切レテモ、コワクハナイ', 'オマエガ、見ツケテクレルト、知ッテイル', 'ダカラ、オマエガ、動カナクナッタ時ハ、ワタシガ、見ツケル。……約束ダ', '人形は、戦闘人形の手を、ぜんぶの手でにぎった', '……手ガ、多イノハ、ベンリダナ']],
    [4, ['レディハ、ワタシノマワリヲ、クルクル、マワル。……目ガ、マワッタ'],
      ['レディガ、ワタシニ、肩カケヲ、カケテクレタ', 'サムソウデスネ、ト言ッテイタ。……ワタシハ、サムクナイ', 'ダガ、朝マデ、動カナイデオイタ。……落トシタラ、ワルイ', '人形は、戦闘人形の肩を、ぽんぽんとたたいた'],
      ['レディガ、時計ヲ見ナガラ、言ッテイタ', '人形サンガ、椅子ヲ直ス音ヲ、聞イテカラ、出撃スルノデス、ト', 'ソウスルト、カナラズ、帰ッテコラレル気ガスル、ソウダ', '人形は、胸に手をあてた', 'オマエノ音ハ、オマモリダ。……シッカリ、タタケ']],
    [7, ['隠者ハ、ワタシニモ、名前ヲツケタ。……長クテ、オボエラレナイ'],
      ['隠者ガクレタ名前ヲ、オボエタ', '青イ灯リノ、シズカナ、働キ者ノ……。……ツヅキヲ、忘レタ', '人形は、指を折ってかぞえた', 'ソウダ。マダ、半分モ、イッテイナイ'],
      ['隠者ガ、オマエノ名前モ、考エテイタ', 'ダガ、ヤメタソウダ。……モウ、ミンナニ、呼バレテイルカラ、ト', '人形サン。オマエ。アイツ。チビ。……ゼンブ、オマエダ', '人形は、指を折って、もういちどかぞえた', 'タクサン、アッテ、イイナ']],
    [9, ['学者ニ、ネジヲ、一本ハズサレタ。……返シテモラッテクレ'],
      ['学者ガ、ネジヲ、返シニ来タ', '二本ニ、フエテイタ。……一本ハ、礼ダソウダ', 'ドコノネジカハ、学者モ、ワカラナイ、ト言ウ', '人形は、自分の体を、あちこちたしかめた', '……オマエノデハ、ナイカ'],
      ['学者ガ、ワタシノトナリデ、帳面ヲ、読ミアゲテイタ', '円卓ガ、スコシズツ、アタタカクナッテイル', '暖炉ノセイデハ、ナイ。……人形ノ、歩イタアトダケ、アタタカイ、ト', '人形は、自分の足あとを、ふりかえった', 'ソウ書クシカナイ、ト言ッテイタ。……イイ記録ダ']],
    [0, ['巻藁タチハ、無口ダ。……ダガ、イイ、トモダチダ'],
      ['巻藁ニ、名前ヲツケタ。……イチ、ニ、サン、ダ', 'サンハ、スコシ、カタムイテイル。……オマエガ、巻イタカラダ', '人形は、あわてて、藁を巻きなおそうとした', 'イイ。……ソノママガ、サンダ'],
      ['夜ノアイダ、巻藁ニ、オマエノ話ヲ、シテヤッタ', '椅子ヲ、直スコト。灯リヲ、トモスコト。……ワタシニ、会イニ来ルコト', '巻藁ハ、ダマッテ、聞イテイタ。……イイ話ハ、ダマッテ聞クモノダ', '人形は、だまって、となりに立った', '……ウマイナ。オマエモ']],
    [10, ['葬儀屋ハ、タタイタアトニ、祈ッテクレル。……マダ、コワレテイナイ'],
      ['葬儀屋ガ、ワタシノ足モトニ、灯リヲ、置イテイッタ', '夜ハ、暗イデショウカラ、ト', 'ワタシハ、胸ガ光ルノデ、暗クナイ。……言エナカッタ', '人形は、火が消えないように、手でかこった', 'アア。……アタタカイノハ、イイナ'],
      ['葬儀屋ガ、ココデ、祈ッテイタ。……ダレモ、タオレテイナイノニ', 'キョウノハ、オ礼ノ祈リデス、ト言ウ', 'アタタカイ席ヲ、アリガトウ。……アノ手ガ、ズット、元気デ、アリマスヨウニ、ト', '人形は、自分の手を、じっと見つめた', 'ソノ手ダ。……大事ニシロ']],
    [0, ['夜ニナルト、ココカラ、星ガ見エル。……五百マデ数エテ、ヤメタ'],
      ['星ヲ、カゾエナオシタ。……千マデ、イッタ', 'オナジ星ヲ、二度、カゾエタカモシレナイ', '人形は、空を見あげた', 'ドコマデ、カゾエタカ、オマエガ、オボエテオイテクレ'],
      ['キョウハ、星ヲ、カゾエナカッタ', '円卓ノ、灯リヲ、カゾエテイタ。……オマエガ、トモシタ灯リダ', '星ハ、ダレガ、トモシタカ、ワカラナイ。……コッチハ、ワカル', 'ダカラ、コッチノホウガ、イイ', '人形は、てれているようだ']],
  ], HANA = [['足モトニ、花ガアル。……踏マナイヨウニ、夜渡リニ、言ッテオイテクレ'], ['キョウモ、足モトノ花ハ、無事ダ。……夜渡リガ、ヨケテ、通ッテイル', '執行者ナド、片足デ、戦ッテイタ'], ['花ノ見張リモ、ワタシノ仕事ニ、ナッタ', '虫ガ、来タ。……蝶ダッタノデ、通シタ', '人形は、ふかくおじぎをした']],
    OWARI = ['コレデ、ワタシノ話ハ、ゼンブダ', 'コンナニ話シタノハ、ハジメテダ。……胸ノ電池ガ、アツイ', '人形は、ぱちぱちと手をたたいた', 'マタ、ハジメカラ、話シテモ、イイカ。……オマエニ、聞イテモラウノガ、スキナノダ', '人形は、こくりとうなずいた']; // 3周ぶん話しおわった時。このあとは、1周めから
  // c＝その話を何周めまで聞いたか、hn＝花の話を何回したか。いちばん聞いていない周の話から、順に出す（あとから来た夜渡りの話は、1周めから）
  let n = 0, i = -1, c = null, hn = 0; const on = () => !!done.kunren, unread = () => on() && (n === 0 || n >= 4 && !told.gear), can = t => !t[0] || People.came.includes(t[0]) && (t[0] !== 3 || !!done.misaki), lines = L => L.map(s => s.startsWith('人形は') ? s.endsWith('動かなかった') ? [0, s] : [0, s, 'nod'] : [1, s]);
  function count() { if (c) return; const A = TALK.filter(can).length, all = (n - 2) * .8 >= A; c = TALK.map((t, j) => can(t) && (all || j <= i) ? 1 : 0); if (all) i = -1; if (n > 2) hn = 1; } // 前の版の続き：もう聞いた1周めの話を、数えなおす
  function tale() { const J = TALK.map((t, j) => j).filter(j => can(TALK[j])), m = Math.min(...J.map(j => c[j])); if (m >= 3) { c.fill(0); i = -1; hn = 0; return lines(OWARI); } i = J.find(j => j > i && c[j] === m) ?? J.find(j => c[j] === m); return lines(TALK[i][++c[i]]); }
  const hana = () => hn < HANA.length && hn <= Math.min(...c.filter((x, j) => can(TALK[j]))) && n % 5 === 2 && (Bag.at('kunren').length || Niwa.objs.some(o => o.i < 0 && areaAt(o.x, o.z) === 'kunren'));
  function talk() { if (!on()) return; count(); nod = .7; let L, gift = 0; if (!n) L = FIRST; else if (n >= 4 && !told.gear) { L = GIFT; gift = 1; } else L = hana() ? lines(HANA[hn++]) : tale(); People.guest(K, L, () => { n++; save(); }, () => { if (gift) { told.gear = 1; Niwa.add('gear'); Sound.pick(); buzz(8); } }); }
  // 絵（管理人の写真のとおり：腕が四本・緑の体に鉄のかご・胸の青い光・槍が二本）。倒れている → 片ひざをつく → 立つ。ふだんは構え、そばへ行くと槍を立てて、こちらを向く
  let face = CAM, rest = 0, was = 0, swap = 9; const near = () => Math.hypot(me.x - ME.x, me.z - ME.z), talking = () => People.chat?.k === K, dir = () => ((Math.round((CAM - face) / (Math.PI / 4)) % 8) + 8) % 8, RISE = 2.1;
  function sprites(spr, s, up) {
    const dt = clamp(T - was, 0, .1); was = T; swap += dt; if (!up) { const j = Care.at(s); spr('sz0', s.x, s.y, s.z, { r: j && !calm ? Math.sin(T * 38) * .012 : 0, y: j && !calm ? 1 + .02 * Math.sin(T * 30) : 1, k: 0, bias: -.05 }); return; }
    if (s.t < RISE) { face = CAM; const kn = s.t > .75; if (!kn) spr('sz0', s.x, s.y, s.z, { r: calm ? 0 : Math.sin(T * 40) * .010 * clamp(s.t * 3, 0, 1), k: 1, bias: -.05 }); else { const u = clamp((s.t - .75) / .35, 0, 1); spr('sz1', s.x, s.y, s.z, { y: calm ? 1 : .86 + .14 * back(u), k: 1 }); } swap = 0; rest = 1; return; }
    const d = near(), want = talking() || d < 2.6 ? 1 : d > 3.2 ? 0 : rest; if (want !== rest && swap > .5) { rest = want; swap = 0; } const to = rest && d > .05 ? Math.atan2(me.z - ME.z, me.x - ME.x) : CAM; let g = (to - face) % TAU; if (g > Math.PI) g -= TAU; if (g < -Math.PI) g += TAU; face += Math.abs(g) < .30 && !talking() ? 0 : clamp(g, -dt * 5, dt * 5);
    const u = clamp(swap / .28, 0, 1); spr((rest ? 'sy' : 'sn') + dir(), s.x, s.y, s.z, { y: calm ? 1 : (1 - .05 * Math.sin(u * Math.PI)) * (1 + .007 * Math.sin(T * 1.5)) * (nod > 0 ? 1 - .04 * Math.sin((.7 - (nod -= dt)) / .7 * TAU) ** 2 : 1), k: 1 });
  }
  let nod = 0; const files = () => World.open('kunren') && Math.hypot(me.x - 10.6, me.z + 8.6) < 17 ? ['ni', 'ni_c', 'ni_d'] : [];
  function effects(F, s, up) { // 胸とかぶとの青い光
    if (!up) return; const kn = s.t < RISE, on_ = kn ? s.t < .75 ? 0 : clamp((s.t - .75) * 1.2, 0, 1) * (.75 + .25 * Math.sin(T * 23) * (s.t < 1.5 ? 1 : 0)) : 1; if (!on_) return; const h = kn ? CAM : CAM - dir() * Math.PI / 4, f = Math.cos(CAM - h), cx = Math.cos(h), cz = Math.sin(h), glow = (x, y, z, r) => fx(F, 1, dot(x, y, z, RT), dot(x, y, z, UP), r, r, dot(x, y, z, FW) - .45, [s.x, 1]);
    const a = kn ? .30 : .16, y1 = kn ? .92 : 1.27, y2 = kn ? 1.38 : 1.86; if (f > -.3) glow(s.x + cx * a, s.y + y1, s.z + cz * a, (kn ? .30 : .36) * on_); glow(s.x + cx * (kn ? .52 : .07), s.y + y2, s.z + cz * (kn ? .52 : .07), .21 * on_);
  }
  return { K, ME, sprites, effects, files, nod() { nod = .7; }, talk, on, unread, get n() { return n; }, pack: () => [n, i, c, hn], load(o) { n = o?.[0] | 0; i = o?.[1] ?? -1; c = Array.isArray(o?.[2]) && o[2].length === TALK.length ? o[2].map(x => clamp(x | 0, 0, 3)) : null; hn = o?.[3] | 0; ME.y = Nav.h(ME.x, ME.z); ME.h = CAM; } };
})();
