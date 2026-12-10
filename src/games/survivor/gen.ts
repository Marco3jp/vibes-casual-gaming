// サバイバーのステージを作る。ステージごとに多く出す敵を変えて、有利な武器が変わるようにする
import { ENEMIES, type DType, type StageWave, type SurvivorStage } from "./data";

interface Theme {
  name: string;
  hue: number;
  weights: Record<string, number>;
  boss: SurvivorStage["boss"];
}

const THEMES: Theme[] = [
  { name: "ネオンの草原", hue: 150, weights: { drone: 5, grunt: 3 }, boss: { name: "グリーンコア", hue: 140, shape: 5, resist: {}, pattern: "ring" } },
  { name: "虫の巣", hue: 60, weights: { swarm: 2.2, drone: 2, splitter: 2 }, boss: { name: "ハイブマザー", hue: 55, shape: 8, resist: { chain: 1.3 }, pattern: "ring" } },
  { name: "鉄の工場", hue: 30, weights: { drone: 3, grunt: 3, tank: 2.2 }, boss: { name: "アイアンフォート", hue: 30, shape: 6, resist: { proj: 0.5, area: 1.3 }, pattern: "burst" } },
  { name: "幽霊の回廊", hue: 270, weights: { drone: 2, grunt: 2, ghost: 2.6 }, boss: { name: "ファントムクイーン", hue: 275, shape: 7, resist: { area: 0.5, beam: 1.5, chain: 1.3 }, pattern: "spiral" } },
  { name: "砲台の荒野", hue: 0, weights: { grunt: 3, shooter: 2, dasher: 2 }, boss: { name: "バスティオン", hue: 0, shape: 4, resist: { beam: 1.2 }, pattern: "burst" } },
  { name: "深淵", hue: 300, weights: { drone: 2, grunt: 2, tank: 1.5, ghost: 1.5, swarm: 1, shooter: 1, dasher: 1, splitter: 1 }, boss: { name: "アビス", hue: 300, shape: 10, resist: {}, pattern: "ring" } },
  { name: "混沌の結晶", hue: 200, weights: { tank: 2, ghost: 2, grunt: 2, splitter: 1 }, boss: { name: "プリズムロード", hue: 200, shape: 9, resist: { proj: 0.7, area: 0.7 }, pattern: "spiral" } },
  { name: "特異点", hue: 330, weights: { tank: 2, ghost: 2, swarm: 1.5, shooter: 1.5, dasher: 1.5, splitter: 1 }, boss: { name: "シンギュラリティ", hue: 330, shape: 12, resist: { proj: 0.8, area: 0.8, beam: 0.8, chain: 0.8 }, pattern: "spiral" } },
];

/** 敵1体あたりの重さ。出現数の配分に使う */
function cost(id: string): number {
  const e = ENEMIES.find((x) => x.id === id)!;
  const group = e.trait === "swarm" ? 4 : 1;
  return (Math.sqrt(e.hp) * Math.sqrt(e.dmg) * group) / 14;
}

/** 永続強化の育ち具合の段階。バランス確認でボットに持たせる強化のレベル */
export const META_PROFILES: Record<string, Record<string, number>> = {
  なし: {},
  少し: { power: 2, hp: 2, armor: 1, haste: 1 },
  中: { power: 5, hp: 5, armor: 2, haste: 2, speed: 2, magnet: 2, growth: 2 },
  多め: { power: 8, hp: 8, armor: 4, haste: 4, speed: 3, magnet: 3, growth: 4 },
  最大: { power: 10, hp: 10, armor: 5, haste: 5, speed: 5, magnet: 5, growth: 5, revival: 1 },
};

/** 永続強化の段階ごとの、持ち込んだ武器とパッシブの熟練度 */
export const MASTERY_PROFILES: Record<string, number> = { なし: 0, 少し: 1, 中: 2, 多め: 3, 最大: 5 };

/** ステージごとに、越えられるはずの永続強化の段階（META_PROFILES の名前）。ボスの HP はこの段階に合わせて決める */
export const STAGE_PROFILE = ["なし", "なし", "少し", "中", "中", "多め", "多め", "最大"];

export interface SurvivorTuning {
  /** ステージごとの敵の HP 倍率 */
  hpMul: number[];
  hpGrowth: number[];
  dmgMul: number[];
  /**
   * ボスの HP。そのステージを越えられるはずの永続強化の段階（STAGE_PROFILE）で、
   * ボスが出た時点の火力から30秒ほどで倒せる量にする
   */
  bossHp: number[];
  /** 毎秒の出現の重さ。時間とともに増える */
  baseBudget: number;
  budgetGrowth: number;
}

export const DEFAULT_TUNING: SurvivorTuning = {
  hpMul: [1, 1.25, 1.5, 1.8, 2.1, 2.5, 3, 4.2],
  hpGrowth: [0.6, 0.72, 0.84, 1, 1.16, 1.32, 1.5, 1.7],
  dmgMul: [1, 1.1, 1.2, 1.3, 1.45, 1.6, 1.75, 2],
  bossHp: [3600, 4000, 2600, 12000, 6500, 15000, 12000, 13000],
  baseBudget: 1.6,
  budgetGrowth: 0.25,
};

export function genSurvivorStages(tuning: SurvivorTuning = DEFAULT_TUNING): SurvivorStage[] {
  return THEMES.map((th, i) => {
    const waves: StageWave[] = [];
    const seg = 10;
    const bossAt = 120;
    for (let k = 0; k * seg < bossAt + 60; k++) {
      const budget = tuning.baseBudget * (1 + k * tuning.budgetGrowth) * (1 + i * 0.08);
      // 最初の30秒は軽い敵だけ、次の30秒は重い敵を半分にする。初期武器でも削れるところから始める
      const weights: Record<string, number> = {};
      for (const [id, w] of Object.entries(th.weights)) {
        const heavy = cost(id) > 1.2;
        weights[id] = k < 3 ? (heavy ? 0 : w) : k < 6 && heavy ? w * 0.5 : w;
      }
      if (Object.values(weights).every((w) => w === 0)) Object.assign(weights, { drone: 3, grunt: 2 });
      const wsum = Object.values(weights).reduce((a, b) => a + b, 0);
      const rates: Record<string, number> = {};
      for (const [id, w] of Object.entries(weights)) {
        if (w > 0) rates[id] = Math.round(((budget * w) / wsum / cost(id)) * 1000) / 1000;
      }
      // ボスの間は雑魚を減らす
      if (k * seg >= bossAt) for (const id in rates) rates[id] *= 0.5;
      waves.push({ t0: k * seg, t1: (k + 1) * seg, rates });
    }
    // 特徴のある敵を先に挙げる。弱点の案内と精鋭の敵の選び方に使う
    const featured = Object.entries(th.weights)
      .sort((a, b) => Number(ENEMIES.find((e) => e.id === b[0])!.trait !== "none") - Number(ENEMIES.find((e) => e.id === a[0])!.trait !== "none") || b[1] - a[1])
      .slice(0, 2)
      .map(([id]) => id);
    return { id: i + 1, name: th.name, hue: th.hue, hpMul: tuning.hpMul[i], hpGrowth: tuning.hpGrowth[i], dmgMul: tuning.dmgMul[i], bossAt, bossHp: tuning.bossHp[i], boss: th.boss, waves, featured };
  });
}

export function advantage(stage: SurvivorStage): { good: DType[]; bad: DType[] } {
  const score: Record<DType, number> = { proj: 0, area: 0, beam: 0, chain: 0 };
  for (const id of stage.featured) {
    const e = ENEMIES.find((x) => x.id === id)!;
    for (const k of Object.keys(score) as DType[]) score[k] += (e.resist[k] ?? 1) - 1;
  }
  const keys = Object.keys(score) as DType[];
  return { good: keys.filter((k) => score[k] > 0.15), bad: keys.filter((k) => score[k] < -0.15) };
}
