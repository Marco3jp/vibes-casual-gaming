import type { ItemDef } from "../../core/items";

export const SV = {
  coin: "survivor:coin",
  revive: "survivor:revive",
  reroll: "survivor:reroll",
  dash: "survivor:dash",
  charTicket: "survivor:char_ticket",
} as const;

export const SURVIVOR_ITEMS: ItemDef[] = [
  { id: SV.coin, name: "ネオンコイン", icon: "geo:coin:180", owner: "survivor", kind: "currency", desc: "パワーアップとキャラの解放に使う", yen: 0.05 },
  { id: SV.revive, name: "復活コア", icon: "geo:core:170", owner: "survivor", kind: "consumable", desc: "倒れたときにその場で復活する", yen: 60 },
  { id: SV.reroll, name: "リロール", icon: "🎲", owner: "survivor", kind: "consumable", desc: "レベルアップの選択肢を引き直す", yen: 15 },
  { id: SV.dash, name: "スタートダッシュ", icon: "⚡", owner: "survivor", kind: "consumable", desc: "レベル3から始める", yen: 30 },
  { id: SV.charTicket, name: "キャラ解放チケット", icon: "🎟️", owner: "survivor", kind: "ticket", desc: "好きなキャラを1人解放する", yen: 400 },
];
