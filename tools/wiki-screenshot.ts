// 攻略wikiの主なページを、スマホの幅と PC の幅で撮る。npm run dev を立てた状態で使う
// 使い方: npm run headless:wiki -- [wiki の URL] [保存先ディレクトリ]
// 全ページを開いてコンソールのエラーが出ないかも確かめる（撮るのは主なページだけ）
import { mkdirSync } from "node:fs";
import { isSoftwareRenderer, launchHeadless, rendererOf } from "./headless";

const url = process.argv[2] ?? "http://localhost:5173/wiki/";
const out = process.argv[3] ?? "shots-wiki";
mkdirSync(out, { recursive: true });

const SHOTS = [
  "FrontPage",
  "はじめに",
  "共通/通貨とアイテム",
  "共通/ショップ",
  "共通/パス",
  "プリズムポップ/スペシャルタイル",
  "プリズムポップ/ステージ一覧",
  "プリズムポップ/ステージ35",
  "ネオンサバイバー/敵",
  "ネオンサバイバー/ステージ4",
  "星紋のアルカナ/キャラ一覧",
  "星紋のアルカナ/属性",
  "星紋のアルカナ/第3章",
  "星紋のアルカナ/召喚",
];

const browser = await launchHeadless();
const errors: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width: 420, height: 860 }, deviceScaleFactor: 1 });
  const renderer = await rendererOf(page);
  console.log(`renderer: ${renderer}`);
  if (isSoftwareRenderer(renderer)) console.log("注意: CPU で描いている。演出の速さや fps は当てにならない（docs/handoff.md の「確かめ方」）");
  page.on("console", (m) => m.type() === "error" && errors.push(`[console] ${page.url()} ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`[pageerror] ${page.url()} ${e.message}`));
  const open = async (name: string) => {
    await page.goto(`${url}?${encodeURIComponent(name)}`);
    await page.waitForTimeout(250);
  };

  await page.goto(url);
  await page.evaluate(() => localStorage.removeItem("pocket-arcade-wiki-v1"));
  for (const [i, name] of SHOTS.entries()) {
    await open(name);
    const file = `${out}/${String(i + 1).padStart(2, "0")}-sp-${name.replace(/\//g, "_")}.png`;
    await page.screenshot({ path: file, fullPage: i === 0 });
    console.log(`撮影: ${file}`);
  }

  await open("雑談");
  await page.locator(".comment-form input").first().fill("テスター");
  await page.locator(".comment-text").fill("ステージ35がきつい");
  await page.getByText("コメントの挿入").click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/50-comment.png` });
  await page.goto(`${url}?cmd=search&word=${encodeURIComponent("ボルトストーム")}`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/51-search.png` });
  await page.goto(`${url}?cmd=list`);
  await page.waitForTimeout(200);
  const names = await page.locator(".wk-body li a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
  console.log(`ページ数: ${names.length}`);

  await page.setViewportSize({ width: 1100, height: 860 });
  for (const name of ["FrontPage", "星紋のアルカナ/キャラ/ユラ", "ネオンサバイバー/武器"]) {
    await open(name);
    const file = `${out}/60-pc-${name.replace(/\//g, "_")}.png`;
    await page.screenshot({ path: file });
    console.log(`撮影: ${file}`);
  }

  // 全ページを開いてエラーを集める
  for (const h of names) {
    await page.goto(`${url}${h}`);
    await page.waitForTimeout(40);
  }
  console.log(`全ページを開いた: ${names.length}`);
} catch (e) {
  console.log(`止まった: ${(e as Error).message}`);
} finally {
  for (const e of errors) console.log(e);
  await browser.close();
}
