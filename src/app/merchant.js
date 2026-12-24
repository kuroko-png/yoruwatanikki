// 知識タブ「商人」（12/18 おたより「商人のパターンが分かる機能」・12/22 おたより「レジェンド商人のラインナップと判別方法」）
// 12/22 てち「通常の商人はどこにでもいるので、そのパターンは要らない。必要なのは、通常の商人から商人村の品ぞろえを判明させることと、
// レジェンド商人の品ぞろえを確定させること。それ以外は不要」→ 通常の商人のいちばん高い武器（42,000）を表から押す → 商人村とレジェンド商人が出る
// 開いたときに knowledge.js から読み込む（import()）。画面は #shop-root の中だけを自分で書き換える
import { PATTERNS, VILLAGE_PATTERNS, VILLAGE_CONS, LEGEND_DETAIL } from '../data/merchants.js';
import { WEAPON_TYPES } from '../data/labels.js';
import { wantShort, wantGroupOf } from './wantnames.js';

let H;  // esc
export function initShop(helpers) { H = helpers; }
// help：「ここの使い方」を開いているか。初めての人には開いて見せ、自分で閉じたら次から閉じておく（12/22 てち「! だと見ない人は見ない」）
const HELP_KEY = 'yowatari-nikki-shop-help';
const helpOpen = () => { try { return localStorage.getItem(HELP_KEY) !== 'closed'; } catch { return true; } };
const S = { p: null, help: helpOpen(), fire: true, mode: 'rare', type: '', name: '', eff: '', pan: 'eff' };  // fire：火力付帯だけ表示（武器を選ぶたびに、最初はこちら。12/22 てち）。mode から後ろは逆引き（12/24）：mode＝rare 通常商人から／want 欲しい物から、type・name・eff＝欲しい武器種・武器・付帯、pan＝開いている選ぶ欄

const RARE_PRICE = '42,000';
const rareOf = p => PATTERNS[p].find(w => w[1] === RARE_PRICE)?.[0] || '';
const shieldOf = p => PATTERNS[p][5]?.[0] || '';  // 6つ目は盾（wiki の表の並び）
// 並べる順：同じ武器（シルリアの樹槍は 0・1・12 の3つ）を隣どうしに。同じ名前が複数あるものだけ、盾の名前も出して見分ける
const ORDER = PATTERNS.map((_, p) => p).sort((a, b) => PATTERNS.findIndex((_, p) => rareOf(p) === rareOf(a)) - PATTERNS.findIndex((_, p) => rareOf(p) === rareOf(b)) || a - b);
const nameHtml = p => `${e(rareOf(p))}${ORDER.filter(x => rareOf(x) === rareOf(p)).length > 1 ? `<small>＋${e(shieldOf(p))}</small>` : ''}`;
const e = t => H.esc(t);

// ---------- 商人村 ----------
// 深き夜が基本（12/22 てち「原則深きにコミットした表示」）：変異する武器は、変異後のいい効果2つを右に縦に並べ、武器名はその真ん中に置く。ほかは1行
// 名前の色でレア度（U 青・R 紫・L 金）。値段・戦技・デメリット・通常のときの値段と付帯は、押すと出る
const FIRE = /攻撃力上昇|強化/;  // 火力付帯：攻撃力上昇と「〇〇強化」（致命・射撃・タメ・連撃・魔術など）。商人村では文字を明るくする（12/22 てち）
const MAXCUT = /^HP最大時、カット率上昇/;  // 最大カット：火力ではないが、売っているかすぐ見たいもの（12/23 てち）。表にも最初の一覧にも入れる
const PICKUP = x => FIRE.test(x) || MAXCUT.test(x);
const TOP = /^(戦技攻撃力上昇|HP最大時、(攻撃力|カット率)上昇)/;  // 特に大事な火力付帯：文字を黄色に（12/22 てち）
const RL = { アンコモン: 'U', レア: 'R' };
const kv = (k, v, cls = '') => `<p${cls ? ` class="${cls}"` : ''}><span>${k}</span>${v}</p>`;
const eff = (x, hl) => `<small${hl && PICKUP(x) ? ` class="sw-fire${TOP.test(x) ? ' top' : ''}"` : ''}>${e(x)}</small>`;
const wRow = (r, n, effs, more, hl = false, hit = false) => `<li${hit ? ' class="hit"' : ''}><details class="shop-w r-${r}"><summary><span class="sw-l"><b>${e(n)}</b>${effs.length ? `<span class="sw-e">${effs.map(x => eff(x, hl)).join('')}</span>` : ''}</span></summary><div class="sw-more">${more}</div></details></li>`;
const effsOf = ([, , aff, deep]) => deep.length ? deep.slice(0, 2) : aff ? [aff] : [];  // 深き夜で付いているいい効果
const firesOf = w => effsOf(w).filter(PICKUP);  // 火力付帯と最大カット
// 武器を選ぶ表の列（12/22 てち「最/戦/祈/魔/致/他」→ 12/23「最攻・最カ」、致は「他」へ）：[見出し, 読み, 当てはまる付帯]。「魔術／祈祷強化」のように両方に効くものは、祈と魔の両方に数える。どれにも入らない火力付帯は「他」
const COLS = [['最攻', '最大時の攻撃力', /^HP最大時、攻撃力上昇/], ['最カ', '最大時のカット率', MAXCUT], ['戦', '戦技', /^戦技攻撃力上昇/], ['祈', '祈祷', /祈祷/], ['魔', '魔術', /魔術/], ['他', 'その他', null]];
// 火力でしぼったときの並び（12/22 てち「効果ごとの並びに」）：表の列と同じ 最攻→最カ→戦→祈→魔 のあと、「他」も同じ効果どうしを隣に
const ETC = ['致命', '両手持ち', '二刀持ち', '物理攻撃力', '属性攻撃力', '炎攻撃力', '雷攻撃力', '聖攻撃力', '魔力攻撃力', 'HP低下時', '射撃', 'タメ', 'ジャンプ', '連撃', '刺突カウンター', 'ガードカウンター'];
const rankOf = x => { if (!PICKUP(x)) return 99; const c = COLS.findIndex(k => k[2]?.test(x)); if (c >= 0) return c; const k = ETC.findIndex(t => x.startsWith(t)); return k < 0 ? 90 : 10 + k; };
const byRank = xs => [...xs].sort((a, b) => rankOf(a) - rankOf(b));  // 1本に2つ付くときは、並びの決め手になる付帯を上に
const wRank = w => Math.min(...effsOf(w).map(rankOf), 99);
// 数は武器の本数ではなく付帯の数（1本に2つ付くこともある）
const fireCounts = p => { const f = (VILLAGE_PATTERNS[p] || []).flatMap(firesOf); return COLS.map(([, , re]) => f.filter(x => re ? re.test(x) : !COLS.some(c => c[2]?.test(x))).length); };
const vRow = (w, hit) => { const [n, art, aff, deep, pr, dPr, rar, , uniq] = w; return wRow(RL[rar] || 'U', n, byRank(effsOf(w)),
  kv('値段', `${dPr || pr}${uniq ? '<small class="sw-tag">ユニーク</small>' : dPr ? '<small class="sw-tag">変異</small>' : ''}`) + (deep[2] ? kv('代償', e(deep[2]), 'sw-bad') : '') + (art ? kv('戦技', e(art)) : '')
  + (dPr ? kv('通常', `${pr}・${e(aff)}`, 'sw-norm') : ''), true, hit); };
function villageHtml(p) {
  const all = VILLAGE_PATTERNS[p] || [], fire = all.filter(w => firesOf(w).length), ws = S.fire ? fire : all;
  const hit = w => wanted(saleV(w));  // 逆引きから来たときは、欲しい物をいちばん上に
  const cons = S.fire ? [] : VILLAGE_CONS.filter(([a, b]) => p >= a && p <= b);
  return `<section class="card-sec shop-pat">
    <div class="sec-head shop-vhead"><h2>商人村</h2><button type="button" class="shop-fire" data-sa="fire">${S.fire ? '全てを表示' : '火力・最カだけ表示'}</button><button type="button" class="shop-chosen" data-sa="change" aria-label="通常商人のレア武器を選び直す"><span>${nameHtml(p)}</span></button></div>
    <ul class="shop-list shop-wl">${[...ws].sort((a, b) => hit(b) - hit(a) || (S.fire ? wRank(a) - wRank(b) : 0) || (b[6] === 'レア') - (a[6] === 'レア')).map(w => vRow(w, hit(w))).join('')}</ul>
    ${cons.length ? `<ul class="shop-list shop-wl shop-cons">${cons.map(([, , n, pr]) => wRow('C', n, [], kv('値段', pr))).join('')}</ul>` : ''}
  </section>`;
}

// ---------- 大空洞のレジェンド商人（組0〜6。通常の商人のパターン番号を7で割った余り） ----------
function legendHtml(p) {
  const g = p % 7;
  return `<section class="card-sec shop-pat shop-leg">
    <div class="sec-head"><h2>レジェンド商人</h2><span class="dim">大空洞</span></div>
    <ul class="shop-list shop-wl">${LEGEND_DETAIL[g].map(w => { const [n, art, aff] = w; return wRow('L', n, [aff], kv('値段', '98,000') + kv('戦技', e(art)), false, wanted(saleL(w))); }).join('')}</ul>
    <p class="hint shop-note">2日目から、まれに北東の霊鷹の近くに出ます。お知らせは出ないので、2日目の始めに地図のアイコンで確かめます。${g === 3 ? '<br>この組は wiki でもはっきりしていない所があります。' : ''}</p>
  </section>`;
}

// ---------- 逆引き（12/24 おたより「品ぞろえから逆引き。狙う武器や付帯があるとき用」）：欲しい武器・付帯 → どのレア武器のときに、商人村かレジェンド商人で買えるか ----------
// 付帯は商人村の表示と同じ（深き夜で付いているいい効果）。武器と付帯の両方を選んだら、1本で両方に当てはまる物だけ
const baseOf = x => x.replace(/[+-]\d+(\.\d+)?%?$/, ''), valOf = x => x.slice(baseOf(x).length);
const saleV = w => ({ n: w[0], type: w[7], r: RL[w[6]] || 'U', at: '商人村', effs: effsOf(w) }), saleL = ([n, , aff, type]) => ({ n, type, r: 'L', at: '大空洞', effs: [aff] });
const SALE = PATTERNS.map((_, p) => [...VILLAGE_PATTERNS[p].map(saleV), ...LEGEND_DETAIL[p % 7].map(saleL)]);
const BOTH = '魔術／祈祷強化';  // 魔術と祈祷の両方に効くので、「魔術強化」「祈祷強化」のどちらで探しても出す（選ぶ欄には出さない）
const effHit = (x, eff) => { const b = baseOf(x); return b === eff || (b === BOTH && (eff === '魔術強化' || eff === '祈祷強化')); };
const fits = (w, { type, name, eff }) => (!type || w.type === type) && (!name || w.n === name) && (!eff || w.effs.some(x => effHit(x, eff)));
const hasWant = () => !!(S.type || S.eff);
const wanted = w => S.mode === 'want' && hasWant() && fits(w, S);
const uniq = a => [...new Set(a)];
// 選べる物は、もう片方で選んだ物と両立するものだけ（押したら0件、をなくす）
const typesNow = () => uniq(SALE.flat().filter(w => fits(w, { eff: S.eff })).map(w => w.type)).sort((a, b) => WEAPON_TYPES.indexOf(a) - WEAPON_TYPES.indexOf(b));
const namesNow = () => uniq(SALE.flat().filter(w => fits(w, { type: S.type, eff: S.eff })).map(w => w.n)).sort((a, b) => a.localeCompare(b, 'ja'));
const effsNow = () => { const has = uniq(SALE.flat().filter(w => fits(w, { type: S.type, name: S.name })).flatMap(w => w.effs.map(baseOf))), all = has.includes(BOTH) ? uniq([...has.filter(x => x !== BOTH), '魔術強化', '祈祷強化']) : has;
  return ['火力', 'カット', 'ほか'].map(g => [g, all.filter(x => wantGroupOf(x) === g).sort((a, b) => rankOf(a) - rankOf(b) || a.localeCompare(b, 'ja'))]).filter(x => x[1].length); };
const chipsOf = (k, list, label = x => x) => `<div class="chips">${list.map(v => `<button type="button" class="chip small" data-sa="want" data-k="${k}" data-v="${e(v)}" aria-pressed="${S[k] === v}">${e(label(v))}</button>`).join('')}</div>`;
const pill = (k, base, now) => `<div class="sf-pill ${now ? 'on' : ''}"><button type="button" data-sa="pan" data-v="${k}" aria-expanded="${S.pan === k}"><small>${base}</small><span>${e(now || '選ぶ')}</span><i class="chev" aria-hidden="true"></i></button>${now ? `<button type="button" class="sf-x" data-sa="unwant" data-v="${k}" aria-label="${base}を外す">×</button>` : ''}</div>`;
function panHtml() {
  if (S.pan === 'type') return `<div class="sf-pan">${chipsOf('type', typesNow())}${S.type ? `<p class="sf-h">${e(S.type)}の名前（選ばなくてもOK）</p>${chipsOf('name', namesNow())}` : ''}</div>`;
  if (S.pan === 'eff') return `<div class="sf-pan">${effsNow().map(([g, xs]) => g === 'ほか' && !S.type ? `<details class="sf-etc" ${xs.includes(S.eff) ? 'open' : ''}><summary>ほかの付帯（${xs.length}）<span class="chev"></span></summary>${chipsOf('eff', xs, wantShort)}</details>` : `<p class="sf-h">${g}</p>${chipsOf('eff', xs, wantShort)}`).join('')}</div>`;
  return '';
}
const hitHtml = w => { const xs = S.eff ? w.effs.filter(x => effHit(x, S.eff)).map(valOf).filter(Boolean) : w.effs;
  return `<span class="sf-hit r-${w.r}"><b>${e(w.n)}</b><small>${S.eff ? [w.at, ...xs].map(e).join(' ') : `${w.at}${xs.map(x => `<br>${e(x)}`).join('')}`}</small></span>`; };
function wantHtml() {
  const rows = hasWant() ? ORDER.map(p => [p, SALE[p].filter(wanted)]).filter(x => x[1].length) : [];
  return `<div class="sf-pills">${pill('type', '武器', S.name || S.type)}${pill('eff', '付帯', S.eff && wantShort(S.eff))}</div>${panHtml()}
    ${hasWant() ? `<p class="shop-ask sf-sum">21通りのうち <b>${rows.length}通り</b>で買えます</p>
    <div class="shop-tbl"><div class="shop-row sf-row shop-th" aria-hidden="true"><span>通常商人のレア武器</span><span>買える物</span></div>
    <div id="shop-rows">${rows.map(([p, ws]) => `<button type="button" class="shop-row sf-row" data-sa="pick" data-v="${p}"><b>${nameHtml(p)}</b><span class="sf-hits">${ws.map(hitHtml).join('')}</span></button>`).join('')}</div></div>` : ''}`;
}

// ---------- 武器を選ぶ表（12/22 てち：武器ボタンとパターン一覧を1つに）：1行＝いちばん高い武器と、商人村の火力付帯の種類ごとの数。0は「・」 ----------
const rowsHtml = () => ORDER.map(p => { const c = fireCounts(p);
  return `<button type="button" class="shop-row" data-sa="pick" data-v="${p}"><b>${nameHtml(p)}</b>${COLS.map(([, t], i) => `<span class="${c[i] ? i < 3 ? 'sum' : '' : 'zero'}" aria-label="${t} ${c[i]}">${c[i] || '・'}</span>`).join('')}</button>`; }).join('');
export function shopInner() {
  if (S.p != null) return `<div id="shop-pat">${villageHtml(S.p) + legendHtml(S.p)}</div>`;  // 選んだあとは結果だけ
  return `<section class="card-sec shop-find">
    <div class="sec-head"><h2>村、レジェンド商人</h2><button type="button" class="shop-helpbtn" data-sa="help" aria-expanded="${S.help}">ここの使い方<span class="chev"></span></button></div>
    ${S.help ? `<div class="shop-helpbody"><p class="lead">通常商人を見るだけで、<wbr>商人村とレジェンド商人が<wbr>何を売っているか分かります。</p>
      <ol><li>通常商人のレア武器を見る</li><li>下の表で、<wbr>同じ武器をタップ</li><li>両方の品ぞろえが出る</li></ol>
      <p class="tip">タップしなくても、<wbr>表の数字を見るだけで<wbr>商人村で売っているか分かります。</p>
      <dl><dt>表の数字</dt><dd>商人村で買える付帯の数<br>「・」は売っていない<br><i>最攻＝HP最大時、攻撃力上昇</i><i>最カ＝HP最大時、カット率上昇</i><i>戦＝戦技</i><i>祈＝祈祷</i><i>魔＝魔術</i></dd>
      <dt>商人村</dt><dd>最初は火力付帯と最カの武器だけ<br>深き夜の付帯と値段で表示<br>武器をタップすると<wbr>値段や戦技が出る</dd>
      <dt>欲しい物から</dt><dd>欲しい武器や付帯を選ぶと、<wbr>どのレア武器なら買えるか分かる</dd>
      <dt>付帯の色</dt><dd><b class="l">最攻・最カ・戦技</b><b>ほかの火力</b></dd>
      <dt>名前の色</dt><dd><b class="u">アンコモン</b><b class="r">レア</b><b class="l">レジェンド</b></dd></dl>
      <p class="src">出典：神攻略wiki「ショップ」「村」「大空洞」</p></div>` : ''}
    <div class="seg scope-seg shop-mode">${[['rare', '通常商人から'], ['want', '欲しい物から']].map(([v, l]) => `<button type="button" data-sa="mode" data-v="${v}" aria-pressed="${S.mode === v}">${l}</button>`).join('')}</div>
    ${S.mode === 'want' ? wantHtml() : `<p class="shop-ask">通常商人の販売してるレア武器をタップ！</p>
    <div class="shop-tbl"><div class="shop-row shop-th" aria-hidden="true"><span></span>${COLS.map(([t]) => `<span>${t}</span>`).join('')}</div>
    <div id="shop-rows">${rowsHtml()}</div></div>`}
  </section>`;
}

const paint = () => { const r = document.getElementById('shop-root'); if (r) r.innerHTML = shopInner(); };
const toTop = () => document.getElementById('shop-root')?.scrollIntoView({ block: 'start' });  // 上の帯の高さとくぼみの分は style.css の #shop-root で空ける
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-sa]'); if (!t || !t.closest('#shop-root')) return;
  const a = t.dataset.sa, v = t.dataset.v;
  if (a === 'help') { S.help = !S.help; try { localStorage.setItem(HELP_KEY, S.help ? 'open' : 'closed'); } catch { /* 覚えられなくても開け閉めはできる */ } }
  if (a === 'fire') S.fire = !S.fire;
  if (a === 'pick') { S.p = +v; S.fire = !VILLAGE_PATTERNS[S.p].some(w => wanted(saleV(w)) && !firesOf(w).length); }  // 逆引きの当たりが火力でも最カでもないときは、隠れないように全部を出す
  if (a === 'mode') S.mode = v;
  if (a === 'pan') S.pan = S.pan === v ? '' : v;
  if (a === 'want') { const k = t.dataset.k, on = S[k] === v; S[k] = on ? '' : v; if (k === 'type') S.name = ''; if (k !== 'type' && !on) S.pan = ''; }  // 武器種は、続けて名前も選べるように開いたまま
  if (a === 'unwant') { if (v === 'type') S.type = S.name = ''; else S.eff = ''; if (!hasWant()) S.pan = v; }
  if (a === 'change') S.p = null;  // 商人村の横の武器名：押すと選び直し（12/22 てち）
  paint();
  if (a === 'pick' || a === 'change' || (a === 'want' && !S.pan)) toTop();
});
