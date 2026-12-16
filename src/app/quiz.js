// 知識タブ「クイズ」（12/15 管理人）。アプリのデータ（神攻略wiki から作った図鑑など）から4択の問題を自動で作る
// 開いたときに knowledge.js から読み込む（import()）。画面は #quiz-root の中だけを自分で書き換える
// 今後：みんなが作った問題（てちが OK したものだけ）を「みんなの問題」として足す予定（メモ：quiz-plan）
const N = 10;            // 1回の問題の数
const PER_KIND = 2;      // 同じ種類の問題は1回に2問まで（偏らないように）
const KEY = 'yowatari-nikki-quiz';  // これまでの成績（この端末だけ）

import { ngHit } from '../data/ngwords.js';
let H;  // knowledge.js から受け取る道具（esc・post・getJSON・toast）
export function initQuiz(helpers) { H = helpers; }

let D = null, loading = null, failed = false;  // 読み込んだデータ
const Q = { stage: 'top', mode: 'app', list: [], i: 0, picked: null, right: 0, info: false, info2: false, info3: false, draft: { q: '', ok: '', ng: ['', '', ''], note: '' }, sending: false, rep: null, reported: {} };
// みんなの問題（12/16）：だれかが作って、管理人が OK したものだけ。受け取り口から読む（開いたときに1回）
const KEY2 = 'yowatari-nikki-quiz-m';  // みんなの問題の成績と、今日送った数（この端末だけ）
const LIM = { q: 80, c: 30, note: 100, day: 10 };  // 1日10問まで（12/16 てち）  // 受け取り口（apps_script.gs）と同じ上限
const M = { list: null, err: false, loading: false };
function loadMine(force) {
  if (M.loading || (M.list && !force)) return;
  M.loading = true; M.err = false;
  H.getJSON({ type: 'quizzes' }).then(d => { if (!d?.ok) throw new Error(); M.list = (d.list || []).filter(x => x && x.q && x.ok && (x.ng || []).length === 3); },
    () => { M.err = true; }).finally(() => { M.loading = false; if (Q.stage === 'top') paint(); });
}

// ---------- データを読む（開いたときに1回だけ） ----------
export function loadQuiz() {
  loadMine();
  if (D || loading) return loading;
  loading = Promise.all([
    import('../data/dex_weapons.js'), import('../data/dex_skills.js'), import('../data/dex_sorceries.js'), import('../data/dex_incantations.js'),
    import('../data/dex_buffs.js'), import('../data/dex_relics.js'), import('../data/dex_bases.js'), import('../data/night_bosses.js'),
    import('../data/characters.js'), import('../data/lords.js'), import('../data/calc.js'),
  ]).then(([w, s, so, inc, bu, re, ba, nb, ch, lo, ca]) => {
    D = { W: w.ROWS, S: s.ROWS, SO: so.ROWS, INC: inc.ROWS, BU: bu.ROWS, RE: re.ROWS, BA: ba.ROWS, NB: nb.NIGHT_BOSSES, CH: ch, LO: lo.LORDS, CA: ca.CALC };
    paint();
  }, err => { console.error(err); failed = true; loading = null; paint(); });
  return loading;
}

// ---------- 問題を作る ----------
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniq = a => [...new Set(a.filter(Boolean))];
const fpOf = s => { const m = String(s || '').match(/^\d+/); return m ? +m[0] : null; };
const splitW = s => String(s || '').split(/[／\s]+/).filter(Boolean);
// 正解1つ＋まちがい3つ。notOk＝正解とみなせるもの（まちがいの候補から外す）。作れないときは null
function make(kind, q, ans, pool, note, notOk = [ans]) {
  const ng = shuffle(uniq(pool).filter(x => !notOk.includes(x))).slice(0, 3);
  if (!ans || ng.length < 3) return null;
  const choices = shuffle([ans, ...ng]);
  return { kind, q, choices, ans: choices.indexOf(ans), note };
}
// 数の問題：まちがいは近い数から
function makeNum(kind, q, ans, pool, unit, note) {
  const near = uniq(pool.filter(x => x != null && x !== ans)).sort((a, b) => Math.abs(a - ans) - Math.abs(b - ans)).slice(0, 6);
  const r = make(kind, q, String(ans) + unit, shuffle(near).map(x => String(x) + unit), note);
  return r;
}

const MAKERS = {
  // 武器 → 武器種
  wtype() {
    const w = pick(D.W);
    return make('wtype', `「${w[0]}」の武器種は？`, w[1], D.W.map(r => r[1]), `${w[0]}は${w[1]}`);
  },
  // 専用戦技 → 武器
  artWeapon() {
    const U = D.S.filter(r => r[0] === 'unique'), s = pick(U), ws = splitW(s[4]);
    if (!ws.length) return null;
    return make('artWeapon', `専用戦技「${s[1]}」が付く武器は？`, pick(ws), U.flatMap(r => splitW(r[4])), `${s[1]}は${ws.join('・')}の専用戦技（消費FP ${fpOf(s[2]) ?? '-'}）`, ws);
  },
  // 武器 → 専用戦技
  weaponArt() {
    const U = D.S.filter(r => r[0] === 'unique'), s = pick(U), ws = splitW(s[4]);
    if (!ws.length) return null;
    const w = pick(ws), same = U.filter(r => splitW(r[4]).includes(w)).map(r => r[1]);
    return make('weaponArt', `「${w}」の専用戦技は？`, s[1], U.map(r => r[1]), `${w}の専用戦技は${same.join('・')}`, same);
  },
  // 戦技の消費FP
  artFp() {
    const L = D.S.filter(r => fpOf(r[2])), s = pick(L), fp = fpOf(s[2]);
    return makeNum('artFp', `戦技「${s[1]}」の消費FPは？`, fp, L.map(r => fpOf(r[2])), '', `${s[1]}の消費FPは${fp}${/\((?!-\/-)/.test(s[2]) ? `（追加入力・派生は ${s[2].replace(/^\d+/, '').replace(/[()]/g, '')}）` : ''}`);
  },
  // 魔術・祈祷の消費FP
  spellFp() {
    const so = rnd(2) === 0, L = (so ? D.SO : D.INC).filter(r => fpOf(r[1])), s = pick(L), fp = fpOf(s[1]), k = so ? '魔術' : '祈祷';
    return makeNum('spellFp', `${k}「${s[0]}」の消費FPは？`, fp, L.map(r => fpOf(r[1])), '', `${s[0]}の消費FPは${fp}`);
  },
  // 祈祷の属性
  incAttr() {
    const L = D.INC.filter(r => r[2] && r[2] !== '-'), s = pick(L);
    return make('incAttr', `祈祷「${s[0]}」の属性は？`, s[2], L.map(r => r[2]), `${s[0]}の属性は${s[2]}`);
  },
  // 夜の王 → 1日目・2日目の夜の強敵
  nightBoss() {
    const lo = pick(D.LO.filter(l => D.NB[l.id])), nb = D.NB[lo.id], day = rnd(2) ? 'd1' : 'd2', ok = nb[day] || [];
    if (!ok.length) return null;
    const all = Object.values(D.NB).filter(Boolean).flatMap(x => x[day] || []), dn = day === 'd1' ? '1日目' : '2日目';
    return make('nightBoss', `${lo.name}のときに、${dn}の夜に出ることがある夜の強敵は？`, pick(ok), all, `${lo.name}の${dn}の夜：${ok.join('・')}`, ok);
  },
  // 夜渡り → 得意武器
  favWeapon() {
    const F = D.CH.FAV_WEAPONS, c = pick(D.CH.CHARS.filter(c => (F[c.id] || []).length)), ok = F[c.id];
    return make('favWeapon', `${c.name}の得意武器は？`, pick(ok), Object.values(F).flat().concat(D.W.map(r => r[1])), `${c.name}の得意武器：${ok.join('・')}`, ok);
  },
  // 固有効果（○○の加護）→ 武器
  buffWeapon() {
    const U = D.BU.filter(r => r[0] === 'unique' && r[6]), b = pick(U), ws = splitW(b[6]);
    return make('buffWeapon', `固有効果「${b[1]}」が付く武器は？`, pick(ws), U.flatMap(r => splitW(r[6])), `${b[1]}：${b[2]}（${ws.join('・')}）`, ws);
  },
  // 夜渡り固有の遺物効果 → 夜渡り
  relicChar() {
    const L = D.RE.filter(r => r[2]), r = pick(L), same = L.filter(x => x[3] === r[3]).map(x => x[2]);
    return make('relicChar', `遺物効果「${r[3]}」はどの夜渡りの効果？`, r[2], D.CH.CHARS.map(c => c.name), `${r[2]}の固有の遺物効果`, same);
  },
  // 拠点 → 出るボス
  baseBoss() {
    const L = D.BA.filter(r => (r[7] || []).length), b = pick(L), ok = uniq(b[7].map(x => x[0]));
    return make('baseBoss', `拠点「${b[1]}」に出ることがあるボスは？`, pick(ok), L.flatMap(r => r[7].map(x => x[0])), `${b[1]}に出ることがあるボス：${ok.slice(0, 8).join('・')}${ok.length > 8 ? ' など' : ''}`, ok);
  },
};

// 夜渡りのステータス（12/16 管理人）。数字はダメージ計算と同じ（神攻略wiki のステータス表）。並びは HP・FP・スタミナ・生命力〜神秘
const ATTR = [3, 4, 5, 6, 7, 8, 9, 10];  // 生命力〜神秘（能力値）
const lvRow = (id, lv) => D.CA.base[id]?.[lv];
const charsCA = () => D.CA.chars.filter(([id]) => lvRow(id, 15));
Object.assign(MAKERS, {
  // 能力値・HP などが、Lv15でいちばん高い（低い）夜渡り
  statBestChar() {
    const si = rnd(D.CA.stats.length), st = D.CA.stats[si], hi = rnd(3) > 0, cs = charsCA();
    const v = ([id]) => lvRow(id, 15)[si], sorted = [...cs].sort((a, b) => hi ? v(b) - v(a) : v(a) - v(b));
    if (v(sorted[0]) === v(sorted[1])) return null;  // 同じ値が並ぶときは作らない
    const top3 = sorted.slice(0, 3).map(c => `${c[1]} ${v(c)}`).join('・');
    return make('statBestChar', `Lv15で${st}がいちばん${hi ? '高い' : '低い'}夜渡りは？`, sorted[0][1], cs.map(c => c[1]), `Lv15の${st}（${hi ? '高い' : '低い'}順）：${top3}`);
  },
  // その夜渡りの、Lv15でいちばん高い能力値
  charStatBest() {
    const [id, name] = pick(charsCA()), row = lvRow(id, 15), sorted = [...ATTR].sort((a, b) => row[b] - row[a]);
    if (row[sorted[0]] === row[sorted[1]]) return null;
    const st = i => D.CA.stats[i];
    return make('charStatBest', `Lv15の${name}で、いちばん高い能力値は？`, st(sorted[0]), ATTR.map(st), `Lv15の${name}：${sorted.slice(0, 3).map(i => `${st(i)} ${row[i]}`).join('・')}`);
  },
  // HP・FP・スタミナの数（Lv1 と Lv15）
  charStatNum() {
    const [id, name] = pick(charsCA()), si = rnd(3), lv = rnd(2) ? 15 : 1, st = D.CA.stats[si], ans = lvRow(id, lv)[si];
    return makeNum('charStatNum', `Lv${lv}の${name}の${st}は？`, ans, charsCA().map(([c]) => lvRow(c, lv)[si]).concat([1, 5, 15].flatMap(l => lvRow(id, l)?.[si])), '', `Lv1 → Lv15：${lvRow(id, 1)[si]} → ${lvRow(id, 15)[si]}`);
  },
});

function newList() {
  const kinds = Object.keys(MAKERS), cnt = {}, seen = new Set(), list = [];
  for (let t = 0; list.length < N && t < 300; t++) {
    const k = pick(kinds); if ((cnt[k] || 0) >= PER_KIND) continue;
    let q = null; try { q = MAKERS[k](); } catch (e) { console.error(e); }
    if (!q || seen.has(q.q)) continue;
    seen.add(q.q); cnt[k] = (cnt[k] || 0) + 1; list.push(q);
  }
  return list;
}

// ---------- これまでの成績（この端末だけ） ----------
const stats = (k = KEY) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const keyOf = () => Q.mode === 'mine' ? KEY2 : KEY;
function addStats(right, total) {
  const k = keyOf(), s = stats(k); s.plays = (s.plays || 0) + 1; s.right = (s.right || 0) + right; s.total = (s.total || 0) + total; s.best = Math.max(s.best || 0, right);
  try { localStorage.setItem(k, JSON.stringify(s)); } catch { /* 保存できなくても遊べる */ }
}
const recLine = (s, n) => s.plays ? `<p class="quiz-rec">これまで ${s.plays}回・正解率 ${Math.round(s.right / s.total * 100)}%・最高 ${s.best}/${n}</p>` : '';
// 今日送った数（端末でも数える。受け取り口でも1日10問まで）
const today = () => new Date().toLocaleDateString('ja-JP');
const sentToday = () => { const s = stats(KEY2); return s.sentDay === today() ? s.sent || 0 : 0; };
function addSent() { const s = stats(KEY2); s.sent = sentToday() + 1; s.sentDay = today(); try { localStorage.setItem(KEY2, JSON.stringify(s)); } catch { /* 数えられなくても受け取り口で止まる */ } }
// みんなの問題 → 遊ぶ形（選択肢はその場で混ぜる）
function mineList() {
  return shuffle(M.list).slice(0, N).map(x => { const choices = shuffle([x.ok, ...x.ng]);
    return { kind: 'mine', id: x.id, q: x.q, choices, ans: choices.indexOf(x.ok), note: x.note || `正解は「${x.ok}」` }; });
}

// ---------- 画面 ----------
const esc = s => H.esc(String(s));
export function quizInner() {
  if (failed) return `<p class="hint">読み込めませんでした。通信のよい所で開き直してください。</p>`;
  if (!D) return `<p class="hint">読み込み中…</p>`;
  if (Q.stage === 'play') return viewPlay();
  if (Q.stage === 'result') return viewResult();
  if (Q.stage === 'make') return viewMake();
  return viewTop();
}
function viewTop() {
  const n = M.list?.length || 0;
  const mineBody = M.list ? (n ? `<p class="quiz-rec">いま ${n}問</p>${recLine(stats(KEY2), Math.min(N, n))}` : '<p class="quiz-rec">まだ問題がありません。最初の1問を作ってみませんか？</p>')
    : M.err ? '<p class="quiz-rec">問題を受け取れませんでした（通信できる所で）。<button class="link-btn" data-qa="reload">もう一度</button></p>' : '<p class="quiz-rec">読み込み中…</p>';
  return `<section class="card-sec quiz-top">
    <div class="sec-head"><h2>アプリの問題<button class="info-btn" data-qa="info" aria-label="アプリの問題の説明" aria-expanded="${Q.info}">!</button></h2></div>
    ${Q.info ? `<p class="hint info-text">アプリに入っているデータ（神攻略wiki の武器・戦技・魔術・祈祷・遺物効果・付帯効果・拠点・夜の王・夜渡りのステータス）から、4択の問題を自動で作ります。1回${N}問。毎回ちがう問題が出ます。</p>` : ''}
    ${recLine(stats(), N)}
    <button class="primary" data-qa="start">はじめる（${N}問）</button>
  </section>
  <section class="card-sec quiz-top">
    <div class="sec-head"><h2>みんなの問題<button class="info-btn" data-qa="info2" aria-label="みんなの問題の説明" aria-expanded="${Q.info2}">!</button></h2></div>
    ${Q.info2 ? `<p class="hint info-text">だれかが作った4択の問題です。管理人が確かめたものだけが出ます。作った人の名前は出ません。おかしな問題は、答えたあとの「この問題おかしい？」から知らせてください。</p>` : ''}
    ${mineBody}
    <div class="quiz-btns">${n ? `<button class="ghost" data-qa="startMine">はじめる（${Math.min(N, n)}問）</button>` : ''}<button class="ghost" data-qa="make">問題を作る</button></div>
  </section>`;
}
function viewMake() {
  const d = Q.draft, left = LIM.day - sentToday(), f = (k, v, max, ph, i) => `<input type="text" class="quiz-in" data-qf="${k}"${i != null ? ` data-i="${i}"` : ''} maxlength="${max}" value="${esc(v)}" placeholder="${ph}" autocomplete="off">`;
  return `<section class="card-sec quiz-make">
    <div class="sec-head"><h2>問題を作る<button class="info-btn" data-qa="info3" aria-label="問題の作り方" aria-expanded="${Q.info3}">!</button></h2><span class="val">今日あと ${Math.max(0, left)}問</span></div>
    ${Q.info3 ? `<p class="hint info-text">4択の問題を作って送れます。管理人が確かめてから「みんなの問題」に反映される仕組みなので、確認の結果反映されないものもあります。理由の公開などは対応できません。悪しからず。1日${LIM.day}問まで送信が可能です。作成者の名前は出ません。選択肢は自動的に順番が変わります。</p>` : ''}
    <label class="quiz-f"><span>問題文</span><textarea class="quiz-in" data-qf="q" maxlength="${LIM.q}" rows="2" placeholder="例：追跡者の得意武器は？">${esc(d.q)}</textarea></label>
    <label class="quiz-f"><span class="ok">正解</span>${f('ok', d.ok, LIM.c, '正しい答え')}</label>
    <div class="quiz-f"><span class="ng">まちがい</span>${d.ng.map((x, i) => f('ng', x, LIM.c, `まちがいの答え${i + 1}`, i)).join('')}</div>
    <label class="quiz-f"><span>ひとこと解説（なくてもよい）</span>${f('note', d.note, LIM.note, '答えたあとに出る一言')}</label>
    <button class="primary" data-qa="send" ${Q.sending || left <= 0 ? 'disabled' : ''}>${Q.sending ? '送っています…' : left <= 0 ? '今日はもう送れません' : '送る'}</button>
    <button class="link-btn quiz-quit" data-qa="quit">やめる</button>
  </section>`;
}
function viewPlay() {
  const q = Q.list[Q.i], done = Q.picked != null, last = Q.i === Q.list.length - 1;
  return `<section class="card-sec quiz-play">
    <div class="sec-head"><span class="quiz-no">${Q.i + 1} / ${Q.list.length}</span><span class="val">正解 ${Q.right}</span></div>
    <div class="quiz-bar" aria-hidden="true"><span style="transform:scaleX(${(Q.i + (done ? 1 : 0)) / Q.list.length})"></span></div>
    <p class="quiz-q">${esc(q.q)}</p>
    <div class="quiz-choices">${q.choices.map((c, i) => {
      const st = !done ? '' : i === q.ans ? 'ok' : i === Q.picked ? 'ng' : 'off';
      return `<button class="quiz-choice ${st}" data-qa="ans" data-v="${i}" ${done ? 'aria-disabled="true"' : ''}>${esc(c)}</button>`;
    }).join('')}</div>
    ${done ? `<div class="quiz-note ${Q.picked === q.ans ? 'ok' : 'ng'}" role="status"><b>${Q.picked === q.ans ? '正解！' : 'ざんねん'}</b><span>${esc(q.note)}</span></div>
      ${q.kind === 'mine' ? repRow(q) : ''}
      <button class="primary" data-qa="next">${last ? '結果を見る' : '次へ'}</button>` : ''}
    <button class="link-btn quiz-quit" data-qa="quit">やめる</button>
  </section>`;
}
// 「この問題おかしい？」：押すと確かめてから、管理人に知らせる（1問に1回）
const repRow = q => Q.reported[q.id] ? '<p class="quiz-rep done">管理人に知らせました</p>'
  : Q.rep === q.id ? `<div class="quiz-rep ask"><span>管理人に知らせますか？</span><button class="ghost small" data-qa="repSend">知らせる</button><button class="link-btn" data-qa="repNo">やめる</button></div>`
  : '<button class="link-btn quiz-rep" data-qa="rep">この問題おかしい？</button>';
function viewResult() {
  const miss = Q.list.filter(q => q.picked !== q.ans), n = Q.list.length;
  const msg = Q.right === n ? '全問正解！' : Q.right >= n * 0.7 ? 'よく知っている！' : Q.right >= n * 0.4 ? 'まずまず' : 'これから覚えよう';
  return `<section class="card-sec quiz-result">
    <p class="quiz-score"><b>${Q.right}</b><span>/ ${n}</span></p>
    <p class="quiz-msg">${msg}</p>
    ${miss.length ? `<div class="quiz-miss"><h3>まちがえた問題</h3>${miss.map(q => `<div class="quiz-miss-row"><p>${esc(q.q)}</p><b>${esc(q.choices[q.ans])}</b></div>`).join('')}</div>` : ''}
    <button class="primary" data-qa="${Q.mode === 'mine' ? 'startMine' : 'start'}">もう一度</button>
    <button class="ghost quiz-back" data-qa="quit">はじめの画面へ</button>
  </section>`;
}

function paint() {
  const root = document.getElementById('quiz-root');
  if (root) root.innerHTML = quizInner();
}
function act(a, v) {
  if (a === 'info' || a === 'info2' || a === 'info3') Q[a] = !Q[a];
  if (a === 'start') { Object.assign(Q, { stage: 'play', mode: 'app', list: newList(), i: 0, picked: null, right: 0 }); }
  if (a === 'startMine') { if (!M.list?.length) return; Object.assign(Q, { stage: 'play', mode: 'mine', list: mineList(), i: 0, picked: null, right: 0, rep: null }); }
  if (a === 'reload') loadMine(true);
  if (a === 'make') Q.stage = 'make';
  if (a === 'send') return send();
  if (a === 'rep') Q.rep = Q.list[Q.i].id;
  if (a === 'repNo') Q.rep = null;
  if (a === 'repSend') { const id = Q.list[Q.i].id; Q.rep = null;
    H.post({ type: 'quiz_report', id, reason: 'odd' }).then(r => { if (!r?.ok) throw new Error(); Q.reported[id] = true; paint(); }, () => H.toast('送れませんでした。通信できる所でもう一度お試しください')); }
  if (a === 'ans' && Q.picked == null) { const q = Q.list[Q.i]; Q.picked = +v; q.picked = +v; if (+v === q.ans) Q.right++; }
  if (a === 'next') {
    if (Q.i < Q.list.length - 1) { Q.i++; Q.picked = null; }
    else { Q.stage = 'result'; addStats(Q.right, Q.list.length); }
  }
  if (a === 'quit') { Q.stage = 'top'; loadMine(); }
  if (a === 'next') Q.rep = null;
  paint();
  if (['start', 'startMine', 'next', 'quit', 'make'].includes(a)) document.querySelector('#quiz-root .card-sec')?.scrollIntoView({ block: 'start', behavior: 'auto' });  // .card-sec は上の見出しに隠れない余白つき
  if (a === 'ans') document.querySelector('#quiz-root .quiz-note')?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-qa]');
  if (t && t.closest('#quiz-root')) act(t.dataset.qa, t.dataset.v);
});
// 問題を送る（12/16）。全部うめて、4つがちがう答えで、ふさわしくない言葉がないときだけ
function send() {
  const d = Q.draft, clean = x => String(x || '').trim(), q = clean(d.q), ok = clean(d.ok), ng = d.ng.map(clean), note = clean(d.note);
  if (!q || !ok || ng.some(x => !x)) { H.toast('問題文・正解・まちがい3つを入れてください'); return; }
  if (new Set([ok, ...ng]).size !== 4) { H.toast('4つの答えは、それぞれちがう言葉にしてください'); return; }
  if ([q, ok, note, ...ng].some(ngHit)) { H.toast('不適切な言葉が含まれているため送れません'); return; }
  if (sentToday() >= LIM.day) { H.toast(`今日はもう${LIM.day}問送りました。明日また送れます`); return; }
  Q.sending = true; paint();
  H.post({ type: 'quiz_put', q, ok, ng, note }).then(r => {
    Q.sending = false;
    if (r?.error === 'limit') { H.toast(`今日はもう${LIM.day}問送りました。明日また送れます`); paint(); return; }
    if (r?.error === 'ng') { H.toast('不適切な言葉が含まれているため送れません'); paint(); return; }
    if (!r?.ok) throw new Error();
    addSent(); Q.draft = { q: '', ok: '', ng: ['', '', ''], note: '' }; Q.stage = 'top'; paint();
    H.toast('送りました。管理人が確かめたら「みんなの問題」に出ます');
    document.querySelector('#quiz-root .card-sec')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }).catch(() => { Q.sending = false; paint(); H.toast('送れませんでした。通信できる所でもう一度お試しください'); });
}
// 作る画面の入力は、書き換えのたびに覚えておく（画面を作り直しても消えないように）
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset?.qf || !t.closest('#quiz-root')) return;
  if (t.dataset.qf === 'ng') Q.draft.ng[+t.dataset.i] = t.value; else Q.draft[t.dataset.qf] = t.value;
});
