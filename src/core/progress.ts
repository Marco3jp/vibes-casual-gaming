import passData from "../data/pass.json";
import {
  COMMON_ACHIEVEMENTS, COMMON_MISSIONS, DAILY_ALL_BONUS, DAILY_PICKS, LOGIN_BONUS, ROULETTE, WEEKLY_ALL_BONUS, WEEKLY_PICKS,
  acctLevelRewards, acctXpNeed, vipLevel, vipPerks,
} from "../content/common";
import { grant, sfx, toast, ui } from "./economy";
import { GEM, YEN, type GameId, type Reward } from "./items";
import { allAchievements, allGames, allMissions, registerCommon, type MissionDef, type Period } from "./registry";
import { Rng } from "./rng";
import { S, commit, type PeriodProgress } from "./store";
import { dayKey, daysBetween, seasonIndex, weekKey } from "./time";

registerCommon(COMMON_MISSIONS, COMMON_ACHIEVEMENTS);

export const PASS = passData as { levels: number; xpPerLevel: number; free: Reward[][]; premium: Reward[][] };

function pickMissions(period: Period, key: string): string[] {
  const rng = new Rng(`${period}:${key}`);
  const pool = allMissions().filter((m) => m.period === period);
  const picks = period === "daily" ? DAILY_PICKS : WEEKLY_PICKS;
  const ids: string[] = [];
  const common = rng.shuffle(pool.filter((m) => !m.game));
  // 同じ数え方のミッションが並ぶとつまらないので、key が重ならないように選ぶ
  const usedKeys = new Set<string>();
  for (const m of common) {
    if (ids.length >= picks.common) break;
    if (usedKeys.has(m.key)) continue;
    usedKeys.add(m.key);
    ids.push(m.id);
  }
  for (const g of allGames()) {
    const own = rng.shuffle(pool.filter((m) => m.game === g.id));
    ids.push(...own.slice(0, picks.perGame).map((m) => m.id));
  }
  return ids;
}

function resetPeriod(p: PeriodProgress, period: Period, key: string) {
  p.key = key;
  p.counters = {};
  p.claimed = [];
  p.bonusClaimed = false;
  p.missionIds = pickMissions(period, key);
}

/** 日付・週・シーズンの切り替えを反映する。起動時と画面に戻ったときに呼ぶ */
export function rollover() {
  const s = S();
  const dk = dayKey();
  const wk = weekKey();
  if (s.daily.key !== dk) resetPeriod(s.daily, "daily", dk);
  if (s.weekly.key !== wk) resetPeriod(s.weekly, "weekly", wk);
  // ゲームが増えたときなど、選ばれたミッションが消えていたら選び直す
  const known = new Set(allMissions().map((m) => m.id));
  if (s.daily.missionIds.some((id) => !known.has(id))) s.daily.missionIds = pickMissions("daily", dk);
  if (s.weekly.missionIds.some((id) => !known.has(id))) s.weekly.missionIds = pickMissions("weekly", wk);
  const season = seasonIndex();
  if (s.pass.season !== season) s.pass = { season, xp: 0, premium: false, plus: false, free: [], prem: [] };
  if (s.login.lastDay !== dk) {
    const gap = s.login.lastDay ? daysBetween(s.login.lastDay, dk) : 1;
    s.login.streak = gap === 1 ? (s.login.streak % 7) + 1 : 1;
    s.login.lastDay = dk;
    s.login.total += 1;
    s.login.pendingDay = s.login.streak;
    s.stats["login"] = s.login.total;
  }
  s.offers = s.offers.filter((o) => o.until > Date.now());
  commit();
}

export function track(key: string, n = 1) {
  const s = S();
  s.stats[key] = (s.stats[key] ?? 0) + n;
  s.daily.counters[key] = (s.daily.counters[key] ?? 0) + n;
  s.weekly.counters[key] = (s.weekly.counters[key] ?? 0) + n;
  commit();
}

/** 最高記録のように、増分ではなく値そのものを持つ項目 */
export function trackMax(key: string, v: number) {
  const s = S();
  s.stats[key] = Math.max(s.stats[key] ?? 0, v);
  s.daily.counters[key] = Math.max(s.daily.counters[key] ?? 0, v);
  s.weekly.counters[key] = Math.max(s.weekly.counters[key] ?? 0, v);
  commit();
}

function boostMul(): number {
  return S().boostUntil > Date.now() ? 2 : 1;
}

export function addPassXp(n: number) {
  const s = S();
  const before = passLevel();
  s.pass.xp += Math.round(n * boostMul());
  const after = passLevel();
  if (after > before) toast(`パスレベル ${after} に到達！報酬を受け取れます`, "🎫");
  commit();
}

export function passLevel(): number {
  return Math.min(PASS.levels, Math.floor(S().pass.xp / PASS.xpPerLevel));
}

export function addAcctXp(n: number) {
  const a = S().acct;
  a.xp += Math.round(n * boostMul());
  while (a.xp >= acctXpNeed(a.level)) {
    a.xp -= acctXpNeed(a.level);
    a.level += 1;
    const rewards = acctLevelRewards(a.level);
    grant(rewards, { silent: true });
    S().stats["acct.level"] = a.level;
    ui.emit("levelup", { level: a.level, rewards });
    if (a.level % 5 === 0) startOffer("offer.levelup", 24 * 3600_000);
  }
  commit();
}

/** ゲームを1回遊び終えたときに各ゲームから呼ぶ */
export function reportPlay(game: GameId, opt: { win: boolean; xp?: number }) {
  const s = S();
  track("play");
  track(`play.${game}`);
  if (opt.win) track(`win.${game}`);
  for (const p of [s.daily, s.weekly]) {
    const k = `played.${game}`;
    if (!p.counters[k]) {
      p.counters[k] = 1;
      p.counters["games.kinds"] = (p.counters["games.kinds"] ?? 0) + 1;
    }
  }
  addPassXp(15);
  addAcctXp(opt.xp ?? 20);
  // たまに当たるキャッシュバック。遊ぶたびに小さな期待を持たせる
  const rng = Math.random();
  if (rng < 0.02) {
    setTimeout(() => grant([{ item: YEN, n: 100 }], { title: "ラッキーボーナス！", sub: "プレイのお礼に ¥100 キャッシュバック" }), 900);
  } else if (rng < 0.09) {
    setTimeout(() => grant([{ item: GEM, n: 20 }], { title: "ラッキーボーナス！", sub: "ジェムのおまけ" }), 900);
  }
}

export function missionDef(id: string): MissionDef | undefined {
  return allMissions().find((m) => m.id === id);
}

export function missionProgress(m: MissionDef): number {
  const p = m.period === "daily" ? S().daily : S().weekly;
  return Math.min(m.target, p.counters[m.key] ?? 0);
}

export function claimMission(id: string) {
  const m = missionDef(id);
  if (!m) return;
  const p = m.period === "daily" ? S().daily : S().weekly;
  if (p.claimed.includes(id) || missionProgress(m) < m.target) return;
  p.claimed.push(id);
  grant(m.rewards, { title: "ミッション達成！", sub: m.label });
  addPassXp(m.passXp);
  addAcctXp(15);
  if (m.period === "daily" && p.claimed.length === p.missionIds.length) {
    track("daily.done");
  }
}

export function periodAllDone(period: Period): boolean {
  const p = period === "daily" ? S().daily : S().weekly;
  return p.missionIds.length > 0 && p.missionIds.every((id) => p.claimed.includes(id));
}

export function claimPeriodBonus(period: Period) {
  const p = period === "daily" ? S().daily : S().weekly;
  if (p.bonusClaimed || !periodAllDone(period)) return;
  p.bonusClaimed = true;
  grant(period === "daily" ? DAILY_ALL_BONUS : WEEKLY_ALL_BONUS, { title: period === "daily" ? "デイリー全達成！" : "ウィークリー全達成！" });
}

export function achievementValue(key: string): number {
  const s = S();
  if (key === "acct.level") return s.acct.level;
  if (key === "vip") return vipLevel(s.spent);
  if (key === "emblems") return s.acct.emblems.length;
  return s.stats[key] ?? 0;
}

export function claimAchievement(id: string) {
  const a = allAchievements().find((x) => x.id === id);
  if (!a) return;
  const done = S().achievements[id] ?? 0;
  const tier = a.tiers[done];
  if (!tier || achievementValue(a.key) < tier.target) return;
  S().achievements[id] = done + 1;
  grant(tier.rewards, { title: "実績達成！", sub: a.label.replace("{n}", String(tier.target)) });
}

export function claimLogin(): Reward[] | null {
  const s = S();
  if (!s.login.pendingDay) return null;
  const rewards = LOGIN_BONUS[s.login.pendingDay - 1];
  s.login.pendingDay = 0;
  grant(rewards, { title: `ログインボーナス ${s.login.streak}日目` });
  return rewards;
}

export function claimPass(track: "free" | "prem", level: number) {
  const s = S();
  if (level > passLevel()) return;
  if (track === "prem" && !s.pass.premium) return;
  const list = track === "free" ? s.pass.free : s.pass.prem;
  if (list.includes(level)) return;
  list.push(level);
  grant((track === "free" ? PASS.free : PASS.premium)[level - 1], { title: `パス Lv${level} 報酬` });
}

export function claimAllPass() {
  const s = S();
  const rewards: Reward[] = [];
  for (let lv = 1; lv <= passLevel(); lv++) {
    if (!s.pass.free.includes(lv)) {
      s.pass.free.push(lv);
      rewards.push(...PASS.free[lv - 1]);
    }
    if (s.pass.premium && !s.pass.prem.includes(lv)) {
      s.pass.prem.push(lv);
      rewards.push(...PASS.premium[lv - 1]);
    }
  }
  if (rewards.length) grant(rewards, { title: "パス報酬をまとめて受け取り" });
}

export function vip(): number {
  return vipLevel(S().spent);
}

export function claimVipGift() {
  const s = S();
  const lv = vip();
  if (lv === 0 || s.vipGiftDay === dayKey()) return;
  s.vipGiftDay = dayKey();
  grant([{ item: GEM, n: vipPerks(lv).dailyGems }], { title: `VIP${lv} デイリーギフト` });
}

export function freeSpinsLeft(): number {
  const s = S();
  const used = s.roulette.day === dayKey() ? s.roulette.used : 0;
  return Math.max(0, vipPerks(vip()).rouletteSpins - used);
}

/** 止まる位置を決めて返す。報酬は演出のあとで giveRoulette で渡す */
export function spinRoulette(): number | null {
  const s = S();
  if (freeSpinsLeft() > 0) {
    if (s.roulette.day !== dayKey()) s.roulette = { day: dayKey(), used: 0 };
    s.roulette.used += 1;
  } else if ((s.inv["acct:lucky"] ?? 0) > 0) {
    s.inv["acct:lucky"] -= 1;
  } else {
    return null;
  }
  const idx = ROULETTE.indexOf(new Rng(Date.now() ^ (Math.random() * 1e9)).weighted(ROULETTE, (x) => x.weight));
  track("roulette");
  commit();
  return idx;
}

export function giveRoulette(idx: number) {
  const slot = ROULETTE[idx];
  if (slot.jackpot) sfx("jackpot");
  grant(slot.rewards, { title: slot.jackpot ? "🎰 ジャックポット！！" : "ルーレット", sub: slot.label });
}

export function startOffer(id: string, ms: number) {
  const s = S();
  if (s.offers.some((o) => o.id === id)) return;
  s.offers.push({ id, until: Date.now() + ms });
  commit();
  setTimeout(() => ui.emit("offer", { id }), 1400);
}

export function badgeCounts() {
  const s = S();
  const missions = [s.daily, s.weekly].reduce((sum, p) => {
    const period: Period = p === s.daily ? "daily" : "weekly";
    let c = p.missionIds.filter((id) => {
      const m = missionDef(id);
      return m && !p.claimed.includes(id) && missionProgress(m) >= m.target;
    }).length;
    if (!p.bonusClaimed && periodAllDone(period)) c += 1;
    return sum + c;
  }, 0);
  const ach = allAchievements().filter((a) => {
    const t = a.tiers[s.achievements[a.id] ?? 0];
    return t && achievementValue(a.key) >= t.target;
  }).length;
  let pass = 0;
  for (let lv = 1; lv <= passLevel(); lv++) {
    if (!s.pass.free.includes(lv)) pass++;
    if (s.pass.premium && !s.pass.prem.includes(lv)) pass++;
  }
  return { missions: missions + ach, pass, home: (s.login.pendingDay ? 1 : 0) + (freeSpinsLeft() > 0 ? 1 : 0) };
}
