import { GEM, YEN } from "../../core/items";
import type { AchievementDef, MissionDef } from "../../core/registry";
import { SV } from "./items";

export const missions: MissionDef[] = [
  { id: "sv.d.kills", period: "daily", game: "survivor", key: "survivor.kills", target: 500, label: "サバイバーで敵を500体倒す", rewards: [{ item: GEM, n: 30 }, { item: SV.coin, n: 300 }], passXp: 30 },
  { id: "sv.d.min", period: "daily", game: "survivor", key: "survivor.minutes", target: 5, label: "サバイバーで合計5分生き残る", rewards: [{ item: SV.reroll, n: 2 }, { item: GEM, n: 20 }], passXp: 30 },
  { id: "sv.d.play", period: "daily", game: "survivor", key: "play.survivor", target: 2, label: "サバイバーを2回遊ぶ", rewards: [{ item: SV.revive, n: 1 }, { item: GEM, n: 20 }], passXp: 25 },
  { id: "sv.w.clear", period: "weekly", game: "survivor", key: "survivor.clear", target: 4, label: "サバイバーのステージを4回クリア", rewards: [{ item: GEM, n: 150 }, { item: SV.coin, n: 3000 }], passXp: 80 },
  { id: "sv.w.kills", period: "weekly", game: "survivor", key: "survivor.kills", target: 5000, label: "サバイバーで敵を5000体倒す", rewards: [{ item: GEM, n: 120 }, { item: SV.dash, n: 2 }], passXp: 80 },
];

export const achievements: AchievementDef[] = [
  { id: "sv.a.stage", game: "survivor", key: "survivor.stage", label: "サバイバーのステージ{n}をクリア", tiers: [1, 2, 3, 4, 5, 6, 7, 8].map((t, i) => ({ target: t, rewards: [{ item: GEM, n: 60 + i * 30 }, { item: YEN, n: [50, 100, 150, 200, 300, 400, 600, 1000][i] }] })) },
  { id: "sv.a.kills", game: "survivor", key: "survivor.kills", label: "サバイバーで累計{n}体倒す", tiers: [1000, 5000, 20000, 60000].map((t, i) => ({ target: t, rewards: [{ item: SV.coin, n: 1000 * (i + 1) }, { item: GEM, n: 100 * (i + 1) }] })) },
  { id: "sv.a.level", game: "survivor", key: "survivor.level", label: "1回のプレイでレベル{n}", tiers: [10, 20, 30, 40].map((t, i) => ({ target: t, rewards: [{ item: SV.reroll, n: 3 + i * 2 }, { item: GEM, n: 80 * (i + 1) }] })) },
];
