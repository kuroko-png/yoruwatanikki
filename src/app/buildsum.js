// ビルドの合計（おたより 11/29・12/3）：プリセットの遺物から、Lv15 の最大HP・FP・スタミナ、能力値、攻撃の倍率をまとめる
// ビルドの編集画面を開いたときに app.js から読み込む（import()）。データはダメージ計算（試験版）と同じ src/data/calc.js
// 数値の出典：神攻略wiki「遺物効果」（最大HP上昇＝+100、深層は+10%、生命力+1あたりHP+20 など）。攻撃の倍率は calc.js と同じ（効果どうしはかけ算）
import { CALC as D } from '../data/calc.js';

const LV = 15;
const IDX = Object.fromEntries(D.stats.map((k, i) => [k, i]));
const STAT8 = ['生命力', '精神力', '持久力', '筋力', '技量', '知力', '信仰', '神秘'];
const PER = { 生命力: ['HP', 20], 精神力: ['FP', 5], 持久力: ['スタミナ', 2] };  // 能力値1あたりの増え方（キャラ・Lvによらない固定値）
// 能力値の入れ替えの遺物：データ（calc.js の swap）には HP・FP・スタミナの差はあるが、生命力・精神力・持久力の差がない（null）。1あたりの増え方は決まっているので、そこから戻す
// （12/29 おたより。神攻略wiki「遺物効果」の Lv15 の値〔レディ：生命力+3・精神力-14 など〕と、20個とも同じになることを確かめた）
export const swapVital = (d, i) => { const p = PER[D.stats[i]]; return p ? (d[IDX[p[0]]] || 0) / p[1] : 0; };
const ATTR = ['物理', '魔力', '炎', '雷', '聖'];
// 状態異常耐性（12/6 管理人）：素の値（BASE_RES）に、遺物で増えた・減った分を足す。
// 値は図鑑（神攻略wiki「遺物効果」）：表の「○○耐性上昇」1つにつき+75（重ね掛けできる・足し算）、深層は +0 で+75・+1 で+110、デメリット「すべての状態異常耐性低下」は-80
const RES = ['毒', '腐敗', '出血', '冷気', '睡眠', '発狂', '抗死'], RES_LABEL = { 抗死: '死' };
// 夜渡りの素の値（12/6 管理人：神攻略wiki 以外も使ってよい、と例外）。出典：eldenring.wiki.gg「Nightreign:Nightfarers」の比較表（2026-01-15 版を 2026-12-06 に確認）。
// レベルは書いていない（神攻略wiki「ステータス」に、カット率はレベル1と15で変わらない、とある）。カット率は、神攻略wiki の有志の検証（夜渡りどうしの差）とおおむね合う。
// 学者・葬儀屋の冷気・睡眠・発狂は、ほかの8人と並び方が違う（毒＝腐敗・出血＝冷気・睡眠＝発狂でない）。12/21 に同じ比較表（2026-12-06 版）を見直し、10人とも全部の値が同じだったので、このままでよい（12/21 てち「海外wiki参照で」）
// BASE_CUT：カット率（％）物理〔標準〕・魔力・炎・雷・聖。遺物のカット率とはかけ算で重ねる
const BASE_CUT = { wylder: [19, 19, 19, 20, 17], guardian: [28, 27, 23, 24, 25], ironeye: [19, 19, 14, 20, 17], duchess: [19, 28, 22, 22, 23], raider: [24, 14, 24, 15, 17],
  revenant: [14, 28, 29, 29, 20], recluse: [14, 29, 24, 25, 25], executor: [24, 14, 19, 15, 22], scholar: [19, 27, 25, 24, 9], undertaker: [18, 20, 17, 20, 26] };
// BASE_RES：状態異常耐性 毒・腐敗・出血・冷気・睡眠・発狂・死（RES の順）。遺物の分は足し算
const BASE_RES = { wylder: [102, 102, 95, 95, 59, 59, 59], guardian: [112, 112, 85, 85, 69, 69, 59], ironeye: [112, 112, 85, 85, 69, 69, 59], duchess: [102, 102, 85, 85, 69, 69, 59],
  raider: [102, 102, 95, 95, 49, 49, 59], revenant: [112, 112, 85, 85, 69, 69, 69], recluse: [112, 112, 85, 85, 69, 69, 59], executor: [92, 92, 105, 105, 49, 49, 69],
  scholar: [102, 102, 85, 59, 85, 69, 69], undertaker: [102, 102, 85, 79, 95, 49, 59] };
// BASE_POISE：強靭度。遺物の「強靭度+1〜3」は +5%/+10%/+15%（神攻略wiki「遺物効果」。重ね掛けできる・足し算）
const BASE_POISE = { guardian: 120, raider: 120 }, POISE_PCT = [0, 5, 10, 15];
const WHAT_LABEL = { 魔術攻撃力: '魔術', 祈祷攻撃力: '祈祷', '魔術・祈祷': '魔術・祈祷', 近接攻撃力: '近接攻撃', 戦技攻撃力: '戦技', 致命の一撃: '致命の一撃', ガードカウンター: 'ガードカウンター',
  通常攻撃の1段目: '通常攻撃の1段目', 祈祷のタメ: '祈祷のタメ', 魔術のタメ: '魔術のタメ', 射撃: '射撃', ジャンプ攻撃: 'ジャンプ攻撃', ダッシュ攻撃: 'ダッシュ攻撃', タメ攻撃: 'タメ攻撃',
  二刀攻撃: '二刀持ち', 両手持ち: '両手持ち', 連撃の最終: '連撃の最終', ローリング攻撃: 'ローリング攻撃' };
// カット率（12/4 おたより 11/29）：wiki「遺物効果」の値（％）。深層は +0/+1/+2 の順（null＝その段階なし）。炎・雷・聖は wiki に値がない
// 効果どうしはかけ算（受けるダメージ ×(1-0.1)×(1-0.13) の形。wiki の説明のとおり）
const CUT_N = { 物理: 8, 魔力: 10 }, CUT_D = { 物理: [null, 10, 13], 属性: [7, 12, 14], 魔力: [10, 16, 18] };
const CUT_COND = { 'HP低下時、カット率上昇': '全属性 +15%（HP40%未満）', 'ダメージで吹き飛ばされた時、強靭度とカット率上昇': '強靭度・カット率 +20%（20秒）',
  '聖杯瓶使用時、カット率低下': 'カット率 -45%（聖杯瓶を飲む間）', '回避直後、カット率低下': 'カット率 -45%（回避の間）', '回避連続時、カット率低下': 'カット率 -35%（3回以上の連続回避・15秒）' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = n => Math.round(n).toLocaleString('ja-JP');
const fx = x => `×${(Math.round(x * 1000) / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`;
const factor = v => (v < 2 ? v : 1 + v / 100);  // 2未満は倍率そのもの（1.16倍など）、それ以外は％
// 遺物の効果（日記の id）→ 計算のデータの効果
function calcEff(e) {
  const list = D.effects.filter(x => x.fid === e.fid && x.src !== '付帯');
  if (list.length <= 1) return list[0];
  return list.find(x => x.tier === `+${e.lv}`) || list.find(x => !x.tier);
}

// p＝プリセット、h＝{ ALL_EFF, FAM, charName }
export function buildSum(p, h) {
  const base = (D.base[p.charId] || {})[LV];
  if (!base) return null;
  const v = base.slice(), unk = new Set();  // unk＝値がまったくない入れ替え
  const add = {}, mul = { HP: 1, FP: 1, スタミナ: 1 };  // 固定値で足す分・深層の割合（かけ算）
  const plus = (k, n) => { add[k] = (add[k] || 0) + n; };
  const attr = Object.fromEntries(ATTR.map(a => [a, 1])), other = new Map(), cond = [], skipped = [];
  const otherN = new Map();  // 同じ効果を何個積んでいるか（12/6 管理人：「獣の祈祷を強化 × 6」のように出す）
  const putOther = (key, x) => { other.set(key, (other.get(key) || 1) * x); otherN.set(key, (otherN.get(key) || 0) + 1); };
  const once = new Set();  // 重ね掛けできない効果（同じ効果は1回だけ）
  const bc = BASE_CUT[p.charId], cut = Object.fromEntries(ATTR.map((a, i) => [a, 1 - (bc ? bc[i] : 0) / 100])), cutUnk = new Set();  // 基礎カット率から始める（12/6 管理人）  // cut＝受けるダメージの倍率（1＝カットなし）
  const br = BASE_RES[p.charId] || RES.map(() => 0), res = Object.fromEntries(RES.map((k, i) => [k, br[i]])), res0 = { ...res };
  let poisePct = 0;
  const specials = new Set();  // 効果の決まった遺物の、計算に入れられなかった効果
  let harm = 0;  // ハルモニアの遺物の「近接攻撃力上昇」の数（ふつうの 5% と違い 6%。2つで足し算＝×1.12。calc.js の hm1 と同じ。12/23）
  for (const r of [...p.normal, ...p.deep].filter(Boolean)) {
    // 効果の決まった遺物（夜の王の遺物など）：ふつうの遺物と同じ名前の効果は同じものとして入れる（12/8 おたより：マリスの遺物の最大HP上昇）
    let ids = [...(r.effects || []), ...(r.demerits || [])];
    if (r.special) {
      const sp = h.SPECIAL?.[r.special];
      ids = (sp?.effects || []).map(n => { const id = h.NAME_N?.[n]; if (!id) specials.add(n); return id; });
    }
    for (const id of ids) {
      const e = id && h.ALL_EFF[id]; if (!e) continue;
      const deep = id[0] === 'p', dem = id[0] === 'm', name = e.name, who = h.FAM[e.fid]?.charName;
      if (who && who !== h.charName) { skipped.push(name); continue; }
      // ---- 状態異常耐性 ----
      let m;
      if ((m = name.match(/^(毒|腐敗|出血|冷気|睡眠|発狂|抗死)耐性上昇(?:\+(\d))?$/))) { res[m[1]] += deep && +(m[2] || 0) >= 1 ? 110 : 75; continue; }
      if (name === 'すべての状態異常耐性低下') { RES.forEach(k => { res[k] -= 80; }); continue; }
      if ((m = name.match(/^強靭度\s?\+(\d)$/))) { poisePct += POISE_PCT[+m[1]] || 0; continue; }  // 強靭度（12/6）
      // ---- 最大HP・FP・スタミナ、能力値 ----
      if ((m = name.match(/^(生命力|精神力|持久力|筋力|技量|知力|信仰|神秘)\+(\d)$/))) { v[IDX[m[1]]] += +m[2]; if (PER[m[1]]) plus(PER[m[1]][0], PER[m[1]][1] * m[2]); continue; }
      if (dem && (m = name.match(/^(.+)と(.+)が低下$/))) { for (const s of [m[1], m[2]]) { v[IDX[s]] -= 3; if (PER[s]) plus(PER[s][0], -PER[s][1] * 3); } continue; }
      const stat = { 最大HP上昇: ['HP', 100, 10], 最大FP上昇: ['FP', 25, 15], 最大スタミナ上昇: ['スタミナ', 10, 12] }[name];
      if (stat) { if (deep) mul[stat[0]] *= 1 + stat[2] / 100; else if (!once.has(name)) { once.add(name); plus(stat[0], stat[1]); } continue; }
      if (/^.+の武器種を3つ以上装備していると最大(HP|FP)上昇$/.test(name)) { const hp = name.endsWith('HP上昇'); cond.push([name, hp ? '最大HP +200' : '最大FP +50']); continue; }
      if (name === '大教会の強敵を倒す度、最大HP上昇') { cond.push([name, '1体ごとに最大HP +5%']); continue; }
      if (name === '魔術師塔の仕掛けが解除される度、最大FP上昇') { cond.push([name, '1か所ごとに最大FP ×1.18']); continue; }
      if (name === '【隠者】アーツ発動時、最大HP上昇') { cond.push([name, '最大HP ×1.5（30秒）']); continue; }
      if (name === '瀕死時、最大HP低下') { cond.push([name, '救助後60秒、最大HP -25%']); continue; }
      if (name === 'HP最大未満時、攻撃力低下') { cond.push([name, '与ダメージ ×0.9（HP85%以下）']); continue; }
      if (/^【.+】(生命力|精神力|持久力|筋力|技量|知力|信仰|神秘)[^、]*上昇、[^、]+低下$/.test(name)) {  // キャラ固有の能力値の入れ替え（【執行者】スキル中の攻撃力上昇、攻撃時にカット率低下 は違う。12/29）
        const key = Object.keys(D.swap[p.charId] || {}).find(k => k.split('／').includes(e.fid)), d = key && D.swap[p.charId][key].d[LV];
        if (!d) { unk.add(name); continue; }
        d.forEach((x, i) => { v[i] += x ?? swapVital(d, i); });
        continue;
      }
      // ---- カット率 ----
      if (CUT_COND[name]) { cond.push([name, CUT_COND[name]]); continue; }
      if ((m = name.match(/^(物理|魔力|炎|雷|聖|属性)カット率上昇(?:\+(\d))?$/))) {
        const pc = deep ? CUT_D[m[1]]?.[e.lv || 0] : CUT_N[m[1]];
        if (pc == null) { cutUnk.add(name); continue; }
        if (!deep && once.has(name)) continue; if (!deep) once.add(name);
        for (const a of m[1] === '属性' ? ATTR.slice(1) : [m[1]]) cut[a] *= 1 - pc / 100;
        continue;
      }
      // ---- 攻撃の倍率 ----
      if (r.special && name === '近接攻撃力上昇' && h.SPECIAL?.[r.special]?.who === 'harmonia') { harm++; continue; }
      const c = calcEff(e);
      if (!c || c.what === '能力値') continue;
      const x = factor(c.v), label = name;
      const stack = c.stack !== 'できない' || !once.has(c.fid); once.add(c.fid);
      if (!stack) continue;
      if (c.cond !== '常時' || c.kill) { cond.push([label, `${fx(x)}${c.kill ? '（1回ごと）' : ''}${c.cond && c.cond !== '常時' ? `（${c.cond}）` : ''}`]); continue; }
      const a = c.what.replace('攻撃力', '');
      if (ATTR.includes(a)) attr[a] *= x;
      else if (c.what === '属性攻撃力') ATTR.slice(1).forEach(k => { attr[k] *= x; });
      else if (c.name.includes('○○') || c.what === '攻撃力（全体）') putOther(e.variant ? c.name.replace('○○', e.variant) : c.name, x);
      else putOther(WHAT_LABEL[c.what] || c.what, x);
    }
  }
  if (harm) { other.set('近接攻撃', (other.get('近接攻撃') || 1) * (1 + .06 * harm)); otherN.set('近接攻撃', (otherN.get('近接攻撃') || 0) + harm); }
  const fin = k => Math.round((v[IDX[k]] + (add[k] || 0)) * mul[k]);
  const hp = fin('HP'), fp = fin('FP'), stam = fin('スタミナ');
  // 最大HP・FP・スタミナ：押すと「初期○○」（遺物なしの値）に切り替わる（12/6 管理人。切り替えは app.js の bsTile）
  const tile = (k, val) => `<button class="bs-tile" data-act="bsTile" aria-pressed="false"><span class="now"><span>最大${k}</span><b>${num(val)}</b></span><span class="base" hidden><span>初期${k}</span><b>${num(base[IDX[k]])}</b></span></button>`;
  const statRow = STAT8.map(s => { const d = v[IDX[s]] - base[IDX[s]]; return `<span class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${s.slice(0, 2)}<b>${v[IDX[s]]}</b></span>`; }).join('');
  const fx2 = x => `×${(Math.round(x * 1000) / 1000).toFixed(3).replace(/0$/, '')}`;  // 攻撃倍率は小数2けた以上（基礎は ×1.00。12/6 管理人）
  const attrRow = ATTR.map(a => `<span class="${attr[a] > 1.0001 ? 'up' : ''}">${a}攻撃<b>${fx2(attr[a])}</b></span>`).join('');
  const anyCut = ATTR.some(a => cut[a] < 0.9999);
  const cutRow = ATTR.map((a, i) => `<span class="${cut[a] < 1 - (bc ? bc[i] : 0) / 100 - 0.0001 ? 'up' : cut[a] > 1 - (bc ? bc[i] : 0) / 100 + 0.0001 ? 'down' : ''}">${a}カット<b>${Math.round((1 - cut[a]) * 1000) / 10}%</b></span>`).join('');
  RES.forEach(k => { res[k] = Math.max(1, res[k]); });  // 状態異常耐性は1より下にしない（12/6 管理人）
  const resRow = RES.map(k => `<span class="${res[k] > res0[k] ? 'up' : res[k] < res0[k] ? 'down' : ''}">${RES_LABEL[k] || k}耐性<b>${res[k]}</b></span>`).join('');
  const ups = upList(attr, other);  // 「致命」を下で一覧から外す前に
  // 攻撃の右に「致命」（致命の一撃の倍率）、カットの右に「強靭」（強靭度）を足す（12/6 管理人）。致命はその下の一覧からは外す
  const crit = other.get('致命の一撃') || 1; other.delete('致命の一撃');
  const poise0 = BASE_POISE[p.charId] || 40, poise = Math.round(poise0 * (1 + poisePct / 100));
  const critCell = `<span class="${crit > 1.0001 ? 'up' : ''}">致命<b>${fx2(crit)}</b></span>`, poiseCell = `<span class="${poise > poise0 ? 'up' : ''}">強靭<b>${poise}</b></span>`;
  const li = ([k, x, n]) => `<li><span>${esc(k)}${n > 1 ? `<i class="bs-n">× ${n}</i>` : ''}</span><b>${esc(x)}</b></li>`;
  // 条件つきも、同じ効果を重ねていれば1行にまとめて個数を出す
  const condN = []; cond.forEach(([k, x]) => { const hit = condN.find(c => c[0] === k && c[1] === x); if (hit) hit[2]++; else condN.push([k, x, 1]); });
  const notes = [specials.size ? `効果の決まった遺物の${[...specials].join('・')}は入っていません` : '', unk.size ? `${[...unk].join('・')}は、Lv${LV}の値が wiki にないので入っていません` : '',
    cutUnk.size ? `${[...cutUnk].join('・')}は、カット率の値が wiki にないので入っていません` : '',
    skipped.length ? `ほかの夜渡りだけの効果（${[...new Set(skipped)].join('・')}）は入れていません` : ''].filter(Boolean);
  const html = `<div class="bs">
    <div class="bs-tiles">${tile('HP', hp)}${tile('FP', fp)}${tile('スタミナ', stam)}</div>
    <div class="bs-row stats1">${statRow}</div>
    <div class="bs-row attr6">${attrRow}${critCell}</div>
    ${other.size ? `<ul class="bs-list">${[...other].map(([k, x]) => li([k, fx(x), otherN.get(k)])).join('')}</ul>` : ''}
    <div class="bs-row attr6">${cutRow}${poiseCell}</div>
    <div class="bs-row res7">${resRow}</div>
    ${condN.length ? `<div class="bs-h">条件つき</div><ul class="bs-list">${condN.map(li).join('')}</ul>` : ''}
    ${notes.map(n => `<p class="hint bs-note">${esc(n)}</p>`).join('')}</div>`;
  // num：ほかのビルドと比べるための数字（12/23。builds.js）。phys・elem＝最大HP ÷ 受けるダメージの倍率（属性は4つの平均）
  return { html, num: { hp, fp, stam, phys: hp / cut.物理, elem: hp / (ATTR.slice(1).reduce((a, k) => a + cut[k], 0) / 4), ups } };
}
// 伸びる攻撃（12/23）：いつでも効く効果だけを、その攻撃に乗るものどうしかけた倍率。[名前, 倍率] を大きい順に
// 乗る・乗らないは calc.js と同じ：近接攻撃力は近接武器の戦技にも乗る／両手持ちは戦技に乗らない。武器は物理として数える（武器の属性はビルドでは決まらないため）
const SYS_EL = { 黄金律原理主義: '聖', 狂い火: '炎', 巨人の火: '炎', 獣: '物理', 王都古竜信仰: '雷', 神狩り: '炎', 輝剣: '魔力', 石掘り: '魔力', カーリアの剣: '魔力', 不可視: '魔力', 結晶人: '魔力', 茨: '魔力' };  // 竜餐・重力は属性がまざるので、属性の分は入れない
const BOWS = ['弓', '大弓', 'クロスボウ', 'バリスタ'];
const MOVES = ['通常攻撃の1段目', 'ジャンプ攻撃', 'ダッシュ攻撃', 'タメ攻撃', 'ローリング攻撃', '二刀持ち', '両手持ち', '連撃の最終'];
function upList(attr, other) {
  const o = k => other.get(k) || 1, melee = attr.物理 * o('近接攻撃'), shot = attr.物理 * o('射撃'), out = [], els = new Set();
  const spell = o('魔術・祈祷');
  for (const [k, x] of other) {
    let m;
    if ((m = k.match(/^(.+)の(魔術|祈祷)を強化$/))) { const el = SYS_EL[m[1]]; if (el) els.add(el); out.push([`${m[1]}の${m[2]}`, x * o(m[2]) * spell * (el ? attr[el] : 1)]); }
    else if ((m = k.match(/^(.+)の攻撃力上昇$/))) out.push(/投擲|アイテム/.test(m[1]) ? [m[1], x] : [`${m[1]}の攻撃`, x * (BOWS.includes(m[1]) ? shot : melee)]);
    else if (k === '戦技') out.push(['近接武器の戦技', x * melee]);
    else if (MOVES.includes(k)) out.push([k, x * melee]);
    else if (k === '射撃') out.push(['射撃', shot]);
    else if (k === '致命の一撃' || k === 'ガードカウンター') out.push([k, x]);
    else if (k === '魔術' || k === '祈祷') out.push([`${k}ぜんぶ`, x * spell]);
    else if (k === '魔術のタメ' || k === '祈祷のタメ') out.push([`ためた${k.slice(0, 2)}`, x * o(k.slice(0, 2)) * spell]);
  }
  if (melee > 1.0001) out.push([o('近接攻撃') > 1 ? '近接攻撃' : '物理の攻撃', melee]);
  const all4 = ATTR.slice(1).every(a => attr[a] > 1.0001 && Math.abs(attr[a] - attr.魔力) < .0001);
  if (all4) out.push(['属性の攻撃', attr.魔力]); else ATTR.slice(1).forEach(a => { if (attr[a] > 1.0001 && !els.has(a)) out.push([`${a}の攻撃`, attr[a]]); });
  return out.filter(x => x[1] > 1.0001).sort((a, b) => b[1] - a[1]);
}
// 「!」の中（12/6 管理人）：レベルと、ステータスの参照元。1＝神攻略wiki（素のHP・FP・スタミナ・能力値、遺物の効果）、2＝eldenring.wiki.gg（素のカット率・状態異常耐性・強靭度）
const SRC_LINK = (href, label) => `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
export const BUILD_SUM_INFO = `Lv${LV} のときの値を表示しています。<br>ステータス参照元1：${SRC_LINK('https://kamikouryaku.net/nightreign_eldenring/?%E3%82%B9%E3%83%86%E3%83%BC%E3%82%BF%E3%82%B9', '神攻略wiki「ステータス」')}<br>ステータス参照元2：${SRC_LINK('https://eldenring.wiki.gg/wiki/Nightreign:Nightfarers', 'eldenring.wiki.gg「Nightfarers」')}`;
