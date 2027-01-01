// 知識タブの図鑑（遺物辞典・付帯効果辞典・アイテム図鑑・武器図鑑・戦技図鑑・魔術図鑑・祈祷図鑑）。データ（src/data/dex_*.js）は開いたときに初めて読み込む
// どの図鑑も「名前で探す → 分類ボタン（10個まで・絵つき）をワンタップ → その分類の一覧 → 押すと詳しく」の同じ形。説明・出典は「!」の中
import { CHARS } from '../data/characters.js';
import { LORDS } from '../data/lords.js';
let H;  // knowledge.js から受け取る道具（esc, pressed, ico, ui, render, toKata）
export function initDex(helpers) { H = helpers; }

const PAGE = 80;  // 一度に並べる数（多いと重くなるので「もっと見る」で増やす）
const data = {}, mods = {}, loading = {}, failed = {}, retry = {};  // mods＝読み込んだファイルそのもの（ROWS 以外の表も使うとき）
const tags = s => (s || '').match(/【[^】]+】/g)?.map(t => t.slice(1, -1)) || [];
const lines = s => (s || '').split('／').map(x => x.trim()).filter(Boolean);
const stackText = v => v === '◯' ? '<b class="dex-ok">◯ 重ね掛けできる</b>' : v === '✕' ? '<b class="dex-ng">✕ 重ね掛けできない</b>' : '';
const kv = (k, v) => v && v !== '-' ? `<div class="dex-kv"><span>${k}</span><b>${H.esc(v)}</b></div>` : '';
const RARE = { C: 'コモン', UC: 'アンコモン', U: 'アンコモン', R: 'レア', L: 'レジェンド' };
const WIKI = 'https://kamikouryaku.net/nightreign_eldenring/';
const wikiLink = page => `<a href="${WIKI}?${encodeURIComponent(page)}" target="_blank" rel="noopener">${H.esc(page)}</a>`;
const ATTR5 = ['物理', '魔力', '炎', '雷', '聖'], STAT5 = ['筋力', '技量', '知力', '信仰', '神秘'];

// 図鑑ごとの決めごと：
//   cats＝いちばん上の切り替え（あるときだけ出す）、groups＝分類ボタン [id, 名前, 絵（icons/dex.svg の id）, この分類に入るか]（10個まで）
//   sub＝分類の中の小見出し（なくてもよい）、name・badge＝1行目、body＝開いたときの中身、text＝名前で探すときに見る文字
const G = (id, label, icon, test) => [id, label, icon, test];
const isAny = (...xs) => v => xs.includes(v);
const stackBadge = v => v === '◯' ? '<span class="dex-badge ok">重ね◯</span>' : v === '✕' ? '<span class="dex-badge ng">重ね✕</span>' : '';
const LORD_ID = Object.fromEntries(LORDS.map(l => [l.name, l.id]));
const anyDeep = r => r[0] === 'raid' && r[2];  // DLCの襲撃イベント（三つ首の獣・霧の裂け目・安寧者たち）：深き夜ではどの夜の王でも起きる（12/30 おたより）
const lordList = names => names.map(n => `<span class="dex-lord">${H.ico('lord', LORD_ID[n])}${H.esc(n)}</span>`).join('');
export const DEX = {
  // 拠点（おたより 11/29）：大拠点・小拠点・攻略拠点・大空洞の4つ。開くと説明・属性・潜在する力・合計ルーン・出るボス
  bases: {
    file: 'dex_bases', pages: ['地図と拠点の詳細', '獲得ルーン一覧', 'ボス一覧', '大空洞'], ph: '拠点・敵の名前で探す（例：遺跡、ゴーレム）',
    info: '拠点ごとの説明・属性・潜在する力と、全部倒したときのルーン（分かる拠点だけ）、出るボスを載せています。属性は、その属性の敵やアイテムが出ることを表します。宝箱の場所は載せていません。',
    cats: [['big', '大拠点', 'target'], ['small', '小拠点', 'heal'], ['fixed', '攻略拠点', 'atk'], ['hollow', '大空洞', 'map']], bigCats: true, inCat: (r, c) => r[0] === c, groups: [],
    name: r => r[1], badge: r => r[5] ? `<span class="dex-badge">${H.esc(r[5].split(' ')[1])}</span>` : '',
    text: r => [r[1], r[2], r[3], r[4], r[6].map(x => x[0]).join(' '), r[7].map(x => x[0]).join(' '), r[8].join(' ')].join(' '),
    body: r => `<p class="dex-text">${H.esc(r[2])}</p>${kv('属性', r[3])}${kv('潜在する力', r[4])}${kv('ルーン', r[5])}
      ${r[6].length ? `<div class="dex-kv"><span>敵ごとのルーン</span><b>${r[6].some(x => x[1]) ? 'ボス／全部倒したとき' : r[1] === '封牢' ? '倒したとき' : '全部倒したとき'}</b></div><ul class="dex-notes">${r[6].map(([n, b, a]) => `<li><b>${H.esc(n)}</b>：${b ? `${H.esc(b)}／` : ''}${H.esc(a)}</li>`).join('')}</ul>` : ''}
      ${r[7].length ? `<div class="dex-kv"><span>出るボス</span><b></b></div><ul class="dex-notes">${r[7].map(([n, w]) => `<li>${H.esc(n)}${w ? `<small>（${H.esc(w)}）</small>` : ''}</li>`).join('')}</ul>` : ''}
      ${r[8].length ? `<div class="dex-kv"><span>メモ</span><b></b></div><ul class="dex-notes">${r[8].map(x => `<li>${H.esc(x)}</li>`).join('')}</ul>` : ''}`,
  },
  events: {
    file: 'dex_events', pages: ['襲撃イベント', '地変', '火口', '山嶺', '腐れ森', '隠れ都ノクラテオ'], ph: '名前・報酬で探す（例：忌み鬼、恩寵）',
    info: '襲撃イベントは、探索中にボスなどが襲ってくるイベントです。勝つと特別な「潜在する力」がもらえ、失敗すると不利になることがあります。地変は、地形が変わったときにもらえる恩寵です。DLCを入れた深き夜では、どの夜の王でも「三つ首の獣」「霧の裂け目」「安寧者たち」が起きることがあります。',
    cats: [['raid', '襲撃イベント', 'burst'], ['shift', '地変', 'map']], bigCats: true, inCat: (r, c) => r[0] === c, groups: [],
    name: r => r[1], badge: r => r[2] ? '<span class="dex-badge">DLC</span>' : '', text: r => [r[1], r[3], r[4], r[5].join(' '), (anyDeep(r) ? Object.keys(LORD_ID) : r[6]).join(' '), r[7], r[8].join(' ')].join(' '),
    body: r => `<div class="dex-kv"><span>${r[0] === 'shift' ? '恩寵' : '報酬'}</span><b>${H.esc(r[3])}</b></div><p class="dex-text">${H.esc(r[4])}</p>
      ${r[5].length ? `<div class="dex-kv"><span>起きる夜の王</span><b class="dex-lords">${lordList(r[5])}</b></div>` : ''}
      ${anyDeep(r) ? '<div class="dex-kv"><span>深き夜では</span><b>どの夜の王でも起きる</b></div>' : r[6].length ? `<div class="dex-kv"><span>深き夜だけ</span><b class="dex-lords">${lordList(r[6])}</b></div>` : ''}
      ${r[7] ? kv(r[0] === 'raid' ? '失敗すると' : '注意', r[7]) : ''}
      ${r[8].length ? `<div class="dex-kv"><span>コツ</span><b></b></div><ul class="dex-notes">${r[8].map(x => `<li>${H.esc(x)}</li>`).join('')}</ul>` : ''}
      ${r[9] ? `<div class="dex-kv"><span>取引の選択肢</span><b></b></div><ul class="dex-notes">${r[9].map(([a, b]) => `<li><b>${H.esc(a)}</b>：${H.esc(b)}</li>`).join('')}</ul>` : ''}
      ${r[10] ? shiftInfo(r[10]) : ''}`,
  },
  relics: {
    file: 'dex_relics', pages: ['遺物効果'], ph: '効果で探す（例：重ね掛け、HP）',
    info: '効果の名前と、同じ効果を2つ以上付けたときに重なるか（◯できる／✕できない）を載せています。深層のデメリットは、深層の遺物に付くことがある悪い効果です。',
    cats: [['normal', '通常の遺物'], ['deep', '深層の遺物'], ['demerit', '深層のデメリット']], inCat: (r, c) => r[0] === c,
    groups: [
      G('stat', '能力値', 'stat', r => r[1] === '能力値'),
      G('atk', '攻撃力', 'atk', r => r[1] === '攻撃力'),
      G('art', 'スキル・魔術', 'skill', r => isAny('スキル／アーツ', '魔術／祈祷')(r[1])),
      G('cut', 'カット率・耐性', 'cut', r => isAny('カット率', '状態異常耐性')(r[1])),
      G('heal', '回復', 'heal', r => r[1] === '回復'),
      G('act', 'アクション', 'action', r => r[1] === 'アクション'),
      G('start', '出撃時', 'flask', r => r[1].startsWith('出撃時')),
      G('team', 'チーム・マップ', 'team', r => isAny('チームメンバー', 'マップ環境')(r[1])),
      G('wep', '特定武器', 'target', r => r[1] === '特定武器のみ'),
      G('char', 'キャラ固有', 'char', r => r[1] === 'キャラクター固有'),
    ],
    sub: r => r[1] === 'キャラクター固有' ? '' : r[1],
    charOf: r => r[2],
    name: r => r[3], badge: r => stackBadge(r[4]),
    text: r => r.join(' '),
    body: r => `${stackText(r[4])}${r[5] ? kv('デメリット', r[5] === '有り' ? '付くことがある' : r[5] === '無し' ? '付かない' : r[5]) : ''}${notes(r[6])}`,
  },
  buffs: {
    file: 'dex_buffs', pages: ['付帯効果'], ph: '効果で探す（例：HP最大時、炎）',
    info: '武器に付いて出てくる付帯効果です。「段階ごと」は、効果が強くなったときの数字（弱い順）です。固有効果（○○の加護）は、その武器だけに付いている効果です。',
    cats: [['normal', '通常'], ['unique', '固有の加護'], ['deep', '深き夜'], ['demerit', '深き夜のデメリット']], inCat: (r, c) => r[0] === c,
    groups: [
      G('atk', '攻撃力', 'atk', r => r[3].some(isAny('攻撃力', '戦技', '射撃'))),
      G('magic', '魔術・祈祷', 'sorc', r => r[3].some(isAny('魔術', '祈祷'))),
      G('cut', 'カット率', 'cut', r => r[3].includes('カット率')),
      G('guard', 'ガード', 'guard', r => r[3].some(isAny('ガード', 'ガード崩し'))),
      G('res', '耐性・状態異常', 'res', r => r[3].some(isAny('耐性', '状態異常'))),
      G('heal', '回復', 'heal', r => r[3].includes('回復')),
      G('ench', '付加', 'enchant', r => r[3].includes('付加')),
      G('occur', '発生', 'burst', r => r[3].includes('発生')),
      G('stat', '能力値・アーツ', 'stat', r => r[3].some(isAny('能力値', 'アーツ'))),
      G('special', '特殊', 'special', r => r[3].includes('特殊')),
    ],
    name: r => r[1], badge: r => stackBadge(r[4]),
    text: r => [r[1], r[2], r[3].join(' '), r[5], r[6]].join(' '),
    body: r => `${r[0] === 'unique' ? notes(r[2]) : kv('段階ごと', r[2])}${stackText(r[4])}${kv('武器', r[6])}${r[3].length ? kv('分類', r[3].join('・')) : ''}${notes(r[5])}`,
  },
  items: {
    file: 'dex_items', pages: ['道具'], ph: '名前・効果で探す（例：壺、回復）',
    info: '道具の効果・持てる数などです。ダメージは、攻撃に使う道具だけ載せています（レベルは道具を強化したときのもの）。学者は、道具を使うと分類ごとにレベルが上がります（最大Lv3）。攻撃に使う道具は、敵に当てたときだけ数えられます。「変化なし」はそのレベルでは効果が変わらないものです。効果はwikiでも調べている途中のものがあります。',
    groups: [['石', 'stone'], ['苔薬', 'moss'], ['食べ物', 'food'], ['結晶雫', 'gem'], ['壺', 'pot'], ['投げ矢', 'dart'], ['調香術', 'perfume'], ['特別な道具', 'key'], ['脂', 'grease']]
      .map(([t, ic]) => G(t, t, ic, r => tags(r[5])[0] === t)).concat([G('other', 'その他', 'other', r => !tags(r[5]).length)]),
    name: r => r[0], badge: () => '', text: r => r.slice(0, 7).join(' '),
    body: r => `${notes(r[1])}${kv('タイプ', r[2])}${kv('最大／所持', r[3])}${kv('消費FP', r[4])}
      ${r[7] ? `<div class="dex-kv"><span>ダメージ</span><b>${H.esc(r[7][0])}：Lv1 ${H.esc(r[7][1])}／Lv2 ${H.esc(r[7][2])}${r[7][3] ? `／Lv3 ${H.esc(r[7][3])}` : ''}</b></div>` : ''}${itemLv(r)}${tagRow(r[6])}`,
  },
  weapons: {
    file: 'dex_weapons', pages: ['全武器一覧表', '杖', '聖印'], ph: '名前・戦技で探す（例：大剣、パリィ）',
    info: '攻撃力は強化していないときの値です。盾・松明は攻撃力の代わりにカット率（％）とガード強度を、杖・聖印は魔術・祈祷の補正を載せています。能力補正はS〜Eで、Sほど能力値の影響が大きくなります。表の「火力」は攻撃力の合計、「属性」は物理以外の攻撃力で、色が属性です（赤＝炎・黄＝雷・青＝魔力・橙＝聖）。「異常」は状態異常の蓄積値で、札の色が種類です（赤＝出血・青＝冷気・緑＝毒・ピンク＝腐敗・黄＝発狂・黒＝死・紫＝睡眠）。レジェンド武器は、行を押すと固有の加護も見られます。',
    groups: [
      G('sword', '剣', 'gsword', r => isAny('短剣', '直剣', '大剣', '特大剣')(r[1])),
      G('curved', '曲剣・刺剣', 'curved', r => isAny('曲剣', '大曲剣', '刺剣', '重刺剣')(r[1])),
      G('katana', '刀・両刃剣', 'katana', r => isAny('刀', '両刃剣')(r[1])),
      G('axe', '斧・槌', 'axe', r => isAny('斧', '大斧', '槌', '大槌', 'フレイル')(r[1])),
      G('colossal', '特大武器', 'colossal', r => r[1] === '特大武器'),
      G('spear', '槍・鎌・斧槍', 'spear', r => isAny('槍', '大槍', '鎌', '斧槍')(r[1])),
      G('fist', '拳・爪・鞭', 'fist', r => isAny('拳', '爪', '鞭')(r[1])),
      G('bow', '弓・弩', 'bow', r => isAny('弓', '大弓', 'クロスボウ', 'バリスタ')(r[1])),
      G('cast', '杖・聖印', 'staff', r => isAny('杖', '聖印')(r[1])),
      G('shield', '盾・松明', 'mshield', r => isAny('小盾', '中盾', '大盾', '松明')(r[1])),
    ],
    sub: r => r[1],
    // 小見出し（武器種）の並び：分類ボタンに書いた順
    subOrder: ['短剣', '直剣', '大剣', '特大剣', '曲剣', '大曲剣', '刺剣', '重刺剣', '刀', '両刃剣', '斧', '大斧', '槌', '大槌', 'フレイル', '特大武器', '槍', '大槍', '鎌', '斧槍',
      '拳', '爪', '鞭', '弓', '大弓', 'クロスボウ', 'バリスタ', '杖', '聖印', '小盾', '中盾', '大盾', '松明'],
    // 表にする：盾・松明はカット率とガード強度、それ以外は能力補正・表示火力（攻撃力の合計。クロスボウ・バリスタは表示攻撃力）・致命
    table: kind => kind === 'shield'
      ? [['物', r => r[3][0]], ['魔', r => r[3][1]], ['炎', r => r[3][2]], ['雷', r => r[3][3]], ['聖', r => r[3][4]], ['ガ強', r => r[11]]]
      : [...STAT5.map((n, k) => [n[0], r => r[6] ? r[6][k] : '-', null, 'st']), ...(kind === 'cast' ? [['補正', r => r[12], null, 'atk']] : [['火力', null, atkCell, 'atk'], ['物理', r => r[3]?.[0] && r[3][0] !== '0' ? r[3][0] : '-', null, 'atk'], ['属性', null, elemCell, 'atk']]), ['異常', null, ailCell, 'atk'], ['致命', r => r[5] || '-', null, 'crit']],
    tableKind: r => wGroup(r),
    name: r => r[0], badge: r => r[2] ? `<span class="dex-badge r-${r[2]}">${RARE[r[2]] || H.esc(r[2])}</span>` : '', text: r => [r[0], r[1], r[4], r[7], r[8], r[13]].join(' '),
    body: r => {
      const shield = wGroup(r) === 'shield';
      const nums = (r[3] || []).map((v, i) => v && v !== '0' && v !== '0.0' ? `${ATTR5[i]} ${v}` : '').filter(Boolean).join('　');
      const st = r[6] ? r[6].map((v, i) => v && v !== '-' ? `${STAT5[i]} ${v}` : '').filter(Boolean).join('　') : '';
      const bless = blessOf(r[0]).map(b => `<div class="dex-bless"><b>${H.esc(b[1])}</b>${notes(b[2])}${notes(b[5])}</div>`).join('');
      return `${bless}${kv(shield ? 'カット率' : '攻撃力', nums)}${kv('表示攻撃力', r[10])}${kv('ガード強度', r[11])}${kv(r[1] === '聖印' ? '祈祷補正' : '魔術補正', r[12])}
        ${kv('能力補正', st)}${kv('物理属性', r[4])}${kv('致命', r[5])}${kv('状態異常', r[7])}${kv('戦技', r[8])}${kv(r[1] === '聖印' ? '固定の祈祷' : '固定の魔術', r[13])}${tagRow(r[9], [r[1], RARE[r[2]]])}`;
    },
  },
  skills: {
    file: 'dex_skills', pages: ['戦技'], ph: '名前・武器で探す（例：パリィ、大剣）',
    info: '汎用戦技は、使える武器種の武器に付いて出てきます（分類は能力補正）。専用戦技は、その武器だけの戦技です。表の「FP」は発動するときの消費FP、「MV」はモーション値（その戦技の威力の大きさ。wiki の検証の値）で、1回の戦技の合計です（「+α」は数字にできない追加ダメージがあるもの）。「FP効率」はMV÷FPです。「派生」の札は、そのボタンで派生攻撃が出せるものです（R1＝通常攻撃、R2＝強攻撃、長押し＝戦技ボタンの長押し）。行を押すと、測ったときのレベルと夜渡り・派生ごとのMV・射程、強靭削り（敵の体勢を崩す力。神攻略wiki「強靭度」の検証の値で、10きざみの目安。かっこの中は両手持ち）も見られます。',
    groups: [
      ...[['武器依存', 'weapon'], ['筋力', 'str'], ['技量', 'dex'], ['知力', 'int'], ['信仰', 'incant'], ['神秘', 'arc']]
        .map(([t, ic]) => G(t, t === '武器依存' ? '汎用・武器' : `汎用・${t}`, ic, r => r[0] === 'common' && r[3].split(']')[0] === t)),
      G('none', '汎用・補正なし', 'none', r => r[0] === 'common' && !r[3]),
      G('unique', '専用戦技', 'art', r => r[0] === 'unique'),
      G('special', '特別な戦技', 'crown', r => r[0] === 'special'),
    ],
    // 表にする：ダメージ（wiki の検証の値）・消費FP（発動時）・FP効率（ダメージ÷FP）・派生（追加入力・派生攻撃があるか）
    sub: () => '', noRare: true, tableKind: () => 'skill',
    table: () => [['MV', null, dmgCell, 'dmg'], ['FP', r => skillFp(r)[0] || '-', null, 'atk'],
      ['FP効率', r => { const d = sumDmg(skillDmg(r)), f = Number(skillFp(r)[0]); return d && f ? (d / f).toFixed(1) : '-'; }, null, 'atk'], ['派生', null, skillDerive, 'drv']],
    name: r => r[1], badge: r => r[2] ? `<span class="dex-badge fp">FP ${H.esc(r[2].replace(/\(.*\)$/, ''))}</span>` : '', text: r => r.slice(1, 6).join(' '),
    body: r => `${kv('消費FP', r[2])}${kv('能力補正', r[3])}${kv(r[0] === 'common' ? '使える武器種' : '武器', r[4])}${notes(r[5])}
      ${(r[6] || []).map(d => kv(d[0] === r[1] ? 'MV' : `MV ${d[0].replace(r[1] + '／', '')}`, `${d[1]}${d[2] ? `（${d[2].replace('／', ' ')}）` : ''}${d[3] ? `　${d[3]}` : ''}`)).join('')}
      ${(r[7] || []).map(d => kv(d[0] === r[1] ? '射程' : `射程 ${d[0].replace(r[1] + '／', '')}`, `${d[1]}${d[2] ? `　${d[2]}` : ''}`)).join('')}${poiseKv(r)}`,
  },
  sorceries: spellDex('魔術', '例：つぶて、冷気', [['魔力', 'sorc'], ['冷気', 'frost'], ['炎', 'fire'], ['物理', 'weapon'], ['固定値', 'fixed']]),
  incantations: spellDex('祈祷', '例：回復、雷', [['回復', 'heal'], ['炎', 'fire'], ['雷', 'bolt'], ['聖', 'holy'], ['物理', 'weapon'], ['毒', 'poison'], ['魔力', 'sorc']]),
};
// 魔術・祈祷：属性の頭で分ける（「炎(発狂)」は炎、「雷・炎」は雷。魔術で冷気を含むものは冷気）。どれにも入らないものは「その他」
function spellDex(kind, ex, attrs) {
  const head = r => { const a = r[2] || ''; if (kind === '魔術' && a.includes('冷気')) return '冷気'; return a.replace(/\(.*\)$/, '').split(/[+・]/)[0]; };
  const known = attrs.map(a => a[0]);
  const sysOf = r => mods[kind === '魔術' ? 'sorceries' : 'incantations']?.SYS?.[r[0]] || '';  // 系統（wiki の「分類」。12/18 おたより）
  return {
    file: kind === '魔術' ? 'dex_sorceries' : 'dex_incantations', pages: [kind], ph: `名前・属性で探す（${ex}）`,
    info: `表の「MV」はその${kind}の威力（wiki の検証の値）、「FP」は消費FP、「FP効率」はMV÷FPです。かっこの中はタメたときの値です。「特徴」の札は、タメ＝ボタン長押しで溜められる（薄い札は一部だけ）、歩き＝歩きながら使える、という印です。行を押すと、属性・射程なども見られます。${kind === '魔術' ? '「固定されている杖」は、その魔術が最初から付いている杖です。' : ''}`,
    groups: attrs.map(([t, ic]) => G(t, t, ic, r => head(r) === t)).concat([G('other', 'その他', 'other', r => !known.includes(head(r)))]),
    // 表にする：MV・FP・FP効率（タメたときの値は行を開くと見られる）・特徴（タメ・歩き）
    sub: () => '', noRare: true, tableKind: () => 'skill',
    table: () => [['MV', r => spellMain(r[9]) || '-', null, 'dmg'], ['FP', r => r[1] || '-', null, 'atk'], ['FP効率', r => spellMain(r[10]) || '-', null, 'atk'], ['特徴', null, spellTraits, 'drv']],
    name: r => r[0], tag: sysOf, badge: r => r[1] ? `<span class="dex-badge fp">FP ${H.esc(r[1])}</span>` : '', text: r => [...r.slice(0, 9), sysOf(r)].join(' '),
    body: r => `${kv('系統', sysOf(r))}${kv('消費FP', r[1])}${kv('属性', r[2])}${kv('タメ', r[3])}${kv('歩き', r[4])}${kv('射程', r[7])}${kv('MV', r[9])}${kv('FP効率', r[10])}
      ${kv('固定されている杖', r[5])}${notes(r[8])}${tagRow(r[6])}`,
  };
}
// 魔術・祈祷の表：MV・FP効率は「254(343)」のかっこ（タメ）より前。特徴はタメ（◯／△＝一部）と歩きの札
const spellMain = t => String(t || '').split('(')[0].trim();
function spellTraits(r) {
  const chip = (t, cls, tip) => `<span class="dex-drv ${cls}" title="${tip}">${t}</span>`;
  const out = [r[3] === '◯' ? chip('タメ', 'r2', 'タメられる') : r[3] === '△' ? chip('タメ', 'unk', '一部だけタメられる') : '', r[4] === '◯' ? chip('歩き', 'r1', '歩きながら使える') : ''].join('');
  return out ? `<span class="dex-drvs">${out}</span>` : '-';
}
// 地変のくわしい知識（dex_events.js の地変の行の11番目）：見出しごとに箇条書き。敵は「名前（場所）」
function shiftInfo(x) {
  const sec = (t, items, cls = '') => items?.length ? `<div class="dex-shift ${cls}"><p class="dex-shift-h">${t}</p><ul class="dex-notes">${items.map(v => `<li>${Array.isArray(v) ? `<b>${H.esc(v[0])}</b>${v[1] ? `<small>（${H.esc(v[1])}）</small>` : ''}${v[2] ? `：${H.esc(v[2])}` : ''}` : H.esc(v)}</li>`).join('')}</ul></div>` : '';
  return `${x.when ? kv('出るようになる', x.when) : ''}${sec('どんな場所か', x.about)}${sec('報酬のくわしい中身', x.reward)}${sec('決まって出る敵', x.foes)}${sec('回り方のコツ', x.tips)}${sec('気をつけること', x.warn)}${sec('海外プレイヤーの声（Reddit）', x.reddit, 'rd')}`;
}
// 武器の火力：合計（クロスボウ・バリスタは表示攻撃力）。属性：魔力・炎・雷・聖の攻撃力を、属性の色の数字で（2つあれば縦に並べる）
const ATTR_CLS = ['phy', 'mag', 'fir', 'lit', 'hol'];
function atkCell(r) { const sum = (r[3] || []).reduce((a, v) => a + (Number(v) || 0), 0); return H.esc(r[10] || String(sum)); }
// 戦技の表：ダメージは名前と同じ行（なければ最初の行）、消費FPは「発動(追加入力/派生攻撃)」の形
const skillDmg = r => ((r[6] || []).find(d => d[0] === r[1]) || (r[6] || [])[0] || [])[1] || '';
// ダメージの合計：「92+112」「63*3+242」は足し算・かけ算する。「／(271)」（タメ）より後は見ない。数字でない所（スリップダメージなど）は飛ばす
const sumDmg = t => { let n = 0; for (const p of String(t).split('／')[0].split('+')) { const m = p.match(/^\s*(\d+)(?:\*(\d+))?/); if (m) n += Number(m[1]) * Number(m[2] || 1); } return n; };
const dmgCell = r => { const t = skillDmg(r), n = sumDmg(t); if (!n) return '-'; const more = /[^\d+*\s]/.test(t.split('／')[0]); return `${n}${more ? '<small>+α</small>' : ''}`; };
const skillFp = r => { const m = String(r[2] || '').match(/^(\d+)(?:\(([^/)]*)\/([^)]*)\))?/); return m ? [m[1], m[2], m[3]] : ['', '', '']; };
// 派生：そのボタンで派生があるものに札を出す（R1＝通常攻撃・R2＝強攻撃・長押し）。
// 見分け方は wiki のMV・射程の表の書き方（「通常攻撃派生」「強攻撃派生」「長押し」）
function skillDerive(r) {
  const labs = [...(r[6] || []), ...(r[7] || [])].map(d => d[0].split('／')[1] || '').join(' ');
  const chip = (t, cls, tip) => `<span class="dex-drv ${cls}" title="${tip}">${t}</span>`;
  const out = [labs.includes('通常攻撃') ? chip('R1', 'r1', '通常攻撃で派生') : '', labs.includes('強攻撃') ? chip('R2', 'r2', '強攻撃で派生') : '',
    labs.includes('長押し') ? chip('長押し', 'hold', '戦技ボタンの長押し') : ''].join('');
  return out ? `<span class="dex-drvs">${out}</span>` : '-';
}
// 状態異常：「血34」「腐敗34」などを、種類ごとの色の札＋数字で（出血＝赤・冷気＝青・毒＝緑・腐敗＝ピンク・発狂＝黄・死＝黒・睡眠＝紫）
const AIL = [['血', '出血', 'bld'], ['冷', '冷気', 'frs'], ['毒', '毒', 'psn'], ['腐', '腐敗', 'rot'], ['狂', '発狂', 'mad'], ['死', '死', 'dth'], ['眠', '睡眠', 'slp']];
function ailCell(r) {
  const m = (r[7] || '').match(/^(出血|腐敗|発狂|血|冷|毒|腐|狂|死|眠)(\d+)/);
  if (!m) return '-';
  const a = AIL.find(x => m[1].includes(x[0]));
  return `<b class="dex-ail ${a[2]}" title="${a[1]}">${m[2]}</b>`;
}
function elemCell(r) {
  const xs = (r[3] || []).map((v, k) => [Number(v) || 0, k]).filter(([v, k]) => k && v);
  return xs.length ? xs.map(([v, k]) => `<b class="dex-el ${ATTR_CLS[k]}" title="${ATTR5[k]}">${v}</b>`).join('') : '-';
}
// レジェンド武器の固有効果（○○の加護）：付帯効果のデータ（dex_buffs）の「固有効果」から、武器の名前で探す
const blessOf = name => (data.buffs || []).filter(b => b[0] === 'unique' && b[6].split('／').includes(name));
const wGroup = r => ['弓', '大弓', 'クロスボウ', 'バリスタ'].includes(r[1]) ? 'range' : ['杖', '聖印'].includes(r[1]) ? 'cast' : ['小盾', '中盾', '大盾', '松明'].includes(r[1]) ? 'shield' : 'melee';
// 戦技の強靭削り（12/19 おたより）：dex_skills の POISE。同じ名前で武器ちがいの専用戦技は「名前（武器）」で引く。「／」は改行
const poiseOf = r => { const P = mods.skills?.POISE?.[r[0]]; return P && (P[`${r[1]}（${r[4]}）`] || P[r[1]]); };
const kvLines = (k, v) => v && v !== '-' ? `<div class="dex-kv"><span>${k}</span><b>${lines(v).map(H.esc).join('<br>')}</b></div>` : '';
const poiseKv = r => { const p = poiseOf(r); return p ? kvLines('強靭削り', p[0]) + kvLines('タメ強靭削り', p[1]) + kvLines('強靭の補足', p[2]) : ''; };
const notes = s => lines(s).length ? `<ul class="dex-notes">${lines(s).map(x => `<li>${H.esc(x)}</li>`).join('')}</ul>` : '';
// 学者のアイテムレベル（おたより 12/3）：道具を使うと分類ごとにレベルが上がる。Lv1〜3の効果と、上がるまでの使用回数
function itemLv(r) {
  const M = mods.items, cat = tags(r[5])[0];
  if (!M?.LV || !cat) return '';
  const row = M.LV.find(x => x[1] === r[0]) || (cat === '苔薬' && M.LV.find(x => x[1] === '○○の苔薬')) || (cat === '脂' && M.LV.find(x => x[1] === '火脂 など'));
  const cnt = M.LV_COUNT.find(x => x[0] === cat);
  if (!row && !cnt) return '';
  const cell = v => v && v !== '-' ? lines(v).map(H.esc).join('<br>') : '<span class="dex-none">変化なし</span>';
  return `<div class="dex-lv"><div class="dex-lv-h">学者のアイテムレベル</div>
    ${row ? `<dl>${['Lv1', 'Lv2', 'Lv3'].map((l, i) => `<dt>${l}</dt><dd>${cell(row[i + 2])}</dd>`).join('')}</dl>` : ''}
    ${cnt ? `<p>${H.esc(cat)}は、使うと Lv2 まで${cnt[1]}回・Lv3 まであと${cnt[2]}回${cat === '特別な道具' ? '（幼祖霊の頭は4分の1）' : ''}</p>` : ''}</div>`;
}
const tagRow = (s, skip = []) => { const t = tags(s).filter(x => !skip.includes(x)); return t.length ? `<div class="dex-tags">${t.map(x => `<span>${H.esc(x)}</span>`).join('')}</div>` : ''; };

function load(id) {
  if (loading[id]) return;
  loading[id] = true;
  import(`../data/${DEX[id].file}.js${retry[id] ? `?r=${retry[id]}` : ''}`).then(m => { data[id] = m.ROWS; mods[id] = m; failed[id] = false; },
    err => { console.error(err); failed[id] = true; }).then(() => { loading[id] = false; H.render(); });
}
const st = id => { const all = (H.ui().dex ||= {}); return (all[id] ||= { q: '', cat: DEX[id].cats ? DEX[id].cats[0][0] : '', grp: '', char: '', open: -1, limit: PAGE }); };
const svg = icon => `<svg class="dex-ico" aria-hidden="true"><use href="icons/dex.svg#${icon}"/></svg>`;

export function viewDex(id) {
  const D = DEX[id], s = st(id), rows = data[id];
  if (!rows) {
    if (!loading[id] && !failed[id]) load(id);
    return `<div class="empty-state">${failed[id] ? `読み込めませんでした。通信できる所で、もう一度読み込んでください。<br><button class="ghost small" data-act="knowDexRetry" data-v="${id}" style="margin-top:8px">もう一度読み込む</button>` : '読み込んでいます…'}</div>`;
  }
  if (id === 'weapons' && !data.buffs && !loading.buffs && !failed.buffs) load('buffs');
  const q = s.q.trim(), key = q && H.toKata(q.toLowerCase());
  const all = rows.map((r, i) => [r, i]);
  const inCat = all.filter(([r]) => !D.cats || D.inCat(r, s.cat));
  const groups = D.groups.map(g => [g, inCat.filter(([r]) => g[3](r))]).filter(([, xs]) => xs.length);
  const cur = groups.find(([g]) => g[0] === s.grp);
  const row = ([r, i]) => {
    const open = s.open === i;
    return `<div class="enemy dex-row ${open ? 'open' : ''}"><button class="enemy-head" data-act="knowDexOpen" data-v="${i}" aria-expanded="${open}">
      <span class="enemy-name"><span><b>${H.esc(D.name(r))}</b>${q && D.sub?.(r) ? `<small>${H.esc(D.sub(r))}</small>` : ''}</span></span>${D.badge(r)}<span class="chev"></span></button>
      ${open ? `<div class="dex-body">${D.body(r)}</div>` : ''}</div>`;
  };
  // 一覧：小見出し（D.sub）が2つ以上あれば、それごとに分けて並べる
  // 小見出し（武器種など）：押すとたためる（もう一度押すと開く）
  const subHead = (h, n) => `<button class="dex-sub-h" data-act="knowDexSub" data-v="${H.esc(h)}" aria-expanded="${!s.shut?.[h]}">${H.esc(h || 'その他')}<small>${n}</small><span class="chev"></span></button>`;
  const shut = h => !!s.shut?.[h];
  // 表の形（武器）：武器種ごとに1つの表。行を押すと、その下に詳しい中身が開く
  const tableOf = (h, ys) => {
    const cols = D.table(D.tableKind(ys[0][0])), n = cols.length + (D.noRare ? 1 : 2);
    if (h && shut(h)) return `<div class="dex-sub shut">${subHead(h, ys.length)}</div>`;
    return `<div class="dex-sub">${h ? subHead(h, ys.length) : ''}<table class="dex-table t-${D.tableKind(ys[0][0])}"><thead><tr><th class="nm">名前</th>${D.noRare ? '' : '<th class="rr">レア</th>'}${cols.map(c => `<th class="${c[3] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>
      ${ys.map(([r, i]) => `<tr class="${s.open === i ? 'open' : ''}" data-act="knowDexOpen" data-v="${i}"><td class="nm">${H.esc(D.name(r))}${D.tag?.(r) ? `<small class="dex-sys">${H.esc(D.tag(r))}</small>` : ''}</td>${D.noRare ? '' : `<td><span class="dex-rare r-${r[2]}">${H.esc((r[2] || '').replace('UC', 'U'))}</span></td>`}${cols.map(c => `<td class="${c[3] || ''}">${c[2] ? c[2](r) : H.esc(c[1](r) || '-')}</td>`).join('')}</tr>
        ${s.open === i ? `<tr class="dex-detail"><td colspan="${n}"><div class="dex-body">${D.body(r)}</div></td></tr>` : ''}`).join('')}</tbody></table></div>`;
  };
  const listOf = xs => {
    if (!xs.length) return '<div class="empty-state">見つかりませんでした</div>';
    if (D.table) {
      const secs = new Map();
      xs.forEach(x => { const h = D.sub(x[0]); (secs.get(h) || secs.set(h, []).get(h)).push(x); });
      const ord = h => (D.subOrder || []).indexOf(h) + 1 || 999;
      return [...secs].sort((a, b) => ord(a[0]) - ord(b[0])).map(([h, ys]) => tableOf(h, ys)).join('');
    }
    const flat = `<div class="enemy-list">${xs.map(row).join('')}</div>`;
    if (q || !D.sub) return flat;
    const secs = new Map();
    xs.forEach(x => { const h = D.sub(x[0]) || ''; (secs.get(h) || secs.set(h, []).get(h)).push(x); });
    if (secs.size < 2) return flat;
    return [...secs].map(([h, ys]) => `<div class="dex-sub ${shut(h) ? 'shut' : ''}">${subHead(h, ys.length)}${shut(h) ? '' : `<div class="enemy-list">${ys.map(row).join('')}</div>`}</div>`).join('');
  };
  let body = '', more = '';
  if (q) {
    const hits = all.filter(([r]) => H.toKata(D.text(r).toLowerCase()).includes(key)), shown = hits.slice(0, s.limit);
    body = `<p class="hint">「${H.esc(q)}」の検索結果：${hits.length}件</p>${listOf(shown)}`;
    if (hits.length > shown.length) more = `<button class="more-btn" data-act="knowDexMore">もっと見る（残り${hits.length - shown.length}件）</button>`;
  } else if (groups.length < 2) body = listOf(inCat);  // 分類が1つしかない（固有の加護など）は、そのまま一覧
  else {
    // 分類ボタン：押すとその分類だけ出る（もう一度押すと閉じる）
    const grid = `<div class="char-grid dex-grid" role="group" aria-label="分類で絞り込む">${groups.map(([g, xs]) => `<button class="char-sq" data-act="knowDexGrp" data-v="${g[0]}" ${H.pressed(cur && cur[0] === g)}>${svg(g[2])}<span>${H.esc(g[1])}</span><i>${xs.length}</i></button>`).join('')}</div>`;
    let inner = '';
    if (cur && cur[0][0] === 'char' && D.charOf) {  // キャラ固有：まず夜渡りを選ぶ
      const of = c => cur[1].filter(([r]) => D.charOf(r) === c.name);
      inner = `<div class="char-grid dex-chars" role="group" aria-label="夜渡りを選ぶ">${CHARS.filter(c => of(c).length).map(c => `<button class="char-sq" data-act="knowDexChar" data-v="${c.id}" ${H.pressed(s.char === c.id)}>${H.ico('char', c.id)}<span>${H.esc(c.name)}</span><i>${of(c).length}</i></button>`).join('')}</div>`
        + (s.char ? listOf(of(CHARS.find(c => c.id === s.char))) : '');
    } else if (cur) inner = listOf(cur[1]);
    body = grid + inner;
  }
  // 大きいボタン（地変・襲撃）は、効果辞典の上のボタンと同じ形で、検索欄より上に置く
  const bigCats = D.bigCats ? `<div class="char-grid dex-pick n2">${D.cats.map(([v, l, ic]) => `<button class="char-sq" data-act="knowDexCat" data-v="${v}" ${H.pressed(s.cat === v)}>${svg(ic)}<span>${l}</span></button>`).join('')}</div>` : '';
  return `<div class="stack-lg">
    ${bigCats}
    <div class="enemy-tools">
      <div class="dex-search"><input type="search" id="dex-q" data-dexq="${id}" value="${H.esc(s.q)}" placeholder="${D.ph}" enterkeyhint="search"><button class="k-info dex-info" data-act="knowDexInfo" aria-label="この図鑑について" aria-expanded="${!!s.info}">!</button></div>
      ${s.info ? `<p class="hint dex-hint">${D.info}<br>出典：<a href="${WIKI}" target="_blank" rel="noopener">神攻略wiki</a>の${D.pages.map(wikiLink).join('・')}（2026-11-29 時点）。</p>` : ''}
      ${q || !D.cats || D.bigCats ? '' : `<div class="chips">${D.cats.map(([v, l]) => `<button class="chip small" data-act="knowDexCat" data-v="${v}" ${H.pressed(s.cat === v)}>${l}</button>`).join('')}</div>`}
    </div>
    ${body}${more}
  </div>`;
}
// ボタン：画面を描き直すなら true
export function dexAct(id, a, v) {
  const s = st(id);
  if (a === 'knowDexOpen') { s.open = s.open === +v ? -1 : +v; return true; }
  if (a === 'knowDexCat') { s.cat = v; s.open = -1; s.limit = PAGE; return true; }
  if (a === 'knowDexGrp') { s.grp = s.grp === v ? '' : v; s.char = ''; s.open = -1; return true; }
  if (a === 'knowDexChar') { s.char = s.char === v ? '' : v; s.open = -1; return true; }
  if (a === 'knowDexSub') { (s.shut ||= {})[v] = !s.shut[v]; return true; }
  if (a === 'knowDexMore') { s.limit += PAGE; return true; }
  if (a === 'knowDexInfo') { s.info = !s.info; return true; }
  if (a === 'knowDexRetry') { retry[id] = Date.now(); failed[id] = false; load(id); return true; }
  return false;
}
// 知識タブの「図鑑」「効果辞典」：いちばん上のボタン（図鑑は5つ・効果辞典は2つ）で選ぶと、その下に中身が出る
export const DEX_SETS = {
  zukan: [['weapons', '武器', 'sword'], ['skills', '戦技', 'art'], ['sorceries', '魔術', 'sorc'], ['incantations', '祈祷', 'incant'], ['items', 'アイテム', 'flask']],
  effects: [['relics', '遺物効果', 'gem'], ['buffs', '付帯効果', 'enchant']],
};
const setSel = set => ((H.ui().dexSet ||= {})[set] || '');
// 今のボタンが向かう図鑑（知識タブの項目が図鑑そのものならそれ、入れ物なら選んでいるもの）
export const dexOf = topic => DEX[topic] ? topic : DEX_SETS[topic] ? setSel(topic) : '';
export function viewDexSet(set) {
  const cur = setSel(set), items = DEX_SETS[set];
  return `<div class="char-grid dex-pick n${items.length}" role="group" aria-label="見たいものを選ぶ">${items.map(([id, label, icon]) =>
    `<button class="char-sq" data-act="knowDexSet" data-v="${id}" ${H.pressed(cur === id)}>${svg(icon)}<span>${label}</span></button>`).join('')}</div>
    ${cur ? viewDex(cur) : ''}`;
}
export function dexSetAct(set, v) { const all = (H.ui().dexSet ||= {}); all[set] = all[set] === v ? '' : v; }
// 名前で探す（入力のたび）
export function dexInput(id, value) { const s = st(id); s.q = value; s.open = -1; s.limit = PAGE; }
