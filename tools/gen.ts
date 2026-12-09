// ゲームの表を作り直して src/data/*.json に書く。
// 使い方: npm run gen                  全部
//         npm run gen -- puzzle shop   名前を指定したものだけ（economy / puzzle / rpg / survivor）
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
import { CHAPTERS, DUNGEONS, DUNGEON_LEVELS, MONSTERS, STAGES_PER_CHAPTER, genDungeonStage, genHeroes, genStage } from "../src/games/rpg/gen";
import type { StageDef as RpgStage } from "../src/games/rpg/data";

registerItems([...PUZZLE_ITEMS, ...SURVIVOR_ITEMS, ...RPG_ITEMS]);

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
  const ids = Array.from({ length: CHAPTERS.length * STAGES_PER_CHAPTER }, (_, i) => i);
  const stages = await pool<number, RpgStage>("rpg", ids, "アルカナのステージ");
  write("rpg-stages.json", { chapters: CHAPTERS, stages });
  const djobs = DUNGEONS.flatMap((_, k) => DUNGEON_LEVELS.map((_, l) => [k, l] as [number, number]));
  const dstages = await pool<[number, number], RpgStage>("dungeon", djobs, "ダンジョン");
  write("rpg-dungeons.json", dstages);
  console.log(`アルカナ: ${((performance.now() - t0) / 1000).toFixed(1)}秒`);
  for (const s of stages) {
    const r = s.rates!;
    if (s.index === 1 || s.boss) console.log(`  ${String(s.id).padStart(2)} ${s.name.padEnd(10, "　")} Lv${s.refLevel} 倍率${s.enemies[0].mul} 有利${pct(r.adv)} 普通${pct(r.neutral)} 不利${pct(r.disadv)} 不利+8Lv${pct(r.over)}`);
  }
}

const pct = (x: number) => `${Math.round(x * 100)}%`.padStart(4);

async function main() {
  if (want("economy") || want("shop") || want("pass")) {
    const pass = genPass();
    write("pass.json", pass);
    write("shop.json", genShop(pass));
  }
  if (want("puzzle")) await puzzle();
  if (want("survivor")) write("survivor-stages.json", genSurvivorStages());
  if (want("rpg")) await rpg();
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
  if (task === "rpg") parentPort!.on("message", (i: number) => parentPort!.postMessage(genStage(i, n)));
  if (task === "dungeon") parentPort!.on("message", ([k, l]: [number, number]) => parentPort!.postMessage(genDungeonStage(k, l, n)));
}
