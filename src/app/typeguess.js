// 型を入れていない公開ビルドの型を、中身から決める（12/23 てち「型無しってオートで判断できないかな？」）
// 使うもの：ビルド名・選んだ武器種・遺物の効果の名前。型まで決めきれないときは「近接か遠距離か」だけ、それも怪しければ null（むりに決めない）
// 決まりは、型が入っている公開ビルド433件で答え合わせをして、よく当たるものだけ残した。右の数字は「当たり／出た数」
//   得意武器だから・系統の強化が1つだけ・毒の遺物が多いから、は外れが多かったので使わない（12/55・2/28・13/35）
import { SPEC_SORC, SPEC_INC, WEAPON_TYPES } from '../data/labels.js';
import { FAV_WEAPONS } from '../data/characters.js';

const NOT_MAIN = ['小盾', '中盾', '大盾', '杖', '聖印', '松明', 'その他', 'なんでも'], BOWS = ['弓', '大弓', 'クロスボウ', 'バリスタ'];
const WEAPONS = WEAPON_TYPES.filter(w => !NOT_MAIN.includes(w)).sort((a, b) => b.length - a.length);  // 「大剣」より先に「特大剣」を見る
// いちばん多いもの（min 個以上。同じ数で並んだら決めない）
const top = (list, pick, min) => { const c = {}; list.forEach(x => { const k = pick(x); if (k) c[k] = (c[k] || 0) + 1; });
  const r = Object.entries(c).sort((a, b) => b[1] - a[1]); return r[0] && r[0][1] >= min && r[0][1] > (r[1]?.[1] || 0) ? r[0][0] : ''; };
// 名前に入っている武器種（1種類だけのとき）
const weaponIn = text => { let t = text; const hit = []; WEAPONS.forEach(w => { if (w.length > 1 && t.includes(w)) { hit.push(w); t = t.split(w).join('　'); } }); return hit.length === 1 ? hit[0] : ''; };
const specOf = e => { const m = e.match(/^(.+)の(?:魔術|祈祷)を強化/); return m && [...SPEC_SORC, ...SPEC_INC].includes(m[1]) ? m[1] : ''; };
const weaponOf = e => { const m = e.match(/^(.+)の攻撃力上昇/) || e.match(/^(.+)の武器種を3つ以上装備/) || e.match(/^潜在する力から、(.+)を見つけやすくなる/); return m && WEAPONS.includes(m[1]) ? m[1] : ''; };

// p：読んだビルド、effs：遺物の効果の名前。答え：{ style, spec, weaponTypes }（型まで）／{ side: 'melee' か 'bow' }（分け方だけ）／null
export function guessType(p, effs) {
  const fav = FAV_WEAPONS[p.charId] || [], name = p.name || '', eye = p.charId === 'ironeye';
  const st = (style, o) => ({ style, spec: [], weaponTypes: [], ...o }), weapon = w => st('m_weapon', { weaponTypes: [w] });
  if (/片ハル/.test(name)) return st('m_kataharu');                     // ハルハルと合わせて 62/67
  if (/ハルハル/.test(name)) return st('m_halhal');
  if (/ヒーラー|サポート/.test(name)) return st('support');             // 1/1
  if (effs.filter(e => /^ガードカウンター/.test(e)).length >= 3) return st('m_guard');  // 3/6（外れの3つは、この型ができる前に武器の型で載せたもの）
  const sp = top(effs, specOf, 2);                                       // 76/79
  if (sp) return st(SPEC_SORC.includes(sp) ? 's_spec' : 'i_spec', { spec: [sp] });
  if (eye) {                                                             // 13/15（毒・冷気・ナメレスのどれか1つだけが名前にある）
    const hit = [['b_poison', /毒/], ['b_frost', /冷気|凍傷/], ['b_nameless', /ナメレス/]].filter(x => x[1].test(name));
    if (hit.length === 1) return st(hit[0][0]);
  }
  const wn = weaponIn(name); if (wn) return weapon(wn);                  // 54/63
  const other = (p.weaponTypes || []).filter(w => !NOT_MAIN.includes(w) && !fav.includes(w)); if (other.length === 1) return weapon(other[0]);  // 本人が選んだ、得意武器ではない武器種
  const w2 = top(effs, weaponOf, 2); if (w2) return weapon(w2);          // 9/11
  // ここから下は、近接か遠距離かだけ（77/77）。魔術・祈祷の気配があるものと、いろいろな戦い方をする夜渡りは決めない
  if (eye || /魔術|祈祷|魔法|Magic/i.test(name) || effs.some(e => specOf(e) || /^魔術強化|^祈祷強化|から、(杖|聖印)を/.test(e))) return null;
  const w1 = top(effs, weaponOf, 1); if (w1) return { side: BOWS.includes(w1) ? 'bow' : 'melee' };
  return ['wylder', 'raider', 'executor', 'undertaker'].includes(p.charId) ? { side: 'melee' } : null;
}
