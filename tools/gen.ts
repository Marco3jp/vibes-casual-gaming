// ゲームの表を作り直して src/data/*.json に書く。
// 使い方: npm run gen                  全部
//         npm run gen -- puzzle shop   名前を指定したものだけ（economy / puzzle / rpg / survivor / merge / slots）
//         npm run gen -- puzzle --runs=60   ボットの試行回数を変える（既定 40）
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { registerItems } from "../src/core/items";
import { genPass, genShop } from "../src/gen/economy";
import { genStageShape, tuneStage, type TuneResult } from "../src/games/puzzle/gen";
import { PUZZLE_ITEMS } from "../src/games/puzzle/items";
import { RPG_ITEMS } from "../src/games/rpg/items";
import { SURVIVOR_ITEMS } from "../src/games/survivor/items";
import type { StageDef } from "../src/games/puzzle/engine";
import { genSurvivorStages } from "../src/games/survivor/gen";
import { CHAPTERS, MONSTERS, genHeroes, tuneOne, tuneTargets } from "../src/games/rpg/gen";
import { MERGE_ITEMS } from "../src/games/merge/items";
import { genMergeTables } from "../src/games/merge/gen";
import { SLOTS_ITEMS } from "../src/games/slots/items";
import { MACHINE_SPECS } from "../src/games/slots/machines";
import { tuneMachine } from "../src/games/slots/gen";

registerItems([...PUZZLE_ITEMS, ...SURVIVOR_ITEMS, ...RPG_ITEMS, ...MERGE_ITEMS, ...SLOTS_ITEMS]);

const OUT = "src/data";
const PUZZLE_STAGES = 60;
const PUZZLE_SEED = "prism-v1";

const args = process.argv.slice(2);
const runs = Number(args.find((a) => a.startsWith("--runs="))?.split("=")[1] ?? 40);
const only = args.filter((a) => !a.startsWith("--"));
const want = (name: string) => only.length === 0 || only.includes(name);

function write(name: string, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${name}`, JSON.stringify(data, null, 1) + "\n");
  console.log(`書き出し: ${OUT}/${name}`);
}

/** ジョブをワーカーに配って並列に回す。ワーカー側は下の isMainThread でない側で task ごとに処理する */
async function pool<J, R>(task: string, jobs: J[], label: string): Promise<R[]> {
  const threads = Math.max(1, Math.min(availableParallelism() - 1, 12));
  const out: R[] = new Array(jobs.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: threads }, () => new Promise<void>((resolve, reject) => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { task, runs } });
      let cur = -1;
      const feed = () => {
        if (next >= jobs.length) {
          void w.terminate();
          resolve();
          return;
        }
        cur = next++;
        w.postMessage(jobs[cur]);
      };
      w.on("message", (r: R) => {
        out[cur] = r;
        process.stdout.write(`\r${label}: ${++done}/${jobs.length}`);
        feed();
      });
      w.on("error", reject);
      feed();
    })),
  );
  process.stdout.write("\n");
  return out;
}

async function puzzle() {
  const t0 = performance.now();
  const ids = Array.from({ length: PUZZLE_STAGES }, (_, i) => i + 1);
  const results = await pool<number, TuneResult>("puzzle", ids, "パズル");
  console.log(`パズル: ${((performance.now() - t0) / 1000).toFixed(1)}秒（各${runs}回）`);
  write("puzzle-stages.json", results.map((r) => r.def));
  for (const r of results) {
    const d = r.def;
    if (Math.abs(r.measuredRate - targetOf(d)) > 0.2) console.log(`  注意: ステージ${d.id} の測り直したクリア率 ${(r.measuredRate * 100).toFixed(0)}%（狙い ${(targetOf(d) * 100).toFixed(0)}%）`);
  }
}

function targetOf(d: StageDef) {
  return d.tier === "super" ? 0.38 : d.tier === "hard" ? 0.55 : Math.max(0.68, 0.95 - d.id * 0.006);
}

async function rpg() {
  const t0 = performance.now();
  write("rpg-heroes.json", genHeroes());
  write("rpg-monsters.json", MONSTERS);
  // ステージは終わりがないので表にせず、ゲームが番号から作る。ここでは敵の強さの調整の倍率だけを測る
  const targets = tuneTargets();
  const tuned = await pool<number, ReturnType<typeof tuneOne>>("rpg", targets.map((_, k) => k), "アルカナの敵の強さ");
  const tune = Object.fromEntries(tuned.map((t) => [t.key, t.mul]));
  write("rpg-stages.json", { chapters: CHAPTERS, tune });
  console.log(`アルカナ: ${((performance.now() - t0) / 1000).toFixed(1)}秒`);
  for (const t of tuned) console.log(`  ${t.key.padEnd(10)} 倍率${t.mul} 勝率${pct(t.rate)}`);
}

const pct = (x: number) => `${Math.round(x * 100)}%`.padStart(4);

async function slots() {
  const t0 = performance.now();
  const res = await pool<number, ReturnType<typeof tuneMachine>>("slots", MACHINE_SPECS.map((_, i) => i), "スロットのリール");
  write("slots.json", { machines: res.map(({ log: _, ...d }) => d) });
  console.log(`スロット: ${((performance.now() - t0) / 1000).toFixed(1)}秒`);
  for (const r of res) console.log(`  ${r.log}`);
}

async function main() {
  if (want("economy") || want("shop") || want("pass")) {
    const pass = genPass();
    write("pass.json", pass);
    write("shop.json", genShop(pass));
  }
  if (want("puzzle")) await puzzle();
  if (want("survivor")) write("survivor-stages.json", genSurvivorStages());
  if (want("rpg")) await rpg();
  if (want("merge")) merge();
  if (want("slots")) await slots();
}

function merge() {
  const t0 = performance.now();
  const { tables, finals } = genMergeTables(runs);
  write("merge.json", tables);
  console.log(`ほしくず菓子店: ${((performance.now() - t0) / 1000).toFixed(1)}秒（各${runs}回）`);
  for (const f of finals) console.log(`  イベント ${f.id} の最後の節目 ${f.pts}pt`);
}

if (isMainThread) {
  await main();
} else {
  const { task, runs: n } = workerData as { task: string; runs: number };
  if (task === "puzzle") {
    parentPort!.on("message", (id: number) => {
      const def = genStageShape(id, PUZZLE_SEED);
      parentPort!.postMessage(tuneStage(def, n, id * 1000));
    });
  }
  if (task === "rpg") {
    const targets = tuneTargets();
    parentPort!.on("message", (k: number) => parentPort!.postMessage(tuneOne(targets[k], n)));
  }
  if (task === "slots") {
    parentPort!.on("message", (k: number) => parentPort!.postMessage(tuneMachine(MACHINE_SPECS[k])));
  }
}
