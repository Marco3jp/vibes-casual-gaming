import stages from "../../data/survivor-stages.json";
import { gameState } from "../../core/store";
import type { SurvivorStage } from "./data";

export const STAGES = stages as SurvivorStage[];

export interface SurvivorState {
  chars: string[];
  char: string;
  meta: Record<string, number>;
  /** 1 は通常でクリア、2 はハードでクリア */
  cleared: Record<number, number>;
  best: Record<number, number>;
}

export function sv(): SurvivorState {
  return gameState<SurvivorState>("survivor", () => ({ chars: ["nova"], char: "nova", meta: {}, cleared: {}, best: {} }));
}
