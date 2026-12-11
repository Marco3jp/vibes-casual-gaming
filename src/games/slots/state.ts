import { gameState } from "../../core/store";
import { dayKey } from "../../core/time";
import { freshEngine, type EngineState } from "./engine";
import type { MachineId } from "./machines";

export interface SlotsState {
  /** 毎日の配布を受け取った日（dayKey） */
  daily: string;
  /** ロビーで選んでいる台 */
  machine: MachineId;
  /** 台ごとの BET の段階（rules.ts の BETS の番号） */
  bet: Partial<Record<MachineId, number>>;
  /** 台ごとのゲージ・残りのフリースピン・章 */
  engines: Partial<Record<MachineId, EngineState>>;
  /** 1回遊んだことにするまでの回転数と、そのあいだの収支 */
  play: { spins: number; spent: number; won: number };
  /** 台ごとの回した回数と、1回でいちばん多く戻ったメダル */
  spins: Partial<Record<MachineId, number>>;
  best: Partial<Record<MachineId, number>>;
}

export function sl(): SlotsState {
  return gameState<SlotsState>("slots", () => ({ daily: "", machine: "picnic", bet: {}, engines: {}, play: { spins: 0, spent: 0, won: 0 }, spins: {}, best: {} }));
}

export function engineOf(id: MachineId): EngineState {
  const st = sl();
  st.engines[id] ??= freshEngine();
  return st.engines[id]!;
}

export function dailyReady(): boolean {
  return sl().daily !== dayKey();
}
