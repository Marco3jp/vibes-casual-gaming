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
  crystal: (e: Element) => `rpg:crys_${e}`,
} as const;

export const EXP_VALUE: Record<string, number> = { [RP.exp1]: 100, [RP.exp2]: 500, [RP.exp3]: 2000 };

export const RPG_ITEMS: ItemDef[] = [
  { id: RP.gold, name: "ゴールド", icon: "geo:coin:45", owner: "rpg", kind: "currency", desc: "レベル上げと限界突破に使う", yen: 0.004 },
  { id: RP.ticket, name: "召喚チケット", icon: "🎫", owner: "rpg", kind: "ticket", desc: "常設の召喚を1回引ける", yen: 256 },
  { id: RP.pticket, name: "限定召喚チケット", icon: "🎟️", owner: "rpg", kind: "ticket", desc: "ピックアップ召喚を1回引ける", yen: 256 },
  { id: RP.ssr, name: "★5確定チケット", icon: "🌟", owner: "rpg", kind: "ticket", desc: "常設の★5から1人が必ず出る", yen: 4000, rarity: 5 },
  { id: RP.exp1, name: "経験の雫", icon: "geo:drop:190", owner: "rpg", kind: "material", desc: "キャラに経験値100", yen: 2 },
  { id: RP.exp2, name: "経験の結晶", icon: "geo:drop:270", owner: "rpg", kind: "material", desc: "キャラに経験値500", yen: 9 },
  { id: RP.exp3, name: "経験の宝珠", icon: "geo:drop:40", owner: "rpg", kind: "material", desc: "キャラに経験値2000", yen: 32 },
  { id: RP.dust, name: "星屑", icon: "✨", owner: "rpg", kind: "currency", desc: "完凸したキャラが重なると手に入る。交換所で使う", yen: 4 },
  { id: RP.sweep, name: "掃討チケット", icon: "🧹", owner: "rpg", kind: "consumable", desc: `ファーム${SWEEP_FARM_MIN}分ぶんの報酬をすぐ受け取る`, yen: 6 },
  ...ELEMENTS.map(
    (e): ItemDef => ({
      id: RP.crystal(e),
      name: `${ELEMENT_INFO[e].name}の結晶`,
      icon: `geo:crystal:${ELEMENT_INFO[e].hue}`,
      owner: "rpg",
      kind: "material",
      desc: `${ELEMENT_INFO[e].name}属性のキャラの限界突破に使う`,
      yen: 24,
    }),
  ),
];
