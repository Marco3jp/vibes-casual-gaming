// 3台のスロットの仕様。絵柄・配当・ペイライン・ボーナス・物語を手で書き、リールの並びは tools/gen.ts が
// 狙いの払い戻し率（RTP）と当たる確率になるよう作る（gen.ts）。結果は src/data/slots.json
export type MachineId = "picnic" | "deep" | "comet";

/**
 * normal：ラインにそろうと配当
 * wild：normal の代わりになる
 * scatter：どこに出ても数える。数に応じて総BETの倍率で配当し、フリースピンに入る
 * letter：どこに出ても数える。物語の章を進める
 */
export type SymKind = "normal" | "wild" | "scatter" | "letter";

export interface SymSpec {
  id: string;
  name: string;
  glyph: string;
  /** 図形の複雑さ（1〜5）。配当が高いほど上げる */
  tier: number;
  hue: number;
  kind: SymKind;
  /** normal と wild はラインに左から並んだ数→1ラインのBETの倍率。scatter は出た数→総BETの倍率 */
  pays?: Record<number, number>;
  /** normal の初めの割合。生成ツールはここから並びを動かす */
  weight?: number;
  /** normal 以外の、リールごとの数。生成ツールは動かさない */
  fixed?: number[];
}

export interface ChapterSpec {
  title: string;
  scene: string;
  hue: number;
  /** 章を抜けるのに要る配達ポイント */
  need: number;
  /** 1周目だけ、章を抜けたときにもらえるジェム */
  gems: number;
  text: string;
}

export interface FreeSpinSpec {
  /** scatter がこの数以上出たら入る */
  trigger: number;
  spins: number;
  /** フリースピン中の配当の倍率 */
  mul: number;
  /** フリースピン中に trigger 以上出たら足す回数 */
  retrigger: number;
  /** ふつうの回転で出た scatter を貯めるゲージ。満タンでもフリースピンに入る */
  gauge: number;
}

export interface StorySpec {
  /** 毎回の BET のうち、章の宝箱に貯まる割合 */
  potRate: number;
  /** 1回転で進む配達ポイント */
  perSpin: number;
  /** letter 1つで進む配達ポイント */
  perLetter: number;
  chapters: ChapterSpec[];
}

export interface MachineSpec {
  id: MachineId;
  name: string;
  tagline: string;
  /** 荒さ。1回ごとの収支のばらつき */
  vol: "低" | "中" | "高";
  /** 台の色。看板・枠・背景に使う */
  hue: number;
  reels: number;
  rows: number;
  stripLen: number;
  /** 各ラインで、リールごとに何段目を見るか */
  lines: number[][];
  symbols: SymSpec[];
  /** 払い戻し率（フリースピン・宝箱を含む全体）と、ふつうの回転で何か当たる確率 */
  target: { rtp: number; hit: number };
  freeSpins?: FreeSpinSpec;
  story?: StorySpec;
  /** 当たり方の説明。ロビーとwikiに出す */
  howto: string;
}

const LINES_3 = [
  [1, 1, 1],
  [0, 0, 0],
  [2, 2, 2],
  [0, 1, 2],
  [2, 1, 0],
];

const LINES_5 = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
];

const PICNIC: MachineSpec = {
  id: "picnic",
  name: "フルーツピクニック",
  tagline: "小さな当たりがどんどん出る、のんびり遊べる台",
  vol: "低",
  hue: 130,
  reels: 3,
  rows: 3,
  stripLen: 30,
  lines: LINES_3,
  howto: "5本のラインに同じ果物が3つそろうと当たり。🍒は左から2つでも当たる。🧺は真ん中のリールにだけ出て、どの果物の代わりにもなる",
  target: { rtp: 0.95, hit: 0.4 },
  symbols: [
    { id: "cherry", name: "さくらんぼ", glyph: "🍒", tier: 1, hue: 350, kind: "normal", pays: { 2: 2, 3: 10 }, weight: 10 },
    { id: "lemon", name: "レモン", glyph: "🍋", tier: 1, hue: 55, kind: "normal", pays: { 3: 10 }, weight: 9 },
    { id: "orange", name: "オレンジ", glyph: "🍊", tier: 2, hue: 30, kind: "normal", pays: { 3: 15 }, weight: 8 },
    { id: "grape", name: "ぶどう", glyph: "🍇", tier: 2, hue: 280, kind: "normal", pays: { 3: 25 }, weight: 6 },
    { id: "melon", name: "すいか", glyph: "🍉", tier: 3, hue: 130, kind: "normal", pays: { 3: 50 }, weight: 4 },
    { id: "cake", name: "カップケーキ", glyph: "🧁", tier: 4, hue: 320, kind: "normal", pays: { 3: 100 }, weight: 2.5 },
    { id: "rainbow", name: "にじ", glyph: "🌈", tier: 5, hue: 200, kind: "normal", pays: { 3: 250 }, weight: 1.5 },
    { id: "basket", name: "バスケット", glyph: "🧺", tier: 3, hue: 40, kind: "wild", fixed: [0, 3, 0] },
  ],
};

const DEEP: MachineSpec = {
  id: "deep",
  name: "深海トレジャー",
  tagline: "めったに当たらないが、フリースピンで一気に増える台",
  vol: "高",
  hue: 215,
  reels: 5,
  rows: 3,
  stripLen: 40,
  lines: LINES_5,
  howto: "10本のラインに、左から3つ以上同じ生き物が並ぶと当たり。🔱は真ん中の3本のリールに出て、どの生き物の代わりにもなる。🦪はどこに出ても数え、3つ以上でフリースピン。ふつうの回転で出た🦪は真珠ゲージに貯まり、満タンでもフリースピンに入る",
  target: { rtp: 0.94, hit: 0.2 },
  symbols: [
    { id: "shell", name: "まき貝", glyph: "🐚", tier: 1, hue: 20, kind: "normal", pays: { 3: 10, 4: 40, 5: 120 }, weight: 10 },
    { id: "shrimp", name: "えび", glyph: "🦐", tier: 1, hue: 15, kind: "normal", pays: { 3: 10, 4: 40, 5: 120 }, weight: 10 },
    { id: "fish", name: "熱帯魚", glyph: "🐠", tier: 1, hue: 45, kind: "normal", pays: { 3: 15, 4: 50, 5: 150 }, weight: 9 },
    { id: "puffer", name: "ふぐ", glyph: "🐡", tier: 2, hue: 60, kind: "normal", pays: { 3: 20, 4: 60, 5: 200 }, weight: 8 },
    { id: "crab", name: "かに", glyph: "🦀", tier: 2, hue: 10, kind: "normal", pays: { 3: 30, 4: 100, 5: 300 }, weight: 7 },
    { id: "turtle", name: "うみがめ", glyph: "🐢", tier: 3, hue: 140, kind: "normal", pays: { 3: 40, 4: 150, 5: 500 }, weight: 6 },
    { id: "octo", name: "たこ", glyph: "🐙", tier: 3, hue: 300, kind: "normal", pays: { 3: 60, 4: 200, 5: 800 }, weight: 5 },
    { id: "shark", name: "さめ", glyph: "🦈", tier: 4, hue: 205, kind: "normal", pays: { 3: 100, 4: 400, 5: 2000 }, weight: 3 },
    { id: "whale", name: "くじら", glyph: "🐋", tier: 5, hue: 220, kind: "normal", pays: { 3: 200, 4: 1000, 5: 5000 }, weight: 1.5 },
    { id: "trident", name: "三叉のほこ", glyph: "🔱", tier: 4, hue: 50, kind: "wild", fixed: [0, 1, 1, 1, 0] },
    { id: "oyster", name: "真珠貝", glyph: "🦪", tier: 4, hue: 180, kind: "scatter", pays: { 3: 2, 4: 10, 5: 50 }, fixed: [1, 1, 1, 1, 1] },
  ],
  freeSpins: { trigger: 3, spins: 10, mul: 5, retrigger: 5, gauge: 75 },
};

const COMET: MachineSpec = {
  id: "comet",
  name: "ほうき星の郵便屋",
  tagline: "回すほど手紙が届き、物語が進む台。章の終わりに宝箱が開く",
  vol: "中",
  hue: 265,
  reels: 3,
  rows: 3,
  stripLen: 32,
  lines: LINES_3,
  howto: "5本のラインに同じ絵柄が3つそろうと当たり。📮は真ん中のリールにだけ出て、どの絵柄の代わりにもなる。1回まわすごとに配達ポイントが1、✉️が1つ出るごとに1進み、章の終わりで宝箱が開く。宝箱には毎回のBETの一部が貯まっていく",
  target: { rtp: 0.94, hit: 0.28 },
  symbols: [
    { id: "moon", name: "三日月", glyph: "🌙", tier: 1, hue: 55, kind: "normal", pays: { 3: 8 }, weight: 10 },
    { id: "star", name: "星", glyph: "⭐", tier: 1, hue: 48, kind: "normal", pays: { 3: 12 }, weight: 9 },
    { id: "planet", name: "惑星", glyph: "🪐", tier: 2, hue: 30, kind: "normal", pays: { 3: 25 }, weight: 7 },
    { id: "owl", name: "ふくろう", glyph: "🦉", tier: 3, hue: 100, kind: "normal", pays: { 3: 50 }, weight: 4 },
    { id: "scope", name: "望遠鏡", glyph: "🔭", tier: 4, hue: 260, kind: "normal", pays: { 3: 100 }, weight: 2.5 },
    { id: "comet", name: "ほうき星", glyph: "☄️", tier: 5, hue: 20, kind: "normal", pays: { 3: 250 }, weight: 1.5 },
    { id: "post", name: "ポスト", glyph: "📮", tier: 3, hue: 0, kind: "wild", fixed: [0, 2, 0] },
    { id: "letter", name: "手紙", glyph: "✉️", tier: 2, hue: 200, kind: "letter", fixed: [3, 3, 3] },
  ],
  story: {
    potRate: 0.12,
    perSpin: 1,
    perLetter: 1,
    chapters: [
      { title: "見習いの初仕事", scene: "🏘️", hue: 230, need: 200, gems: 30, text: "町の屋根の上で、見習い郵便屋のルカは最初の手紙を受け取った。宛先は「月の灯台守さま」。ほうき星にまたがって、夜空へ飛び立つ。" },
      { title: "雲の港", scene: "☁️", hue: 200, need: 250, gems: 30, text: "雲の港では、渡り鳥たちが荷物を積み替えていた。ルカは迷子の小包を見つけ、持ち主の雲くじらを探して港じゅうを飛び回る。" },
      { title: "月の灯台", scene: "🗼", hue: 260, need: 300, gems: 40, text: "灯台守は手紙を読むと、灯りを強くした。「この光が届く先に、まだ手紙を待つ人がいる」。光の先に、次の行き先が見えた。" },
      { title: "星くずの砂漠", scene: "🏜️", hue: 40, need: 350, gems: 40, text: "星くずの積もる砂漠で、ほうき星の尾が弱くなった。ルカは隊商に手紙を届け、そのお礼に尾を磨く星の油を分けてもらう。" },
      { title: "凍った彗星", scene: "🧊", hue: 190, need: 400, gems: 50, text: "凍った彗星の中に、百年前の郵便袋が閉じこめられていた。ルカは氷を少しずつ溶かし、消えかけた宛先を一通ずつ読み解く。" },
      { title: "輪の上の村", scene: "🪐", hue: 300, need: 450, gems: 50, text: "惑星の輪の上に並ぶ小さな村。百年前の手紙の宛先は、村の最長老だった。手紙を開いた長老は、若いころの友だちの名前をつぶやいた。" },
      { title: "迷子のふくろう", scene: "🌲", hue: 140, need: 520, gems: 60, text: "夜の森で、配達を手伝ってくれたふくろうのモカがはぐれてしまった。ルカは森じゅうの木に手紙を結び、モカの名前を呼び続ける。" },
      { title: "夜明けの手紙", scene: "🌅", hue: 20, need: 600, gems: 100, text: "最後の一通の宛先は、ルカ自身だった。差出人は町の郵便局長。「一人前の郵便屋になったきみへ」。東の空が白み、ほうき星は家路につく。" },
    ],
  },
};

export const MACHINE_SPECS: MachineSpec[] = [PICNIC, DEEP, COMET];

export function machineSpec(id: MachineId): MachineSpec {
  return MACHINE_SPECS.find((m) => m.id === id)!;
}
