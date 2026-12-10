import { GEM, YEN } from "../../core/items";
import type { AchievementDef, MissionDef } from "../../core/registry";
import { SL } from "./items";

export const missions: MissionDef[] = [
  { id: "sl.d.spin", period: "daily", game: "slots", key: "slots.spins", target: 50, label: "スロットを50回まわす", rewards: [{ item: GEM, n: 20 }, { item: SL.medal, n: 100 }], passXp: 30 },
  { id: "sl.d.won", period: "daily", game: "slots", key: "slots.won", target: 300, label: "スロットで合計300枚当てる", rewards: [{ item: GEM, n: 30 }], passXp: 30 },
  { id: "sl.d.play", period: "daily", game: "slots", key: "play.slots", target: 2, label: "スロットを2回遊ぶ（160回まわす）", rewards: [{ item: SL.medal, n: 150 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "sl.w.spin", period: "weekly", game: "slots", key: "slots.spins", target: 500, label: "スロットを500回まわす", rewards: [{ item: GEM, n: 150 }, { item: SL.medal, n: 800 }], passXp: 80 },
  { id: "sl.w.bonus", period: "weekly", game: "slots", key: "slots.bonus", target: 2, label: "深海トレジャーのフリースピンに2回入る", rewards: [{ item: GEM, n: 120 }, { item: SL.medal, n: 500 }], passXp: 80 },
  { id: "sl.w.chapter", period: "weekly", game: "slots", key: "slots.chapter", target: 3, label: "ほうき星の郵便屋で章を3つ進める", rewards: [{ item: GEM, n: 120 }, { item: SL.medal, n: 500 }], passXp: 80 },
];

export const achievements: AchievementDef[] = [
  { id: "sl.a.spin", game: "slots", key: "slots.spins", label: "スロットを累計{n}回まわす", tiers: [100, 500, 2000, 5000, 10000].map((t, i) => ({ target: t, rewards: [{ item: GEM, n: 80 + i * 40 }, { item: YEN, n: [100, 200, 300, 500, 1000][i] }] })) },
  { id: "sl.a.best", game: "slots", key: "slots.bestx", label: "スロットの1回でBETの{n}倍を当てる", tiers: [10, 30, 100, 300].map((t, i) => ({ target: t, rewards: [{ item: SL.medal, n: 300 * (i + 1) }, { item: GEM, n: 100 * (i + 1) }] })) },
  { id: "sl.a.story", game: "slots", key: "slots.chapters", label: "ほうき星の郵便屋で{n}章ぶん配達する", tiers: [1, 2, 4, 6, 8, 16].map((t, i) => ({ target: t, rewards: [{ item: GEM, n: 60 + i * 30 }, { item: YEN, n: [50, 100, 200, 300, 600, 1000][i] }] })) },
];
