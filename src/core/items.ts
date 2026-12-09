export type GameId = "puzzle" | "survivor" | "rpg";
export type Owner = GameId | "acct";
export type ItemKind = "money" | "currency" | "consumable" | "ticket" | "material" | "cosmetic";

export interface ItemDef {
  id: string;
  name: string;
  /** 絵文字、または "geo:形:色相" の幾何アイコン */
  icon: string;
  owner: Owner;
  kind: ItemKind;
  desc: string;
  /** 円に換算した値打ち。バンドルのお得度の計算に使う */
  yen: number;
  rarity?: number;
  /** 一覧で目立たせない内部用 */
  hidden?: boolean;
}

export interface Reward {
  item: string;
  n: number;
}

const REGISTRY = new Map<string, ItemDef>();

export function registerItems(defs: ItemDef[]) {
  for (const d of defs) REGISTRY.set(d.id, d);
}

export function item(id: string): ItemDef {
  const d = REGISTRY.get(id);
  if (!d) return { id, name: id, icon: "❔", owner: "acct", kind: "material", desc: "", yen: 0 };
  return d;
}

export function allItems(): ItemDef[] {
  return [...REGISTRY.values()];
}

export const YEN = "acct:yen";
export const GEM = "acct:gem";

/** ジェムの基準の値段。¥160 で 100 個 */
export const YEN_PER_GEM = 1.6;

export const ACCT_ITEMS: ItemDef[] = [
  { id: YEN, name: "ウォレット残高", icon: "💴", owner: "acct", kind: "money", desc: "ショップでバンドル・パス・ジェムを買える。ミッションやボーナスで手に入る", yen: 1 },
  { id: GEM, name: "ジェム", icon: "💎", owner: "acct", kind: "currency", desc: "どのゲームでも使える有償扱いの石。ガチャ・コンティニュー・回復に使う", yen: YEN_PER_GEM },
  { id: "acct:drink", name: "万能ドリンク", icon: "🥤", owner: "acct", kind: "consumable", desc: "パズルのライフを全回復、またはアルカナのスタミナを60回復", yen: 80 },
  { id: "acct:lucky", name: "ラッキーコイン", icon: "🍀", owner: "acct", kind: "ticket", desc: "ラッキールーレットを1回まわせる", yen: 40 },
  { id: "acct:xpboost", name: "経験値ブースト", icon: "🚀", owner: "acct", kind: "consumable", desc: "30分間、アカウント経験値とパス経験値が2倍", yen: 120 },
  { id: "acct:emblem_box", name: "紋章カプセル", icon: "🔮", owner: "acct", kind: "ticket", desc: "プロフィール用の紋章をランダムで1つ手に入れる。レアな紋章ほど複雑で美しい", yen: 100 },
];
registerItems(ACCT_ITEMS);

export function fmtNum(n: number): string {
  return Math.floor(n).toLocaleString("ja-JP");
}

export function fmtYen(n: number): string {
  return `¥${fmtNum(n)}`;
}
