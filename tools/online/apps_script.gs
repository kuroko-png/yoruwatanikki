/**
 * 「夜の痕跡」のオンライン機能の受け取り口（Google スプレッドシート + Apps Script）。
 *
 * 置き方（スプレッドシートの持ち主が1回だけ行う）：
 *  1. Google ドライブで新しいスプレッドシートを作る（名前は自由。例：夜の痕跡 オンライン）
 *  2. メニューの「拡張機能」→「Apps Script」を開く
 *  3. 最初から入っているコードを全部消して、このファイルの中身を貼り付けて保存する
 *  4. 右上の「デプロイ」→「新しいデプロイ」→ 種類の歯車で「ウェブアプリ」を選ぶ
 *       次のユーザーとして実行：自分　／　アクセスできるユーザー：全員
 *  5. 「デプロイ」を押し、アクセスの承認をする（「このアプリは確認されていません」と出たら「詳細」→「（プロジェクト名）に移動」）
 *  6. 表示された「ウェブアプリ」のURL（https://script.google.com/macros/s/…/exec）をアプリ側に設定する
 * コードを直したときは「デプロイ」→「デプロイを管理」→ 鉛筆 →「バージョン：新バージョン」→「デプロイ」（URLは変わらない）。
 *
 * 受け取るもの：
 *  - 戦績（みんなの勝率）：参加をオンにした人の戦績だけ。名前などは受け取らず、端末ごとのランダムなIDだけ
 *  - 誤植の報告：敵の名前と、書かれた文章
 *  - 自動バックアップ：端末の記録を、アプリ側で暗号化したもの。鍵（引き継ぎコード）は送られてこないので、ここでは中身を読めない
 *  - スマホとPCの共有（shares。1/1）：つないだ端末どうしの戦績とビルド。バックアップと同じく、アプリ側で暗号化したもの。鍵（共有コード）は送られてこない
 *  - みんなに公開したビルド（builds）：不適切な言葉を含むものは受け付けない。問題のある行は消してよい
 *  - 機能の実装リクエスト（requests）
 *  - みんなのビルドへのリアクション（votes：👍😂💡の3つ〔12/24。前の🔥🤯は👍に入れて数える〕。1人が何種類でも付けられ、押し直すと取り消し。新しく付けるのは1端末1日20回まで。前の「いいね」も👍として数える）
 *  - みんなのビルドへの定型文コメント（comments：決まった文の型と言葉の番号だけ。1人が1つのビルドに1つ・送り直すと置き換え・1端末1日20件まで）
 *  - 管理人による非公開（build_bans：A列に presetId を書くと、そのビルドは一覧から消え、公開し直しもできない）
 *  - 管理人によるネタ指定（build_admin：presetId と neta＝yes/no。作った人が公開し直しても、この指定が勝つ）
 *  - 管理人の操作（type=admin）：アプリの管理人モードから、ネタ指定・非公開・削除をする。
 *    合言葉は「スクリプト プロパティ」に ADMIN_KEY という名前で入れる（INBOX_KEY とは別にする）。未設定なら誰も操作できない
 *  - みんなのビルドの通報（build_reports：v64 から自動では隠さない。受信箱（type=inbox）の buildReports で管理人に知らせ、管理人モードの「非公開」で隠す）
 *  - 壺渡りのランキング（kotsubo2：参加した端末の「Ver.1.2.4 から後に稼いだマーク」だけ。前の kotsubo シートは v59 の不具合の分が入っているので使わない。名前は受け取らない。一覧には端末の番号から作った別の番号 rid だけを出す）
 *    一覧は、参加して数字を送ってきた端末への返事にだけ付ける（参加していない人は見られない。読み出すだけの口は作らない）
 *    不正対策：① 前回から急に増えすぎた数字（1時間あたり1000倍＋余裕100倍を超える。前回が0のときは比べない）は受け付けない ② たどり着いた深度でありえない大きさの数字は受け付けない（はじいた理由は why で返す：fast＝①・big＝②）
 *    ③ 管理人の操作（rank_del＝消す／rank_ban＝消して、その端末はもう載せない。kotsubo_bans に rid が入る）。受け付けなかった回数は flags に数える
 *    depth＝今いる深度（0＝1周目）。maxDepth＝たどり着いた一番深い深度
 *  - 期間ごとのランキング（kotsubo_＋開催の日付：season が SEASON_ID のときは、その期間に稼いだマークをこの表で比べる。期間が終わったら数字を止める）
 *  - 連打王（renda_＋開催の日付：期間中に小壺を叩いた回数。ランキングの送信に一緒に付いてくる）。1秒に30回（10分を超えてあいた分は1秒10回）＋余裕300回を超える増え方は受け付けない。初めて載る端末は、シーズンの始まりから数える
 * 不正対策：1つの端末が同じ日に30戦を超えて送ってきた日の戦績は、集計に入れない（人が遊べる数を超えるため）
 * 受信箱（type=inbox）：機能リクエストと誤りの報告を、合言葉つきで読み出す（持ち主の毎朝の確認用）。
 *   合言葉は「プロジェクトの設定（歯車）→ スクリプト プロパティ」に INBOX_KEY という名前で入れる。合言葉が未設定なら誰にも返さない
 * シートは自動で作られる（runs＝戦績、reports＝誤植の報告、backups＝自動バックアップ）。runs・reports の行は消してよい。
 * backups の行を消すと、その人は引き継ぎコードで戻せなくなるので消さないこと。
 */

const RUN_COLS = ['receivedAt', 'clientId', 'runId', 'date', 'lordId', 'everdark', 'mode', 'depth', 'party', 'charId', 'result', 'lossAt', 'deleted', 'updatedAt', 'style', 'weaponType', 'lossBy', 'match', 'mates', 'lossBy1', 'deaths', 'kills', 'flasks', 'runes',
  'flags', 'shift', 'event', 'boss1', 'boss2', 'level', 'mateStyles', 'spec', 'weaponTypes', 'targets', 'vessel', 'relics', 'hour', 'appVer'];  // 12/16 分析用（集めるだけ。数え方はあとで足す）  // match＝デュオ・トリオの組み方、mates＝味方の夜渡り（,区切り）、lossBy1＝連戦の1体目（12/1）  // lossBy＝1日目・2日目に倒された夜の強敵の名前
const REPORT_COLS = ['receivedAt', 'clientId', 'enemy', 'text', 'appVersion'];
const MAX_RUNS_PER_POST = 500;
const BUILD_COLS = ['key', 'presetId', 'updatedAt', 'charId', 'name', 'data'];
const REQUEST_COLS = ['receivedAt', 'clientId', 'text', 'appVersion'];
const VOTE_COLS = ['key', 'presetId', 'value', 'updatedAt'];
const BREPORT_COLS = ['key', 'presetId', 'reason', 'at'];
// 管理人が非公開にしたビルド（build_bans）。A列に presetId（builds シートのB列）を入れると、一覧から消え、同じビルドは公開し直せなくなる。行を消せば元に戻る
const BAN_COLS = ['presetId', 'memo', 'at'];
// 管理人のネタ指定（build_admin）。neta が yes ならネタ、no ならネタではない、として一覧に出す
const ADMIN_COLS = ['presetId', 'neta', 'at'];
const adminNeta_ = () => { const sh = sheet_('build_admin', ADMIN_COLS); const n = sh.getLastRow() - 1; const m = {}; (n > 0 ? sh.getRange(2, 1, n, 2).getDisplayValues() : []).forEach(v => { if (v[0] && (v[1] === 'yes' || v[1] === 'no')) m[String(v[0]).trim()] = v[1] === 'yes'; }); return m; };
const banned_ = () => { const sh = sheet_('build_bans', BAN_COLS); const n = sh.getLastRow() - 1; const set = {}; (n > 0 ? sh.getRange(2, 1, n, 1).getDisplayValues() : []).forEach(v => { if (v[0]) set[String(v[0]).trim()] = 1; }); return set; };
const MAX_RUNS_PER_DAY = 30, MAX_VOTES_PER_DAY = 20;
// 壺渡りのランキング
const KOTSUBO_COLS = ['clientId', 'rid', 'total', 'maxDepth', 'updatedAt', 'firstAt', 'flags', 'depth', 'loops', 'pts', 'nb', 'kills', 'loop0', 'fix', 'kp'];  // kp＝倒した夜の王の点（アプリが、倒したときの★で1体ずつ足した点。12/28 から）・kills＝そのシーズンに倒した夜の王（1日10体まで）・loop0＝シーズンの始まりの★・fix＝★の直しを終えた印  // loops＝深度5を抜けて深度1へ戻った回数（周回の印★）。pts＝周回王の点・nb＝🔰（シーズン2から。期間ごとの表だけで使う）
const KSHEET = 'kotsubo2';  // Ver.1.2.4 から数え直した表（前の kotsubo は使わない）
const KBAN_COLS = ['rid', 'memo', 'at'];
// 周回（★）の直し（11/30 夜。ユーザーの判断）：調整前の古いアプリで★を安く重ねた5人の★を、4つ下げる（★7→★3・★10→★6）。マークは下げた★の分の稼ぎで割る
// アプリには返事の fix で知らせる（アプリが1回だけ★・マーク・雇った夜渡りを直し、そのあとは fixed で知らせてくる）。直す前の行は、表に出すときに割り引いて見せる
const LOOP_FIX_ID = 'f1201', LOOP_FIX = { '88127c504cf8': 3, 'cdf723bd5775': 3, '6df161e536f6': 3, '894854ef02af': 3, 'a283444913b0': 4 };
// 人ごとに直しをやり直すときは、その人だけ印を変える（同じ印のままだと、直し終えた端末は二度と直さない）。11/30 夜：a283 は★6から、さらに★4へ（ユーザーの判断）
const LOOP_FIX_IDS = { 'a283444913b0': 'f1201b' };
const fixId_ = rid => LOOP_FIX_IDS[rid] || LOOP_FIX_ID;
// 表の1行（★を下げる人で、まだ直していない行）を割り引く。v＝B列から（0:rid 1:total 7:loops 12:fix）
function adjRow_(v) {
  const rid = String(v[0]), ft = LOOP_FIX[rid], loops = Number(v[7]) || 0, total = Number(v[1]) || 0;
  if (ft == null || String(v[12] ?? '') === fixId_(rid) || !(loops > ft)) return { rid: rid, total: total, loops: loops };
  return { rid: rid, total: Math.floor(total / (loopGain_(loops) / loopGain_(ft))), loops: ft };
}
const loopGain_ = L => Math.pow(10, Math.min(L, 11)) * Math.pow(8, Math.max(0, L - 11));  // アプリの loopMult と同じ（★1〜11は10倍・★12からは8倍ずつ）
// たどり着いた深度（0〜5）ごとの「これまでのマーク」の上限（10の何乗か）。高難易度の最後の夜の王の体力のおよそ1億倍（遊び続けても届かない大きさ）
// v62：数字が伸びきった人がはじかれたとのおたよりで、どの深度も10万倍ゆるくした
const KOTSUBO_CAP_LOG10 = [25, 29, 33, 38, 44, 51];
const KOTSUBO_FLOOR = 1e9, KOTSUBO_SLACK_LOG10 = 2, KOTSUBO_RATE_LOG10_PER_H = 3;  // この数までは自由。それより上は「前回×100×（1時間ごとに1000倍）」まで
// 不正対策（v64）：初めて載る端末（前回の記録が0のときも）は、まず「1e9×100」まで。多い分は、そのあと①の速さで少しずつ受け付ける
const KOTSUBO_NEW_MAX = KOTSUBO_FLOOR * Math.pow(10, KOTSUBO_SLACK_LOG10);
// シーズン（連打王とマークのランキングの期間）：開催ごとに下の一覧へ1行足す（表もシーズンごとに別になる）。アプリの kotsubo.js の SEASONS と同じにする
// 今のシーズン＝始まりが今より前のうち、いちばん新しいもの。前のシーズンの結果は type 'season_result' で返す
const SEASONS = [
  { id: '2026-11-26', start: '2026-11-26T12:00:00+09:00', end: '2026-11-29T23:59:00+09:00' },
  { id: '2026-11-30', start: '2026-11-30T00:00:00+09:00', end: '2026-12-06T23:59:00+09:00' },
  { id: '2026-12-15', start: '2026-12-14T12:00:00+09:00', end: '2026-12-20T23:59:00+09:00' },  // 12/14 管理人：12/14（月）12:00〜12/20（日）23:59 に。id はそのまま（連打の点の切り替えなどが id で決まっているため）
  { id: '2026-12-23', start: '2026-12-23T00:00:00+09:00', end: '2027-01-03T23:59:00+09:00' },  // 12/21 てち：シーズン4は年末年始の12日間（1週間より長い）
  { id: '2027-01-04', start: '2027-01-04T00:00:00+09:00', end: '2027-01-10T23:59:00+09:00' },  // 12/30 てち：シーズン5は1週間に戻す
].map(x => ({ id: x.id, start: new Date(x.start).getTime(), end: new Date(x.end).getTime() }));
const CUR_SEASON_ = SEASONS.filter(x => x.start <= Date.now()).pop() || SEASONS[0];
// 連打王（期間限定）
const RENDA_ID = CUR_SEASON_.id, RENDA_START = CUR_SEASON_.start, RENDA_END = CUR_SEASON_.end;
const RENDA_SHEET = 'renda_' + RENDA_ID.replace(/-/g, ''), RENDA_COLS = ['clientId', 'rid', 'taps', 'updatedAt', 'flags'];
const RENDA_MAX_PER_SEC = 30, RENDA_SLACK = 300, RENDA_SHOW_MS = 7 * 86400e3;
// 不正対策：初めて載る端末（参加し直した端末も）は、シーズンの始まりからの時間で上限を数える（12/1 ユーザーの判断で、前の「まず10万回まで」はやめた）。
// 前回から10分を超えてあいたときは、超えた分を1秒10回で数える（人が何時間も1秒30回で叩き続けることはないため）
const RENDA_BURST_SEC = 600, RENDA_LONG_PER_SEC = 10;
// マークのランキングも同じ期間で比べる（開催ごとに表が別になる）
const SEASON_ID = RENDA_ID, SEASON_END = RENDA_END, SEASON_SHEET = 'kotsubo_' + SEASON_ID.replace(/-/g, '');
// 壺の主（シーズン2から）：期間ごとの表から「壺の主・マーク王・連打王・周回王」の一覧（全員）を返す。アプリの kotsubo.js と同じ数え方
// 周回王の点（11/30 作り直し）＝夜の王1体10点（1日10体まで。12/28 から★12以上は多め＝下の killPt_）＋ そのシーズンに★を上げた点（★1〜7は1つ50点・★8〜20は20点・★21からは10点）。壺の主＝周回王の点＋連打の点＋マークの桁1つで6点（連打の点はシーズン3から「叩いた回数の平方根×0.7」、シーズン2までは2500回で1点。12/14 ユーザーの判断）
// 周回王の点は、ここで「倒した数（kills）」と「★」から数える（アプリの点は使わない）。倒した数は、シーズンが始まってからの日数×10体まで
// ★（周回）1つごとに稼ぎが10倍になるので、マークの上限（KOTSUBO_CAP_LOG10）も★1つにつき1桁ゆるめる
const LORDS_FROM_ = Date.parse('2026-11-30T00:00:00+09:00'), LORDS_ON = CUR_SEASON_.start >= LORDS_FROM_;
const KILL_PER_DAY = 10, MASTER_TAPS = 2500, MASTER_DIGIT = 6, BOARD_MAX = 2000;
const tapPts_ = (taps, id) => id >= '2026-12-15' ? 0.7 * Math.sqrt(Math.max(0, taps)) : taps / MASTER_TAPS;  // アプリの tapPts と同じ
// ★を上げた点はアプリの loopBonus と同じ。シーズン2は★がこのシーズンから始まったので、シーズンの始まりの★は全員0
const loopBonus_ = L => 50 * Math.min(L, 7) + 20 * Math.max(0, Math.min(L, 20) - 7) + 10 * Math.max(0, L - 20);
const LOOP0_ZERO = SEASON_ID === '2026-11-30';
const killsOf_ = v => String(v[10] ?? '') === '' ? Math.round((Number(v[8]) || 0) / 20) : Number(v[10]) || 0;  // v＝B列から。kills がまだない行（前の数え方の点）は、点から倒した数を見積もる
// 夜の王1体の点（アプリの killPt と同じ）：★11までは10点・★12〜16は12.5点・★17からは14点（12/28 てちの判断。シーズン4の途中から、シーズン4の分をさかのぼって）。シーズン3までは全員10点
const KILL_UP_FROM_ = '2026-12-23', killPt_ = (L, id) => id < KILL_UP_FROM_ || L < 12 ? 10 : L < 17 ? 12.5 : 14;
// 倒した夜の王の点：アプリの kp を、「全部シーズンの始まりの★で倒した」〜「全部今の★で倒した」の間に収めて使う。kp がない（前のアプリ）ときは、始まりの★で数える
const killPts_ = (kills, loops, loop0, days, id, kp) => {
  const n = Math.min(Math.max(0, kills), days * KILL_PER_DAY), lo = n * killPt_(Math.min(Math.max(0, loop0), loops), id), hi = n * killPt_(loops, id), x = Number(kp);
  return String(kp ?? '') !== '' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo; };
const loopPts_ = (kills, loops, loop0, days, id, kp) => killPts_(kills, loops, loop0, days, id, kp) + loopBonus_(loops) - loopBonus_(Math.min(Math.max(0, loop0), loops));
// 日本の日付で数える（アプリの「1日10体」と同じ。シーズン3は 12:00 始まりなので、24時間ごとだと 0:00〜12:00 に上限が1日分少なくなるため）
const jstDay_ = t => Math.floor((t + 9 * 3600e3) / 864e5);
// 上限はシーズンの日数（日本の日付で数える。シーズン4は12日間。前は7日で止めていた）
const seasonLen_ = ss => jstDay_(ss.end) - jstDay_(ss.start) + 1;
const seasonDays_ = () => Math.min(seasonLen_(CUR_SEASON_), Math.max(1, jstDay_(Date.now()) - jstDay_(CUR_SEASON_.start) + 1));
const digits_ = n => n >= 1 ? Math.floor(Math.log10(n)) + 1 : 0;
const KOTSUBO_TOP = 10;  // 上位10人だけ返す。参加している人数は返さない（分母は見せない）
const ridOf_ = clientId => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'kotsubo:' + clientId).slice(0, 6).map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
const kbanned_ = () => { const sh = sheet_('kotsubo_bans', KBAN_COLS); const n = sh.getLastRow() - 1; const set = {}; (n > 0 ? sh.getRange(2, 1, n, 1).getDisplayValues() : []).forEach(v => { if (v[0]) set[String(v[0]).trim()] = 1; }); return set; };
// みんなのビルドのリアクションの種類。前の「いいね」は like として数える
// 12/24：アプリで選べるのは like・lol・tips（ふむふむ。前の「参考」）の3つに。strong・wow は、前のアプリから届くので受け取りは続けて、数えるときに like に入れる（REACT_AS）
const REACTIONS = ['like', 'lol', 'strong', 'tips', 'wow'], REACT_AS = { strong: 'like', wow: 'like' };
// 定型文コメント（comments：1人が1つのビルドに1つ。送り直すと置き換え）。文の型と言葉はアプリ側の src/data/comments.js の「何番目か」だけを受け取る
// （自由な文章は受け付けない）。番号の上限は余裕をもたせてあるので、アプリ側で言葉を足しても、ここは直さなくてよい
// c・t2・w2 は2つ目の文（c＝つなぐ言葉の番号。-1 なら1文だけ）
const COMMENT_COLS = ['key', 'presetId', 't', 'w', 'at', 'c', 't2', 'w2'];
const MAX_COMMENT_C = 50;
const MAX_COMMENT_T = 100, MAX_COMMENT_W = 1000, MAX_COMMENTS_PER_DAY = 20;

// 不適切な言葉（アプリ側の src/data/ngwords.js と同じ考え方。ここでも念のため確かめる）
const NG_ANY = ['しね', 'ころす', 'ころせ', 'ぶっころ', 'きえろ', 'きちがい', 'がいじ', 'ちんこ', 'ちんぽ', 'まんこ', 'うんこ', 'せっくす', 'れいぷ', 'くそ',
  '死ね', '氏ね', '殺す', '殺せ', '殺害', '池沼', '基地外', '糞', 'fuck', 'shit', 'bitch', 'nigger', 'nigga', 'sex'];
const NG_KATA = ['カス', 'クズ', 'ゴミ', 'ブス', 'デブ', 'ハゲ', 'ガイジ'];
const NG_ALLOW = ['カス当たり', 'カスあたり', 'かすあたり'];
function ngHit_(text) {
  let t = String(text || '').normalize('NFKC').toLowerCase();
  NG_ALLOW.forEach(w => { t = t.split(w.toLowerCase()).join(''); });
  t = t.replace(/[^\p{L}]/gu, '');  // 文字以外（記号・伏せ字の○×＊・数字・空白）を取り除く
  const hira = t.replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  return NG_ANY.some(w => hira.includes(w)) || NG_KATA.some(w => t.includes(w.toLowerCase()));
}
const BACKUP_COLS = ['id', 'updatedAt', 'size', 'data（暗号化・長いときは右の列へ続く）'];
// スマホとPCの共有（1/1 おたより3回）：1つの共有コードにつき1行。rev＝書き換えるたびに変わる数。
// 書き換えるときは「読んだときの rev」を付けてもらい、そのあいだに別の端末が書いていたら断る（アプリが読み直して、混ぜてから送り直す）。だから、あとから送ったほうが前の分を消してしまうことがない
const SHARE_COLS = ['id', 'updatedAt', 'size', 'rev', 'data（暗号化・長いときは右の列へ続く）'];
// みんなの問題（クイズ。12/16）：だれでも4択の問題を送れる。管理人が ok にしたものだけ一覧に出す。作った人の名前は持たない
// quizzes：id・届いた時刻・端末・問題文・正解・まちがい1〜3・解説・状態（空＝まだ見ていない／ok＝公開／ng＝出さない）・状態を変えた時刻・アプリの版
const QUIZ_COLS = ['id', 'receivedAt', 'clientId', 'q', 'ok', 'ng1', 'ng2', 'ng3', 'note', 'status', 'judgedAt', 'appVersion'];
const QREPORT_COLS = ['key', 'id', 'reason', 'at'];  // 「この問題おかしい」（1人が1問に1回）
const QUIZ_MAX_Q = 80, QUIZ_MAX_C = 30, QUIZ_MAX_NOTE = 100, QUIZ_PER_DAY = 10;  // 1日10問まで（12/16 てち）
// 初回正答率（12/23 おたより「自分で作った問題の初回正答率が見たい」）。quiz_answers：1台＝1行。answers＝「問題の番号:正解1／不正解0」を空白でつないだもの（同じ問題は最初の1回だけ）
const QANS_COLS = ['clientId', 'answers', 'updatedAt'];
const QANS_PER_POST = 50, QANS_MAX_LEN = 45000;  // 1つのセルは5万字まで（1問11字なので約4,000問）
const quizAns_ = () => { const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('quiz_answers'), n = sh ? sh.getLastRow() - 1 : 0; return n > 0 ? sh.getRange(2, 1, n, 2).getDisplayValues() : []; };
// 自分の問題：公開中のものだけ、新しい順に、初めて答えた人の数（n）と正解した人の数（r）。作った本人の答えは数えない。数えた結果は2分置いておく
// ids＝同じ人の、ほかの端末の番号（引き継ぐ前の端末・つないだ端末。1/1 おたより「ブラウザを変えると、自分の問題が見られない」）
const ids8_ = (clientId, v) => { const m = {}; m[clientId] = 1; (Array.isArray(v) ? v : []).slice(0, 8).forEach(x => { const t = str_(x, 40); if (t) m[t] = 1; }); return m; };
function quizMine_(clientId, ids) {
  const me = ids8_(clientId, ids), all = quizText_().filter(v => String(v[9]) === 'ok'), mine = all.filter(v => me[String(v[2])] === 1);
  if (!mine.length) return { ok: true, list: [] };
  const cache = CacheService.getScriptCache(); let cnt = null;
  try { const c = cache.get('quizans'); if (c) cnt = JSON.parse(c); } catch (e) { cnt = null; }
  if (!cnt) {
    cnt = {}; const by = {}; all.forEach(v => { by[String(v[0])] = String(v[2]); });
    quizAns_().forEach(row => String(row[1]).split(' ').forEach(t => { const i = t.lastIndexOf(':'), id = t.slice(0, i); if (i < 1 || !(id in by) || by[id] === String(row[0])) return; const x = cnt[id] || (cnt[id] = [0, 0]); x[0]++; if (t.slice(i + 1) === '1') x[1]++; }));
    try { cache.put('quizans', JSON.stringify(cnt), 120); } catch (e) { /* 置けなくても返す */ }
  }
  return { ok: true, list: mine.map(v => { const x = cnt[String(v[0])] || [0, 0]; return { id: String(v[0]), q: String(v[3]), n: x[0], r: x[1] }; }).reverse() };
}
const quizRows_ = () => { const sh = sheet_('quizzes', QUIZ_COLS), n = sh.getLastRow() - 1; return n > 0 ? sh.getRange(2, 1, n, QUIZ_COLS.length).getValues() : []; };
// 問題の文字は「見えているとおり」に読む（「15.36%」が 0.1536 のような数字に変わって届いていた。12/17）。書くときも先頭に ' を付けて、ただの文字として入れる
const quizText_ = () => { const sh = sheet_('quizzes', QUIZ_COLS), n = sh.getLastRow() - 1; return n > 0 ? sh.getRange(2, 1, n, QUIZ_COLS.length).getDisplayValues() : []; };
const qtxt_ = v => (typeof v === 'string' && v ? "'" + v : v);
// 公開中の問題（5分ごとに作り直す。ok にしたときは作り置きを消す）
function quizzes_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('quizzes');
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  const list = quizText_().filter(v => String(v[9]) === 'ok').map(v => ({ id: String(v[0]), q: String(v[3]), ok: String(v[4]), ng: [String(v[5]), String(v[6]), String(v[7])], note: String(v[8] || '') }));
  const text = JSON.stringify({ ok: true, list: list });
  try { cache.put('quizzes', text, 300); } catch (err) { /* 大きすぎるときは作り置きしない */ }
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}
// 管理人が見る（合言葉は INBOX_KEY）：まだ見ていない問題と、「おかしい」が届いた問題
function quizReview_(prm) {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key || String(prm.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
  const t = v => (v instanceof Date ? v.getTime() : Date.parse(v) || 0), rows = quizRows_(), byId = {};
  rows.forEach(v => { byId[String(v[0])] = v; });
  const tx = {}; quizText_().forEach(v => { tx[String(v[0])] = v; });  // 文字は見えているとおりに
  const one = v => { const d = tx[String(v[0])] || v; return { id: String(v[0]), at: new Date(t(v[1])).toISOString(), q: String(d[3]), ok: String(d[4]), ng: [String(d[5]), String(d[6]), String(d[7])], note: String(d[8] || ''), status: String(v[9] || '') }; };
  const rs = sheet_('quiz_reports', QREPORT_COLS), rn = rs.getLastRow() - 1, cnt = {};
  (rn > 0 ? rs.getRange(2, 1, rn, QREPORT_COLS.length).getValues() : []).forEach(v => { const id = String(v[1]); cnt[id] = (cnt[id] || 0) + 1; });
  return json_({ ok: true, pending: rows.filter(v => !String(v[9])).map(one), reported: Object.keys(cnt).filter(id => byId[id] && String(byId[id][9]) === 'ok').map(id => Object.assign(one(byId[id]), { reports: cnt[id] })) });
}
// クイズの 50問・100問チャレンジのランキング（12/17 てち）。名前は持たない（端末IDだけ）。順位＝正解数が多い順、同じなら速い順
// quiz_scores：key（端末ID|問題数|期間）・端末ID・問題数・期間（週＝月曜の日付／all＝全期間）・正解数・かかった時間（ミリ秒）・その記録の時刻・最後に送った時刻
// 一覧は送ってきた端末への返事にだけ付ける（壺渡りと同じ）。人数（分母）は返さない
const QSCORE_COLS = ['key', 'clientId', 'mode', 'period', 'right', 'ms', 'at', 'lastAt'];
const QSCORE_MODES = [50, 100], QSCORE_MIN_MS_PER_Q = 1000, QSCORE_MAX_MS = 4 * 3600e3, QSCORE_TOP = 10;
// 週の始まり（日本の月曜0:00）の日付 yyyy-mm-dd
const qWeek_ = t => { const d = jstDay_(t), mon = d - ((d + 3) % 7); return new Date(mon * 864e5).toISOString().slice(0, 10); };
const qBetter_ = (a, b) => a.right !== b.right ? a.right > b.right : a.ms < b.ms;  // a のほうが良いか
// 12/18 てち「ランキングを速く」：表を読むのは1回だけにし（前は今週・全期間で2回）、並べた結果を30秒だけキャッシュに置く。
// 記録が届いたとき（quiz_score）は読み直してキャッシュも新しくする。ほかの人の記録は最大30秒おくれて出る
// 期間の欄：「2026-12-14」はシートが日付に変えてしまう（12/18 今週のランキングが空になっていた）。日付でも文字に戻して比べる。書くときは文字のまま入れる（先頭に '）
const QRANK_CACHE_SEC = 30;
function qLists_(mode) {
  const sh = sheet_('quiz_scores', QSCORE_COLS), n = sh.getLastRow() - 1, wk = qWeek_(Date.now());
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const per = v => v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v);
  const vals = (n > 0 ? sh.getRange(2, 1, n, QSCORE_COLS.length).getValues() : []).filter(v => Number(v[2]) === mode);
  const pick = period => vals.filter(v => per(v[3]) === period).map(v => [String(v[1]), Number(v[4]) || 0, Number(v[5]) || 0]).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
  return { wk: wk, week: pick(wk), all: pick('all') };
}
function qBoardFrom_(list, clientId) {
  const meAt = list.findIndex(x => x[0] === clientId);
  return { top: list.slice(0, QSCORE_TOP).map(x => ({ right: x[1], ms: x[2], me: x[0] === clientId })), me: meAt >= 0 ? { rank: meAt + 1, right: list[meAt][1], ms: list[meAt][2] } : null };
}
// 称号ごとの割合（12/18 てち「分布も見える化」）。100問だけ。人数（分母）は返さず、%だけ。並びと境目はアプリの TITLES と同じ
const QTITLE_TH = [1, 0.95, 0.9, 0.8, 0.7, 0.5, 0.3, 0.1, 0];  // 12/18 ゆるめた（賢者95・古の夜渡り90〔新設〕・歴戦80・熟練70）
const qDist_ = (list, mode) => { if (mode !== 100 || !list.length) return null; const c = QTITLE_TH.map(() => 0);
  list.forEach(x => { c[Math.max(0, QTITLE_TH.findIndex(t => x[1] / mode >= t))]++; }); return c.map(n => Math.round(n / list.length * 1000) / 10); };  // 小数1けたの%（いても0%と出ないように）
function qBoards_(mode, clientId, fresh) {
  const cache = CacheService.getScriptCache(), key = 'qrank:' + mode;
  let L = null;
  if (!fresh) { try { const c = cache.get(key); if (c) L = JSON.parse(c); } catch (e) { L = null; } }
  if (!L || L.wk !== qWeek_(Date.now())) {
    L = qLists_(mode);
    try { const t = JSON.stringify(L); if (t.length < 95000) cache.put(key, t, QRANK_CACHE_SEC); } catch (e) { /* 置けなくても返す */ }
  }
  return { ok: true, mode: mode, week: L.wk, boards: { week: qBoardFrom_(L.week, clientId), all: qBoardFrom_(L.all, clientId) }, dist: { week: qDist_(L.week, mode), all: qDist_(L.all, mode) } };
}
const BACKUP_CHUNK = 45000;          // 1つのセルに入れる文字数（セルの上限は5万字）
const BACKUP_MAX = 3000000;          // 1人分の上限（文字数）

// 自動バックアップの行を探す（1列目＝引き継ぎコードから作った番号）
function backupRow_(sh, id) {
  const hit = sh.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

// 長い文字を、head（番号・時刻など）の右へ分けて1行に書く。row＝0 なら新しい行。すべて「文字」として入れる（= や + で始まっても計算式にしない）
function putLong_(sh, row, head, data) {
  const chunks = data.match(new RegExp('[\\s\\S]{1,' + BACKUP_CHUNK + '}', 'g')), width = head.length + chunks.length;
  if (!row) row = sh.getLastRow() + 1;
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
  sh.getRange(row, 1, 1, Math.max(sh.getLastColumn(), width)).clearContent();
  sh.getRange(row, 1, 1, width).setNumberFormat('@').setValues([head.concat(chunks)]);
}

function sheet_(name, cols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(cols); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < cols.length) sh.getRange(1, 1, 1, cols.length).setValues([cols]);  // 列が増えたときは見出しを足す
  return sh;
}
const str_ = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
// 分析用の項目の確かめ方（12/16）：id＝英数字と _ : - だけ／ids＝それをカンマでつないだもの／name＝不適切な言葉のない短い文字（夜ボス名・型など）／relics＝アプリが作った JSON だけ
const id_ = v => (typeof v === 'string' && /^[A-Za-z0-9_:+\-]{1,40}$/.test(v) ? v : '');
const ids_ = (v, n) => (typeof v === 'string' && v.length <= n && /^[A-Za-z0-9_,]*$/.test(v) ? v : '');
const name_ = (v, n) => { const t = str_(v, n || 60); return ngHit_(t) ? '' : t; };
const relics_ = v => { if (typeof v !== 'string' || !v || v.length > 1500) return ''; try { const o = JSON.parse(v); return o && Array.isArray(o.n) && Array.isArray(o.d) ? v : ''; } catch (err) { return ''; } };
const int_ = (v, max) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : '');  // 0〜max の整数だけ。入れていない・おかしい値は空
// 届いた文字を「ただの文字」としてシートに入れる（= + - @ で始まる文字は計算式として扱われるので、先頭に ' を付ける。読み出すときは ' は付かない）
const cell_ = v => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v);
const cells_ = row => row.map(cell_);
const json_ = obj => ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);

// アプリから送られてくる（本文は JSON の文字列）
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  const clientId = str_(body.clientId, 40);
  if (!clientId) return json_({ ok: false, error: 'no client' });
  // 知識王のランキングを見るだけ（quiz_rank）は、表を書き換えないので順番待ち（ロック）をしない（12/18：人が多いと、記録やサイトビューの送信の後ろで最大20秒待たされ、ランキングが出なかった）
  if (body.type === 'quiz_rank') {
    const mode = Number(body.mode);
    if (QSCORE_MODES.indexOf(mode) < 0) return json_({ ok: false, error: 'bad mode' });
    return json_(qBoards_(mode, clientId, false));
  }
  if (body.type === 'quiz_mine') return json_(quizMine_(clientId, body.ids));  // 自分の問題の正答率。見るだけなので、これも順番待ちをしない（12/23）
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const now = new Date();
    if (body.type === 'runs' && Array.isArray(body.runs)) {
      const rows = body.runs.slice(0, MAX_RUNS_PER_POST).map(r => [now, clientId, str_(r.id, 40), str_(r.date, 10), str_(r.lordId, 20), !!r.everdark,
        str_(r.mode, 10), Number(r.depth) || '', str_(r.party, 10), str_(r.charId, 20), r.result === 'win' ? 'win' : 'loss', str_(r.lossAt, 10), !!r.deleted, Number(r.updatedAt) || 0, str_(r.style, 20), str_(r.weaponType, 20), ngHit_(str_(r.lossBy, 40)) ? '' : str_(r.lossBy, 40),
        ['random', 'fixed', 'mixed', 'pass'].includes(r.match) ? r.match : '', str_(r.mates, 120).split(',').filter(x => /^[a-z]{3,12}$/.test(x)).slice(0, 2).join(','), ngHit_(str_(r.lossBy1, 40)) ? '' : str_(r.lossBy1, 40),
        int_(r.deaths, 20), int_(r.kills, 9999), int_(r.flasks, 99), int_(r.runes, 99999999),
        ids_(r.flags, 60), id_(r.shift), id_(r.event), name_(r.boss1), name_(r.boss2), int_(r.level, 15), name_(r.mateStyles, 200), name_(r.spec, 200), name_(r.weaponTypes, 200), name_(r.targets, 200),
        name_(r.vessel, 40), relics_(r.relics), int_(r.hour, 23), id_(r.appVer)]).map(cells_);  // ダウン数・倒した数・聖杯瓶・ルーン、分析用の項目（12/16。集めるだけ。まだ統計には使わない）  // ダウン数・倒した数・聖杯瓶・ルーン（12/16。集めるだけ。まだ統計には使わない）
      if (rows.length) { const sh = sheet_('runs', RUN_COLS); sh.getRange(sh.getLastRow() + 1, 1, rows.length, RUN_COLS.length).setValues(rows); }
      CacheService.getScriptCache().remove('stats');
      return json_({ ok: true, received: rows.length });
    }
    if (body.type === 'backup_put' || body.type === 'backup_get') {
      const id = str_(body.id, 64);
      if (!/^[0-9a-f]{64}$/.test(id)) return json_({ ok: false, error: 'bad id' });
      const sh = sheet_('backups', BACKUP_COLS);
      let row = backupRow_(sh, id);
      if (body.type === 'backup_get') {
        if (!row) return json_({ ok: true, found: false });
        const vals = sh.getRange(row, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
        return json_({ ok: true, found: true, updatedAt: vals[1], data: vals.slice(3).join('') });
      }
      const data = typeof body.data === 'string' ? body.data : '';
      if (!data || data.length > BACKUP_MAX) return json_({ ok: false, error: 'bad size' });
      putLong_(sh, row, [id, now.toISOString(), String(data.length)], data);
      return json_({ ok: true });
    }
    // スマホとPCの共有（1/1）。share_get：rev が今と同じなら中身は返さない（same）。share_put：rev が今とちがえば書かない（conflict）。rev は、数が変わったかだけを見る
    if (body.type === 'share_get' || body.type === 'share_put' || body.type === 'share_del') {
      const id = str_(body.id, 64);
      if (!/^[0-9a-f]{64}$/.test(id)) return json_({ ok: false, error: 'bad id' });
      const sh = sheet_('shares', SHARE_COLS), row = backupRow_(sh, id), rev = row ? Number(sh.getRange(row, 4).getDisplayValue()) || 0 : 0, had = Number(body.rev) || 0;
      if (body.type === 'share_get') {
        if (!row) return json_({ ok: true, found: false, rev: 0 });
        if (had === rev) return json_({ ok: true, found: true, rev: rev, same: true });
        const vals = sh.getRange(row, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
        return json_({ ok: true, found: true, rev: rev, updatedAt: vals[1], data: vals.slice(4).join('') });
      }
      if (body.type === 'share_del') { if (row && had === rev) sh.deleteRow(row); return json_({ ok: true }); }  // 最後の1台がやめたとき
      const data = typeof body.data === 'string' ? body.data : '';
      if (!data || data.length > BACKUP_MAX) return json_({ ok: false, error: 'bad size' });
      if (had !== rev) return json_({ ok: false, conflict: true, rev: rev });
      const next = Math.max(rev + 1, now.getTime());  // 時刻を使う（行がなくなって作り直しても、前と同じ数にならないように）
      putLong_(sh, row, [id, now.toISOString(), String(data.length), String(next)], data);
      return json_({ ok: true, rev: next });
    }
    // 管理人の操作：合言葉（ADMIN_KEY）が合うときだけ。op＝check（合言葉の確認）／neta（value：yes・no・空で指定を外す）／ban（非公開）／del（削除）
    if (body.type === 'admin') {
      const ak = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
      if (!ak || String(body.key || '') !== ak) return json_({ ok: false, error: 'forbidden' });
      if (body.op === 'check') return json_({ ok: true });
      const id = str_(body.id, 60);
      if (!id) return json_({ ok: false, error: 'no id' });
      const findRow = (sh, col) => sh.getRange(col + ':' + col).createTextFinder(id).matchEntireCell(true).findNext();
      if (body.op === 'neta') {
        const sh = sheet_('build_admin', ADMIN_COLS), hit = findRow(sh, 'A'), v = body.value === 'yes' || body.value === 'no' ? body.value : '';
        if (!v) { if (hit) sh.deleteRow(hit.getRow()); }
        else { const row = [id, v, now.toISOString()]; sh.getRange(hit ? hit.getRow() : sh.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([row]); }
      } else if (body.op === 'ban') {
        const sh = sheet_('build_bans', BAN_COLS); if (!findRow(sh, 'A')) sh.appendRow([id, 'アプリの管理人モードから', now.toISOString()]);
      } else if (body.op === 'del') {
        const sh = sheet_('builds', BUILD_COLS); let hit; while ((hit = findRow(sh, 'B'))) sh.deleteRow(hit.getRow());
      } else if (body.op === 'rank_del' || body.op === 'rank_ban') {
        // 壺渡りのランキング：id は rid。消す（rank_ban は、その端末をもう載せない）
        const sh = sheet_(KSHEET, KOTSUBO_COLS); let hit; while ((hit = findRow(sh, 'B'))) sh.deleteRow(hit.getRow());
        const ss2 = sheet_(SEASON_SHEET, KOTSUBO_COLS); while ((hit = findRow(ss2, 'B'))) ss2.deleteRow(hit.getRow());
        CacheService.getScriptCache().remove('kotsubo_rank_' + SEASON_ID);
        const rs = sheet_(RENDA_SHEET, RENDA_COLS); while ((hit = findRow(rs, 'B'))) rs.deleteRow(hit.getRow());
        CacheService.getScriptCache().remove('renda_rank_' + RENDA_ID);
        if (body.op === 'rank_ban') { const bs = sheet_('kotsubo_bans', KBAN_COLS); if (!findRow(bs, 'A')) bs.appendRow([id, 'アプリの管理人モードから', now.toISOString()]); }
        CacheService.getScriptCache().removeAll(['kotsubo_rank2', 'boards_' + SEASON_ID]);
        return json_({ ok: true });
      } else return json_({ ok: false, error: 'bad op' });
      CacheService.getScriptCache().removeAll(['builds', 'builds2']);
      return json_({ ok: true });
    }
    // 壺渡りのランキング：これまでのマーク（total）と、たどり着いた深度（maxDepth）を受け取る。返すのは順位と人数と自分の rid
    // 前の版のアプリ（これまでのマーク全部を送ってくる）は受け付けない
    // 画面ごとの開かれた回数（管理人が見るだけ）：日付ごとに1行、画面の名前と回数だけを足していく。端末の番号は残さない
    if (body.type === 'views') return views_(body);
    if (body.type === 'kotsubo' || body.type === 'kotsubo_leave') return json_({ ok: false, error: 'old' });
    // 終わったシーズンの結果（マークと連打王の上位10人と、自分の順位）。今のシーズンや、まだ終わっていないシーズンは返さない
    if (body.type === 'season_result') {
      const ss = SEASONS.find(x => x.id === String(body.season || ''));
      if (!ss || Date.now() < ss.end) return json_({ ok: false, error: 'not over' });
      const bans = kbanned_(), rid = ridOf_(clientId), tag = ss.id.replace(/-/g, '');
      const rankIn = (name, cols, col) => { const sh = sheet_(name, cols); if (sh.getLastRow() < 2) return 0;
        const all = sh.getRange(2, 2, sh.getLastRow() - 1, 2).getValues().filter(v => v[0] && !bans[v[0]] && Number(v[1]) > 0), me = all.find(v => String(v[0]) === rid);
        return me ? all.filter(v => Number(v[1]) > Number(me[1])).length + 1 : 0; };
      return json_({ ok: true, season: ss.id, rid: rid,
        mark: { top: kotsuboTop_('kotsubo_' + tag, 'kotsubo_rank_' + ss.id), rank: rankIn('kotsubo_' + tag, KOTSUBO_COLS) },
        renda: { top: rendaTop_(bans, ss.id), rank: rankIn('renda_' + tag, RENDA_COLS) },
        boards: ss.start >= LORDS_FROM_ ? boards_(ss.id, bans, ss) : undefined });  // シーズン2から：壺の主・マーク王・連打王・周回王の一覧（12/12。アプリはシーズン中と同じ形で出し、壺の主の1位に王冠を付ける）
    }
    if (body.type === 'kotsubo2' || body.type === 'kotsubo2_leave') {
      const season = body.season === SEASON_ID, sheetName = season ? SEASON_SHEET : KSHEET;
      const sh = sheet_(sheetName, KOTSUBO_COLS), rid = ridOf_(clientId);
      const hit = sh.getRange('A:A').createTextFinder(clientId).matchEntireCell(true).findNext();
      if (body.type === 'kotsubo2_leave') {
        [KSHEET, SEASON_SHEET].forEach(n => { const s2 = sheet_(n, KOTSUBO_COLS), h2 = s2.getRange('A:A').createTextFinder(clientId).matchEntireCell(true).findNext(); if (h2) s2.deleteRow(h2.getRow()); });
        // 壺渡りを最初からにしたとき（keepRenda）は、連打王の行は残す（叩いた回数はゲームの進み具合と関係ないため）。「ランキングから抜ける」ときは、rid の欄だけ空にして一覧から外す
        // （12/4 ユーザーが決めた：前は行ごと消していたので、参加し直すと「期間の始まりから今まで」の分をまとめて認めてしまっていた。回数と時刻を残し、前に送ったときからの分だけ認める）
        if (!body.keepRenda) { const rs = sheet_(RENDA_SHEET, RENDA_COLS), rh = rs.getRange('A:A').createTextFinder(clientId).matchEntireCell(true).findNext(); if (rh) rs.getRange(rh.getRow(), 2).setValue(''); }
        CacheService.getScriptCache().removeAll(['kotsubo_rank2', 'kotsubo_rank_' + SEASON_ID, 'renda_rank_' + RENDA_ID, 'boards_' + SEASON_ID]); return json_({ ok: true });
      }
      if (kbanned_()[rid]) { if (hit) sh.deleteRow(hit.getRow()); return json_({ ok: false, error: 'banned' }); }
      let total = Math.floor(Number(body.total)); const maxDepth = Math.floor(Number(body.maxDepth)), depth = Math.min(5, Math.max(0, Math.floor(Number(body.depth)) || 0));
      let loops = maxDepth >= 5 ? Math.min(99, Math.max(0, Math.floor(Number(body.loops)) || 0)) : 0;
      const fixTo0 = LOOP_FIX[rid], fixDone = fixTo0 != null && body.fixed === fixId_(rid);
      // アプリで直し終えた端末（fixed が届く）は、そのあと稼いだ分をふつうに数える（上限を付けたままだと、9割で止まって進まなくなるため）
      const fixTo = fixDone ? undefined : fixTo0, oldApp = fixTo != null && loops > fixTo;  // 直す人で、まだ直していないアプリから送ってきたとき（直したあとに★を上げた分は割り引かない）
      if (oldApp) { total = Math.floor(total / (loopGain_(loops) / loopGain_(fixTo))); loops = fixTo; }
      if (!isFinite(total) || total < 0 || !(maxDepth >= 0 && maxDepth <= 5)) return json_({ ok: false, error: 'bad data' });
      const prev = hit ? sh.getRange(hit.getRow(), 1, 1, KOTSUBO_COLS.length).getValues()[0] : null;
      const prevTotal = prev ? Number(prev[2]) || 0 : 0, prevAt = prev ? Date.parse(prev[4]) || now.getTime() : now.getTime();
      const hours = Math.max(0, (now.getTime() - prevAt) / 3600e3);
      const lg = x => Math.log10(Math.max(1, x));
      // ① 急に増えすぎていないか（前回の記録があるときだけ）② 深度にくらべて大きすぎないか
      // 前回の記録が0（はじかれた行だけある）ときは、①では比べない
      // シーズンの表は、シーズンの始まりに全員が新しい行になる。前のシーズンの表か、ふだんの表（kotsubo2）にマークの記録がある端末は「初めて」ではない
      // （v65 の不具合：これがなく、シーズン2の始まりに全員が「初めての端末の上限」1e11 で止まった。その行は前回の記録がないものとして数え直す）
      const knownDevice = season && [KSHEET, ...SEASONS.filter(x => x.id < SEASON_ID).map(x => 'kotsubo_' + x.id.replace(/-/g, ''))].some(n => {
        const s2 = sheet_(n, KOTSUBO_COLS), h2 = s2.getRange('A:A').createTextFinder(clientId).matchEntireCell(true).findNext();
        return !!h2 && Number(s2.getRange(h2.getRow(), 3).getValue()) > 0; });
      const stuck = knownDevice && prevTotal === KOTSUBO_NEW_MAX;
      const tooFast = !stuck && prev && prevTotal > 0 && total > Math.max(prevTotal, KOTSUBO_FLOOR) && lg(total) > lg(Math.max(prevTotal, KOTSUBO_FLOOR)) + KOTSUBO_SLACK_LOG10 + KOTSUBO_RATE_LOG10_PER_H * hours;
      const tooBig = lg(total) > KOTSUBO_CAP_LOG10[maxDepth] + (LORDS_ON ? loops : 0);  // ★1つで稼ぎが10倍になるぶん、上限も1桁ゆるめる
      let accepted = true;
      const frozen = season && now.getTime() >= SEASON_END;  // 期間が終わったら、数字はそのまま（順位と一覧だけ返す）
      if (frozen) { /* 書き込まない */ }
      else if (tooFast || tooBig) {
        accepted = false;
        if (hit) sh.getRange(hit.getRow(), 7).setValue((Number(prev[6]) || 0) + 1);
        else sh.getRange(sh.getLastRow() + 1, 1, 1, KOTSUBO_COLS.length).setNumberFormat('@').setValues([[clientId, rid, '0', String(maxDepth), now.toISOString(), now.toISOString(), '1', String(depth), String(loops), '0', '']]);
      } else {
        if (!knownDevice && !(prev && prevTotal > 0) && total > KOTSUBO_NEW_MAX) total = KOTSUBO_NEW_MAX;  // 初めて載る端末は、まず上限まで（前に記録がある端末は除く）
        const row = [clientId, rid, String(total), String(maxDepth), now.toISOString(), prev ? String(prev[5]) : now.toISOString(), prev ? String(prev[6] || 0) : '0', String(depth), String(loops), prev ? String(prev[9] || 0) : '0', prev ? String(prev[10] || '') : ''];
        sh.getRange(hit ? hit.getRow() : sh.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
      }
      // 周回王の点と🔰（期間ごとの表・シーズン2から）：マークを受け付けたかどうかとは別に入れる
      if (season && LORDS_ON && !frozen) {
        const h3 = sh.getRange('A:A').createTextFinder(clientId).matchEntireCell(true).findNext();
        if (h3) {
          const days = seasonDays_(), capK = days * KILL_PER_DAY;
          // 倒した数：新しいアプリは kills を送ってくる。前のアプリは点だけなので、点から見積もる
          const wantK = body.kills != null ? Math.max(0, Math.floor(Number(body.kills)) || 0) : Math.round(Math.max(0, Number(body.pts) || 0) / 20);
          const loop0 = prev && String(prev[12] ?? '') !== '' ? Number(prev[12]) || 0 : LOOP0_ZERO ? 0 : loops;
          const kills = Math.min(wantK, capK), kp = body.kp != null && isFinite(Number(body.kp)) ? String(Math.max(0, Number(body.kp))) : '', pts = loopPts_(kills, loops, loop0, days, SEASON_ID, kp);
          if (body.kills != null && wantK > capK) sh.getRange(h3.getRow(), 7).setValue((Number(sh.getRange(h3.getRow(), 7).getValue()) || 0) + 1);
          const fixMark = fixDone ? fixId_(rid) : prev ? String(prev[13] || '') : '';
          sh.getRange(h3.getRow(), 10, 1, 6).setNumberFormat('@').setValues([[String(pts), body.nb === true ? '1' : '', String(kills), String(Math.min(loop0, loops)), fixMark, kp]]);
        }
        CacheService.getScriptCache().remove('boards_' + SEASON_ID);
      }
      // 自分の順位（受け付けなかったときは、前の記録で数える）。人数は返さない
      const mine = accepted && !frozen ? total : prevTotal, bans = kbanned_();
      const all = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 13).getValues().filter(v => v[0] && !bans[v[0]] && String(v[0]) !== rid).map(adjRow_).filter(x => x.total > 0) : [];
      const rank = mine > 0 ? all.filter(x => x.total > mine).length + 1 : 0;
      // 上位の一覧は、ここ（参加して数字を送ってきた端末への返事）でだけ返す。参加していない人は見られない
      // 連打王：期間の始まりから、終わって1週間までは、叩いた回数も受け取って順位と上位を返す
      const renda = body.rendaId === RENDA_ID && now.getTime() >= RENDA_START && now.getTime() < RENDA_END + RENDA_SHOW_MS ? renda_(clientId, rid, body.renda, now, bans) : undefined;
      const boards = season && LORDS_ON ? boards_(SEASON_ID, bans) : undefined;  // 壺の主の一覧（期間ごとの表で参加している人だけ）
      return json_({ ok: true, accepted: accepted, why: accepted ? undefined : tooBig ? 'big' : 'fast', rank: rank, rid: rid, fix: fixTo0 != null ? { id: fixId_(rid), loops: fixTo0 } : undefined, top: kotsuboTop_(sheetName, season ? 'kotsubo_rank_' + SEASON_ID : 'kotsubo_rank2'), renda: renda, boards: boards });
    }
    if (body.type === 'build_put' || body.type === 'build_del') {
      const presetId = str_(body.id, 60);
      if (!presetId) return json_({ ok: false, error: 'no id' });
      const key = clientId + '/' + presetId;
      const sh = sheet_('builds', BUILD_COLS);
      const hit = sh.getRange('A:A').createTextFinder(key).matchEntireCell(true).findNext();
      if (body.type === 'build_del') { if (hit) sh.deleteRow(hit.getRow()); CacheService.getScriptCache().removeAll(['builds', 'builds2']); return json_({ ok: true }); }
      if (banned_()[presetId]) { if (hit) sh.deleteRow(hit.getRow()); CacheService.getScriptCache().removeAll(['builds', 'builds2']); return json_({ ok: false, error: 'banned' }); }
      const data = typeof body.data === 'string' ? body.data.slice(0, 30000) : '';
      let parsed; try { parsed = JSON.parse(data); } catch (err) { return json_({ ok: false, error: 'bad data' }); }
      const name = str_(body.name, 60);
      if (ngHit_(name) || ngHit_(parsed.name) || ngHit_(parsed.weaponName) || ngHit_(parsed.pubNote)) return json_({ ok: false, error: 'ng' });
      const row = [key, presetId, now.toISOString(), str_(body.charId, 20), name, data];
      const r = hit ? hit.getRow() : sh.getLastRow() + 1;
      sh.getRange(r, 1, 1, row.length).setNumberFormat('@').setValues([row]);
      CacheService.getScriptCache().removeAll(['builds', 'builds2']);
      return json_({ ok: true });
    }
    if (body.type === 'vote') {
      const presetId = str_(body.id, 60), value = Number(body.value);
      if (!presetId || ![-1, 0, 1].includes(value)) return json_({ ok: false, error: 'bad vote' });
      const key = clientId + '/' + presetId;
      const sh = sheet_('votes', VOTE_COLS);
      const hit = sh.getRange('A:A').createTextFinder(key).matchEntireCell(true).findNext();
      if (value && !hit) {
        const today = now.toISOString().slice(0, 10);
        const mine = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues().filter(v => v[0].startsWith(clientId + '/') && v[3].startsWith(today)).length : 0;
        if (mine >= MAX_VOTES_PER_DAY) return json_({ ok: false, error: 'limit' });
      }
      if (!value) { if (hit) sh.deleteRow(hit.getRow()); }
      else sh.getRange(hit ? hit.getRow() : sh.getLastRow() + 1, 1, 1, 4).setNumberFormat('@').setValues([[key, presetId, String(value), now.toISOString()]]);
      CacheService.getScriptCache().removeAll(['builds', 'builds2']);
      return json_({ ok: true });
    }
    // リアクション（1つのビルドに、1人が何種類でも付けられる。同じものをもう一度押すと取り消し。新しく付けるのは1日20回まで）
    if (body.type === 'react') {
      const presetId = str_(body.id, 60), r = str_(body.r, 20), on = body.on === true;
      if (!presetId || REACTIONS.indexOf(r) < 0) return json_({ ok: false, error: 'bad react' });
      const key = clientId + '/' + presetId + '/' + r;
      const sh = sheet_('votes', VOTE_COLS);
      const hit = sh.getRange('A:A').createTextFinder(key).matchEntireCell(true).findNext();
      if (on && !hit) {
        const today = now.toISOString().slice(0, 10);
        const mine = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues().filter(v => v[0].startsWith(clientId + '/') && v[3].startsWith(today)).length : 0;
        if (mine >= MAX_VOTES_PER_DAY) return json_({ ok: false, error: 'limit' });
        sh.getRange(sh.getLastRow() + 1, 1, 1, 4).setNumberFormat('@').setValues([[key, presetId, 'r:' + r, now.toISOString()]]);
      }
      if (!on && hit) sh.deleteRow(hit.getRow());
      CacheService.getScriptCache().removeAll(['builds', 'builds2']);
      return json_({ ok: true });
    }
    // 定型文コメント：t＝文の型の番号、w＝言葉の番号。t が -1 なら取り消し
    if (body.type === 'comment') {
      const presetId = str_(body.id, 60), t = Number(body.t), w = Number(body.w);
      const c = body.c === undefined ? -1 : Number(body.c), t2 = Number(body.t2), w2 = Number(body.w2);
      const del = t === -1;
      const okT = x => Number.isInteger(x) && x >= 0 && x < MAX_COMMENT_T, okW = x => Number.isInteger(x) && x >= 0 && x < MAX_COMMENT_W;
      const two = Number.isInteger(c) && c >= 0;
      if (!presetId || (!del && !(okT(t) && okW(w) && (c === -1 || (two && c < MAX_COMMENT_C && okT(t2) && okW(w2)))))) return json_({ ok: false, error: 'bad comment' });
      const key = clientId + '/' + presetId;
      const sh = sheet_('comments', COMMENT_COLS);
      const hit = sh.getRange('A:A').createTextFinder(key).matchEntireCell(true).findNext();
      if (del) { if (hit) sh.deleteRow(hit.getRow()); }
      else {
        const today = now.toISOString().slice(0, 10);
        const mine = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 5).getDisplayValues().filter(v => v[0].startsWith(clientId + '/') && v[4].startsWith(today)).length : 0;
        if (!hit && mine >= MAX_COMMENTS_PER_DAY) return json_({ ok: false, error: 'limit' });
        sh.getRange(hit ? hit.getRow() : sh.getLastRow() + 1, 1, 1, 8).setNumberFormat('@').setValues([[key, presetId, String(t), String(w), now.toISOString(), String(two ? c : -1), two ? String(t2) : '', two ? String(w2) : '']]);
      }
      CacheService.getScriptCache().removeAll(['builds', 'builds2']);
      return json_({ ok: true });
    }
    if (body.type === 'quiz_put') {
      const q = str_(body.q, QUIZ_MAX_Q).trim(), ok = str_(body.ok, QUIZ_MAX_C).trim(), ng = (Array.isArray(body.ng) ? body.ng : []).slice(0, 3).map(x => str_(x, QUIZ_MAX_C).trim()), note = str_(body.note, QUIZ_MAX_NOTE).trim();
      if (!q || !ok || ng.length !== 3 || ng.some(x => !x) || new Set([ok].concat(ng)).size !== 4) return json_({ ok: false, error: 'bad quiz' });
      if ([q, ok, note].concat(ng).some(ngHit_)) return json_({ ok: false, error: 'ng' });
      const today = jstDay_(now.getTime()), mine = quizRows_().filter(v => String(v[2]) === clientId && jstDay_(new Date(v[1]).getTime()) === today).length;
      if (mine >= QUIZ_PER_DAY) return json_({ ok: false, error: 'limit' });
      const id = Utilities.getUuid().slice(0, 8);
      sheet_('quizzes', QUIZ_COLS).appendRow([id, now, clientId].concat([q, ok, ng[0], ng[1], ng[2], note].map(qtxt_), ['', '', str_(body.appVersion, 10)]));
      return json_({ ok: true, id: id });
    }
    // みんなの問題の初回の答え（12/23）：ans＝[[番号, 正解1／不正解0], …]。公開中の問題だけ、同じ端末の同じ問題は最初の1回だけ足す
    if (body.type === 'quiz_ans') {
      const me = ids8_(clientId, body.ids), open = {}; quizText_().forEach(v => { if (String(v[9]) === 'ok' && (String(v[2]) === clientId || me[String(v[2])] !== 1)) open[String(v[0])] = 1; });  // 自分がほかの端末で作った問題の答えは足さない（1/1）
      const ans = (Array.isArray(body.ans) ? body.ans : []).slice(0, QANS_PER_POST).filter(x => Array.isArray(x) && open[String(x[0])]);
      if (!ans.length) return json_({ ok: true, added: 0 });
      const sh = sheet_('quiz_answers', QANS_COLS), hit = sh.getRange('A:A').createTextFinder(clientId).matchEntireCell(true).findNext();
      const cur = hit ? String(sh.getRange(hit.getRow(), 2, 1, 1).getDisplayValues()[0][0]) : '', have = {}, add = [];
      cur.split(' ').forEach(t => { have[t.slice(0, t.lastIndexOf(':'))] = 1; });
      ans.forEach(x => { const id = String(x[0]); if (have[id]) return; have[id] = 1; add.push(id + ':' + (x[1] === 1 ? 1 : 0)); });
      const text = (cur ? [cur] : []).concat(add).join(' ');
      if (add.length && text.length < QANS_MAX_LEN) { const row = ["'" + text, now.toISOString()];
        if (hit) sh.getRange(hit.getRow(), 2, 1, 2).setValues([row]); else sh.appendRow([clientId].concat(row)); }
      return json_({ ok: true, added: add.length });
    }
    if (body.type === 'quiz_report') {
      const id = str_(body.id, 20);
      if (!id) return json_({ ok: false, error: 'no id' });
      const key = clientId + '/' + id, sh = sheet_('quiz_reports', QREPORT_COLS);
      if (!sh.getRange('A:A').createTextFinder(key).matchEntireCell(true).findNext()) sh.appendRow(cells_([key, id, str_(body.reason, 200), now.toISOString()]));
      return json_({ ok: true });
    }
    // チャレンジの記録を受け取る（今週・全期間の自己ベストより良いときだけ書き換える）→ 順位を返す
    if (body.type === 'quiz_score' || body.type === 'quiz_rank') {
      const mode = Number(body.mode);
      if (QSCORE_MODES.indexOf(mode) < 0) return json_({ ok: false, error: 'bad mode' });
      if (body.type === 'quiz_score') {
        const right = body.right, ms = body.ms;
        if (!Number.isInteger(right) || right < 0 || right > mode || !Number.isInteger(ms) || ms < mode * QSCORE_MIN_MS_PER_Q || ms > QSCORE_MAX_MS) return json_({ ok: false, error: 'bad score' });
        const sh = sheet_('quiz_scores', QSCORE_COLS), t = now.getTime(), rec = { right: right, ms: ms };
        const rows = [qWeek_(t), 'all'].map(period => { const key = clientId + '|' + mode + '|' + period, hit = sh.getRange('A:A').createTextFinder(key).matchEntireCell(true).findNext();
          return { key: key, period: period, row: hit ? hit.getRow() : 0, v: hit ? sh.getRange(hit.getRow(), 1, 1, QSCORE_COLS.length).getValues()[0] : null }; });
        // 前に送ってから、その記録の時間もたっていない（1回解き終える前にまた届いた）ものは受け付けない
        if (rows.some(x => x.v && t - (Date.parse(x.v[7]) || 0) < ms)) return json_({ ok: false, error: 'too fast' });
        rows.forEach(x => {
          if (!x.row) sh.appendRow(cells_([x.key, clientId, mode, x.period === 'all' ? 'all' : "'" + x.period, right, ms, now.toISOString(), now.toISOString()]));
          else if (qBetter_(rec, { right: Number(x.v[4]) || 0, ms: Number(x.v[5]) || 0 })) sh.getRange(x.row, 5, 1, 4).setValues([[right, ms, now.toISOString(), now.toISOString()]]);
          else sh.getRange(x.row, 8).setValue(now.toISOString());
        });
      }
      return json_(qBoards_(mode, clientId, body.type === 'quiz_score'));
    }
    // 管理人が問題を ok（公開）・ng（出さない）にする（合言葉は INBOX_KEY。tools/quiz_review.py から）
    if (body.type === 'quiz_judge') {
      const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
      if (!key || String(body.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
      const id = str_(body.id, 20), v = body.value === 'ok' || body.value === 'ng' || body.value === '' ? body.value : null;
      if (!id || v == null) return json_({ ok: false, error: 'bad' });
      const sh = sheet_('quizzes', QUIZ_COLS), hit = sh.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
      if (!hit) return json_({ ok: false, error: 'not found' });
      // 管理人が直して入れるとき（問題・正解・まちがい3つ・解説。送ったものだけ書き換える）
      const fix = body.fix && typeof body.fix === 'object' ? body.fix : null;
      if (fix) {
        const r = sh.getRange(hit.getRow(), 4, 1, 6), cur = r.getValues()[0], ng = Array.isArray(fix.ng) ? fix.ng : [];
        const nv = [fix.q != null ? str_(fix.q, QUIZ_MAX_Q) : cur[0], fix.ok != null ? str_(fix.ok, QUIZ_MAX_C) : cur[1],
          ng[0] != null ? str_(ng[0], QUIZ_MAX_C) : cur[2], ng[1] != null ? str_(ng[1], QUIZ_MAX_C) : cur[3], ng[2] != null ? str_(ng[2], QUIZ_MAX_C) : cur[4],
          fix.note != null ? str_(fix.note, QUIZ_MAX_NOTE) : cur[5]];
        r.setValues([nv.map(x => qtxt_(String(x)))]);
      }
      sh.getRange(hit.getRow(), 10, 1, 2).setValues([[v, now.toISOString()]]);
      CacheService.getScriptCache().remove('quizzes');
      return json_({ ok: true });
    }
    // みんなの統計に数えない端末（12/20 管理人）：op＝add（id＝端末ID・memo）／del（id）／list。合言葉は INBOX_KEY。tools/runs_ban.py から
    if (body.type === 'runs_ban') {
      const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
      if (!key || String(body.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
      const sh = sheet_('runs_bans', RBAN_COLS);
      if (body.op === 'list') { const n = sh.getLastRow() - 1; return json_({ ok: true, bans: n > 0 ? sh.getRange(2, 1, n, 3).getDisplayValues() : [] }); }
      const id = str_(body.id, 60);
      if (!id) return json_({ ok: false, error: 'no id' });
      const hit = sh.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
      if (body.op === 'add') { if (!hit) sh.appendRow([id, str_(body.memo, 200), now.toISOString()]); }
      else if (body.op === 'del') { if (hit) sh.deleteRow(hit.getRow()); }
      else return json_({ ok: false, error: 'bad op' });
      CacheService.getScriptCache().remove('stats');  // 作り置き（期間・絞り込みごと）は10分ごとの数え直しで入れ替わる
      return json_({ ok: true, op: body.op, existed: !!hit });
    }
    // 戦績の表の整理（12/17 長期運営）：同じ戦績が何度も送られて行が増え続けるので、端末ID＋戦績IDごとに一番新しい行だけ残す（数え方は statsBase_ と同じなので、統計の数字は変わらない）
    // 合言葉は INBOX_KEY。dry＝数えるだけ。tools/backup.py --compact から、手元に控えを取ったあとでだけ呼ぶ
    if (body.type === 'runs_compact') {
      const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
      if (!key || String(body.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
      const sh = sheet_('runs', RUN_COLS), n = sh.getLastRow() - 1;
      if (n < 1) return json_({ ok: true, rows: 0, keep: 0 });
      const values = sh.getRange(2, 1, n, RUN_COLS.length).getValues(), latest = {};
      values.forEach((v, i) => { const k = v[1] + '/' + v[2]; if (latest[k] == null || v[13] >= values[latest[k]][13]) latest[k] = i; });
      const keepIdx = Object.keys(latest).map(k => latest[k]).sort((a, b) => a - b), keep = keepIdx.map(i => values[i]);
      if (body.dry || keep.length === n) return json_({ ok: true, dry: !!body.dry, rows: n, keep: keep.length });
      sh.getRange(2, 1, n, RUN_COLS.length).clearContent();
      sh.getRange(2, 1, keep.length, RUN_COLS.length).setValues(keep);
      if (n > keep.length) sh.deleteRows(keep.length + 2, n - keep.length);
      CacheService.getScriptCache().remove('stats');
      return json_({ ok: true, rows: n, keep: keep.length });
    }
    if (body.type === 'build_report') {
      const presetId = str_(body.id, 60);
      if (!presetId) return json_({ ok: false, error: 'no id' });
      const key = clientId + '/' + presetId;
      const sh = sheet_('build_reports', BREPORT_COLS);
      if (!sh.getRange('A:A').createTextFinder(key).matchEntireCell(true).findNext()) sh.appendRow(cells_([key, presetId, str_(body.reason, 200), now.toISOString()]));
      CacheService.getScriptCache().removeAll(['builds', 'builds2']);
      return json_({ ok: true });
    }
    if (body.type === 'request') {
      const text = str_(body.text, 1000).trim();
      if (!text) return json_({ ok: false, error: 'empty' });
      sheet_('requests', REQUEST_COLS).appendRow(cells_([now, clientId, text, str_(body.appVersion, 10)]));
      return json_({ ok: true });
    }
    if (body.type === 'report') {
      const text = str_(body.text, 1000).trim();
      if (!text) return json_({ ok: false, error: 'empty' });
      sheet_('reports', REPORT_COLS).appendRow(cells_([now, clientId, str_(body.enemy, 100), text, str_(body.appVersion, 10)]));
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'unknown type' });
  } finally { lock.releaseLock(); }
}

// みんなの統計（3分ごとに数え直す）
// from・to（yyyy-MM-dd）を付けると、その期間（両端の日を含む）の戦績だけを数える。付けなければ全期間。
// 返す range に、実際に使った期間を入れる（アプリはこれを見て、期間の絞り込みに対応した版かを確かめる）
function doGet(e) {
  const prm = e.parameter || {};
  const type = prm.type;
  if (type === 'builds') return builds_(prm.all === '1');
  if (type === 'quizzes') return quizzes_();
  if (type === 'quiz_review') return quizReview_(prm);
  if (type === 'inbox') return inbox_(prm);
  if (type === 'views') return viewsGet_(prm);
  if (type === 'rendalog') return rendaLogGet_(prm);
  if (type === 'runsaudit') return runsAudit_(prm);
  if (type === 'lordstyle') return lordStyle_(prm);
  if (type === 'dump') return dump_(prm);
  if (type !== 'stats') return json_({ ok: true, app: 'yoru-no-konseki' });
  const ymd = x => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? String(x) : '');
  const from = ymd(prm.from), to = ymd(prm.to);
  // 夜の種類と深度で絞る（ランキング用）：mode＝deep（深き）／normal（浅き）／空（両方）。depth＝1〜5（深き夜のうち、その深度だけ。「4,5」のように複数も可〔12/23〕。両方のときは浅き夜＋その深度の深き夜）
  const fMode = prm.mode === 'deep' || prm.mode === 'normal' ? prm.mode : '', fDepth = depths_(prm.depth);
  const fParty = ['solo', 'duo', 'trio', 'multi'].indexOf(prm.party) >= 0 ? prm.party : '';  // 人数で絞る（12/5）：solo・duo・trio＝その人数だけ（12/8）／multi＝デュオ・トリオだけ／空＝全人数
  const fEver = ever_(prm.ever);  // 通常・常夜で絞る（12/23 統計タブの作り直し）：normal＝通常だけ／ever＝常夜だけ／空＝両方
  const cacheKey = statsKey_(from, to, fMode, fDepth, fParty, fEver);
  const cache = CacheService.getScriptCache();
  const hit = cache.get(cacheKey);
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  const text = JSON.stringify(statsOut_(statsBase_(), from, to, fMode, fDepth, fParty, fEver));
  try { cache.put(cacheKey, text, 180); } catch (err) { /* 100KBを超えて置けないときも、答えは返す（12/23） */ }  // 3分ごとに数え直す（前もって数えた分があれば、上の hit で返している）
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

// 深度は「4」「4,5」のように、いくつでも選べる（12/23）。小さい順にそろえた文字で返す（空＝全深度）
const depths_ = v => String(v || '').split(',').filter((x, i, a) => /^[1-5]$/.test(x) && a.indexOf(x) === i).sort().join(',');
const ever_ = v => (v === 'normal' || v === 'ever' ? v : '');
// 絞り込みの外か（stats と lordstyle で同じ決まり）。人数を記録していない戦績は、全人数のときだけ数える。浅き夜は深度で絞らない
function outOf_(v, fMode, fDepth, fParty, fEver) {
  if (fMode && v[6] !== fMode) return true;
  if (fDepth && fMode !== 'normal' && v[6] === 'deep' && String(fDepth).split(',').indexOf(String(v[7])) < 0) return true;
  if (fEver && (v[5] === true || v[5] === 'TRUE') !== (fEver === 'ever')) return true;
  return fParty === 'multi' ? (!v[8] || v[8] === 'solo') : fParty ? v[8] !== fParty : false;
}

// みんなの統計に数えない端末（12/20 管理人）：作られたと思われる戦績を送ってくる端末。runs_bans の表の A列に端末ID（clientId）を書くと、
// その端末の戦績はみんなの統計・夜の王 分析に数えない。本人の「自分の統計」はそのまま（知らせない）。runs の行は消さないので、表の行を消せば元に戻る
// 追加・一覧・取り消しは tools/runs_ban.py から（type：runs_ban。合言葉は INBOX_KEY）。端末IDは GitHub に載せないので、このファイルには書かない
const RBAN_COLS = ['clientId', 'memo', 'at'];
const runBans_ = () => { const sh = sheet_('runs_bans', RBAN_COLS); const n = sh.getLastRow() - 1; const set = {}; (n > 0 ? sh.getRange(2, 1, n, 1).getDisplayValues() : []).forEach(v => { if (v[0]) set[String(v[0]).trim()] = 1; }); return set; };
// みんなの統計の数え方（12/5 doGet から分けた）。statsBase_：表を1回読んで、端末ID＋戦績IDごとに一番新しい行だけにする
function statsBase_() {
  const sh = sheet_('runs', RUN_COLS);
  const values = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, RUN_COLS.length).getValues() : [];
  // 同じ戦績が何度も送られてくるので、端末ID＋戦績IDごとに一番新しいものだけ数える
  const latest = {}, bans = runBans_();
  values.forEach(v => { if (bans[String(v[1]).trim()]) return; const k = v[1] + '/' + v[2]; if (!latest[k] || v[13] >= latest[k][13]) latest[k] = v; });  // 数えない端末（runs_bans）は外す
  // 引き継ぎなどで、同じ戦績が2台以上の端末から届いていることがある（12/26 の時点で728戦を余分に数えていた）。戦績IDが同じなら1つだけ数える
  // 残すのは、あとから直したほう。同じなら戦績の多い端末のほう（1日30件の上限の数え方が、2台に割れて変わらないように）
  // 消した戦績の行は見くらべない（前の端末の記録を消しただけで、引き継いだ先の戦績まで数えなくなるのを防ぐ）
  const nOf = {}, one = {}, alive = Object.keys(latest).filter(k => !(latest[k][12] === true || latest[k][12] === 'TRUE'));
  alive.forEach(k => { const c = latest[k][1]; nOf[c] = (nOf[c] || 0) + 1; });
  alive.forEach(k => {
    const id = String(latest[k][2]), p = one[id];
    if (!p) { one[id] = k; return; }
    const a = latest[k], b = latest[p], d = (Number(a[13]) || 0) - (Number(b[13]) || 0) || nOf[a[1]] - nOf[b[1]] || (String(a[1]) > String(b[1]) ? 1 : -1);
    if (d > 0) { delete latest[p]; one[id] = k; } else delete latest[k];
  });
  // 日付（D列）は、ここで1回だけ「yyyy-MM-dd」の文字にしておく（Utilities.formatDate は遅く、数えるたびに呼ぶと前もって数える仕事が6分を超えたため。12/5）
  const fmt = {};
  Object.keys(latest).forEach(k => { const v = latest[k]; if (v[3] instanceof Date) { const t = v[3].getTime(); v[3] = fmt[t] || (fmt[t] = Utilities.formatDate(v[3], 'Asia/Tokyo', 'yyyy-MM-dd')); } });
  return latest;
}
// 得意武器を使わないビルドか（12/23 おたより。武器ランキングの「得意武器以外」）。得意武器は src/data/characters.js の FAV_WEAPONS と同じ（新しい夜渡りが来たら、ここにも足す）。得意武器のない夜渡り（復讐者・隠者）と「なんでも」は数えない。v＝runs の行（v[9] 夜渡り・v[15] メイン武器・v[32] 武器種すべて）
const FAV_WEAPONS_ = { wylder: ['大剣'], guardian: ['斧槍'], ironeye: ['弓'], duchess: ['短剣'], raider: ['大斧', '大槌', '特大武器'], executor: ['刀'], scholar: ['刺剣'], undertaker: ['槌'] };
const offFav_ = v => { const fav = FAV_WEAPONS_[v[9]], main = String(v[15] || ''); return !!fav && !!main && main !== 'なんでも' && !main.split('・').concat(String(v[32] || '').split(',')).some(w => fav.indexOf(w.trim()) >= 0); };
// statsOut_：期間（from・to）と夜の種類・深度で絞って数える
function statsOut_(latest, from, to, fMode, fDepth, fParty, fEver) {
  const add = (map, key, win) => { const x = map[key] || (map[key] = { n: 0, w: 0 }); x.n++; if (win) x.w++; };
  const out = { ok: true, updatedAt: Date.now(), range: { from: from, to: to }, filter: { mode: fMode, depth: fDepth || '', party: fParty || '', ever: fEver || '' }, players: 0, total: { n: 0, w: 0 }, lord: {}, char: {}, lordChar: {}, style: {}, weapon: {}, depth: {}, party: {},
    byDate: {}, charStyle: {},  // 12/16：使っていない charDepth・charWeapon・charDepthW・charWeaponW・charParty・partyW・trend は数えるのをやめた（表には全部残っているので、要るときは戻せる）
    // 分析用（勝敗つき）：型・武器・深度・人数ごと、敗北した場所、夜の王／夜渡りごとの深度・人数・武器、日ごとの推移
    styleW: {}, weaponW: {}, weaponOff: {}, charSW: {}, depthW: {}, depthCP: {}, loss: {}, lordLoss: {}, lordDepth: {}, lordFoe: {}, lordCharStyleW: {}, unk: { lord: {}, lordChar: {}, lordDepth: {}, lordParty: {}, lordCharStyleW: {}, lordLoss: {}, lordFoe: {}, real: {} }, styleWeaponW: {}, lordParty: {}, lordCharM: {}, matchW: {}, mateW: {}, lossBy: { d1: {}, d2: {} }, foeCharD: { d1: {}, d2: {} }, foeStyleD: { d1: {}, d2: {} }, foeCS: { d1: {}, d2: {} } };  // foeCS＝倒された夜の強敵→負けた夜渡り→型（型なしは ''。12/24。アプリの v80 から）。foeCharD・foeStyleD は v79 までのアプリ用。日を分けない foeChar・foeStyle は、もうどの版も見ていないので数えるのをやめた
  const add2 = (map, a, b, win) => add(map[a] || (map[a] = {}), b, win);
  const since = Utilities.formatDate(new Date(Date.now() - 14 * 864e5), 'Asia/Tokyo', 'yyyy-MM-dd');
  const inc = (map, a, b) => { const m = map[a] || (map[a] = {}); m[b] = (m[b] || 0) + 1; };
  const players = {};
  const dayKey = v => v[1] + '/' + (v[3] instanceof Date ? Utilities.formatDate(v[3], 'Asia/Tokyo', 'yyyy-MM-dd') : String(v[3]).slice(0, 10));
  const perDay = {};
  Object.keys(latest).forEach(k => { const v = latest[k]; if (!(v[12] === true || v[12] === 'TRUE')) perDay[dayKey(v)] = (perDay[dayKey(v)] || 0) + 1; });
  Object.keys(latest).forEach(k => {
    const v = latest[k];
    if (v[12] === true || v[12] === 'TRUE') return;  // 消された戦績
    if (perDay[dayKey(v)] > MAX_RUNS_PER_DAY) return;  // 1日に人が遊べる数を超える分は数えない
    const day = v[3] instanceof Date ? Utilities.formatDate(v[3], 'Asia/Tokyo', 'yyyy-MM-dd') : String(v[3]).slice(0, 10);
    if ((from && day < from) || (to && day > to)) return;  // 期間の外
    if (outOf_(v, fMode, fDepth, fParty, fEver)) return;  // 夜の種類・深度・人数・通常／常夜の外
    const win = v[10] === 'win', lord = v[4] + (v[5] === true || v[5] === 'TRUE' ? ':ever' : '');
    players[v[1]] = 1;
    add(out, 'total', win);
    add(out.lord, lord, win); add(out.char, v[9], win); add(out.lordChar, lord + '/' + v[9], win);
    add(out.lordCharM, lord + '/' + v[9] + '/' + (v[6] === 'deep' ? 'deep' : 'normal'), win);  // 相性の表の「深き／浅き」用
    // よく使われている型・武器（使われた数だけ）
    if (v[14]) out.style[v[14]] = (out.style[v[14]] || 0) + 1;
    if (v[15]) out.weapon[v[15]] = (out.weapon[v[15]] || 0) + 1;
    // 深度ごと・人数ごとの出撃回数
    const dk = v[6] === 'deep' ? 'deep' + (v[7] || '') : 'normal';
    out.depth[dk] = (out.depth[dk] || 0) + 1;
    if (v[8]) out.party[v[8]] = (out.party[v[8]] || 0) + 1;
    // 夜渡りごとの深度・武器・型（「みんなの統計」の夜渡りの切り替え用）
    if (v[14]) inc(out.charStyle, v[9], v[14]);
    // 日付ごと（直近14日。「今日の出撃数」用）
    const date = v[3] instanceof Date ? Utilities.formatDate(v[3], 'Asia/Tokyo', 'yyyy-MM-dd') : String(v[3]).slice(0, 10);
    if (date >= since) add(out.byDate, date, win);
    // 分析用
    if (v[14]) add(out.styleW, v[14], win);
    if (v[15]) add(out.weaponW, v[15], win);
    if (v[15]) { const C = out.charSW[v[9]] || (out.charSW[v[9]] = {}), k2 = v[14] || '', W = C[k2] || (C[k2] = {}), a = W[v[15]] || (W[v[15]] = [0, 0]); a[0]++; if (win) a[1]++; }  // 夜渡り→型→メイン武器：[回数, 勝ち]（12/24。型・武器のランキングを夜渡りで絞る。型なしは ''）
    if (offFav_(v)) add2(out.weaponOff, v[15], v[9], win);  // 得意武器以外：武器→使った夜渡り（12/23）
    add(out.depthW, dk, win);
    { const D = out.depthCP[dk] || (out.depthCP[dk] = {}), P = D[v[9]] || (D[v[9]] = {}), k3 = v[8] || '', a = P[k3] || (P[k3] = [0, 0]); a[0]++; if (win) a[1]++; }  // 深度→夜渡り→人数：[回数, 勝ち]（12/24。ランキングの深度を夜渡りで絞る・人数ごとの勝率。人数なしは ''）
    if (v[8] && v[8] !== 'solo') { if (v[17]) add(out.matchW, String(v[17]), win); String(v[18] || '').split(',').filter(Boolean).forEach(m => add(out.mateW, m, win)); }  // 組み方・味方の夜渡り（12/1）
    if (!win) { const la = v[11] || 'unknown'; out.loss[la] = (out.loss[la] || 0) + 1; inc(out.lordLoss, lord, la);
      if ((la === 'd1' || la === 'd2') && v[16]) { inc(out.lossBy, la, String(v[16]));  // 倒された夜の強敵（記録した戦績だけ）
        inc(out.lordFoe[lord] || (out.lordFoe[lord] = {}), la, String(v[16]));  // 夜の王ごとの、倒された夜の強敵（12/16 夜の王 分析）
        inc(out.foeCS[la][String(v[16])] || (out.foeCS[la][String(v[16])] = {}), v[9], v[14] || '');
        inc(out.foeCharD[la], String(v[16]), v[9]); if (v[14]) inc(out.foeStyleD[la], String(v[16]), v[14]); } }  // 1日目・2日目それぞれの、負けた夜渡り・型（12/1）
    add2(out.lordDepth, lord, dk, win);
    if (v[14] && v[15]) add2(out.styleWeaponW, v[14], v[15], win);
    if (v[14]) add2(out.lordCharStyleW, lord + '/' + v[9], v[14], win);  // 12/17：夜の王ごとの型・武器（lordStyleW・lordWeaponW）は「何で戦う？」を外したので数えない  // 夜の王ごとの型・武器（12/16 夜の王 分析）  // 型ごとのメイン武器（統計の型を開いたときの内訳）
    if (v[8]) add2(out.lordParty, lord, v[8], win);
    // ボス不明だった試合（12/16 夜の王 分析）：flags（Y列）に bossUnknown がある試合を、夜の王の代わりに unknown として unk に数える。real＝正体の夜の王
    if (String(v[24] || '').split(',').indexOf('bossUnknown') >= 0) { const U = out.unk, uk = 'unknown' + (v[5] === true || v[5] === 'TRUE' ? ':ever' : '');
      add(U.lord, uk, win); add(U.lordChar, uk + '/' + v[9], win); add2(U.lordDepth, uk, dk, win); if (v[8]) add2(U.lordParty, uk, v[8], win);
      if (v[14]) add2(U.lordCharStyleW, uk + '/' + v[9], v[14], win); add2(U.real, uk, v[4], win);
      if (!win) { const la2 = v[11] || 'unknown'; inc(U.lordLoss, uk, la2); if ((la2 === 'd1' || la2 === 'd2') && v[16]) inc(U.lordFoe[uk] || (U.lordFoe[uk] = {}), la2, String(v[16])); } }
  });
  out.players = Object.keys(players).length;
  // 夜の王ごとの型・武器は [回数, 勝ち] の短い形にする（前もって数えた結果は1つ100KBまでしか置けないため。12/16）
  [out, out.unk].forEach(o => ['lordCharStyleW'].forEach(key => Object.keys(o[key]).forEach(l => Object.keys(o[key][l]).forEach(k => { const x = o[key][l][k]; o[key][l][k] = [x.n, x.w]; }))));
  return out;
}

// 夜の王 分析の「誰で行く？」で夜渡りを開いたときの、型ごとの武器種・狙い・系統（12/17 てち）。みんなの統計に足すと大きすぎるので、開いたときにその夜の王×夜渡りの分だけ返す
// lord＝夜の王の id か unknown（ボス不明）。通常と常夜の両方（:ever）を返す。期間（from・to）と人数（party）は stats と同じ絞り方。答え：{ x: { '夜の王[:ever]': { 型: { wt: {武器種: [回数,勝ち]}, tg: {狙い: […]}, sp: {系統: […]} } } } }（入れていないものは '' に数える）
// 表を1回読んで、全部の夜の王×夜渡りをまとめて数え、作り置きに入れる（1つ数えるのも全部数えるのも、表を読む時間がほとんど。10分ごとの precomputeStats でも全期間・30日・7日・今日を前もって数える。12/17）
const lsKey_ = (lordId, cid, from, to, fParty, fMode, fDepth, fEver) => 'ls:' + lordId + '/' + cid + ':' + from + ':' + to + '#' + (fParty || '') + (fMode || fDepth || fEver ? '|' + (fMode || '') + ':' + (fDepth || '') + ':' + (fEver || '') : '');
function lordStyleAll_(latest, from, to, fParty, fMode, fDepth, fEver) {
  const by = {}, perDay = {}, dayKey = v => v[1] + '/' + String(v[3]).slice(0, 10);
  Object.keys(latest).forEach(k => { const v = latest[k]; if (!(v[12] === true || v[12] === 'TRUE')) perDay[dayKey(v)] = (perDay[dayKey(v)] || 0) + 1; });
  const add = (m, k, win) => { const a = m[k] || (m[k] = [0, 0]); a[0]++; if (win) a[1]++; };
  const list = (s, sep) => String(s || '').split(sep).map(t => t.trim()).filter(Boolean);
  Object.keys(latest).forEach(k => {
    const v = latest[k];
    if (v[12] === true || v[12] === 'TRUE' || perDay[dayKey(v)] > MAX_RUNS_PER_DAY || !v[9] || !v[14]) return;
    const day = String(v[3]).slice(0, 10);
    if ((from && day < from) || (to && day > to)) return;
    if (outOf_(v, fMode, fDepth, fParty, fEver)) return;
    const ever = v[5] === true || v[5] === 'TRUE' ? ':ever' : '', win = v[10] === 'win';
    const wts = list(v[32], ','), tgs = list(v[33], '／'), sps = list(v[31], ',');
    const put = (lordId, key) => { const C = by[lordId + '/' + v[9]] || (by[lordId + '/' + v[9]] = {}), L = C[key] || (C[key] = {}), S = L[v[14]] || (L[v[14]] = { wt: {}, tg: {}, sp: {} });
      (wts.length ? wts : v[15] && String(v[15]).indexOf('・') < 0 ? [String(v[15])] : ['']).forEach(t => add(S.wt, t, win));  // 武器種（前の記録はメイン武器。得意武器をつないだ名前は「入れていない」）
      (tgs.length ? tgs : ['']).forEach(t => add(S.tg, t, win)); (sps.length ? sps : ['']).forEach(t => add(S.sp, t, win)); };
    put(String(v[4]), String(v[4]) + ever);
    if (String(v[24] || '').split(',').indexOf('bossUnknown') >= 0) put('unknown', 'unknown' + ever);
  });
  const out = {};
  Object.keys(by).forEach(lc => { const i = lc.indexOf('/'), text = JSON.stringify({ ok: true, x: by[lc], f: [fMode || '', fDepth || '', fEver || ''].join(':') }); if (text.length < 95000) out[lsKey_(lc.slice(0, i), lc.slice(i + 1), from, to, fParty, fMode, fDepth, fEver)] = text; });
  return out;
}
function lordStyle_(prm) {
  const lordId = /^[a-z0-9_]{1,30}$/.test(String(prm.lord || '')) ? String(prm.lord) : '', cid = /^[a-z0-9_]{1,30}$/.test(String(prm.char || '')) ? String(prm.char) : '';
  if (!lordId || !cid) return json_({ ok: false, error: 'bad' });
  const ymd = x => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? String(x) : ''), from = ymd(prm.from), to = ymd(prm.to);
  const fParty = ['solo', 'duo', 'trio', 'multi'].indexOf(prm.party) >= 0 ? prm.party : '';
  const fMode = prm.mode === 'deep' || prm.mode === 'normal' ? prm.mode : '', fDepth = depths_(prm.depth), fEver = ever_(prm.ever);
  const key = lsKey_(lordId, cid, from, to, fParty, fMode, fDepth, fEver), cache = CacheService.getScriptCache(), hit = cache.get(key);
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  const all = lordStyleAll_(statsBase_(), from, to, fParty, fMode, fDepth, fEver);
  try { cache.putAll(all, 600); } catch (err) { /* 置けなくても答えは返す */ }
  return ContentService.createTextOutput(all[key] || JSON.stringify({ ok: true, x: {}, f: [fMode, fDepth, fEver].join(':') })).setMimeType(ContentService.MimeType.JSON);
}

// みんなのビルドの「出撃数」（12/23 てち）：夜渡りと遺物の中身がまったく同じ戦績の数。戦績には公開ビルドの番号が付いていないので、遺物（relics。12/16 から）で見分ける
// 中身の印は、アプリの builds.js の sigOf と同じ見分け方（枠の並び順は問わない・遺物が3つより少ないビルドは数えない）。数えない戦績は statsOut_ と同じ（消したもの・1日30件を超えた日・runs_bans）
const sigFx_ = a => (a || []).filter(Boolean).slice().sort().join('+');
const buildSig_ = (cid, list) => { const r = list.filter(Boolean); return cid && r.length >= 3 ? cid + '|' + r.sort().join('|') : ''; };
const sigOfRun_ = (cid, text) => { try { const o = JSON.parse(text); return buildSig_(cid, (o.n || []).concat(o.d || []).map(x => !x ? '' : x[0] === 'sp' ? 'S' + x[1] : x[0] + sigFx_(x.slice(2, 5)) + '/' + sigFx_(x.slice(5, 8)))); } catch (err) { return ''; } };
const sigOfBuild_ = d => buildSig_(d.charId, (d.normal || []).concat(d.deep || []).map(x => !x ? '' : x.special ? 'S' + x.special : x.color + sigFx_(x.effects) + '/' + sigFx_(x.demerits)));
function sorties_(latest) {
  const perDay = {}, out = {}, dayKey = v => v[1] + '/' + String(v[3]).slice(0, 10), gone = v => v[12] === true || v[12] === 'TRUE', R = RUN_COLS.indexOf('relics');
  Object.keys(latest).forEach(k => { const v = latest[k]; if (!gone(v)) perDay[dayKey(v)] = (perDay[dayKey(v)] || 0) + 1; });
  Object.keys(latest).forEach(k => { const v = latest[k]; if (gone(v) || !v[R] || perDay[dayKey(v)] > MAX_RUNS_PER_DAY) return; const s = sigOfRun_(String(v[9]), String(v[R])); if (s) out[s] = (out[s] || 0) + 1; });
  return out;
}
// 10分ごとの precomputeStats が作り置きする。なければ、ここで数える（数えられなくても、ビルドの一覧は返す）
function sortiesNow_() {
  try { const hit = bigGet_('sorties'); if (hit) return JSON.parse(hit); const m = sorties_(statsBase_()); bigPut_('sorties', JSON.stringify(m), 1800); return m; } catch (err) { return null; }
}

// 控え（12/17 長期運営）：合言葉（INBOX_KEY）が合うときだけ、表の中身をそのまま返す。tools/backup.py が手元のパソコンに月ごとに保存する
function dump_(prm) {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key || String(prm.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!prm.sheet) return json_({ ok: true, sheets: ss.getSheets().map(sh => sh.getName()) });
  const sh = ss.getSheetByName(String(prm.sheet));
  if (!sh) return json_({ ok: false, error: 'no sheet' });
  const start = Math.max(1, Number(prm.start) || 1), n = Math.min(Math.max(0, sh.getLastRow() - start + 1), 20000), w = sh.getLastColumn();
  const rows = n > 0 && w > 0 ? sh.getRange(start, 1, n, w).getValues().map(r => r.map(c => (c instanceof Date ? c.toISOString() : c))) : [];
  return json_({ ok: true, sheet: sh.getName(), start: start, last: sh.getLastRow(), rows: rows });
}

// 前もって数えておく（12/5 ユーザーが決めた：期間を変えるたびに全部を数え直すと10秒かかるため）
// 10分ごとの時間の引き金で動く。表は1回だけ読み、よく使う絞り込み（全期間・30日・7日・今日 × 絞りなし・深き・浅き・深度1〜5）をまとめて数えて、20分置いておく
// 「指定」の期間は前もって数えない（開いたときに数える）。無料の Google アカウントの裏の仕事は1日90分までなので、1回で全部を数える
function precomputeStats() {
  const latest = statsBase_(), now = Date.now(), day = n => Utilities.formatDate(new Date(now - n * 864e5), 'Asia/Tokyo', 'yyyy-MM-dd'), today = day(0);
  const periods = [['', ''], [day(29), today], [day(6), today], [today, today]];
  const filters = [['', 0], ['deep', 0], ['normal', 0]];
  for (let d = 1; d <= 5; d++) filters.push(['deep', d], ['', d]);
  const put = {};
  try { bigPut_('sorties', JSON.stringify(sorties_(latest)), 1800); } catch (err) { /* 数えられなくても、統計は続ける */ }  // みんなのビルドの出撃数（12/23）
  periods.forEach(([f, t]) => filters.forEach(([m, d]) => {
    if (Date.now() - now > 240e3) return;  // 念のため4分で切り上げる（裏の仕事は1回6分まで）
    const text = JSON.stringify(statsOut_(latest, f, t, m, d));
    if (text.length < 95000) put[statsKey_(f, t, m, d)] = text;  // 1つ100KBまでしか置けない
  }));
  // 人数（ソロ／マルチ）で絞ったものは、深度で絞らない3つ（絞りなし・深き・浅き）だけ前もって数える（深度まで絞ったものは開いたときに数える）
  periods.forEach(([f, t]) => [['', 0], ['deep', 0], ['normal', 0]].forEach(([m, d]) => ['solo', 'duo', 'trio', 'multi'].forEach(p => {
    if (Date.now() - now > 240e3) return;
    const text = JSON.stringify(statsOut_(latest, f, t, m, d, p));
    if (text.length < 95000) put[statsKey_(f, t, m, d, p)] = text;
  })));
  // 通常・常夜で絞ったもの（12/23）：全期間・全人数の6つだけ前もって数える（ほかは開いたときに数える）
  [['', 0], ['deep', 0], ['deep', 5]].forEach(([m, d]) => ['normal', 'ever'].forEach(e => {
    if (Date.now() - now > 240e3) return;
    const text = JSON.stringify(statsOut_(latest, '', '', m, d, '', e));
    if (text.length < 95000) put[statsKey_('', '', m, d, '', e)] = text;
  }));
  // 夜の王 分析の型の内訳（武器種・狙い・系統）も、全人数で4つの期間を前もって数える（開いたときの待ち時間をなくす。12/17）
  // 別に置く（こちらが置けなくても、みんなの統計の作り置きは壊さない）
  CacheService.getScriptCache().putAll(put, 1200);
  periods.forEach(([f, t]) => { if (Date.now() - now > 280e3) return; try { CacheService.getScriptCache().putAll(lordStyleAll_(latest, f, t, ''), 1200); } catch (err) { /* 置けなかったら開いたときに数える */ } });
}
const statsKey_ = (from, to, fMode, fDepth, fParty, fEver) => 'stats' + (from || to ? ':' + from + ':' + to : '') + (fMode || fDepth ? '|' + fMode + ':' + (fDepth || 0) : '') + (fParty ? '#' + fParty : '') + (fEver ? '~' + fEver : '');
// 時間の引き金をつける（エディタで1回だけ実行する。もう付いていれば何もしない）
function setupStatsTrigger() {
  if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'precomputeStats')) return;
  ScriptApp.newTrigger('precomputeStats').timeBased().everyMinutes(10).create();
  precomputeStats();
}

// 画面ごとの開かれた回数（v66＋）。1行＝1日（日付・中身は {画面: 回数} の JSON）。_visitors＝その日に開いた端末の数、_opens＝アプリを開いた回数
const VIEW_COLS = ['date', 'counts'];
function views_(body) {
  const day = String(body.day || ''), c = body.counts;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !c || typeof c !== 'object') return json_({ ok: false, error: 'bad data' });
  const d0 = Date.parse(day + 'T00:00:00+09:00'), now = Date.now();
  if (!(d0 > now - 3 * 864e5 && d0 < now + 864e5)) return json_({ ok: true });  // 古すぎる・先の日付は数えない
  const add = {};
  Object.keys(c).slice(0, 40).forEach(k => { const n = Math.floor(Number(c[k])); if (/^[a-z0-9_:-]{1,30}$/.test(k) && n > 0) add[k] = Math.min(n, 300); });
  if (body.first === true) add._visitors = 1;
  if (!Object.keys(add).length) return json_({ ok: true });
  const sh = sheet_('views', VIEW_COLS), hit = sh.getRange('A:A').createTextFinder(day).matchEntireCell(true).findNext();
  let cur = {}; if (hit) { try { cur = JSON.parse(String(sh.getRange(hit.getRow(), 2).getValue()) || '{}'); } catch (err) { cur = {}; } }
  Object.keys(add).forEach(k => { cur[k] = (Number(cur[k]) || 0) + add[k]; });
  sh.getRange(hit ? hit.getRow() : sh.getLastRow() + 1, 1, 1, 2).setNumberFormat('@').setValues([[day, JSON.stringify(cur)]]);
  return json_({ ok: true });
}
// 読み出し（持ち主だけ。受信箱と同じ合言葉）：新しい60日分
function viewsGet_(prm) {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key || String(prm.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
  const sh = sheet_('views', VIEW_COLS), n = sh.getLastRow() - 1;
  const days = (n > 0 ? sh.getRange(2, 1, n, 2).getDisplayValues() : []).map(v => { let c = {}; try { c = JSON.parse(v[1] || '{}'); } catch (err) { c = {}; } return { day: v[0], counts: c }; });
  days.sort((a, b) => a.day < b.day ? -1 : 1);
  return json_({ ok: true, days: days.slice(-60) });
}

// 受信箱：機能リクエストと誤りの報告を読み出す（持ち主の毎朝の確認用）。
// 合言葉（key）が「プロジェクトの設定 → スクリプト プロパティ」の INBOX_KEY と同じときだけ返す。合言葉はこのファイルに書かない（GitHubで誰でも見られるため）。
// since（ミリ秒）より後に届いたものだけ。端末の番号は返さない
function inbox_(prm) {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key || String(prm.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
  const since = Number(prm.since) || 0;
  const t = v => (v instanceof Date ? v.getTime() : Date.parse(v) || 0);
  const rows = (name, cols) => { const sh = sheet_(name, cols); const n = sh.getLastRow() - 1; return n > 0 ? sh.getRange(2, 1, n, cols.length).getValues() : []; };
  const iso = v => new Date(t(v)).toISOString();
  const requests = rows('requests', REQUEST_COLS).filter(v => t(v[0]) > since).slice(-200).map(v => ({ at: iso(v[0]), text: String(v[2]), appVersion: String(v[3] || '') }));
  const reports = rows('reports', REPORT_COLS).filter(v => t(v[0]) > since).slice(-200).map(v => ({ at: iso(v[0]), enemy: String(v[2]), text: String(v[3]), appVersion: String(v[4] || '') }));
  // ビルドの通報（v64 から自動では隠さない。管理人が見て、管理人モードの「非公開」で隠す）
  const bnames = {}; rows('builds', BUILD_COLS).forEach(v => { bnames[String(v[1])] = String(v[4]); });
  const buildReports = rows('build_reports', BREPORT_COLS).filter(v => t(v[3]) > since).slice(-200).map(v => ({ at: iso(v[3]), text: 'ビルド「' + (bnames[String(v[1])] || '（もう消えたビルド）') + '」（' + String(v[1]) + '）理由：' + String(v[2]) }));
  return json_({ ok: true, now: Date.now(), requests: requests, reports: reports, buildReports: buildReports });
}

// 壺の主の一覧（シーズン id の期間ごとの表から。1分ごとに数え直す）：{ master, mark, renda, loop } それぞれ [{ rid, loops, nb, v }]（多い順・0は出さない）
function boards_(id, bans, ss) {  // ss＝終わったシーズン（season_result）。その期間の日数で数える（今のシーズンが変わっても、結果が変わらないように）
  const cache = CacheService.getScriptCache(), key = 'boards_' + id, hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const tag = id.replace(/-/g, ''), ks = sheet_('kotsubo_' + tag, KOTSUBO_COLS), rs = sheet_('renda_' + tag, RENDA_COLS), ppl = {};
  // 列：B=rid, C=total, I=loops, J=pts, K=nb, L=kills, M=loop0, N=fix, O=kp。周回王の点は、倒した数と★からここで数え直す（前の数え方の点の行も、新しい数え方で出す）
  const days = ss && ss.end <= Date.now() ? seasonLen_(ss) : seasonDays_();
  (ks.getLastRow() > 1 ? ks.getRange(2, 2, ks.getLastRow() - 1, 14).getValues() : []).forEach(v => { if (!v[0] || bans[v[0]]) return;
    const a = adjRow_(v), l0 = String(v[11] ?? '') === '' ? (id === '2026-11-30' ? 0 : a.loops) : Number(v[11]) || 0;
    ppl[v[0]] = { rid: a.rid, mark: a.total, loops: a.loops, pts: loopPts_(killsOf_(v), a.loops, l0, days, id, v[13]), n: Math.min(Math.max(0, killsOf_(v)), days * KILL_PER_DAY), lb: loopBonus_(a.loops) - loopBonus_(Math.min(Math.max(0, l0), a.loops)), nb: String(v[9]) === '1', taps: 0 }; });
  (rs.getLastRow() > 1 ? rs.getRange(2, 2, rs.getLastRow() - 1, 2).getValues() : []).forEach(v => { const p = ppl[v[0]]; if (p) p.taps = Number(v[1]) || 0; });
  const list = Object.keys(ppl).map(r => ppl[r]);
  list.forEach(x => { x.master = Math.round((x.pts + tapPts_(x.taps, id) + MASTER_DIGIT * digits_(x.mark)) * 10) / 10; });
  const by = f => list.filter(x => x[f] > 0).sort((a, b) => b[f] - a[f]).slice(0, BOARD_MAX).map(x => f === 'pts' ? { rid: x.rid, loops: x.loops, nb: x.nb, v: x[f], b: x.lb, n: x.n } : { rid: x.rid, loops: x.loops, nb: x.nb, v: x[f] });  // 周回王は b＝★を上げた点・n＝倒した数も返す（アプリで内訳を出す）
  const out = { master: by('master'), mark: by('mark'), renda: by('taps'), loop: by('pts') };
  try { cache.put(key, JSON.stringify(out), 60); } catch (err) { /* 大きすぎるときは作り置きしない */ }
  return out;
}
// 壺渡りのランキングの上位10人（rid と「これまでのマーク」だけ。3分ごとに数え直す）。参加した端末からの送信の返事にだけ付ける
function kotsuboTop_(sheetName, key) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const sh = sheet_(sheetName, KOTSUBO_COLS), bans = kbanned_();
  const all = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 13).getValues().filter(v => v[0] && !bans[v[0]]).map(adjRow_).filter(x => x.total > 0) : [];
  const top = all.sort((a, b) => b.total - a.total).slice(0, KOTSUBO_TOP);
  cache.put(key, JSON.stringify(top), 180);
  return top;
}

// 連打王：叩いた回数を受け取る。前回からの増え方が、その間の時間（期間の中だけ）×1秒30回＋余裕300回を超えたら受け付けない。減ったときは前の回数のまま
// 連打の直し（12/1。本人と話して、ユーザーが決めた）：a283 は連打ツールを使ったことを認めたので、150,000回からやり直す。
// アプリの中の回数（742,855回）はそのままなので、ここで off を引いて受け取る（アプリの公開はしない）。base＝やり直しの回数（受け取り口の今の行がこれより少なくても、ここから数える）
const RENDA_ADJ = { 'a283444913b0': { off: 592855, base: 150000 } };
function renda_(clientId, rid, v, now, bans) {
  const adj = RENDA_ADJ[rid], raw = Math.floor(Number(v)), taps = adj && raw >= adj.off ? raw - adj.off : raw;
  const sh = sheet_(RENDA_SHEET, RENDA_COLS);
  const hit = sh.getRange('A:A').createTextFinder(clientId).matchEntireCell(true).findNext();
  const prev = hit ? sh.getRange(hit.getRow(), 1, 1, RENDA_COLS.length).getValues()[0] : null;
  if (prev && !prev[1]) sh.getRange(hit.getRow(), 2).setNumberFormat('@').setValue(rid);  // 抜けてから参加し直した人：rid を戻して一覧に出す（回数の確かめは、前に送ったときから）
  const prevTaps = prev ? Number(prev[2]) || 0 : 0, baseTaps = adj ? Math.max(prevTaps, adj.base) : prevTaps;
  let accepted = true, mine = prevTaps;
  if (isFinite(taps) && taps > prevTaps) {
    const to = Math.min(now.getTime(), RENDA_END), from = prev ? Math.max(RENDA_START, Date.parse(prev[3]) || RENDA_START) : RENDA_START;
    const sec = Math.max(0, (to - from) / 1000), allow = RENDA_SLACK + RENDA_MAX_PER_SEC * Math.min(sec, RENDA_BURST_SEC) + RENDA_LONG_PER_SEC * Math.max(0, sec - RENDA_BURST_SEC);
    rendaLog_(now, rid, clientId, prevTaps, taps, sec, taps > baseTaps + allow ? 'NG' : '');
    if (taps > baseTaps + allow) {
      accepted = false;
      if (hit) sh.getRange(hit.getRow(), 5).setValue((Number(prev[4]) || 0) + 1);
    } else {
      mine = taps;
      const row = [clientId, rid, String(mine), now.toISOString(), prev ? String(prev[4] || 0) : '0'];
      sh.getRange(hit ? hit.getRow() : sh.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    }
  }
  const all = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 2).getValues().filter(x => x[0] && !bans[x[0]] && Number(x[1]) > 0) : [];
  const rank = mine > 0 ? all.filter(x => Number(x[1]) > mine).length + 1 : 0;
  return { accepted: accepted, rank: rank, taps: mine, top: rendaTop_(bans) };  // taps＝受け取り口にある自分の回数（端末の数が少なければ、アプリがこれに合わせる）
}
// 連打の記録（12/1 ユーザーの希望：だれが何時から何時に何回のびたかを、あとから見られるように）
// 回数が増えて届くたびに1行：時刻・rid・端末（clientId の頭6文字）・前の回数・届いた回数・前回からの秒・1秒あたり・NG（上限を超えて止めた）
const RENDA_LOG_COLS = ['at', 'rid', 'dev', 'from', 'to', 'sec', 'perSec', 'ng'];
function rendaLog_(now, rid, clientId, from, to, sec, ng) {
  try {
    const sh = sheet_('renda_log', RENDA_LOG_COLS), d = to - from;
    sh.appendRow([now.toISOString(), String(rid), String(clientId).slice(0, 6), String(from), String(to), String(Math.round(sec)), String(sec > 0 ? Math.round(d / sec * 10) / 10 : ''), ng]);
  } catch (err) { /* 記録できなくても、連打の受け取りは止めない */ }
}
// 読み出し（持ち主だけ。受信箱と同じ合言葉）：since（ミリ秒）より後の行。rid を付けるとその人だけ。多くても新しい5000行
function rendaLogGet_(prm) {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key || String(prm.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
  const since = Number(prm.since) || 0, rid = String(prm.rid || '');
  const sh = sheet_('renda_log', RENDA_LOG_COLS), n = sh.getLastRow() - 1;
  const rows = (n > 0 ? sh.getRange(2, 1, n, RENDA_LOG_COLS.length).getDisplayValues() : [])
    .filter(v => (Date.parse(v[0]) || 0) > since && (!rid || v[1] === rid)).slice(-5000)
    .map(v => ({ at: v[0], rid: v[1], dev: v[2], from: Number(v[3]), to: Number(v[4]), sec: Number(v[5]), perSec: Number(v[6]) || 0, ng: v[7] === 'NG' }));
  return json_({ ok: true, rows: rows });
}
// 戦績の見直し（12/1 ユーザーの希望：うその戦績で戦果ボーナスを稼いでいないか、持ち主が確かめる）。持ち主だけ（受信箱と同じ合言葉）
// since（ミリ秒・受け取った時刻）より後の行。端末の番号は返さず、壺渡りのランキングと同じ rid に直して返す。多くても新しい20000行
function runsAudit_(prm) {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key || String(prm.key || '') !== key) return json_({ ok: false, error: 'forbidden' });
  const since = Number(prm.since) || 0, sh = sheet_('runs', RUN_COLS), n = sh.getLastRow() - 1, rids = {};
  const t = v => (v instanceof Date ? v.getTime() : Date.parse(v) || 0);
  const rows = (n > 0 ? sh.getRange(Math.max(2, n - 19999 + 1), 1, Math.min(n, 20000), 14).getValues() : []).filter(v => t(v[0]) > since)
    .map(v => { const c = String(v[1]); rids[c] = rids[c] || ridOf_(c);
      return { at: t(v[0]), rid: rids[c], run: String(v[2]), date: String(v[3]), lord: String(v[4]), ch: String(v[9]), res: String(v[10]), del: v[12] === true || String(v[12]) === 'TRUE', up: Number(v[13]) || 0 }; });
  return json_({ ok: true, rows: rows });
}
// 連打王の上位10人（1分ごとに数え直す）
function rendaTop_(bans, id) {
  id = id || RENDA_ID;
  const cache = CacheService.getScriptCache(), key = 'renda_rank_' + id, hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const sh = sheet_('renda_' + id.replace(/-/g, ''), RENDA_COLS);
  const all = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 2).getValues().filter(x => x[0] && !bans[x[0]] && Number(x[1]) > 0) : [];
  const top = all.map(x => ({ rid: String(x[0]), taps: Number(x[1]) })).sort((a, b) => b.taps - a.taps).slice(0, KOTSUBO_TOP);
  cache.put(key, JSON.stringify(top), 60);
  return top;
}

// 空の項目（null・空の文字・false・空の並び）を省く。遺物は中の空きも省く（アプリの parseShare が同じ形に戻す）
function slim_(o) {
  const none = x => x === null || x === '' || x === false || (Array.isArray(x) && x.every(y => y === null || y === ''));
  const out = {};
  Object.keys(o).forEach(k => { const x = o[k];
    if ((k === 'normal' || k === 'deep') && Array.isArray(x)) { if (x.some(Boolean)) out[k] = x.map(r => (r && typeof r === 'object' ? slim_(r) : null)); return; }
    if (!none(x)) out[k] = x; });
  return out;
}
// 大きい答え（100KBを超えるもの）の作り置き：縮めてから、90KBずつに分けて置く。置けない・読めないときは作り直すだけ
function bigPut_(key, text, sec) {
  try {
    const b64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(text, 'text/plain')).getBytes()), stamp = String(Date.now()), put = {}, size = 90000;
    let n = 0; for (let i = 0; i < b64.length; i += size) put[key + ':' + stamp + ':' + n++] = b64.slice(i, i + size);
    const cache = CacheService.getScriptCache(); cache.putAll(put, sec); cache.put(key, stamp + ',' + n, sec - 5);
  } catch (err) { /* 作り置きできなくても答えは返す */ }
}
function bigGet_(key) {
  try {
    const cache = CacheService.getScriptCache(), meta = cache.get(key); if (!meta) return null;
    const [stamp, n] = meta.split(','), keys = []; for (let i = 0; i < Number(n); i++) keys.push(key + ':' + stamp + ':' + i);
    const got = cache.getAll(keys), parts = keys.map(k => got[k]); if (parts.some(x => !x)) return null;
    return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(parts.join('')), 'application/x-gzip')).getDataAsString('UTF-8');
  } catch (err) { return null; }
}

// みんなに公開されたビルド（新しい順に最大300件。2分ごとに読み直す）
// all＝true（?type=builds&all=1。12/23）：全部のビルドを、空の項目を省いた短い形で返す（{ ok, v: 2, builds: [{ i: presetId, t: updatedAt, d: 中身, r: リアクション, n: 管理人のネタ指定, s: 出撃数（数えられないビルドにはない） }] }）
// 前は新しい300件だけで、12/23 の時点で古い分が見られなかった（表は486行。同じビルドを2台の端末から送った分を除くと460件）。前のアプリのために、all なしの形も残す
function builds_(all) {
  const cache = CacheService.getScriptCache();
  const big = all ? bigGet_('builds2') : null;
  if (big) return ContentService.createTextOutput(big).setMimeType(ContentService.MimeType.JSON);
  const hit = all ? null : cache.get('builds');
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  const sh = sheet_('builds', BUILD_COLS);
  const values = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, BUILD_COLS.length).getDisplayValues() : [];
  // リアクションの数（前の「いいね」(1) は like に入れる。「よくないね」(-1) はもう数えない）。古いアプリのために likes・dislikes も残す
  const vs = sheet_('votes', VOTE_COLS);
  const votes = vs.getLastRow() > 1 ? vs.getRange(2, 1, vs.getLastRow() - 1, 3).getDisplayValues() : [];
  const tally = {}, seenVote = {};
  votes.forEach(v => { const t = tally[v[1]] || (tally[v[1]] = { likes: 0, dislikes: 0, reactions: {} });
    const r0 = v[2] === '1' ? 'like' : v[2].indexOf('r:') === 0 ? v[2].slice(2) : '', r = REACT_AS[r0] || r0;
    if (v[2] === '-1') t.dislikes++;
    const one = v[0].split('/')[0] + '/' + v[1] + '/' + r; if (r && seenVote[one]) return; seenVote[one] = 1;  // 1人が前の「いいね」と「強そう」の両方を付けていても、「いいね」は1つ
    if (r && REACTIONS.indexOf(r) >= 0) { t.reactions[r] = (t.reactions[r] || 0) + 1; if (r === 'like') t.likes++; } });
  // 定型文コメントの数（同じ文はまとめて数える。多い順に12個まで）
  const cs = sheet_('comments', COMMENT_COLS);
  const cm = {};
  // 列：B=presetId, C=t, D=w, F=c, G=t2, H=w2（前の行は F〜H が空＝1文だけ）
  (cs.getLastRow() > 1 ? cs.getRange(2, 1, cs.getLastRow() - 1, 8).getDisplayValues() : []).forEach(v => { const m = cm[v[1]] || (cm[v[1]] = {});
    const c = v[5] === '' ? -1 : Number(v[5]); const k = [v[2], v[3], c, c >= 0 ? v[6] : -1, c >= 0 ? v[7] : -1].join('/'); m[k] = (m[k] || 0) + 1; });
  // 返す形：[t, w, 数, c, t2, w2]（c が -1 なら1文だけ）
  const commentsOf = id => Object.keys(cm[id] || {}).map(k => { const x = k.split('/').map(Number); return [x[0], x[1], cm[id][k], x[2], x[3], x[4]]; }).sort((a, b) => b[2] - a[2]).slice(0, 12);
  const bans = banned_(), netaFix = adminNeta_();
  // 管理人のネタ指定があるビルドは、中身（data）の neta を書き換えて返す
  const fixNeta = (id, data) => { if (!(id in netaFix)) return data; try { const o = JSON.parse(data); o.neta = netaFix[id]; return JSON.stringify(o); } catch (err) { return data; } };
  const list = values.filter(v => v[0] && !ngHit_(v[4]) && !bans[v[1]]).map(v => ({ presetId: v[1], updatedAt: v[2], charId: v[3], name: v[4], data: fixNeta(v[1], v[5]), adminNeta: v[1] in netaFix, ...(tally[v[1]] || { likes: 0, dislikes: 0, reactions: {} }), comments: commentsOf(v[1]) }))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, all ? 5000 : 300);
  if (all) {
    const cnt = sortiesNow_();
    const slim = list.map(b => { let d, sig = ''; try { const raw = JSON.parse(b.data); sig = sigOfBuild_(raw); d = slim_(raw); } catch (err) { return null; }
      const o = { i: b.presetId, t: b.updatedAt, d: d }; if (Object.keys(b.reactions).length) o.r = b.reactions; if (b.adminNeta) o.n = 1; if (cnt && sig) o.s = cnt[sig] || 0; return o; }).filter(Boolean);
    const text2 = JSON.stringify({ ok: true, v: 2, builds: slim });
    bigPut_('builds2', text2, 300);
    return ContentService.createTextOutput(text2).setMimeType(ContentService.MimeType.JSON);
  }
  const text = JSON.stringify({ ok: true, builds: list });
  try { cache.put('builds', text, 120); } catch (err) { /* 大きすぎるときは作り置きしない */ }
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}
