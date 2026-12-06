// 知識タブ「ダメージ計算（試験版）」：魔術・祈祷のダメージ（敵の防御を引く前）を、夜渡り・Lv・触媒・遺物／付帯効果から出す
// 開いたときに knowledge.js から読み込む（import()）。画面は #calc-root の中だけを自分で書き換える
// ボタンは data-ca（日記の data-act とぶつけないため）。設定は localStorage 'yowatari-nikki-calc' に残す（残せなくても動く）
// 計算の決まり：祈祷＝指の聖印（コモン）の祈祷補正の表、魔術＝隠者の杖（コモン）の魔術補正の表 → 触媒の倍率（実測があれば実測の式）
//   → × MV ÷ 100 × ヒット数 → × 遺物・付帯効果（かけ算）。黒炎の仲間は燃焼の1回目（敵の最大HPの2.5%・推測）を足す
import { CALC as D } from '../data/calc.js';
import { OPT } from '../data/effects.js';

// 見た目（この画面を初めて開いたときだけ読み込む）
if (!document.querySelector('link[data-calc-css]')) document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="src/css/calc.css" data-calc-css>');

const KINDS = ['祈祷', '魔術'];
const DEF = { cid: 'revenant', lv: 15, swaps: [], kind: '祈祷', spell: '獣爪', charge: false,
  cat: { '祈祷': '指の聖印', '魔術': '隠者の杖' }, rar: 'コモン', hits: {}, dot: true, enemyHp: 360, effs: [], killMode: 'add' };
const LS = 'yowatari-nikki-calc';
let S = (() => { try { const s = { ...DEF, ...JSON.parse(localStorage.getItem(LS) || '{}') }; if (!KINDS.includes(s.kind)) s.kind = DEF.kind; return s; } catch { return { ...DEF }; } })();
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch { /* 残せない環境でも動く */ } };

const IDX = Object.fromEntries(D.stats.map((k, i) => [k, i]));
const EFF = Object.fromEntries(D.effects.map(e => [e.id, e]));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = n => (Math.round(n * 10) / 10).toLocaleString('ja-JP', { maximumFractionDigits: 1 });
const fx = x => `×${(Math.round(x * 1000) / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`;
const DOT_PCT = 2.5;  // 燃焼の1回目：敵の最大HPの何%か（エルデンリング本編の値。ナイトレインは未確認）
const VAR = e => e.name.includes('○○') ? (e.what === '祈祷攻撃力' ? OPT.INC : e.what === '魔術攻撃力' ? OPT.SORC : null) : null;
const short = name => name.split('、').map(p => p.replace(/(上昇|低下)$/, '').split('/').map(s => s[0]).join('') + (p.endsWith('上昇') ? '↑' : '↓')).join('');
const charName = id => D.chars.find(c => c[0] === id)?.[1] || '';

// ---- 夜渡りの能力値：遺物なし ＋ 入れ替わる遺物の差（2つなら足し算）＋ 能力値＋の効果 ----
function stats() {
  const b = (D.base[S.cid] || {})[S.lv] || [], v = b.slice(), unk = new Set();
  for (const fid of S.swaps) {
    const d = D.swap[S.cid]?.[fid]?.d?.[S.lv];
    if (!d) { unk.add('all'); continue; }
    d.forEach((x, i) => { if (x == null) { if (D.swap[S.cid][fid].name.includes(D.stats[i])) unk.add(D.stats[i]); } else if (v[i] != null) v[i] += x; });
  }
  for (const e of S.effs) { const m = EFF[e.id]; if (m?.what === '能力値' && v[IDX[m.stat]] != null) v[IDX[m.stat]] += m.v * Math.min(e.n, m.stack === 'できない' ? 1 : 99); }
  return { v, b, unk };
}
const tableAt = (t, key) => { const ks = Object.keys(t).map(Number), k = Math.max(Math.min(...ks), Math.min(Math.max(...ks), key)); return { k, v: t[k], out: k !== key }; };

// ---- 魔術・祈祷 ----
const cats = () => (S.kind === '祈祷' ? D.faith : D.intel).cats;
const catOf = () => { const all = cats(), name = all[S.cat[S.kind]] ? S.cat[S.kind] : Object.keys(all)[0], x = all[name]; if (!x.r[S.rar]) S.rar = x.native; return { name, x }; };
const spellList = () => D.spells.filter(s => s.kind === S.kind);
const spellOf = () => spellList().find(s => s.name === S.spell && s.charge === S.charge) || spellList().find(s => s.name === S.spell) || spellList()[0];
const hitKey = sp => `${sp.kind}/${sp.name}/${sp.charge}`;
const hitMax = sp => Math.max(sp.hitsMax || 1, (sp.hits || 1) + 3);
const hitsOf = sp => (sp.hits > 1 ? S.hits[hitKey(sp)] ?? sp.hits : 1);
function catScale(t, ref, steps, warn) {
  const c = catOf(), r = c.x.r[S.rar], nat = c.x.r[c.x.native], fit = c.x.fit;
  let v, how;
  if (fit && !(fit.a === 1 && fit.b === 0)) { v = fit.a * t + fit.b; how = `実測 ×${fit.a}${fit.b ? (fit.b > 0 ? '＋' : '－') + Math.abs(fit.b) : ''}`; }
  else { v = t * nat.v; how = `${nat.v}倍`; }
  if (S.rar !== c.x.native) { const up = r.v / nat.v; v *= up; how += `・強化 ×${up.toFixed(3)}${r.src === '推測' ? '（推測）' : ''}`; }
  if (Math.abs(v - t) > 1e-6 || c.name !== ref) steps.push([`${c.name}・${S.rar}`, how, f1(v)]);
  if (r.src === '推測') warn.push(`${c.name}の${S.rar}は wiki に値がないので推測`);
  return v;
}

// ---- 効果が乗るか（乗らないときは理由） ----
function whyNot(m, e, sp) {
  if (m.what === '能力値') return '';
  const who = (m.name.match(/^【([^】]+)】/) || [])[1];
  if (who && who !== charName(S.cid)) return `${who}だけの効果`;
  if (m.what === '祈祷のタメ') return S.kind === '祈祷' && sp.charge ? '' : '祈祷をためたときだけ';
  if (m.what === '魔術のタメ') return S.kind === '魔術' && sp.charge ? '' : '魔術をためたときだけ';
  if (m.what === '魔術・祈祷') return '';
  const clsNg = kind => m.name.includes('○○') && !(sp.cls || []).includes(e.variant) ? `「${e.variant}の${kind}」に入っていない` : '';
  if (m.what === '祈祷攻撃力') return S.kind !== '祈祷' ? '祈祷だけに効く' : clsNg('祈祷');
  if (m.what === '魔術攻撃力') return S.kind !== '魔術' ? '魔術だけに効く' : clsNg('魔術');
  const el = sp.el || '', need = { '物理攻撃力': ['物理'], '魔力攻撃力': ['魔力'], '炎攻撃力': ['炎'], '雷攻撃力': ['雷'], '聖攻撃力': ['聖'], '属性攻撃力': ['魔力', '炎', '雷', '聖'] }[m.what];
  if (need && el && !need.some(x => el.includes(x))) return `この技は${el}属性`;
  return '';
}
const factorOf = (m, e) => {
  let n = e.n;
  if (m.kill) return { x: S.killMode === 'add' ? 1 + m.v * n / 100 : Math.pow(1 + m.v / 100, n), n };
  if (m.stack === 'できない' && n > 1) n = 1;
  return { x: Math.pow(1 + m.v / 100, n), n };
};

function calc() {
  const st = stats(), steps = [], warn = [], sp = spellOf();
  let scale;
  if (S.kind === '祈祷') { const fa = st.v[IDX['信仰']], r = tableAt(D.faith.table, fa - D.faith.offset); if (r.out) warn.push(`信仰 ${fa} は wiki の表の外。いちばん近い値で計算`); steps.push([`信仰 ${fa}`, '指の聖印（コモン）の祈祷補正', f1(r.v)]); scale = catScale(r.v, '指の聖印', steps, warn); }
  else { const it = st.v[IDX['知力']], r = tableAt(D.intel.table, it - D.intel.offset); if (r.out) warn.push(`知力 ${it} は wiki の表の外。いちばん近い値で計算`); steps.push([`知力 ${it}`, '隠者の杖（コモン）の魔術補正', f1(r.v)]); scale = catScale(r.v, '隠者の杖', steps, warn); }
  const one = scale * sp.mv / 100, hits = hitsOf(sp);
  steps.push([`× ${sp.name}${sp.charge ? '（ため）' : ''} の MV ${sp.mv}`, hits > 1 || sp.hits > 1 ? `単発 × ${hits}ヒット` : '', f1(one * hits)]);
  let mul = 1, extra = 0;
  const rows = S.effs.map((e, i) => { const m = EFF[e.id]; if (!m || m.what === '能力値') return null; const why = whyNot(m, e, sp), { x, n } = factorOf(m, e); if (!why) mul *= x; return { e, m, n, x, why, i }; }).filter(Boolean);
  let base = one * hits, total = base * mul;
  if (sp.dot && S.dot) { extra = S.enemyHp * DOT_PCT / 100; warn.push('燃焼の量は推測（本編の「最大HPの2.5%」）。木人では約9だった'); }
  for (const r of rows) steps.push([`${r.m.name.replace('○○', r.e.variant || '○○')}${r.m.tier}${r.m.kill ? `（${r.n}体）` : r.n > 1 ? ` ×${r.n}` : ''}`, r.why || '', r.why ? '—' : fx(r.x), r.why ? 'off' : 'x']);
  if (extra) { steps.push(['＋ 燃焼の1回目', `敵の最大HP ${S.enemyHp.toLocaleString('ja-JP')} × ${DOT_PCT}%（推測）`, f1(extra), 'x']); total += extra; base += extra; }
  if (st.unk.size) warn.push(st.unk.has('all') ? 'この Lv の遺物の値は wiki にない（遺物なしで計算）' : `${[...st.unk].join('・')}の変わる量は wiki にない`);
  return { st, sp, steps, warn: [...new Set(warn)], total, base, rows };
}

// ---- 画面の部品 ----
const opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const field = (label, inner) => `<label class="fld"><span>${label}</span>${inner}</label>`;
const seg = (act, items, cur) => `<div class="seg" role="tablist">${items.map(([v, l]) => `<button type="button" role="tab" data-ca="${act}" data-v="${esc(v)}" aria-selected="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
function defVariant(m, sp) { const vs = VAR(m); return vs ? (sp.cls || []).find(x => vs.includes(x)) || vs[0] : ''; }
function suggestions(c) {
  // いまの技に効く、よく使う効果（まだ足していないもの）。通常の遺物を先に、その中でいちばん高い段階
  const has = new Set(S.effs.map(e => EFF[e.id]?.fid));
  const want = [S.kind === '祈祷' ? '○○の祈祷を強化' : '○○の魔術を強化', S.kind === '祈祷' ? '祈祷強化' : '魔術強化', '攻撃を受けると攻撃力上昇', '封牢の囚を倒す度、攻撃力上昇', '夜の侵入者を倒す度、攻撃力上昇'];
  const out = [];
  for (const nm of want) {
    const e = D.effects.filter(x => x.name === nm).sort((a, b) => (a.kind === '深層') - (b.kind === '深層') || (b.tier > a.tier) - (b.tier < a.tier))[0];
    if (!e || has.has(e.fid) || whyNot(e, { variant: defVariant(e, c.sp) }, c.sp)) continue;
    out.push(e);
  }
  return out.slice(0, 5);
}

// ---- 効果を探して足す（下から出る画面）。遺物／付帯効果の切り替え・名前で探す・「効くものだけ」 ----
const PK = { open: false, tab: 'relic', q: '', ok: true, exp: '' };
function families(c) {
  const fam = new Map();
  for (const e of D.effects) {
    if (e.sp === false || (PK.tab === 'buff') !== (e.src === '付帯')) continue;  // sp: false＝武器・アイテムだけの効果（ビルドの合計用）
    const k = `${e.name}|${e.kind === '付帯（デメリット）' ? 'd' : ''}`;  // 同じ名前は1行に（通常と深層も）。デメリットだけ別の行
    if (!fam.has(k)) fam.set(k, { key: k, name: e.name, kind: e.kind, what: e.what, cond: e.cond, list: [] });
    fam.get(k).list.push(e);
  }
  const q = PK.q.trim(), out = [];
  for (const f of fam.values()) {
    const shown = f.name.replace('○○', defVariant(f.list[0], c.sp) || '○○');
    if (q && !shown.includes(q) && !f.name.includes(q)) continue;
    const ng = whyNot(f.list[0], { variant: defVariant(f.list[0], c.sp) }, c.sp);
    if (PK.ok && ng) continue;
    out.push({ ...f, shown, ng });
  }
  return out;
}
function pickerList(c) {
  const fs = families(c), added = new Set(S.effs.map(e => e.id));
  if (!fs.length) return `<p class="calc-empty">見つかりません${PK.ok ? '（「効くものだけ」を外すと、ほかの効果も出ます）' : ''}</p>`;
  const deep = e => e.kind === '深層' || e.kind === '付帯（深き夜）', dn = PK.tab === 'buff' ? '深き夜' : '深層';
  const row = f => {
    const norm = f.list.filter(e => !deep(e)), dp = f.list.filter(deep);
    const vv = l => l.map(e => (e.what === '能力値' ? '+' + e.v : `${e.v}%`)).join('/');
    const vals = [norm.length ? (dp.length ? '通常 ' : '') + vv(norm) : '', dp.length ? `${dn} ` + vv(dp) : ''].filter(Boolean).join('・');
    const tag = f.kind === '付帯（デメリット）' ? '<em class="tag ng">デメリット</em>' : !norm.length ? `<em class="tag">${dn}</em>` : '';
    const btn = (e, lab) => `<button type="button" data-ca="pk-add" data-v="${esc(e.id)}" class="${added.has(e.id) ? 'on' : ''} ${deep(e) ? 'dp' : ''}" aria-label="${esc(f.shown + (deep(e) ? `（${dn}）` : '') + e.tier)}を足す">${lab}</button>`;
    const open = PK.exp === f.key, n = f.list.filter(e => added.has(e.id)).length;
    const name = `<b>${esc(f.shown)}</b>${tag}${n ? `<em class="tag on">${n}つ付けた</em>` : ''}<small>${esc(vals)}${f.cond && f.cond !== '常時' ? '・' + esc(f.cond) : ''}${f.ng ? '・' + esc(f.ng) : ''}</small>`;
    if (f.list.length === 1) return `<div class="pk-row ${f.ng ? 'ng' : ''}"><div class="pk-name">${name}</div><div class="pk-tiers">${btn(f.list[0], added.has(f.list[0].id) ? '付けた' : '足す')}</div></div>`;
    const tiers = l => l.map(e => btn(e, esc(e.tier || '—'))).join('');
    return `<div class="pk-row col ${f.ng ? 'ng' : ''} ${open ? 'open' : ''}"><button type="button" class="pk-name pk-tap" data-ca="pk-exp" data-v="${esc(f.key)}" aria-expanded="${open}">${name}<i class="chev"></i></button>
      ${open ? `<div class="pk-lv">${norm.length ? `<div><span>${dp.length ? '通常' : '段階'}</span>${tiers(norm)}</div>` : ''}${dp.length ? `<div><span>${dn}</span>${tiers(dp)}</div>` : ''}</div>` : ''}</div>`;
  };
  // 並べ方：いつでも効く → 条件つき → 能力値
  const cond = f => f.list[0].kill || (f.cond && f.cond !== '常時') || (!f.cond && /時|度|中、|発生|状態|ると|毎|連続/.test(f.name.replace('強靭度', '')));
  const grp = [['いつでも効く', f => f.what !== '能力値' && !cond(f)], ['条件つき', f => f.what !== '能力値' && cond(f)], ['能力値', f => f.what === '能力値']];
  return grp.map(([h, test]) => { const xs = fs.filter(test); return xs.length ? `<h3 class="pk-h">${h}<span>${xs.length}</span></h3>${xs.map(row).join('')}` : ''; }).join('');
}
const pickerHtml = c => `<button type="button" class="pk-back" data-ca="pk-close" aria-label="閉じる"></button>
  <div class="pk" role="dialog" aria-label="効果を探して足す">
    <div class="pk-head"><b>効果を探して足す</b><span class="pk-count">${S.effs.length ? `${S.effs.length}個 付けている` : ''}</span><button type="button" class="pk-done" data-ca="pk-close">閉じる</button></div>
    ${seg('pk-tab', [['relic', '遺物'], ['buff', '付帯効果']], PK.tab)}
    <div class="pk-tools"><input type="search" data-ca="pk-q" placeholder="名前で探す（例：聖・タメ）" value="${esc(PK.q)}" enterkeyhint="search"><button type="button" class="tg" data-ca="pk-ok" aria-pressed="${PK.ok}">効くものだけ</button></div>
    <div class="pk-list" id="pk-list">${pickerList(c)}</div>
  </div>`;

// 中身の HTML（knowledge.js が #calc-root の中に入れる。自分で書き換えるときも同じもの）
export function calcInner() {
  const c = calc(), st = c.st, sp = c.sp, sw = Object.entries(D.swap[S.cid] || {});
  const CH = D.chars.map(([id, name]) => `<button type="button" class="char" data-ca="cid" data-v="${id}" aria-pressed="${S.cid === id}" aria-label="${esc(name)}"><img src="icons/chars/${id}.png" alt=""><span>${esc(name)}</span></button>`).join('');
  const statBox = ['HP', 'FP', '知力', '信仰'].map(k => { const i = IDX[k], v = st.v[i], b = st.b[i]; return `<div class="${v !== b ? 'chg' : ''}"><span>${k}</span><b>${v ?? '?'}</b></div>`; }).join('');
  const syss = [...new Set(spellList().map(s => s.sys))], names = [...new Set(spellList().filter(s => s.sys === sp.sys).map(s => s.name))];
  const hasCharge = spellList().some(s => s.name === sp.name && s.charge), cat = catOf(), all = cats();
  const effRows = c.rows.map(r => {
    const vs = VAR(r.m);
    return `<div class="eff ${r.why ? 'ng' : ''}">
      <div class="eff-main"><b>${esc(r.m.name.replace('○○', r.e.variant || '○○') + r.m.tier)}${r.m.src === '付帯' ? '<em class="tag">付帯</em>' : r.m.kind === '深層' ? '<em class="tag">深層</em>' : ''}</b><span class="eff-v">${r.why ? esc(r.why) : fx(r.x)}</span></div>
      <div class="eff-ctl">${vs ? `<select data-ca="var" data-i="${r.i}" aria-label="対象">${opt(vs.map(v => [v, v]), r.e.variant)}</select>` : `<span class="dim">${r.m.v}%${r.m.kill ? '／1体' : ''}${r.m.cond && r.m.cond !== '常時' ? '・' + esc(r.m.cond) : ''}</span>`}
        <div class="cnt"><button type="button" data-ca="dec" data-i="${r.i}" aria-label="減らす">－</button><b>${r.m.kill ? r.e.n + '体' : '×' + r.e.n}</b><button type="button" data-ca="inc" data-i="${r.i}" aria-label="増やす">＋</button></div>
        <button type="button" class="x" data-ca="del" data-i="${r.i}" aria-label="外す">✕</button></div></div>`;
  }).join('') + S.effs.map((e, i) => EFF[e.id]?.what === '能力値' ? `<div class="eff"><div class="eff-main"><b>${esc(EFF[e.id].name + EFF[e.id].tier)}</b><span class="eff-v">${EFF[e.id].stat}＋${EFF[e.id].v * e.n}</span></div><div class="eff-ctl"><span class="dim">能力値</span><div class="cnt"><button type="button" data-ca="dec" data-i="${i}" aria-label="減らす">－</button><b>×${e.n}</b><button type="button" data-ca="inc" data-i="${i}" aria-label="増やす">＋</button></div><button type="button" class="x" data-ca="del" data-i="${i}" aria-label="外す">✕</button></div></div>` : '').join('');
  const sug = suggestions(c);
  const gain = c.base ? (c.total / c.base - 1) * 100 : 0;
  return `
  <div class="calc-top"><b>魔術・祈祷の1回のダメージ</b><button type="button" class="info-btn" data-ca="info" aria-label="ダメージ計算の説明" aria-expanded="${INFO.open}">!</button></div>
  ${INFO.open ? `<div class="calc-info"><p>敵の防御・カット率を引く前の目安です。武器の計算は準備中です。</p><p>MV と触媒の倍率は、管理人が木人で測った値に合わせています。「推測」と書いた所は wiki に値がないので見積もりです。</p><p>数字が実際と違ったら、知識タブの一覧の下から教えてください。</p></div>` : ''}
  <section class="card-sec"><h2 class="calc-h"><i>1</i>夜渡り</h2>
    <div class="chars">${CH}</div>
    <div class="lv-row"><select data-ca="lv" aria-label="レベル">${opt(Array.from({ length: 15 }, (_, i) => [i + 1, 'Lv' + (i + 1)]), S.lv)}</select>${sw.map(([fid, s]) => `<button type="button" class="tg swap" data-ca="swap" data-v="${esc(fid)}" aria-pressed="${S.swaps.includes(fid)}" title="${esc(s.name)}">${esc(short(s.name))}</button>`).join('')}</div>
    <div class="stats">${statBox}</div>
  </section>
  <section class="card-sec"><h2 class="calc-h"><i>2</i>技</h2>
    ${seg('kind', KINDS.map(k => [k, k]), S.kind)}
    <div class="grid2">${field('系統', `<select data-ca="sys">${opt(syss.map(n => [n, `${n}の${S.kind}`]), sp.sys)}</select>`)}${field(S.kind, `<select data-ca="spell">${opt(names.map(n => [n, n]), sp.name)}</select>`)}</div>
    <div class="grid2">${field(S.kind === '祈祷' ? '聖印' : '杖', `<select data-ca="cat">${opt(Object.keys(all).map(n => [n, n]), cat.name)}</select>`)}${field('レアリティ', `<select data-ca="rar">${opt(Object.entries(cat.x.r).map(([r, y]) => [r, r + (y.src === '推測' ? '（推測）' : '')]), S.rar)}</select>`)}</div>
    ${hasCharge || sp.hits > 1 || sp.dot ? `<div class="toggles">
      ${hasCharge ? `<button type="button" class="tg" data-ca="charge" aria-pressed="${S.charge}">ため</button>` : ''}
      ${sp.hits > 1 ? `<div class="cnt"><span class="lab">ヒット</span><button type="button" data-ca="hit" data-v="-1" aria-label="減らす">－</button><b>${hitsOf(sp)}</b><button type="button" data-ca="hit" data-v="1" aria-label="増やす">＋</button></div>` : ''}
      ${sp.dot ? `<button type="button" class="tg" data-ca="dot" aria-pressed="${S.dot}">燃焼</button>${S.dot ? `<label class="mini-in"><span>敵のHP</span><input type="number" inputmode="numeric" min="1" step="10" data-ca="hp" value="${S.enemyHp}"></label>` : ''}` : ''}
    </div>` : ''}
    <p class="meta">${sp.el ? esc(sp.el) + '属性・' : ''}${sp.cls?.length ? '分類 ' + esc(sp.cls.join('・')) + '・' : ''}FP ${sp.fp ?? '?'}・MV ${sp.mv}${sp.checked ? '（実測で確認）' : ''}</p>
  </section>
  <section class="card-sec"><h2 class="calc-h"><i>3</i>遺物・付帯効果${S.effs.length ? '<button type="button" class="calc-link" data-ca="clear">全部外す</button>' : ''}</h2>
    ${effRows || '<p class="calc-empty">まだありません</p>'}
    ${sug.length ? `<div class="sug"><span>よく使う</span>${sug.map(e => `<button type="button" class="chip-add" data-ca="quick" data-v="${esc(e.id)}">＋${esc(e.name.replace('○○', defVariant(e, sp) || '○○') + e.tier)}</button>`).join('')}</div>` : ''}
    <button type="button" class="add-open" data-ca="pk-open">＋ 効果を探して足す</button>
    ${S.effs.some(e => EFF[e.id]?.kill) ? `<div class="fld inline"><span>倒した数の数え方</span>${seg('kill', [['add', '足し算'], ['mul', 'かけ算']], S.killMode)}<em>どちらか未確認</em></div>` : ''}
  </section>
  <section class="card-sec" id="calc-detail"><h2 class="calc-h"><i>4</i>計算の内訳</h2>
    <table class="steps">${c.steps.map(([a, b, v, k]) => `<tr class="${k || ''}"><td><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ''}</td><td>${esc(v)}</td></tr>`).join('')}<tr class="sum"><td><b>合計</b><small>敵の防御・カット率を引く前の目安</small></td><td>${f1(c.total)}</td></tr></table>
    ${c.warn.length ? `<ul class="warn">${c.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    <button type="button" class="calc-link reset" data-ca="reset">最初の状態に戻す</button>
  </section>
  <div class="calc-bar" role="status" aria-live="polite">
    <div><small>合計火力</small><b>${f1(c.total)}</b></div>
    <div class="bar-sub">${c.base ? `<span class="${gain > 0 ? 'up' : ''}">遺物 ${gain >= 0 ? '+' : ''}${f1(gain)}%</span><small>遺物なし ${f1(c.base)}</small>` : ''}</div>
    <button type="button" class="bar-go" data-ca="go">内訳</button>
  </div>
  ${PK.open ? pickerHtml(c) : ''}`;
}
function paint(keepList) {
  const root = document.getElementById('calc-root');
  if (!root) return;
  const top = keepList ? document.getElementById('pk-list')?.scrollTop || 0 : 0;
  root.innerHTML = calcInner();
  if (keepList) { const l = document.getElementById('pk-list'); if (l) l.scrollTop = top; }
  save();
}
export const calcPaint = () => paint(false);
// 知識タブのほかの項目へ移ったとき（下から出る画面を閉じる）
export function calcLeave() { PK.open = false; INFO.open = false; }
const INFO = { open: false };

function on(a, el) {
  const i = +el.dataset.i, v = el.dataset.v ?? el.value;
  if (a === 'cid') { S.cid = v; S.swaps = []; }
  if (a === 'lv') S.lv = +v;
  if (a === 'swap') S.swaps = S.swaps.includes(v) ? S.swaps.filter(x => x !== v) : [...S.swaps, v];
  if (a === 'kind') { S.kind = v; S.spell = spellList()[0]?.name; S.charge = false; S.rar = cats()[S.cat[v]]?.native || 'コモン'; }
  if (a === 'sys') { S.spell = spellList().find(s => s.sys === v)?.name; S.charge = false; }
  if (a === 'spell') { S.spell = v; S.charge = false; }
  if (a === 'charge') S.charge = !S.charge;
  if (a === 'hit') { const sp = spellOf(); S.hits[hitKey(sp)] = Math.max(1, Math.min(hitMax(sp), hitsOf(sp) + (+v))); }
  if (a === 'cat') { S.cat[S.kind] = v; S.rar = cats()[v].native; }
  if (a === 'rar') S.rar = v;
  if (a === 'dot') S.dot = !S.dot;
  if (a === 'hp') { const n = Math.round(+v); if (n > 0) S.enemyHp = Math.min(9999999, n); }
  if (a === 'info') INFO.open = !INFO.open;
  if (a === 'go') { document.getElementById('calc-detail')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }  // 「動きを減らす」の人はすっと飛ぶ
  if (a === 'pk-open') PK.open = true;
  if (a === 'pk-close') PK.open = false;
  if (a === 'pk-tab') { PK.tab = v; PK.exp = ''; }
  if (a === 'pk-ok') PK.ok = !PK.ok;
  if (a === 'pk-exp') { PK.exp = PK.exp === v ? '' : v; return paint(true); }
  if (a === 'pk-add') {
    const k = S.effs.findIndex(e => e.id === v);
    if (k >= 0) S.effs.splice(k, 1); else S.effs.push({ id: v, n: 1, variant: defVariant(EFF[v], spellOf()) });
    return paint(true);
  }
  if (a === 'quick' && EFF[v]) S.effs.push({ id: v, n: 1, variant: defVariant(EFF[v], spellOf()) });
  if (a === 'inc') S.effs[i].n = Math.min(99, S.effs[i].n + 1);
  if (a === 'dec') S.effs[i].n = Math.max(1, S.effs[i].n - 1);
  if (a === 'del') S.effs.splice(i, 1);
  if (a === 'clear') S.effs = [];
  if (a === 'var') S.effs[i].variant = v;
  if (a === 'kill') S.killMode = v;
  if (a === 'reset') S = { ...DEF, cat: { ...DEF.cat }, hits: {}, effs: [], swaps: [] };
  paint(false);
}
const inRoot = t => t && t.closest('#calc-root');
document.addEventListener('click', e => { const t = e.target.closest('button[data-ca]'); if (inRoot(t)) on(t.dataset.ca, t); });
document.addEventListener('change', e => { const t = e.target.closest('select[data-ca], input[data-ca]'); if (inRoot(t) && t.dataset.ca !== 'pk-q') on(t.dataset.ca, t); });
// 探す欄：打つたびに一覧だけ書き換える（入力中の文字と、キーボードを消さないため）
document.addEventListener('input', e => { const t = e.target.closest('[data-ca=pk-q]'); if (!inRoot(t)) return; PK.q = t.value; const l = document.getElementById('pk-list'); if (l) { l.innerHTML = pickerList(calc()); l.scrollTop = 0; } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && PK.open && document.getElementById('calc-root')) { PK.open = false; paint(false); } });
