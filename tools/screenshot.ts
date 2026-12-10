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
  await page.locator('[aria-label="持ち込むパッシブ"] button').first().click();
  await shot("15b-survivor-loadout", 500);
  await page.locator(".sheet .x").click();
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
  await dismiss();
  await page.locator(".back").first().click();

  // アルカナ
  type Pa = { grant: (r: unknown[], o: unknown) => void; S: () => { games: { rpg: { stage: number; best: number } } }; commit: () => void };
  const dock = (n: number) => page.locator(".rpg-dock [role=tab]").nth(n).click();
  await dismiss();
  await page.locator("[data-game]").nth(2).click();
  await shot("19-rpg-home", 2500);
  await dismiss();
  await page.evaluate(() =>
    (window as unknown as { __pa: Pa }).__pa.grant(
      [{ item: "acct:gem", n: 5000 }, { item: "rpg:gold", n: 3000 }, { item: "rpg:ore", n: 400 }, { item: "rpg:book", n: 30 }, { item: "rpg:crys_fire", n: 40 }],
      { silent: true },
    ),
  );
  for (let k = 0; k < 6; k++) await page.locator(".lv-up.ok").first().click().catch(() => {});
  await shot("20-rpg-levelup", 1500);
  await dock(2);
  await shot("21-rpg-summon", 800);
  await dismiss();
  await page.getByRole("button", { name: /^10連/ }).click();
  await page.waitForTimeout(2800);
  await shot("22-rpg-reveal-cards", 100);
  await page.waitForTimeout(4000);
  await shot("23-rpg-reveal-done", 200);
  await click("閉じる");
  await dock(1);
  await shot("24-rpg-heroes", 600);
  await page.locator(".hero-card").first().click();
  await shot("25-rpg-hero-page", 600);
  await page.mouse.wheel(0, 900);
  await shot("26-rpg-hero-page-lower", 400);
  await page.locator(".hero-page .back").click();
  await page.getByRole("tab", { name: "装備" }).click();
  await page.locator(".forge-head > .btn").click();
  await shot("27-rpg-craft", 900);
  await closeTop();
  await dismiss();
  // 第6章の途中まで進んだ状態。転生と、ダンジョンのレベル4までが開く
  await page.evaluate(() => {
    const pa = (window as unknown as { __pa: Pa }).__pa;
    const st = pa.S().games.rpg;
    st.stage = 45;
    st.best = 45;
    pa.commit();
  });
  await dock(4);
  await shot("28-rpg-ascend", 600);
  await dock(3);
  await shot("29-rpg-dungeon", 600);
  await page.locator(".dg-lv").first().click();
  await shot("30-rpg-dungeon-prebattle", 500);
  await click("戦う");
  await shot("31-rpg-dungeon-battle", 2500);
  await page.locator(".pz-result").waitFor({ timeout: 90_000 });
  await shot("32-rpg-dungeon-result", 1200);
  await click("もどる");
  await dock(0);
  await shot("33-rpg-adventure-45", 3000);
  await page.locator(".back").first().click().catch(() => {});
  await page.waitForTimeout(500);
  // ゲームから出たあとに、溜めておいたオファーや受け取り演出が出る
  for (let k = 0; k < 4; k++) {
    await dismiss();
    await closeTop();
    await page.waitForTimeout(300);
  }
  // スロット。当たり・フリースピンは開発用の止まる位置の指定（src/games/slots/dev.ts）で、章の節目はセーブを書き換えて起こす
  type Sl = { force: (k: string) => void };
  const slotsDone = async () => page.locator(".sl-spin:not([disabled])").waitFor({ timeout: 90_000 });
  await dismiss();
  await page.locator('[data-game="slots"]').click();
  await shot("39-slots-hall", 800);
  await page.getByText("毎日のメダル配布").click();
  await shot("40-slots-daily", 900);
  await page.locator(".reward-pop").first().click().catch(() => {});
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "この台で遊ぶ" }).click();
  await shot("41-slots-picnic", 600);
  await page.locator(".sl-spin").click();
  await shot("42-slots-spinning", 300);
  await slotsDone();
  await shot("43-slots-result", 300);
  await page.getByRole("button", { name: "遊び方と配当表" }).click();
  await shot("44-slots-paytable", 600);
  await page.locator(".sheet .x").click();
  await page.evaluate(() => (window as unknown as { __slots: Sl }).__slots.force("big"));
  await page.locator(".sl-spin").click();
  await page.locator(".sl-banner").waitFor({ timeout: 8000 });
  await shot("45-slots-bigwin", 700);
  await slotsDone();
  await page.getByRole("button", { name: "オート" }).click();
  await shot("46-slots-auto", 500);
  await page.getByRole("button", { name: /回まわす/ }).click();
  await shot("47-slots-auto-running", 2500);
  await page.getByRole("button", { name: /^オートを止める/ }).click();
  await slotsDone();
  await page.locator(".back").first().click();
  await page.locator('[data-machine="deep"]').click();
  await page.getByRole("button", { name: "この台で遊ぶ" }).click();
  await page.evaluate(() => (window as unknown as { __pa: Pa }).__pa.grant([{ item: "slots:medal", n: 2000 }], { silent: true }));
  await page.evaluate(() => (window as unknown as { __slots: Sl }).__slots.force("bonus"));
  await page.locator(".sl-spin").click();
  await page.locator(".sl-banner.fs").waitFor({ timeout: 8000 });
  await shot("48-slots-freespin-in", 500);
  await page.locator(".sl-progress.fs").waitFor({ timeout: 8000 });
  await shot("49-slots-freespin", 1500);
  await slotsDone();
  await shot("50-slots-freespin-end", 300);
  await page.locator(".back").first().click();
  await page.locator('[data-machine="comet"]').click();
  await shot("51-slots-hall-comet", 600);
  await page.getByRole("button", { name: "この台で遊ぶ" }).click();
  // 第1章の終わりの1ポイント手前にする
  await page.evaluate(() => {
    const pa = (window as unknown as { __pa: { S: () => { games: { slots: { engines: { comet: { points: number; pot: number } } } } }; commit: () => void } }).__pa;
    const e = pa.S().games.slots.engines.comet;
    e.points = 199;
    e.pot = 87;
    pa.commit();
  });
  await shot("52-slots-comet", 300);
  await page.locator(".sl-spin").click();
  await page.locator(".sl-chapter").waitFor({ timeout: 8000 });
  await shot("53-slots-chapter", 900);
  await page.getByRole("button", { name: "旅を続ける" }).click();
  await slotsDone();
  await page.locator(".back").first().click();
  await page.locator(".back").first().click();
  await page.waitForTimeout(500);
  for (let k = 0; k < 4; k++) {
    await dismiss();
    await closeTop();
    await page.waitForTimeout(300);
  }

  const menu = async (label: string) => {
    await page.locator('[aria-label="メニュー"]').click();
    await page.locator(".acct-menu button", { hasText: label }).click();
  };
  await page.locator('[aria-label="メニュー"]').click();
  await shot("34-menu", 300);
  await page.locator(".acct-menu button", { hasText: "プロフィール" }).click();
  await shot("35-profile", 600);
  await menu("設定");
  await shot("36-settings", 400);
  await menu("セーブデータ");
  await shot("37-savedata", 400);
  await menu("図鑑");
  await shot("38-catalog", 1200);

  // ほしくず菓子店。状態は待ち時間ではなく、セーブを書き換えて作る
  const mg = (body: string) => page.evaluate(`(() => { const pa = window.__pa; const st = pa.S().games.merge; ${body}; pa.commit(); })()`);
  const dragCell = async (a: number, b: number) => {
    const ba = await page.locator(`.mg-cell[data-i="${a}"]`).boundingBox();
    const bb = await page.locator(`.mg-cell[data-i="${b}"]`).boundingBox();
    await page.mouse.move(ba!.x + ba!.width / 2, ba!.y + ba!.height / 2);
    await page.mouse.down();
    await page.mouse.move(bb!.x + bb!.width / 2, bb!.y + bb!.height / 2, { steps: 8 });
    await page.mouse.up();
  };
  await click("ホーム", { exact: true });
  await dismiss();
  await page.locator(".arcade-scroll").evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
  await shot("39-home-scrolled", 600);
  await page.locator('[data-game="merge"]').click();
  await shot("40-merge-core", 1000);
  for (let k = 0; k < 8; k++) {
    await page.locator('[data-gen="basket"]').click();
    await page.waitForTimeout(80);
  }
  for (let k = 0; k < 5; k++) {
    await page.locator('[data-gen="oven"]').click();
    await page.waitForTimeout(80);
  }
  await shot("41-merge-spawn", 500);
  // 1つ目の注文の品を盤面に置いて届ける
  await mg("const o = st.core.orders[0]; o.reqs.forEach((r, k) => { st.core.cells[k] = { c: r.c, t: r.t }; })");
  await shot("42-merge-ready", 500);
  await page.locator('[data-order="0"]').click();
  await shot("43-merge-deliver", 300);
  // 同じ品を重ねる（はじめて作った段なら NEW! が出る）
  await mg("st.core.cells[14] = { c: 'drink', t: 3 }; st.core.cells[15] = { c: 'drink', t: 3 }");
  await dragCell(14, 15);
  await shot("44-merge-new", 300);
  // 重ねた品は選んだ状態になり、下の帯に説明が出る
  await shot("45-merge-info", 1800);
  await page.locator('.mg-cell[data-i="15"]').click();
  await click("工房の強化");
  await shot("46-merge-upgrade", 500);
  await closeTop();
  // あと1段：4段目の注文と、その1段下の品
  await mg("st.core.orders[0].reqs = [{ c: 'bake', t: 4 }]; st.core.cells[20] = { c: 'bake', t: 3 }; st.core.cells.forEach((c, i) => { if (c && c.c === 'bake' && c.t === 4) st.core.cells[i] = null; })");
  await shot("47-merge-near", 500);
  await page.locator('[data-order="0"]').click();
  await shot("48-merge-near-sheet", 500);
  await page.getByRole("button", { name: /1段上げる/ }).click();
  await shot("49-merge-near-done", 600);
  // スタミナ切れ
  await mg("st.stam.n = 0; st.stam.at = Date.now()");
  await page.locator('[data-gen="basket"]').click();
  await shot("50-merge-stamina-out", 500);
  await click("やめておく");
  // イベント
  await page.locator(".game-shell.merge [role=tab]").nth(1).click();
  await shot("51-merge-event", 800);
  for (let k = 0; k < 6; k++) await page.locator(".mg-gen").first().click();
  await mg("const ev = st.event; const o = ev.map.orders[0]; o.reqs.forEach((r, k) => { ev.map.cells[k] = { c: r.c, t: r.t }; }); ev.pts = 2400");
  await page.locator('[data-order="0"]').click();
  await shot("52-merge-event-deliver", 400);
  await page.locator('[aria-label="節目の報酬"]').click();
  await shot("53-merge-milestones", 600);
  await page.getByRole("button", { name: /報酬を受け取る/ }).click();
  await shot("54-merge-milestone-reward", 900);
  await dismiss();
  await closeTop();
  // イベントが終わった：週を過去にして開き直すと精算される
  await mg("st.event.key = '2000-01-03'; st.event.until = Date.now() - 1000; st.event.stam.n = 23");
  await page.locator(".back").first().click();
  await page.waitForTimeout(500);
  for (let k = 0; k < 3; k++) {
    await dismiss();
    await closeTop();
    await page.waitForTimeout(300);
  }
  await page.locator('[data-game="merge"]').click();
  await shot("55-merge-event-end", 900);
  await dismiss();
  await page.locator(".back").first().click();
  await page.waitForTimeout(500);
  for (let k = 0; k < 3; k++) {
    await dismiss();
    await closeTop();
    await page.waitForTimeout(300);
  }
  await shot("56-home-after-merge", 600);
} catch (e) {
  console.log(`止まった: ${(e as Error).message.split("\n")[0]}`);
} finally {
  for (const e of errors) console.log(e);
  await browser.close();
}
