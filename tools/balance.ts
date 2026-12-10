// ボットに遊ばせてバランスを確かめ、reports/balance.md に書く。
// 使い方: npm run balance                 全部
//         npm run balance -- survivor     名前を指定したものだけ（survivor / rpg / economy / merge）
//         npm run balance -- survivor --runs=20
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { COMMON_MISSIONS, DAILY_ALL_BONUS, DAILY_PICKS, LOGIN_BONUS, PLAY_CASHBACK, ROULETTE, WEEKLY_ALL_BONUS, WEEKLY_PICKS } from "../src/content/common";
import { GEM, YEN, type Reward } from "../src/core/items";
import type { MissionDef } from "../src/core/registry";
import { missions as puzzleMissions } from "../src/games/puzzle/missions";
import { missions as rpgMissions } from "../src/games/rpg/missions";
import { missions as survivorMissions } from "../src/games/survivor/missions";
import { ASCEND, AWAKEN_STEP, DUPE_BONUS, ELEM, LEVEL, MAX_DUPES, MAX_RANK, RARITY_MUL, stageScale, type HeroDef } from "../src/games/rpg/data";
import { STAGE_TARGET, refTeam, stageAt, winRate, type StageTune } from "../src/games/rpg/gen";
import { ASCEND_SLOW, runActive, runBot, type BotHero } from "../src/games/rpg/bot";
import passData from "../src/data/pass.json";
import shopData from "../src/data/shop.json";
import type { Product } from "../src/core/shop";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { CHARS, type SurvivorStage } from "../src/games/survivor/data";
import { BOT_BOSS_LIMIT, botRun, type BotResult } from "../src/games/survivor/bot";
import { MASTERY_PROFILES, META_PROFILES, advantage, genSurvivorStages } from "../src/games/survivor/gen";
import { DTYPE_NAME, PASSIVES, WEAPONS } from "../src/games/survivor/data";
import { missions as mergeMissions } from "../src/games/merge/missions";
import mergeData from "../src/data/merge.json";
import { mergeReport } from "../src/games/merge/report";

const args = process.argv.slice(2);
const runs = Number(args.find((a) => a.startsWith("--runs="))?.split("=")[1] ?? 12);
const only = args.filter((a) => !a.startsWith("--"));
const want = (n: string) => only.length === 0 || only.includes(n);

const PASS = passData as { free: Reward[][]; premium: Reward[][] };
const PRODUCTS = shopData.products as Product[];

/** ゲームのミッションは画面の部品と一緒に読み込まれるので、ここでは表の部分だけ並べる */
const GAME_MISSIONS = [puzzleMissions, survivorMissions, rpgMissions, mergeMissions];
function allMissionsForReport(): MissionDef[] {
  return [...COMMON_MISSIONS, ...GAME_MISSIONS.flat()];
}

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
  const mastery = Object.fromEntries([...WEAPONS, ...PASSIVES].map((x) => [x.id, MASTERY_PROFILES[j.profile]]));
  return botRun({ stage, char: CHARS.find((c) => c.id === j.char)!, meta: META_PROFILES[j.profile], mastery, seed: j.seed }, favor);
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
  const dailyCount = DAILY_PICKS.common + DAILY_PICKS.perGame * GAME_MISSIONS.length;
  const weeklyCount = WEEKLY_PICKS.common + WEEKLY_PICKS.perGame * GAME_MISSIONS.length;
  const plays = 8;
  const rows: [string, number, number][] = [
    ["ログインボーナス（7日の平均）", loginYen, loginGem],
    ["デイリー（全部達成）", yenOf(DAILY_ALL_BONUS) + avg(daily, yenOf) * dailyCount, gemOf(DAILY_ALL_BONUS) + avg(daily, gemOf) * dailyCount],
    ["ウィークリー（全部達成÷7）", (yenOf(WEEKLY_ALL_BONUS) + avg(weekly, yenOf) * weeklyCount) / 7, (gemOf(WEEKLY_ALL_BONUS) + avg(weekly, gemOf) * weeklyCount) / 7],
    ["ルーレット無料1回", spinYen, spinGem],
    [`ラッキーボーナス（1日${plays}回遊ぶ）`, plays * PLAY_CASHBACK.reduce((a, c) => a + c.chance * yenOf(c.rewards), 0), plays * PLAY_CASHBACK.reduce((a, c) => a + c.chance * gemOf(c.rewards), 0)],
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
  const { tune } = JSON.parse(readFileSync("src/data/rpg-stages.json", "utf8")) as { tune: StageTune };
  const heroes = JSON.parse(readFileSync("src/data/rpg-heroes.json", "utf8")) as HeroDef[];
  const lines = ["## アルカナ", ""];
  lines.push("敵の強さは、レベルがステージの番号くらいの想定チームが普通の相性で戦ったときに、狙いの勝率になる倍率にしてある（「種類:敵の数」ごとに、章をまたいだ10面の平均で測る）。", "");
  lines.push("| 種類:敵の数 | 倍率 | 狙いの勝率 |", "|---|---|---|");
  for (const [k, v] of Object.entries(tune)) lines.push(`| ${k} | ×${v} | ${Math.round(STAGE_TARGET[k.split(":")[0] as keyof typeof STAGE_TARGET] * 100)}% |`);

  // 最初にもらえる★3の5人（ゲームの starter() と同じ選び方）と、★5・★4・★4・★3・★3 の標準のチーム
  const pick = (role: string, prefer: string[]) => heroes.find((h) => h.rarity === 3 && h.role === role && prefer.includes(h.element)) ?? heroes.find((h) => h.rarity === 3 && h.role === role)!;
  const starters: BotHero[] = [pick("tank", ["water", "fire"]), pick("attacker", ["fire"]), pick("mage", ["fire", "earth"]), pick("support", ["dark", "fire"]), pick("healer", ["light", "fire"])].map((def) => ({ def, rank: 0, dupes: 0 }));
  const byRole = (role: string, rar: number) => heroes.find((h) => h.rarity === rar && h.role === role)!;
  const team: BotHero[] = [byRole("tank", 4), byRole("attacker", 5), byRole("mage", 4), byRole("support", 3), byRole("healer", 3)].map((def) => ({ def, rank: 0, dupes: 0 }));

  lines.push("", "### 開きっぱなしで遊んだとき", "", "闘技場を開いたまま、ゴールドが貯まるたびにいちばん低いレベルのキャラを上げる。転生はしない。各5回の平均", "");
  const mins = [3, 5, 15, 30, 60, 120];
  lines.push(`| チーム | ${mins.map((m) => `${m}分`).join(" | ")} |`, `|---|${mins.map(() => "---").join("|")}|`);
  for (const [name, t] of [["最初の★3の5人", starters], ["★5・★4・★4・★3・★3", team]] as const) {
    const sum = mins.map(() => 0);
    for (let seed = 1; seed <= 5; seed++) runActive(t, tune, mins, seed).forEach((r, k) => (sum[k] += r.stage / 5));
    lines.push(`| ${name} | ${sum.map((x) => `ステージ${Math.round(x)}`).join(" | ")} |`);
  }

  const plan = { sessions: [8, 12.5, 19, 22.5], sessionMin: 15, days: 21, ascend: true };
  lines.push("", "### 1日4回・15分ずつ遊んだとき", "", `${plan.sessions.map((h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`).join("・")}に開き、15分ずつ闘技場を流す。あいだは留守の稼ぎ（ファームのステージを流し続けた分、上限12時間＋時の星紋）を受け取る。チームは★5・★4・★4・★3・★3。1日で進んだステージが${ASCEND_SLOW}より少なくなり、星紋石が強化1段ぶん以上もらえるなら転生し、自動の星紋・時の星紋・力と黄金の安いほうの順に買う。3回の平均`, "");
  const runsBot = [1, 2, 3].map((seed) => runBot(team, tune, plan, seed));
  lines.push("| 日 | 今回のステージ | これまでの最高 | 転生した回数 |", "|---|---|---|---|");
  for (const d of [1, 2, 3, 5, 7, 10, 14, 21]) {
    const at = runsBot.map((r) => r.points.filter((p) => p.h <= d * 24).at(-1)!);
    const avg = (f: (p: (typeof at)[number]) => number) => at.reduce((a, p) => a + f(p), 0) / at.length;
    lines.push(`| ${d}日目の終わり | ${Math.round(avg((p) => p.stage))} | ${Math.round(avg((p) => p.best))} | ${avg((p) => p.asc).toFixed(1)} |`);
  }
  lines.push("", "転生した時期（1回目の試行）", "", "| 時期 | 倒したステージ | 星紋石 | 買ったあとの強化 |", "|---|---|---|---|");
  for (const a of runsBot[0].ascends) lines.push(`| ${(a.h / 24).toFixed(1)}日目 | ${a.stage} | ${a.stones} | ${Object.entries(a.up).map(([k, v]) => `${k}${v}`).join("・")} |`);

  // 属性：勝率が5割になる戦力の比を、有利・普通・不利で比べる
  const perLevel = LEVEL.grow * LEVEL.milestoneMul ** (1 / LEVEL.milestone);
  const asLv = (x: number) => Math.log(x) / Math.log(perLevel);
  const half = (s: number, mode: "adv" | "neutral" | "disadv") => {
    const st = stageAt(s, tune);
    let lo = 0.2;
    let hi = 4;
    for (let it = 0; it < 12; it++) {
      const mid = (lo + hi) / 2;
      if (winRate(refTeam(stageScale(s) * mid, st.element, mode), st, 60, s * 13 + it) > 0.5) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  lines.push("", "### 属性の相性", "", `勝率が5割になる戦力（ステージに釣り合うチームを1としたとき）と、普通の相性と比べた得・損をレベルに直した値。ダメージは有利で×${ELEM.strong}、不利で×${ELEM.weak}`, "");
  lines.push("| ステージ | 敵の属性 | 有利 | 普通 | 不利 | 有利の得 | 不利の損 |", "|---|---|---|---|---|---|---|");
  const gains: number[] = [];
  const losses: number[] = [];
  for (const s of [12, 20, 28, 37, 45, 60, 90, 130]) {
    const st = stageAt(s, tune);
    const [a, n, d] = (["adv", "neutral", "disadv"] as const).map((m) => half(s, m));
    gains.push(asLv(n / a));
    losses.push(asLv(d / n));
    lines.push(`| ${s} | ${st.element} | ×${a.toFixed(2)} | ×${n.toFixed(2)} | ×${d.toFixed(2)} | レベル${asLv(n / a).toFixed(1)} | レベル${asLv(d / n).toFixed(1)} |`);
  }
  const mean = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;
  lines.push("", `平均：有利でレベル${mean(gains).toFixed(1)}ぶん得、不利でレベル${mean(losses).toFixed(1)}ぶん損。光の章は有利も不利も闇のチームになるので、差が出ない`);

  lines.push("", "### 転生しても残る強化の効き目", "", `ステージ1つで敵は×${perLevel.toFixed(3)}強くなる。能力の倍率を、何ステージぶん先へ進めるかに直した値`, "");
  lines.push("| 強化 | 能力 | ステージ |", "|---|---|---|");
  const row = (name: string, mul: number) => lines.push(`| ${name} | ×${mul.toFixed(2)} | +${asLv(mul).toFixed(1)} |`);
  row(`覚醒 最大（${MAX_RANK}段）`, 1 + AWAKEN_STEP * MAX_RANK);
  row(`凸 最大（${MAX_DUPES}）`, 1 + DUPE_BONUS * MAX_DUPES);
  row("★5 と ★3 の差", RARITY_MUL[5] / RARITY_MUL[3]);
  row("装備 ★5+10 の武器と防具（攻撃と HP・防御）", Math.sqrt(1 + 0.8 * 2.5) * Math.sqrt(1 + 0.8 * 2.5));
  lines.push("", `転生はステージ${ASCEND.unlock}を倒すとできる。`);
  return lines.join("\n");
}

async function main() {
  const parts: string[] = ["# バランス確認", "", `npm run balance で作り直す（${new Date().toLocaleString("ja-JP")}）`, ""];
  if (want("economy")) parts.push(economy(), "");
  if (want("rpg")) parts.push(rpgReport(), "");
  if (want("survivor")) parts.push(await survivor(), "");
  if (want("merge")) parts.push(mergeReport(mergeData as never, runs));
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
