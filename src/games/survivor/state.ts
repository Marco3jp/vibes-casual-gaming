import stages from "../../data/survivor-stages.json";
import { gameState } from "../../core/store";
import { CHARS, LOADOUT, fixLoadout, type Loadout, type SurvivorStage } from "./data";

export const STAGES = stages as SurvivorStage[];

export interface SurvivorState {
  chars: string[];
  char: string;
  meta: Record<string, number>;
  /** 1 は通常でクリア、2 はハードでクリア */
  cleared: Record<number, number>;
  best: Record<number, number>;
  /** レベルアップに出す武器とパッシブ。先頭はいまのキャラの武器 */
  loadout: Loadout;
  /** 武器・パッシブの id ごとの熟練度 */
  mastery: Record<string, number>;
}

export function sv(): SurvivorState {
  const st = gameState<SurvivorState>("survivor", () => ({ chars: ["nova"], char: "nova", meta: {}, cleared: {}, best: {}, loadout: { weapons: [], passives: [] }, mastery: {} }));
  // 持ち込みと熟練度は後から足したので、古いセーブには無い
  st.mastery ??= {};
  const charWeapon = (CHARS.find((c) => c.id === st.char) ?? CHARS[0]).weapon;
  if (st.loadout?.weapons[0] !== charWeapon || st.loadout.weapons.length !== LOADOUT.weapons || st.loadout.passives.length !== LOADOUT.passives) st.loadout = fixLoadout(st.loadout, charWeapon);
  return st;
}
