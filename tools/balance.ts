// ボットに遊ばせてバランスを確かめ、reports/balance.md に書く。
// 使い方: npm run balance                 全部
//         npm run balance -- survivor     名前を指定したものだけ（survivor / rpg / economy）
//         npm run balance -- survivor --runs=20
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { COMMON_MISSIONS, DAILY_ALL_BONUS, DAILY_PICKS, LOGIN_BONUS, ROULETTE, WEEKLY_ALL_BONUS, WEEKLY_PICKS } from "../src/content/common";
import { GEM, YEN, type Reward } from "../src/core/items";
import type { MissionDef } from "../src/core/registry";
import { missions as puzzleMissions } from "../src/games/puzzle/missions";
import { missions as rpgMissions } from "../src/games/rpg/missions";
import { missions as survivorMissions } from "../src/games/survivor/missions";
import { FARM_PER_HOUR, expNeed, heroStats, type HeroDef, type StageDef as RpgStage } from "../src/games/rpg/data";
import { EXP_VALUE } from "../src/games/rpg/items";
import { refLevel, winRate } from "../src/games/rpg/gen";
import passData from "../src/data/pass.json";
import shopData from "../src/data/shop.json";
import type { Product } from "../src/core/shop";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { CHARS, type SurvivorStage } from "../src/games/survivor/data";
import { BOT_BOSS_LIMIT, botRun, type BotResult } from "../src/games/survivor/bot";
import { advantage, genSurvivorStages } from "../src/games/survivor/gen";
import { DTYPE_NAME, WEAPONS } from "../src/games/survivor/data";

const args = process.argv.slice(2);
const runs = Number(args.find((a) => a.startsWith("--runs="))?.split("=")[1] ?? 12);
const only = args.filter((a) => !a.startsWith("--"));
const want = (n: string) => only.length === 0 || only.includes(n);

const PASS = passData as { free: Reward[][]; premium: Reward[][] };
const PRODUCTS = shopData.products as Product[];

/** ゲームのミッションは画面の部品と一緒に読み込まれるので、ここでは表の部分だけ並べる */
function allMissionsForReport(): MissionDef[] {
  return [...COMMON_MISSIONS, ...puzzleMissions, ...survivorMissions, ...rpgMissions];
}

export const META_PROFILES: Record<string, Record<string, number>> = {
  なし: {},
  少し: { power: 2, hp: 2, armor: 1, haste: 1 },
  中: { power: 5, hp: 5, armor: 2, haste: 2, speed: 2, magnet: 2, growth: 2 },
  多め: { power: 8, hp: 8, armor: 4, haste: 4, speed: 3, magnet: 3, growth: 4 },
  最大: { power: 10, hp: 10, armor: 5, haste: 5, speed: 5, magnet: 5, growth: 5, revival: 1 },
};

interface Job {
  stage: number;
  profile: string;
  char: string;
  seed: number;
  /** 有利な攻撃の武器を優先するか、不利な攻撃の武器ばかり取るか */
  style: "weak" | "ignore";
}

function runJob(stages: SurvivorStage[], j: Job): BotResult {
  const stage = stages[j.stage - 1];
  const adv = advantage(stage);
  const types = j.style === "weak" ? adv.good : adv.bad;
  const favor = WEAPONS.filter((w) => types.includes(w.dtype)).map((w) => w.id);
  return botRun({ stage, char: CHARS.find((c) => c.id === j.char)!, meta: META_PROFILES[j.profile], seed: j.seed }, favor);
}

async function pool<T, R>(jobs: T[], task: string, extra: unknown): Promise<R[]> {
  const threads = Math.max(1, Math.min(availableParallelism() - 1, 12));
  const out: R[] = new Array(jobs.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: threads }, () => new Promise<void>((resolve, reject) => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { task, extra } });
      let cur = -1;
      const feed = () => {
        if (next >= jobs.length) {
          void w.terminate();
          return resolve();
        }
        cur = next++;
        w.postMessage(jobs[cur]);
      };
      w.on("message", (r: R) => {
        out[cur] = r;
        process.stdout.write(`\r${task}: ${++done}/${jobs.length}`);
        feed();
      });
      w.on("error", reject);
      feed();
    })),
  );
  process.stdout.write("\n");
  return out;
}

async function survivor(): Promise<string> {
  const stages = genSurvivorStages();
  const jobs: Job[] = [];
  for (const s of stages) for (const p of Object.keys(META_PROFILES)) for (let k = 0; k < runs; k++) jobs.push({ stage: s.id, profile: p, char: CHARS[k % CHARS.length].id, seed: s.id * 1000 + k, style: "weak" });
  // 弱点を無視した遊び方との差を見る。後半の面は「中」だとどちらも勝てないので「多め」でも見る
  for (const s of stages) for (const p of ["中", "多め"]) for (let k = 0; k < runs; k++) jobs.push({ stage: s.id, profile: p, char: CHARS[k % CHARS.length].id, seed: s.id * 1000 + k, style: "ignore" });
  const t0 = performance.now();
  const res = await pool<Job, BotResult>(jobs, "survivor", null);
  const lines = ["## サバイバー", "", `ボットが各ステージ・永続強化の段階ごとに ${runs} 回（キャラを順に替えて）遊んだ結果。クリア率と、クリアできなかった回の平均時間（秒）。${stages[0].bossAt + BOT_BOSS_LIMIT}秒はボスを倒しきれずに時間切れになった回。`, ""];
  lines.push(`| ステージ | ${Object.keys(META_PROFILES).join(" | ")} |`, `|---|${Object.keys(META_PROFILES).map(() => "---").join("|")}|`);
  for (const s of stages) {
    const cells = Object.keys(META_PROFILES).map((p) => {
      const rs = res.filter((_, i) => jobs[i].stage === s.id && jobs[i].profile === p && jobs[i].style === "weak");
      const clear = rs.filter((r) => r.clear).length / rs.length;
      const dead = rs.filter((r) => !r.clear);
      const avg = dead.length ? Math.round(dead.reduce((a, r) => a + r.time, 0) / dead.length) : 0;
      return `${Math.round(clear * 100)}%${dead.length ? `（${avg}秒）` : ""}`;
    });
    lines.push(`| ${s.id} ${s.name} | ${cells.join(" | ")} |`);
  }
  const avgOf = (l: BotResult[], f: (r: BotResult) => number) => (l.length ? Math.round(l.reduce((a, r) => a + f(r), 0) / l.length) : 0);
  lines.push("", "1プレイの平均の長さ（全ステージ）と、クリアした回でボスが出てから倒すまでの平均（秒）", "");
  lines.push(`| | ${Object.keys(META_PROFILES).join(" | ")} |`, `|---|${Object.keys(META_PROFILES).map(() => "---").join("|")}|`);
  const byProfile = (p: string) => res.filter((_, i) => jobs[i].profile === p && jobs[i].style === "weak");
  lines.push(`| 1プレイ | ${Object.keys(META_PROFILES).map((p) => `${avgOf(byProfile(p), (r) => r.time)}秒`).join(" | ")} |`);
  lines.push(`| ボス撃破まで | ${Object.keys(META_PROFILES).map((p) => { const c = byProfile(p).filter((r) => r.clear); return c.length ? `${avgOf(c, (r) => r.bossTime)}秒` : "-"; }).join(" | ")} |`);
  lines.push("", "ボスへの秒間ダメージ（ボスまで生き残った回）と、クリアした回でボスを倒すまでの秒数", "");
  lines.push(`| ステージ | ${Object.keys(META_PROFILES).join(" | ")} |`, `|---|${Object.keys(META_PROFILES).map(() => "---").join("|")}|`);
  for (const s of stages) {
    const cells = Object.keys(META_PROFILES).map((p) => {
      const rs = res.filter((_, i) => jobs[i].stage === s.id && jobs[i].profile === p && jobs[i].style === "weak");
      const met = rs.filter((r) => r.levelAtBoss > 0);
      const c = rs.filter((r) => r.clear);
      return met.length ? `${avgOf(met, (r) => r.bossDps)}/秒${c.length ? `・${avgOf(c, (r) => r.bossTime)}秒` : ""}` : "-";
    });
    lines.push(`| ${s.id} ${s.name} | ${cells.join(" | ")} |`);
  }
  const all = res.filter((_, i) => jobs[i].style === "weak");
  const clears = all.filter((r) => r.clear);
  lines.push("", `全体：1プレイ平均 ${avgOf(all, (r) => r.time)}秒、クリアした回の平均 ${avgOf(clears, (r) => r.time)}秒（ボス撃破まで ${avgOf(clears, (r) => r.bossTime)}秒）`);
  lines.push("", "段階「中」での、ボスが出た時点のレベル・平均の秒間ダメージ・残ったボスのHP・倒した数。最後は、有利な攻撃の武器を優先したときと、不利な武器ばかり取ったときのクリア率（段階「中」と「多め」）", "");
  for (const s of stages) {
    const rs = res.filter((_, i) => jobs[i].stage === s.id && jobs[i].profile === "中" && jobs[i].style === "weak");
    const pick = (p: string, style: Job["style"]) => res.filter((_, i) => jobs[i].stage === s.id && jobs[i].profile === p && jobs[i].style === style);
    const avg = (f: (r: BotResult) => number) => Math.round(rs.reduce((a, r) => a + f(r), 0) / rs.length);
    const rate = (l: BotResult[]) => Math.round((l.filter((r) => r.clear).length / l.length) * 100);
    const adv = advantage(s);
    lines.push(`- ${s.id} ${s.name}（有利: ${adv.good.map((d) => DTYPE_NAME[d]).join("・") || "なし"}／不利: ${adv.bad.map((d) => DTYPE_NAME[d]).join("・") || "なし"}）: Lv${avg((r) => r.levelAtBoss)}・${avg((r) => r.dps)}/秒・ボスへ${avg((r) => r.bossDps)}/秒・ボスHP残り${avg((r) => Math.max(0, r.bossHpLeft))}%・撃破${avg((r) => r.kills)}・弱点を突く／無視 中 ${rate(rs)}%／${rate(pick("中", "ignore"))}%・多め ${rate(pick("多め", "weak"))}%／${rate(pick("多め", "ignore"))}%`);
  }
  lines.push("", "キャラ別のクリア率（全ステージ・全段階）", "");
  for (const c of CHARS) {
    const rs = res.filter((_, i) => jobs[i].char === c.id);
    lines.push(`- ${c.name}: ${Math.round((rs.filter((r) => r.clear).length / rs.length) * 100)}%`);
  }
  console.log(`survivor: ${((performance.now() - t0) / 1000).toFixed(1)}秒`);
  return lines.join("\n");
}

function economy(): string {
  const yenOf = (rs: Reward[]) => rs.filter((r) => r.item === YEN).reduce((a, r) => a + r.n, 0);
  const gemOf = (rs: Reward[]) => rs.filter((r) => r.item === GEM).reduce((a, r) => a + r.n, 0);
  // ルーレット1回の期待値。ラッキーコイン×2 の当たりはもう2回まわせるので、その分を足す
  const wsum = ROULETTE.reduce((a, x) => a + x.weight, 0);
  const p = (f: (x: (typeof ROULETTE)[number]) => number) => ROULETTE.reduce((a, x) => a + (f(x) * x.weight) / wsum, 0);
  const extraSpins = p((x) => x.rewards.filter((r) => r.item === "acct:lucky").reduce((a, r) => a + r.n, 0));
  const spinMul = 1 / (1 - extraSpins);
  const spinYen = p((x) => yenOf(x.rewards)) * spinMul;
  const spinGem = p((x) => gemOf(x.rewards)) * spinMul;
  const loginYen = LOGIN_BONUS.reduce((a, r) => a + yenOf(r), 0) / 7;
  const loginGem = LOGIN_BONUS.reduce((a, r) => a + gemOf(r), 0) / 7;
  const daily = allMissionsForReport().filter((m) => m.period === "daily");
  const weekly = allMissionsForReport().filter((m) => m.period === "weekly");
  const avg = (l: MissionDef[], f: (rs: Reward[]) => number) => l.reduce((a, m) => a + f(m.rewards), 0) / Math.max(1, l.length);
  const dailyCount = DAILY_PICKS.common + DAILY_PICKS.perGame * 3;
  const weeklyCount = WEEKLY_PICKS.common + WEEKLY_PICKS.perGame * 3;
  const plays = 8;
  const rows: [string, number, number][] = [
    ["ログインボーナス（7日の平均）", loginYen, loginGem],
    ["デイリー（全部達成）", yenOf(DAILY_ALL_BONUS) + avg(daily, yenOf) * dailyCount, gemOf(DAILY_ALL_BONUS) + avg(daily, gemOf) * dailyCount],
    ["ウィークリー（全部達成÷7）", (yenOf(WEEKLY_ALL_BONUS) + avg(weekly, yenOf) * weeklyCount) / 7, (gemOf(WEEKLY_ALL_BONUS) + avg(weekly, gemOf) * weeklyCount) / 7],
    ["ルーレット無料1回", spinYen, spinGem],
    [`ラッキーボーナス（1日${plays}回遊ぶ）`, plays * 0.02 * 100, plays * 0.07 * 20],
    ["パス無料側（シーズン÷28日）", yenOf(PASS.free.flat()) / 28, gemOf(PASS.free.flat()) / 28],
  ];
  const ty = rows.reduce((a, r) => a + r[1], 0);
  const tg = rows.reduce((a, r) => a + r[2], 0);
  const lines = ["## 経済", "", "毎日ログインしてデイリーを全部達成するプレイヤーの、1日あたりの収入（実績・ステージの初回報酬は含めない）。", "", "| 入手先 | ウォレット残高 | ジェム |", "|---|---|---|"];
  for (const [n, y, g] of rows) lines.push(`| ${n} | ¥${y.toFixed(0)} | 💎${g.toFixed(0)} |`);
  lines.push(`| **合計** | **¥${ty.toFixed(0)}** | **💎${tg.toFixed(0)}** |`, "");
  lines.push(`ルーレット1回の期待値：¥${spinYen.toFixed(1)}・💎${spinGem.toFixed(1)}（ラッキーコインの再抽選込み）。ガチャ1回（💎160）に ${(160 / tg).toFixed(1)} 日。`, "");
  lines.push("| 商品 | 値段 | お得度 | 買えるまで |", "|---|---|---|---|");
  for (const pr of PRODUCTS.filter((x) => x.price > 0 && x.kind !== "gems")) lines.push(`| ${pr.name} | ¥${pr.price.toLocaleString("ja-JP")} | ${Math.round(pr.ratio * 100)}% | ${(pr.price / ty).toFixed(1)}日 |`);
  return lines.join("\n");
}

function rpgReport(): string {
  const data = JSON.parse(readFileSync("src/data/rpg-stages.json", "utf8")) as { stages: RpgStage[] };
  const lines = ["## アルカナ", "", "生成時に、想定の育成段階のチーム（★5・★4・★4・★3・★3、役割は1人ずつ）を戦わせて測った勝率。敵の強さは「普通」の相性で狙いの勝率になるよう決めてある。", "", "| ステージ | 想定Lv | 有利な属性 | 普通 | 不利な属性 | 不利でもLv+8 |", "|---|---|---|---|---|---|"];
  const pct = (x?: number) => (x === undefined ? "-" : `${Math.round(x * 100)}%`);
  for (const st of data.stages) {
    if (st.index !== 1 && !st.boss) continue;
    const r = st.rates!;
    lines.push(`| ${st.id} ${st.name}${st.boss ? "（ボス）" : ""} | ${st.refLevel} | ${pct(r.adv)} | ${pct(r.neutral)} | ${pct(r.disadv)} | ${pct(r.over)} |`);
  }
  const avg = (f: (r: NonNullable<RpgStage["rates"]>) => number) => Math.round((data.stages.reduce((a, s) => a + f(s.rates!), 0) / data.stages.length) * 100);
  lines.push("", `全${data.stages.length}ステージの平均：有利 ${avg((r) => r.adv)}%・普通 ${avg((r) => r.neutral)}%・不利 ${avg((r) => r.disadv)}%・不利でもLv+8 ${avg((r) => r.over)}%`);
  // 最初にもらえる★3の5人（ゲームの starter() と同じ選び方）で第1章を進めたときの勝率
  const heroes = JSON.parse(readFileSync("src/data/rpg-heroes.json", "utf8")) as HeroDef[];
  const pick = (role: string, prefer: string[]) => heroes.find((h) => h.rarity === 3 && h.role === role && prefer.includes(h.element)) ?? heroes.find((h) => h.rarity === 3 && h.role === role)!;
  const starters = [pick("attacker", ["fire"]), pick("mage", ["fire", "earth"]), pick("tank", ["water", "fire"]), pick("healer", ["light", "fire"]), pick("support", ["dark", "fire"])];
  lines.push("", "最初にもらえる★3の5人を、ステージの想定Lvまで育てて第1章に挑んだときの勝率（各200回）", "");
  const cells: string[] = [];
  for (const st of data.stages.filter((x) => x.chapter === 1)) {
    const team = starters.map((h, k) => ({ key: `a${k}`, name: h.name, element: h.element, role: h.role, rarity: h.rarity, stats: heroStats(h, st.refLevel, 0, 0), skill: h.skill, passives: h.passives, look: {} }));
    cells.push(`1-${st.index}（Lv${st.refLevel}）${Math.round(winRate(team, st, 200, 9) * 100)}%`);
  }
  lines.push(cells.join("・"));
  lines.push("", "光と闇はお互いに弱点なので、光の章に闇のキャラで挑むと与えるダメージも受けるダメージも増える。");
  // ファーム（放置報酬）。ステージ i まで倒して次で止まったとき、初回クリア報酬で足りない6割の経験値を何時間で稼げるか
  lines.push("", `ファーム（放置報酬）の稼ぎ。倒せた中でいちばん先のステージの報酬を1時間に${FARM_PER_HOUR}戦ぶん受け取る。「次の想定Lvまで」は、そのステージまで倒して次で止まったとき、想定チーム5人を次の想定レベルへ上げるのに足りない経験値（初回クリア報酬で足りない6割）をファームだけで稼ぐ時間`, "");
  lines.push("| ファームするステージ | ゴールド/時 | 経験値/時 | 次の想定Lvまで |", "|---|---|---|---|");
  let total = 0;
  for (const st of data.stages) {
    const i = st.id - 1;
    const per = (id: string) => (st.rewards.find((r) => r.item === id)?.n ?? 0) * FARM_PER_HOUR;
    const exp = Object.keys(EXP_VALUE).reduce((a, id) => a + per(id) * EXP_VALUE[id], 0);
    let need = 0;
    for (let l = refLevel(i); l < Math.max(refLevel(i + 1), refLevel(i) + 1); l++) need += expNeed(l) * 5;
    const h = (need * 0.6) / exp;
    total += h;
    if (st.index === 1 || st.boss) lines.push(`| ${st.id} ${st.name}${st.boss ? "（ボス）" : ""} | ${per("rpg:gold").toLocaleString("ja-JP")} | ${exp.toLocaleString("ja-JP")} | ${h.toFixed(1)}時間 |`);
  }
  lines.push("", `全${data.stages.length}ステージを、ダンジョンを使わずファームだけで育てて進むと合計 ${Math.round(total)} 時間（放置報酬を12時間ごとに受け取ると ${(total / 24).toFixed(1)} 日）。`);
  return lines.join("\n");
}

async function main() {
  const parts: string[] = ["# バランス確認", "", `npm run balance で作り直す（${new Date().toLocaleString("ja-JP")}）`, ""];
  if (want("economy")) parts.push(economy(), "");
  if (want("rpg")) parts.push(rpgReport(), "");
  if (want("survivor")) parts.push(await survivor());
  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/balance.md", parts.join("\n") + "\n");
  console.log(parts.join("\n"));
}

if (isMainThread) await main();
else {
  const { task } = workerData as { task: string };
  if (task === "survivor") {
    const stages = genSurvivorStages();
    parentPort!.on("message", (j: Job) => parentPort!.postMessage(runJob(stages, j)));
  }
}
