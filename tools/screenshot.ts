// ヘッドレス Chromium で主な画面を順に開いて撮る。npm run dev を立てた状態で使う
// 使い方: npm run headless -- [URL] [保存先ディレクトリ]
import { mkdirSync } from "node:fs";
import { launchHeadless } from "./headless";

const url = process.argv[2] ?? "http://localhost:5173/";
const out = process.argv[3] ?? "shots";
mkdirSync(out, { recursive: true });

const browser = await launchHeadless();
const errors: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width: 420, height: 860 }, deviceScaleFactor: 1 });
  page.on("console", (m) => m.type() === "error" && errors.push(`[console] ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  const shot = async (name: string, wait = 600) => {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(`撮影: ${out}/${name}.png`);
  };
  const dismiss = async () => {
    for (const pop of await page.locator(".reward-pop").all()) await pop.click({ timeout: 500 }).catch(() => {});
    for (const b of await page.getByText("今はいい").all()) await b.click({ timeout: 500 }).catch(() => {});
  };
  const click = async (text: string, opt: { exact?: boolean } = {}) => {
    // 遊んだあとにランダムで出るボーナスの演出やオファーが割り込むので、先に閉じる
    await dismiss();
    const loc = page.getByText(text, { exact: opt.exact ?? false }).first();
    await loc.click({ timeout: 4000 });
  };
  const closeTop = async () => {
    await page.locator(".modal-back").last().click({ position: { x: 5, y: 5 }, timeout: 2000 }).catch(() => {});
  };

  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.goto(url);
  await shot("01-welcome", 1200);
  await click("受け取る");
  await shot("02-reward-yen", 900);
  await page.locator(".reward-pop").first().click();
  await page.waitForTimeout(2000);
  await shot("03-login");
  await click("受け取る");
  await page.waitForTimeout(500);
  await page.locator(".reward-pop").first().click().catch(() => {});
  await shot("04-home", 1500);
  await click("ショップ", { exact: true });
  await shot("05-shop");
  await page.locator("[data-product]").first().click();
  await shot("06-confirm");
  await closeTop();
  await click("パス", { exact: true });
  await shot("07-pass");
  await click("ミッション", { exact: true });
  await shot("08-missions");
  await click("ホーム", { exact: true });
  await page.waitForTimeout(400);
  await click("ルーレット");
  await shot("09-roulette");
  await click("無料でまわす");
  await page.waitForTimeout(4800);
  await shot("10-roulette-result", 300);
  await page.locator(".reward-pop").first().click().catch(() => {});
  // ルーレットは外側のタップでは閉じない
  await page.locator(".sheet .x").last().click();

  // パズル
  await dismiss();
  await page.locator("[data-game]").nth(0).click();
  await shot("11-puzzle-map", 800);
  await click("をプレイ");
  await shot("12-puzzle-pre");
  await click("スタート");
  await shot("13-puzzle-board", 1200);
  // 盤面で入れ替えを試す
  const box = await page.locator("canvas.pz-board").boundingBox();
  if (box) {
    for (let k = 0; k < 6; k++) {
      const x = box.x + (box.width / 8) * (1 + (k % 6)) + 10;
      const y = box.y + (box.height / 8) * (2 + k) + 10;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + box.width / 8, y, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(700);
    }
  }
  await shot("14-puzzle-after", 800);
  await page.locator(".back").first().click();
  await page.getByRole("button", { name: "やめる", exact: true }).click();
  await page.waitForTimeout(400);
  await page.locator(".back").first().click();

  // サバイバー
  await dismiss();
  await page.locator("[data-game]").nth(1).click();
  await shot("15-survivor-lobby", 800);
  await click("出撃！");
  await page.waitForTimeout(800);
  await page.keyboard.down("d");
  await page.waitForTimeout(3000);
  await page.keyboard.up("d");
  await page.keyboard.down("w");
  await page.waitForTimeout(4000);
  await page.keyboard.up("w");
  await shot("16-survivor-run", 200);
  await page.waitForTimeout(8000);
  await shot("17-survivor-run2", 200);
  await page.evaluate(() => (document.querySelector(".lu-card") as HTMLElement | null)?.click());
  await page.locator(".sv-pause").click();
  await page.getByRole("button", { name: "あきらめる", exact: true }).click();
  await shot("18-survivor-result", 1200);
  await click("ロビーへ");
  await page.locator(".back").first().click();

  // アルカナ
  await dismiss();
  await page.locator("[data-game]").nth(2).click();
  await shot("19-rpg-home", 800);
  await page.waitForTimeout(1600);
  await dismiss();
  await page.locator("[role=tablist]").first().locator("[role=tab]").nth(2).click();
  await shot("20-rpg-summon", 800);
  await page.evaluate(() => (window as unknown as { __pa: { grant: (r: unknown[], o: unknown) => void } }).__pa.grant([{ item: "acct:gem", n: 5000 }, { item: "rpg:exp3", n: 40 }, { item: "rpg:gold", n: 300000 }], { silent: true }));
  await page.getByRole("button", { name: /^10連/ }).click();
  await page.waitForTimeout(2800);
  await shot("21-rpg-reveal-cards", 100);
  await page.waitForTimeout(4000);
  await shot("22-rpg-reveal-done", 200);
  await click("閉じる");
  await page.locator("[role=tablist]").first().locator("[role=tab]").nth(1).click();
  await shot("23-rpg-heroes", 600);
  await page.locator(".hero-card").first().click();
  await shot("24-rpg-hero-page", 600);
  await page.locator(".hero-page .back").click();
  await page.locator("[role=tablist]").first().locator("[role=tab]").nth(0).click();
  await shot("25-rpg-adventure", 2500);
  await page.locator(".bt-controls button", { hasText: "スキップ" }).click();
  await shot("26-rpg-adventure-flash", 700);
  // 第2章まで進んで第3章で足止めされた状態。闘技場は第2章（炎）の景色でファームする
  await page.evaluate(() => {
    const pa = (window as unknown as { __pa: { S: () => { games: { rpg: { cleared: Record<number, number>; wall?: unknown } } }; commit: () => void } }).__pa;
    const st = pa.S().games.rpg;
    for (let i = 1; i <= 16; i++) st.cleared[i] = 3;
    st.wall = { stage: 17, power: 1e9 };
    pa.commit();
  });
  await dismiss();
  await page.locator("[role=tablist]").first().locator("[role=tab]").nth(1).click();
  await page.locator("[role=tablist]").first().locator("[role=tab]").nth(0).click();
  await shot("27-rpg-wall", 2500);
  await dismiss();
  await page.locator("[role=tablist]").first().locator("[role=tab]").nth(3).click();
  await page.locator(".dg-lv").first().click();
  await shot("28-rpg-dungeon-prebattle", 500);
  await click("戦う");
  await shot("29-rpg-dungeon-battle", 2500);
  await click("スキップ");
  await shot("30-rpg-dungeon-result", 1500);
  await page.locator(".reward-pop").first().click().catch(() => {});
  await click("もどる").catch(() => {});
  await page.locator(".back").first().click().catch(() => {});
  await page.waitForTimeout(500);
  const menu = async (label: string) => {
    await page.locator('[aria-label="メニュー"]').click();
    await page.locator(".acct-menu button", { hasText: label }).click();
  };
  await page.locator('[aria-label="メニュー"]').click();
  await shot("31-menu", 300);
  await page.locator(".acct-menu button", { hasText: "プロフィール" }).click();
  await shot("32-profile", 600);
  await menu("設定");
  await shot("33-settings", 400);
  await menu("セーブデータ");
  await shot("34-savedata", 400);
  await menu("図鑑");
  await shot("35-catalog", 1200);
} catch (e) {
  console.log(`止まった: ${(e as Error).message.split("\n")[0]}`);
} finally {
  for (const e of errors) console.log(e);
  await browser.close();
}
