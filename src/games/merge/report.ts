// ほしくず菓子店のバランス確認。tools/balance.ts から呼び、reports/balance.md の「ほしくず菓子店」の節を作る
import { PLAY_CASHBACK } from "../../content/common";
import { YEN } from "../../core/items";
import { EVENT_TARGET_DAYS, GEN_LEVELS, PLAY_VALUE, STAMINA } from "./data";
import { SESSIONS, simulateDays, type DayPoint } from "./bot";
import type { MergeTables } from "./engine";

/** 1手（生成・重ねる・動かす・届ける・売る）にかかる時間の見積もり（秒） */
const SEC_PER_ACTION = 1.2;

const avgPoints = (runs: DayPoint[][], d: number, f: (p: DayPoint) => number) => runs.reduce((a, r) => a + f(r[d - 1]), 0) / runs.length;
const diff = (runs: DayPoint[][], d: number, f: (p: DayPoint) => number) => avgPoints(runs, d, f) - (d > 1 ? avgPoints(runs, d - 1, f) : 0);
const fmt = (x: number, digits = 0) => x.toLocaleString("ja-JP", { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** 最後の節目に届いた日（小数）。その日の中は一様に進んだものとして割る */
function reachDay(r: DayPoint[], pts: number): number {
  for (let d = 0; d < r.length; d++) {
    if (r[d].pts >= pts) {
      const prev = d > 0 ? r[d - 1].pts : 0;
      return d + (pts - prev) / Math.max(1, r[d].pts - prev);
    }
  }
  return Infinity;
}

function staminaAt(r: DayPoint[], pts: number): number {
  for (let d = 0; d < r.length; d++) {
    if (r[d].pts >= pts) {
      const prevP = d > 0 ? r[d - 1].pts : 0;
      const prevS = d > 0 ? r[d - 1].spent : 0;
      return prevS + ((r[d].spent - prevS) * (pts - prevP)) / Math.max(1, r[d].pts - prevP);
    }
  }
  return Infinity;
}

export function mergeReport(tables: MergeTables, runs: number): string {
  const lines = ["## ほしくず菓子店", ""];
  const times = SESSIONS.map((h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`).join("・");
  lines.push(
    `毎日 ${times} の4回開き、そのたびにスタミナを使い切るボットを ${runs} 回遊ばせた平均。遊んでいる最中の回復は数えない。工房のスタミナは満タン${STAMINA.core.max}・${STAMINA.core.ms / 60000}分で1回復、イベントは満タン${STAMINA.event.max}・${STAMINA.event.ms / 60000}分で1回復。`,
    `ボットは、届けられる注文を届け、注文に要る品を安い段から重ね、足りない系統の生成器を押し、盤面が埋まったら注文に使わない品から売る。工房コインは生成器の強化（2段目が出る確率）に使う。1手（生成・重ねる・届ける・売る）を${SEC_PER_ACTION}秒として遊ぶ時間を見積もる。`,
    `「ひと仕事」は届けた注文の値打ち（1段目に直した数）が${PLAY_VALUE}貯まるごとの1回で、ここで \`reportPlay()\` を呼ぶ。`,
    "",
  );

  const core = Array.from({ length: runs }, (_, k) => simulateDays(tables, "core", 0, 21, `bal:core:${k}`));
  lines.push("### 工房", "", "| 日 | 工房レベル | その日の注文 | スタミナ100で届けた注文 | その日のひと仕事 | ひと仕事1回の時間 | その日の工房コイン | その日のジェム | 生成器の強化 |", "|---|---|---|---|---|---|---|---|---|");
  for (const d of [1, 2, 3, 5, 7, 14, 21]) {
    const orders = diff(core, d, (p) => p.orders);
    const spent = diff(core, d, (p) => p.spent);
    const value = diff(core, d, (p) => p.value);
    const actions = diff(core, d, (p) => p.actions);
    const plays = value / PLAY_VALUE;
    const gens = core.map((r) => Object.values(r[d - 1].genLv).reduce((a, b) => a + b - 1, 0));
    lines.push(
      `| ${d}日目 | ${fmt(avgPoints(core, d, (p) => p.level), 1)} | ${fmt(orders, 1)} | ${fmt((orders / spent) * 100, 1)} | ${fmt(plays, 1)} | ${fmt((actions * SEC_PER_ACTION) / plays / 60, 1)}分 | 🪙${fmt(diff(core, d, (p) => p.coins))} | 💎${fmt(diff(core, d, (p) => p.gems))} | 計${fmt(gens.reduce((a, b) => a + b, 0) / gens.length, 1)}段 |`,
    );
  }
  const maxUp = GEN_LEVELS.slice(1).reduce((a, g) => a + g.cost, 0);
  lines.push("", `その日の工房コインは、注文・レベルアップ・売ったときに手に入れた量（生成器の強化に使った分も含む）。生成器1つを最大まで上げるのに🪙${fmt(maxUp)}、3つで🪙${fmt(maxUp * 3)}。`);

  const plays1 = core.reduce((a, r) => a + r[6].value, 0) / runs / 7 / PLAY_VALUE;
  lines.push("", "### イベント", "", `最後の節目は、同じボットの${EVENT_TARGET_DAYS}日目の終わりのポイントの平均に合わせてある（\`npm run gen -- merge\`）。ジェムでの回復は、1日の最後に開いたときに1回（+${STAMINA.event.refill}）`, "");
  lines.push("| イベント | 最後の節目 | 届く日 | 届くまでのスタミナ | 1日1回ジェムで回復すると | 1日のひと仕事 |", "|---|---|---|---|---|---|");
  let evPlays = 0;
  tables.events.forEach((ev, i) => {
    const final = ev.milestones.at(-1)!.pts;
    const plain = Array.from({ length: runs }, (_, k) => simulateDays(tables, "event", i, 7, `bal:ev:${ev.id}:${k}`));
    const paid = Array.from({ length: runs }, (_, k) => simulateDays(tables, "event", i, 7, `bal:ev:${ev.id}:${k}`, 1));
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const day = mean(plain.map((r) => reachDay(r, final)));
    const dayPaid = mean(paid.map((r) => reachDay(r, final)));
    const st = mean(plain.map((r) => staminaAt(r, final)));
    const p = plain.reduce((a, r) => a + r[6].value, 0) / runs / 7 / PLAY_VALUE;
    evPlays += p / tables.events.length;
    lines.push(`| ${ev.icon} ${ev.name} | ${fmt(final)}pt | ${Number.isFinite(day) ? `${fmt(day, 1)}日目` : "7日で届かない"} | ${fmt(st)} | ${Number.isFinite(dayPaid) ? `${fmt(dayPaid, 1)}日目` : "届かない"} | ${fmt(p, 1)} |`);
  });
  const cash = PLAY_CASHBACK.reduce((a, c) => a + c.chance * c.rewards.filter((r) => r.item === YEN).reduce((x, r) => x + r.n, 0), 0);
  lines.push(
    "",
    `1日のひと仕事（1週間の平均）：工房 ${fmt(plays1, 1)}回・イベント ${fmt(evPlays, 1)}回・合わせて ${fmt(plays1 + evPlays, 1)}回。ひと仕事1回のキャッシュバックの期待値は ¥${fmt(cash, 1)} なので、菓子店だけで1日 ¥${fmt((plays1 + evPlays) * cash, 1)}。`,
  );
  return lines.join("\n");
}
