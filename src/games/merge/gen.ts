// ほしくず菓子店の表（src/data/merge.json）を作る。tools/gen.ts から呼ぶ
import { CORE, EVENTS, EVENT_TARGET_DAYS, MILESTONE_REWARDS, sellCoins, type BandSpec, type ChainSpec, type MapSpec } from "./data";
import { simulateDays } from "./bot";
import type { BandRow, ChainRow, EventRow, MapRow, MergeTables } from "./engine";

/** 段の見た目の珍しさ。1段目が1、いちばん上の段が5になるよう均等に割る（★4から光り、★5は動く） */
export function rarityOf(tier: number, tiers: number): number {
  return Math.min(5, 1 + Math.floor(((tier - 1) * 4) / (tiers - 1) + 1e-9));
}

function chainRow(c: ChainSpec): ChainRow {
  return {
    id: c.id,
    name: c.name,
    hue: c.hue,
    tiers: c.tiers.map(([glyph, name], i) => ({ name, glyph, rarity: rarityOf(i + 1, c.tiers.length), sell: sellCoins(i + 1) })),
  };
}

function bandRows(bands: BandSpec[]): BandRow[] {
  return bands.map((b) => ({ from: b.from, tiers: Object.entries(b.tiers).map(([t, w]) => ({ t: Number(t), w })), two: b.two }));
}

function mapRow(m: MapSpec): MapRow {
  return { id: m.id, chains: m.chains.map((c) => c.id), gens: m.gens, start: m.start, bands: bandRows(m.bands) };
}

/** 節目のポイントを入れる前の表 */
export function buildTables(): MergeTables {
  const chains: Record<string, ChainRow> = {};
  for (const c of [...CORE.chains, ...EVENTS.flatMap((e) => e.chains)]) chains[c.id] = chainRow(c);
  return {
    chains,
    core: mapRow(CORE),
    events: EVENTS.map((e): EventRow => ({ ...mapRow(e), name: e.name, icon: e.icon, hue: e.hue, milestones: [] })),
  };
}

/** 50 か 100 の倍数に丸める */
function roundPts(n: number): number {
  const step = n >= 2000 ? 100 : 50;
  return Math.max(step, Math.round(n / step) * step);
}

/**
 * イベントごとに、毎日4回スタミナを使い切る人をボットで runs 回まねて、EVENT_TARGET_DAYS 日目の終わりのポイントの平均を最後の節目にする。
 * 途中の節目は、序盤に詰めて後半ほど間を空ける
 */
export function genMergeTables(runs: number): { tables: MergeTables; finals: { id: string; pts: number }[] } {
  const tables = buildTables();
  const finals: { id: string; pts: number }[] = [];
  tables.events.forEach((ev, i) => {
    let sum = 0;
    for (let k = 0; k < runs; k++) sum += simulateDays(tables, "event", i, EVENT_TARGET_DAYS, `tune:${ev.id}:${k}`).at(-1)!.pts;
    const final = roundPts(sum / runs);
    const n = MILESTONE_REWARDS.length;
    ev.milestones = MILESTONE_REWARDS.map((rewards, j) => ({ pts: j === n - 1 ? final : roundPts(final * ((j + 1) / n) ** 1.3), rewards }));
    finals.push({ id: ev.id, pts: final });
  });
  return { tables, finals };
}
