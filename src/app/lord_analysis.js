// 統計の行を押すと下から出る「くわしい画面」：夜の王（誰で行く？・どこで負ける？・深度・人数。ボス不明は正体も）と、夜渡り（誰に強い？）。相手の行を押すと、その組み合わせの型 → 武器とビルドまでその場で開く（12/24 てち）
// 12/16 に「夜の王 分析」として作り、12/23 の統計タブの作り直しで、ランキングの下のカードから、行を押すと開く画面にした。押したときの動きは stats.js の statsAct
// 自分の統計（K='m'）は端末の記録から、みんなの統計（K='g'）は受け取り口で数えたもの。通常／常夜・期間・深度・人数の絞り込みは統計タブと同じものがそのまま効く
import { LORDS } from '../data/lords.js';
import { CHARS } from '../data/characters.js';
import { STYLES } from '../data/labels.js';
import { FEW, sum, tabs, rateRow, colHead, lordIcon, pubRows, filterQuery, filterText, none } from './stats.js';
let S, LORD, esc, pct, ico, net, renderSheet, ONLINE_URL, presetById, presetLabel;
export function initLordAnalysis(h) { ({ S, LORD, esc, pct, ico, net, renderSheet, ONLINE_URL, presetById, presetLabel } = h); }
export const UNK = { id: 'unknown', name: 'ボス不明' };  // ボス不明だった試合（g.unk に別に数えてある）
const LOSS = [['d1', '1日目'], ['d2', '2日目'], ['final', '最終戦']];
const DEPTH = [['normal', '浅き夜'], ['deep1', '深度1'], ['deep2', '深度2'], ['deep3', '深度3'], ['deep4', '深度4'], ['deep5', '深度5']];
const PARTY = [['solo', 'ソロ'], ['duo', 'デュオ'], ['trio', 'トリオ']];
const SG = { melee: '近接', spell: 'スペル', bow: '遠距離', hybrid: '複合', support: 'サポート' };  // 型の大きなまとまり（ランキング）
export const styleGroupName = id => SG[id] || id;
const num = n => Number(n).toLocaleString('ja-JP');
const nw = x => Array.isArray(x) ? { n: x[0], w: x[1] } : typeof x === 'number' ? { n: x, w: 0 } : x;  // みんなの統計の型は [回数, 勝ち]
const empty = '<p class="hint">まだ記録がありません。</p>';
const both = id => [id, id + ':ever'];  // 通常と常夜を合わせる
// 「夜の王 → 名前 → {n,w}」を、通常・常夜をまとめて足す
const merge = (obj, keys) => { const out = {}; keys.forEach(k => Object.entries((obj || {})[k] || {}).forEach(([n, x]) => { out[n] = sum([out[n], nw(x)]); })); return out; };
const many = (rows, min, draw) => rows.length ? [...rows].sort((a, b) => b.x.n - a.x.n).map(r => draw(r, r.x.n < min)).join('') : empty;  // 使われた数の多い順（少ないものは薄く。12/17 てち）

// ---------- 型ごとの武器種・狙い・系統（12/17）。自分＝myAgg の lordStyleX、みんな＝受け取り口の lordstyle を開いたときに読む ----------
let WPN = null, wpnLoading = false;  // 狙いの武器の武器種を調べる表（図鑑の武器）
const LS_NET = {};
const again = () => { if (S.tab === 'stats' && (S.sheet?.type === 'stLord' || S.sheet?.type === 'stChar')) renderSheet(); };
function styleX(K, g, lid, cid, sameAs) {
  if (!WPN && !wpnLoading) { wpnLoading = true; import('../data/dex_weapons.js').then(m => { WPN = m.ROWS; again(); }, () => { wpnLoading = false; }); }
  const join = list => { const out = {}; list.forEach(by => Object.entries(by || {}).forEach(([sid0, x]) => { const sid = sameAs(sid0), o = out[sid] || (out[sid] = { wt: {}, tg: {}, sp: {}, pr: {} });
    ['wt', 'tg', 'sp', 'pr'].forEach(f => Object.entries(x[f] || {}).forEach(([k, a]) => { const t = o[f][k] || (o[f][k] = [0, 0]); t[0] += a[0]; t[1] += a[1]; })); })); return out; };
  if (K !== 'g') return { data: join(both(lid).map(k => (g.lordStyleX || {})[`${k}/${cid}`])) };
  const q = filterQuery(), want = new URLSearchParams(q), f = ['mode', 'depth', 'ever'].map(k => want.get(k) || '').join(':'), key = `${lid}/${cid}|${q}`, st = LS_NET[key] || (LS_NET[key] = { x: null, loading: false, failed: false, at: 0 });
  if (!st.loading && Date.now() - st.at > 10 * 60e3) { st.loading = true;
    net(`${ONLINE_URL}?type=lordstyle&lord=${encodeURIComponent(lid)}&char=${encodeURIComponent(cid)}${q ? '&' + q : ''}`).then(res => res.json())
      .then(d => { if (!d.ok || (f !== '::' && d.f !== f)) throw new Error('bad'); st.x = d.x || {}; st.failed = false; st.at = Date.now(); }, () => { st.failed = true; st.at = Date.now() - 9 * 60e3; })  // f が違う＝夜の種類などの絞り込みに対応していない古い受け取り口
      .finally(() => { st.loading = false; again(); }); }
  return { data: st.x ? join(both(lid).map(k => st.x[k])) : null, loading: st.loading, failed: st.failed };
}

// ---------- 1つの組み合わせ（夜の王×夜渡り）の内訳：型 → 武器（スペルは系統）とビルド（12/24 てち）----------
// 型は「近接・片ハル」のように大枠まで付けて1段で並べる。開くのは1つずつ（かさばらないように）。夜の王・夜渡りのどちらの画面から開いても同じ中身
// raw＝{ 型id: {n,w} }、total＝その組み合わせの戦数
export const sameAsOf = cid => id => id === 'caster' ? { revenant: 'i_spec', recluse: 's_spec' }[cid] || id : id;  // 前の型「スペル特化」は、復讐者なら祈祷・特化、隠者なら魔術・特化と同じ1行に数える（12/17 てち）
export const styleFull = id => id === 'melee' ? '近接（細かい型なし）' : STYLES.find(y => y.id === id)?.name || id;
function styleList(K, g, sh, lid, cid, raw, total, min) {
  const sameAs = sameAsOf(cid), m = {}; Object.entries(raw).forEach(([id, x]) => { m[sameAs(id)] = sum([m[sameAs(id)], x]); });
  const L = Object.entries(m).filter(([, x]) => x.n).sort((a, b) => b[1].n - a[1].n), rest = total - L.reduce((a, [, x]) => a + x.n, 0);
  const X = L.length ? styleX(K, g, lid, cid, sameAs) : {}, wpnType = name => (WPN || []).find(r => r[0] === name)?.[1] || '';
  const sorted = o => Object.entries(o || {}).map(([k, a]) => [k, nw(a)]).sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || b[1].n - a[1].n);
  const useSp = id => !!STYLES.find(y => y.id === id)?.needSpec || id === 'caster';
  const deep = sid => { const x = X.data?.[sid]; if (!x) return null; const l = sorted(useSp(sid) ? x.sp : x.wt); return l.some(([k]) => k) ? l : null; };
  const row = (lv, name, x, key) => { const on = key && sh.sg.includes(key), inner = `<span>${esc(name)}</span><span>${num(x.n)}戦</span><b>${pct(x.w / x.n)}</b>${key ? '<i class="b-go" aria-hidden="true"></i>' : '<i></i>'}`;
    return key ? `<button class="st-t lv${lv} ${x.n < min ? 'dim' : ''}" data-act="stTree" data-v="${esc(key)}" aria-expanded="${on}">${inner}</button>` : `<div class="st-t lv${lv} ${x.n < min ? 'dim' : ''}">${inner}</div>`; };
  const weapons = sid => { const l = deep(sid); if (!l) return X.loading && !X.data ? '<p class="hint">読み込んでいます…</p>' : X.failed ? '<p class="hint">武器は読み込めませんでした。</p>' : '';
    const sp = useSp(sid), tg = sorted(X.data[sid].tg).filter(([k]) => k);
    const mk = `m:${sid}`, all = l.length <= FEW + 1 || sh.sg.includes(mk);
    return `<div class="st-subh">${sp ? '系統' : '武器'}</div>` + (all ? l : l.slice(0, FEW)).map(([t, x]) => { const mine = !sp && t ? tg.filter(([n]) => wpnType(n) === t) : [], key = `w:${sid}:${t}`;
      return row(1, t || (sp ? '系統なし' : '武器種なし'), x, mine.length ? key : '') + (mine.length && sh.sg.includes(key) ? mine.map(([n, y]) => row(2, n, y)).join('') : ''); }).join('') + (all ? '' : `<button class="st-rest" data-act="stTree" data-v="${esc(mk)}">ほか${l.length - FEW}種を見る</button>`); };
  // 使ったビルド：自分の統計だけ（その組み合わせ・その型で記録した自分のビルド）
  const used = sid => { const l = sorted(X.data?.[sid]?.pr).filter(([id]) => presetById(id)); return l.length ? `<div class="st-subh">使ったビルド</div>` + l.slice(0, 5).map(([id, x]) => row(1, presetLabel(presetById(id)), x)).join('') : ''; };
  const old = id => !!STYLES.find(y => y.id === id)?.old;  // 前の型のビルドは今の型に読み替えて並ぶので、ここには出ない
  return L.map(([id, x]) => { const key = `s:${id}`, has = !old(id) || deep(id) || (X.loading && !X.data), on = has && sh.sg.includes(key);
    return row(1, styleFull(id), x, has ? key : '') + (on ? `<div class="st-in">${used(id)}${weapons(id)}${old(id) ? '' : pubRows(cid, id, lid)}</div>` : ''); }).join('')
    + (rest > 0 ? `<div class="st-t lv1 dim"><span>型を選ばずに記録</span><span>${num(rest)}戦</span><b></b><i></i></div>` : '') || empty;
}

// ---------- 画面 ----------
// 絞り込みは画面の上のボタンに出ているので、ここには書かない（12/24）
const frame = (x, all, list, tab, body, head = '') => `<div class="st-dh"><div class="st-dsum"><em>勝率</em><strong>${x.n ? pct(x.w / x.n) : '—'}</strong><span>${num(x.n)}戦　${num(x.w)}勝 ${num(x.n - x.w)}敗</span>${x.n ? `<span>全出撃の${pct(x.n / all)}</span>` : ''}</div>${list.length > 1 ? tabs('stTab', list, tab, '知りたいこと') : ''}${head}</div><div class="sheet-list">${body}</div>`;
const blank = l => !filterText() ? empty : l?.everdark === false && new URLSearchParams(filterQuery()).get('ever') === 'ever' ? none(`${l.name}に常夜はありません`) : none('この絞り込みの記録はありません');
const pick = (list, tab) => list.some(([v]) => v === tab) ? tab : list[0][0];
const section = (title, rows) => rows ? `<div class="st-subh">${title}</div>${rows}` : '';
const fixed = (list, obj, avg, min) => list.filter(([k]) => obj[k]?.n).map(([k, l]) => rateRow({ name: l, x: obj[k], avg, dim: obj[k].n < min })).join('');

export function lordDetail(g0, K, sh) {
  const unk = sh.id === UNK.id, g = unk ? g0.unk || {} : g0, keys = both(sh.id), min = K === 'g' ? 10 : 3, X = sum(keys.map(k => g.lord?.[k])), avg = X.n ? X.w / X.n : .5;
  const list = [...(unk ? [['real', '正体は？']] : []), ['who', '誰で行く？'], ['loss', 'どこで負ける？'], ['deep', '深度・人数']], tab = pick(list, sh.tab);
  let body = '';
  if (!X.n) body = blank(LORD[sh.id]);
  else if (tab === 'real') { const r = merge(g.real, keys); body = many(LORDS.filter(l => r[l.id]?.n).map(l => ({ l, x: r[l.id] })), min, ({ l, x }, dim) => rateRow({ icon: lordIcon(l.id), name: l.name, x, avg, dim })); }
  else if (tab === 'who') {
    const at = c => sum(keys.map(k => g.lordChar?.[`${k}/${c}`]));
    body = many(CHARS.map(c => ({ c, x: at(c.id) })).filter(r => r.x.n), min, ({ c, x }, dim) => { const on = sh.open === c.id;
      return rateRow({ icon: ico('char', c.id), name: c.name, x, avg, dim, act: 'stWho', v: c.id, open: on }) + (on ? `<div class="st-in">${styleList(K, g, sh, sh.id, c.id, merge(g.lordCharStyleW, keys.map(k => `${k}/${c.id}`)), x.n, min)}</div>` : ''); });
  } else if (tab === 'loss') body = lossBody(g, keys, X.n - X.w);
  else { const dn = sum([g.lord?.[sh.id]]), de = sum([g.lord?.[sh.id + ':ever']]);
    body = section('深度', fixed(DEPTH, merge(g.lordDepth, keys), avg, min)) + section('人数', fixed(PARTY, merge(g.lordParty, keys), avg, min)) + (dn.n && de.n ? section('通常・常夜', fixed([['n', '通常'], ['e', '常夜']], { n: dn, e: de }, avg, min)) : ''); }
  return frame(X, g0.total.n, list, tab, body, X.n && tab !== 'loss' ? colHead({ real: '夜の王', who: '夜渡り' }[tab] || '') : '');
}
// どこで負ける？：敗北の数は上の「○敗」とそろえる。どこで負けたか・相手を入れていない敗北は「記録なし」として数える（12/17 てち）
function lossBody(g, keys, lost) {
  if (!lost) return '<p class="hint">この夜の王での敗北はまだありません。</p>';
  const lo = {}, foes = { d1: {}, d2: {} };
  keys.forEach(k => { Object.entries(g.lordLoss?.[k] || {}).forEach(([a, n]) => { lo[a] = (lo[a] || 0) + n; }); ['d1', 'd2'].forEach(d => Object.entries(g.lordFoe?.[k]?.[d] || {}).forEach(([n, c]) => { foes[d][n] = (foes[d][n] || 0) + c; })); });
  const known = LOSS.reduce((a, [k]) => a + (lo[k] || 0), 0), parts = [...LOSS.map(([k, l]) => [k, l, lo[k] || 0]), ['none', '記録なし', Math.max(0, lost - known)]].filter(p => p[2]);
  const foe = d => { const all = Object.entries(foes[d]).sort((a, b) => b[1] - a[1]), top = all.slice(0, 5), tot = all.reduce((a, [, c]) => a + c, 0), more = tot - top.reduce((a, [, c]) => a + c, 0), miss = Math.max(0, (lo[d] || 0) - tot);
    return [...top.map(([n, c]) => [n, c]), ...(more ? [[`ほか${all.length - top.length}体`, more, 1]] : []), ...(miss ? [['相手の記録なし', miss, 1]] : [])].map(([n, c, dim]) => `<div class="st-s ${dim ? 'dim' : ''}"><span>${esc(n)}</span><span>${num(c)}敗</span></div>`).join(''); };
  return `<div class="st-subh">敗北${num(lost)}回の内訳</div><div class="st-loss" role="img" aria-label="敗北の内訳：${parts.map(p => `${p[1]}${p[2]}敗`).join('、')}">${parts.map(([k, , n]) => `<i class="${k}" style="flex:${n}"></i>`).join('')}</div>
    <div class="st-lossk">${parts.map(([k, l, n]) => `<span><i class="${k}"></i>${l}<b>${pct(n / lost)}</b><small>${num(n)}敗</small></span>`).join('')}</div>${section('1日目に倒された相手', foe('d1'))}${section('2日目に倒された相手', foe('d2'))}`;
}
// 夜渡り：誰に強い？（勝率の高い順）。夜の王を押すと、その夜渡りの型 → 武器とビルドが開く。全体の型はランキングの「型・武器」で夜渡りを選ぶと見られるので、「どんな型？」のタブはやめた（12/24 てち）
export function charDetail(g, K, sh) {
  const cid = sh.id, min = K === 'g' ? 10 : 3, X = sum([g.char?.[cid]]), avg = X.n ? X.w / X.n : .5;
  const at = l => sum(both(l).map(k => g.lordChar?.[`${k}/${cid}`]));
  const body = !X.n ? blank() : LORDS.map(l => ({ l, x: at(l.id) })).filter(r => r.x.n).sort((a, b) => (a.x.n < min) - (b.x.n < min) || (a.x.n < min ? b.x.n - a.x.n : b.x.w / b.x.n - a.x.w / a.x.n || b.x.n - a.x.n)).map(({ l, x }) => { const on = sh.open === l.id;
    return rateRow({ icon: lordIcon(l.id), name: l.name, x, avg, dim: x.n < min, act: 'stWho', v: l.id, open: on }) + (on ? `<div class="st-in">${styleList(K, g, sh, l.id, cid, merge(g.lordCharStyleW, both(l.id).map(k => `${k}/${cid}`)), x.n, min)}</div>` : ''); }).join('');
  return frame(X, g.total.n, [], '', body, X.n ? colHead('夜の王') : '');
}
