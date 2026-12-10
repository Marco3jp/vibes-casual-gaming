// 放置で遊ぶ人をまねるボット。1日に何回か開いてゴールドでレベルを上げ、進めなくなったら転生する。
// 戦闘・稼ぎの見積もり・挑み直しの決め方はゲームと同じ関数を使う（battle.ts・idle.ts・gen.ts）
import { Rng } from "../../core/rng";
import { battleMs, killsOf, simulate, type CombatantInit } from "./battle";
import {
  ASC_UPGRADES, ASCEND, IDLE_CAP_H, ascGold, ascPower, ascStart, ascendStones, heroStats, killGold, powerOf,
  type AscId, type HeroDef, type StageDef,
} from "./data";
import { enemyTeam, stageAt, type StageTune } from "./gen";
import { afterBattle, farmRate, farmStageOf, nextTarget, spendGreedy, type RunProgress } from "./idle";

/** 1日で進んだステージがこれより少なくなったら転生する */
export const ASCEND_SLOW = 10;

export interface BotHero {
  def: HeroDef;
  rank: number;
  dupes: number;
  /** 能力に掛ける倍率（装備などをまとめたもの） */
  gear?: number;
}

export interface BotPlan {
  /** 1日のうち遊びはじめる時刻（時） */
  sessions: number[];
  /** 1回に闘技場を開いている分数 */
  sessionMin: number;
  days: number;
  /** 転生するか */
  ascend: boolean;
}

export interface BotPoint {
  /** 始めてからの時間 */
  h: number;
  stage: number;
  best: number;
  asc: number;
  levels: number;
}

export interface BotAscend {
  h: number;
  stage: number;
  stones: number;
  up: Partial<Record<AscId, number>>;
}

export interface BotResult {
  points: BotPoint[];
  ascends: BotAscend[];
}

export function runBot(team: BotHero[], tune: StageTune, plan: BotPlan, seed = 1): BotResult {
  const rng = new Rng(seed);
  const stages = new Map<number, StageDef>();
  const stage = (s: number) => stages.get(s) ?? (stages.set(s, stageAt(s, tune)), stages.get(s)!);
  const up: Partial<Record<AscId, number>> = {};
  const lvOf = (id: AscId) => up[id] ?? 0;
  let levels = team.map(() => 1);
  let gold = 0;
  let stones = 0;
  let best = 0;
  let asc = 0;
  const run: RunProgress = { stage: 0, since: 0 };
  let ms = 0;
  const points: BotPoint[] = [];
  const ascends: BotAscend[] = [];

  const allies = (): CombatantInit[] =>
    team.map((b, k) => {
      const p = ascPower(lvOf("power")) * (b.gear ?? 1);
      return {
        key: `a${k}`, name: b.def.name, element: b.def.element, role: b.def.role, rarity: b.def.rarity,
        stats: heroStats(b.def, levels[k], b.rank, b.dupes, { hp: p, atk: p, def: p }), skill: b.def.skill, passives: b.def.passives, look: {},
      };
    });
  const power = () => allies().reduce((a, c) => a + powerOf(c.stats, c.rarity), 0);
  const spend = () => {
    const r = spendGreedy(levels, gold);
    levels = r.levels;
    gold = r.gold;
  };
  const mark = () => points.push({ h: ms / 3600_000, stage: run.stage, best, asc, levels: Math.min(...levels) });

  const battle = () => {
    const t = nextTarget(run, power());
    const st = stage(t.s);
    const enemies = enemyTeam(st);
    const r = simulate(allies(), enemies, rng.int(0, 1e9));
    ms += battleMs(r);
    for (const key of killsOf(r)) gold += killGold(st.id, !!enemies.find((e) => e.key === key)!.look.boss) * ascGold(lvOf("gold"));
    afterBattle(run, t, r.win, power());
    if (t.push && r.win && t.s > best) best = t.s;
    spend();
  };

  const doAscend = () => {
    const got = ascendStones(run.stage);
    stones += got;
    asc++;
    // 自動を最初に、次に放置の時間、あとは能力とゴールドの安いほうから買う
    for (;;) {
      const buyable = ASC_UPGRADES.filter((u) => lvOf(u.id) < u.max && u.cost(lvOf(u.id)) <= stones);
      if (!buyable.length) break;
      const pick = buyable.find((u) => u.id === "auto") ?? buyable.find((u) => u.id === "idle" && u.cost(lvOf("idle")) <= stones * 0.3) ?? buyable.filter((u) => u.id === "power" || u.id === "gold").sort((a, b) => a.cost(lvOf(a.id)) - b.cost(lvOf(b.id)))[0];
      if (!pick) break;
      stones -= pick.cost(lvOf(pick.id));
      up[pick.id] = lvOf(pick.id) + 1;
    }
    ascends.push({ h: ms / 3600_000, stage: run.stage, stones: got, up: { ...up } });
    const start = ascStart(lvOf("start"));
    levels = team.map(() => start);
    gold = 0;
    run.stage = start - 1;
    run.wall = undefined;
    run.since = 0;
  };

  const cap = () => (IDLE_CAP_H + lvOf("idle") * 2) * 3600_000;
  // 直近1日（遊んだ回数ぶん）で進んだステージ
  const recent: number[] = [];
  for (let day = 0; day < plan.days; day++) {
    for (let k = 0; k < plan.sessions.length; k++) {
      const startAt = (day * 24 + plan.sessions[k]) * 3600_000;
      // 留守のあいだはファームのステージの稼ぎを受け取る
      if (startAt > ms) {
        const away = Math.min(cap(), startAt - ms);
        const rate = farmRate(allies(), stage(farmStageOf(run)), 3, rng.int(0, 1e9));
        gold += rate.goldPerHour * ascGold(lvOf("gold")) * (away / 3600_000);
        ms = startAt;
        spend();
      }
      const end = ms + plan.sessionMin * 60_000;
      const before = run.stage;
      while (ms < end) battle();
      mark();
      recent.push(run.stage - before);
      if (recent.length > plan.sessions.length) recent.shift();
      // 1日で進んだステージが ASCEND_SLOW に届かなくなり、星紋石が強化1段ぶん以上もらえるなら転生する
      const slow = recent.length === plan.sessions.length && recent.reduce((a, b) => a + b, 0) < ASCEND_SLOW;
      if (plan.ascend && run.stage >= ASCEND.unlock && slow && ascendStones(run.stage) >= Math.min(...ASC_UPGRADES.filter((u) => u.id === "power" || u.id === "gold").map((u) => u.cost(lvOf(u.id))))) {
        doAscend();
        recent.length = 0;
      }
    }
  }
  return { points, ascends };
}

/** 画面を開きっぱなしにして遊び続けたときの、経過時間ごとのステージ */
export function runActive(team: BotHero[], tune: StageTune, minutes: number[], seed = 1): { min: number; stage: number; level: number }[] {
  const plan: BotPlan = { sessions: [0], sessionMin: Math.max(...minutes), days: 1, ascend: false };
  const out: { min: number; stage: number; level: number }[] = [];
  // 区切りごとに1から遊び直すと重いので、区切りの長さだけ続けて遊んだ結果を順に取る
  for (const m of minutes) {
    const r = runBot(team, tune, { ...plan, sessionMin: m }, seed);
    const p = r.points[r.points.length - 1];
    out.push({ min: m, stage: p.stage, level: p.levels });
  }
  return out;
}
