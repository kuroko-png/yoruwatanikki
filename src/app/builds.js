// ビルドタブの一覧と、ビルドを「見る」画面（12/23 てち：ビルドタブのブラッシュアップ。app.js から分けた）
//   みんなのビルド … 夜渡り → 型（近接・スペル・遠距離の見出しでたためる）→ ビルド の順に開く（前は300枚のカードが縦に並んでいた）。同じ中身のビルドは1つにまとめる
//   自分のビルド … 1行ずつの一覧。押すと「見る画面」が開く（編集はそこから）
//   ビルドステータス … 数字の表だけでなく、「みんなの中でどのくらいか」「伸びる攻撃」「夜の王との相性」「定番との違い」を出す
// 作る・直す画面（editPreset）と、取り込む・共有するなどの動きは app.js のまま。app.js の道具は initBuilds で受け取る（H）
import { CHARS, FAV_WEAPONS } from '../data/characters.js';
import { LORDS } from '../data/lords.js';
import { STYLES, SPEC_SORC } from '../data/labels.js';
import { guessType } from './typeguess.js';

let H = null;
export function initBuilds(h) { H = h; }
const CHAR = Object.fromEntries(CHARS.map(c => [c.id, c])), LORD = Object.fromEntries(LORDS.map(l => [l.id, l]));
const PAGE = 20;          // ビルドを一度に並べる数
const STD_MIN = 5;        // 「定番の効果」を出すのに要るビルドの数

// ---------- 型 ----------
// ビルドを分ける「型」：近接はハルハル・片ハル・武器種ごと、魔術・祈祷は系統ごと、遠距離は狙う状態ごと。型を入れていないものは k が空
const BOWS = ['弓', '大弓', 'クロスボウ', 'バリスタ'];
const CAT = { melee: '近接', sorc: '魔術', inc: '祈祷', bow: '遠距離', support: '', hybrid: '近接＋ほか' };
export function typeOf(p) {
  const st = STYLES.find(x => x.id === p.style), spec = (p.spec || [])[0], fav = FAV_WEAPONS[p.charId] || [];
  const sp = s => { const so = SPEC_SORC.includes(s), id = so ? 's_spec' : 'i_spec'; return { k: `${id}|${s}`, name: s, cat: so ? '魔術' : '祈祷', style: id, sp: s }; };
  if (!st) return { k: '', name: '型の登録なし', cat: '' };
  if (spec && (st.needSpec || st.id === 'caster')) return sp(spec);
  if (st.id === 'm_weapon' || (st.old && st.id !== 'caster')) {  // 武器種ごと。選んでいなければ得意武器
    const w = (p.weaponTypes || [])[0] || p.weaponType || (fav.length === 1 ? fav[0] : '');
    if (w) return { k: `m_weapon|${w}`, name: w, cat: BOWS.includes(w) ? '遠距離' : '近接', style: 'm_weapon', wt: w };
    return fav.length ? { k: 'm_weapon|', name: '得意武器', cat: '近接', style: 'm_weapon', wt: '' } : { k: '', name: '型の登録なし', cat: '' };
  }
  if (st.old) return { k: '', name: '型の登録なし', cat: '' };
  return { k: st.id, name: st.short || st.name, cat: CAT[st.group] ?? '', style: st.id };
}
// 型の名前だけ（例：毒・大剣）。typeText は狙いの武器も付ける（大剣・グレートソード。自分のビルドの一覧だけ。みんなのビルドでは、開いたあとの「狙いの武器」で見せる。12/24 てち）
const typeName = t => (t.k ? t.name + (t.auto ? '（自動）' : '') : '');
export const typeText = (p, t = typeOf(p)) => [typeName(t), H.targetText(p)].filter(Boolean).join('・');
// 型を入れていないビルドは、中身から分かるものだけ自動で決める（auto）。型まで決まらないもの（「近接」などだけ分かるものも）は「型の登録なし」のまま
const effNames = p => relicsOf(p).flatMap(r => r.special ? [`《${H.SPECIAL[r.special].name}》`] : (r.effects || []).filter(Boolean).map(id => H.ALL_EFF[id]?.name || ''));
function typeFor(p) {
  const t = typeOf(p); if (t.k) return t;
  const g = guessType(p, effNames(p)); return !g || g.side ? t : { ...typeOf({ ...p, ...g }), auto: true };
}
// 自分で型を選んであるか（自動で決めた分は入れない）。公開するときは必須（12/24 てち）。前に型なしで公開されたビルドは、自動でも分からなければ一覧に出さない
export const typeSet = p => !!typeOf(p).k;
// 大きな分け方：近接・遠距離・スペル（サポートは空）
const SIDES = [['melee', '近接'], ['spell', 'スペル'], ['bow', '遠距離']];
const sideOf = t => /^近接/.test(t.cat) ? 'melee' : t.cat === '遠距離' ? 'bow' : /魔術|祈祷/.test(t.cat) ? 'spell' : '';

// ---------- みんなのビルドの下ごしらえ（1つのビルドは1回だけ読む） ----------
const PARSED = new Map();
let IDX = { list: null, items: [] };
const relicsOf = p => [...p.normal, ...p.deep].filter(Boolean);
const relicSig = r => r.special ? 'S' + r.special : r.color + [...r.effects].filter(Boolean).sort().join('+') + '/' + [...(r.demerits || [])].filter(Boolean).sort().join('+');
const sigOf = p => { const r = relicsOf(p); return r.length >= 3 ? r.map(relicSig).sort().join('|') : ''; };
// みんなのビルドの中身 [{ b: 届いたまま, p: 読んだ中身, t: 型, sig: 遺物の印 }]（統計・効果を選ぶ画面でも使う）
export function pubAll() {
  const list = H.PUB.list || [];
  if (IDX.list !== list) IDX = { list, items: list.map(b => { let p = PARSED.get(b.data); if (p === undefined) { p = H.parsePublic(b.data); PARSED.set(b.data, p); }
    return p && { b, p, t: typeFor(p), sig: sigOf(p) }; }).filter(Boolean) };
  return IDX.items;
}
const scoreOf = b => Object.values(H.reactCounts(b)).reduce((a, n) => a + (+n || 0), 0);
// 出撃数：そのビルドと同じ遺物で記録された戦績の数（受け取り口が数える。12/23 てち「勝率は抜いて、このプリセットの出撃数だけ」）。まだ届いていないときは null
const sortieOf = b => (Number.isFinite(b.sorties) ? b.sorties : null);
// 何件か分の合計。同じ中身のビルドは同じ戦績を数えているので、1回だけ足す
function sortieSum(items) {
  const seen = new Set(); let n = null;
  items.forEach(it => { const v = sortieOf(it.b), k = it.sig ? it.p.charId + it.sig : it.b.presetId; if (v === null || seen.has(k)) return; seen.add(k); n = (n || 0) + v; });
  return n;
}
const numText = n => (n === null ? '–' : n.toLocaleString('ja-JP'));
const newer = (a, b) => (a.b.updatedAt < b.b.updatedAt ? 1 : a.b.updatedAt > b.b.updatedAt ? -1 : 0);
// 遺物の中身がまったく同じビルドは1つにまとめる（取り込んだものをそのまま公開したものなど）。いちばんリアクションの多いものを出す
function mergeSame(items) {
  const by = new Map(), out = [];
  items.forEach(it => { const k = it.sig && it.p.charId + it.sig, hit = k && by.get(k);
    if (!hit) { const g = { ...it, same: 1, score: scoreOf(it.b) }; out.push(g); if (k) by.set(k, g); return; }
    const s = scoreOf(it.b); hit.same++; if (s > hit.score) Object.assign(hit, it, { score: s }); });
  return out;
}
// 統計の内訳に出す「みんなのビルド」（12/24 てち）：同じ型（・同じ夜渡り）のビルドを、出撃数の多い順に。lid があれば、その夜の王に向けたもの（適性）を先に探し、なければ型だけで選ぶ（fit＝false）。ネタは除く
export function buildsFor(cid, style, lid, max) {
  const all = mergeSame(pubAll().filter(it => it.t.style === style && (!cid || it.p.charId === cid) && !it.p.neta));
  const fits = lid ? all.filter(it => H.lordsOf(it.p).includes(lid)) : [], fit = !!fits.length;
  return { fit, list: (fit ? fits : all).sort((a, b) => (sortieOf(b.b) ?? -1) - (sortieOf(a.b) ?? -1) || b.score - a.score || newer(a, b)).slice(0, max).map(it => ({ id: it.b.presetId, name: H.presetName(it.p), charId: it.p.charId, n: sortieOf(it.b) })) };
}
// 絞り込み（夜の王・言葉・効果・ネタ）。夜の王は、その夜の王のビルドだけ（指定なしは出さない。12/6 管理人）
const S = () => H.S;
const words = () => (S().pubQ || '').trim().split(/[\s　]+/).filter(Boolean);
const lordNow = () => (LORD[S().pubLord] ? S().pubLord : '');
function matcher(skipLord) {
  const nm = H.netaMode(), lf = skipLord ? '' : lordNow(), ws = words(), effs = S().pubEffs || [];
  return it => H.netaOk(it.p, nm) && (!lf || H.lordsOf(it.p).includes(lf))
    && (!ws.length || (t => ws.every(w => t.includes(w)))(it.text ??= textOf(it.p)))
    && (!effs.length || (s => effs.every(n => s.has(n)))(it.fams ??= H.famNamesOf(it.p)));
}
// 言葉で探す相手：遺物の効果・固有の遺物の名前に、ビルド名・メモ・型・狙いの武器も足した（12/23）
const textOf = p => [H.presetName(p), p.pubNote, typeFor(p).name, H.targetText(p), ...(p.weaponTypes || []),
  ...relicsOf(p).map(r => r.special ? H.SPECIAL[r.special].name + ' ' + H.SPECIAL[r.special].effects.join(' ') : [...r.effects, ...r.demerits].filter(Boolean).map(e => H.ALL_EFF[e]?.name || '').join(' '))].join(' ');
// 「絞り込み」ボタンに出す数（夜の王とネタは外のボタンで選ぶので数えない）
const filterN = () => (words().length ? 1 : 0) + (S().pubEffs || []).length;

// 開いたときの夜渡り：前に見ていた夜渡り → なければ、いちばん多く使っている夜渡り → なければ「すべて」
function curChar() {
  const s = S();
  if (s.pubChar === undefined) { const last = H.prefs().pubChar;
    if (last === '' || CHAR[last]) s.pubChar = last;
    else { const c = {}; H.liveRuns().forEach(r => { c[r.charId] = (c[r.charId] || 0) + 1; }); s.pubChar = Object.entries(c).filter(([id]) => CHAR[id]).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; } }
  return CHAR[s.pubChar] ? s.pubChar : '';
}

// ---------- 定番の効果（同じ夜渡り・同じ型の公開ビルドで、よく入っているもの） ----------
// 数えるのは効果の種類（＋の数は問わない）と、夜の王・固有の遺物の名前。同じ中身のビルドは1つ、ネタは除く
// 「○○の祈祷を強化」のように中身を選ぶ効果は、選んだ中身まで分けて数える（獣の祈祷を強化）
const effName = id => { const e = H.ALL_EFF[id], f = e && H.FAM[e.fid]; return !f ? '' : e.variant ? e.name : f.name; };
const itemsOf = p => new Set(relicsOf(p).flatMap(r => r.special ? [`《${H.SPECIAL[r.special].name}》`] : (r.effects || []).filter(Boolean).map(effName)).filter(Boolean));
function standard(cid, k, notId) {
  const list = mergeSame(pubAll().filter(it => it.p.charId === cid && it.t.k === k && !it.p.neta && relicsOf(it.p).length >= 3 && it.b.presetId !== notId));
  if (list.length < STD_MIN) return null;
  const c = {}; list.forEach(it => itemsOf(it.p).forEach(n => { c[n] = (c[n] || 0) + 1; }));
  return { n: list.length, list: Object.entries(c).map(([name, n]) => [name, n / list.length]).sort((a, b) => b[1] - a[1]) };
}

// ---------- 部品 ----------
const esc = s => H.esc(s), ico = (k, id) => H.ico(k, id), pressed = b => H.pressed(b), pct = x => Math.round(x * 100) + '%';
const lordIcons = ls => ls.length ? `<span class="b-lords" aria-label="適性：${ls.map(id => LORD[id].name).join('・')}">${ls.map(id => ico('lord', id)).join('')}</span>` : '';
const info = (key, label) => `<button class="info-btn" data-act="bInfo" data-v="${key}" aria-label="${label}の説明" aria-expanded="${S().bInfo === key}">!</button>`;
const infoText = (key, html) => S().bInfo === key ? `<p class="hint info-text">${html}</p>` : '';
// 夜渡りの絵を横1列に（はみ出す分は横に動かす）。all＝左端に「すべて」
function strip(act, cur, ids, all) {
  return `<div class="b-strip" role="group" aria-label="夜渡りで絞り込む">${all ? `<button class="b-sq all" data-act="${act}" data-v="" ${pressed(!cur)}>すべて</button>` : ''}${ids.map(id => `<button class="b-sq" data-act="${act}" data-v="${id}" ${pressed(cur === id)} aria-label="${CHAR[id].name}" title="${CHAR[id].name}">${ico('char', id)}</button>`).join('')}</div>`;
}
// 夜の王の絵を細い1列に（10体が1画面に収まる）。下の数字は、いま見ている夜渡り・型で、その王に向けたビルドの数。もう一度押すと外れる
function lordStrip({ base }) {
  const shown = inType(base), cnt = {}, cur = lordNow();
  shown.forEach(it => H.lordsOf(it.p).forEach(id => { cnt[id] = (cnt[id] || 0) + 1; }));
  return `<div class="b-lords1" role="group" aria-label="夜の王で絞り込む">${LORDS.map(l => { const n = cnt[l.id] || 0; return `<button class="b-l1 ${n ? '' : 'none'}" data-act="pubLord" data-v="${l.id}" ${pressed(cur === l.id)} aria-label="${l.name}（${n}件）" title="${l.name}">${ico('lord', l.id)}<small>${H.PUB.list ? n : '–'}</small></button>`; }).join('')}</div>`;
}
// 一覧の右のリアクション：種類ごとに縦に分けて数を出す（12/24 てち。前は多い2つの絵と合計だけ）。並びはいつも同じ・0のものは出さない
const reactList = b => { const r = H.reactCounts(b), l = H.REACTIONS.filter(([k]) => r[k]);
  return l.length ? `<span class="b-re" role="img" aria-label="${l.map(([k, , n]) => n + r[k]).join('・')}">${l.map(([k, e]) => `<i>${e}</i><b>${numText(r[k])}</b>`).join('')}</span>` : ''; };

// ---------- みんなのビルド ----------
// 夜の王で絞っているあいだは、適性の王の絵を出さない（12/23 てち）。「ネタ」だけのときは、全部の行がネタなので札も出さない（12/24）
// 狙いの武器は一覧に出さない（開いたあとに見せる。12/24 てち）。いろいろな型が混ざる一覧（showType）では、分け方を先頭に付ける（近接・大剣）
function pubCard(it, showChar, showType) {
  const ls = lordNow() ? [] : H.lordsOf(it.p), neta = it.p.neta && H.netaMode() !== 'only', mine = H.presetById(it.b.presetId), t = it.t, sub = showType ? [t.cat, typeName(t)].filter(Boolean).join('・') : '';
  return `<button class="b-row ${showChar ? '' : 'noico'}" data-act="pubPick" data-v="${esc(it.b.presetId)}">${showChar ? `<span class="b-ico">${it.p.charId ? ico('char', it.p.charId) : ''}</span>` : ''}
    <span class="b-main"><span class="b-name">${esc(H.presetName(it.p))}</span>
      ${sub || ls.length || neta || mine || it.same > 1 ? `<span class="b-sub">${sub ? `<span class="b-type">${esc(sub)}</span>` : ''}${lordIcons(ls)}${neta ? '<span class="badge neta">ネタ</span>' : ''}${mine ? '<span class="badge pub">あなた</span>' : ''}${it.same > 1 ? `<span class="badge">同じ中身 ${it.same}</span>` : ''}</span>` : ''}
      ${it.p.pubNote ? `<span class="b-note">${esc(it.p.pubNote)}</span>` : ''}</span>
    <span class="b-side">${reactList(it.b)}${sortieOf(it.b) === null ? '' : `<small>出撃 ${numText(sortieOf(it.b))}</small>`}</span></button>`;
}
function pubCards(items, showChar, showType) {
  const s = S(), by = s.pubSort === 'new' ? 'new' : 'hot', list = mergeSame(items).sort((a, b) => by === 'new' ? newer(a, b) : b.score - a.score || newer(a, b)), lim = s.pubLimit || PAGE;
  return `<div class="b-bar1"><button class="b-by" data-act="pubSort" data-v="${by === 'new' ? 'hot' : 'new'}" aria-label="並べ方：${by === 'new' ? '新しい順' : '人気順'}（押すと入れ替え）">${by === 'new' ? '新しい順' : '人気順'}<span aria-hidden="true">⇅</span></button></div>
    <div class="b-list">${list.slice(0, lim).map(it => pubCard(it, showChar, showType)).join('')}</div>
    ${list.length > lim ? `<button class="more-btn" data-act="pubMore">もっと見る（あと${list.length - lim}件）</button>` : ''}`;
}
// いま開いている型（S.pubType。all＝まとめて見る）で絞る
const inType = items => { const k = S().pubType; return !k || k === 'all' ? items : items.filter(it => it.t.k === k); };
// 型の一覧（表の形：型・出撃数・ビルドの数。出撃数はその型に並ぶビルドの合計）
// 近接・スペル・遠距離は、見出しの行の下に並べて、見出しを押すとたためる（12/24 てち。前は表の上の切り替えボタン）。1件しかない型も、そのまま出す（「そのほか」にまとめるのはやめた。12/24 てち）
// たたみ具合は端末に残す（c:〜＝夜渡りを選んだとき、a:〜＝「すべて」のとき。「すべて」は型が50を超えるので、はじめはたたんでおく）
function typeTable(cid, items) {
  const by = new Map(); items.forEach(it => { const k = it.t.k; if (!by.has(k)) by.set(k, { k, t: it.t, items: [] }); by.get(k).items.push(it); });
  const groups = [...by.values()].sort((a, b) => b.items.length - a.items.length), fold = H.prefs().pubFold || {};
  const nums = list => `<span class="b-tr">${numText(sortieSum(list))}</span><span class="b-tn">${list.length}</span>`;
  const row = (k, name, cat, list, cls = '') => `<button class="b-trow ${cls}" data-act="pubType" data-v="${esc(k)}"><span class="b-tname"><b>${esc(name)}</b>${cat ? `<small>${esc(cat)}</small>` : ''}</span>${nums(list)}<span class="b-go" aria-hidden="true"></span></button>`;
  const typeRow = (g, cls = '', side = '') => row(g.k, g.t.name, g.t.cat === side ? '' : g.t.cat, g.items, cls);
  const part = ([side, label]) => { const gs = groups.filter(g => sideOf(g.t) === side), key = (cid ? 'c:' : 'a:') + side, shut = key in fold ? fold[key] : !cid; if (!gs.length) return '';
    return `<button class="b-cat" data-act="pubFold" data-v="${key}" aria-expanded="${!shut}"><span class="b-tname"><i class="chev" aria-hidden="true"></i><b>${label}</b></span>${nums(gs.flatMap(g => g.items))}<span></span></button>${shut ? '' : gs.map(g => typeRow(g, 'in', label)).join('')}`; };
  return `<div class="b-list b-types"><div class="b-thead" aria-hidden="true"><span>型</span><span>出撃数</span><span>ビルド</span></div>${SIDES.map(part).join('')}${groups.filter(g => !sideOf(g.t)).map(g => typeRow(g)).join('')}${row('all', 'まとめて見る', '', items, 'all')}</div>`;
}
function filterPanel() {
  const s = S(), effs = s.pubEffs || [];
  return `<div class="card-sec b-filter">
    <div class="b-q"><input type="search" id="pub-q" data-pubq class="pub-q" value="${esc(s.pubQ || '')}" placeholder="名前・効果で探す" aria-label="名前や遺物の効果で探す" enterkeyhint="search"><button class="ghost small ${effs.length ? 'on' : ''}" data-act="pubEffOpen">効果を選ぶ${effs.length ? `（${effs.length}）` : ''}</button></div>
    ${effs.length ? `<div class="chips pub-eff-chips">${effs.map(n => `<button class="chip small" data-act="pubEffDel" data-v="${esc(n)}" aria-label="${esc(n)}を外す">${esc(n)} ×</button>`).join('')}</div>` : ''}
  </div>`;
}
// 絞り込みを閉じているときは、効いているものだけを札で出す（押すと外れる）
function filterChips() {
  const out = [];
  if (words().length) out.push(`<button class="chip small" data-act="pubQClear" aria-label="言葉の絞り込みを外す">「${esc(words().join(' '))}」 ×</button>`);
  (S().pubEffs || []).forEach(n => out.push(`<button class="chip small" data-act="pubEffDel" data-v="${esc(n)}" aria-label="${esc(n)}を外す">${esc(n)} ×</button>`));
  return out.length ? `<div class="chips pub-eff-chips">${out.join('')}</div>` : '';
}
function typeHead(cid, t, items) {
  const so = sortieSum(items), std = cid && t.k ? standard(cid, t.k) : null;  // 定番の効果は夜渡りごとに違うので、「すべて」では出さない
  return `<div class="card-sec b-thd"><div class="b-tt"><b>${esc(t.name)}</b>${t.cat ? `<small>${esc(t.cat)}</small>` : ''}<span>${so === null ? '' : `出撃 ${numText(so)}・`}${items.length}件</span></div>
    ${std ? `<div class="b-std"><div class="label">定番の効果${info('std', '定番の効果')}</div>${infoText('std', `この型の公開ビルド${std.n}件（同じ中身・ネタは除く）のうち、その効果が入っている割合です。`)}
      ${std.list.slice(0, 5).map(([n, x]) => `<div class="b-bar"><span>${esc(n)}</span><i><u style="width:${Math.round(x * 100)}%"></u></i><b>${pct(x)}</b></div>`).join('')}</div>` : ''}</div>`;
}
// いま見えている範囲（型が分からないビルドは出さない。12/24 てち）。base：夜渡り・言葉・ネタで絞ったもの → items：夜の王でも絞ったもの
function scope() {
  const cid = curChar(), m0 = matcher(true), base = pubAll().filter(it => it.t.k && (!cid || it.p.charId === cid) && m0(it));
  return { cid, base, items: base.filter(matcher()) };
}
export function viewPublic() {
  H.loadPublic();
  const s = S(), PUB = H.PUB, sc = scope(), { cid, items } = sc, n = filterN(), lf = lordNow(), who = cid ? CHAR[cid].name : 'すべて';
  const nm = H.netaMode(), neta = `<div class="b-neta" role="group" aria-label="ネタビルドの見せ方">${[['all', 'ALL', 'すべて'], ['only', 'ネタ', 'ネタだけ'], ['hide', '非ネタ', 'ネタを隠す']].map(([v, l, a]) => `<button data-act="pubNeta" data-v="${v}" ${pressed(nm === v)} aria-label="${a}">${l}</button>`).join('')}</div>`;
  const head = (title, back) => `<div class="b-head">${back ? `<button class="know-back" data-act="pubTypeBack" aria-label="${title}の型の一覧に戻る">型一覧</button>` : `<div class="b-ttl"><b>${title}</b>${PUB.list ? `<span>${lf ? `<em>${LORD[lf].name}</em>` : ''}${items.length}件</span>` : ''}</div>`}${neta}<button class="b-fbtn ${n ? 'on' : ''}" data-act="pubFOpen" aria-expanded="${!!s.pubFOpen}">絞り込み${n ? `<i>${n}</i>` : ''}<span class="chev" aria-hidden="true"></span></button></div>${s.pubFOpen ? filterPanel() : filterChips()}`;
  const foot = `<div class="b-foot"><button class="ghost" data-act="pubShareOpen">自分のビルドを載せる</button><button class="ghost" data-act="pubGacha" ${items.length ? '' : 'disabled'}>🎲 ガチャ</button>${info('pub', 'みんなのビルド')}</div>
    ${infoText('pub', 'みんなが「公開」にしたビルドです。型を選ぶと、その型のビルドだけが並びます。「ネタ」にしたときは、型を選ばなくても全部並びます。「近接」などの見出しを押すと、たためます。型が分からないビルドは出ません（ビルドの編集で型を選ぶと出ます）。ビルドを押すと中身を見て、取り込めます。作った人の名前などは出ません。「出撃数」は、そのビルドと同じ遺物で記録された出撃の回数です（みんなの統計に参加している人の分。作った人の分も入ります。遺物を1つでも変えると、別のビルドとして数えます）。型の一覧では、その型に並ぶビルドの合計です。夜の王を選ぶと、その王に向けたビルドだけになります。夜の王の下の数字は、ビルドの数です。型を入れていないビルドは、遺物や名前から分かるものだけ、こちらで型に入れています（「自動」と出ます）。')}`;
  const empty = !PUB.list ? `<div class="empty-state">${PUB.failed && !PUB.loading ? '読み込めませんでした。通信できる所で、もう一度読み込んでください。<br><button class="ghost small" data-act="publicOpen" style="margin-top:8px">もう一度読み込む</button>' : '読み込んでいます…'}</div>`
    : !items.length ? `<div class="empty-state">${lf && !n && nm === 'all' ? `${LORD[lf].name}に向けたビルドは、まだありません。` : n || lf || nm !== 'all' ? '合うビルドがありません。絞り込みをゆるめてみてください。' : '公開されたビルドはまだありません。'}</div>` : '';
  const top = strip('pubChar', cid, CHARS.map(c => c.id), true), wrap = (h, b) => `<div class="stack-lg b-page">${H.buildSeg()}${top}${lordStrip(sc)}${h}${b}${foot}</div>`;
  // 型のページ
  if (s.pubType) {
    const k = s.pubType, list = inType(items), many = k === 'all';
    const t = k === 'all' ? { k: '', name: cid ? `${who}のビルド` : 'すべてのビルド', cat: '' } : (sc.base.find(it => it.t.k === k) || pubAll().find(it => it.t.k === k))?.t || { k: '', name: '', cat: '' };
    return wrap(head(who, true), typeHead(cid, t, list) + (empty || (list.length ? pubCards(list, !cid, many) : '<div class="empty-state">この型には、合うビルドがありません。</div>')));
  }
  // ビルドの数が少なくても、いつも型の表（12/23 てち。前は8件以下だと表をやめて直接並べていた）。「すべて」も同じ表（12/24。前はビルドを直接並べていた → いちばん下の「まとめて見る」）
  // 「ネタ」だけのときは型の表をはさまず、はじめから全部のビルドを並べる（12/24 てち。ネタは型で選ぶものではないので）
  return wrap(head(who), empty || (nm === 'only' ? pubCards(items, !cid, true) : typeTable(cid, items)));
}
// いま見えている範囲（夜渡り・型・絞り込み）のビルド。ガチャに使う
export function pubNow() {
  return inType(scope().items).map(it => it.b);
}

// ---------- 自分のビルド ----------
export function viewMine() {
  const s = S(), all = H.activePresets(), dr = H.prefs().draft, chars = CHARS.map(c => c.id).filter(id => all.some(p => p.charId === id));
  if (s.buildChar && !chars.includes(s.buildChar)) s.buildChar = '';
  const use = {}; H.liveRuns().forEach(r => { if (!r.presetId) return; const u = use[r.presetId] || (use[r.presetId] = [0, 0]); u[0]++; if (r.result === 'win') u[1]++; });
  const ord = Object.fromEntries(CHARS.map((c, i) => [c.id, i]));
  const shown = all.map((p, i) => [p, i]).filter(([p]) => !s.buildChar || p.charId === s.buildChar).sort((a, b) => (ord[a[0].charId] ?? 99) - (ord[b[0].charId] ?? 99) || a[1] - b[1]).map(([p]) => p);
  const row = p => { const u = use[p.id], ls = H.lordsOf(p), t = typeText(p);
    return `<button class="b-row" data-act="look" data-v="${p.id}"><span class="b-ico">${p.charId ? ico('char', p.charId) : ''}</span>
      <span class="b-main"><span class="b-name">${esc(H.presetName(p))}</span>
        <span class="b-sub">${H.presetUnset(p) ? '<span class="unset-flag">型が未選択</span>' : t ? `<span class="b-type">${esc(t)}</span>` : ''}${lordIcons(ls)}${p.neta ? '<span class="badge neta">ネタ</span>' : ''}${p.public ? '<span class="badge pub">公開中</span>' : ''}</span></span>
      <span class="b-side">${u ? `<b class="b-rate">${pct(u[1] / u[0])}</b><small>${u[1]}/${u[0]}</small>` : '<small>未使用</small>'}</span></button>`; };
  const mine = shown.filter(p => !p.imported), got = shown.filter(p => p.imported);
  const draft = dr ? `<div class="card draft-card"><button class="draft-main" data-act="draftResume">
      <span class="title"><span><span class="badge draft">${dr.isNew ? '未完成' : '編集途中'}</span>${esc(H.presetName(dr.data))}</span><span class="rate none">続きから ›</span></span></button>
      <button class="ghost draft-del ${s.confirmDel === 'draft' ? 'danger' : ''}" data-act="draftDel">${s.confirmDel === 'draft' ? 'もう一度押すと破棄' : '破棄'}</button></div>` : '';
  return `<div class="stack-lg b-page">
    ${H.buildSeg()}
    ${draft}
    <div class="build-top">
      <button class="bt-btn add ${s.confirmDel === 'newPreset' ? 'danger' : ''}" data-act="newPreset">${s.confirmDel === 'newPreset' ? 'もう一度で新規' : '＋ 作る'}</button>
      <button class="bt-btn" data-act="gacha" ${shown.length ? '' : 'disabled'}>🎲 ガチャ</button>
      ${info('mine', 'ビルド')}
    </div>
    ${s.confirmDel === 'newPreset' ? '<p class="hint bad">もう一度押すと、未完成のものを破棄して新しく作ります。</p>' : ''}
    ${infoText('mine', 'ビルドの登録は任意です。登録しなくても戦績は記録できます。遺物の効果まで入れておくと、ビルドや効果ごとの勝率と、「みんなの中でどのくらいか」が見られます。ビルドを押すと中身が開きます。直すときは、そこから「編集する」。')}
    ${chars.length > 1 && all.length > 5 ? strip('buildChar', s.buildChar || '', chars, true) : ''}
    ${mine.length ? `<div class="b-list">${mine.map(row).join('')}</div>` : ''}
    ${got.length ? `<div class="sub-head">取り込んだビルド<span>${got.length}</span></div><div class="b-list">${got.map(row).join('')}</div>` : ''}
    ${all.length ? '' : '<div class="empty-state">まだビルドがありません。「＋ 作る」か、みんなのビルドから取り込めます。</div>'}
  </div>`;
}

// ---------- 遺物の中身（開いたまま見せる） ----------
// got：取り込んだビルドで「持っている」の印を付けられるようにする
export function relicList(d, got) {
  const cn = CHAR[d.charId]?.name, off = f => f && cn && f !== cn ? '<small class="off-char">（効かない）</small>' : '';
  const line = r => r.special ? H.SPECIAL[r.special].effects.map(e => `<li>${esc(e)}</li>`).join('')
    : r.effects.map((e, j) => !e ? '' : `<li>${esc(H.ALL_EFF[e]?.name || '')}${off(H.FAM[H.ALL_EFF[e]?.fid]?.charName)}</li>${r.demerits?.[j] ? `<li class="dem">${esc(H.ALL_EFF[r.demerits[j]]?.name || '')}</li>` : ''}`).join('') || '<li>効果未登録</li>';
  const part = (kind, label) => { const rs = d[kind].map((r, i) => [r, i]).filter(([r]) => r);
    return rs.length ? `<div class="label b-rl">${label}</div>${rs.map(([r, i]) => `<div class="b-relic"><span class="slot-dot ${kind === 'deep' ? 'deep' : ''} c-${r.color}" aria-hidden="true"></span><div>${r.special || H.isShopRelic(r) ? `<b>${r.special ? esc(H.SPECIAL[r.special].name) : ''}${H.isShopRelic(r) ? '<span class="rd-shop" title="お店で買える遺物と同じ効果">🛒店売り</span>' : ''}</b>` : ''}<ul>${line(r)}</ul></div>${got ? `<button class="got-btn" data-act="eGot" data-k="${kind}" data-v="${i}" aria-pressed="${!!r.got}" aria-label="${r.got ? '持っている（押すと外す）' : '持っている印を付ける'}">${r.got ? '☑' : '☐'}</button>` : ''}</div>`).join('')}` : ''; };
  return part('normal', '表の遺物') + part('deep', '深層の遺物') || '<p class="hint">遺物の登録はありません。</p>';
}

// ---------- ビルドステータス ----------
// 数字は buildsum.js（num）。公開ビルドの数字は1回だけ計算して覚えておく
const NUM = new WeakMap();
const numOf = p => { if (NUM.has(p)) return NUM.get(p); const r = H.sum(p); if (!r) return null; NUM.set(p, r.num); return r.num; };
const CASTER = ['sorc', 'inc'];
// みんなの中での位置：同じ夜渡りの公開ビルド（遺物4つ以上・ネタと同じ中身は除く）と比べる
function position(p, me, pubId) {
  const peers = mergeSame(pubAll().filter(it => it.p.charId === p.charId && !it.p.neta && relicsOf(it.p).length >= 4 && it.b.presetId !== pubId)).map(it => numOf(it.p)).filter(Boolean);
  const cast = CASTER.includes(STYLES.find(x => x.id === p.style)?.group);
  const rows = [['最大HP', x => x.hp], ['物理の耐久', x => x.phys], ['属性の耐久', x => x.elem], cast ? ['最大FP', x => x.fp] : ['スタミナ', x => x.stam]];
  const f = n => Math.round(n).toLocaleString('ja-JP'), few = peers.length < 8;
  return { n: peers.length, few, html: rows.map(([l, g]) => { const v = g(me), vs = peers.map(g), above = vs.filter(x => x > v + .5).length, same = vs.filter(x => Math.abs(x - v) <= .5).length, at = few ? 0 : (vs.length - above - same / 2) / vs.length * 100;  // 印の場所＝自分より低いビルドの割合
    return `<div class="b-pos ${few ? 'few' : ''}"><span>${l}</span>${few ? '' : `<i class="b-track" aria-hidden="true"><u style="left:${at.toFixed(1)}%"></u></i>`}<b>${f(v)}</b>${few ? '' : `<small>${same > vs.length / 4 ? 'ふつう' : `${above + 1}位`}</small>`}</div>`; }).join('') };
}
// 夜の王との相性の印：系統・状態異常が決まっている型だけ。数字は「敵詳細データ」と同じ（カット率・耐性）
const EL = { 黄金律原理主義: '聖', 王都古竜信仰: '雷', 巨人の火: '炎', 神狩り: '炎', 狂い火: '炎', 輝剣: '魔力', 石掘り: '魔力', カーリアの剣: '魔力', 不可視: '魔力', 結晶人: '魔力', 茨: '魔力' };
const EL_I = { 魔力: 4, 炎: 5, 雷: 6, 聖: 7 }, ST_I = { b_poison: ['毒', 0], b_frost: ['冷気', 3] };
function lordTags(t) {
  const el = EL[t.sp], st = ST_I[t.style]; if (!el && !st) return null;
  const E = H.enemies(); if (!E) return null;
  const by = {};
  LORDS.forEach(l => { const rows = E.filter(e => e[0] === 0 && e[4] === l.id && !/アニムス|兆し|影\)|影）/.test(e[1]) && !/襲撃|合計/.test(e[2] || '')); if (!rows.length) return;
    if (el) { const m = rows.reduce((a, e) => a + (e[6]?.[EL_I[el]] || 0), 0) / rows.length; if (m <= -15) by[l.id] = ['good', '弱点']; else if (m >= 30) by[l.id] = ['bad', '耐性']; }
    else { const v = rows[0][7]?.[st[1]]; by[l.id] = v == null ? ['bad', '無効'] : v < 200 ? ['good', '効く'] : v >= 500 ? ['bad', '耐性'] : null; if (!by[l.id]) delete by[l.id]; } });
  return { name: el || st[0], by };
}
function lordGrid(p, t, own) {
  const tags = lordTags(t); if (!tags && !own) return '';
  const cell = l => { const o = own?.[l.id], g = tags?.by[l.id];
    return `<div class="b-lc" aria-label="${l.name}${g ? `・${g[1]}` : ''}${o ? `・自分は${o[0]}戦${o[1]}勝` : ''}"><span>${ico('lord', l.id)}</span>${g ? `<small class="${g[0]}">${g[1]}</small>` : ''}${o ? `<small class="own">自分 ${o[1]}/${o[0]}</small>` : ''}</div>`; };
  return `<div class="label b-stl">夜の王ごと${tags ? `<small>${esc(tags.name)}の効きやすさ</small>` : '<small>自分の勝ち／戦った数</small>'}</div><div class="b-lgrid">${LORDS.map(cell).join('')}</div>`;
}
const STAT_INFO = () => `<b>みんなの中での位置</b>：同じ夜渡りの公開ビルド（遺物4つ以上）の中での順位。右ほど高く、同じ値が多いときは「ふつう」。「耐久」は最大HPをカット率で割った値で、大きいほど耐えられます（属性は魔力・炎・雷・聖の平均）。<br><b>伸びる攻撃</b>：いつでも効く遺物の効果を全部かけた倍率。条件つきの効果（「くわしい数値」に出ます）と能力値の増減は入れず、武器は物理として数えています。<br><b>夜の王ごと</b>：属性や状態異常が決まっている型は、「弱点」「効く」などを敵詳細データから出します。自分のビルドには、自分の勝ち／戦った数も出ます。<br><b>入っていない定番</b>：同じ型の公開ビルドの半分以上に入っている効果。<br>${H.sumInfo()}`;
// own：自分の戦績 { 夜の王: [戦った数, 勝ち] }。inEdit：編集画面の中（見出しは外側の欄にある）
export function statusBlock(p, { own = null, pubId = '', inEdit = false } = {}) {
  if (!p?.charId || !Array.isArray(p.normal) || !Array.isArray(p.deep)) return '';
  const r = H.sum(p); if (!r) return inEdit ? '<p class="hint">計算中…</p>' : '';
  H.loadPublic(6 * 3600e3);
  const t = typeFor(p), pos = position(p, r.num, pubId), std = t.k ? standard(p.charId, t.k, pubId) : null, have = itemsOf(p), miss = std && !p.neta ? std.list.filter(([n, x]) => x >= .5 && !have.has(n)).slice(0, 5) : [];
  const ups = r.num.ups.slice(0, 4), max = Math.max(...ups.map(u => u[1] - 1), .01);
  const open = !!S().bMore;
  const body = `<div class="b-st">
    ${pos.few ? '' : `<div class="label b-stl">みんなの中での位置<small>${CHAR[p.charId].name}の公開ビルド${pos.n}件</small></div>`}<div class="b-poss">${pos.html}</div>
    ${ups.length ? `<div class="label b-stl">伸びる攻撃</div>${ups.map(([n, x]) => `<div class="b-bar up"><span>${esc(n)}</span><i><u style="width:${Math.max(4, Math.round((x - 1) / max * 100))}%"></u></i><b>×${x.toFixed(2)}</b></div>`).join('')}` : ''}
    ${lordGrid(p, t, own)}
    ${miss.length ? `<div class="label b-stl">入っていない定番<small>${esc(t.name)}の公開ビルド${std.n}件から</small></div><div class="b-miss">${miss.map(([n, x]) => `<span>${esc(n)}<b>${pct(x)}</b></span>`).join('')}</div>` : ''}
    <button class="rd-fold b-more" data-act="bMore" aria-expanded="${open}">くわしい数値<span class="chev" aria-hidden="true"></span></button>${open ? r.html : ''}</div>`;
  return inEdit ? body : `<section class="card-sec"><div class="sec-head"><h2>ビルドステータス${info('stat', 'ビルドステータス')}</h2></div>${infoText('stat', STAT_INFO())}${body}</section>`;
}
export const statusInfo = () => STAT_INFO();

// ---------- 見る画面（自分のビルドを押したとき） ----------
export function viewLook() {
  const s = S(), p = H.presetById(s.look), runs = H.liveRuns().filter(r => r.presetId === p.id), w = runs.filter(r => r.result === 'win').length, own = {};
  runs.forEach(r => { const o = own[r.lordId] || (own[r.lordId] = [0, 0]); o[0]++; if (r.result === 'win') o[1]++; });
  const last = runs.reduce((a, r) => (r.date > a ? r.date : a), ''), ls = H.lordsOf(p), st = typeOf(p), t = typeName(st);
  const bar = p.deleted ? '' : `<button class="ghost" data-act="lookEdit">編集する</button><button class="primary" data-act="lookUse" ${p.charId ? '' : 'disabled'}>これで記録する</button>`;
  return { bar, html: `<div class="stack-lg b-page">
    <button class="know-back" data-act="lookBack">${s.lookFrom === 'history' ? '履歴' : '自分のビルド'}</button>
    <section class="card-sec b-look">
      <div class="b-lkt">${p.charId ? ico('char', p.charId) : ''}<h2>${esc(H.presetName(p))}</h2></div>
      <div class="b-sub">${H.presetUnset(p) ? '<span class="unset-flag">型が未選択</span>' : t ? `<span class="b-type">${esc(t)}${st.cat && st.k ? `<small>${esc(st.cat)}</small>` : ''}</span>` : ''}${ls.length ? `<span class="pub-fit">適性</span>${lordIcons(ls)}` : ''}${p.neta ? '<span class="badge neta">ネタ</span>' : ''}${p.public ? '<span class="badge pub">公開中</span>' : ''}${p.imported ? '<span class="badge">取り込み</span>' : ''}${p.deleted ? '<span class="badge">削除済み</span>' : ''}</div>
      ${runs.length ? `<div class="b-rec"><b>${pct(w / runs.length)}</b><span>${w}勝 ${runs.length - w}敗</span><small>最後 ${esc(last.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/'))}</small></div>` : ''}
      ${p.pubNote ? `<p class="pub-note">${esc(p.pubNote)}</p>` : ''}${H.wantsLine(p)}${H.targetsLine(p)}
    </section>
    <section class="card-sec b-relics"><div class="sec-head"><h2>遺物</h2></div>${relicList(p, !!p.imported)}</section>
    ${statusBlock(p, { own: runs.length ? own : null, pubId: p.id })}
    <div class="b-acts"><button class="ghost" data-act="eShare">共有</button><button class="ghost" data-act="eImage">画像</button><button class="ghost" data-act="eDup">複製</button>${p.imported ? '<button class="ghost" data-act="eMine">自分のに移す</button>' : ''}${p.deleted ? '' : `<button class="ghost danger" data-act="eDel">${s.confirmDel === 'edit' ? 'もう一度で削除' : '削除'}</button>`}</div>
  </div>` };
}
// みんなのビルド・共有リンクを開いたときの中身（下から出る画面の中）
export function pubBody(d, pub) {
  const ls = H.lordsOf(d), st = typeFor(d), t = typeName(st);
  return `<div class="b-look in-sheet"><div class="b-sub">${d.charId ? `<span class="b-who">${ico('char', d.charId)}${CHAR[d.charId].name}</span>` : '夜渡り未設定'}${t ? `<span class="b-type">${esc(t)}${st.cat && st.k ? `<small>${esc(st.cat)}</small>` : ''}</span>` : ''}${ls.length ? `<span class="pub-fit">適性</span>${lordIcons(ls)}` : ''}${d.neta ? '<span class="badge neta">ネタ</span>' : ''}${pub && sortieOf(pub) !== null ? `<span class="b-so">出撃 <b>${numText(sortieOf(pub))}</b></span>` : ''}</div>
      ${d.pubNote ? `<p class="pub-note">${esc(d.pubNote)}</p>` : ''}${H.wantsLine(d)}${H.targetsLine(d)}</div>
    <section class="card-sec b-relics">${relicList(d)}</section>
    ${statusBlock(d, { pubId: pub?.presetId || '' })}`;
}
