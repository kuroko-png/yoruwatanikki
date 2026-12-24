// 夜渡り日記：統計を X で共有するときのリンクカード（12/14 管理人。Cloudflare Workers）
// /s?…  … X などが読むページ。og:image に下の /img を入れ、人が開いたらアプリへ移る
// /img?… … 統計のカード画像（1200×630 の PNG）。数字と夜渡り・夜の王の id だけを受け取って作る（自由な文字は受け取らない＝いたずらの画像を作らせない）
// 受け取る値：m＝1 自分の統計・0 みんなの統計／p＝期間（a 全期間・30・7・t 今日・「12.1-12.14」の形）／y＝人数（all solo duo trio multi）／d＝夜の種類・深度・通常か常夜（なければ全部）
//   n＝戦数・w＝勝ち・s＝最高連勝（自分）か参加者（みんな）／c＝夜渡り「id.戦数.勝ち」を , でつなぐ（3つまで）／l＝夜の王（同じ形・3つまで）
import { ImageResponse } from 'workers-og';

const APP = 'https://kuroko-png.github.io/yoruwatanikki/';
const CHAR = { wylder: '追跡者', guardian: '守護者', ironeye: '鉄の目', duchess: 'レディ', raider: '無頼漢', revenant: '復讐者', recluse: '隠者', executor: '執行者', scholar: '学者', undertaker: '葬儀屋' };
const LORD = { gladius: 'グラディウス', adel: 'エデレ', gnoster: 'グノスター', maris: 'マリス', libra: 'リブラ', fulghor: 'フルゴール', caligo: 'カリゴ', final: 'ナメレス', harmonia: 'ハルモニア', strages: 'ストラゲス' };
const PARTY = { all: '全人数', solo: 'ソロ', duo: 'デュオ', trio: 'トリオ', multi: 'マルチ' };
const C = { bg0: '#060814', bg1: '#0c1130', panel: '#131938', panel2: '#1b2250', fg: '#ece7da', dim: '#9ea2c8', accent: '#dcb86c', win: '#52c79c', line: '#2a3470' };
const MAX = 1e8;

// 受け取った値を読む（決まった形でなければ捨てる）
function parse(sp) {
  const int = k => { const v = Math.floor(Number(sp.get(k))); return Number.isFinite(v) && v >= 0 ? Math.min(v, MAX) : 0; };
  const mine = sp.get('m') !== '0';
  const pr = String(sp.get('p') || 'a');
  let period = '全期間';
  if (pr === '30') period = '直近30日'; else if (pr === '7') period = '直近7日'; else if (pr === 't') period = '今日';
  else { const m = pr.match(/^(\d{1,2})\.(\d{1,2})(?:-(\d{1,2})\.(\d{1,2}))?$/); if (m) period = m[3] ? `${+m[1]}/${+m[2]}〜${+m[3]}/${+m[4]}` : `${+m[1]}/${+m[2]}`; }
  const party = PARTY[sp.get('y')] || PARTY.all;
  // 夜の種類・深度・通常／常夜（12/23。決まった形だけ受け取る）：「deep.45.ever」の形
  const dm = String(sp.get('d') || '').match(/^(deep|normal|)\.([1-5]{0,5})\.(ever|normal|)$/), night = dm ? [dm[2] ? `深度${[...dm[2]].join('･')}` : { deep: '深き夜', normal: '浅き夜' }[dm[1]], { ever: '常夜', normal: '通常' }[dm[3]]].filter(Boolean).join('・') : '';
  const n = int('n'), w = Math.min(int('w'), n), s = int('s');
  const list = (k, names) => String(sp.get(k) || '').split(',').slice(0, 3).map(x => x.split('.')).filter(([id]) => names[id])
    .map(([id, a, b]) => { const nn = Math.min(Math.max(0, Math.floor(+a) || 0), MAX); return { id, name: names[id], n: nn, w: Math.min(Math.max(0, Math.floor(+b) || 0), nn) }; }).filter(x => x.n > 0);
  return { mine, period: night ? `${period}・${night}` : period, party, n, w, s, chars: list('c', CHAR), lords: list('l', LORD) };
}
const pct = (w, n) => n ? `${Math.round(w / n * 100)}%` : '-';
const num = v => v.toLocaleString('ja-JP');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const title = d => d.mine ? `夜渡り日記の戦績（${d.period}・${d.party}）` : `夜渡り日記のみんなの統計（${d.period}・${d.party}）`;
const summary = d => d.mine ? `${num(d.n)}戦 ${num(d.w)}勝${num(d.n - d.w)}敗・勝率${pct(d.w, d.n)}` : `${num(d.n)}戦・勝率${pct(d.w, d.n)}・${num(d.s)}人`;

// 日本語の字（Noto Sans JP）。使う字だけを Google Fonts から取る（TrueType で返ってくるように、古い端末のふりをする）
async function font(text, weight) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@${weight}&text=${encodeURIComponent(text)}`,
    { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1' } })).text();
  const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
  if (!url) throw new Error('font');
  return (await fetch(url)).arrayBuffer();
}
// アイコン（アプリの icons/ から読み、画像の中に埋め込む）
const icon = (kind, id) => asset(`icons/${kind}/${id}.png`);
async function asset(path, type = 'image/png') {
  try { const r = await fetch(`${APP}${path}`, { cf: { cacheTtl: 86400 } }); if (!r.ok) return '';
    const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(s)}`; } catch { return ''; }
}

async function card(d) {
  const tiles = d.mine
    ? [['戦数', num(d.n), `${num(d.w)}勝 ${num(d.n - d.w)}敗`], ['勝率', pct(d.w, d.n), '', true], ['最高連勝', num(d.s), '']]
    : [['出撃', num(d.n), `${num(d.w)}勝 ${num(d.n - d.w)}敗`], ['勝率', pct(d.w, d.n), '', true], ['参加者', `${num(d.s)}人`, '']];
  const icons = await Promise.all([...d.chars.map(x => icon('chars', x.id)), ...d.lords.map(x => icon('lords', x.id))]);
  const scope = `${d.mine ? '' : 'みんなの統計・'}${d.period}・${d.party}`;
  const tileH = t => `<div style="display:flex;flex-direction:column;justify-content:space-between;flex:1;height:150px;padding:18px 24px;background:${C.panel};border:2px solid ${C.line};border-radius:20px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:24px;color:${C.dim};font-weight:500"><span>${t[0]}</span>${t[2] ? `<span style="font-size:21px">${esc(t[2])}</span>` : ''}</div>
      <div style="display:flex;font-size:${t[1].length > 6 ? 54 : 62}px;font-weight:800;color:${t[3] ? C.accent : C.fg}">${esc(t[1])}</div></div>`;
  const COLW = 96;
  const row = (x, im) => `<div style="display:flex;align-items:center;height:56px">
      <div style="display:flex;width:46px;height:46px;border-radius:23px;background:${C.panel2};align-items:center;justify-content:center">${im ? `<img src="${im}" width="34" height="34" />` : ''}</div>
      <div style="display:flex;flex:1;margin-left:14px;font-size:27px;font-weight:800;color:${C.fg}">${esc(x.name)}</div>
      <div style="display:flex;width:${COLW}px;justify-content:flex-end;font-size:30px;font-weight:800;color:${C.accent}">${pct(x.w, x.n)}</div>
      <div style="display:flex;width:${COLW}px;justify-content:flex-end;font-size:28px;font-weight:800;color:${C.fg}">${pct(x.n, d.n)}</div></div>`;
  // 欄の見出し：左に「よく使う夜渡り」など、右に「勝率」と、夜渡りは「ピック率」・夜の王は「出現率」（12/14 管理人：数字が何かわかるように。試合数より出現率＝全体の何割で出てきたか）
  const col = (head, list, ims, rateLabel) => list.length ? `<div style="display:flex;flex-direction:column;flex:1;padding:14px 22px;background:${C.panel};border:2px solid ${C.line};border-radius:20px">
      <div style="display:flex;align-items:baseline;font-size:22px;color:${C.dim};font-weight:500;margin-bottom:4px"><span style="display:flex;flex:1">${head}</span>
      <span style="display:flex;width:${COLW}px;justify-content:flex-end">勝率</span><span style="display:flex;width:${COLW}px;justify-content:flex-end">${rateLabel}</span></div>${list.map((x, i) => row(x, ims[i])).join('')}</div>` : '';
  const cols = [col(d.mine ? 'よく使う夜渡り' : 'よく使われる夜渡り', d.chars, icons, 'ピック率'), col('よく戦う夜の王', d.lords, icons.slice(d.chars.length), '出現率')].filter(Boolean);
  const html = `<div style="display:flex;flex-direction:column;width:1200px;height:630px;padding:34px 48px 26px;background:linear-gradient(180deg, ${C.bg1}, ${C.bg0});font-family:'NotoJP';color:${C.fg}">
    <div style="display:flex;justify-content:space-between;align-items:center;height:56px">
      <div style="display:flex;font-size:42px;font-weight:800;color:${C.accent}">夜渡り日記</div>
      <div style="display:flex;font-size:26px;font-weight:500;color:${C.dim}">${esc(scope)}</div></div>
    <div style="display:flex;margin-top:16px;gap:20px">${tiles.map(tileH).join('')}</div>
    <div style="display:flex;margin-top:20px;gap:20px;flex:1">${cols.join('')}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;font-size:22px;color:${C.dim};font-weight:500">
      <span>ナイトレインの戦績記録アプリ（無料・登録なし）</span><span style="color:${C.fg};font-weight:800;font-size:26px">kuroko-png.github.io/yoruwatanikki</span></div></div>`;
  return render(html);
}
// HTML を 1200×630 の PNG に（日本語の字は使う字だけ読む）
async function render(html) {
  const flat = html.replace(/>\s+</g, '><').replace(/\s*\n\s*/g, ' ');  // タグの間の空白は、字として並べられてしまうので消す
  const text = flat.replace(/<[^>]*>/g, '') + '0123456789%,./:〜・人戦勝敗率出現ピック位回マーク周私稼ぎましたつく数個正解タイム順全期間今週称号';
  const [f5, f8] = await Promise.all([font(text, 500), font(text, 800)]);
  return new ImageResponse(flat, { width: 1200, height: 630, fonts: [{ name: 'NotoJP', data: f5, weight: 500, style: 'normal' }, { name: 'NotoJP', data: f8, weight: 800, style: 'normal' }] });
}
const FOOTER = `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;font-size:22px;color:${C.dim};font-weight:500">
      <span>ナイトレインの戦績記録アプリ（無料・登録なし）</span><span style="color:${C.fg};font-weight:800;font-size:26px">kuroko-png.github.io/yoruwatanikki</span></div>`;
const frame = (right, body) => `<div style="display:flex;flex-direction:column;width:1200px;height:630px;padding:34px 48px 26px;background:linear-gradient(180deg, ${C.bg1}, ${C.bg0});font-family:'NotoJP';color:${C.fg}">
    <div style="display:flex;justify-content:space-between;align-items:center;height:56px">
      <div style="display:flex;font-size:42px;font-weight:800;color:${C.accent}">夜渡り日記</div>
      <div style="display:flex;font-size:26px;font-weight:500;color:${C.dim}">${right}</div></div>${body}${FOOTER}</div>`;

// ── 壺渡り（12/14 管理人）：k＝h これまでの履歴（t 叩いた回数・mk マーク）／r 自分のランキング（sn シーズンの番号・m 壺の主・a マーク王・b 連打王・c 周回王の順位、av マーク・bv 連打・cv ★） ──
// 大きな数は「1.2万」「3.4載」のように（アプリの fmtM と同じ）
const UNITS = [[1e68, '無量大数'], [1e64, '不可思議'], [1e60, '那由他'], [1e56, '阿僧祇'], [1e52, '恒河沙'], [1e48, '極'], [1e44, '載'], [1e40, '正'], [1e36, '澗'], [1e32, '溝'],
  [1e28, '穣'], [1e24, '秭'], [1e20, '垓'], [1e16, '京'], [1e12, '兆'], [1e8, '億'], [1e4, '万']];
function fmtM(n) {
  n = Math.floor(n); if (n < 1e4) return n.toLocaleString('ja-JP');
  const u = UNITS.find(([v]) => n >= v), x = n / u[0];
  return `${x >= 1000 ? Math.floor(x).toLocaleString('ja-JP') : x >= 100 ? x.toFixed(0) : x.toFixed(1)}${u[1]}`;
}
function parseK(sp) {
  const big = k => { const v = Number(sp.get(k)); return Number.isFinite(v) && v >= 0 ? Math.min(v, 1e300) : 0; };
  const int = (k, max) => Math.min(Math.max(0, Math.floor(Number(sp.get(k))) || 0), max);
  // md：アプリが作った、カードに出す数字の並び（12/15。数字だけ・120桁まで）。古いリンクは mk から作る
  if (sp.get('k') === 'h') { const md = sp.get('md') || ''; return { kind: 'h', taps: int('t', 1e12), mark: big('mk'), md: /^\d{1,120}$/.test(md) ? md.replace(/^0+(?=\d)/, '') : '' }; }
  return { kind: 'r', sn: int('sn', 99), m: int('m', 1e6), a: int('a', 1e6), av: big('av'), b: int('b', 1e6), bv: int('bv', 1e12), c: int('c', 1e6), cv: int('cv', 999) };
}
const rk = r => r ? `${num(r)}位` : '-';
const zeros = n => n >= 1 ? Math.floor(Math.log10(n)) : 0;  // 10の何乗か＝「1のあとに0が何個」
// 大きな数を、単位（万・億…）を使わず、0を全部並べた数字で（12/14 管理人）。上の3桁だけ本当の数字で、あとは0（とても大きい数は細かい桁が正確でないため）
function fullDigits(n) {
  n = Math.floor(n); if (n < 1e15) return n.toLocaleString('ja-JP');
  const e = zeros(n), head = String(Math.floor(n / Math.pow(10, e - 2)));
  return BigInt(head + '0'.repeat(e - 2)).toLocaleString('ja-JP');
}
const kTitle = d => d.kind === 'h' ? '夜渡り日記・壺渡りのこれまで' : `夜渡り日記・壺渡り${d.sn ? ` シーズン${d.sn}` : ''}の順位`;
const comma = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');  // 3桁ごとに「,」（12/15 管理人）
const markDigits = d => d.md ? comma(d.md) : fullDigits(d.mark);
const kSummary = d => d.kind === 'h' ? `私はこれまでに${markDigits(d)}マーク稼ぎました`
  : `壺の主 ${rk(d.m)}・マーク王 ${rk(d.a)}・連打王 ${rk(d.b)}・周回王 ${rk(d.c)}`;
async function kcard(d) {
  const box = (inner, extra = '') => `<div style="display:flex;flex-direction:column;flex:1;padding:22px 30px;background:${C.panel};border:2px solid ${C.line};border-radius:22px;${extra}">${inner}</div>`;
  const lab = t => `<div style="display:flex;font-size:26px;color:${C.dim};font-weight:500">${t}</div>`;
  if (d.kind === 'h') {
    // 12/14 管理人：シンプルに「私はこれまでに○マーク稼ぎました」を大きく。桁の大きさは「0が何個つく数か」で添える
    // 12/15 管理人：数字をずらっと（3桁ごとに「,」）。長いほど行を増やし、折り返しは「,」の所で（3桁のまとまりを切らない）
    const v = markDigits(d), g = v.split(','), lines = v.length <= 12 ? 1 : v.length <= 30 ? 2 : v.length <= 66 ? 3 : 4, per = Math.ceil(g.length / lines);
    const rows = []; for (let i = 0; i < g.length; i += per) rows.push(g.slice(i, i + per).join(',') + (i + per < g.length ? ',' : ''));
    const fs = Math.min(150, Math.floor(1080 / (0.6 * Math.max(...rows.map(r => r.length)))), Math.floor(300 / (1.12 * rows.length)));  // 横にも縦にも収まる大きさ
    return render(frame('壺渡り', `<div style="display:flex;flex-direction:column;flex:1;align-items:center;justify-content:center">
      <div style="display:flex;font-size:44px;font-weight:800">私はこれまでに</div>
      <div style="display:flex;flex-direction:column;align-items:center;margin:10px 0;font-size:${fs}px;line-height:1.12;font-weight:800;color:${C.accent}">${rows.map(r => `<div style="display:flex">${esc(r)}</div>`).join('')}</div>
      <div style="display:flex;font-size:44px;font-weight:800">マーク稼ぎました</div>
      </div>`));
  }
  const tile = (t, r, v) => box(`${lab(t)}<div style="display:flex;font-size:64px;font-weight:800;color:${r ? C.fg : C.dim};margin-top:auto">${rk(r)}</div><div style="display:flex;font-size:26px;color:${C.dim};font-weight:500;margin-top:4px">${v}</div>`);
  return render(frame(`壺渡り${d.sn ? `・シーズン${d.sn}` : ''}`, `
    <div style="display:flex;align-items:center;margin-top:18px;height:170px;padding:0 36px;background:${C.panel2};border:3px solid ${C.accent};border-radius:24px">
      <div style="display:flex;font-size:40px;font-weight:800;color:${C.accent}">壺の主</div>
      <div style="display:flex;margin-left:auto;font-size:120px;font-weight:800;color:${C.accent}">${rk(d.m)}</div></div>
    <div style="display:flex;flex:1;gap:20px;margin-top:20px">${tile('マーク王', d.a, d.a ? `${fmtM(d.av)} マーク` : '')}${tile('連打王', d.b, d.b ? `${num(d.bv)} 回` : '')}${tile('周回王', d.c, d.c ? `${num(d.cv)}周` : '')}</div>`));
}

// ── クイズ（12/17 管理人）：k＝a アプリの問題／m みんなの問題／c チャレンジ、n＝問題数、r＝正解数、t＝かかった秒（チャレンジ）、w・a＝今週・全期間の順位 ──
// 称号は正解率で決める（アプリの quiz.js の TITLES と同じ並び・同じ名前）。受け取るのは数字だけ
const TITLES = [[1, '夜を統べる者'], [0.95, '夜渡りの賢者'], [0.9, '古の夜渡り'], [0.8, '歴戦の夜渡り'], [0.7, '熟練の夜渡り'], [0.5, '一人前の夜渡り'], [0.3, '駆け出しの夜渡り'], [0.1, '迷える夜渡り'], [0, '円卓で修行中']];
function parseQ(sp) {
  const int = (k, max) => Math.min(Math.max(0, Math.floor(Number(sp.get(k))) || 0), max);
  const k = ['a', 'm', 'c'].includes(sp.get('k')) ? sp.get('k') : 'a', n = Math.max(1, int('n', 100)), r = Math.min(int('r', 100), n);
  const title = k === 'c' && n === 100 ? TITLES[Math.max(0, TITLES.findIndex(([x]) => r / n >= x))][1] : '';  // 称号は100問チャレンジだけ（アプリの titleOf と同じ）
  return { k, n, r, t: int('t', 4 * 3600), w: int('w', 1e6), a: int('a', 1e6), title, en: sp.get('l') === 'e' };  // l=e：英語のクイズから（12/18）
}
// 英語のカード（12/18 てち：クイズの英語化）。称号の訳はアプリの src/data/quiz_en.js と同じ
const TITLE_EN = { '夜を統べる者': 'Ruler of the Night', '夜渡りの賢者': 'Sage of the Night', '古の夜渡り': 'Elder Nightfarer', '歴戦の夜渡り': 'Veteran Nightfarer', '熟練の夜渡り': 'Seasoned Nightfarer', '一人前の夜渡り': 'Capable Nightfarer', '駆け出しの夜渡り': 'Fledgling Nightfarer', '迷える夜渡り': 'Lost Nightfarer', '円卓で修行中': 'Training at the Roundtable' };
const qL = (d, ja, en) => d.en ? en : ja;
const qHead = d => d.k === 'c' ? qL(d, `夜渡り知識王 ${d.n}問`, `Lore Master ${d.n}`) : d.k === 'm' ? 'みんなの問題' : qL(d, '夜渡りクイズ', 'Nightfarer Quiz');
const qTtl = d => d.title && d.en ? TITLE_EN[d.title] || d.title : d.title;
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const qTitle = d => qL(d, `${qHead(d)}に挑戦！`, `I took the ${qHead(d)} challenge!`);  // 12/18 てち：かっこでくくらない（アプリの共有文の1行目と同じ）
const qSummary = d => d.en ? `${d.r}/${d.n} correct${d.k === 'c' ? ` in ${mmss(d.t)}` : ''}${d.title ? ` · Title: ${qTtl(d)}` : ''}` : `${d.r}/${d.n}問正解${d.k === 'c' ? `・${mmss(d.t)}` : ''}${d.title ? `・称号「${d.title}」` : ''}`;
// 12/18 てち「中央揃えになってない・見てやりたい！ってならない」→ 作り直し：全部を真ん中にそろえ、アプリのクイズと同じ「両はしが消える金のふち」と星空。
// 結果を大きく1つ（称号か正解数）、その下に10問は星の列・50/100問は金の棒、数字は1行に。いちばん下に「あなたは何問わかる？」と挑戦の金のボタン
const STARS = [[64, 58, 3], [180, 132, 2], [312, 40, 2], [455, 96, 3], [1040, 52, 3], [1130, 150, 2], [930, 118, 2], [770, 34, 2], [96, 300, 2], [1110, 330, 3],
  [60, 520, 3], [240, 470, 2], [1150, 500, 2], [980, 560, 3], [150, 590, 2], [1060, 420, 2], [36, 200, 2], [1170, 250, 2]];
async function qcard(d) {
  const G = C.accent, fade = a => `rgba(220,184,108,${a})`, pct = Math.round(d.r / d.n * 100);
  const gline = (w, dir = 90) => `<div style="display:flex;width:${w}px;height:2px;background:linear-gradient(${dir}deg, ${fade(0)}, ${G})"></div>`;
  const head = `<div style="display:flex;align-items:center;justify-content:center">${gline(200)}
      <div style="display:flex;margin:0 26px;font-size:36px;font-weight:800;color:${G};letter-spacing:4px">${esc(qHead(d))}</div>${gline(200, 270)}</div>`;
  const tt = qTtl(d);
  const big = d.title
    ? `<div style="display:flex;font-size:26px;font-weight:500;color:${C.dim};letter-spacing:6px">${qL(d, '称号', 'TITLE')}</div>
       <div style="display:flex;font-size:${d.en ? (tt.length > 18 ? 64 : 80) : d.title.length > 6 ? 96 : 108}px;font-weight:800;color:${G};line-height:1.1">${esc(tt)}</div>`
    : `<div style="display:flex;align-items:baseline;font-weight:800;color:${G};line-height:1.1"><span style="font-size:132px">${d.r}</span>
       <span style="font-size:60px;color:${C.dim};margin:0 14px">/</span><span style="font-size:72px;color:${C.fg}">${d.n}</span><span style="font-size:40px;color:${C.fg};margin-left:10px">${qL(d, '問正解', 'correct')}</span></div>`;
  // 10問は星の列（正解の数だけ金の星）、50・100問は金の棒
  const meter = d.n <= 10
    ? `<div style="display:flex;gap:10px;margin-top:14px">${Array.from({ length: d.n }, (_, i) => `<span style="font-size:46px;color:${i < d.r ? G : '#3a4378'}">★</span>`).join('')}</div>`
    : `<div style="display:flex;width:640px;height:14px;margin-top:22px;border-radius:7px;background:#232a5c"><div style="display:flex;width:${Math.round(640 * d.r / d.n)}px;height:14px;border-radius:7px;background:linear-gradient(90deg, #b8913f, ${G}, #f3dca0)"></div></div>`;
  const stats = d.en ? [d.title ? `${d.r} / ${d.n} correct` : '', `Accuracy ${pct}%`, d.k === 'c' ? `Time ${mmss(d.t)}` : '', d.w ? `This week #${num(d.w)}` : ''].filter(Boolean)
    : [d.title ? `${d.r} / ${d.n}問正解` : '', `正解率 ${pct}%`, d.k === 'c' ? `タイム ${mmss(d.t)}` : '', d.w ? `今週 ${num(d.w)}位` : ''].filter(Boolean);
  const statRow = `<div style="display:flex;align-items:center;margin-top:20px;font-size:30px;font-weight:800;color:${C.fg}">${stats.map((s, i) => `${i ? `<div style="display:flex;width:2px;height:28px;margin:0 24px;background:${fade(0.5)}"></div>` : ''}<span>${esc(s)}</span>`).join('')}</div>`;
  const cta = `<div style="display:flex;align-items:center;justify-content:center">
      <div style="display:flex;font-size:32px;font-weight:800;color:${C.fg}">${qL(d, 'あなたは何問わかる？', 'How many can you answer?')}</div>
      <div style="display:flex;margin-left:24px;padding:12px 40px;border-radius:12px;background:linear-gradient(90deg, #b8913f, ${G}, #f3dca0);font-size:30px;font-weight:800;color:#1a1408">${qL(d, '夜渡り日記で挑戦する', 'Take the quiz')}</div></div>
    <div style="display:flex;justify-content:center;margin-top:12px;font-size:22px;font-weight:500;color:${C.dim}">${qL(d, 'kuroko-png.github.io/yoruwatanikki ・ ナイトレインの戦績記録アプリ（無料・登録なし）', 'kuroko-png.github.io/yoruwatanikki · NIGHTREIGN tracker and quiz (free, no sign-up)')}</div>`;
  const stars = STARS.map(([x, y, s]) => `<div style="display:flex;position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s}px;border-radius:${s}px;background:${fade(0.55)}"></div>`).join('');
  return render(`<div style="display:flex;flex-direction:column;align-items:center;width:1200px;height:630px;padding:44px 48px 30px;background:linear-gradient(180deg, #141b48, ${C.bg1} 55%, ${C.bg0});font-family:'NotoJP';color:${C.fg}">
    ${stars}
    <div style="display:flex;position:absolute;left:0;top:0;width:1200px;height:3px;background:linear-gradient(90deg, ${fade(0)}, ${G} 20%, ${G} 80%, ${fade(0)})"></div>
    <div style="display:flex;position:absolute;left:0;bottom:0;width:1200px;height:3px;background:linear-gradient(90deg, ${fade(0)}, ${G} 20%, ${G} 80%, ${fade(0)})"></div>
    ${head}
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1">${big}${meter}${statRow}</div>
    ${cta}</div>`);
}


function page(url, imgPath, title0, summary0, to = APP) {  // to：タップしたときの飛び先
  const img = `${url.origin}${imgPath}${url.search}`, t = esc(title0), s = esc(summary0);
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${t}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="website"><meta property="og:site_name" content="夜渡り日記">
<meta property="og:title" content="${t}"><meta property="og:description" content="${s}">
<meta property="og:url" content="${esc(url.href)}"><meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:site" content="@nightarchive_nr">
<meta name="twitter:title" content="${t}"><meta name="twitter:description" content="${s}"><meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${esc(to)}"></head>
<body style="background:#0c1130;color:#ece7da;font-family:sans-serif"><p><a href="${esc(to)}" style="color:#dcb86c">夜渡り日記を開く</a></p>
<script>location.replace(${JSON.stringify(to)})</script></body></html>`;
}

let gate = Promise.resolve();
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('', { status: 405 });
    const html = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=86400' };
    if (url.pathname === '/s') { const d = parse(url.searchParams); return new Response(page(url, '/img', title(d), summary(d)), { headers: html }); }
    if (url.pathname === '/k') { const d = parseK(url.searchParams); return new Response(page(url, '/kimg', kTitle(d), kSummary(d), APP + '#kotsubo'), { headers: html }); }
    if (url.pathname === '/q') { const d = parseQ(url.searchParams); return new Response(page(url, '/qimg', qTitle(d), qSummary(d)), { headers: html }); }
    if (url.pathname === '/img' || url.pathname === '/kimg' || url.pathname === '/qimg') {
      const make = url.pathname === '/img' ? () => card(parse(url.searchParams)) : url.pathname === '/qimg' ? () => qcard(parseQ(url.searchParams)) : () => kcard(parseK(url.searchParams));
      const cache = caches.default, key = new Request(url.toString() + (url.search ? '&' : '?') + '_v=13');  // 見た目を変えたら v を上げる（前の画像が残らないように）
      const hit = await cache.match(key); if (hit) return hit;
      try {
        // 画像を作る部品は、最初の1回だけ準備する作り。同時に2つ来ると準備が重なって失敗するので、1つずつ順に作る
        const run = gate.then(make).then(r => r.arrayBuffer()); gate = run.catch(() => {});
        const body = await run;
        const res = new Response(body, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' } });
        ctx.waitUntil(cache.put(key, res.clone())); return res;
      } catch (e) { console.error(e); return new Response('error', { status: 500 }); }
    }
    return Response.redirect(APP, 302);
  },
};
