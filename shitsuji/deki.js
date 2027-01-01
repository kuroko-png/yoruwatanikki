// できること：持ち物の紙の、もうひとつの札。どこまで進んだかと、いま持っている物でできることのヒント（12/31 管理人「進捗管理」「今持ってるアイテムでやれることのヒント」）
'use strict';
const Deki = (() => {
  const svg = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, IC = { next: svg('<path class="g" d="M12 20L5 6q7 3 14 0z"/>'), talk: svg('<path d="M12 4c5 0 8.500 2.800 8.500 6.800S17 17.500 12 17.500L8.500 21l.3-3.900C5.500 16 3.500 13.800 3.500 10.800 3.500 6.800 7 4 12 4z"/><path d="M8.500 11h.01M12 11h.01M15.500 11h.01"/>'), star: svg('<path class="g" d="M12 3l2.300 6.300L21 9.600l-5.200 4.200 1.800 6.500L12 16.600l-5.600 3.700 1.800-6.500L3 9.600l6.700-.3z"/>'), wait: svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.300l3.500 2"/>'), mark: '<i class="mk big" aria-hidden="true"></i>' };
  const total = a => a.reduce((p, q) => p + q, 0), MISE = { x: -8.30, y: 1.6, z: 8.55 }, best = a => a.indexOf(Math.max(...a)), gd = (p, a) => Bag.pic(p + best(a), 34), gp = id => Niwa.pic(GOODS[id].s[0], 34), nm = k => People.pl(k).n;
  // ── どこまで進んだか ──
  function prog() {
    const o = [['片づいた場所', CHAIN.filter(g => done[g]).length + (done.entaku ? 1 : 0), CHAIN.length + 1], ['来た夜渡り', People.night().length, ORDER.length]], got = ORDER.filter(k => (Senseki.got[k] | 0) > 0).length + (told.gear ? 1 : 0); if (done.hama) o.push(['浜辺の品', total(Hyo.found), 8]); if (got) o.push(['もらった品', got, 11]); return o;
  }
  const slots = () => done.hama ? `<div class="slots" role="img" aria-label="浜辺の品 ${total(Hyo.found)}/8">${Hyo.MONO.map((m, c) => Hyo.found[c] ? `<span>${Niwa.pic(GOODS['hy' + c].s[0], 30)}</span>` : '<span class="q">？</span>').join('')}</div>` : '';
  // ── いまできること。{ p 絵, t すること, s ひとこと, go 行き先（つぎの案内と同じ形）, tab もちものの札へ, run すぐ開く }。go も run も無い行は、待つもの・ヒント ──
  function list() {
    const L = [], W = [], to = Bag.to, n = Bag.next(), P = People, seeds = total(Bag.seed), fl = total(Bag.flower), stock = Object.keys(Niwa.stock).filter(Niwa.count), out = Object.keys(AREA).some(k => Niwa.can(k)), add = (p, t, s, o = {}) => L.push({ p, t, s, ...o }), wait = (p, t, s) => W.push({ p, t, s, w: 1 });
    if (n && !/^のんびり/.test(n.t) && !n.bag) add(IC.next, n.t, 'つぎにすること', { go: n, key: n.t });
    if (!done.entaku) return L;
    const R = P.came.filter(k => P.here(k) && P.unread(k) && !(n && n.who === k)); if (R.length) { const k = R.sort((a, b) => Math.hypot(P.pl(a).x - me.x, P.pl(a).z - me.z) - Math.hypot(P.pl(b).x - me.x, P.pl(b).z - me.z))[0]; add(IC.talk, `${nm(k)}と話す`, Ame.on && Ame.unread(k) ? '雨の日だけの話が、聞けるようだ' : R.length > 1 ? `ほかにも、${R.length - 1}人が話したそうにしている` : '話したいことが、あるようだ', { go: to(P.pl(k).room, `${nm(k)}と話す`, { who: k }) }); }
    if (done.teien) {
      const S = Garden.plots, i = S.findIndex((p, i) => Garden.ripe(i)), ripe = S.filter((p, i) => Garden.ripe(i)).length, idle = S.map((p, i) => i).filter(i => Garden.idle(i)), g = S.filter((p, i) => p && !Garden.ripe(i)).sort((a, b) => a.t - b.t)[0], at = i => ({ x: PLOT[i][0], y: .6, z: PLOT[i][1] }), drop = Garden.ground[0];
      if (drop) add(Bag.pic('s' + drop.k, 34), '光っている種を拾う', '庭園に、落ちているようだ', { go: to('teien', '光っている種を拾う', { x: drop.x, y: .55, z: drop.z }) });
      if (ripe) add(Bag.pic('k' + S[i].k, 34), '咲いた花をつむ', `庭園に、${ripe}本咲いている`, { go: to('teien', '咲いた花をつむ', at(i)) });
      if (seeds && idle.length) add(gd('s', Bag.seed), '種を、土に植える', `種が${seeds}こ。庭園の土は、${idle.length}つあいている`, { go: to('teien', '種を、土に植える', at(idle[0])) }); else if (!seeds && !drop && idle.length) wait(Bag.pic('s1', 34), '種をさがす', '庭園に、ときどき落ちている。バザーでも買える');
      if (g) wait(IC.wait, '花が咲くのを待つ', `いちばん早い花は、${Garden.left(g)}${seeds && !idle.length ? '。土があいたら、種をまける' : ''}`);
      if (fl) { add(gd('k', Bag.flower), '花を、かざる', `花が${fl}本。部屋にも、外にも置ける`, { tab: 1 }); if (out) add(Niwa.pic('i1', 34), '花で、木を染める', '木やしげみが、花の色になる', Niwa.can(room) ? { run: () => Niwa.open('dye') } : { go: out_('花で、木を染める') }); }
      const s = Mise.SWAP.filter(([a, c]) => (typeof a === 'number' ? Bag.flower[a] : Niwa.count(a)) >= c); if (s.length) { const [a, c, id] = s[0]; add(id === 'tane' ? Bag.pic('s1', 34) : gp(id), 'バザーで、交換する', `${typeof a === 'number' ? FLOWER[a] : GOODS[a].n}${c}こで、${id === 'tane' ? '花の種' : GOODS[id].n}がもらえる`, { go: to('shoko', 'バザーで、交換する', MISE) }); }
      if (mark_ > 0) { const b = Mise.BUY.filter(([id, p, g]) => (!g || done[g]) && p <= mark_), top = b[b.length - 1]?.[0]; if (b.length) add(IC.mark, 'バザーで、買い物をする', `マークが${mark_}。${top === 'tane' ? '花の種' : GOODS[top].n}も買える`, { go: to('shoko', 'バザーで、買い物をする', MISE) }); else wait(IC.mark, 'マークをためる', `いま${mark_}。記録の書き替えで、もらえる`); }
    }
    const nat = stock.filter(id => Mise.SELL[id]), own = stock.filter(id => !GOODS[id].nat); if (own.length) add(gp(own[0]), '木やかざりを、置く', `${GOODS[own[0]].n}${own.length > 1 ? 'など' : ''}、${own.reduce((a, id) => a + Niwa.count(id), 0)}こ持っている`, { tab: 1 }); if (nat.length && done.teien) add(gp(nat[0]), '片づけた物を、売る', '小壺商人が、マークで買いとってくれる', { go: to('shoko', '片づけた物を、売る', MISE) }); const su = Mise.own.findIndex(n => n); if (su >= 0 && (Garden.wait() || Niwa.growing() || Hyo.soon(12))) add(Niwa.pic('d' + su, 38), '砂時計を、使う', '花や木が、すぐに育つ', { tab: 1 }); if (Mise.lv < 3 && mark_ >= Mise.ABURA[Mise.lv]) add(Niwa.pic('d3', 34), '歯車に、油をさす', 'バザーの油で、歩くのが速くなる', { go: to('shoko', '歯車に、油をさす', MISE) });
    const h = Hyo.goal(); if (h) add(Niwa.pic('h' + (Hyo.list.find(o => o.st !== 1 || Hyo.ripe(o))?.k ?? 0), 34), h.t, `浜辺に、${Hyo.list.filter(o => o.st !== 1 || Hyo.ripe(o)).length}つある`, { go: to('hama', h.t, h) }); const d = Hyo.list.filter(o => o.st === 1 && !Hyo.ripe(o)).sort((a, b) => a.t - b.t)[0]; if (d && done.hama) wait(Niwa.pic('h' + d.k, 34), '漂着物が、かわくのを待つ', `${Hyo.BOX[d.k][0]}は、あと${Hyo.left(d.t - Date.now())}`);
    Pan.deki(add, wait);
    const k = Kiroku.goal(); if (k) add(IC.star, k.t, `大講堂に、灰色の記録が${Kiroku.old()}つある`, { go: to('hall', k.t, k) });
    Hyo.MONO.forEach((m, c) => { if (Hyo.found[c] && !Hyo.shown[c]) { const g = GOODS['hy' + c]; wait(gp('hy' + c), `${g.n}を、見せる`, !Niwa.count('hy' + c) ? 'かざってあるのを、手にもどすと見せられる' : !P.came.includes(m.to) ? 'まだ来ていない人が、よろこびそうだ' : `${m.hint}`); } });
    if (Ningyo.unread()) add(IC.talk, '戦闘人形と話す', '訓練場で、待っているようだ', { go: { t: '戦闘人形と話す', x: Ningyo.ME.x, y: 2.2, z: Ningyo.ME.z } });
    if (out && !told.niwa) add(Niwa.pic('i0', 34), '庭いじりを、してみる', '外の木を、動かしたり、ふやしたりできる', Niwa.can(room) ? { run: () => Niwa.open('cut') } : { go: out_('庭いじりを、してみる') });
    return L.filter((r, i) => !i || r.t !== L[0].key).concat(W);
  }
  const out_ = t => { const k = Object.keys(AREA).filter(k => Niwa.can(k)).sort((a, b) => Math.hypot(AREA[a].at[0] - me.x, AREA[a].at[1] - me.z) - Math.hypot(AREA[b].at[0] - me.x, AREA[b].at[1] - me.z))[0]; return Bag.to(k, t); };
  let rows = [];
  const html = () => { rows = list(); return `<div class="deki"><div class="prog">${prog().map(([t, a, b]) => `<p${a >= b ? ' class="all"' : ''}><b>${a}<i>/${b}</i></b><small>${t}</small></p>`).join('')}</div>${slots()}${rows.map((r, i) => `<${r.w ? 'div' : 'button'} class="d${r.w ? ' w' : ''}" ${r.w ? '' : `data-deki="${i}"`}><span>${r.p}</span><b></b><small></small></${r.w ? 'div' : 'button'}>`).join('') || '<p class="none">いまは、のんびりしていても、よさそうだ</p>'}</div>`; };
  const fold = box => { box.querySelectorAll('.d').forEach((e, i) => { const r = rows[i], w = e.clientWidth - 72, [, b, s] = e.children; b.textContent = Kumi.fold(r.t, b, { w }); s.textContent = Kumi.fold(r.s, s, { w }); }); };
  return { list, prog, html, fold, get rows() { return rows; } };
})();

// ── 聞いた話の本（12/31 管理人「1〜4、全部やろう」の2）：帰ってきた夜渡りの話が、1つずつページになって残る。袋の「聞いた話」と、日誌の机から読める ──
// 残すのは、話のもと（相手・勝ち負け・仲間・何番目の言い方か）だけ。読む時に、同じ話を組み立てなおす。鍵＝人_夜の王_どちらの話（0・1、2＝常夜）
const Kiki = (() => {
  const $ = i => document.getElementById(i), box = $('kiki'), WAY = { cha: 'お茶を出した', soba: 'となりにいた', isu: '椅子をすすめた', tuti: '土をはらった', akari: '灯りを寄せた' }; let S = {}, k = 0, i = -1;
  const EVERS = Array.from({ length: 10 }, (_, b) => b).filter(b => Miyage.EVER(b)).length, ameL = k => typeof Ame === 'undefined' ? [] : Ame.talks(k), monoL = k => Hyo.MONO.map((m, c) => c).filter(c => Hyo.MONO[c].to === k);
  const panL = k => k === 4 ? Pan.TALK : [];
  const day = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), dayText = d => { if (!d) return ''; const t = new Date(d * 864e5); return `${t.getUTCMonth() + 1}月${t.getUTCDate()}日`; };
  function add(k, t, g) { if (!Tales.VOICE[k] || !Tales.ok(t)) return false; if (Ake.is(t)) return Ake.heard(k, t.od); /* 出撃のない日の話 */ const id = `${k}_${t.b}_${t.v && Miyage.EVER(t.b) ? 2 : t.e ? 1 : 0}`, fresh = !S[id]; S[id] = [t.w ? 1 : 0, t.n | 0, t.m.slice(0, 2), t.j | 0, t.f ? 1 : 0, day(), g || '', ...(t.x?.length ? [t.x] : [])]; if (!told.kiki) setTimeout(() => { if (mode === 'play' && !People.chat && !People.scene) once('kiki', '聞いた話が、本になった。袋から読める', 5); }, 6000); return fresh; }
  // ある人から聞いた話の一覧：夜の話 → 浜辺の品の話 → 雨の日の話
  function list(k) {
    const L = []; for (let b = 0; b < 10; b++) for (let e = 0; e < 3; e++) { const s = S[`${k}_${b}_${e}`]; if (s) L.push({ t: e > 1 ? `常夜の『${Tales.BOSS[b].replace(/^.*、/, '')}』` : `『${Tales.BOSS[b]}』`, mt: `${e > 1 ? '常夜の' : ''}『${Tales.BOSS[b].replace(/^.*、/, '')}』${e === 1 ? 'その二' : ''}`, s: s[0] ? '勝った夜' : '負けた夜', d: s[5], w: s[0], ev: e > 1, k, b, e, o: s }); }
    for (const c of monoL(k)) if (Hyo.shown[c]) L.push({ t: GOODS['hy' + c].n, s: '浜辺の品', c }); ameL(k).forEach((x, n) => { if (Ame.heard(k, n)) L.push({ t: x.t, s: '雨の日の話', a: n }); }); panL(k).slice(0, Pan.gave).forEach((x, n) => L.push({ t: x.t, s: 'ピタパンの話', q: n })); if (Yoru.read(k)) L.push({ t: 'ナメレスの夜', s: 'いっしょに越えた夜', y: 1 }); Ake.OD.forEach((o, d) => { if (Ake.got(k, d)) L.push({ t: o.t, s: '出撃のない日の話', g: d }); }); return L; }
  const all = k => 18 + [0, 1].filter(e => S[`${k}_7_${e}`]).length + EVERS + monoL(k).length + ameL(k).length + panL(k).length + (Yoru.read(k) ? 1 : 0) + (Ake.on ? Ake.count : 0);
  function text(k, p) { // 1ページの文。[だれ, 文]
    if (p.y) return Yoru.text(k); if (p.g !== undefined) return Ake.page(k, p.g); if (p.c !== undefined) return Hyo.MONO[p.c].L.filter(l => l[1]); if (p.a !== undefined) return ameL(k)[p.a].L.filter(l => l[1]); if (p.q !== undefined) return Pan.TALK[p.q].L; const [w, n, m, j, f, , , x] = p.o, L = Tales.tell(k, { b: p.b, w, v: p.e > 1 ? 1 : 0, m, n, e: p.e & 1, j, f }).slice(1); if (x) L.splice(-3, 0, ...x.map(s => [1, s])); return L; }
  // ── 絵：夜渡りの姿と、顔のまわりだけを切りとったもの
  const FACE = { 1: [100, 60, 62], 2: [190, 145, 75], 3: [85, 60, 62], 4: [70, 36, 50], 5: [108, 67, 85], 6: [48, 38, 45], 7: [102, 75, 78], 8: [209, 45, 62], 9: [68, 36, 48], 10: [70, 50, 52] }; // 絵の中の、顔の場所と広さ
  const figure = (k, cut) => { const a = ATLAS.t['r' + k]?.[`r${k}_4`]; if (!a) return ''; const z = ATLAS.s['r' + k], F = FACE[k], q = cut ? cut / 2 / F[2] : Math.min(.47, 180 / a[3]), w = cut || a[2] * q, x = a[0] * q + (cut ? F[0] * q - cut / 2 : 0), y = a[1] * q + (cut ? F[1] * q - cut / 2 : 0); return `<i class="hito" style="width:${w.toFixed(1)}px;height:${(cut || a[3] * q).toFixed(1)}px;background-image:url(${PIC}img/r${k}.webp);background-size:${(z[0] * q).toFixed(1)}px auto;background-position:${(-x).toFixed(1)}px ${(-y).toFixed(1)}px"></i>`; };
  const html = () => `<div class="kikiT"><div class="row">${ORDER.map(k => { const y = People.came.includes(k), n = y ? list(k).length : 0; return y ? `<button data-kiki="${k}" aria-label="${People.WHO[k].n}の話 ${n}つ">${figure(k, 50)}<b>${n || ''}</b><small>${People.WHO[k].n}</small></button>` : '<button disabled aria-label="まだ来ていない人"><i class="hito q">？</i><small>　</small></button>'; }).join('')}</div><p>${ORDER.some(k => list(k).length) ? '名前をさわると、聞いた話を読みかえせる' : '夜渡りに聞いた話が、ここにのこる'}</p></div>`;
  const nav = (L) => `<div class="nav"><button data-go="${i - 1}" ${i < 1 ? 'disabled' : ''} aria-label="まえの話">◀</button><button data-go="-1">もくじ</button><button data-go="${i + 1}" ${i >= L.length - 1 ? 'disabled' : ''} aria-label="つぎの話">▶</button></div>`;
  function draw(turn) {
    const L = list(k), p = L[i], nm = People.WHO[k].n, e = box.firstElementChild; e.className = 'page' + (p?.ev ? ' ever' : '') + (p?.a !== undefined ? ' ame' : ''); const su = Mote.suki(k);
    e.innerHTML = `<button class="x" aria-label="とじる">×</button>` + (p ? `<div class="yomu"><h2>${p.t}</h2><p class="sub">${[nm, p.s, p.o?.[2].length ? p.o[2].map(j => People.WHO[j].n).join('・') + 'と' : p.o ? 'ひとりで' : '', dayText(p.d)].filter(x => x).join('　')}</p><div class="e">${figure(k)}</div><div class="bun">${text(k, p).map(([w, , d]) => `<p${w ? '' : ` class="n${d === 'dai' ? ' dai' : ''}"`}></p>`).join('')}${p.o?.[6] ? `<p class="way">人形は、${/^h\d$/.test(p.o[6]) ? FLOWER[+p.o[6][1]] + 'をわたした' : WAY[p.o[6]] || ''}</p>` : ''}</div></div>${nav(L)}`
      : `<div class="yomu"><div class="top"><div class="e">${figure(k)}</div><div><h2>${nm}</h2><p class="sub">聞いた話　${L.length}<small>/${all(k)}</small></p><p class="sub">好きな花${su < 0 ? '　？' : ''}</p>${su < 0 ? '' : `<p class="hana">${Bag.pic('k' + su, 30)}${FLOWER[su]}</p>`}</div></div><div class="moku">${L.map((p, n) => `<button data-go="${n}"${p.ev ? ' class="ever"' : ''}><b></b><small>${p.s}</small></button>`).join('')}</div><p class="mada">${L.length < all(k) ? (L.length ? 'まだ、聞いていない話があるようだ' : '帰ってきたら、話を聞いてみよう') : 'ぜんぶの話を、聞いた'}</p></div>`);
    const f = (e, s, w) => { e.textContent = Kumi.fold(s, e, w ? { w } : {}); }; if (p) { const T = text(k, p); e.querySelectorAll('.bun p:not(.way)').forEach((q, n) => f(q, T[n][1])); f(e.querySelector('h2'), p.t); } else e.querySelectorAll('.moku button').forEach((q, n) => f(q.firstElementChild, L[n].mt || L[n].t, q.clientWidth - 96));
    e.scrollTop = 0; e.querySelector('.yomu').scrollTop = 0; if (turn) { Sound.mekuru(); e.classList.add('mekuri'); }
  }
  function open(k_) { k = k_; i = -1; box.hidden = false; document.body.classList.add('bagging'); draw(); Sound.mekuru(); }
  function close() { if (box.hidden) return; box.hidden = true; document.body.classList.remove('bagging'); }
  box.onclick = e => { const b = e.target.closest('button'); Sound.start(); if (e.target === box) return close(); if (!b || b.disabled) return; if (b.className === 'x') { if (i >= 0) { i = -1; return draw(1); } close(); return Bag.show(-1, 'kiki'); } if (b.dataset.go !== undefined) { i = +b.dataset.go; draw(1); } };
  addEventListener('keydown', e => { if (box.hidden) return; const n = list(k).length; if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowRight' && i < n - 1) { i++; draw(1); } else if (e.key === 'ArrowLeft' && i >= 0) { i--; draw(1); } }); addEventListener('resize', () => { if (!box.hidden) draw(); });
  const load = o => { S = {}; for (const id in o || {}) { const m = id.match(/^(\d+)_(\d)_([012])$/), a = o[id]; if (m && Tales.VOICE[m[1]] && Array.isArray(a) && Array.isArray(a[2])) S[id] = [a[0] ? 1 : 0, a[1] | 0, a[2].filter(j => Tales.FEAT[j] && j !== +m[1]).slice(0, 2), a[3] | 0, a[4] ? 1 : 0, a[5] | 0, typeof a[6] === 'string' ? a[6] : '', ...(Array.isArray(a[7]) ? [a[7].filter(s => typeof s === 'string').slice(0, 2)] : [])]; } };
  return { add, list, text, html, open, close, figure, pack: () => ({ ...S }), load, get total() { return ORDER.reduce((a, k) => a + list(k).length, 0); }, get isOpen() { return !box.hidden; }, WAY };
})();
