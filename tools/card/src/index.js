// 夜渡り日記：統計を X で共有するときのリンクカード（12/14 管理人。Cloudflare Workers）
// /s?…  … X などが読むページ。og:image に下の /img を入れ、人が開いたらアプリへ移る
// /img?… … 統計のカード画像（1200×630 の PNG）。数字と夜渡り・夜の王の id だけを受け取って作る（自由な文字は受け取らない＝いたずらの画像を作らせない）
// 受け取る値：m＝1 自分の統計・0 みんなの統計／p＝期間（a 全期間・30・7・t 今日・「12.1-12.14」の形）／y＝人数（all solo duo trio multi）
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
  const n = int('n'), w = Math.min(int('w'), n), s = int('s');
  const list = (k, names) => String(sp.get(k) || '').split(',').slice(0, 3).map(x => x.split('.')).filter(([id]) => names[id])
    .map(([id, a, b]) => { const nn = Math.min(Math.max(0, Math.floor(+a) || 0), MAX); return { id, name: names[id], n: nn, w: Math.min(Math.max(0, Math.floor(+b) || 0), nn) }; }).filter(x => x.n > 0);
  return { mine, period, party, n, w, s, chars: list('c', CHAR), lords: list('l', LORD) };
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
  const text = flat.replace(/<[^>]*>/g, '') + '0123456789%,./〜・人戦勝敗率出現ピック位回マーク周私稼ぎましたつく数個';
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
    if (url.pathname === '/img' || url.pathname === '/kimg') {
      const make = url.pathname === '/img' ? () => card(parse(url.searchParams)) : () => kcard(parseK(url.searchParams));
      const cache = caches.default, key = new Request(url.toString() + (url.search ? '&' : '?') + '_v=7');  // 見た目を変えたら v を上げる（前の画像が残らないように）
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
