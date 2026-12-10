// ほしくず菓子店の手で書く仕様と決まり。表（src/data/merge.json）は gen.ts がここから作る。
// ゲームの画面・生成ツール・ボット・攻略wikiのどこからでも読めるよう、DOM と store.ts を読み込まない
import { GEM, type Reward } from "../../core/items";
import { MG } from "./items";

const r = (item: string, n: number): Reward => ({ item, n });

export const BOARD_W = 7;
export const BOARD_H = 8;
const at = (x: number, y: number) => y * BOARD_W + x;

/** 系統。tiers は1段目から順に [絵文字, 名前] */
export interface ChainSpec {
  id: string;
  name: string;
  hue: number;
  tiers: [string, string][];
}

export interface GenSpec {
  id: string;
  name: string;
  glyph: string;
  chain: string;
  /** 工房レベルがここに届くと使える。イベントの生成器は 1 */
  unlock: number;
  at: number;
}

/** 注文の段の重み。from は工房レベル（イベントはそのイベントで届けた注文の数）。two は2品の注文になる確率 */
export interface BandSpec {
  from: number;
  tiers: Record<number, number>;
  two: number;
}

export interface MapSpec {
  id: string;
  chains: ChainSpec[];
  gens: GenSpec[];
  start: { c: string; t: number; at: number }[];
  bands: BandSpec[];
}

export interface EventSpec extends MapSpec {
  name: string;
  icon: string;
  hue: number;
}

export const CORE: MapSpec = {
  id: "core",
  chains: [
    { id: "fruit", name: "くだもの", hue: 350, tiers: [["🫐", "ブルーベリー"], ["🍒", "さくらんぼ"], ["🍓", "いちご"], ["🍊", "みかん"], ["🍑", "もも"], ["🍍", "パイナップル"], ["🍈", "メロン"], ["🌟", "ほしの実"]] },
    { id: "bake", name: "焼き菓子", hue: 35, tiers: [["🌾", "小麦"], ["🍞", "食パン"], ["🥐", "クロワッサン"], ["🍪", "クッキー"], ["🧁", "カップケーキ"], ["🥧", "パイ"], ["🍰", "ショートケーキ"], ["🎂", "ホールケーキ"]] },
    { id: "drink", name: "飲みもの", hue: 200, tiers: [["💧", "しずく"], ["🍵", "おちゃ"], ["☕", "コーヒー"], ["🥛", "ミルク"], ["🧋", "ミルクティー"], ["🥤", "シェイク"], ["🍹", "トロピカルドリンク"], ["🌈", "にじいろソーダ"]] },
  ],
  gens: [
    { id: "basket", name: "果樹のかご", glyph: "🧺", chain: "fruit", unlock: 1, at: at(1, 7) },
    { id: "oven", name: "石窯", glyph: "🔥", chain: "bake", unlock: 1, at: at(3, 7) },
    { id: "pot", name: "ティーポット", glyph: "🫖", chain: "drink", unlock: 4, at: at(5, 7) },
  ],
  start: [
    { c: "fruit", t: 1, at: at(1, 6) },
    { c: "fruit", t: 1, at: at(2, 6) },
    { c: "bake", t: 1, at: at(3, 6) },
    { c: "bake", t: 2, at: at(4, 6) },
  ],
  bands: [
    { from: 1, tiers: { 2: 2, 3: 3, 4: 2 }, two: 0 },
    { from: 3, tiers: { 2: 1, 3: 3, 4: 3, 5: 1 }, two: 0.25 },
    { from: 6, tiers: { 3: 2, 4: 4, 5: 3, 6: 0.6 }, two: 0.3 },
    { from: 10, tiers: { 3: 1, 4: 3, 5: 4, 6: 1.5, 7: 0.3 }, two: 0.35 },
  ],
};

const EVENT_BANDS: BandSpec[] = [
  { from: 0, tiers: { 2: 2, 3: 3, 4: 2 }, two: 0 },
  { from: 6, tiers: { 2: 1, 3: 3, 4: 3, 5: 1 }, two: 0.3 },
  { from: 20, tiers: { 3: 2, 4: 4, 5: 3, 6: 0.6 }, two: 0.35 },
];
const EVENT_GEN_AT = [at(2, 7), at(4, 7)];
const eventStart = (a: string, b: string) => [
  { c: a, t: 1, at: at(2, 6) },
  { c: b, t: 1, at: at(4, 6) },
];

/** 週替わりのイベント。週の番号の順に回る（eventOfWeek） */
export const EVENTS: EventSpec[] = [
  {
    id: "festival", name: "ほたる夏祭り", icon: "🏮", hue: 20,
    chains: [
      { id: "ev_toy", name: "夜店のおもちゃ", hue: 15, tiers: [["🎈", "ふうせん"], ["🪀", "ヨーヨー"], ["🪁", "たこ"], ["🎏", "こいのぼり"], ["🎐", "ふうりん"], ["🏮", "ちょうちん"], ["🎆", "うちあげ花火"]] },
      { id: "ev_snack", name: "夜店のおやつ", hue: 330, tiers: [["🍡", "だんご"], ["🍘", "せんべい"], ["🍢", "おでん"], ["🍧", "かき氷"], ["🍦", "ソフトクリーム"], ["🍨", "アイスパフェ"], ["🎑", "おつきみセット"]] },
    ],
    gens: [
      { id: "ev_lottery", name: "くじびき箱", glyph: "🎁", chain: "ev_toy", unlock: 1, at: EVENT_GEN_AT[0] },
      { id: "ev_stall", name: "屋台", glyph: "🏪", chain: "ev_snack", unlock: 1, at: EVENT_GEN_AT[1] },
    ],
    start: eventStart("ev_toy", "ev_snack"),
    bands: EVENT_BANDS,
  },
  {
    id: "snow", name: "雪の舞踏会", icon: "❄️", hue: 210,
    chains: [
      { id: "ev_snow", name: "ゆきあそび", hue: 200, tiers: [["❄️", "ゆきのつぶ"], ["⛄", "ゆきだるま"], ["🧤", "てぶくろ"], ["🧣", "マフラー"], ["🎿", "スキー"], ["🛷", "そり"], ["🏔️", "ゆきやま"]] },
      { id: "ev_warm", name: "あったかスイーツ", hue: 25, tiers: [["🍫", "チョコ"], ["🥞", "パンケーキ"], ["🍯", "はちみつ"], ["🧇", "ワッフル"], ["🍮", "プリン"], ["🍩", "ドーナツタワー"], ["🎄", "ツリーケーキ"]] },
    ],
    gens: [
      { id: "ev_cloud", name: "ゆきぐも", glyph: "☁️", chain: "ev_snow", unlock: 1, at: EVENT_GEN_AT[0] },
      { id: "ev_stove", name: "だんろ", glyph: "🪵", chain: "ev_warm", unlock: 1, at: EVENT_GEN_AT[1] },
    ],
    start: eventStart("ev_snow", "ev_warm"),
    bands: EVENT_BANDS,
  },
  {
    id: "beach", name: "波うちぎわのバカンス", icon: "🏖️", hue: 185,
    chains: [
      { id: "ev_sea", name: "うみのいきもの", hue: 190, tiers: [["🐚", "かいがら"], ["🦀", "かに"], ["🐠", "ねったいぎょ"], ["🐢", "うみがめ"], ["🐬", "イルカ"], ["🐳", "クジラ"], ["🏝️", "ひみつの島"]] },
      { id: "ev_shack", name: "海の家", hue: 120, tiers: [["🍉", "すいか"], ["🌽", "やきとうもろこし"], ["🍦", "ソフトクリーム"], ["🍹", "ジュース"], ["🥥", "ココナッツ"], ["🍍", "パイナップル"], ["⛱️", "ビーチパラソル"]] },
    ],
    gens: [
      { id: "ev_net", name: "たも網", glyph: "🥅", chain: "ev_sea", unlock: 1, at: EVENT_GEN_AT[0] },
      { id: "ev_cooler", name: "クーラーボックス", glyph: "🧊", chain: "ev_shack", unlock: 1, at: EVENT_GEN_AT[1] },
    ],
    start: eventStart("ev_sea", "ev_shack"),
    bands: EVENT_BANDS,
  },
];

/** お客の顔。注文ごとに順に回す */
export const CUSTOMERS = ["🐻", "🐰", "🐱", "🦊", "🐼", "🐨", "🐸", "🐧", "🦉", "🐹"];
/** 同時に出ている注文の数 */
export const ORDER_SLOTS = 3;

// ---- スタミナ ----

export const STAMINA = {
  /** 工房。満タン100、2分で1回復。ジェムでの回復は1日ごとに値段が上がる */
  core: { max: 100, ms: 120_000, refill: 100, gems: [60, 90, 120, 160] },
  /** イベント。工房とは別に持つ。満タン50、3分で1回復 */
  event: { max: 50, ms: 180_000, refill: 50, gems: [50, 80, 120] },
};
/** 万能ドリンク1本で戻る工房のスタミナ */
export const DRINK_STAMINA = 100;

// ---- 生成器・注文・報酬 ----

/** 生成器のレベル。tier2 は2段目が出る確率、cost は そのレベルに上げる工房コイン */
export const GEN_LEVELS = [
  { tier2: 0, cost: 0 },
  { tier2: 0.1, cost: 500 },
  { tier2: 0.18, cost: 1500 },
  { tier2: 0.26, cost: 4000 },
  { tier2: 0.34, cost: 10000 },
];
/** イベントの生成器は強化できず、いつもこの確率で2段目が出る */
export const EVENT_GEN_TIER2 = 0.15;

/** 注文の値打ち（1段目に直した数。n 段目は 2^(n-1)）1つあたりの工房コイン */
export const COINS_PER_VALUE = 3;
/** 注文にジェムが付く確率と量 */
export const ORDER_GEM_CHANCE = 0.15;
export function orderGems(value: number): number {
  return Math.max(5, Math.min(40, Math.round(value * 0.6)));
}
/** イベントの注文の値打ち1つあたりのポイント */
export const EVENT_PTS_PER_VALUE = 10;

/** 売ったときの工房コイン */
export function sellCoins(tier: number): number {
  return 2 ** (tier - 1);
}

/** はじめて作った段のジェム（段の番号で引く） */
export const DISCOVER_GEMS = [0, 0, 2, 3, 5, 8, 15, 30, 50];

/** 「あと1段」を出す、足りない品のいちばん低い段。これより下は自分で重ねてもすぐなので、スタミナが切れたときだけ出す */
export const NEAR_MIN_TIER = 4;

/** ひと押しの粉を持っていないときのジェム */
export const DUST_GEMS = 15;

/** 届けた注文の値打ちがこれだけ貯まるごとに「ひと仕事」として1回遊んだことにする */
export const PLAY_VALUE = 80;
/** ひと仕事ごとのおまけ */
export const PLAY_BONUS_COINS = 100;

// ---- 工房レベル ----

export function xpNeed(level: number): number {
  return 20 + level * 15;
}
/** レベルが上がったときに戻る工房のスタミナ（満タンを超えてよい） */
export const LEVEL_STAMINA = 20;
export function levelRewards(level: number): Reward[] {
  return [r(MG.coin, 100 + 20 * level), r(GEM, level % 5 === 0 ? 60 : 10)];
}

// ---- イベント ----

/** イベントは月曜の朝5時から1週間。週ごとに EVENTS を順に回す */
export const EVENT_EPOCH = "2026-01-05";
/** 節目の最後まで、毎日4回スタミナを使い切る人が何日で届くようにするか（gen.ts がボットで測って節目のポイントを決める） */
export const EVENT_TARGET_DAYS = 5;
/** 節目の報酬。工房でも使えるものを混ぜる */
export const MILESTONE_REWARDS: Reward[][] = [
  [r(GEM, 30)],
  [r(MG.stamina, 2)],
  [r(MG.coin, 500)],
  [r(MG.dust, 2)],
  [r(GEM, 50)],
  [r("acct:lucky", 2)],
  [r(MG.stamina, 4)],
  [r(MG.coin, 1500)],
  [r("acct:drink", 1), r(MG.dust, 2)],
  [r(GEM, 80)],
  [r("acct:xpboost", 1), r(MG.stamina, 4)],
  [r(GEM, 200), r(MG.dust, 5)],
];
/** イベントが終わったとき、盤面に残ったアイテムを値打ち1つあたりこれだけの工房コインに換える */
export const EVENT_ITEM_COINS = 4;
