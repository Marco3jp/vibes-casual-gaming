# ゲームを足す・中身を足す

## ゲームを1本足す

1. `src/games/<id>/` を作る。`<id>` を `src/core/items.ts` の `GameId` に足す
2. `items.ts` にそのゲームのアイテムを書く。`yen` は円に換算した値打ちで、バンドルのお得度の計算に使う。ジェム1個が ¥1.6
3. `missions.ts` にデイリー・ウィークリーのミッションと実績を書く。`key` は `track()` で数える項目の名前
4. `src/theme.css` に `@plugin "daisyui/theme"` でそのゲームのテーマを足す。値は既存の `prism`・`neon`・`arcana` にならい、`--depth: 0; --noise: 0;` にする（厚みは `src/theme.css` の質感の部品で付ける）。`--color-primary` はホームの筐体の看板の色にもなる
5. `info.ts` にゲームの名前・紹介文・重さ・アイコン・色・テーマを `GAME_INFO` として書く。画面のコンポーネントを書き、`index.ts` で `registerGame({ ...GAME_INFO, ... })` する。`theme` に 4 の `name` を渡すと、ゲームの画面にいる間はアプリ全体（モーダル・トーストも）がそのテーマになる。`status()` の文字はホームの筐体の画面に出て、全角スペース（「　」）のところで行が分かれる
6. `src/main.tsx` で `import "./games/<id>";` を足す
7. `wiki.tsx` に攻略wikiのページを書き、`src/wiki/pages.ts` の `GAME_WIKIS` に足して、アイテムを `registerItems` に足す。ゲームのトップ・基本ルール・ステージ一覧は最低限そろえる。数字は表と定義から出し、画面のファイルと `store.ts` は読み込まない（値段や報酬の定数は、画面を読み込まずに読めるファイルに置く）
8. `src/wiki/common.tsx` の `GAMES`・`MISSIONS`・`ACHIEVEMENTS` にそのゲームの情報・ミッション・実績を足す。期間限定オファーを出すなら `OFFER_TRIGGERS` に出る条件を書く
9. `tools/balance.ts` の `GAME_MISSIONS` にミッションを足す。経済の試算は、デイリー・ウィークリーのミッションをゲームの数だけ数える
10. 生成の表があるなら `tools/gen.ts` に task を足し、`tools/gen.ts` と `src/wiki/pages.ts` の `registerItems` にアイテムを足す

ホームの筐体は登録されたゲームから並ぶ。4台からは横に流れるので、筐体の数のために画面を直すことはない。

ゲームの中から使う共通の処理：

| 処理 | 関数 | 場所 |
|---|---|---|
| アイテムを渡す（受け取り演出つき） | `grant(rewards, { title })` | `src/core/economy.ts` |
| 払う（足りなければ不足の案内を出して false） | `pay(cost)` | 同上 |
| 1回遊び終えた | `reportPlay(id, { win, xp })` | `src/core/progress.ts` |
| ミッション・実績の数を進める | `track(key, n)` / `trackMax(key, v)` | 同上 |
| 期間限定オファーを出す | `startOffer(productId, ms)` | 同上 |
| ゲームのセーブ | `gameState(id, init)` | `src/core/store.ts` |

`reportPlay` を呼ぶと、デイリーの「遊ぶ」系ミッション、パス経験値、アカウント経験値、たまに出るキャッシュバックがまとめて進む。

ゲームの中の報酬に ¥（`YEN`）を入れない。ジェムかゲームごとの通貨にする（値打ちはジェム1個 ¥1.6 で換算する）。ゲームの画面に ¥ の値札（`confirmBuy()` の商品ボタン）も置かない。ゲームの画面にいる間の ¥ の受け取り演出とオファーは、`App.tsx` の `outsideGame()` が溜めて、ゲームから出たあとに出す。

画面は `src/ui/kit.tsx` の部品と `src/theme.css` の質感の部品（押して選ぶものは `.tile`、まとまりは `.panel`、表示するだけのものは `.well`）で組み、色は役割の変数（`text-yen`・`bg-surface` などのクラス、CSS なら `var(--ui-*)`）で書く。決まりは `docs/handoff.md` の「画面の作り」。ゲームの中だけで使う色（パズルの難しさの色など）は `src/style.css` の `[data-theme="<テーマ>"]` に置く。`.game-shell` に置くと、ゲームの画面の外に描くモーダルや遊んでいる最中の画面から見えない。

遊んでいる最中の画面（盤面・戦闘など）の根元の要素には `in-play` のクラスを付ける。設定で「遊んでいる最中」に選んだフォントがそこに当たる。キャンバスに文字を描くときは、`ctx.font` のファミリーを `getComputedStyle(ctx.canvas).fontFamily` から取る。

ゲームの中のモーダルは、閉じてよいかで開き方を分ける。コンティニューのように選ぶまで閉じてはいけないものは `openModal(..., { dismissable: false })` で開き、`Sheet` に `closable={false}` を付ける（`src/ui/modal.tsx` の `openModal` のコメント）。

## 商品を足す

`src/content/shop.ts` の `PRODUCT_SPECS` に書いて `npm run gen -- economy` を回す。

```ts
{
  id: "puzzle.mega", name: "メガブースター箱", kind: "bundle", section: "パズル", game: "puzzle",
  price: 980, limit: { n: 1, per: "week" }, tag: "週1回", icon: "🧰", hue: 330,
  // ハンマー5個を必ず入れ、お得度が6倍になるまで残りを重みどおりに足す
  auto: { ratio: 6, must: [r(PZ.hammer, 5)], pool: [{ item: PZ.startPrism, w: 1 }, { item: PZ.coin, w: 2 }] },
}
```

期間限定オファーにするときは `kind: "offer"` にして、ゲームの中から `startOffer(id, ms)` で出す。画面に出るのはゲームから出たあと。

## 菓子店の系統・イベントを増やす

- 系統と段：`src/games/merge/data.ts` の `CORE.chains`（工房）と `EVENTS` の `chains`。段の絵文字と名前を並べるだけで、見た目の珍しさ（★1〜5）と売値は `npm run gen -- merge` が段の数から決める。系統の ID はセーブの盤面に入るので変えない
- 生成器：`gens`。`at` は盤面のマスの番号（左上から横に数える）、`unlock` は使えるようになる工房レベル
- 注文の難しさ：`bands`。工房は工房レベル、イベントは届けた注文の数で帯を選ぶ
- イベント：`EVENTS` に足すと、週の番号の順に回る。足すと、それより後の週のテーマの並びが変わる。節目の報酬は `MILESTONE_REWARDS`、最後の節目に届く日は `EVENT_TARGET_DAYS`
- スタミナ・値段・報酬の量：`STAMINA`・`GEN_LEVELS`・`COINS_PER_VALUE`・`PLAY_VALUE` など

作り直したら `npm run gen -- merge` で節目のポイントを測り直し、`npm run balance -- merge` で、スタミナ100で届けられる注文の数、1日のひと仕事の回数、イベントの最後の節目に届く日を確かめる。

## パズルのステージを増やす

`tools/gen.ts` の `PUZZLE_STAGES` を増やして `npm run gen -- puzzle` を回す。種（`PUZZLE_SEED`）が同じなら、既存のステージは変わらない。狙いのクリア率は `src/games/puzzle/gen.ts` の `targetRate`。

## アルカナのキャラ・章・強化を増やす

- キャラの人数：`src/games/rpg/gen.ts` の `genHeroes` の `counts`。ID は `h_属性_レア度_番号` なので、増やしても既存のキャラの ID は変わらない
- 章の景色：`CHAPTERS` に足す。ステージは番号から作るので、章を足すと11章より後の景色の並びが変わる（ステージ番号と倒した記録は変わらない）。勝率の狙いは `STAGE_TARGET`
- 敵の伸び方・ゴールド・レベルの値段：`src/games/rpg/data.ts` の `LEVEL`・`LEVEL_COST`・`stageScale`・`KILL_GOLD`
- 転生の強化：`ASC_UPGRADES` に足し、効き目を `logic.ts` と `bot.ts` に書く

作り直したら `npm run gen -- rpg` で敵の強さの調整を測り直し、`npm run balance -- rpg` で、開きっぱなしと1日4回遊んだときの進み方、転生の時期、属性の得を確かめる。

## サバイバーのステージ・武器

- ステージ：`src/games/survivor/gen.ts` の `THEMES` と `DEFAULT_TUNING`。ボスの HP も `DEFAULT_TUNING.bossHp` にあり、そのステージを越えられるはずの永続強化の段階で30秒ほどで倒せる量にする
- 武器・敵・永続強化：`src/games/survivor/data.ts`。敵の `resist` が攻撃の種類ごとのダメージ倍率

武器や敵を変えたら `npm run balance -- survivor` で、永続強化の段階ごとのクリア率と、弱点を突いたときの差を確かめる。

## スロットの台を足す・変える

1. `src/games/slots/machines.ts` に台の仕様を書く。`id` は `MachineId` に足し、`MACHINE_SPECS` の末尾に並べる
2. 絵柄の `pays` は1ラインのBETの倍率、`weight` は生成ツールが動かし始める割合。配当が高い絵柄ほど `tier` を上げ、`weight` を下げる。代わりの絵柄・🦪・✉️のような特別な絵柄は `fixed` でリールごとの数を決める（生成ツールは動かさない）
3. `target` に払い戻し率（フリースピン・宝箱を含む全体）と、ふつうの回転で何か当たる確率を書く
4. `npm run gen -- slots` でリールの並びを作り、狙いとの差を見る。届かないときは、配当の表か `weight` か `fixed` を直す。生成ツールは配当の高い絵柄ほど数を少なく保つので、配当が低すぎると狙いの払い戻し率に届かない
5. `npm run balance -- slots` で実測を確かめる。名前を付けずに回してレポートを残す
6. 台の色は `hue`（看板・枠・地）、効果音は `src/games/slots/sound.ts` の `VOICES` に足す
7. 攻略wikiの台のページは、`MACHINES` から自動で増える

毎日の配布・ジェムとの交換・BET・遊んだ回数の区切りは `src/games/slots/rules.ts` にある。配布や区切りを変えたら `npm run balance -- economy slots` で、1日の稼ぎと、配布だけで遊べる量を測り直す。
