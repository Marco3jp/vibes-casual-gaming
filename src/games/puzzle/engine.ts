// マッチ3の盤面ロジック。DOM を使わないので、生成ツールのボットからも同じものを回す
import { Rng } from "../../core/rng";

export type Special = "none" | "lineH" | "lineV" | "bomb" | "prism";

export interface Tile {
  id: number;
  color: number;
  special: Special;
}

export interface Goal {
  kind: "score" | "color" | "ice" | "crate";
  color?: number;
  n: number;
}

export interface StageDef {
  id: number;
  w: number;
  h: number;
  /** 行ごとの文字列。"." は穴 */
  mask: string[];
  colors: number;
  moves: number;
  goals: Goal[];
  ice: [number, number, number][];
  crates: [number, number, number][];
  stars: [number, number, number];
  /** ボットで測ったクリア率 */
  botRate?: number;
  tier: "normal" | "hard" | "super";
}

export interface Cell {
  tile: Tile | null;
  hole: boolean;
  ice: number;
  crate: number;
}

export interface ClearEvent {
  x: number;
  y: number;
  color: number;
  special: Special;
}

export interface Phase {
  cleared: ClearEvent[];
  created: { x: number; y: number; tile: Tile }[];
  /** 範囲で消えた演出用（ライン・爆発） */
  blasts: { kind: Special | "cross" | "big" | "all"; x: number; y: number; color?: number }[];
  combo: number;
  score: number;
  /** この段が終わって詰め終えたあとの盤面。演出で段ごとに盤面を切り替えるのに使う */
  after?: { tiles: (Tile | null)[]; ice: number[]; crate: number[] };
}

export class Board {
  w: number;
  h: number;
  cells: Cell[];
  colors: number;
  rng: Rng;
  nextId = 1;
  /** 演出用の盤面の記録を取るか。ボットでは取らずに速く回す */
  record = true;
  score = 0;
  collected: number[] = [0, 0, 0, 0, 0, 0];

  constructor(def: StageDef, seed: number | string) {
    this.w = def.w;
    this.h = def.h;
    this.colors = def.colors;
    this.rng = new Rng(seed);
    this.cells = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        this.cells.push({ tile: null, hole: def.mask[y]?.[x] === ".", ice: 0, crate: 0 });
      }
    }
    for (const [x, y, n] of def.ice) this.at(x, y).ice = n;
    for (const [x, y, n] of def.crates) this.at(x, y).crate = n;
    this.fillInitial();
  }

  clone(seed: number): Board {
    const b = Object.create(Board.prototype) as Board;
    b.w = this.w;
    b.h = this.h;
    b.colors = this.colors;
    b.rng = new Rng(seed);
    b.nextId = this.nextId;
    b.record = this.record;
    b.score = this.score;
    b.collected = [...this.collected];
    b.cells = this.cells.map((c) => ({ ...c, tile: c.tile ? { ...c.tile } : null }));
    return b;
  }

  at(x: number, y: number): Cell {
    return this.cells[y * this.w + x];
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  /** タイルを置けるマス（穴でも箱でもない） */
  playable(x: number, y: number): boolean {
    if (!this.inside(x, y)) return false;
    const c = this.at(x, y);
    return !c.hole && c.crate === 0;
  }

  newTile(color?: number): Tile {
    return { id: this.nextId++, color: color ?? this.rng.int(0, this.colors - 1), special: "none" };
  }

  private fillInitial() {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!this.playable(x, y)) continue;
        let color: number;
        let guard = 0;
        do {
          color = this.rng.int(0, this.colors - 1);
          guard++;
        } while (guard < 20 && this.wouldMatch(x, y, color));
        this.at(x, y).tile = this.newTile(color);
      }
    }
    if (!this.hasMove()) this.shuffle();
  }

  private colorAt(x: number, y: number): number {
    if (!this.inside(x, y)) return -1;
    const t = this.at(x, y).tile;
    return t ? t.color : -1;
  }

  private wouldMatch(x: number, y: number, c: number): boolean {
    return (this.colorAt(x - 1, y) === c && this.colorAt(x - 2, y) === c) || (this.colorAt(x, y - 1) === c && this.colorAt(x, y - 2) === c);
  }

  /** 並べ替え。手が無くなったときとブースターで使う */
  shuffle() {
    const spots: number[] = [];
    const tiles: Tile[] = [];
    this.cells.forEach((c, i) => {
      if (c.tile && c.tile.special === "none") {
        spots.push(i);
        tiles.push(c.tile);
      }
    });
    for (let tries = 0; tries < 50; tries++) {
      this.rng.shuffle(tiles);
      spots.forEach((i, k) => (this.cells[i].tile = tiles[k]));
      if (this.findMatches().length === 0 && this.hasMove()) return;
    }
  }

  /** 横・縦に3つ以上並んだところを、つながったグループごとに返す */
  findMatches(): { cells: [number, number][]; h: number; v: number }[] {
    const mark = new Map<number, { h: number; v: number }>();
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const c = this.colorAt(x, y);
        let e = x + 1;
        while (c >= 0 && this.colorAt(e, y) === c) e++;
        if (c >= 0 && e - x >= 3) for (let i = x; i < e; i++) mark.set(y * this.w + i, { h: e - x, v: mark.get(y * this.w + i)?.v ?? 0 });
        x = e;
      }
    }
    for (let x = 0; x < this.w; x++) {
      let y = 0;
      while (y < this.h) {
        const c = this.colorAt(x, y);
        let e = y + 1;
        while (c >= 0 && this.colorAt(x, e) === c) e++;
        if (c >= 0 && e - y >= 3) for (let i = y; i < e; i++) mark.set(i * this.w + x, { h: mark.get(i * this.w + x)?.h ?? 0, v: e - y });
        y = e;
      }
    }
    const seen = new Set<number>();
    const groups: { cells: [number, number][]; h: number; v: number }[] = [];
    for (const start of mark.keys()) {
      if (seen.has(start)) continue;
      const color = this.cells[start].tile!.color;
      const stack = [start];
      seen.add(start);
      const g = { cells: [] as [number, number][], h: 0, v: 0 };
      while (stack.length) {
        const i = stack.pop()!;
        const x = i % this.w;
        const y = Math.floor(i / this.w);
        g.cells.push([x, y]);
        const m = mark.get(i)!;
        g.h = Math.max(g.h, m.h);
        g.v = Math.max(g.v, m.v);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          const j = ny * this.w + nx;
          if (this.inside(nx, ny) && mark.has(j) && !seen.has(j) && this.cells[j].tile?.color === color) {
            seen.add(j);
            stack.push(j);
          }
        }
      }
      groups.push(g);
    }
    return groups;
  }

  canSwap(ax: number, ay: number, bx: number, by: number): boolean {
    if (Math.abs(ax - bx) + Math.abs(ay - by) !== 1) return false;
    const a = this.inside(ax, ay) ? this.at(ax, ay).tile : null;
    const b = this.inside(bx, by) ? this.at(bx, by).tile : null;
    if (!a || !b) return false;
    if (a.special !== "none" && b.special !== "none") return true;
    if (a.special === "prism" || b.special === "prism") return true;
    this.swapRaw(ax, ay, bx, by);
    const ok = this.lineAt(ax, ay) || this.lineAt(bx, by);
    this.swapRaw(ax, ay, bx, by);
    return ok;
  }

  private lineAt(x: number, y: number): boolean {
    const c = this.colorAt(x, y);
    if (c < 0) return false;
    let h = 1;
    for (let i = x - 1; this.colorAt(i, y) === c; i--) h++;
    for (let i = x + 1; this.colorAt(i, y) === c; i++) h++;
    let v = 1;
    for (let i = y - 1; this.colorAt(x, i) === c; i--) v++;
    for (let i = y + 1; this.colorAt(x, i) === c; i++) v++;
    return h >= 3 || v >= 3;
  }

  private swapRaw(ax: number, ay: number, bx: number, by: number) {
    const a = this.at(ax, ay);
    const b = this.at(bx, by);
    [a.tile, b.tile] = [b.tile, a.tile];
  }

  validMoves(): [number, number, number, number][] {
    const out: [number, number, number, number][] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.canSwap(x, y, x + 1, y)) out.push([x, y, x + 1, y]);
        if (this.canSwap(x, y, x, y + 1)) out.push([x, y, x, y + 1]);
      }
    }
    return out;
  }

  hasMove(): boolean {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.canSwap(x, y, x + 1, y) || this.canSwap(x, y, x, y + 1)) return true;
    return false;
  }

  /** 入れ替えて、連鎖が止まるまで進める。演出のために段階ごとの記録を返す */
  move(ax: number, ay: number, bx: number, by: number): Phase[] {
    const phases: Phase[] = [];
    const a = this.at(ax, ay).tile!;
    const b = this.at(bx, by).tile!;
    this.swapRaw(ax, ay, bx, by);
    // 特殊タイルどうし、またはプリズムの入れ替えはその場で発動する
    if ((a.special !== "none" && b.special !== "none") || a.special === "prism" || b.special === "prism") {
      const ph = this.newPhase(1);
      this.comboSwap(a, b, bx, by, ax, ay, ph);
      this.collapse();
      if (this.record) ph.after = this.snapshot();
      phases.push(ph);
    }
    let combo = phases.length;
    const swapped = [
      [bx, by],
      [ax, ay],
    ];
    for (;;) {
      const groups = this.findMatches();
      if (groups.length === 0) break;
      combo++;
      const ph = this.newPhase(combo);
      for (const g of groups) this.resolveGroup(g, ph, combo === 1 ? swapped : null);
      this.collapse();
      if (this.record) ph.after = this.snapshot();
      phases.push(ph);
      if (combo > 40) break;
    }
    if (!this.hasMove()) this.shuffle();
    for (const p of phases) this.score += p.score;
    return phases;
  }

  private newPhase(combo: number): Phase {
    return { cleared: [], created: [], blasts: [], combo, score: 0 };
  }

  private resolveGroup(g: { cells: [number, number][]; h: number; v: number }, ph: Phase, swapped: number[][] | null) {
    // 同じ段で先に消えたグループの爆発に巻き込まれて、もうタイルが無いことがある
    const first = g.cells.map(([x, y]) => this.at(x, y).tile).find((t) => t);
    if (!first) return;
    const color = first.color;
    let special: Special = "none";
    if (g.h >= 5 || g.v >= 5) special = "prism";
    else if (g.h >= 3 && g.v >= 3) special = "bomb";
    else if (g.h === 4) special = "lineH";
    else if (g.v === 4) special = "lineV";
    let spot = g.cells[Math.floor(g.cells.length / 2)];
    if (swapped) for (const s of swapped) if (g.cells.some(([x, y]) => x === s[0] && y === s[1])) spot = [s[0], s[1]];
    for (const [x, y] of g.cells) this.clearCell(x, y, ph);
    this.hitCratesAround(g.cells, ph);
    if (special !== "none") {
      const t: Tile = { id: this.nextId++, color, special };
      this.at(spot[0], spot[1]).tile = t;
      ph.created.push({ x: spot[0], y: spot[1], tile: t });
      ph.score += special === "prism" ? 500 : special === "bomb" ? 300 : 200;
    }
  }

  private hitCratesAround(cells: [number, number][], ph: Phase) {
    const hit = new Set<number>();
    for (const [x, y] of cells) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (this.inside(nx, ny) && this.at(nx, ny).crate > 0) hit.add(ny * this.w + nx);
      }
    }
    for (const i of hit) this.damageCrate(i % this.w, Math.floor(i / this.w), ph);
  }

  private damageCrate(x: number, y: number, ph: Phase) {
    const c = this.at(x, y);
    if (c.crate <= 0) return;
    c.crate--;
    ph.score += 80;
    ph.cleared.push({ x, y, color: -2, special: "none" });
  }

  /** マスを消す。特殊タイルなら効果を広げる */
  clearCell(x: number, y: number, ph: Phase) {
    if (!this.inside(x, y)) return;
    const c = this.at(x, y);
    if (c.hole) return;
    if (c.crate > 0) {
      this.damageCrate(x, y, ph);
      return;
    }
    const t = c.tile;
    if (!t) return;
    c.tile = null;
    if (c.ice > 0) c.ice--;
    this.collected[t.color] = (this.collected[t.color] ?? 0) + 1;
    ph.cleared.push({ x, y, color: t.color, special: t.special });
    ph.score += 20 * ph.combo + (t.special !== "none" ? 50 : 0);
    this.trigger(t, x, y, ph);
  }

  private trigger(t: Tile, x: number, y: number, ph: Phase) {
    switch (t.special) {
      case "lineH":
        ph.blasts.push({ kind: "lineH", x, y });
        for (let i = 0; i < this.w; i++) this.clearCell(i, y, ph);
        break;
      case "lineV":
        ph.blasts.push({ kind: "lineV", x, y });
        for (let i = 0; i < this.h; i++) this.clearCell(x, i, ph);
        break;
      case "bomb":
        ph.blasts.push({ kind: "bomb", x, y });
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.clearCell(x + dx, y + dy, ph);
        break;
      case "prism": {
        const target = this.mostCommonColor();
        ph.blasts.push({ kind: "prism", x, y, color: target });
        this.clearColor(target, ph);
        break;
      }
    }
  }

  private mostCommonColor(): number {
    const n = new Array(this.colors).fill(0);
    for (const c of this.cells) if (c.tile && c.tile.color >= 0) n[c.tile.color]++;
    return n.indexOf(Math.max(...n));
  }

  private clearColor(color: number, ph: Phase, become?: Special) {
    const spots: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.at(x, y).tile?.color === color) spots.push([x, y]);
    if (become) for (const [x, y] of spots) this.at(x, y).tile!.special = become === "lineH" ? (this.rng.chance(0.5) ? "lineH" : "lineV") : become;
    for (const [x, y] of spots) this.clearCell(x, y, ph);
  }

  private comboSwap(a: Tile, b: Tile, ax: number, ay: number, bx: number, by: number, ph: Phase) {
    // a は今 (ax, ay)、b は今 (bx, by) にいる
    const sa = a.special;
    const sb = b.special;
    const take = (x: number, y: number) => {
      const c = this.at(x, y);
      c.tile = null;
    };
    if (sa === "prism" && sb === "prism") {
      take(ax, ay);
      take(bx, by);
      ph.blasts.push({ kind: "all", x: ax, y: ay });
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.clearCell(x, y, ph);
      ph.score += 5000;
      return;
    }
    if (sa === "prism" || sb === "prism") {
      const other = sa === "prism" ? b : a;
      take(ax, ay);
      take(bx, by);
      ph.blasts.push({ kind: "prism", x: ax, y: ay, color: other.color });
      if (other.special === "none") this.clearColor(other.color, ph);
      else this.clearColor(other.color, ph, other.special === "bomb" ? "bomb" : "lineH");
      ph.score += 1500;
      return;
    }
    const kinds = [sa, sb];
    take(ax, ay);
    take(bx, by);
    const isLine = (s: Special) => s === "lineH" || s === "lineV";
    if (kinds.every(isLine)) {
      ph.blasts.push({ kind: "cross", x: ax, y: ay });
      for (let i = 0; i < this.w; i++) this.clearCell(i, ay, ph);
      for (let i = 0; i < this.h; i++) this.clearCell(ax, i, ph);
    } else if (kinds.every((s) => s === "bomb")) {
      ph.blasts.push({ kind: "big", x: ax, y: ay });
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) this.clearCell(ax + dx, ay + dy, ph);
    } else {
      ph.blasts.push({ kind: "cross", x: ax, y: ay });
      for (let k = -1; k <= 1; k++) {
        for (let i = 0; i < this.w; i++) this.clearCell(i, ay + k, ph);
        for (let i = 0; i < this.h; i++) this.clearCell(ax + k, i, ph);
      }
    }
    ph.score += 800;
  }

  /** ハンマー。1マスだけ消す */
  smash(x: number, y: number): Phase[] {
    const ph = this.newPhase(1);
    this.clearCell(x, y, ph);
    this.collapse();
    if (this.record) ph.after = this.snapshot();
    const phases = [ph];
    let combo = 1;
    for (;;) {
      const groups = this.findMatches();
      if (!groups.length) break;
      const p = this.newPhase(++combo);
      for (const g of groups) this.resolveGroup(g, p, null);
      this.collapse();
      if (this.record) p.after = this.snapshot();
      phases.push(p);
    }
    if (!this.hasMove()) this.shuffle();
    for (const p of phases) this.score += p.score;
    return phases;
  }

  /** 開始ブースター。ランダムな普通のタイルを特殊タイルにする */
  placeSpecial(special: Special, n: number) {
    const spots = this.cells.filter((c) => c.tile && c.tile.special === "none");
    this.rng.shuffle(spots);
    for (const c of spots.slice(0, n)) c.tile!.special = special === "lineH" ? (this.rng.chance(0.5) ? "lineH" : "lineV") : special;
  }

  /** 列ごとに、動かせるマス（穴と箱以外）へ上から詰める。箱は動かないので、タイルは箱の裏をすり抜ける */
  snapshot(): NonNullable<Phase["after"]> {
    return { tiles: this.cells.map((c) => (c.tile ? { ...c.tile } : null)), ice: this.cells.map((c) => c.ice), crate: this.cells.map((c) => c.crate) };
  }

  collapse() {
    for (let x = 0; x < this.w; x++) {
      const slots: number[] = [];
      for (let y = this.h - 1; y >= 0; y--) if (this.playable(x, y)) slots.push(y);
      const tiles: Tile[] = [];
      for (const y of slots) {
        const t = this.at(x, y).tile;
        if (t) tiles.push(t);
      }
      slots.forEach((y, i) => {
        this.at(x, y).tile = tiles[i] ?? this.newTile();
      });
    }
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (!this.playable(i % this.w, Math.floor(i / this.w))) c.tile = null;
    }
  }

  iceLeft(): number {
    return this.cells.reduce((s, c) => s + (c.ice > 0 ? 1 : 0), 0);
  }

  cratesLeft(): number {
    return this.cells.reduce((s, c) => s + (c.crate > 0 ? 1 : 0), 0);
  }
}

export function goalProgress(b: Board, g: Goal): number {
  switch (g.kind) {
    case "score":
      return b.score;
    case "color":
      return b.collected[g.color!] ?? 0;
    case "ice":
      return g.n - b.iceLeft();
    case "crate":
      return g.n - b.cratesLeft();
  }
}

export function goalsDone(b: Board, goals: Goal[]): boolean {
  return goals.every((g) => goalProgress(b, g) >= g.n);
}
