// プリズムポップの攻略wikiのページ。数字は生成したステージの表と rules.ts から出す
import { useEffect, useRef } from "preact/hooks";
import stagesData from "../../data/puzzle-stages.json";
import shopData from "../../data/shop.json";
import { vipPerks, VIP_THRESHOLDS } from "../../content/common";
import { GEM, item } from "../../core/items";
import type { Product } from "../../core/shop";
import { Caution, Contents, H2, H3, InfoBox, ItemText, L, Note, Red, Rewards, Small, Table, num, pct, type GameWiki, type WikiPage } from "../../wiki/parts";
import type { Goal, Special, StageDef } from "./engine";
import { GAME_INFO } from "./info";
import { PUZZLE_ITEMS, PZ } from "./items";
import {
  BASE_LIVES, CONTINUE_GEMS, CONTINUE_MOVES, FIRST_CLEAR_GEMS, LEFT_MOVE_SCORE, LIFE_MS, LIFE_REFILL_GEMS, MILESTONE_EVERY, MILESTONE_GEMS, START_BOOSTERS,
  THREE_STAR_REWARDS, TIER_NAME, TOOL_GEMS, stageCoins, stageRewards,
} from "./rules";
import { drawCrate, drawIce, tileSprite } from "./tiles";

const STAGES = stagesData as StageDef[];
const PRODUCTS = (shopData.products as Product[]).filter((p) => p.game === "puzzle");
const G = GAME_INFO.name;
const P = {
  top: G,
  rules: `${G}/基本ルール`,
  special: `${G}/スペシャルタイル`,
  tools: `${G}/道具とブースター`,
  list: `${G}/ステージ一覧`,
  stage: (id: number) => `${G}/ステージ${id}`,
};

/** タイルの色の呼び名。tiles.ts の TILE_HUES と形の並び（丸・四角・星・三角・六角・ひし形）に合わせる */
const COLOR_NAMES = ["赤の丸", "橙の四角", "黄の星", "緑の三角", "青の六角", "紫のひし形"];

const spriteCache = new Map<string, string>();
function TileImg({ color, special = "none", size = 22 }: { color: number; special?: Special; size?: number }) {
  const k = `${color}:${special}:${size}`;
  let url = spriteCache.get(k);
  if (!url) {
    url = tileSprite(color, special, size * 2).toDataURL();
    spriteCache.set(k, url);
  }
  return <img class="wk-icon" src={url} width={size} height={size} alt={COLOR_NAMES[color]} />;
}

function GoalText({ g }: { g: Goal }) {
  if (g.kind === "score") return <span>スコア {num(g.n)}</span>;
  if (g.kind === "ice") return <span>🧊氷 {g.n}</span>;
  if (g.kind === "crate") return <span>📦箱 {g.n}</span>;
  return (
    <span>
      <TileImg color={g.color!} size={16} />
      {COLOR_NAMES[g.color!]} {g.n}
    </span>
  );
}

const Goals = ({ s }: { s: StageDef }) => (
  <>
    {s.goals.map((g, i) => (
      <>
        {i > 0 && "／"}
        <GoalText g={g} />
      </>
    ))}
  </>
);

/** 盤面の形。穴は描かず、氷と箱はゲームと同じ絵で描く */
function BoardMap({ s, cell = 28 }: { s: StageDef; cell?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = s.w * cell * dpr;
    c.height = s.h * cell * dpr;
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);
    const ice = new Map(s.ice.map(([x, y, n]) => [`${x},${y}`, n]));
    const crate = new Map(s.crates.map(([x, y, n]) => [`${x},${y}`, n]));
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        if (s.mask[y]?.[x] === ".") continue;
        ctx.fillStyle = (x + y) % 2 ? "#d9e2ec" : "#e8eef4";
        ctx.fillRect(x * cell, y * cell, cell, cell);
        const i = ice.get(`${x},${y}`);
        if (i) drawIce(ctx, x * cell, y * cell, cell, i);
        const k = crate.get(`${x},${y}`);
        if (k) drawCrate(ctx, x * cell, y * cell, cell, k);
      }
    }
  }, [s.id]);
  return <canvas ref={ref} class="wk-board" style={{ width: `${s.w * cell}px`, height: `${s.h * cell}px` }} />;
}

// ---- ページ ----

function Top() {
  const hard = [...STAGES].filter((s) => s.botRate !== undefined).sort((a, b) => a.botRate! - b.botRate!).slice(0, 5);
  return (
    <>
      <InfoBox
        title={`${GAME_INFO.icon} ${G}`}
        rows={[
          ["ジャンル", `マッチ3パズル（${GAME_INFO.genre}）`],
          ["ステージ数", `${STAGES.length}`],
          ["ゲームの通貨", <ItemText r={{ item: PZ.coin, n: 1 }} />],
        ]}
      />
      <p>{GAME_INFO.tagline}。同じ色のタイルを3つ以上そろえて消し、手数のうちに目標を達成するとクリアです。</p>
      <Contents />
      <H2>ページ</H2>
      <ul class="list1">
        <li>
          <L to={P.rules} />：ライフ・★・報酬・手数切れ
        </li>
        <li>
          <L to={P.special} />：ライン・ボム・プリズムの作り方と組み合わせ技
        </li>
        <li>
          <L to={P.tools} />：ハンマー・シャッフル・開始ブースターの値段
        </li>
        <li>
          <L to={P.list} />：全{STAGES.length}ステージの目標と手数
        </li>
      </ul>
      <H2>難所</H2>
      <p>
        ボット（ステージを作るときに100回遊ばせたプログラム）のクリア率が低いステージです。ブースターを用意してから挑みましょう
        <Note>ボットはブースターや道具を使いません。人はブースターを使えるので、実際のクリア率はもっと高くなります</Note>。
      </p>
      <Table
        head={["ステージ", "難しさ", "目標", "手数", "ボットのクリア率"]}
        rows={hard.map((s) => [<L to={P.stage(s.id)}>ステージ{s.id}</L>, TIER_NAME[s.tier], <Goals s={s} />, s.moves, <Red>{pct(s.botRate)}</Red>])}
        align={["l", "c", "l", "r", "r"]}
      />
    </>
  );
}

function Rules() {
  const vipLife = VIP_THRESHOLDS.findIndex((_, lv) => vipPerks(lv).puzzleLives > 0);
  return (
    <>
      <Contents />
      <H2>ライフ</H2>
      <ul class="list1">
        <li>
          ライフは最大{BASE_LIVES}（VIP{vipLife}から +{vipPerks(vipLife).puzzleLives}）。{LIFE_MS / 60_000}分で1回復します
        </li>
        <li>
          ステージを始めると1減り、<b>クリアすると戻ってきます</b>。失敗したときだけ減るということです
        </li>
        <li>
          ライフが無いときは 💎{LIFE_REFILL_GEMS} か <ItemText r={{ item: "acct:drink", n: 1 }} /> で全回復できます。
          <ItemText r={{ item: PZ.inf30, n: 1 }} /> を使うと30分間ライフが減りません
        </li>
      </ul>
      <H2>★の数</H2>
      <p>
        目標を達成すれば★1。スコアがステージごとの基準を超えると★2・★3になります（基準は<L to={P.list}>ステージ一覧</L>）。クリアしたときに残った手数は1手 {num(LEFT_MOVE_SCORE)}点に変わるので、早くクリアするほど★が増えやすくなります。
      </p>
      <H2>クリアの報酬</H2>
      <Table
        head={["もらえるとき", "報酬"]}
        rows={[
          [
            "クリアするたび",
            <>
              パズルコイン。★が多いほど、先のステージほど多い（ステージ1の★1で {stageCoins(STAGES[0], 1)}、ステージ{STAGES.length}の★3で {stageCoins(STAGES[STAGES.length - 1], 3)}）
            </>,
          ],
          ...(["normal", "hard", "super"] as const).map((t) => [`${TIER_NAME[t]}のステージを初めてクリア`, <ItemText r={{ item: GEM, n: FIRST_CLEAR_GEMS[t] }} />]),
          [`${MILESTONE_EVERY}の倍数のステージを初めてクリア`, <>さらに <ItemText r={{ item: GEM, n: MILESTONE_GEMS }} /></>],
          ["初めて★3を取った", <Rewards list={THREE_STAR_REWARDS} />],
        ]}
      />
      <p>
        <Small>
          例：ステージ{STAGES[9]?.id ?? 10}を初めて★3でクリアすると <Rewards list={stageRewards(STAGES[9], 3, true, 0)} />
        </Small>
      </p>
      <H2>手数切れ（コンティニュー）</H2>
      <p>
        手数が無くなったときに、<b>+{CONTINUE_MOVES}手</b>して続けられます。値段は1回ごとに上がります。
        <ItemText r={{ item: PZ.moves5, n: 1 }} /> を持っていればそちらを使います。
      </p>
      <Table head={["回数", "値段"]} rows={CONTINUE_GEMS.map((g, i) => [i === CONTINUE_GEMS.length - 1 ? `${i + 1}回目以降` : `${i + 1}回目`, `💎${g}`])} align={["c", "r"]} />
      <p>目標まであと少しのときは「あと少し！」と出ます。ここで続けるかどうかが勝負どころ。</p>
      <H2>ステージの難しさ</H2>
      <ul class="list1">
        {(["hard", "super"] as const).map((t) => (
          <li>
            {TIER_NAME[t]}：ステージ{" "}
            {STAGES.filter((x) => x.tier === t)
              .slice(0, 4)
              .map((x) => x.id)
              .join("・")}
            …{t === "super" && "（マップに💀）"}
          </li>
        ))}
        <li>
          氷はステージ{STAGES.find((x) => x.ice.length)?.id}から、箱はステージ{STAGES.find((x) => x.crates.length)?.id}から出てきます
        </li>
      </ul>
    </>
  );
}

const SPECIALS: { sp: Special; name: string; make: string; effect: string }[] = [
  { sp: "lineH", name: "ライン（横）", make: "横に4つそろえる", effect: "横1列を消す" },
  { sp: "lineV", name: "ライン（縦）", make: "縦に4つそろえる", effect: "縦1列を消す" },
  { sp: "bomb", name: "ボム", make: "L字・T字にそろえる（縦と横に3つずつ）", effect: "まわり3×3を消す" },
  { sp: "prism", name: "プリズム", make: "縦か横に5つそろえる", effect: "盤面でいちばん多い色をすべて消す" },
];

const COMBOS: [Special, Special, string][] = [
  ["lineH", "lineV", "縦横1列ずつ（十字）を消す"],
  ["lineH", "bomb", "縦横3列ずつ（太い十字）を消す"],
  ["bomb", "bomb", "まわり5×5を消す"],
  ["prism", "none", "入れ替えた色をすべて消す"],
  ["prism", "lineH", "入れ替えた色のタイルをすべてラインに変えてから消す"],
  ["prism", "bomb", "入れ替えた色のタイルをすべてボムに変えてから消す"],
  ["prism", "prism", "盤面のタイルをすべて消す"],
];

function Specials() {
  return (
    <>
      <p>4つ以上そろえると、消えたところにスペシャルタイルができます。</p>
      <Contents />
      <H2>作り方と効果</H2>
      <Table
        head={["", "名前", "作り方", "効果"]}
        rows={SPECIALS.map((x) => [<TileImg color={4} special={x.sp} size={32} />, <b>{x.name}</b>, x.make, x.effect])}
        align={["c", "l", "l", "l"]}
      />
      <p>入れ替えた場所にできるので、どこにできるかは狙えます。</p>
      <H2>組み合わせ技</H2>
      <p>スペシャルタイルどうしを入れ替えると、組み合わせ技になります。プリズムは普通のタイルと入れ替えても発動します。</p>
      <Table
        head={["組み合わせ", "効果"]}
        rows={COMBOS.map(([a, b, eff]) => [
          <>
            <TileImg color={4} special={a} size={28} /> ＋ {b === "none" ? <TileImg color={1} size={28} /> : <TileImg color={1} special={b} size={28} />}
          </>,
          eff,
        ])}
      />
      <Caution>
        プリズム＋プリズムは盤面全部が消えるいちばん強い技。氷や箱が多いステージで狙う価値があります
      </Caution>
      <H2>連鎖</H2>
      <p>消えたあとに落ちてきたタイルがそろうと連鎖になり、1つ消すごとの点が連鎖の数だけ増えます。</p>
    </>
  );
}

function Tools() {
  return (
    <>
      <Contents />
      <H2>遊んでいる最中の道具</H2>
      <p>盤面の下のボタンで使います。持っていないときはジェムで使えます。</p>
      <Table
        head={["道具", "効果", "持っていないとき"]}
        rows={[PZ.hammer, PZ.shuffle, PZ.moves5].map((id) => [<ItemText r={{ item: id, n: 1 }} />, item(id).desc, `💎${TOOL_GEMS[id]}`])}
        align={["l", "l", "r"]}
      />
      <H2>開始ブースター</H2>
      <p>ステージを始める前に選ぶと、盤面にスペシャルタイルを置いた状態で始まります。持っていないときはパズルコインで買えます。</p>
      <Table
        head={["ブースター", "効果", "持っていないとき"]}
        rows={START_BOOSTERS.map((b) => [<ItemText r={{ item: b.item, n: 1 }} />, item(b.item).desc, `🪙${num(b.coins)}`])}
        align={["l", "l", "r"]}
      />
      <H2>アイテムの値打ち</H2>
      <Table head={["アイテム", "値打ち"]} rows={PUZZLE_ITEMS.map((d) => [<ItemText r={{ item: d.id, n: 1 }} />, `¥${d.yen}`])} align={["l", "r"]} />
      <H2>ショップの商品</H2>
      <ul class="list1">
        {PRODUCTS.map((p) => (
          <li>
            <L to="共通/ショップ" hash={p.section}>{`${p.icon} ${p.name}`}</L>（¥{num(p.price)}）：<Rewards list={p.contents} />
          </li>
        ))}
      </ul>
    </>
  );
}

function StageList() {
  return (
    <>
      <p>
        全{STAGES.length}ステージ。見出しを押すと並べ替えられます。ボットのクリア率はブースターなしで100回遊ばせた値です。
      </p>
      <Table
        head={["#", "難しさ", "大きさ", "色", "手数", "目標", "★2", "★3", "ボット"]}
        rows={STAGES.map((s) => [
          <L to={P.stage(s.id)}>{s.id}</L>,
          s.tier === "normal" ? TIER_NAME[s.tier] : <Red>{TIER_NAME[s.tier]}</Red>,
          `${s.w}×${s.h}`,
          s.colors,
          s.moves,
          <Goals s={s} />,
          num(s.stars[1]),
          num(s.stars[2]),
          pct(s.botRate),
        ])}
        sort={STAGES.map((s) => [s.id, s.tier, s.w * s.h, s.colors, s.moves, s.goals.map((g) => g.kind).join(), s.stars[1], s.stars[2], s.botRate ?? 0])}
        align={["c", "c", "c", "c", "r", "l", "r", "r", "r"]}
      />
    </>
  );
}

function hint(s: StageDef): string {
  const r = s.botRate ?? 1;
  const kinds = new Set(s.goals.map((g) => g.kind));
  const tips: string[] = [];
  if (r < 0.3) tips.push("ボットでもほとんどクリアできない難所。開始ブースターを2つ以上つけて挑みたい");
  else if (r < 0.55) tips.push("2回に1回は失敗するくらいの難しさ。手数切れのコンティニューも考えておこう");
  else if (r >= 0.9) tips.push("ふつうに遊べばクリアできるステージ。★3を狙おう");
  if (kinds.has("ice")) tips.push("氷はその上のタイルを消すと1枚ずつ割れる。端の氷はラインで狙うと早い");
  if (kinds.has("crate")) tips.push("箱は隣でタイルを消すか、スペシャルタイルの効果で壊れる。箱の裏にもタイルは落ちてくる");
  if (kinds.has("color")) tips.push("色の目標は、プリズムで目標の色を入れ替えると一気に進む");
  if (s.colors >= 6) tips.push("色が6種類あるのでそろいにくい。シャッフルを持っておくと安心");
  return tips.join("。") + "。";
}

function Stage({ s }: { s: StageDef }) {
  const prev = STAGES.find((x) => x.id === s.id - 1);
  const next = STAGES.find((x) => x.id === s.id + 1);
  return (
    <>
      <p class="stage-nav">
        {prev ? <L to={P.stage(prev.id)}>← ステージ{prev.id}</L> : <span />} ｜ <L to={P.list}>ステージ一覧</L> ｜{" "}
        {next ? <L to={P.stage(next.id)}>ステージ{next.id} →</L> : <span />}
      </p>
      <div class="wk-flex">
        <InfoBox
          title={`ステージ${s.id}`}
          rows={[
            ["難しさ", s.tier === "normal" ? TIER_NAME[s.tier] : <Red>{TIER_NAME[s.tier]}</Red>],
            ["目標", <Goals s={s} />],
            ["手数", s.moves],
            ["色の数", s.colors],
            ["★2／★3", `${num(s.stars[1])}点／${num(s.stars[2])}点`],
            ["ボットのクリア率", pct(s.botRate)],
          ]}
        />
        <div>
          <BoardMap s={s} />
          <br />
          <Small>
            盤面の形{s.ice.length ? "・🧊氷" : ""}
            {s.crates.length ? "・📦箱" : ""}
          </Small>
        </div>
      </div>
      <H3>報酬</H3>
      <ul class="list1">
        <li>
          初めて★1でクリア：<Rewards list={stageRewards(s, 1, true, 0)} />
        </li>
        <li>
          初めて★3でクリア：<Rewards list={stageRewards(s, 3, true, 0)} />
        </li>
        <li>2回目からは ★の数に応じてパズルコイン {stageCoins(s, 1)}〜{stageCoins(s, 3)}</li>
      </ul>
      <H3>攻略</H3>
      <p>{hint(s)}</p>
    </>
  );
}

const stagePages: WikiPage[] = STAGES.map((s) => ({ name: P.stage(s.id), body: () => <Stage s={s} /> }));

export const puzzleWiki: GameWiki = {
  id: "puzzle",
  name: G,
  icon: GAME_INFO.icon,
  pages: [
    { name: P.top, body: () => <Top /> },
    { name: P.rules, body: () => <Rules /> },
    { name: P.special, body: () => <Specials /> },
    { name: P.tools, body: () => <Tools /> },
    { name: P.list, body: () => <StageList /> },
    ...stagePages,
  ],
  menu: [P.top, P.rules, P.special, P.tools, P.list],
  sources: [
    { item: PZ.coin, where: "パズルのステージクリア", page: P.rules },
    { item: GEM, where: "パズルのステージの初回クリア", page: P.rules },
    { item: PZ.hammer, where: "パズルで初めて★3", page: P.rules },
  ],
};
