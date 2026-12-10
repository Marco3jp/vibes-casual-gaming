import { GEM, YEN } from "../../core/items";
import type { AchievementDef, MissionDef } from "../../core/registry";
import { RP } from "./items";

export const missions: MissionDef[] = [
  { id: "rp.d.stage", period: "daily", game: "rpg", key: "rpg.stage", target: 5, label: "アルカナのステージを5回クリア", rewards: [{ item: GEM, n: 30 }, { item: RP.sweep, n: 2 }], passXp: 30 },
  { id: "rp.d.summon", period: "daily", game: "rpg", key: "rpg.summon", target: 1, label: "アルカナで1回召喚する", rewards: [{ item: GEM, n: 30 }], passXp: 25 },
  { id: "rp.d.level", period: "daily", game: "rpg", key: "rpg.levelup", target: 30, label: "キャラのレベルを合計30上げる", rewards: [{ item: RP.sweep, n: 3 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "rp.d.dungeon", period: "daily", game: "rpg", key: "rpg.dungeon", target: 2, label: "ダンジョンで2回勝つ", rewards: [{ item: RP.crystal("light"), n: 3 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "rp.w.summon", period: "weekly", game: "rpg", key: "rpg.summon", target: 20, label: "アルカナで20回召喚する", rewards: [{ item: RP.pticket, n: 2 }, { item: GEM, n: 100 }], passXp: 80 },
  { id: "rp.w.stage", period: "weekly", game: "rpg", key: "rpg.stage", target: 30, label: "アルカナのステージを30回クリア", rewards: [{ item: RP.book, n: 5 }, { item: GEM, n: 120 }], passXp: 80 },
];

export const achievements: AchievementDef[] = [
  { id: "rp.a.stage", game: "rpg", key: "rpg.maxstage", label: "アルカナのステージ{n}を突破", tiers: [8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 100, 130, 170, 220].map((t, i) => ({ target: t, rewards: [{ item: GEM, n: 100 + i * 30 }, { item: YEN, n: [100, 150, 200, 250, 300, 400, 500, 600, 800, 1500, 1000, 1200, 1500, 2000][i] }] })) },
  { id: "rp.a.ascend", game: "rpg", key: "rpg.ascend", label: "アルカナで転生を{n}回", tiers: [1, 3, 5, 10, 20].map((t, i) => ({ target: t, rewards: [{ item: RP.sigil, n: 5 * (i + 1) }, { item: GEM, n: 150 * (i + 1) }] })) },
  { id: "rp.a.summon", game: "rpg", key: "rpg.summon", label: "累計{n}回召喚", tiers: [10, 50, 100, 200, 400].map((t, i) => ({ target: t, rewards: [{ item: RP.pticket, n: 2 + i }, { item: GEM, n: 100 * (i + 1) }] })) },
  { id: "rp.a.rank", game: "rpg", key: "rpg.rankup", label: "限界突破を{n}回", tiers: [1, 5, 15, 30].map((t, i) => ({ target: t, rewards: [{ item: RP.crystal("fire"), n: 5 * (i + 1) }, { item: RP.crystal("water"), n: 5 * (i + 1) }, { item: GEM, n: 80 * (i + 1) }] })) },
];
