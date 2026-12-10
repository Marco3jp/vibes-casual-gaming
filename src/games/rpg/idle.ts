// 放置の稼ぎの見積もり、次に戦う相手の決め方、ゴールドでのレベル上げの順番。
// ゲームとバランス確認のボットの両方から呼ぶ。DOM とセーブを読まない
import { battleMs, killsOf, simulate, type CombatantInit } from "./battle";
import { killGold, levelCost, type StageDef } from "./data";
import { enemyTeam } from "./gen";

export interface FarmRate {
  /** 1戦を流して次が始まるまでのミリ秒 */
  msPerBattle: number;
  killsPerHour: number;
  /** 転生の強化の倍率を掛ける前 */
  goldPerHour: number;
  winRate: number;
}

/** 敵1体を倒したときのゴールド（転生の強化の倍率を掛ける前） */
export function killReward(stage: Pick<StageDef, "id">, enemy: Pick<CombatantInit, "look">): number {
  return killGold(stage.id, !!enemy.look.boss);
}

/** stage を今のパーティで流し続けたときの稼ぎ。runs 戦の平均 */
export function farmRate(allies: CombatantInit[], stage: StageDef, runs = 4, seed = 7): FarmRate {
  const enemies = enemyTeam(stage);
  let ms = 0;
  let kills = 0;
  let gold = 0;
  let wins = 0;
  for (let k = 0; k < runs; k++) {
    const r = simulate(allies, enemies, seed + k * 7919);
    ms += battleMs(r);
    for (const key of killsOf(r)) {
      kills++;
      gold += killReward(stage, enemies.find((e) => e.key === key)!);
    }
    if (r.win) wins++;
  }
  const hours = ms / 3600_000;
  return { msPerBattle: ms / runs, killsPerHour: kills / hours, goldPerHour: gold / hours, winRate: wins / runs };
}

export interface RunProgress {
  /** 今回の転生で倒したいちばん先のステージ（0 ならまだ1つも倒していない） */
  stage: number;
  /** 負けて止まったステージと、そのときの戦力 */
  wall?: { stage: number; power: number };
  /** 止まってからファームした回数 */
  since: number;
  /** ファームでも負けたときに、さらに戻るステージの数。先へ進むと0に戻る */
  back?: number;
}

/** 止まっていても、この回数ファームしたら挑み直す。戦闘にはぶれがあるので、同じ戦力でも勝てることがある */
export const RETRY_EVERY = 8;

/**
 * 止まったときにファームするステージは、倒したいちばん先から FARM_BACK 戻ったところ。
 * 倒したばかりのステージは勝率が7割ほどで1戦も長いので、少し戻って確実に速く倒す
 */
export const FARM_BACK = 1;

export function farmStageOf(run: Pick<RunProgress, "stage" | "back">): number {
  return Math.max(1, run.stage - FARM_BACK - (run.back ?? 0));
}

/** 止まったときより戦力がこの倍率を超えたら挑み直す。少し上がるたびに挑むと、負けてばかりでファームの稼ぎが入らない */
export const RETRY_POWER = 1.05;

/** 次に戦うステージ。止まったときより戦力が上がっていれば挑み直す */
export function nextTarget(run: RunProgress, power: number): { s: number; push: boolean } {
  const next = run.stage + 1;
  if (run.stage === 0 || !run.wall || run.wall.stage !== next || power > run.wall.power * RETRY_POWER || run.since >= RETRY_EVERY) return { s: next, push: true };
  return { s: farmStageOf(run), push: false };
}

/** 戦い終えたあとの進み具合。勝ったら次へ、負けたら止まる */
export function afterBattle(run: RunProgress, t: { s: number; push: boolean }, win: boolean, power: number) {
  if (t.push) {
    run.since = 0;
    if (win) {
      run.stage = t.s;
      run.wall = undefined;
      run.back = 0;
    } else run.wall = { stage: t.s, power };
  } else {
    run.since++;
    // ファームでも負けるほど弱いときは、勝てるところまで1つずつ戻る
    if (!win) run.back = Math.min(run.stage, (run.back ?? 0) + 1);
  }
}

/**
 * gold で levels を上げられるだけ上げる。いちばん低いレベルのキャラから1つずつ上げる（どのキャラも同じ値段の伸び方なので、
 * これがいちばん安く全体を強くできる）。上げたあとのレベルと、残りのゴールドを返す
 */
export function spendGreedy(levels: number[], gold: number): { levels: number[]; gold: number; bought: number } {
  const lv = [...levels];
  let bought = 0;
  for (;;) {
    let k = 0;
    for (let j = 1; j < lv.length; j++) if (lv[j] < lv[k]) k = j;
    if (lv.length === 0) break;
    const c = levelCost(lv[k]);
    if (c > gold) break;
    gold -= c;
    lv[k]++;
    bought++;
  }
  return { levels: lv, gold, bought };
}
