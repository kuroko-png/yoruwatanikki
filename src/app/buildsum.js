// ビルドの合計（おたより 11/29・12/3）：プリセットの遺物から、Lv15 の最大HP・FP・スタミナ、能力値、攻撃の倍率をまとめる
// ビルドの編集画面を開いたときに app.js から読み込む（import()）。データはダメージ計算（試験版）と同じ src/data/calc.js
// 数値の出典：神攻略wiki「遺物効果」（最大HP上昇＝+100、深層は+10%、生命力+1あたりHP+20 など）。攻撃の倍率は calc.js と同じ（効果どうしはかけ算）
import { CALC as D } from '../data/calc.js';

const LV = 15;
const IDX = Object.fromEntries(D.stats.map((k, i) => [k, i]));
const STAT8 = ['生命力', '精神力', '持久力', '筋力', '技量', '知力', '信仰', '神秘'];
const PER = { 生命力: ['HP', 20], 精神力: ['FP', 5], 持久力: ['スタミナ', 2] };  // 能力値1あたりの増え方（キャラ・Lvによらない固定値）
const ATTR = ['物理', '魔力', '炎', '雷', '聖'];
const WHAT_LABEL = { 魔術攻撃力: '魔術', 祈祷攻撃力: '祈祷', '魔術・祈祷': '魔術・祈祷', 近接攻撃力: '近接攻撃', 戦技攻撃力: '戦技', 致命の一撃: '致命の一撃', ガードカウンター: 'ガードカウンター',
  通常攻撃の1段目: '通常攻撃の1段目', 祈祷のタメ: '祈祷のタメ', 魔術のタメ: '魔術のタメ', 射撃: '射撃', ジャンプ攻撃: 'ジャンプ攻撃', ダッシュ攻撃: 'ダッシュ攻撃', タメ攻撃: 'タメ攻撃',
  二刀攻撃: '二刀持ち', 両手持ち: '両手持ち', 連撃の最終: '連撃の最終', ローリング攻撃: 'ローリング攻撃' };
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
  const v = base.slice(), unk = new Set(), unkStat = new Set();  // unk＝値がまったくない入れ替え、unkStat＝能力値の変わる量だけ分からない
  const add = {}, mul = { HP: 1, FP: 1, スタミナ: 1 };  // 固定値で足す分・深層の割合（かけ算）
  const plus = (k, n) => { add[k] = (add[k] || 0) + n; };
  const attr = Object.fromEntries(ATTR.map(a => [a, 1])), other = new Map(), cond = [], skipped = [];
  const putOther = (key, x) => other.set(key, (other.get(key) || 1) * x);
  const once = new Set();  // 重ね掛けできない効果（同じ効果は1回だけ）
  let specials = 0;
  for (const r of [...p.normal, ...p.deep].filter(Boolean)) {
    if (r.special) { specials++; continue; }
    for (const id of [...(r.effects || []), ...(r.demerits || [])]) {
      const e = id && h.ALL_EFF[id]; if (!e) continue;
      const deep = id[0] === 'p', dem = id[0] === 'm', name = e.name, who = h.FAM[e.fid]?.charName;
      if (who && who !== h.charName) { skipped.push(name); continue; }
      // ---- 最大HP・FP・スタミナ、能力値 ----
      let m;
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
      if (/^【.+】.+(上昇|低下)$/.test(name) && name.includes('、')) {  // キャラ固有の能力値の入れ替え
        const key = Object.keys(D.swap[p.charId] || {}).find(k => k.split('／').includes(e.fid)), d = key && D.swap[p.charId][key].d[LV];
        if (!d) { unk.add(name); continue; }
        d.forEach((x, i) => { if (x == null) { if (name.includes(D.stats[i])) unkStat.add(D.stats[i]); } else v[i] += x; });  // null＝変わらない（名前にある能力値だけ「値なし」）
        continue;
      }
      // ---- 攻撃の倍率 ----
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
  const fin = k => Math.round((v[IDX[k]] + (add[k] || 0)) * mul[k]);
  const hp = fin('HP'), fp = fin('FP'), stam = fin('スタミナ');
  const tile = (k, val) => `<div><span>最大${k}</span><b>${num(val)}</b><small>遺物なし ${num(base[IDX[k]])}</small></div>`;
  const statRow = STAT8.map(s => { const d = v[IDX[s]] - base[IDX[s]]; return `<span class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${s.slice(0, 2)}<b>${v[IDX[s]]}</b></span>`; }).join('');
  const attrRow = ATTR.map(a => `<span class="${attr[a] > 1.0001 ? 'up' : ''}">${a}<b>${fx(attr[a])}</b></span>`).join('');
  const li = ([k, x]) => `<li><span>${esc(k)}</span><b>${esc(x)}</b></li>`;
  const notes = [specials ? '夜の王の遺物など、効果の決まった遺物の効果は入っていません' : '', unk.size ? `${[...unk].join('・')}は、Lv${LV}の値が wiki にないので入っていません` : '',
    unkStat.size ? `能力値の入れ替えで変わる${[...unkStat].join('・')}の量は wiki にないので、能力値の欄には入れていません（最大HP・FPには入っています）` : '',
    skipped.length ? `ほかの夜渡りだけの効果（${[...new Set(skipped)].join('・')}）は入れていません` : ''].filter(Boolean);
  const html = `<div class="bs">
    <div class="bs-tiles">${tile('HP', hp)}${tile('FP', fp)}${tile('スタミナ', stam)}</div>
    <div class="bs-h">能力値</div><div class="bs-row">${statRow}</div>
    <div class="bs-h">攻撃力の倍率（いつも乗るもの）</div><div class="bs-row attr">${attrRow}</div>
    ${other.size ? `<ul class="bs-list">${[...other].map(([k, x]) => li([k, fx(x)])).join('')}</ul>` : ''}
    ${cond.length ? `<div class="bs-h">条件つき</div><ul class="bs-list">${cond.map(li).join('')}</ul>` : ''}
    ${notes.map(n => `<p class="hint bs-note">${esc(n)}</p>`).join('')}</div>`;
  return { short: `HP ${num(hp)}・FP ${num(fp)}`, html };
}
export const BUILD_SUM_INFO = `夜渡りが Lv${LV} のときの値です（遺物なしの値は神攻略wiki「ステータス」、遺物の効果は「遺物効果」から）。最大HPは「生命力+1」ごとに+20、表の「最大HP上昇」は+100（重ね掛けできない）、深層の「最大HP上昇」は1つごとに+10%で計算しています。攻撃力の倍率は、属性ごとに、いつも乗る効果をかけ算したものです（武器・魔術の攻撃力そのものや、能力値が上がった分の伸びは入っていません）。条件つきの効果は、満たしたときの倍率を並べています。深層の効果を重ねたときの計算（かけ算）は推測です。`;
