import stages from "../../data/puzzle-stages.json";
import { vipLevel, vipPerks } from "../../content/common";
import { S, commit, gameState } from "../../core/store";
import type { StageDef } from "./engine";
import { BASE_LIVES, LIFE_MS } from "./rules";

export const STAGES = stages as StageDef[];

export interface PuzzleState {
  stars: Record<number, number>;
  lives: number;
  /** 次の1つが回復し始めた時刻 */
  lifeAt: number;
  infUntil: number;
  fails: Record<number, number>;
  continues: number;
}

export function pz(): PuzzleState {
  return gameState<PuzzleState>("puzzle", () => ({ stars: {}, lives: BASE_LIVES, lifeAt: Date.now(), infUntil: 0, fails: {}, continues: 0 }));
}

export function maxLives(): number {
  return BASE_LIVES + vipPerks(vipLevel(S().spent)).puzzleLives;
}

/** 時間で回復したライフを反映する */
export function syncLives() {
  const st = pz();
  const max = maxLives();
  if (st.lives >= max) {
    st.lifeAt = Date.now();
    return;
  }
  const gained = Math.floor((Date.now() - st.lifeAt) / LIFE_MS);
  if (gained > 0) {
    st.lives = Math.min(max, st.lives + gained);
    st.lifeAt += gained * LIFE_MS;
    commit();
  }
}

export function infinite(): boolean {
  return pz().infUntil > Date.now();
}

export function nextLifeMs(): number {
  return pz().lifeAt + LIFE_MS - Date.now();
}

export function currentStage(): number {
  const st = pz();
  let i = 1;
  while (st.stars[i]) i++;
  return Math.min(i, STAGES.length);
}

export function totalStars(): number {
  return Object.values(pz().stars).reduce((a, b) => a + b, 0);
}
