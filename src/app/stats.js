// 統計タブ（12/23 てち：作り直し。app.js から分けた）
// 上から：自分／みんな → 絞り込み（すべて・通常・常夜の切り替えはいつも見える。期間・深度・人数は押すと選べる。下が全部そろって変わる）→ まとめ → 早見表（夜の王×夜渡り）→ ランキング
// 勝率の良し悪しは、早見表のマスと同じ色（平均より上＝緑、下＝赤）だけで見せる。横線の棒は感覚的でないのでやめた（12/23 てち）
// 早見表の絵・ランキングの行を押すと、くわしい画面（lord_analysis.js。下から出る）が開く
// 自分（K='m'）は端末の戦績から myAgg で、みんな（K='g'）は受け取り口（tools/online/apps_script.gs の statsOut_）で、同じ形に数える
import { LORDS } from '../data/lords.js';
import { CHARS, FAV_WEAPONS } from '../data/characters.js';
import { STYLES, WEAPON_TYPES, MATCH, RUN_FLAGS, SHIFTS } from '../data/labels.js';
import { buildsFor } from './builds.js';
import { UNK, lordDetail, charDetail, styleGroupName, styleFull, sameAsOf } from './lord_analysis.js';
let S, LORD, CHAR, esc, pct, pressed, ico, net, render, renderSheet, ONLINE_URL, liveRuns, runBuild, effWeapon, offFavWeapon, weaponTypesOf, targetsOf, levelOf, friendsOf, friendSlots, bossesOf,
  today, daysAgo, onlinePrefs, loadPublic, PUB, EVENT, RUN_FLAG, SHIFT, MATCHM, MATE_STYLE, styleTop, scrollTop, readCache, writeCache;
export function initStats(h) {
  ({ S, LORD, CHAR, esc, pct, pressed, ico, net, render, renderSheet, ONLINE_URL, liveRuns, runBuild, effWeapon, offFavWeapon, weaponTypesOf, targetsOf, levelOf, friendsOf, friendSlots, bossesOf,
    today, daysAgo, onlinePrefs, loadPublic, PUB, EVENT, RUN_FLAG, SHIFT, MATCHM, MATE_STYLE, styleTop, scrollTop, readCache, writeCache } = h);
}

// ---------- 状態 ----------
const noFilter = () => ({ period: 'all', from: '', to: '', mode: 'all', depths: [], ever: 'all', party: 'all' });
// f＝絞り込み（自分とみんなで共通。切り替えても残るので、同じ条件で見比べられる）。ui＝自分・みんなそれぞれの見ている所
export const statsState = () => ({ scope: 'mine', f: noFilter(), fOpen: '', info: '', ui: { m: {}, g: {} } });
const F = () => S.stats.f, K = () => S.stats.scope === 'all' ? 'g' : 'm', U = () => S.stats.ui[K()];
const MIN = { m: 5, g: 10 };  // これより少ない所は参考として薄く出す
const RANK_PAGE = 10;
export const FEW = 5;  // 型の中の武器は、はじめは5つまで（下のみんなのビルドが遠くならないように。残りは押すと出る）
const num = n => Number(n).toLocaleString('ja-JP');

// ---------- 絞り込み（通常／常夜・期間・深度・人数） ----------
const PERIODS = [['all', '全期間'], ['30', '30日'], ['7', '7日'], ['today', '今日'], ['custom', '指定']];
const NIGHTS = [['all', 'すべて'], ['normal', '浅き夜'], ['deep', '深き夜']];
const EVERS = [['all', 'すべて'], ['normal', '通常'], ['ever', '常夜']];
const PARTIES = [['all', '全人数'], ['solo', 'ソロ'], ['duo', 'デュオ'], ['trio', 'トリオ'], ['multi', 'マルチ']];  // マルチ＝デュオとトリオ
const md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '';
function range() {
  const f = F(), p = f.period;
  return p === 'today' ? { from: today(), to: today() } : p === '30' || p === '7' ? { from: daysAgo(+p - 1), to: today() } : p === 'custom' ? { from: f.from, to: f.to } : { from: '', to: '' };
}
const rangeOk = () => { const f = F(); return f.period !== 'custom' || (!!f.from && !!f.to && f.from <= f.to && f.to <= today()); };
const periodName = () => { const f = F(); return f.period === 'custom' ? (f.from === f.to ? md(f.from) : `${md(f.from)}〜${md(f.to)}`) : { all: '全期間', 30: '30日', 7: '7日', today: '今日' }[f.period]; };
const nightName = () => { const f = F(); return [f.depths.length ? `深度${f.depths.join('･')}` : f.mode === 'deep' ? '深き夜' : f.mode === 'normal' ? '浅き夜' : '', f.ever === 'ever' ? '常夜' : f.ever === 'normal' ? '通常' : ''].filter(Boolean).join('・'); };
// ボタンの中に出す短い名前（幅がないので、2〜4文字くらい。空＝絞っていない）
const periodShort = () => { const f = F(); return f.period === 'all' ? '' : f.period === 'custom' ? '指定' : periodName(); };
const depthShort = () => { const f = F(), d = f.depths; return !d.length ? { deep: '深き', normal: '浅き' }[f.mode] || '' : d.length < 3 ? `深${d.join('･')}` : +d.at(-1) - d[0] === d.length - 1 ? `深${d[0]}〜${d.at(-1)}` : '深度'; };
const partyName = () => PARTIES.find(x => x[0] === F().party)[1];
const pills = () => [['period', '期間', periodShort(), periodName()], ['night', '深度', depthShort(), nightName()], ['party', '人数', F().party === 'all' ? '' : partyName(), partyName()]];
// 今の絞り込みを文字に（くわしい画面の見出しの下・共有）。何も絞っていなければ空
export const filterText = () => [F().period !== 'all' && periodName(), nightName(), F().party !== 'all' && partyName()].filter(Boolean).join('・');
// 統計タブの上と、くわしい画面の上（12/24 てち）に同じものを置く。絞り込み（S.stats.f）は共通で、選択肢を開いているか（fOpen）は置いた所（タブ＝S.stats・くわしい画面＝S.sheet）ごとに持つ
function filterBar(at) {
  const op = at.fOpen, f = F(), P = pills();
  const btn = ([k, base, short, name]) => `<button class="st-f ${short ? 'on' : ''}" data-act="stF" data-v="${k}" aria-expanded="${op === k}" aria-label="${base}で絞り込む${short ? `（今は${name}）` : ''}"><span>${short || base}</span><i class="chev" aria-hidden="true"></i></button>`;
  const opts = (k, list, cur) => `<div class="st-opts" role="group">${list.map(([v, l]) => `<button data-act="stSet" data-k="${k}" data-v="${v}" ${pressed(cur === v)}>${l}</button>`).join('')}</div>`;
  const body = op === 'period' ? opts('period', PERIODS, f.period) + (f.period === 'custom' ? `<div class="g-dates"><input type="date" data-stdate="from" value="${f.from}" max="${today()}" aria-label="集計の開始日"><span>〜</span><input type="date" data-stdate="to" value="${f.to}" max="${today()}" aria-label="集計の終了日"></div>${rangeOk() ? '' : '<p class="hint">開始日は終了日より前にしてください。</p>'}` : '')
    : op === 'night' ? `${opts('mode', NIGHTS, f.mode)}
        <div class="st-optrow"><span>深度</span><div class="st-opts" role="group" aria-label="深度（いくつでも）">${[1, 2, 3, 4, 5].map(n => `<button data-act="stDepth" data-v="${n}" ${pressed(f.depths.includes(String(n)))}>${n}</button>`).join('')}</div></div>`
    : op === 'party' ? opts('party', PARTIES, f.party) : '';
  return `<div class="st-fbar"><div class="st-frow"><div class="st-ever" role="group" aria-label="通常と常夜の切り替え">${EVERS.map(([v, l]) => `<button data-act="stSet" data-k="ever" data-v="${v}" ${pressed(f.ever === v)}>${l}</button>`).join('')}</div>${P.map(btn).join('')}</div>
    ${body ? `<div class="st-pop">${body}${P.filter(x => x[2]).length > 1 ? '<button class="st-fclear" data-act="stClear" data-v="pills">期間・深度・人数をまとめて外す</button>' : ''}</div>` : ''}</div>`;
}

// ---------- 自分の戦績を数える ----------
const partyOk = (r, p) => p === 'all' || (p === 'multi' ? r.party === 'duo' || r.party === 'trio' : r.party === p);  // 人数を入れていない記録は「全人数」のときだけ数える
export function myRuns() {
  const f = F(), { from, to } = range();
  return liveRuns().filter(r => (!from || r.date >= from) && (!to || r.date <= to) && partyOk(r, f.party) && (f.mode === 'all' || (r.mode === 'deep') === (f.mode === 'deep'))
    && (!f.depths.length || f.depths.includes(String(r.depth))) && (f.ever === 'all' || !!r.everdark === (f.ever === 'ever')));
}
// 端末の戦績を、みんなの統計の受け取り口と同じ形に数える（tools/online/apps_script.gs の集計と同じ決まり）
export function myAgg(runs) {
  const add = (m, k, win) => { const x = m[k] || (m[k] = { n: 0, w: 0 }); x.n++; if (win) x.w++; };
  const add2 = (m, a, b, win) => add(m[a] || (m[a] = {}), b, win);
  const inc = (m, a, b) => { const x = m[a] || (m[a] = {}); x[b] = (x[b] || 0) + 1; };
  // 夜の王×夜渡り×型ごとの武器種・狙い・系統（受け取り口の lordstyle と同じ形。入れていないものは ''。12/17）
  const addSX = (m, key, b, win, pid) => { const X = ((m[key] ||= {})[b.style] ||= { wt: {}, tg: {}, sp: {}, pr: {} }), one = (mm, k) => { const a = mm[k] || (mm[k] = [0, 0]); a[0]++; if (win) a[1]++; };
    const wts = weaponTypesOf(b), tgs = targetsOf(b), sps = b.spec || [];
    (wts.length ? wts : ['']).forEach(t => one(X.wt, t)); (tgs.length ? tgs : ['']).forEach(t => one(X.tg, t)); (sps.length ? sps : ['']).forEach(t => one(X.sp, t)); if (pid) one(X.pr, pid); };  // pr＝使った自分のビルド（自分の統計だけ。12/24）
  const out = { lordStyleX: {}, total: { n: 0, w: 0 }, lord: {}, char: {}, lordChar: {}, styleW: {}, weaponW: {}, weaponOff: {}, depthW: {}, loss: {}, lordLoss: {}, lordDepth: {},
    styleWeaponW: {}, lordParty: {}, lossBy: { d1: {}, d2: {} }, matchW: {}, mateW: {}, friendW: {}, friendChar: {}, lordFoe: {}, lordCharStyleW: {},
    unk: { lordStyleX: {}, lord: {}, lordChar: {}, lordDepth: {}, lordParty: {}, lordCharStyleW: {}, lordLoss: {}, lordFoe: {}, real: {} }, eventW: {}, flagW: {}, shiftW: {}, nbossW: {}, mateStyleW: {}, foeCS: { d1: {}, d2: {} }, levelW: {}, charSW: {}, depthCP: {} };
  runs.forEach(r => {
    const win = r.result === 'win', lord = r.lordId + (r.everdark ? ':ever' : ''), b = runBuild(r);
    const dk = r.mode === 'deep' ? 'deep' + (r.depth || '') : 'normal';
    add(out, 'total', win); add(out.lord, lord, win); add(out.char, r.charId, win); add(out.lordChar, `${lord}/${r.charId}`, win);
    if (b?.style) add(out.styleW, b.style, win);
    if (levelOf(r)) add(out.levelW, levelOf(r), win);  // 終わったときのレベル（自分の統計だけ。みんなの統計には送らない）
    friendsOf(r).forEach(n => add(out.friendW, n, win));  // 一緒に遊んだ人（12/9。自分の統計だけ）
    if (r.friendPos) friendSlots(r).forEach((n, i) => { const m = (r.mates || [])[i]; if (n && CHAR[m]) inc(out.friendChar, n, m); });  // その人が使った夜渡り（12/16。名前と夜渡りを味方ごとに入れた戦績だけ）
    if ((r.flags || []).includes('event') && EVENT[r.event]) add(out.eventW, r.event, win);  // 襲撃・発生イベント（12/9。自分の統計だけ）
    (r.flags || []).forEach(x => { if (RUN_FLAG[x]) add(out.flagW, x, win); });  // 地図欠損・ボス不明・地変・襲撃・エラー落ちの回数（12/10。自分の統計だけ）
    if ((r.flags || []).includes('shift') && SHIFT[r.shift]) add(out.shiftW, r.shift, win);  // 地変の種類ごと（12/14 おたより）
    bossesOf(r).forEach((n, i) => { if (n) add(out.nbossW, `${i + 1}|${n}`, win); });  // 1日目・2日目の夜ボス（12/9。自分の統計だけ）
    const wt = effWeapon(b); if (wt) { add(out.weaponW, wt, win); if (offFavWeapon(r.charId, b)) add2(out.weaponOff, wt, r.charId, win); if (b?.style) add2(out.styleWeaponW, b.style, wt, win); add2((out.charSW[r.charId] ||= {}), b?.style || '', wt, win); }  // charSW＝夜渡り→型→メイン武器（12/24。型・武器のランキングを夜渡りで絞る）
    if (b?.style) { add2(out.lordCharStyleW, `${lord}/${r.charId}`, b.style, win); addSX(out.lordStyleX, `${lord}/${r.charId}`, b, win, r.presetId); }
    add(out.depthW, dk, win); add2(out.lordDepth, lord, dk, win);
    { const C = ((out.depthCP[dk] ||= {})[r.charId] ||= {}), a = (C[r.party || ''] ||= [0, 0]); a[0]++; if (win) a[1]++; }  // 深度→夜渡り→人数：[回数, 勝ち]（12/24。ランキングの深度を夜渡りで絞る・人数ごとの勝率）
    if (r.party && r.party !== 'solo') { if (MATCHM[r.match]) add(out.matchW, r.match, win); (r.mates || []).forEach((m, i) => { if (CHAR[m]) { add(out.mateW, m, win); const st = (r.mateStyles || [])[i]; if (MATE_STYLE[st]) inc(out.mateStyleW, m, st); } }); }  // 組み方・味方の夜渡り（12/1）
    if (r.party) add2(out.lordParty, lord, r.party, win);
    if (!win) { const la = r.lossAt || 'unknown'; out.loss[la] = (out.loss[la] || 0) + 1; inc(out.lordLoss, lord, la);
      if (la === 'd1' || la === 'd2') { inc(out.lossBy, la, r.lossBy || '');
        if (r.lossBy) { inc((out.lordFoe[lord] ||= {}), la, r.lossBy); inc((out.foeCS[la][r.lossBy] ||= {}), r.charId, b?.style || ''); } } }  // 倒された夜の強敵 → 負けた夜渡り → 型（1日目・2日目それぞれ。型なしは ''。12/24）
    // ボス不明だった試合（12/16）：夜の王の代わりに unknown として、別の入れ物（unk）に数える。real＝正体の夜の王
    if ((r.flags || []).includes('bossUnknown')) { const X = out.unk, uk = 'unknown' + (r.everdark ? ':ever' : '');
      add(X.lord, uk, win); add(X.lordChar, `${uk}/${r.charId}`, win); add2(X.lordDepth, uk, dk, win); if (r.party) add2(X.lordParty, uk, r.party, win);
      if (b?.style) { add2(X.lordCharStyleW, `${uk}/${r.charId}`, b.style, win); addSX(X.lordStyleX, `${uk}/${r.charId}`, b, win, r.presetId); } add2(X.real, uk, r.lordId, win);
      if (!win) { const la = r.lossAt || 'unknown'; inc(X.lordLoss, uk, la); if ((la === 'd1' || la === 'd2') && r.lossBy) inc((X.lordFoe[uk] ||= {}), la, r.lossBy); } }
  });
  return out;
}

// ---------- みんなの統計を読み込む ----------
const GLOBALS = {};
export const resetGlobal = () => Object.values(GLOBALS).forEach(x => { x.at = 0; });  // 次に開いたときは取り直す
// 受け取り口に渡す絞り込み（stats と lordstyle で共通）。何も絞っていなければ空の文字
export function filterQuery() {
  const f = F(), r = range(), q = new URLSearchParams();
  if (r.from || r.to) { q.set('from', r.from); q.set('to', r.to); }
  if (f.mode !== 'all') q.set('mode', f.mode);
  if (f.depths.length) q.set('depth', f.depths.join(','));
  if (f.party !== 'all') q.set('party', f.party);
  if (f.ever !== 'all') q.set('ever', f.ever);
  return q.toString();
}
export function loadGlobal() {
  const q = filterQuery(), G = (GLOBALS[q] ||= { data: q ? null : readCache('stats'), at: 0, loading: false, failed: false, unsupported: false });  // 絞っていないときは前回の結果をすぐ出す
  if (G.loading || !rangeOk() || Date.now() - G.at < 3 * 60e3) return G;
  G.loading = true;
  const want = new URLSearchParams(q), g = k => want.get(k) || '';
  net(`${ONLINE_URL}?type=stats${q ? '&' + q : ''}`).then(res => res.json()).then(d => { if (!d.ok) throw new Error('bad');
      // 絞り込みに対応していない受け取り口（古い版）は、絞り込みを無視して返すので、使わない
      const df = d.filter || {}; G.unsupported = (d.range?.from || '') !== g('from') || (d.range?.to || '') !== g('to') || ['mode', 'depth', 'party', 'ever'].some(k => String(df[k] || '') !== g(k));
      G.data = G.unsupported ? null : d; G.failed = false; G.at = Date.now(); if (!q) writeCache('stats', d); },
    () => { G.failed = true; G.at = Date.now() - 2 * 60e3; })  // 失敗したときは1分あけてからやり直す（すぐにやり直すと、通信できないときに読み込みが止まらず画面が固まるため）
    .finally(() => { G.loading = false; if (S.tab === 'stats') render(); });
  return G;
}

// ---------- 部品 ----------
export const sum = xs => xs.reduce((a, x) => ({ n: a.n + (x?.n || 0), w: a.w + (x?.w || 0) }), { n: 0, w: 0 });
const byId = (obj, idOf = k => k.split(':')[0]) => { const out = {}; Object.entries(obj || {}).forEach(([k, x]) => { const id = idOf(k); if (id != null) out[id] = sum([out[id], typeof x === 'number' ? { n: x, w: 0 } : x]); }); return out; };  // 通常と常夜を合わせる
const nw = x => Array.isArray(x) ? { n: x[0], w: x[1] } : x;  // みんなの統計の細かい表は [回数, 勝ち] の短い形
const go = '<i class="b-go" aria-hidden="true"></i>';
const infoBtn = (k, label) => `<button class="info-btn" data-act="stInfo" data-v="${k}" aria-label="${label}の説明" aria-expanded="${S.stats.info === k}">!</button>`;
const infoText = (k, text) => S.stats.info === k ? `<p class="hint info-text">${text}</p>` : '';
// 文字だけの切り替え（下に金の線。ビルドタブの「すべて・近接…」と同じ見た目）
export const tabs = (act, list, cur, label) => `<div class="st-tabs" role="group" aria-label="${label}">${list.map(([v, l]) => `<button data-act="${act}" data-v="${v}" ${pressed(cur === v)}>${l}</button>`).join('')}</div>`;
// 勝率の色（早見表のマスと、行の右の勝率で同じ）：平均より上は緑、下は赤。差が大きいほど濃い。少ない所（few）は薄く。文字が読めるように、濃さには上限をつける
// 50%で分けると、みんなの統計は全部が緑になるので、平均との差で決める（12/23）
export const heat = (x, avg, few) => { const d = x.w / x.n - avg, t = Math.min(1, Math.abs(d) / (K() === 'g' ? .14 : .4)); return `style="background:color-mix(in srgb, var(${d >= 0 ? '--win' : '--loss'}) ${(4 + t * (d >= 0 ? 44 : 56) * (few ? .35 : 1)).toFixed(0)}%, var(--panel-2))"`; };
// 勝率の1行：名前・戦数・勝率
export function rateRow({ icon = '', name, x, avg, dim, act, v, open }) {
  const inner = `<span class="st-nm">${icon}<span>${esc(name)}</span></span><span class="st-n">${num(x.n)}戦</span><b class="st-p" ${heat(x, avg, dim)}>${pct(x.w / x.n)}</b>${act ? go : '<i></i>'}`;
  return act ? `<button class="st-r ${dim ? 'dim' : ''}" data-act="${act}" data-v="${esc(v)}" ${open == null ? '' : `aria-expanded="${open}"`}>${inner}</button>` : `<div class="st-r ${dim ? 'dim' : ''}">${inner}</div>`;
}
export const rateHead = avg => `<div class="st-cap"><span class="st-avg">平均勝率 <b>${pct(avg)}</b></span><span class="st-scale" aria-hidden="true">低い<i></i>高い</span></div>`;
// くわしい画面の列の名前（%だけだと何の数字か分かりにくい。12/24 てち）。下へ動かしても見えるように、一覧の外（上）に置く
export const colHead = name => `<div class="st-cap st-colh"><span>${name}</span><span>戦数</span><span>勝率</span></div>`;
const unkIcon = '<span class="la-unk" aria-hidden="true"></span>';
export const lordIcon = id => id === UNK.id ? unkIcon : ico('lord', id, F().ever === 'ever');

// ---------- まとめ ----------
// 連勝は浅き夜と深き夜で別に数える。両方あるときは押すと切り替え（最初は、よく遊ぶほう）
function streaks(chrono) {
  const of = list => { let now = 0, best = 0, cur = 0; for (let i = list.length - 1; i >= 0 && list[i].result === 'win'; i--) now++; list.forEach(r => { cur = r.result === 'win' ? cur + 1 : 0; best = Math.max(best, cur); }); return { n: list.length, now, best }; };
  return { deep: of(chrono.filter(r => r.mode === 'deep')), normal: of(chrono.filter(r => r.mode !== 'deep')) };
}
const big = (k, v, s, cls = '') => `<div class="st-k ${cls}"><span>${k}</span><strong>${v}</strong><small>${s}</small></div>`;
const winLose = x => `${num(x.w)}勝 ${num(x.n - x.w)}敗`;
function mySummary(runs) {
  const t = { n: runs.length, w: runs.filter(r => r.result === 'win').length }, chrono = [...runs].sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
  const st = streaks(chrono), both = st.deep.n && st.normal.n, kind = both && S.stats.streak ? S.stats.streak : st.deep.n >= st.normal.n ? 'deep' : 'normal', x = st[kind], kn = kind === 'deep' ? '深き' : '浅き';
  const last = chrono.slice(-30);
  return `<section class="card-sec st-sum"><div class="st-ks">${big('勝率', pct(t.w / t.n), winLose(t), 'main')}${big('戦数', num(t.n), esc(periodName()))}
      ${both ? `<button class="st-k" data-act="stStreak" data-v="${kind === 'deep' ? 'normal' : 'deep'}" aria-label="${kn}夜の連勝（押すと浅き夜と深き夜を切り替え）"><span>連勝 <em>${kn}⇄</em></span><strong>${x.now}</strong><small>最高 ${x.best}</small></button>` : big('連勝', x.now, `最高 ${x.best}`)}</div>
    ${last.length >= 5 ? `<div class="st-last" role="img" aria-label="直近${last.length}戦の勝ち負け。${last.filter(r => r.result === 'win').length}勝${last.filter(r => r.result !== 'win').length}敗"><span class="st-dots">${last.map(r => `<i class="${r.result === 'win' ? 'w' : 'l'}"></i>`).join('')}</span><small>直近${last.length}戦</small></div>` : ''}</section>`;
}
function allSummary(g) {
  const t = g.total, td = (g.byDate || {})[today()], f = F(), showDay = f.period === 'all' || range().to === today() && f.period !== 'today';
  const who = showDay && g.players ? `<i>${num(g.players)}人${filterText() ? '' : '参加中'}</i>` : '';  // 参加している人の数（12/24 てち）。絞り込んでいるときは、その範囲で記録した人の数
  return `<section class="card-sec st-sum"><div class="st-ks all">${big('勝率', pct(t.w / t.n), winLose(t), 'main')}${big('出撃', num(t.n), esc(periodName()) + who)}
    ${showDay ? big('今日の出撃', num(td?.n || 0), td?.n ? `勝率 ${pct(td.w / td.n)}` : 'まだなし') : big('参加者', num(g.players), '人')}</div></section>`;
}

// ---------- 早見表：夜の王（縦）×夜渡り（横） ----------
function matchCard(g) {
  const u = U(), val = u.val || 'rate', avg = g.total.w / g.total.n;
  return `<section class="card-sec st-match"><div class="sec-head"><h2>早見表${infoBtn('match', '早見表')}</h2>${tabs('stVal', [['rate', '勝率'], ['n', '出撃数']], val, 'マスの数字')}</div>
    ${infoText('match', `縦が夜の王、横が夜渡りです。マスを続けて2回押すと、その組み合わせの型・武器・ビルドが見られます。絵を押すと、その夜の王・夜渡りの全体が見られます。勝率は、緑が平均より上、赤が下。${MIN[K()]}戦より少ない所は参考なので、薄く出します。${F().ever === 'ever' ? '「-」は常夜がない夜の王です。' : ''}${g.unk?.lord && sum(Object.values(g.unk.lord)).n ? 'いちばん下の「？」はボス不明だった試合で、合計とは別に数えています。' : ''}`)}
    ${val === 'rate' ? rateHead(avg) : `<div class="st-cap"><span>色が濃いほど多い</span>${g.total.n >= 1000 ? '<span>1k＝1,000</span>' : ''}</div>`}${matrix(g, avg, val)}</section>`;
}
// いちばん右の列と「計」の行は合計（'*'）。「？」の行はボス不明（夜の王のほうにも入っているので、合計には足さない）
function matrix(g, avg, val) {
  const u = U(), min = MIN[K()], ever = F().ever === 'ever', lords = LORDS, M = {}, put = (x, ...ks) => ks.forEach(q => { M[q] = sum([M[q], x]); });
  Object.entries(g.lordChar || {}).forEach(([key, x]) => { const [l, c] = key.split('/'), id = l.split(':')[0]; if (LORD[id] && CHAR[c]) put(x, `${id}/${c}`, `${id}/*`, `*/${c}`, '*/*'); });
  Object.entries(g.unk?.lordChar || {}).forEach(([key, x]) => { const c = key.split('/')[1]; if (CHAR[c]) put(x, `${UNK.id}/${c}`, `${UNK.id}/*`); });
  const at = (l, c) => M[`${l}/${c}`] || { n: 0, w: 0 }, most = Math.max(1, ...lords.flatMap(l => CHARS.map(c => at(l.id, c.id).n))), mostSum = Math.max(1, ...lords.map(l => at(l.id, '*').n), ...CHARS.map(c => at('*', c.id).n));
  const lName = id => id === '*' ? '全部の夜の王' : id === UNK.id ? UNK.name : LORD[id].name, cName = id => id === '*' ? '全部の夜渡り' : CHAR[id].name;
  const short = n => n < 1000 ? n : `${n < 9950 ? +(n / 1000).toFixed(1) : Math.round(n / 1000)}k`;  // マスは3文字くらいしか入らない（正しい数は、押すと下に出る）
  const cell = (l, c) => { const x = at(l, c), all = l === '*' || c === '*', few = val === 'rate' && x.n < min;
    const bg = !x.n ? '' : val === 'rate' ? heat(x, avg, few) : `style="background:color-mix(in srgb, var(--deep) ${(6 + Math.min(1, x.n / (all ? mostSum : most)) * 44).toFixed(0)}%, var(--panel-2))"`;
    return `<button class="mx-cell ${x.n ? '' : 'none'} ${few ? 'few' : ''} ${all ? 'sum' : ''} ${u.cell === `${l}/${c}` ? 'on' : ''} ${val === 'n' && x.n >= 1000 ? 'big' : ''}" ${bg} data-act="stCell" data-v="${l}/${c}" aria-label="${lName(l)}×${cName(c)}${x.n ? `：${x.n}戦・勝率${pct(x.w / x.n)}` : '：まだなし'}">${!x.n ? '' : val === 'n' ? short(x.n) : Math.round(x.w / x.n * 100)}</button>`; };
  // 絵は押すとくわしい画面（0戦のものは押せない）
  const head = (kind, id, has, icon) => has ? `<button class="mx-${kind}" data-act="${kind === 'r' ? 'stLord' : 'stChar'}" data-v="${id}" aria-label="${kind === 'r' ? lName(id) : cName(id)}をくわしく">${icon}</button>` : `<span class="mx-${kind}">${icon}</span>`;
  // 常夜がない夜の王（ナメレス・ストラゲス）も、行は消さずに「-」で残す（12/23 てち。切り替えても表の形が変わらない）
  const noEver = id => ever && LORD[id]?.everdark === false && !at(id, '*').n;
  const naLine = id => `<span class="mx-r mx-na" role="img" aria-label="${lName(id)}は常夜なし">${ico('lord', id)}</span>` + '<span class="mx-cell none na" aria-hidden="true">-</span>'.repeat(CHARS.length + 1);
  const line = (id, icon) => noEver(id) ? naLine(id) : `${head('r', id, at(id, '*').n, icon)}${CHARS.map(c => cell(id, c.id)).join('')}${cell(id, '*')}`;
  const [sl, sc] = (u.cell || '/').split('/'), on = (sl === '*' || sl === UNK.id || LORD[sl]) && (sc === '*' || CHAR[sc]) && !noEver(sl) ? at(sl, sc) : null, more = sl !== '*' ? ['stLord', sl] : sc !== '*' ? ['stChar', sc] : null;
  return `<div class="mx st-mx"><span class="mx-corner"></span>${CHARS.map(c => head('h', c.id, at('*', c.id).n, ico('char', c.id))).join('')}<span class="mx-h mx-sum-h">計</span>
      ${lords.map(l => line(l.id, ico('lord', l.id, ever))).join('')}
      <span class="mx-r mx-sum-h">計</span>${CHARS.map(c => cell('*', c.id)).join('')}${cell('*', '*')}
      ${at(UNK.id, '*').n ? `<span class="mx-gap"></span>${line(UNK.id, unkIcon)}` : ''}</div>
    <div class="st-pick" aria-live="polite">${on ? `<p class="st-sel"><b>${lName(sl)} × ${cName(sc)}</b><span>${on.n ? `勝率 <b>${pct(on.w / on.n)}</b>${num(on.n)}戦 ${winLose(on)}` : 'まだ記録がありません'}</span></p>${more && on.n ? `<button class="st-more" data-act="${more[0]}" data-v="${more[1]}" ${more[0] === 'stLord' && sc !== '*' ? `data-open="${sc}"` : ''}>くわしく${go}</button>` : ''}` : '<span>マスを押すと勝ち負け、2回押すとくわしい分析</span>'}</div>`;
}

// ---------- ランキング ----------
// 仲間ごとに5つにまとめ、その中の項目を下の段で選ぶ。mine＝自分の統計だけ（みんなの統計には送らない項目）
const RANKS = [
  { id: 'char', name: '夜渡り', subs: [['char', '使った夜渡り'], ['mate', '味方'], ['friend', '味方の名前', true]] },
  { id: 'lord', name: '夜の王', subs: [['lord', '夜の王'], ['nboss', '夜ボス', true]] },
  { id: 'style', name: '型・武器', subs: [['style', '型'], ['weapon', '武器'], ['off', '得意武器以外']] },
  { id: 'foe', name: '敗北', subs: [['d1', '1日目'], ['d2', '2日目'], ['final', '最終戦']] },
  { id: 'etc', name: 'そのほか', subs: [['depth', '深度'], ['level', 'レベル', true], ['flag', 'あれば', true], ['event', 'イベント', true]] }];
const DEPTH = [['normal', '浅き夜'], ['deep1', '深度1'], ['deep2', '深度2'], ['deep3', '深度3'], ['deep4', '深度4'], ['deep5', '深度5'], ['deep', '深き夜（深度なし）']];
const styleGrp = id => { const st = STYLES.find(x => x.id === id); if (!st) return null; if (st.old) return st.id === 'caster' ? 'spell' : 'melee'; return styleTop(st); };  // 前の分け方の型も、近い所に入れる
const styleName = k => STYLES.find(st => st.id === k)?.name || k;
const needBuild = 'ビルドか型を選んで記録した試合が対象です。';
// 項目ごとの中身。items＝[{ id, icon, name, x, act（押すとくわしい画面） }]、cols＝右の2つの見出し、sub＝押したときの内訳、fixed＝順番に意味がある（多い順に並べない）
function rankOf(kind, g, ch = '') {
  if (ch && kind !== 'depth') return rankOfChar(kind, g, ch);
  const list = (obj, icon, nameOf, ok = () => true) => Object.entries(obj || {}).filter(([id]) => ok(id)).map(([id, x]) => ({ id, icon: icon ? ico(icon, id) : '', name: nameOf(id), x }));
  const wl = x => rows2([['勝ち負け', winLose(x)]]);
  switch (kind) {
    case 'char': return { items: list(byId(g.char), 'char', id => CHAR[id].name, id => CHAR[id]).map(it => ({ ...it, act: 'stChar' })), note: '行を押すと、くわしい分析が開きます。' };
    case 'lord': return { items: list(byId(g.lord), 'lord', id => LORD[id].name, id => LORD[id]).map(it => ({ ...it, act: 'stLord' })), note: '通常と常夜を合わせた数です。行を押すと、くわしい分析が開きます。' };
    case 'mate': { const mt = MATCH.map(m => [m.name, (g.matchW || {})[m.id]]).filter(([, x]) => x?.n);
      return { items: list(g.mateW, 'char', id => CHAR[id].name, id => CHAR[id]), note: 'デュオ・トリオで、味方の夜渡りを入れて記録した試合が対象です。',
        top: mt.length ? `<div class="st-mini"><em>組み方の勝率</em>${mt.map(([l, x]) => `<span>${l}<b>${pct(x.w / x.n)}</b><small>${num(x.n)}回</small></span>`).join('')}</div>` : '',
        sub: it => { const ms = Object.entries((g.mateStyleW || {})[it.id] || {}).sort((a, b) => b[1] - a[1]); return wl(it.x) + (ms.length ? rows2(ms.map(([k, n]) => [MATE_STYLE[k]?.name || k, `${n}回`]), '味方の型') : ''); } }; }
    case 'friend': return { items: list(g.friendW, '', n => n), note: 'デュオ・トリオで、味方の名前を入れて記録した試合が対象です。',
      sub: it => { const fc = Object.entries((g.friendChar || {})[it.id] || {}).filter(([id]) => CHAR[id]).sort((a, b) => b[1] - a[1]); return wl(it.x) + (fc.length ? rows2(fc.map(([id, n]) => [CHAR[id].name, `${n}回`, ico('char', id)]), '使った夜渡り') : ''); } };
    case 'nboss': return { items: list(g.nbossW, '', k => k.split('|')[1]).map(it => ({ ...it, tag: `${it.id[0]}日目` })), note: '夜ボスを選んで記録した試合が対象です（1日目・2日目に倒された相手も入ります）。', sub: it => wl(it.x) };
    case 'style': return { items: Object.entries(byId(g.styleW, styleGrp)).map(([id, x]) => ({ id, name: styleGroupName(id), x })), note: needBuild + '行を押すと中の型、型を押すと武器とみんなのビルドが出ます。', sub: it => styleSub(it, g) };
    case 'weapon': return { items: list(g.weaponW, '', k => k, k => k.split('・').every(w => WEAPON_TYPES.includes(w))), note: needBuild, sub: it => wl(it.x) };
    case 'off': return { items: Object.entries(g.weaponOff || {}).filter(([w]) => WEAPON_TYPES.includes(w)).map(([w, m]) => ({ id: w, name: w, x: sum(Object.values(m)) })), note: '夜渡りの得意武器を使わないビルドの試合だけです（復讐者・隠者・「なんでも」は除く）。', wait: !g.weaponOff,
      sub: it => rows2(Object.entries(g.weaponOff[it.id]).filter(([id]) => CHAR[id]).sort((a, b) => b[1].n - a[1].n).map(([id, x]) => [CHAR[id].name, `${num(x.n)}回`, ico('char', id), pct(x.w / x.n)])) };
    case 'final': return { items: list(byId(Object.fromEntries(Object.entries(g.lordLoss || {}).map(([k, o]) => [k, o?.final || 0]))), 'lord', id => LORD[id].name, id => LORD[id]).map(it => ({ ...it, act: 'stLord', tab: 'loss' })), foe: true, note: '最終戦（夜の王）で負けた回数です。通常と常夜を合わせています。' };
    case 'd1': case 'd2': return { items: Object.entries((g.lossBy || {})[kind] || {}).filter(([n]) => n).map(([n, c]) => ({ id: n, name: n, x: { n: c, w: 0 } })), foe: true, wait: !g.lossBy, note: `${kind === 'd2' ? '2日目' : '1日目'}に倒された夜の強敵です。行を押すと負けた夜渡り、夜渡りを押すと型が出ます。相手を入れていない敗北は数えていません。`,
      sub: it => foeSub(g, kind, it.id) };
    // 深度：夜渡りの絵で1人に絞れる。押すと人数ごとの勝率（12/24 てち）
    case 'depth': { const C = ch ? g.char?.[ch] : g.total, at = k => ch ? sum(Object.values(g.depthCP?.[k]?.[ch] || {}).map(nw)) : g.depthW?.[k];
      return { fixed: true, items: DEPTH.map(([k, l]) => ({ id: k, name: l, x: at(k) })).filter(it => it.x?.n), avg: C?.n ? C.w / C.n : .5, wait: ch && !g.depthCP, own: true, sub: it => partySub(g, it, ch) + rows2([['全体に占める割合', pct(it.x.n / C.n)]]) + wl(it.x), note: K() === 'g' ? '深い深度には強い人が残るので、深度5の勝率は高めに出ます。深度5のほうが簡単という意味ではありません。' : '' }; }
    case 'level': return { fixed: true, items: Object.entries(g.levelW || {}).sort((a, b) => b[0] - a[0]).map(([lv, x]) => ({ id: lv, name: `Lv${lv}`, x })), sub: it => wl(it.x), note: 'レベルを入れて記録した試合が対象です（記録の「条件」で選べます）。' };
    case 'flag': return { items: RUN_FLAGS.filter(x => g.flagW?.[x.id]).map(x => ({ id: x.id, name: x.name, x: g.flagW[x.id] })), cols: ['回数', '出現率'], share: g.total.n, note: '「あれば」を選んで記録した試合の数と、全部の試合のうちの割合です。',
      sub: it => rows2([['勝率', pct(it.x.w / it.x.n)]]) + wl(it.x) + (it.id === 'shift' ? rows2(SHIFTS.filter(x => g.shiftW?.[x.id]?.n).map(x => [x.name, g.shiftW[x.id]]).sort((a, b) => b[1].n - a[1].n).map(([n, x]) => [n, `${x.n}回`, '', pct(x.w / x.n)]), '地変の種類') : '') };
    case 'event': return { items: list(g.eventW, '', id => EVENT[id].name, id => EVENT[id]).map(it => ({ ...it, tag: EVENT[it.id].kind === 'raid' ? '襲撃' : 'イベント' })), note: '「あれば」の襲撃・イベントを選んで記録した試合が対象です。', sub: it => wl(it.x) };
  }
  return { items: [] };
}
// 「型・武器」を夜渡り1人だけにした表（12/24 てち）。勝率の色は、その夜渡りの平均と比べる。押すと、型は武器とビルド、武器は使った型
function rankOfChar(kind, g, ch) {
  const C = g.char?.[ch], avg = C?.n ? C.w / C.n : .5, sameAs = sameAsOf(ch), put = (m, k, x) => { m[k] = sum([m[k], nw(x)]); }, m = {}, st = {};
  const wsub = it => rows2([['勝ち負け', winLose(it.x)]]) + (st[it.id] ? rows2(Object.entries(st[it.id]).sort((a, b) => b[1].n - a[1].n).map(([k, x]) => [k ? styleFull(k) : '型を選ばずに記録', `${num(x.n)}回`, '', pct(x.w / x.n)]), '使った型') : '');
  Object.entries(g.charSW?.[ch] || {}).forEach(([k, ws]) => Object.entries(ws).forEach(([w, x]) => { put(st[w] ||= {}, sameAs(k), x); if (kind === 'weapon') put(m, w, x); }));
  if (kind === 'style') Object.entries(g.lordCharStyleW || {}).forEach(([k, o]) => { if (k.split('/')[1] === ch) Object.entries(o).forEach(([id, x]) => put(m, sameAs(id), x)); });
  if (kind === 'off') Object.entries(g.weaponOff || {}).forEach(([w, by]) => { if (by[ch]) put(m, w, by[ch]); });
  const items = Object.entries(m).filter(([k]) => kind === 'style' || k.split('・').every(w => WEAPON_TYPES.includes(w))).map(([id, x]) => ({ id, name: kind === 'style' ? styleFull(id) : id, x }));
  return { items, avg, wait: kind !== 'style' && !g.charSW, sub: it => kind === 'style' ? styleMore(it.id, g, ch) : wsub(it),
    note: (kind === 'off' ? `${CHAR[ch].name}の得意武器（${FAV_WEAPONS[ch].join('・')}）を使わないビルドの試合だけです。` : needBuild) + (kind === 'style' ? '行を押すと、武器とみんなのビルドが出ます。' : '行を押すと、使った型が出ます。') };
}
// 敗北の行を開いたとき：負けた夜渡りだけを並べ、夜渡りを押すと、その夜渡りで負けた型が出る（12/24 てち）。型を1つも入れていない夜渡りは押せない
function foeSub(g, day, foe) {
  const by = g.foeCS?.[day]?.[foe], old = g.foeCharD?.[day]?.[foe], open = U().open2, top = o => Object.entries(o).sort((a, b) => b[1] - a[1]);  // old＝受け取り口が新しくなる前の答え（端末に残った前回の分など）。夜渡りだけ出す
  const cs = top(by ? Object.fromEntries(Object.entries(by).map(([c, o]) => [c, Object.values(o).reduce((a, n) => a + n, 0)])) : old || {}).filter(([c]) => CHAR[c]);
  return '<div class="st-subh">負けた夜渡り</div>' + cs.map(([c, n]) => { const same = sameAsOf(c), ss = {}; Object.entries(by?.[c] || {}).forEach(([k, x]) => { ss[same(k)] = (ss[same(k)] || 0) + x; });
    const has = Object.keys(ss).some(k => k), on = has && open === c, inner = `<span>${ico('char', c)}${CHAR[c].name}</span><span>${num(n)}敗</span>${has ? go : '<i></i>'}`;
    return has ? `<button class="st-s tap" data-act="stOpen2" data-v="${c}" aria-expanded="${on}">${inner}</button>${on ? `<div class="st-in">${rows2(top(ss).sort((a, b) => !a[0] - !b[0]).map(([k, x]) => [k ? styleFull(k) : '型を選ばずに記録', `${num(x)}敗`]), '負けた型')}</div>` : ''}` : `<div class="st-s">${inner}</div>`; }).join('');
}
// 深度の行を開いたとき：ソロ・デュオ・トリオごとの勝率。少ないものは薄く
function partySub(g, it, ch) {
  const by = {}; Object.entries(g.depthCP?.[it.id] || {}).forEach(([c, o]) => { if (!ch || c === ch) Object.entries(o).forEach(([p, x]) => { by[p] = sum([by[p], nw(x)]); }); });
  const l = [['solo', 'ソロ'], ['duo', 'デュオ'], ['trio', 'トリオ'], ['', '人数を選ばずに記録']].filter(([p]) => by[p]?.n);
  return l.length ? rows2(l.map(([p, n]) => [n, `${num(by[p].n)}回`, '', pct(by[p].w / by[p].n), by[p].n < MIN[K()]]), '人数ごとの勝率') + '<div class="st-subh">合計</div>' : '';
}
// 内訳の行：[名前, 数, アイコン, 勝率, 薄くするか]
const rows2 = (list, title = '') => (title ? `<div class="st-subh">${title}</div>` : '') + list.map(([n, v, icon, p, dim]) => `<div class="st-s ${dim ? 'dim' : ''}"><span>${icon || ''}${esc(n)}</span><span>${v}</span>${p ? `<b><small>勝率</small>${p}</b>` : ''}</div>`).join('');
// 型の内訳：中の型 → メイン武器と、その型のみんなのビルド
function styleSub(it, g) {
  const open = U().open2, list = Object.entries(g.styleW || {}).filter(([k]) => styleGrp(k) === it.id).filter(([, x]) => x.n).sort((a, b) => b[1].n - a[1].n);
  return list.map(([k, x]) => { const on = open === k; return `<button class="st-s tap" data-act="stOpen2" data-v="${esc(k)}" aria-expanded="${on}"><span>${esc(it.id !== 'spell' && STYLES.find(st => st.id === k)?.short || styleName(k))}</span><span>${num(x.n)}回</span><b><small>勝率</small>${pct(x.w / x.n)}</b>${go}</button>${on ? `<div class="st-in">${styleMore(k, g)}</div>` : ''}`; }).join('');
}
// 型を開いたとき：メイン武器と、その型のみんなのビルド。cid＝夜渡りを選んでいるとき（12/24）
function styleMore(k, g, cid = '') {
  const ws = Object.entries((cid ? g.charSW?.[cid] : g.styleWeaponW)?.[k] || {}).map(([w, x]) => [w, nw(x)]).filter(([, x]) => x.n).sort((a, b) => b[1].n - a[1].n);
  const all = ws.length <= FEW + 1 || U().wsAll;
  return (ws.length ? rows2((all ? ws : ws.slice(0, FEW)).map(([w, x]) => [w, `${num(x.n)}回`, '', pct(x.w / x.n)]), 'メイン武器') + (all ? '' : `<button class="st-rest" data-act="stWsAll">ほか${ws.length - FEW}種を見る</button>`) : '') + (STYLES.find(st => st.id === k)?.old ? '' : pubRows(cid, k));
}
// みんなのビルドを数件だけ（押すと中身。くわしい画面から開いたときは、閉じるとくわしい画面に戻る）
export function pubRows(cid, style, lid = '') {
  loadPublic();
  const { fit, list } = buildsFor(cid, style, lid, cid ? 3 : 5);
  return `<div class="st-subh">${fit ? `${LORD[lid].name}向けの` : 'この型の'}みんなのビルド${filterText() ? '<span>（出撃は絞り込む前の数）</span>' : ''}</div>`
    + (list.map(b => `<button class="st-s tap" data-act="pubPick" data-v="${esc(b.id)}"><span>${!cid && CHAR[b.charId] ? ico('char', b.charId) : ''}${esc(b.name)}</span>${b.n === null ? '' : `<span>出撃 ${num(b.n)}</span>`}${go}</button>`).join('') || `<p class="hint">${PUB.loading && !PUB.list ? '読み込んでいます…' : 'まだありません。'}</p>`);
}
// 「型・武器」の上に並べる夜渡りの絵：押すと、その夜渡りだけの表になる。もう一度押すと全員に戻る（12/24 てち）
const charStrip = (g, cur) => `<div class="st-chs" role="group" aria-label="夜渡りで絞り込む">${CHARS.map(c => `<button class="${g.char?.[c.id]?.n ? '' : 'none'}" data-act="stRkChar" data-v="${c.id}" ${pressed(cur === c.id)} aria-label="${c.name}" title="${c.name}">${ico('char', c.id)}</button>`).join('')}</div>`;
function rankCard(g) {
  const mine = K() === 'm', u = U(), subsOf = r => r.subs.filter(s => mine || !s[2]);
  const G = RANKS.find(r => r.id === u.rk) || RANKS[0], pick = CHAR[u.rkChar] ? u.rkChar : '', subs = subsOf(G).filter(s => s[0] !== 'off' || !pick || FAV_WEAPONS[pick]?.length), kind = subs.some(s => s[0] === u.rkSub?.[G.id]) ? u.rkSub[G.id] : subs[0][0], strip = G.id === 'style' || kind === 'depth', ch = strip ? pick : '', R = rankOf(kind, g, ch);  // 得意武器のない夜渡り（復讐者・隠者）には「得意武器以外」を出さない
  const items = R.fixed ? R.items : [...R.items].filter(it => it.x.n).sort((a, b) => b.x.n - a.x.n), total = R.share || items.reduce((a, it) => a + it.x.n, 0), unit = R.foe ? '敗' : '回';
  const cols = R.cols || (R.foe ? ['敗北', '割合'] : ['回数', '勝率']), rate = cols[1] === '勝率', avg = R.avg ?? g.total.w / g.total.n, note = R.note + (rate ? `勝率の色は、緑が${ch ? CHAR[ch].name + 'の' : ''}平均より上、赤が下です。` : '') + (strip ? '夜渡りの絵を押すと、その夜渡りだけの表になります。もう一度押すと、全員に戻ります。' : '');
  const second = it => { const few = it.x.n < MIN[K()]; return rate ? `<b class="st-p ${few ? 'few' : ''}" ${heat(it.x, avg, few)}>${pct(it.x.w / it.x.n)}</b>` : `<b class="st-p plain">${pct(it.x.n / total)}</b>`; };
  const lost = g.loss || {}, lostAll = ['d1', 'd2', 'final'].reduce((a, k) => a + (lost[k] || 0), 0);
  const names = subs.map(([v, l]) => [v, G.id === 'foe' && lostAll ? `${l}<small>${num(lost[v] || 0)}敗</small>` : l]);
  const shown = u.more === kind || items.length <= RANK_PAGE + 2 ? items : items.slice(0, RANK_PAGE), rest = items.length - shown.length;
  const row = (it, i) => { const open = R.sub && u.open === it.id, tap = it.act || R.sub;
    const inner = `${R.fixed ? '' : `<span class="st-no ${i < 3 ? 'top' : ''}">${i + 1}</span>`}<span class="st-nm">${it.icon || ''}<span>${it.tag ? `<small>${esc(it.tag)}</small>` : ''}${esc(it.name)}</span></span><span class="st-c"><b>${num(it.x.n)}</b>${unit}</span>${second(it)}${tap ? go : '<i></i>'}`;
    return (tap ? `<button class="st-r rk ${R.fixed ? 'nono' : ''}" data-act="${it.act || 'stOpen'}" data-v="${esc(it.id)}" ${it.tab ? `data-tab="${it.tab}"` : ''} ${R.sub ? `aria-expanded="${open}"` : ''}>${inner}</button>` : `<div class="st-r rk ${R.fixed ? 'nono' : ''}">${inner}</div>`) + (open ? `<div class="st-in">${R.foe || R.cols || R.own ? '' : rows2([['全体に占める割合', pct(it.x.n / total)]])}${R.sub(it)}</div>` : ''); };
  return `<section class="card-sec st-rank"><div class="sec-head"><h2>ランキング${note ? infoBtn('rank', 'ランキング') : ''}</h2></div>
    <div class="st-seg" role="group" aria-label="ランキングの種類">${RANKS.map(r => `<button data-act="stRk" data-v="${r.id}" ${pressed(r === G)}>${subsOf(r).length === 1 && r.id === 'etc' ? subsOf(r)[0][1] : r.name}</button>`).join('')}</div>
    ${G.id === 'style' ? charStrip(g, ch) : ''}${subs.length > 1 ? tabs('stRkSub', names, kind, `${G.name}の中の項目`) : ''}${kind === 'depth' ? charStrip(g, ch) : ''}${infoText('rank', note)}${R.top || ''}
    ${shown.length ? `<div class="st-rkh ${R.fixed ? 'nono' : ''}">${ch ? `<b>${CHAR[ch].name}</b>` : ''}<span>${cols[0]}</span><span>${cols[1]}</span></div><div class="st-list">${shown.map(row).join('')}</div>${rest > 0 ? `<button class="st-all" data-act="stMore" data-v="${kind}">あと${rest}件を見る</button>` : ''}`
      : `<p class="hint">${R.wait ? 'みんなの統計では、まだ数えていません（準備中）。' : 'まだ記録がありません。'}</p>`}</section>`;
}

// ---------- 画面 ----------
export function viewStats() {
  const mine = K() === 'm';
  const head = `<div class="scope-row"><div class="seg scope-seg">${[['mine', '自分の統計'], ['all', 'みんなの統計']].map(([v, l]) => `<button data-act="statsScope" data-v="${v}" ${pressed(S.stats.scope === v)}>${l}</button>`).join('')}</div><button class="ghost scope-share" data-act="statsImage" aria-label="この統計を画像で共有">共有</button></div>`;
  if (mine && !liveRuns().length) return `<div class="stack-lg">${head}${sample()}</div>`;
  return `<div class="stack-lg st-page">${head}${filterBar(S.stats)}${mine ? mineBody() : allBody()}</div>`;
}
export const none = text => `<div class="empty-state st-none">${text}<button class="ghost small" data-act="stClear">絞り込みを外す</button></div>`;
function mineBody() {
  if (!rangeOk()) return '<div class="empty-state">期間を選ぶと表示されます</div>';
  const runs = myRuns(); if (!runs.length) return none('この絞り込みの記録はありません');
  const g = myAgg(runs); return mySummary(runs) + matchCard(g) + rankCard(g);
}
let shownG = null;  // 絞り込みを変えて読み込んでいるあいだは、前の数字を薄く残しておく（画面が一度消えて飛ばないように）
function allBody() {
  if (!rangeOk()) return '<div class="empty-state">期間を選ぶと表示されます</div>';
  const G = loadGlobal(), g = G.data, o = onlinePrefs();
  const join = o.join ? `<div class="online-join on"><span>参加中：あなたの戦績も集計に入っています</span><button class="ghost small-btn ${S.confirmDel === 'onlineLeave' ? 'danger' : ''}" data-act="onlineLeave">${S.confirmDel === 'onlineLeave' ? 'もう一度押すとやめる' : 'やめる'}</button></div>`
    : `<div class="online-join st-join"><p class="hint join-lead">名前なしで戦績を送り、みんなの統計に加えます。メモと味方の名前は送りません<button class="info-btn" data-act="joinInfo" aria-label="参加の説明" aria-expanded="${!!S.joinInfo}">!</button></p>
       ${S.joinInfo ? '<p class="hint info-text">送るのは夜の王・夜渡り・勝敗などの戦績です。ビルドの遺物効果なども、今後の分析のために送ります。参加すると、これまでの戦績も送ります。やめると、送った戦績は集計から外れます。</p>' : ''}
       <button class="primary" data-act="onlineJoin">参加する</button></div>`;
  const body = x => allSummary(x) + (x.total.n < 300 || x.players < 20 ? `<p class="hint caution">⚠ まだ少ないので、参考に見てください（${x.players}人・${num(x.total.n)}戦）</p>` : '') + matchCard(x) + (o.join ? '' : join) + rankCard(x) + (o.join ? join : '');
  if (g && g.total.n) { shownG = g; return body(g); }
  if (!g && (G.loading || !G.at) && shownG) return `<p class="hint st-wait" role="status">読み込んでいます…</p><div class="stack-lg st-old" aria-hidden="true">${body(shownG)}</div>`;
  if (g) return none('この絞り込みの戦績はありません') + (o.join ? '' : join);
  return `<div class="empty-state st-none">${G.unsupported ? 'この絞り込みは準備中です' : G.loading || !G.at ? '読み込んでいます…' : '読み込めませんでした<br>通信できる所で、もう一度お試しください'}${G.failed && !G.loading ? '<button class="ghost small" data-act="globalRetry">もう一度読み込む</button>' : ''}${G.unsupported ? '<button class="ghost small" data-act="stClear">絞り込みを外す</button>' : ''}</div>${o.join ? '' : join}`;
}
// まだ1戦も記録していない人に、記録するとどう見えるかの見本を出す（12/14 管理人）。本物と同じ部品で作る（12/23）
function sample() {
  const g = { lordChar: {}, total: { n: 0, w: 0 } };
  LORDS.forEach((l, i) => CHARS.forEach((c, j) => { const n = [0, 6, 0, 3, 9, 0, 5, 1][(i * 3 + j * 5 + i * j) % 8], w = Math.round(n * (.35 + (i * 5 + j * 3) % 7 / 10)); if (n) { g.lordChar[`${l.id}/${c.id}`] = { n, w: Math.min(n, w) }; g.total = sum([g.total, g.lordChar[`${l.id}/${c.id}`]]); } }));
  const t = g.total, avg = t.w / t.n;
  return `<div class="stats-sample"><div class="stats-sample-body" aria-hidden="true" inert><section class="card-sec st-sum"><div class="st-ks">${big('勝率', pct(avg), winLose(t), 'main')}${big('戦数', t.n, '全期間')}${big('連勝', 3, '最高 9')}</div></section>
      <section class="card-sec st-match"><div class="sec-head"><h2>早見表</h2></div>${rateHead(avg)}${matrix(g, avg, 'rate')}</section></div>
    <p class="stats-sample-note"><span class="badge">見本</span>記録すると、自分の戦績がこう見えます</p>
    <button class="ghost" data-act="tab" data-v="record">記録する</button></div>`;
}

// ---------- 今見ている統計（くわしい画面・共有で使う） ----------
export const statsNow = () => { const mine = K() === 'm', runs = mine ? myRuns() : []; return { K: K(), mine, runs, g: mine ? myAgg(runs) : loadGlobal().data || shownG, period: periodName(), party: partyName(), night: nightName(), f: F() }; };
// 夜の王・夜渡りのくわしい画面（下から出る）
export function statsSheet(sh) {
  const lord = sh.type === 'stLord', name = lord ? (sh.id === UNK.id ? UNK.name : LORD[sh.id].name) : CHAR[sh.id].name, k = K(), okR = rangeOk();
  const G = k === 'g' && okR ? loadGlobal() : null, g = !okR ? null : k === 'm' ? myAgg(myRuns()) : G.data, wait = !!G && !g && (G.loading || !G.at);
  const show = g || (wait ? shownG : null);  // 絞り込みを変えて読み込んでいるあいだは、前の数字を薄く残す（統計タブと同じ）
  return `<div class="scrim" data-act="sClose"></div><div class="sheet st-sheet ${wait && show ? 'wait' : ''}" role="dialog" aria-label="${name}の分析"><div class="sheet-head"><h2>${lord ? lordIcon(sh.id) : ico('char', sh.id)}${name}</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    ${filterBar(sh)}${wait ? '<p class="hint st-sw" role="status">読み込んでいます…</p>' : ''}${show ? (lord ? lordDetail : charDetail)(show, k, sh)
      : wait ? '' : `<div class="empty-state st-none">${!okR ? '期間を選ぶと表示されます' : G.unsupported ? 'この絞り込みは準備中です<button class="ghost small" data-act="stClear">絞り込みを外す</button>' : '読み込めませんでした<br>通信できる所で、もう一度お試しください<button class="ghost small" data-act="globalRetry">もう一度読み込む</button>'}</div>`}</div>`;
}

// くわしい画面で行を開いたとき、前に開いていた所がたたまれても、押した行が同じ高さに残るようにする。開いた中身が下に隠れるときは、見える所まで動かす（押した行より上へは行かない）
function stay(t) {
  const y = t.getBoundingClientRect().top, q = `[data-act="${t.dataset.act}"][data-v="${CSS.escape(t.dataset.v)}"]`;
  renderSheet();
  const l = document.querySelector('.st-sheet .sheet-list'), n = l?.querySelector(q); if (!n) return;
  l.scrollTop += n.getBoundingClientRect().top - y;
  const box = n.getAttribute('aria-expanded') === 'true' && n.nextElementSibling?.classList.contains('st-in') && n.nextElementSibling.getBoundingClientRect(), L = l.getBoundingClientRect(); if (!box) return;
  const move = Math.min(box.bottom - L.bottom, n.getBoundingClientRect().top - L.top); if (move > 0) l.scrollTop += move;  // なめらかには動かさない（読み込みが終わって作り直すと、途中で止まるため）
}
// くわしい画面を開く。open＝はじめから開いておく行（早見表のマスから来たとき。その行をいちばん上に出す）
let lastCell = null;
function openDetail(type, id, open = '', tab = '') {
  S.sheet = { type, id, tab: tab || (open ? 'who' : ''), open, sg: [] };
  if (open) requestAnimationFrame(() => { const l = document.querySelector('.st-sheet .sheet-list'), r = l?.querySelector('.st-r[aria-expanded="true"]'); if (r) l.scrollTop += r.getBoundingClientRect().top - l.getBoundingClientRect().top; });
}
// ---------- 押したとき ----------（true を返したら、app.js が画面を作り直す。false は受け持ちではない）
export function statsAct(a, v, t) {
  const st = S.stats, f = F(), u = U(), flip = (o, k) => { o[k] = o[k] === v ? '' : v; }, sh = S.sheet, at = sh || st;  // at：絞り込みの選択肢を開いている所（くわしい画面の中か、統計タブの上か）
  const fresh = () => { u.open = u.open2 = u.more = ''; u.cell = ''; };
  switch (a) {
    case 'statsScope': st.scope = v; st.info = ''; st.fOpen = ''; scrollTop(); return true;
    case 'stF': flip(at, 'fOpen'); return true;
    case 'stSet': { const k = t.dataset.k; f[k] = v; if (k === 'mode') f.depths = [];
      if (k === 'period' && v === 'custom') { f.to ||= today(); f.from ||= daysAgo(6); }  // 指定は、はじめ直近7日を入れておく
      else if (k !== 'mode') at.fOpen = '';  // 1つ選べば終わりのものは、選んだら閉じる
      fresh(); return true; }
    case 'stDepth': { const s = new Set(f.depths); if (s.has(v)) s.delete(v); else s.add(v); f.depths = [...s].sort(); f.mode = 'deep'; fresh(); return true; }  // 深度はいくつでも。選ぶと自動で「深き夜」になる
    case 'stClear': st.f = { ...noFilter(), ever: v === 'pills' ? f.ever : 'all' }; at.fOpen = ''; fresh(); return true;
    case 'stInfo': flip(st, 'info'); return true;
    case 'stStreak': st.streak = v; return true;
    case 'stVal': u.val = v; return true;
    // 早見表のマス：1回で勝ち負け、続けてもう1回（ダブルタップ）でその組み合わせのくわしい画面（12/24 てち）。0戦と全部の合計は、もう1回で閉じる
    case 'stCell': { const mid = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = mid(t), p = lastCell, now = Date.now();
      // マスが小さいので、すばやい2回目がとなりのマスにずれても、1回目のマスを2回押したことにする
      const c = p && p.v === u.cell && now - p.at < 350 && Math.abs(x - p.x) < 40 && Math.abs(y - p.y) < 40 ? p.v : v, [l, ch] = c.split('/');
      lastCell = { v, x, y, at: now };
      if (u.cell !== c) { u.cell = c; return true; }
      const go = t.closest('.st-mx').querySelector(`[data-v="${c}"]`)?.classList.contains('none') || c === '*/*' ? null : l !== '*' ? ['stLord', l, ch === '*' ? '' : ch] : ['stChar', ch, ''];
      if (go) openDetail(...go); else u.cell = ''; return true; }
    case 'stRk': u.rk = v; u.open = u.open2 = ''; if (st.info === 'rank') st.info = ''; return true;
    case 'stRkSub': (u.rkSub ||= {})[(RANKS.find(r => r.id === u.rk) || RANKS[0]).id] = v; u.open = u.open2 = ''; return true;
    case 'stRkChar': flip(u, 'rkChar'); if (u.rk !== 'etc') u.open = u.open2 = ''; u.more = ''; u.wsAll = false; return true;
    case 'stWsAll': u.wsAll = true; return true;
    case 'stOpen': flip(u, 'open'); u.open2 = ''; u.wsAll = false; return true;
    case 'stOpen2': flip(u, 'open2'); u.wsAll = false; return true;
    case 'stMore': u.more = v; return true;
    case 'globalRetry': Object.values(GLOBALS).forEach(x => { x.at = 0; x.failed = false; }); return true;
    case 'stLord': case 'stChar': openDetail(a, v, t.dataset.open, t.dataset.tab); return true;
    // くわしい画面の中
    case 'stTab': sh.tab = v; sh.open = ''; renderSheet(); { const l = document.querySelector('.st-sheet .sheet-list'); if (l) l.scrollTop = 0; } return 'done';
    case 'stWho': flip(sh, 'open'); sh.sg = []; stay(t); return 'done';
    case 'stTree': { const on = sh.sg.includes(v); sh.sg = v.startsWith('s:') ? (on ? [] : [v]) : on ? sh.sg.filter(x => x !== v) : [...sh.sg, v]; stay(t); return 'done'; }  // 型は1つずつ開く
  }
  return false;
}
export function statsDate(k, v) { F()[k] = v; const u = U(); u.open = u.open2 = u.cell = ''; }
