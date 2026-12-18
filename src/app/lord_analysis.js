// 統計の「夜の王 分析」（12/16〜）。12/17 に app.js から分けた（長期運営：app.js を小さくする。統計のほかの部分も、さわるときに同じ形で分けていく）
// app.js の状態（S）や道具（esc・pct など）は initLordAnalysis で受け取る。押したときの動き（laLord・laQ・laOpen・laSg など）は app.js の act の中のまま
import { LORDS } from '../data/lords.js';
import { CHARS } from '../data/characters.js';
import { STYLES } from '../data/labels.js';
let S, LORD, esc, pct, pressed, ico, gRange, net, render, ONLINE_URL, PARTY_IDS;
export function initLordAnalysis(h) { ({ S, LORD, esc, pct, pressed, ico, gRange, net, render, ONLINE_URL, PARTY_IDS } = h); }
let WPN = null, wpnLoading = false;  // 狙いの武器の武器種を調べる表（図鑑の武器）。型の内訳を初めて開いたときに読み込む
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
export function lordCard(g0, K) {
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
    ${S.laInfo ? `<p class="hint info-text">夜の王を1体選んで、知りたいことのボタンを押すと答えが出ます。夜渡りや正体だった夜の王は、使われた数の多い順に並べ、${min}戦未満のものは薄く出します。棒の点線はその夜の王の平均の勝率で、平均以上は緑、平均より下は赤です。${K === 'g' ? 'みんなの統計は、上の期間・人数で絞った戦績から数えています。参加して記録を送ってくれている人の戦績なので、熱心に遊ぶ人が多く、勝率は高めに出ます。' : '上の期間・人数で絞った戦績から数えています。'}</p>` : ''}
    <div class="la-lords" role="group" aria-label="夜の王を選ぶ">${plays.map(({ l, x }) => `<button class="la-lord ${x.n ? '' : 'none'} ${l.id === LA_UNK.id ? 'unk' : ''}" data-act="laLord" data-v="${l.id}" ${pressed(lid === l.id)} aria-label="${esc(l.name)}">${l.id === LA_UNK.id ? '<span class="la-unk" aria-hidden="true"></span>ボス不明' : ico('lord', l.id, everIco)}</button>`).join('')}</div>
    <p class="la-sum"><b>${esc(lname)}</b>${X.n ? `　${X.n}戦・勝率 <b>${pct(X.w / X.n)}</b>（${X.w}勝 ${X.n - X.w}敗）` : '　まだなし'}</p>
    ${X.n && (unk || q !== 'loss') ? `<div class="la-legend" aria-label="棒の見方"><span><i class="w"></i>勝率が平均（${pct(avg)}）以上</span><span><i class="l"></i>平均より下</span><span><i class="a"></i>平均</span></div>` : ''}
    ${unk && X.n ? (L => `<div class="la-sub"><div class="la-h">正体だった夜の王（多い順）</div>${L.length ? L.map(([id, x]) => row(ico('lord', id, everIco), LORD[id].name, x, x.n < min)).join('') : '<p class="hint">まだデータがありません。</p>'}</div>`)(Object.entries(merge(g.real)).filter(([id, x]) => LORD[id] && x.n).sort((a, b) => b[1].n - a[1].n)) : ''}
    <div class="la-qs">${LA_Q.map(([v, l]) => `<button class="chip small" data-act="laQ" data-v="${v}" ${pressed(q === v)}>${l}</button>`).join('')}</div>
    <div class="la-body">${body}</div>
  </section>`;
}
