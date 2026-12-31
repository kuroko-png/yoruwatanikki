// 島の間取り：部屋の置き場所・歩けない所・場所の名前と範囲。座標は島ぜんぶでひとつ（円卓のまん中が 0,0。北＝-z、西＝-x）
'use strict';
const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
// ── 向き：床の座標（x・高さ・z）と画面の座標。北＝-z（右奥）、西＝-x（左奥） ──
const RT = [.813878, 0, -.581035], UP = [-.257946, .896052, -.361317], FW = [-.520638, -.443948, -.729282], CAM = Math.atan2(Math.cos(.62), Math.sin(.62));
const dot = (x, y, z, v) => x * v[0] + y * v[1] + z * v[2];
const SEAT = [30, 90, 150, 210, 270, 330].map(a => { const t = CAM + a * Math.PI / 180; return { x: 1.95 * Math.cos(t), z: 1.95 * Math.sin(t), t }; }); // 円卓のまわりの6つの席
// 絵のある部屋。o＝まん中の位置、w / n＝西と北の壁の戸口 [位置, 幅の半分]（なければ省く）。C＝丸い物 [x,z,半径]、B＝四角い物 [x,z,横の半分,奥の半分]（部屋のまん中から見た位置。新しい4部屋は walk.js に入っている）
const NOP = [0, 9], ROOM = {
  entaku: { o: [0, 0], w: [0, .26], n: [0, .26], cut: [[0, .40], [0, .40]],
    C: [[0, 0, 1.40], /* 椅子は、通りぬけられる（12/31 管理人） */ [-2.80, -.86, .15], [2.72, -2.62, .36], [-2.72, -2.72, .34], [-2.70, 2.98, .34], [-1.80, -2.42, .10], [1.78, -2.55, .10], [-2.66, 1.55, .10]],
    B: [[1.33, -2.66, .30, .30], [-1.33, -2.66, .30, .30], [-2.66, 2.12, .30, .30], [-2.70, -1.72, .24, .52]] },
  shoko: { o: [-6.5, 0], w: [0, .26], cut: [[0, .40], 0],
    C: [[2.18, -1.72, .36], [-1.62, 2.56, .26], [-2.32, -.86, .17], [-1.98, -1.14, .15], [2.74, -2.36, .17], [1.72, .92, .16], [2.10, 1.16, .19], [2.70, 2.60, .16], [-1.12, -2.30, .16], [-2.62, 2.98, .16], [-1.62, -2.36, .16], [1.96, 2.62, .20], [-2.54, .80, .16], [1.62, -2.40, .16], [2.92, -2.95, .30], [-2.34, -1.98, .12], [3.16, -.80, .20], [3.16, .80, .20], [2.98, 3.24, .26]],
    B: [[-1.62, -2.80, 1.06, .20], [1.72, -2.80, 1.40, .20], [-2.80, -1.98, .20, .90], [-2.80, 2.18, .20, .84], [.92, -2.34, .22, .24], [-1.96, 1.98, .52, .38]] },
  shokudo: { o: [-13, .72], n: [.95, .55], cut: [0, [.95, 1.35]],
    C: [[-.88, 1.82, .27], [.28, 1.82, .27], [1.44, 1.82, .27], [-.88, .38, .27], [.28, .38, .27], [1.98, -1.60, .36], [-2.42, -2.42, .34], [-.26, -2.66, .32], [2.30, -2.72, .36], [2.90, -2.30, .28], [-2.60, 2.30, .20], [3.16, -1.50, .20], [3.16, .06, .20]],
    B: [[-2.74, .10, .28, 1.12], [.28, 1.10, 1.86, .48], [-1.62, -2.56, .30, .26]] },
  teien: { o: [-12.6, -5.78], w: [-1.05, .50], cut: [0, 0],
    C: [[-2.62, -2.55, .24], [-2.86, .92, .20], [.52, -2.86, .22], [-2.95, -.28, .30], [-2.72, 2.42, .40], [-2.30, 2.86, .25], [2.92, 1.92, .36], [2.62, 2.46, .22], [-2.95, -1.72, .30], [-2.10, -2.10, .20], [2.12, -2.08, .32], [1.72, -1.42, .19], [-.32, 3.16, .20], [1.42, 3.16, .20]],
    B: [[2.76, -1.40, .28, .20]] },
  // 2マスの部屋（書庫・着替え室）は、南のマスを「2」の名前で持つ。NOP＝北の壁がなく、北のマスとつながっている
  shoko2: { o: [-6.5, 6.5], cut: [0, NOP] }, reihai: { o: [-6.5, 13], cut: [0, [0, .40]] },
  journal: { o: [6.5, 0], cut: [[0, .40], 0] }, chosei: { o: [6.5, 6.5], cut: [0, [0, .40]] }, hikae: { o: [6.5, 13], cut: [0, [0, .40]] },
  kigae: { o: [13, 0], cut: [[0, .40], [.90, .62]] }, kigae2: { o: [13, 6.5], cut: [0, NOP] },
};
const OG = ROOM.teien.o, PLOT = [[-1.42, .15], [-.34, .12], [1.76, .10], [-1.42, 1.42], [-.34, 1.52], [1.76, 1.40]].map(p => [p[0] + OG[0], p[1] + OG[1]]); // 庭園の、石で囲んだ土（道の両わきの草の上。絵は mk28.py と同じ場所に）
// 場所：B＝範囲 [x0,x1,z0,z1]、g＝いっしょに開く先（省くと自分）、in＝建物の中、hello＝はじめて入った時の一言、at＝島ぜんぶを見る時に名前を出す所
const AREA = {
  entaku: { name: '円卓の間', in: 1, B: [[-3.25, 3.25, -3.25, 3.40]] },
  shoko: { name: '書庫', in: 1, B: [[-9.75, -3.25, -3.40, 9.75]], hello: '書庫。ここにはまだ、色がない' },
  shokudo: { name: '食堂', in: 1, B: [[-16.45, -9.75, -2.53, 4.20]], hello: '食堂。くずれた壁のむこうが、庭園' },
  teien: { name: '庭園', B: [[-16.05, -9.25, -9.20, -2.53]], hello: '庭園。水をやって歩くと、色がもどる' },
  mori: { name: '森', B: [[-31.5, -16.05, -16.5, 3.80], [-16.05, -12.6, -14.5, -9.20]], hello: '森。木の葉が、さわさわと鳴っている', at: [-23.4, -7] },
  kita: { name: '北の廊下', g: 'oka', B: [[-2.05, 2.05, -12.5, -3.25]], hello: '北の廊下。この先に、出撃の丘がある', at: [0, -9.6] },
  // 庭園と丘・庭園や森と浜辺・訓練場と浜辺は、つながっていない（12/31 管理人）。naka（かまどの庭）は、庭園の東の低い壁から入る（1/1 管理人「追跡者のジャーナルでピタパン焼くところ」）。北の廊下・丘・森とは、つながっていない。nishi は大講堂を出て左の壁に、higashi は岬の手前の壁に、通り道をあけた（12/31 夜 管理人）
  naka: { name: 'かまどの庭', g: 'teien', late: 1, hello: 'かまどの庭。香ばしいにおいが、のこっている', B: [[-9.25, -2.05, -14.2, -3.40], [-12.6, -9.25, -14.2, -9.20]], at: [-6.1, -9.9] },
  oka: { name: '出撃の丘', B: [[-7, 6.8, -27, -14.2], [-2.05, 1.6, -14.2, -12.5], [-7, -2.05, -14.5, -14.2]], hello: '出撃の丘。海が、よく見える', at: [0, -19.5] },
  hall: { name: '大講堂', g: 'hama', in: 1, B: [[-3.25, 3.25, 3.40, 18.9]], hello: '大講堂。くずれた屋根から、光がさしている' },
  michi: { name: '海ぞいの道', g: 'hama', B: [[-3.70, 16.62, 18.9, 23.9], [3.25, 16.62, 16.5, 18.9]], at: 0 },
  nishi: { name: '西の草地', g: 'hama', B: [[-25, -3.70, 16.5, 24.5], [-3.70, -3.25, 16.5, 18.9], [-25, -9.92, 3.80, 16.5]], hello: '西の草地。木のあいだを、海風が通る', at: [-10.9, 7.4] },
  hama: { name: '浜辺', B: [[-6, 16.62, 23.9, 35.5], [16.62, 24, 24.7, 35.5]], hello: '浜辺。いろいろな物が、流れついている', at: [8, 28.9] },
  misaki: { name: '岬', B: [[16.62, 23, 17.2, 24.7]], hello: '岬。風が、よく通る' },
  kunren: { name: '訓練場', B: [[2.05, 6.8, -14.2, -3.40], [1.6, 2.05, -14.2, -12.5], [6.8, 21.5, -17, -3.40]], hello: '訓練場。巻藁が、ほどけている', at: [11.5, -8.4] },
  higashi: { name: '東の草地', g: 'hama', B: [[9.95, 16.62, 10.1, 16.95], [16.62, 22, -3.20, 17.2]], hello: '東の草地。がけの上まで、波の音がとどく', at: [18.6, 8.4] },
  kigae: { name: '着替え室', in: 1, B: [[9.75, 16.62, -3.40, 10.1]], hello: '着替え室。衣が、ちらばっている' },
  journal: { name: 'ジャーナル', g: 'hikae', in: 1, B: [[3.25, 9.75, -3.40, 3.25]], hello: 'ジャーナル。ろうそくが、いっぱい', at: [8.3, -1.2] },
  chosei: { name: '調整部屋', g: 'hikae', in: 1, B: [[3.25, 9.75, 3.25, 9.75]], hello: '調整部屋。作りかけの、人形の腕がある', at: [7.6, 6.1] },
  hikae: { name: '控え室', in: 1, B: [[3.25, 9.95, 9.75, 16.5]], hello: '控え室。高い本棚と、寝台がひとつ' },
  reihai: { name: '礼拝堂', in: 1, B: [[-9.92, -3.25, 9.75, 16.5]], hello: '礼拝堂。だれかが祈っていた、あとがある' },
};
for (const k in AREA) { const a = AREA[k]; a.g ||= k; if (a.at === undefined) { const b = a.B[0]; a.at = [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2]; } }
const areaAt = (x, z, pad = 0) => { for (const k in AREA) for (const b of AREA[k].B) if (x >= b[0] + pad && x <= b[1] - pad && z >= b[2] + pad && z <= b[3] - pad) return k; return null; };
// 手入れする順。ひとつ終わると、WHO の番号の夜渡りが円卓に来て、次の場所を頼み、そのまま出撃する。手入れして椅子を直すと、帰ってきて話をしてくれる（12/31 管理人。学者と葬儀屋は最後）
// はじめの頼みは、追跡者のお線香（senko。場所ではなく、円卓の祭壇）。そのあと巫女が水差しをくれて、執行者が庭園を頼む。どの夜渡りも、自分のいる場所を頼む（12/31 夜 管理人）。だれもいない訓練場と森は、巫女が頼む（BY が 0。出撃はしない）
const CHAIN = ['senko', 'teien', 'shokudo', 'oka', 'hama', 'kunren', 'misaki', 'mori', 'kigae', 'hikae', 'shoko', 'reihai'], ORDER = [1, 8, 5, 2, 6, 3, 4, 7, 9, 10],
  ASK = { 1: 'senko', 8: 'teien', 5: 'shokudo', 2: 'oka', 6: 'hama', 3: 'misaki', 4: 'kigae', 7: 'hikae', 9: 'shoko', 10: 'reihai' }, BY = Object.fromEntries(CHAIN.map(g => [g, +(Object.keys(ASK).find(k => ASK[k] === g) || 0)]));
const nameOf = g => g === 'senko' ? 'お線香' : AREA[g].name;
const EASEL = [OG[0] + 1.72, OG[1] - 1.42, -58.8]; // 庭園の画架の前の腰かけ（執行者の席）と、すわっている向き
const TILES = ["s00", "s01", "s02", "s03", "s10", "s11", "s12", "s13", "s14", "s1n", "s20", "s21", "s22", "s23", "s24", "s30", "s31", "s32", "s33", "s34", "s40", "s41", "s42", "s43", "s50", "s51", "s52"]; // 外の絵のある所（海だけの所はない）
// 何か描いてあるます（たて16×よこ20。masu.py で作る）：何も無い所は、描かずにとばす
const MASU = {chosei: 'fc000780 80fff007 fffe7fff ffffffff ffffffff ffffffff ffffffff ffffffff e01fffc7 3f0007f', entaku: 'fc000780 80fff007 fffe7fff ffffffff ffffffff ffffffff ffffffff ffffffff e01fffc7 3f0007f', hikae: 'fe000780 c0fff007 fffe7fff ffffffff ffffffff ffffffff ffffffff ffffffff e01fffc7 3f0007f', journal: 'fc000780 80fff007 fffe7fff ffffffff ffffffff ffffffff ffffffff ffffffff e01fffc7 3f0007f', kigae2: 'fe0fff80 cffff0ff fffeffff ffffffff ffffffff ffffffff ffffffff ffffffff e01fffc3 3f0007f', kigae: 'fe000380 c07ff001 ffff3fff ff7ffff7 ffffffff ffffffff ffffffff ffffffff ff1ffff7 1fff07f', reihai: 'fe000780 c0fff007 fffe7fff ffffffff ffffffff ffffffff ffffffff ffffffff e01fffc7 3f0007f', s00: 'f0000 ff800f8 ff80ffc0 e0fffc0f ffff0fff ffeffffc effffeff ffffffff ffffffff ffffffff', s01: 'ffffffff efffffff fffcffff f8ffff8f ffff8fff ff8ffff8 8ffff8ff fff8ffff f8ffff8f ffff8fff', s02: 'fe0ffff0 fffc0ff ffc0fffc c0fffc0f fffc0fff f80fffc0 fff00ff f000ffc0 fe000f fff80fff', s03: 'fe0fffe0 fffc0ff ffc0fffc 80fffc0f ffe00fff ffc00 fe000ff e000 0 0', s10: 'e300003 f00fff00 ffff0fff fffffff7 ffffffff ffffffff ffffffff ffffffff ffffffff 1ffff3ff', s11: 'fff3ffff f33fff3f ff9f03ff ffcffffc c7fffc7f ffff7fff f01ffff7 1fff00ff 3fed83fc e3c5ffc0', s12: '7f9ffdf7 fff7ffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff', s13: 'ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff fffeffff c0ffff0f ff800fff', s14: 'f0000 0 0 0 0 0 0 0 0 0', s1n: '0 0 0 0 0 0 0 0 0 1000', s20: '0 0 0 1f000010 3f000 3f0003f f0007f00 3fff038f 8efffff0 fff80fff', s21: 'fc0ffe00 ffffffff fff3ffff 3fffc3f de003ff8 ffff7be1 fe07fef1 7fffc1ff fffffff2 ffffffff', s22: 'ffffffff ffffffff 3fff1bff ff07fff0 f7e7f37f ffffefff ffffffff ffffffff ffffffff ffffffff', s23: 'ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff', s24: 'ffcfffff 7fe00ff 0 0 0 0 0 0 0 0', s30: '0 0 0 0 c0000000 f0000 fc000f8 ffe0fff0 ffffffff ffffffff', s31: 'ffffffff ffffffff ffffffff ffffffff ffffffff feffffff 3fff87ff e000ff10 e7b01c7f ff9c38b1', s32: 'ffe01 7000008 73e0f81c f067de0c 63ffc67d fffe7fff ffffffff ffffffff ffffffff ffffffff', s33: 'ffffffff ffffffff ffffffff ffffffff 3ffff7ff fff1ffff f0ffff1f 7fff0fff ff07fff0 3fff03f', s34: 'ff00fff 0 0 0 0 0 0 0 0 0', s40: '0 0 fe800000 ffffffc3 ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff', s41: 'ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff ffffffff f3ffffff ffe0ffff', s42: 'fe0fdffc fffc0ff ffcffffc fcffffef ffffcfff ffffffff ffffffff ffffffff ff07fff7 7ff00f', s43: '7f003ff f0007f00 70001 10 0 0 0 0 0 0', s50: '0 0 0 7000010 7000 700007 70000700 70000 7000070 7000', s51: '700007 f0000100 3f0000 ff001ff0 1fff007 fff0ffff f1ffff1f ffff1fff ff1ffff1 1ffff1ff', s52: 'fff1ffff f0ffff1f 1fff01ff ff007ff0 ff003 f0007f 300 0 0 0', shoko2: 'fe0fff80 cffff0ff fffeffff ffffffff ffffffff ffffffff ffffffff ffffffff e01fffc3 3f0007f', shoko: 'fc000780 80fff007 fffe7fff ffffffff ffffffff ffffffff ffffffff ffffffff ff1ffff7 3fff07f', shokudo: 'fe000380 803ff001 3ffe73ff fff3ffff ffffff3f ffffffff ffffffff ffffffff e01fffc7 3f0007f', teien: '78000300 80f78006 ff3c7ff9 fcfffbcf ffff8fff fffffffc ffffffff ffffffff e01fffc7 3f0007f'};
