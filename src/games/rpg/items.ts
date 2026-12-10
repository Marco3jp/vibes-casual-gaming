import type { ItemDef } from "../../core/items";
import { SWEEP_FARM_MIN } from "./data";

export const ELEMENTS = ["fire", "water", "wind", "earth", "light", "dark"] as const;
export type Element = (typeof ELEMENTS)[number];

export const ELEMENT_INFO: Record<Element, { name: string; icon: string; hue: number }> = {
  fire: { name: "炎", icon: "🔥", hue: 8 },
  water: { name: "水", icon: "💧", hue: 205 },
  wind: { name: "風", icon: "🍃", hue: 135 },
  earth: { name: "地", icon: "🪨", hue: 32 },
  light: { name: "光", icon: "☀️", hue: 52 },
  dark: { name: "闇", icon: "🌙", hue: 275 },
};

export const RP = {
  gold: "rpg:gold",
  ticket: "rpg:ticket",
  pticket: "rpg:pticket",
  ssr: "rpg:ssr_ticket",
  exp1: "rpg:exp1",
  exp2: "rpg:exp2",
  exp3: "rpg:exp3",
  dust: "rpg:stardust",
  sweep: "rpg:sweep",
  book: "rpg:book",
  ore: "rpg:ore",
  sigil: "rpg:sigil",
  crystal: (e: Element) => `rpg:crys_${e}`,
} as const;

/** 経験値アイテムは、レベル上げをゴールドだけにしたときに無くした。セーブに残っている分は読み込むときに掃討チケットへ換える */
export const LEGACY_EXP_YEN: Record<string, number> = { [RP.exp1]: 2, [RP.exp2]: 9, [RP.exp3]: 32 };

export const RPG_ITEMS: ItemDef[] = [
  { id: RP.gold, name: "ゴールド", icon: "geo:coin:45", owner: "rpg", kind: "currency", desc: "敵を倒すと手に入る。キャラのレベル上げに使う。転生すると0に戻る", yen: 0.004 },
  { id: RP.ticket, name: "召喚チケット", icon: "🎫", owner: "rpg", kind: "ticket", desc: "常設の召喚を1回引ける", yen: 256 },
  { id: RP.pticket, name: "限定召喚チケット", icon: "🎟️", owner: "rpg", kind: "ticket", desc: "ピックアップ召喚を1回引ける", yen: 256 },
  { id: RP.ssr, name: "★5確定チケット", icon: "🌟", owner: "rpg", kind: "ticket", desc: "常設の★5から1人が必ず出る", yen: 4000, rarity: 5 },
  { id: RP.dust, name: "星屑", icon: "✨", owner: "rpg", kind: "currency", desc: "完凸したキャラが重なると手に入る。交換所で使う", yen: 4 },
  { id: RP.sweep, name: "掃討チケット", icon: "🧹", owner: "rpg", kind: "consumable", desc: `ファーム${SWEEP_FARM_MIN}分ぶんのゴールドをすぐ受け取る`, yen: 6 },
  { id: RP.book, name: "スキルの書", icon: "📘", owner: "rpg", kind: "material", desc: "キャラの必殺技のレベルを上げる。知恵の書庫で手に入る", yen: 12 },
  { id: RP.ore, name: "鉱石", icon: "geo:core:30", owner: "rpg", kind: "material", desc: "装備を作る・強化するのに使う。鉱石の坑道で手に入る", yen: 0.6 },
  { id: RP.sigil, name: "星紋石", icon: "geo:prism:280", owner: "rpg", kind: "currency", desc: "転生するともらえる。転生の強化に使う", yen: 30, rarity: 5 },
  ...ELEMENTS.map(
    (e): ItemDef => ({
      id: RP.crystal(e),
      name: `${ELEMENT_INFO[e].name}の結晶`,
      icon: `geo:crystal:${ELEMENT_INFO[e].hue}`,
      owner: "rpg",
      kind: "material",
      desc: `${ELEMENT_INFO[e].name}属性のキャラの覚醒に使う`,
      yen: 24,
    }),
  ),
];
