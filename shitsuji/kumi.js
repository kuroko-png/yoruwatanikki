// 文の折り方：会話や字幕を、言葉のまとまりの間でだけ折る（12/31 管理人「不自然なところで次の行に行くの、気持ち悪い」）
// 折ってよい所に点をつけて（文の終わり 0 ＜「、」＜ 言葉の間）、合計がいちばん小さい折り方をえらぶ。端末の機能（iPhone には無い）にはたよらない
'use strict';
// 画面の高さ：iPhone のホーム画面版で、上の時計の分だけ短く伝わることがある（iPhone の不具合。1/1 管理人の画面で、下に余白ができた）。足りない分をはかって、足す
let gapY = 0; const vh = () => innerHeight + gapY;
if (navigator.standalone === true) { const R = document.documentElement, p = document.createElement('i'); R.classList.add('hs'); p.style.cssText = 'position:fixed;left:0;top:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden'; document.body.append(p);
  const fit = () => { const d = (innerWidth > innerHeight ? Math.min : Math.max)(screen.width, screen.height) - innerHeight, g = d > 8 && Math.abs(d - p.offsetHeight) < 3 ? d : 0; if (g === gapY) return; gapY = g; R.style.setProperty('--g0', -g + 'px'); dispatchEvent(new Event('resize')); };
  fit(); ['resize', 'orientationchange', 'pageshow', 'visibilitychange'].forEach(k => addEventListener(k, fit)); [60, 300, 900, 2000, 4000].forEach(t => setTimeout(fit, t)); }
// 日記の中で動く時（<html data-nikki>）と、試作のページで動く時のちがいは、ここで決める。PIC＝絵と曲の置き場所（GitHub が重くならないよう、Cloudflare に置く）
const NIKKI = 'nikki' in document.documentElement.dataset, PIC = !NIKKI ? '' : location.hostname === 'kuroko-png.github.io' ? 'https://yoruwatanikki-shitsuji.yoruwatari-card.workers.dev/v1/' : /^(localhost|127\.)/.test(location.hostname) ? '../tools/shitsuji/public/v1/' : '';
if (PIC) document.head.insertAdjacentHTML('beforeend', '<style>' + ['mo', 'ki', 'hy', 'te', 'do'].map(n => `.s-${n}{background-image:url(${PIC}img/${n}.webp)}.s-${n}>i{background-image:url(${PIC}img/${n}_c.webp)}`).join('') + `.pic{background-image:url(${PIC}img/gd.webp)}</style>`);
// 日記へもどる：日記から来た時は、ひとつ前の画面へ（日記がそのまま残っていて、すぐ出る）。tab＝開いてほしい所（記録＝record）
const kaeru = tab => { if (mode === 'play') save(); try { if (tab) sessionStorage.setItem('yn-tab', tab); } catch { } let from = ''; try { const u = new URL(document.referrer); if (u.origin === location.origin) from = u.pathname; } catch { } if (from && location.pathname.startsWith(from.replace(/[^/]*$/, '')) && !/\/shitsuji\//.test(from) && history.length > 1) history.back(); else location.href = '../index.html'; };
if (NIKKI) addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // 「進む」で戻ってきた時は、開き直す（絵と音の用意がなくなっていることがある）
const Kumi = (() => {
  const H = /[ぁ-ゖ]/, K = /[一-龠々〆]/, T = /[ァ-ヺ]/, D = /[0-9０-９A-Za-z]/, END = /[。！？]/, NOHEAD = /[、。，．！？」』）〕ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮーん％]/, big = c => K.test(c) || T.test(c) || D.test(c);
  // ひらがなで始まる言葉（前が助詞などの時、その前で折ってよい）
  const WORD = /^(いっしょ|いちばん|いつも|いつか|いただ|いっぱい|いくつ|いやし|いどん|いそ|いま|いた(?!い)|いる|いな|いて|いい|いっ|ある|あけ|あった|あっ|あなた|あたた|あたらし|あと|あや|ありが|あり|あの|うれし|うなず|うまく|うるさ|うつ|おまえ|おれ|おなじ|おじぎ|おろ|おい|おき|おけ|おく|おかげ|おぼえ|おどろ|おもしろ|かわいい|かくれ|かくし|かけら|かけ|かぞえ|かじかん|かしげ|かせい|かすめ|かまえ|かならず|かわり|からめ|かみつ|がまん|きれい|きっと|くっつ|くる|くれ|くださ|くわし|こおり|ここ|ここへ|この|こと(?![こっ])|こぼ|こわ|さがし|さがす|さぐ|さしだ|さわ|さまし|さみし|ささやか|しまっ|しまう|しまい|しびれ|しずか|しげみ|すこし|すわ|すくっ|すくい|すぐ|すっかり|すてき|すっと|する|すすめ|せい|そば|そろ|その|それ|そこ|そっと|たいへん|たおれ|たくさん|たたん|たたむ|たたい|たたく|ただ|たびに|たどっ|だれ|ちいさ|ちょうど|ちらば|ちがう|ちゃんと|つかまえ|つくっ|つくろ|つくら|つくり|つなが|つない|つけ|ついて|ついた|つぎつぎ|つぎ|つづ|つぶっ|つれ|つとめ|できる|できた|できない|とくに|とって|となえ|とても|ところ|とき|とどか|とどけ|とどく|どこ|どなた|どちら|どれ|どの|どう|なぎはら|なぐ|なつい|なでて|なでる|なで|なにも|なかなか|なくし|なくな|なっ|なり|なる|ならべ|なら(?!な)|のぞい|のびた|のこ|はって|はった|はがれ|はこん|はしゃ|はじめ|はず|はさ|はなれ|はらっ|ひとふり|ひとつ|ひとり|ひと|ひらい|ひらき|ひらく|ひらひら|ひろげ|ひろい|ひろっ|ひろう|ふたつ|ふたり|ふところ|ふるっ|ふるえ|ふりあげ|ふりむ|ふかく|ふち|ふり|ふく|ふい|ぶつか|ほうき|ほう(?!り)|ほめ|ほしい|ほんとう|まいり|まかせ|まざ|まだ|また(?!い)|まるい|まるで|まるく|まわ|まく|みあげ|みんな|みな|みつけ|むずかし|めぐり|めりこ|もらっ|もらう|もらえ|もらい|もう|もうすこし|もちかけ|もど|もの|もっと|もよう|もっ|やさし|やって|やっと|やってき|やつ|やれ|やり|ゆれ|ゆっくり|ゆらし|ゆず|よけ|よく|よろこ|よい|わか|わすれ|わかし|わる|わたし|われ|ずっと|ねむ|ねて|ぴりぴり|びりびり|ふわ)/;
  const PRE = /[をがはにでともへやのてたなるいくうすつむぶぬずばらりれどけかよねこまえそ]/, DEMO = /(この|その|あの|どの|こんな|そんな|あんな|どんな|おなじ)$/, FORMAL = /^(時|所|物|者|間|前|後|中|上|下|気|方|事|度|ころ|とき|ところ|こと|もの|ほう|ため|まま|はず|よう|あいだ|うち|そば|とおり|たび|せい|かわり|おかげ|くらい|ふち|あと|やつ)/;
  const AUX = /^(いる|いた|いて|いな|いい|いく|いっ|ある|あり|おけ|おく|おい|おき|おれ|おろ|くれ|くだ|くる|きた|みた|みせ|しま|もら|まい|やる|やっ|やれ|ほし|なら|ない|なる|なっ|なり|よい|する)/; // 前の言葉にくっつきやすい言葉
  const comma = t => /(たら|れば|ば|て|んで|いで|ので|から|けど|のに|ても|でも|なら|ながら|だが|まま|とな|てな|でな|てね|でね|[るいうくすつむぶぬただ]と|ると|まして|ますし)、$/.test(t) ? 1.5 : /[はがてでらとにばりし]、$/.test(t) ? 2.2 : 2.9; // 「〜たら、」「〜して、」のあとは、いちばん折りやすい
  // i 文字目の前で折る時の点。-1＝折らない
  function at(s, i, q) {
    const a = s[i - 1], b = s[i]; if (NOHEAD.test(b) || a === '『' || a === '「' || a === '（' || b === '　') return -1;
    if (a === '　' || END.test(a)) return q ? 3 : 0; if (a === '、') return q ? 60 : comma(s.slice(0, i)) + (/^(と([一-龠]|お答|いう|いっ|おも|たず)|って|トモ?[一-龠])/.test(s.slice(i)) ? 7 : 0); // 「、と言った」の「と」から始めない
    if (b === '…') return -1; if (a === '…') { let j = i - 1; while (j >= 0 && s[j] === '…') j--; return j < 0 || /[。！？、　「『]/.test(s[j]) ? -1 : 1.2; }
    if (b === '『' || b === '「') return s.slice(i - 3, i) === '常夜の' ? -1 : 3; let c = q ? 60 : 0; const t = s.slice(0, i), r = s.slice(i);
    if (a === '』' || a === '」') return big(b) ? 10 + c : -1;
    if (H.test(a) && big(b)) { if (/[おご]$/.test(t) && K.test(b)) return -1; if (/[いきしちにひみりえけせてねへめれぎじびべげ]$/.test(t) && /^(直[しすせそさ]|返[しすせそさっ]|続[けく]|込[みむんめ]|始[めま]|終[えわ]|合[っいうわ]|出[しすさ]|上[がげ]|方[^を]|切[っれるり]|過ぎ|回[っりるし])/.test(r) && !/[てでに]$/.test(t)) return -1; c += 9.5; if (DEMO.test(t)) c += 4; else if (/の$/.test(t)) c += 3; else if (/[るたいなうくすつむぶ]$/.test(t)) c += 3; if (/に$/.test(t) && /^[行来参]/.test(r)) c += 3; if (FORMAL.test(r)) c += 2.5; return c; }
    if (H.test(b)) { const w = WORD.test(r); if (a === 'を') c += w ? 10 : 10.4; else if (w && H.test(a) && PRE.test(a)) { c += 11; if (/[^はがにでとものへや]$/.test(t)) c += .8; if (DEMO.test(t)) c += 4; else if (/の$/.test(t)) c += 3; } else return -1; if (AUX.test(r)) c += 2.4; if (FORMAL.test(r)) c += 2.5; return c; }
    return -1;
  }
  function cuts(s) { const o = []; let q = 0; for (let i = 1; i < s.length; i++) { if (s[i - 1] === '『' || s[i - 1] === '「') q++; if (s[i - 1] === '』' || s[i - 1] === '」') q--; const c = at(s, i, q > 0); if (c >= 0) o.push([i, c]); } return o; }
  // w＝一行の幅（字の幅の合計でくらべる）、mid＝まん中ぞろえ（長さをそろえる）
  function split(s, w, wide, mid) {
    const X = [0]; for (const c of s) X.push(X[X.length - 1] + wide(c)); const em = wide('あ'), P = [[0, 0], ...cuts(s), [s.length, 0]], n = P.length, best = [{ v: 0, j: -1, l: 0 }];
    const len = (a, b) => { while (b > a && s[b - 1] === '　') b--; return X[b] - X[a]; }, sent = (a, b) => { for (let i = a + 1; i < b; i++) if (END.test(s[i - 1]) && s[i] !== '』') return true; return false; }, head = a => !a || /[。！？　]/.test(s[a - 1]), full = len(0, s.length);
    if (full <= w) return [s];
    const avg = full / Math.ceil(full / w * 1.04);
    for (let k = 1; k < n; k++) { let b = null; for (let j = k - 1; j >= 0; j--) { if (!best[j]) continue; const L = len(P[j][0], P[k][0]); if (L > w) break; const m = L / em, last = k === n - 1, e = last || head(P[k][0]); let v = best[j].v + P[k][1] + 2.1;
        if (mid) v += ((L - avg) / w) ** 2 * 14; else v += ((w - L) / w) ** 2 * (last || e ? .5 : 1.6);
        if (m < 4.5 && !(e && head(P[j][0]))) v += head(P[j][0]) ? 1 : 2.2; if (last && m < 3.5) v += 3; if (sent(P[j][0], P[k][0]) && (!e || !head(P[j][0]))) v += e ? 3.6 : 4.5; // 文の途中と、つぎの文が、おなじ行にならない
        const l = best[j].l + 1; if (l > 3) v += 1.1; if (!b || v < b.v - 1e-9) b = { v, j, l }; } best[k] = b; }
    if (!best[n - 1]) return null; const o = []; for (let k = n - 1; k > 0; k = best[k].j) o.unshift(s.slice(P[best[k].j][0], P[k][0]).replace(/　+$/, '')); o.v = best[n - 1].v; return o;
  }
  let ctx = null; const W_ = {}; const wideOf = font => { const m = W_[font] ||= {}; return c => m[c] ??= ((ctx ||= document.createElement('canvas').getContext('2d')).font = font, ctx.measureText(c).width); };
  const roomOf = e => { const c = getComputedStyle(e); return { w: e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), font: `${c.fontWeight} ${c.fontSize} ${c.fontFamily}` }; };
  // 折った文（\n 入り）。入りきらない長い言葉がある時は、そのまま返す（画面の折り方にまかせる）
  const fold = (s, e, o = {}) => { if (!s || s.length < 2) return s; const r = roomOf(e), w = (o.w ?? r.w) - 1; if (w < 60) return s; const L = split(s, w, wideOf(r.font), o.mid); return L ? L.join('\n') : s; };
  // 置いた文をおぼえておいて、画面の幅が変わったら折り直す
  const kept = new Map(), w_ = o => ({ ...o, w: typeof o?.w === 'function' ? o.w() : o?.w }), set = (e, s, o) => { kept.set(e, [s, o]); e.textContent = fold(s, e, w_(o)); }; addEventListener('resize', () => { for (const [e, [s, o]] of kept) e.textContent = fold(s, e, w_(o)); });
  return { cuts, split, fold, set };
})();
