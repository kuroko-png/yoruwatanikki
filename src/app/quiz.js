// 知識タブ「クイズ」（12/15 管理人）。アプリのデータ（神攻略wiki から作った図鑑など）から4択の問題を自動で作る
// 開いたときに knowledge.js から読み込む（import()）。画面は #quiz-root の中だけを自分で書き換える
// 今後：みんなが作った問題（てちが OK したものだけ）を「みんなの問題」として足す予定（メモ：quiz-plan）
const N = 10;            // 1回の問題の数
const PER_KIND = 2;      // 同じ種類の問題は1回に2問まで（偏らないように）
const KEY = 'yowatari-nikki-quiz';  // これまでの成績（この端末だけ）

import { ngHit } from '../data/ngwords.js';
let H;  // knowledge.js から受け取る道具（esc・post・getJSON・toast）
export function initQuiz(helpers) { H = helpers; }

let D = null, loading = null, failed = false;  // 読み込んだデータ
// 英語（12/18 てち：クイズだけ英語に切り替えられる）。端末の言語が日本語でなければ最初から英語。名前の対訳は src/data/quiz_en.js
let LANG = (() => { try { return localStorage.getItem('yowatari-quiz-lang') || (/^ja/i.test(navigator.language || 'ja') ? 'ja' : 'en'); } catch { return 'ja'; } })();
let ENG = null;  // 対訳（英語のときだけ読む）
const isEn = () => LANG === 'en';
const L = (ja, en) => isEn() ? en : ja;
class NoTr extends Error {}  // 訳のない名前が出た（英語のときはその問題を作らない）
const tr = (cat, t) => { if (!isEn()) return t; const v = ENG?.[cat]?.[t]; if (v == null) throw new NoTr(cat + ':' + t); return v; };
const trs = (cat, a) => isEn() ? a.map(t => ENG?.[cat]?.[t]).filter(Boolean) : a;  // まちがいの候補：訳のないものは外す
const enOnly = () => { if (isEn()) throw new NoTr('ja only'); };  // 英語では出さない種類（長い効果の文など）
const Q = { stage: 'top', mode: 'app', chal: 0, t0: 0, ms: 0, info4: false, list: [], i: 0, picked: null, right: 0, info: false, info2: false, info3: false, draft: { q: '', ok: '', ng: ['', '', ''], note: '' }, sending: false, rep: null, reported: {} };
// みんなの問題（12/16）：だれかが作って、管理人が OK したものだけ。受け取り口から読む（開いたときに1回）
const KEY2 = 'yowatari-nikki-quiz-m';  // みんなの問題の成績と、今日送った数（この端末だけ）
const LIM = { q: 80, c: 30, note: 100, day: 10 };  // 1日10問まで（12/16 てち）  // 受け取り口（apps_script.gs）と同じ上限
const M = { list: null, err: false, loading: false };
function loadMine(force) {
  if (M.loading || (M.list && !force)) return;
  M.loading = true; M.err = false;
  H.getJSON({ type: 'quizzes' }).then(d => { if (!d?.ok) throw new Error(); M.list = (d.list || []).filter(x => x && x.q && x.ok && (x.ng || []).length === 3); },
    () => { M.err = true; }).finally(() => { M.loading = false; if (Q.stage === 'top') paint(); });
}

// ---------- データを読む（開いたときに1回だけ） ----------
export function loadQuiz() {
  loadMine(); sendAns();
  if (D || loading) return loading;
  loading = Promise.all([
    import('../data/dex_weapons.js'), import('../data/dex_skills.js'), import('../data/dex_sorceries.js'), import('../data/dex_incantations.js'),
    import('../data/dex_buffs.js'), import('../data/dex_relics.js'), import('../data/dex_bases.js'), import('../data/night_bosses.js'),
    import('../data/characters.js'), import('../data/lords.js'), import('../data/calc.js'),
    import('../data/dex_items.js'), import('../data/enemies.js'), import('../data/boss_clues.js'), import('../data/dex_events.js'), import('../data/quiz_en.js'),
  ]).then(([w, s, so, inc, bu, re, ba, nb, ch, lo, ca, it, en, bc, ev, qe]) => {
    ENG = qe.EN;
    D = { W: w.ROWS, S: s.ROWS, SO: so.ROWS, INC: inc.ROWS, BU: bu.ROWS, RE: re.ROWS, BA: ba.ROWS, NB: nb.NIGHT_BOSSES, CH: ch, LO: lo.LORDS, CA: ca.CALC, IL: it.LV, EN: en.ENEMIES,
      BC: bc, EV: ev.ROWS };
    paint();
  }, err => { console.error(err); failed = true; loading = null; paint(); });
  return loading;
}

// ---------- 問題を作る ----------
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniq = a => [...new Set(a.filter(Boolean))];
const splitW = s => String(s || '').split(/[／\s]+/).filter(Boolean);
// 正解1つ＋まちがい3つ。notOk＝正解とみなせるもの（まちがいの候補から外す）。作れないときは null
function make(kind, q, ans, pool, note, notOk = [ans]) {
  const ng = shuffle(uniq(pool).filter(x => !notOk.includes(x))).slice(0, 3);
  if (!ans || ng.length < 3) return null;
  const choices = shuffle([ans, ...ng]);
  return { kind, q, choices, ans: choices.indexOf(ans), note };
}
// 数の問題：まちがいは近い数から
function makeNum(kind, q, ans, pool, unit, note) {
  const near = uniq(pool.filter(x => x != null && x !== ans)).sort((a, b) => Math.abs(a - ans) - Math.abs(b - ans)).slice(0, 6);
  const r = make(kind, q, String(ans) + unit, shuffle(near).map(x => String(x) + unit), note);
  return r;
}

const MAKERS = {
  // 武器 → 武器種
  wtype() {
    const w = pick(D.W), wn = tr('weapon', w[0]), wt = tr('wtype', w[1]);
    return make('wtype', L(`「${w[0]}」の武器種は？`, `What weapon type is "${wn}"?`), wt, trs('wtype', D.W.map(r => r[1])), L(`${w[0]}は${w[1]}`, `${wn} is a ${wt}`));
  },
  // 専用戦技 → 武器
  artWeapon() {
    const U = D.S.filter(r => r[0] === 'unique'), s = pick(U), ws0 = splitW(s[4]);
    if (!ws0.length) return null;
    // 同じ名前の戦技が別の行にもある（星雲＝アステールの薄羽・落とし子の星々）。どれも正解にして、まちがいの選択肢に入れない（12/19 おたより）
    const ws = uniq(U.filter(r => r[1] === s[1]).flatMap(r => splitW(r[4])));
    const an = tr('art', s[1]), wsT = ws.map(x => tr('weapon', x));
    return make('artWeapon', L(`専用戦技「${s[1]}」が付く武器は？`, `Which weapon has the unique skill "${an}"?`), pick(wsT), trs('weapon', U.flatMap(r => splitW(r[4]))),
      L(`${s[1]}は${ws.join('・')}の専用戦技`, `${an} is the unique skill of ${wsT.join(', ')}`), wsT);
  },
  // 武器 → 専用戦技
  weaponArt() {
    const U = D.S.filter(r => r[0] === 'unique'), s = pick(U), ws = splitW(s[4]);
    if (!ws.length) return null;
    const w = pick(ws), same = U.filter(r => splitW(r[4]).includes(w)).map(r => r[1]), wn = tr('weapon', w), sameT = same.map(x => tr('art', x));
    return make('weaponArt', L(`「${w}」の専用戦技は？`, `What is the unique skill of "${wn}"?`), tr('art', s[1]), trs('art', U.map(r => r[1])),
      L(`${w}の専用戦技は${same.join('・')}`, `${wn}'s unique skill: ${sameT.join(', ')}`), sameT);
  },
  // 祈祷の属性
  incAttr() {
    // 回復系（属性の欄が「回復」）は出さない。「回復は属性じゃない」と思われる（12/21 てち・おたより）
    const Ls = D.INC.filter(r => r[2] && r[2] !== '-' && r[2] !== '回復'), s = pick(Ls), n = tr('incant', s[0]), at = tr('attr', s[2]);
    return make('incAttr', L(`祈祷「${s[0]}」の属性は？`, `What damage type is the incantation "${n}"?`), at, trs('attr', Ls.map(r => r[2])), L(`${s[0]}の属性は${s[2]}`, `${n}: ${at}`));
  },
  // 夜の王 → 1日目・2日目の夜の強敵
  nightBoss() {
    // 降る星の成獣（ハルモニアの2日目）は連戦の特別な出方で、まちがいと思われやすいので出さない（12/19 てち・おたより9件）
    const NB_SKIP = ['降る星の成獣'], keep = x => !NB_SKIP.includes(x);
    const lo = pick(D.LO.filter(l => D.NB[l.id])), nb = D.NB[lo.id], day = rnd(2) ? 'd1' : 'd2', ok = (nb[day] || []).filter(keep);
    if (!ok.length) return null;
    const all = Object.values(D.NB).filter(Boolean).flatMap(x => x[day] || []).filter(keep), dn = day === 'd1' ? '1日目' : '2日目', ln = tr('lord', lo.name), okT = ok.map(x => tr('nightboss', x));
    return make('nightBoss', L(`${lo.name}のときに、${dn}の夜に出ることがある夜の強敵は？`, `Which night boss can appear on Night ${day === 'd1' ? 1 : 2} against ${ln}?`), pick(okT), trs('nightboss', all),
      L(`${lo.name}の${dn}の夜：${ok.join('・')}`, `${ln}, Night ${day === 'd1' ? 1 : 2}: ${okT.join(', ')}`), okT);
  },
  // 夜渡り → 得意武器
  favWeapon() {
    const F = D.CH.FAV_WEAPONS, c = pick(D.CH.CHARS.filter(c => (F[c.id] || []).length)), ok = F[c.id], cn = tr('char', c.name), okT = ok.map(x => tr('wtype', x));
    return make('favWeapon', L(`${c.name}の得意武器は？`, `Which weapon type is ${cn}'s specialty?`), pick(okT), trs('wtype', Object.values(F).flat().concat(D.W.map(r => r[1]))),
      L(`${c.name}の得意武器：${ok.join('・')}`, `${cn}'s specialty: ${okT.join(', ')}`), okT);
  },
  // 固有効果（○○の加護）→ 武器
  buffWeapon() {
    const U = D.BU.filter(r => r[0] === 'unique' && r[6]), b = pick(U), ws = splitW(b[6]), bn = tr('buff', b[1]), wsT = ws.map(x => tr('weapon', x));
    return make('buffWeapon', L(`固有効果「${b[1]}」が付く武器は？`, `Which weapon has the unique effect "${bn}"?`), pick(wsT), trs('weapon', U.flatMap(r => splitW(r[6]))),
      L(`${b[1]}：${b[2]}（${ws.join('・')}）`, `${bn}: ${wsT.join(', ')}`), wsT);
  },
  // 夜渡り固有の遺物効果 → 夜渡り（効果の文が長いので英語では出さない）
  relicChar() {
    enOnly();
    const Ls = D.RE.filter(r => r[2]), r = pick(Ls), same = Ls.filter(x => x[3] === r[3]).map(x => x[2]);
    return make('relicChar', `遺物効果「${r[3]}」はどの夜渡りの効果？`, r[2], D.CH.CHARS.map(c => c.name), `${r[2]}の固有の遺物効果`, same);
  },
  // 拠点 → 出るボス
  baseBoss() {
    const Ls = D.BA.filter(r => (r[7] || []).length), b = pick(Ls), ok = uniq(b[7].map(x => x[0])), bn = tr('base', b[1]), okT = ok.map(x => tr('boss', x));
    return make('baseBoss', L(`拠点「${b[1]}」に出ることがあるボスは？`, `Which boss can appear at the ${bn}?`), pick(okT), trs('boss', Ls.flatMap(r => r[7].map(x => x[0]))),
      L(`${b[1]}に出ることがあるボス：${ok.join('・')}`, `Bosses at the ${bn}: ${okT.join(', ')}`), okT);
  },
};

// 夜渡りのステータス（12/16 管理人）。数字はダメージ計算と同じ（神攻略wiki のステータス表）。並びは HP・FP・スタミナ・生命力〜神秘
const ATTR = [3, 4, 5, 6, 7, 8, 9, 10];  // 生命力〜神秘（能力値）
const lvRow = (id, lv) => D.CA.base[id]?.[lv];
const charsCA = () => D.CA.chars.filter(([id]) => lvRow(id, 15));
const stN = i => tr('stat', D.CA.stats[i]);  // 能力値の名前（英語のときは訳）
Object.assign(MAKERS, {
  // 能力値・HP などが、Lv15でいちばん高い（低い）夜渡り
  statBestChar() {
    const si = rnd(D.CA.stats.length), st = stN(si), hi = rnd(3) > 0, cs = charsCA();
    const v = ([id]) => lvRow(id, 15)[si], sorted = [...cs].sort((a, b) => hi ? v(b) - v(a) : v(a) - v(b));
    if (v(sorted[0]) === v(sorted[1])) return null;  // 同じ値が並ぶときは作らない
    const cn = c => tr('char', c[1]), top3 = sorted.slice(0, 3).map(c => `${cn(c)} ${v(c)}`).join(L('・', ', '));
    return make('statBestChar', L(`Lv15で${st}がいちばん${hi ? '高い' : '低い'}夜渡りは？`, `At Lv15, which Nightfarer has the ${hi ? 'highest' : 'lowest'} ${st}?`), cn(sorted[0]), cs.map(cn),
      L(`Lv15の${st}（${hi ? '高い' : '低い'}順）：${top3}`, `Lv15 ${st} (${hi ? 'highest' : 'lowest'} first): ${top3}`));
  },
  // その夜渡りの、Lv15でいちばん高い能力値
  charStatBest() {
    const [id, name] = pick(charsCA()), row = lvRow(id, 15), sorted = [...ATTR].sort((a, b) => row[b] - row[a]);
    if (row[sorted[0]] === row[sorted[1]]) return null;
    const cn = tr('char', name);
    return make('charStatBest', L(`Lv15の${name}で、いちばん高い能力値は？`, `At Lv15, what is ${cn}'s highest attribute?`), stN(sorted[0]), ATTR.map(stN),
      L(`Lv15の${name}：`, `${cn} at Lv15: `) + sorted.slice(0, 3).map(i => `${stN(i)} ${row[i]}`).join(L('・', ', ')));
  },
  // HP・FP・スタミナの数（Lv1 と Lv15）
  charStatNum() {
    const [id, name] = pick(charsCA()), si = rnd(3), lv = rnd(2) ? 15 : 1, st = stN(si), ans = lvRow(id, lv)[si], cn = tr('char', name);
    return makeNum('charStatNum', L(`Lv${lv}の${name}の${st}は？`, `What is ${cn}'s ${st} at Lv${lv}?`), ans, charsCA().map(([c]) => lvRow(c, lv)[si]).concat([1, 5, 15].flatMap(l => lvRow(id, l)?.[si])), '', `Lv1 → Lv15${L('：', ': ')}${lvRow(id, 1)[si]} → ${lvRow(id, 15)[si]}`);
  },
});

// 実践の問題（12/17 てち「もっと実践的な問題が多く欲しい」）：学者のアイテムLv3・重ね掛け・敵のカット率・遺物効果の倍率・効く状態異常・ボス不明の推理・襲撃イベント
const firstSeg = t => String(t || '').split('／')[0].trim();
const CUT = ['物理（標準）', '斬撃', '打撃', '刺突', '魔力', '炎', '雷', '聖'];
// 夜の王と夜の強敵（本体だけ。取り巻き・前哨戦は外す）。同じ名前は1つに
const bossesCut = () => uniq(D.EN.filter(r => (r[0] === 0 || (r[0] === 1 && !r[2])) && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー、・（）()＆&\w]+$/u.test(r[1])).map(r => r[1]))
  .map(n => D.EN.find(r => r[1] === n));
const cutN = i => isEn() ? tr('cut', CUT[i]) : CUT[i];
const cutLine = c => isEn() ? CUT.map((n, i) => `${tr('cut', n)} ${c[i]}`).join(', ') : CUT.map((n, i) => `${n.replace('物理（標準）', '標準')}${c[i]}`).join('・');
const EFF_LABEL = { '通常': '遺物', '深層': '深層の遺物', '付帯': '付帯効果', '付帯（深き夜）': '深き夜の付帯効果' };
const effLabel = e => EFF_LABEL[e.kind] || (e.kind.startsWith('通常（') ? '遺物' : null);
const effName = e => `${e.name}${e.tier && e.tier !== '+0' ? ' ' + e.tier : ''}`;
const RARITY = ['白', '青', '紫・金'];  // 付帯効果の3段階の値が付く武器のレア度（12/17 てち）
// 問題文ではレア度の名前も添える（「白の武器」はゲームの呼び方ではないので。12/19 おたより）
const RARITY_Q = ['白（コモン）', '青（アンコモン）', '紫か金（レア・レジェンド）'];
const mult = v => '×' + String(Math.round((v < 2 ? v : 1 + v / 100) * 1000) / 1000);
const PRACTICAL = {
  // 学者のアイテムLv3で増える効果
  itemLv3() {
    enOnly();  // 効果の文が長いので英語では出さない
    const ok = r => r[4] && !['-', '効果量上昇', '2分間全能力値+5上昇'].includes(r[4]) && !/要検証|？/.test(r[4]);
    const L = D.IL.filter(ok), r = pick(L), ans = firstSeg(r[4]);
    const same = L.filter(x => firstSeg(x[4]) === ans).map(x => firstSeg(x[4]));
    return make('itemLv3', `学者のアイテムLv3で、「${r[1]}」に付く効果は？`, ans, L.map(x => firstSeg(x[4])), `${r[1]}（${r[0]}）　Lv2：${r[3] || '-'}／Lv3：${r[4]}`, same);
  },
  // 重ね掛けできる・できない（遺物効果・付帯効果）
  stackable() {
    enOnly();
    const relic = rnd(2) === 0;
    const rows = relic ? D.RE.filter(r => r[0] !== 'demerit').map(r => [r[3], r[4], r[6]]) : D.BU.filter(r => r[0] === 'normal' || r[0] === 'deep').map(r => [r[1], r[4], r[5]]);
    const NAME_NG = ['ガード継続時、魔術'];  // 名前が途中で切れている（wiki で確かめるまで出さない。12/19 おたより）
    const L = rows.filter(r => (r[1] === '◯' || r[1] === '✕') && String(r[0]).length >= 4 && !NAME_NG.includes(r[0]));
    const yes = uniq(L.filter(r => r[1] === '◯').map(r => r[0])), no = uniq(L.filter(r => r[1] === '✕').map(r => r[0]));
    const both = yes.filter(n => no.includes(n)), Y = yes.filter(n => !both.includes(n)), Nn = no.filter(n => !both.includes(n));
    const want = rnd(2) === 0, ans = pick(want ? Y : Nn), what = relic ? '遺物効果' : '付帯効果', row = L.find(r => r[0] === ans);
    return make('stackable', `次のうち、重ね掛け${want ? 'できる' : 'できない'}${what}は？`, ans, want ? Nn : Y,
      `${ans}：重ね掛け${want ? 'できる' : 'できない'}${row?.[2] ? '／' + firstSeg(row[2]) : ''}`, [ans]);
  },
  // 敵のカット率：いちばん効く・効きにくい属性（6割）／その属性のカット率（4割）
  enemyCut() {
    const r = pick(bossesCut()), c = r[6], name = tr('boss', r[1]);
    if (rnd(5) < 3) {
      const low = rnd(3) > 0, s = [...c.keys()].sort((a, b) => low ? c[a] - c[b] : c[b] - c[a]);
      if (c[s[0]] === c[s[1]]) return null;  // いちばんが2つ以上あるときは作らない
      return make('enemyCut', L(`${name}に、いちばん${low ? '効きやすい' : '効きにくい'}攻撃の種類は？（カット率）`, `Which damage type is ${low ? 'most' : 'least'} effective against ${name}? (damage negation)`), cutN(s[0]), CUT.map((_, i) => cutN(i)),
        L(`${name}のカット率：${cutLine(c)}（マイナスは効きやすい）`, `Damage negation of ${name}: ${cutLine(c)} (negative = weak)`));
    }
    const i = rnd(8), others = bossesCut().map(x => x[6][i]).concat([-40, -20, -10, 0, 10, 20, 35, 40, 50]);
    return makeNum('enemyCut', L(`${name}の${CUT[i]}カット率は？`, `What is the ${cutN(i)} damage negation of ${name}?`), c[i], others, '%', L(`${name}のカット率：${cutLine(c)}`, `Damage negation of ${name}: ${cutLine(c)}`));
  },
  // 遺物効果・付帯効果の倍率
  effMult() {
    enOnly();
    const E = D.CA.effects.filter(e => effLabel(e) && e.src !== 'アーツ等' && e.what !== '能力値' && !e.kill && !e.name.includes('○○') && typeof e.v === 'number' && e.v > 1);
    let e = pick(E); const lab = effLabel(e), F = E.filter(x => x.name === e.name && effLabel(x) === lab).sort((a, b) => a.v - b.v);
    // 付帯効果には「+1」「+3」のような段階の名前がない。値は武器のレア度で決まる（12/17 てち：白・青・紫と金の3段階）
    // 3段階の付帯効果は「○の武器の」で聞く。深き夜の付帯効果（2段階）はレア度が分からないので、いちばん高い値を聞く。遺物は「+1」「+2」が名前に付くのでそのまま
    const fut = e.kind.startsWith('付帯'), rar = fut && F.length === 3 ? RARITY : null, top = fut && !rar && F.length > 1;
    if (top) e = F[F.length - 1];
    const ans = mult(e.v), near = uniq(E.map(x => mult(x.v))).filter(x => x !== ans).sort((a, b) => Math.abs(+a.slice(1) - +ans.slice(1)) - Math.abs(+b.slice(1) - +ans.slice(1))).slice(0, 6);
    const fam = F.length < 2 ? ans : rar ? F.map((x, i) => `${rar[i]} ${mult(x.v)}`).join('・') : fut ? F.map(x => mult(x.v)).join('・') : F.map(x => `${x.tier && x.tier !== '+0' ? x.tier : '+0'} ${mult(x.v)}`).join('・');
    const q = rar ? `${RARITY_Q[F.indexOf(e)]}の武器の${lab}「${e.name}」の倍率は？` : `${lab}「${fut ? e.name : effName(e)}」の${top ? 'いちばん高い' : ''}倍率は？`;
    return make('effMult', q, ans, near, `${lab}「${e.name}」：${fam}${e.cond && e.cond !== '常時' ? `（${e.cond}）` : ''}`);
  },
  // 効く状態異常（夜の王・夜の強敵）。耐性の数字が小さいほど早くたまる。null は効かない
  statusEff() {
    const Ls = bossesCut().filter(r => r[7] && ST.filter((_, i) => r[7][i] != null).length >= 2), r = pick(Ls), v = r[7], name = tr('boss', r[1]), sn = i => tr('status', ST[i]);
    const on = ST.map((_, i) => i).filter(i => v[i] != null), off = ST.map((_, i) => i).filter(i => v[i] == null);
    const line = L(`${name}の状態異常の耐性：${ST.map((n, i) => `${n}${v[i] ?? '効かない'}`).join('・')}（小さいほど効きやすい）`,
      `Status resistance of ${name}: ${ST.map((n, i) => `${sn(i)} ${v[i] ?? 'immune'}`).join(', ')} (lower = builds up faster)`);
    if (off.length && rnd(3) === 0) return make('statusEff', L(`${name}に、効かない状態異常は？`, `Which status ailment does NOT work on ${name}?`), sn(pick(off)), on.map(sn), line, off.map(sn));
    const s = [...on].sort((a, b) => v[a] - v[b]);
    if (s.length < 4 || v[s[0]] === v[s[1]]) return null;  // いちばんが2つ以上・選択肢が足りないときは作らない
    return make('statusEff', L(`${name}に、いちばん効きやすい状態異常は？`, `Which status ailment builds up fastest on ${name}?`), sn(s[0]), s.slice(1).map(sn), line);
  },
  // ボス不明の推理：1日目と2日目の夜ボスから夜の王を当てる（答えが1人に決まる組み合わせだけ）
  // 12/18 X でのご指摘：ナメレスはDLC以外の夜ボスが全種類出ることがあり、組み合わせも全部は分かっていない（神攻略wiki「夜の王」）。
  // そのためDLC以外の組み合わせではナメレスを消せない →「ナメレスではないとき」と条件を付ける。1日目がDLCの夜ボスならナメレスはないので条件なし。答えがナメレスの問題は作らない
  bossGuess() {
    const lordName = id => tr('lord', D.LO.find(l => l.id === id)?.name), combos = new Map();
    const add = (lid, d1, d2) => { const k = d1 + '→' + d2; if (!combos.has(k)) combos.set(k, { d1, d2, lords: new Set() }); combos.get(k).lords.add(lid); };
    for (const [lid, a, b, c] of D.BC.NIGHT_PAIRS) for (const d1 of a) for (const d2 of [...b, ...(c || [])]) add(lid, d1, d2);
    // 答えがハルモニアの問題は出さない（DLCの組み合わせはまだ知られておらず、まちがいと思われやすい。12/19 てち・おたより16件）
    const harm = D.LO.find(l => l.name === 'ハルモニア')?.id;
    const one = [...combos.values()].filter(x => x.lords.size === 1 && !x.lords.has(harm)), x = pick(one), lid = [...x.lords][0];
    const dlc = (D.BC.DLC_BOSSES || []).includes(x.d1), d1 = tr('nightboss', x.d1), d2 = tr('nightboss', x.d2);
    const fin = D.LO.find(l => l.id === 'final')?.name, pool = D.LO.filter(l => dlc || l.id !== 'final').map(l => l.name);
    const cond = dlc ? '' : L('（ナメレスではないとき）', ' (assuming it is not Heolstor)');
    return make('bossGuess', L(`ボス不明${cond}。1日目の夜ボスが「${d1}」、2日目が「${d2}」。夜の王は？`, `Unknown boss${cond}. Night 1 boss: "${d1}", Night 2 boss: "${d2}". Which Nightlord is it?`), lordName(lid), trs('lord', pool),
      dlc ? L(`1日目がDLCの夜ボスなのでナメレスではなく、この組み合わせは${lordName(lid)}だけ`, `Night 1 is a DLC boss, so not ${tr('lord', fin)}; only ${lordName(lid)} has this combination`)
        : L(`ナメレス以外では、この組み合わせは${lordName(lid)}だけ（ナメレスはDLC以外の夜ボスが全種類出ることがあるので、ナメレスの可能性は残る）`, `Apart from ${tr('lord', fin)}, only ${lordName(lid)} has this combination (${tr('lord', fin)} can have any non-DLC night boss)`));
  },
  // 襲撃イベント：起きる夜の王（DLCの深き夜ではどの王でも起きるものは外す）／撃退したときの恩寵
  raid() {
    const R = D.EV.filter(r => r[0] === 'raid'), eff = r => String(r[4]).split('。')[0];
    if (isEn() || rnd(2) === 0) {  // 恩寵の効果の文は長いので、英語では夜の王の問題だけ
      const Ls = R.filter(r => !r[2] && r[5].length), r = pick(Ls), rn = tr('raid', r[1]), okT = r[5].map(x => tr('lord', x));
      return make('raid', L(`襲撃イベント「${r[1]}」が起きることがある夜の王は？`, `Which Nightlord can the raid event "${rn}" occur with?`), pick(okT), trs('lord', D.LO.map(l => l.name)),
        L(`${r[1]}が起きる夜の王：${r[5].join('・')}`, `"${rn}" occurs with: ${okT.join(', ')}`), [...okT, ...trs('lord', r[6])]);
    }
    const r = pick(R);
    return make('raid', `襲撃イベント「${r[1]}」を撃退して得られる恩寵の効果は？`, eff(r), R.map(eff), `${r[1]}の恩寵「${r[3]}」：${r[4]}`);
  },
};
const ST = ['毒', '腐敗', '出血', '冷気', '睡眠', '発狂'];  // 敵データの並び（死は外す）
Object.assign(MAKERS, PRACTICAL);
const PER = k => k in PRACTICAL ? 3 : PER_KIND;  // 実践の問題は1回に3問まで

// 10問のクイズで選べる問題の種類（12/19 おたより「実戦の知識だけのクイズ」）。何も選ばないときは全部から
const GROUPS = [
  ['weapon', '武器・魔術', 'Weapons & spells', ['wtype', 'artWeapon', 'weaponArt', 'favWeapon', 'buffWeapon', 'incAttr']],
  ['relic', '遺物・付帯', 'Relics & effects', ['relicChar', 'effMult', 'stackable']],
  ['char', '夜渡り', 'Nightfarers', ['charStatBest', 'statBestChar', 'charStatNum', 'itemLv3']],
  ['lord', '夜の王・ボス', 'Nightlords & bosses', ['nightBoss', 'bossGuess', 'raid', 'baseBoss']],
  ['enemy', '敵', 'Enemies', ['enemyCut', 'statusEff']],
];
// 出題範囲のボタンの絵（12/22 てち「ダサすぎる・こだわって」）。白い型の絵を色で塗る（mask）
const CAT_ICO = { all: 'icons/know/quiz.svg', weapon: 'icons/know/weapon.svg', relic: 'icons/know/relic.svg', char: 'icons/chars/wylder.png', lord: 'icons/lords/gladius.png', enemy: 'icons/tabs/enemies.png' };
const KEY4 = 'yowatari-nikki-quiz-cats';
let PICKS = (() => { try { return new Set((JSON.parse(localStorage.getItem(KEY4)) || []).filter(id => GROUPS.some(g => g[0] === id)).slice(0, 1)); } catch { return new Set(); } })();  // 大枠は1つだけ（前に複数選んでいた人は最初の1つ）
const savePicks = () => { try { localStorage.setItem(KEY4, JSON.stringify([...PICKS])); } catch { /* 覚えられなくても選べる */ } };
// 中枠（12/22 てち「大枠の中を細かく分けて勉強できるように」）：大枠ごとの [id, 日本語, 英語, 問題の種類]。どれも選ばないときは大枠の全部
const SUBS = {
  weapon: [['wtype', '武器種', 'Weapon type', ['wtype']], ['wart', '専用戦技', 'Unique skills', ['artWeapon', 'weaponArt']], ['wbuff', '固有効果', 'Unique effects', ['buffWeapon']],
    ['wfav', '得意武器', 'Specialties', ['favWeapon']], ['winc', '祈祷の属性', 'Incantations', ['incAttr']]],
  relic: [['rchar', 'キャラ固有', 'Character relics', ['relicChar']], ['rmult', '効果の大きさ', 'Effect values', ['effMult']], ['rstack', '重ね掛け', 'Stacking', ['stackable']]],
  char: [['crank', '能力の高さ', 'Stat rankings', ['charStatBest', 'statBestChar']], ['cnum', '能力の数値', 'Stat values', ['charStatNum']], ['citem', '学者のアイテム', "Scholar's items", ['itemLv3']]],
  lord: [['lfoe', '夜の強敵', 'Night bosses', ['nightBoss']], ['lguess', 'ボス不明', 'Unknown boss', ['bossGuess']], ['lraid', '襲撃イベント', 'Raids', ['raid']], ['lbase', '拠点のボス', 'Field bosses', ['baseBoss']]],
  enemy: [['ecut', 'カット率', 'Damage negation', ['enemyCut']], ['estat', '状態異常', 'Status ailments', ['statusEff']]],
};
const KEY5 = 'yowatari-nikki-quiz-subs';
let SUBPICKS = (() => { try { return new Set((JSON.parse(localStorage.getItem(KEY5)) || []).filter(id => Object.values(SUBS).flat().some(s => s[0] === id))); } catch { return new Set(); } })();
SUBS && Object.values(SUBS).forEach(ss => ss.filter(x => SUBPICKS.has(x[0])).slice(1).forEach(x => SUBPICKS.delete(x[0])));  // 中枠は大枠ごとに1つ（前に複数選んでいた人は最初の1つ）
const saveSubs = () => { try { localStorage.setItem(KEY5, JSON.stringify([...SUBPICKS])); } catch { /* 覚えられなくても選べる */ } };
const groupKinds = g => { const on = (SUBS[g[0]] || []).filter(s => SUBPICKS.has(s[0])); return on.length ? on.flatMap(s => s[3]) : g[3]; };
const pickedKinds = () => PICKS.size ? GROUPS.filter(g => PICKS.has(g[0])).flatMap(groupKinds) : null;
// 出題範囲は左右2列のスライド（12/22 てち「大枠左・中枠右のスライド式・さりげなくオシャレに」）。左＝大枠、右＝その中の中枠（1つ）
// 記録タブの .wheel とは別の部品（app.js がすべての .wheel の動きを見ているため、クラス名を分ける）
const QW_H = 40;  // 1行の高さ（style.css の .qzw-item と同じ）
const gOpts = () => [['all', L('すべて', 'All')], ...GROUPS.map(g => [g[0], L(g[1], g[2])])];
const curG = () => GROUPS.find(g => PICKS.has(g[0]))?.[0] || 'all';
const sOpts = gid => [['all', L('全部', 'All')], ...(SUBS[gid] || []).map(s => [s[0], L(s[1], s[2])])];
const curS = gid => (SUBS[gid] || []).find(s => SUBPICKS.has(s[0]))?.[0] || 'all';
function qzWheel(kind, opts, cur, ico) {
  const idx = Math.max(0, opts.findIndex(o => o[0] === cur));
  return `<div class="qz-wheel" data-qw="${kind}" data-idx="${idx}" role="listbox" aria-label="${kind === 'g' ? L('大枠', 'Category') : L('中枠', 'Topic')}"><div class="qzw-pad"></div>${opts.map(([v, t], i) =>
    `<button class="qzw-item${i === idx ? ' center' : ''}" data-qwi="${i}" role="option" aria-selected="${i === idx}">${ico ? `<span class="qzw-ico" style="-webkit-mask-image:url('${CAT_ICO[v]}');mask-image:url('${CAT_ICO[v]}')" aria-hidden="true"></span>` : ''}<span>${t}</span></button>`).join('')}<div class="qzw-pad"></div></div>`;
}
function topicWheels() {
  const g = curG();
  requestAnimationFrame(initQzWheels);  // 画面に入ったあとで、選んでいる行を真ん中へ
  return `<div class="qz-wheels${g === 'all' ? ' only' : ''}">${qzWheel('g', gOpts(), g, true)}<span class="qzw-sep" aria-hidden="true"></span>${qzWheel('s', sOpts(g), curS(g))}<span class="qzw-band" aria-hidden="true"></span></div>`;
}
function initQzWheels() { document.querySelectorAll('#quiz-root .qz-wheel').forEach(w => { const top = +w.dataset.idx * QW_H; if (Math.round(w.scrollTop) !== top) { w._init = true; w.scrollTop = top; } }); }
let qwTouch = false;
function commitQz(w) {
  if (qwTouch || !w.isConnected) return;
  const i = Math.round(w.scrollTop / QW_H);
  if (w.dataset.qw === 'g') { const v = gOpts()[i]?.[0]; if (!v || v === curG()) return; PICKS.clear(); if (v !== 'all') PICKS.add(v); savePicks(); }
  else { const g = curG(), v = sOpts(g)[i]?.[0]; if (!v || v === curS(g)) return; (SUBS[g] || []).forEach(s => SUBPICKS.delete(s[0])); if (v !== 'all') SUBPICKS.add(v); saveSubs(); }
  paint();
}
document.addEventListener('scroll', e => {
  const w = e.target; if (!(w instanceof Element) || !w.matches('.qz-wheel')) return;
  const i = Math.round(w.scrollTop / QW_H);
  w.querySelectorAll('.qzw-item').forEach((b, k) => b.classList.toggle('center', k === i));
  if (w._init) { w._init = false; return; }  // 位置を戻しただけ
  clearTimeout(w._t); w._t = setTimeout(() => commitQz(w), 160);
}, true);
document.addEventListener('touchstart', e => { if (e.target.closest?.('.qz-wheel')) qwTouch = true; }, { passive: true, capture: true });
document.addEventListener('touchend', e => { if (!qwTouch) return; qwTouch = false; const w = e.target.closest?.('.qz-wheel'); if (w) { clearTimeout(w._t); w._t = setTimeout(() => commitQz(w), 160); } }, { passive: true, capture: true });
document.addEventListener('click', e => { const b = e.target.closest?.('.qzw-item'); if (!b) return; const w = b.closest('.qz-wheel'); w?.scrollTo({ top: +b.dataset.qwi * QW_H, behavior: 'smooth' }); });  // 押した行を真ん中へ（止まったら選ばれる）

function newList(n = N, only = null) {
  // 実践の問題を多めに出す（くじの数を6倍。10問のうち7問くらい）。チャレンジ（50問・100問）は同じ種類の上限も問題数に合わせて増やす
  // 種類をしぼったとき（only）は、同じ種類の上限を、しぼった数で問題数がうまるところまで上げる
  const ks = Object.keys(MAKERS).filter(k => !only || only.includes(k));
  const kinds = ks.flatMap(k => k in PRACTICAL ? Array(6).fill(k) : [k]), cnt = {}, seen = new Set(), list = [], x = Math.ceil(n / N);
  const cap = k => only ? Math.max(PER(k) * x, Math.ceil(n / ks.length) + 1) : PER(k) * x;
  for (let t = 0; list.length < n && t < n * 60; t++) {
    const k = pick(kinds); if ((cnt[k] || 0) >= cap(k)) continue;
    let q = null; try { q = MAKERS[k](); } catch (e) { if (!(e instanceof NoTr)) console.error(e); }
    if (!q || seen.has(q.q)) continue;
    seen.add(q.q); cnt[k] = (cnt[k] || 0) + 1; list.push(q);
  }
  return list;
}

// ---------- これまでの成績（この端末だけ） ----------
const stats = (k = KEY) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const keyOf = () => Q.mode === 'mine' ? KEY2 : KEY;
function addStats(right, total) {
  const k = keyOf(), s = stats(k); s.plays = (s.plays || 0) + 1; s.right = (s.right || 0) + right; s.total = (s.total || 0) + total; s.best = Math.max(s.best || 0, right);
  try { localStorage.setItem(k, JSON.stringify(s)); } catch { /* 保存できなくても遊べる */ }
}
const recLine = (s, n) => s.plays ? `<p class="quiz-rec">${L(`これまで ${s.plays}回・正解率 ${Math.round(s.right / s.total * 100)}%・最高 ${s.best}/${n}`, `${s.plays} plays · ${Math.round(s.right / s.total * 100)}% correct · best ${s.best}/${n}`)}</p>` : '';
// 今日送った数（端末でも数える。受け取り口でも1日10問まで）
const today = () => new Date().toLocaleDateString('ja-JP');
const sentToday = () => { const s = stats(KEY2); return s.sentDay === today() ? s.sent || 0 : 0; };
function addSent() { const s = stats(KEY2); s.sent = sentToday() + 1; s.sentDay = today(); try { localStorage.setItem(KEY2, JSON.stringify(s)); } catch { /* 数えられなくても受け取り口で止まる */ } }
// みんなの問題の初回の答え（12/23 おたより「自分で作った問題の初回正答率が見たい」）：その問題に初めて答えたときだけ、正解か不正解かを覚えて、1回遊び終えたとき・やめたとき・クイズを開いたときにまとめて送る
// done＝もう答えた問題の番号、wait＝まだ送れていない分（[番号, 正解1／不正解0]）。送れなかったら次に送る（受け取り口は、同じ端末の同じ問題を2回数えない）
const KEY_ANS = 'yowatari-nikki-quiz-a';
const saveAns = s => { try { localStorage.setItem(KEY_ANS, JSON.stringify(s)); } catch { /* 覚えられなくても遊べる */ } };
function noteAns(id, right) { const s = stats(KEY_ANS); if ((s.done ||= {})[id]) return; s.done[id] = 1; (s.wait ||= []).push([id, right ? 1 : 0]); saveAns(s); }
let ansBusy = false;
function sendAns() {
  const part = (stats(KEY_ANS).wait || []).slice(0, 50); if (!part.length || ansBusy) return;
  ansBusy = true;
  H.post({ type: 'quiz_ans', ans: part, ids: H.ids() }).then(r => { if (!r?.ok) throw new Error(); const s = stats(KEY_ANS), sent = new Set(part.map(x => x[0])); s.wait = (s.wait || []).filter(x => !sent.has(x[0])); saveAns(s); })
    .catch(() => { /* 次に送る */ }).finally(() => { ansBusy = false; });
}
// 自分の問題：公開された自分の問題と、初回の正答率（受け取り口が端末の番号で探す。引き継ぐ前の端末・つないだ端末の番号でも探す。1/1 おたより）
const O = { list: null, err: false, loading: false };
function ownLoad() {
  if (O.loading) return; O.loading = true; O.err = false;
  H.post({ type: 'quiz_mine', ids: H.ids() }).then(d => { if (!d?.ok || !Array.isArray(d.list)) throw new Error(); O.list = d.list; }).catch(() => { O.err = true; }).finally(() => { O.loading = false; if (Q.stage === 'own') paint(); });
}
// みんなの問題 → 遊ぶ形（選択肢はその場で混ぜる）
function mineList() {
  return shuffle(M.list).slice(0, N).map(x => { const choices = shuffle([x.ok, ...x.ng]);
    return { kind: 'mine', id: x.id, q: x.q, choices, ans: choices.indexOf(x.ok), note: x.note || `正解は「${x.ok}」` }; });
}
// ---------- チャレンジ（50問・100問。12/17 てち）：アプリの問題に、みんなの問題を2割まで混ぜる（50問だけ。100問は称号がかかるので混ぜない：12/21 てち）。正解数→速さで、名前なしのランキング ----------
const CHAL = [50, 100];
const KEY3 = 'yowatari-nikki-quiz-c';  // チャレンジの自己ベスト（この端末だけ）
function chalList(n) {
  const mine = M.list?.length && !isEn() && n < 100 ? shuffle(M.list).slice(0, Math.round(n * 0.2)) : [];
  const ms = mine.map(x => { const choices = shuffle([x.ok, ...x.ng]); return { kind: 'mine', id: x.id, q: x.q, choices, ans: choices.indexOf(x.ok), note: x.note || `正解は「${x.ok}」` }; });
  return shuffle([...newList(n - ms.length), ...ms]);
}
// 称号（12/17 てち）：正解率で決まる。12/18 てち「50問で駆け出しは失礼」→ 一人前は50問から（駆け出し30・迷える10）。さらに上の称号をゆるめる（賢者95・古の夜渡り90〔新設〕・歴戦80・熟練70）。リンクカード（tools/card の TITLES）と同じ並び・同じ名前にする
const TITLES = [[1, '夜を統べる者'], [0.95, '夜渡りの賢者'], [0.9, '古の夜渡り'], [0.8, '歴戦の夜渡り'], [0.7, '熟練の夜渡り'], [0.5, '一人前の夜渡り'], [0.3, '駆け出しの夜渡り'], [0.1, '迷える夜渡り'], [0, '円卓で修行中']];
// 称号の一覧と条件（12/18 てち）。知識王の「!」の中に出す。100問の自己ベストで届いている称号に印
const ttlT = t => t && isEn() ? (ENG?.title?.[t] || t) : t;  // 称号の名前（英語のときは訳）
const titleList = () => { const b = chalBest(100), mine = b ? titleOf(b.right, 100, 100) : null;
  return `<ul class="quiz-titles info-text" aria-label="${L('称号の一覧', 'Titles')}">${TITLES.map(([r, t], i) => `<li${t === mine ? ' aria-current="true"' : ''}><b>${ttlT(t)}</b><span>${i === 0 ? L('100問全問正解', '100 / 100') : i === TITLES.length - 1 ? L(`${Math.round(TITLES[i - 1][0] * 100) - 1}問まで`, `${Math.round(TITLES[i - 1][0] * 100) - 1} or less`) : L(`${Math.round(r * 100)}問以上`, `${Math.round(r * 100)}+`)}</span>${t === mine ? `<i>${L('いまの称号', 'Your title')}</i>` : ''}</li>`).join('')}</ul>`; };
// 称号は100問チャレンジを終えた人だけ（12/17 てち）。それ以外は null（出さない）
const titleOf = (right, n, chal) => chal === 100 ? TITLES[Math.max(0, TITLES.findIndex(([r]) => right / n >= r))][1] : null;
const CARD = location.hostname === 'localhost' ? 'http://localhost:8787' : 'https://yoruwatanikki-card.yoruwatari-card.workers.dev';
// X で共有：文と、結果のカード画像が出るリンク（/q）を入れて投稿画面を開く。送るのは数字だけ（称号はカードの側で正解数から決める）
function shareX() {
  const n = Q.list.length, kind = Q.chal ? 'c' : Q.mode === 'mine' ? 'm' : 'a', t = Math.round((Q.ms || 0) / 1000), b = Q.chal ? R.data[Q.chal]?.boards : null;
  const q = { k: kind, n, r: Q.right }; if (Q.chal) { q.t = t; if (b?.week?.me) q.w = b.week.me.rank; if (b?.all?.me) q.a = b.all.me.rank; }
  if (isEn()) q.l = 'e';  // 英語のカード（12/18）
  const head = Q.chal ? L(`夜渡り知識王 ${n}問`, `Lore Master ${n}`) : Q.mode === 'mine' ? 'みんなの問題' : L('夜渡りクイズ', 'Nightfarer Quiz');
  const rank = q.w || q.a ? L(`\n今週${q.w ? q.w + '位' : '-'}・全期間${q.a ? q.a + '位' : '-'}`, `\nThis week #${q.w || '-'} / All time #${q.a || '-'}`) : '';
  const ttl = ttlT(titleOf(Q.right, n, Q.chal));
  // 1行目は「○○に挑戦！」（12/18 てち：かっこでくくる形はやめる）
  const text = isEn() ? `I took the ${head} challenge!\n${Q.right}/${n} correct${Q.chal ? ` in ${mmss(Q.ms)}` : ''}${ttl ? `\nTitle: ${ttl}` : ''}${rank}\n#夜渡り日記 #NIGHTREIGN\n${CARD}/q?${new URLSearchParams(q)}`
    : `${head}に挑戦！\n${Q.right}/${n}問正解${Q.chal ? `・${mmss(Q.ms)}` : ''}${ttl ? `\n称号「${ttl}」` : ''}${rank}\n#夜渡り日記 #ナイトレイン\n${CARD}/q?${new URLSearchParams(q)}`;
  H.countEvent?.('act:share_quiz');  // サイトビューで数える（12/18 てち：クイズの共有が広がりにどれだけ効いているか見たい）
  const a = document.createElement('a'); a.href = `https://x.com/intent/post?text=${encodeURIComponent(text)}`; a.target = '_blank'; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();  // 新しい画面で X を開く（この画面は残す）
}
const mmss = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const better = (a, b) => !b || a.right > b.right || (a.right === b.right && a.ms < b.ms);
const chalBest = n => stats(KEY3)[n] || null;
function saveChal(n, rec) { const s = stats(KEY3); if (better(rec, s[n])) s[n] = rec; s.plays = (s.plays || 0) + 1; try { localStorage.setItem(KEY3, JSON.stringify(s)); } catch { /* 保存できなくても遊べる */ } }
// ランキング：受け取り口に記録を送る（quiz_score）か、見るだけ（quiz_rank）。どちらも返事に順位が付いてくる
const R = { mode: 50, period: 'week', data: {}, loading: false, err: false, sent: null };
function rankLoad(body) {
  R.loading = true; R.err = false; paint();
  return H.post(body).then(d => { if (!d?.ok) throw new Error(d?.error || 'ng'); R.data[d.mode] = d; return d; })
    .catch(() => { R.err = true; }).finally(() => { R.loading = false; paint(); });
}
// 100問のランキングは、正解数から決まる称号も出す（12/17 てち）。名前は出さないまま
const rankRow = (x, i) => { const t = titleOf(x.right, R.mode, R.mode);
  return `<li class="qr-row${x.me ? ' me' : ''}"><span class="qr-no">${i + 1}</span><span class="qr-who">${x.me ? `<em>${L('あなた', 'You')}</em>` : ''}${t ? `<small>${ttlT(t)}</small>` : ''}</span><b>${x.right}${L('問', '')}</b><span class="qr-t">${mmss(x.ms)}</span></li>`; };
function rankHtml(n, period) {
  const d = R.data[n], b = d?.boards?.[period];
  if (!b) return R.loading ? `<p class="quiz-rec">${L('読み込み中…', 'Loading…')}</p>` : R.err ? `<p class="quiz-rec">${L('順位を受け取れませんでした（通信できる所で）。', 'Could not load the ranking. ')}<button class="link-btn" data-qa="rankReload">${L('もう一度', 'Retry')}</button></p>` : '';
  if (!b.top.length) return `<p class="quiz-rec">${L('まだ記録がありません。最初の1人になろう', 'No records yet. Be the first!')}</p>`;
  const myT = ttlT(titleOf(b.me?.right, n, n));
  const meOut = b.me && b.me.rank > b.top.length ? `<p class="qr-me">${L(`あなたは ${b.me.rank}位（${b.me.right}問・${mmss(b.me.ms)}${myT ? `・${myT}` : ''}）`, `You are #${b.me.rank} (${b.me.right} correct, ${mmss(b.me.ms)}${myT ? `, ${myT}` : ''})`)}</p>` : '';
  return `<ol class="qr-list">${b.top.map(rankRow).join('')}</ol>${meOut}${distHtml(d, n, period)}`;
}
// 称号の分布（12/18 てち）：100問だけ。人数は出さず、割合（%）の横棒。自分の称号（今週・全期間の自己ベスト）に印
function distHtml(d, n, period) {
  const p = d?.dist?.[period]; if (n !== 100 || !p) return '';
  const me = d.boards?.[period]?.me, mine = me ? titleOf(me.right, 100, 100) : null, mx = Math.max(1, ...p);
  return `<div class="qr-dist"><p class="qr-dist-h">${L('称号の分布', 'Title distribution')}${mine ? `<small>${L('金色があなた', 'Gold = you')}</small>` : ''}</p><ul>${TITLES.map(([, t], i) => `<li${t === mine ? ' aria-current="true"' : ''}><span class="qr-dn">${esc(ttlT(t))}</span><span class="qr-db"><i style="width:${(p[i] / mx * 100).toFixed(1)}%"></i></span><b>${p[i] > 0 && p[i] < 1 ? L('1%未満', '<1%') : Math.round(p[i]) + '%'}</b></li>`).join('')}</ul></div>`;
}

// ---------- 画面 ----------
const esc = s => H.esc(String(s));
export function quizInner() {
  if (failed) return `<p class="hint">読み込めませんでした。通信のよい所で開き直してください。</p>`;
  if (!D) return `<p class="hint">読み込み中…</p>`;
  if (Q.stage === 'play') return viewPlay();
  if (Q.stage === 'result') return viewResult();
  if (Q.stage === 'make') return viewMake();
  if (Q.stage === 'rank') return viewRank();
  if (Q.stage === 'own') return viewOwn();
  return viewTop();
}
// 言葉の切り替え（12/18）：クイズのはじめの画面の右上
const langSeg = () => `<div class="quiz-lang seg" role="group" aria-label="Language">${[['ja', '日本語'], ['en', 'English']].map(([v, t]) => `<button data-qa="lang" data-v="${v}" aria-pressed="${LANG === v}">${t}</button>`).join('')}</div>`;
function viewTop() {
  const n = M.list?.length || 0;
  const mineBody = M.list ? (n ? `<p class="quiz-rec">いま ${n}問</p>${recLine(stats(KEY2), Math.min(N, n))}` : '<p class="quiz-rec">まだ問題がありません。最初の1問を作ってみませんか？</p>')
    : M.err ? '<p class="quiz-rec">問題を受け取れませんでした（通信できる所で）。<button class="link-btn" data-qa="reload">もう一度</button></p>' : '<p class="quiz-rec">読み込み中…</p>';
  const best = CHAL.map(n => chalBest(n)).some(Boolean) ? `<p class="quiz-rec">${L('自己ベスト', 'Personal best')}<br>${CHAL.map(n => { const b = chalBest(n); return b ? `${n}${L('問', '')} ${b.right}・${mmss(b.ms)}` : ''; }).filter(Boolean).join('<br>')}</p>` : `<p class="quiz-rec">${L('50問・100問で腕だめし', 'Test yourself with 50 or 100')}</p>`;
  return `${langSeg()}<section class="card-sec quiz-top quiz-hero">
    <img class="quiz-emblem" src="icons/know/quiz.svg" alt="">
    <div class="sec-head"><h2>${L('夜渡りクイズ', 'Nightfarer Quiz')}<button class="info-btn" data-qa="info" aria-label="${L('夜渡りクイズの説明', 'About the quiz')}" aria-expanded="${Q.info}">!</button></h2></div>
    ${Q.info ? `<p class="hint info-text">${L(`アプリに入っているデータ（神攻略wiki の武器・戦技・魔術・祈祷・遺物効果・付帯効果・道具・拠点・夜の王・襲撃イベント・夜渡りのステータス、敵のカット率・状態異常の耐性は PvE Stats）から、4択の問題を自動で作ります。1回${N}問。毎回ちがう問題が出ます。下のボタンで問題の種類をしぼれます（左で大枠、右でその中を細かく選べます）。おかしな問題は、答えたあとの「この問題おかしい？」から知らせてください。`,
      `Multiple-choice questions are made automatically from the app's data (weapons, skills, incantations, Nightlords, raids, Nightfarer stats, enemy damage negation and status resistance). ${N} questions per round, different every time. Use the buttons below to narrow the question types. English names are translated by the app and may differ slightly from the in-game text.`)}</p>` : ''}
    ${recLine(stats(), N)}
    <div class="quiz-cat-head"><span>${L('出題範囲', 'Topics')}</span></div>
    ${topicWheels()}
    <button class="primary" data-qa="start">${L(`はじめる（${N}問）`, `Start (${N} questions)`)}</button>
  </section>
  <div class="quiz-duo${isEn() ? ' solo' : ''}">
  <section class="card-sec quiz-top">
    <div class="sec-head"><h2>${L('夜渡り知識王', 'Lore Master')}<button class="info-btn" data-qa="info4" aria-label="${L('夜渡り知識王の説明', 'About Lore Master')}" aria-expanded="${Q.info4}">!</button></h2></div>
    ${best}
    <button class="link-btn quiz-rank-btn" data-qa="rank">${L('ランキングを見る', 'View ranking')}</button>
    <div class="quiz-btns">${CHAL.map(n => `<button class="ghost" data-qa="chal" data-v="${n}">${n}${L('問', ' questions')}</button>`).join('')}</div>
  </section>
  ${isEn() ? '' : `<section class="card-sec quiz-top">
    <div class="sec-head"><h2>みんなの問題<button class="info-btn" data-qa="info2" aria-label="みんなの問題の説明" aria-expanded="${Q.info2}">!</button></h2></div>
    ${mineBody}
    <button class="link-btn quiz-rank-btn" data-qa="own">自分の問題を見る</button>
    <div class="quiz-btns">${n ? `<button class="ghost" data-qa="startMine">はじめる（${Math.min(N, n)}問）</button>` : ''}<button class="ghost" data-qa="make">問題を作る</button></div>
  </section>`}
  </div>
  ${Q.info4 ? `<p class="hint info-text quiz-duo-info">${L(`${CHAL.join('問・')}問を続けて解きます。50問には、みんなの問題も混ざります。正解数が多い順、同じなら速い順に、自己ベストでランキングへ載ります（週ごとは月曜0時に新しくなります）。名前は出ません。途中でやめたときは記録されません。100問をやりきると、正解数に応じた称号がもらえます。`,
    `Answer ${CHAL.join(' or ')} questions in a row. Your best run goes on the ranking (most correct, then fastest; the weekly board resets Monday 0:00 JST). No names are shown. Quitting midway is not recorded. Finish 100 questions to earn a title based on your score.`)}</p>${titleList()}` : ''}
  ${Q.info2 && !isEn() ? `<p class="hint info-text quiz-duo-info">だれかが作った4択の問題です。管理人が確かめたものだけが出ます。作った人の名前は出ません。おかしな問題は、答えたあとの「この問題おかしい？」から知らせてください。作った人に正答率を見せるため、初めて答えたときの正解・不正解を、名前なしで数えています。</p>` : ''}`;
}
// 自分の問題（12/23 おたより）：問題ごとの初回正答率。出すのは公開中のものだけ。だれが答えたかは出さない
function viewOwn() {
  const row = x => { const p = x.n ? Math.round(x.r / x.n * 100) : 0;
    return `<li><p>${esc(x.q)}</p>${x.n ? `<span class="qr-db"><i style="width:${p}%"></i></span><div class="qo-n"><b>${p}%</b><span>${x.n}人中${x.r}人が正解</span></div>` : '<div class="qo-n"><span>まだだれも答えていません</span></div>'}</li>`; };
  const body = O.list ? (O.list.length ? `<ul class="qo-list">${O.list.map(row).join('')}</ul>` : '<p class="quiz-rec">公開された自分の問題は、まだありません</p><button class="ghost" data-qa="make">問題を作る</button>')
    : O.err ? '<p class="quiz-rec">受け取れませんでした（通信できる所で）。<button class="link-btn" data-qa="own">もう一度</button></p>' : '<p class="quiz-rec">読み込み中…</p>';
  return `<section class="card-sec quiz-own">
    <div class="sec-head"><h2>自分の問題<button class="info-btn" data-qa="info6" aria-label="初回正答率の説明" aria-expanded="${!!Q.info6}">!</button></h2>${O.list?.length ? '<span class="val">初回正答率</span>' : ''}</div>
    ${Q.info6 ? '<p class="hint info-text">公開された自分の問題に、初めて答えた人のうち何％が正解したかです。同じ人の2回目からと、自分で解いた分は数えません。反映まで数分かかります。</p>' : ''}
    ${body}
    <button class="ghost quiz-back" data-qa="quit">はじめの画面へ</button>
  </section>`;
}
function viewMake() {
  const d = Q.draft, left = LIM.day - sentToday(), f = (k, v, max, ph, i) => `<input type="text" class="quiz-in" data-qf="${k}"${i != null ? ` data-i="${i}"` : ''} maxlength="${max}" value="${esc(v)}" placeholder="${ph}" autocomplete="off">`;
  return `<section class="card-sec quiz-make">
    <div class="sec-head"><h2>問題を作る<button class="info-btn" data-qa="info3" aria-label="問題の作り方" aria-expanded="${Q.info3}">!</button></h2><span class="val">今日あと ${Math.max(0, left)}問</span></div>
    ${Q.info3 ? `<p class="hint info-text">4択の問題を作って送れます。管理人が確かめてから「みんなの問題」に反映される仕組みなので、確認の結果反映されないものもあります。理由の公開などは対応できません。悪しからず。1日${LIM.day}問まで送信が可能です。作成者の名前は出ません。選択肢は自動的に順番が変わります。</p>` : ''}
    <label class="quiz-f"><span>問題文</span><textarea class="quiz-in" data-qf="q" maxlength="${LIM.q}" rows="2" placeholder="例：追跡者の得意武器は？">${esc(d.q)}</textarea></label>
    <label class="quiz-f"><span class="ok">正解</span>${f('ok', d.ok, LIM.c, '正しい答え')}</label>
    <div class="quiz-f"><span class="ng">まちがい</span>${d.ng.map((x, i) => f('ng', x, LIM.c, `まちがいの答え${i + 1}`, i)).join('')}</div>
    <label class="quiz-f"><span>ひとこと解説（なくてもよい）</span>${f('note', d.note, LIM.note, '答えたあとに出る一言')}</label>
    <button class="primary" data-qa="send" ${Q.sending || left <= 0 ? 'disabled' : ''}>${Q.sending ? '送っています…' : left <= 0 ? '今日はもう送れません' : '送る'}</button>
    <button class="link-btn quiz-quit" data-qa="quit">やめる</button>
  </section>`;
}
// 問題の種類の札（案3）。絵は問題文に出てくる夜の王・夜渡りの顔（答えの絵は出さない）
const CAT = { artWeapon: '武器', buffWeapon: '武器', favWeapon: '武器', weaponArt: '武器', wtype: '武器', incAttr: '魔術・祈祷',
  relicChar: '遺物', effMult: '遺物・付帯', stackable: '遺物・付帯', charStatBest: '夜渡り', statBestChar: '夜渡り', charStatNum: '夜渡り',
  nightBoss: '夜の王', bossGuess: 'ボス不明', raid: '襲撃', enemyCut: '敵', statusEff: '敵', baseBoss: '拠点', itemLv3: '道具', mine: 'みんなの問題' };
const nmOf = (cat, ja) => isEn() ? (ENG?.[cat]?.[ja] || '\u0000') : ja;  // 問題文に名前が入っているかを見るとき用（訳がなければ当たらない文字）
const artOf = q => { const l = D.LO.find(x => q.q.includes(nmOf('lord', x.name))); if (l) return `icons/lords/${l.id}.png`;
  const c = D.CH.CHARS.find(x => q.q.includes(nmOf('char', x.name))); return c ? `icons/chars/${c.id}.png` : ''; };
const catOf = k => { const c = CAT[k] || ''; return isEn() ? (ENG?.cat?.[c] || '') : c; };
const MARK = ['A', 'B', 'C', 'D'];
// 進み具合の星（案1）：正解は金、まちがいは消えた星、いまの問題は輪。20問より多いときは棒
function stars(list, i, done) {
  if (list.length > 20) return `<div class="quiz-bar" aria-hidden="true"><span style="transform:scaleX(${(i + (done ? 1 : 0)) / list.length})"></span></div>`;
  return `<div class="quiz-stars" aria-hidden="true">${list.map((q, k) => `<span class="${q.picked == null || (k === i && !done) ? (k === i ? 'now' : '') : q.picked === q.ans ? 'ok' : 'ng'}">★</span>`).join('')}</div>`;
}
function viewPlay() {
  const q = Q.list[Q.i], done = Q.picked != null, last = Q.i === Q.list.length - 1, art = artOf(q), cat = catOf(q.kind);
  return `<section class="card-sec quiz-play">
    <div class="sec-head"><span class="quiz-no">${Q.i + 1} / ${Q.list.length}</span>${Q.chal ? `<span class="quiz-clock" aria-label="${L('経過時間', 'Elapsed time')}">${mmss(Math.floor((Date.now() - Q.t0) / 1000) * 1000)}</span>` : `<span class="val">${L('正解', 'Correct')} ${Q.right}</span>`}</div>
    ${stars(Q.list, Q.i, done)}
    <div class="quiz-qbox">${cat ? `<span class="quiz-cat">${cat}</span>` : ''}${art ? `<img class="quiz-art" src="${art}" alt="">` : ''}<p class="quiz-q">${esc(q.q)}</p></div>
    <div class="quiz-choices">${q.choices.map((c, i) => {
      const st = !done ? '' : i === q.ans ? 'ok' : i === Q.picked ? 'ng' : 'off';
      return `<button class="quiz-choice ${st}" data-qa="ans" data-v="${i}" ${done ? 'aria-disabled="true"' : ''}><i class="quiz-mark" aria-hidden="true">${MARK[i]}</i><span>${esc(c)}</span></button>`;
    }).join('')}</div>
    ${done ? `<button class="primary quiz-next" data-qa="next">${last ? L('結果を見る', 'See results') : L('次へ', 'Next')}</button>
      <div class="quiz-note ${Q.picked === q.ans ? 'ok' : 'ng'}" role="status"><b>${Q.picked === q.ans ? L('正解！', 'Correct!') : L('ざんねん', 'Not quite')}</b><span>${esc(q.note)}</span></div>
      ${repRow(q)}` : ''}
    <button class="link-btn quiz-quit" data-qa="quit">${L('やめる', 'Quit')}</button>
  </section>`;
}
// 答えたあとの「次へ」は説明より上に置く（12/18 てち：説明の下だと下のタブに隠れて、スクロールしないと押せなかった）
// 「この問題おかしい？」：押すと確かめてから、管理人に知らせる（1問に1回）
// アプリの問題（12/18 てち）は番号がないので、問題文で覚えて「誤りの報告」としておたよりに届ける
const repKey = q => q.kind === 'mine' ? q.id : 'app:' + q.q;
const repRow = q => Q.reported[repKey(q)] ? `<p class="quiz-rep done">${L('管理人に知らせました', 'Reported. Thank you!')}</p>`
  : Q.rep === repKey(q) ? `<div class="quiz-rep ask"><span>${L('管理人に知らせますか？', 'Report this question?')}</span><button class="ghost small" data-qa="repSend">${L('知らせる', 'Report')}</button><button class="link-btn" data-qa="repNo">${L('やめる', 'Cancel')}</button></div>`
  : `<button class="link-btn quiz-rep" data-qa="rep">${L('この問題おかしい？', 'Something wrong?')}</button>`;
function viewResult() {
  const miss = Q.list.filter(q => q.picked !== q.ans), n = Q.list.length, ttl = ttlT(titleOf(Q.right, n, Q.chal)), pct = Math.round(Q.right / n * 100);
  return `<section class="card-sec quiz-result">
    <div class="quiz-banner" role="img" aria-label="${L(`${n}問中${Q.right}問正解（${pct}%）`, `${Q.right} of ${n} correct (${pct}%)`)}"><small>${Q.chal ? L(`夜渡り知識王 ${Q.chal}問`, `Lore Master ${Q.chal}`) : Q.mode === 'mine' ? 'みんなの問題' : L('夜渡りクイズ', 'Nightfarer Quiz')}</small>
      <p class="quiz-score"><b>${Q.right}</b><span>/ ${n}</span></p><small>${L('正解率', 'Accuracy')} ${pct}%</small></div>
    ${n <= 20 ? stars(Q.list, -1, true) : ''}
    ${ttl ? `<p class="quiz-title"><small>${L('称号', 'Title')}</small><b>${ttl}</b></p>` : ''}
    ${Q.chal ? chalResult() : ''}
    <div class="quiz-btns">${Q.chal ? `<button class="ghost" data-qa="rank" data-v="${Q.chal}">${L('ランキング', 'Ranking')}</button>` : ''}<button class="ghost" data-qa="shareX">${L('Xで共有', 'Share on X')}</button></div>
    ${miss.length ? `<details class="opt quiz-miss"><summary>${L(`まちがえた問題（${miss.length}）`, `Missed questions (${miss.length})`)}</summary><div class="inner">${miss.map(q => `<div class="quiz-miss-row"><p>${esc(q.q)}</p><b>${esc(q.choices[q.ans])}</b></div>`).join('')}</div></details>` : `<p class="quiz-msg">${L('全問正解！', 'Perfect score!')}</p>`}
    <button class="primary" data-qa="${Q.chal ? 'chal' : Q.mode === 'mine' ? 'startMine' : 'start'}"${Q.chal ? ` data-v="${Q.chal}"` : ''}>${L('もう一度', 'Play again')}</button>
    <button class="ghost quiz-back" data-qa="quit">${L('はじめの画面へ', 'Back to quiz top')}</button>
  </section>`;
}

// チャレンジの結果：かかった時間と、今週・全期間の順位
function chalResult() {
  const d = R.data[Q.chal], b = d?.boards, place = k => b?.[k]?.me ? L(`${b[k].me.rank}位`, `#${b[k].me.rank}`) : '-';
  const st = R.loading ? L('順位を確かめています…', 'Checking your rank…') : R.err ? L('順位を受け取れませんでした（記録はこの端末に残っています）', 'Could not load your rank (your record is saved on this device)') : b ? L(`今週 ${place('week')}・全期間 ${place('all')}`, `This week ${place('week')} · All time ${place('all')}`) : '';
  return `<p class="quiz-time">${L(`${Q.chal}問・${mmss(Q.ms)}`, `${Q.chal} questions · ${mmss(Q.ms)}`)}</p>
    ${st ? `<p class="quiz-rec qr-place">${st}</p>` : ''}`;
}
function viewRank() {
  const seg = (qa, list, cur) => `<div class="seg">${list.map(([v, t]) => `<button data-qa="${qa}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;
  return `<section class="card-sec quiz-rank">
    <div class="sec-head"><h2>${L('夜渡り知識王のランキング', 'Lore Master Ranking')}<button class="info-btn" data-qa="info5" aria-label="${L('称号の一覧', 'Titles')}" aria-expanded="${!!Q.info5}">!</button></h2></div>
    ${Q.info5 ? titleList() : ''}
    ${seg('rankMode', CHAL.map(n => [n, `${n}${L('問', ' questions')}`]), R.mode)}
    ${seg('rankPeriod', [['week', L('今週', 'This week')], ['all', L('全期間', 'All time')]], R.period)}
    ${rankHtml(R.mode, R.period)}
    <button class="ghost quiz-back" data-qa="quit">${L('はじめの画面へ', 'Back to quiz top')}</button>
  </section>`;
}
let clock = 0;
function paint() {
  const root = document.getElementById('quiz-root');
  if (root) root.innerHTML = quizInner();
  const run = Q.stage === 'play' && Q.chal && !(Q.i === Q.list.length - 1 && Q.picked != null);
  if (run && !clock) clock = setInterval(() => { const el = document.querySelector('#quiz-root .quiz-clock'); if (!el || Q.stage !== 'play') { clearInterval(clock); clock = 0; return; } el.textContent = mmss(Math.floor((Date.now() - Q.t0) / 1000) * 1000); }, 1000);
  if (!run && clock) { clearInterval(clock); clock = 0; }
}
function act(a, v) {
  if (a === 'info' || a === 'info2' || a === 'info3' || a === 'info4' || a === 'info5' || a === 'info6') Q[a] = !Q[a];  // info5：ランキングの「!」＝称号の一覧（12/18 てち）
  if (a === 'start') { const list = newList(N, pickedKinds());
    if (!list.length) return H.toast(L('この種類では問題を作れませんでした。ほかの種類も選んでください', 'No questions for this choice. Please pick another type.'));
    Object.assign(Q, { stage: 'play', mode: 'app', chal: 0, list, i: 0, picked: null, right: 0 }); }
  if (a === 'startMine') { if (!M.list?.length) return; Object.assign(Q, { stage: 'play', mode: 'mine', chal: 0, list: mineList(), i: 0, picked: null, right: 0, rep: null }); }
  if (a === 'chal' && CHAL.includes(+v)) { Object.assign(Q, { stage: 'play', mode: 'chal', chal: +v, list: chalList(+v), i: 0, picked: null, right: 0, rep: null, t0: Date.now(), ms: 0 }); }
  if (a === 'rank') { Q.stage = 'rank'; if (CHAL.includes(+v)) R.mode = +v; if (!R.data[R.mode]) rankLoad({ type: 'quiz_rank', mode: R.mode }); }
  if (a === 'rankMode' && CHAL.includes(+v)) { R.mode = +v; R.err = false; if (!R.data[R.mode]) rankLoad({ type: 'quiz_rank', mode: R.mode }); }
  if (a === 'rankPeriod' && (v === 'week' || v === 'all')) R.period = v;
  if (a === 'shareX') return shareX();
  if (a === 'lang' && (v === 'ja' || v === 'en') && v !== LANG) { LANG = v; try { localStorage.setItem('yowatari-quiz-lang', v); } catch { /* 覚えられなくても切り替わる */ } }
  if (a === 'rankReload') rankLoad({ type: 'quiz_rank', mode: R.mode });
  if (a === 'reload') loadMine(true);
  if (a === 'make') Q.stage = 'make';
  if (a === 'own') { Q.stage = 'own'; ownLoad(); }
  if (a === 'send') return send();
  if (a === 'rep') Q.rep = repKey(Q.list[Q.i]);
  if (a === 'repNo') Q.rep = null;
  if (a === 'repSend') { const q = Q.list[Q.i], id = repKey(q); Q.rep = null;
    const body = q.kind === 'mine' ? { type: 'quiz_report', id, reason: 'odd' }
      : { type: 'report', enemy: `クイズ（${CAT[q.kind] || q.kind}）`, text: `この問題おかしい？：${q.q}　正解とされた答え「${q.choices[q.ans]}」　選択肢：${q.choices.join('／')}` };
    H.post(body).then(r => { if (!r?.ok) throw new Error(); Q.reported[id] = true; paint(); }, () => H.toast('送れませんでした。通信できる所でもう一度お試しください')); }
  if (a === 'ans' && Q.picked == null) { const q = Q.list[Q.i]; Q.picked = +v; q.picked = +v; if (+v === q.ans) Q.right++;
    if (q.kind === 'mine') noteAns(q.id, +v === q.ans);
    if (Q.chal && Q.i === Q.list.length - 1) Q.ms = Date.now() - Q.t0; }  // チャレンジの時間は、最後の問題に答えたところまで
  if (a === 'next') {
    if (Q.i < Q.list.length - 1) { Q.i++; Q.picked = null; }
    else if (Q.chal) { Q.stage = 'result'; const rec = { right: Q.right, ms: Q.ms }; saveChal(Q.chal, rec); R.mode = Q.chal; R.data[Q.chal] = null;
      rankLoad({ type: 'quiz_score', mode: Q.chal, right: Q.right, ms: Q.ms }); }
    else { Q.stage = 'result'; addStats(Q.right, Q.list.length); }
    if (Q.stage === 'result') sendAns();
  }
  if (a === 'quit') { Q.stage = 'top'; loadMine(); sendAns(); }
  if (a === 'next') Q.rep = null;
  paint();
  // 答えたときも含めて、画面はページのいちばん上に（12/17 てち）。クイズの枠に合わせると、解説で縦に伸びたときに「‹ 知識」が隠れる所まで少し下がっていた
  if (['start', 'startMine', 'chal', 'rank', 'next', 'quit', 'make', 'ans', 'own'].includes(a)) window.scrollTo({ top: 0, behavior: 'auto' });
}
// 左上の「知識」で出たあと、もう一度クイズを開いたら、ランキング・結果ではなくはじめの画面から（12/18 てち）。解いている途中と、作りかけの問題はそのまま
document.addEventListener('click', e => {
  if (e.target.closest?.('.know-back') && (Q.stage === 'rank' || Q.stage === 'result' || Q.stage === 'own')) { Q.stage = 'top'; loadMine(); }
}, true);
document.addEventListener('click', e => {
  const t = e.target.closest('[data-qa]');
  if (t && t.closest('#quiz-root')) act(t.dataset.qa, t.dataset.v);
});
// 問題を送る（12/16）。全部うめて、4つがちがう答えで、ふさわしくない言葉がないときだけ
function send() {
  const d = Q.draft, clean = x => String(x || '').trim(), q = clean(d.q), ok = clean(d.ok), ng = d.ng.map(clean), note = clean(d.note);
  if (!q || !ok || ng.some(x => !x)) { H.toast('問題文・正解・まちがい3つを入れてください'); return; }
  if (new Set([ok, ...ng]).size !== 4) { H.toast('4つの答えは、それぞれちがう言葉にしてください'); return; }
  if ([q, ok, note, ...ng].some(ngHit)) { H.toast('不適切な言葉が含まれているため送れません'); return; }
  if (sentToday() >= LIM.day) { H.toast(`今日はもう${LIM.day}問送りました。明日また送れます`); return; }
  Q.sending = true; paint();
  H.post({ type: 'quiz_put', q, ok, ng, note }).then(r => {
    Q.sending = false;
    if (r?.error === 'limit') { H.toast(`今日はもう${LIM.day}問送りました。明日また送れます`); paint(); return; }
    if (r?.error === 'ng') { H.toast('不適切な言葉が含まれているため送れません'); paint(); return; }
    if (!r?.ok) throw new Error();
    addSent(); Q.draft = { q: '', ok: '', ng: ['', '', ''], note: '' }; Q.stage = 'top'; paint();
    H.toast('送りました。管理人が確かめたら「みんなの問題」に出ます');
    document.querySelector('#quiz-root .card-sec')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }).catch(() => { Q.sending = false; paint(); H.toast('送れませんでした。通信できる所でもう一度お試しください'); });
}
// 作る画面の入力は、書き換えのたびに覚えておく（画面を作り直しても消えないように）
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset?.qf || !t.closest('#quiz-root')) return;
  if (t.dataset.qf === 'ng') Q.draft.ng[+t.dataset.i] = t.value; else Q.draft[t.dataset.qf] = t.value;
});
