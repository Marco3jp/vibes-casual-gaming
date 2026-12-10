import type { ItemDef } from "../../core/items";

export const MG = {
  coin: "merge:coin",
  stamina: "merge:stamina",
  evStamina: "merge:ev_stamina",
  dust: "merge:dust",
  evBoost: "merge:ev_boost",
} as const;

/** 元気のクッキー1つで戻る工房のスタミナ */
export const STAMINA_PACK = 20;
/** おでかけラムネ1つで戻るイベントのスタミナ */
export const EV_STAMINA_PACK = 15;
/** イベントのポイント2倍が続く時間 */
export const EV_BOOST_MIN = 30;

export const MERGE_ITEMS: ItemDef[] = [
  { id: MG.coin, name: "工房コイン", icon: "geo:coin:30", owner: "merge", kind: "currency", desc: "注文を届けると手に入る。生成器の強化に使う", yen: 0.1 },
  { id: MG.stamina, name: "元気のクッキー", icon: "🍪", owner: "merge", kind: "consumable", desc: `工房のスタミナが${STAMINA_PACK}戻る`, yen: 20 },
  { id: MG.evStamina, name: "おでかけラムネ", icon: "🧃", owner: "merge", kind: "consumable", desc: `イベントのスタミナが${EV_STAMINA_PACK}戻る。次のイベントでも使える`, yen: 18 },
  { id: MG.dust, name: "ひと押しの粉", icon: "✨", owner: "merge", kind: "consumable", desc: "盤面のアイテムを1つ選んで1段上げる。工房でもイベントでも使える", yen: 25 },
  { id: MG.evBoost, name: "大入り袋", icon: "🧧", owner: "merge", kind: "consumable", desc: `${EV_BOOST_MIN}分間、イベントの注文でもらえるポイントが2倍。次のイベントでも使える`, yen: 60 },
];
