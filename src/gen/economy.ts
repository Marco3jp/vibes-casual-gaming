// ショップとパスの表を作る。tools/gen.ts から呼ぶ
import { GEM, YEN, item, type Reward } from "../core/items";
import type { Product } from "../core/shop";
import { PASS_SPEC, PRODUCT_SPECS, SECTIONS, type ProductSpec } from "../content/shop";
import { PZ } from "../games/puzzle/items";
import { RP } from "../games/rpg/items";
import { SV } from "../games/survivor/items";

export function valueOf(rewards: Reward[]): number {
  return rewards.reduce((s, r) => s + item(r.item).yen * r.n, 0);
}

/** きりのいい数に丸める。バンドルの中身が 137 個のように半端だと安っぽく見える */
export function nice(n: number): number {
  if (n <= 0) return 0;
  const steps = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
  const step = steps.filter((s) => s * 4 <= n).pop() ?? 1;
  return Math.max(1, Math.round(n / step) * step);
}

function autoFill(spec: ProductSpec): Reward[] {
  const a = spec.auto!;
  const out: Reward[] = [...(a.must ?? [])];
  const target = spec.price * a.ratio;
  const rest = target - valueOf(out);
  if (rest > 0) {
    const wsum = a.pool.reduce((s, p) => s + p.w, 0);
    for (const p of a.pool) {
      const n = nice((rest * p.w) / wsum / item(p.item).yen);
      if (n > 0) out.push({ item: p.item, n });
    }
  }
  const m = new Map<string, number>();
  for (const r of out) m.set(r.item, (m.get(r.item) ?? 0) + r.n);
  return [...m].map(([i, n]) => ({ item: i, n }));
}

export interface PassData {
  levels: number;
  xpPerLevel: number;
  free: Reward[][];
  premium: Reward[][];
}

export function genPass(): PassData {
  const { levels, xpPerLevel } = PASS_SPEC;
  const freeCycle: Reward[][] = [[{ item: GEM, n: 1 }], [{ item: PZ.hammer, n: 1 }], [{ item: "acct:lucky", n: 1 }], [{ item: RP.exp2, n: 5 }], [{ item: SV.coin, n: 300 }]];
  const premCycle: Reward[][] = [
    [{ item: GEM, n: 1 }],
    [{ item: RP.pticket, n: 1 }],
    [{ item: PZ.startPrism, n: 1 }, { item: PZ.moves5, n: 1 }],
    [{ item: SV.coin, n: 1500 }, { item: SV.revive, n: 1 }],
    [{ item: RP.exp3, n: 5 }, { item: RP.gold, n: 20000 }],
  ];
  const free: Reward[][] = [];
  const premium: Reward[][] = [];
  for (let lv = 1; lv <= levels; lv++) {
    const f = freeCycle[(lv - 1) % freeCycle.length].map((x) => ({ ...x }));
    const p = premCycle[(lv - 1) % premCycle.length].map((x) => ({ ...x }));
    if (lv % 10 === 0) f.push({ item: YEN, n: 100 }, { item: "acct:emblem_box", n: 1 });
    if (lv % 5 === 0) p.push({ item: YEN, n: Math.round(PASS_SPEC.premiumYenBack / (levels / 5)) });
    if (lv % 10 === 0) p.push({ item: "acct:emblem_box", n: 2 }, { item: RP.ticket, n: 5 });
    if (lv === levels) p.push({ item: RP.ssr, n: 1 });
    free.push(f);
    premium.push(p);
  }
  // ジェムの量で全体の値打ちを目標に合わせる
  const fit = (track: Reward[][], target: number, floor: number) => {
    const gemSlots = track.flat().filter((r) => r.item === GEM);
    const others = valueOf(track.flat().filter((r) => r.item !== GEM));
    const per = Math.max(floor, (target - others) / item(GEM).yen / gemSlots.length);
    for (const g of gemSlots) g.n = nice(per);
  };
  fit(free, PASS_SPEC.freeYenTotal, 30);
  const premSpec = PRODUCT_SPECS.find((s) => s.kind === "pass")!;
  fit(premium, premSpec.price * PASS_SPEC.premiumRatio, 200);
  return { levels, xpPerLevel, free, premium };
}

export function genShop(pass: PassData): { sections: string[]; products: Product[] } {
  const premiumValue = valueOf(pass.premium.flat());
  const products = PRODUCT_SPECS.map((spec): Product => {
    const contents = spec.contents ?? (spec.auto ? autoFill(spec) : []);
    let value = valueOf(contents);
    if (spec.kind === "monthly") value += 90 * 30 * item(GEM).yen;
    if (spec.kind === "pass" || spec.kind === "passplus") value += premiumValue;
    const { auto: _auto, ...rest } = spec;
    return { ...rest, contents, value: Math.round(value), ratio: spec.price > 0 ? Math.round((value / spec.price) * 100) / 100 : 0 };
  });
  return { sections: SECTIONS, products };
}
