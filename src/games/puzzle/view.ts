// パズルの盤面をキャンバスに描き、入れ替えの入力と連鎖の演出を受け持つ
import { play, playCombo, vibrate } from "../../core/audio";
import { Board, goalsDone, type Phase, type StageDef, type Tile } from "./engine";
import { TILE_HUES, drawCrate, drawIce, tileSprite } from "./tiles";

interface Disp {
  x: number;
  y: number;
  vy: number;
  scale: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
  size: number;
}

interface Blast {
  kind: string;
  x: number;
  y: number;
  t: number;
}

export interface ViewEvents {
  onChange: () => void;
  onSettled: () => void;
  onCombo: (combo: number) => void;
  onHammer: () => void;
}

export class PuzzleView {
  board: Board;
  def: StageDef;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cell = 40;
  dpr = Math.min(2, devicePixelRatio || 1);
  shown: NonNullable<Phase["after"]>;
  disp = new Map<number, Disp>();
  queue: Phase[] = [];
  busy = false;
  waitUntil = 0;
  particles: Particle[] = [];
  blasts: Blast[] = [];
  floaters: { text: string; x: number; y: number; t: number }[] = [];
  sel: [number, number] | null = null;
  drag: { x: number; y: number; px: number; py: number } | null = null;
  hammer = false;
  hint: [number, number, number, number] | null = null;
  lastInput = performance.now();
  raf = 0;
  last = performance.now();
  /** 次のフレームで必ず描く。盤面の外から状態を変えたとき（大きさの変更・シャッフル・タップ）に立てる */
  dirty = true;
  private lastDraw = 0;
  private wasMoving = true;
  ev: ViewEvents;
  dead = false;
  movesLeft = 0;
  movesUsed = 0;
  private swapAnim: { a: Disp; b: Disp; ax: number; ay: number; bx: number; by: number; t: number; done: () => void } | null = null;
  private tileIndex = new Map<number, Tile>();
  private tileIndexOf: (Tile | null)[] | null = null;

  constructor(canvas: HTMLCanvasElement, board: Board, def: StageDef, ev: ViewEvents) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.board = board;
    this.def = def;
    this.ev = ev;
    this.shown = board.snapshot();
    this.layout();
    this.syncDisp(true);
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    addEventListener("pointerup", this.up);
    addEventListener("resize", this.layout);
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    removeEventListener("pointerup", this.up);
    removeEventListener("resize", this.layout);
  }

  layout = () => {
    const maxW = Math.min(this.canvas.parentElement?.clientWidth ?? 360, 460);
    const maxH = Math.max(260, innerHeight - 270);
    this.cell = Math.floor(Math.min(maxW / this.board.w, maxH / this.board.h));
    const w = this.cell * this.board.w;
    const h = this.cell * this.board.h;
    this.canvas.width = w * this.dpr;
    this.canvas.height = h * this.dpr;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.dirty = true;
  };

  /** shown の盤面に合わせて表示位置の目標を決める。新しいタイルは盤面の上から降らせる */
  syncDisp(instant = false) {
    const { w, h } = this.board;
    const alive = new Set<number>();
    for (let x = 0; x < w; x++) {
      let spawn = -1;
      for (let y = h - 1; y >= 0; y--) {
        const t = this.shown.tiles[y * w + x];
        if (!t) continue;
        alive.add(t.id);
        if (!this.disp.has(t.id)) this.disp.set(t.id, { x, y: instant ? y : spawn--, vy: 0, scale: 1 });
      }
    }
    for (const id of [...this.disp.keys()]) if (!alive.has(id)) this.disp.delete(id);
  }

  target(id: number): [number, number] | null {
    const i = this.shown.tiles.findIndex((t) => t?.id === id);
    if (i < 0) return null;
    return [i % this.board.w, Math.floor(i / this.board.w)];
  }

  cellAt(ev: PointerEvent): [number, number] | null {
    const r = this.canvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - r.left) / this.cell);
    const y = Math.floor((ev.clientY - r.top) / this.cell);
    return this.board.inside(x, y) ? [x, y] : null;
  }

  down = (ev: PointerEvent) => {
    ev.preventDefault();
    this.dirty = true;
    this.lastInput = performance.now();
    this.hint = null;
    if (this.busy) return;
    const c = this.cellAt(ev);
    if (!c) return;
    if (this.hammer) {
      this.useHammer(c[0], c[1]);
      return;
    }
    this.drag = { x: c[0], y: c[1], px: ev.clientX, py: ev.clientY };
  };

  move = (ev: PointerEvent) => {
    if (!this.drag || this.busy) return;
    const dx = ev.clientX - this.drag.px;
    const dy = ev.clientY - this.drag.py;
    const tile = this.shown.tiles[this.drag.y * this.board.w + this.drag.x];
    const d = tile && this.disp.get(tile.id);
    if (Math.hypot(dx, dy) < this.cell * 0.35) {
      // しきい値までは指の向きにタイルを少し付いてこさせる
      if (d) {
        const horiz = Math.abs(dx) > Math.abs(dy);
        d.x = this.drag.x + (horiz ? dx / this.cell : 0);
        d.y = this.drag.y + (horiz ? 0 : dy / this.cell);
      }
      return;
    }
    const { x, y } = this.drag;
    if (d) {
      d.x = x;
      d.y = y;
    }
    this.drag = null;
    this.sel = null;
    if (Math.abs(dx) > Math.abs(dy)) this.trySwap(x, y, x + Math.sign(dx), y);
    else this.trySwap(x, y, x, y + Math.sign(dy));
  };

  up = () => {
    if (!this.drag) return;
    this.dirty = true;
    const { x, y } = this.drag;
    this.drag = null;
    if (this.sel && Math.abs(this.sel[0] - x) + Math.abs(this.sel[1] - y) === 1) {
      const [sx, sy] = this.sel;
      this.sel = null;
      this.trySwap(sx, sy, x, y);
    } else {
      this.sel = this.sel && this.sel[0] === x && this.sel[1] === y ? null : [x, y];
    }
  };

  trySwap(ax: number, ay: number, bx: number, by: number) {
    if (this.busy || this.movesLeft <= 0) return;
    if (!this.board.inside(bx, by)) return;
    const a = this.shown.tiles[ay * this.board.w + ax];
    const b = this.shown.tiles[by * this.board.w + bx];
    if (!a || !b) return;
    const ok = this.board.canSwap(ax, ay, bx, by);
    this.busy = true;
    const da = this.disp.get(a.id)!;
    const db = this.disp.get(b.id)!;
    play("swap");
    // 入れ替えの見た目。だめな手なら戻す
    this.animateSwap(da, db, () => {
      if (!ok) {
        play("bad");
        vibrate(30);
        this.animateSwap(da, db, () => (this.busy = false));
        return;
      }
      this.movesLeft--;
      this.movesUsed++;
      // 表示の目標も入れ替えておく。入れ替え前のままだと、消える前に元の位置へ滑って戻って見える
      const tiles = [...this.shown.tiles];
      const ia = ay * this.board.w + ax;
      const ib = by * this.board.w + bx;
      [tiles[ia], tiles[ib]] = [tiles[ib], tiles[ia]];
      this.shown = { ...this.shown, tiles };
      const phases = this.board.move(ax, ay, bx, by);
      this.queue.push(...phases);
      this.ev.onChange();
    });
  }

  animateSwap(a: Disp, b: Disp, done: () => void) {
    this.swapAnim = { a, b, ax: a.x, ay: a.y, bx: b.x, by: b.y, t: 0, done };
  }

  useHammer(x: number, y: number) {
    const c = this.board.at(x, y);
    if (c.hole || (!c.tile && c.crate === 0)) return;
    this.hammer = false;
    this.busy = true;
    play("boom");
    vibrate(60);
    const phases = this.board.smash(x, y);
    this.queue.push(...phases);
    this.ev.onHammer();
    this.ev.onChange();
  }

  doShuffle() {
    if (this.busy) return;
    this.board.shuffle();
    this.shown = this.board.snapshot();
    for (const [id, d] of this.disp) {
      const t = this.target(id);
      if (t) {
        d.x = t[0];
        d.y = t[1] - 0.3;
      }
    }
    this.dirty = true;
    play("swap");
  }

  /** クリア後に残り手数を消化する演出 */
  bonusSparkle() {
    const { w, h } = this.board;
    for (let k = 0; k < 3; k++) {
      const x = Math.floor(Math.random() * w);
      const y = Math.floor(Math.random() * h);
      this.burst(x, y, Math.random() * 360, 12);
      this.blasts.push({ kind: Math.random() < 0.5 ? "lineH" : "lineV", x, y, t: 0 });
    }
  }

  burst(x: number, y: number, hue: number, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 5;
      this.particles.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2, life: 0.5 + Math.random() * 0.3, hue, size: 0.08 + Math.random() * 0.1 });
    }
  }

  private applyPhase(p: Phase) {
    for (const c of p.cleared) this.burst(c.x, c.y, c.color === -2 ? 30 : (TILE_HUES[c.color] ?? 0), c.special !== "none" ? 14 : 6);
    for (const b of p.blasts) this.blasts.push({ kind: b.kind, x: b.x, y: b.y, t: 0 });
    if (p.blasts.length) {
      play("boom");
      vibrate(40);
    } else if (p.combo < 2) play("match");
    if (p.combo >= 2) {
      playCombo(p.combo);
      if (p.combo >= 4) vibrate(20 + p.combo * 8);
      this.ev.onCombo(p.combo);
    }
    if (p.score > 0 && p.cleared.length) {
      const c = p.cleared[0];
      this.floaters.push({ text: `+${p.score}`, x: c.x + 0.5, y: c.y + 0.5, t: 0 });
    }
    if (p.after) this.shown = p.after;
    this.syncDisp();
    this.ev.onChange();
  }

  settled(): boolean {
    for (const [id, d] of this.disp) {
      const t = this.target(id);
      if (t && (Math.abs(d.x - t[0]) > 0.01 || Math.abs(d.y - t[1]) > 0.01)) return false;
    }
    return !this.swapAnim;
  }

  frame = (now: number) => {
    if (this.dead) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt, now);
    // 盤面が動いているときだけ毎フレーム描く。止まった盤面で光るもの・回るものしか無いときは 30fps、何も無ければ描かない
    const moving = this.busy || !!this.swapAnim || !!this.drag || this.particles.length > 0 || this.blasts.length > 0 || this.floaters.length > 0 || !this.settled();
    const ambient = !!this.sel || !!this.hint || this.hammer || this.shown.tiles.some((t) => t?.special === "prism");
    if (moving || this.wasMoving || this.dirty || (ambient && now - this.lastDraw >= 33)) {
      this.draw(now);
      this.lastDraw = now;
      this.dirty = false;
    }
    // 止まった直後の1フレームも描いて、最後の位置に合わせる
    this.wasMoving = moving;
    this.raf = requestAnimationFrame(this.frame);
  };

  step(dt: number, now: number) {
    if (this.swapAnim) {
      const s = this.swapAnim;
      s.t = Math.min(1, s.t + dt / 0.14);
      const e = s.t * s.t * (3 - 2 * s.t);
      s.a.x = s.ax + (s.bx - s.ax) * e;
      s.a.y = s.ay + (s.by - s.ay) * e;
      s.b.x = s.bx + (s.ax - s.bx) * e;
      s.b.y = s.by + (s.ay - s.by) * e;
      if (s.t >= 1) {
        this.swapAnim = null;
        s.done();
      }
    } else {
      const held = this.drag ? this.shown.tiles[this.drag.y * this.board.w + this.drag.x]?.id : undefined;
      for (const [id, d] of this.disp) {
        const t = this.target(id);
        if (!t || id === held) continue;
        d.x += (t[0] - d.x) * Math.min(1, dt * 18);
        if (Math.abs(t[0] - d.x) < 0.01) d.x = t[0];
        if (d.y < t[1]) {
          d.vy += 55 * dt;
          d.y = Math.min(t[1], d.y + d.vy * dt);
          if (d.y >= t[1]) d.vy = 0;
        } else if (d.y > t[1]) {
          d.y = Math.max(t[1], d.y - 12 * dt);
        }
      }
    }
    if (this.busy && !this.swapAnim && now >= this.waitUntil && this.settled()) {
      const next = this.queue.shift();
      if (next) {
        this.applyPhase(next);
        this.waitUntil = now + 120;
      } else {
        this.busy = false;
        this.shown = this.board.snapshot();
        this.syncDisp();
        this.ev.onSettled();
      }
    }
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of this.particles) {
      p.vy += 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.blasts = this.blasts.filter((b) => (b.t += dt) < 0.4);
    this.floaters = this.floaters.filter((f) => (f.t += dt) < 0.9);
    if (!this.busy && !this.hint && this.movesLeft > 0 && now - this.lastInput > 6000 && !goalsDone(this.board, this.def.goals)) {
      this.hint = this.board.validMoves()[0] ?? null;
    }
  }

  draw(now: number) {
    const { ctx, cell, board } = this;
    const { w, h } = board;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w * cell, h * cell);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (board.at(x, y).hole) continue;
        ctx.fillStyle = (x + y) % 2 ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.12)";
        ctx.beginPath();
        ctx.roundRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2, cell * 0.15);
        ctx.fill();
      }
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w * cell, h * cell);
    ctx.clip();
    const px = Math.round(cell * this.dpr);
    for (const [id, d] of this.disp) {
      const t = this.findTile(id);
      if (!t || d.y < -0.5) continue;
      let s = d.scale;
      const tt = this.target(id);
      if (this.sel && tt && tt[0] === this.sel[0] && tt[1] === this.sel[1]) s = 1.12 + Math.sin(now / 120) * 0.05;
      if (this.hint && tt && ((tt[0] === this.hint[0] && tt[1] === this.hint[1]) || (tt[0] === this.hint[2] && tt[1] === this.hint[3]))) s = 1 + Math.abs(Math.sin(now / 200)) * 0.12;
      const spr = tileSprite(t.color, t.special, px);
      const size = cell * s;
      const cx = d.x * cell + cell / 2;
      const cy = d.y * cell + cell / 2;
      if (t.special === "prism") {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(now / 600);
        ctx.drawImage(spr, -size / 2, -size / 2, size, size);
        ctx.restore();
      } else ctx.drawImage(spr, cx - size / 2, cy - size / 2, size, size);
    }
    ctx.restore();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (this.shown.ice[i] > 0) drawIce(ctx, x * cell, y * cell, cell, this.shown.ice[i]);
        if (this.shown.crate[i] > 0) drawCrate(ctx, x * cell, y * cell, cell, this.shown.crate[i]);
      }
    }
    for (const b of this.blasts) {
      const a = 1 - b.t / 0.4;
      ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
      if (b.kind === "lineH" || b.kind === "cross") ctx.fillRect(0, b.y * cell + cell * 0.3, w * cell, cell * 0.4);
      if (b.kind === "lineV" || b.kind === "cross") ctx.fillRect(b.x * cell + cell * 0.3, 0, cell * 0.4, h * cell);
      if (b.kind === "bomb" || b.kind === "big" || b.kind === "prism" || b.kind === "all") {
        ctx.strokeStyle = b.kind === "prism" || b.kind === "all" ? `hsla(${now / 3}, 100%, 70%, ${a})` : `rgba(255,220,120,${a})`;
        ctx.lineWidth = cell * 0.25 * a;
        ctx.beginPath();
        ctx.arc(b.x * cell + cell / 2, b.y * cell + cell / 2, cell * (0.5 + (b.t / 0.4) * (b.kind === "big" ? 3 : b.kind === "bomb" ? 1.8 : 5)), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const p of this.particles) {
      ctx.fillStyle = `hsla(${p.hue}, 95%, 65%, ${Math.min(1, p.life * 2)})`;
      ctx.beginPath();
      ctx.arc(p.x * cell, p.y * cell, p.size * cell, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `bold ${cell * 0.45}px ${getComputedStyle(ctx.canvas).fontFamily}`;
    ctx.textAlign = "center";
    for (const f of this.floaters) {
      ctx.fillStyle = `rgba(255,255,255,${1 - f.t / 0.9})`;
      ctx.strokeStyle = `rgba(80,20,120,${1 - f.t / 0.9})`;
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x * cell, (f.y - f.t) * cell);
      ctx.fillText(f.text, f.x * cell, (f.y - f.t) * cell);
    }
    if (this.hammer) {
      ctx.strokeStyle = `rgba(255,200,80,${0.5 + Math.sin(now / 150) * 0.3})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w * cell - 4, h * cell - 4);
    }
  }

  findTile(id: number): Tile | undefined {
    if (this.tileIndexOf !== this.shown.tiles) {
      this.tileIndex.clear();
      for (const t of this.shown.tiles) if (t) this.tileIndex.set(t.id, t);
      this.tileIndexOf = this.shown.tiles;
    }
    return this.tileIndex.get(id);
  }
}
