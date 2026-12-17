// 夜渡り日記 アプリ本体
import { LORDS } from '../data/lords.js';
import { CHARS, FAV_WEAPONS } from '../data/characters.js';
import { OPT, EFF_NORMAL_ROWS, EFF_DEEP_ROWS, DEMERIT_ROWS } from '../data/effects.js';
import { VESSEL_ROWS } from '../data/vessels.js';
import { SPECIAL_ROWS, SHOP_ROWS, SHOP_SRC } from '../data/relics.js';
import { COLORS, SIZES, KINDS, STYLES, SPEC_SORC, SPEC_INC, WEAPON_TYPES, LOSS_AT, MODES, PARTY, MATCH, DEPTHS, RUN_FLAGS, SHIFTS } from '../data/labels.js';
import { HELP } from '../data/help.js';
import { NIGHT_BOSSES } from '../data/night_bosses.js';
import { CLUE_EVENTS } from '../data/boss_clues.js';
import { ROWS as BUFF_ROWS } from '../data/dex_buffs.js';
import { load, save, exportJson, exportCsv, readJsonFile } from './store.js';
import { scanRelics } from './scan.js';
import { initKotsubo, viewKotsubo, kotsuboAct, kotsuboSub, startKotsubo, kotsuboBusy, takeKAnchor, REACT_PER_DAY } from './kotsubo.js';
import { initKnowledge, viewKnowledge, knowledgeAct, knowledgeSub, knowledgeWheel, dexInput } from './knowledge.js';
import { ngHit } from '../data/ngwords.js';
import { PRIVACY, PRIVACY_UPDATED } from '../data/privacy.js';
import { CHANGELOG } from '../data/changelog.js';
import { COMMENT_TEMPLATES, COMMENT_GROUPS, COMMENT_WORDS, COMMENT_CONJ, COMMENT_T_START, commentFull } from '../data/comments.js';

// ---------- 遺物効果の組み立て ----------
function optsFor(name) {
  if (!name.includes('○○')) return null;
  if (name.includes('魔術を強化')) return OPT.SORC;
  if (name.includes('祈祷を強化')) return OPT.INC;
  if (name.includes('最大HP上昇')) return OPT.SHIELD;
  if (name.includes('最大FP上昇')) return OPT.CAT;
  if (name.includes('潜在する力')) return OPT.POT;
  return OPT.W;
}

function buildFamilies(rows, prefix) {
  return rows.map(([rawCat, name, lv, dem], fi) => {
    const fid = `${prefix}${fi}`;
    const m = rawCat.match(/^キャラ固有：(.+)$/);
    const cat = m ? 'キャラ固有' : rawCat;
    const charName = m ? m[1] : null;
    const opts = optsFor(name);
    const base = name.replace(/\+$/, '');
    let levels;
    if (opts) levels = opts.map((o, i) => ({ id: `${fid}_v${i}`, fid, lv: 0, variant: o, cat, name: name.replace('○○', o), dem }));
    else if (lv) levels = lv.map(l => ({ id: `${fid}_${l}`, fid, lv: l, cat, name: l ? `${base}+${l}` : base, dem }));
    else levels = [{ id: fid, fid, lv: 0, cat, name, dem }];
    return { fid, cat, charName, name: opts ? name : base, max: lv ? lv[lv.length - 1] : 0, hasLv: !!lv, opts, levels, dem };
  });
}
const catsOf = fams => [...new Set(fams.map(f => f.cat))];
const NORMAL_FAMS = buildFamilies(EFF_NORMAL_ROWS, 'n');
const DEEP_FAMS = buildFamilies(EFF_DEEP_ROWS, 'p');
const DEMERIT_FAMS = buildFamilies(DEMERIT_ROWS.map(([c, n]) => [c, n, null, null]), 'm');
const FAM = Object.fromEntries([...NORMAL_FAMS, ...DEEP_FAMS, ...DEMERIT_FAMS].map(f => [f.fid, f]));
const ALL_EFF = {};
const nameMap = (fams, label) => Object.fromEntries(fams.flatMap(f => f.levels).map(e => { e.label = e.name + label; ALL_EFF[e.id] = e; return [e.name, e.id]; }));
const NAME_N = nameMap(NORMAL_FAMS, ''), NAME_P = nameMap(DEEP_FAMS, '（深層）'), NAME_M = nameMap(DEMERIT_FAMS, '（デメリット）');
// 1つの遺物に同時に付かない組み合わせ（出典：神攻略wiki「遺物効果」の「遺物効果組み合わせのルール」）
//   ・同じ効果（+の数字違い・○○の種類違いも同じ効果）　・キャラ固有の効果どうし　・同じ「効果分類」の効果どうし
//   ・深層のデメリットは、同じデメリットだけが付かない（似たデメリットは付くことがある）
//   ・夜の王の遺物・固有遺物などは、この決まりの外（効果を選ばないので、ここでは調べない）
const EFF_GROUPS = [
  ['攻撃力', ['○○の攻撃力上昇', '○○の武器種を3つ以上装備していると攻撃力上昇', '物理攻撃力上昇', '魔力攻撃力上昇', '炎攻撃力上昇', '雷攻撃力上昇', '聖攻撃力上昇', '属性攻撃力上昇',
    '脂アイテム使用時、追加で物理攻撃力上昇', '通常攻撃の1段目強化', '致命の一撃強化', '魔術強化', '祈祷強化', '咆哮とブレス強化', '両手持ちの、体勢を崩す力上昇', '二刀持ちの、体勢を崩す力上昇',
    '攻撃を受けると攻撃力上昇', '封牢の囚を倒す度、攻撃力上昇', '夜の侵入者を倒す度、攻撃力上昇', 'ガードカウンター強化', 'ガードカウンターに、自身の現在HPの一部を加える',
    '周囲で睡眠状態の発生時、攻撃力上昇', '周囲で発狂状態の発生時、攻撃力上昇']],
  ['攻撃でHP', ['○○の攻撃でHP回復']],
  ['攻撃でFP', ['○○の攻撃でFP回復']],
  ['魔術/祈祷', ['○○の魔術を強化', '○○の祈祷を強化']],
];
const effGroupOf = f => f.name.startsWith('出撃時の武器の戦技を') ? '出撃時の武器（戦技）' : /^出撃時の武器に.+を付加$/.test(f.name) ? '出撃時の武器（付加）'
  : EFF_GROUPS.find(([, names]) => names.includes(f.name))?.[0] || null;
// 効果の一族 f を、同じ遺物のほかの効果（id の並び）と一緒に付けられない理由。付けられるなら null
function effClash(f, otherIds) {
  for (const id of otherIds) {
    const o = id && ALL_EFF[id] && FAM[ALL_EFF[id].fid]; if (!o) continue;
    if (o.fid === f.fid) return '同じ効果がもう付いています';
    if (f.cat === 'キャラ固有' && o.cat === 'キャラ固有') return 'キャラ固有の効果は1つまで';
    const g = effGroupOf(f); if (g && g === effGroupOf(o)) return `「${g}」の効果は1つまで`;
  }
  return null;
}
// 深層の効果に、その段階でデメリットが付くか
const demeritAllowed = e => !!e && e.dem !== null && e.dem !== undefined && (e.dem <= 0 || e.lv >= e.dem);
const COLOR = byIdEarly(COLORS);
// 遺物の名前は「大きさ＋色＋種類」で決まる。大きさ＝効果スロット数
const SIZE = Object.fromEntries(SIZES.map(x => [x.n, x]));
const KIND = byIdEarly(KINDS);
// 大きさは効果の数で決まる（3=壮大、2=端正、1=繊細）
const relicName = r => { if (r.special) return SPECIAL[r.special].name; const n = r.effects.filter(Boolean).length; return `${n ? SIZE[n].name + 'な' : ''}${COLOR[r.color].word}${KIND[r.kind].word}`; };
function byIdEarly(arr) { return Object.fromEntries(arr.map(x => [x.id, x])); }
// 献器：スロット色（r/b/y/g、* は全色OK）。charId 'common' は全員が使える聖杯
const VC = { r: 'red', b: 'blue', y: 'yellow', g: 'green', '*': 'any' };
const VESSELS = VESSEL_ROWS.map(([charId, name, s, d]) => ({ id: name, charId, name, normal: [...s].map(c => VC[c]), deep: [...d].map(c => VC[c]) }));
const VESSEL = Object.fromEntries(VESSELS.map(v => [v.id, v]));
const vesselsFor = charId => VESSELS.filter(v => v.charId === charId || v.charId === 'common');
// 献器は選ばない。入っている遺物の色がすべて収まる献器（夜渡りの献器と共通の聖杯）を自動で探す。
// override：{ k, i, r } を渡すと「その枠をその遺物にしたら」で調べる（置ける色かどうかの判定に使う）
function fitVessel(d, override) {
  if (!d.charId) return null;
  const at = (k, j) => override && override.k === k && override.i === j ? override.r : d[k][j];
  // 収まる献器がいくつかあるときは、白い枠（どの色でも可）が空いたまま残るものを先に選ぶ（12/2 おたより：白い枠が見えないことがあったため）
  let best = null, bestFree = -1;
  const list = vesselsFor(d.charId), cur = list.find(v => v.id === d.vesselId);  // 同じくらいなら、今の献器のまま（保存のたびに変わらないように）
  for (const v of cur ? [cur, ...list.filter(x => x !== cur)] : list) {
    let free = 0;
    const ok = ['normal', 'deep'].every(k => { const rs = [0, 1, 2].map(j => at(k, j)), a = arrangeSlots(v[k], rs); if (!a) return false; free += [0, 1, 2].filter(s => v[k][s] === 'any' && !a.includes(s)).length; return true; });
    if (ok && free > bestFree) { best = v; bestFree = free; }
  }
  return best;
}
// 遺物を入れた順番は問わない：3つの遺物を、献器の3つの枠のどれかの並びに収まるかを調べる（白い枠＝any はどの色でも入る）。
// 収まれば「遺物 j → 枠 out[j]」の並びを返す（空きの遺物は null）。収まらなければ null
function arrangeSlots(slots, relics) {
  const out = [null, null, null], used = [false, false, false];
  const go = j => {
    if (j === 3) return true;
    if (!relics[j]) return go(j + 1);
    for (let s = 0; s < 3; s++) if (!used[s] && fits(slots[s], relics[j])) { used[s] = true; out[j] = s; if (go(j + 1)) return true; used[s] = false; out[j] = null; }
    return false;
  };
  return go(0) ? out : null;
}
// 今編集中の枠に、その色の遺物を置いても、どれかの献器に収まるか
const canColor = color => { const { k, i } = S.edit.slot; return !!fitVessel(S.edit.data, { k, i, r: { color } }); };
const specialOk = x => !x.color || canColor(x.color);
const fits = (slotColor, relic) => slotColor === 'any' || !relic.color || slotColor === relic.color;
// 外から来た遺物（共有リンク・みんなのビルド・前に取り込んだもの）を、実在の色・効果・特別な遺物だけの形に作り直す。
// 知らない値は捨てる（細工された文字が画面に入ってプログラムとして動くのを防ぐ。壊れたデータで画面が止まるのも防ぐ）
const own = (o, id) => typeof id === 'string' && Object.hasOwn(o, id);
function cleanRelic(r, k) {
  if (!r || typeof r !== 'object') return null;
  const blank = [null, null, null];
  if (r.special != null) {
    if (!own(SPECIAL, r.special)) return null;
    const sp = SPECIAL[r.special];
    return { special: sp.id, color: sp.color || (own(COLOR, r.color) ? r.color : 'red'), kind: 'normal', effects: [...blank], demerits: [...blank], size: sp.effects.length };
  }
  if (!own(COLOR, r.color)) return null;
  // 効果の id の頭の文字：表 n・深層 p・デメリット m
  const ids = (a, pre) => [0, 1, 2].map(j => { const id = Array.isArray(a) ? a[j] : null; return own(ALL_EFF, id) && ALL_EFF[id].fid[0] === pre ? id : null; });
  return { size: [1, 2, 3].includes(r.size) ? r.size : 3, color: r.color, kind: k === 'deep' ? 'deep' : 'normal',
    effects: ids(r.effects, k === 'deep' ? 'p' : 'n'), demerits: k === 'deep' ? ids(r.demerits, 'm') : [...blank] };
}
// ビルドの表・深層の3枠をまとめて作り直す
const cleanSlots = (a, k) => [0, 1, 2].map(j => cleanRelic(Array.isArray(a) ? a[j] : null, k));

// 夜の王（常夜含む）の遺物・夜渡りの固有遺物（出典: 神攻略wiki 遺物ページ）
const SPECIALS = SPECIAL_ROWS.map(([type, who, name, color, effects], i) => ({ id: 'sp' + i, type, who, name, color, effects }));
const SPECIAL = byIdEarly(SPECIALS);
const fitsSpecial = (sc, sp) => sc === 'any' || !sp.color || sp.color === sc;
// ビルドの型・メイン武器
const byId = arr => Object.fromEntries(arr.map(x => [x.id, x]));
const RUN_FLAG = byId(RUN_FLAGS), SHIFT = byId(SHIFTS);
// 印の表示名。地変は種類があれば「地変：火口」のように出す
const flagName = (x, r) => x === 'shift' && r.shift ? `地変：${SHIFT[r.shift]?.name ?? r.shift}` : x === 'event' && EVENT[r.event] ? `${EVENT[r.event].kind === 'raid' ? '襲撃' : 'イベント'}：${EVENT[r.event].name}` : RUN_FLAG[x]?.name ?? x;
// 襲撃イベント・発生イベント（12/9 おたより）。同じ遠征ではどちらか1つしか起きないので、1つだけ選ぶ。候補はその夜の王で起きるもの（ボス不明チェッカーと同じ表）
const EVENT = Object.fromEntries(CLUE_EVENTS.map(e => [e.id, e]));
const eventsFor = f => { const l = f.lordId, deep = f.mode === 'deep';
  const list = CLUE_EVENTS.filter(e => e.lords.includes(l) || (deep && e.deepAny) || (f.shift === 'greathollow' && (e.caveAny || (e.caveLords || []).includes(l))));
  return list.length ? list : CLUE_EVENTS; };
// 倒した数・聖杯瓶・ルーン（12/9 おたより。任意。12/16 からは「参加する」の人だけ、みんなの統計用に送って集める。統計の画面にはまだ使わない）
const MORE = [['kills', '倒した数', 9999], ['flasks', '聖杯瓶', 99], ['runes', 'ルーン', 99999999]];
const numOf = (r, k) => { const m = MORE.find(x => x[0] === k); if (r[k] === '' || r[k] == null) return null; const n = Math.round(+r[k]); return Number.isFinite(n) && n >= 0 && n <= m[2] ? n : null; };
// 一緒に遊んだ人（12/9 おたより：フレンド別の戦績）。呼び名はこの端末の中だけ（みんなの統計には送らない）。デュオは1人・トリオは2人まで
const FRIEND_MAX_LEN = 16, FRIEND_KEEP = 12;  // 呼び名はゲームの名前と同じ16文字まで（12/11 おたより）
// 一緒に遊んだ人の呼び名。12/16 管理人：味方1・味方2ごとの名前に（friends は味方の並び。空きは ''。friendPos のある戦績だけ並びが味方の夜渡りとそろう）
const friendSlots = r => r.party === 'solo' ? [] : ('friend0' in r ? [r.friend0, r.friend1] : r.friends || []).slice(0, r.party === 'trio' ? 2 : 1).map(x => typeof x === 'string' ? x.trim().slice(0, FRIEND_MAX_LEN) : '');
const friendsOf = r => friendSlots(r).filter(Boolean);
const LORD = byId(LORDS), CHAR = byId(CHARS), LOSS = byId(LOSS_AT), MODE = byId(MODES), PARTYM = byId(PARTY), MATCHM = byId(MATCH);

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
const today = () => ymd(new Date());
function dateLabel(s) {
  if (!s) return '日付なし';
  if (s === today()) return '今日';
  if (s === daysAgo(1)) return '昨日';
  const [y, m, d] = s.split('-').map(Number);
  const wd = '日月火水木金土'[new Date(y, m - 1, d).getDay()];
  return `${y === new Date().getFullYear() ? '' : `${y}/`}${m}/${d}（${wd}）`;  // 今年以外は年も出す
}
const pct = p => Math.round(p * 100) + '%';
// 夜の王・夜渡りのアイコン（名前の左に置く）。画像は icons/lords, icons/chars（tools/make_unit_icons.py で作る）。
// <img> ではなく背景の絵にしている（<img> は画面を作り直すたびに読み込み直しになり、タブを切り替えるとアイコンが一瞬消えて点滅したため）
const ICON_DIR = { lord: 'lords', char: 'chars' };
const ICON_URL = {}, ICON_KEEP = [];  // 手元に置いたアイコン（下の「アイコンを手元に置く」）。まだなら普通に icons/ から読む
// ever：常夜の王のときは紫にする
const ico = (kind, id, ever) => id && ICON_DIR[kind] ? `<i class="ico${ever && kind === 'lord' ? ' ever' : ''}" style="background-image:url(${ICON_URL[`${kind}/${id}`] || `icons/${ICON_DIR[kind]}/${id}.png`})" aria-hidden="true"></i>` : '';
const lordName = (id, ever) => `${ico('lord', id, ever)}${LORD[id]?.name ?? id}`;
const charName = id => `${ico('char', id)}${CHAR[id]?.name ?? id}`;
const pressed = b => `aria-pressed="${b ? 'true' : 'false'}"`;

// ---------- sample data ----------
// サンプルデータは、開発用の手元の画面（localhost）でだけ「データ管理」に出す。公開版の利用者には出さない
// 開発用の画面か（dev.py が __DEV__ を入れる。スマホから 192.168.x.x で開いたときも開発用として扱う）
const DEV_HOST = !!window.__DEV__ || ['localhost', '127.0.0.1'].includes(location.hostname);
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function seed() {
  const ids = (a, map) => [...a.map(n => { if (n && !map[n]) throw new Error('unknown effect ' + n); return n && map[n]; }), null, null, null].slice(0, 3);
  const R = (size, color, kind, effects, demerits = []) => ({ size, color, kind, effects: ids(effects, kind === 'deep' ? NAME_P : NAME_N), demerits: ids(demerits, NAME_M) });
  const relics = [];
  const presets = [
    { id: 'p1', name: '追跡者・出血型', charId: 'wylder', vesselId: '追跡者の器', style: 'm_weapon', weaponType: '大剣', weaponName: '',
      normal: [R(3, 'red', 'normal', ['出撃時の武器に出血の状態異常を付加', '攻撃連続時、攻撃力上昇', '筋力+3']), R(1, 'red', 'normal', ['物理攻撃力上昇+1']), R(2, 'blue', 'normal', ['攻撃命中時、スタミナ回復', '生命力+2'])],
      deep: [R(2, 'red', 'deep', ['物理攻撃力上昇+3', '致命の一撃強化'], ['回避直後、カット率低下', null]), null, R(2, 'blue', 'deep', ['刺突カウンター発生時、HP回復+1', '物理カット率上昇+1'], ['聖杯瓶の回復量低下', 'すべての状態異常耐性低下'])] },
    { id: 'p2', name: '隠者・魔術型', charId: 'recluse', vesselId: '隠者の器', style: 's_spec', spec: ['輝剣', '重力'], weaponType: '杖', weaponName: '',
      normal: [R(2, 'blue', 'normal', ['FP持続回復', '重力の魔術を強化']), null, R(3, 'green', 'normal', ['輝剣の魔術を強化', '魔術/祈祷、効果時間延長', '知力+3'])],
      deep: [R(2, 'blue', 'deep', ['魔術強化+2', '魔力カット率上昇'], ['取得ルーン減少', null]), null, null] },
    { id: 'p3', name: '追跡者・耐久型', charId: 'wylder', vesselId: '追跡者の盃', style: 'm_halhal', weaponType: '直剣', weaponName: '',
      normal: [R(3, 'yellow', 'normal', ['スキルクールタイム軽減+1', 'アーツゲージ自然蓄積+2', '致命の一撃強化+1']), R(3, 'green', 'normal', ['物理カット率上昇', 'HP持続回復', '生命力+3']), null],
      deep: [null, null, null] },
  ];
  const rnd = mulberry32(20261122);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const lordDiff = { gladius: .15, adel: .1, gnoster: 0, maris: .05, libra: -.05, fulghor: -.1, caligo: -.15, final: -.25, harmonia: -.2, strages: -.2 };
  const charBias = { wylder: .08, guardian: .02, ironeye: 0, duchess: -.04, raider: .03, revenant: -.06, recluse: .05, executor: .06, scholar: -.02, undertaker: 0 };
  const runs = [];
  for (let i = 0; i < 64; i++) {
    const ago = Math.floor(Math.pow(rnd(), 1.4) * 45);
    const charId = rnd() < .45 ? 'wylder' : rnd() < .4 ? 'recluse' : pick(CHARS).id;
    const lordId = pick(LORDS).id;
    const mode = rnd() < .25 ? 'deep' : 'normal';
    const everdark = mode === 'normal' && rnd() < .2;
    const presetId = charId === 'wylder' ? (rnd() < .6 ? 'p1' : rnd() < .5 ? 'p3' : null) : charId === 'recluse' && rnd() < .7 ? 'p2' : null;
    const learn = (45 - ago) / 45 * .12;
    let p = .45 + lordDiff[lordId] + charBias[charId] + learn - (everdark ? .15 : 0) - (mode === 'deep' ? .1 : 0) + (presetId === 'p1' ? .08 : 0);
    const win = rnd() < p;
    const lossAt = win ? null : (r => r < .2 ? 'd1' : r < .45 ? 'd2' : 'final')(rnd());
    const depth = mode === 'deep' ? 1 + Math.floor(rnd() * 5) : 0, shift = rnd() < .35 ? pick(SHIFTS).id : '';  // 深度と地変も入れる（履歴の札の見た目を確かめるため）
    runs.push({ id: uid(), date: daysAgo(ago), lordId, everdark, mode, depth, flags: shift ? ['shift'] : [], shift, party: rnd() < .8 ? 'trio' : rnd() < .5 ? 'duo' : 'solo', charId, result: win ? 'win' : 'loss', lossAt, presetId, note: '', updatedAt: Date.now() - ago * 864e5 - i * 1000, deleted: false });
  }
  return { runs, relics, presets };
}

// ---------- state ----------
const db = load() ?? { runs: [], relics: [], presets: [] };
db.prefs ||= {};
const prefs = () => db.prefs;
// 夜の王は「未選択」にせず、最初はグラディウス。夜渡りは毎回選んでもらうので、最初は「未選択」
const DEFAULT_LORD = 'gladius';
const blankForm = () => ({ dateMode: 'today', date: today(), lordId: DEFAULT_LORD, everdark: null, flags: [], shift: null, mode: prefs().mode || 'normal', depth: prefs().depth || null,
  party: prefs().party || 'trio', match: prefs().match || null, mate0: (prefs().mates || [])[0] || '', mate1: (prefs().mates || [])[1] || '', lossBy1: null,
  charId: null, result: null, lossAt: null, lossBy: null, presetId: null, note: '', level: '', deaths: '', style: '', spec: [],
  event: null, kills: '', flasks: '', runes: '', friend0: (prefs().friends || [])[0] || '', friend1: (prefs().friends || [])[1] || '', boss1: '', boss2: '', mateStyle0: (prefs().mateStyles || [])[0] || '', mateStyle1: (prefs().mateStyles || [])[1] || '' });
// 試合を終えたときのレベル（任意。入れなくても記録できる）
const LEVEL_MAX = 15;
const levelOf = r => { const n = Math.round(+r.level); return n >= 1 && n <= LEVEL_MAX ? n : null; };
// その試合のダウン数（倒れた回数）の合計（任意。0回もある）。12/16 からは、みんなの統計用にも送って集める（画面にはまだ使わない）
const DEATHS_MAX = 20;
const deathsOf = r => { if (r.deaths === '' || r.deaths == null) return null; const n = Math.round(+r.deaths); return n >= 0 && n <= DEATHS_MAX ? n : null; };
const lastPresetFor = charId => { const id = (prefs().presetByChar || {})[charId]; return id && db.presets.some(p => p.id === id && !p.deleted) ? id : null; };
const S = {
  tab: 'record', form: blankForm(), openRun: null, confirmDel: null,
  stats: { scope: 'mine', period: 'all', mode: 'all', drill: {}, heatBy: 'lord' },
  hist: { result: 'all', lord: '', char: '' },
  enemy: { cat: 0, q: '', party: 'trio', partyOpen: false, depth: 0, depthOpen: false, lord: '', lordOpen: false, base: '', baseOpen: false, field: '', fieldOpen: false, mob: '', mobOpen: false, closed: {}, open: null, limit: 60 },  // 人数はトリオから。変えたいときだけ開く
  buildView: 'presets', edit: null, sheet: null,
};
// 夜渡りは毎回選んでもらう（前回の夜渡りは自動で入れない）
const liveRuns = () => db.runs.filter(r => !r.deleted);
// 記録した時刻（createdAt）がない前の戦績には、更新時刻を入れておく（ミニゲームの戦果ボーナスを、直した戦績で二重に数えないため）
db.runs.forEach(r => { if (!r.createdAt) r.createdAt = r.updatedAt || 0; });
// プリセットの作成日時（createdAt）がない前のものは、取り込んだ時刻か、そのプリセットで最初に記録した戦績の時刻を入れる（どちらもなければ空のまま）
// 手元のプリセット（前の版・作りかけも）の遺物も、開くたびに実在のものだけの形に作り直す（前に取り込んだ細工されたビルドへの備え）
{ const fix = o => { if (!o) return; ['normal', 'deep'].forEach(k => { if (o[k] != null) o[k] = cleanSlots(o[k], k); }); };
  db.presets.forEach(p => { fix(p); (p.history || []).forEach(fix); }); fix(db.prefs.draft?.data); }
db.presets.forEach(p => { if (!p.createdAt) { const t = p.importedAt || Math.min(...db.runs.filter(r => r.presetId === p.id).map(r => r.createdAt || Infinity)); if (isFinite(t) && t) p.createdAt = t; } });
// 日時を「2026/11/24 14:05」の形に（今年なら年を省く）
const fmtWhen = t => { if (!t) return ''; const d = new Date(typeof t === 'number' ? t : String(t)); if (isNaN(d)) return ''; const p2 = n => String(n).padStart(2, '0');
  return `${d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/'}${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${p2(d.getMinutes())}`; };
const relicById = id => db.relics.find(r => r.id === id);
const presetById = id => db.presets.find(p => p.id === id);
// 削除したプリセットは「削除済み」として残し、過去の戦績・統計では使い続ける
const activePresets = () => db.presets.filter(p => !p.deleted);
const presetLabel = p => p.deleted ? `${p.name}（削除済み）` : p.name;
// プリセットは中身を直すたびに版（rev）が上がる。戦績は記録した時点の版を覚えていて、統計ではその版の中身を使う
const presetRev = p => p.rev || 1;
const BUILD_FIELDS = ['charId', 'vesselId', 'style', 'spec', 'weaponType', 'weaponTypes', 'weaponName', 'normal', 'deep'];  // weaponTypes＝メイン武器種（12/6 いくつでも。weaponType は1つ目＝統計用）
const weaponTypesOf = p => (p?.weaponTypes || []).length ? p.weaponTypes : p?.weaponType ? [p.weaponType] : [];
const buildSnapshot = p => Object.fromEntries(BUILD_FIELDS.map(k => [k, structuredClone(p[k] ?? null)]));
// 近接のメイン武器：選ばなければ夜渡りの得意武器。effWeapon：統計・表示に使うメイン武器（得意武器が複数なら「・」でつなぐ）
const favWeapons = p => FAV_WEAPONS[p.charId] || [];
const isMelee = p => STYLES.find(x => x.id === p.style)?.group === 'melee';
const effWeapon = p => !p ? '' : p.weaponType || (isMelee(p) ? favWeapons(p).join('・') : '');
function runBuild(r) {
  const p = r.presetId && presetById(r.presetId);
  // ビルドなしで、記録タブで型だけ選んだ試合は、型だけのビルドとして数える（統計の型・メイン武器に入る）
  if (!p) return !r.presetId && r.style && STYLES.some(x => x.id === r.style) ? { style: r.style, charId: r.charId, spec: r.spec || [] } : null;
  const want = r.presetRev || 1;
  if (presetRev(p) === want) return p;
  return (p.history || []).find(h => h.rev === want) || p;
}

// ---------- views ----------
let BAR = '';  // 画面下に固定するボタン（各画面が設定する）
const card = (title, body, right = '') => `<section class="card-sec"><div class="sec-head"><h2>${title}</h2>${right}</div>${body}</section>`;

function viewRecord() {
  const f = S.form;
  const dateOk = f.dateMode !== 'pick' || (/^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.date <= today());
  const depthOk = f.mode !== 'deep' || !!f.depth || !!S.editRun;  // 前に深度なしで記録した戦績は、直すときは深度なしでも更新できる
  const canSave = dateOk && f.everdark !== null && f.lordId && f.charId && f.result && depthOk && !(needFoe(f) && !f.lossBy);
  if (f.presetId && !activePresets().some(p => p.id === f.presetId) && !(S.editRun && f.presetId === S.form.origPresetId)) f.presetId = null;
  const presets = db.presets.filter(p => (!p.deleted && p.charId === f.charId) || p.id === f.presetId);
  const lords = lordsFor(f.everdark);
  const missing = recMissing(f);
  const chip = (act, v, label, on, cls = 'chip') => `<button class="${cls}" data-act="${act}" data-v="${v}" ${pressed(on)}>${label}</button>`;
  // 画面の下：新しく記録するときは「勝利」「敗北」を押した時点で記録する（敗北は、どこで倒れたかを押すと記録）。
  // 戦績の編集だけは、勝敗を選んでから「更新する」を押す（押しただけで書き換わらないように）
  if (S.editRun) BAR = `<button class="ghost" data-act="cancelEdit">やめる</button><button class="primary" data-act="save" ${canSave ? '' : 'disabled'}>${canSave ? '更新する' : `<span class="need">あと：${[...missing, !f.result && '結果', needFoe(f) && !f.lossBy && '倒された相手'].filter(Boolean).join('・')}</span>`}</button>`;
  else if (S.lossPick === 'd1' || S.lossPick === 'd2') BAR = `<div class="rec-bar loss-pick foe-pick"><span class="rec-q">${S.chain ? (S.chain1 ? `連戦の2体目（倒された相手）は？<small>1体目：${esc(S.chain1)}</small>` : '連戦の1体目は？') : `${LOSS[S.lossPick].name}、どの夜の強敵（か前哨戦）に倒された？`}</span>
      <div class="foe-btns">${foeChoices(f.lordId, S.lossPick).map(n => `<button class="result-btn loss" data-act="recLossBy" data-v="${esc(n)}" ${pressed(S.chain1 === n)}>${esc(n)}</button>`).join('')}</div>
      <div class="foe-sub"><button class="link-btn" data-act="recChain">${S.chain ? '連戦ではなかった' : '連戦だった'}</button><button class="link-btn" data-act="recLossBack">戻る</button></div></div>`;
  else if (S.lossPick) BAR = `<div class="rec-bar loss-pick"><span class="rec-q">どこで倒れた？</span>
      <div class="rec-btns">${LOSS_AT.map(x => `<button class="result-btn loss" data-act="recLossAt" data-v="${x.id}">${x.name}</button>`).join('')}</div>
      <button class="link-btn" data-act="recLossBack">戻る</button></div>`;
  else BAR = `<div class="rec-bar">${missing.length ? `<span class="rec-need">あと：${missing.join('・')}</span>` : '<span class="rec-need ok">勝敗を押すと記録します</span>'}
      <div class="rec-btns ${missing.length ? 'not-yet' : ''}"><button class="result-btn win" data-act="recWin">勝利</button><button class="result-btn loss" data-act="recLoss">敗北</button></div></div>`;
  return `<div class="stack-lg">
    ${S.editRun ? `<div class="edit-banner"><b>戦績を編集中</b><span>直したら「更新する」を押してください</span></div>` : ''}
    ${card(`日付${newsUnseen() ? `<button class="news-flag" data-act="newsOpen">${verLabel(CHANGELOG[0])}に更新しました ›</button>` : ''}${activePresets().some(presetUnset) ? '<button class="news-flag unset-news" data-act="unsetGo">登録が完了してないビルドがあります！</button>' : ''}`, dateStrip(f), `<span class="date-now">${dateLabel(recDate(f))}${recDate(f) !== today() ? '<button class="link-btn" data-act="pickDate" data-v="today">今日に戻す</button>' : ''}</span>`)}
    <section class="card-sec pick-card">
      ${pickBtns() ? `<div class="pick-grid-wrap ${f.everdark === true ? 'ever' : ''}" id="pick-lord">
          <div class="pick-head"><div class="wheel-label">夜の王</div>${pickModeSwitch()}</div>
          ${pickGrid('pickLord', lords, f.lordId, id => LORD[id]?.name, 'lord')}</div>
        <div class="pick-grid-wrap" id="pick-char"><div class="wheel-label">夜渡り</div>${pickGrid('pickChar', CHARS, f.charId, id => CHAR[id]?.name, 'char')}</div>`
      : `<div class="pick-head end">${pickModeSwitch()}</div><div class="wheels">
        <div class="wheel-col ${f.everdark === true ? 'ever' : ''}"><div class="wheel-label">夜の王</div>${wheel('lord', lords, f.lordId, lordName)}</div>
        <div class="wheel-col"><div class="wheel-label">夜渡り</div>${wheel('char', CHARS, f.charId, charName, true)}</div>
      </div>`}
      <div class="pick-build" id="pick-build"><div class="label">ビルド</div>
        ${f.charId ? `<div class="chips build-chips">${chip('preset', '', 'ビルドなし', !f.presetId)}${presets.map(p => chip('preset', p.id, esc(presetLabel(p)), f.presetId === p.id)).join('')}</div>
          ${!f.presetId ? recStyleBody(f) : ''}
          ${presets.length ? '' : `<p class="hint">${CHAR[f.charId].name}のプリセットはまだありません。「ビルド」タブで作れます。</p>`}`
          : '<p class="hint">夜渡りを選ぶと、その夜渡りのビルドを選べます。</p>'}</div>
    </section>
    <section class="card-sec cond-card">
      ${condRow('夜の王', chip('everdark', 'no', '通常', f.everdark === false, 'chip small') + chip('everdark', 'yes', '常夜', f.everdark === true, 'chip small'), f.everdark === null)}
      ${condRow('モード', MODES.map(m => chip('mode', m.id, m.name, f.mode === m.id, 'chip small')).join('')
        + (f.mode === 'deep' ? `<span class="depth-pick" aria-label="深度">${DEPTHS.map(d => chip('depth', d, d, f.depth === d, 'chip small dchip')).join('')}</span>` : ''), f.mode === 'deep' && !depthOk)}
      ${condRow('人数', PARTY.map(m => chip('party', m.id, m.name, f.party === m.id, 'chip small')).join(''))}
      ${recOptHead(f)}${recOptOpen() ? `<div class="rec-opt-body">
      ${f.party !== 'solo' ? condRow('味方', mateRow(f, chip)) : ''}
      ${f.party !== 'solo' ? condRow('夜渡り', mateCharRow(f)) : ''}
      ${f.party !== 'solo' ? condRow('型', mateStyleRow(f)) : ''}
      ${f.party !== 'solo' ? condRow('名前', friendRow(f), false, 'friend-row') : ''}
      ${condRow('レベル', `<select class="lv-sel ${levelOf(f) ? 'on' : ''}" data-field="level" aria-label="終わったときのレベル（任意）"><option value="">Lv</option>${Array.from({ length: LEVEL_MAX }, (_, i) => i + 1).map(n => `<option value="${n}" ${levelOf(f) === n ? 'selected' : ''}>Lv ${n}</option>`).join('')}</select><select class="lv-sel ${deathsOf(f) != null ? 'on' : ''}" data-field="deaths" aria-label="その試合のダウン数の合計（任意）"><option value="">ダウン数</option>${Array.from({ length: DEATHS_MAX + 1 }, (_, i) => i).map(n => `<option value="${n}" ${deathsOf(f) === n ? 'selected' : ''}>ダウン ${n}回</option>`).join('')}</select>`)}
      ${condRow('夜ボス', bossRow(f))}
      ${condRow('あれば', [RUN_FLAG.mapLoss, RUN_FLAG.bossUnknown, RUN_FLAG.shift, RUN_FLAG.event].map(x => chip('flag', x.id, x.name, f.flags.includes(x.id), 'chip small')).join(''), false, 'flag-row')}
      ${f.flags.includes('shift') ? condRow('地変', SHIFTS.map(x => chip('shift', x.id, x.name, f.shift === x.id, 'chip small')).join(''), false, 'sub') : ''}
      ${f.flags.includes('event') ? condRow('襲撃', eventsFor(f).map(x => chip('ev', x.id, x.name, f.event === x.id, 'chip small')).join(''), false, 'sub') : ''}
      ${condRow('くわしく', MORE.map(([k, l, max]) => `<input type="number" class="more-num ${numOf(f, k) != null ? 'on' : ''}" inputmode="numeric" min="0" max="${max}" data-field="${k}" value="${esc(f[k] ?? '')}" placeholder="${l}" aria-label="${l}（任意）">`).join(''), false, 'more-row')}
      ${condRow('メモ', `<textarea id="f-note" class="rec-note" data-field="note" rows="${Math.min(6, Math.max(1, Math.ceil(f.note.length / 16), f.note.split('\n').length))}" placeholder="例：最終戦で回復が足りなかった" aria-label="メモ（任意）">${esc(f.note)}</textarea>`, false, 'note-row')}
      </div>` : ''}
    </section>
    ${S.editRun ? card('結果', `<div class="result-row">
        <button class="result-btn win" data-act="result" data-v="win" ${pressed(f.result === 'win')}>勝利</button>
        <button class="result-btn loss" data-act="result" data-v="loss" ${pressed(f.result === 'loss')}>敗北</button></div>
      ${f.result === 'loss' ? `<div class="subpanel"><div class="label">どこで倒れた？</div>
        <div class="chips">${LOSS_AT.map(x => chip('lossAt', x.id, x.name, f.lossAt === x.id)).join('')}</div>
        ${needFoe(f) ? `<div class="label">どの夜の強敵（か前哨戦）に倒された？（必ず選ぶ）</div><div class="chips">${foeChoices(f.lordId, f.lossAt).map(n => `<button class="chip" data-act="lossBy" data-v="${esc(n)}" ${pressed(f.lossBy === n)}>${esc(n)}</button>`).join('')}</div>
          <div class="label">連戦だったときの1体目（任意）</div><div class="chips">${['', ...foeChoices(f.lordId, f.lossAt)].map(n => `<button class="chip small" data-act="lossBy1" data-v="${esc(n)}" ${pressed((f.lossBy1 || '') === n)}>${n ? esc(n) : 'なし'}</button>`).join('')}</div>` : ''}</div>` : ''}`) : ''}
  </div>`;
}
// 記録する（新しい戦績）・更新する（編集中の戦績）。勝敗は呼ぶ前に S.form に入れておく
// 1日目・2日目に負けたときの相手（夜の強敵）の候補。夜の王で出る相手が決まっていればその分だけ、決まっていなければ（ナメレス）全部
// ナメレスは「DLCを含まない全種類」なので、DLCの夜の王（ハルモニア・ストラゲス）の夜の強敵は入れない
const nightFoes = (lordId, day) => NIGHT_BOSSES[lordId]?.[day] || [...new Set(Object.entries(NIGHT_BOSSES).filter(([k, x]) => x && !['harmonia', 'strages'].includes(k)).flatMap(([, x]) => x[day]))];
// 1日目・2日目に倒された相手：その日の夜の強敵＋「前哨戦」（夜の強敵の前に出る敵に倒されたとき）
const PRE_FOE = '前哨戦', foeChoices = (lordId, day) => [...nightFoes(lordId, day), PRE_FOE];
const needFoe = f => f.result === 'loss' && (f.lossAt === 'd1' || f.lossAt === 'd2');  // 1日目・2日目の敗北は、相手を必ず選ぶ
// 1日目・2日目の夜ボス（12/9 おたより。任意・勝っても負けても選べる。自分の統計だけ）。夜の王を変えて候補にない名前になったら、記録しない
const bossOf = (f, d) => nightFoes(f.lordId, d === 1 ? 'd1' : 'd2').includes(f['boss' + d]) ? f['boss' + d] : null;
const bossesOf = r => [r.boss1 || null, r.boss2 || null];
const bossRow = f => [1, 2].map(d => `<select class="lv-sel boss-sel ${bossOf(f, d) ? 'on' : ''}" data-field="boss${d}" aria-label="${d}日目の夜ボス（任意）"><option value="">${d}日目</option>${nightFoes(f.lordId, d === 1 ? 'd1' : 'd2').map(n => `<option value="${esc(n)}" ${bossOf(f, d) === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`).join('');
// 味方の型（12/10 おたより。任意・自分の統計だけ）。味方1・味方2の並びは、味方の夜渡りと同じ
// 12/14 おたより：細かい型が分からないときの「近接」「魔術」などの大まかな分け方（g_〜）と、特化の系統（s_spec:輝剣 のように : のあとに系統。名前は「輝剣（魔術特化）」と系統を先に＝欄が狭くて後ろが切れるため）も選べる。ビルドの型には出さない
const MATE_GRP = [['melee', '近接'], ['sorc', '魔術'], ['inc', '祈祷'], ['bow', '遠距離'], ['hybrid', '複合'], ['support', 'サポート']];
const MATE_OPTS = MATE_GRP.map(([g, label]) => { const list = STYLES.filter(x => !x.old && x.group === g);
  return { label, list: [...(list.length > 1 ? [{ id: 'g_' + g, name: label, group: g }] : []), ...list.flatMap(x => [x, ...(x.needSpec ? (x.needSpec === 'sorc' ? SPEC_SORC : SPEC_INC).map(sp => ({ id: x.id + ':' + sp, name: `${sp}（${x.group === 'sorc' ? '魔術' : '祈祷'}特化）`, group: g })) : [])])] }; });
const MATE_STYLES = MATE_OPTS.flatMap(o => o.list), MATE_STYLE = Object.fromEntries(MATE_STYLES.map(x => [x.id, x]));
const mateStylesOf = f => f.party === 'solo' ? [] : [f.mateStyle0, f.mateStyle1].slice(0, f.party === 'trio' ? 2 : 1).map(id => MATE_STYLE[id] ? id : '');
const mateStyleRow = f => Array.from({ length: f.party === 'trio' ? 2 : 1 }, (_, i) => `<select class="lv-sel mate-sel ${MATE_STYLE[f['mateStyle' + i]] ? 'on' : ''}" data-field="mateStyle${i}" aria-label="味方${f.party === 'trio' ? i + 1 : ''}の型（任意）"><option value="">味方${f.party === 'trio' ? i + 1 : ''}の型</option>${MATE_OPTS.map(o => `<optgroup label="${o.label}">${o.list.map(x => `<option value="${esc(x.id)}" ${f['mateStyle' + i] === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}</select>`).join('');
// 型のいちばん上の分け方（近接 melee／スペル spell／遠距離 bow／サポート support）
const styleTop = st => st.group === 'sorc' || st.group === 'inc' ? 'spell' : st.group;
function saveRecord() {
  const f = S.form;
  if (recMissing(f).length || !f.result || (needFoe(f) && !f.lossBy)) return;
  const date = recDate(f);
  const p = f.presetId && presetById(f.presetId);
  if (needFoe(f) && f.lossBy !== PRE_FOE) { const d = f.lossAt === 'd1' ? 1 : 2; if (!bossOf(f, d)) f['boss' + d] = f.lossBy; }  // その日の夜ボスに倒されたなら、夜ボスの欄にも入れる
  const fields = { date, lordId: f.lordId, everdark: f.everdark, flags: f.flags, shift: f.flags.includes('shift') ? f.shift : null, mode: f.mode, depth: f.mode === 'deep' ? f.depth : null, party: f.party,
    charId: f.charId, result: f.result, lossAt: f.result === 'loss' ? f.lossAt : null, lossBy: needFoe(f) ? f.lossBy : null, presetId: f.presetId, note: f.note.trim(), level: levelOf(f), deaths: deathsOf(f), match: matchOf(f), mates: mateSlots(f).some(Boolean) ? mateSlots(f) : [], event: f.flags.includes('event') && EVENT[f.event] ? f.event : null, kills: numOf(f, 'kills'), flasks: numOf(f, 'flasks'), runes: numOf(f, 'runes'), friends: friendsOf(f).length ? friendSlots(f) : [], friendPos: true, boss1: bossOf(f, 1), boss2: bossOf(f, 2), mateStyles: mateStylesOf(f).some(Boolean) ? mateStylesOf(f) : [], lossBy1: needFoe(f) && f.lossBy1 ? f.lossBy1 : null, style: !f.presetId && STYLES.some(x => x.id === f.style && !x.old) ? f.style : null, spec: !f.presetId && STYLES.find(x => x.id === f.style)?.needSpec ? (f.spec || []).slice(0, 10) : [] };
  if (S.editRun) {
    const r = db.runs.find(x => x.id === S.editRun);
    const keepRev = r.presetId === f.presetId ? r.presetRev : (p ? presetRev(p) : null);
    Object.assign(r, fields, { presetRev: keepRev, editedAt: Date.now() });
    S.editRun = null; S.form = blankForm();
    S.tab = 'history'; S.openRun = r.id; toast('戦績を更新しました'); return;
  }
  const newId = uid();
  document.querySelectorAll('.wheel').forEach(w => { w._moving = false; clearTimeout(w._t); });  // 記録したら、動いている途中の欄も最初の形に戻す
  if (f.party !== 'solo') { prefs().mates = [f.mate0 || '', f.mate1 || '']; prefs().mateStyles = [f.mateStyle0 || '', f.mateStyle1 || '']; prefs().friends = friendSlots(f); }
  if (friendsOf(f).length) prefs().friendNames = [...new Set([...friendsOf(f), ...(prefs().friendNames || [])])].slice(0, FRIEND_KEEP);  // 呼び名の候補（新しく使った順）  // 味方の夜渡りは、次の記録でもそのまま（固定のときに入れ直さなくてよいように）
  db.runs.push({ id: newId, ...fields, presetRev: p ? presetRev(p) : null, createdAt: Date.now(), updatedAt: Date.now(), deleted: false });
  S.undo = { type: 'add', id: newId }; countEvent('act:record');  // 記録した（回数と、記録した端末の数）
  toast(`${LORD[f.lordId].name}戦の${f.result === 'win' ? '勝利' : '敗北'}を記録しました`, { act: 'undo', label: '取り消す' });
  // 日付は、過去の日を選んでいたら、続けて記録しやすいようにそのまま残す（「今日」のままなら次も今日）
  // 夜の王はグラディウス、夜渡りは「未選択」に戻す（前回のまま記録してしまわないように）。ビルドは夜渡りを選ぶと、その夜渡りで前回使ったものが入る
  S.noteOpen = false; S.moreOpen = false;
  Object.assign(f, { lordId: DEFAULT_LORD, everdark: null, flags: [], shift: null, charId: null, presetId: null, result: null, lossAt: null, lossBy: null, lossBy1: null, note: '', level: '', deaths: '', style: '', spec: [], event: null, kills: '', flasks: '', runes: '', boss1: '', boss2: '' });
}
// デュオ・トリオの組み方と、味方の夜渡り（おたより 11/30・12/1。どちらも任意）。味方は、デュオは1人・トリオは2人まで。同じ夜渡りどうしも選べる
const matchOf = f => f.party !== 'solo' && MATCHM[f.match] && !(f.party === 'duo' && f.match === 'mixed') ? f.match : null;
const mateSlots = f => f.party === 'solo' ? [] : [f.mate0, f.mate1].slice(0, f.party === 'trio' ? 2 : 1).map(id => CHAR[id] ? id : '');  // 味方1・味方2の並びのまま（空きは ''。名前・型とそろえるため 12/16）
const matesOf = f => mateSlots(f).filter(Boolean);
// 履歴の「味方：」。味方ごとに名前を入れた戦績（12/16〜）は「追跡者（Aさん）」の形
const mateText = r => r.friendPos ? friendSlots(r).concat(['', '']).slice(0, r.party === 'trio' ? 2 : 1).map((n, i) => { const c = CHAR[(r.mates || [])[i]]?.name; return c && n ? `${c}（${n}）` : c || n; }).filter(Boolean).join('・')
  : (r.mates || []).filter(id => CHAR[id]).map(id => CHAR[id].name).join('・');
// 12/16 管理人：組み方（野良・固定・半野良・合言葉）の行と、味方の夜渡りの行を分ける
const mateRow = (f, chip) => MATCH.filter(m => f.party === 'trio' || m.id !== 'mixed').map(m => chip('match', m.id, m.name, f.match === m.id, 'chip small')).join('');
const mateCharRow = f => Array.from({ length: f.party === 'trio' ? 2 : 1 }, (_, i) => `<select class="lv-sel mate-sel ${CHAR[f['mate' + i]] ? 'on' : ''}" data-field="mate${i}" aria-label="味方${f.party === 'trio' ? i + 1 : ''}の夜渡り（任意）"><option value="">味方${f.party === 'trio' ? i + 1 : ''}</option>${CHARS.map(c => `<option value="${c.id}" ${f['mate' + i] === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select>`).join('');
// 記録の「条件」カードの1行（左に項目名、右にボタン）。need＝まだ選んでいない（項目名を目立たせる）
// 記録：ビルドなしのときの「型」。プリセットの型と同じ選び方（近接／スペル／遠距離／サポート → 押すとその中の型。スペルは魔術／祈祷 → 型 → 特化なら何特化か）。メイン武器は選ばない（得意武器で数える）
function recStyleBody(f) {
  const chip = (act, v, label, on) => `<button class="chip small" data-act="${act}" data-v="${v}" ${pressed(on)}>${label}</button>`;
  const st = STYLES.find(x => x.id === f.style && !x.old), sg = S.qStyleGroup ?? (st ? styleTop(st) : null);
  const school = S.qStyleSchool ?? (st && (st.group === 'sorc' || st.group === 'inc') ? st.group : null);
  const sub = grp => `<div class="chips">${STYLES.filter(x => x.group === grp).map(x => chip('qstyle', x.id, x.short, f.style === x.id)).join('')}</div>`;
  return `<div class="quick-style"><span class="k">型</span><div class="qs-body">
      <div class="chips">${[['melee', '近接'], ['spell', 'スペル'], ['bow', '遠距離'], ['hybrid', '複合'], ['support', 'サポート']].map(([v, l]) => chip('qstyleGroup', v, l, sg === v)).join('')}</div>
      ${sg === 'melee' || sg === 'bow' ? `<div class="subpanel">${sub(sg)}</div>` : ''}
      ${sg === 'spell' ? `<div class="subpanel"><div class="chips">${[['sorc', '魔術'], ['inc', '祈祷']].map(([v, l]) => chip('qstyleSchool', v, l, school === v)).join('')}</div>${school ? sub(school) : ''}
        ${st?.needSpec ? `<div class="label">何特化？（任意・複数選べます）</div><div class="chips">${(st.needSpec === 'sorc' ? SPEC_SORC : SPEC_INC).map(x => chip('qspec', x, x, (f.spec || []).includes(x))).join('')}</div>` : ''}</div>` : ''}
    </div></div>`;
}
// 味方の名前（「一緒に」の呼び名。12/16 管理人：味方1・味方2ごとに入れる）。前に入れた呼び名は入力欄の候補に出る
// 「整理」を押すと、呼び名を押して候補から消せる（12/10・12/11 おたより。前の戦績に残った名前は消さない）
function friendRow(f) {
  const n = f.party === 'trio' ? 2 : 1, names = (prefs().friendNames || []).slice(0, FRIEND_KEEP);
  if (S.friendEdit) return names.map(x => `<button class="chip small friend-del" data-act="friendDel" data-v="${esc(x)}" aria-label="${esc(x)}を候補から消す">${esc(x)} ×</button>`).join('')
    + `<button class="ghost small" data-act="friendEdit">終わる</button>`;
  return Array.from({ length: n }, (_, i) => `<input type="text" class="friend-in ${f['friend' + i] ? 'on' : ''}" data-field="friend${i}" list="friend-names" maxlength="${FRIEND_MAX_LEN}" value="${esc(f['friend' + i] || '')}" placeholder="${n > 1 ? `味方${i + 1}` : '呼び名'}" aria-label="味方${n > 1 ? i + 1 : ''}の名前（任意）" autocomplete="off">`).join('')
    + `<datalist id="friend-names">${names.map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist>`
    + (names.length ? `<button class="link-btn friend-edit" data-act="friendEdit">整理</button>` : '');
}
// 記録の任意の項目（12/16 管理人：必須と任意で分ける）。たたむ欄の開閉は前回の状態を覚える。1つでも入れたら見出しにお礼を出す（12/16 管理人）
const recOptOpen = () => !!prefs().recOptOpen;
const recOptCount = f => [matchOf(f), matesOf(f).length, mateStylesOf(f).some(Boolean), friendsOf(f).length, levelOf(f), deathsOf(f) != null, bossOf(f, 1), bossOf(f, 2),
  ...f.flags.map(() => 1), ...MORE.map(([k]) => numOf(f, k) != null), f.note.trim()].filter(Boolean).length;
const recOptHead = f => { const n = recOptCount(f), open = recOptOpen();
  return `<button class="rec-opt-head ${open ? 'open' : ''}" data-act="recOpt" aria-expanded="${open}"><span class="k">任意の項目</span><span class="v ${n ? 'set' : ''}">${n ? '任意まで入力ありがとう！' : '味方・レベル・夜ボス・メモなど'}</span><span class="chev"></span></button>`; };
const condRow = (k, body, need = false, cls = '') => `<div class="cond-row ${cls} ${need ? 'need' : ''}"><span class="k">${k}</span><div class="chips">${body}</div></div>`;
// 記録するのに足りないもの（勝敗は別）
function recMissing(f) {
  const dateOk = f.dateMode !== 'pick' || (/^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.date <= today());
  return [!dateOk && '日付', !f.lordId && '夜の王', !f.charId && '夜渡り', f.everdark === null && '通常/常夜', f.mode === 'deep' && !f.depth && !S.editRun && '深度'].filter(Boolean);
}
// 日付：横にスクロールする日付の列（左端が今日、右へ行くほど前の日）。右端のカレンダーから、もっと前の日も選べる
// dateMode が 'today' のときは、記録した時点の今日になる（日をまたいで開きっぱなしでもずれない）。過去の日は記録したあともそのまま残る
const DATE_DAYS = 30;
const recDate = f => f.dateMode === 'today' ? today() : f.date;
function dateStrip(f) {
  const sel = recDate(f), days = Array.from({ length: DATE_DAYS }, (_, i) => daysAgo(i));
  if (!days.includes(sel)) days.push(sel);  // カレンダーで選んだもっと前の日は、列の最後に足す
  const thisYear = new Date().getFullYear();
  const chipD = d => { const [y, m, dd] = d.split('-').map(Number), wd = '日月火水木金土'[new Date(y, m - 1, dd).getDay()];
    const tag = d === today() ? '今日' : d === daysAgo(1) ? '昨日' : y !== thisYear ? `${y}年` : '';
    return `<button class="day-chip ${wd === '日' ? 'sun' : wd === '土' ? 'sat' : ''}" data-act="pickDate" data-v="${d}" ${pressed(d === sel)}><small>${tag || '&nbsp;'}</small><b>${m}/${dd}</b><span>${wd}</span></button>`; };
  return `<div class="date-line"><div class="day-strip" id="day-strip">${days.map(chipD).join('')}</div>
    <label class="cal-btn" title="カレンダーから選ぶ"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg><span>一覧</span>
      <input type="date" id="f-date-pick" value="${sel}" max="${today()}" aria-label="カレンダーから日付を選ぶ"></label></div>`;
}
// 日付の列の位置：作り直しても、スクロールした位置のまま。選んだ日が見えないとき（カレンダーで選んだ・編集を開いた）は、その日が見える所へ
function initDateStrip() {
  const el = document.getElementById('day-strip'); if (!el) return;
  const on = el.querySelector('[aria-pressed="true"]');
  if (S.dayStripX != null) el.scrollLeft = S.dayStripX;
  if (!on) return;
  // 列の中での位置（右端は薄く消えていくので、見えている幅は8割ほどとして考える）
  const x = on.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft, seen = el.clientWidth * .82;
  if (x < el.scrollLeft || x + on.offsetWidth > el.scrollLeft + seen) el.scrollLeft = x - (seen - on.offsetWidth) / 2;
}
document.addEventListener('scroll', e => { if (e.target?.id === 'day-strip') S.dayStripX = e.target.scrollLeft; }, true);
// パソコンのブラウザでも、ボタンのどこを押してもカレンダーが開くように
document.addEventListener('click', e => { if (e.target.id === 'f-date-pick') try { e.target.showPicker?.(); } catch { /* 開けない端末はそのまま */ } });
// 夜の王・夜渡りの縦スクロールの選択欄（ドラム式）。真ん中の枠に止まったものが選ばれる
const WHEEL_H = 40;  // 1行の高さ（style.css の .wheel-item と同じ）
// none＝先頭に「未選択」の行を置く（夜渡りだけ）
function wheel(kind, items, cur, label, none = false) {
  const off = none ? 1 : 0, at = items.findIndex(x => x.id === cur);
  const idx = at < 0 ? 0 : at + off;
  const item = (i, v, html) => `<button class="wheel-item ${i === idx ? 'center' : ''} ${v ? '' : 'none'}" data-act="wheelPick" data-i="${i}" data-v="${v}" role="option" aria-selected="${i === idx}">${html}</button>`;
  return `<div class="wheel-wrap"><div class="wheel" data-wheel="${kind}" data-idx="${idx}" role="listbox" aria-label="${{ lord: '夜の王', char: '夜渡り', bjD1: '1日目の夜ボス', bjD2: '2日目の夜ボス' }[kind]}を選ぶ">
    <div class="wheel-pad"></div>${none ? item(0, '', '未選択') : ''}${items.map((x, i) => item(i + off, x.id, label(x.id))).join('')}<div class="wheel-pad"></div>
  </div><span class="wheel-band" aria-hidden="true"></span></div>`;
}
// 画面を作り直したあと、選んでいるものが真ん中に来るように位置を戻す
// まだ動いている途中だった欄は、作り直す前の位置のまま続ける（止まったときに、そこで選ばれる）
function initWheels(moving = {}) { document.querySelectorAll('.wheel').forEach(w => { const top = moving[w.dataset.wheel] ?? +w.dataset.idx * WHEEL_H; if (w.dataset.wheel in moving) { w._moving = true; w._t = setTimeout(() => commitWheel(w), 150); } else if (top && Math.round(w.scrollTop) !== Math.round(top)) w._init = true; w.scrollTop = top; }); }  // 位置が変わらないときはスクロールの知らせが来ないので、_init は付けない（画面を書き換えても同じ欄が残るため）
let wheelTouch = false;  // 止まったかどうかを待つタイマーは、欄ごとに別に持つ（w._t）
// 止まったら（指を離して、動きが落ち着いたら）、真ん中のものを選ぶ
function commitWheel(w) {
  if (wheelTouch || !w.isConnected) return;
  w._moving = false; w._target = undefined;
  const i = Math.round(w.scrollTop / WHEEL_H), v = w.querySelectorAll('.wheel-item')[i]?.dataset.v, f = S.form;
  if (v !== undefined && w.dataset.wheel.startsWith('bj')) { if (knowledgeWheel(w.dataset.wheel, v)) render(); return; }  // 知識タブのボス不明チェッカー（1日目・2日目）
  if (v === undefined || (!v && w.dataset.wheel === 'lord')) return;  // 夜の王に「未選択」はない
  if (w.dataset.wheel === 'lord' ? pickLord(v) : pickChar(v || null)) render();
}
// 夜の王・夜渡りを選ぶ（スライダーとボタンで同じ）。変わったら true
// 常夜にいない夜の王（ナメレス・ストラゲス）を選んだら、夜の王の種類は自動で「通常」にする
function pickLord(v) { const f = S.form; if (!v || f.lordId === v) return false; f.lordId = v; if (LORD[v]?.everdark === false) f.everdark = false; return true; }
function pickChar(c) { const f = S.form; if (f.charId === c) return false; f.presetId = c ? lastPresetFor(c) : null; f.style = c && !f.presetId ? (prefs().styleByChar || {})[c] || '' : ''; f.spec = []; S.qStyleGroup = S.qStyleSchool = null; f.charId = c; return true; }
// 選び方：スライダー（ドラム式）か、ボタン（アイコンを並べる）か。記録とボス不明チェッカーで共通（prefs().pickMode）
const pickBtns = () => prefs().pickMode === 'btn';
const pickModeSwitch = () => `<span class="pick-mode" role="group" aria-label="選び方"><button data-act="pickMode" data-v="wheel" ${pressed(!pickBtns())}>スライダー</button><button data-act="pickMode" data-v="btn" ${pressed(pickBtns())}>ボタン</button></span>`;
// ボタン式：アイコンと名前のボタンを並べる。kind＝アイコンの種類（なければ名前だけ）
function pickGrid(act, items, cur, name, kind) {
  return `<div class="pick-grid ${kind ? '' : 'text'}">${items.map(x => `<button class="pick-btn" data-act="${act}" data-v="${esc(x.id)}" ${pressed(x.id === cur)}>${kind ? ico(kind, x.id) : ''}<span>${esc(name(x.id))}</span></button>`).join('')}</div>`;
}
// 選んだあと、次に選ぶ欄が画面の上の決まった位置に来るように動かす（render のあとに動かす）
let afterScroll = null;
const scrollAfter = sel => { afterScroll = sel; };
function runAfterScroll() {
  const sel = afterScroll; afterScroll = null; if (!sel) return;
  // なめらかに動かすと、途中で画面の書き換えに止められて位置がずれることがあるので、すぐに動かす
  const el = document.querySelector(sel); if (!el) return;
  window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76));  // 76＝上の見出しの高さぶん
}
document.addEventListener('scroll', e => {
  const w = e.target; if (!(w instanceof Element) || !w.matches('.wheel')) return;
  const i = Math.round(w.scrollTop / WHEEL_H);
  w.querySelectorAll('.wheel-item').forEach((b, k) => b.classList.toggle('center', k === i));
  if (w._init) { w._init = false; return; }  // 位置を戻しただけ（指で動かしたのではない）
  w._moving = true;
  clearTimeout(w._t); w._t = setTimeout(() => commitWheel(w), 150);
}, true);
document.addEventListener('touchstart', e => { const w = e.target.closest?.('.wheel'); if (w) { wheelTouch = true; w._target = undefined; } }, { passive: true, capture: true });
document.addEventListener('touchend', e => { if (!wheelTouch) return; wheelTouch = false; const w = e.target.closest?.('.wheel'); if (w) { clearTimeout(w._t); w._t = setTimeout(() => commitWheel(w), 150); } }, { passive: true, capture: true });
// 夜の王の下の印：「地図欠損」or「ボス不明」と、それとは別に「地変」。地変を選んだときだけ、その下に種類を出す
function flagRow(f, chip) {
  const c = x => chip('flag', x.id, x.name, f.flags.includes(x.id), 'chip small');
  const shiftOn = f.flags.includes('shift');
  return `<div class="flag-row"><span class="flag-label">あれば</span><span class="flag-alt">${c(RUN_FLAG.mapLoss)}<span class="flag-or">or</span>${c(RUN_FLAG.bossUnknown)}</span><span class="flag-sep" aria-hidden="true"></span>${c(RUN_FLAG.shift)}</div>
    ${shiftOn ? `<div class="shift-row">${SHIFTS.map(x => chip('shift', x.id, x.name, f.shift === x.id, 'chip mini')).join('')}</div>` : ''}`;
}
// 常夜の王を選んだときは、常夜にいない夜の王を外す（lords.js の everdark: false）
const lordsFor = everdark => LORDS.filter(l => everdark !== true || l.everdark !== false);

// ---------- バックアップの声かけ ----------
// 前回のバックアップから「戦績が20件増えた」または「14日たって1件以上増えた」ら、そっと知らせる
const BACKUP_EVERY_RUNS = 20, BACKUP_EVERY_DAYS = 14;
function backupState() {
  const n = liveRuns().length, last = prefs().lastBackupAt || 0;
  const added = n - (prefs().lastBackupRuns || 0);
  const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
  const auto = prefs().cloud?.on && prefs().cloud.savedAt && !prefs().cloud.failed;  // 自動バックアップが効いていれば、ファイルの保存は急がない
  const due = false && !auto && n > 0 && (added >= BACKUP_EVERY_RUNS || (added > 0 && (days === null ? n >= 5 : days >= BACKUP_EVERY_DAYS)));  // ファイルのバックアップはやめた（自動バックアップに一本化）
  return { n, last, days, added, due };
}
const backupAgo = b => !b.last ? 'まだ一度も保存していません' : b.days === 0 ? '今日' : `${b.days}日前`;
function backupNotice() {
  if (codeNoticeDue()) return codeNotice();
  const b = backupState();
  if (!b.due || (prefs().backupSnoozeUntil || 0) > Date.now()) return '';
  return `<div class="backup-note"><span>${b.last ? `前回のバックアップから戦績が${b.added}件増えています` : `まだバックアップをしていません（戦績${b.n}件）`}</span>
    <button class="ghost small" data-act="exportJson">保存</button><button class="note-x" data-act="backupLater" aria-label="あとで">あとで</button></div>`;
}
function viewHistory() {
  const all = liveRuns().sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  if (!all.length) return `<div class="empty-state">まだ記録がありません。「記録」タブから1戦目を残しましょう。</div>`;
  // 絞り込み（夜の王・夜渡り・勝敗）
  const h = S.hist;
  const runs = all.filter(r => (!h.lord || r.lordId === h.lord) && (!h.char || r.charId === h.char) && (h.result === 'all' || r.result === h.result));
  const active = h.lord || h.char || h.result !== 'all';
  const opt = (list, cur, allLabel) => `<option value="">${allLabel}</option>${list.map(x => `<option value="${x.id}" ${cur === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}`;
  const usedLords = LORDS.filter(l => all.some(r => r.lordId === l.id)), usedChars = CHARS.filter(c => all.some(r => r.charId === c.id));
  const x = rate(runs);
  const filter = `<div class="hist-filter">
    <div class="chips">${[['all', 'すべて'], ['win', '勝利'], ['loss', '敗北']].map(([v, l]) => `<button class="chip small" data-act="hf" data-v="${v}" ${pressed(h.result === v)}>${l}</button>`).join('')}</div>
    <div class="sel-row">
      <select data-hf="lord" aria-label="夜の王で絞り込む" class="${h.lord ? 'on' : ''}">${opt(usedLords, h.lord, '夜の王：すべて')}</select>
      <select data-hf="char" aria-label="夜渡りで絞り込む" class="${h.char ? 'on' : ''}">${opt(usedChars, h.char, '夜渡り：すべて')}</select>
    </div>
    ${active ? `<div class="hist-sum"><span>${x.n}戦 ${x.w}勝 ${x.n - x.w}敗${x.n && h.result === 'all' ? `・勝率 ${pct(x.p)}` : ''}</span><button class="ghost small" data-act="hfClear">絞り込みを解除</button></div>`
      : `<p class="hint">戦績をタップすると、メモの確認・編集・削除ができます。</p>`}
  </div>`;
  if (!runs.length) return `<div class="stack-lg">${backupNotice()}${filter}<div class="empty-state">この条件の記録はありません</div></div>`;
  const groups = {};
  runs.forEach(r => (groups[r.date] ||= []).push(r));
  return `<div class="stack-lg">${backupNotice()}${filter}` + Object.entries(groups).map(([d, rs]) => {
    const w = rs.filter(r => r.result === 'win').length;
    return `<div class="day"><div class="day-head"><b>${dateLabel(d)}</b><span>${w}勝 ${rs.length - w}敗</span></div>
      ${rs.map(runRow).join('')}</div>`;
  }).join('') + `</div>`;
}
function runRow(r) {
  const p = r.presetId && presetById(r.presetId);
  const open = S.openRun === r.id;
  const pname = p ? presetLabel(p) : r.presetId ? '削除済みのプリセット' : r.style ? (STYLES.find(x => x.id === r.style)?.name || '') + ((r.spec || []).length ? `（${r.spec.join('・')}）` : '') : '';
  return `<button class="run ${r.result}" data-act="openRun" data-v="${r.id}" aria-expanded="${open}">
    <span class="stripe"></span>
    <span class="main"><span class="who">${(() => { const sh = (r.flags || []).includes('shift') && r.shift ? SHIFT[r.shift]?.name.replace('ノクラテオ', 'ノクラ') : '';  // 深度（浅き夜は「通常」）の札の下に地変の名前、その下に地図欠損・ボス不明
      return `<span class="run-tags">${r.mode === 'deep' ? `<span class="deep-tag">深${r.depth || ''}</span>` : '<span class="deep-tag normal">通常</span>'}${sh ? `<span class="shift-tag${sh.length > 2 ? ' long' : ''}">${esc(sh)}</span>` : ''}${(r.flags || []).includes('mapLoss') ? '<span class="flag-tag">欠損</span>' : (r.flags || []).includes('bossUnknown') ? '<span class="flag-tag">不明</span>' : ''}</span>`; })()}<span class="nm-ico" title="${esc(LORD[r.lordId]?.name ?? r.lordId)}">${ico('lord', r.lordId, r.everdark)}</span><span class="x">×</span><span class="nm-ico">${ico('char', r.charId)}</span><span class="${pname ? 'bn' : 'bn dim'}">${pname ? esc(pname) : 'ビルドなし'}</span></span>
</span>
    <span class="res">${r.result === 'win' ? '勝利' : '敗北'}${(() => { const t = [r.lossAt && LOSS[r.lossAt].name + (r.lossBy ? `・${r.lossBy1 ? esc(r.lossBy1) + '→' : ''}${esc(r.lossBy)}` : ''), levelOf(r) && `Lv${levelOf(r)}`, deathsOf(r) != null && `ダウン${deathsOf(r)}`].filter(Boolean).join('・'); return t ? `<small>${t}</small>` : ''; })()}</span>
    <span class="more-dots" aria-hidden="true">${open ? '×' : '⋯'}</span>
  </button>
  ${open ? `<div class="run-detail">
    <div class="run-info">${[CHAR[r.charId]?.name, r.everdark ? '常夜' : '通常', r.mode === 'deep' ? `深き夜${r.depth ? ' 深度' + r.depth : ''}` : '浅き夜', PARTYM[r.party]?.name, r.party !== 'solo' && MATCHM[r.match]?.name, r.party !== 'solo' && mateText(r) && '味方：' + mateText(r), levelOf(r) && `レベル${levelOf(r)}`, deathsOf(r) != null && `ダウン${deathsOf(r)}回`, ...MORE.map(([k, l]) => numOf(r, k) != null && `${l}${numOf(r, k).toLocaleString('ja-JP')}`), (r.mateStyles || []).some(id => MATE_STYLE[id]) && '味方の型：' + r.mateStyles.map(id => MATE_STYLE[id]?.name || '－').join('／'), !r.friendPos && friendsOf(r).length && '一緒に：' + friendsOf(r).join('・'), bossesOf(r).some(Boolean) && '夜ボス：' + bossesOf(r).map((n, i) => n ? `${i + 1}日目 ${n}` : '').filter(Boolean).join('／'), ...(r.flags || []).map(x => flagName(x, r))].filter(Boolean).map(esc).join('・')}</div>
    ${r.note ? `<div>${esc(r.note)}</div>` : `<div style="color:var(--dim)">メモなし</div>`}
    <div class="row-actions">
      ${p ? `<button class="ghost" data-act="runBuild" data-v="${p.id}">ビルドを見る</button>` : ''}
      <button class="ghost" data-act="editRun" data-v="${r.id}">編集</button>
      <button class="ghost danger" data-act="delRun" data-v="${r.id}">${S.confirmDel === r.id ? 'もう一度押すと削除' : '削除'}</button>
    </div></div>` : ''}`;
}

function filteredRuns() {
  const { period, mode } = S.stats;
  return liveRuns().filter(r => {
    if (!partyOk(r)) return false;
    if (period === 'today' && r.date !== today()) return false;
    if (period === 'custom' && ((S.stats.mFrom && r.date < S.stats.mFrom) || (S.stats.mTo && r.date > S.stats.mTo))) return false;
    if (period === '30' || period === '7') { if (r.date < daysAgo(Number(period) - 1)) return false; }
    if (mode === 'normal' && r.mode !== 'normal') return false;
    if (mode === 'deep' && r.mode !== 'deep') return false;
    if (mode === 'ever' && !r.everdark) return false;
    return Object.entries(S.stats.drill).every(([k, id]) => DRILL[k].match(r, id));
  });
}
// 統計の行をタップして絞り込む（深掘り）。種類ごとに「どの戦績が当てはまるか」と「表示名」
const DRILL = {
  lord: { label: '夜の王', match: (r, id) => r.lordId === id, name: id => LORD[id]?.name ?? id },
  char: { label: '夜渡り', match: (r, id) => r.charId === id, name: id => CHAR[id]?.name ?? id },
  preset: { label: 'ビルド', match: (r, id) => id === '__none' ? !r.presetId : id === '__gone' ? !!r.presetId && !presetById(r.presetId) : r.presetId === id,
    name: id => id === '__none' ? 'ビルドなし' : id === '__gone' ? '削除済み（詳細不明）' : presetById(id) ? presetLabel(presetById(id)) : '削除済み' },
  style: { label: '型', match: (r, id) => runBuild(r)?.style === id, name: id => STYLES.find(x => x.id === id)?.name ?? id },
  weapon: { label: 'メイン武器', match: (r, id) => effWeapon(runBuild(r)) === id, name: id => id },
  effect: { label: '効果', match: (r, id) => presetHasEffect(r, id), name: id => id.startsWith('sp:') ? `《${SPECIAL[id.slice(3)]?.name ?? '?'}》` : ALL_EFF[id]?.label ?? id },
};
const rate = arr => { const w = arr.filter(r => r.result === 'win').length; return { w, n: arr.length, p: arr.length ? w / arr.length : 0 }; };
const STATS_MIN_RUNS = 5;  // これ未満の試合数は「参考」として下にまとめる
function barRows(items, getRuns, opts = {}) {
  const all = items.map(it => ({ it, ...rate(getRuns(it)) })).filter(x => x.n > 0);
  if (!all.length) return `<p class="hint">この条件の記録はありません</p>`;
  const enough = all.filter(x => x.n >= STATS_MIN_RUNS).sort((a, b) => b.p - a.p || b.n - a.n);
  const few = all.filter(x => x.n < STATS_MIN_RUNS).sort((a, b) => b.n - a.n || b.p - a.p);
  let rows = [...enough, ...few];
  const limit = opts.limit && !(S.statsMore || {})[opts.key] ? opts.limit : Infinity;
  const hidden = Math.max(0, rows.length - limit);
  rows = rows.slice(0, limit);
  const row = x => barRow(x, x.n < STATS_MIN_RUNS, opts.drill);
  const shownEnough = rows.filter(x => x.n >= STATS_MIN_RUNS), shownFew = rows.filter(x => x.n < STATS_MIN_RUNS);
  return `<div class="bars">${shownEnough.map(row).join('')}
    ${shownFew.length ? `<div class="few-label">${STATS_MIN_RUNS}戦未満（参考）</div>${shownFew.map(row).join('')}` : ''}</div>
    ${hidden ? `<button class="more-btn" data-act="statsMore" data-v="${opts.key}">すべて表示（残り${hidden}件）</button>` : ''}`;
}
// 名前を1行目に全部出し、棒グラフは2行目に置く（長い名前が切れないように）。drill を渡すとタップで絞り込める
// ---------- 自動バックアップ（引き継ぎコード＋暗号化） ----------
// 記録・プリセットを、変えるたびに自動で受け取り口（スプレッドシート）へ保存する。最初から全員オン。
// 中身はこの端末で暗号化してから送る。鍵は「引き継ぎコード」で、コード自体は送らない（受け取り口の持ち主にも読めない）。
// 受け取り口で使う番号は、コードから作った別の文字（SHA-256）。機種変更のときは、コードを入れると取り出して戻せる。
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';  // 見間違えやすい 0/O・1/I は使わない
const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => CODE_CHARS[x % 32]).join('').match(/.{4}/g).join('-');
const normCode = str => String(str || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const validCode = str => normCode(str).length === 16 && [...normCode(str)].every(ch => CODE_CHARS.includes(ch));
const fmtCode = str => normCode(str).match(/.{1,4}/g)?.join('-') || '';
const cloud = () => (prefs().cloud ||= { on: true, code: newCode(), confirmed: false, savedAt: 0, sig: '', failed: false });
const te = new TextEncoder();
let keyCache = null;
async function cloudKeys(code) {
  const c = normCode(code);
  if (keyCache?.c === c) return keyCache;
  const idBuf = await crypto.subtle.digest('SHA-256', te.encode('yoru-no-konseki/backup-id/' + c));
  const id = [...new Uint8Array(idBuf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const base = await crypto.subtle.importKey('raw', te.encode(c), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: te.encode('yoru-no-konseki/backup-key'), iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return (keyCache = { c, id, key });
}
const toB64 = bytes => { let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
const fromB64 = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0));
// 圧縮（対応している端末だけ。暗号化の前に小さくして、通信とシートの容量を減らす）
async function gzip(bytes, pack) {
  const Stream = pack ? window.CompressionStream : window.DecompressionStream;
  if (!Stream) return null;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer());
}
async function seal(obj, key) {
  let bytes = te.encode(JSON.stringify(obj)), z = false;
  const packed = await gzip(bytes, true).catch(() => null);
  if (packed) { bytes = packed; z = true; }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return JSON.stringify({ v: 1, z, iv: toB64(iv), ct: toB64(ct) });
}
async function unseal(text, key) {
  const o = JSON.parse(text);
  let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(o.iv) }, key, fromB64(o.ct)));
  if (o.z) bytes = await gzip(bytes, false);
  if (!bytes) throw new Error('この端末では読み込めない形式です');
  return JSON.parse(new TextDecoder().decode(bytes));
}
// 保存するもの：戦績・遺物・プリセット・設定（自動バックアップとみんなの戦績の設定は端末ごとなので除く）
const cloudPayload = () => { const { cloud: _c, online: _o, ...rest } = db.prefs; return { runs: db.runs, relics: db.relics, presets: db.presets, prefs: rest }; };
// 送るかどうかは、ミニゲームの進み具合を除いた中身が変わったかで決める（ミニゲームは数秒ごとに変わるので、それだけでは送らない。ほかが変わったときに一緒に送る）
const cloudSig = payload => { const { kotsubo: _k, ...p } = payload.prefs; return sigOf(JSON.stringify({ ...payload, prefs: p })); };
const sigOf = str => { let h = 5381; for (let i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) | 0; return `${str.length}:${h}`; };
let cloudTimer = null, cloudDue = 0, cloudBusy = false;
// 予定より遅らせない（変更が続いても、最初の変更から15秒以内には保存する）
const scheduleCloud = (ms = 15000) => { const at = Date.now() + ms; if (cloudTimer && cloudDue <= at) return;
  clearTimeout(cloudTimer); cloudDue = at; cloudTimer = setTimeout(() => { cloudTimer = null; cloudSave(); }, ms); };
async function cloudSave() {
  const cl = cloud();
  if (!cl.on || cloudBusy || !navigator.onLine || !crypto.subtle) return;
  if (!db.runs.length && !db.presets.length) return;  // まだ何もないときは保存しない
  const payload = cloudPayload(), sig = cloudSig(payload);
  if (sig === cl.sig) return;
  cloudBusy = true;
  try {
    const { id, key } = await cloudKeys(cl.code);
    const res = await postOnline({ type: 'backup_put', id, data: await seal(payload, key) });
    if (!res?.ok) throw new Error(res?.error || 'failed');
    Object.assign(cl, { sig, savedAt: Date.now(), failed: false });
  } catch (e) { cl.failed = true; } finally { cloudBusy = false; save(db); if (S.sheet?.type === 'menu' || S.sheet?.type === 'backup') renderSheet(); }
}
// アプリを閉じる・ほかのアプリに切り替えるときは、待たずに保存する
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { cloudSave(); sendViews(); } });
// 画面ごとの開かれた回数（管理人が、どの画面がよく見られているかを知るため）。送るのは「日付・画面の名前・回数」と「今日はじめて開いたか」だけ。
// 端末の中にためておき、アプリを閉じる・ほかのアプリに切り替えるときにまとめて送る（受け取り口には端末の番号を残さない）。開発用の画面では送らない
const VIEW_KEY = 'yowatari-views';
let viewLast = '';
const viewsLoad = () => { try { return JSON.parse(localStorage.getItem(VIEW_KEY) || 'null') || {}; } catch { return {}; } };
const viewsSave = v => { try { localStorage.setItem(VIEW_KEY, JSON.stringify(v)); } catch { /* 数えられなくても動く */ } };
// 1端末1日1回の数（12/14 管理人：同じ端末が何回も開いた分を除いた「何台が見たか」）。その日はじめての画面だけ「u:画面の名前」を1つ足す（送ったあとも、その日の印は残す）
function viewUniq(v, d, name) { if (v.seenDay !== d) { v.seen = {}; v.seenDay = d; } if (!v.seen[name]) { v.seen[name] = 1; v.c['u:' + name] = (v.c['u:' + name] || 0) + 1; } viewDaily(v, d); }
// 1日1回だけ送る「端末のようす」（12/14 管理人：これからの統計のため。どれも1台1日1回・端末の番号は送らない）
//   _new＝はじめて開いた端末／c:週＝使い始めた週（その週の月曜の日付。続けて使っている人の割合＝継続率を出すため。前から使っている端末は、いちばん古い記録の日から。分からなければ c:old）
//   os:端末の種類（ios android win mac other）／mode:pwa（ホーム画面のアプリ）か mode:web（ブラウザ）／v:アプリの版
const monday = day => { const t = new Date(day + 'T12:00:00'); t.setDate(t.getDate() - (t.getDay() + 6) % 7); return ymd(t); };
function viewDaily(v, d) {
  if (v.dailyDay === d) return;
  try {
    const p = prefs(); if (!p) return;
    if (!p.firstDay) {  // はじめて数える日：前から使っていた端末か（記録がある・前に数を送った）を見て、使い始めた日を決める
      const runs = (db.runs || []).map(r => r.date).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x || '')).sort(), had = runs.length > 0 || !!v.sentDay;
      p.firstDay = had ? (runs[0] || 'old') : d; p.firstNew = !had; save(db);
    }
    const ua = navigator.userAgent || '', os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'win' : /Mac/.test(ua) ? 'mac' : 'other';
    const pwa = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const add = k => { v.c[k] = (v.c[k] || 0) + 1; };
    if (p.firstNew && p.firstDay === d) add('_new');
    add('c:' + (p.firstDay === 'old' ? 'old' : monday(p.firstDay)));
    add('os:' + os); add(pwa ? 'mode:pwa' : 'mode:web');
    if (CHANGELOG[0]?.v) add('v:' + String(CHANGELOG[0].v).toLowerCase());
    v.dailyDay = d;
  } catch { /* 数えられなくても動く */ }
}
function countView(name) {
  if (!name || name === viewLast) return; const opened = !viewLast; viewLast = name;
  const v = viewsLoad(), d = today();
  if (v.day !== d) { if (v.day && v.c && Object.keys(v.c).length) v.old = { day: v.day, c: v.c, first: !!v.first }; v.day = d; v.c = { _opens: 0 }; v.first = v.sentDay !== d; }
  v.c[name] = (v.c[name] || 0) + 1; if (opened) v.c._opens = (v.c._opens || 0) + 1; viewUniq(v, d, name); viewsSave(v);
}
// 画面の切り替えではない「開いた回数」（アップデート情報など）。今いる画面の数え方（viewLast）には触らない（12/6）
function countEvent(name) {
  const v = viewsLoad(), d = today();
  if (v.day !== d) { if (v.day && v.c && Object.keys(v.c).length) v.old = { day: v.day, c: v.c, first: !!v.first }; v.day = d; v.c = { _opens: 0 }; v.first = v.sentDay !== d; }
  v.c[name] = (v.c[name] || 0) + 1; viewUniq(v, d, name); viewsSave(v);
}
// 来た道（12/14 管理人：どこから来た人が多いかを知るため）。読み込んだときに1回だけ、行き先の種類だけを数える（URL そのものは送らない）
function countFrom() {
  const nav = performance.getEntriesByType?.('navigation')?.[0]?.type; if (nav === 'reload' || nav === 'back_forward') return;  // 更新・戻るは数えない
  let kind = 'direct';
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) kind = 'home';
  else if (document.referrer) { let h = ''; try { h = new URL(document.referrer).hostname; } catch { /* 読めなければ「そのほか」 */ }
    kind = h === location.hostname ? '' : /(^|\.)(t\.co|x\.com|twitter\.com)$/.test(h) ? 'x' : /(^|\.)(google|bing|yahoo|duckduckgo|ecosia|baidu|naver)\./.test(h) ? 'search'
      : /(^|\.)line\.me$/.test(h) ? 'line' : /(^|\.)(youtube\.com|youtu\.be)$/.test(h) ? 'youtube' : /discord/.test(h) ? 'discord' : /kamikouryaku\.net$/.test(h) ? 'wiki' : 'other'; }
  if (kind) countEvent('from:' + kind);
}
countFrom();
function sendViews() {
  if (DEV_HOST || !navigator.onLine) return;
  const v = viewsLoad(), jobs = [];
  if (v.old) jobs.push(['old', v.old.day, v.old.c, v.old.first]);
  if (v.day && v.c && Object.keys(v.c).some(k => v.c[k] > 0)) jobs.push(['cur', v.day, v.c, !!v.first]);
  if (!jobs.length) return;
  // 送ったことにしてから送る（届かなかった分は数えない。二重に数えないほうを優先）
  if (v.old) delete v.old; if (v.day) { v.c = {}; if (v.first) { v.first = false; v.sentDay = v.day; } } viewsSave(v);
  // 受け取り口は1回に40項目までしか受け取らないので、35項目ずつに分けて送る（「今日はじめて」の印は最初の1回だけ）
  jobs.forEach(([, day, counts, first]) => { const ks = Object.keys(counts); for (let i = 0; i < ks.length; i += 35) {
    const part = Object.fromEntries(ks.slice(i, i + 35).map(k => [k, counts[k]]));
    try { fetch(ONLINE_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ type: 'views', day, counts: part, first: first && i === 0, clientId: 'views' }) }).catch(() => {}); } catch { /* 送れなくても動く */ } } });
}
// 引き継ぎコードで取り出す
async function cloudFetch(code) {
  const { id, key } = await cloudKeys(code);
  const res = await postOnline({ type: 'backup_get', id });
  if (!res?.ok) throw new Error('通信できませんでした');
  if (!res.found) return null;
  return { updatedAt: res.updatedAt, data: await unseal(res.data, key) };
}
const agoText = t => { if (!t) return 'まだ保存していません'; const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? 'たった今' : m < 60 ? `${m}分前` : m < 1440 ? `${Math.floor(m / 60)}時間前` : `${Math.floor(m / 1440)}日前`; };
function restoreSheet() {
  const sh = S.sheet, f = sh.found;
  const body = f
    ? `<div class="card import-preview"><span class="title"><span>見つかりました</span></span>
        <span class="sub">戦績 ${f.data.runs.filter(r => !r.deleted).length}件・プリセット ${f.data.presets.filter(p => !p.deleted).length}件（${esc(new Date(f.updatedAt).toLocaleString('ja-JP'))} に保存）</span></div>
       <p class="hint">戻すと、この端末の今のデータは、このバックアップの内容に置き換わります。これからは、このコードで自動バックアップを続けます。</p>
       <div class="form-actions"><button class="ghost" data-act="sClose">やめる</button><button class="primary" data-act="restoreDo">戻す</button></div>`
    : `<input type="text" id="restore-code" value="${esc(sh.code || '')}" placeholder="例：K7QM-82XP-4HZD-W9TA" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24">
       ${sh.err ? `<p class="hint import-err">${esc(sh.err)}</p>` : ''}
       <p class="hint">前の端末の「データ管理」に出ていた引き継ぎコードを入れてください。小文字やハイフンなしでも大丈夫です。</p>
       <div class="form-actions"><button class="ghost" data-act="sClose">やめる</button><button class="primary" data-act="restoreFind" ${sh.busy ? 'disabled' : ''}>${sh.busy ? '探しています…' : '探す'}</button></div>`;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="引き継ぎコードで戻す">
    <div class="sheet-head"><h2>引き継ぎコードで戻す</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list import-list">${body}</div></div>`;
}
// 引き継ぎコードを控えてもらう案内（戦績が3件以上あって、まだ「控えた」を押していないとき。「あとで」で7日休む）
const codeNoticeDue = () => { const cl = cloud(); return cl.on && !cl.confirmed && liveRuns().length >= 3 && (cl.snoozeUntil || 0) < Date.now(); };
function codeNotice() {
  if (!codeNoticeDue()) return '';
  return `<div class="backup-note"><span>機種変更やアプリを消したときに備えて、引き継ぎコードを控えてください</span>
    <button class="ghost small" data-act="menu">見る</button><button class="note-x" data-act="codeLater" aria-label="あとで">あとで</button></div>`;
}
// ---------- オンライン（みんなの勝率・誤植の報告） ----------
// 受け取り口は持ち主の Google スプレッドシート（tools/online/apps_script.gs をウェブアプリとして公開したもの）
const ONLINE_URL = 'https://script.google.com/macros/s/AKfycbwj1IcWjrrl-Jc12G3IPYp8TTYUJTMeYiZurQqs0eBfib_ltNz1nKZTZB3-FoUJ59ICog/exec';
// join＝みんなの勝率に参加しているか、id＝端末ごとのランダムな番号（名前などは送らない）、sent＝送った戦績とその時点の版
const onlinePrefs = () => (prefs().online ||= { join: false, id: uid(), sent: {} });
const runSig = r => `3|${r.editedAt || r.updatedAt}|${r.deleted ? 1 : 0}`;  // 先頭の数は送る中身の版（2：型・メイン武器を足した／3：12/16 分析用の項目を足した。上げると前の戦績も送り直す）
// 受け取り口（本物のスプレッドシート）への通信。開発用の手元の画面（localhost）では、うっかり本物に書き込まないよう、
// window.__devNet = true にしたときだけ通す（動作確認では、通信を仮のものに差し替えてから true にする）
const net = (url, opt) => DEV_HOST && !window.__devNet ? Promise.reject(new TypeError('開発用の画面では、受け取り口に通信しません')) : fetch(url, opt);
async function postOnline(body) {
  const res = await net(ONLINE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, clientId: onlinePrefs().id }) });
  return res.json();
}
// 送るのは勝率に使う項目だけ（メモ・ビルドは送らない）。サンプルデータは送らない
// 型・メイン武器は「よく使われている武器」を数えるためだけに送る
const runForOnline = r => { const b = runBuild(r);
  return { id: r.id, date: r.date, lordId: r.lordId, everdark: !!r.everdark, mode: r.mode, depth: r.depth, party: r.party, charId: r.charId,
    result: r.result, lossAt: r.lossAt, lossBy: r.lossBy || '', lossBy1: r.lossBy1 || '', match: r.party !== 'solo' ? r.match || '' : '', mates: r.party !== 'solo' ? (r.mates || []).join(',') : '', deleted: !!r.deleted, updatedAt: r.editedAt || r.updatedAt, style: b?.style || '', weaponType: effWeapon(b),
    deaths: deathsOf(r), kills: numOf(r, 'kills'), flasks: numOf(r, 'flasks'), runes: numOf(r, 'runes'), ...runExtraForOnline(r, b) }; };
// 分析用の項目（12/16 てち：今後の分析の下地として、名前や文章でないものは集めておく）。メモ・味方の名前・引き継ぎコードは送らない
// relics＝ビルドの遺物（表 n・深層 d の3枠ずつ。枠は [色, 大きさ, 効果id×3, デメリットid×3] か ['sp', 特別な遺物のid]。id はアプリのデータの id）
const relicSlotsOut = a => (Array.isArray(a) ? a : []).map(x => !x ? null : x.special ? ['sp', x.special] : [x.color, x.size, ...(x.effects || []).map(e => e || ''), ...(x.demerits || []).map(e => e || '')]);
const runExtraForOnline = (r, b) => {
  const fl = (r.flags || []).filter(x => RUN_FLAG[x]), hasB = b && (b.normal || b.deep);
  return { flags: fl.join(','), shift: fl.includes('shift') && SHIFT[r.shift] ? r.shift : '', event: fl.includes('event') && EVENT[r.event] ? r.event : '',
    boss1: r.boss1 || '', boss2: r.boss2 || '', level: levelOf(r), mateStyles: r.party !== 'solo' ? (r.mateStyles || []).join(',') : '',
    spec: (b?.spec || []).join(','), weaponTypes: weaponTypesOf(b).join(','), targets: targetsOf(b).join('／'),
    vessel: b?.vesselId || '', relics: hasB ? JSON.stringify({ n: relicSlotsOut(b.normal), d: relicSlotsOut(b.deep) }) : '',
    hour: r.createdAt ? new Date(r.createdAt).getHours() : null, appVer: CHANGELOG[0]?.v || '' }; };  // ダウン数・倒した数・聖杯瓶・ルーン（12/16 てち：みんなの統計用に集め始める。入れていなければ null）  // メイン武器は、選んでいなければ得意武器。lossBy＝1日目・2日目に倒された夜の強敵（前の戦績にはないので、送り直しはしない）
let syncing = false, syncTimer = null;
const scheduleSync = () => { clearTimeout(syncTimer); syncTimer = setTimeout(syncRuns, 1500); };
async function syncRuns() {
  const o = onlinePrefs();
  if ((!o.join && !o.pendingDelete?.length) || syncing || !navigator.onLine) return;
  // サンプルの戦績は送らない。前に送ってしまったサンプルは「消した」扱いで送り直して、集計から外す
  const SAMPLE_GONE = 'sample-removed';
  const todo = !o.join ? [] : db.runs.filter(r => r.sample ? o.sent[r.id] && o.sent[r.id] !== SAMPLE_GONE
    : o.sent[r.id] !== runSig(r) && !(r.deleted && !o.sent[r.id]));
  if (!todo.length && !o.pendingDelete?.length) return;
  syncing = true;
  try {
    // データを全部消したり復元したりして、なくなった戦績を集計から外す
    if (o.pendingDelete?.length) {
      const ids = o.pendingDelete.slice(0, 500), now = Date.now();
      const res = await postOnline({ type: 'runs', runs: ids.map(id => ({ id, deleted: true, updatedAt: now })) });
      if (res?.ok) { o.pendingDelete = o.pendingDelete.slice(ids.length); save(db); }
    }
    for (let i = 0; i < todo.length; i += 200) {
      const part = todo.slice(i, i + 200);
      const res = await postOnline({ type: 'runs', runs: part.map(r => r.sample ? { id: r.id, deleted: true, updatedAt: Date.now() } : runForOnline(r)) });
      if (!res?.ok) break;
      part.forEach(r => { o.sent[r.id] = r.sample ? SAMPLE_GONE : runSig(r); });
      save(db);
    }
    resetGlobal();  // 次に統計を開いたときは取り直す
  } catch (e) { /* 通信できなければ、次に開いたときにまた送る */ } finally { syncing = false; }
}
// みんなの統計（受け取り口で3分ごとに数え直したもの）。期間（全期間・30日・7日・今日・指定）ごとに別々に持つ
const CACHE_KEY = 'yowatari-nikki-online-cache';
const readCache = k => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')[k] || null; } catch { return null; } };
const writeCache = (k, v) => { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); c[k] = v; localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* 保存できなくても動く */ } };
const GLOBALS = {};
const G_PERIODS = [['all', '全期間'], ['30', '30日'], ['7', '7日'], ['1', '今日'], ['custom', '指定']];
// 今選んでいる期間（from・to は yyyy-MM-dd。全期間は空）
function gRange() {
  const p = S.stats.gPeriod || 'all';
  if (p === 'all') return { from: '', to: '' };
  if (p === 'custom') return { from: S.stats.gFrom || '', to: S.stats.gTo || today() };
  return { from: daysAgo(+p - 1), to: today() };
}
const gKeyOf = r => r.from || r.to ? `${r.from}:${r.to}` : 'all';
const gState = k => (GLOBALS[k] ||= { data: k === 'all' ? readCache('stats') : null, at: 0, loading: false, failed: false, unsupported: false });  // 全期間は前回の結果をすぐ出す
const resetGlobal = () => Object.values(GLOBALS).forEach(x => { x.at = 0; });  // 次に開いたときは取り直す
const gRangeOk = r => S.stats.gPeriod !== 'custom' || (!!r.from && !!r.to && r.from <= r.to && r.to <= today());
// f：ランキング用の絞り込み（mode＝deep・normal・空、depth＝'1'〜'5'・空）。付けると別に読み込む（全期間の前回の結果は使わない）
function loadGlobal(f) {
  const fk = f && (f.mode || f.depth) ? `|${f.mode}:${f.depth}` : '';
  const party = PARTY_IDS.includes(S.stats.gParty) ? S.stats.gParty : '';  // 人数で絞る（12/5 おたより）。全人数は空
  const r = gRange(), k = gKeyOf(r) + fk + (party ? `#${party}` : ''), G = gState(k);
  if (G.loading || !gRangeOk(r) || Date.now() - G.at < 3 * 60e3) return G;
  G.loading = true;
  // 失敗したときは1分あけてからやり直す（すぐにやり直すと、通信できないときに読み込みが止まらず画面が固まるため）
  const rk = gKeyOf(r);
  net(`${ONLINE_URL}?type=stats${rk === 'all' ? '' : `&from=${r.from}&to=${r.to}`}${fk ? `&mode=${f.mode}&depth=${f.depth}` : ''}${party ? `&party=${party}` : ''}`).then(res => res.json()).then(d => { if (!d.ok) throw new Error('bad');
      // 期間・夜の種類と深度の絞り込みに対応していない受け取り口（古い版）は、絞り込みを無視して返すので、使わない
      G.unsupported = (rk !== 'all' && !(d.range && d.range.from === r.from && d.range.to === r.to))
        || (!!fk && !(d.filter && (d.filter.mode || '') === f.mode && String(d.filter.depth || '') === String(f.depth || '')))
        || (!!party && (d.filter?.party || '') !== party);
      G.data = G.unsupported ? null : d; G.failed = false; G.at = Date.now(); if (k === 'all') writeCache('stats', d); },
    () => { G.failed = true; G.at = Date.now() - 2 * 60e3; })
    .finally(() => { G.loading = false; if (S.tab === 'stats') render(); });
  return G;
}
// 期間の表示名（例：11/17〜11/23）
const gPeriodLabel = () => { const r = gRange(), md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ''; return r.from === r.to ? md(r.from) : `${md(r.from)}〜${md(r.to)}`; };
// 期間のボタン（指定のときは、開始日と終了日をカレンダーで選ぶ）
function gPeriodBar() {
  const p = S.stats.gPeriod || 'all', r = gRange();
  return `<div class="g-period"><div class="chips">${G_PERIODS.map(([v, l]) => `<button class="chip small" data-act="gPeriod" data-v="${v}" ${pressed(p === v)}>${l}</button>`).join('')}</div>
    <div class="chips party-chips">${PARTY_CHIPS.map(([v, l]) => `<button class="chip small" data-act="gParty" data-v="${v}" ${pressed((S.stats.gParty || 'all') === v)}>${l}</button>`).join('')}</div>
    ${p === 'custom' ? `<div class="g-dates"><input type="date" data-gdate="gFrom" value="${r.from}" max="${today()}" aria-label="集計の開始日"><span>〜</span><input type="date" data-gdate="gTo" value="${r.to}" max="${today()}" aria-label="集計の終了日"></div>
      ${gRangeOk(r) ? '' : `<p class="hint">${!r.from ? '開始日を選んでください。' : '開始日は終了日より前にしてください。'}</p>`}` : ''}</div>`;
}
// みんなの統計：参加・概要のカードと、項目ごとのカード
function globalStats() {
  const o = onlinePrefs(), G = loadGlobal(), g = G.data, period = S.stats.gPeriod && S.stats.gPeriod !== 'all';
  const fewNote = g && g.total.n && (g.total.n < 300 || g.players < 20)
    ? `<p class="hint caution">⚠ まだ集まった戦績が少ない（${g.players}人・${g.total.n}戦）ので、割合や勝率は参考程度に見てください。5戦未満の行は薄く表示しています。匿名で集計しているため、正確さは保証できません。</p>` : '';
  const join = o.join
    ? `<div class="online-join on"><span>参加中：あなたの戦績も集計に入っています</span><button class="ghost small-btn ${S.confirmDel === 'onlineLeave' ? 'danger' : ''}" data-act="onlineLeave">${S.confirmDel === 'onlineLeave' ? 'もう一度押すとやめる' : 'やめる'}</button></div>`
    : `<div class="online-join"><p class="hint">参加すると、あなたの戦績（夜の王・夜渡り・勝敗など）を名前なしで送り、みんなの統計に加えます（ビルドの遺物効果なども、今後の分析のために送ります）。メモと味方の名前は送りません。これまでの戦績も送ります。</p>
       <button class="primary" data-act="onlineJoin">参加する</button></div>`;
  if (!g || !g.total.n) return gPeriodBar() + card('みんなの統計', `<p class="hint">${!gRangeOk(gRange()) ? '期間を選ぶと表示されます。'
      : G.unsupported ? 'この絞り込み（期間・人数）は、スプレッドシート側の更新後に使えます。今は「全期間・全人数」だけ見られます。'
      : G.loading || !G.at ? '読み込んでいます…' : G.failed ? '読み込めませんでした。通信できる所で「もう一度読み込む」を押してください。'
      : period ? 'この期間の戦績はありません。' : 'まだ集まった戦績がありません。'}</p>${G.failed && !G.loading ? '<button class="ghost small" data-act="globalRetry">もう一度読み込む</button>' : ''}${join}`);
  const total = g.total.n, td = (g.byDate || {})[today()] || { n: 0, w: 0 };
  // ダッシュボード：今日の出撃・これまでの出撃・勝率・参加者
  // 期間を絞っているときは「その期間の出撃」と「参加者」にする（今日の数は全期間のときだけ）
  const dash = `${gPeriodBar()}<div class="tiles dash">
      ${period ? `<div class="tile"><div class="k">期間の出撃</div><div class="v">${total}</div><div class="s">${esc(gPeriodLabel())}</div></div>
      <div class="tile"><div class="k">参加者</div><div class="v">${g.players}</div><div class="s">人</div></div>`
      : `<div class="tile"><div class="k">今日の出撃</div><div class="v">${td.n}</div><div class="s">${td.n ? `勝率 ${pct(td.w / td.n)}` : 'まだなし'}</div></div>
      <div class="tile"><div class="k">これまでの出撃</div><div class="v">${total}</div><div class="s">${g.players}人の合計</div></div>`}
      <div class="tile"><div class="k">勝率</div><div class="v">${pct(g.total.w / total)}</div><div class="s">${g.total.w}勝 ${total - g.total.w}敗</div></div>
    </div>`;
  return `${dash}
    ${matrixCard(g, 'g')}
    ${fewNote}
    <div class="join-wrap">${join}</div>
    ${rankCardG(g)}
    ${lordCard(g, 'g')}`;
}
// 分析のカード（タブで切り替え）。みんなの統計と自分の統計で同じものを使う。g は集計（みんな：受け取り口から／自分：myAgg で端末の戦績から）、K は状態の頭文字（'g'＝みんな、'm'＝自分）
const statsK = () => S.stats.scope === 'all' ? 'g' : 'm';
// まとめのすぐ下に出す、夜の王（縦）×夜渡り（横）の表。見出しも説明文も付けず、上の小さなスイッチで中身を切り替える（マスを押したときだけ、下にその組み合わせの勝敗が出る）
//   深き／浅き：深き夜か通常（浅き夜）か　使用数／勝率：マスの数字　すべて／通常／常夜：すべては通常と常夜の合計（常夜は紫）
// g.lordCharM（「夜の王/夜渡り/deep|normal」ごとの数）がない古い受け取り口では、深き・浅きを分けずに合計で出す
// 深度の絞り込み（12/1）：深きのときだけ。いくつでも選べる（何も選ばない＝全深度）。
// みんなの統計は、選んだ深度ごとに絞った集計を受け取り口から読み込み、深き夜の数を足し合わせる（自分の統計は mxFilterRuns で戦績を絞る）
const mxDepths = K => S.stats[K + 'MxDeep'] !== false ? S.stats[K + 'MxDepths'] || [] : [];
const mxFilterRuns = (runs, K) => { const ds = mxDepths(K); return ds.length ? runs.filter(r => r.mode !== 'deep' || ds.includes(String(r.depth))) : runs; };
function matrixCard(g, K) {
  const ds = mxDepths(K), Gs = K === 'g' ? ds.map(d => loadGlobal({ mode: 'deep', depth: d })) : [], dWait = Gs.some(G => !G.data);
  if (Gs.length) {  // 読み込むまでは空の表（絞る前の数字を見せないように）
    const M = {};
    if (!dWait) Gs.forEach(G => Object.entries(G.data.lordCharM || {}).forEach(([key, x]) => { if (!key.endsWith('/deep')) return; const y = M[key] || (M[key] = { n: 0, w: 0 }); y.n += x.n; y.w += x.w; }));
    g = { lordCharM: M, lordChar: {} };
  }
  const st = key => S.stats[K + key], deep = st('MxDeep') !== false,  /* 最初は「深き」（浅きを選んだときだけ false） */ val = st('MxVal') || 'rate', ev = st('MxEver') || 'all', sel = st('Cell');
  const M = g.lordCharM, split = !!M, sfx = ev === 'all' ? ['', ':ever'] : ev === 'ever' ? [':ever'] : [''];
  const get = (lordId, charId) => sfx.reduce((a, s) => { const base = `${lordId}${s}/${charId}`, x = (split ? M[`${base}/${deep ? 'deep' : 'normal'}`] : (g.lordChar || {})[base]) || { n: 0, w: 0 };
    return { n: a.n + x.n, w: a.w + x.w }; }, { n: 0, w: 0 });
  const lords = ev === 'ever' ? lordsFor(true) : LORDS, purple = ev === 'ever';
  const maxN = Math.max(1, ...lords.flatMap(l => CHARS.map(c => get(l.id, c.id).n)));
  // 合計：一番右の列＝その夜の王の全夜渡り、一番下の行＝その夜渡りの全夜の王、右下＝全部（'*' は「すべて」）
  const add = xs => xs.reduce((a, x) => ({ n: a.n + x.n, w: a.w + x.w }), { n: 0, w: 0 });
  const getX = (lid, cid) => lid === '*' && cid === '*' ? add(lords.flatMap(l => CHARS.map(c => get(l.id, c.id))))
    : lid === '*' ? add(lords.map(l => get(l.id, cid))) : cid === '*' ? add(CHARS.map(c => get(lid, c.id))) : get(lid, cid);
  const maxS = Math.max(1, ...lords.map(l => getX(l.id, '*').n), ...CHARS.map(c => getX('*', c.id).n));
  const lName = id => id === '*' ? 'すべての夜の王' : LORD[id].name, cName = id => id === '*' ? 'すべての夜渡り' : CHAR[id].name;
  const cell = (lid, cid) => { const sum = lid === '*' || cid === '*', x = getX(lid, cid), p = x.n ? x.w / x.n : null, mx = sum ? maxS : maxN;
    const col = !x.n ? 'transparent' : val === 'n' ? `color-mix(in srgb, var(--win) ${Math.round(16 + Math.min(1, x.n / mx) * 66)}%, var(--panel))`  /* 使用数は緑の濃さで（多いほど濃い） */
      : `color-mix(in srgb, ${p >= .5 ? 'var(--win)' : 'var(--loss)'} ${x.n < STATS_MIN_RUNS ? 16 : Math.round(22 + Math.abs(p - .5) * 2 * 60)}%, var(--panel))`;
    const txt = !x.n ? '' : val === 'n' ? x.n : Math.round(p * 100);
    return `<button class="mx-cell ${sum ? 'sum' : ''} ${val === 'rate' && x.n && x.n < STATS_MIN_RUNS ? 'few' : ''} ${sel === `${lid}/${cid}` ? 'on' : ''}" style="background:${col}" data-act="gCell" data-v="${lid}/${cid}" aria-label="${lName(lid)}×${cName(cid)}">${txt}</button>`; };
  const [sl, sc] = (sel || '/').split('/'), sx = sel && (sl === '*' || LORD[sl]) && (sc === '*' || CHAR[sc]) ? getX(sl, sc) : null;
  const sw = (act, cur, opts, cls = '') => `<span class="mx-sw ${cls}">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" ${pressed(cur === v)}>${l}</button>`).join('')}</span>`;
  return `<section class="card-sec mx-card ${purple ? 'ever' : ''}">
    <div class="mx-tools">${sw('mxDeep', deep ? 'deep' : 'shallow', [['deep', '深'], ['shallow', '浅']])}${sw('mxVal', val, [['n', '使用数'], ['rate', '勝率']])}${sw('mxEver', ev, [['all', '全て'], ['normal', '通常'], ['ever', '常夜']], 'ev')}${`<span class="mx-dd ${deep ? '' : 'off'}"><button class="mini-select mx-dd-btn ${ds.length ? 'on' : ''}" data-act="mxDepOpen" ${deep ? '' : 'disabled tabindex="-1" aria-hidden="true"'} aria-expanded="${!!S.mxDepOpen}" aria-label="深度で絞り込む（いくつでも選べます）">${depthLabel(ds)}</button>
      ${S.mxDepOpen ? `<div class="mx-dd-menu" role="group" aria-label="深度（いくつでも）">${[1, 2, 3, 4, 5].map(n => { const on = ds.includes(String(n)); return `<button class="mx-dd-item" data-act="mxDepth" data-v="${n}" ${pressed(on)}><span class="ck">${on ? '✓' : ''}</span>深度${n}</button>`; }).join('')}
        <button class="mx-dd-item clear" data-act="mxDepClear">全深度に戻す</button></div>` : ''}</span>`}</div>
    ${dWait ? `<p class="hint mx-note">${Gs.some(G => G.unsupported) ? '深度での絞り込みは準備中です' : Gs.some(G => G.failed && !G.loading) ? '読み込めませんでした' : '読み込んでいます…'}</p>` : ''}
    <div class="mx"><span class="mx-corner"></span>${CHARS.map(c => `<span class="mx-h">${ico('char', c.id)}</span>`).join('')}<span class="mx-h mx-sum-h">ALL</span>
      ${lords.map(l => `<span class="mx-r">${ico('lord', l.id, purple)}</span>${CHARS.map(c => cell(l.id, c.id)).join('')}${cell(l.id, '*')}`).join('')}
      <span class="mx-r mx-sum-h">ALL</span>${CHARS.map(c => cell('*', c.id)).join('')}${cell('*', '*')}</div>
    ${sx || !split ? `<p class="hint mx-note">${sx ? `${lName(sl)} × ${cName(sc)}：${sx.n ? `${sx.n}戦・勝率 <b>${pct(sx.w / sx.n)}</b>（${sx.w}勝 ${sx.n - sx.w}敗）` : 'まだなし'}` : ''}${!split ? `${sx ? '<br>' : ''}※深き／浅きは準備中（今は合計）` : ''}</p>` : ''}
  </section>`;
}
// 相性の表の下の「多いものランキング」：見たいもの（夜渡り・夜の王・武器・型・深度・敗北した敵）を選ぶと、多い順に並ぶ
// （前のタブ式の分析 analysisCard は、いったん使わずに残している）
// レベルは自分の統計だけ（みんなの統計には送っていない）
// ランキングの絞り込み：深き／浅き／両方（最初は深き）と、深度（深き・両方のときだけ。両方のときは、浅き夜＋その深度の深き夜）
const rkMode = K => S.stats[K + 'RkMode'] || 'deep';
// 深度はいくつでも選べる（12/1。何も選ばない＝全深度）
const rkDepths = K => rkMode(K) === 'normal' ? [] : (S.stats[K + 'RkDepths'] || []);
const rkFilterRuns = (runs, K) => { const m = rkMode(K), ds = rkDepths(K); return runs.filter(r => (m === 'all' || r.mode === m) && (!ds.length || r.mode !== 'deep' || ds.includes(String(r.depth)))); };
// 深度のプルダウン（表とランキングで同じ形）。key＝'Mx'（表）か 'Rk'（ランキング）。押すと深度1〜5の一覧が開き、いくつでも選べる
const depthLabel = ds => !ds.length ? '深度' : ds.length <= 2 ? '深' + ds.join('･') : `深${ds.length}つ`;
// 受け取り口の集計をいくつか足し合わせる（数は足し、数以外は最初のもの）。深度を複数選んだときのランキング用
const sumStats = xs => xs.reduce((a, x) => { const add = (p, q) => { Object.entries(q || {}).forEach(([k, v]) => { if (typeof v === 'number') p[k] = (typeof p[k] === 'number' ? p[k] : 0) + v; else if (v && typeof v === 'object' && !Array.isArray(v)) add(p[k] && typeof p[k] === 'object' ? p[k] : (p[k] = {}), v); else if (!(k in p)) p[k] = v; }); return p; }; return add(a, x); }, {});
// みんなの統計のランキング：絞り込んだ集計を、受け取り口から別に読み込む（絞り込みなしなら、上の集計をそのまま使う）
function rankCardG(g) {
  const m = rkMode('g'), ds = rkDepths('g');
  if (m === 'all' && !ds.length) return rankCard(g, 'g');
  // 深度ごとに絞った集計を読み込んで足す。「両方」は、1つ目だけ浅き夜も入れて読み込む（浅き夜が二重に数えられないように）
  const Gs = !ds.length ? [loadGlobal({ mode: m, depth: '' })] : ds.map((d, i) => loadGlobal({ mode: m === 'all' && i === 0 ? '' : 'deep', depth: d }));
  if (Gs.every(G => G.data && !G.unsupported)) return rankCard(Gs.length === 1 ? Gs[0].data : sumStats(Gs.map(G => G.data)), 'g');
  return rankCard({}, 'g', Gs.some(G => G.unsupported) ? 'この絞り込みは、スプレッドシート側の更新後に使えます。' : Gs.some(G => G.loading || !G.at) ? '読み込んでいます…' : '読み込めませんでした。通信できる所で、もう一度開いてください。');
}
// 型の大まかな分け方（前の分け方の型も、近い所に入れる）
const STYLE_GRP = { melee: '近接', spell: 'スペル', bow: '遠距離', hybrid: '複合', support: 'サポート' };
const styleGrp = id => { const st = STYLES.find(x => x.id === id); if (!st) return null; if (st.old) return st.id === 'caster' ? 'spell' : 'melee'; return styleTop(st); };
const RANK_KINDS = [['char', '夜渡り'], ['mate', '味方'], ['friend', '名前'], ['lord', '夜の王'], ['weapon', '武器'], ['style', '型'], ['depth', '深度'], ['event', 'イベント'], ['flag', 'あれば'], ['nboss', '夜ボス'], ['foe', '敗北した敵'], ['level', 'レベル']];
const MINE_ONLY = ['level', 'friend', 'event', 'flag', 'nboss'];  // 自分の統計だけ（みんなの統計には送らない項目）
function rankCard(g, K, msg) {
  const kinds = RANK_KINDS.filter(([v]) => !MINE_ONLY.includes(v) || K === 'm');
  const kind = kinds.some(([v]) => v === S.stats[K + 'Rank']) ? S.stats[K + 'Rank'] : 'char';
  const sumBy = (obj, keyOf) => { const out = {}; Object.entries(obj || {}).forEach(([k, x]) => { const id = keyOf(k); if (id == null) return; const o = out[id] || (out[id] = { n: 0, w: 0 }); o.n += typeof x === 'number' ? x : x.n; o.w += typeof x === 'number' ? 0 : x.w; }); return out; };
  const DEPTH = { normal: '浅き夜（通常）', deep: '深き夜（深度なし）', deep1: '深度1', deep2: '深度2', deep3: '深度3', deep4: '深度4', deep5: '深度5' };
  let items = [], unit = '回', note = '';
  // 味方の夜渡り（12/1）：デュオ・トリオで味方を入れて記録した試合の、味方ごとの回数と勝率
  if (kind === 'mate') { items = Object.entries(g.mateW || {}).filter(([id]) => CHAR[id]).map(([id, x]) => ({ id, icon: ico('char', id), name: CHAR[id].name, x }));
    const mt = MATCH.map(m => [m.name, (g.matchW || {})[m.id]]).filter(([, x]) => x?.n).map(([l, x]) => `${l} ${x.n}回（勝率${pct(x.w / x.n)}）`).join('・');
    note = (g.mateW ? 'デュオ・トリオで、味方の夜渡りを入れて記録した試合が対象' : 'みんなの統計では、まだ数えていません（準備中）') + (mt ? `<br>組み方：${mt}` : ''); }
  if (kind === 'char') items = Object.entries(g.char || {}).filter(([id]) => CHAR[id]).map(([id, x]) => ({ id, icon: ico('char', id), name: CHAR[id].name, x }));
  if (kind === 'lord') items = Object.entries(sumBy(g.lord, k => k.split(':')[0])).filter(([id]) => LORD[id]).map(([id, x]) => ({ id, icon: ico('lord', id), name: LORD[id].name, x }));  // 通常と常夜はまとめて数え、押すと内訳が開く
  // 武器：得意武器が複数の夜渡り（無頼漢）は「大斧・大槌・特大武器」でひとまとめに数える
  if (kind === 'weapon') { items = Object.entries(g.weaponW || {}).filter(([k]) => k.split('・').every(w => WEAPON_TYPES.includes(w))).map(([k, x]) => ({ name: k, x })); note = 'ビルドか型を選んで記録した試合が対象です'; }
  // 型：まず近接・スペル・遠距離・サポート（大まか）で並べ、押すとその中の型、型を押すとメイン武器と、その型の公開ビルドが開く
  if (kind === 'style') { items = Object.entries(sumBy(g.styleW, styleGrp)).map(([id, x]) => ({ id, name: STYLE_GRP[id], x })); note = 'ビルドか型を選んで記録した試合が対象です'; }
  if (kind === 'depth') items = Object.entries(g.depthW || {}).filter(([k]) => DEPTH[k]).map(([k, x]) => ({ name: DEPTH[k], x }));
  // 敗北した敵：「1日目」「2日目」（その日に倒された夜の強敵）と「最終戦」（夜の王ごと）を切り替える（おたより 11/30・12/1 3つに分けた）
  const foeAt = kind === 'foe' ? (['d1', 'd2', 'final'].includes(S.stats[K + 'FoeAt']) ? S.stats[K + 'FoeAt'] : 'd1') : '';
  if (kind === 'foe' && foeAt === 'final') { unit = '敗';
    items = Object.entries(sumBy(Object.fromEntries(Object.entries(g.lordLoss || {}).map(([k, o]) => [k, o?.final || 0])), k => k.split(':')[0])).filter(([id]) => LORD[id]).map(([id, x]) => ({ id, icon: ico('lord', id), name: LORD[id].name, x }));
    note = '最終戦（夜の王）で負けた回数。常夜の王も合わせて数えています'; }
  else if (kind === 'foe') { unit = '敗';
    if (!g.lossBy) note = 'みんなの統計では、まだ数えていません（準備中）';
    else { const c = {}; Object.entries(g.lossBy[foeAt] || {}).forEach(([name, n]) => { if (name) c[name] = (c[name] || 0) + n; });
      items = Object.entries(c).map(([name, n]) => ({ id: name, name, x: { n, w: 0 } })); note = `${foeAt === 'd2' ? '2日目' : '1日目'}に倒された夜の強敵。相手を選ぶ前の敗北は数えていません`; } }
  if (kind === 'friend') { items = Object.entries(g.friendW || {}).map(([n, x]) => ({ id: n, name: n, x })); note = 'デュオ・トリオで味方の名前を入れて記録した試合が対象です'; }
  if (kind === 'event') { items = Object.entries(g.eventW || {}).filter(([id]) => EVENT[id]).map(([id, x]) => ({ id, name: `${EVENT[id].kind === 'raid' ? '襲撃' : 'イベント'}：${EVENT[id].name}`, x })); note = '「あれば」のイベントを選んで記録した試合が対象です'; }
  if (kind === 'flag') { items = RUN_FLAGS.filter(x => (g.flagW || {})[x.id]).map(x => ({ id: x.id, name: x.name, x: g.flagW[x.id] })); note = '「あれば」を選んで記録した試合の回数です（12/10 おたより）'; }
  if (kind === 'nboss') { items = Object.entries(g.nbossW || {}).map(([k, x]) => { const [d, n] = k.split('|'); return { id: k, name: `${d}日目：${n}`, x }; }); note = '夜ボスを選んで記録した試合が対象です（1日目・2日目に倒された相手も入ります）'; }
  if (kind === 'level') { items = Object.entries(g.levelW || {}).map(([lv, x]) => ({ id: lv, name: `Lv${lv}`, x })); note = 'レベルを入れて記録した試合が対象です（記録の「条件」で選べます）'; }
  items = items.filter(it => it.x.n).sort((a, b) => b.x.n - a.x.n);
  const sum = kind === 'flag' ? g.total?.n || 0 : items.reduce((a, it) => a + it.x.n, 0), top = items[0]?.x.n || 1;  // あれば：1試合に何個も付くので、全試合のうち何％か
  // 右の黄色の％の名前（一番上に同じ色で出す）
  const shareName = { lord: '出現率', foe: '割合', level: '割合', flag: '出現率', nboss: '割合' }[kind] || '使用率';
  // 行を押すと内訳が開く：夜渡り＝型ごとの出撃回数／夜の王＝深き・浅き×通常・常夜／敗北した敵＝負けた夜渡り・型
  const canOpen = ['char', 'mate', 'friend', 'event', 'flag', 'nboss', 'lord', 'foe', 'level', 'style'].includes(kind) && !(kind === 'foe' && foeAt === 'final'), openId = canOpen ? S.stats[K + 'RankOpen'] : null, open2 = S.stats[K + 'RankOpen2'];
  const styleName = k => STYLES.find(st => st.id === k)?.name || k;
  // 内訳の行の並び。list は [名前, 数, 薄くするか, アイコン]
  const subRows = (list, u) => list.map(([name, n, dim, icon]) => `<div class="rk-subrow ${dim ? 'dim' : ''}"><span>${icon || ''}${esc(name)}</span><b>${n}${u}</b></div>`).join('');
  const subOf = it => {
    if (kind === 'style') {
      const list = Object.entries(g.styleW || {}).filter(([k]) => styleGrp(k) === it.id).map(([k, x]) => ({ k, x: typeof x === 'number' ? { n: x, w: 0 } : x })).filter(o => o.x.n).sort((a, b) => b.x.n - a.x.n);
      return list.map(({ k, x }) => { const on = open2 === k;
        return `<button class="rk-subrow tap ${on ? 'open' : ''}" data-act="rankOpen2" data-v="${esc(k)}" aria-expanded="${on}"><span>${esc(it.id !== 'spell' && STYLES.find(st => st.id === k)?.short || styleName(k))}</span><b>${x.n}回<small>${x.w || x.n ? ` 勝率${pct(x.w / x.n)}` : ''}</small><span class="go" aria-hidden="true">${on ? '−' : '+'}</span></b></button>${on ? `<div class="rk-sub2">${styleDetail(k)}</div>` : ''}`; }).join('') || '<p class="hint">内訳はまだありません。</p>'; }
    if (kind === 'char') { const cs = (g.charStyle || {})[it.id] || {}, list = Object.entries(cs).map(([k, n]) => [styleName(k), n]).sort((a, b) => b[1] - a[1]);
      const rest = it.x.n - list.reduce((a, [, n]) => a + n, 0); if (rest > 0) list.push(['型なし（ビルドを選ばずに記録）', rest, true]);
      return subRows(list, '回'); }
    if (kind === 'lord') {
      // 相性の表と同じ集計（lordCharM）から、深き・浅きごとに数える。古い受け取り口では通常・常夜だけ
      const M = g.lordCharM, cnt = (s, dn) => Object.entries(M || {}).reduce((a, [k, x]) => { const [l, , m] = k.split('/'); return l === it.id + s && m === dn ? a + x.n : a; }, 0);
      const list = M ? [['深き夜・通常', cnt('', 'deep')], ['深き夜・常夜', cnt(':ever', 'deep'), false, true], ['浅き夜・通常', cnt('', 'normal')], ['浅き夜・常夜', cnt(':ever', 'normal'), false, true]]
        : [['通常', (g.lord[it.id] || {}).n || 0], ['常夜', (g.lord[it.id + ':ever'] || {}).n || 0, false, true]];
      return subRows(list.filter(x => x[1]).map(([name, n, dim, ever]) => [name, n, dim, ever ? ico('lord', it.id, true) : ico('lord', it.id)]), '回'); }
    if (kind === 'mate') { const ms = Object.entries((g.mateStyleW || {})[it.id] || {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => [MATE_STYLE[k]?.name || k, n]);
      return subRows([['勝利', it.x.w], ['敗北', it.x.n - it.x.w]].filter(x => x[1]), '回') + (it.x.n ? subRows([['勝率', pct(it.x.w / it.x.n)]], '') : '') + (ms.length ? `<div class="label">味方の型</div>${subRows(ms, '回')}` : ''); }
    if (kind === 'flag' && it.id === 'shift') { const sw = SHIFTS.filter(x => (g.shiftW || {})[x.id]?.n).map(x => [x.name, g.shiftW[x.id]]).sort((a, b) => b[1].n - a[1].n);
      const wl = subRows([['勝利', it.x.w], ['敗北', it.x.n - it.x.w]].filter(x => x[1]), '回') + (it.x.n ? subRows([['勝率', pct(it.x.w / it.x.n)]], '') : '');
      return wl + (sw.length ? `<div class="label">地変の種類</div>${subRows(sw.map(([name, x]) => [name, `${x.n}回<small> 勝率${pct(x.w / x.n)}</small>`]), '')}` : ''); }
    if (kind === 'friend') { const fc = Object.entries((g.friendChar || {})[it.id] || {}).filter(([id]) => CHAR[id]).sort((a, b) => b[1] - a[1]).map(([id, n]) => [CHAR[id].name, n, false, ico('char', id)]);
      return subRows([['勝利', it.x.w], ['敗北', it.x.n - it.x.w]].filter(x => x[1]), '回') + (it.x.n ? subRows([['勝率', pct(it.x.w / it.x.n)]], '') : '') + (fc.length ? `<div class="label">使った夜渡り</div>${subRows(fc, '回')}` : ''); }
    if (['level', 'event', 'flag', 'nboss'].includes(kind)) return subRows([['勝利', it.x.w], ['敗北', it.x.n - it.x.w]].filter(x => x[1]), '回') + (kind !== 'level' && it.x.n ? subRows([['勝率', pct(it.x.w / it.x.n)]], '') : '');
    // 敗北した敵：負けたときの夜渡りと型（型はビルドを選んで記録した試合だけ）
    // 1日目・2日目それぞれの内訳（12/1）。日ごとの数え方がまだない受け取り口のときは、2日分を合わせた内訳
    const byDay = g.foeCharD && (foeAt === 'd1' || foeAt === 'd2'), fc = (byDay ? g.foeCharD[foeAt] : g.foeChar || {})[it.id], fs = (byDay ? g.foeStyleD?.[foeAt] || {} : g.foeStyle || {})[it.id];
    if (!fc) return '<p class="hint">内訳は、スプレッドシート側の更新後に見られます。</p>';
    const chars = Object.entries(fc).filter(([id]) => CHAR[id]).sort((a, b) => b[1] - a[1]).map(([id, n]) => [CHAR[id].name, n, false, ico('char', id)]);
    const styles = Object.entries(fs || {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => [styleName(k), n]);
    const rest = it.x.n - styles.reduce((a, [, n]) => a + n, 0); if (rest > 0) styles.push(['型なし（ビルドを選ばずに記録）', rest, true]);
    return `<div class="rk-subhead">夜渡り</div>${subRows(chars, '敗')}<div class="rk-subhead">型</div>${subRows(styles, '敗')}`;
  };
  // 型の中身：メイン武器ごとの回数・勝率と、その型の公開ビルド（みんなに公開されたもの）
  const styleDetail = k => {
    const ws = Object.entries((g.styleWeaponW || {})[k] || {}).map(([w, x]) => [w, typeof x === 'number' ? { n: x, w: 0 } : x]).filter(([, x]) => x.n).sort((a, b) => b[1].n - a[1].n);
    const wRows = !g.styleWeaponW ? '<p class="hint">武器の内訳は、スプレッドシート側の更新後に見られます。</p>'
      : ws.length ? ws.map(([w, x]) => `<div class="rk-subrow"><span>${esc(w)}</span><b>${x.n}回<small> 勝率${pct(x.w / x.n)}</small></b></div>`).join('') : '';
    loadPublic();
    const pubs = (PUB.list || []).map((b, i) => ({ b, i, d: parsePublic(b.data) })).filter(o => o.d && o.d.style === k).slice(0, 5);
    const pRows = pubs.map(({ b, i }) => `<button class="rk-pub" data-act="pubPick" data-v="${i}">${CHAR[b.charId] ? ico('char', b.charId) : ''}<span>${esc(b.name || '')}</span><span class="go" aria-hidden="true">›</span></button>`).join('');
    return `${ws.length || !g.styleWeaponW ? `<div class="rk-subhead">メイン武器</div>${wRows}` : ''}<div class="rk-subhead">この型の公開ビルド</div>${pRows || `<p class="hint">${PUB.loading && !PUB.list ? '読み込んでいます…' : 'まだありません。'}</p>`}`;
  };
  const rows = items.map((it, i) => { const open = canOpen && openId === it.id;
    const inner = `<span class="rk-no">${i + 1}</span><span class="rk-name">${it.icon || ''}${esc(it.name)}</span>
      <span class="rk-num"><b>${it.x.n}</b>${unit}<small>${pct(it.x.n / sum)}</small>${canOpen ? `<span class="go" aria-hidden="true">${open ? '−' : '+'}</span>` : ''}</span><span class="rk-bar"><i style="width:${it.x.n / top * 100}%"></i></span>`;
    return canOpen ? `<button class="rk-row tap ${i < 3 ? 'top' : ''} ${open ? 'open' : ''}" data-act="rankOpen" data-v="${esc(it.id)}" aria-expanded="${open}">${inner}</button>${open ? `<div class="rk-sub">${subOf(it)}</div>` : ''}`
      : `<div class="rk-row ${i < 3 ? 'top' : ''}">${inner}</div>`; }).join('');
  return `<section class="card-sec rk-card">
    <div class="sec-head"><h2>ランキング</h2><div class="rk-tools"><span class="mx-sw">${[['deep', '深き'], ['normal', '浅き'], ['all', '両方']].map(([v, l]) => `<button data-act="rkMode" data-v="${v}" ${pressed(rkMode(K) === v)}>${l}</button>`).join('')}</span>
      ${(rd => `<span class="mx-dd ${rkMode(K) !== 'normal' ? '' : 'off'}"><button class="mini-select mx-dd-btn ${rd.length ? 'on' : ''}" data-act="rkDepOpen" aria-expanded="${!!S.rkDepOpen}" aria-label="深度で絞り込む（いくつでも選べます）" ${rkMode(K) !== 'normal' ? '' : 'disabled tabindex="-1" aria-hidden="true"'}>${depthLabel(rd)}</button>
        ${S.rkDepOpen ? `<div class="mx-dd-menu" role="group" aria-label="深度（いくつでも）">${[1, 2, 3, 4, 5].map(n => { const on = rd.includes(String(n)); return `<button class="mx-dd-item" data-act="rkDepth" data-v="${n}" ${pressed(on)}><span class="ck">${on ? '✓' : ''}</span>深度${n}</button>`; }).join('')}
        <button class="mx-dd-item clear" data-act="rkDepClear">全深度に戻す</button></div>` : ''}</span>`)(rkDepths(K))}</div></div>
    <div class="g-tabs" role="tablist">${kinds.map(([v, l]) => `<button role="tab" data-act="rankKind" data-v="${v}" aria-selected="${kind === v}">${l}</button>`).join('')}</div>
    ${kind === 'foe' ? (() => { const L = g.loss || {}, a = L.d1 || 0, b = L.d2 || 0, f = L.final || 0, s = a + b + f;
      return `<div class="rk-foe-at"><span class="mx-sw">${[['d1', '1日目'], ['d2', '2日目'], ['final', '最終戦']].map(([v, l]) => `<button data-act="rkFoeAt" data-v="${v}" ${pressed(foeAt === v)}>${l}</button>`).join('')}</span>
        ${s ? `<p class="hint">敗北 ${s}回のうち、1日目 <b>${a}回</b>（${pct(a / s)}）・2日目 <b>${b}回</b>（${pct(b / s)}）・最終戦 <b>${f}回</b>（${pct(f / s)}）</p>` : ''}</div>`; })() : ''}
    ${note ? `<p class="hint rk-note">${note}</p>` : ''}
    ${rows ? `<div class="rk-head"><span>${{ char: '押すと型ごとの出撃回数が見られます', lord: '押すと深き・浅き、通常・常夜の内訳が見られます', style: '押すと中の型、さらに押すと武器と公開ビルドが見られます', foe: foeAt === 'final' ? '' : '押すと負けた夜渡り・型が見られます', level: '押すと勝ち負けの数が見られます', mate: '押すと一緒に戦ったときの勝ち負けが見られます' }[kind] || ''}</span><small>${shareName}</small></div>` : ''}
    <div class="rk-list">${msg ? `<p class="hint">${msg}</p>` : rows || (kind === 'foe' && !g.lossBy ? '' : '<p class="hint">まだデータがありません。</p>')}</div>
  </section>`;
}
// ---------- 夜の王 分析（12/16 管理人：ランキングの下に新設）。夜の王を1体選び、知りたいこと（質問のボタン）を押すと、その答えだけ出す ----------
// 自分の統計（K='m'）は端末の記録から、みんなの統計（K='g'）は受け取り口で数えたもの。常夜は「両方・通常・常夜」で切り替え
const LA_Q = [['loss', 'どこで負ける？'], ['who', '誰で行く？'], ['deep', 'どこまで行ける？']];  // 「何で戦う？」は外した（型は「誰で行く？」の内訳で見られる。12/17 てち）
const LA_LS = [['d1', '1日目', '#f0b46a'], ['d2', '2日目', '#e3835e'], ['final', '最終戦', '#cf5a55']];
const LA_DK = [['normal', '浅き夜'], ['deep1', '深度1'], ['deep2', '深度2'], ['deep3', '深度3'], ['deep4', '深度4'], ['deep5', '深度5']];
const LA_PT = [['solo', 'ソロ'], ['duo', 'デュオ'], ['trio', 'トリオ']];
const LA_UNK = { id: 'unknown', name: 'ボス不明' };
const LA_SG = { melee: '近接', sorc: '魔術', inc: '祈祷', bow: '遠距離', hybrid: '複合', support: 'サポート' };  // 型の内訳の大きなまとまり  // 夜の王 分析の11個目：ボス不明だった試合（g.unk に別に数えてある。12/16）
// 夜の王 分析の、型ごとの武器種・狙い・系統（12/17）。自分＝myAgg の lordStyleX、みんな＝受け取り口の lordstyle を開いたときに読む（期間・人数の絞りも同じ）
const LS_NET = {};
function laStyleX(K, g, lid, cid, sameAs = id => id) {
  if (!WPN && !wpnLoading) { wpnLoading = true; import('../data/dex_weapons.js').then(m => { WPN = m.ROWS; render(); }, () => { wpnLoading = false; }); }
  const ks = ev => { const e = S.stats[K + 'LaEver']; return e === 'normal' ? [ev] : e === 'ever' ? [ev + ':ever'] : [ev, ev + ':ever']; };
  const merge = list => { const out = {}; list.forEach(by => Object.entries(by || {}).forEach(([sid0, x]) => { const sid = sameAs(sid0), o = out[sid] || (out[sid] = { wt: {}, tg: {}, sp: {} });
    ['wt', 'tg', 'sp'].forEach(f => Object.entries(x[f] || {}).forEach(([k, a]) => { const t = o[f][k] || (o[f][k] = [0, 0]); t[0] += a[0]; t[1] += a[1]; })); })); return out; };
  if (K !== 'g') return { data: merge(ks(lid).map(k => (g.lordStyleX || {})[`${k}/${cid}`])) };
  const r = gRange(), party = PARTY_IDS.includes(S.stats.gParty) ? S.stats.gParty : '', key = `${lid}/${cid}|${r.from}:${r.to}#${party}`, st = LS_NET[key] || (LS_NET[key] = { x: null, loading: false, failed: false, at: 0 });
  if (!st.loading && Date.now() - st.at > 10 * 60e3) { st.loading = true;
    net(`${ONLINE_URL}?type=lordstyle&lord=${encodeURIComponent(lid)}&char=${encodeURIComponent(cid)}${r.from || r.to ? `&from=${r.from}&to=${r.to}` : ''}${party ? `&party=${party}` : ''}`).then(res => res.json())
      .then(d => { if (!d.ok) throw new Error('bad'); st.x = d.x || {}; st.failed = false; st.at = Date.now(); }, () => { st.failed = true; st.at = Date.now() - 9 * 60e3; })
      .finally(() => { st.loading = false; if (S.tab === 'stats') render(); }); }
  return { data: st.x ? merge(ks(lid).map(k => st.x[k])) : null, loading: st.loading, failed: st.failed };
}
function lordCard(g0, K) {
  const st = k => S.stats[K + k], ev = ['normal', 'ever'].includes(st('LaEver')) ? st('LaEver') : 'all', q = LA_Q.some(([v]) => v === st('LaQ')) ? st('LaQ') : 'loss';
  const keys = id => ev === 'all' ? [id, id + ':ever'] : [ev === 'ever' ? id + ':ever' : id];
  const sumX = list => list.reduce((a, x) => ({ n: a.n + (x?.n || 0), w: a.w + (x?.w || 0) }), { n: 0, w: 0 });
  const srcOf = id => id === LA_UNK.id ? g0.unk || {} : g0;
  const xOf = id => sumX(keys(id).map(k => (srcOf(id).lord || {})[k]));
  const plays = [...LORDS, LA_UNK].map(l => ({ l, x: xOf(l.id) }));
  const lid = LORD[st('LaLord')] || st('LaLord') === LA_UNK.id ? st('LaLord') : [...plays].sort((a, b) => b.x.n - a.x.n)[0]?.l.id || LORDS[0].id;
  const g = srcOf(lid), unk = lid === LA_UNK.id, lname = unk ? LA_UNK.name : LORD[lid].name;
  const X = xOf(lid), min = K === 'g' ? 10 : 3, everIco = ev === 'ever';
  // 棒の色は「この夜の王の平均より上か下か」。点線も平均の位置に（みんなの勝率は8割を超えるので、50%で分けると全部が勝ち色になる。12/17 てち）
  const avg = X.n ? X.w / X.n : .5;
  // 夜の王ごとの「名前 → {n,w}」を、通常・常夜をまとめて足す
  const merge = obj => { const out = {}; keys(lid).forEach(k => Object.entries((obj || {})[k] || {}).forEach(([n, x]) => { const o = out[n] || (out[n] = { n: 0, w: 0 }); o.n += typeof x === 'number' ? x : Array.isArray(x) ? x[0] : x.n; o.w += typeof x === 'number' ? 0 : Array.isArray(x) ? x[1] : x.w; })); return out; };  // みんなの統計の型・武器は [回数, 勝ち]
  const row = (icon, name, x, dim) => `<div class="bar-row ${dim ? 'dim' : ''}"><span class="name">${icon}${esc(name)}</span><span class="num"><i>勝率</i><b>${x.n ? pct(x.w / x.n) : '—'}</b><span class="la-n">${x.n}戦</span></span>
    <span class="bar-track" style="--avg:${(avg * 100).toFixed(1)}%"><span class="bar-fill" style="width:${x.n ? x.w / x.n * 100 : 0}%;background:${x.n && x.w / x.n >= avg ? 'var(--grad-win)' : 'var(--grad-loss)'}"></span></span></div>`;
  // 使われた数の多い順（試合が少ないものは薄く。12/17 てち：夜渡りは勝率ではなく使用数の順）
  const countList = (items, rowFn) => `<div class="la-sub">${items.length ? [...items].sort((a, b) => b.x.n - a.x.n).map(it => rowFn(it, it.x.n < min)).join('') : '<p class="hint">まだデータがありません。</p>'}</div>`;
  const need = key => K === 'g' && !g[key] ? '<p class="hint">この項目は、受け取り口の更新後に見られます。</p>' : '';
  let body = '';
  if (!X.n) body = `<p class="hint">${unk ? K === 'g' ? 'ボス不明の試合はまだ集まっていません（「あれば」のボス不明を送るのは Ver.1.11.0 から）。' : '「あれば」でボス不明を選んで記録した試合はまだありません。' : 'この夜の王の戦績はまだありません。'}</p>`;
  else if (q === 'loss') {
    const lo = {}; keys(lid).forEach(k => Object.entries((g.lordLoss || {})[k] || {}).forEach(([a, n]) => { lo[a] = (lo[a] || 0) + n; }));
    // 敗北の数は上の「○敗」とそろえる。どこで負けたか・相手を入れていない敗北は「記録なし」として数える（12/17 てち）
    const lost = X.n - X.w, sum = LA_LS.reduce((a, [k]) => a + (lo[k] || 0), 0), none = Math.max(0, lost - sum), foes = {};
    const LSX = [...LA_LS, ['none', '記録なし', 'var(--line-strong)']], cnt = k => k === 'none' ? none : lo[k] || 0;
    keys(lid).forEach(k => ['d1', 'd2'].forEach(d => Object.entries(((g.lordFoe || {})[k] || {})[d] || {}).forEach(([n, c]) => { (foes[d] ||= {})[n] = (foes[d][n] || 0) + c; })));
    const foeList = d => { const all = Object.entries(foes[d] || {}).sort((a, b) => b[1] - a[1]), L = all.slice(0, 5), tot = all.reduce((a, [, c]) => a + c, 0);
      const more = tot - L.reduce((a, [, c]) => a + c, 0), miss = Math.max(0, (lo[d] || 0) - tot), sub = (n, c) => `<div class="rk-subrow dim"><span>${n}</span><b>${c}回</b></div>`;
      return L.length || miss ? L.map(([n, c]) => `<div class="rk-subrow"><span>${esc(n)}</span><b>${c}回</b></div>`).join('') + (more ? sub(`ほか（${all.length - L.length}体）`, more) : '') + (miss ? sub('記録なし（相手を入れていない）', miss) : '') : '<p class="hint">まだ記録がありません。</p>'; };
    body = lost ? `<p class="la-lead">敗北 ${lost}回${sum ? `のうち、いちばん多いのは<b>${LA_LS.reduce((a, b) => (lo[b[0]] || 0) > (lo[a[0]] || 0) ? b : a)[1]}</b>` : '（どこで負けたかの記録はまだありません）'}</p>
      <div class="stack">${LSX.filter(([k]) => cnt(k)).map(([k, , c]) => `<div style="flex:${cnt(k)};background:${c}">${cnt(k) / lost >= .14 ? pct(cnt(k) / lost) : ''}</div>`).join('')}</div>
      <div class="legend">${LSX.filter(([k]) => k !== 'none' || none).map(([k, l, c]) => `<span><i style="background:${c}"></i>${l} ${cnt(k)}</span>`).join('')}</div>
      ${need('lordFoe') || `<div class="la-sub"><div class="la-h">1日目に倒された相手</div>${foeList('d1')}</div><div class="la-sub"><div class="la-h">2日目に倒された相手</div>${foeList('d2')}</div>`}`
      : '<p class="hint">この夜の王での敗北はまだありません。</p>';
  } else if (q === 'who') {
    const lc = {}; keys(lid).forEach(k => CHARS.forEach(c => { const x = (g.lordChar || {})[k + '/' + c.id]; if (x) { const o = lc[c.id] || (lc[c.id] = { n: 0, w: 0 }); o.n += x.n; o.w += x.w; } }));
    // 夜渡りを押すと、その夜の王でのその夜渡りの型ごとの勝率（12/16 てち：ハルハル・特化・ナメレスなど）
    const op = st('LaOpen'), sName = id => STYLES.find(x => x.id === id)?.name || id;
    const styleSub = cid => { if (K === 'g' && !g.lordCharStyleW) return '<div class="la-open"><p class="hint">型の内訳は、受け取り口の更新後に見られます。</p></div>';
      // 前の型「スペル特化」（caster）は、復讐者なら祈祷・特化、隠者なら魔術・特化と同じ1行に数える（12/17 てち：過去の集計で分かれて見えるため）
      const sameAs = id => id === 'caster' ? { revenant: 'i_spec', recluse: 's_spec' }[cid] || id : id;
      const m = {}; keys(lid).forEach(k => Object.entries((g.lordCharStyleW || {})[k + '/' + cid] || {}).forEach(([id0, x]) => { const id = sameAs(id0), o = m[id] || (m[id] = { n: 0, w: 0 }); o.n += Array.isArray(x) ? x[0] : x.n; o.w += Array.isArray(x) ? x[1] : x.w; }));
      const L = Object.entries(m), rest = lc[cid].n - L.reduce((a, [, x]) => a + x.n, 0);
      // 大きな型（近接・魔術・祈祷・遠距離…）でまとめ、その下に細かい型（ハルハル・片ハル…）を並べる。大きな型は押すと開閉（12/17 てち）
      // 前の型：近接 →近接の「細かい型なし」、戦技 →近接、スペル特化 →復讐者は祈祷・隠者は魔術（ほかの夜渡りはそれだけの1行）
      const oldGrp = id => id === 'melee' || id === 'arts' ? 'melee' : id === 'caster' ? { revenant: 'inc', recluse: 'sorc' }[cid] || id : id;
      const grp = {}; L.forEach(([id, x]) => { const st = STYLES.find(y => y.id === id), gid = st?.old ? oldGrp(id) : st?.group || id;
        const G = grp[gid] || (grp[gid] = { id: gid, name: LA_SG[gid] || (st ? st.name : id), n: 0, w: 0, kids: [] }); G.n += x.n; G.w += x.w; G.kids.push({ id, name: st?.old ? (id === 'melee' ? '細かい型なし' : st.name) : st?.short || sName(id), x }); });
      const nums = x => `<b><i>勝率</i>${pct(x.w / x.n)}<small> ${x.n}戦</small></b>`, openSg = S.stats[K + 'LaSg'] || [];
      // 細かい型を押すと武器種（特化の型は系統）、武器種を押すと狙いの武器（12/17 てち）。自分の統計は手元から、みんなの統計は開いたときに受け取り口から
      const X = laStyleX(K, g, lid, cid, sameAs), wpnType = name => (WPN || []).find(r => r[0] === name)?.[1] || '';
      const pair = a => ({ n: a[0], w: a[1] }), sorted = m => Object.entries(m || {}).map(([k, a]) => [k, pair(a)]).sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || b[1].n - a[1].n);
      const useSp = id => !!STYLES.find(y => y.id === id)?.needSpec || id === 'caster';
      const deep = sid => { const x = X.data?.[sid]; if (!x) return null; const L3 = sorted(useSp(sid) ? x.sp : x.wt); return L3.some(([k]) => k) ? L3 : null; };
      const tap = (cls, key, on, name, x) => `<button class="rk-subrow ${cls} tap ${x.n < min ? 'dim' : ''}" data-act="laSg" data-v="${key}" aria-expanded="${on}"><span>${esc(name)}<em class="la-sgn" aria-hidden="true">${on ? '−' : '+'}</em></span>${nums(x)}</button>`;
      const flat = (cls, name, x) => `<div class="rk-subrow ${cls} ${x.n < min ? 'dim' : ''}"><span>${esc(name)}</span>${nums(x)}</div>`;
      const level3 = (sid, cls3, cls4) => { const L3 = deep(sid);
        if (!L3) return X.loading ? `<p class="hint ${cls3}">読み込み中…</p>` : X.failed ? `<p class="hint ${cls3}">読み込めませんでした</p>` : '';
        const sp = useSp(sid), tg = sorted(X.data[sid].tg).filter(([k]) => k);
        return L3.map(([t, x]) => { const name = t || (sp ? '系統なし' : '武器種なし'), mine = !sp && t ? tg.filter(([n]) => wpnType(n) === t) : [], key = `${cid}:w:${sid}:${t}`, on = openSg.includes(key);
          return mine.length ? tap(cls3, key, on, name, x) + (on ? mine.map(([n, y]) => flat(cls4, n, y)).join('') : '') : flat(cls3, name, x); }).join(''); };
      const kidRow = (k, cls, cls3, cls4) => { const key = `${cid}:s:${k.id}`, on = openSg.includes(key), more = deep(k.id) || (X.loading && !X.data);
        return more ? tap(cls, key, on, k.name, k.x) + (on ? level3(k.id, cls3, cls4) : '') : flat(cls, k.name, k.x); };
      const G = Object.values(grp).sort((a, b) => b.n - a.n);
      return `<div class="la-open">${G.map(g1 => { const kids = g1.kids.length > 1 || (g1.kids[0] && g1.kids[0].name !== g1.name), key = cid + ':' + g1.id, on = kids && openSg.includes(key);
        return kids ? tap('la-sg', key, on, g1.name, g1) + (on ? g1.kids.sort((a, b) => b.x.n - a.x.n).map(k => kidRow(k, 'la-sk', 'la-s3', 'la-s4')).join('') : '')
          : kidRow({ ...g1.kids[0], name: g1.name, x: g1 }, 'la-sg', 'la-sk', 'la-s3'); }).join('')}${rest > 0 ? `<div class="rk-subrow la-sg dim"><span>型を選ばずに記録</span><b>${rest}戦</b></div>` : ''}${L.length || rest > 0 ? '' : '<p class="hint">まだデータがありません。</p>'}</div>`; };
    body = countList(CHARS.filter(c => lc[c.id]).map(c => ({ id: c.id, icon: ico('char', c.id), name: c.name, x: lc[c.id] })), (it, dim) => { const on = op === it.id;
      return `<button class="la-tap ${on ? 'open' : ''}" data-act="laOpen" data-v="${it.id}" aria-expanded="${on}">${row(it.icon, it.name, it.x, dim)}<span class="go" aria-hidden="true">${on ? '−' : '+'}</span></button>${on ? styleSub(it.id) : ''}`; });
  } else {
    const dp = merge(g.lordDepth), pt = merge(g.lordParty);
    const fixed = (list, obj) => `${list.filter(([k]) => obj[k]?.n).map(([k, l]) => row('', l, obj[k], obj[k].n < min)).join('') || '<p class="hint">まだデータがありません。</p>'}`;
    body = `<div class="la-sub"><div class="la-h">深度ごと</div>${fixed(LA_DK, dp)}</div><div class="la-sub"><div class="la-h">人数ごと</div>${fixed(LA_PT, pt)}</div>`;
  }
  const sw = (act, cur, opts) => `<span class="mx-sw">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" ${pressed(cur === v)}>${l}</button>`).join('')}</span>`;
  return `<section class="card-sec la-card">
    <div class="sec-head"><h2>夜の王 分析<button class="info-btn" data-act="laInfo" aria-label="夜の王 分析の説明" aria-expanded="${!!S.laInfo}">!</button></h2>${sw('laEver', ev, [['all', '両方'], ['normal', '通常'], ['ever', '常夜']])}</div>
    ${S.laInfo ? `<p class="hint info-text">夜の王を1体選んで、知りたいことのボタンを押すと答えが出ます。夜渡りや正体だった夜の王は、使われた数の多い順に並べ、${min}戦未満のものは薄く出します。棒の点線はその夜の王の平均の勝率で、平均以上は緑、平均より下は赤です。${K === 'g' ? 'みんなの統計は、上の期間で絞った戦績から数えています。' : '上の期間・人数で絞った戦績から数えています。'}</p>` : ''}
    <div class="la-lords" role="group" aria-label="夜の王を選ぶ">${plays.map(({ l, x }) => `<button class="la-lord ${x.n ? '' : 'none'} ${l.id === LA_UNK.id ? 'unk' : ''}" data-act="laLord" data-v="${l.id}" ${pressed(lid === l.id)} aria-label="${esc(l.name)}">${l.id === LA_UNK.id ? '<span class="la-unk" aria-hidden="true"></span>ボス不明' : ico('lord', l.id, everIco)}</button>`).join('')}</div>
    <p class="la-sum"><b>${esc(lname)}</b>${X.n ? `　${X.n}戦・勝率 <b>${pct(X.w / X.n)}</b>（${X.w}勝 ${X.n - X.w}敗）` : '　まだなし'}</p>
    ${X.n && (unk || q !== 'loss') ? `<div class="la-legend" aria-label="棒の見方"><span><i class="w"></i>勝率が平均（${pct(avg)}）以上</span><span><i class="l"></i>平均より下</span><span><i class="a"></i>平均</span></div>` : ''}
    ${unk && X.n ? (L => `<div class="la-sub"><div class="la-h">正体だった夜の王（多い順）</div>${L.length ? L.map(([id, x]) => row(ico('lord', id, everIco), LORD[id].name, x, x.n < min)).join('') : '<p class="hint">まだデータがありません。</p>'}</div>`)(Object.entries(merge(g.real)).filter(([id, x]) => LORD[id] && x.n).sort((a, b) => b[1].n - a[1].n)) : ''}
    <div class="la-qs">${LA_Q.map(([v, l]) => `<button class="chip small" data-act="laQ" data-v="${v}" ${pressed(q === v)}>${l}</button>`).join('')}</div>
    <div class="la-body">${body}</div>
  </section>`;
}
function analysisCard(g, K, range) {
  // ---------- ここから下：分析（タブで切り替え） ----------
  const zero = { n: 0, w: 0 };
  const st = key => S.stats[K + key];  // 状態はみんな（g〜）と自分（m〜）で別々に覚える
  // 相性はタブから外し、まとめの下の表にした（前に相性を選んでいた人は夜渡りのタブに）
  const T = st('Tab') && st('Tab') !== 'match' ? st('Tab') : 'char', sortBy = st('Sort') || 'lb', minN = +(st('Min') || 0), ever = !!st('Ever'), total = g.total.n;
  const fresh = !!g.weaponW;  // 分析用の集計がある新しい受け取り口か
  const wait = '<p class="hint">この分析は、スプレッドシート側の更新後に表示されます。</p>';
  const lordKey = id => id + (ever ? ':ever' : '');
  const lordList = lordsFor(ever ? true : false);
  const DK = [['normal', '通常'], ['deep1', '深度1'], ['deep2', '深度2'], ['deep3', '深度3'], ['deep4', '深度4'], ['deep5', '深度5']];
  const PT = [['solo', 'ソロ'], ['duo', 'デュオ'], ['trio', 'トリオ']];
  const LS = [['d1', '1日目', '#f0b46a'], ['d2', '2日目', '#e3835e'], ['final', '最終戦', '#cf5a55']];
  // 1行：名前と数字、その下に勝率の棒（濃い部分＝ありそうな範囲、丸＝勝率、真ん中の線＝50%）
  const rateLine = (icon, name, x, extra = '', act = '', open = false) => {
    const p = x.n ? x.w / x.n : 0, [lo, hi] = wilson(x.w, x.n), few = x.n < STATS_MIN_RUNS;
    const inner = `<span class="name">${icon}${esc(name)}</span><span class="num">${x.n ? `<b><i>勝率</i>${pct(p)}</b><small>${x.w}勝/${x.n}戦</small>` : '<span class="none">まだなし</span>'}${extra}</span>
      <span class="ci-track">${x.n ? `<span class="ci-band ${p >= .5 ? 'win' : 'loss'}" style="left:${lo * 100}%;width:${Math.max(1, (hi - lo) * 100)}%"></span><span class="ci-dot" style="left:${p * 100}%"></span>` : ''}</span>`;
    return act ? `<button class="bar-row ci-row tap ${few ? 'dim' : ''} ${open ? 'open' : ''}" data-act="gOpen" data-v="${act}" aria-expanded="${open}">${inner}<span class="go" aria-hidden="true">${open ? '−' : '+'}</span></button>`
      : `<div class="bar-row ci-row ${few ? 'dim' : ''}">${inner}</div>`;
  };
  // 並べ替え：信頼度（ありそうな範囲の下の端）・勝率・試合数
  const sorter = (a, b) => sortBy === 'n' ? b.x.n - a.x.n : sortBy === 'rate' ? (b.x.n ? b.x.w / b.x.n : -1) - (a.x.n ? a.x.w / a.x.n : -1) || b.x.n - a.x.n
    : wilson(b.x.w, b.x.n)[0] - wilson(a.x.w, a.x.n)[0] || b.x.n - a.x.n;
  // 黄色の％：全体のうち、その行が占める割合（夜渡り＝使用率、夜の王＝出現率）。白の％は勝率
  const share = (n, sum, label = '割合') => sum ? `<em><i>${label}</i>${pct(n / sum)}</em>` : '';
  const listOf = (items, sum, drillKey, shareLabel) => { const shown = items.filter(it => it.x.n >= minN).sort(sorter);
    return shown.length ? shown.map(it => { const key = drillKey ? `${drillKey}:${it.id}` : '', open = !!key && st('Open') === key;
      return rateLine(it.icon || '', it.name, it.x, share(it.x.n, sum, shareLabel), key, open) + (open ? `<div class="g-drill">${it.drill()}</div>` : ''); }).join('')
      : `<p class="hint">${minN ? `${minN}戦以上のものはありません。` : 'まだデータがありません。'}</p>`; };
  const mini = (title, items, sum) => { const rows = items.filter(it => it.x.n).sort((a, b) => b.x.n - a.x.n);
    return `<div class="g-mini"><div class="g-mini-h">${title}</div>${rows.length ? rows.map(it => rateLine(it.icon || '', it.name, it.x, share(it.x.n, sum))).join('') : '<p class="hint">まだデータがありません。</p>'}</div>`; };
  const lossBar = obj => { obj = obj || {}; const sum = LS.reduce((a, [k]) => a + (obj[k] || 0), 0);
    return sum ? `<div class="stack">${LS.filter(([k]) => obj[k]).map(([k, , c]) => `<div style="flex:${obj[k]};background:${c}">${obj[k] / sum >= .14 ? pct(obj[k] / sum) : ''}</div>`).join('')}</div>
      <div class="legend">${LS.map(([k, l, c]) => `<span><i style="background:${c}"></i>${l} ${obj[k] || 0}</span>`).join('')}</div>` : '<p class="hint">敗北の記録はまだありません。</p>'; };
  const lc = g.lordChar || {};
  // 夜渡りを開いたとき：夜の王別・深度別・人数別・武器別
  const charDrill = id => () => {
    const vsLord = LORDS.flatMap(l => [['', ''], [':ever', '（常夜）']].map(([s, lab]) => ({ icon: ico('lord', l.id, s === ':ever'), name: LORD[l.id].name + lab, x: lc[`${l.id}${s}/${id}`] || zero })));
    const cx = (g.char || {})[id] || zero;
    return mini('夜の王別', vsLord, cx.n) + (fresh ? mini('深度別', DK.map(([k, l]) => ({ name: l, x: ((g.charDepthW || {})[id] || {})[k] || zero })), cx.n)
      + mini('人数別', PT.map(([k, l]) => ({ name: l, x: ((g.charParty || {})[id] || {})[k] || zero })), cx.n)
      + mini('メイン武器別', Object.entries((g.charWeaponW || {})[id] || {}).map(([k, x]) => ({ name: k, x })), cx.n) : wait);
  };
  // 夜の王を開いたとき：夜渡り別・深度別・人数別・どこで倒れたか
  const lordDrill = id => () => { const k = lordKey(id), lx = (g.lord || {})[k] || zero;
    return mini('夜渡り別', CHARS.map(c => ({ icon: ico('char', c.id), name: c.name, x: lc[`${k}/${c.id}`] || zero })), lx.n)
      + (fresh ? mini('深度別', DK.map(([d, l]) => ({ name: l, x: ((g.lordDepth || {})[k] || {})[d] || zero })), lx.n)
      + mini('人数別', PT.map(([p, l]) => ({ name: l, x: ((g.lordParty || {})[k] || {})[p] || zero })), lx.n)
      + `<div class="g-mini"><div class="g-mini-h">どこで倒れたか</div>${lossBar((g.lordLoss || {})[k])}</div>` : wait); };
  // 1日目・2日目に倒された相手（夜の強敵）を、多い順に。相手を選ぶようになる前の敗北は「記録なし」
  const foeLines = by => [['d1', '1日目'], ['d2', '2日目']].map(([d, l]) => { const rows = Object.entries(by[d] || {}).sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || b[1] - a[1]), sum = rows.reduce((a, [, n]) => a + n, 0);
    return sum ? `<div class="g-mini"><div class="g-mini-h">${l}に倒された相手<small>${sum}敗</small></div>${rows.map(([name, n]) => `<div class="foe-row ${name ? '' : 'dim'}"><span>${name ? esc(name) : '記録なし（相手を選ぶ前の記録）'}</span><b>${n}回</b><span class="foe-bar"><i style="width:${n / rows.reduce((a, [, x]) => Math.max(a, x), 0) * 100}%"></i></span></div>`).join('')}</div>` : ''; }).join('');
  let body = '', tools = '';
  const sortTools = `<div class="g-tools"><span class="grp"><span class="k">並び</span>${[['lb', '信頼度'], ['rate', '勝率'], ['n', '試合数']].map(([v, l]) => `<button class="chip mini" data-act="gSort" data-v="${v}" ${pressed(sortBy === v)}>${l}</button>`).join('')}</span>
    <span class="grp"><span class="k">対象</span>${[['0', 'すべて'], ['5', '5戦〜'], ['20', '20戦〜']].map(([v, l]) => `<button class="chip mini" data-act="gMin" data-v="${v}" ${pressed(String(minN) === v)}>${l}</button>`).join('')}</span></div>`;
  const everTool = `<button class="ever-switch ${ever ? 'on' : ''}" data-act="gEver" aria-pressed="${ever}">常夜</button>`;
  if (T === 'char') { tools = sortTools;
    body = `<p class="hint">行をタップすると、夜の王別・深度別・人数別・武器別の勝率が見られます。</p>`
      + listOf(CHARS.map(c => ({ id: c.id, icon: ico('char', c.id), name: c.name, x: (g.char || {})[c.id] || zero, drill: charDrill(c.id) })), total, 'c', '使用率'); }
  if (T === 'lord') { tools = sortTools + `<div class="g-tools">${everTool}<span class="hint">勝率＝討伐率</span></div>`;
    const sum = lordList.reduce((a, l) => a + (((g.lord || {})[lordKey(l.id)] || zero).n), 0);
    body = listOf(lordList.map(l => ({ id: l.id, icon: ico('lord', l.id, ever), name: LORD[l.id].name, x: (g.lord || {})[lordKey(l.id)] || zero, drill: lordDrill(l.id) })), sum, 'l', '出現率'); }
  if (T === 'gear') { tools = sortTools;
    const ws = Object.entries(g.weaponW || {}).filter(([k]) => WEAPON_TYPES.includes(k)), wsum = ws.reduce((a, [, x]) => a + x.n, 0);
    const ss = Object.entries(g.styleW || {}), ssum = ss.reduce((a, [, x]) => a + x.n, 0);
    body = !fresh ? wait : `<div class="g-mini-h">メイン武器</div><p class="hint">ビルドを登録して記録された戦績が対象</p>${listOf(ws.map(([k, x]) => ({ id: k, name: k, x })), wsum, '', '使用率')}
      <div class="g-mini-h">型</div>${listOf(ss.map(([k, x]) => ({ id: k, name: STYLES.find(st => st.id === k)?.name || k, x })), ssum, '', '使用率')}`; }
  if (T === 'mode') body = !fresh ? wait : mini('深度別', DK.map(([k, l]) => ({ name: l, x: (g.depthW || {})[k] || zero })), total) + mini('人数別', PT.map(([k, l]) => ({ name: l, x: (g.partyW || {})[k] || zero })), total)
    + (g.matchW ? mini('組み方別（デュオ・トリオ）', MATCH.map(m => ({ name: m.name, x: g.matchW[m.id] || zero })), total) : '');
  if (T === 'trend') body = !fresh ? wait : trendChart(g.trend || {}, range);
  if (T === 'loss') { tools = `<div class="g-tools">${everTool}<span class="hint">負けた試合が、どこで倒れたか</span></div>`;
    body = !fresh ? wait : `<div class="g-mini"><div class="g-mini-h">全体</div>${lossBar(g.loss)}</div>
      ${g.lossBy ? foeLines(g.lossBy) : ''}
      ${lordList.map(l => { const o = (g.lordLoss || {})[lordKey(l.id)] || {}, n = LS.reduce((a, [k]) => a + (o[k] || 0), 0);
        return n ? `<div class="g-mini"><div class="g-mini-h">${ico('lord', l.id, ever)}${LORD[l.id].name}<small>${n}敗</small></div>${lossBar(o)}</div>` : ''; }).join('')}`; }
  const TABS_G = [['char', '夜渡り'], ['lord', '夜の王'], ['gear', '武器・型'], ['mode', '深度・人数'], ['trend', '推移'], ['loss', '敗北']];
  return `<section class="card-sec g-ana">
      <div class="g-tabs" role="tablist">${TABS_G.map(([v, l]) => `<button role="tab" data-act="gTab" data-v="${v}" aria-selected="${T === v}">${l}</button>`).join('')}</div>
      ${tools}
      <div class="bars g-body">${body}</div>
      ${['char', 'lord', 'gear'].includes(T) ? '<p class="hint g-legend">棒の濃い部分は「本当の勝率はたぶんこの範囲」（95%）。試合が少ないほど広くなります。「信頼度」順は、この範囲の下の端で並べるので、試合が少ないのにたまたま勝率が高いものは上に来ません。</p>' : ''}
    </section>`;
}
// 勝率の「ありそうな範囲」（ウィルソンの95%信頼区間）。試合が少ないほど広い
function wilson(w, n) {
  if (!n) return [0, 0];
  const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
// 推移：日ごとの出撃数（棒）と勝率（線・その日までの7日間の平均）
function trendChart(tr, r) {
  const end = r.to || today(), start = r.from || daysAgo(59);
  const days = []; for (let d = new Date(start + 'T00:00:00'); ymd(d) <= end && days.length < 400; d.setDate(d.getDate() + 1)) days.push(ymd(d));
  if (!days.length || !days.some(d => tr[d])) return '<p class="hint">この期間の戦績はまだありません。</p>';
  const W = 320, H = 150, pl = 26, pr = 30, pt = 10, pb = 22, iw = W - pl - pr, ih = H - pt - pb;
  const maxN = Math.max(1, ...days.map(d => (tr[d] || {}).n || 0)), bw = iw / days.length;
  const roll = days.map((d, i) => { const win7 = days.slice(Math.max(0, i - 6), i + 1).map(x => tr[x] || { n: 0, w: 0 }); const n = win7.reduce((a, x) => a + x.n, 0); return n >= 5 ? win7.reduce((a, x) => a + x.w, 0) / n : null; });  // 7日間で5戦未満のところは線を引かない（ぶれが大きいため）
  const x = i => pl + i * bw + bw / 2, y = p => pt + (1 - p) * ih;
  const pts = roll.map((p, i) => p == null ? null : `${x(i).toFixed(1)},${y(p).toFixed(1)}`).filter(Boolean).join(' ');
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const tot = days.reduce((a, d) => a + ((tr[d] || {}).n || 0), 0), wins = days.reduce((a, d) => a + ((tr[d] || {}).w || 0), 0);
  const best = days.reduce((b, d) => ((tr[d] || {}).n || 0) > ((tr[b] || {}).n || 0) ? d : b, days[0]);
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="日ごとの出撃数と勝率の推移">
    <line x1="${pl}" x2="${W - pr}" y1="${y(.5)}" y2="${y(.5)}" stroke="#4a5080" stroke-dasharray="3 3"/>
    ${days.map((d, i) => { const n = (tr[d] || {}).n || 0; return n ? `<rect x="${(pl + i * bw + bw * .15).toFixed(1)}" y="${(pt + ih - n / maxN * ih).toFixed(1)}" width="${Math.max(1, bw * .7).toFixed(1)}" height="${(n / maxN * ih).toFixed(1)}" fill="var(--accent)" opacity=".35"/>` : ''; }).join('')}
    ${pts ? `<polyline points="${pts}" fill="none" stroke="var(--win)" stroke-width="2" stroke-linejoin="round"/>` : ''}
    <text x="${pl - 4}" y="${pt + 8}" fill="var(--dim)" font-size="9" text-anchor="end">${maxN}</text><text x="${pl - 4}" y="${pt + ih}" fill="var(--dim)" font-size="9" text-anchor="end">0</text>
    <text x="${W - pr + 4}" y="${y(1) + 8}" fill="var(--win)" font-size="9">100%</text><text x="${W - pr + 4}" y="${y(.5) + 3}" fill="var(--dim)" font-size="9">50%</text>
    <text x="${pl}" y="${H - 6}" fill="var(--dim)" font-size="9">${md(days[0])}</text><text x="${W - pr}" y="${H - 6}" fill="var(--dim)" font-size="9" text-anchor="end">${md(days[days.length - 1])}</text>
  </svg>
  <div class="legend"><span><i style="background:var(--accent);opacity:.5"></i>出撃数（左の目盛り）</span><span><i style="background:var(--win)"></i>勝率（7日間の平均・右。5戦未満の所は線なし）</span></div>
  <p class="hint">${days.length}日間で${tot}戦・勝率 ${tot ? pct(wins / tot) : '–'}。いちばん多かった日：${md(best)}（${(tr[best] || {}).n || 0}戦）</p>`;
}
// アップデート情報：新しい版がまだ見ていないものなら「NEW」（はじめて使う人には出さない）
const newsUnseen = () => !!CHANGELOG[0] && (prefs().onboarded || liveRuns().length > 0) && prefs().seenNews !== CHANGELOG[0].v;  // 案内を閉じた人か、戦績がある人
// 版の見せ方：changelog の ver（例：1.2.0）を「Ver.1.2.0」と出す。ver がない一般公開前の版（v55 まで）は「Ver.0.55」
const verLabel = c => esc(c.ver ? 'Ver.' + c.ver : String(c.v).replace(/^v/, 'Ver.0.'));
// 最新の版はいつも開いたまま。それより前の版は、見出しを押して開く
function newsSheet() {
  // 公開した日時（例：11/24 0:17）。時刻がないものは日付だけ
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}${d.length > 10 ? ` ${+d.slice(11, 13)}:${d.slice(14, 16)}` : ''}`;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet help" role="dialog" aria-label="アップデート情報">
    <div class="sheet-head"><h2>アップデート情報</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list help-list news">${CHANGELOG.map((c, i) => { const head = `<h3>${verLabel(c)}<small>${md(c.date)}</small>${i === 0 ? '<span class="badge new">最新</span>' : ''}</h3>`, list = c.items.some(Array.isArray)  // [見出し, [行…]] の形なら、タブごとの見出しを付けて分ける
      ? c.items.map(t => Array.isArray(t) ? `${t[0] ? `<h4 class="news-tab">${esc(t[0])}</h4>` : ''}<ul class="help-points">${t[1].map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<ul class="help-points"><li>${esc(t)}</li></ul>`).join('')
      : `<ul class="help-points">${c.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
      return i === 0 ? `<section class="news-ver latest">${head}${list}</section>` : `<details class="news-ver"><summary>${head}</summary>${list}</details>`; }).join('')}</div></div>`;
}
// ビルドガチャ：次の試合で使うビルドを、今の一覧（夜渡りで絞り込んでいればその中）からランダムに1つ選ぶ
function gachaSheet() {
  const p = presetById(S.sheet.id); if (!p) return '';
  const n = shownPresets().length;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="ビルドガチャ">
    <div class="sheet-head"><h2>🎲 ビルドガチャ</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list import-list">
      <div class="gacha-result" style="animation-delay:0s" data-spin="${S.sheet.spin}">
        <div class="gacha-char">${p.charId ? ico('char', p.charId) : ''}<span>${p.charId ? CHAR[p.charId].name : '夜渡り未設定'}</span></div>
        <div class="gacha-name">${esc(presetName(p))}${p.imported ? '<span class="badge">取り込んだビルド</span>' : ''}</div>
        ${styleText(p) ? `<div class="hint">${esc(styleText(p))}</div>` : ''}
      </div>
      <p class="hint">${n}個のビルドから選びました。</p>
      <div class="form-actions"><button class="ghost" data-act="gacha">もう一回</button><button class="primary" data-act="gachaUse" ${p.charId ? '' : 'disabled'}>これで記録する</button></div>
    </div></div>`;
}
function privacySheet() {
  return `<div class="scrim" data-act="sClose"></div><div class="sheet help" role="dialog" aria-label="プライバシーについて">
    <div class="sheet-head"><h2>プライバシーについて</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list help-list privacy">
      ${PRIVACY.map(sec => `<section><h3>${esc(sec.title)}</h3>${sec.body.map(t => `<p>${esc(t)}</p>`).join('')}</section>`).join('')}
      <p class="hint">最終更新：${PRIVACY_UPDATED}</p>
    </div></div>`;
}
function requestSheet() {
  const sh = S.sheet;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="機能の実装リクエスト">
    <div class="sheet-head"><h2>機能の実装リクエスト</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list import-list">
      <label class="label" for="request-text">ほしい機能・直してほしいところ</label>
      <textarea id="request-text" placeholder="例：統計で、人数ごとの勝率も見たい" maxlength="1000"></textarea>
      <p class="hint">名前などは送られません。すべてに対応できるとは限らず、返事もできないので、ご了承ください。</p>
      <div class="form-actions"><button class="ghost" data-act="sClose">やめる</button><button class="primary" data-act="requestSend" ${sh.sending ? 'disabled' : ''}>${sh.sending ? '送っています…' : '送る'}</button></div>
    </div></div>`;
}
function reportSheet() {
  const sh = S.sheet;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="${sh.general ? '誤り・修正を知らせる' : '誤りを知らせる'}">
    <div class="sheet-head"><h2>${sh.general ? '誤り・修正を知らせる' : '誤りを知らせる'}</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list import-list">
      <label class="label" for="report-enemy">${sh.general ? 'どの項目か' : '敵の名前'}</label>
      <input type="text" id="report-enemy" value="${esc(sh.enemy || '')}" placeholder="${sh.general ? '例：武器図鑑の〇〇、ボス不明チェッカー' : '例：夜の獣、グラディウス'}" maxlength="100">
      <label class="label" for="report-text">内容</label>
      <textarea id="report-text" placeholder="${sh.general ? '例：〇〇の効果が違う。正しくは〇〇／〇〇も載せてほしい（どこで確かめたかも書いてもらえると助かります）' : '例：トリオのHPが違う。正しくは〇〇（どこで確かめたかも書いてもらえると助かります）'}" maxlength="1000"></textarea>
      <p class="hint">名前などは送られません。返事はできないので、ご了承ください。</p>
      <div class="form-actions"><button class="ghost" data-act="sClose">やめる</button><button class="primary" data-act="reportSend" ${sh.sending ? 'disabled' : ''}>${sh.sending ? '送っています…' : '送る'}</button></div>
    </div></div>`;
}
// 自分の統計で「常夜の王」に絞っているときは、夜の王のアイコンを紫にする
const myEver = () => S.stats.scope !== 'all' && S.stats.mode === 'ever';
function barRow(x, dim, drill) {
  const inner = `<span class="name">${ico(drill, x.it.id, myEver())}${esc(x.it.name)}</span><span class="num"><b>${pct(x.p)}</b> ${x.w}/${x.n}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${x.p * 100}%;background:${x.p >= .5 ? 'var(--grad-win)' : 'var(--grad-loss)'}"></span></span>`;
  return drill
    ? `<button class="bar-row tap ${dim ? 'dim' : ''}" data-act="drill" data-k="${drill}" data-v="${esc(x.it.id)}">${inner}<span class="go" aria-hidden="true">›</span></button>`
    : `<div class="bar-row ${dim ? 'dim' : ''}">${inner}</div>`;
}
function drillBanner() {
  const keys = Object.keys(S.stats.drill);
  if (!keys.length) return '';
  return `<div class="drill-banner"><b>絞り込み中</b><div class="chips">${keys.map(k => `<button class="chip small drill-chip" data-act="undrill" data-v="${k}" aria-label="${DRILL[k].label}の絞り込みを外す">${DRILL[k].label}：${ico(k, S.stats.drill[k], myEver())}${esc(DRILL[k].name(S.stats.drill[k]))} <span aria-hidden="true">×</span></button>`).join('')}</div>
    ${keys.length > 1 ? '<button class="ghost small" data-act="undrillAll">すべて外す</button>' : ''}</div>`;
}
// 自分の統計で数える戦績：期間だけで絞る（分析の中身はみんなの統計と同じ）
// ソロ・マルチ（デュオ・トリオ）で分ける（12/4 おたより）。人数を入れていない記録は「すべて」のときだけ数える
// 人数で絞る：デュオ・トリオだけも見られる（12/8 おたより：デュオ専門なので、デュオだけの統計が見たい）
const PARTY_CHIPS = [['all', '全人数'], ['solo', 'ソロ'], ['duo', 'デュオ'], ['trio', 'トリオ'], ['multi', 'マルチ']], PARTY_IDS = ['solo', 'duo', 'trio', 'multi'];
const partyOk = r => { const q = S.stats.party || 'all'; return q === 'all' || (q === 'multi' ? r.party === 'duo' || r.party === 'trio' : r.party === q); };
function myRuns() {
  const p = S.stats.period, t = today();
  return liveRuns().filter(partyOk).filter(r => p === 'today' ? r.date === t
    : p === 'custom' ? !((S.stats.mFrom && r.date < S.stats.mFrom) || (S.stats.mTo && r.date > S.stats.mTo))
    : p === '30' || p === '7' ? r.date >= daysAgo(Number(p) - 1) : true);
}
// 自分の統計の期間（推移のグラフの横の範囲にも使う）
function myRange() {
  const p = S.stats.period;
  return p === 'today' ? { from: today(), to: today() } : p === 'custom' ? { from: S.stats.mFrom || '', to: S.stats.mTo || today() }
    : p === '30' || p === '7' ? { from: daysAgo(Number(p) - 1), to: today() } : { from: '', to: '' };
}
// 端末の戦績を、みんなの統計の受け取り口と同じ形に数える（tools/online/apps_script.gs の集計と同じ決まり）
function myAgg(runs) {
  const add = (m, k, win) => { const x = m[k] || (m[k] = { n: 0, w: 0 }); x.n++; if (win) x.w++; };
  const add2 = (m, a, b, win) => add(m[a] || (m[a] = {}), b, win);
  const inc = (m, a, b) => { const x = m[a] || (m[a] = {}); x[b] = (x[b] || 0) + 1; };
  // 夜の王×夜渡り×型ごとの武器種・狙い・系統（受け取り口の lordstyle と同じ形。入れていないものは ''。12/17）
  const addSX = (m, key, b, win) => { const S = ((m[key] ||= {})[b.style] ||= { wt: {}, tg: {}, sp: {} }), one = (mm, k) => { const a = mm[k] || (mm[k] = [0, 0]); a[0]++; if (win) a[1]++; };
    const wts = weaponTypesOf(b), tgs = targetsOf(b), sps = b.spec || [];
    (wts.length ? wts : ['']).forEach(t => one(S.wt, t)); (tgs.length ? tgs : ['']).forEach(t => one(S.tg, t)); (sps.length ? sps : ['']).forEach(t => one(S.sp, t)); };
  const out = { lordStyleX: {}, total: { n: 0, w: 0 }, lord: {}, char: {}, lordChar: {}, styleW: {}, weaponW: {}, depthW: {}, partyW: {}, loss: {}, lordLoss: {}, lordDepth: {},
    charDepthW: {}, charWeaponW: {}, styleWeaponW: {}, charParty: {}, lordParty: {}, trend: {}, byDate: {}, lossBy: { d1: {}, d2: {} }, lordCharM: {}, charStyle: {}, matchW: {}, mateW: {}, friendW: {}, friendChar: {}, lordStyleW: {}, lordWeaponW: {}, lordFoe: {}, lordCharStyleW: {},
    unk: { lordStyleX: {}, lord: {}, lordChar: {}, lordDepth: {}, lordParty: {}, lordStyleW: {}, lordCharStyleW: {}, lordWeaponW: {}, lordLoss: {}, lordFoe: {}, real: {} }, eventW: {}, flagW: {}, shiftW: {}, nbossW: {}, mateStyleW: {}, foeChar: {}, foeStyle: {}, foeCharD: { d1: {}, d2: {} }, foeStyleD: { d1: {}, d2: {} }, levelW: {} };
  runs.forEach(r => {
    const win = r.result === 'win', lord = r.lordId + (r.everdark ? ':ever' : ''), b = runBuild(r);
    const dk = r.mode === 'deep' ? 'deep' + (r.depth || '') : 'normal';
    add(out, 'total', win); add(out.lord, lord, win); add(out.char, r.charId, win); add(out.lordChar, `${lord}/${r.charId}`, win); add(out.lordCharM, `${lord}/${r.charId}/${r.mode === 'deep' ? 'deep' : 'normal'}`, win);
    if (b?.style) { add(out.styleW, b.style, win); inc(out.charStyle, r.charId, b.style); }
    if (levelOf(r)) add(out.levelW, levelOf(r), win);  // 終わったときのレベル（自分の統計だけ。みんなの統計には送らない）
    friendsOf(r).forEach(n => add(out.friendW, n, win));  // 一緒に遊んだ人（12/9。自分の統計だけ）
    if (r.friendPos) friendSlots(r).forEach((n, i) => { const m = (r.mates || [])[i]; if (n && CHAR[m]) inc(out.friendChar, n, m); });  // その人が使った夜渡り（12/16。名前と夜渡りを味方ごとに入れた戦績だけ）
    if ((r.flags || []).includes('event') && EVENT[r.event]) add(out.eventW, r.event, win);
    (r.flags || []).forEach(x => { if (RUN_FLAG[x]) add(out.flagW, x, win); }); if ((r.flags || []).includes('shift') && SHIFT[r.shift]) add(out.shiftW, r.shift, win);  // 地変の種類ごと（12/14 おたより）  // 地図欠損・ボス不明・地変・イベントの回数（12/10。自分の統計だけ）
    bossesOf(r).forEach((n, i) => { if (n) add(out.nbossW, `${i + 1}|${n}`, win); });  // 1日目・2日目の夜ボス（12/9。自分の統計だけ）  // 襲撃・発生イベント（12/9。自分の統計だけ）
    const wt = effWeapon(b); if (wt) { add(out.weaponW, wt, win); add2(out.charWeaponW, r.charId, wt, win); if (b?.style) add2(out.styleWeaponW, b.style, wt, win); add2(out.lordWeaponW, lord, wt, win); }
    if (b?.style) { add2(out.lordStyleW, lord, b.style, win); add2(out.lordCharStyleW, `${lord}/${r.charId}`, b.style, win); addSX(out.lordStyleX, `${lord}/${r.charId}`, b, win); }  // 夜の王ごとの型・武器、夜の王×夜渡りごとの型（12/16 夜の王 分析）
    add(out.depthW, dk, win); add2(out.lordDepth, lord, dk, win); add2(out.charDepthW, r.charId, dk, win);
    if (r.party && r.party !== 'solo') { if (MATCHM[r.match]) add(out.matchW, r.match, win); (r.mates || []).forEach((m, i) => { if (CHAR[m]) { add(out.mateW, m, win); const st = (r.mateStyles || [])[i]; if (MATE_STYLE[st]) inc(out.mateStyleW, m, st); } }); }  // 組み方・味方の夜渡り（12/1）
    if (r.party) { add(out.partyW, r.party, win); add2(out.charParty, r.charId, r.party, win); add2(out.lordParty, lord, r.party, win); }
    if (!win) { const la = r.lossAt || 'unknown'; out.loss[la] = (out.loss[la] || 0) + 1; inc(out.lordLoss, lord, la);
      if (la === 'd1' || la === 'd2') { inc(out.lossBy, la, r.lossBy || '');
        if (r.lossBy) { inc((out.lordFoe[lord] ||= {}), la, r.lossBy); inc(out.foeChar, r.lossBy, r.charId); if (b?.style) inc(out.foeStyle, r.lossBy, b.style);
          inc(out.foeCharD[la], r.lossBy, r.charId); if (b?.style) inc(out.foeStyleD[la], r.lossBy, b.style); } } }  // 倒された夜の強敵ごとの、負けた夜渡り・型（全体と、1日目・2日目それぞれ）
    add(out.trend, r.date, win); add(out.byDate, r.date, win);
    // ボス不明だった試合（12/16 夜の王 分析の「ボス不明」）：夜の王の代わりに unknown として、別の入れ物（unk）に数える。real＝正体の夜の王
    if ((r.flags || []).includes('bossUnknown')) { const U = out.unk, uk = 'unknown' + (r.everdark ? ':ever' : '');
      add(U.lord, uk, win); add(U.lordChar, `${uk}/${r.charId}`, win); add2(U.lordDepth, uk, dk, win); if (r.party) add2(U.lordParty, uk, r.party, win);
      if (b?.style) { add2(U.lordStyleW, uk, b.style, win); add2(U.lordCharStyleW, `${uk}/${r.charId}`, b.style, win); addSX(U.lordStyleX, `${uk}/${r.charId}`, b, win); } if (wt) add2(U.lordWeaponW, uk, wt, win); add2(U.real, uk, r.lordId, win);
      if (!win) { const la = r.lossAt || 'unknown'; inc(U.lordLoss, uk, la); if ((la === 'd1' || la === 'd2') && r.lossBy) inc((U.lordFoe[uk] ||= {}), la, r.lossBy); } }
  });
  return out;
}
function viewStats() {
  // 右に「共有」：今見ている統計（自分・みんな）を1枚の画像にする（12/14 管理人：切り替えの横に置く）
  const scopeSeg = `<div class="scope-row"><div class="seg scope-seg">${[['mine', '自分の統計'], ['all', 'みんなの統計']].map(([v, l]) => `<button data-act="statsScope" data-v="${v}" ${pressed(S.stats.scope === v)}>${l}</button>`).join('')}</div><button class="ghost scope-share" data-act="statsImage" aria-label="この統計を画像で共有">共有</button></div>`;
  if (S.stats.scope === 'all') return `<div class="stack-lg">${scopeSeg}${globalStats()}</div>`;
  const runs = myRuns(), all = rate(runs), p = S.stats.period;
  const chrono = [...runs].sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
  const streakOf = list => { let now = 0; for (let i = list.length - 1; i >= 0 && list[i].result === 'win'; i--) now++;
    let best = 0, cur = 0; list.forEach(r => { cur = r.result === 'win' ? cur + 1 : 0; best = Math.max(best, cur); }); return { now, best }; };
  const stN = streakOf(chrono.filter(r => r.mode !== 'deep')), stD = streakOf(chrono.filter(r => r.mode === 'deep'));
  const splitStreak = S.stats.mode !== 'normal' && S.stats.mode !== 'deep', one = S.stats.mode === 'deep' ? stD : stN;
  const md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '';
  const label = p === 'custom' ? (S.stats.mFrom === S.stats.mTo ? md(S.stats.mFrom) : `${md(S.stats.mFrom)}〜${md(S.stats.mTo)}`) : { all: '全期間', 30: '直近30日', 7: '直近7日', today: '今日' }[p];
  const periodBar = `<div class="g-period"><div class="chips">${[['all', '全期間'], ['30', '30日'], ['7', '7日'], ['today', '今日'], ['custom', '指定']].map(([v, l]) => `<button class="chip small" data-act="sf" data-k="period" data-v="${v}" ${pressed(p === v)}>${l}</button>`).join('')}</div>
    ${p === 'custom' ? `<div class="g-dates"><input type="date" data-gdate="mFrom" value="${S.stats.mFrom || ''}" max="${today()}" aria-label="集計の開始日"><span>〜</span><input type="date" data-gdate="mTo" value="${S.stats.mTo || ''}" max="${today()}" aria-label="集計の終了日"></div>
    ${S.stats.mFrom && S.stats.mTo && S.stats.mFrom > S.stats.mTo ? '<p class="hint">開始日は終了日より前にしてください。</p>' : ''}` : ''}
    <div class="chips party-chips">${PARTY_CHIPS.map(([v, l]) => `<button class="chip small" data-act="sf" data-k="party" data-v="${v}" ${pressed((S.stats.party || 'all') === v)}>${l}</button>`).join('')}</div></div>`;
  return `<div class="stack-lg">
    ${scopeSeg}
    ${periodBar}
    ${runs.length ? `<div class="tiles">
      <div class="tile"><div class="k">戦数</div><div class="v">${all.n}</div><div class="s">${all.w}勝 ${all.n - all.w}敗</div></div>
      <div class="tile"><div class="k">勝率</div><div class="v">${pct(all.p)}</div><div class="s">${esc(label)}</div></div>
      ${splitStreak ? (() => { const deep = S.stats.streak === 'deep', x = deep ? stD : stN;  // 押すたびに浅き夜・深き夜を切り替える
          return `<button class="tile streak-flip" data-act="streakFlip" aria-label="連勝（押すと浅き夜と深き夜を切り替え）"><div class="k">連勝<span class="streak-kind ${deep ? 'deep' : ''}">${deep ? '深き' : '浅き'}</span></div><div class="v">${x.now}</div><div class="s">最高 ${x.best}<span class="streak-sw">⇄</span></div></button>`; })()
        : `<div class="tile"><div class="k">連勝</div><div class="v">${one.now}</div><div class="s">最高 ${one.best}</div></div>`}
    </div>
    ${matrixCard(myAgg(mxFilterRuns(runs, 'm')), 'm') + rankCard(myAgg(rkFilterRuns(runs, 'm')), 'm') + lordCard(myAgg(runs), 'm')}` : liveRuns().length ? `<div class="empty-state">この期間の記録はありません</div>` : statsSample()}
  </div>`;
}
// まだ1戦も記録していない人に、記録するとどう見えるかの見本を出す（12/14 管理人：初めて開いた人に、何のアプリかすぐ伝わるように）
function statsSample() {
  const rows = [['gladius', 7, 10], ['libra', 4, 6], ['caligo', 2, 5]].map(([id, w, n]) => barRow({ it: { id, name: LORD[id].name }, w, n, p: w / n }, false, null));
  return `<div class="stats-sample"><div class="stats-sample-body" aria-hidden="true">
      <div class="tiles"><div class="tile"><div class="k">戦数</div><div class="v">21</div><div class="s">13勝 8敗</div></div><div class="tile"><div class="k">勝率</div><div class="v">62%</div><div class="s">全期間</div></div><div class="tile"><div class="k">連勝</div><div class="v">3</div><div class="s">最高 5</div></div></div>
      <section class="card-sec"><div class="sec-head"><h2>夜の王ごとの勝率</h2></div>${rows.join('')}</section></div>
    <p class="stats-sample-note"><span class="badge">見本</span>記録すると、自分の戦績がこう見えます</p>
    <button class="ghost" data-act="tab" data-v="record">記録する</button></div>`;
}
function spark(chrono) {
  const W = 320, H = 90, padX = 8, padY = 10, win = 10;
  if (chrono.length < win) return `<p class="hint">10戦以上記録すると表示されます</p>`;
  const pts = [];
  for (let i = win - 1; i < chrono.length; i++) pts.push(rate(chrono.slice(i - win + 1, i + 1)).p);
  const x = i => padX + (pts.length === 1 ? 0 : i / (pts.length - 1)) * (W - padX * 2);
  const y = p => padY + (1 - p) * (H - padY * 2);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  const area = `${x(0)},${H - padY} ${line} ${x(pts.length - 1)},${H - padY}`;
  const last = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="勝率の推移。最新 ${pct(last)}">
    <line x1="${padX}" x2="${W - padX}" y1="${y(.5)}" y2="${y(.5)}" stroke="#4a5080" stroke-dasharray="3 3"/>
    <polygon points="${area}" fill="var(--accent)" fill-opacity=".12"/>
    <polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${x(pts.length - 1)}" cy="${y(last)}" r="4" fill="var(--accent)"/>
    <text x="${W - padX - 6}" y="${Math.max(14, y(last) - 8)}" fill="var(--fg)" font-size="11" text-anchor="end">${pct(last)}</text>
  </svg>`;
}
// 相性表：横に広い表をやめて、夜の王（または夜渡り）ごとに、相手との勝率を色付きの札で並べる
function heat(runs) {
  const byLord = S.stats.heatBy !== 'char';
  const groups = byLord ? LORDS : CHARS, others = byLord ? CHARS : LORDS;
  const gKey = byLord ? 'lordId' : 'charId', oKey = byLord ? 'charId' : 'lordId';
  const rows = groups.filter(g => runs.some(r => r[gKey] === g.id)).map(g => {
    const mine = runs.filter(r => r[gKey] === g.id);
    const cells = others.map(o => ({ o, ...rate(mine.filter(r => r[oKey] === o.id)) })).filter(x => x.n).sort((a, b) => b.n - a.n || b.p - a.p);
    return `<div class="match-group"><div class="match-head"><b>${ico(byLord ? 'lord' : 'char', g.id, myEver())}${g.name}</b><span>${rate(mine).n}戦</span></div><div class="match-cells">${cells.map(x => {
      const col = x.p >= .5 ? 'var(--win)' : 'var(--loss)';
      const strength = x.n < STATS_MIN_RUNS ? 14 : Math.round(18 + Math.abs(x.p - .5) * 2 * 60);  // 戦数が少ないものは、色を薄くして目立たせない
      return `<span class="match ${x.n < STATS_MIN_RUNS ? 'few' : ''}" style="background:color-mix(in srgb, ${col} ${strength}%, var(--panel))"><span class="nm">${ico(byLord ? 'char' : 'lord', x.o.id, myEver())}${x.o.name}</span><b>${pct(x.p)}</b><small>${x.w}/${x.n}</small></span>`;
    }).join('')}</div></div>`;
  });
  return `<p class="hint">${byLord ? '夜の王ごとに、使った夜渡りの勝率' : '夜渡りごとに、戦った夜の王との勝率'}。緑ほど勝ち越し、赤ほど負け越し。点線で色の薄い札は${STATS_MIN_RUNS}戦未満（参考）です</p><div class="match-list">${rows.join('')}</div>`;
}

function relicSub(r) { if (r.special) return SPECIAL[r.special].effects.join('・'); return r.effects.filter(Boolean).map(e => ALL_EFF[e].name).join('・') || '効果未登録'; }
const presetRelics = p => [...p.normal, ...p.deep].filter(Boolean);
function presetHasEffect(run, effId) {
  const p = runBuild(run);
  if (effId.startsWith('sp:')) return !!p && presetRelics(p).some(r => r.special === effId.slice(3));
  return !!p && presetRelics(p).some(r => r.effects.includes(effId) || r.demerits.includes(effId));
}
function usedEffects(runs) {
  const ids = new Set();
  new Set(runs.map(runBuild).filter(Boolean)).forEach(p => presetRelics(p).forEach(r => r.special ? ids.add('sp:' + r.special) : [...r.effects, ...r.demerits].forEach(e => e && ids.add(e))));
  return [...ids].map(id => id.startsWith('sp:') ? { id, name: `《${SPECIAL[id.slice(3)].name}》` } : { id, name: ALL_EFF[id].label });
}
// ---------- ビルドの共有（サーバーなし）：プリセットの中身を文字にしてリンクに入れる ----------
// リンクの形：（アプリのURL）#build=（中身）。受け取った人はリンクを開くか、アプリの「共有されたビルドを取り込む」に貼り付ける
const SHARE_FIELDS = ['name', 'nameAuto', ...BUILD_FIELDS, 'pubNote', 'neta', 'lords', 'wants'];  // neta＝ネタビルドの印、lords＝狙う夜の王（12/3。空＝指定なし）、wants＝欲しい付帯（12/4。効果の名前）
const b64u = str => { let bin = ''; new TextEncoder().encode(str).forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = str => new TextDecoder().decode(Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const shareUrl = p => `${location.origin}${location.pathname}#build=${b64u(JSON.stringify({ v: 1, ...Object.fromEntries(SHARE_FIELDS.map(k => [k, p[k] ?? null])) }))}`;
// 貼り付けられた文字（リンクでも中身だけでも可）からプリセットの中身を取り出す。読めなければ null
function parseShare(text) {
  const m = String(text || '').match(/build=([A-Za-z0-9_-]+)/) || String(text || '').trim().match(/^([A-Za-z0-9_-]{16,})$/);
  if (!m) return null;
  try {
    const o = JSON.parse(unb64u(m[1]));
    if (!o || o.v !== 1) return null;
    // 遺物は1つずつ、実在の色・効果だけの形に作り直す（cleanRelic）
    const str = x => (typeof x === 'string' ? x.slice(0, 60) : null);
    const charId = own(CHAR, o.charId) ? o.charId : null;
    const vesselId = own(VESSEL, o.vesselId) && charId ? o.vesselId : null;
    return { name: (str(o.name) || '').slice(0, NAME_MAX), nameAuto: !str(o.name), charId, vesselId,  // 名前が入っていればその名前のまま（12/6：前の自動の名前〔型 メイン武器〕も残す）
     
      style: STYLES.some(x => x.id === o.style) ? o.style : null, spec: Array.isArray(o.spec) ? o.spec.filter(x => typeof x === 'string').map(x => x.slice(0, 20)).slice(0, 10) : [],
      weaponType: WEAPON_TYPES.includes(o.weaponType) ? o.weaponType : null, weaponName: str(o.weaponName) || '',
      weaponTypes: (Array.isArray(o.weaponTypes) ? [...new Set(o.weaponTypes.filter(x => WEAPON_TYPES.includes(x)))].slice(0, 8) : WEAPON_TYPES.includes(o.weaponType) ? [o.weaponType] : []),
      normal: vesselId ? cleanSlots(o.normal, 'normal') : [null, null, null], deep: vesselId ? cleanSlots(o.deep, 'deep') : [null, null, null],
      pubNote: typeof o.pubNote === 'string' ? o.pubNote.slice(0, 200) : '', neta: o.neta === true,
      lords: Array.isArray(o.lords) ? [...new Set(o.lords.filter(id => own(LORD, id)))] : [],
      wants: Array.isArray(o.wants) ? [...new Set(o.wants.filter(n => BUFF_NAMES.has(n)))].slice(0, WANT_MAX) : [] };
  } catch { return null; }
}
// お店で買える遺物と同じ「色・効果の組み合わせ」か（ガチャで出たものと見分ける。おたより 11/30）。名前が合わない行は捨てる
const shopKey = (color, ids) => color + ':' + [...ids].sort().join(',');
const SHOP_KEYS = new Set(SHOP_ROWS.map(([c, names]) => names.map(n => NAME_N[n])).map((ids, i) => ids.every(Boolean) ? shopKey(SHOP_ROWS[i][0], ids) : null).filter(Boolean));
const isShopRelic = r => { if (!r || r.special || r.kind === 'deep') return false; const ids = (r.effects || []).filter(Boolean);
  return ids.some(id => /^【.+】.+上昇、.+低下$/.test(ALL_EFF[id]?.name || '')) || SHOP_KEYS.has(shopKey(r.color, ids)); };
// 店の遺物には「1つの遺物に同時に付かない」決まりから外れた組み合わせがある。選んでいる効果と一族 f が、同じ色の店の遺物の効果に全部入っているなら止めない（おたより 12/5）
const SHOP_SETS = SHOP_ROWS.map(([c, names], i) => [c, names.map(n => NAME_N[n]), SHOP_SRC[i] || 'k']).filter(([, ids]) => ids.every(Boolean));  // 3つ目＝どこで買えるか（k 小壺商人のバザー・c コレクターの看板）
const shopPart = r => { if (!r || r.special || r.kind === 'deep') return false; const ids = (r.effects || []).filter(Boolean); return ids.length > 1 && SHOP_SETS.some(([c, s]) => c === r.color && ids.every(id => s.includes(id))); };  // 店の遺物の効果の一部（入力の途中）
const shopAllows = (color, f, others) => { const have = others.filter(Boolean); return SHOP_SETS.some(([c, ids]) => (!color || c === color) && have.every(id => ids.includes(id)) && f.levels.some(e => ids.includes(e.id))); };
// 遺物の中身（表・深層それぞれの遺物の名前と効果）
function relicDetail(d) {
  const part = (kind, label) => { const rs = d[kind].filter(Boolean);
    // 効果は1つずつ行を分ける（深層のデメリットは、その効果のすぐ下に「↳」で）
    const lines = r => r.special ? SPECIAL[r.special].effects.map(e => `<li>${esc(e)}</li>`).join('')
      : r.effects.map((e, j) => !e ? '' : `<li>${esc(ALL_EFF[e]?.name || '')}${(cn => cn && d.charId && cn !== CHAR[d.charId]?.name ? '<small class="off-char">（効かない）</small>' : '')(FAM[ALL_EFF[e]?.fid]?.charName)}</li>${r.demerits?.[j] ? `<li class="dem">↳ ${esc(ALL_EFF[r.demerits[j]]?.name || '')}</li>` : ''}`).join('') || '<li>効果未登録</li>';
    return rs.length ? `<div class="relic-detail"><button class="label rd-fold" data-act="rdFold" aria-expanded="false">${label}<span class="chev" aria-hidden="true"></span></button><div class="rd-rows" hidden>${rs.map(r => `<div class="rd-row"><span class="color-dot c-${r.color}"></span><div><b>${esc(relicName(r))}</b>${isShopRelic(r) ? '<span class="rd-shop" title="お店で買える遺物と同じ効果">🛒店売り</span>' : ''}<ul class="rd-effs">${lines(r)}</ul></div></div>`).join('')}</div></div>` : ''; };
  return part('normal', '表の遺物') + part('deep', '深層の遺物') || '<p class="hint">遺物の登録はありません。</p>';
}
// みんなのビルドのリアクション（受け取り口の REACTIONS と同じ名前）。1人が何種類でも付けられ、もう一度押すと取り消し
const REACTIONS = [['like', '👍', 'いいね'], ['lol', '😂', '笑った'], ['strong', '🔥', '強そう'], ['tips', '💡', '参考'], ['wow', '🤯', 'すごい']];
// 自分が付けたリアクション。前の「いいね」（prefs().votes が 1）は 👍 を付けたものとして扱う
const myReacts = id => { const m = { ...((prefs().reacts || {})[id] || {}) }; if ((prefs().votes || {})[id] === 1) m.like = true; return m; };
// 壺渡りの褒美（ビルドへのリアクション）：送れたときに数える。1日（日本時間）REACT_PER_DAY 件まで・同じビルドは一度きり・自分のビルドは数えない
function reactBonus(id) {
  if (db.presets.some(p => p.id === id)) return;
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), rb = (prefs().reactBonus ||= { day, today: 0, got: {}, pending: 0 });
  if (rb.day !== day) { rb.day = day; rb.today = 0; }
  if ((rb.got ||= {})[id] || rb.today >= REACT_PER_DAY) return;
  rb.got[id] = 1; rb.today++; rb.pending = (rb.pending || 0) + 1; save(db);
  if (prefs().kotsubo) toast(`壺渡りの戦果ボーナスに＋1（今日はあと${REACT_PER_DAY - rb.today}件）`);  // 壺渡りを始めている人だけに知らせる
}
const reactCounts = b => { const r = { ...(b.reactions || {}) }; if (!b.reactions && b.likes) r.like = b.likes; return r; };  // 古い受け取り口は likes だけ
const reactSummary = b => { const r = reactCounts(b); return REACTIONS.filter(([k]) => r[k]).map(([k, e]) => `${e} ${+r[k] || 0}`).join('　'); };
function voteRow(pub) {
  const mine = myReacts(pub.presetId), cnt = reactCounts(pub);
  const rep = (prefs().reported || {})[pub.presetId];
  return `<div class="react-row">${REACTIONS.map(([k, e, l]) => `<button class="react ${mine[k] ? 'on' : ''}" data-act="react" data-v="${k}" aria-pressed="${!!mine[k]}" aria-label="${l}"><span class="e">${e}</span><span class="l">${l}</span><b>${+cnt[k] || 0}</b></button>`).join('')}</div>
    ${commentBox(pub)}
    <button class="link-btn report-link ${S.confirmDel === 'buildReport' ? 'danger-text' : 'dim-link'}" data-act="buildReport" ${rep ? 'disabled' : ''}>${rep ? '通報済み' : S.confirmDel === 'buildReport' ? 'もう一度押すと通報します' : '⚑ 不適切な内容を通報する'}</button>`;
}
// 定型文コメント：決まった「文の型」と「言葉」を組み合わせて送る。本編と同じように、つなぐ言葉で2つ目の文も付けられる
// （1人が1つのビルドに1つ。送り直すと置き換え）。一覧の1件は [t, w, 数, c, t2, w2]（c が -1 なら1文だけ）
const cmtParts = x => ({ t: x[0], w: x[1], c: x[3] ?? -1, t2: x[4] ?? -1, w2: x[5] ?? -1 });
const validCmt = x => { const p = Array.isArray(x) ? cmtParts(x) : x; return !!COMMENT_TEMPLATES[p.t] && !!COMMENT_WORDS[p.w] && (!(p.c >= 0) || (!!COMMENT_CONJ[p.c] && !!COMMENT_TEMPLATES[p.t2] && !!COMMENT_WORDS[p.w2])); };
const cmtTextOf = p => commentFull(p.t, p.w, p.c ?? -1, p.t2 ?? -1, p.w2 ?? -1);
const sameCmt = (a, b) => !!a && !!b && a.t === b.t && a.w === b.w && (a.c ?? -1) === (b.c ?? -1) && ((a.c ?? -1) < 0 || (a.t2 === b.t2 && a.w2 === b.w2));
const cmtCount = b => (b.comments || []).filter(validCmt).reduce((a, c) => a + (+c[2] || 0), 0);
function commentBox(pub) {
  const list = (pub.comments || []).filter(validCmt);
  const mine = (prefs().comments || {})[pub.presetId], c = S.sheet?.compose;
  const rows = list.length ? list.map(x => `<li class="${sameCmt(mine, cmtParts(x)) ? 'mine' : ''}"><span>「${esc(cmtTextOf(cmtParts(x)))}」</span>${x[2] > 1 ? `<b>×${x[2]}</b>` : ''}</li>`).join('')
    : '<li class="none">まだコメントはありません</li>';
  let compose = '';
  if (c) {
    const chip = (act, v, label, on) => `<button class="chip small" data-act="${act}" data-v="${v}" ${pressed(on)}>${esc(label)}</button>`;
    const tChips = (act, cur) => COMMENT_TEMPLATES.map((x, i) => i >= COMMENT_T_START ? chip(act, i, x, cur === i) : '').join('');
    const groups = (act, cur) => `<div class="cmt-groups">${COMMENT_GROUPS.map(g => `<button class="${cur === g ? 'on' : ''}" data-act="${act}" data-v="${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
    const wChips = (act, g, cur) => COMMENT_WORDS.map(([x, gg], i) => gg === g ? chip(act, i, x, cur === i) : '').join('');
    const ready = c.t != null && c.w != null && (!c.two || (c.c != null && c.t2 != null && c.w2 != null));
    const preview = c.t != null && c.w != null ? cmtTextOf(c.two && c.c != null && c.t2 != null && c.w2 != null ? c : { t: c.t, w: c.w, c: -1 }) : '';
    compose = `<div class="cmt-compose">
      <div class="cmt-preview">${preview ? `「${esc(preview)}」` : '<span class="hint">文の型と言葉を選ぶと、ここに出ます</span>'}</div>
      <div class="label">① 文の型</div><div class="chips">${tChips('cmtT', c.t)}</div>
      <div class="label">② ◯◯に入れる言葉</div>${groups('cmtG', c.g)}<div class="chips">${wChips('cmtW', c.g, c.w)}</div>
      ${c.two ? `<div class="cmt-two">
        <div class="label">③ つなぐ言葉<button class="link-btn" data-act="cmtTwo">1文に戻す</button></div><div class="chips">${COMMENT_CONJ.map((x, i) => chip('cmtC', i, x, c.c === i)).join('')}</div>
        <div class="label">④ 2つ目の文の型</div><div class="chips">${tChips('cmtT2', c.t2)}</div>
        <div class="label">⑤ 2つ目の◯◯に入れる言葉</div>${groups('cmtG2', c.g2)}<div class="chips">${wChips('cmtW2', c.g2, c.w2)}</div></div>`
        : '<button class="ghost small cmt-add" data-act="cmtTwo">＋ もう1文つなげる</button>'}
      <div class="form-actions"><button class="ghost" data-act="cmtClose">やめる</button><button class="primary" data-act="cmtSend" ${ready && !c.sending ? '' : 'disabled'}>${c.sending ? '送っています…' : '送る'}</button></div>
    </div>`;
  }
  return `<div class="cmt"><div class="cmt-h">💬 定型文コメント</div><ul class="cmt-list">${rows}</ul>
    ${mine && validCmt(mine) ? `<p class="hint cmt-mine">あなたのコメント：「${esc(cmtTextOf(mine))}」<button class="link-btn" data-act="cmtDel">取り消す</button></p>` : ''}
    ${c ? compose : `<button class="ghost small cmt-open" data-act="cmtOpen">${mine ? '💬 送り直す' : '💬 定型文を送る'}</button>`}</div>`;
}
// 管理人モード：合言葉はこの端末の localStorage だけに置く（戦績のデータやバックアップには入れない。コードにも書かない）
const ADMIN_LS = 'yowatari-nikki-admin';
const adminKey = () => { try { return localStorage.getItem(ADMIN_LS) || ''; } catch { return ''; } };
function adminSheet() {
  const on = !!adminKey();
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="管理人モード">
    <div class="sheet-head"><h2>管理人モード</h2><button class="ghost" data-act="menu">戻る</button></div>
    <div class="sheet-list">${on ? '<button class="ghost danger" data-act="adminOff">この端末の管理人モードを切る</button>'
    : '<input type="password" id="admin-key" autocomplete="off" aria-label="管理人モード"><button class="ghost" data-act="adminCheck">確かめる</button>'}</div></div>`;
}
// みんなのビルドを開いたときの、管理人だけのボタン
function adminBox(pub, d) {
  if (!adminKey() || !pub) return '';
  const c = S.confirmDel;
  return `<div class="admin-box"><div class="admin-h">管理人${pub.adminNeta ? '<small>（ネタは管理人が指定中）</small>' : ''}</div>
    <div class="admin-btns">${d.neta ? '<button class="ghost" data-act="adminOp" data-op="neta" data-v="no">ネタを外す</button>' : '<button class="ghost" data-act="adminOp" data-op="neta" data-v="yes">ネタにする</button>'}
      ${pub.adminNeta ? '<button class="ghost" data-act="adminOp" data-op="neta" data-v="">指定をやめる</button>' : ''}
      <button class="ghost danger" data-act="adminOp" data-op="ban">${c === 'admin_ban' ? 'もう一度で非公開' : '非公開にする'}</button>
      <button class="ghost danger" data-act="adminOp" data-op="del">${c === 'admin_del' ? 'もう一度で削除' : '削除する'}</button></div></div>`;
}
function importSheet() {
  const sh = S.sheet, d = sh.data;
  const body = d
    ? `<div class="card import-preview"><span class="title"><span>${esc(presetName(d))}${d.neta ? '<span class="badge neta">ネタ</span>' : ''}</span></span>
        <span class="sub">${d.charId ? buildSubLine(d) : '夜渡り未設定'}</span>
        ${d.pubNote ? `<p class="pub-note">${esc(d.pubNote)}</p>` : ''}
        ${wantsLine(d)}
        ${relicDetail(d)}${sumCard(d)}</div>
       ${sh.pub ? voteRow(sh.pub) : ''}
       ${adminBox(sh.pub, d)}
       <div class="form-actions"><button class="ghost" data-act="sClose">やめる</button><button class="primary" data-act="importDo">取り込む</button></div>`
    : `<textarea id="import-text" placeholder="共有されたリンクを貼り付け"></textarea>
       ${sh.err ? '<p class="hint import-err">読み込めませんでした。リンクを最後までコピーできているか確かめてください。</p>' : ''}
       <p class="hint">ホーム画面のアプリで使っている場合、リンクを開くとSafariなど別の場所で開いてしまいます。リンクをコピーして、ここに貼り付けてください。</p>
       <div class="form-actions"><button class="ghost" data-act="sClose">やめる</button><button class="primary" data-act="importRead">読み込む</button></div>`;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="ビルドを取り込む">
    <div class="sheet-head"><h2>ビルドを取り込む</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list import-list">${body}</div></div>`;
}
// スクショの読み取り：読み取った遺物を枠に入れる（献器は遺物の色から自動で決まる）
async function runScan(kind, file) {
  const ed = S.edit, d = ed.data;
  ed.scanning = kind; render();
  if (!scanReady) toast('初回は読み取りの準備に少し時間がかかります');
  try {
    // ほかの夜渡りの固有の効果・固有遺物も読み取る（装備はできるため。効かないだけ）
    const famsFor = fams => fams.flatMap(f => f.levels.map(e => ({ id: e.id, base: f.opts ? e.name : f.name, lv: e.lv || 0 })));
    const specials = kind === 'normal' ? SPECIALS : [];
    const relics = await scanRelics(file, kind, { effects: famsFor(kind === 'deep' ? DEEP_FAMS : NORMAL_FAMS), demerits: famsFor(DEMERIT_FAMS), specials });
    scanReady = true;
    if (!relics.some(Boolean)) { toast('遺物を読み取れませんでした。「遺物儀式」の画面のスクショか確かめてください'); return; }
    d[kind] = relics;
    if (!fitVessel(d)) { ed.open.relics = true; toast('読み取りましたが、この色の組み合わせに適合する献器がありません。遺物を見直してください'); return; }
    ed.open.relics = true;
    const unsure = d[kind].filter(r => r?.check).length;
    toast(`${kind === 'deep' ? '深層' : '表'}の遺物を読み取りました。${unsure ? `「要確認」の${unsure}つは、とくに見直してください` : 'ゲームの画面と見比べて確かめてください'}`);
  } catch (err) {
    toast(err.message === 'aspect' ? 'ゲームのスクショ（横長16:9）を、切り取らずにそのまま選んでください'
      : err.message === 'screen' ? '「遺物儀式」の画面ではないようです。「この画面です！」の見本と同じ画面のスクショを選んでください'
      : '読み取れませんでした。通信できる所で、もう一度お試しください');
  } finally { ed.scanning = null; if (S.edit === ed) render(); }
}
let scanReady = false;
// ---------- みんなのビルド（みんなに公開されたプリセット） ----------
const PUB = { list: null, at: 0, loading: false, failed: false };
// 開発用の画面では受け取り口に通信しないので、みんなのビルドに試し用のビルドを並べる（共有した人の説明つき。公開版の利用者には出ない）
function devPublicSample() {
  const [p1, p2, p3] = seed().presets;
  const mk = (p, o) => ({ presetId: 'dev_' + o.id, updatedAt: Date.now() - o.ago * 3600e3, charId: p.charId, name: o.name,
    data: publicPayload({ ...p, name: o.name, nameAuto: false, pubNote: o.note, neta: !!o.neta, lords: o.lords || [] }), likes: 0, dislikes: 0, reactions: o.re || {}, comments: [] });
  return [
    mk(p1, { id: 'a', ago: 2, name: '出血大剣でゴリ押し', note: '出血でとにかく押し切る近接ビルド。深度3くらいまでは安定しました。回避は控えめでOK', re: { like: 12, strong: 5, tips: 3 }, lords: [LORDS[0].id, LORDS[2].id] }),
    mk(p2, { id: 'b', ago: 5, name: '輝剣と重力の隠者', note: '輝剣でけずって、重力でまとめて落とす魔術型。FPが足りないときは聖杯瓶を多めに', re: { like: 8, tips: 6 }, lords: [LORDS[2].id] }),
    mk(p3, { id: 'c', ago: 20, name: 'タンク追跡者', note: '物理カットを積んだ耐える追跡者。味方の盾役に。火力は低めなので野良だと少しつらい', re: { like: 3 } }),
    mk(p1, { id: 'd', ago: 30, name: '素手縛りの追跡者', note: '武器を拾わずに最後までいけるか挑戦中。2日目のボスで毎回泣いてます', neta: true, re: { lol: 15, wow: 4 } }),
    mk(p2, { id: 'e', ago: 48, name: '聖杯瓶がぶ飲み隠者', note: '回復を積みまくったら死ななくなった。そのかわり誰も倒せない', neta: true, re: { lol: 9, like: 2 } }),
  ];
}
function loadPublic(force) {
  if (DEV_HOST && !window.__devNet) { if (!PUB.list || force) { PUB.list = devPublicSample(); PUB.failed = false; PUB.at = Date.now(); } return; }
  if (!PUB.list) PUB.list = readCache('builds');  // 前回の一覧をすぐ出す
  if (PUB.loading || (!force && PUB.at && Date.now() - PUB.at < 120e3)) return;
  PUB.loading = true;
  // 失敗したときも時刻を残し、すぐにはやり直さない（通信できないときに読み込みが止まらず画面が固まるため）
  net(`${ONLINE_URL}?type=builds`).then(r => r.json()).then(d => { if (!d.ok) throw new Error(); PUB.list = d.builds || []; PUB.failed = false; PUB.at = Date.now(); writeCache('builds', PUB.list); },
    () => { PUB.failed = true; PUB.at = Date.now() - 60e3; }).finally(() => { PUB.loading = false; if (S.buildView === 'public' || S.tab === 'stats') render(); });
}
// 公開用の中身（共有リンクと同じ形）
const publicPayload = p => JSON.stringify({ v: 1, ...Object.fromEntries(SHARE_FIELDS.map(k => [k, p[k] ?? null])) });
const parsePublic = data => { try { return parseShare('build=' + b64u(data)); } catch { return null; } };
// ビルドの一番上：自分のビルド／みんなのビルドの切り替えスイッチ（統計の自分／みんなと同じ形。なぞっても選べる）
const buildSeg = () => `<div class="seg scope-seg">${[['presets', '自分のビルド'], ['public', 'みんなのビルド']].map(([v, l]) => `<button data-act="buildScope" data-v="${v}" ${pressed((S.buildView === 'public' ? 'public' : 'presets') === v)}>${l}</button>`).join('')}</div>`;
// みんなのビルドの「共有する」：自分のプリセットを選ぶ → 説明（公開用メモ）とネタかどうかを入れて公開する
function pubShareSheet() {
  const sh = S.sheet, p = sh.id && presetById(sh.id);
  const head = `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="みんなに共有">
    <div class="sheet-head"><h2>${p ? 'みんなに共有' : '共有するプリセットを選ぶ'}</h2><button class="ghost" data-act="sClose">閉じる</button></div><div class="sheet-list">`;
  if (!p) { const list = activePresets().filter(x => !x.imported);
    return head + (list.length ? list.map(x => `<button class="card preset-card" data-act="pubShareSel" data-v="${x.id}"><span class="pc-ico">${x.charId ? ico('char', x.charId) : ''}</span>
      <span class="pc-main"><span class="title"><span>${esc(presetName(x))}${x.public ? '<span class="badge pub">公開中</span>' : ''}</span></span></span><span class="pc-side"><span class="rate none">選ぶ ›</span></span></button>`).join('')
      : '<div class="empty-state">共有できる自分のプリセットがありません。「自分のビルド」で作ってください。</div>') + '</div></div>'; }
  const neta = sh.neta ?? !!p.neta;
  return head + `<div class="card-sec share-card"><div class="share-name"><b>${esc(presetName(p))}</b></div><p class="hint share-sub">${buildSubLine(p)}</p></div>
    <label class="label" for="pubshare-note">説明（任意・200文字まで）</label>
    <textarea id="pubshare-note" maxlength="200" placeholder="例：出血で押し切る近接ビルド。深度3くらいまで安定">${esc(sh.note ?? p.pubNote ?? '')}</textarea>
    <div class="neta-line"><span><b>ネタビルド</b><small>笑い・縛り・ロマン重視のビルドなら</small></span><button class="ever-switch ${neta ? 'on' : ''}" data-act="pubShareNeta" aria-pressed="${neta}">${neta ? 'ネタ' : 'ふつう'}</button></div>
    <div class="form-actions"><button class="ghost" data-act="pubShareBack">選び直す</button><button class="primary" data-act="pubShareGo">${p.public ? '更新して公開' : 'みんなに公開する'}</button></div>
  </div></div>`;
}
// みんなのビルドのガチャの結果：アイコン・ビルド名・コメント・リアクション。「中身を見る」で取り込みの画面を開く
function pubGachaSheet() {
  const b = PUB.list?.[S.sheet.idx], p = b && parsePublic(b.data); if (!p) return '';
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="みんなのビルドガチャ">
    <div class="sheet-head"><h2>🎲 みんなのビルドガチャ</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list import-list">
      <div class="gacha-result" data-spin="${S.sheet.spin}">
        <div class="gacha-char">${p.charId ? ico('char', p.charId) : ''}<span>${p.charId ? CHAR[p.charId].name : '夜渡り未設定'}</span></div>
        <div class="gacha-name">${esc(presetName(p))}${p.neta ? '<span class="badge neta">ネタ</span>' : ''}</div>
        ${p.pubNote ? `<div class="pub-note">${esc(p.pubNote)}</div>` : ''}
        <div class="vote-count">${reactSummary(b) || 'リアクションはまだありません'}</div>
      </div>
      <p class="hint">${S.sheet.n}個のビルドから選びました。</p>
      <div class="form-actions"><button class="ghost" data-act="pubGacha">もう一回</button><button class="primary" data-act="pubPick" data-v="${S.sheet.idx}">中身を見る</button></div>
    </div></div>`;
}
// みんなのビルドで、ネタビルドをどう見せるか（all＝すべて／only＝ネタだけ／hide＝ネタを隠す）
const netaMode = () => prefs().pubNeta || (prefs().pubOnlyNeta ? 'only' : 'all');
const netaOk = (p, nm) => nm === 'only' ? !!p.neta : nm === 'hide' ? !p.neta : true;
// ビルドの夜の王（12/3）：選んであればそれ。選んでいない前からのビルドは、名前に夜の王の名前（よく使う略し方も）があればその夜の王とみなす
// 「ミニマリスト」のマリスは除く。ナメレスは名前から読まない（「ナメレス毒」など、ナメレスの遺物の意味のことが多いため。12/3 管理人の判断）。「犬」は「対犬」「犬用」のときだけ（番犬の大剣などと間違えないように）
const LORD_ALIAS = { gladius: /グラディ|gladius|対犬|犬用/, adel: /エデレ|adel/, gnoster: /グノ|gno/, maris: /(?<!ミニ)マリス|maris/, libra: /リブラ|libra/,
  fulghor: /フルゴ|fulghor/, caligo: /カリゴ|caligo|carigo/, harmonia: /ハルモ|harmonia/, strages: /ストラゲス|strages/ };
const lordsInName = s => { const x = String(s || '').normalize('NFKC').toLowerCase(); return LORDS.filter(l => LORD_ALIAS[l.id]?.test(x)).map(l => l.id); };
const lordsOf = p => (p.lords || []).length ? p.lords : lordsInName(p.name);
function publicBuilds() {
  loadPublic();
  const f = S.pubChar || '';
  const mine = new Set(db.presets.map(p => p.id));
  // ネタビルドの見せ方：すべて／ネタだけ／ネタを隠す（前の「ネタだけ」のスイッチがオンなら「ネタだけ」から）
  const nm = netaMode(), onlyNeta = nm === 'only';
  // 遺物の効果で探す（おたより 12/1）：空白で区切った言葉が、全部どこかの遺物の効果（固有遺物は名前と効果）に入っているビルドだけ
  const words = (S.pubQ || '').trim().split(/[\s　]+/).filter(Boolean);
  const effText = p => presetRelics(p).map(r => r.special ? SPECIAL[r.special].name + ' ' + SPECIAL[r.special].effects.join(' ') : [...r.effects, ...r.demerits].filter(Boolean).map(e => ALL_EFF[e]?.name || '').join(' ')).join(' ');
  // 「効果を選ぶ」で選んだ効果（12/1）：選んだ効果を全部使っているビルドだけ（＋の数は問わない）
  const effs = S.pubEffs || [];
  // 夜の王で絞る（12/3）：その夜の王のビルドを先に、そのあとに夜の王の指定がないビルド（どの夜の王にも使えるもの）
  const lf = LORD[S.pubLord] ? S.pubLord : '';
  // 夜の王で絞ったときは、その夜の王のビルドだけ（夜の王の指定がないビルドは出さない。12/6 管理人）
  const lordOnly = p => !lf || lordsOf(p).includes(lf), lordOk = lordOnly;
  const all = (PUB.list || []).map(b => ({ ...b, p: parsePublic(b.data) })).filter(b => b.p && (!f || b.p.charId === f) && lordOk(b.p) && (!words.length || (t => words.every(w => t.includes(w)))(effText(b.p)))
    && (!effs.length || (s => effs.every(n => s.has(n)))(famNamesOf(b.p))));
  const items = all.filter(b => netaOk(b.p, nm)).sort((a, b) => !lf ? 0 : (lordsOf(b.p).includes(lf) ? 1 : 0) - (lordsOf(a.p).includes(lf) ? 1 : 0)), netaN = all.filter(b => b.p.neta).length;
  // 夜渡りの四角の数：ネタの見せ方に合わせた数（ネタだけ→ネタの数、ネタを隠す→ネタ以外の数）
  const chips = charGrid('pubChar', f, id => (PUB.list || []).filter(b => { const p = parsePublic(b.data); return p?.charId === id && netaOk(p, nm) && lordOnly(p); }).length);  // 夜の王で絞ったときは、その夜の王のビルドだけを数える（12/6）
  // 夜の王の絞り込み：ふだんは1行のボタン。押すと夜の王の絵が並ぶ（右上の数字＝その夜の王のビルドの数。夜渡りの絞り込みに合わせる）
  const lordN = id => (PUB.list || []).filter(b => { const p = parsePublic(b.data); return p && (!f || p.charId === f) && netaOk(p, nm) && lordsOf(p).includes(id); }).length;
  const lordFilter = S.pubLordOpen
    ? `<div class="char-grid lord-grid" role="group" aria-label="夜の王で絞り込む">${LORDS.map(l => { const n = lordN(l.id); return `<button class="char-sq" data-act="pubLord" data-v="${l.id}" ${pressed(lf === l.id)} aria-label="${l.name}で絞り込む">${ico('lord', l.id)}<span>${l.name}</span>${n ? `<i>${n}</i>` : ''}</button>`; }).join('')}</div>`
    : `<button class="party-toggle pub-lord-toggle" data-act="pubLordOpen">夜の王：<b>${lf ? ico('lord', lf) + LORD[lf].name : 'すべて'}</b><span class="chev"></span></button>${lf ? `<button class="link-btn" data-act="pubLord" data-v="${lf}">すべて表示</button>` : ''}`;
  const body = !PUB.list ? `<div class="empty-state">${PUB.failed && !PUB.loading ? '読み込めませんでした。通信できる所で、もう一度読み込んでください。<br><button class="ghost small" data-act="publicOpen" style="margin-top:8px">もう一度読み込む</button>' : '読み込んでいます…'}</div>`
    : items.length ? items.map((b, i) => `${lf && i === items.findIndex(x => !lordsOf(x.p).length) ? `<div class="sub-head">${i ? '' : `${LORD[lf].name}のビルドはまだありません。<br>`}夜の王の指定がないビルド</div>` : ''}<button class="card" data-act="pubPick" data-v="${(PUB.list || []).indexOf(PUB.list.find(x => x.data === b.data))}">
        <span class="title pub-title pub-head"><span><span class="pub-who">${b.p.charId ? ico('char', b.p.charId) : ''}${(ls => ls.length ? `<span class="pub-fit">適性：</span><span class="pub-lords">${ls.map(id => ico('lord', id)).join('')}</span>` : '')(lordsOf(b.p))}</span>${b.p.neta ? '<span class="badge neta">ネタ</span>' : ''}${mine.has(b.presetId) ? '<span class="badge pub">あなた</span>' : ''}</span></span>
        <span class="pub-name">${esc(presetName(b.p))}</span>
        ${b.p.pubNote ? `<span class="pub-note one">${esc(b.p.pubNote)}</span>` : ''}
        <span class="pub-foot"><span class="vote-count">${[reactSummary(b), cmtCount(b) ? `💬 ${cmtCount(b)}` : ''].filter(Boolean).join('　') || 'リアクションはまだありません'}</span>${fmtWhen(b.updatedAt) ? `<small class="pub-date">公開 ${fmtWhen(b.updatedAt)}</small>` : ''}</span></button>`).join('')  // 12/6 管理人：1行目に夜渡りの絵と適性（夜の王の絵）、2行目に名前を少し小さく、公開日は右下
    : words.length || effs.length ? '<div class="empty-state">その効果の遺物を使った公開ビルドは見つかりません。</div>'
    : lf ? `<div class="empty-state">${f ? 'この夜渡りで、' : ''}${LORD[lf].name}の公開ビルドはまだありません。</div>`
    : `<div class="empty-state">${onlyNeta ? `${f ? 'この夜渡りの' : ''}ネタビルドはまだありません。` : `${f ? 'この夜渡りの' : ''}${nm === 'hide' ? 'ネタ以外の' : ''}公開されたビルドはまだありません。`}</div>`;
  return `<div class="stack-lg">
    ${buildSeg()}
    <div class="pub-actions"><button class="bt-btn add" data-act="pubShareOpen">共有する</button><button class="bt-btn" data-act="pubGacha" ${PUB.list?.length ? '' : 'disabled'}>🎲 ガチャ</button>
      <button class="info-btn" data-act="pubListInfo" aria-label="みんなのビルドの説明" aria-expanded="${!!S.pubListInfo}">!</button></div>
    ${S.pubListInfo ? '<p class="hint info-text">みんなが「みんなに公開」にしたプリセットです。タップすると中身（遺物）を見て、取り込めます。作った人の名前などは表示されません。</p>' : ''}
    ${chips}
    <div class="pub-lord-row">${lordFilter}</div>
    <div class="seg seg3 neta-seg" role="group" aria-label="ネタビルドの見せ方">${[['all', 'すべて'], ['only', `ネタだけ${netaN ? `（${netaN}）` : ''}`], ['hide', 'ネタを隠す']].map(([v, l]) => `<button data-act="pubNeta" data-v="${v}" ${pressed(nm === v)}>${l}</button>`).join('')}</div>
    <div class="pub-q-row"><input type="search" id="pub-q" data-pubq class="pub-q" value="${esc(S.pubQ || '')}" placeholder="言葉で探す" aria-label="遺物の効果を言葉で探す" enterkeyhint="search">${(words.length || effs.length) && PUB.list ? `<small class="pub-q-n">${items.length}件</small>` : ''}<button class="ghost small pub-eff-btn ${effs.length ? 'on' : ''}" data-act="pubEffOpen">効果を選ぶ${effs.length ? `（${effs.length}）` : ''}</button></div>
    ${effs.length ? `<div class="chips pub-eff-chips">${effs.map(n => `<button class="chip small" data-act="pubEffDel" data-v="${esc(n)}" aria-label="${esc(n)}を外す">${esc(n)} ×</button>`).join('')}</div>` : ''}
    ${body}</div>`;
}
function slotDots(p) {
  const v = p.vesselId && VESSEL[p.vesselId];
  // 空きの枠には、遺物が入っていない献器の枠の色を順に見せる（遺物の順番は問わないので、並べ替えたあとの残り）
  const free = k => { if (!v) return []; const a = arrangeSlots(v[k], p[k]) || []; return [0, 1, 2].filter(s => !a.includes(s)).map(s => v[k][s]); };
  const left = { normal: free('normal'), deep: free('deep') };
  const d = (r, deep, i) => {
    const sc = v && !r ? left[deep ? 'deep' : 'normal'].shift() : null;
    return `<span class="slot-dot ${deep ? 'deep' : ''} ${r ? 'c-' + r.color : sc ? 'o-' + sc : ''}"></span>`;
  };
  return `<span class="slots">${p.normal.map((r, i) => d(r, false, i)).join('')}<span class="sep"></span>${p.deep.map((r, i) => d(r, true, i)).join('')}</span>`;
}
const vesselCols = (v, which) => `<span class="cols">${v[which].map(c => `<span class="slot-color ${which === 'deep' ? 'deep' : ''} c-${c}"></span>`).join('')}</span>`;
// 夜渡りのアイコンの四角いボタン（5列×2行）。押すとその夜渡りに絞り込み、もう一度押すと解除。count を渡すと右上に件数を出す
function charGrid(act, cur, count) {
  return `<div class="char-grid" role="group" aria-label="夜渡りで絞り込む">${CHARS.map(c => { const n = count ? count(c.id) : null;
    return `<button class="char-sq" data-act="${act}" data-v="${c.id}" ${pressed(cur === c.id)} aria-label="${c.name}で絞り込む">${ico('char', c.id)}<span>${c.name}</span>${n ? `<i>${n}</i>` : ''}</button>`; }).join('')}</div>
    ${cur ? `<p class="hint char-grid-note">${CHAR[cur].name}だけを表示中<button class="link-btn" data-act="${act}" data-v="${cur}">すべて表示</button></p>` : ''}`;
}
// 設定が終わっていないプリセット（12/6 管理人：型が未選択のもの。取り込んだビルドは数えない）
const presetUnset = p => !p.imported && !p.style;
const shownPresets = () => activePresets().filter(p => !S.buildChar || p.charId === S.buildChar);
function viewBuilds() {
  if (S.edit) return S.edit.slot ? editSlot() : editPreset();
  if (S.buildView === 'public') return publicBuilds();
  const dr = prefs().draft;
  const draftCard = dr ? `<div class="card draft-card"><button class="draft-main" data-act="draftResume">
      <span class="title"><span><span class="badge draft">${dr.isNew ? '未完成' : '編集途中'}</span>${esc(presetName(dr.data))}</span><span class="rate none">続きから ›</span></span>
      <span class="sub">${dr.data.charId ? charName(dr.data.charId) : '夜渡り未設定'}${styleText(dr.data) ? '・' + esc(styleText(dr.data)) : ''}</span></button>
      <button class="ghost draft-del ${S.confirmDel === 'draft' ? 'danger' : ''}" data-act="draftDel">${S.confirmDel === 'draft' ? 'もう一度押すと破棄' : '破棄'}</button></div>` : '';
  return `<div class="stack-lg">
    ${buildSeg()}
    ${draftCard}
    <div class="build-top">
      <button class="bt-btn add ${S.confirmDel === 'newPreset' ? 'danger' : ''}" data-act="newPreset">${S.confirmDel === 'newPreset' ? 'もう一度で新規' : '＋ 作る'}</button>
      <button class="bt-btn" data-act="gacha" ${shownPresets().length ? '' : 'disabled'}>🎲 ガチャ</button>
      <button class="info-btn" data-act="buildInfo" aria-label="ビルドの説明" aria-expanded="${!!S.buildInfo}">!</button>
    </div>
    ${S.confirmDel === 'newPreset' ? '<p class="hint bad">もう一度押すと、未完成のものを破棄して新しく作ります。</p>' : ''}
    ${S.buildInfo ? '<p class="hint info-text">ビルドの登録は任意です。登録しなくても戦績は記録できます。遺物の効果まで入れておくと、ビルドや効果ごとの勝率が見られます。</p>' : ''}
    ${charGrid('buildChar', S.buildChar || '', id => activePresets().filter(p => p.charId === id).length)}
    ${S.buildChar && !shownPresets().length ? `<div class="empty-state">${CHAR[S.buildChar].name}のプリセットはまだありません。</div>` : ''}
    ${(() => { const mine = shownPresets().filter(p => !p.imported), got = shownPresets().filter(p => p.imported), row = p => { const x = rate(liveRuns().filter(r => r.presetId === p.id)); return `<button class="card preset-card pc2" data-act="editPreset" data-v="${p.id}">
      <span class="title pub-title pub-head"><span><span class="pub-who">${p.charId ? ico('char', p.charId) : ''}${(ls => ls.length ? `<span class="pub-fit">適性：</span><span class="pub-lords">${ls.map(id => ico('lord', id)).join('')}</span>` : '')(lordsOf(p))}</span>${p.neta ? '<span class="badge neta">ネタ</span>' : ''}${p.public ? '<span class="badge pub">公開中</span>' : ''}</span>${presetUnset(p) ? '<span class="unset-flag">設定が終わっていません</span>' : ''}</span>
      <span class="pub-name">${esc(presetName(p))}</span>
      <span class="pub-foot">${x.n ? `<span class="rate">勝率 ${pct(x.p)}（${x.w}/${x.n}）</span>` : '<span class="rate none">未使用</span>'}${p.createdAt ? `<small class="pub-date">${p.imported ? '取り込み' : '作成'} ${fmtWhen(p.createdAt)}</small>` : ''}</span></button>`; };  // 12/6 管理人：みんなのビルドと同じ形（1行目 夜渡りの絵と適性、2行目 名前、下に勝率と作成日）
      return (got.length ? `<div class="sub-head">マイプリセット<span>${mine.length}</span></div>` : '') + mine.map(row).join('')
        + (got.length ? `<div class="sub-head">取り込んだビルド<span>${got.length}</span></div>${got.map(row).join('')}` : ''); })()}
  </div>`;
}
// ---------- 敵（耐性・カット率・崩し値） ----------
// データ（src/data/enemies.js、約140KB）は「敵」タブを開いたときに初めて読み込む
let ENEMY_DATA = null;
const ENEMY_CATS = ['夜の王', '夜の強敵', 'フィールド', '拠点', '雑魚'];
const NEG_LABELS = ['標準', '斬撃', '打撃', '刺突', '魔力', '炎', '雷', '聖'];
const RES_LABELS = ['毒', '腐敗', '出血', '冷気', '睡眠', '発狂', '死'];
const PARTY_IDX = { solo: 0, duo: 1, trio: 2 };
const ENEMY_PAGE = 60;  // 一度に並べる数（多いと重くなるので「もっと見る」で増やす）
// 隠しコマンド：名前で探すに「ワサガキ」（ひらがな可）と入れたときだけ出る遊びの夜の王。敵データ（enemies.js）とは別に持つ
// アイコン・画像は tools/make_glibra.py で Images/Glibra.webp から作る
const SECRET_WORD = 'ワサガキ';
const SECRET_ENEMY = [0, 'ゲーミングリブラ', '', '', 'glibra', [0, 1, 2].map(() => Array(4).fill(999999999)),
  Array(8).fill(700000000), [13e9, 13e9, 13e9, 13e9, 13e9, -1e8, 13e9], Array(3).fill(20000000), null, null];
const SECRET_IMAGE = 'icons/secret/glibra.webp';
function loadEnemies() {
  if (S.enemy.loading) return;
  S.enemy.loading = true;
  // 読み込みに失敗したときだけ「読み込めませんでした」を出す（画面を作るときのエラーとは分ける）
  // やり直しのときは名前に印を付ける（一度失敗した読み込みを、ブラウザが覚えていて再び失敗するのを避ける）
  import(S.enemy.retry ? `../data/enemies.js?r=${S.enemy.retry}` : '../data/enemies.js').then(m => { ENEMY_DATA = m.ENEMIES; }, err => { console.error(err); S.enemy.loading = false; S.enemy.failed = true; })
    .then(() => render());
}
const fmtN = n => n == null ? '–' : n.toLocaleString('ja-JP');
const fmtR = (a, b) => a == null ? '–' : a === b ? fmtN(a) : `${fmtN(a)}〜${fmtN(b)}`;
const fmtPoise = p => p == null ? '–' : Array.isArray(p) ? `${p[0]}〜${p[1]}` : String(p);
function viewEnemies() {
  const E = S.enemy;
  if (!ENEMY_DATA) {
    if (!E.failed) loadEnemies();
    return `<div class="empty-state">${E.failed ? '読み込めませんでした。通信できる所で、もう一度読み込んでください。<br><button class="ghost small" data-act="enemyRetry" style="margin-top:8px">もう一度読み込む</button>' : '敵のデータを読み込んでいます…'}</div>`;
  }
  const q = E.q.trim();
  const p = PARTY_IDX[E.party] ?? 0;
  const chip = (act, v, label, on) => `<button class="chip small" data-act="${act}" data-v="${v}" ${pressed(on)}>${label}</button>`;
  const all = ENEMY_DATA.map((e, i) => [e, i]);
  // どの種類も「まとめた1行 → 開くと切り替えスイッチ・小さなボタン → 詳しい数値」の形
  const group = g => {
    const open = E.open === `g:${g.key}`;
    const head = `<button class="enemy-head" data-act="enemyOpen" data-v="g:${esc(g.key)}" aria-expanded="${open}">
      <span class="enemy-name">${g.icon ? ico('lord', g.icon) : ''}<span><b>${esc(g.title)}</b>${g.sub ? `<small>${esc(g.sub)}</small>` : ''}</span></span><span class="chev"></span></button>`;
    if (!open) return `<div class="enemy">${head}</div>`;
    const modes = g.modes.filter(m => g.items.some(m.test));
    const mode = modes.find(m => m.id === E.mode) || modes[0];
    const inMode = g.items.filter(mode.test);
    // 最初に選ぶもの：見出しと同じ名前の「通常／常夜」→「合計HP」→ 同じ名前の「第1形態」→ ほかの通常 → 先頭
    const plain = ([e]) => !e[2] || e[2] === '常夜' || e[2] === '災域';
    const own = x => x[0][1] === g.title, first = ([e]) => e[2].includes('第1形態');
    const sel = inMode.find(([, i]) => i === E.sub) || inMode.find(x => own(x) && plain(x)) || inMode.find(([e]) => e[2] === '合計HP')
      || inMode.find(x => own(x) && first(x)) || inMode.find(plain) || inMode.find(first) || inMode[0];
    // 名前も場所も同じで数値だけ少し違う個体は、1つのボタンにまとめる（違う数値は「84〜112」のように幅で出す）
    const byLabel = new Map();
    inMode.forEach(x => { const l = g.label(x[0], mode); (byLabel.get(l) || byLabel.set(l, []).get(l)).push(x); });
    const uniq = [...byLabel.values()].map(xs => xs.length === 1 ? xs[0] : [mergeRows(xs.map(x => x[0])), xs[0][1], xs]);
    const labels = [...byLabel.keys()];
    const selU = uniq.find(u => u[1] === sel[1] || (u[2] || []).some(x => x[1] === sel[1])) || uniq[0];
    return `<div class="enemy open">${head}
      <div class="lord-body">
        ${modes.length > 1 ? `<div class="seg mode-seg">${modes.map(m => `<button data-act="enemyMode" data-v="${m.id}" ${pressed(m === mode)}>${m.label}</button>`).join('')}</div>` : ''}
        ${uniq.length > 1 ? `<div class="chips">${uniq.map((x, k) => `<button class="chip small" data-act="enemySub" data-v="${x[1]}" ${pressed(x === selU)}>${esc(labels[k])}</button>`).join('')}</div>` : ''}
      </div>${enemyDetail(selU[0], p, !!selU[2])}</div>`;
  };
  // 見出し（タップで中身を開閉する）
  const sec = (id, cls, title, list, note = '') => {
    const closed = !!E.closed[id];
    return `<div class="field-sec ${cls} ${closed ? 'closed' : ''}">
      <button class="sec-toggle" data-act="enemySec" data-v="${id}" aria-expanded="${!closed}"><span>${title}</span><small>${list.length}</small><span class="chev"></span></button>
      ${closed ? '' : note + (list.length ? `<div class="enemy-list">${list.map(group).join('')}</div>` : '')}</div>`;
  };
  // 名前で探す：ひらがなでもカタカナでも見つかる。同じ名前はまとめて1行にし、中で種類・場所を選ぶ
  if (q) {
    const key = toKata(q.toLowerCase());
    const hits = key === SECRET_WORD ? [[SECRET_ENEMY, -1]]
      : all.filter(([e]) => toKata((e[1] + e[2] + e[3] + (e[9] || '')).toLowerCase()).includes(key));
    const groups = searchGroups(hits);
    const shown = groups.slice(0, E.limit);
    return enemyPage(`${shown.length ? `<div class="enemy-list">${shown.map(group).join('')}</div>` : `<div class="empty-state">見つかりませんでした</div>`}
      ${groups.length > shown.length ? `<button class="more-btn" data-act="enemyMore">もっと見る（残り${groups.length - shown.length}件）</button>` : ''}`, chip, q, groups);
  }
  // 場所などで行を先に分けてから、名前ごとにまとめる（同じ敵が複数の場所にいることがあるため）
  const rowsOf = test => enemyGroups(E.cat, all.filter(([e]) => e[0] === E.cat && test(e)));
  const groups = rowsOf(() => true);
  if (E.cat === 1) {  // 夜の強敵：1日目と2日目に分ける。夜の王で絞り込むと、その王の遠征に出るものだけ
    const pools = Object.values(NIGHT_BOSSES).filter(Boolean);
    const pick = day => new Set(E.lord && NIGHT_BOSSES[E.lord] ? NIGHT_BOSSES[E.lord][day] : pools.flatMap(x => x[day]));
    const d1 = pick('d1'), d2 = pick('d2');
    const missing = day => [...(day === 'd1' ? d1 : d2)].filter(n => !groups.some(g => g.key === n));
    const dlcNote = day => E.lord && missing(day).length ? `<p class="hint dlc-note">DLCの敵のためデータなし：${missing(day).map(esc).join('、')}</p>` : '';
    const rest = groups.filter(g => !d1.has(g.key) && !d2.has(g.key));
    return enemyPage(sec('n-d1', 'day1', '1日目の夜', groups.filter(g => d1.has(g.key)), dlcNote('d1'))
      + sec('n-d2', 'day2', '2日目の夜', groups.filter(g => d2.has(g.key)), dlcNote('d2'))
      + (E.lord || !rest.length ? '' : sec('n-rest', 'rest', 'その他', rest)), chip, q, groups);
  }
  // フィールド・拠点・雑魚：敵データに書いた見出し（e[12]、tools/make_enemies.py で決める）ごとに分ける。
  // 同じ敵が2つの見出しに入っていれば、どちらにも出す。フィールドは種類、拠点は型で絞り込める
  if (E.cat >= 2) {
    const inCat = all.filter(([e]) => inHead(e, E.cat));
    const pick = E.cat === 2 ? E.field : E.cat === 3 ? E.base : E.mob;
    const secOf = h => {
      const id = `${E.cat}-${h}`;
      const list = enemyGroups(E.cat, inCat.filter(([e]) => inHead(e, E.cat, h))).map(g => ({ ...g, key: `${id}|${g.key}` }));
      return sec(`h-${id}`, headClass(E.cat, h), h, list);
    };
    return enemyPage(headsOf(E.cat).filter(h => !pick || h === pick).map(secOf).join(''), chip, q, groups);
  }
  return enemyPage(`<div class="enemy-list">${groups.map(group).join('')}</div>`, chip, q, groups);  // 夜の王
}
// 数値だけ少し違う個体をまとめた1件を作る。違う数値は [最小, 最大]（耐性で「無効」が混ざるときは [最小, null]）
function mergeRows(es) {
  const span = vals => { const nums = vals.filter(v => v != null); const hasNull = nums.length < vals.length;
    if (!nums.length) return null; const lo = Math.min(...nums), hi = Math.max(...nums);
    return hasNull ? [lo, null] : lo === hi ? lo : [lo, hi]; };
  const flat = v => v == null ? [] : Array.isArray(v) ? v : [v];
  const m = [...es[0]];
  m[5] = [0, 1, 2].map(p => { const hs = es.map(e => e[5][p]).filter(h => h[0] != null);
    return hs.length ? [Math.min(...hs.map(h => h[0])), Math.max(...hs.map(h => h[1])), Math.min(...hs.map(h => h[2])), Math.max(...hs.map(h => h[3]))] : es[0][5][p]; });
  m[6] = es[0][6].map((_, i) => { const v = span(es.map(e => e[6][i])); return Array.isArray(v) && v[1] == null ? v[0] : v; });
  m[7] = es[0][7].map((_, i) => span(es.map(e => e[7][i])));
  m[8] = [0, 1, 2].map(p => { const vs = es.flatMap(e => flat(e[8][p])); if (!vs.length) return null;
    const lo = Math.min(...vs), hi = Math.max(...vs); return lo === hi ? lo : [lo, hi]; });
  return m;
}
// フィールド・拠点・雑魚の見出しの並び順（ここにない見出しは後ろに並ぶ）。雑魚の種類は tools/enemy_kinds.py の KINDS と同じ
const HEAD_ORDER = {
  2: ['通常', '恐るべき強敵', '封牢', '山嶺', '火口', '腐れ森', 'ノクラテオ', '大空洞', '坑道', 'その他'],
  3: ['大教会', '大野営地', '大遺跡', '小砦', '砦(屋上)', '砦(地下)', 'その他'],
  4: ['人間（兵士・騎士）', '人間（その他）', '亜人・異形', '動物・生き物', 'アンデッド', '無機物', '砦', '火口', '山嶺', '腐れ森', 'ノクラテオ', '夜の侵入者', 'その他'],
};
// その敵が、このカテゴリ（と見出し）に入っているか
const inHead = (e, cat, h) => (e[12] || []).some(([c, x]) => c === cat && (h === undefined || x === h));
// そのカテゴリにある見出しを、決まった順に
function headsOf(cat) {
  const hs = [...new Set(ENEMY_DATA.flatMap(e => (e[12] || []).filter(([c]) => c === cat).map(([, h]) => h)))];
  const rank = h => { const i = HEAD_ORDER[cat].indexOf(h); return i < 0 ? HEAD_ORDER[cat].length - 0.5 : i; };
  return hs.sort((a, b) => rank(a) - rank(b));
}
// 見出しの色：フィールドの通常＝青、恐るべき強敵＝赤。拠点の砦は別の色
const headClass = (cat, h) => cat === 2 ? ({ 通常: 'normal', 恐るべき強敵: 'dread', 封牢: 'gaol' }[h] || 'rest') : cat === 3 ? (h.startsWith('砦(') ? 'roof' : 'base') : 'mob';
// ひらがなをカタカナにそろえる（検索用）
// 半角カナ・全角英数・空白の違いもそろえる（例：ｶﾞｰｺﾞｲﾙ、「夜の 獣」でも見つかる）
const toKata = s => s.normalize('NFKC').replace(/\s+/g, '').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
const jaSort = new Intl.Collator('ja');
const byKey = (rows, keyOf) => [...rows.reduce((m, x) => { const k = keyOf(x[0]); (m.get(k) || m.set(k, []).get(k)).push(x); return m; }, new Map())];
const baseName = name => name.replace(/[(（].*[)）]$/, '');
// 名前の違い（見出しと同じなら空、見出しの続きならその部分だけ）と場所を「・」でつなぐ。場所が名前に含まれるときは省く
const shortName = (name, title, drop) => name === title ? '' : (name.startsWith(title) ? name.slice(title.length).replace(/^[(（]|[)）]$/g, '') : name).replace(drop, '').replace(/^・|・$/g, '');
const labelOf = (title, dropScene, dropName = /$^/, fallbackName = false) => (e, mode) => {
  const who = shortName(e[1], title, dropName);
  const scene = e[2].replace(dropScene, '').replace(/^・|・$/g, '');
  return [who, scene && e[1].includes(scene) ? '' : scene].filter(Boolean).join('・') || (fallbackName ? e[1] : mode.label);
};
// 種類ごとのまとめ方。modes は開いたときの切り替えスイッチ（中身があるものだけ出す）、label は小さなボタンの文字
function enemyGroups(cat, rows) {
  if (cat === 0) {  // 夜の王：王ごと。通常／常夜
    const isEver = ([e]) => e[2].includes('常夜') || e[1] === '救いの旗手';
    return byKey(rows, e => e[4] || e[1]).map(([icon, items]) => {
      const named = items.filter(([e]) => LORD[icon] && e[1].includes(LORD[icon].name));
      const title = ((named.length ? named : items).find(([e]) => !e[2]) || (named.length ? named : items)[0])[0][1];
      return { key: icon, icon: LORD[icon] ? icon : null, title, items, label: labelOf(title, /^常夜・?/),
        modes: [{ id: 'normal', label: '通常', test: x => !isEver(x) }, { id: 'ever', label: '常夜', test: isEver }] };
    });
  }
  if (cat === 1) {  // 夜の強敵：戦いごと。本体／前哨戦。ボタンの文字が空になるときは敵の名前（例：無名の王）
    return byKey(rows, e => e[9]).map(([fight, items]) => ({ key: fight, title: fight, items, label: labelOf(fight, /.*戦$|^ティビアの呼び舟の/, /$^/, true),
      modes: [{ id: 'b', label: '夜の強敵', test: ([e]) => e[10] === 'b' }, { id: 'p', label: '前哨戦', test: ([e]) => e[10] === 'p' }] }))
      .sort((a, b) => (a.key === 'その他の前哨戦') - (b.key === 'その他の前哨戦'));
  }
  // フィールド・拠点・雑魚：名前ごと（武器などの違いはまとめる）。通常／災域（拠点の敵が強化される状態）。名前の五十音順
  const isShift = ([e]) => /災域/.test(e[1]) || e[2].includes('災域');
  return byKey(rows, e => baseName(e[1])).map(([title, items]) => ({ key: title, title, items, label: labelOf(title, /災域・?|・?災域/, /災域・?|・?災域/),
    modes: [{ id: 'normal', label: '通常', test: x => !isShift(x) }, { id: 'shift', label: '災域', test: isShift }] }))
    .sort((a, b) => jaSort.compare(a.title, b.title));
}
// 検索結果：同じ名前を1行にまとめ、中のボタンで「種類・場所」を選ぶ
function searchGroups(rows) {
  return byKey(rows, e => e[0] === 0 && e[4] ? 'lord:' + e[4] : baseName(e[1])).map(([key, items]) => {
    const lord = key.startsWith('lord:') ? key.slice(5) : null;
    const title = lord ? (items.find(([e]) => LORD[lord] && e[1].includes(LORD[lord].name)) || items[0])[0][1] : key;
    const cats = [...new Set(items.flatMap(([e]) => e[12]?.length ? e[12].map(([c]) => ENEMY_CATS[c]) : [ENEMY_CATS[e[0]]]))];
    return { key: 'q:' + key, title, icon: lord, sub: cats.join('・'), items,
      label: (e) => [cats.length > 1 ? ENEMY_CATS[e[0]] : '', shortName(e[1], title, /$^/), e[2]].filter(Boolean).join('・') || '通常',
      modes: [{ id: 'all', label: '', test: () => true }] };
  }).sort((a, b) => jaSort.compare(a.title, b.title));
}
function enemyPage(body, chip, q, list) {
  const E = S.enemy;
  return `<div class="stack-lg">
    <p class="hint data-src">数値は参考値です（Ver 1.02.3時点の有志の解析・DLC未対応）。${E.depth ? `深度${E.depth}の体力は、有志データ（非公式）の倍率で計算しています。` : ''}</p>
    <div class="enemy-tools">
      <input type="search" id="enemy-q" data-enemyq value="${esc(E.q)}" placeholder="名前で探す（例：ガーゴイル）" enterkeyhint="search">
      ${q ? '' : `<div class="cat-tabs">${ENEMY_CATS.map((c, i) => chip('enemyCat', i, c, E.cat === i)).join('')}</div>`}
      <div class="filter-row">
        ${E.partyOpen
          ? `<div class="party-row"><span class="flag-label">人数</span>${[['solo', 'ソロ'], ['duo', 'デュオ'], ['trio', 'トリオ']].map(([v, l]) => chip('enemyParty', v, l, E.party === v)).join('')}</div>`
          : `<button class="party-toggle" data-act="enemyPartyOpen">人数：<b>${{ solo: 'ソロ', duo: 'デュオ', trio: 'トリオ' }[E.party]}</b><span class="chev"></span></button>`}
        ${E.depthOpen
          ? `<div class="party-row"><span class="flag-label">深度</span>${[0, 1, 2, 3, 4, 5].map(n => chip('enemyDepth', n, n ? n : '浅き夜', E.depth === n)).join('')}</div>`
          : `<button class="party-toggle" data-act="enemyDepthOpen">深度：<b>${E.depth ? E.depth : '浅き夜'}</b><span class="chev"></span></button>`}
        ${!q && E.cat === 4 && !E.mobOpen ? `<button class="party-toggle" data-act="enemyMobOpen">種類：<b>${E.mob || 'すべて'}</b><span class="chev"></span></button>` : ''}
        ${!q && E.cat === 2 && !E.fieldOpen ? `<button class="party-toggle" data-act="enemyFieldOpen">種類：<b>${E.field || 'すべて'}</b><span class="chev"></span></button>` : ''}
        ${!q && E.cat === 3 && !E.baseOpen ? `<button class="party-toggle" data-act="enemyBaseOpen">拠点：<b>${E.base || 'すべて'}</b><span class="chev"></span></button>` : ''}
        ${!q && E.cat === 1 && !E.lordOpen ? `<button class="party-toggle" data-act="enemyLordOpen">夜の王：<b>${E.lord ? ico('lord', E.lord) + LORD[E.lord].name : 'すべて'}</b><span class="chev"></span></button>` : ''}
      </div>
      ${!q && E.cat === 4 && E.mobOpen ? `<div class="chips lord-filter">${['', ...headsOf(4)].map(t => chip('enemyMob', t, t || 'すべて', E.mob === t)).join('')}</div>` : ''}
      ${!q && E.cat === 2 && E.fieldOpen ? `<div class="chips lord-filter">${['', ...headsOf(2)].map(t => chip('enemyField', t, t || 'すべて', E.field === t)).join('')}</div>` : ''}
      ${!q && E.cat === 3 && E.baseOpen ? `<div class="chips lord-filter">${chip('enemyBase', '', 'すべて', !E.base)}${headsOf(3).map(t => chip('enemyBase', t, t, E.base === t)).join('')}</div>` : ''}
      ${!q && E.cat === 1 && E.lordOpen ? `<div class="chips lord-filter">${chip('enemyLord', '', 'すべて', !E.lord)}${LORDS.map(l => chip('enemyLord', l.id, ico('lord', l.id) + l.name, E.lord === l.id)).join('')}</div>` : ''}
    </div>
    ${q ? `<p class="hint">「${esc(q)}」の検索結果：${list.length}件</p>` : ''}
    ${body}
    <div class="hint source-note"><p>「Elden Ring Nightreign - PvE Stats（Calibrations Ver 1.02.3）」を参照。DLC未対応。更新をお待ちください。</p>
      <p>HPや崩し値の数値は不正確の可能性があります。参考程度としてください。</p>
      <p>数値や名前の誤りは<button class="link-btn" data-act="reportOpen">こちら</button>からお知らせください。</p></div>
  </div>`;
}
// 色分け（数値の色だけ変える）
// カット率：マイナス＝緑（弱点）、+1〜40%＝黄、41%以上＝赤、0%は白
const negTone = v => v == null || v === 0 ? '' : v < 0 ? 'good' : v <= 40 ? 'mid' : 'bad';
// 状態異常の耐性：154未満＝緑、154〜251＝黄、252〜539＝オレンジ、540以上＝赤、無効＝灰
const resTone = v => v == null ? 'immune' : v < 154 ? 'good' : v < 252 ? 'mid' : v < 540 ? 'orange' : 'bad';
// 1億以上のちょうどの数は「7億」のように短く書く（隠しの夜の王用。普通の敵の数値はそのまま）
const oku = v => typeof v === 'number' && Math.abs(v) >= 1e8 && v % 1e8 === 0 ? `${v / 1e8}億` : v;
// 深き夜の深度ごとの体力の増え方（％。12/2 ユーザーの判断で、有志データとして載せる。出典：有志のスプレッドシート「Nightreign Stuff」の深き夜の表。非公式）
// mob＝雑魚、boss＝フィールドボス・拠点のボス・城の精鋭、great＝恐るべき強敵・封牢・夜の侵入者、d1・d2＝1夜目・2夜目のボス、lord＝夜の王
const DEPTH_HP = { mob: [35, 43, 53, 72, 80], boss: [30, 38, 47, 65, 73], great: [20, 27, 35, 52, 60], d1: [35, 51, 70, 111, 133], d2: [30, 46, 64, 103, 125], lord: [25, 40, 57, 95, 116] };
const hpTier = e => e[0] === 0 ? 'lord' : e[0] === 1 ? 'd1' : e[0] === 4 ? ((e[12] || []).some(h => h[1] === '夜の侵入者') ? 'great' : 'mob')
  : e[0] === 2 && (e[12] || []).some(h => h[1] === '封牢' || h[1] === '恐るべき強敵') ? 'great' : 'boss';
const depthPct = (tier, d) => d ? DEPTH_HP[tier][d - 1] : 0;
const depthHp = (v, pct) => v == null || !pct ? v : Math.round(v * (100 + pct) / 100);
function enemyDetail(e, p, merged = false) {
  const [, , , , , hp0, neg, res, poise] = e;
  // 深度を選んでいれば、体力に深度の倍率をかける（夜の強敵は、1日目に1夜目・2日目に2夜目の倍率）
  const dd = S.enemy.depth || 0, t = hpTier(e), pa = depthPct(t, dd), pb = depthPct(t === 'd1' ? 'd2' : t, dd);
  const h = hp0[p].map((v, i) => depthHp(v, i < 2 ? pa : pb));
  const dNote = dd ? `<small class="depth-pct">深度${dd}：${pa === pb || e[0] === 0 ? `+${pa}%` : `1日目 +${pa}%／2日目 +${pb}%`}</small>` : '';
  const secret = e === SECRET_ENEMY;
  // カット率：マイナスは弱点（よく効く）、高いほど効きにくい
  const negCell = (v, i) => { const lo = Array.isArray(v) ? v[0] : v;
    return `<div class="stat ${negTone(lo)}"><span>${NEG_LABELS[i]}</span><b>${v == null ? '–' : Array.isArray(v) ? `${v[0]}〜${v[1]}%` : oku(v) + '%'}</b></div>`; };
  // 状態異常耐性：低いほど早くかかる。null は無効
  const resCell = (v, i) => { const lo = Array.isArray(v) ? v[0] : v;
    return `<div class="stat ${resTone(lo)}"><span>${RES_LABELS[i]}</span><b>${v == null ? '無効' : Array.isArray(v) ? `${v[0]}〜${v[1] == null ? '無効' : v[1]}` : oku(v)}</b></div>`; };
  return `<div class="enemy-detail">
    <div class="enemy-kv"><span>HP</span><b>${e[0] === 0 ? fmtR(h[0], h[1]) : `1日目 ${fmtR(h[0], h[1])}${h[2] != null && (h[2] !== h[0] || h[3] !== h[1]) ? `／2日目 ${fmtR(h[2], h[3])}` : ''}`}${dNote}</b></div>
    <div class="enemy-kv"><span>崩し値</span><b>${poise[p] == null ? '<span class="unknown">不明（データなし）</span>' : fmtPoise(poise[p])}</b></div>
    <div class="label">カット率<span class="hint">低いほど通りやすい（マイナスは弱点）</span></div>
    <div class="stat-grid g4">${neg.map(negCell).join('')}</div>
    <div class="label">状態異常の耐性<span class="hint">低いほどかかりやすい</span></div>
    <div class="stat-grid g4">${res.map(resCell).join('')}</div>
    ${secret ? '<button class="secret-img-btn" data-act="secretImage">画像を見る</button>' : ''}
    ${merged ? '<p class="hint merged-note">同じ名前・場所で数値が少し違う個体をまとめています。違う数値は「〜」の幅で表示しています。</p>' : ''}</div>`;
}

// タップで開閉する行。値が決まっていれば右側に表示する
// info：見出しの横に「!」を付け、押すとその説明を開いた中の一番上に出す（S.edit.info[key]）
function disc(key, label, value, body, disabled = false, defOpen = false, info = '') {
  const open = !disabled && (S.edit.open[key] ?? defOpen), showInfo = !!(S.edit.info || {})[key];
  return `<div class="disc ${open ? 'open' : ''}">
    <button class="disc-head" data-act="disc" data-v="${key}" data-open="${open}" aria-expanded="${open}" ${disabled ? 'disabled' : ''}>
      <span class="k">${label}${info ? `<span class="info-btn" role="button" tabindex="0" data-act="discInfo" data-v="${key}" aria-label="${label}の説明" aria-expanded="${showInfo}">!</span>` : ''}</span><span class="v ${value.set ? 'set' : ''}">${value.html}</span><span class="chev"></span></button>
    ${open ? `<div class="disc-body">${info && showInfo ? `<p class="hint info-text">${info}</p>` : ''}${body}</div>` : ''}</div>`;
}
// ビルドの合計（HP・FP・能力値・攻撃力の倍率）：中身は buildsum.js。初めて出すときに読み込む（ダメージ計算と同じデータを使うので）
let BSUM = null, bsumLoading = false;
// 狙い（12/8 おたより）：武器だけでなく魔術・祈祷・戦技も、4つまで。weaponName に「／」でつないで入れる（名前に「／」を含むものはない）
const TARGET_MAX = 4, TARGET_SEP = '／';
const targetsOf = p => String(p?.weaponName || '').split(TARGET_SEP).filter(Boolean);
const targetText = p => targetsOf(p).join('・');
let SPL = null;  // 狙いの候補の魔術・祈祷・戦技（[名前, 分類]）。狙いを選ぶ画面を初めて開いたときに読み込む
const loadSpl = () => { if (SPL) return; SPL = [];
  Promise.all(['dex_sorceries', 'dex_incantations', 'dex_skills'].map(f => import(`../data/${f}.js`))).then(([a, b, c]) => {
    SPL = [...a.ROWS.map(r => [r[0], '魔術']), ...b.ROWS.map(r => [r[0], '祈祷']), ...c.ROWS.map(r => [r[1], '戦技'])]; renderSheet(); }, () => { SPL = null; }); };
let WPN = null, wpnLoading = false;  // 狙いの武器の候補（図鑑の武器。初めて編集画面を開いたときに読み込む）
function sumCard(p) {
  if (!p?.charId || !Array.isArray(p.normal) || !Array.isArray(p.deep)) return '';  // 遺物がなくても出す（12/6 管理人：夜渡りだけの値も見たい）
  if (!BSUM && !bsumLoading) { bsumLoading = true; import('./buildsum.js').then(m => { BSUM = m; render(); }, err => { console.error(err); bsumLoading = false; }); }
  const r = BSUM?.buildSum(p, { ALL_EFF, FAM, SPECIAL, NAME_N, charName: CHAR[p.charId]?.name });
  if (!S.edit) return r ? `<div class="relic-detail"><button class="label rd-fold" data-act="rdFold" aria-expanded="false">ビルドステータス<span class="chev" aria-hidden="true"></span></button><div class="rd-rows" hidden>${r.html}</div></div>` : '';  // 12/6：みんなのビルドでは、たたんだ見出しで  // 取り込む前の画面（みんなのビルド・共有リンク）では畳まずに出す
  return disc('sum', 'ビルドステータス', r ? { html: '', set: true } : { html: '<span class="txt">計算中…</span>', set: false },  // 畳んだときの HP・FP は出さない（12/6 管理人）
    r ? r.html : '<p class="hint">計算中…</p>', false, false, BSUM ? BSUM.BUILD_SUM_INFO : '');
}
function editPreset() {
  const p = S.edit.data;
  const fv = fitVessel(p);
  p.vesselId = fv?.id || null;  // 献器は遺物の色から自動で決める
  const imp = !!presetById(p.id)?.imported;
  // 遺物の枠。効果は1行ずつ並べ、右端の×で、その効果だけをすぐ消せる（読み取りの間違いを直しやすく）
  const slot = (kind, i) => {
    const r = p[kind][i];
    const folded = !!(S.edit.fold || {})[kind + i];
    const head = `<button class="slot-btn ${r ? 'filled' : ''}" ${r ? `data-act="relicFold" data-v="${kind}${i}" aria-expanded="${!folded}"` : `data-act="openSlot" data-k="${kind}" data-v="${i}"`}>
      <span class="slot-color ${kind === 'deep' ? 'deep' : ''} ${r ? 'c-' + r.color : 'c-none'}"></span>
      ${r ? `<span class="rname"><span>${relicName(r)}${r.check ? '<span class="badge check">要確認</span>' : ''}</span></span><span class="chev relic-chev" aria-hidden="true"></span>` : `<span class="empty">空き（タップして遺物を入れる）</span>`}</button>`;
    if (!r) return head;
    const x = (j, w, label) => `<button class="eff-x" data-act="effX" data-k="${kind}" data-i="${i}" data-j="${j}" data-w="${w}" aria-label="${esc(label)}を消す">×</button>`;
    const line = (text, xBtn, cls = '') => `<li class="${cls}"><button class="eff-txt" data-act="openSlot" data-k="${kind}" data-v="${i}">${esc(text)}</button>${xBtn}</li>`;
    // 夜の王の遺物・固有遺物は効果が決まっているので、遺物の名前の右に「遺物ごと外す×」を1つだけ付ける
    const lines = r.special
      ? SPECIAL[r.special].effects.map(e => line(e, '')).join('')
      : r.effects.map((e, j) => !e ? '' : line(ALL_EFF[e]?.name ?? '', x(j, 'eff', ALL_EFF[e]?.name ?? '効果'))
        + (r.demerits?.[j] ? line(`↳ ${ALL_EFF[r.demerits[j]]?.name ?? ''}`, x(j, 'dem', ALL_EFF[r.demerits[j]]?.name ?? 'デメリット'), 'dem') : '')).join('');
    // 取り込んだビルドは、遺物ごとに「持っている」の印を付けられる（12/4 おたより：集めるときの目印）
    const got = imp ? `<button class="got-btn" data-act="eGot" data-k="${kind}" data-v="${i}" aria-pressed="${!!r.got}" aria-label="${r.got ? '持っている（押すと外す）' : '持っている印を付ける'}">${r.got ? '☑' : '☐'}</button>` : '';
    return `<div class="relic-box ${folded ? 'folded' : ''}"><div class="relic-head">${head}${r.special ? x(0, 'relic', SPECIAL[r.special].name) : ''}${got}</div>${folded ? '' : `<ul class="eff-lines">${lines || `<li class="none"><button class="eff-txt" data-act="openSlot" data-k="${kind}" data-v="${i}">効果未登録（タップして入れる）</button></li>`}</ul>`}</div>`;
  };
  // スクショから読み取る（表・深層を1枚ずつ）
  const scanBtn = (kind, label) => S.edit.scanning === kind
    ? `<span class="ghost scan-btn busy">${label}を読み取り中…</span>`
    : `<label class="ghost scan-btn ${p.charId && !S.edit.scanning ? '' : 'disabled'}">${label}のスクショ<input type="file" accept="image/*" data-scan="${kind}" hidden ${p.charId && !S.edit.scanning ? '' : 'disabled'}></label>`;
  // 画像から読み取る：遺物の欄の中の一番上（12/6 管理人：遺物を押したら、画像から読み取る／表の遺物／深層の遺物が出る）
  const scanBody = `<div class="scan-body">
    <div class="scan-btns">${scanBtn('normal', '表')}${scanBtn('deep', '深層')}</div>
    ${S.edit.pasted && !S.edit.scanning ? `<div class="scan-paste"><span>貼り付けた画像を読み取る</span><div class="scan-btns"><button class="ghost scan-btn" data-act="scanPaste" data-v="normal">表として</button><button class="ghost scan-btn" data-act="scanPaste" data-v="deep">深層として</button></div></div>` : ''}
    ${p.charId ? '' : '<p class="hint">先に夜渡りを選んでください。</p>'}
    ${S.edit.scanHow ? `<p class="hint">ゲームの「遺物儀式」画面のスクショを、表（スロット1〜3を選んだ画面）と深層（スロット4〜6を選んだ画面）で1枚ずつ選ぶと、遺物を自動で入れます。パソコンでは、コピーしたスクショを Ctrl+V で貼り付けても読み取れます。</p>
    <p class="hint scan-note">※ 端末の中で文字を読み取るので、とくに「＋」のあとの数字は間違っていることがあります。読み取ったあとは、ゲームの画面と見比べて確かめてください。</p>` : ''}</div>`;  // 説明は「使い方」を押したときだけ
  // ビルドコンセプト（12/6 管理人の草案）：型・メイン武器種（いくつでも）・狙いの武器・欲しい付帯を1つの欄に。型と武器種はプルダウン
  const fav = favWeapons(p), wts = weaponTypesOf(p);
  const st = STYLES.find(x => x.id === p.style);
  const specList = st?.needSpec === 'sorc' ? SPEC_SORC : st?.needSpec === 'inc' ? SPEC_INC : null;
  const styleOpts = `<option value="">未設定</option>` + [['melee', '近接'], ['sorc', '魔術'], ['inc', '祈祷'], ['bow', '遠距離'], ['hybrid', '複合'], ['support', 'サポート']].map(([g, l]) => `<optgroup label="${l}">${STYLES.filter(x => x.group === g).map(x => `<option value="${x.id}" ${p.style === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</optgroup>`).join('');
  const ws = (p.wants || []).filter(n => BUFF_NAMES.has(n));
  if (!WPN && !wpnLoading) { wpnLoading = true; import('../data/dex_weapons.js').then(m => { WPN = m.ROWS; render(); }, () => { wpnLoading = false; }); }
  const conceptBody = `<label class="label" for="e-style">型</label>
      <select id="e-style" class="e-select" data-esel="style">${styleOpts}</select>
      ${st?.old ? `<p class="hint">前の分け方の「${st.name}」になっています。選び直してください。</p>` : ''}
      ${specList ? `<div class="label">何特化？（必ず1つ以上。複数選べます）</div><div class="chips">${specList.map(x => `<button class="chip small" data-act="eSpec" data-v="${x}" ${pressed((p.spec || []).includes(x))}>${x}</button>`).join('')}</div>` : ''}
      <label class="label" for="e-wtype">メイン武器種（いくつでも）</label>
      ${wts.length ? `<div class="chips">${wts.map(x => `<button class="chip small" data-act="eWtypeDel" data-v="${x}" aria-label="${x}を外す">${x} ×</button>`).join('')}</div>` : ''}
      <select id="e-wtype" class="e-select" data-esel="wtype"><option value="">${wts.length ? '＋ 武器種を足す' : fav.length ? `選ばなければ得意武器（${esc(fav.join('・'))}）` : '選ぶ'}</option>${WEAPON_TYPES.filter(x => !wts.includes(x)).map(x => `<option value="${x}">${x}${fav.includes(x) ? '（得意）' : ''}</option>`).join('')}</select>
      <div class="label">狙いの武器・スペル・戦技（${TARGET_MAX}つまで）</div>
      ${targetsOf(p).length ? `<div class="chips">${targetsOf(p).map(n => `<button class="chip small" data-act="eWpnDel" data-v="${esc(n)}" aria-label="${esc(n)}を外す">${esc(n)} ×</button>`).join('')}</div>` : ''}
      <button class="ghost small" data-act="wpnOpen">${targetsOf(p).length ? `選ぶ（${targetsOf(p).length}/${TARGET_MAX}）` : '選ぶ'}</button>
      <div class="label">欲しい付帯（${WANT_MAX}個まで）</div>
      ${ws.length ? `<div class="chips want-chips">${ws.map(n => `<button class="chip small" data-act="wantDel" data-v="${esc(n)}" aria-label="${esc(n)}を外す">${esc(n)} ×</button>`).join('')}</div>` : ''}
      <button class="ghost small" data-act="wantOpen">付帯効果を選ぶ${ws.length ? `（${ws.length}/${WANT_MAX}）` : ''}</button>`;
  // 畳んだときのまとめ（12/6 管理人）：近接・魔術・祈祷・遠距離の大分類は出さない。魔術・祈祷は特化（何特化か）だけ
  const conceptName = [st && !st.old ? (st.group === 'sorc' || st.group === 'inc' ? (p.spec || []).join('/') : st.short) : '', p.weaponName ? '' : wts.join('・'), targetText(p)].filter(Boolean).join('・');  // 狙いの武器があれば武器種は出さない
  const val = (txt, set) => ({ html: `<span class="txt">${esc(txt)}</span>`, set });
  // 遺物の枠：埋まっている数と色を、畳んだ行の右側に出す
  // 表の遺物・深層の遺物：見出しを1タップで隠す・出す（12/6 管理人）
  const relicSec = (kind, label, sub) => { const hide = !!(S.edit.secHide || {})[kind];
    return `<button class="label relic-sub relic-sec" data-act="relicSec" data-v="${kind}" aria-expanded="${!hide}">${label}${sub}<span class="slots">${relicDots(kind)}</span><span class="chev" aria-hidden="true"></span></button>${hide ? '' : `<div class="section">${[0, 1, 2].map(i => slot(kind, i)).join('')}</div>`}`; };
  const relicDots = kind => p[kind].map(r => `<span class="slot-dot ${kind === 'deep' ? 'deep' : ''} ${r ? 'c-' + r.color : ''}"></span>`).join('');
  const relicsValue = (() => { const n = k => p[k].filter(Boolean).length;
    return { html: `<span class="txt">表</span><span class="slots">${relicDots('normal')}</span><span class="txt">深層</span><span class="slots">${relicDots('deep')}</span>`, set: n('normal') + n('deep') > 0 }; })();
  const relicValue = kind => { const n = p[kind].filter(Boolean).length;
    return { html: `<span class="txt">${n}/3</span><span class="slots">${p[kind].map(r => `<span class="slot-dot ${kind === 'deep' ? 'deep' : ''} ${r ? 'c-' + r.color : ''}"></span>`).join('')}</span>`, set: n > 0 }; };
  const name = presetName(p);
  // 夜渡り・夜の王・プリセット名（12/6 管理人の草案で1つの欄に）：畳んだ見出しは「夜渡りの絵と名前・夜の王の絵」の下に「プリセット名」（はみ出す分は…）
  const ls = (p.lords || []).filter(id => LORD[id]), idOpen = S.edit.open.char ?? !p.charId;
  const idCard = `<div class="disc id-disc ${idOpen ? 'open' : ''}">
    <button class="disc-head id-head" data-act="disc" data-v="char" data-open="${idOpen}" aria-expanded="${idOpen}">
      <span class="id-main"><span class="id-top">${p.charId ? `${ico('char', p.charId)}<b>${CHAR[p.charId].name}</b>` : '<b class="id-none">夜渡りを選ぶ</b>'}${ls.length ? `<span class="id-fit">適性：</span><span class="lord-icons">${ls.map(id => ico('lord', id)).join('')}</span>` : ''}</span>
      <span class="id-name">${esc(name)}</span></span><span class="chev"></span></button>
    ${idOpen ? `<div class="disc-body">
      <label class="label" for="e-name">プリセット名（${NAME_MAX}文字まで）</label>
      <input type="text" id="e-name" data-edit="name" value="${p.nameAuto ? '' : esc(name.slice(0, NAME_MAX))}" placeholder="${esc(autoName(p))}" maxlength="${NAME_MAX}">
      <div class="label id-sub">夜渡り</div>
      <div class="char-pick">${CHARS.map(c => `<button class="char-pick-btn" data-act="eChar" data-v="${c.id}" ${pressed(p.charId === c.id)} aria-label="${c.name}" title="${c.name}">${ico('char', c.id)}</button>`).join('')}</div>
      <div class="label id-lord-label">夜の王を選択。汎用なら選択無し。</div>
      <div class="char-pick">${LORDS.map(l => `<button class="char-pick-btn" data-act="eLord" data-v="${l.id}" ${pressed(ls.includes(l.id))} aria-label="${l.name}" title="${l.name}">${ico('lord', l.id)}</button>`).join('')}</div>
      ${!ls.length && lordsInName(name).length ? `<p class="hint">選ばないときは、名前にある「${lordsInName(name).map(id => LORD[id].name).join('・')}」のビルドとして、みんなのビルドに出ます。</p>` : ''}
    </div>` : ''}</div>`;
  BAR = '';
  return `<div class="stack-lg">
    <div class="edit-top"><div class="page-title">${S.edit.isNew ? 'プリセットを作る' : 'プリセットを編集'}</div>
      <div class="edit-top-btns"><button class="ever-switch ${p.neta ? 'on' : ''}" data-act="eNeta" aria-pressed="${!!p.neta}" title="笑い・縛り・ロマン重視のビルドなら">ネタ</button><button class="ever-switch ${p.public ? 'on' : ''}" data-act="ePublic" aria-pressed="${!!p.public}" title="みんなのビルドに載せる">公開</button></div></div>
    ${idCard}
    ${disc('relics', '遺物', p.charId ? relicsValue : val('先に夜渡りを選ぶ', false), p.charId ? `<div class="label relic-sub scan-head">画像から読み取る<span class="scan-links"><button class="link-btn" data-act="scanHow" aria-expanded="${!!S.edit.scanHow}">使い方${S.edit.scanHow ? '（閉じる）' : ''}</button><button class="link-btn scan-sample" data-act="scanSample">📷 見本</button></span></div>${scanBody}
      ${relicSec('normal', '表の遺物', '')}${relicSec('deep', '深層の遺物', '<small>深き夜で使う</small>')}` : '', !p.charId, !!S.edit.isNew || !!S.edit.scanning || !!S.edit.pasted)}
    ${p.charId && [...p.normal, ...p.deep].some(Boolean) && !fv ? '<p class="hint vessel-note"><span class="bad">この色の組み合わせに適合する献器がありません。遺物を見直してください。</span></p>' : ''}
    ${disc('style', 'ビルドコンセプト', conceptName ? val(conceptName, true) : val('未設定', false), conceptBody, false, false, '統計に使用されます。もし可能なら目的とする武器種まで入れていただけると助かります。欲しい付帯は、取り込んだ人がどの付帯効果を狙えばいいか分かるようにするものです')}
    ${sumCard(p)}
    ${disc('memo', 'メモ', p.pubNote ? val(p.pubNote, true) : val('なし', false),  // 12/6 管理人：説明は見出しの「!」、入力欄は大きめ
      `<textarea id="e-pubnote" class="memo-box" data-edit="pubNote" maxlength="200" rows="5" aria-label="メモ（200文字まで）" placeholder="例：出血で押し切る近接ビルド。深度3くらいまで安定">${esc(p.pubNote || '')}</textarea>`,
      false, false, '右上の「公開」をオンにして保存すると、このメモもビルドと一緒に「みんなのビルド」に載ります（200文字まで）。作った人の名前などは出ません。不適切な言葉を含む名前・メモは公開できません。「ネタ」は、笑い・縛り・ロマン重視のビルドに付ける印です。')}
    <div class="edit-actions">
      <div class="edit-main"><button class="ghost" data-act="eCancel">キャンセル</button><button class="primary" data-act="eSave">保存する</button></div>
      ${S.edit.isNew ? '' : `<div class="edit-sub"><button class="ghost" data-act="eShare">共有する</button><button class="ghost" data-act="eImage">画像で保存</button><button class="ghost" data-act="eDup">複製する</button>${presetById(S.edit.data.id)?.imported ? '<button class="ghost" data-act="eMine">マイプリセットに移す</button>' : ''}<button class="ghost danger" data-act="eDel">${S.confirmDel === 'edit' ? 'もう一度で削除' : '削除する'}</button></div>`}
    </div>
  </div>`;
}
function editSlot() {
  const { k, i, data: r, existed, mode } = S.edit.slot;
  const slot = (kind, j) => {
    const e = r[kind][j] && ALL_EFF[r[kind][j]]; const dem = kind === 'demerits';
    const btn = `<button class="slot-btn ${dem ? 'demerit' : ''} ${e ? 'filled' : ''}" data-act="pickEff" data-k="${kind}" data-v="${j}">
      ${dem ? '<span class="n" style="color:var(--loss)">↳</span>' : `<span class="n">${j + 1}</span>`}${e ? `<span>${e.name}</span><span class="badge">${e.cat}</span>` : `<span class="empty">${dem ? 'デメリット（なければ空のまま）' : '効果を選ぶ'}</span>`}</button>`;
    return e ? `<div class="slot-x-row">${btn}<button class="eff-x" data-act="slotEffX" data-k="${kind}" data-v="${j}" aria-label="${esc(e.name)}を外す">×</button></div>` : btn;
  };
  const pairs = [];
  for (let j = 0; j < 3; j++) {
    const e = r.effects[j] && ALL_EFF[r.effects[j]];
    const dem = k === 'deep' && demeritAllowed(e) ? slot('demerits', j) : '';
    pairs.push(`<div class="pair">${slot('effects', j)}${dem}</div>`);
  }
  BAR = `<button class="ghost" data-act="eSlotCancel">戻る</button><button class="primary" data-act="eSlotSave">この遺物で決定</button>`;
  return `<div class="stack-lg">
    <div class="eyebrow">${esc(S.edit.data.name || 'プリセット')} ／ ${k === 'deep' ? '深層の遺物' : '表の遺物'}の${i + 1}枠目</div>
    ${r.special ? specialCard(r) : `
    <section class="card-sec slot-edit">
      <div class="relic-title"><span class="color-dot c-${r.color}"></span>${relicName(r)}</div>
      <div class="color-row">${COLORS.map(c => `<button class="chip small color-chip ${canColor(c.id) ? '' : 'ng'}" data-act="eColor" data-v="${c.id}" ${pressed(r.color === c.id)} ${canColor(c.id) ? '' : 'aria-disabled="true" title="適合がありません"'}><span class="color-dot c-${c.id}"></span>${c.word}</button>`).join('')}</div>
      <div class="section">${pairs.join('')}</div>
      ${isShopRelic(r) || shopPart(r) ? '' : (() => { const bad = [...new Set(['effects', 'demerits'].flatMap(kind => r[kind].map((id, j) => id && ALL_EFF[id] && effClash(FAM[ALL_EFF[id].fid], r[kind].filter((x, m) => m !== j))).filter(Boolean)))];  // 前に登録した組み合わせが決まりに合わないとき
        return bad.length ? `<p class="hint bad">⚠ ゲームでは1つの遺物に同時に付かない組み合わせです（${esc(bad.join('・'))}）</p>` : ''; })()}
    </section>`}
    ${existed ? `<div class="row-actions" style="justify-content:center"><button class="ghost danger" data-act="eSlotClear">この枠を空にする</button></div>` : ''}
  </div>`;
}
// プリセット名は、自分で付けなければ「（夜渡り）のビルド」になる（12/6 管理人：型を選ぶと名前に入る仕組みは廃止）
function autoName(p) {
  return p.charId ? `${CHAR[p.charId].name}のビルド` : '名前なしのビルド';
}
const presetName = p => (p.nameAuto || !p.name?.trim()) ? autoName(p) : p.name;
// 自分で付けるビルド名の上限（共有・公開でもこの長さで切る）
const NAME_MAX = 30;  // ビルド名の上限（自分のビルド一覧は2行まで折り返すので、スマホ幅でも30文字なら収まる）
// ビルドを見せるときの、名前の下の1行（12/6 管理人）：夜渡りの絵・メイン武器種（あれば）・狙いの武器（あれば）・魔術／祈祷の特化（あれば）
const buildSubLine = p => { const parts = [weaponTypesOf(p).join('・'), targetText(p), (p.spec || []).join('/')].filter(Boolean);
  return `${p.charId ? ico('char', p.charId) : ''}${esc(parts.join('・'))}`; };
function styleText(p) {
  const parts = [];
  if (p.style) parts.push(STYLES.find(x => x.id === p.style).name + ((p.spec || []).length ? `（${p.spec.join('・')}特化）` : ''));
  if (effWeapon(p)) parts.push(p.weaponName ? `${targetText(p)}（${effWeapon(p)}）` : effWeapon(p));
  return parts.join('・');
}
function specialCard(r) {
  const x = SPECIAL[r.special];
  return `<section class="card-sec">
    <div class="relic-title"><span class="color-dot c-${x.color}"></span>${x.name}</div>
    <ul class="eff-list">${x.effects.map(e => `<li>${esc(e)}</li>`).join('')}</ul>
    <button class="ghost" data-act="pickSpecial">別の遺物・効果にする</button></section>`;
}
function specialPicker(mode, sc, r) {
  const charId = S.edit.data.charId;
  const list = SPECIALS.filter(x => x.type === mode && (mode === 'lord' || x.who === charId || x.who === 'any'));
  const ok = list.filter(specialOk), ng = list.filter(x => !specialOk(x));
  const card = x => `<button class="card special ${r.special === x.id ? 'on' : ''}" data-act="eSpecial" data-v="${x.id}" ${pressed(r.special === x.id)}>
    <span class="title"><span style="display:flex;gap:8px;align-items:center"><span class="color-dot ${x.color ? 'c-' + x.color : 'c-any'}" style="width:14px;height:14px"></span>${x.name}</span>
    <span class="badge">${mode === 'lord' ? LORD[x.who].name : x.who === 'any' ? '共通' : CHAR[x.who].name}</span></span>
    <ul class="eff-list">${x.effects.map(e => `<li>${esc(e)}</li>`).join('')}</ul></button>`;
  return `<div class="section" style="gap:8px">
    ${ok.length ? ok.map(card).join('') : `<p class="hint">この枠の色に合う${mode === 'lord' ? '夜の王の' : '固有'}遺物はありません</p>`}
    ${ng.length ? `<p class="hint">色が合わないため装備できない：${ng.map(x => x.name).join('、')}</p>` : ''}
    <p class="hint">効果は固定なので、選ぶだけで登録できます。</p></div>`;
}
// ---------- sheets ----------
// 下から出る画面（使い方・データ・効果選択など）を開いている間は、後ろの画面を固定してスクロールさせない
let lockY = null;
function lockScroll(on) {
  const b = document.body;
  if (on && lockY === null) {
    lockY = window.scrollY;
    Object.assign(b.style, { position: 'fixed', top: `-${lockY}px`, left: '0', right: '0', width: '100%' });
  } else if (!on && lockY !== null) {
    const y = lockY; lockY = null;
    Object.assign(b.style, { position: '', top: '', left: '', right: '', width: '' });
    window.scrollTo(0, y);
  }
}
// 画面の一番上へ（後ろを固定している間は、閉じたときに一番上へ戻す）
function scrollTop() { if (lockY !== null) lockY = 0; else window.scrollTo(0, 0); }
// 遺物の編集を閉じて、プリセットの画面の「開く前にいた位置」へ戻す（一番上に戻らないように）。画面を描き直したあとに動かす
let pendingY = null;
function leaveSlot() { const y = S.edit.slotY ?? 0; S.edit.slot = null; if (lockY !== null) lockY = y; else pendingY = y; }
function renderSheet() {
  const el = document.getElementById('sheet'), keep = S.sheet?.type === 'import' && el.dataset.type === 'import' ? el.querySelector('.sheet-list')?.scrollTop : null;
  renderSheetInner();
  if (keep != null) { const l = el.querySelector('.sheet-list'); if (l) l.scrollTop = keep; }
  el.dataset.type = S.sheet?.type || '';
}
function renderSheetInner() {
  const el = document.getElementById('sheet');
  const sh = S.sheet;
  lockScroll(!!sh);
  if (!sh) { el.innerHTML = ''; return; }
  if (sh.type === 'menu') { el.innerHTML = menuSheet(); return; }
  if (sh.type === 'backup') { el.innerHTML = backupSheet(); return; }
  if (sh.type === 'guide') { el.innerHTML = guideSheet(); return; }
  if (sh.type === 'help') { el.innerHTML = helpSheet(); return; }
  if (sh.type === 'import') { el.innerHTML = importSheet(); return; }
  if (sh.type === 'report') { el.innerHTML = reportSheet(); return; }
  if (sh.type === 'request') { el.innerHTML = requestSheet(); return; }
  if (sh.type === 'privacy') { el.innerHTML = privacySheet(); return; }
  if (sh.type === 'news') { el.innerHTML = newsSheet(); return; }
  if (sh.type === 'gacha') { el.innerHTML = gachaSheet(); return; }
  if (sh.type === 'pubShare') { el.innerHTML = pubShareSheet(); return; }
  if (sh.type === 'statsShare') { el.innerHTML = statsShareSheet(); return; }
  if (sh.type === 'admin') { el.innerHTML = adminSheet(); return; }
  if (sh.type === 'pubGacha') { el.innerHTML = pubGachaSheet(); return; }
  if (sh.type === 'restore') { el.innerHTML = restoreSheet(); return; }
  // 隠しの夜の王の画像を画面いっぱいに出す（どこをタップしても閉じる）
  if (sh.type === 'scanSample') { el.innerHTML = `<div class="img-view sample-view" data-act="sClose" role="dialog" aria-label="スクショの見本">
    <div class="sample-list">
      <figure><figcaption>表（スロット1〜3のどれかを選んだ画面）</figcaption><img src="icons/scan/sample-normal.webp" alt="表のスクショの見本"></figure>
      <figure><figcaption>深層（スロット4〜6のどれかを選んだ画面）</figcaption><img src="icons/scan/sample-deep.webp" alt="深層のスクショの見本"></figure>
      <p class="hint">ゲームのスクショ機能で撮った画像を、切り取らずにそのまま選んでください。</p>
    </div><span>タップで閉じる</span></div>`; return; }
  if (sh.type === 'image') { el.innerHTML = `<div class="img-view" data-act="sClose" role="dialog" aria-label="ゲーミングリブラの画像"><img src="${SECRET_IMAGE}" alt="ゲーミングリブラ"><span>タップで閉じる</span></div>`; return; }
  if (sh.type === 'pubEff') { el.innerHTML = pubEffSheet(); return; }
  if (sh.type === 'wpn') { el.innerHTML = wpnSheet(); return; }
  const isDem = sh.kind === 'demerits';
  const deep = S.edit.slot.k === 'deep';
  const specialCats = !isDem && !deep ? [['__shop', '店売り'], ['__lord', '夜の王の遺物'], ['__char', '固有遺物']] : [];
  const current = S.edit.slot.data[sh.kind][sh.idx];
  const charName = S.edit.data.charId ? CHAR[S.edit.data.charId].name : null;
  // キャラ固有の効果は、ほかの夜渡りの分も選べる（例：レディで【守護者】の効果が付いた遺物。おたより 11/30）。プリセットの夜渡りの分を先に、ほかは「効かない」の札
  const offChar = f => !!f.charName && !!charName && f.charName !== charName;
  const fams = (isDem ? DEMERIT_FAMS : deep ? DEEP_FAMS : NORMAL_FAMS).map((f, i) => [f, i]).sort((a, b) => offChar(a[0]) - offChar(b[0]) || a[1] - b[1]).map(([f]) => f);
  const cats = catsOf(fams);
  const q = (sh.q || '').trim();
  const items = fams.filter(f => (!sh.cat || f.cat === sh.cat) && effHit(f, q));
  const head = isDem ? 'デメリットを選ぶ' : deep ? '深層の効果を選ぶ' : '表の効果を選ぶ';
  // 大項目は同じ幅のボタンを5列で並べる（スクロールなし）
  const catItems = [['', 'すべて'], ...cats.map(c => [c, c]), ...specialCats];
  const tools = sheetTools(catItems, 'sCat');
  const demTag = f => (offChar(f) ? '<span class="dem-tag off-char">効かない</span>' : '') + (!deep || isDem ? '' : f.dem === null ? '' : f.dem === 0 ? '<span class="dem-tag">デメリット有</span>' : f.dem > 0 ? `<span class="dem-tag">+${f.dem}以上でデメリット</span>` : '');
  // 同じ遺物のほかの枠に入っている効果（今選んでいる枠は除く）。一緒に付けられない効果は薄くして選べなくする
  const others = S.edit.slot.data[sh.kind].filter((id, j) => j !== sh.idx);
  const row = f => {
    const on = f.levels.some(e => e.id === current);
    const ng = !on && !(sh.kind === 'effects' && !deep && shopAllows(S.edit.slot.data.color, f, others)) && effClash(f, others);  // 最後に理由の文字が残るように
    if (ng) return `<div class="pick pick-ng" aria-disabled="true"><span>${f.name}</span><span class="cat">${esc(ng)}</span></div>`;
    if (f.opts) {
      // ○○ は行をタップすると、その場で武器種・系統のチップが開く
      const open = sh.open === f.fid || (q && !effHit({ name: f.name, levels: [] }, q) && effHit(f, q));
      const cur = on ? ALL_EFF[current].variant : null;
      return `<div class="pick-wrap ${on ? 'on' : ''}"><button class="pick" data-act="sOpen" data-v="${f.fid}" aria-expanded="${!!open}"><span>${f.name.replace('○○', cur ? `<b>${cur}</b>` : '○○')}${demTag(f)}</span><span class="cat">${open ? '閉じる' : '選ぶ ›'}</span></button>
        ${open ? `<div class="opt-chips">${f.levels.map(e => `<button class="chip small" data-act="sPickEff" data-v="${e.id}" ${pressed(current === e.id)}>${e.variant}</button>`).join('')}</div>` : ''}</div>`;
    }
    if (!f.hasLv) return `<button class="pick" data-act="sPickEff" data-v="${f.levels[0].id}" ${pressed(current === f.levels[0].id)}><span>${f.name}${demTag(f)}</span><span class="cat">${f.cat}</span></button>`;
    return `<div class="pick fam-row ${on ? 'on' : ''}"><span>${f.name}${demTag(f)}</span><span class="lv-btns">${f.levels.map(e =>
      `<button class="lv ${demeritAllowed(e) && deep && !isDem ? 'has-dem' : ''}" data-act="sPickEff" data-v="${e.id}" ${pressed(current === e.id)} aria-label="${e.name}">+${e.lv}</button>`).join('')}</span></div>`;
  };
  const list = sh.cat === '__shop' ? shopRows() : sh.cat && sh.cat.startsWith('__') ? specialRows(sh.cat === '__lord' ? 'lord' : 'char') :
    `<button class="pick" data-act="sPickEff" data-v=""><span style="color:var(--dim)">外す</span></button>` +
    (items.length ? items.map(row).join('') : `<p class="hint">見つかりません</p>`);
  el.innerHTML = `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="${head}">
    <div class="sheet-head"><h2>${head}</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    ${tools}<div class="sheet-list" id="sheet-list">${list}</div></div>`;
}

// みんなのビルドの「効果を選ぶ」（12/1 ユーザーの希望）：遺物の効果の一覧から選んで絞り込む（いくつでも。全部使っているビルドだけ）
// 表と深層で名前が同じ効果は1つにまとめる。右の数は、その効果を使っている公開ビルドの数（0のものは薄く）
const PUB_EFF_FAMS = (() => { const seen = new Set(); return [...NORMAL_FAMS, ...DEEP_FAMS].filter(f => !seen.has(f.name) && seen.add(f.name)); })();
const PUB_EFF_NAMES = new Set(PUB_EFF_FAMS.map(f => f.name)), WANT_MAX = 8;
// 欲しい付帯（12/6 管理人：遺物の効果ではなく、武器の付帯効果から選ぶ）。図鑑の付帯効果（通常・固有効果・深き夜のメリット）。名前が同じものは1つに
// 深き夜のデメリットも選べる（12/8 おたより：欲しい付帯にデメリットを選べない）。分類は「デメリット」
const BUFF_FAMS = (() => { const seen = new Set(), kindCat = { unique: '固有効果（加護）', deep: '深き夜', demerit: 'デメリット' };
  return BUFF_ROWS.filter(r => !seen.has(r[1]) && seen.add(r[1])).map(r => ({ name: r[1], cat: kindCat[r[0]] || (r[3] || [])[0] || 'その他', levels: [] })); })();
const BUFF_NAMES = new Set(BUFF_FAMS.map(f => f.name));
const wantsLine = d => (d.wants || []).length ? `<p class="want-line"><b>欲しい付帯</b>${d.wants.map(n => `<span class="want-tag">${esc(n)}</span>`).join('')}</p>` : '';
const famNamesOf = p => new Set(presetRelics(p).filter(r => r && !r.special).flatMap(r => (r.effects || []).filter(Boolean).map(e => FAM[ALL_EFF[e]?.fid]?.name)).filter(Boolean));
function pubEffSheet() {
  const sh = S.sheet, want = !!sh.want, on = new Set(want ? S.edit?.data?.wants || [] : S.pubEffs || []), cat = sh.cat || '', cnt = {};
  if (want) {  // 欲しい付帯を選ぶとき：数は出さない。この夜渡りに効かない効果も選べる（一覧は同じ）
    const items = BUFF_FAMS.filter(f => (!cat || f.cat === cat) && effHit(f, sh.q));
    return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="欲しい付帯を選ぶ">
    <div class="sheet-head"><h2>欲しい付帯を選ぶ</h2><button class="ghost" data-act="sClose">決定</button></div>
    ${sheetTools([['', 'すべて'], ...catsOf(BUFF_FAMS).map(c => [c, c])], 'pubEffCat')}
    <p class="hint pub-eff-on">${on.size}/${WANT_MAX}個選択中${on.size ? '　<button class="link-btn" data-act="wantClear">全部外す</button>' : ''}</p>
    <div class="sheet-list" id="sheet-list">${items.length ? items.map(f => `<button class="pick" data-act="wantToggle" data-v="${esc(f.name)}" ${pressed(on.has(f.name))}><span>${on.has(f.name) ? '✓ ' : ''}${esc(f.name)}</span></button>`).join('') : '<p class="hint">見つかりません</p>'}</div></div>`;
  }
  (PUB.list || []).forEach(b => { const p = parsePublic(b.data); if (p) famNamesOf(p).forEach(n => { cnt[n] = (cnt[n] || 0) + 1; }); });
  const items = PUB_EFF_FAMS.filter(f => (!cat || f.cat === cat) && effHit(f, sh.q));
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="遺物の効果を選ぶ">
    <div class="sheet-head"><h2>遺物の効果を選ぶ</h2><button class="ghost" data-act="sClose">決定</button></div>
    ${sheetTools([['', 'すべて'], ...catsOf(PUB_EFF_FAMS).map(c => [c, c])], 'pubEffCat')}
    ${on.size ? `<p class="hint pub-eff-on">${on.size}個選択中　<button class="link-btn" data-act="pubEffClear">全部外す</button></p>` : ''}
    <div class="sheet-list" id="sheet-list">${items.length ? items.map(f => `<button class="pick ${cnt[f.name] ? '' : 'pick-zero'}" data-act="pubEffToggle" data-v="${esc(f.name)}" ${pressed(on.has(f.name))}><span>${on.has(f.name) ? '✓ ' : ''}${esc(f.name)}</span><span class="cat">${cnt[f.name] || 0}件</span></button>`).join('') : '<p class="hint">見つかりません</p>'}</div></div>`;
}
// 効果を選ぶ画面の上：虫眼鏡の検索欄と、分類ボタンの開け閉め（12/6 管理人の希望）。分類は普段たたんでおき、押すと並ぶ。選ぶとたたむ
const effHit = (f, q) => { const ws = String(q || '').trim().split(/[\s　]+/).filter(Boolean); return !ws.length || ws.every(w => f.name.includes(w) || f.levels.some(e => e.name.includes(w))); };
function sheetTools(catItems, act) {
  const sh = S.sheet, cur = sh.cat || '', lab = (catItems.find(([v]) => v === cur) || [])[1];
  return `<div class="sheet-tools"><label class="sheet-q"><svg class="q-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 L21 21"/></svg><input type="search" id="eff-q" data-sheetq value="${esc(sh.q || '')}" placeholder="言葉で探す" aria-label="効果を言葉で探す" enterkeyhint="search"></label>
    <button class="ghost cat-toggle ${cur ? 'on' : ''}" data-act="sCatOpen" aria-expanded="${!!sh.catOpen}">${cur ? esc(lab || cur) : '分類'}<span class="chev"></span></button></div>
    ${sh.catOpen ? `<div class="cat-grid">${catItems.map(([v, l]) => `<button class="cat-btn" data-act="${act}" data-v="${esc(v)}" ${pressed(cur === v)}>${l.replace('/', '/<wbr>')}</button>`).join('')}</div>` : ''}`;
}
const keepSheetScroll = () => { const y = document.getElementById('sheet-list')?.scrollTop || 0; requestAnimationFrame(() => { const l = document.getElementById('sheet-list'); if (l) l.scrollTop = y; }); };
// 狙いの武器を選ぶ（12/6 管理人：実際にある武器だけを登録する）。図鑑の武器から、名前で探す・武器種で絞る。メイン武器種を選んでいれば、最初はその武器種だけ
function wpnSheet() {
  const sh = S.sheet, d = S.edit?.data || {}, wts = weaponTypesOf(d), rows = WPN || [];
  const types = [...new Set(rows.map(r => r[1]))], cat = sh.cat || '';
  const spl = ['魔術', '祈祷', '戦技'].includes(cat), on = new Set(targetsOf(d));
  const items = spl ? (SPL || []).filter(r => r[1] === cat && effHit({ name: r[0], levels: [] }, sh.q))
    : rows.filter(r => (cat ? r[1] === cat : !wts.length || sh.q?.trim() || wts.includes(r[1])) && effHit({ name: r[0] + ' ' + (r[8] || ''), levels: [] }, sh.q));
  const ready = spl ? SPL?.length : WPN;
  const RARE = { C: 'コモン', U: 'アンコモン', R: 'レア', L: 'レジェンド' };
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="狙いを選ぶ">
    <div class="sheet-head"><h2>狙いを選ぶ</h2><button class="ghost" data-act="sClose">決定</button></div>
    ${sheetTools([['', wts.length ? `${wts.join('・')}` : 'すべて'], ['魔術', '魔術'], ['祈祷', '祈祷'], ['戦技', '戦技'], ...types.map(t => [t, t])], 'wpnCat')}
    <p class="hint pub-eff-on">${on.size}/${TARGET_MAX}つ選択中</p>
    <div class="sheet-list" id="sheet-list">${!ready ? '<p class="hint">読み込んでいます…</p>' : items.length ? items.slice(0, 200).map(r => `<button class="pick" data-act="wpnPick" data-v="${esc(r[0])}" ${pressed(on.has(r[0]))}><span>${on.has(r[0]) ? '✓ ' : ''}${esc(r[0])}</span><span class="cat">${esc(r[1])}${RARE[r[2]] ? '・' + RARE[r[2]] : ''}</span></button>`).join('') : '<p class="hint">見つかりません</p>'}</div></div>`;
}
// 効果を選ぶ画面の中の、たたむ見出し（12/6 管理人）。S.sheet.fold[key]＝true でたたむ。def＝最初にたたんでおくか
const sheetFoldHead = (key, label, n, def = false) => { const f = S.sheet.fold || {}, shut = key in f ? f[key] : def;
  return { shut, html: `<button class="sheet-fold" data-act="sheetFold" data-v="${esc(key)}" data-def="${def}" aria-expanded="${!shut}">${label}<small>${n}</small><span class="chev" aria-hidden="true"></span></button>` }; };
// 店売りの遺物（12/6 管理人）：お店で買える遺物の一覧。選ぶと、その色と効果がまとめて入る（言葉で探すと、効果の名前で絞れる）
function shopRows() {
  const q = S.sheet.q || '', rows = SHOP_SETS.map(([c, ids], i) => ({ c, i, names: ids.map(id => ALL_EFF[id]?.name || '') })).filter(x => !q.trim() || q.trim().split(/[\s　]+/).every(w => x.names.some(n => n.includes(w))));
  const row = x => `<button class="pick special-pick" data-act="sPickShop" data-v="${x.i}" ${canColor(x.c) ? '' : 'disabled'}>
      <span class="sp-main"><span class="sp-name"><span class="color-dot c-${x.c}"></span>${esc(x.names[0])}${canColor(x.c) ? '' : '<span class="badge">献器なし</span>'}</span>
      ${x.names.length > 1 ? `<small class="sp-effs">${x.names.slice(1).map(n => `<span>${esc(n)}</span>`).join('')}</small>` : ''}</span></button>`;
  if (!rows.length) return '<p class="hint">見つかりません</p>';
  return [['k', '小壺商人のバザー'], ['c', 'コレクターの看板']].map(([src, label]) => { const g = rows.filter(x => SHOP_SETS[x.i][2] === src); if (!g.length) return '';
    const h = sheetFoldHead('shop:' + src, label, g.length); return h.html + (h.shut ? '' : g.map(row).join('')); }).join('');
}
// 夜の王の遺物・固有遺物は、選ぶだけでその枠に決まる
function specialRows(type) {
  const { k, i, data: r } = S.edit.slot;
  const charId = S.edit.data.charId;
  // 固有遺物は、ほかの夜渡りの分も選べる（持っているまま装備できるため。おたより 11/30）。自分の夜渡りの分と共通を先に、ほかは「効かない」の札
  const mine = x => type === 'lord' || x.who === charId || x.who === 'any';
  const order = id => { const n = LORDS.findIndex(l => l.id === id); return n < 0 ? 99 : n; };
  const list = SPECIALS.filter(x => x.type === type).map((x, n) => [x, n]).sort(([a, an], [b, bn]) => type === 'lord' ? order(a.who) - order(b.who) || an - bn : mine(b) - mine(a) || an - bn).map(([x]) => x);
  const ok = list.filter(specialOk), ng = list.filter(x => !specialOk(x));
  const who = x => type === 'lord' ? LORD[x.who].name : x.who === 'any' ? '共通' : CHAR[x.who].name + (mine(x) ? '' : '・効かない');
  const row = x => `<button class="pick special-pick" data-act="sPickSpecial" data-v="${x.id}" ${pressed(r.special === x.id)}>
      <span class="sp-main"><span class="sp-name"><span class="color-dot c-${x.color}"></span>${x.name}<span class="badge">${who(x)}</span></span>
      <small class="sp-effs">${x.effects.map(e => `<span>${esc(e)}</span>`).join('')}</small></span></button>`;
  // 固有遺物は夜渡りごとにたたむ（自分の夜渡りと共通は開いて、ほかはたたんでおく）
  const charGroups = () => [...new Set(ok.map(x => x.who))].map(w => { const g = ok.filter(x => x.who === w), h = sheetFoldHead('char:' + w, w === 'any' ? '共通' : CHAR[w].name, g.length, !mine(g[0]));
    return h.html + (h.shut ? '' : g.map(row).join('')); }).join('');
  return (ok.length ? (type === 'char' ? charGroups() : ok.map(row).join(''))
    : `<p class="hint">適合する献器がある${type === 'lord' ? '夜の王の' : '固有'}遺物はありません</p>`)
    + (ng.length ? `<p class="hint" style="padding:8px">適合する献器がないため選べない：${ng.map(x => x.name).join('、')}</p>` : '');
}
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installPrompt = null;  // Android Chrome の「インストール」ボタン用
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; if (S.sheet?.type === 'guide') renderSheet(); });
function guideSheet() {
  const installed = isStandalone();
  const step = (n, title, body) => `<div class="guide-step"><span class="num">${n}</span><div><b>${title}</b><p class="hint">${body}</p></div></div>`;
  const install = installed
    ? `<div class="guide-ok">✓ ホーム画面から開いています</div>`
    : isIOS
      ? step(1, 'ホーム画面に追加する', 'Safariの下にある共有ボタン（□に↑）→「ホーム画面に追加」。<br><b>追加しないと、しばらく開かなかったときに記録が消えることがあります。</b>Safariとホーム画面のアプリは記録が別々なので、追加したあとはホーム画面から開いてください。')
      : step(1, 'ホーム画面に追加する', `ブラウザのメニュー →「ホーム画面に追加」または「アプリをインストール」。アプリのように全画面で使えます。${installPrompt ? '<br><button class="ghost" data-act="install" style="margin-top:6px">今すぐ追加する</button>' : ''}`);
  return `<div class="scrim" data-act="guideClose"></div><div class="sheet guide" role="dialog" aria-label="はじめに">
    <div class="sheet-head"><h2>夜渡り日記へようこそ</h2></div>
    <div class="sheet-list guide-list">
      <p class="hint">ナイトレインの戦績を記録して、夜の王・夜渡り・ビルドごとの勝率を振り返るアプリです。<b>まずは「記録」タブだけ使えばOK</b>。ビルド・敵・みんなの統計は、気になったときにどうぞ。</p>
      ${install}
      ${step(installed ? 1 : 2, '戦績を記録する', '「記録」タブで、夜の王と夜渡り（スクロールして真ん中に合わせる。夜の王は最初グラディウス）・通常か常夜かを選んで、画面の下の「勝利」か「敗北」を押すだけ。ビルドは、夜渡りごとに前回使ったものが自動で選ばれます。')}
      ${step(installed ? 2 : 3, '記録は自動でバックアップ', '記録は自動で暗号化して、ネット上にも保存されます。機種変更のときは、右上の円柱の絵のボタン（データ）に出ている「引き継ぎコード」で戻せます。')}
      <button class="ghost" data-act="restoreOpen">機種変更した方：引き継ぎコードで戻す</button>
    </div>
    <button class="primary" data-act="guideClose">はじめる</button></div>`;
}
// 「このタブの使い方」：今いるタブでできることと、開発者からの一言（文章は src/data/help.js）
function helpSheet() {
  const h = HELP[S.tab], head = S.tab === 'kotsubo' ? `「${h.title}」の遊び方` : `「${h.title}」タブの使い方`;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet help" role="dialog" aria-label="${head}">
    <div class="sheet-head"><h2>${head}</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list help-list">
      <ul class="help-points">${h.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      ${h.dev ? `<div class="dev-note"><b>開発者より</b><p>${esc(h.dev)}</p></div>` : ''}
    </div></div>`;
}
function cloudBox() {
  const cl = cloud();
  if (!cl.on) return `<div class="cloud-box off"><b>自動バックアップ：オフ</b><p class="hint">オンにすると、記録が自動でネット上に保存され、機種変更のときに引き継ぎコードで戻せます。</p>
    <button class="primary" data-act="cloudOn">オンにする</button></div>`;
  const status = cl.failed ? '<span class="bad">保存できませんでした（自動でやり直します）</span>' : `最後の保存：${agoText(cl.savedAt)}`;
  return `<div class="cloud-box compact"><div class="cloud-head"><b>自動バックアップ：オン</b><span class="hint">${status}</span></div>
    <div class="code-row"><span class="code" aria-label="引き継ぎコード">${esc(cl.code)}</span><button class="ghost small" data-act="codeCopy">${navigator.share ? '送る' : 'コピー'}</button></div>
    <div class="cloud-foot"><span class="hint">機種変更のときはこのコードで戻せます（なくすと戻せません）</span>
      ${cl.confirmed ? '<span class="hint ok">✓ 控え済み</span>' : '<button class="link-btn" data-act="codeConfirm">控えた</button>'}
      <button class="link-btn ${S.confirmDel === 'cloudOff' ? 'danger-text' : 'dim-link'}" data-act="cloudOff">${S.confirmDel === 'cloudOff' ? 'もう一度押すとオフ' : 'オフにする'}</button></div></div>`;
}
const X_URL = 'https://x.com/nightarchive_nr';
// 画像を共有するときに添える文（X などで、画像と一緒に出る）
const SHARE_TEXT = '#夜渡り日記 #ナイトレイン\nhttps://kuroko-png.github.io/yoruwatanikki/';
const menuItem = (act, title, sub, cls = '') => `<button class="pick ${cls}" data-act="${act}"><span><b>${title}</b><br><span class="hint">${sub}</span></span><span class="cat">›</span></button>`;
// 今見ている統計（自分・みんな）を、共有画像の中身にする（12/14 管理人）。今の期間・人数で数える。記録がなければ null
function statsShareData() {
  const mine = S.stats.scope !== 'all', md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '';
  const runs = mine ? myRuns() : [], g = mine ? myAgg(runs) : loadGlobal().data;
  if (!g?.total?.n) { toast(mine ? 'この期間の記録がありません' : 'みんなの統計を読み込んでから押してください'); return null; }
  const iconOf = (kind, id) => ICON_URL[`${kind}/${id}`] || `icons/${ICON_DIR[kind]}/${id}.png`;
  const lordW = {}; Object.entries(g.lord || {}).forEach(([k, x]) => { const id = k.split(':')[0], o = lordW[id] || (lordW[id] = { n: 0, w: 0 }); o.n += x.n || 0; o.w += x.w || 0; });  // 常夜も合わせる
  const chars = Object.entries(g.char || {}).filter(([id, x]) => CHAR[id] && x.n).sort((a, z) => z[1].n - a[1].n).map(([id, x]) => ({ id, n: x.n, w: x.w, name: CHAR[id].name, icon: iconOf('char', id) }));
  const lords = Object.entries(lordW).filter(([id, x]) => LORD[id] && x.n).sort((a, z) => z[1].n - a[1].n).map(([id, x]) => ({ id, n: x.n, w: x.w, name: LORD[id].name, icon: iconOf('lord', id) }));
  const n = g.total.n, w = g.total.w, party = (PARTY_CHIPS.find(x => x[0] === ((mine ? S.stats.party : S.stats.gParty) || 'all')) || [, '全人数'])[1];
  let period, tiles, top;
  if (mine) {
    const best = deep => { let b = 0, c = 0; [...runs].filter(r => (r.mode === 'deep') === deep).sort((a, z) => a.date.localeCompare(z.date) || a.updatedAt - z.updatedAt).forEach(r => { c = r.result === 'win' ? c + 1 : 0; b = Math.max(b, c); }); return b; };
    const p = S.stats.period; period = p === 'custom' ? `${md(S.stats.mFrom)}〜${md(S.stats.mTo || today())}` : { all: '全期間', 30: '直近30日', 7: '直近7日', today: '今日' }[p];
    top = Math.max(best(false), best(true));
    tiles = [['戦数', String(n), `${w}勝 ${n - w}敗`], ['勝率', pct(w / n), '', true], ['最高連勝', String(top), '']];
  } else {
    period = S.stats.gPeriod && S.stats.gPeriod !== 'all' ? gPeriodLabel() : '全期間'; top = g.players || 0;
    tiles = [['出撃', n.toLocaleString('ja-JP'), `${w.toLocaleString('ja-JP')}勝 ${(n - w).toLocaleString('ja-JP')}敗`], ['勝率', pct(w / n), '', true], ['参加者', `${g.players}人`, '']];
  }
  const d = { scope: `${mine ? '' : 'みんなの統計・'}${period}・${party}`, tiles, charTitle: mine ? 'よく使う夜渡り' : 'よく使われる夜渡り', chars, lordTitle: '夜の王ごとの勝率', lords };
  // Xに載せる文：数字のまとめ＋#夜渡り日記＋リンクカードのURL（12/14 管理人：X ではリンクのカードとして統計の画像が大きく出る。tools/card）
  const head = mine ? `夜渡り日記の戦績（${period}・${party}）\n${n}戦 ${w}勝${n - w}敗・勝率${pct(w / n)}`
    : `夜渡り日記のみんなの統計（${period}・${party}）\n${n.toLocaleString('ja-JP')}戦・勝率${pct(w / n)}・${g.players}人`;
  const pm = { '全期間': 'a', '直近30日': '30', '直近7日': '7', '今日': 't' }[period] || (period.match(/(\d+)\/(\d+)(?:〜(\d+)\/(\d+))?/) || []).slice(1).filter(Boolean).reduce((s, x, i) => s + (i === 2 ? '-' : i ? '.' : '') + x, '') || 'a';
  const ls = a => a.slice(0, 3).map(x => `${x.id}.${x.n}.${x.w}`).join(',');
  const q = new URLSearchParams({ m: mine ? '1' : '0', p: pm, y: (mine ? S.stats.party : S.stats.gParty) || 'all', n, w, s: top, c: ls(chars), l: ls(lords) });
  const card = `${CARD_BASE}/s?${q}`;
  return { d, fname: `夜渡り日記_${mine ? '戦績' : 'みんなの統計'}_${today()}.png`, card, text: `${head}\n#夜渡り日記 #ナイトレイン\n${card}` };
}
// リンクカードを作る所（tools/card。Cloudflare Workers）。開発サーバーでは手元の wrangler dev
const CARD_BASE = location.hostname === 'localhost' ? 'http://localhost:8787' : 'https://yoruwatanikki-card.yoruwatari-card.workers.dev';
// 統計の「共有」を押したあとの選択肢（12/14 管理人）
const statsShareSheet = () => `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="統計を共有">
    <div class="sheet-head"><h2>統計を共有</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="form-actions"><button class="ghost" data-act="statsSave">画像を保存</button><button class="primary" data-act="statsX">Xで共有</button></div></div>`;
// データ管理：見出しなしで、よく使う順に1行ずつ。バックアップは1行にまとめ、押すと引き継ぎコードなどの画面を開く
function menuSheet() {
  const n = liveRuns().length, item = menuItem, cl = cloud();
  const backupSub = !cl.on ? '自動バックアップ：オフ（引き継ぎコード・ファイルでの保存と戻し）' : cl.failed ? '<span class="bad">保存できませんでした（自動でやり直します）</span>' : `自動バックアップ：オン・最後の保存：${agoText(cl.savedAt)}`;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="データ管理">
    <div class="sheet-head"><h2>データ管理</h2><button class="ghost" data-act="sClose">閉じる</button></div>
    <div class="sheet-list">
      ${item('newsOpen', `アップデート情報${newsUnseen() ? '<span class="badge new">NEW</span>' : ''}`, `いつ、どんな機能が増えたか（最新：${CHANGELOG[0] ? verLabel(CHANGELOG[0]) : ''}）`)}
      ${item('requestOpen', '機能の実装リクエスト', '「こんな機能がほしい」を開発者に送れます')}
      ${item('guide', '使い方・ホーム画面に追加', 'はじめに出た案内をもう一度見る')}
      ${item('shareApp', '夜渡り日記を共有する', 'アプリのURLをコピーして、友だちに送れます')}
      ${item('xOpen', '夜渡り日記の X', '@nightarchive_nr　更新やシーズンのお知らせ')}
      ${item('backupOpen', `バックアップ${backupState().due || codeNoticeDue() ? '<span class="badge new">！</span>' : ''}`, backupSub)}
      ${item('privacyOpen', 'プライバシーについて', '何を保存・送信しているか、消し方など')}
      ${item('exportCsv', 'これまでの戦績をCSVで書き出す', `戦績 ${n}件を、Excelなどで開ける形にします`)}
      ${DEV_HOST ? item('loadSample', S.confirmDel === 'sample' ? 'もう一度押すとサンプルに置き換えます' : 'サンプルデータを入れる', '（開発用）今のデータは消えて、試し用の戦績64件とプリセット3件になります', S.confirmDel === 'sample' ? 'danger' : '') : ''}
      ${item('adminOpen', '管理人モード', adminKey() ? 'オン' : '', 'dim-item')}
      ${item('wipe', S.confirmDel === 'wipe' ? 'もう一度押すとすべて削除します' : 'すべてのデータを削除', '戦績とプリセットをすべて消します。元に戻せません', 'danger')}
      <p class="menu-credit">夜渡り日記は非公式のファンアプリです。<br>データ出典：<a href="https://kamikouryaku.net/nightreign_eldenring/" target="_blank" rel="noopener">神攻略wiki</a><br>敵詳細データ：Elden Ring Nightreign - PvE Stats<br>©Bandai Namco Entertainment Inc. / ©2024 FromSoftware, Inc.</p>
    </div></div>`;
}
// バックアップの画面：自動バックアップ（引き継ぎコード）・コードで戻す・予備のファイル
function backupSheet() {
  const item = menuItem;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="バックアップ">
    <div class="sheet-head"><h2>バックアップ</h2><button class="ghost" data-act="menu">戻る</button></div>
    <div class="sheet-list">
      ${cloudBox()}
      ${item('restoreOpen', '引き継ぎコードで戻す', '機種変更した・アプリを入れ直したときに、前のデータを戻します')}
      <details class="spare"><summary>予備のバックアップ（ファイル）</summary>
        <p class="hint">念のため、ファイルでも手元に残せます。引き継ぎコードをなくしたときの備えです。</p>
        ${item('exportJson', 'ファイルに保存', `最後に保存：${backupAgo(backupState())}`)}
        <label class="pick" for="importFile"><span><b>ファイルから戻す</b><br><span class="hint">今のデータは、ファイルの内容に置き換わります</span></span><span class="cat">›</span></label>
        <input type="file" id="importFile" accept="application/json,.json" hidden></details>
    </div></div>`;
}
function replaceDb(next) {
  const was = db.prefs.online, wasCloud = db.prefs.cloud;
  db.runs = next.runs; db.relics = next.relics; db.presets = next.presets; db.prefs = next.prefs || {};
  if (was) {  // 参加の状態と端末の番号はこの端末のものを引き継ぎ、なくなった戦績は「消した」扱いで送る
    const keep = new Set(db.runs.map(r => r.id));
    const gone = Object.keys(was.sent || {}).filter(id => !keep.has(id));
    db.prefs.online = { join: was.join, id: was.id, sent: {}, pendingDelete: [...new Set([...(was.pendingDelete || []), ...gone])] };
  }
  if (wasCloud) db.prefs.cloud = { ...wasCloud, sig: '' };  // 引き継ぎコードは端末のもの。中身が変わったので次の機会に保存し直す
  S.edit = null; S.openRun = null; S.form = blankForm();
}
function csvRows() {
  const rows = [['日付', '夜の王', '常夜', '地図欠損など', 'モード', '深度', '人数', '夜渡り', '結果', '倒れた場所', '倒された相手', 'ビルド', 'レベル', 'ダウン数', 'メモ', '倒した数', '聖杯瓶', 'ルーン', '一緒に', '1日目の夜ボス', '2日目の夜ボス', '味方の型']];
  liveRuns().sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt).forEach(r => rows.push([
    r.date, LORD[r.lordId]?.name ?? r.lordId, r.everdark ? '常夜' : '', (r.flags || []).map(x => flagName(x, r)).join('/'), MODE[r.mode]?.name ?? r.mode, r.depth ?? '', PARTYM[r.party]?.name ?? r.party,
    CHAR[r.charId]?.name ?? r.charId, r.result === 'win' ? '勝利' : '敗北', r.lossAt ? LOSS[r.lossAt].name : '', r.lossBy || '', presetById(r.presetId) ? presetLabel(presetById(r.presetId)) : (r.presetId ? '削除済み' : ''),
    levelOf(r) ?? '', deathsOf(r) ?? '', r.note, numOf(r, 'kills') ?? '', numOf(r, 'flasks') ?? '', numOf(r, 'runes') ?? '', friendsOf(r).join('/'), r.boss1 || '', r.boss2 || '', (r.mateStyles || []).map(id => MATE_STYLE[id]?.name || '').join('/')]));
  return rows;
}

// ---------- render ----------
// タブのアイコンは icons/tabs/<id>.png（tools/make_app_icons.py で Images/ の絵から作る）
const TABS = [{ id: 'record', name: '記録' }, { id: 'history', name: '履歴' }, { id: 'stats', name: '統計' }, { id: 'builds', name: 'ビルド' }, { id: 'enemies', name: '知識', icon: 'knowledge' }];  // 「知識」タブ（中身は knowledge.js。id は昔の「敵」タブのまま）
// ミニゲーム「壺渡り」（前の名前は「遺物を求める者」）は、下のタブには出さない。タイトルの右の小壺を押した人だけが入れる（S.tab が 'kotsubo'）
function appSub() {
  const runs = liveRuns();
  if (S.tab === 'enemies') return knowledgeSub();
  if (S.tab === 'kotsubo') return kotsuboSub();
  if (S.tab === 'record') { const t = rate(runs.filter(r => r.date === today())); return t.n ? `今日 ${t.n}戦 ${t.w}勝 ${t.n - t.w}敗` : '今日の夜を記録する'; }
  if (S.tab === 'history') return runs.length ? `${runs.length}戦の記録` : 'まだ記録がありません';
  if (S.tab === 'stats') { const a = rate(runs); return a.n ? `通算 ${a.n}戦・勝率 ${pct(a.p)}` : 'まだ記録がありません'; }
  return `プリセット ${activePresets().length}件`;
}
// 画面を作り直すときに、入力中の欄（keepId）だけはそのまま残し、周りだけ入れ替える。
// iPhone の日本語キーボードは、変換中に入力欄が入れ替わると文字が二重になったり順番が崩れたりするため
function patchKeeping(root, html, keepId) {
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  const live = document.getElementById(keepId), fresh = tpl.content.getElementById(keepId);
  const depth = (n, top) => { let d = 0; while (n && n !== top) { n = n.parentNode; d++; } return n === top ? d : -1; };
  if (!live || !fresh || depth(live, root) < 0 || depth(live, root) !== depth(fresh, tpl.content)) { root.innerHTML = html; return; }
  let l = live, f = fresh;
  while (l !== root) {
    const lp = l.parentNode, fp = f.parentNode;
    const before = [], after = [];
    for (let n = fp.firstChild; n !== f; n = n.nextSibling) before.push(n);
    for (let n = f.nextSibling; n; n = n.nextSibling) after.push(n);
    while (l.previousSibling) l.previousSibling.remove();
    while (l.nextSibling) l.nextSibling.remove();
    l.before(...before); l.after(...after);
    if (lp !== root) {
      [...lp.attributes].forEach(a => { if (!fp.hasAttribute(a.name)) lp.removeAttribute(a.name); });
      [...fp.attributes].forEach(a => lp.setAttribute(a.name, a.value));
    }
    l = lp; f = fp;
  }
}
// 画面を作り直すとき、全部を入れ替えずに「変わった所だけ」を書き換える（開け閉めなどで画面全体がカクつき、アイコンが点滅するのを防ぐ）。
// 入れ替え前と後で、同じ場所・同じ種類の要素はそのまま使い、属性と文字だけ合わせる。入力欄は、触っている最中のものは中身を変えない
function morphHTML(root, html) {
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  morphKids(root, tpl.content);
}
function morphKids(live, fresh) {
  const kids = [...fresh.childNodes];
  kids.forEach((f, i) => {
    const l = live.childNodes[i];
    if (!l) { live.appendChild(f); return; }
    if (l.nodeType !== f.nodeType || l.nodeName !== f.nodeName || (l.nodeType === 1 && l.id !== f.id)) { l.replaceWith(f); return; }
    if (l.nodeType !== 1) { if (l.nodeValue !== f.nodeValue) l.nodeValue = f.nodeValue; return; }
    [...l.attributes].forEach(a => { if (!f.hasAttribute(a.name)) l.removeAttribute(a.name); });
    [...f.attributes].forEach(a => { if (l.getAttribute(a.name) !== a.value) l.setAttribute(a.name, a.value); });
    const busy = l === document.activeElement;
    const sel = l.tagName === 'SELECT' ? [...f.querySelectorAll('option')].findIndex(o => o.hasAttribute('selected')) : -1;
    morphKids(l, f);
    if (busy) return;
    if (l.tagName === 'INPUT') { if (l.type === 'checkbox' || l.type === 'radio') l.checked = f.hasAttribute('checked'); else if (l.value !== (f.getAttribute('value') ?? '')) l.value = f.getAttribute('value') ?? ''; }
    else if (l.tagName === 'TEXTAREA') { if (l.value !== l.defaultValue) l.value = l.defaultValue; }
    else if (l.tagName === 'SELECT') l.selectedIndex = Math.max(0, sel);
  });
  while (live.childNodes.length > kids.length) live.lastChild.remove();
}
function render(keepId) {
  countView(S.tab === 'enemies' ? 'know:' + (S.know?.topic || 'top') : S.tab === 'builds' ? 'builds:' + (S.buildView || 'presets') : S.tab);
  try { sessionStorage.setItem('ptr-tab', JSON.stringify({ tab: S.tab, from: S.kotsuboFrom })); } catch { /* 覚えられなくても動く */ }  // 読み込み直したとき（引いて更新・ブラウザの更新）に、同じタブへ戻すため
  morphHTML(document.getElementById('tabs'), TABS.map(t => `<button data-act="tab" data-v="${t.id}" ${S.tab === t.id ? 'aria-current="page"' : ''}><span class="tab-ico" style="-webkit-mask-image:url('icons/tabs/${t.icon || t.id}.png');mask-image:url('icons/tabs/${t.icon || t.id}.png')" aria-hidden="true"></span>${t.name}</button>`).join(''));  // 下のタブも変わった所だけ書き換える（毎回作り直すとアイコンが点滅する）
  BAR = '';
  const moving = Object.fromEntries([...document.querySelectorAll('.wheel')].filter(w => w._moving).map(w => [w.dataset.wheel, w._target ?? w.scrollTop]));  // タップで動かしている途中なら、行き先へ
  const v = { record: viewRecord, history: viewHistory, stats: viewStats, builds: viewBuilds, enemies: viewKnowledge, kotsubo: viewKotsubo }[S.tab];
  if (keepId) patchKeeping(document.getElementById('view'), v(), keepId);
  else morphHTML(document.getElementById('view'), v());
  if (S.tab === 'record') { initWheels(moving); initDateStrip(); }
  if (S.tab === 'enemies') initWheels(moving);  // 知識タブのボス不明チェッカー
  // みんなの統計：選んでいる分析のタブが見える位置まで、タブの列を横に動かす
  { const tb = document.querySelector('.g-tabs'), on = tb?.querySelector('[aria-selected="true"]');
    if (on) { const x = on.getBoundingClientRect().left - tb.getBoundingClientRect().left + tb.scrollLeft; if (x < tb.scrollLeft || x + on.offsetWidth > tb.scrollLeft + tb.clientWidth) tb.scrollLeft = x - (tb.clientWidth - on.offsetWidth) / 2; } }
  document.getElementById('appsub').textContent = appSub();
  // 右上のボタンは「（今のタブ名）の使い方」
  const helpLabel = document.querySelector('[data-act=help] span');
  // 幅の狭いスマホでは「使い方」だけにして、タイトル横の小壺の場所をあける
  if (helpLabel) helpLabel.textContent = S.tab === 'kotsubo' ? '遊び方' : innerWidth < (document.getElementById('k-crown')?.hidden === false ? 460 : 400) ? '使い方' : `${TABS.find(t => t.id === S.tab)?.name ?? ''}の使い方`;
  { const lb = document.querySelector('[data-act=kLock]'); if (lb) lb.hidden = S.tab !== 'kotsubo'; }  // 画面ロックは小壺のときだけ
  document.querySelector('[data-act=menu]')?.classList.toggle('due', backupState().due || codeNoticeDue() || newsUnseen());
  morphHTML(document.getElementById('actionbar'), BAR ? `<div class="action-bar"><div class="in">${BAR}</div></div>` : '');
  document.querySelector('.app').classList.toggle('has-bar', !!BAR);
  renderSheet();
  if (pendingY !== null && lockY === null) { window.scrollTo(0, pendingY); pendingY = null; }
  syncDraft();
  save(db);
  if (prefs().online?.join || prefs().online?.pendingDelete?.length) scheduleSync();
  if (cloud().on) scheduleCloud();
}
// プリセットの作りかけ（編集中のもの）は、操作のたびに prefs().draft に残す。別のタブへ行ったり、アプリが閉じたりしても、
// ビルドタブの「未完成」から続きを再開できる。何も選んでいない新規や、保存済みから何も変えていない編集は残さない
function syncDraft() {
  const ed = S.edit;
  if (!ed || ed.type !== 'preset') return;
  const d = ed.data;
  const worth = ed.isNew ? !!(d.charId || d.style || d.weaponType || d.weaponName || (!d.nameAuto && d.name)) : JSON.stringify(d) !== JSON.stringify(presetById(d.id));
  if (worth) prefs().draft = ed; else if (prefs().draft?.data.id === d.id) delete prefs().draft;
}
let toastTimer;
// action を渡すと、通知の右側にボタンが付く（例：取り消す）
function toast(msg, action) {
  const el = document.getElementById('toast');
  el.innerHTML = `<div class="toast ${action ? 'with-action' : ''}" role="status"><span>${esc(msg)}</span>${action ? `<button class="toast-btn" data-act="${action.act}">${action.label}</button>` : ''}</div>`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.innerHTML = ''; if (action) S.undo = null; }, action ? 6000 : 1800);
}

// ---------- events ----------
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  // 統計の表の「深度」の選択肢は、ほかの所を押したら閉じる
  if ((S.mxDepOpen || S.rkDepOpen) && !e.target.closest('.mx-dd')) { S.mxDepOpen = S.rkDepOpen = false; if (!t) { render(); return; } }
  if (!t) return;
  const a = t.dataset.act, v = t.dataset.v, f = S.form;
  if (a !== 'delRun' && a !== 'eDel' && a !== 'loadSample' && a !== 'wipe' && a !== 'draftDel' && a !== 'newPreset' && a !== 'onlineLeave' && a !== 'cloudOff' && a !== 'buildReport' && a !== 'adminOp') S.confirmDel = null;
  switch (a) {
    case 'tab': if (v === 'enemies' && S.tab === v && S.know) S.know.topic = '';  // 知識タブを開いているときにもう一度押すと、項目の一覧に戻る
      if (S.edit && v !== 'builds') S.edit = null; S.tab = v; S.sheet = null; S.lossPick = false; scrollTop(); break;  // 作りかけは prefs().draft に残っている
    case 'kotsuboOpen': if (S.tab === 'kotsubo') return; if (S.edit) S.edit = null; S.kotsuboFrom = S.tab; S.tab = 'kotsubo'; S.sheet = null; startKotsubo(); scrollTop(); break;
    case 'kotsuboBack': S.tab = S.kotsuboFrom || 'record'; scrollTop(); break;
    case 'menu': S.sheet = { type: 'menu' }; break;
    case 'backupOpen': S.sheet = { type: 'backup' }; S.confirmDel = null; break;
    case 'help': S.sheet = { type: 'help' }; break;
    case 'secretImage': S.sheet = { type: 'image' }; break;
    case 'scanSample': S.sheet = { type: 'scanSample' }; break;
    case 'guide': S.sheet = { type: 'guide' }; break;
    case 'guideClose': prefs().onboarded = true; if (CHANGELOG[0]) prefs().seenNews = CHANGELOG[0].v; S.sheet = null; break;  // はじめての人には、今の版をもう見たことにする
    case 'install': installPrompt?.prompt(); installPrompt = null; return;
    case 'exportJson':
      exportJson(db).then(res => {
        if (res === 'cancelled') { toast('保存をやめました'); return; }
        prefs().lastBackupAt = Date.now(); prefs().lastBackupRuns = liveRuns().length; prefs().backupSnoozeUntil = 0;
        render(); toast(res === 'shared' ? 'バックアップを渡しました' : 'バックアップを保存しました');
      });
      return;
    case 'backupLater': prefs().backupSnoozeUntil = Date.now() + 7 * 864e5; toast('7日後にまたお知らせします'); break;
    case 'exportCsv': exportCsv(csvRows()).then(res => toast(res === 'cancelled' ? '書き出しをやめました' : 'CSVを書き出しました')); return;
    case 'loadSample':
      if (!DEV_HOST) return;
      if (S.confirmDel !== 'sample') { S.confirmDel = 'sample'; break; }
      replaceDb(seed()); db.runs.forEach(r => { r.sample = true; }); S.confirmDel = null; S.sheet = null; toast('サンプルデータを入れました'); break;
    case 'wipe':
      if (S.confirmDel !== 'wipe') { S.confirmDel = 'wipe'; break; }
      replaceDb({ runs: [], relics: [], presets: [] }); S.confirmDel = null; S.sheet = null; toast('すべてのデータを削除しました'); break;
    case 'pickDate': { const d = v === 'today' ? today() : v; f.date = d; f.dateMode = d === today() ? 'today' : 'pick'; if (v === 'today') S.dayStripX = 0; break; }
    case 'pickMode': prefs().pickMode = v === 'btn' ? 'btn' : 'wheel'; break;
    case 'pickLord': if (!pickLord(v)) return; scrollAfter('#pick-char'); break;
    case 'pickChar': pickChar(f.charId === v ? null : v); if (f.charId) scrollAfter('#pick-build'); break;  // もう一度押すと外す
    case 'wheelPick': { const w = t.closest('.wheel'); if (w) w._target = +t.dataset.i * WHEEL_H; if (w) w.scrollTo({ top: +t.dataset.i * WHEEL_H, behavior: 'smooth' }); return; }  // タップしたものを真ん中へ（止まったら選ばれる）
    case 'everdark': f.everdark = v === 'yes'; if (!lordsFor(f.everdark).some(l => l.id === f.lordId)) f.lordId = DEFAULT_LORD; break;  // 常夜にいない夜の王を選んでいたら、グラディウスに戻す
    case 'flag':
      if (f.flags.includes(v)) f.flags = f.flags.filter(x => x !== v);
      // 「地図欠損」と「ボス不明」はどちらか一方だけ。地変はどちらとも一緒に選べる
      else { const rival = { mapLoss: 'bossUnknown', bossUnknown: 'mapLoss' }[v]; f.flags = [...f.flags.filter(x => x !== rival), v]; }
      if (!f.flags.includes('shift')) f.shift = null;
      if (!f.flags.includes('event')) f.event = null;
      break;
    case 'shift': f.shift = f.shift === v ? null : v; break;
    case 'ev': f.event = f.event === v ? null : v; break;
    case 'moreOpen': S.moreOpen = true; break;
    case 'recOpt': prefs().recOptOpen = !recOptOpen(); break;
    case 'friendEdit': S.friendEdit = !S.friendEdit; break;
    case 'friendDel': prefs().friendNames = (prefs().friendNames || []).filter(x => x !== v); prefs().friends = (prefs().friends || []).map(x => x === v ? '' : x); [0, 1].forEach(i => { if (f['friend' + i] === v) f['friend' + i] = ''; });
      if (!(prefs().friendNames || []).length) S.friendEdit = false; save(db); toast(`「${v}」を候補から消しました`); break;
    case 'result': f.result = v; if (v === 'win') f.lossAt = null; break;
    case 'lossAt': f.lossAt = f.lossAt === v ? null : v; f.lossBy = null; break;
    case 'lossBy': f.lossBy = v; break;
    case 'lossBy1': f.lossBy1 = v || null; break;
    case 'match': f.match = f.match === v ? null : v; if (!S.editRun) prefs().match = f.match; break;
    case 'mode': f.mode = v; f.depth = v === 'deep' ? (f.depth || prefs().lastDepth || null) : null; if (!S.editRun) { prefs().mode = v; prefs().depth = f.depth; } break;
    case 'depth': f.depth = +v; if (!S.editRun) { prefs().depth = f.depth; prefs().lastDepth = f.depth; } break;
    case 'party': f.party = v; if (!S.editRun) prefs().party = v; break;
    case 'qstyleGroup': { const cur = STYLES.find(x => x.id === f.style); S.qStyleGroup = S.qStyleGroup === v || (S.qStyleGroup == null && cur && styleTop(cur) === v) ? '' : v; S.qStyleSchool = null; if (!cur || styleTop(cur) !== S.qStyleGroup) f.style = ''; if (S.qStyleGroup === 'support' || S.qStyleGroup === 'hybrid') f.style = S.qStyleGroup;  // サポートは下の選択がないので、押したらそのまま決まる
      if (!S.editRun && f.charId) (prefs().styleByChar ||= {})[f.charId] = f.style; break; }
    case 'qstyleSchool': { const cur = STYLES.find(x => x.id === f.style); S.qStyleSchool = v; if (cur?.group !== v) f.style = ''; if (!S.editRun && f.charId) (prefs().styleByChar ||= {})[f.charId] = f.style; break; }
    case 'qspec': { const a = f.spec || []; f.spec = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; break; }
    case 'qstyle': f.style = f.style === v ? '' : v; f.spec = []; if (!S.editRun && f.charId) (prefs().styleByChar ||= {})[f.charId] = f.style; break;  // 型（ビルドなしのとき）も、夜渡りごとに前回のものを覚えておく
    case 'preset': f.presetId = v || null; if (!S.editRun) (prefs().presetByChar ||= {})[f.charId] = f.presetId; break;
    case 'recWin': case 'recLoss': {
      const miss = recMissing(f);
      if (miss.length) { toast(`先に「${miss.join('・')}」を選んでください`); return; }
      if (a === 'recLoss') { S.lossPick = true; break; }
      f.result = 'win'; f.lossAt = null; saveRecord(); break;
    }
    case 'recLossAt': if (v === 'd1' || v === 'd2') { S.lossPick = v; break; } f.result = 'loss'; f.lossAt = v; f.lossBy = null; S.lossPick = false; saveRecord(); break;  // 1日目・2日目は、続けて相手を選ぶ
    case 'recLossBy': if (S.chain && !S.chain1) { S.chain1 = v; break; }  // 連戦：1体目を選んだら、続けて2体目（倒された相手）を選ぶ
      f.result = 'loss'; f.lossAt = S.lossPick; f.lossBy = v; f.lossBy1 = S.chain ? S.chain1 : null; S.lossPick = false; S.chain = false; S.chain1 = null; saveRecord(); break;
    case 'recChain': S.chain = !S.chain; S.chain1 = null; break;
    case 'recLossBack': S.chain = false; S.chain1 = null; S.lossPick = S.lossPick === 'd1' || S.lossPick === 'd2' ? true : false; break;  // 相手を選ぶ画面からは「どこで倒れた？」へ戻る
    case 'noteOpen': S.noteOpen = true; render(); document.getElementById('f-note')?.focus(); return;
    case 'save': saveRecord(); break;
    case 'editRun': {
      const r = db.runs.find(x => x.id === v);
      S.editRun = r.id;
      S.form = { dateMode: 'pick', date: r.date || today(), lordId: r.lordId, everdark: !!r.everdark, flags: [...(r.flags || [])], shift: r.shift ?? null, mode: r.mode || 'normal', depth: r.depth ?? null,
        party: r.party || 'trio', match: r.match ?? null, mate0: (r.mates || [])[0] || '', mate1: (r.mates || [])[1] || '', lossBy1: r.lossBy1 ?? null, charId: r.charId, result: r.result, lossAt: r.lossAt ?? null, lossBy: r.lossBy ?? null, presetId: r.presetId ?? null, origPresetId: r.presetId ?? null, note: r.note || '', level: r.level || '', deaths: r.deaths ?? '', style: r.style || '', spec: [...(r.spec || [])],
        event: r.event ?? null, kills: r.kills ?? '', flasks: r.flasks ?? '', runes: r.runes ?? '', friend0: (r.friends || [])[0] || '', friend1: (r.friends || [])[1] || '', boss1: r.boss1 || '', boss2: r.boss2 || '', mateStyle0: (r.mateStyles || [])[0] || '', mateStyle1: (r.mateStyles || [])[1] || '' };
      S.tab = 'record'; S.openRun = null; S.dayStripX = null; scrollTop(); break;
    }
    case 'cancelEdit': S.editRun = null; S.form = blankForm(); S.tab = 'history'; break;
    case 'openRun': S.openRun = S.openRun === v ? null : v; break;
    case 'delRun':
      if (S.confirmDel !== v) { S.confirmDel = v; break; }
      { const r = db.runs.find(r => r.id === v); r.deleted = true; r.updatedAt = Date.now(); } S.confirmDel = null; S.openRun = null;
      S.undo = { type: 'del', id: v }; toast('削除しました', { act: 'undo', label: '元に戻す' }); break;
    case 'hf': S.hist.result = v; S.openRun = null; break;
    case 'hfClear': S.hist = { result: 'all', lord: '', char: '' }; S.openRun = null; break;
    case 'sf': S.stats[t.dataset.k] = v; if (t.dataset.k === 'period' && v === 'custom') { S.stats.mTo ||= today(); S.stats.mFrom ||= daysAgo(6); } break;  // 指定は、はじめ直近7日を入れておく
    case 'drill': S.stats.drill[t.dataset.k] = v; scrollTop(); break;
    case 'undrill': delete S.stats.drill[v]; break;
    case 'undrillAll': S.stats.drill = {}; break;
    case 'heatBy': S.stats.heatBy = v; break;
    case 'statsScope': S.stats.scope = v; scrollTop(); break;
    case 'lordSort': S.stats.lordSort = v; break;
    // 分析のカードの操作は、今見ている方（みんな＝g〜／自分＝m〜）の状態を変える
    case 'gEver': { const K = statsK(); S.stats[K + 'Ever'] = !S.stats[K + 'Ever']; S.stats[K + 'Open'] = null; S.stats[K + 'Cell'] = null; break; }
    case 'gTab': { const K = statsK(); S.stats[K + 'Tab'] = v; S.stats[K + 'Open'] = null; break; }
    case 'gSort': S.stats[statsK() + 'Sort'] = v; break;
    case 'laLord': S.stats[statsK() + 'LaLord'] = v; break;  // 夜の王 分析（12/16）
    case 'laEver': S.stats[statsK() + 'LaEver'] = v; break;
    case 'laQ': S.stats[statsK() + 'LaQ'] = v; break;
    case 'laSg': { const k = statsK() + 'LaSg', a = Array.isArray(S.stats[k]) ? S.stats[k] : []; S.stats[k] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; break; }  // 型の内訳の大きな型を開閉
    case 'laOpen': { const k = statsK() + 'LaOpen'; S.stats[k] = S.stats[k] === v ? null : v; break; }  // 誰で行く？の夜渡りを押すと型の内訳
    case 'laInfo': S.laInfo = !S.laInfo; break;
    case 'rankKind': S.stats[statsK() + 'Rank'] = v; S.stats[statsK() + 'RankOpen'] = null; break;
    case 'rankOpen': { const k = statsK() + 'RankOpen'; S.stats[k] = S.stats[k] === v ? null : v; S.stats[k + '2'] = null; break; }
    case 'rankOpen2': { const k = statsK() + 'RankOpen2'; S.stats[k] = S.stats[k] === v ? null : v; break; }
    case 'mxDeep': S.stats[statsK() + 'MxDeep'] = v === 'deep'; break;
    case 'mxDepOpen': S.mxDepOpen = !S.mxDepOpen; S.rkDepOpen = false; break;
    case 'rkDepOpen': S.rkDepOpen = !S.rkDepOpen; S.mxDepOpen = false; break;
    case 'rkDepClear': S.stats[statsK() + 'RkDepths'] = []; S.stats[statsK() + 'RankOpen'] = null; S.rkDepOpen = false; break;
    case 'rkDepth': { const k = statsK() + 'RkDepths', s = new Set(S.stats[k] || []); if (s.has(v)) s.delete(v); else s.add(v); S.stats[k] = [...s].sort(); S.stats[statsK() + 'RankOpen'] = null; break; }
    case 'mxDepClear': S.stats[statsK() + 'MxDepths'] = []; S.stats[statsK() + 'Cell'] = null; S.mxDepOpen = false; break;
    case 'mxDepth': { const k = statsK() + 'MxDepths', s = new Set(S.stats[k] || []); if (s.has(v)) s.delete(v); else s.add(v); S.stats[k] = [...s].sort(); S.stats[statsK() + 'Cell'] = null; break; }  // 深度はいくつでも選べる
    case 'rkFoeAt': S.stats[statsK() + 'FoeAt'] = ['d1', 'd2', 'final'].includes(v) ? v : 'd1'; S.stats[statsK() + 'RankOpen'] = null; break;  // 統計のランキング「敗北した敵」：道中／最終戦
    case 'rkMode': if (['deep', 'normal', 'all'].includes(v)) S.stats[statsK() + 'RkMode'] = v; break;  // 統計のランキング：深き／浅き／両方
    case 'mxVal': S.stats[statsK() + 'MxVal'] = v; break;
    case 'mxEver': S.stats[statsK() + 'MxEver'] = v; S.stats[statsK() + 'Cell'] = null; break;
    case 'gMin': S.stats[statsK() + 'Min'] = v; break;
    case 'gOpen': { const K = statsK() + 'Open'; S.stats[K] = S.stats[K] === v ? null : v; break; }
    case 'gCell': { const K = statsK() + 'Cell'; S.stats[K] = S.stats[K] === v ? null : v; break; }
    case 'statJump': { const h = [...document.querySelectorAll('.card-sec h2')].find(x => x.textContent === v); if (h) window.scrollTo({ top: h.closest('.card-sec').getBoundingClientRect().top + window.scrollY - 76, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); if (!h) toast('この条件では、その表はありません'); return; }
    case 'enemyRetry': S.enemy.failed = false; S.enemy.retry = (S.enemy.retry || 0) + 1; break;
    case 'globalRetry': resetGlobal(); Object.values(GLOBALS).forEach(x => { x.failed = false; }); break;
    case 'gParty': S.stats.gParty = v; break;
    case 'gPeriod': S.stats.gPeriod = v; if (v === 'custom' && !S.stats.gTo) S.stats.gTo = today(); break;
    case 'undo': { const u = S.undo; S.undo = null; document.getElementById('toast').innerHTML = ''; clearTimeout(toastTimer);
      const r = u && db.runs.find(x => x.id === u.id); if (!r) return;
      r.deleted = u.type === 'add'; r.updatedAt = Date.now(); if (u.type === 'del') r.editedAt = Date.now();
      toast(u.type === 'add' ? '記録を取り消しました' : '戦績を元に戻しました'); break; }
    case 'enemyCat': S.enemy.cat = +v; S.enemy.open = null; S.enemy.limit = ENEMY_PAGE; break;
    case 'enemyParty': S.enemy.party = v; S.enemy.partyOpen = false; break;
    case 'enemyPartyOpen': S.enemy.partyOpen = true; break;
    case 'enemyDepth': S.enemy.depth = Math.max(0, Math.min(5, +v || 0)); S.enemy.depthOpen = false; break;
    case 'enemyDepthOpen': S.enemy.depthOpen = true; break;
    case 'enemyLordOpen': S.enemy.lordOpen = true; break;
    case 'enemyBaseOpen': S.enemy.baseOpen = true; break;
    case 'enemyFieldOpen': S.enemy.fieldOpen = true; break;
    case 'enemyMobOpen': S.enemy.mobOpen = true; break;
    case 'enemyMob': S.enemy.mob = v; S.enemy.mobOpen = false; S.enemy.open = null; break;
    case 'enemyField': S.enemy.field = v; S.enemy.fieldOpen = false; S.enemy.open = null; break;
    case 'enemyBase': S.enemy.base = v; S.enemy.baseOpen = false; S.enemy.open = null; break;
    case 'enemyLord': S.enemy.lord = v; S.enemy.lordOpen = false; S.enemy.open = null; break;
    case 'enemySec': S.enemy.closed[v] = !S.enemy.closed[v]; break;
    case 'enemyOpen': { S.enemy.anchor = { v, top: t.getBoundingClientRect().top }; const k = v.startsWith('g:') ? v : +v; S.enemy.open = S.enemy.open === k ? null : k; S.enemy.sub = null; S.enemy.mode = 'normal'; break; }
    case 'enemySub': S.enemy.sub = +v; break;
    case 'enemyMode': S.enemy.mode = v; S.enemy.sub = null; break;
    case 'enemyMore': S.enemy.limit += ENEMY_PAGE; break;
    case 'statsMore': (S.statsMore ||= {})[v] = true; break;
    case 'bv': S.buildView = v; break;
    case 'draftResume': S.edit = prefs().draft; S.confirmDel = null; scrollTop(); break;
    case 'draftDel': if (S.confirmDel !== 'draft') { S.confirmDel = 'draft'; break; } delete prefs().draft; save(db); S.confirmDel = null; toast('未完成のプリセットを破棄しました'); break;  // 12/6：保存しないと、開き直したときに下書きが戻っていた
    case 'newPreset': if (prefs().draft && S.confirmDel !== 'newPreset') { S.confirmDel = 'newPreset'; break; } S.confirmDel = null; S.edit = { type: 'preset', isNew: true, open: { char: true }, data: { id: uid(), name: '', nameAuto: true, charId: null, vesselId: null, normal: [null, null, null], deep: [null, null, null] } }; scrollTop(); break;
    case 'editPreset': S.edit = { type: 'preset', open: {}, data: structuredClone(presetById(v)) }; scrollTop(); break;
    case 'streakFlip': S.stats.streak = S.stats.streak === 'deep' ? 'normal' : 'deep'; break;  // 統計の連勝：浅き夜 ⇄ 深き夜
    case 'runBuild': if (!presetById(v)) return; S.tab = 'builds'; S.buildView = ''; S.sheet = null; S.edit = { type: 'preset', open: {}, data: structuredClone(presetById(v)) }; scrollTop(); break;  // 履歴のビルド名から、そのビルドを開く
    case 'eChar': {
      const d = S.edit.data; d.charId = v;  // 遺物はそのまま。献器は遺物の色から自動で決め直す
      break;
    }
    case 'eVessel': {
      const d = S.edit.data; d.vesselId = v; S.edit.open.vessel = false;
      let removed = 0;
      ['normal', 'deep'].forEach(k => { d[k] = d[k].map((r, i) => { if (r && !fits(VESSEL[v][k][i], r)) { removed++; return null; } return r; }); });
      if (removed) toast(`枠の色が合わない遺物を${removed}つ外しました`);
      break;
    }
    case 'disc': S.edit.open[v] = t.dataset.open !== 'true'; break;
    case 'nameEdit': { S.edit.editingName = true; render(); const el = document.getElementById('e-name'); el?.focus(); el?.select(); return; }
    case 'nameDone': { const d = S.edit.data; if (!d.name.trim()) d.nameAuto = true; S.edit.editingName = false; break; }
    case 'nameAuto': { const d = S.edit.data; d.nameAuto = true; d.name = ''; S.edit.editingName = false; break; }
    // 型：近接／スペル → 魔術／祈祷 → 種類。特化以外にしたら「何特化」は消す
    case 'eStyleGroup': { const d = S.edit.data; S.edit.styleGroup = v; S.edit.styleSchool = null; const cur = STYLES.find(x => x.id === d.style);
      if (!cur || cur.old || styleTop(cur) !== v) { d.style = null; d.spec = []; }
      if (v !== 'melee') d.weaponType = null; break; }  // メイン武器は近接の中だけで選ぶ（狙いはスペル・戦技もあるので残す。12/8）
    case 'eStyleSchool': { const d = S.edit.data; S.edit.styleSchool = v; const cur = STYLES.find(x => x.id === d.style); if (cur?.group !== v) { d.style = null; d.spec = []; } break; }
    case 'eStyle': { const d = S.edit.data; d.style = d.style === v ? null : v; const st = STYLES.find(x => x.id === d.style);
      if (!st?.needSpec) d.spec = []; else d.spec = (d.spec || []).filter(x => (st.needSpec === 'sorc' ? SPEC_SORC : SPEC_INC).includes(x)); break; }
    case 'eSpec': { const d = S.edit.data; d.spec ||= []; d.spec = d.spec.includes(v) ? d.spec.filter(x => x !== v) : [...d.spec, v]; break; }
    case 'eWeapon': { const d = S.edit.data; d.weaponType = d.weaponType === v ? null : v; break; }
    case 'wpnOpen': S.sheet = { type: 'wpn', cat: null, q: '' }; loadSpl(); if (!WPN && !wpnLoading) { wpnLoading = true; import('../data/dex_weapons.js').then(m => { WPN = m.ROWS; renderSheet(); }, () => { wpnLoading = false; }); } break;
    case 'wpnCat': S.sheet.cat = v || null; S.sheet.catOpen = false; renderSheet(); return;
    case 'wpnPick': { const d = S.edit?.data; if (!d) break; const t = targetsOf(d);  // 押すたびに足す・外す（12/8。4つまで）
      if (t.includes(v)) d.weaponName = t.filter(x => x !== v).join(TARGET_SEP);
      else if (t.length < TARGET_MAX) d.weaponName = [...t, v].join(TARGET_SEP);
      else { toast(`狙いは${TARGET_MAX}つまでです`); return; }
      keepSheetScroll(); break; }
    case 'eWpnDel': { const d = S.edit?.data; if (d) d.weaponName = targetsOf(d).filter(x => x !== v).join(TARGET_SEP); break; }
    case 'eWtypeDel': { const d = S.edit.data; d.weaponTypes = weaponTypesOf(d).filter(x => x !== v); d.weaponType = d.weaponTypes[0] || null; break; }
    case 'eSlotMode': { const sl = S.edit.slot; if (sl.mode !== v) { sl.mode = v; sl.data.special = null; } break; }
    case 'eSpecial': S.edit.slot.data.special = v; break;
    case 'pubInfo': S.edit.pubInfo = !S.edit.pubInfo; break;
    case 'buildInfo': S.buildInfo = !S.buildInfo; break;
    case 'pubListInfo': S.pubListInfo = !S.pubListInfo; break;  // みんなのビルドの ! ：説明を出す・隠す  // ビルドの一覧の ! ：説明を出す・隠す
    case 'scanHow': S.edit.scanHow = !S.edit.scanHow; break;  // スクショから読み取る：使い方を出す・隠す
    case 'scanPaste': { const f = S.edit?.pasted; if (S.edit) S.edit.pasted = null; if (f && (v === 'normal' || v === 'deep')) runScan(v, f); break; }  // 貼り付けた画像を、表・深層として読み取る
    case 'discInfo': { S.edit.info ||= {}; S.edit.info[v] = !S.edit.info[v]; if (S.edit.info[v]) S.edit.open[v] = true; break; }  // 見出しの横の ! ：説明を出す（閉じていれば開く）  // 「みんなに公開」の ! を押すと説明を出す・隠す
    case 'openSlot': {
      const k = t.dataset.k, i = +v, cur = S.edit.data[k][i];
      S.edit.slotY = lockY ?? window.scrollY;  // 閉じたらこの位置に戻る
      S.edit.slot = { k, i, existed: !!cur, fresh: !cur, mode: cur && cur.special ? SPECIAL[cur.special].type : 'normal', data: cur ? structuredClone(cur) : { size: 3, color: 'red', kind: k, effects: [null, null, null], demerits: [null, null, null] } };
      // 新しい枠は、適合する献器がある色から始める
      if (!cur) S.edit.slot.data.color = COLORS.map(c => c.id).find(canColor) || 'red';
      // 空き枠・固定効果の遺物は、そのまま効果選択を開く（1タップで選べるように）
      if (!cur) S.sheet = { type: 'eff', kind: 'effects', idx: 0, cat: null, q: '', open: null };
      else if (cur.special) S.sheet = { type: 'eff', kind: 'effects', idx: 0, cat: '__' + SPECIAL[cur.special].type, q: '', open: null };
      scrollTop(); break;
    }
    case 'pickSpecial': S.sheet = { type: 'eff', kind: 'effects', idx: 0, cat: '__' + SPECIAL[S.edit.slot.data.special].type, q: '', open: null }; break;
    case 'sPickSpecial': {
      const { k, i } = S.edit.slot; const sp = SPECIAL[v];
      if (!specialOk(sp)) { toast('適合する献器がないため選べません'); return; }
      S.edit.data[k][i] = { special: sp.id, color: sp.color || S.edit.slot.data.color || 'red', kind: 'normal', effects: [null, null, null], demerits: [null, null, null], size: sp.effects.length };
      leaveSlot(); S.sheet = null; toast(`${sp.name}を入れました`); break;
    }
    case 'sPickShop': { const sd = S.edit.slot.data, row = SHOP_SETS[+v]; if (!row) break; const [c, ids] = row;
      if (!canColor(c)) { toast('適合する献器がないため選べません'); return; }
      Object.assign(sd, { special: null, color: c, effects: [...ids, null, null, null].slice(0, 3), demerits: [null, null, null] }); S.edit.slot.mode = 'normal'; S.edit.slot.fresh = false;
      S.sheet = null; toast('店売りの遺物を入れました'); break; }
    case 'slotEffX': { const sd = S.edit.slot.data, j = +v; sd[t.dataset.k][j] = null; if (t.dataset.k === 'effects') sd.demerits[j] = null; break; }  // 登録中の効果を×で外す（12/6）
    case 'relicFold': { S.edit.fold ||= {}; S.edit.fold[v] = !S.edit.fold[v]; break; }
    case 'rdFold': { const on = t.getAttribute('aria-expanded') !== 'true'; t.setAttribute('aria-expanded', String(on)); const rows = t.nextElementSibling; if (rows) rows.hidden = !on; return; }  // みんなのビルド：表・深層の遺物を見出しのタップでたたむ（画面は作り直さない。12/6）
    case 'relicSec': { S.edit.secHide ||= {}; S.edit.secHide[v] = !S.edit.secHide[v]; break; }  // 表・深層の遺物を隠す（12/6）  // 登録した遺物の効果をたたむ（12/6）
    case 'bsTile': { const on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', String(on)); t.querySelector('.now').hidden = on; t.querySelector('.base').hidden = !on; return; }  // ビルドステータスの最大HPなど：押すと初期の値（画面は作り直さない）
    case 'eSize': S.edit.slot.data.size = +v; break;
    case 'eColor': if (canColor(v)) S.edit.slot.data.color = v; else { toast('適合がありません'); return; } break;  // 色は4つを1行に。合う献器がない色はグレーで、押すと知らせる（12/6）
    case 'pickEff': { const cur = S.edit.slot.data[t.dataset.k][+v]; const e = cur && ALL_EFF[cur]; S.sheet = { type: 'eff', kind: t.dataset.k, idx: +v, cat: e ? e.cat : null, q: '', open: e && FAM[e.fid].opts ? e.fid : null }; break; }
    case 'sheetFold': { const f = (S.sheet.fold ||= {}), cur = v in f ? f[v] : t.dataset.def === 'true'; f[v] = !cur; keepSheetScroll(); renderSheet(); return; }  // 効果を選ぶ画面の中の見出しでたたむ（12/6）
    case 'sCat': S.sheet.cat = v || null; S.sheet.catOpen = false; renderSheet(); return;
    case 'sCatOpen': S.sheet.catOpen = !S.sheet.catOpen; renderSheet(); return;
    case 'sPickEff': { const sd = S.edit.slot.data; if (sd.special && S.sheet.kind === 'effects') { sd.special = null; S.edit.slot.mode = 'normal'; } S.edit.slot.fresh = false; sd[S.sheet.kind][S.sheet.idx] = v || null; if (S.sheet.kind === 'effects' && !demeritAllowed(ALL_EFF[v])) sd.demerits[S.sheet.idx] = null; S.sheet = null; break; }
    case 'sOpen': S.sheet.open = S.sheet.open === v ? null : v; renderSheet(); return;
    case 'sClose': {
      // 空き枠から開いて何も選ばずに閉じたら、プリセットの画面に戻る
      const sl = S.edit?.slot; if (sl?.fresh && !sl.data.special && !sl.data.effects.some(Boolean)) leaveSlot();
      S.sheet = null; break;
    }
    case 'eSlotSave': {
      const { k, i, data: r, mode } = S.edit.slot;
      if (mode !== 'normal') {
        if (!r.special) { toast('遺物を選んでください'); break; }
        const sp = SPECIAL[r.special];
        if (!specialOk(sp)) { toast('適合する献器がないため選べません'); break; }
        S.edit.data[k][i] = { special: sp.id, color: sp.color || r.color || 'red', kind: 'normal', effects: [null, null, null], demerits: [null, null, null], size: sp.effects.length };
        leaveSlot(); break;  // 置き換えたので「要確認」も外れる
      }
      r.special = null; delete r.check;
      if (!canColor(r.color)) { toast('この色だと適合する献器がありません。色を選び直してください'); break; }
      // 効果のある行だけを詰めて保存し、大きさは効果の数から決める
      const rows = [0, 1, 2].filter(j => r.effects[j]).map(j => [r.effects[j], k === 'deep' && demeritAllowed(ALL_EFF[r.effects[j]]) ? r.demerits[j] : null]);
      r.effects = [0, 1, 2].map(j => rows[j] ? rows[j][0] : null);
      r.demerits = [0, 1, 2].map(j => rows[j] ? rows[j][1] : null);
      r.size = rows.length;
      S.edit.data[k][i] = rows.length ? r : null;
      if (!rows.length) toast('効果が空なので、枠を空にしました');
      leaveSlot(); break;
    }
    case 'effX': {
      // プリセットの画面で、遺物の効果を1つだけすぐ消す（デメリットだけ・遺物ごと、も可）。残った効果は上に詰める
      const k = t.dataset.k, i = +t.dataset.i, j = +t.dataset.j, w = t.dataset.w, d = S.edit.data, r = d[k][i];
      if (!r) return;
      S.undoRelic = { k, i, r: structuredClone(r), id: d.id };
      let msg;
      if (w === 'relic') { d[k][i] = null; msg = '遺物を外しました'; }
      else if (w === 'dem') { r.demerits[j] = null; msg = 'デメリットを消しました'; }
      else {
        const rows = [0, 1, 2].filter(x => x !== j && r.effects[x]).map(x => [r.effects[x], r.demerits?.[x] ?? null]);
        r.effects = [0, 1, 2].map(x => rows[x]?.[0] ?? null); r.demerits = [0, 1, 2].map(x => rows[x]?.[1] ?? null); r.size = rows.length;
        if (!rows.length) d[k][i] = null;
        msg = rows.length ? '効果を消しました' : '効果がなくなったので、枠を空にしました';
      }
      toast(msg, { act: 'undoEffX', label: '元に戻す' }); break;
    }
    case 'undoEffX': { const u = S.undoRelic; S.undoRelic = null; document.getElementById('toast').innerHTML = ''; clearTimeout(toastTimer);
      if (!u || S.edit?.data?.id !== u.id) return; S.edit.data[u.k][u.i] = u.r; toast('元に戻しました'); break; }
    case 'eSlotClear': { const { k, i } = S.edit.slot; S.edit.data[k][i] = null; leaveSlot(); break; }
    case 'eSlotCancel': leaveSlot(); break;
    case 'eSave': {
      const d = S.edit.data;
      { const st = STYLES.find(x => x.id === d.style);  // 型の必須の選択
        if (st?.needWeapon && !effWeapon(d)) { toast('得意武器がない夜渡りの「特定武器」は、メイン武器を選んでください'); S.edit.open.style = true; break; }
        if (st?.needSpec && !(d.spec || []).length) { toast('「特化」は、何特化かを選んでください'); S.edit.open.style = true; break; } }
      if (d.public && (ngHit(d.nameAuto ? '' : d.name) || ngHit(d.weaponName) || ngHit(d.pubNote))) { toast('名前・武器名・メモに不適切な言葉が含まれているため、公開できません。直してから保存してください'); return; }
      if (d.nameAuto || !d.name.trim()) { d.nameAuto = true; d.name = autoName(d); }
      else d.name = d.name.slice(0, NAME_MAX);
      const wasPublic = !!presetById(d.id)?.public;
      const old = presetById(d.id);
      if (old && JSON.stringify(buildSnapshot(old)) !== JSON.stringify(buildSnapshot(d)) && db.runs.some(r => r.presetId === d.id && (r.presetRev || 1) === presetRev(old))) {
        d.history = [...(old.history || []), { rev: presetRev(old), ...buildSnapshot(old) }];
        d.rev = presetRev(old) + 1;
      }
      const i = db.presets.findIndex(x => x.id === d.id);
      if (i < 0 && !d.createdAt) d.createdAt = Date.now();  // 新しく作ったときの日時
      i >= 0 ? (db.presets[i] = d) : db.presets.push(d);
      toast('保存しました'); S.edit = null; delete prefs().draft;
      // みんなに公開：載せる・更新する・取り下げる
      if (d.public) postOnline({ type: 'build_put', id: d.id, name: presetName(d), charId: d.charId || '', data: publicPayload(d) })
        .then(res => { if (res?.error === 'banned') { d.public = false; toast('このビルドは、管理人の判断で公開できなくなっています'); render(); return; } if (res?.error === 'ng') { d.public = false; toast('不適切な言葉が含まれているため、公開できませんでした'); render(); } else if (!res?.ok) throw new Error(); else { PUB.at = 0; toast('保存して、みんなに公開しました'); } })
        .catch(() => toast('公開できませんでした。通信できる所で、もう一度保存してください'));
      else if (wasPublic) postOnline({ type: 'build_del', id: d.id }).then(() => { PUB.at = 0; toast('公開を取り下げました'); }, () => {});
      break;
    }
    case 'eDel': {
      if (S.confirmDel !== 'edit') { S.confirmDel = 'edit'; break; }
      const id = S.edit.data.id;
      if (presetById(id)?.public) postOnline({ type: 'build_del', id }).then(() => { PUB.at = 0; }, () => {});
      const target = presetById(id);
      if (db.runs.some(r => r.presetId === id)) target.deleted = true;  // 戦績で使っていれば「削除済み」として残す
      else db.presets = db.presets.filter(p => p.id !== id);
      if (S.form.presetId === id) S.form.presetId = null;
      S.confirmDel = null; S.edit = null; delete prefs().draft; toast('削除しました'); break;
    }
    case 'eDup': {
      // 保存済みの中身をコピーして、新しいプリセットとして作り始める（元のプリセットは変わらない）
      const src = structuredClone(presetById(S.edit.data.id));
      const { rev, history, deleted, imported, importedAt, ...rest } = src;  // 複製したものは自分のプリセットになる
      const named = !rest.nameAuto && rest.name?.trim();
      S.edit = { type: 'preset', isNew: true, open: {}, data: { ...rest, id: uid(), name: named ? `${rest.name}（コピー）` : '', nameAuto: !named, public: false } };
      scrollTop(); toast('複製しました。直して保存すると新しいプリセットになります'); break;
    }
    case 'eImage': {  // ビルドを画像にする（12/4 おたより）。スマホは共有シート（写真に保存できる）、ほかはダウンロード
      const d = S.edit?.data; if (!d) return;
      toast('画像を作っています…');
      import('./buildimg.js').then(m => m.buildImageBlob(d, { presetName, charName: id => CHAR[id]?.name ?? '', styleText, relicName, ALL_EFF, SPECIAL, LORD })).then(async blob => {
        if (!blob) throw new Error('no image');
        const fname = `${presetName(d).replace(/[\/:*?"<>|]/g, '_').slice(0, 40) || 'build'}.png`, file = new File([blob], fname, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* 閉じただけ */ } return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast('画像を保存しました');
      }).catch(err => { console.error(err); toast('画像を作れませんでした'); });
      return;
    }
    case 'eGot': { const r = S.edit?.data?.[t.dataset.k]?.[+v]; if (r) r.got = !r.got; break; }
    case 'eMine': { const t = presetById(S.edit.data.id); if (t) { delete t.imported; delete t.importedAt; } delete S.edit.data.imported; delete S.edit.data.importedAt; toast('マイプリセットに移しました'); break; }
    case 'eCancel': S.edit = null; delete prefs().draft; save(db); break;
    case 'eShare': {
      // 保存済みの内容を共有する（直している途中の内容は、保存してから）
      const sp = presetById(S.edit.data.id);
      const url = shareUrl(sp);
      const changed = JSON.stringify(buildSnapshot(sp)) !== JSON.stringify(buildSnapshot(S.edit.data));
      if (navigator.share) navigator.share({ title: `ビルド「${presetName(sp)}」`, text: `夜渡り日記のビルド「${presetName(sp)}」`, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => toast('共有リンクをコピーしました'), () => toast('コピーできませんでした'));
      if (changed) toast('保存済みの内容を共有します（直した分は、保存してから共有してください）');
      return;
    }
    case 'importOpen': S.sheet = { type: 'import' }; break;
    case 'publicOpen': S.buildView = 'public'; loadPublic(true); scrollTop(); break;
    case 'pubClose': S.buildView = 'presets'; scrollTop(); break;
    case 'buildScope': if ((S.buildView === 'public' ? 'public' : 'presets') === v) break; S.buildView = v; if (v === 'public') loadPublic(true); scrollTop(); break;
    case 'pubChar': S.pubChar = S.pubChar === v ? '' : v; break;
    case 'pubLord': S.pubLord = S.pubLord === v ? '' : v; S.pubLordOpen = false; break;  // みんなのビルドを夜の王で絞る（12/3）
    case 'pubLordOpen': S.pubLordOpen = !S.pubLordOpen; break;
    case 'eLord': { const d = S.edit.data, ls = (d.lords || []).filter(id => LORD[id]); d.lords = ls.includes(v) ? ls.filter(x => x !== v) : LORD[v] ? [...ls, v] : ls; break; }
    case 'buildChar': S.buildChar = S.buildChar === v ? '' : v; break;
    case 'adminOpen': S.sheet = { type: 'admin' }; break;
    case 'adminOff': try { localStorage.removeItem(ADMIN_LS); } catch { /* 消せなくても進む */ } toast('この端末の管理人モードを切りました'); break;
    case 'adminCheck': {
      const k = (document.getElementById('admin-key')?.value || '').trim(); if (!k) { toast('合言葉を入れてください'); return; }
      postOnline({ type: 'admin', key: k, op: 'check' }).then(res => {
        if (!res?.ok) { toast(res?.error === 'forbidden' ? '合言葉が違います' : '確かめられませんでした'); return; }
        try { localStorage.setItem(ADMIN_LS, k); } catch { toast('この端末には保存できませんでした'); return; }
        toast('管理人モードをオンにしました'); render(); }).catch(() => toast('通信できる所で、もう一度お試しください'));
      return;
    }
    case 'adminOp': {
      const op = t.dataset.op, pub = S.sheet?.pub; if (!pub) return;
      if ((op === 'ban' || op === 'del') && S.confirmDel !== 'admin_' + op) { S.confirmDel = 'admin_' + op; break; }  // 非公開・削除は2回押す
      S.confirmDel = null;
      postOnline({ type: 'admin', key: adminKey(), op, id: pub.presetId, value: v ?? '' }).then(res => {
        if (!res?.ok) { toast(res?.error === 'forbidden' ? '合言葉が通りませんでした。管理人モードを入れ直してください' : 'うまくいきませんでした'); return; }
        toast({ neta: v === 'yes' ? 'ネタにしました' : v === 'no' ? 'ネタを外しました' : 'ネタの指定をやめました', ban: '非公開にしました', del: '削除しました' }[op]);
        S.sheet = null; PUB.at = 0; loadPublic(true); render(); }).catch(() => toast('通信できる所で、もう一度お試しください'));
      break;
    }
    case 'pubShareOpen': S.sheet = { type: 'pubShare', id: null }; break;
    case 'pubShareSel': S.sheet = { type: 'pubShare', id: v }; break;
    case 'pubShareBack': S.sheet = { type: 'pubShare', id: null }; break;
    case 'pubShareNeta': { const sh = S.sheet, p = presetById(sh.id); sh.note = document.getElementById('pubshare-note')?.value ?? sh.note; sh.neta = !(sh.neta ?? !!p?.neta); break; }
    case 'pubShareGo': {
      countEvent('act:pub_build');
      const sh = S.sheet, d = presetById(sh.id); if (!d) break;
      const note = (document.getElementById('pubshare-note')?.value ?? '').trim();
      if (ngHit(d.nameAuto ? '' : d.name) || ngHit(d.weaponName) || ngHit(note)) { toast('名前・武器名・説明に不適切な言葉が含まれているため、公開できません'); break; }
      Object.assign(d, { public: true, pubNote: note, neta: sh.neta ?? !!d.neta }); save(db); S.sheet = null;
      postOnline({ type: 'build_put', id: d.id, name: presetName(d), charId: d.charId || '', data: publicPayload(d) })
        .then(res => { if (res?.error === 'banned') { d.public = false; toast('このビルドは、管理人の判断で公開できなくなっています'); }
          else if (res?.error === 'ng') { d.public = false; toast('不適切な言葉が含まれているため、公開できませんでした'); }
          else if (!res?.ok) throw new Error(); else { PUB.at = 0; loadPublic(true); toast('みんなのビルドに公開しました'); }
          save(db); render(); })
        .catch(() => toast('公開できませんでした。通信できる所で、もう一度お試しください'));
      break;
    }
    // みんなのビルドのガチャ：今の絞り込み（夜渡り・ネタだけ）の中から1つ選んで、取り込みの画面を開く
    case 'pubGacha': { const f = S.pubChar || '', nm = netaMode();
      const cand = (PUB.list || []).filter(b => { const d = parsePublic(b.data); return d && (!f || d.charId === f) && netaOk(d, nm); });
      if (!cand.length) { toast('選べるビルドがありません'); return; }
      const b = cand[Math.floor(Math.random() * cand.length)]; S.sheet = { type: 'pubGacha', idx: PUB.list.indexOf(b), n: cand.length, spin: (S.sheet?.spin || 0) + 1 }; break; }  // まず結果を見せ、「中身を見る」で取り込みの画面へ
    case 'pubEffOpen': S.sheet = { type: 'pubEff', cat: null }; break;
    case 'pubEffCat': S.sheet.cat = v || null; S.sheet.catOpen = false; renderSheet(); return;
    case 'pubEffToggle': { const s = new Set(S.pubEffs || []); if (s.has(v)) s.delete(v); else s.add(v); S.pubEffs = [...s]; keepSheetScroll(); break; }
    case 'pubEffClear': S.pubEffs = []; keepSheetScroll(); break;
    case 'pubEffDel': S.pubEffs = (S.pubEffs || []).filter(x => x !== v); break;
    case 'wantOpen': S.sheet = { type: 'pubEff', want: true, cat: null }; break;
    case 'wantToggle': { const d = S.edit?.data; if (!d) break; const s = new Set(d.wants || []); if (s.has(v)) s.delete(v); else if (s.size < WANT_MAX) s.add(v); else { toast(`欲しい付帯は${WANT_MAX}個までです`); return; } d.wants = [...s]; keepSheetScroll(); break; }
    case 'wantClear': if (S.edit?.data) S.edit.data.wants = []; keepSheetScroll(); break;
    case 'wantDel': if (S.edit?.data) S.edit.data.wants = (S.edit.data.wants || []).filter(x => x !== v); break;
    case 'pubPick': { const b = PUB.list?.[+v], d = b && parsePublic(b.data); if (!d) return; S.sheet = { type: 'import', data: d, pub: b }; break; }
    case 'buildReport': {
      const b = S.sheet?.pub; if (!b) return;
      if (S.confirmDel !== 'buildReport') { S.confirmDel = 'buildReport'; renderSheet(); return; }
      S.confirmDel = null;
      postOnline({ type: 'build_report', id: b.presetId, reason: 'inappropriate' }).then(res => { if (!res?.ok) throw new Error();
        (prefs().reported ||= {})[b.presetId] = 1; save(db); PUB.at = 0; toast('通報しました。ご協力ありがとうございます'); renderSheet(); },
        () => toast('送れませんでした。通信できる所でもう一度お試しください'));
      return;
    }
    case 'react': {
      const b = S.sheet?.pub; if (!b || !REACTIONS.some(([k]) => k === v)) return;
      const id = b.presetId, rs = ((prefs().reacts ||= {})[id] ||= {}), oldLike = v === 'like' && (prefs().votes || {})[id] === 1;
      const on = !myReacts(id)[v];
      // 先に画面へ反映し、送れなかったら元に戻す
      const apply = turnOn => { b.reactions = reactCounts(b); b.reactions[v] = Math.max(0, (b.reactions[v] || 0) + (turnOn ? 1 : -1)); if (turnOn) rs[v] = true; else delete rs[v]; };
      apply(on); if (oldLike && !on) delete prefs().votes[id];
      renderSheet(); render();
      // 前の「いいね」を取り消すときは、前の形（vote）でも取り消す
      const send = oldLike && !on ? postOnline({ type: 'vote', id, value: 0 }) : postOnline({ type: 'react', id, r: v, on });
      send.then(res => { if (!res?.ok) throw new Error(res?.error); if (on) reactBonus(id); })
        .catch(err => { apply(!on); if (oldLike && !on) (prefs().votes ||= {})[id] = 1; renderSheet(); render(); toast(err?.message === 'limit' ? '今日はもうリアクションできません（1日20回まで）' : '送れませんでした。通信できる所でもう一度お試しください'); });
      return;
    }
    case 'ePublic': { const d = S.edit.data; d.public = !d.public; break; }
    case 'eNeta': { const d = S.edit.data; d.neta = !d.neta; break; }
    case 'pubNeta': if (['all', 'only', 'hide'].includes(v)) prefs().pubNeta = v; delete prefs().pubOnlyNeta; delete prefs().pubHideNeta; break;
    case 'restoreOpen': prefs().onboarded = true; S.sheet = { type: 'restore' }; break;
    case 'restoreFind': {
      const code = document.getElementById('restore-code')?.value || '';
      if (!validCode(code)) { S.sheet = { type: 'restore', code, err: '引き継ぎコードは、英数字16文字です（例：K7QM-82XP-4HZD-W9TA）。' }; break; }
      S.sheet = { type: 'restore', code, busy: true }; renderSheet();
      cloudFetch(code).then(found => { S.sheet = found ? { type: 'restore', code, found } : { type: 'restore', code, err: 'このコードのバックアップは見つかりませんでした。コードをもう一度確かめてください。' }; },
        e => { S.sheet = { type: 'restore', code, err: `戻せませんでした（${e.message || '通信できませんでした'}）。通信できる所でもう一度お試しください。` }; })
        .finally(() => renderSheet());
      return;
    }
    case 'restoreDo': {
      const { found, code } = S.sheet || {}; if (!found) return;
      replaceDb({ runs: found.data.runs || [], relics: found.data.relics || [], presets: found.data.presets || [], prefs: { ...(found.data.prefs || {}), onboarded: true } });
      prefs().cloud = { on: true, code: fmtCode(code), confirmed: true, savedAt: Date.now(), sig: cloudSig(cloudPayload()), failed: false };
      S.sheet = null; S.tab = 'record'; scrollTop(); toast(`戻しました（戦績 ${liveRuns().length}件）`); break;
    }
    case 'codeCopy': {
      const code = cloud().code, text = `夜渡り日記の引き継ぎコード：${code}`;
      if (navigator.share) navigator.share({ title: '夜渡り日記の引き継ぎコード', text }).catch(() => {});
      else navigator.clipboard?.writeText(code).then(() => toast('コピーしました'), () => toast('コピーできませんでした'));
      return;
    }
    case 'codeConfirm': cloud().confirmed = true; toast('ありがとうございます。コードは大切に保管してください'); break;
    case 'codeLater': cloud().snoozeUntil = Date.now() + 7 * 864e5; toast('7日後にまたお知らせします'); break;
    case 'cloudOn': Object.assign(cloud(), { on: true, sig: '' }); scheduleCloud(500); toast('自動バックアップをオンにしました'); break;
    case 'cloudOff': if (S.confirmDel !== 'cloudOff') { S.confirmDel = 'cloudOff'; break; } S.confirmDel = null; cloud().on = false; toast('自動バックアップをオフにしました'); break;
    case 'onlineJoin': onlinePrefs().join = true; toast('参加しました。戦績を送ります'); scheduleSync(); break;
    case 'onlineLeave': {
      if (S.confirmDel !== 'onlineLeave') { S.confirmDel = 'onlineLeave'; break; }
      S.confirmDel = null;
      // やめるときは、送った戦績を「消した」扱いで送り直して、集計から外す
      const o = onlinePrefs(), ids = Object.keys(o.sent), now = Date.now();
      const done = () => { o.join = false; o.sent = {}; resetGlobal(); toast('参加をやめました。送った戦績は集計から外れます'); render(); };
      if (!ids.length) { done(); return; }
      postOnline({ type: 'runs', runs: ids.map(id => ({ id, deleted: true, updatedAt: now })) })
        .then(res => res?.ok ? done() : Promise.reject(), () => toast('通信できませんでした。通信できる所でもう一度押してください'));
      return;
    }
    case 'requestOpen': S.sheet = { type: 'request' }; break;
    case 'privacyOpen': S.sheet = { type: 'privacy' }; break;
    case 'gacha': {
      // 前と同じものが続けて出ないようにする（2つ以上あるとき）
      const list = shownPresets(); if (!list.length) return;
      const last = S.sheet?.type === 'gacha' ? S.sheet.id : S.gachaLast;
      const pool = list.length > 1 ? list.filter(p => p.id !== last) : list;
      const p = pool[Math.floor(Math.random() * pool.length)];
      S.gachaLast = p.id; S.sheet = { type: 'gacha', id: p.id, spin: (S.sheet?.spin || 0) + 1 }; break;
    }
    case 'gachaUse': {
      const p = presetById(S.sheet?.id); if (!p?.charId) return;
      // 記録タブへ：夜渡りとビルドを入れた状態にする（ビルドは、その夜渡りの「前回使ったもの」としても覚える）
      Object.assign(S.form, { charId: p.charId, presetId: p.id }); (prefs().presetByChar ||= {})[p.charId] = p.id;
      S.sheet = null; S.edit = null; S.tab = 'record'; scrollTop(); toast(`「${presetName(p)}」で記録します`); break;
    }
    case 'cmtOpen': {
      // 前に送ったコメントがあれば、それを選んだ状態から始める（前に作った12個の文の型・言葉は、選び直してもらう）
      const m = (prefs().comments || {})[S.sheet?.pub?.presetId], okT = t => t >= COMMENT_T_START, okG = w => COMMENT_GROUPS.includes(COMMENT_WORDS[w]?.[1]);
      const two = !!m && m.c >= 0;
      S.sheet.compose = { t: m && okT(m.t) ? m.t : null, w: m && okG(m.w) ? m.w : null, g: m && okG(m.w) ? COMMENT_WORDS[m.w][1] : COMMENT_GROUPS[0],
        two, c: two ? m.c : null, t2: two && okT(m.t2) ? m.t2 : null, w2: two && okG(m.w2) ? m.w2 : null, g2: two && okG(m.w2) ? COMMENT_WORDS[m.w2][1] : COMMENT_GROUPS[0] };
      renderSheet(); return;
    }
    case 'cmtClose': if (S.sheet) delete S.sheet.compose; renderSheet(); return;
    case 'cmtT': S.sheet.compose.t = +v; renderSheet(); return;
    case 'cmtG': S.sheet.compose.g = v; renderSheet(); return;
    case 'cmtW': S.sheet.compose.w = +v; renderSheet(); return;
    case 'cmtTwo': { const c = S.sheet.compose; c.two = !c.two; if (!c.two) { c.c = null; c.t2 = null; c.w2 = null; } renderSheet(); return; }
    case 'cmtC': S.sheet.compose.c = +v; renderSheet(); return;
    case 'cmtT2': S.sheet.compose.t2 = +v; renderSheet(); return;
    case 'cmtG2': S.sheet.compose.g2 = v; renderSheet(); return;
    case 'cmtW2': S.sheet.compose.w2 = +v; renderSheet(); return;
    case 'cmtSend': case 'cmtDel': {
      const b = S.sheet?.pub; if (!b) return;
      const id = b.presetId, all = (prefs().comments ||= {}), was = all[id] ? { ...all[id] } : null;
      const cp = S.sheet.compose;
      const next = a === 'cmtDel' ? null : cp.two ? { t: cp.t, w: cp.w, c: cp.c, t2: cp.t2, w2: cp.w2 } : { t: cp.t, w: cp.w, c: -1 };
      if (next && !validCmt(next)) return;
      const before = JSON.stringify(b.comments || []);
      // 先に画面へ反映し、送れなかったら元に戻す
      const bump = (p, d) => { if (!p) return; const list = b.comments = (b.comments || []).map(x => [...x]); const hit = list.find(x => sameCmt(cmtParts(x), p));
        if (hit) hit[2] = Math.max(0, hit[2] + d); else if (d > 0) list.push([p.t, p.w, 1, p.c ?? -1, p.c >= 0 ? p.t2 : -1, p.c >= 0 ? p.w2 : -1]); b.comments = list.filter(x => x[2] > 0).sort((x, y) => y[2] - x[2]); };
      bump(was, -1); bump(next, 1); if (next) all[id] = next; else delete all[id];
      if (cp) cp.sending = true; renderSheet();
      const body = next ? { type: 'comment', id, t: next.t, w: next.w, ...(next.c >= 0 ? { c: next.c, t2: next.t2, w2: next.w2 } : {}) } : { type: 'comment', id, t: -1, w: 0 };
      postOnline(body).then(res => { if (!res?.ok) throw new Error(res?.error);
          if (S.sheet?.pub === b) { delete S.sheet.compose; renderSheet(); } render(); toast(next ? 'コメントを送りました' : 'コメントを取り消しました'); })
        .catch(err => { b.comments = JSON.parse(before); if (was) all[id] = was; else delete all[id];
          if (S.sheet?.compose) S.sheet.compose.sending = false; renderSheet(); render();
          toast(err?.message === 'limit' ? '今日はもうコメントできません（1日20件まで）' : '送れませんでした。通信できる所でもう一度お試しください'); });
      return;
    }
    case 'unsetGo': S.sheet = null; S.edit = null; S.tab = 'builds'; S.buildView = 'presets'; S.buildChar = null; scrollTop(); break;  // 記録の「登録が完了してないビルド」から自分のビルドへ（12/6）
    case 'newsOpen': countEvent('news'); S.sheet = { type: 'news' }; if (CHANGELOG[0]) prefs().seenNews = CHANGELOG[0].v; break;
    case 'statsImage': {  // 共有：「画像を保存」「Xで共有」を選ぶ（12/14 管理人）。画像は選んでいるあいだに先に作っておく
      const sd = statsShareData(); if (!sd) return;
      const sh = S.sheet = { type: 'statsShare', sd };
      sh.blob = import('./shareimg.js').then(m => m.statsCardBlob(sd.d)).then(b => (sh.ready = b));
      sh.blob.catch(err => console.error(err));
      break;
    }
    case 'statsSave': {  // 画像を保存：スマホは共有シート（「画像を保存」で写真に入る）、ほかはダウンロード
      countEvent('act:save_stats');
      const sh = S.sheet; if (sh?.type !== 'statsShare') return; S.sheet = null; render();
      if (!sh.ready) toast('画像を作っています…');
      sh.blob.then(b => import('./shareimg.js').then(m => m.shareImage(b, sh.sd.fname))).then(res => { if (res === 'saved') toast('画像を保存しました'); })
        .catch(err => { console.error(err); toast('画像を作れませんでした'); });
      return;
    }
    case 'statsX': {  // Xで共有（12/14 管理人）：数字のまとめと、統計の画像が出るリンク（リンクカード）を入れて X の投稿画面を開く。画像の貼り付けはいらない
      const sh = S.sheet; if (sh?.type !== 'statsShare') return; S.sheet = null; render(); countEvent('act:share_stats');
      const a = document.createElement('a'); a.href = `https://x.com/intent/post?text=${encodeURIComponent(sh.sd.text)}`; a.target = '_blank'; a.rel = 'noopener';
      document.body.append(a); a.click(); a.remove();  // 新しい画面で開く（window.open の noopener は null を返すので使わない）。この画面は残す
      return;
    }
    case 'xOpen': window.open(X_URL, '_blank', 'noopener'); return;  // 12/14 管理人：X のお知らせ用アカウント
    case 'shareApp': {
      countEvent('act:share_app');
      // アプリのURL（開いているページのアドレスから # などを除いたもの）をコピーする
      const url = location.origin + location.pathname;
      const done = () => toast('URLをコピーしました。LINEなどに貼り付けて送ってください');
      const fallback = () => { const ta = document.createElement('textarea'); ta.value = url; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-100px;opacity:0';
        document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); ok ? done() : toast(`コピーできませんでした。このURLを送ってください：${url}`); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, fallback); else fallback();
      return;
    }
    case 'requestSend': {
      const sh = S.sheet, text = document.getElementById('request-text')?.value.trim();
      if (!text) { toast('内容を書いてください'); return; }
      if (ngHit(text)) { toast('不適切な言葉が含まれているため送れません'); return; }
      sh.sending = true; renderSheet(); document.getElementById('request-text').value = text;
      postOnline({ type: 'request', text })
        .then(res => { if (!res?.ok) throw new Error(); S.sheet = null; render(); toast('送りました。ありがとうございます'); })
        .catch(() => { sh.sending = false; renderSheet(); const b = document.getElementById('request-text'); if (b) b.value = text; toast('送れませんでした。通信できる所でもう一度お試しください'); });
      return;
    }
    case 'reportOpen': S.sheet = v === 'know' ? { type: 'report', general: true, enemy: '' } : { type: 'report', enemy: document.querySelector('.enemy.open .enemy-head b')?.textContent || '' }; break;  // know＝知識タブの一覧の下から（どの項目でも）
    case 'reportSend': {
      const sh = S.sheet, text = document.getElementById('report-text')?.value.trim(), enemy = document.getElementById('report-enemy')?.value.trim();
      if (!text) { toast('内容を書いてください'); return; }
      if (ngHit(text) || ngHit(enemy)) { toast('不適切な言葉が含まれているため送れません'); return; }
      sh.enemy = enemy; sh.sending = true; renderSheet();
      const box = document.getElementById('report-text'); if (box) box.value = text;
      postOnline({ type: 'report', enemy, text })
        .then(res => { if (!res?.ok) throw new Error(); S.sheet = null; toast('送りました。ありがとうございます'); }, () => { sh.sending = false; toast('送れませんでした。通信できる所でもう一度お試しください'); })
        .catch(() => { sh.sending = false; toast('送れませんでした。通信できる所でもう一度お試しください'); })
        .finally(() => { if (S.sheet?.type === 'report') { renderSheet(); const b = document.getElementById('report-text'); if (b) b.value = text; } else render(); });
      return;
    }
    case 'importRead': { const d = parseShare(document.getElementById('import-text')?.value); S.sheet = d ? { type: 'import', data: d } : { type: 'import', err: true }; break; }
    case 'importDo': {
      const d = S.sheet?.data; if (!d) return;
      const { pubNote, ...rest } = d;
      // 取り込んだビルドは、自分のプリセットとは別の枠（「取り込んだビルド」）に入れる。戦績の記録ではふつうに選べる
      db.presets.push({ id: uid(), ...rest, public: false, imported: true, importedAt: Date.now(), createdAt: Date.now() });
      S.sheet = null; S.edit = null; S.tab = 'builds'; S.buildView = 'presets'; scrollTop(); toast(`「${presetName(d)}」を「取り込んだビルド」に入れました`); break;
    }
    default: if (/^know[A-Z]/.test(a)) { if (!knowledgeAct(a, v)) return; break; }  // 知識タブのボタン（knowTopic など）  // 知識タブのボタン（knowTopic など）
      if (a.startsWith('k') && /^k[A-Z]/.test(a)) { if (!kotsuboAct(a, v)) return; break; } return;  // 小壺タブのボタン（kHire など）
  }
  render();
  runAfterScroll();
  // 敵の行を開いたとき：上の行が閉じても、タップした行が同じ位置に見えるようにスクロールを合わせる
  const anc = S.enemy.anchor; S.enemy.anchor = null;
  if (anc) { const el = [...document.querySelectorAll('[data-act=enemyOpen]')].find(b => b.dataset.v === anc.v); if (el) window.scrollBy(0, el.getBoundingClientRect().top - anc.top); }
  // 壺渡りで雇ったとき：上の欄の行が増えても、押したボタンが同じ位置に見えるように
  const ka = takeKAnchor(); if (ka) { const fix = () => { const el = document.querySelector(ka.sel); if (el) window.scrollBy(0, el.getBoundingClientRect().top - ka.top); };
    fix(); requestAnimationFrame(fix); setTimeout(fix, 120); setTimeout(fix, 350); }  // 行の大きさが少しあとに決まることがあるので、何回か合わせ直す
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.field) S.form[t.dataset.field] = t.value;
  if (t.dataset.field && t.closest('.rec-opt-body')) { const h = document.querySelector('.rec-opt-head'); if (h) h.outerHTML = recOptHead(S.form); }  // 任意の項目の「○つ入力済み」を入力のたびに直す（入力欄は入れ替えない）
  if (t.classList.contains('rec-note')) { t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight + 2) + 'px'; }  // メモは書くと縦にのびる（field-sizing がない Safari 用）
  if (t.classList.contains('lv-sel') || t.classList.contains('friend-in') || t.classList.contains('more-num')) t.classList.toggle('on', !!t.value.trim());
  // 日付を直したら、記録ボタンを押せるかどうかをすぐ反映する
  if (t.dataset.edit) { S.edit.data[t.dataset.edit] = t.value; if (t.dataset.edit === 'name') S.edit.data.nameAuto = !t.value.trim(); syncDraft(); save(db); }
  if (t.hasAttribute('data-enemyq')) {
    // 名前で探す：入力のたびに一覧を作り直す。入力欄そのものは入れ替えない（変換中の文字を壊さないため）
    S.enemy.q = t.value; S.enemy.open = null; S.enemy.limit = ENEMY_PAGE;
    render('enemy-q');
  }
  if (t.hasAttribute('data-pubq')) { S.pubQ = t.value; render('pub-q'); }  // みんなのビルド：遺物の効果で探す（入力欄そのものは入れ替えない）
  if (t.dataset.dexq) { dexInput(t.dataset.dexq, t.value); render('dex-q'); }  // 知識タブの図鑑：名前で探す（入力欄そのものは入れ替えない）
  if (t.hasAttribute('data-sheetq') && !e.isComposing) {
    S.sheet.q = t.value;
    const pos = t.selectionStart;
    renderSheet();
    const q = document.getElementById('eff-q'); q.focus(); q.setSelectionRange(pos, pos);
  }
});
// 日本語の変換が終わったとき：効果を選ぶ画面の検索を反映する（変換中は input を無視しているため）
document.addEventListener('compositionend', e => { if (e.target.hasAttribute?.('data-sheetq')) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.sheet) { if (S.sheet.type === 'guide') prefs().onboarded = true; S.sheet = null; renderSheet(); save(db); } });
if (!prefs().onboarded && !db.runs.length) S.sheet = { type: 'guide' };
// 12/6：型を選ぶと名前に入る仕組みをやめた。前から自動の名前だったプリセットは、その名前（「近接・特定武器 大剣」など）を残す（管理人の決め）。1回だけ
(function keepOldAutoNames() { if (prefs().autoName1206) return; db.presets.forEach(p => { if (p.nameAuto && p.name?.trim()) p.nameAuto = false; }); prefs().autoName1206 = 1; save(db); })();
// v32 より前に入れたサンプルデータには印がないので、見分けて印を付け直す。
// サンプルの戦績は一度に作るので、記録時刻の「ミリ秒の端数」が全部そろう（本物の記録はばらばら）。サンプルのプリセット（p1〜p3）がある端末だけ調べる
(function markOldSample() {
  if (!db.presets.some(p => ['p1', 'p2', 'p3'].includes(p.id))) return;
  const count = {};
  db.runs.forEach(r => { if (!r.sample && !r.editedAt) { const k = r.updatedAt % 1000; count[k] = (count[k] || 0) + 1; } });
  const [ms, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || [];
  if (n >= 30) db.runs.forEach(r => { if (!r.sample && !r.editedAt && r.updatedAt % 1000 === +ms) r.sample = true; });
})();
// 共有リンク（#build=…）で開いたときは、ビルドの取り込み画面を出す。アドレスの #build=… は消しておく
if (location.hash.startsWith('#build=')) {
  const d = parseShare(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  S.tab = 'builds'; S.sheet = d ? { type: 'import', data: d } : { type: 'import', err: true };
}
// ミニゲームに、使う道具を渡す（動き出すのは、タイトル横の小壺から開いたとき）
initKotsubo({ prefs, shareText: SHARE_TEXT, cardBase: CARD_BASE, countEvent, save: () => save(db), toast, render: () => render(), liveRuns, ico, esc, CHAR, LORD, tab: () => S.tab, ui: () => (S.kui ||= {}),
  // 壺渡りのランキング：送る（一覧は送った返事に付いてくる）・管理人の操作（合言葉は app.js の管理人モードのもの）
  postOnline, adminKey, devHost: DEV_HOST });
// 知識タブ（敵の情報・ボス判別など）に、使う道具を渡す
initKnowledge({ ico, esc, pressed, wheel, viewEnemies, ui: () => (S.know ||= {}), render: () => render(), toKata, pickBtns, pickModeSwitch, pickGrid, scrollAfter,
  post: postOnline, getJSON: prm => net(ONLINE_URL + '?' + new URLSearchParams(prm)).then(r => r.json()), toast });  // post・getJSON・toast：クイズの「みんなの問題」（12/16）
// 読み込み直したとき（下に引いて更新・ブラウザの更新）は、そのとき開いていたタブに戻す（sessionStorage なので、アプリを閉じて開き直したときは記録タブから）
if (!S.sheet) try { const t = JSON.parse(sessionStorage.getItem('ptr-tab') || 'null');  // 共有リンクで開いたとき（取り込み画面）は戻さない
  if (t && TABS.some(x => x.id === t.tab)) S.tab = t.tab;
  else if (t && t.tab === 'kotsubo') { S.kotsuboFrom = TABS.some(x => x.id === t.from) ? t.from : 'record'; S.tab = 'kotsubo'; startKotsubo(); }
} catch { /* 読めなければ、いつもどおり記録タブから */ }
// 壺渡りの共有カード（X）から来たとき（…/#kotsubo）は、壺渡りを開く。アドレスの #kotsubo は消しておく（12/15 管理人）
if (location.hash === '#kotsubo') {
  history.replaceState(null, '', location.pathname + location.search);
  if (S.tab !== 'kotsubo') { S.kotsuboFrom = 'record'; S.tab = 'kotsubo'; S.sheet = null; startKotsubo(); }
}
render();
// アイコンを手元に置く：夜の王・夜渡りのアイコン（全部で約20枚・合わせて約0.3MB）を、起動の後に1回だけ読み込んで、
// アプリの中に置いておく（blob の URL）。ふつうの URL の画像は、画面を作り直すたびに読み込み直されるため、
// タブを切り替えるとアイコンが一瞬消えて点滅していた。手元に置いた画像は、作り直してもすぐに出る
(window.requestIdleCallback || (f => setTimeout(f, 300)))(() => [['lord', LORD], ['char', CHAR]].forEach(([kind, map]) => Object.keys(map).forEach(async id => {
  try {
    const res = await fetch(`icons/${ICON_DIR[kind]}/${id}.png`); if (!res.ok) return;
    const url = URL.createObjectURL(await res.blob()), im = new Image(); im.src = url; await im.decode();
    ICON_URL[`${kind}/${id}`] = url; ICON_KEEP.push(im);  // 絵にしたものも持っておく（手放すと、また読み込み直しになる）
  } catch { /* 読めなければ、今までどおり icons/ から読む */ }
})));

// パソコン：ビルドの編集中に、コピーしたスクショを Ctrl+V で貼り付けると、表・深層のどちらとして読み取るかを選べる
// （画像でない貼り付け＝名前の欄などへの文字の貼り付けは、そのまま通す）
document.addEventListener('paste', e => {
  if (S.tab !== 'builds' || S.edit?.type !== 'preset' || S.edit.slot || S.edit.scanning) return;
  const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (!f) return;
  e.preventDefault();
  if (!S.edit.data.charId) { toast('先に夜渡りを選んでください'); return; }
  S.edit.pasted = f; render(); toast('貼り付けた画像を、表・深層のどちらとして読み取るか選んでください');
});
document.addEventListener('change', e => {
  // 日付をカレンダー（一覧）から選んだとき。未来の日は選べない
  if (e.target.id === 'f-date-pick') { const d = e.target.value; if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today()) { S.form.date = d; S.form.dateMode = d === today() ? 'today' : 'pick'; S.dayStripX = null; render(); } return; }
  if (e.target.dataset?.gdate) { S.stats[e.target.dataset.gdate] = e.target.value; render(); return; }
  // ビルドコンセプトのプルダウン（12/6）：型・メイン武器種（足すたびに下に並ぶ。×で外す）
  if (e.target.dataset?.esel && S.edit?.data) { const d = S.edit.data, v = e.target.value;
    if (e.target.dataset.esel === 'style') { d.style = v || null; const st = STYLES.find(x => x.id === d.style); d.spec = st?.needSpec ? (d.spec || []).filter(x => (st.needSpec === 'sorc' ? SPEC_SORC : SPEC_INC).includes(x)) : []; }
    if (e.target.dataset.esel === 'wtype' && v) { d.weaponTypes = [...new Set([...weaponTypesOf(d), v])]; d.weaponType = d.weaponTypes[0]; }
    syncDraft(); save(db); render(); return; }
  if (e.target.dataset?.gsel) { S.stats[e.target.dataset.gsel] = e.target.value; render(); return; }
  if (e.target.dataset?.scan && e.target.files[0] && S.edit?.type === 'preset') { runScan(e.target.dataset.scan, e.target.files[0]); return; }
  if (e.target.dataset?.hf) { S.hist[e.target.dataset.hf] = e.target.value; S.openRun = null; render(); return; }
  if (e.target.id !== 'importFile' || !e.target.files[0]) return;
  readJsonFile(e.target.files[0])
    .then(next => { replaceDb(next); S.sheet = null; render(); toast(`復元しました（戦績 ${next.runs.filter(r => !r.deleted).length}件）`); })
    .catch(err => toast('復元できませんでした：' + err.message));
});

// iPhone の Safari は「拡大させない」設定を無視するので、2本指の拡大縮小（ピンチ）もここで止める
['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
// 小さな切り替えスイッチ（統計の「自分／みんな」、相性の表の上の3つ）は、指でなぞって選べる。
// 押したまま横に動かすと、指の下のボタンが光り、離したところが選ばれる（そのあと来る元のボタンのクリックは捨てる）
const SWIPE_SW = '.mx-sw, .scope-seg';
let swDrag = null, swEatClick = false;
const swUnder = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('button'); return b && swDrag?.sw.contains(b) ? b : null; };
document.addEventListener('pointerdown', e => { const sw = e.target.closest?.(SWIPE_SW); swDrag = sw ? { sw, x: e.clientX, moved: false, cur: null } : null; });
document.addEventListener('pointermove', e => {
  if (!swDrag) return;
  if (Math.abs(e.clientX - swDrag.x) > 6) swDrag.moved = true;
  if (!swDrag.moved) return;
  const b = swUnder(e); if (b) swDrag.cur = b;
  swDrag.sw.querySelectorAll('button').forEach(x => x.classList.toggle('sw-hover', x === swDrag.cur));
});
document.addEventListener('pointerup', e => {
  const d = swDrag; swDrag = null;
  if (!d || !d.moved) return;
  d.sw.querySelectorAll('.sw-hover').forEach(x => x.classList.remove('sw-hover'));
  const b = swUnder({ clientX: e.clientX, clientY: e.clientY }) || d.cur;
  swEatClick = true; setTimeout(() => { swEatClick = false; }, 400);
  if (b && b.getAttribute('aria-pressed') !== 'true') { swEatClick = false; b.click(); swEatClick = true; }
});
document.addEventListener('pointercancel', () => { swDrag?.sw.querySelectorAll('.sw-hover').forEach(x => x.classList.remove('sw-hover')); swDrag = null; });
document.addEventListener('click', e => { if (swEatClick && e.isTrusted) { swEatClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

// オフラインでも開けるようにする（開発サーバーでは使わない）
if ('serviceWorker' in navigator && !window.__DEV__) {
  navigator.serviceWorker.register('./sw.js').catch(e => console.warn('service worker', e));
}

// 下に引いて更新：画面のいちばん上で、指で下へ引いて離すと更新する。
// ホーム画面に置いたアプリ（ブラウザの引いて更新がない）だけで使う（ブラウザで開いたときは、ブラウザのものと二重になるので使わない。開発サーバーでは試せるように使う）。
// 壺渡りの画面ロック中・戦い中（3・2・1、常夜ラッシュをためている間も）・下から出る画面（シート）が開いているとき・文字を入力中・横に動かす所や小壺の上では始めない
// 新しい版が出ていなければ、読み込み直さずに、その場で画面とみんなの統計などを取り直す（読み込み直すと画面が一瞬消えて点滅するため）。
// 新しい版かどうかは、開いたときに読み込んだファイル（js・css・index.html）の ETag／更新時刻を、もう一度サーバーに聞いて比べる
{
  // 指を PULL_GO まで強めに引いてから離すと更新。少し引いただけ（PULL_SHOW まで）は、いつもの「伸びる」動きだけで何も出さない
  // 出すのは言葉なしの、くるくる回るアイコンだけ（引くほど羽根が1本ずつ増え、全部そろったら離すと更新）。動かすのは1コマに1回（requestAnimationFrame）
  const PULL_SHOW = 60, PULL_GO = 190, PULL_MAX = 96, SPOKES = 12, SPIN_MIN = 600;
  const on = () => DEV_HOST || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let y0 = null, x0 = 0, dy = 0, el = null, lines = [], busy = false, raf = 0, shownN = -1;
  const blocked = t => document.documentElement.classList.contains('k-locked') || kotsuboBusy() || document.body.classList.contains('typing') || document.querySelector('.scrim')
    || t.closest?.('.sheet, .wheel, .day-strip, #k-stage, input, textarea, select, [data-noswipe]');
  const show = () => { if (!el) { el = document.createElement('div'); el.className = 'ptr'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = `<svg class="ptr-ico" viewBox="0 0 24 24">${Array.from({ length: SPOKES }, (_, i) => `<line x1="12" y1="3" x2="12" y2="7.5" transform="rotate(${i * 360 / SPOKES} 12 12)"/>`).join('')}</svg>`; document.body.appendChild(el); lines = [...el.querySelectorAll('line')]; } return el; };
  const spokes = n => { if (n === shownN) return; shownN = n; lines.forEach((l, i) => { l.style.opacity = i < n ? String(.25 + .75 * (i + 1) / SPOKES) : '0'; }); };
  const place = (y, op) => { const e = show(); e.style.transform = `translate3d(-50%, ${y}px, 0)`; e.style.opacity = String(op); };
  // 引いた長さ → アイコンの位置。引くほど重くなる（指にぴったり付いてくるより、ゴムのように）
  const paint = () => { raf = 0; if (busy || y0 == null) return;
    const over = Math.max(0, dy - PULL_SHOW), d = PULL_MAX * (1 - Math.exp(-over / 110));
    const e = show(); e.classList.remove('back');
    place(d - 48, Math.min(1, over / 50)); spokes(dy >= PULL_GO ? SPOKES : Math.floor(over / (PULL_GO - PULL_SHOW) * SPOKES)); };
  const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
  // 離したあと・更新のあとは、アイコンをするっと上へ戻す
  const back = () => { y0 = null; dy = 0; if (raf) { cancelAnimationFrame(raf); raf = 0; } if (!el) return; el.classList.add('back'); el.classList.remove('spin'); place(-48, 0); };
  // 開いたときのファイルの「版の印」（ETag か更新時刻）。聞くのは、ページ・sw.js・プログラム（src/app）・style.css の数個だけ
  // （データのファイルだけ変わったときは、次にアプリを開き直したときに新しくなる）
  const files = () => [location.href.split('#')[0], new URL('sw.js', location.href).href, ...new Set(performance.getEntriesByType('resource').map(r => r.name)
    .filter(u => { try { const x = new URL(u); return x.origin === location.origin && (/\/src\/app\/[^/]+\.js$/.test(x.pathname) || /\/style\.css$/.test(x.pathname)); } catch { return false; } }))];
  const sigOf = u => fetch(u, { method: 'HEAD', cache: 'no-store' }).then(r => r.ok ? (r.headers.get('etag') || r.headers.get('last-modified') || '') : '').catch(() => null);
  let base = null;
  const takeBase = () => { const list = files(); Promise.all(list.map(sigOf)).then(v => { base = new Map(list.map((u, i) => [u, v[i]])); }); };
  window.addEventListener('load', () => setTimeout(takeBase, 3000));
  // 新しい版が出ているか（分からないときは「出ている」とみなして読み込み直す）
  const changed = () => { if (!base) return Promise.resolve(true); const list = [...base.keys()];
    return Promise.all(list.map(sigOf)).then(v => v.some((x, i) => x == null || (!!base.get(list[i]) && x !== base.get(list[i])))); };  // 印が取れなかったファイル（開発用の sw.js など）は比べない
  const reload = () => {
    save(db);  // 読み込み直す前に、いまの記録を保存しておく
    const reg = 'serviceWorker' in navigator && !window.__DEV__ ? navigator.serviceWorker.getRegistration() : Promise.resolve(null);
    const go = () => location.reload();
    Promise.race([reg.then(r => r?.update()).catch(() => {}), new Promise(r => setTimeout(r, 2500))]).then(go, go);
  };
  // その場で取り直す：みんなの統計・みんなのビルドは次に描くときに取り直し、画面を作り直す
  const soft = () => { resetGlobal(); PUB.at = 0; render(); };
  document.addEventListener('touchstart', e => { if (busy || !on() || e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)) { y0 = null; return; } y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (y0 == null) return;
    const t = e.touches[0], d = t.clientY - y0;
    if (window.scrollY > 0 || (dy === 0 && Math.abs(t.clientX - x0) > Math.abs(d))) { back(); return; }  // 横に動かしたとき・もう下へ流れたときはやめる
    dy = Math.max(0, d); ask();  // 画面の「伸びる」動きは止めない（preventDefault しない）
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (y0 == null) return;
    if (dy < PULL_GO) { back(); return; }
    busy = true; y0 = null; if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const e = show(); e.classList.remove('back'); e.classList.add('settle', 'spin'); place(16, 1); spokes(SPOKES);
    const t0 = Date.now();
    changed().then(c => {
      if (c) { reload(); return; }
      soft();
      setTimeout(() => { busy = false; e.classList.remove('settle'); back(); }, Math.max(0, SPIN_MIN - (Date.now() - t0)));
    }, reload);
  }, { passive: true });
  document.addEventListener('touchcancel', () => { if (!busy) back(); }, { passive: true });
}

document.addEventListener('focusin', e => { if (e.target.matches('input[type=text], input[type=search], input[type=date], textarea')) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input[type=text], input[type=search], input[type=date], textarea')) document.body.classList.remove('typing'); }, 50));
