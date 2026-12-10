// サバイバーの1回分の進行。描画と入力から切り離してあるので、ボットでも同じものを回せる
import { Rng } from "../../core/rng";
import {
  BOSS_BASE, CHARS, ENEMIES, HARD, LOADOUT, PASSIVES, WEAPONS, WEAPON_MAX, masteryMul, passiveEffect,
  type CharDef, type DType, type EnemyDef, type Loadout, type SurvivorStage, type WeaponDef, type WeaponLv,
} from "./data";

export interface Enemy {
  id: number;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  r: number;
  speed: number;
  dmg: number;
  slowUntil: number;
  slowMul: number;
  lastHit: Record<string, number>;
  boss: boolean;
  elite: boolean;
  t: number;
  dash: number;
  flash: number;
  resist: Partial<Record<DType, number>>;
  hue: number;
  dead?: boolean;
}

export interface Proj {
  kind: "bolt" | "missile" | "boomerang" | "ebullet";
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  r: number;
  pierce: number;
  life: number;
  age: number;
  hit: Set<number>;
  area: number;
  target?: Enemy;
  hue: number;
  dead?: boolean;
}

export interface Pickup {
  kind: "xp" | "heal" | "magnet" | "coin" | "bag" | "chest";
  x: number;
  y: number;
  v: number;
  pulled: boolean;
  dead?: boolean;
}

export interface Effect {
  kind: "ring" | "chain" | "beam" | "text" | "burst";
  x: number;
  y: number;
  life: number;
  max: number;
  hue: number;
  r?: number;
  pts?: [number, number][];
  ang?: number;
  len?: number;
  w?: number;
  text?: string;
}

export interface OwnedWeapon {
  id: string;
  lv: number;
  cdT: number;
  evo: boolean;
}

export interface Choice {
  kind: "weapon" | "passive" | "evo" | "heal" | "coin";
  id: string;
  name: string;
  icon: string;
  hue: number;
  lv: number;
  desc: string;
}

export interface MetaLevels {
  [id: string]: number;
}

export interface RunConfig {
  stage: SurvivorStage;
  char: CharDef;
  meta: MetaLevels;
  seed: number;
  dash?: boolean;
  /** 何周目か。2周目以降は敵が強い */
  hard?: boolean;
  /** レベルアップに出す武器とパッシブ。省くと全部 */
  loadout?: Loadout;
  /** 武器・パッシブの id ごとの熟練度 */
  mastery?: Record<string, number>;
}

const VIEW_R = 520;
const MAX_ENEMIES = 420;
/** 精鋭が出る間隔（秒） */
export const ELITE_EVERY = 30;

export function xpNeed(level: number): number {
  return Math.floor(2 + 1.2 * Math.pow(level, 2.2));
}

export class World {
  cfg: RunConfig;
  rng: Rng;
  t = 0;
  enemies: Enemy[] = [];
  projs: Proj[] = [];
  pickups: Pickup[] = [];
  fx: Effect[] = [];
  nextId = 1;
  px = 0;
  py = 0;
  facing = 0;
  hp: number;
  maxHp: number;
  level = 1;
  xp = 0;
  weapons: OwnedWeapon[] = [];
  passives: Record<string, number> = {};
  pendingLevels = 0;
  pendingChests = 0;
  invuln = 0;
  kills = 0;
  coins = 0;
  revivesLeft: number;
  state: "play" | "dead" | "clear" = "play";
  bossSpawned = false;
  boss: Enemy | null = null;
  spawnAcc: Record<string, number> = {};
  dmgDealt = 0;
  dmgByType: Record<DType, number> = { proj: 0, area: 0, beam: 0, chain: 0 };
  private grid = new Map<number, Enemy[]>();
  private eliteAt = ELITE_EVERY;
  sfxQueue: string[] = [];

  constructor(cfg: RunConfig) {
    this.cfg = cfg;
    this.rng = new Rng(cfg.seed);
    this.maxHp = 100 + (cfg.char.bonus.hp ?? 0) + (cfg.meta.hp ?? 0) * 15;
    this.hp = this.maxHp;
    this.revivesLeft = cfg.meta.revival ?? 0;
    this.weapons.push({ id: cfg.char.weapon, lv: 1, cdT: 0.3, evo: false });
    if (cfg.dash) {
      this.level = 3;
      this.pendingLevels = 2;
    }
  }

  // ---- 能力値 ----
  pl(id: string): number {
    return this.passives[id] ?? 0;
  }
  /** パッシブ id がレベル lv（省くといま）のときの効果 */
  pe(id: string, lv = this.pl(id)): number {
    return passiveEffect(PASSIVES.find((p) => p.id === id)!, lv, this.mastery(id));
  }
  mastery(id: string): number {
    return this.cfg.mastery?.[id] ?? 0;
  }
  dmgMul(): number {
    return (1 + this.pe("might")) * (1 + (this.cfg.meta.power ?? 0) * 0.08) * (1 + (this.cfg.char.bonus.dmg ?? 0));
  }
  cdMul(): number {
    return (1 - this.pe("haste")) * (1 - (this.cfg.meta.haste ?? 0) * 0.04);
  }
  areaMul(): number {
    return (1 + this.pe("area")) * (1 + (this.cfg.char.bonus.area ?? 0));
  }
  speed(): number {
    return 160 * (1 + this.pe("swift")) * (1 + (this.cfg.meta.speed ?? 0) * 0.05) * (1 + (this.cfg.char.bonus.speed ?? 0));
  }
  pickupR(): number {
    return 60 * (1 + this.pe("magnet")) * (1 + (this.cfg.meta.magnet ?? 0) * 0.2);
  }
  stat(w: OwnedWeapon): WeaponLv {
    const def = WEAPONS.find((d) => d.id === w.id)!;
    const s = { ...def.levels[w.lv - 1] };
    if (w.evo && def.evo) {
      for (const [k, m] of Object.entries(def.evo.mul)) s[k as keyof WeaponLv] *= m!;
      s.count = Math.round(s.count);
    }
    s.dmg *= this.dmgMul() * masteryMul(this.mastery(w.id));
    s.cd *= this.cdMul();
    s.area *= def.id === "laser" ? 1 + (this.areaMul() - 1) * 0.5 : this.areaMul();
    if (["bolt", "missile", "boomerang", "chain"].includes(def.id)) s.count += this.pe("multi");
    return s;
  }

  // ---- 1ステップ ----
  step(dt: number, mx: number, my: number) {
    if (this.state !== "play" || this.pendingLevels > 0 || this.pendingChests > 0) return;
    this.t += dt;
    const len = Math.hypot(mx, my);
    if (len > 0.05) {
      const k = Math.min(1, len);
      this.px += (mx / len) * this.speed() * k * dt;
      this.py += (my / len) * this.speed() * k * dt;
      this.facing = Math.atan2(my, mx);
    }
    this.invuln = Math.max(0, this.invuln - dt);
    const regen = this.pe("regen");
    if (regen) this.hp = Math.min(this.maxHp, this.hp + regen * dt);
    this.spawn(dt);
    this.buildGrid();
    this.fireWeapons(dt);
    this.updateProjs(dt);
    this.updateEnemies(dt);
    this.updatePickups(dt);
    this.fx = this.fx.filter((f) => (f.life += dt) < f.max);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.projs.some((p) => p.dead)) this.projs = this.projs.filter((p) => !p.dead);
    if (this.pickups.some((p) => p.dead)) this.pickups = this.pickups.filter((p) => !p.dead);
    if (this.hp <= 0) {
      if (this.revivesLeft > 0) {
        this.revivesLeft--;
        this.revive();
      } else this.state = "dead";
    }
  }

  revive() {
    this.hp = this.maxHp;
    this.invuln = 2.5;
    this.state = "play";
    this.nova(260, 9999, "area", 0);
    this.sfxQueue.push("levelup");
  }

  private spawnAt(def: EnemyDef, opt: { elite?: boolean; boss?: boolean } = {}): Enemy {
    const st = this.cfg.stage;
    const a = this.rng.next() * Math.PI * 2;
    const hard = this.cfg.hard ? HARD.hp : 1;
    const timeMul = 1 + (this.t / 60) * st.hpGrowth;
    let hp = def.hp * st.hpMul * timeMul * hard;
    let r = def.r;
    if (opt.elite) {
      hp *= 10;
      r *= 1.7;
    }
    const e: Enemy = {
      id: this.nextId++, def, x: this.px + Math.cos(a) * VIEW_R, y: this.py + Math.sin(a) * VIEW_R,
      hp, maxHp: hp, r, speed: def.speed * (opt.elite ? 0.85 : 1), dmg: def.dmg * st.dmgMul * (this.cfg.hard ? HARD.dmg : 1),
      slowUntil: 0, slowMul: 1, lastHit: {}, boss: !!opt.boss, elite: !!opt.elite, t: this.rng.next() * 3, dash: 0, flash: 0,
      resist: def.resist, hue: def.hue,
    };
    this.enemies.push(e);
    return e;
  }

  private spawn(dt: number) {
    const st = this.cfg.stage;
    const wave = st.waves.find((w) => this.t >= w.t0 && this.t < w.t1) ?? st.waves[st.waves.length - 1];
    if (this.enemies.length < MAX_ENEMIES) {
      for (const [id, rate] of Object.entries(wave.rates)) {
        this.spawnAcc[id] = (this.spawnAcc[id] ?? 0) + rate * dt;
        while (this.spawnAcc[id] >= 1) {
          this.spawnAcc[id] -= 1;
          const def = ENEMIES.find((e) => e.id === id)!;
          // 群れは固まって出す
          const n = def.trait === "swarm" ? 4 : 1;
          for (let k = 0; k < n; k++) this.spawnAt(def);
        }
      }
    }
    if (this.t >= this.eliteAt && !this.bossSpawned) {
      this.eliteAt += ELITE_EVERY;
      const pickId = this.rng.pick(st.featured);
      const def = ENEMIES.find((e) => e.id === pickId)!;
      this.spawnAt(def, { elite: true });
      this.sfxQueue.push("charge");
    }
    if (!this.bossSpawned && this.t >= st.bossAt) {
      this.bossSpawned = true;
      const b = st.boss;
      const hard = this.cfg.hard ? HARD.hp : 1;
      const hp = st.bossHp * hard;
      const a = this.rng.next() * Math.PI * 2;
      this.boss = {
        id: this.nextId++, def: { ...ENEMIES[1], id: "boss", name: b.name, hp, r: BOSS_BASE.r, speed: BOSS_BASE.speed, dmg: BOSS_BASE.dmg, xp: BOSS_BASE.xp, trait: "none" },
        x: this.px + Math.cos(a) * 380, y: this.py + Math.sin(a) * 380, hp, maxHp: hp, r: BOSS_BASE.r, speed: BOSS_BASE.speed,
        dmg: BOSS_BASE.dmg * st.dmgMul * (this.cfg.hard ? HARD.dmg : 1), slowUntil: 0, slowMul: 1, lastHit: {}, boss: true, elite: false, t: 0, dash: 0, flash: 0, resist: b.resist, hue: b.hue,
      };
      this.enemies.push(this.boss);
      this.sfxQueue.push("boom");
    }
  }

  private key(cx: number, cy: number) {
    return (cx + 5000) * 10007 + (cy + 5000);
  }

  private buildGrid() {
    this.grid.clear();
    for (const e of this.enemies) {
      if (e.dead) continue;
      const k = this.key(Math.floor(e.x / 64), Math.floor(e.y / 64));
      let list = this.grid.get(k);
      if (!list) this.grid.set(k, (list = []));
      list.push(e);
    }
  }

  /** (x, y) から r 以内の敵 */
  near(x: number, y: number, r: number): Enemy[] {
    const out: Enemy[] = [];
    const c0 = Math.floor((x - r - 40) / 64);
    const c1 = Math.floor((x + r + 40) / 64);
    const r0 = Math.floor((y - r - 40) / 64);
    const r1 = Math.floor((y + r + 40) / 64);
    for (let cx = c0; cx <= c1; cx++) {
      for (let cy = r0; cy <= r1; cy++) {
        const list = this.grid.get(this.key(cx, cy));
        if (!list) continue;
        for (const e of list) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - x, e.y - y);
          if (d <= r + e.r) out.push(e);
        }
      }
    }
    return out;
  }

  nearest(x: number, y: number, maxR = 600, exclude?: Set<number>): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxR;
    for (const e of this.enemies) {
      if (e.dead || exclude?.has(e.id)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  hit(e: Enemy, dmg: number, dtype: DType, kx = 0, ky = 0) {
    if (e.dead) return;
    const mul = e.resist[dtype] ?? 1;
    const d = dmg * mul;
    e.hp -= d;
    e.flash = 0.08;
    this.dmgDealt += d;
    this.dmgByType[dtype] += d;
    if (!e.boss && kx | ky) {
      e.x += kx;
      e.y += ky;
    }
    if (this.fx.length < 160) this.fx.push({ kind: "text", x: e.x, y: e.y - e.r, life: 0, max: 0.5, hue: mul > 1.05 ? 50 : mul < 0.95 ? 220 : 0, text: `${Math.round(d)}${mul > 1.05 ? "!" : ""}` });
    if (e.hp <= 0) this.kill(e);
  }

  private kill(e: Enemy) {
    e.dead = true;
    this.kills++;
    this.fx.push({ kind: "burst", x: e.x, y: e.y, life: 0, max: 0.35, hue: e.hue, r: e.r });
    if (e.boss) {
      this.state = "clear";
      this.sfxQueue.push("win");
      return;
    }
    this.pickups.push({ kind: "xp", x: e.x, y: e.y, v: e.def.xp * (e.elite ? 10 : 1), pulled: false });
    const roll = this.rng.next();
    if (e.elite) {
      this.pickups.push({ kind: "chest", x: e.x + 10, y: e.y, v: 1, pulled: false });
      if (this.rng.chance(0.12)) this.pickups.push({ kind: "bag", x: e.x - 12, y: e.y, v: this.coinDrop() * 8, pulled: false });
    } else if (roll < 0.0006) this.pickups.push({ kind: "bag", x: e.x, y: e.y, v: this.coinDrop() * 3, pulled: false });
    else if (roll < 0.005) this.pickups.push({ kind: "heal", x: e.x, y: e.y, v: 30, pulled: false });
    else if (roll < 0.0065) this.pickups.push({ kind: "magnet", x: e.x, y: e.y, v: 0, pulled: false });
    else if (roll < 0.04) this.pickups.push({ kind: "coin", x: e.x, y: e.y, v: this.coinDrop(), pulled: false });
    if (e.def.trait === "split" && e.r > 9) {
      for (let k = 0; k < 2; k++) {
        const c = this.spawnAt(e.def);
        c.x = e.x + (k ? 10 : -10);
        c.y = e.y;
        c.r = e.r * 0.65;
        c.hp = c.maxHp = e.maxHp * 0.35;
        c.speed = e.speed * 1.3;
      }
    }
  }

  // ---- 武器 ----
  private fireWeapons(dt: number) {
    for (const w of this.weapons) {
      const s = this.stat(w);
      const def = WEAPONS.find((d) => d.id === w.id)!;
      if (w.id === "orbit") {
        this.orbit(w, s, def);
        continue;
      }
      w.cdT -= dt;
      if (w.cdT > 0) continue;
      w.cdT += s.cd;
      if (w.cdT < 0) w.cdT = s.cd;
      switch (w.id) {
        case "bolt": {
          const used = new Set<number>();
          for (let i = 0; i < s.count; i++) {
            const tgt = this.nearest(this.px, this.py, 520, used);
            if (tgt) used.add(tgt.id);
            const a = tgt ? Math.atan2(tgt.y - this.py, tgt.x - this.px) : this.facing + (i - (s.count - 1) / 2) * 0.2;
            this.projs.push({ kind: "bolt", x: this.px, y: this.py, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, dmg: s.dmg, r: s.area, pierce: s.pierce, life: s.duration, age: 0, hit: new Set(), area: 0, hue: def.hue });
          }
          this.sfxQueue.push("shoot");
          break;
        }
        case "aura": {
          for (const e of this.near(this.px, this.py, s.area)) {
            this.hit(e, s.dmg, "area");
            e.slowUntil = this.t + 0.6;
            e.slowMul = 0.8;
          }
          break;
        }
        case "laser": {
          const tgt = this.nearest(this.px, this.py, 500);
          const base = tgt ? Math.atan2(tgt.y - this.py, tgt.x - this.px) : this.facing;
          for (let i = 0; i < s.count; i++) {
            const a = base + (i - (s.count - 1) / 2) * 0.35;
            this.beam(a, s.speed, s.area, s.dmg, def.hue, s.duration);
          }
          this.sfxQueue.push("shoot");
          break;
        }
        case "chain": {
          for (let c = 0; c < s.count; c++) {
            const hit = new Set<number>();
            let cur = this.nearest(this.px, this.py, s.area * 1.6);
            const pts: [number, number][] = [[this.px, this.py]];
            for (let j = 0; cur && j < s.pierce; j++) {
              hit.add(cur.id);
              pts.push([cur.x, cur.y]);
              this.hit(cur, s.dmg, "chain");
              cur = this.nearest(cur.x, cur.y, s.area, hit);
            }
            if (pts.length > 1) this.fx.push({ kind: "chain", x: 0, y: 0, life: 0, max: 0.22, hue: def.hue, pts });
          }
          break;
        }
        case "missile": {
          for (let i = 0; i < s.count; i++) {
            const cands = this.near(this.px, this.py, 450);
            const tgt = cands.length ? this.rng.pick(cands) : null;
            const a = this.rng.next() * Math.PI * 2;
            this.projs.push({ kind: "missile", x: this.px, y: this.py, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, dmg: s.dmg, r: 6, pierce: 1, life: s.duration, age: 0, hit: new Set(), area: s.area, target: tgt ?? undefined, hue: def.hue });
          }
          break;
        }
        case "nova":
          this.nova(s.area, s.dmg, "area", def.hue, s.duration);
          break;
        case "boomerang": {
          for (let i = 0; i < s.count; i++) {
            const tgt = this.nearest(this.px, this.py, 450);
            const a = (tgt ? Math.atan2(tgt.y - this.py, tgt.x - this.px) : this.facing) + (i - (s.count - 1) / 2) * 0.5;
            this.projs.push({ kind: "boomerang", x: this.px, y: this.py, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, dmg: s.dmg, r: s.area, pierce: 999, life: s.duration, age: 0, hit: new Set(), area: 0, hue: def.hue });
          }
          break;
        }
      }
    }
  }

  private orbit(w: OwnedWeapon, s: WeaponLv, def: WeaponDef) {
    for (let i = 0; i < s.count; i++) {
      const a = this.t * s.speed + (i / s.count) * Math.PI * 2;
      const bx = this.px + Math.cos(a) * s.area;
      const by = this.py + Math.sin(a) * s.area;
      for (const e of this.near(bx, by, 14)) {
        const last = e.lastHit[w.id] ?? -9;
        if (this.t - last < s.cd) continue;
        e.lastHit[w.id] = this.t;
        const kx = (e.x - this.px) / Math.max(1, Math.hypot(e.x - this.px, e.y - this.py));
        const ky = (e.y - this.py) / Math.max(1, Math.hypot(e.x - this.px, e.y - this.py));
        this.hit(e, s.dmg, def.dtype, kx * 8, ky * 8);
      }
    }
  }

  private beam(a: number, len: number, w: number, dmg: number, hue: number, dur: number) {
    const ex = this.px + Math.cos(a) * len;
    const ey = this.py + Math.sin(a) * len;
    for (const e of this.near((this.px + ex) / 2, (this.py + ey) / 2, len / 2 + 20)) {
      const t = Math.max(0, Math.min(1, ((e.x - this.px) * (ex - this.px) + (e.y - this.py) * (ey - this.py)) / (len * len)));
      const cx = this.px + (ex - this.px) * t;
      const cy = this.py + (ey - this.py) * t;
      if (Math.hypot(e.x - cx, e.y - cy) <= w / 2 + e.r) this.hit(e, dmg, "beam");
    }
    this.fx.push({ kind: "beam", x: this.px, y: this.py, life: 0, max: dur, hue, ang: a, len, w });
  }

  private nova(r: number, dmg: number, dtype: DType, hue: number, slow = 0) {
    for (const e of this.near(this.px, this.py, r)) {
      this.hit(e, dmg, dtype);
      if (slow) {
        e.slowUntil = this.t + slow;
        e.slowMul = 0.45;
      }
    }
    this.fx.push({ kind: "ring", x: this.px, y: this.py, life: 0, max: 0.4, hue, r });
  }

  private explode(x: number, y: number, r: number, dmg: number, hue: number) {
    for (const e of this.near(x, y, r)) this.hit(e, dmg, "area");
    this.fx.push({ kind: "ring", x, y, life: 0, max: 0.3, hue, r });
  }

  private updateProjs(dt: number) {
    for (const p of this.projs) {
      p.age += dt;
      if (p.age > p.life) {
        if (p.kind === "missile") this.explode(p.x, p.y, p.area, p.dmg, p.hue);
        p.dead = true;
        continue;
      }
      if (p.kind === "missile") {
        if (!p.target || p.target.dead) p.target = this.nearest(p.x, p.y, 400) ?? undefined;
        if (p.target) {
          const a = Math.atan2(p.target.y - p.y, p.target.x - p.x);
          const sp = Math.min(380, 120 + p.age * 500);
          p.vx += (Math.cos(a) * sp - p.vx) * Math.min(1, dt * 6);
          p.vy += (Math.sin(a) * sp - p.vy) * Math.min(1, dt * 6);
        }
      } else if (p.kind === "boomerang") {
        const half = p.life / 2;
        if (p.age > half) {
          const a = Math.atan2(this.py - p.y, this.px - p.x);
          const sp = Math.hypot(p.vx, p.vy);
          p.vx = Math.cos(a) * sp;
          p.vy = Math.sin(a) * sp;
          if (p.age - dt <= half) p.hit.clear();
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "ebullet") {
        if (this.invuln <= 0 && Math.hypot(p.x - this.px, p.y - this.py) < p.r + 10) {
          this.hurt(p.dmg);
          p.dead = true;
        }
        continue;
      }
      for (const e of this.near(p.x, p.y, p.r)) {
        if (p.hit.has(e.id)) continue;
        p.hit.add(e.id);
        if (p.kind === "missile") {
          this.explode(p.x, p.y, p.area, p.dmg, p.hue);
          p.dead = true;
          break;
        }
        const sp = Math.hypot(p.vx, p.vy) || 1;
        this.hit(e, p.dmg, "proj", (p.vx / sp) * 4, (p.vy / sp) * 4);
        if (--p.pierce <= 0) {
          p.dead = true;
          break;
        }
      }
    }
  }

  private hurt(d: number) {
    const dmg = Math.max(1, d - (this.cfg.meta.armor ?? 0));
    this.hp -= dmg;
    this.invuln = 0.35;
    this.sfxQueue.push("hit");
    this.fx.push({ kind: "text", x: this.px, y: this.py - 20, life: 0, max: 0.6, hue: 350, text: `-${Math.round(dmg)}` });
  }

  private updateEnemies(dt: number) {
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      const dx = this.px - e.x;
      const dy = this.py - e.y;
      const d = Math.hypot(dx, dy) || 1;
      let sp = e.speed * (this.t < e.slowUntil ? e.slowMul : 1);
      let dirx = dx / d;
      let diry = dy / d;
      const trait = e.def.trait;
      if (e.boss) this.bossAct(e, dt, dirx, diry);
      else if (trait === "shooter") {
        if (d < 220) {
          dirx = -dirx;
          diry = -diry;
          sp *= 0.6;
        } else if (d < 280) sp = 0;
        if (e.t > 2.6) {
          e.t = 0;
          this.projs.push({ kind: "ebullet", x: e.x, y: e.y, vx: (dx / d) * 170, vy: (dy / d) * 170, dmg: e.dmg, r: 5, pierce: 1, life: 4, age: 0, hit: new Set(), area: 0, hue: e.hue });
        }
      } else if (trait === "dasher") {
        if (e.t > 3.2 && d < 320) {
          e.t = 0;
          e.dash = 0.45;
        }
        if (e.dash > 0) {
          e.dash -= dt;
          sp *= 4;
        }
      }
      e.x += dirx * sp * dt;
      e.y += diry * sp * dt;
      // 遠く離れすぎた敵は画面の外側へ回り込ませる
      if (d > VIEW_R * 1.6 && !e.boss) {
        const a = Math.atan2(-dy, -dx) + Math.PI + (this.rng.next() - 0.5);
        e.x = this.px + Math.cos(a) * VIEW_R;
        e.y = this.py + Math.sin(a) * VIEW_R;
      }
      if (this.invuln <= 0 && d < e.r + 11) this.hurt(e.dmg);
    }
    // ゆるい押し合い。同じマスの中だけ見る
    for (const list of this.grid.values()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const overlap = a.r + b.r - d;
          if (overlap > 0) {
            const k = (overlap / d) * 0.3;
            a.x -= dx * k;
            a.y -= dy * k;
            b.x += dx * k;
            b.y += dy * k;
          }
        }
      }
    }
  }

  private bossAct(e: Enemy, _dt: number, dirx: number, diry: number) {
    const pat = this.cfg.stage.boss.pattern;
    const shoot = (a: number, sp = 150) => this.projs.push({ kind: "ebullet", x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: e.dmg * 0.6, r: 7, pierce: 1, life: 6, age: 0, hit: new Set(), area: 0, hue: e.hue });
    if (pat === "ring" && e.t > 2.8) {
      e.t = 0;
      const n = this.cfg.hard ? 20 : 14;
      for (let i = 0; i < n; i++) shoot((i / n) * Math.PI * 2);
    } else if (pat === "spiral" && e.t > 0.22) {
      e.t = 0;
      const base = this.t * 1.7;
      shoot(base);
      shoot(base + Math.PI);
    } else if (pat === "burst" && e.t > 2.2) {
      e.t = 0;
      const a = Math.atan2(diry, dirx);
      for (let i = -2; i <= 2; i++) shoot(a + i * 0.2, 190);
    }
  }

  private updatePickups(dt: number) {
    const pr = this.pickupR();
    for (const p of this.pickups) {
      const dx = this.px - p.x;
      const dy = this.py - p.y;
      const d = Math.hypot(dx, dy);
      if (!p.pulled && d < pr) p.pulled = true;
      if (p.pulled) {
        const sp = 420;
        p.x += (dx / (d || 1)) * sp * dt;
        p.y += (dy / (d || 1)) * sp * dt;
      }
      if (d < 16) {
        p.dead = true;
        this.collect(p);
      }
    }
  }

  private collect(p: Pickup) {
    switch (p.kind) {
      case "xp": {
        this.xp += p.v * (1 + (this.cfg.meta.growth ?? 0) * 0.08);
        while (this.xp >= xpNeed(this.level)) {
          this.xp -= xpNeed(this.level);
          this.level++;
          this.pendingLevels++;
          this.sfxQueue.push("levelup");
        }
        this.sfxQueue.push("pickup");
        break;
      }
      case "heal":
        this.hp = Math.min(this.maxHp, this.hp + p.v);
        break;
      case "magnet":
        for (const q of this.pickups) if (q.kind === "xp") q.pulled = true;
        break;
      case "coin":
        this.coins += p.v;
        this.sfxQueue.push("coin");
        break;
      case "bag":
        this.coins += p.v;
        this.sfxQueue.push("bag");
        this.fx.push({ kind: "text", x: this.px, y: this.py - 34, life: 0, max: 1.4, hue: 45, text: `🪙+${p.v}` });
        break;
      case "chest":
        this.pendingChests++;
        break;
    }
  }

  // ---- レベルアップ ----
  /** 敵が落とすコイン1枚ぶんの量。後半のステージほど多い */
  coinDrop(): number {
    return Math.round(3 + this.cfg.stage.id * 1.5);
  }

  choices(n = 3): Choice[] {
    const out: Choice[] = [];
    const evo = this.evoCandidates();
    out.push(...evo);
    const pool: Choice[] = [];
    const lo = this.cfg.loadout;
    for (const w of this.weapons) {
      const def = WEAPONS.find((d) => d.id === w.id)!;
      if (w.lv < WEAPON_MAX) pool.push({ kind: "weapon", id: w.id, name: def.name, icon: "w", hue: def.hue, lv: w.lv + 1, desc: def.desc });
    }
    if (this.weapons.length < LOADOUT.weapons) {
      for (const def of WEAPONS) {
        if (this.weapons.some((w) => w.id === def.id) || (lo && !lo.weapons.includes(def.id))) continue;
        pool.push({ kind: "weapon", id: def.id, name: def.name, icon: "w", hue: def.hue, lv: 1, desc: def.desc });
      }
    }
    const owned = Object.keys(this.passives);
    for (const p of PASSIVES) {
      const lv = this.passives[p.id] ?? 0;
      if (lv >= p.max) continue;
      if (lv === 0 && (owned.length >= LOADOUT.passives || (lo && !lo.passives.includes(p.id)))) continue;
      pool.push({ kind: "passive", id: p.id, name: p.name, icon: p.icon, hue: 0, lv: lv + 1, desc: p.text(this.pe(p.id, lv + 1)) });
    }
    this.rng.shuffle(pool);
    // 持っている武器の強化を少し出やすくする
    pool.sort((a, b) => Number(b.kind === "weapon" && b.lv > 1) - Number(a.kind === "weapon" && a.lv > 1) || 0);
    const mixed = this.rng.shuffle(pool.slice(0, Math.max(n + 2, 5)));
    for (const c of mixed) {
      if (out.length >= n) break;
      if (!out.some((o) => o.id === c.id)) out.push(c);
    }
    if (out.length === 0) {
      out.push({ kind: "heal", id: "heal", name: "回復", icon: "💖", hue: 0, lv: 0, desc: "HPを50回復" });
      out.push({ kind: "coin", id: "coin", name: "コイン", icon: "🪙", hue: 0, lv: 0, desc: "ネオンコイン+50" });
    }
    return out.slice(0, Math.max(n, evo.length));
  }

  evoCandidates(): Choice[] {
    const out: Choice[] = [];
    for (const w of this.weapons) {
      const def = WEAPONS.find((d) => d.id === w.id)!;
      if (def.evo && !w.evo && w.lv >= WEAPON_MAX && (this.passives[def.evo.passive] ?? 0) > 0) {
        out.push({ kind: "evo", id: w.id, name: def.evo.name, icon: "✨", hue: def.hue, lv: WEAPON_MAX + 1, desc: `進化！${def.evo.desc}` });
      }
    }
    return out;
  }

  pick(c: Choice) {
    if (c.kind === "weapon") {
      const w = this.weapons.find((x) => x.id === c.id);
      if (w) w.lv++;
      else this.weapons.push({ id: c.id, lv: 1, cdT: 0.2, evo: false });
    } else if (c.kind === "passive") {
      const before = this.pe(c.id);
      this.passives[c.id] = (this.passives[c.id] ?? 0) + 1;
      if (c.id === "vigor") {
        const up = Math.round(this.pe(c.id) - before);
        this.maxHp += up;
        this.hp += up;
      }
    } else if (c.kind === "evo") {
      const w = this.weapons.find((x) => x.id === c.id);
      if (w) w.evo = true;
    } else if (c.kind === "heal") this.hp = Math.min(this.maxHp, this.hp + 50);
    else if (c.kind === "coin") this.coins += 50;
    if (this.pendingChests > 0) this.pendingChests--;
    else if (this.pendingLevels > 0) this.pendingLevels--;
  }
}

export function charById(id: string): CharDef {
  return CHARS.find((c) => c.id === id) ?? CHARS[0];
}
