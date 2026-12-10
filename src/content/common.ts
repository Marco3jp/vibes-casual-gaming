import { GEM, YEN, type Reward } from "../core/items";
import type { AchievementDef, MissionDef } from "../core/registry";

const r = (item: string, n: number): Reward => ({ item, n });

/** 7日で1周するログインボーナス。7日目にウォレット残高が入る */
export const LOGIN_BONUS: Reward[][] = [
  [r(GEM, 50)],
  [r("acct:drink", 2)],
  [r(GEM, 80), r("acct:lucky", 1)],
  [r("acct:lucky", 3)],
  [r(GEM, 100)],
  [r(GEM, 60), r("acct:xpboost", 1)],
  [r(YEN, 300), r(GEM, 150)],
];

export interface RouletteSlot {
  rewards: Reward[];
  weight: number;
  label: string;
  hue: number;
  jackpot?: boolean;
}

export const ROULETTE: RouletteSlot[] = [
  { rewards: [r(GEM, 10)], weight: 30, label: "💎10", hue: 200 },
  { rewards: [r(YEN, 10)], weight: 16, label: "¥10", hue: 45 },
  { rewards: [r(GEM, 30)], weight: 18, label: "💎30", hue: 210 },
  { rewards: [r("acct:drink", 1)], weight: 10, label: "🥤", hue: 330 },
  { rewards: [r(YEN, 100)], weight: 6, label: "¥100", hue: 40 },
  { rewards: [r("acct:lucky", 2)], weight: 9, label: "🍀×2", hue: 120 },
  { rewards: [r(GEM, 300)], weight: 2.5, label: "💎300", hue: 260 },
  { rewards: [r(YEN, 1000)], weight: 0.5, label: "¥1000", hue: 0, jackpot: true },
];

/** はじめて起動したときの贈り物。最初からバンドルを買える額と、アルカナの初回10連ぶんのジェム */
export const WELCOME_GIFT: Reward[] = [r(YEN, 1000), r(GEM, 1600)];

/** 累計の購入額で上がる VIP。特典は vipPerks で決まる */
export const VIP_THRESHOLDS = [0, 160, 980, 3000, 6000, 10000, 18000, 30000, 50000, 80000, 120000];

export function vipLevel(spent: number): number {
  let lv = 0;
  for (let i = 0; i < VIP_THRESHOLDS.length; i++) if (spent >= VIP_THRESHOLDS[i]) lv = i;
  return lv;
}

export function vipPerks(lv: number) {
  return {
    dailyGems: lv * 15,
    rouletteSpins: 1 + Math.floor((lv + 1) / 3),
    idleCapH: Math.floor(lv / 2),
    puzzleLives: lv >= 4 ? 1 : 0,
    coinBonus: lv * 0.05,
  };
}

export function vipPerkLines(lv: number): string[] {
  const p = vipPerks(lv);
  const lines = [`毎日のVIPギフト 💎${p.dailyGems}`, `ルーレットの無料回数 ${p.rouletteSpins}回/日`];
  if (p.idleCapH) lines.push(`アルカナの留守の稼ぎを貯められる時間 +${p.idleCapH}時間`);
  if (p.puzzleLives) lines.push(`パズルのライフ上限 +${p.puzzleLives}`);
  if (p.coinBonus) lines.push(`ネオンコインの獲得 +${Math.round(p.coinBonus * 100)}%`);
  return lines;
}

/** アカウントレベルの必要経験値 */
export function acctXpNeed(level: number): number {
  return 80 + level * 40;
}

export function acctLevelRewards(level: number): Reward[] {
  const out = [r(GEM, 30 + Math.min(level, 30) * 2 + (level % 3 === 0 ? 60 : 0))];
  if (level % 5 === 0) out.push(r(YEN, 100 + level * 10));
  return out;
}

/** 1回遊び終えるたびに増えるパス経験値 */
export const PLAY_PASS_XP = 15;

/** 遊び終えたときに、たまに当たるおまけ。chance は1回ごとの確率で、上から順に当たりを決める */
export const PLAY_CASHBACK: { chance: number; rewards: Reward[]; title: string; sub: string }[] = [
  { chance: 0.02, rewards: [r(YEN, 100)], title: "ラッキーボーナス！", sub: "プレイのお礼に ¥100 キャッシュバック" },
  { chance: 0.07, rewards: [r(GEM, 20)], title: "ラッキーボーナス！", sub: "ジェムのおまけ" },
];

export const DAILY_ALL_BONUS: Reward[] = [r(YEN, 80), r(GEM, 50)];
export const WEEKLY_ALL_BONUS: Reward[] = [r(YEN, 300), r(GEM, 260)];
export const DAILY_PICKS = { common: 2, perGame: 1 };
export const WEEKLY_PICKS = { common: 2, perGame: 1 };

export const COMMON_MISSIONS: MissionDef[] = [
  { id: "d.play3", period: "daily", key: "play", target: 3, label: "好きなゲームを3回遊ぶ", rewards: [r(GEM, 20)], passXp: 25 },
  { id: "d.play5", period: "daily", key: "play", target: 5, label: "好きなゲームを5回遊ぶ", rewards: [r(GEM, 30), r("acct:lucky", 1)], passXp: 30 },
  { id: "d.games2", period: "daily", key: "games.kinds", target: 2, label: "2種類のゲームを遊ぶ", rewards: [r(GEM, 30)], passXp: 25 },
  { id: "d.roulette", period: "daily", key: "roulette", target: 1, label: "ラッキールーレットをまわす", rewards: [r(GEM, 10)], passXp: 20 },
  { id: "d.gem", period: "daily", key: "spend.gem", target: 100, label: "ジェムを100個使う", rewards: [r("acct:drink", 1)], passXp: 25 },
  { id: "w.play20", period: "weekly", key: "play", target: 20, label: "ゲームを20回遊ぶ", rewards: [r(GEM, 120)], passXp: 80 },
  { id: "w.daily5", period: "weekly", key: "daily.done", target: 5, label: "デイリーを全部達成した日が5日", rewards: [r(YEN, 100), r(GEM, 100)], passXp: 100 },
  { id: "w.games3", period: "weekly", key: "games.kinds", target: 3, label: "3種類のゲームを遊ぶ", rewards: [r(GEM, 80), r("acct:lucky", 3)], passXp: 80 },
  { id: "w.gem", period: "weekly", key: "spend.gem", target: 1500, label: "ジェムを1500個使う", rewards: [r(GEM, 150), r("acct:drink", 2)], passXp: 80 },
];

export const COMMON_ACHIEVEMENTS: AchievementDef[] = [
  { id: "a.play", key: "play", label: "ゲームを累計{n}回遊ぶ", tiers: [10, 50, 150, 400, 1000].map((t, i) => ({ target: t, rewards: [r(GEM, 50 * (i + 1)), r(YEN, [100, 200, 300, 500, 1000][i])] })) },
  { id: "a.login", key: "login", label: "累計{n}日ログイン", tiers: [3, 7, 14, 30, 60, 100].map((t, i) => ({ target: t, rewards: [r(GEM, 100 + 50 * i), r(YEN, [100, 300, 500, 800, 1000, 2000][i])] })) },
  { id: "a.level", key: "acct.level", label: "アカウントレベル{n}到達", tiers: [5, 10, 20, 30, 50].map((t, i) => ({ target: t, rewards: [r(YEN, [200, 400, 800, 1200, 2000][i]), r(GEM, 60 * (i + 1))] })) },
  { id: "a.buy", key: "buy", label: "ショップで{n}回購入", tiers: [1, 5, 15, 40].map((t, i) => ({ target: t, rewards: [r(GEM, [100, 200, 400, 800][i]), r(YEN, [50, 100, 300, 600][i])] })) },
  { id: "a.vip", key: "vip", label: "VIP{n}到達", tiers: [1, 3, 5, 8, 10].map((t, i) => ({ target: t, rewards: [r(GEM, [100, 300, 600, 1200, 3000][i] + 60 * (i + 1))] })) },
];
