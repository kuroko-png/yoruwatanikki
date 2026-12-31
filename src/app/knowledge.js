// 「知識」タブ（下のタブの id は昔のまま 'enemies'）。開くと項目の一覧が1行ずつ並び、押すとその項目の画面になる
// 項目を足すとき：KNOW_TOPICS に1行足し、KNOW_GROUPS（使う・遊ぶ・知る）のどれかに id を入れ、viewKnowledge の topics に画面を作る関数を足す（ボタンの data-act は know〜 で始める）
import { LORDS } from '../data/lords.js';
import { DEX, DEX_SETS, initDex, viewDex, viewDexSet, dexAct, dexSetAct, dexOf, dexInput } from './dex.js';
import { NIGHT_PAIRS, NAMELESS_PAIRS, DAY1_ORDER, DLC_BOSSES, CLUE_EVENTS, CLUE_SHIFTS, NOT_NAMELESS_SHIFT } from '../data/boss_clues.js';

let H;  // app.js から受け取る道具（ico, esc, pressed, wheel, viewEnemies, ui）
export function initKnowledge(helpers) { H = helpers; initDex(helpers); }
export { dexInput };

// icon：白い型の絵（色はアプリ側で付ける）
// 並び（12/16 管理人）：ボス不明チェッカー・クイズ・ダメージ計算を上に
export const KNOW_TOPICS = [
  { id: 'boss', name: 'ボス不明チェッカー', icon: 'icons/know/unknown.png', sub: 'ボス不明の夜の王を絞り込む' },
  { id: 'quiz', name: 'クイズ', icon: 'icons/know/quiz.svg', sub: '知識をクイズで確かめる' },
  { id: 'calc', name: 'ダメージ計算', icon: 'icons/know/calc.svg', sub: '武器・魔術・祈祷のダメージを計算する' },
  { id: 'enemies', name: '敵詳細データ', icon: 'icons/tabs/enemies.png', sub: '敵のデータを調べる' },
  { id: 'events', name: '地変・襲撃', icon: 'icons/know/event.svg', sub: '襲撃イベントの報酬・地変の恩寵を調べる' },
  { id: 'bases', name: '拠点', icon: 'icons/know/base.svg', sub: '拠点の属性・ルーン・出るボスを調べる' },
  { id: 'shop', name: '村、レジェンド商人', icon: 'icons/know/shop.svg', sub: '商人の品ぞろえを調べる' },
  { id: 'zukan', name: '武具・スペル・アイテム', icon: 'icons/know/weapon.svg', sub: '武器・戦技・魔術・祈祷・アイテムを調べる' },
  { id: 'effects', name: '遺物・付帯効果', icon: 'icons/know/relic.svg', sub: '遺物効果・付帯効果と重ね掛けを調べる' },
];
// 一覧の大枠（12/22 てち「あそぶ・知る みたいな大枠」）。項目を足したら、ここのどれかにも入れる
const KNOW_GROUPS = [
  ['使う', ['boss', 'calc', 'shop']],
  ['遊ぶ', ['quiz', 'kotsubo', 'shitsuji']],
  ['知る', ['enemies', 'events', 'bases', 'zukan', 'effects']],
];
// 知識の項目ではないが一覧に出すもの：押すと別の画面へ（12/22 てち「遊ぶに壺渡りも」）
const KNOW_LINKS = { kotsubo: { id: 'kotsubo', name: '壺渡り', icon: 'icons/know/jar.svg', act: 'kotsuboOpen' },
  shitsuji: { id: 'shitsuji', name: '執事人形の1日', icon: 'icons/know/doll.svg', act: 'shitsujiOpen' } };  // ミニゲーム（別のページ：shitsuji/）。1/1 管理人
const topicOf = () => KNOW_TOPICS.find(t => t.id === H.ui().topic);
export const knowledgeSub = () => topicOf()?.sub || 'ゲームの知識を調べる';

// 左上の「‹ 知識」。記録タブのボタンから開いたとき（from）は「‹ 記録」で元の所へ戻り、右のボタンで商人とボス不明チェッカーを行き来できる（12/23 おたより）
const MATCH_TOPICS = { shop: ['boss', 'ボス不明チェッカー'], boss: ['shop', '商人'] };
function backRow(t) {
  const to = H.ui().from === 'record' && MATCH_TOPICS[t.id];
  return to ? `<div class="know-from"><button class="know-back" data-act="matchBack">記録</button><button class="know-to" data-act="matchGo" data-v="${to[0]}">${to[1]}</button></div>`
    : '<button class="know-back" data-act="knowTopic" data-v="">知識</button>';
}
export function viewKnowledge() {
  const t = topicOf();
  if (!t) return viewMenu();
  const topics = { enemies: H.viewEnemies, boss: viewBossChecker, calc: viewCalc, quiz: viewQuiz, shop: viewShop };
  return `<div class="stack-lg">${backRow(t)}${DEX_SETS[t.id] ? viewDexSet(t.id) : DEX[t.id] ? viewDex(t.id) : topics[t.id]()}</div>`;
}
// 知識のデータ（夜の王・敵・図鑑・ダメージ計算など）を神攻略wiki に合わせて直した日。ゲーム本体のアプデの後に wiki を確かめて直したら、この日付も変える（12/17 長期運営の決めごと）
const DATA_UPDATED = '2026-12-24';
const mask = src => `<span class="know-ico" style="-webkit-mask-image:url('${src}');mask-image:url('${src}')" aria-hidden="true"></span>`;
function viewMenu() {
  return `<div class="know-menu">
    ${KNOW_GROUPS.map(([name, ids]) => `<section class="know-group"><h3 class="know-group-head">${name}</h3>
      ${ids.map(id => KNOW_TOPICS.find(t => t.id === id) || KNOW_LINKS[id]).filter(Boolean).map(t => `<button class="know-row" data-act="${t.act || 'knowTopic'}" data-v="${t.id}">${mask(t.icon)}<b>${t.name}</b><span class="chev"></span></button>`).join('')}</section>`).join('')}
    <p class="know-soon">今後の追加をお楽しみに</p>
    <div class="know-src"><p>データ出典：<a href="https://kamikouryaku.net/nightreign_eldenring/" target="_blank" rel="noopener">神攻略wiki</a>（データの更新日：${DATA_UPDATED.replace(/-/g, '/')}）</p>
      <p>敵詳細データ：Elden Ring Nightreign - PvE Stats</p>
      <p>内容の誤り・修正のリクエストは<button class="link-btn" data-act="reportOpen" data-v="know">こちら</button>から</p></div>
  </div>`;
}

// ボタンが押されたとき。画面を描き直すなら true
export function knowledgeAct(a, v) {
  const ui = H.ui(), c = (ui.boss ||= {});
  if (a === 'knowTopic') { if (ui.topic === 'calc') CALC?.calcLeave(); ui.topic = v; return true; }
  if (a === 'knowDexSet') { if (DEX_SETS[ui.topic]) dexSetAct(ui.topic, v); return true; }  // 図鑑・効果辞典の上のボタン
  if (a.startsWith('knowDex')) return dexOf(ui.topic) ? dexAct(dexOf(ui.topic), a, v) : false;
  if (a === 'knowReset') { ui.boss = { detail: c.detail, list: c.list }; return true; }
  if (a === 'knowDetail') { c.detail = !c.detail; return true; }
  if (a === 'knowList') { c.list = !c.list; return true; }
  // ボタン式の1日目・2日目（もう一度押すと外す）。1日目を選んだら2日目の欄へ動かす
  if (a === 'knowD1') { const was = c.d1; knowledgeWheel('bjD1', c.d1 === v ? '' : v); if (c.d1 && c.d1 !== was) H.scrollAfter('#bj-d2'); return true; }
  if (a === 'knowD2') { c.d2 = c.d2 === v ? '' : v; if (c.d2) H.scrollAfter('#bj-result'); return true; }
  const key = { knowEv: 'ev', knowShift: 'shift', knowNight: 'night' }[a];
  if (!key) return false;
  c[key] = c[key] === v ? '' : v;  // もう一度押すと外す
  return true;
}
// 1日目・2日目の欄（ドラム式）が止まったとき。変わったら true
export function knowledgeWheel(kind, v) {
  const c = (H.ui().boss ||= {}), key = { bjD1: 'd1', bjD2: 'd2' }[kind];
  if (!key || (c[key] || '') === v) return false;
  c[key] = v;
  if (key === 'd1' && c.d2 && c.d2 !== OTHER && !day2Options(c.d1).includes(c.d2)) c.d2 = '';  // ありえなくなった2日目は外す
  return true;
}

// ---------- クイズ（12/15）：中身は quiz.js。開いたときに初めて読み込む（問題のもとになる図鑑のデータが大きいため） ----------
let QUIZ = null, quizLoading = false;
function viewQuiz() {
  if (!QUIZ && !quizLoading) {
    quizLoading = true;
    import('./quiz.js').then(m => { QUIZ = m; m.initQuiz({ esc: H.esc, post: H.post, getJSON: H.getJSON, toast: H.toast, countEvent: H.countEvent }); m.loadQuiz(); const r = document.getElementById('quiz-root'); if (r) r.innerHTML = m.quizInner(); },
      err => { console.error(err); quizLoading = false; const r = document.getElementById('quiz-root'); if (r) r.innerHTML = '<p class="hint">読み込めませんでした。通信のよい所で開き直してください。</p>'; });
  }
  return `<div id="quiz-root" class="quiz">${QUIZ ? QUIZ.quizInner() : '<p class="hint">読み込み中…</p>'}</div>`;
}

// ---------- 商人（12/18 おたより）：中身は merchant.js。開いたときに初めて読み込む ----------
let SHOP = null, shopLoading = false;
function viewShop() {
  if (!SHOP && !shopLoading) {
    shopLoading = true;
    import('./merchant.js').then(m => { SHOP = m; m.initShop({ esc: H.esc, toKata: H.toKata }); const r = document.getElementById('shop-root'); if (r) r.innerHTML = m.shopInner(); },
      err => { console.error(err); shopLoading = false; const r = document.getElementById('shop-root'); if (r) r.innerHTML = '<p class="hint">読み込めませんでした。通信のよい所で開き直してください。</p>'; });
  }
  return `<div id="shop-root" class="shop stack-lg">${SHOP ? SHOP.shopInner() : '<p class="hint">読み込み中…</p>'}</div>`;
}

// ---------- ダメージ計算（12/16 まで「試験版」）：中身は calc.js。開いたときに初めて読み込む（データが大きいので、起動を重くしない） ----------
let CALC = null, calcLoading = false;
function viewCalc() {
  if (!CALC && !calcLoading) {
    calcLoading = true;
    import('./calc.js').then(m => { CALC = m; m.calcPaint(); }, err => { console.error(err); calcLoading = false; const r = document.getElementById('calc-root'); if (r) r.innerHTML = '<p class="hint">読み込めませんでした。通信のよい所で開き直してください</p>'; });
  }
  return `<div id="calc-root" class="calc">${CALC ? CALC.calcInner() : '<p class="hint">読み込み中…</p>'}</div>`;
}

// ---------- ボス不明チェッカー ----------
const DLC = new Set(DLC_BOSSES);
const OTHER = '__other';  // 2日目の欄の「その他」
const d2Of = r => [...r[2], ...(r[3] || [])];
const uniq = xs => [...new Set(xs)];
const dlcLast = xs => [...xs.filter(x => !DLC.has(x)), ...xs.filter(x => DLC.has(x))];
const ALL_D2 = dlcLast(uniq([...NIGHT_PAIRS.flatMap(d2Of), ...NAMELESS_PAIRS.flatMap(([, b]) => b)]));
// 1日目の夜ボスのあとに出る2日目の夜ボス
function day2Options(d1) {
  if (!d1) return ALL_D2;
  return dlcLast(uniq([...NIGHT_PAIRS.filter(r => r[1].includes(d1)).flatMap(d2Of), ...NAMELESS_PAIRS.filter(([a]) => a === d1).flatMap(([, b]) => b)]));
}
// その王でこのイベントが起きるか（新たなる脅威は、大空洞ならほかの王でも起きる）
// DLCの襲撃イベント（deepAny）は、浅き夜と選んだときだけ絞る（深き夜・分からないときは、どの夜の王でもありえる）
const evFits = (ev, id, shift, night) => !ev || (ev.deepAny && night !== 'normal') || ev.lords.includes(id) || (shift === '大空洞' && (ev.caveAny || (ev.caveLords || []).includes(id)));  // caveAny＝大空洞ではどの夜の王でも（狂い火）

// 選んだ手がかりで、夜の王ごとに「ありえる」か（決まりは boss_clues.js の上の説明のとおり）
export function judgeBoss(c) {
  const ev = CLUE_EVENTS.find(e => e.id === c.ev);
  const fits = r => (!c.d1 || r[1].includes(c.d1)) && (!c.d2 || d2Of(r).includes(c.d2));
  const res = {};
  LORDS.forEach(l => { res[l.id] = l.id !== 'final' && NIGHT_PAIRS.some(r => r[0] === l.id && fits(r)) && evFits(ev, l.id, c.shift, c.night); });
  // ナメレス：DLCの夜ボスは出ない。発生イベントは起きない（大空洞の新たなる脅威だけ例外）。
  // 1日目・2日目がほかの王の組み合わせにあって、ナメレスの組み合わせにないなら外す。どの王の組み合わせにもないならナメレス
  let nm = !DLC.has(c.d1) && !DLC.has(c.d2) && evFits(ev, 'final', c.shift, c.night) && !(NOT_NAMELESS_SHIFT[c.d1] || []).includes(c.shift);
  if (nm && c.d1 && c.d2) {
    const known = NAMELESS_PAIRS.some(([a, b]) => a === c.d1 && b.includes(c.d2));
    const inLordTable = NIGHT_PAIRS.some(r => r[1].includes(c.d1) && d2Of(r).includes(c.d2));
    if (!known && inLordTable) nm = false;
  }
  res.final = nm;
  return res;
}

function viewBossChecker() {
  const { ico, esc, pressed, wheel } = H;
  const c = (H.ui().boss ||= {});
  const res = judgeBoss(c);
  const left = LORDS.filter(l => res[l.id]);
  const chip = (act, v, label, on) => `<button class="chip small" data-act="${act}" data-v="${esc(v)}" ${pressed(on)}>${label}</button>`;
  const opt = names => names.map(n => ({ id: n }));
  const name = n => n === OTHER ? 'その他' : esc(n).replace('＆', '＆<wbr>');
  const d1s = opt(DAY1_ORDER), d2s = opt([...day2Options(c.d1), ...(c.d1 ? [OTHER] : [])]);
  const ev = CLUE_EVENTS.find(e => e.id === c.ev);
  const picked = [{ normal: '浅き夜', deep: '深き夜' }[c.night], ev?.name, c.shift].filter(Boolean);
  const evChips = kind => CLUE_EVENTS.filter(e => e.kind === kind).map(e => chip('knowEv', e.id, esc(e.name), c.ev === e.id)).join('');
  const grid = (act, xs, cur) => H.pickGrid(act, xs, cur, n => n === OTHER ? 'その他' : n);
  return `<div class="card-sec bj-card">
      ${H.pickBtns() ? `<div class="pick-grid-wrap"><div class="pick-head"><div class="wheel-label">1日目</div>${H.pickModeSwitch()}</div>${grid('knowD1', d1s, c.d1 || '')}</div>
        <div class="pick-grid-wrap" id="bj-d2"><div class="wheel-label">2日目</div>${grid('knowD2', d2s, c.d2 || '')}</div>`
      : `<div class="pick-head end">${H.pickModeSwitch()}</div><div class="wheels bj-wheels">
        <div class="wheel-col"><div class="wheel-label">1日目</div>${wheel('bjD1', d1s, c.d1 || '', name, true)}</div>
        <div class="wheel-col"><div class="wheel-label">2日目</div>${wheel('bjD2', d2s, c.d2 || '', name, true)}</div>
      </div>`}
      <div class="bj-detail ${c.detail ? 'open' : ''}">
        <button class="sec-toggle" data-act="knowDetail" aria-expanded="${!!c.detail}"><span>イベント・地変など</span>${picked.length ? `<small>${picked.map(esc).join('・')}</small>` : ''}<span class="chev"></span></button>
        ${c.detail ? `<div class="bj-detail-body">
          <p class="flag-label">夜</p><div class="chips">${[['normal', '浅き夜'], ['deep', '深き夜']].map(([v, l]) => chip('knowNight', v, l, c.night === v)).join('')}</div>
          <p class="flag-label">襲撃イベント</p><div class="chips">${evChips('raid')}</div>
          ${ev?.deepAny && c.night !== 'normal' ? '<p class="hint">三つ首の獣・霧の裂け目・安寧者たちは、深き夜ではどの夜の王でも起きます。「浅き夜」を選ぶと絞り込めます。</p>' : ''}
          <p class="flag-label">発生イベント</p><div class="chips">${evChips('occur')}</div>
          <p class="flag-label">地変</p><div class="chips">${CLUE_SHIFTS.map(s => chip('knowShift', s, s, c.shift === s)).join('')}</div>
        </div>` : ''}
      </div>
    </div>
    <div class="card-sec bj-result" id="bj-result">
      <div class="bj-result-head"><p class="flag-label">${left.length === 1 ? '夜の王' : `可能性のある夜の王（${left.length}）`}</p>
        ${c.d1 || c.d2 || c.ev || c.shift ? '<button class="ghost small" data-act="knowReset">リセット</button>' : ''}</div>
      ${left.length ? `<div class="bj-lords ${left.length === 1 ? 'one' : ''}">${left.map(l => `<span class="bj-lord">${ico('lord', l.id)}${esc(l.name)}</span>`).join('')}</div>`
        : '<p class="hint">該当なし</p>'}
    </div>
    ${bossList(c)}`;
}
// 夜の王ごとのボス一覧（12/18 おたより）：組み合わせの表（NIGHT_PAIRS）から、1日目・2日目に出ることがある夜の強敵を並べる
// ナメレスは DLC 以外の夜の強敵がすべて出ることがあるので、名前は並べずに一言だけ
function bossList(c) {
  const { ico, esc } = H;
  const foes = xs => `<div class="bj-foes">${xs.map(n => `<span>${esc(n)}</span>`).join('')}</div>`;
  const rows = LORDS.map(l => {
    const P = NIGHT_PAIRS.filter(r => r[0] === l.id);
    const body = l.id === 'final' ? '<p class="hint">DLC以外の夜の強敵が、すべて出ることがあります</p>'
      : `<p class="flag-label">1日目</p>${foes(uniq(P.flatMap(r => r[1])))}<p class="flag-label">2日目</p>${foes(uniq(P.flatMap(d2Of)))}`;
    return `<div class="subpanel bj-list-row"><p class="bj-list-lord">${ico('lord', l.id)}${esc(l.name)}</p>${body}</div>`;
  }).join('');
  return `<div class="card-sec bj-list"><div class="bj-detail ${c.list ? 'open' : ''}">
      <button class="sec-toggle" data-act="knowList" aria-expanded="${!!c.list}"><span>夜の王ごとのボス一覧</span><span class="chev"></span></button>
      ${c.list ? `<div class="bj-detail-body">${rows}</div>` : ''}
    </div></div>`;
}
