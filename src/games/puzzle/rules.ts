// プリズムポップの値段・報酬・ライフの決まり。ゲームの画面と攻略wikiの両方から読む
import { GEM, type Reward } from "../../core/items";
import type { StageDef } from "./engine";
import { PZ } from "./items";

/** ライフの上限（VIP で増える分は vipPerks の puzzleLives） */
export const BASE_LIVES = 5;
export const LIFE_MS = 20 * 60_000;
/** ライフが無いときに、ジェムで全回復する値段 */
export const LIFE_REFILL_GEMS = 60;

/** 開始ブースター。持っていなければパズルコインで買ってから置く */
export const START_BOOSTERS = [
  { item: PZ.startLine, special: "lineH" as const, n: 2, coins: 300 },
  { item: PZ.startBomb, special: "bomb" as const, n: 1, coins: 400 },
  { item: PZ.startPrism, special: "prism" as const, n: 1, coins: 700 },
];

/** 遊んでいる最中の道具。持っていなければジェムで使う */
export const TOOL_GEMS = { [PZ.hammer]: 30, [PZ.shuffle]: 20, [PZ.moves5]: 40 } as Record<string, number>;

/** 手数切れのコンティニュー（+5手）の値段。2回目、3回目と上がり、それ以降は最後の値段のまま */
export const CONTINUE_GEMS = [40, 80, 120];
export const CONTINUE_MOVES = 5;

/** クリアしたときに残った手数1手を何点に変えるか */
export const LEFT_MOVE_SCORE = 300;

/** 10ステージごとの初回クリアのご褒美 */
export const MILESTONE_GEMS = 60;
export const MILESTONE_EVERY = 10;
/** 初回クリアのジェム（難しさごと） */
export const FIRST_CLEAR_GEMS: Record<StageDef["tier"], number> = { normal: 10, hard: 20, super: 50 };
/** はじめて★3を取ったときのご褒美 */
export const THREE_STAR_REWARDS: Reward[] = [
  { item: GEM, n: 10 },
  { item: PZ.hammer, n: 1 },
];

export function stageCoins(def: StageDef, stars: number): number {
  return 40 + stars * 25 + def.id * 2;
}

export function stageRewards(def: StageDef, stars: number, first: boolean, prevStars: number): Reward[] {
  const out: Reward[] = [{ item: PZ.coin, n: stageCoins(def, stars) }];
  if (first) out.push({ item: GEM, n: FIRST_CLEAR_GEMS[def.tier] });
  if (first && def.id % MILESTONE_EVERY === 0) out.push({ item: GEM, n: MILESTONE_GEMS });
  if (stars === 3 && prevStars < 3) out.push(...THREE_STAR_REWARDS);
  return out;
}

export function starsOf(def: StageDef, score: number): number {
  return score >= def.stars[2] ? 3 : score >= def.stars[1] ? 2 : 1;
}

export const TIER_NAME: Record<StageDef["tier"], string> = { normal: "通常", hard: "高難度", super: "超高難度" };
