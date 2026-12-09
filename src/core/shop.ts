import shopData from "../data/shop.json";
import { vipLevel } from "../content/common";
import { addRaw, grant, sfx, toast, ui } from "./economy";
import { GEM, YEN, type GameId, type Reward } from "./items";
import { PASS, addPassXp, track } from "./progress";
import { S, commit } from "./store";
import { dayKey, daysBetween, seasonIndex, weekKey } from "./time";

export type ProductKind = "gems" | "bundle" | "pass" | "passplus" | "monthly" | "offer";
export type LimitPer = "ever" | "day" | "week" | "season";

export interface Product {
  id: string;
  name: string;
  kind: ProductKind;
  section: string;
  price: number;
  contents: Reward[];
  firstBonus?: Reward[];
  limit?: { n: number; per: LimitPer };
  tag?: string;
  game?: GameId;
  desc?: string;
  icon: string;
  hue: number;
  /** 中身を円に換算した合計 */
  value: number;
  /** value / price。お得度として 100 倍して出す */
  ratio: number;
}

export const PRODUCTS = shopData.products as Product[];
export const SECTIONS = shopData.sections as string[];

export function product(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

function limitKey(per: LimitPer): string {
  if (per === "day") return dayKey();
  if (per === "week") return weekKey();
  if (per === "season") return String(seasonIndex());
  return "ever";
}

export function boughtCount(p: Product): number {
  if (!p.limit) return S().shop.bought[p.id] ?? 0;
  const key = limitKey(p.limit.per);
  if (S().shop.boughtKeys[p.id] !== key) return 0;
  return S().shop.bought[p.id] ?? 0;
}

export function remaining(p: Product): number {
  if (p.kind === "pass") return S().pass.premium ? 0 : 1;
  if (p.kind === "passplus") return S().pass.plus ? 0 : 1;
  if (!p.limit) return Infinity;
  return Math.max(0, p.limit.n - boughtCount(p));
}

export function offerActive(p: Product): number | null {
  if (p.kind !== "offer") return null;
  const o = S().offers.find((x) => x.id === p.id);
  return o && o.until > Date.now() ? o.until : null;
}

export function isVisible(p: Product): boolean {
  if (p.kind === "offer") return offerActive(p) !== null && remaining(p) > 0;
  return true;
}

export function firstBonusAvailable(p: Product): boolean {
  return !!p.firstBonus && !S().shop.firstBonusUsed.includes(p.id);
}

export function monthlyDaysLeft(): number {
  const s = S();
  if (!s.shop.monthlyUntil) return 0;
  return Math.max(0, daysBetween(dayKey(), s.shop.monthlyUntil) + 1);
}

/** マンスリーカードの毎日分。受け取れたら true */
export function claimMonthly(): boolean {
  const s = S();
  if (monthlyDaysLeft() <= 0 || s.shop.monthlyLast === dayKey()) return false;
  s.shop.monthlyLast = dayKey();
  grant([{ item: GEM, n: 90 }], { title: "マンスリーカード", sub: `残り ${monthlyDaysLeft() - 1} 日` });
  return true;
}

export function buy(id: string): boolean {
  const p = product(id);
  const s = S();
  if (!p || remaining(p) <= 0) return false;
  if (p.kind === "offer" && !offerActive(p)) return false;
  if ((s.inv[YEN] ?? 0) < p.price) {
    ui.emit("shortage", { item: YEN, need: p.price - (s.inv[YEN] ?? 0) });
    return false;
  }
  const vipBefore = vipLevel(s.spent);
  addRaw(YEN, -p.price);
  s.spent += p.price;
  s.history.unshift({ t: Date.now(), id: p.id, price: p.price });
  s.history = s.history.slice(0, 100);
  if (p.limit) {
    const key = limitKey(p.limit.per);
    if (s.shop.boughtKeys[p.id] !== key) s.shop.bought[p.id] = 0;
    s.shop.boughtKeys[p.id] = key;
  }
  s.shop.bought[p.id] = (s.shop.bought[p.id] ?? 0) + 1;
  track("buy");
  sfx("buy");

  const rewards = [...p.contents];
  if (firstBonusAvailable(p)) {
    rewards.push(...p.firstBonus!);
    s.shop.firstBonusUsed.push(p.id);
  }
  if (p.kind === "pass") s.pass.premium = true;
  if (p.kind === "passplus") {
    s.pass.premium = true;
    s.pass.plus = true;
    addPassXp(PASS.xpPerLevel * 10);
  }
  if (p.kind === "monthly") {
    const start = monthlyDaysLeft() > 0 ? s.shop.monthlyUntil : dayKey();
    const d = new Date(start);
    d.setDate(d.getDate() + (monthlyDaysLeft() > 0 ? 30 : 29));
    s.shop.monthlyUntil = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  commit();
  grant(rewards, { title: "購入ありがとうございます！", sub: p.name, purchase: true });
  if (p.kind === "monthly") setTimeout(claimMonthly, 600);
  const vipAfter = vipLevel(s.spent);
  if (vipAfter > vipBefore) setTimeout(() => toast(`VIP${vipAfter} にランクアップ！特典が増えました`, "👑"), 1200);
  return true;
}

export function shopBadge(): number {
  return PRODUCTS.filter((p) => p.price === 0 && remaining(p) > 0).length + (S().offers.length > 0 ? 1 : 0);
}
