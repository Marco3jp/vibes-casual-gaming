import type { ItemDef } from "../../core/items";

export const SL = {
  medal: "slots:medal",
} as const;

export const SLOTS_ITEMS: ItemDef[] = [
  // ジェムとの交換（rules.ts の EXCHANGES）のいちばん小さい率 💎20 → 100枚 から決める
  { id: SL.medal, name: "スロットメダル", icon: "geo:coin:35", owner: "slots", kind: "currency", desc: "スロットを回すのに使う。毎日の配布・ミッション・ジェムとの交換で手に入る", yen: 0.3 },
];
