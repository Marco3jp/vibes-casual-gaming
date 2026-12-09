import type { ItemDef } from "../../core/items";

export const PZ = {
  coin: "puzzle:coin",
  hammer: "puzzle:hammer",
  shuffle: "puzzle:shuffle",
  moves5: "puzzle:moves5",
  startLine: "puzzle:start_line",
  startBomb: "puzzle:start_bomb",
  startPrism: "puzzle:start_prism",
  inf30: "puzzle:inf30",
} as const;

export const PUZZLE_ITEMS: ItemDef[] = [
  { id: PZ.coin, name: "パズルコイン", icon: "geo:coin:48", owner: "puzzle", kind: "currency", desc: "ブースターの購入に使う", yen: 0.08 },
  { id: PZ.hammer, name: "ハンマー", icon: "🔨", owner: "puzzle", kind: "consumable", desc: "好きなマスを1つ壊す。箱や氷にも使える", yen: 40 },
  { id: PZ.shuffle, name: "シャッフル", icon: "🔀", owner: "puzzle", kind: "consumable", desc: "盤面を並べ替える。手数は減らない", yen: 25 },
  { id: PZ.moves5, name: "+5手", icon: "➕", owner: "puzzle", kind: "consumable", desc: "手数を5増やす。失敗しそうなときの切り札", yen: 50 },
  { id: PZ.startLine, name: "開始ライン", icon: "geo:line:200", owner: "puzzle", kind: "consumable", desc: "ステージ開始時にラインを2つ置く", yen: 30 },
  { id: PZ.startBomb, name: "開始ボム", icon: "💣", owner: "puzzle", kind: "consumable", desc: "ステージ開始時にボムを1つ置く", yen: 35 },
  { id: PZ.startPrism, name: "開始プリズム", icon: "geo:prism:300", owner: "puzzle", kind: "consumable", desc: "ステージ開始時にプリズムを1つ置く", yen: 55 },
  { id: PZ.inf30, name: "ライフ無限30分", icon: "💗", owner: "puzzle", kind: "consumable", desc: "30分間ライフが減らない", yen: 70 },
];
