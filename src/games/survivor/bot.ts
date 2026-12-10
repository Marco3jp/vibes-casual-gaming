// サバイバーを自動で遊ぶボット。逃げながら経験値を拾い、決まった方針で強化を選ぶ
import { LOADOUT, WEAPONS, autoLoadout } from "./data";
import { World, type Choice, type RunConfig } from "./sim";

export interface BotResult {
  clear: boolean;
  time: number;
  level: number;
  kills: number;
  coins: number;
  dmgShare: Record<string, number>;
  dps: number;
  bossHpLeft: number;
  levelAtBoss: number;
  /** ボスが出てから倒すまでの秒数。倒せなかったら -1 */
  bossTime: number;
  /** ボスに与えた秒間ダメージ */
  bossDps: number;
  /** 終わったときの武器とパッシブのレベル。進化した武器は ✦ */
  build: string;
}

/** ボスが出てからこの秒数で倒しきれなければ、ボットは時間切れで終える */
export const BOT_BOSS_LIMIT = 90;

function choose(w: World, cs: Choice[], favor: string[]): Choice {
  const score = (c: Choice) => {
    if (c.kind === "evo") return 100;
    if (c.kind === "weapon") {
      const owned = w.weapons.some((x) => x.id === c.id);
      if (owned) return 40 + (favor.includes(c.id) ? 15 : 0);
      if (w.weapons.length < LOADOUT.weapons) return 30 + (favor.includes(c.id) ? 20 : 0);
      return 5;
    }
    if (c.kind === "passive") {
      const evoNeed = w.weapons.some((x) => WEAPONS.find((d) => d.id === x.id)?.evo?.passive === c.id);
      return ({ might: 28, haste: 26, vigor: 22, area: 20, regen: 14, magnet: 12, swift: 12, multi: 18 }[c.id] ?? 10) + (evoNeed ? 12 : 0);
    }
    return 1;
  };
  return [...cs].sort((a, b) => score(b) - score(a))[0];
}

/** favor は優先する武器。持ち込みを省くと、favor の武器と進化の相方を持ち込む */
export function botRun(cfg: RunConfig, favor: string[] = []): BotResult {
  const w = new World({ ...cfg, loadout: cfg.loadout ?? autoLoadout(cfg.char.weapon, favor) });
  const dt = 1 / 30;
  let wander = 0;
  let levelAtBoss = 0;
  let bossT0 = -1;
  while (w.state === "play" && w.t < cfg.stage.bossAt + BOT_BOSS_LIMIT) {
    while (w.pendingChests > 0 || w.pendingLevels > 0) w.pick(choose(w, w.choices(3), favor));
    let dx0 = 0;
    let dy0 = 0;
    for (const e of w.near(w.px, w.py, 170)) {
      const dx = w.px - e.x;
      const dy = w.py - e.y;
      const d = Math.max(8, Math.hypot(dx, dy) - e.r);
      const k = (e.boss ? 1.5 : 1) * (40 / d) * (40 / d);
      dx0 += (dx / d) * k;
      dy0 += (dy / d) * k;
    }
    for (const p of w.projs) {
      if (p.kind !== "ebullet") continue;
      const dx = w.px - p.x;
      const dy = w.py - p.y;
      const d = Math.max(8, Math.hypot(dx, dy));
      if (d < 90) {
        dx0 += (dx / d) * (30 / d) * 3;
        dy0 += (dy / d) * (30 / d) * 3;
      }
    }
    // 追い詰められないよう、逃げる向きを少し回す
    let mx = dx0 * 0.87 - dy0 * 0.5;
    let my = dx0 * 0.5 + dy0 * 0.87;
    const danger = Math.hypot(mx, my);
    if (danger > 3) {
      mx = (mx / danger) * 3;
      my = (my / danger) * 3;
    }
    // ボスとは距離を保って周りを回る。逃げ続けると攻撃が届かない。初期武器が身のまわりを攻撃する武器なら、その届く距離まで寄る
    if (w.boss && !w.boss.dead) {
      const bx = w.boss.x - w.px;
      const by = w.boss.y - w.py;
      const d = Math.max(1, Math.hypot(bx, by));
      const main = w.weapons[0];
      const far = main.id === "orbit" || main.id === "aura" ? Math.min(130, w.stat(main).area + 25) : 130;
      const want = d > far ? 1 : d < Math.min(75, far - 40) ? -1 : 0;
      mx += (bx / d) * want * 1.4 + (-by / d) * 0.9;
      my += (by / d) * want * 1.4 + (bx / d) * 0.9;
    }
    // 経験値はいつも拾いに行く。人も危なくない範囲で拾い続ける
    let best = null as null | { x: number; y: number; d: number };
    for (const p of w.pickups) {
      const d = Math.hypot(p.x - w.px, p.y - w.py);
      const v = d - (p.kind === "chest" || p.kind === "bag" ? 200 : 0);
      if (d < 420 && (!best || v < best.d)) best = { x: p.x, y: p.y, d: v };
    }
    if (best) {
      const d = Math.max(1, Math.hypot(best.x - w.px, best.y - w.py));
      mx += ((best.x - w.px) / d) * 1.1;
      my += ((best.y - w.py) / d) * 1.1;
    } else {
      wander += dt * 0.5;
      mx += Math.cos(wander) * 0.5;
      my += Math.sin(wander) * 0.5;
    }
    w.step(dt, mx, my);
    if (!levelAtBoss && w.bossSpawned) {
      levelAtBoss = w.level;
      bossT0 = w.t;
    }
    if ((w.state as string) === "dead" && w.revivesLeft > 0) w.revive();
  }
  const total = Object.values(w.dmgByType).reduce((a, b) => a + b, 0) || 1;
  return {
    clear: w.state === "clear",
    time: w.t,
    level: w.level,
    kills: w.kills,
    coins: w.coins,
    dps: Math.round(w.dmgDealt / Math.max(1, w.t)),
    bossHpLeft: w.boss ? Math.round((w.boss.hp / w.boss.maxHp) * 100) : -1,
    levelAtBoss,
    bossTime: w.state === "clear" ? Math.round(w.t - bossT0) : -1,
    bossDps: w.boss && w.t > bossT0 ? Math.round((w.boss.maxHp - Math.max(0, w.boss.hp)) / (w.t - bossT0)) : 0,
    build: [...w.weapons.map((x) => `${x.id}${x.evo ? "✦" : x.lv}`), "|", ...Object.entries(w.passives).map(([id, lv]) => `${id}${lv}`)].join(" "),
    dmgShare: Object.fromEntries(Object.entries(w.dmgByType).map(([k, v]) => [k, Math.round((v / total) * 100)])),
  };
}
