// 週替わりのピックアップ召喚のキャラ。週の初めの日付から決まるので、ゲームの画面と攻略wikiで同じキャラになる
import { Rng } from "../../core/rng";
import { weekKey } from "../../core/time";
import type { HeroDef } from "./data";

export function pickupHeroOf(heroes: HeroDef[], now = Date.now()): HeroDef {
  const fives = heroes.filter((h) => h.rarity === 5);
  const wk = new Rng(weekKey(now)).int(0, 1e6);
  return fives[wk % fives.length];
}

export function pickupFoursOf(heroes: HeroDef[], now = Date.now()): HeroDef[] {
  const fours = heroes.filter((h) => h.rarity === 4);
  const r = new Rng(`p4:${weekKey(now)}`);
  return r.shuffle([...fours]).slice(0, 3);
}
