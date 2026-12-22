// 知識タブ「ダメージ計算（試験版）」：武器・魔術・祈祷のダメージ（敵の防御を引く前）を、夜渡り・Lv・武器か触媒・遺物／付帯効果から出す
// 開いたときに knowledge.js から読み込む（import()）。画面は #calc-root の中だけを自分で書き換える
// ボタンは data-ca（日記の data-act とぶつけないため）。設定は localStorage 'yowatari-nikki-calc' に残す（残せなくても動く）
// 計算の決まり：祈祷＝指の聖印（コモン）の祈祷補正の表、魔術＝隠者の杖（コモン）の魔術補正の表 → 触媒の倍率（実測があれば実測の式）
//   → × MV ÷ 100 × ヒット数 → × 遺物・付帯効果（かけ算）。黒炎の仲間は燃焼の1回目（敵の最大HPの2.5%・推測）を足す
import { CALC as D } from '../data/calc.js';
import { OPT } from '../data/effects.js';
import { WPN } from '../data/calc_weapons.js';
import { SYS as SO_SYS } from '../data/dex_sorceries.js';
import { SYS as IN_SYS } from '../data/dex_incantations.js';

// 見た目（この画面を初めて開いたときだけ読み込む）
if (!document.querySelector('link[data-calc-css]')) document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="src/css/calc.css" data-calc-css>');

const KINDS = ['武器', '戦技', '祈祷', '魔術'];
const STAT = 'ステ';  // 相対表の条件だけにある「ステ」（12/16）：夜渡りごとのステータスの表。S.kind は変えず S.relStat で覚える
const statMode = () => S.view === 'table' && !!S.relStat;  // 武器は 12/12 から（基礎攻撃力・補正の強さ・伸びの曲線・MV から計算）
const DEF = { cid: 'revenant', lv: 15, swaps: [], kind: '祈祷', spell: '獣爪', charge: false,
  cat: { '祈祷': '指の聖印', '魔術': '隠者の杖' }, rar: 'コモン', hits: {}, dot: true, enemyHp: 360, effs: [], killMode: 'add', wtype: '刀', wname: '打刀', wrar: 0, two: false, atk: null, art: null, view: 'one', relSw: {}, relFx: {} };
const LS = 'yowatari-nikki-calc';
let S = (() => { try { const s = { ...DEF, ...JSON.parse(localStorage.getItem(LS) || '{}') }; if (!KINDS.includes(s.kind)) s.kind = DEF.kind; return s; } catch { return { ...DEF }; } })();
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch { /* 残せない環境でも動く */ } };
// 12/12 より前に「片ハル」「ハルハル」を押した人は、ふつうの近接（n18・5%）と戦技（n19）が同じ数で残っている。
// それをハルモニアの遺物（hm1・6%／hm2）に置き換える（そのままだと 5% で計算され、ボタンも押されていない表示になる）
{ const a = S.effs?.find(e => e.id === 'n18'), b = S.effs?.find(e => e.id === 'n19');
  if (a && b && a.n === b.n && (a.n === 1 || a.n === 2) && !S.effs.some(e => e.id === 'hm1' || e.id === 'hm2')) {
    S.effs = S.effs.map(e => e === a ? { ...e, id: 'hm1' } : e === b ? { ...e, id: 'hm2' } : e); save();
  } }

const IDX = Object.fromEntries(D.stats.map((k, i) => [k, i]));
// ハルモニアの遺物（安寧者の遺志・安寧の遺志）の効果：近接は 6%（ふつうの「近接攻撃力上昇」の 5% とは別。神攻略wiki の解説「6%上昇」、
// 2つで約12%・戦技約32% とも合う。12/12 管理人の訓練所の実測〔クレイモア・獅子斬り 814／片手R1 256〕で、近接は2つで足し算＝×1.12 とわかった。factorOf を参照）
if (!D.effects.some(e => e.id === 'hm1')) D.effects.push(
  { id: 'hm1', fid: 'hm1', name: '近接攻撃力上昇（ハルモニアの遺物）', tier: '', kind: '通常', what: '近接攻撃力', v: 6, stack: 'できる', cond: '常時', kill: false },
  { id: 'hm2', fid: 'hm2', name: '戦技攻撃力上昇（ハルモニアの遺物）', tier: '', kind: '通常', what: '戦技攻撃力', v: 15, stack: 'できる', cond: '常時', kill: false });
// アーツ・スキル・道具・敵への弱体（12/17 おたより）。数字は神攻略wiki（夜渡りの各ページ・「道具」の表）。道具の段は学者のアイテムLv（ほかの夜渡りは Lv1）
// 1つの効果は1回だけ（stack: できない）。【夜渡り】で始まるものは、その夜渡りだけ。味方からもらえるもの（トーテム・ステラなど）は誰でも選べる
// grp：ピッカーの見出し。what '武器攻撃'＝魔術・祈祷には効かない（トーテム・ステラ）
{ const A = (id, grp, name, what, tiers, cond = '常時') => tiers.map(([tier, v], i) => ({ id: `ax-${id}${tiers.length > 1 ? '-' + i : ''}`, fid: `ax-${id}`, name, tier, kind: '通常', src: 'アーツ等', grp, what, v, stack: 'できない', cond, kill: false }));
  if (!D.effects.some(e => e.src === 'アーツ等')) D.effects.push(
    ...A('totem', 'アーツ・スキル', 'トーテム・ステラ（無頼漢のアーツ）', '武器攻撃', [['', 15]], '墓石を出したとき近くにいた味方も・30秒・魔術と祈祷には効かない'),
    ...A('tousou', 'アーツ・スキル', '【無頼漢】闘争心（アビリティ）', '攻撃力（全体）', [['', 50]], 'HP25%以下で10秒'),
    ...A('futou', 'アーツ・スキル', '【執行者】不撓（アビリティ）', '攻撃力（全体）', [['', 20]], '状態異常から回復して20秒'),
    ...A('trance', 'アーツ・スキル', '【葬儀屋】トランス（スキル）', '攻撃力（全体）', [['スキル中', 10], ['命中を重ねたあと', 21]], '8秒（強化で15秒）・魔術・祈祷にも効く'),
    ...A('meat', '道具（学者はLvで強くなる）', '勇者の肉塊', '物理攻撃力', [['Lv1', 20], ['Lv2', 30], ['Lv3', 30]], '30秒・味方にも'),
    ...A('meat3', '道具（学者はLvで強くなる）', '勇者の肉塊（学者Lv3の属性の分）', '属性攻撃力', [['', 20]], '学者のLv3だけ'),
    ...A('kyonetsu', '道具（学者はLvで強くなる）', '狂熱の香薬', '物理攻撃力', [['Lv1', 35], ['Lv2', 45], ['Lv3', 45]], '60秒・受けるダメージも1.25倍'),
    ...A('kouyou', '道具（学者はLvで強くなる）', '高揚の香り', '物理攻撃力', [['Lv1', 10], ['Lv2', 20], ['Lv3', 20]], '40秒・香粉に触れた味方にも'),
    ...[['mag', '魔力'], ['fire', '炎'], ['thun', '雷'], ['holy', '聖']].flatMap(([id, el]) => A('drop-' + id, '道具（学者はLvで強くなる）', `${el}纏いの割れ雫`, `${el}攻撃力`, [['Lv1', 20], ['Lv2', 30], ['Lv3', 30]], '120秒')),
    ...A('renkyoku', '道具（学者はLvで強くなる）', '連棘の割れ雫（いちばん高いとき）', '攻撃力（全体）', [['', 49]], '攻撃が続くほど上がる・最大の値'),
    ...A('ryusho', '道具（学者はLvで強くなる）', '竜傷脂', '物理攻撃力', [['Lv1', 10], ['Lv2', 10], ['Lv3', 15]], '竜への特効はこの計算に入れていない'),
    ...A('mark', '敵への弱体', '弱点（鉄の目のマーキング）', '攻撃力（全体）', [['', 10]], '敵が受けるダメージ・約17秒'),
    ...A('rakuin', '敵への弱体', '血の烙印（隠者のアーツ）', '攻撃力（全体）', [['', 15]], '敵が受けるダメージ（約）・約14秒'),
    ...A('tankyu', '敵への弱体', '探究の進み100%（学者のスキル）', '攻撃力（全体）', [['', 60]], '敵が受けるダメージ・10秒の間に一度だけ')); }
// 付帯効果には「+1」「+3」のような段階の名前がない（遺物だけ）。値は武器のレア度で決まる（12/17 てち：白・青・紫と金）
// 3段階のものはレア度、レア度の分からない2段階のもの（深き夜）は値（6%など）を、段階の欄に出す。id（b82+1 など）は変えない
{ const fam = {}; D.effects.filter(e => e.src === '付帯' && e.tier).forEach(e => (fam[e.kind + '|' + e.name] ||= []).push(e));
  Object.values(fam).forEach(l => { l.sort((a, b) => Math.abs(a.v) - Math.abs(b.v)); l.forEach((e, i) => { e.tier = l.length === 3 ? ['白', '青', '紫・金'][i] : `${Math.abs(e.v)}%`; e.rar = true; }); }); }
// 夜渡り専用の遺物など、wiki が「1.16倍」のように倍率で書いている効果は、v に 1.16 のまま入っていて +1.16% で計算されていた。+16% に直す
// （12/18 管理人。神攻略wiki「遺物効果」で、7つとも「○倍」の表記と確認。ほかの効果は % の表記なので 1〜2 の値はない）
D.effects.forEach(e => { if (e.v > 1 && e.v < 2 && /攻撃力/.test(e.what)) e.v = Math.round((e.v - 1) * 1000) / 10; });
const tierTxt = m => m.rar ? `（${m.tier}）` : m.tier;  // 計算の内訳で名前のうしろに付ける形
const EFF = Object.fromEntries(D.effects.map(e => [e.id, e]));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = n => (Math.round(n * 10) / 10).toLocaleString('ja-JP', { maximumFractionDigits: 1 });
const fx = x => `×${(Math.round(x * 1000) / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`;
const DOT_PCT = 2.5;  // 燃焼の1回目：敵の最大HPの何%か（エルデンリング本編の値。ナイトレインは未確認）
const VAR = e => e.name.includes('○○') ? (e.what === '祈祷攻撃力' ? OPT.INC : e.what === '魔術攻撃力' ? OPT.SORC : e.what === '攻撃力（全体）' ? [...OPT.W, '大弓', 'クロスボウ', 'バリスタ'] : null) : null;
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
// 系統（12/19 おたより）：ゲームの分類（図鑑と同じ。神攻略wiki の「分類」の列）があればそれ（石掘りの魔術・輝剣の魔術など）、
// 分類がない魔術・祈祷は、計算表の系統（輝石・源流など）に「の魔術」「の祈祷」を付けたもの。名前のかっこ（ため・追加入力込みなど）は外して引く
{ const G = { '魔術': SO_SYS, '祈祷': IN_SYS };
  D.spells.forEach(s => { s.sys0 ??= s.sys; s.sys = G[s.kind]?.[s.name.replace(/[（(].*$/, '')] || `${s.sys0}の${s.kind}`; }); }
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
  if (isW()) return whyNotW(m, e);
  if (m.what === '能力値') return '';
  const who = (m.name.match(/^【([^】]+)】/) || [])[1];
  if (who && who !== charName(S.cid)) return `${who}だけの効果`;
  if (m.what === '祈祷のタメ') return S.kind === '祈祷' && sp.charge ? '' : '祈祷をためたときだけ';
  if (m.what === '魔術のタメ') return S.kind === '魔術' && sp.charge ? '' : '魔術をためたときだけ';
  if (m.what === '魔術・祈祷') return '';
  if (m.what === '武器攻撃') return '魔術・祈祷には効かない';
  const clsNg = kind => m.name.includes('○○') && !(sp.cls || []).includes(e.variant) ? `「${e.variant}の${kind}」に入っていない` : '';
  if (m.what === '祈祷攻撃力') return S.kind !== '祈祷' ? '祈祷だけに効く' : clsNg('祈祷');
  if (m.what === '魔術攻撃力') return S.kind !== '魔術' ? '魔術だけに効く' : clsNg('魔術');
  const el = sp.el || '', need = { '物理攻撃力': ['物理'], '魔力攻撃力': ['魔力'], '炎攻撃力': ['炎'], '雷攻撃力': ['雷'], '聖攻撃力': ['聖'], '属性攻撃力': ['魔力', '炎', '雷', '聖'] }[m.what];
  if (need && el && !need.some(x => el.includes(x))) return `この技は${el}属性`;
  return '';
}
const factorOf = (m, e) => {
  let n = e.n;
  if (m.kill) return { x: Math.pow(1 + m.v / 100, n), n };  // 効果は基本かけ算（12/12 管理人）。倒した数の分も、1体ごとにかけ算
  if (m.stack === 'できない' && n > 1) n = 1;
  // ハルモニアの遺物の近接だけは足し算（ハルハル＝6%＋6%＝×1.12）。12/12 管理人の訓練所の実測（片手R1 256・獅子斬り 814）とぴったり合う。戦技の分はかけ算のまま
  if (m.id === 'hm1') return { x: 1 + m.v * n / 100, n };
  return { x: Math.pow(1 + m.v / 100, n), n };
};

// ---- 武器（12/12）：表示攻撃力 ＝ 0.6 ×（基礎×レア度の倍率）×（1 ＋ Σ 補正の強さ/100 × 曲線(能力値)/100）。無頼漢の大斧・大槌は ×1.18 ----
// 出典：神攻略wiki（武器・MV・戦技）／Cryptid Tracker の攻撃力計算機（補正の強さ・曲線・レア度の倍率）。0.6 と 1.18 は Unlined-Betters の表と wiki の Lv15 の倍率に合わせた値
const RORD = ['C', 'UC', 'R', 'L'], RARN = { C: 'コモン', UC: 'アンコモン', R: 'レア', L: 'レジェンド' }, ELN = ['物理', '魔力', '炎', '雷', '聖'];
const BOWS = ['弓', '大弓', 'クロスボウ', 'バリスタ'];
// 執行者だけ：武器種のいちばん上に「妖刀」（攻撃は妖刀解放切りの解放・非解放。攻撃力は執行者の刀と同じとして数える。12/12 てちの希望）
const YOTO = '妖刀', yotoW = () => { const b = WPN.weapons.find(x => x[0] === WPN.exec?.base); return b ? [YOTO, YOTO, 'C', b[3], ''] : null; };
// 相対表では妖刀は出さない（執行者だけなので）
const wTypes = () => [...(S.cid === 'executor' && S.view !== 'table' && yotoW() ? [YOTO] : []), ...new Set(WPN.weapons.map(w => w[1]))];
const wList = () => S.wtype === YOTO ? (S.cid === 'executor' && yotoW() ? [yotoW()] : []) : WPN.weapons.filter(w => w[1] === S.wtype);
const wOf = () => wList().find(w => w[0] === S.wname) || wList()[0] || WPN.weapons[0];
const rarList = w => ((w[5] === 'ch' && WPN.rein.ch) || WPN.rein[w[2]] || [1]).map((x, i) => [i, RARN[RORD[RORD.indexOf(w[2]) + i]] || '', x]);
const gv = (g, v) => { const a = WPN.graphs[g] || WPN.graphs[0]; return a[Math.max(0, Math.min(a.length - 1, v - 1))]; };
const letterOf = v => !v ? '-' : v >= 71 ? 'S' : v >= 59 ? 'A' : v >= 45 ? 'B' : v >= 30 ? 'C' : v >= 14 ? 'D' : 'E';
function arOf(st, w) {
  const v = st.v, s = ['筋力', '技量', '知力', '信仰', '神秘'].map(k => v[IDX[k]] || 1);
  if (S.two) s[0] = Math.floor(s[0] * 1.5);  // 両手持ちは筋力 1.5 倍（本編と同じ）
  const rl = rarList(w), r = (rl[Math.min(S.wrar, rl.length - 1)] || rl[0])[2];
  const rb = S.cid === 'raider' && WPN.raider.types.includes(w[1]) ? WPN.raider.x : 1;
  const els = w[3].map(([ei, b, g, cs]) => { const base = b * r, sc = cs.reduce((a, c, k) => a + base * c / 100 * gv(g, s[k]) / 100, 0); return { ei, base, sc, v: WPN.k * (base + sc) * rb }; });
  return { els, total: Math.floor(els.reduce((a, e) => a + e.v, 0)), rb };
}
// 攻撃の記号（神攻略wiki「全武器一覧表」の書き方）→ 名前
const CODE = { R1: '弱攻撃', R2: '強攻撃', 'タメ': 'ため強攻撃', JR1: 'ジャンプ弱攻撃', JR2: 'ジャンプ強攻撃', DR1: 'ダッシュ攻撃', DR2: 'ダッシュ強攻撃', '避R1': 'ローリング攻撃', 'N避R1': 'バックステップ攻撃',
  L1: '二刀流攻撃', JL1: 'ジャンプ二刀流攻撃', '避L1': 'ローリング二刀流攻撃', 'N避L1': 'バックステップ二刀流攻撃', DL1: 'ダッシュ二刀流攻撃', 'タメ1回転': 'ため強攻撃（1回転）', 'タメ2回転': 'ため強攻撃（2回転）' };
const mvGroup = w => WPN.mv.byName[w[0]] ?? WPN.mv.byType[w[1]];
function atkList(w) {
  if (w[1] === YOTO) return exArts();
  // 武器ごとの表に一部の攻撃しかないもの（クレイモアは強攻撃・ため・ローリングだけ）は、表にない攻撃を同じ武器種の代表の表で補う（12/12 てちの指摘：弱攻撃が選べなかった）
  const g = mvGroup(w), gt = WPN.mv.byType[w[1]], own = WPN.mv.groups[g] || [], has = new Set(own.map(r => r[0] + ':' + r[2]));  // 片手・両手は別に見る
  const fill = gt != null && gt !== g ? (WPN.mv.groups[gt] || []).filter(r => !has.has(r[0] + ':' + r[2])).map(r => [...r.slice(0, 4), 1]) : [];
  const rows = [...own, ...fill, ...(WPN.mv.groups[WPN.mv.dual[w[1]]] || [])].map((r, i) => ({ key: 'm:' + i, code: r[0], kind: CODE[r[0]] || r[0], step: r[1], two: r[2], mv: r[3], fb: !!r[4] }));
  const hand = S.two ? 1 : 0, ms = rows.some(r => r.two === hand) ? rows.filter(r => r.two === hand || r.code.includes('L1')) : rows;
  const top = {}; ms.forEach(r => { const k = r.code; top[k] = Math.max(top[k] || 0, r.step); });
  ms.forEach(r => { r.last = r.step > 1 && r.step === top[r.code]; r.multi = top[r.code] > 1; });
  if (!ms.length && ['クロスボウ', 'バリスタ'].includes(w[1])) ms.push({ key: 'm:shot', code: 'shot', kind: '射撃', step: 1, two: 0, mv: 100 });  // 能力値の補正がないので、表示攻撃力がそのままダメージ（12/12 てちの判断）
  const ord = [...new Set(ms.map(r => r.code))]; ms.sort((a, b) => ord.indexOf(a.code) - ord.indexOf(b.code) || (a.step || 99) - (b.step || 99));  // 攻撃ごとに1段目から順に（合計は最後）
  // 戦技：⑥ の名前は「居合／(通常攻撃派生)」のように派生ごとに分かれているので、頭が同じものを全部
  // その武器の戦技と、その武器種で使える戦技（⑥ の「使える：」）。12/12 てちの希望：刀を選んだら居合なども選べる
  const keys = Object.keys(WPN.arts).filter(k => (w[4] && (k === w[4] || k.startsWith(w[4] + '／'))) || WPN.arts[k][0].includes(w[1]) || WPN.arts[k][0].includes(w[0]));  // 「使える」に武器の名前が書いてある固有の戦技も
  const one = k => { const R = WPN.arts[k][1], noted = R.some(a => a[2]); return R.map((a, i) => ({ key: `a:${k}:${i}`, kind: '戦技', b: artBase(k), name: k.replace('／', ' ') + (a[2] ? `（${a[2]}）` : ''), note: a[2] || '', step: i + 1, mv: a[1], many: R.length > 1 && !noted })); };  // 測った武器が違う行は、その武器の名前で分ける
  // 飛ぶ部分がある戦技（真空斬り）：1つにまとめて、結果で直当てと遠距離を分ける
  const withWave = k => { const wv = WPN.waves?.[artBase(k)], L = one(k); if (!wv || L.length !== 1) return L; const m = L[0], b = artBase(k);
    return [{ ...m, name: b, wave: wv }]; };  // 結果は「直当て（刃＋真空）」と「遠距離（真空だけ）」を分けて出す（12/12 てちの希望）
  return [...(S.kind === '戦技' ? exArts() : []), ...ms, ...keys.flatMap(withWave)];  // 段は並び順（⑥ の段の欄は空のことが多い）
}
const artBase = k => k.split('／')[0];
// 派生・段の短い名前：(通常攻撃派生)→R1派生、(強攻撃派生)→R2派生
const varLabel = m => { if (m.ex) return (m.name.match(/（(.+)）/) || [])[1] || m.name;
  const r = m.name.slice(m.b.length).replace(/（[^）]*）$/, '').trim().replace(/^\(|\)$/g, '').replace('通常攻撃派生', 'R1派生').replace('強攻撃派生', 'R2派生');
  return [r, m.note.replace(/\(.*\)$/, ''), m.many ? `${m.step}段目` : ''].filter(Boolean).join(' ') || 'そのまま'; };  // 「中型武器(ファルシオン)」は「中型武器」
// 執行者だけ：妖刀解放切り（どの武器を持っていても出す）
const exArts = () => S.cid === 'executor' && S.view !== 'table' && WPN.exec ? WPN.exec.list.map(([n, m0, m1], i) => ({ key: 'x' + i, kind: '戦技', b: '妖刀解放切り', name: n, step: 1, ex: true, m0, m1, mv: Math.round((m0 + m1 * S.lv) * 1000) / 10 })) : [];
// 「戦技」のとき：戦技を先に選ぶ。武器種はその戦技が使えるものだけ
const artNames = () => [...new Set([...exArts().map(m => m.b), ...Object.keys(WPN.arts).map(artBase)])];
const artTypes = b => [...new Set(Object.keys(WPN.arts).filter(k => artBase(k) === b).flatMap(k => WPN.arts[k][0]))];
// 戦技の「使える」には、武器種（汎用の戦技）か、武器の名前（固有の戦技：輝石のクリスなど）が書いてある（12/12：固有の戦技が0になっていたのを直した）
const artWeapons = b => { const l = artTypes(b); return WPN.weapons.filter(w => l.includes(w[0])); };
const artOk = b => b === '妖刀解放切り' || artTypes(b).some(t => wTypes().includes(t)) || artWeapons(b).length > 0;  // 盾だけの戦技（シールドバッシュなど）は計算できない
// 相対表の戦技（12/12 てちの希望）：武器種・武器はいつでも自由に選べて、戦技はその武器に付く可能性があるものだけ
const availArts = w => [...new Set(atkList(w).filter(m => m.kind === '戦技').map(m => m.b))];
const typeArts = () => [...new Set(wList().flatMap(availArts))];  // その武器種のどれかに付く戦技
const artWeaponsOfType = () => wList().filter(w => availArts(w).includes(S.art));  // その戦技が付く、その武器種の武器
function syncArt() {
  if (S.view === 'table') { const av = typeArts(); if (!av.includes(S.art)) { S.art = av[0] || null; S.artVar = 0; }
    const ws = artWeaponsOfType(); if (ws.length && !ws.some(w => w[0] === S.wname)) S.wname = ws[0][0]; return; }  // 計算に使う武器は、その戦技が付くもの
  const names = artNames(); if (!names.includes(S.art)) S.art = names[0];
  if (S.art === '妖刀解放切り') return;
  const ts = artTypes(S.art).filter(t => wTypes().includes(t)), ws = artWeapons(S.art);
  if (ts.length) { if (!ts.includes(S.wtype)) { S.wtype = ts[0]; S.wname = wList()[0]?.[0]; S.wrar = 0; } }
  else if (ws.length && !ws.some(w => w[1] === S.wtype && w[0] === S.wname)) { S.wtype = ws[0][1]; S.wname = ws[0][0]; S.wrar = 0; }
}
// 攻撃の「種類と段」（弱攻撃の1段目など）。番号（key）は武器ごとに違うので、武器を変えたときはこれで同じ攻撃を探す（12/15 おたより：弱攻撃が勝手に強攻撃になる）
const atkSig = m => m && (m.kind === '戦技' ? 'a:' + m.name : `${m.code}:${m.step}`);
const atkOf = w => { const L = atkList(w).filter(m => S.kind !== '戦技' || (m.kind === '戦技' && m.b === S.art)); return L.find(x => x.key === S.atk) || (S.atkWant && L.find(x => atkSig(x) === S.atkWant)) || L[0]; };
// 武器・武器種・両手持ちを変える前に、自分で選んだ攻撃を覚えておく（その武器にもあれば同じ攻撃のまま。なければいちばん上。
// 一度その攻撃がない武器（クロスボウなど）を通っても、戻ったときは自分で選んだ攻撃に戻る）
const keepAtk = () => { if (S.atk) S.atkWant = atkSig(atkOf(wOf())) || S.atkWant || null; S.atk = null; };
const isW = () => S.kind === '武器' || S.kind === '戦技';
const atkName = m => !m ? '' : m.kind === '射撃' ? '射撃（表示攻撃力のまま）' : m.kind === '戦技' ? `戦技「${m.name}」${m.many ? ` ${m.step}段目` : ''}` : `${m.kind}${m.step === 0 ? '（合計）' : m.multi ? ` ${m.step}段目` : ''}${m.last ? '（最後）' : ''}`;
const EL_OF = { '物理攻撃力': [0], '魔力攻撃力': [1], '炎攻撃力': [2], '雷攻撃力': [3], '聖攻撃力': [4], '属性攻撃力': [1, 2, 3, 4] };
function whyNotW(m, e) {
  if (m.what === '能力値') return '';
  const w0 = wOf(), atk = atkOf(w0) || {}, w = atk.ex ? WPN.weapons.find(x => x[0] === WPN.exec.base) : w0, who = (m.name.match(/^【([^】]+)】/) || [])[1];
  if (who && who !== charName(S.cid)) return `${who}だけの効果`;
  if (['祈祷のタメ', '魔術のタメ', '魔術攻撃力', '祈祷攻撃力', '魔術・祈祷'].includes(m.what)) return '魔術・祈祷だけに効く';
  if (m.name === '○○の攻撃力上昇') return atk.ex ? '妖刀には効かない（wiki）' : e.variant === w[1] ? '' : `${e.variant || '○○'}だけに効く`;
  if (atk.ex && m.what === '両手持ち') return '';  // 妖刀には両手持ちの攻撃力上昇が乗る（12/17 おたより・てちの確認。戦技でも妖刀だけは別）
  const k = atk.kind || '';
  const rule = { '近接攻撃力': [!BOWS.includes(w[1]), '近接武器だけ'], '射撃': [BOWS.includes(w[1]), '弓・クロスボウだけ'], '戦技攻撃力': [k === '戦技', '戦技だけに効く'],
    '両手持ち': [S.two && k !== '戦技', k === '戦技' ? '戦技には効かない' : '両手持ちのときだけ'], 'タメ攻撃': [k.includes('ため'), 'タメ攻撃だけ'], 'ジャンプ攻撃': [k.includes('ジャンプ'), 'ジャンプ攻撃だけ'], 'ダッシュ攻撃': [k.includes('ダッシュ'), 'ダッシュ攻撃だけ'],
    'ローリング攻撃': [k.includes('ローリング'), 'ローリング攻撃だけ'], '二刀攻撃': [k.includes('二刀'), '二刀流の攻撃だけ'], '通常攻撃の1段目': [k === '弱攻撃' && atk.step === 1, '弱攻撃の1段目だけ'],
    '連撃の最終': [!!atk.last, '連撃の最後の1発だけ'], '致命の一撃': [false, 'この計算では扱っていません'], 'ガードカウンター': [false, 'この計算では扱っていません'] }[m.what];
  if (rule && !rule[0]) return rule[1];
  const need = EL_OF[m.what]; if (need && !w[3].some(p => need.includes(p[0]))) return `この武器に${need.length > 1 ? '属性' : ELN[need[0]]}攻撃力がない`;
  return '';
}
function calcW() {
  if (S.kind === '戦技' && !artOk(S.art)) return { st: stats(), sp: { cls: [] }, steps: [], warn: ['盾の戦技は、盾の攻撃力のデータがないので計算できません'], total: 0, base: 0, rows: [], w: wOf(), A: { els: [], total: 0 }, atk: null, na: true };
  const st = stats(), steps = [], warn = [], w0 = wOf(), atk = atkOf(w0), exw = atk?.ex && WPN.weapons.find(x => x[0] === WPN.exec.base);
  const noTwo = atk?.kind === '戦技';  // 両手持ちは戦技には効かない（12/12 てちの判断。戦技は片手の攻撃力で数える）
  if (exw || noTwo) { var keep = [S.two, S.wrar]; S.two = false; if (exw) S.wrar = 0; }  // 妖刀は、執行者の刀（コモン・片手）の攻撃力で数える
  const w = exw || w0, A = arOf(st, w);
  if (exw || noTwo) [S.two, S.wrar] = keep;
  const rn = exw ? 'コモン・片手（妖刀として）' : rarList(w)[Math.min(S.wrar, rarList(w).length - 1)]?.[1] || '';
  const sb = A.els.reduce((a, e) => a + e.base, 0), ss = A.els.reduce((a, e) => a + e.sc, 0);
  steps.push([`${w[0]}・${rn}${S.two && !exw && !noTwo ? '・両手' : ''}`, `基礎 ${f1(sb)} ＋ 能力値の補正 ${f1(ss)} → ×${WPN.k}${A.rb > 1 ? `・無頼漢の${w[1]} ×${A.rb}` : ''}`, `表示 ${A.total}`]);
  if (!atk) { warn.push('この武器種のモーション値がまだありません'); return { st, sp: { cls: [w[1]] }, steps, warn, total: 0, base: 0, rows: [], w, A, atk }; }
  steps.push([`× ${atkName(atk)} の MV ${atk.mv}`, atk.ex ? `執行者だけ・管理人の実測に合わせた倍率（${f1(atk.m0 * 100)}＋${f1(atk.m1 * 100)}×Lv）` : '', f1(A.els.reduce((a, e) => a + Math.floor(e.v), 0) * atk.mv / 100)]);
  const rows = S.effs.map((e, i) => { const m = EFF[e.id]; if (!m || m.what === '能力値') return null; const why = whyNotW(m, e), { x, n } = factorOf(m, e); return { e, m, n, x, why, i, el: EL_OF[m.what] }; }).filter(Boolean);
  let base = 0, total = 0;
  // 攻撃力は属性ごとに整数へ切り捨ててから MV をかける（12/12 管理人の実測に合わせた：163.26 ではなく 163）
  const parts = A.els.map(p => ({ ei: p.ei, d: Math.floor(p.v) * atk.mv / 100 }));
  if (atk.wave) {  // 飛ぶ部分：能力値（両手持ちは関係なし）で伸びる。物理として効果をかける
    const g = k => gv(0, st.v[IDX[k]] || 1), wd = atk.wave.a + atk.wave.b * (g('筋力') + g('技量'));
    parts.push({ ei: 0, d: wd }); steps.push([`＋ ${atk.wave.name}`, `${atk.wave.a}＋${atk.wave.b}×（筋力・技量の伸び）・管理人の実測に合わせた式`, f1(wd)]);
  }
  const mulOf = ei => rows.filter(r => !r.why && (!r.el || r.el.includes(ei))).reduce((a, r) => a * r.x, 1);
  // 表示攻撃力には、物理・魔力・炎・雷・聖・属性の攻撃力上昇も入れて出す（12/12 てちの指摘。ゲームの表示と同じ。ダメージの計算はこれまでどおり1回だけかける）
  const elMul = ei => rows.filter(r => !r.why && r.el && r.el.includes(ei)).reduce((a, r) => a * r.x, 1);
  const disp = Math.floor(A.els.reduce((a, p) => a + p.v * elMul(p.ei), 0));
  if (disp !== A.total && steps[0]) { steps[0][2] = `表示 ${disp}`; steps[0][1] += `・物理攻撃力上昇などを含む（なしなら ${A.total}）`; }
  for (const p of parts) { base += p.d; total += p.d * mulOf(p.ei); }
  // 結果を分けて出す（12/12 てちの希望）：真空斬りは「直当て（刃＋真空）」「遠距離（真空だけ）」。「戦技」のときは派生・段ごと（R1派生・R2派生・追加入力・1段目…）
  const waveOf = m => m.wave ? m.wave.a + m.wave.b * (gv(0, st.v[IDX['筋力']] || 1) + gv(0, st.v[IDX['技量']] || 1)) : 0;
  const dmgFor = m => A.els.reduce((a, p) => a + Math.floor(p.v) * m.mv / 100 * mulOf(p.ei), 0) + waveOf(m) * mulOf(0);
  let vars = null;
  if (S.kind === '戦技') { const L = atkList(w0).filter(m => m.kind === '戦技' && m.b === S.art); if (L.length > 1) vars = L.map(m => ({ label: varLabel(m), v: dmgFor(m) })); }
  if (!vars && atk.wave) vars = [{ label: '直当て', sub: `刃＋${atk.wave.name}`, v: total }, { label: '遠距離', sub: `${atk.wave.name}だけ`, v: waveOf(atk) * mulOf(0) }];
  for (const r of rows) steps.push([`${r.m.name.replace('○○', r.e.variant || '○○')}${tierTxt(r.m)}${r.m.kill ? `（${r.n}体）` : r.n > 1 ? ` ×${r.n}` : ''}`, r.why || (r.el && A.els.length > 1 ? `${r.el.map(x => ELN[x]).join('・')}の分だけ` : ''), r.why ? '—' : fx(r.x), r.why ? 'off' : 'x']);
  if (st.unk.size) warn.push(st.unk.has('all') ? 'この Lv の遺物の値は wiki にない（遺物なしで計算）' : `${[...st.unk].join('・')}の変わる量は wiki にない`);
  if (atk.fb) warn.push(`${w[0]}の${atk.kind}のモーション値は wiki の表にないので、同じ武器種の${WPN.mv.rep[WPN.mv.byType[w[1]]] || '代表'}の値で計算`);
  else if (atk.kind !== '戦技' && WPN.mv.byName[w[0]] == null) warn.push(`${w[0]}のモーション値は wiki の表にないので、同じ武器種の${WPN.mv.rep[mvGroup(w)] || '代表'}の値で計算`);
  if (A.els.length > 1) warn.push('属性が2つある武器は、属性ごとに敵の防御で減り方が変わります（ここでは引く前の値）');
  return { st, sp: { cls: [w[1]] }, steps, warn, total, base, rows, w, A, atk, vars, disp };
}

function calc() {
  if (S.view === 'table' && S.wtype === YOTO) { S.wtype = '刀'; S.wname = null; S.atk = null; }
  if (S.kind === '戦技') syncArt();
  if (isW()) return calcW();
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
  for (const r of rows) steps.push([`${r.m.name.replace('○○', r.e.variant || '○○')}${tierTxt(r.m)}${r.m.kill ? `（${r.n}体）` : r.n > 1 ? ` ×${r.n}` : ''}`, r.why || '', r.why ? '—' : fx(r.x), r.why ? 'off' : 'x']);
  if (extra) { steps.push(['＋ 燃焼の1回目', `敵の最大HP ${S.enemyHp.toLocaleString('ja-JP')} × ${DOT_PCT}%（推測）`, f1(extra), 'x']); total += extra; base += extra; }
  if (st.unk.size) warn.push(st.unk.has('all') ? 'この Lv の遺物の値は wiki にない（遺物なしで計算）' : `${[...st.unk].join('・')}の変わる量は wiki にない`);
  return { st, sp, steps, warn: [...new Set(warn)], total, base, rows };
}

// ---- 画面の部品 ----
const opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const field = (label, inner) => `<label class="fld"><span>${label}</span>${inner}</label>`;
const seg = (act, items, cur) => `<div class="seg" role="tablist">${items.map(([v, l]) => `<button type="button" role="tab" data-ca="${act}" data-v="${esc(v)}" aria-selected="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
function defVariant(m, sp) { const vs = VAR(m); return vs ? (sp.cls || []).find(x => vs.includes(x)) || vs[0] : ''; }
// 「よく使う」（12/12 てちの決め）：技の種類ごとに決まったものをいつも出す。段階（+0〜+4）があるものは、足したあと行の中で選ぶ
// ハルモニアの遺物（安寧者の遺志・安寧の遺志）＝近接攻撃力上昇＋戦技攻撃力上昇。片ハル＝1つ、ハルハル＝2つ
const HARM = ['hm1', 'hm2'];  // ハルモニアの遺物の効果（上の hm1・hm2）
const QP = { name: null, side: null };  // よく使う：段階を選ぶ小さな欄（name＝効果の名前、side＝front 表／deep 裏）
function qpHtml() {
  if (!QP.name) return '';
  const l = D.effects.filter(x => x.name === QP.name && x.src !== '付帯'), sides = [['front', '表', false], ['deep', '裏', true]].filter(([, , d]) => l.some(x => x.kind.includes('深') === d));
  const body = !QP.side ? sides.map(([k, t]) => `<button type="button" class="chip-add" data-ca="qp-side" data-v="${k}">${t}</button>`).join('')
    : l.filter(x => x.kind.includes('深') === (QP.side === 'deep')).map(x => `<button type="button" class="chip-add" data-ca="qp-add" data-v="${esc(x.id)}">${esc(x.tier || '付ける')}<small>${x.v}%</small></button>`).join('');
  return `<div class="qpick"><div class="qpick-h"><b>${esc(QP.name)}</b>${QP.side ? `<em class="tag">${QP.side === 'deep' ? '裏' : '表'}</em>` : '<small>表か裏か</small>'}<button type="button" class="calc-link" data-ca="qp-close">閉じる</button></div><div class="qpick-b">${body}</div></div>`;
}
const QUICK = { 武器: [['片ハル', 'h1'], ['ハルハル', 'h2'], ['物理攻撃力上昇', '物理攻撃力上昇']], 魔術: [['魔術強化', '魔術強化'], ['属性攻撃力上昇', '属性攻撃力上昇'], ['魔力攻撃力上昇', '魔力攻撃力上昇']],
  祈祷: [['祈祷強化', '祈祷強化'], ['属性攻撃力上昇', '属性攻撃力上昇']], 共通: [['夜侵入', '夜の侵入者を倒す度、攻撃力上昇'], ['封牢', '封牢の囚を倒す度、攻撃力上昇']] };
QUICK.魔術.push(['○○の魔術強化', '○○の魔術を強化']); QUICK.祈祷.push(['○○の祈祷強化', '○○の祈祷を強化']);  // ○○＝いまの魔術・祈祷の分類（あとで行の中で変えられる）
QUICK.戦技 = QUICK.武器;
const quickList = () => [...(QUICK[S.kind] || []), ...QUICK.共通];
// 名前から、足すときの効果（遺物の通常を優先・いちばん高い段階。付帯効果は選ばない）
const quickEff = nm => D.effects.filter(x => x.name === nm && x.src !== '付帯').sort((a, b) => (a.kind === '深層') - (b.kind === '深層') || (b.tier > a.tier) - (b.tier < a.tier))[0];
const sameName = m => D.effects.filter(x => x.name === m.name && (x.src === '付帯') === (m.src === '付帯') && x.what === m.what);  // 段階を選ぶ欄の中身
const quickOn = v => v === 'h1' || v === 'h2' ? HARM.every(id => S.effs.find(e => e.id === id)?.n === (v === 'h2' ? 2 : 1)) : S.effs.some(e => EFF[e.id]?.name === v);
function quickToggle(v) {
  if (v === 'h1' || v === 'h2') {
    const n = v === 'h2' ? 2 : 1, on = quickOn(v);
    S.effs = S.effs.filter(e => !HARM.includes(e.id));
    if (!on) HARM.forEach(id => S.effs.push({ id, n, variant: '' }));
    return;
  }
  const tiers = D.effects.filter(x => x.name === v && x.src !== '付帯');
  if (tiers.length > 1) { QP.name = QP.name === v ? null : v; QP.side = null; const sides = [...new Set(tiers.map(x => x.kind.includes('深')))]; if (sides.length === 1) QP.side = sides[0] ? 'deep' : 'front'; return; }  // 段階があるもの：表か裏 → 段階を選ぶ（12/12 てちの希望）
  if (quickOn(v)) { S.effs = S.effs.filter(e => EFF[e.id]?.name !== v); return; }
  const e = quickEff(v); if (e) S.effs.push({ id: e.id, n: 1, variant: defVariant(e, calc().sp) });
}

// ---- 効果を探して足す（下から出る画面）。遺物／付帯効果の切り替え・名前で探す・「効くものだけ」 ----
const PK = { open: false, tab: 'relic', q: '', ok: true, exp: '' };
function families(c) {
  const fam = new Map();
  for (const e of D.effects) {
    if ((isW() ? /投擲|輝石、重力石アイテム|調香/.test(e.name) : e.sp === false) || PK.tab !== (e.src === '付帯' ? 'buff' : e.src === 'アーツ等' ? 'act' : 'relic')) continue;  // 武器のときは武器の効果も出す（アイテムだけの効果は出さない）  // sp: false＝武器・アイテムだけの効果（ビルドの合計用）
    const k = `${e.name}|${e.kind === '付帯（デメリット）' ? 'd' : ''}`;  // 同じ名前は1行に（通常と深層も）。デメリットだけ別の行
    if (!fam.has(k)) fam.set(k, { key: k, name: e.name, kind: e.kind, what: e.what, cond: e.cond, grp: e.grp, list: [] });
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
  const grp = PK.tab === 'act' ? ['アーツ・スキル', '道具（学者はLvで強くなる）', '敵への弱体'].map(h => [h, f => f.grp === h]) : [['いつでも効く', f => f.what !== '能力値' && !cond(f)], ['条件つき', f => f.what !== '能力値' && cond(f)], ['能力値', f => f.what === '能力値']];
  return grp.map(([h, test]) => { const xs = fs.filter(test); return xs.length ? `<h3 class="pk-h">${h}<span>${xs.length}</span></h3>${xs.map(row).join('')}` : ''; }).join('');
}
const pickerHtml = c => `<button type="button" class="pk-back" data-ca="pk-close" aria-label="閉じる"></button>
  <div class="pk" role="dialog" aria-label="効果を探して足す">
    <div class="pk-head"><b>効果を探して足す</b><span class="pk-count">${S.effs.length ? `${S.effs.length}個 付けている` : ''}</span><button type="button" class="pk-done" data-ca="pk-close">閉じる</button></div>
    ${seg('pk-tab', [['relic', '遺物'], ['buff', '付帯効果'], ['act', 'アーツ・道具']], PK.tab)}
    <div class="pk-tools"><input type="search" data-ca="pk-q" placeholder="名前で探す（例：聖・タメ）" value="${esc(PK.q)}" enterkeyhint="search"><button type="button" class="tg" data-ca="pk-ok" aria-pressed="${PK.ok}">効くものだけ</button></div>
    <div class="pk-list" id="pk-list">${pickerList(c)}</div>
  </div>`;

// 武器の「技」の欄：武器種・武器・レア度・両手持ち・攻撃（武器種の MV と、その武器の戦技）
function wSection(c) {
  const w = wOf(), A = c.A, atk = c.atk, L = atkList(w).filter(m => S.kind !== '戦技' || (m.kind === '戦技' && m.b === S.art));
  const TA = S.kind === '戦技' && S.view === 'table', av = TA ? typeArts() : [];
  const artSel = S.kind === '戦技' ? `<div class="fld wide"><span>戦技</span>${TA && !av.length ? '<p class="calc-empty">この武器に付く戦技のデータがありません</p>' : `<select data-ca="art">${opt((TA ? av : artNames()).map(n => [n, n]), S.art)}</select>`}</div>` : '';
  const types = TA ? wTypes() : S.kind === '戦技' && S.art !== '妖刀解放切り' ? wTypes().filter(t => artTypes(S.art).includes(t) || artWeapons(S.art).some(x => x[1] === t)) : wTypes();
  const names = TA ? wList() : S.kind === '戦技' && S.art !== '妖刀解放切り' && !artTypes(S.art).includes(w[1]) && artWeapons(S.art).length ? artWeapons(S.art).filter(x => x[1] === w[1]) : wList();  // 固有の戦技は、その武器だけ
  if (S.kind === '戦技' && !TA && !artOk(S.art)) return `${artSel}<p class="calc-empty">この戦技は盾の戦技なので、盾の攻撃力のデータがなく計算できません</p>`;  // 欄は持っている武器。妖刀のときも武器の欄はそのまま
  const grade = c.w[3].reduce((g, p) => p[3].map((v, k) => Math.max(g[k], v)), [0, 0, 0, 0, 0]).map((v, k) => v ? `${['筋', '技', '知', '信', '神'][k]}${letterOf(v)}` : '').filter(Boolean).join('・');
  if (atk?.ex && S.kind === '戦技') return `${artSel}<p class="meta">執行者の刀の攻撃力で計算・MV ${atk.mv}</p>`;
  if (TA) {  // 相対表の戦技：武器種 → 戦技 → 派生 → 強化（行は武器ぜんぶなので、武器の欄はない）
    const vl = c.vars ? c.vars.map((x, i) => [i, x.label]) : [];
    return `<div class="fld wide"><span>武器種</span><select data-ca="wtype">${opt(types.map(t => [t, t]), S.wtype)}</select></div>${artSel}
      ${vl.length > 1 ? `<div class="fld wide"><span>派生</span><select data-ca="artVar">${opt(vl, Math.min(S.artVar || 0, vl.length - 1))}</select></div>` : ''}
`;
  }
  return `${TA ? '' : artSel}<div class="grid2">${field('武器種', `<select data-ca="wtype">${opt(types.map(t => [t, t]), w[1])}</select>`)}${field('武器', `<select data-ca="wname">${opt(names.map(x => [x[0], x[0]]), w[0])}</select>`)}</div>
    ${w[1] === YOTO ? '' : `<div class="grid2">${field('レアリティ', `<select data-ca="wrar">${opt(rarList(w).map(([i, n]) => [i, n]), Math.min(S.wrar, rarList(w).length - 1))}</select>`)}<div class="fld"><span>持ち方</span><button type="button" class="tg" data-ca="two" aria-pressed="${S.two}">両手持ち</button></div></div>`}
    ${TA ? artSel : ''}${S.kind === '戦技' || S.view === 'table' ? '' : `<div class="fld wide"><span>攻撃</span><select data-ca="atk">${opt(L.map(m => [m.key, atkName(m)]), atk?.key)}</select></div>`}
    <p class="meta">表示攻撃力 ${c.disp ?? A.total}${A.els.length > 1 ? `（${A.els.map(e => `${ELN[e.ei]} ${Math.floor(e.v)}`).join('・')}）` : ''}${grade ? '・補正 ' + grade : ''}${atk ? '・MV ' + atk.mv : ''}</p>`;
}

// ---- 相対表（12/12）：列＝夜渡り10人、行＝「条件」で選んだもの（祈祷・魔術はその系統の全部、武器・戦技は選んだ攻撃・派生）。交わる所にダメージ ----
// 計算はいつもの calc() を使い、夜渡りと技を1つずつ入れ替えて回す（終わったら元に戻す）。夜渡りごとの能力値の入れ替え（遺物）は列の絵を押して選ぶ
const RS = { open: null };  // 能力値の入れ替えを選ぶ欄を開いている夜渡り
// その夜渡りだけの効果（名前が【夜渡り】で始まるもの。能力値は除く）を、同じ効果の段階ごとにまとめて（12/18）
const ownFx = cid => { const nm = charName(cid), fam = {}; D.effects.forEach(e => { if (e.what !== '能力値' && e.name.startsWith(`【${nm}】`)) (fam[e.fid || e.id] ||= []).push(e); }); return Object.values(fam); };
function relTable() {
  const keep = { cid: S.cid, swaps: S.swaps, effs: S.effs, spell: S.spell, charge: S.charge, atk: S.atk, wname: S.wname, wrar: S.wrar }, chars = D.chars.map(([id]) => id);
    // その夜渡りだけの効果（列の絵で選んだもの・12/18 てちの希望）は、その列のときだけ足す。上の「遺物・付帯効果」で同じ効果を付けていたら足さない
  const runAs = (cid, f) => { S.cid = cid; S.swaps = (S.relSw || {})[cid] || [];
    const own = ((S.relFx || {})[cid] || []).filter(id => EFF[id] && !keep.effs.some(e => EFF[e.id]?.fid === EFF[id].fid));
    if (own.length) S.effs = [...keep.effs, ...own.map(id => ({ id, n: 1, variant: '' }))];
    try { return f(); } finally { Object.assign(S, keep); } };
  let rows = [];
  if (statMode()) {  // ステ（12/16 てちの希望）：行＝HP・FP・スタミナ・生命力〜神秘。遺物・付帯効果は足さない（列の絵で選んだ能力値の入れ替えだけ）
    rows = D.stats.map((label, i) => ({ label, vals: chars.map(cid => runAs(cid, () => { const e = S.effs; S.effs = []; try { return stats().v[i] ?? null; } finally { S.effs = e; } })) }));
  } else if (!isW()) {  // 祈祷・魔術：その系統の全部（ためは別の行）
    const sys = (spellOf() || {}).sys, list = spellList().filter(x => x.sys === sys);
    rows = list.map(x => ({ label: x.name + (x.charge ? '（ため）' : ''), vals: chars.map(cid => runAs(cid, () => { S.spell = x.name; S.charge = !!x.charge; return calc().total; })) }));
  } else if (S.kind === '武器') {  // 武器：その武器の攻撃（モーション）を全部。戦技は「戦技」のほうで見る
    calc(); const list = atkList(wOf()).filter(m => m.kind !== '戦技');
    rows = list.map(m => ({ label: atkName(m), vals: chars.map(cid => runAs(cid, () => { S.atk = m.key; return calc().total; })) }));
  } else if (S.kind === '戦技') {  // 戦技（12/12）：行＝その武器種で、その戦技が付く武器ぜんぶ。派生は「派生」の欄で1つ選ぶ
    const ws = artWeaponsOfType(), vi = S.artVar || 0;
    const ti = RORD.indexOf(S.relRar || 'C');  // レア度（相対表の右上で選ぶ）：武器のもとのレア度より低いときは、もとのレア度のまま（12/12 てちの決め）
    rows = ws.map(w => ({ label: w[0], vals: chars.map(cid => runAs(cid, () => { S.wname = w[0]; S.wrar = Math.max(0, Math.min(rarList(w).length - 1, ti - RORD.indexOf(w[2]))); const c = calc(); return c.na ? null : c.vars ? (c.vars[Math.min(vi, c.vars.length - 1)] || {}).v ?? null : c.total; })) }));
  } else {
    const yotoOnly = false;
    const per = chars.map(cid => yotoOnly && cid !== 'executor' ? null : runAs(cid, () => { const c = calc(); return c.na ? null : c.vars ? c.vars.map(v => v.v) : [c.total]; }));
    const ref = (yotoOnly ? runAs('executor', calc) : calc()), labels = ref.vars ? ref.vars.map(v => v.label) : [ref.atk ? atkName(ref.atk) : '—'];
    rows = labels.map((label, k) => ({ label, vals: per.map(v => v ? v[k] : null) }));
  }
  const head = chars.map(cid => { const on = ((S.relSw || {})[cid] || []).length > 0 || (!statMode() && ((S.relFx || {})[cid] || []).length > 0), nm = D.chars.find(x => x[0] === cid)[1];
    return `<th><button type="button" class="rel-char ${on ? 'on' : ''}" data-ca="rel-char" data-v="${cid}" aria-pressed="${RS.open === cid}" aria-label="${esc(nm)}の能力値の入れ替え・専用の効果${on ? '（設定あり）' : ''}" title="${esc(nm)}"><img src="icons/chars/${cid}.png" alt=""></button></th>`; }).join('');
  const body = rows.map(r => { const mx = Math.max(...r.vals.filter(v => v != null).map(Math.round)), mn = Math.min(...r.vals.filter(v => v != null).map(Math.round));  // いちばん低い所は青（12/12）  // 相対表は四捨五入した整数で出す（12/12 てちの決め）
    return `<tr><th>${esc(r.label)}</th>${r.vals.map(v => `<td class="${v == null || r.vals.filter(x => x != null).length < 2 || mx === mn ? '' : Math.round(v) === mx ? 'top' : Math.round(v) === mn ? 'low' : ''}">${v == null ? '—' : Math.round(v).toLocaleString('ja-JP')}</td>`).join('')}</tr>`; }).join('');
  // 夜渡りの絵を押したとき：下から出る小さな画面。入れ替えの遺物ごとに、いまの Lv で何がどれだけ変わるかを出す（12/12 見た目を作り直し）
  let pick = '';
  if (RS.open) {
    const cid = RS.open, nm = D.chars.find(x => x[0] === cid)[1], sw = Object.entries(D.swap[cid] || {}), cur = (S.relSw || {})[cid] || [];
    const fx = statMode() ? [] : ownFx(cid), curFx = (S.relFx || {})[cid] || [];
    const fxList = fx.length ? `<div class="rs-sub">${esc(nm)}だけの効果</div><div class="rs-list">${fx.flat().map(x => `<button type="button" class="rs-item" data-ca="rel-fx" data-v="${esc(x.id)}" aria-pressed="${curFx.includes(x.id)}"><i class="rs-check" aria-hidden="true"></i><span class="rs-txt"><b>${esc(x.name.replace(/^【[^】]+】/, ''))}${x.tier ? `<small>・${esc(x.tier)}</small>` : ''}</b><span class="rs-diff"><span class="up">${esc(x.what)} +${x.v}%</span>${x.cond && x.cond !== '常時' ? `<span class="dim">${esc(x.cond)}</span>` : ''}</span></span></button>`).join('')}</div>` : '';
    const diff = x => (x.d?.[S.lv] || []).map((v, k) => v ? `<span class="${v > 0 ? 'up' : 'dn'}">${esc(D.stats[k])} ${v > 0 ? '+' : '−'}${Math.abs(v)}</span>` : '').join('') || '<span class="dim">この Lv の値は wiki にありません</span>';
    pick = `<button type="button" class="pk-back" data-ca="rel-close" aria-label="閉じる"></button>
      <div class="rs" role="dialog" aria-label="${esc(nm)}の${fx.length ? '専用の効果と' : ''}能力値の入れ替え">
        <div class="rs-head"><img src="icons/chars/${cid}.png" alt=""><div><b>${esc(nm)}</b><small>${fx.length ? '' : '能力値の入れ替え・'}Lv${S.lv}</small></div><button type="button" class="pk-done" data-ca="rel-close">閉じる</button></div>
        ${fxList}${fxList ? '<div class="rs-sub">能力値の入れ替え</div>' : ''}<div class="rs-list">${sw.length ? sw.map(([fid, x]) => `<button type="button" class="rs-item" data-ca="rel-sw" data-v="${esc(fid)}" aria-pressed="${cur.includes(fid)}"><i class="rs-check" aria-hidden="true"></i><span class="rs-txt"><b>${esc(x.name)}</b><span class="rs-diff">${diff(x)}</span></span></button>`).join('') : '<p class="calc-empty">入れ替えの遺物はありません</p>'}</div>
        ${cur.length || curFx.length ? '<button type="button" class="calc-link rs-clear" data-ca="rel-sw-clear">すべて外す</button>' : ''}
      </div>`;
  }
  return `${pick}<div class="rel-wrap"><table class="rel"><thead><tr><th class="rel-corner">Lv<select data-ca="lv" aria-label="レベル">${opt(Array.from({ length: 15 }, (_, i) => [i + 1, i + 1]), S.lv)}</select></th>${head}</tr></thead><tbody>${body || '<tr><th>—</th></tr>'}</tbody></table></div>`;
}

// 中身の HTML（knowledge.js が #calc-root の中に入れる。自分で書き換えるときも同じもの）
export function calcInner() {
  const c = calc(), st = c.st, sp = spellOf() || {}, sw = Object.entries(D.swap[S.cid] || {}), W_ = isW();
  const CH = D.chars.map(([id, name]) => `<button type="button" class="char" data-ca="cid" data-v="${id}" aria-pressed="${S.cid === id}" aria-label="${esc(name)}" title="${esc(name)}"><img src="icons/chars/${id}.png" alt=""></button>`).join('');
  const statBox = (W_ ? ['筋力', '技量', '知力', '信仰'] : ['HP', 'FP', '知力', '信仰']).map(k => { const i = IDX[k], v = st.v[i], b = st.b[i]; return `<div class="${v !== b ? 'chg' : ''}"><span>${k}</span><b>${v ?? '?'}</b></div>`; }).join('');
  const syss = [...new Set(spellList().map(s => s.sys))], names = [...new Set(spellList().filter(s => s.sys === sp.sys).map(s => s.name))];
  const hasCharge = spellList().some(s => s.name === sp.name && s.charge), cat = catOf(), all = cats();
  // 足した効果の行：1行に「名前・段階・数・倍率・✕」（12/12 すっきり）。効かないときは理由を小さく下に
  // 段階：表（通常の遺物）と裏（深層の遺物）の両方があるものは「表／裏」を切り替えて、段階はその中から選ぶ（12/12 てちの希望）
  const deepOf = x => x.kind.includes('深');
  const tierSel = m => m.tier ? `<span class="eff-tier">${esc(m.tier)}</span>` : '';  // 段階は「よく使う」か「効果を探して足す」で選ぶので、行では変えない（12/12 てちの決め）
  const cntBox = (i, txt) => `<div class="cnt"><button type="button" data-ca="dec" data-i="${i}" aria-label="減らす">－</button><b>${txt}</b><button type="button" data-ca="inc" data-i="${i}" aria-label="増やす">＋</button></div>`;
  const tag = m => m.src === '付帯' ? '<em class="tag">付帯</em>' : m.src === 'アーツ等' ? `<em class="tag">${m.grp === '敵への弱体' ? '弱体' : m.grp.startsWith('道具') ? '道具' : 'アーツ'}</em>` : sameName(m).some(deepOf) && sameName(m).some(x => !deepOf(x)) ? `<em class="tag">${deepOf(m) ? '裏' : '表'}</em>` : m.kind === '深層' ? '<em class="tag">裏</em>' : '';  // 表＝通常の遺物・裏＝深層の遺物
  const effRows = c.rows.map(r => {
    const vs = VAR(r.m), name = { '夜の侵入者を倒す度、攻撃力上昇': '夜侵入（倒した数）', '封牢の囚を倒す度、攻撃力上昇': '封牢（倒した数）', '近接攻撃力上昇（ハルモニアの遺物）': '近接攻撃力上昇（ハル）', '戦技攻撃力上昇（ハルモニアの遺物）': '戦技攻撃力上昇（ハル）' }[r.m.name] || r.m.name.replace(/^○○の?/, vs ? '' : '○○の');  // 長い名前は短く（元の名前は title）
    return `<div class="eff ${r.why ? 'ng' : ''}"><div class="eff-line">
      ${vs ? `<select class="eff-var" data-ca="var" data-i="${r.i}" aria-label="対象">${opt(vs.map(v => [v, v]), r.e.variant)}</select>` : ''}<b class="eff-n" title="${esc(r.m.name + r.m.tier)}">${esc(name)}${tag(r.m)}</b><span class="eff-c">${tierSel(r.m, r.i)}
      ${cntBox(r.i, r.m.kill ? r.e.n + '体' : '×' + r.e.n)}<span class="eff-v">${r.why ? '—' : fx(r.x)}</span><button type="button" class="x" data-ca="del" data-i="${r.i}" aria-label="外す">✕</button></span></div>
      ${r.why ? `<small class="eff-why">${esc(r.why)}</small>` : ''}</div>`;
  }).join('') + S.effs.map((e, i) => { const m = EFF[e.id]; return m?.what === '能力値' ? `<div class="eff"><div class="eff-line"><b class="eff-n">${esc(m.name)}</b><span class="eff-c">${tierSel(m, i)}${cntBox(i, '×' + e.n)}<span class="eff-v">${m.stat}＋${m.v * e.n}</span><button type="button" class="x" data-ca="del" data-i="${i}" aria-label="外す">✕</button></span></div></div>` : ''; }).join('');
  const gain = c.base ? (c.total / c.base - 1) * 100 : 0;
  const T = S.view === 'table', ST = statMode();
  return `
  <div class="calc-view">${seg('view', [['one', '夜渡りごと'], ['table', '相対表']], S.view || 'one')}</div>
  ${T ? '' : `<section class="card-sec"><h2 class="calc-h"><i>1</i>夜渡り</h2>
    <div class="chars">${CH}</div>
    <div class="lv-row"><select data-ca="lv" aria-label="レベル">${opt(Array.from({ length: 15 }, (_, i) => [i + 1, 'Lv' + (i + 1)]), S.lv)}</select>${sw.map(([fid, s]) => `<button type="button" class="tg swap" data-ca="swap" data-v="${esc(fid)}" aria-pressed="${S.swaps.includes(fid)}" title="${esc(s.name)}">${esc(short(s.name))}</button>`).join('')}</div>
    <div class="stats">${statBox}</div>
  </section>`}
  <section class="card-sec"><div class="calc-h2"><h2 class="calc-h"><i>${T ? 1 : 2}</i>${T ? '条件' : '技'}</h2>${seg('kind', (T ? [...KINDS, STAT] : KINDS).map(k => [k, k]), ST ? STAT : S.kind)}</div>
    ${ST ? '' : W_ ? wSection(c) : T ? `<div class="fld wide"><span>系統</span><select data-ca="sys">${opt(syss.map(n => [n, n]), sp.sys)}</select></div>
    <div class="grid2">${field(S.kind === '祈祷' ? '聖印' : '杖', `<select data-ca="cat">${opt(Object.keys(all).map(n => [n, n]), cat.name)}</select>`)}${field('レアリティ', `<select data-ca="rar">${opt(Object.entries(cat.x.r).map(([r, y]) => [r, r + (y.src === '推測' ? '（推測）' : '')]), S.rar)}</select>`)}</div>` : `<div class="grid2">${field('系統', `<select data-ca="sys">${opt(syss.map(n => [n, n]), sp.sys)}</select>`)}${field(S.kind, `<select data-ca="spell">${opt(names.map(n => [n, n]), sp.name)}</select>`)}</div>
    <div class="grid2">${field(S.kind === '祈祷' ? '聖印' : '杖', `<select data-ca="cat">${opt(Object.keys(all).map(n => [n, n]), cat.name)}</select>`)}${field('レアリティ', `<select data-ca="rar">${opt(Object.entries(cat.x.r).map(([r, y]) => [r, r + (y.src === '推測' ? '（推測）' : '')]), S.rar)}</select>`)}</div>
    ${hasCharge || sp.hits > 1 || sp.dot ? `<div class="toggles">
      ${hasCharge ? `<button type="button" class="tg" data-ca="charge" aria-pressed="${S.charge}">ため</button>` : ''}
      ${sp.hits > 1 ? `<div class="cnt"><span class="lab">ヒット</span><button type="button" data-ca="hit" data-v="-1" aria-label="減らす">－</button><b>${hitsOf(sp)}</b><button type="button" data-ca="hit" data-v="1" aria-label="増やす">＋</button></div>` : ''}
      ${sp.dot ? `<button type="button" class="tg" data-ca="dot" aria-pressed="${S.dot}">燃焼</button>${S.dot ? `<label class="mini-in"><span>敵のHP</span><input type="number" inputmode="numeric" min="1" step="10" data-ca="hp" value="${S.enemyHp}"></label>` : ''}` : ''}
    </div>` : ''}
    <p class="meta">${sp.el ? esc(sp.el) + '属性・' : ''}${sp.cls?.length ? '分類 ' + esc(sp.cls.join('・')) + '・' : ''}FP ${sp.fp ?? '?'}・MV ${sp.mv}${sp.checked ? '（実測で確認）' : ''}</p>`}
  </section>
  ${ST ? '' : `<section class="card-sec"><h2 class="calc-h"><i>${T ? 2 : 3}</i>遺物・付帯効果${T ? `<button type="button" class="calc-fold" data-ca="rel-eff" aria-expanded="${!!S.relEffOpen}">${S.effs.length ? `${S.effs.length}個` : 'なし'}<i class="chev"></i></button>` : S.effs.length ? '<button type="button" class="calc-link" data-ca="clear">全部外す</button>' : ''}</h2>
    ${T && !S.relEffOpen ? '' : `${T && S.effs.length ? '<button type="button" class="calc-link calc-clear2" data-ca="clear">全部外す</button>' : ''}
    ${effRows || '<p class="calc-empty">まだありません</p>'}
    <div class="sug"><span>よく使う</span>${quickList().map(([l, v]) => `<button type="button" class="chip-add" data-ca="quick" data-v="${esc(v)}" aria-pressed="${QP.name === v || quickOn(v)}">${esc(l)}</button>`).join('')}</div>${qpHtml()}
    <button type="button" class="add-open" data-ca="pk-open">＋ 効果を探して足す</button>
   `}
  </section>`}
  ${T ? `<section class="card-sec"><h2 class="calc-h"><i>${ST ? 2 : 3}</i>相対表<button type="button" class="info-btn" data-ca="rel-info" aria-expanded="${!!RS.info}" aria-label="相対表の説明">!</button>${!ST && S.kind === '戦技' ? `<select class="rel-rar" data-ca="relRar" aria-label="レア度">${opt(RORD.map(r => [r, RARN[r]]), S.relRar || 'C')}</select>` : ''}${(() => { const any = [S.relSw, S.relFx].some(m => Object.values(m || {}).some(l => l.length)); return `<button type="button" class="ghost rel-reset" data-ca="rel-reset"${any ? '' : ' disabled'} aria-label="夜渡りごとに選んだ能力値の入れ替え・専用の効果をすべて戻す">リセット</button>`; })()}</h2>${RS.info && ST ? '<div class="calc-info rel-info"><p>夜渡りごとの HP・FP・スタミナと能力値です（神攻略wiki のステータス表。遺物なし）。左上でレベルを選べます。</p><p>列の夜渡りの絵を押すと、その夜渡りの能力値の入れ替え（遺物）を反映できます。</p></div>' : ''}${RS.info && !ST ? `<div class="calc-info rel-info">
      <p>列の夜渡りの絵を押すと、その夜渡りだけの効果（トランスなど）と能力値の入れ替えを選べます。</p>
      <p>訓練所でご自身で確かめた場合、数値が若干ずれることがあります。理由は次のとおりです。</p>
      <p>・ゲームの中では、攻撃力やダメージの端数が切り捨てられ、誤差によって、1%前後の差が出ることがあります。（この表は四捨五入）</p>
      <p>・敵の防御やカット率は考慮されていません。（そのうち追加する予定です。お楽しみに。）</p></div>` : ''}${relTable()}</section>` : `<section class="card-sec" id="calc-detail"><h2 class="calc-h"><i>4</i>計算の内訳</h2>
    <table class="steps">${c.steps.map(([a, b, v, k]) => `<tr class="${k || ''}"><td><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ''}</td><td>${esc(v)}</td></tr>`).join('')}<tr class="sum"><td>${c.vars ? c.vars.map((x, k) => `<b>合計（${esc(x.label)}${x.sub ? '：' + esc(x.sub) : ''}）</b>${k ? '' : '<small>敵の防御・カット率を引く前の目安</small>'}</td><td>${f1(x.v)}</td></tr>`).join('<tr class="sum"><td>') : `<b>合計</b><small>敵の防御・カット率を引く前の目安</small></td><td>${f1(c.total)}</td></tr>`}</table>
    ${c.warn.length ? `<ul class="warn">${c.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    <button type="button" class="calc-link reset" data-ca="reset">最初の状態に戻す</button>
  </section>
  <div class="calc-bar" role="status" aria-live="polite">
    ${c.vars ? c.vars.slice(0, 2).map(x => `<div><small>${esc(x.label)}</small><b>${f1(x.v)}</b></div>`).join('') : `<div><small>合計火力</small><b>${c.na ? '—' : f1(c.total)}</b></div>`}
    <div class="bar-sub">${c.vars && c.vars.length > 2 ? `<small>ほか${c.vars.length - 2}つ</small>` : ''}${c.vars ? (c.base ? `<span class="${gain > 0 ? 'up' : ''}">遺物 ${gain >= 0 ? '+' : ''}${f1(gain)}%</span>` : '') : c.base ? `<span class="${gain > 0 ? 'up' : ''}">遺物 ${gain >= 0 ? '+' : ''}${f1(gain)}%</span><small>遺物なし ${f1(c.base)}</small>` : ''}</div>
    <button type="button" class="bar-go" data-ca="go">内訳</button>
  </div>`}
  ${PK.open ? pickerHtml(c) : ''}`;
}
// 今の画面（old）を新しい HTML に合わせて、違う所だけ直す。同じ要素は残すので、絵・スクロール・フォーカスがそのまま
function morph(old, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  patchKids(old, t.content);
}
// 子どうしは「タグ＋class」で合わせる。途中に1つ増えた・減ったとき（パネルの開け閉め）も、うしろの要素を作り直さない
const sig = n => n.nodeType === 1 ? n.nodeName + '.' + (n.getAttribute('class') || '') : '#' + n.nodeType;
function patchKids(a, b) {
  const A = [...a.childNodes], B = [...b.childNodes]; let j = 0;
  for (const nb of B) {
    const s = sig(nb), k = A.slice(j, j + 6).findIndex(x => sig(x) === s);
    if (k < 0) { a.insertBefore(nb, A[j] || null); continue; }  // 新しく増えた要素
    for (let d = 0; d < k; d++) A[j + d].remove();  // 間の、なくなった要素
    patchNode(A[j + k], nb); j += k + 1;
  }
  for (; j < A.length; j++) A[j].remove();
}
function patchNode(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  // 選ぶ欄の値は、子をそろえる前に読んでおく（新しく増えた option は b から a へ移るので、あとからは b で見つからない）
  const selV = a.nodeName === 'SELECT' ? (b.querySelector('option[selected]') || b.querySelector('option'))?.value : null;
  patchKids(a, b);
  // 選んだ値・入力の値は属性だけでは戻らないので、そろえる
  if (a.nodeName === 'SELECT' && selV != null && a.value !== selV) a.value = selV;
  if (a.nodeName === 'INPUT') { if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked'); else if (a !== document.activeElement && a.value !== (b.getAttribute('value') ?? '')) a.value = b.getAttribute('value') ?? ''; }
  if (a.nodeName === 'TEXTAREA' && a !== document.activeElement) a.value = b.textContent;
}
function paint(keepList) {
  const root = document.getElementById('calc-root');
  if (!root) return;
  const top = keepList ? document.getElementById('pk-list')?.scrollTop || 0 : 0;
  morph(root, calcInner());  // 丸ごと入れ替えると、押すたびに絵が読み直されてチカチカする（12/15 てちの指摘）。変わった所だけ書き換える
  if (keepList) { const l = document.getElementById('pk-list'); if (l) l.scrollTop = top; }
  save();
}
export const calcPaint = () => paint(false);
// 知識タブのほかの項目へ移ったとき（下から出る画面を閉じる）
export function calcLeave() { PK.open = false; INFO.open = false; }
const INFO = { open: false };

function on(a, el) {
  const i = +el.dataset.i, v = el.dataset.v ?? el.value;
  if (a === 'rel-eff') S.relEffOpen = !S.relEffOpen;  // 相対表の「遺物・付帯効果」をたたむ（12/12）
  if (a === 'view') { S.view = v; RS.open = null; }
  if (a === 'rel-info') RS.info = !RS.info;
  if (a === 'rel-char') RS.open = RS.open === v ? null : v;
  if (a === 'rel-close') RS.open = null;
  if (a === 'rel-reset') { S.relSw = {}; S.relFx = {}; RS.open = null; }  // 相対表のリセット（12/18 てち）：列ごとに選んだものを一度に戻す
  if (a === 'rel-sw-clear' && RS.open) { if (S.relSw) S.relSw[RS.open] = []; if (S.relFx) S.relFx[RS.open] = []; }
  if (a === 'rel-fx' && RS.open && EFF[v]) { const m = S.relFx || (S.relFx = {}), l = m[RS.open] || [], f = EFF[v].fid; m[RS.open] = l.includes(v) ? l.filter(x => x !== v) : [...l.filter(x => EFF[x]?.fid !== f), v]; }  // 同じ効果の段階は1つだけ
  if (a === 'rel-sw' && RS.open) { const m = S.relSw || (S.relSw = {}), l = m[RS.open] || []; m[RS.open] = l.includes(v) ? l.filter(x => x !== v) : [...l, v]; }
  if (a === 'cid') { S.cid = v; S.swaps = []; if (v !== 'executor' && S.wtype === YOTO) { S.wtype = '刀'; S.wname = null; S.atk = null; } }
  if (a === 'lv') S.lv = +v;
  if (a === 'swap') S.swaps = S.swaps.includes(v) ? S.swaps.filter(x => x !== v) : [...S.swaps, v];
  if (a === 'kind' && v === STAT) { S.relStat = true; RS.open = null; }
  else if (a === 'kind' && S.relStat && v === S.kind) S.relStat = false;
  else if (a === 'kind') { S.relStat = false; const by = S.effsBy || (S.effsBy = {}); by[S.kind] = S.effs; S.effs = by[v] || []; QP.name = null; S.kind = v; S.atk = null; S.atkWant = null; /* 遺物・付帯効果は技の種類ごとに覚える（12/12 てちの判断） */ if (v !== '武器' && v !== '戦技') { S.spell = spellList()[0]?.name; S.charge = false; S.rar = cats()[S.cat[v]]?.native || 'コモン'; } }
  if (a === 'wtype') { keepAtk(); S.wtype = v; S.wname = wList()[0]?.[0]; S.wrar = 0; }
  if (a === 'wname') { keepAtk(); S.wname = v; S.wrar = 0; }
  if (a === 'wrar') S.wrar = +v;
  if (a === 'two') { keepAtk(); S.two = !S.two; }
  if (a === 'atk') { S.atk = v; S.atkWant = null; }
  if (a === 'art') { S.art = v; S.atk = null; S.artVar = 0; }
  if (a === 'artVar') S.artVar = +v;
  if (a === 'relRar') S.relRar = v;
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
    if (k >= 0) S.effs.splice(k, 1); else S.effs.push({ id: v, n: 1, variant: defVariant(EFF[v], calc().sp) });
    return paint(true);
  }
  if (a === 'quick') quickToggle(v);
  if (a === 'qp-side') QP.side = v;
  if (a === 'qp-close') QP.name = null;
  if (a === 'qp-add' && EFF[v]) { S.effs.push({ id: v, n: 1, variant: defVariant(EFF[v], calc().sp) }); QP.name = null; }
  if (a === 'tier' && EFF[v]) S.effs[i].id = v;
  if (a === 'side' && S.effs[i]) {  // 表↔裏：同じ段階があればそれ、なければいちばん近い（高い）段階
    const m = EFF[S.effs[i].id], want = v === '1', l = sameName(m).filter(x => x.kind.includes('深') === want);
    const to = l.find(x => x.tier === m.tier) || l[l.length - 1]; if (to) S.effs[i].id = to.id; }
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
