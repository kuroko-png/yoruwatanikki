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
async function icon(kind, id) {
  try { const r = await fetch(`${APP}icons/${kind}/${id}.png`, { cf: { cacheTtl: 86400 } }); if (!r.ok) return '';
    const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return `data:image/png;base64,${btoa(s)}`; } catch { return ''; }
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
  const flat = html.replace(/>\s+</g, '><').replace(/\s*\n\s*/g, ' ');  // タグの間の空白は、字として並べられてしまうので消す
  const text = flat.replace(/<[^>]*>/g, '') + '0123456789%,/〜・人戦勝敗率出現ピック';
  const [f5, f8] = await Promise.all([font(text, 500), font(text, 800)]);
  return new ImageResponse(flat, { width: 1200, height: 630, fonts: [{ name: 'NotoJP', data: f5, weight: 500, style: 'normal' }, { name: 'NotoJP', data: f8, weight: 800, style: 'normal' }] });
}

function page(url, d) {
  const img = `${url.origin}/img${url.search}`, t = esc(title(d)), s = esc(summary(d));
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${t}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="website"><meta property="og:site_name" content="夜渡り日記">
<meta property="og:title" content="${t}"><meta property="og:description" content="${s}">
<meta property="og:url" content="${esc(url.href)}"><meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:site" content="@nightarchive_nr">
<meta name="twitter:title" content="${t}"><meta name="twitter:description" content="${s}"><meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${APP}"></head>
<body style="background:#0c1130;color:#ece7da;font-family:sans-serif"><p><a href="${APP}" style="color:#dcb86c">夜渡り日記を開く</a></p>
<script>location.replace(${JSON.stringify(APP)})</script></body></html>`;
}

let gate = Promise.resolve();
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('', { status: 405 });
    if (url.pathname === '/s') return new Response(page(url, parse(url.searchParams)), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
    if (url.pathname === '/img') {
      const cache = caches.default, key = new Request(url.toString() + (url.search ? '&' : '?') + '_v=3');  // 見た目を変えたら v を上げる（前の画像が残らないように）
      const hit = await cache.match(key); if (hit) return hit;
      try {
        // 画像を作る部品は、最初の1回だけ準備する作り。同時に2つ来ると準備が重なって失敗するので、1つずつ順に作る
        const run = gate.then(() => card(parse(url.searchParams))).then(r => r.arrayBuffer()); gate = run.catch(() => {});
        const body = await run;
        const res = new Response(body, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' } });
        ctx.waitUntil(cache.put(key, res.clone())); return res;
      } catch (e) { console.error(e); return new Response('error', { status: 500 }); }
    }
    return Response.redirect(APP, 302);
  },
};
