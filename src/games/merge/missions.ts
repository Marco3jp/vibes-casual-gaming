import { GEM, YEN } from "../../core/items";
import type { AchievementDef, MissionDef } from "../../core/registry";
import { MG } from "./items";

export const missions: MissionDef[] = [
  { id: "mg.d.order", period: "daily", game: "merge", key: "merge.order", target: 8, label: "菓子店で注文を8件届ける", rewards: [{ item: GEM, n: 30 }, { item: MG.coin, n: 300 }], passXp: 30 },
  { id: "mg.d.merge", period: "daily", game: "merge", key: "merge.merge", target: 40, label: "菓子店で40回重ねる", rewards: [{ item: MG.dust, n: 1 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "mg.d.event", period: "daily", game: "merge", key: "merge.event", target: 4, label: "菓子店のイベントで注文を4件届ける", rewards: [{ item: MG.evStamina, n: 2 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "mg.d.play", period: "daily", game: "merge", key: "play.merge", target: 2, label: "菓子店でひと仕事を2回終える", rewards: [{ item: MG.stamina, n: 1 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "mg.w.order", period: "weekly", game: "merge", key: "merge.order", target: 60, label: "菓子店で注文を60件届ける", rewards: [{ item: GEM, n: 150 }, { item: MG.coin, n: 3000 }], passXp: 80 },
  { id: "mg.w.event", period: "weekly", game: "merge", key: "merge.event", target: 30, label: "菓子店のイベントで注文を30件届ける", rewards: [{ item: GEM, n: 120 }, { item: MG.evBoost, n: 1 }], passXp: 80 },
];

export const achievements: AchievementDef[] = [
  { id: "mg.a.level", game: "merge", key: "merge.level", label: "菓子店の工房レベル{n}に到達", tiers: [3, 5, 10, 15, 20, 30].map((t, i) => ({ target: t, rewards: [{ item: GEM, n: 60 + i * 30 }, { item: YEN, n: [50, 100, 200, 300, 500, 1000][i] }] })) },
  { id: "mg.a.found", game: "merge", key: "merge.found", label: "菓子店で新しい品を{n}種類作る", tiers: [10, 20, 35, 50].map((t, i) => ({ target: t, rewards: [{ item: MG.dust, n: 2 + i * 2 }, { item: GEM, n: 80 * (i + 1) }] })) },
  { id: "mg.a.event", game: "merge", key: "merge.eventdone", label: "菓子店のイベントで最後の節目まで{n}回届く", tiers: [1, 3, 5, 10].map((t, i) => ({ target: t, rewards: [{ item: MG.evBoost, n: 1 + i }, { item: GEM, n: 150 * (i + 1) }] })) },
];
