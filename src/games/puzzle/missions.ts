import { GEM } from "../../core/items";
import type { AchievementDef, MissionDef } from "../../core/registry";
import { PZ } from "./items";

export const missions: MissionDef[] = [
  { id: "pz.d.clear2", period: "daily", game: "puzzle", key: "puzzle.clear", target: 2, label: "パズルのステージを2回クリア", rewards: [{ item: GEM, n: 30 }, { item: PZ.coin, n: 200 }], passXp: 30 },
  { id: "pz.d.stars", period: "daily", game: "puzzle", key: "puzzle.stars", target: 3, label: "パズルで★を3つ増やす", rewards: [{ item: PZ.hammer, n: 1 }, { item: GEM, n: 20 }], passXp: 30 },
  { id: "pz.d.play", period: "daily", game: "puzzle", key: "play.puzzle", target: 3, label: "パズルを3回遊ぶ", rewards: [{ item: PZ.shuffle, n: 2 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "pz.w.clear", period: "weekly", game: "puzzle", key: "puzzle.clear", target: 12, label: "パズルのステージを12回クリア", rewards: [{ item: GEM, n: 150 }, { item: PZ.startPrism, n: 2 }], passXp: 80 },
];

export const achievements: AchievementDef[] = [
  { id: "pz.a.stage", game: "puzzle", key: "puzzle.stage", label: "パズルのステージ{n}に到達", tiers: [5, 10, 20, 30, 45, 60].map((t, i) => ({ target: t, rewards: [{ item: GEM, n: 80 + i * 40 }, { item: "acct:yen", n: [100, 200, 300, 400, 600, 1000][i] }] })) },
  { id: "pz.a.stars", game: "puzzle", key: "puzzle.stars", label: "パズルの★を合計{n}個", tiers: [15, 45, 90, 150].map((t, i) => ({ target: t, rewards: [{ item: PZ.startPrism, n: 2 + i }, { item: GEM, n: 100 * (i + 1) }] })) },
];
