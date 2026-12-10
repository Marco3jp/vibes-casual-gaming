import { GEM, type GameId, type Reward } from "../core/items";
import type { LimitPer, ProductKind } from "../core/shop";
import { PZ } from "../games/puzzle/items";
import { RP } from "../games/rpg/items";
import { SV } from "../games/survivor/items";
import { MG } from "../games/merge/items";
import { SL } from "../games/slots/items";

const r = (item: string, n: number): Reward => ({ item, n });

export interface PoolEntry {
  item: string;
  /** 配分の重み */
  w: number;
}

export interface ProductSpec {
  id: string;
  name: string;
  kind: ProductKind;
  section: string;
  price: number;
  contents?: Reward[];
  firstBonus?: Reward[];
  limit?: { n: number; per: LimitPer };
  tag?: string;
  game?: GameId;
  desc?: string;
  icon: string;
  hue: number;
  /** 中身を自動で詰める。must を入れたあと、お得度が ratio になるまで pool から重みどおりに足す */
  auto?: { ratio: number; must?: Reward[]; pool: PoolEntry[] };
}

export const SECTIONS = ["おすすめ", "期間限定", "毎日・毎週", "パス・カード", "パズル", "サバイバー", "アルカナ", "菓子店", "スロット", "ジェム"];

const GEM_PACKS: [number, number, number][] = [
  // 値段, ジェム, 初回ボーナス
  [160, 100, 100],
  [480, 310, 310],
  [980, 650, 650],
  [2440, 1650, 1650],
  [4900, 3400, 3400],
  [9800, 7000, 7000],
];

export const PRODUCT_SPECS: ProductSpec[] = [
  { id: "free.daily", name: "デイリー無料ギフト", kind: "bundle", section: "毎日・毎週", price: 0, contents: [r(GEM, 10), r("acct:lucky", 1)], limit: { n: 1, per: "day" }, tag: "無料", icon: "🎁", hue: 140 },
  {
    id: "starter", name: "スターターパック", kind: "bundle", section: "おすすめ", price: 610, limit: { n: 1, per: "ever" }, tag: "初回限定", icon: "🌠", hue: 280,
    desc: "パズル・サバイバー・アルカナがはかどる最初の一歩",
    auto: { ratio: 14, must: [r(GEM, 600), r(RP.ticket, 10), r(PZ.moves5, 3), r(SV.revive, 2)], pool: [{ item: PZ.coin, w: 1 }, { item: RP.sweep, w: 1 }, { item: SV.coin, w: 1 }, { item: RP.ore, w: 1 }] },
  },
  {
    id: "daily.deal", name: "デイリーお得パック", kind: "bundle", section: "毎日・毎週", price: 120, limit: { n: 1, per: "day" }, tag: "毎日1回", icon: "☀️", hue: 45,
    auto: { ratio: 6, must: [r(GEM, 120), r("acct:lucky", 1)], pool: [{ item: "acct:drink", w: 1 }, { item: RP.sweep, w: 1 }] },
  },
  {
    id: "weekly.deal", name: "ウィークリーパック", kind: "bundle", section: "毎日・毎週", price: 480, limit: { n: 1, per: "week" }, tag: "毎週1回", icon: "📅", hue: 200,
    auto: { ratio: 7, must: [r(GEM, 600), r(RP.pticket, 3)], pool: [{ item: PZ.coin, w: 1 }, { item: SV.coin, w: 1 }, { item: RP.book, w: 1 }] },
  },
  { id: "monthly", name: "マンスリーカード", kind: "monthly", section: "パス・カード", price: 610, contents: [r(GEM, 300)], tag: "人気No.1", icon: "📆", hue: 210, desc: "購入時に💎300、さらに30日間毎日💎90。合計💎3,000" },
  { id: "pass", name: "プレミアムパス", kind: "pass", section: "パス・カード", price: 980, tag: "実質無料", icon: "🎫", hue: 45, desc: "今シーズンのプレミアム報酬がすべて解放される" },
  { id: "passplus", name: "プレミアムパス+", kind: "passplus", section: "パス・カード", price: 2440, contents: [r(GEM, 500)], tag: "10レベル即解放", icon: "👑", hue: 330, desc: "プレミアムパスに加えて、パスレベル+10と💎500" },
  {
    id: "lucky.bag", name: "ジェム福袋", kind: "bundle", section: "おすすめ", price: 3060, limit: { n: 2, per: "season" }, tag: "シーズン限定", icon: "🧧", hue: 0,
    auto: { ratio: 4, must: [r(GEM, 4000)], pool: [{ item: RP.ticket, w: 2 }, { item: "acct:xpboost", w: 1 }] },
  },
  {
    id: "offer.levelup", name: "レベルアップ記念パック", kind: "offer", section: "期間限定", price: 980, limit: { n: 1, per: "ever" }, tag: "24時間限定", icon: "🎉", hue: 300,
    auto: { ratio: 10, must: [r(GEM, 1000), r(RP.pticket, 5)], pool: [{ item: PZ.coin, w: 1 }, { item: SV.coin, w: 1 }, { item: RP.book, w: 1 }] },
  },
  {
    id: "puzzle.boosters", name: "ブースター箱", kind: "bundle", section: "パズル", game: "puzzle", price: 360, limit: { n: 3, per: "week" }, icon: "🧰", hue: 330,
    auto: { ratio: 4, pool: [{ item: PZ.hammer, w: 2 }, { item: PZ.startBomb, w: 1 }, { item: PZ.startLine, w: 1 }, { item: PZ.startPrism, w: 1 }, { item: PZ.shuffle, w: 1 }] },
  },
  {
    id: "puzzle.inf", name: "ライフ無限セット", kind: "bundle", section: "パズル", game: "puzzle", price: 240, icon: "💗", hue: 340,
    auto: { ratio: 3, must: [r(PZ.inf30, 4)], pool: [{ item: PZ.coin, w: 1 }] },
  },
  {
    id: "offer.puzzle", name: "あと一歩！お助けパック", kind: "offer", section: "期間限定", game: "puzzle", price: 160, limit: { n: 1, per: "day" }, tag: "30分限定", icon: "🆘", hue: 350,
    desc: "あと少しで届きそうなあなたに",
    auto: { ratio: 6, must: [r(PZ.moves5, 3), r(PZ.hammer, 3)], pool: [{ item: PZ.coin, w: 2 }, { item: PZ.startPrism, w: 1 }] },
  },
  {
    id: "survivor.chars", name: "キャラ解放パック", kind: "bundle", section: "サバイバー", game: "survivor", price: 480, limit: { n: 3, per: "ever" }, icon: "🦸", hue: 180,
    auto: { ratio: 3, must: [r(SV.charTicket, 1)], pool: [{ item: SV.coin, w: 1 }] },
  },
  {
    id: "survivor.coins", name: "ネオンコイン大量パック", kind: "bundle", section: "サバイバー", game: "survivor", price: 980, limit: { n: 2, per: "week" }, icon: "🪙", hue: 175,
    auto: { ratio: 5, pool: [{ item: SV.coin, w: 8 }, { item: SV.reroll, w: 1 }] },
  },
  {
    id: "offer.survivor", name: "リベンジパック", kind: "offer", section: "期間限定", game: "survivor", price: 160, limit: { n: 1, per: "day" }, tag: "30分限定", icon: "🔥", hue: 15,
    desc: "次こそボスを倒そう",
    auto: { ratio: 8, must: [r(SV.revive, 3), r(SV.reroll, 5)], pool: [{ item: SV.coin, w: 1 }] },
  },
  {
    id: "rpg.ssr", name: "★5確定パック", kind: "bundle", section: "アルカナ", game: "rpg", price: 4900, limit: { n: 1, per: "season" }, tag: "★5確定", icon: "🌟", hue: 50,
    auto: { ratio: 2.5, must: [r(RP.ssr, 1), r(GEM, 1600)], pool: [{ item: RP.book, w: 1 }, { item: RP.ore, w: 1 }] },
  },
  {
    id: "rpg.pull10", name: "ピックアップ10連パック", kind: "bundle", section: "アルカナ", game: "rpg", price: 2440, limit: { n: 1, per: "week" }, icon: "🎟️", hue: 290,
    auto: { ratio: 1.8, must: [r(RP.pticket, 10)], pool: [{ item: RP.dust, w: 1 }] },
  },
  {
    id: "rpg.grow", name: "育成応援パック", kind: "bundle", section: "アルカナ", game: "rpg", price: 980, limit: { n: 2, per: "week" }, icon: "📈", hue: 120,
    auto: { ratio: 6, pool: [{ item: RP.book, w: 2 }, { item: RP.ore, w: 2 }, { item: RP.sweep, w: 1 }, { item: RP.crystal("fire"), w: 0.5 }, { item: RP.crystal("water"), w: 0.5 }, { item: RP.crystal("wind"), w: 0.5 }, { item: RP.crystal("earth"), w: 0.5 }, { item: RP.crystal("light"), w: 0.5 }, { item: RP.crystal("dark"), w: 0.5 }] },
  },
  {
    id: "offer.rpg_unlucky", name: "ピックアップ応援パック", kind: "offer", section: "期間限定", game: "rpg", price: 980, limit: { n: 1, per: "week" }, tag: "1時間限定", icon: "🍀", hue: 130,
    desc: "★5が出なかったあなたへ。天井まであと少し",
    auto: { ratio: 5, must: [r(RP.pticket, 10)], pool: [{ item: GEM, w: 1 }] },
  },
  {
    id: "offer.rpg_lose", name: "戦力アップ応援パック", kind: "offer", section: "期間限定", game: "rpg", price: 480, limit: { n: 1, per: "day" }, tag: "30分限定", icon: "💪", hue: 25,
    desc: "あと少しの戦力をすぐに",
    auto: { ratio: 9, pool: [{ item: RP.sweep, w: 3 }, { item: RP.book, w: 1 }, { item: RP.ore, w: 1 }] },
  },
  {
    id: "slots.medals", name: "メダルの小箱", kind: "bundle", section: "スロット", game: "slots", price: 160, limit: { n: 3, per: "week" }, icon: "🪙", hue: 35,
    auto: { ratio: 4, pool: [{ item: SL.medal, w: 1 }] },
  },
  {
    id: "slots.chest", name: "メダルの大箱", kind: "bundle", section: "スロット", game: "slots", price: 980, limit: { n: 1, per: "week" }, tag: "週1回", icon: "🧰", hue: 30,
    desc: "深海トレジャーを BET×5 で回せるくらいのメダル",
    auto: { ratio: 6, must: [r(GEM, 200)], pool: [{ item: SL.medal, w: 1 }] },
  },
  {
    id: "offer.slots", name: "メダル応援パック", kind: "offer", section: "期間限定", game: "slots", price: 160, limit: { n: 1, per: "day" }, tag: "30分限定", icon: "🎰", hue: 25,
    desc: "メダルが尽きたあなたに。すぐに続きを回せる",
    auto: { ratio: 8, pool: [{ item: SL.medal, w: 1 }] },
  },
  ...GEM_PACKS.map(([price, gems, bonus]): ProductSpec => ({
    id: `gems.${price}`, name: `💎${gems.toLocaleString("ja-JP")}`, kind: "gems", section: "ジェム", price, contents: [r(GEM, gems)], firstBonus: [r(GEM, bonus)], tag: price === 2440 ? "人気" : undefined, icon: "💎", hue: 200,
  })),
  {
    id: "merge.stamina", name: "元気のクッキー箱", kind: "bundle", section: "菓子店", game: "merge", price: 240, limit: { n: 3, per: "week" }, icon: "🍪", hue: 35,
    auto: { ratio: 4, must: [r(MG.stamina, 10)], pool: [{ item: MG.coin, w: 1 }] },
  },
  {
    id: "merge.event", name: "イベント加速パック", kind: "bundle", section: "菓子店", game: "merge", price: 480, limit: { n: 1, per: "week" }, tag: "毎週1回", icon: "🧧", hue: 10,
    desc: "おでかけラムネと大入り袋で、イベントの節目へ一気に近づく",
    auto: { ratio: 3, must: [r(MG.evStamina, 20), r(MG.evBoost, 4)], pool: [{ item: MG.coin, w: 1 }] },
  },
  {
    id: "merge.dust", name: "ひと押しの粉セット", kind: "bundle", section: "菓子店", game: "merge", price: 160, limit: { n: 2, per: "week" }, icon: "✨", hue: 50,
    auto: { ratio: 3.5, must: [r(MG.dust, 8)], pool: [{ item: MG.coin, w: 1 }] },
  },
  {
    id: "offer.merge", name: "スタミナ切れ応援パック", kind: "offer", section: "期間限定", game: "merge", price: 160, limit: { n: 1, per: "day" }, tag: "30分限定", icon: "⚡", hue: 45,
    desc: "注文の品まであと少しのあなたに",
    auto: { ratio: 8, must: [r(MG.stamina, 5), r(MG.dust, 2)], pool: [{ item: MG.coin, w: 1 }] },
  },
  {
    id: "offer.merge_event", name: "あと少し！イベント応援パック", kind: "offer", section: "期間限定", game: "merge", price: 240, limit: { n: 1, per: "day" }, tag: "30分限定", icon: "🏮", hue: 15,
    desc: "次の節目の報酬はすぐそこ",
    auto: { ratio: 7, must: [r(MG.evStamina, 10), r(MG.evBoost, 2)], pool: [{ item: MG.coin, w: 1 }] },
  },
];

/** パス報酬の値打ちの目安（円）。premium は price の何倍にするか */
export const PASS_SPEC = {
  levels: 40,
  xpPerLevel: 100,
  freeYenTotal: 2400,
  premiumRatio: 16,
  /** プレミアム側で返ってくるウォレット残高。パスの値段を超えるので「実質無料」と出せる */
  premiumYenBack: 1000,
};
