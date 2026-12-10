// ほしくず菓子店の攻略wikiのページ。数字は生成した表（merge.json）と data.ts から出す
import mergeData from "../../data/merge.json";
import shopData from "../../data/shop.json";
import { Emblem } from "../../art/Art";
import { GEM } from "../../core/items";
import type { Product } from "../../core/shop";
import { RESET_HOUR, daysBetween, weekKey } from "../../core/time";
import { Caution, Contents, H2, H3, InfoBox, ItemText, L, Note, Rewards, Small, Table, num, pct, type GameWiki } from "../../wiki/parts";
import { itemSpec } from "./art";
import {
  COINS_PER_VALUE, DISCOVER_GEMS, DRINK_STAMINA, DUST_GEMS, EVENT_EPOCH, EVENT_GEN_TIER2, EVENT_ITEM_COINS, EVENT_PTS_PER_VALUE, EVENT_TARGET_DAYS,
  GEN_LEVELS, LEVEL_STAMINA, NEAR_MIN_TIER, ORDER_GEM_CHANCE, ORDER_SLOTS, PLAY_BONUS_COINS, PLAY_VALUE, STAMINA, levelRewards, orderGems, xpNeed,
} from "./data";
import type { BandRow, ChainRow, EventRow, MergeTables } from "./engine";
import { GAME_INFO } from "./info";
import { EV_BOOST_MIN, EV_STAMINA_PACK, MG, STAMINA_PACK } from "./items";

const T = mergeData as MergeTables;
const PRODUCTS = (shopData.products as Product[]).filter((p) => p.game === "merge");
const G = GAME_INFO.name;
const P = {
  top: G,
  rules: `${G}/基本ルール`,
  chains: `${G}/アイテムの系統`,
  upgrade: `${G}/工房の強化`,
  event: `${G}/イベント`,
};
const CORE_CHAINS = T.core.chains.map((id) => T.chains[id]);

function ItemImg({ chain, t, size = 22 }: { chain: ChainRow; t: number; size?: number }) {
  return (
    <span class="wk-dark nw">
      <Emblem spec={itemSpec(chain, t)} size={size} animate={false} />
      {chain.tiers[t - 1].glyph}
    </span>
  );
}

const itemName = (chain: ChainRow, t: number) => (
  <span class="nw">
    <ItemImg chain={chain} t={t} size={18} /> {chain.tiers[t - 1].name}
  </span>
);

const stars = (n: number) => "★".repeat(n);

function BandTable({ bands, keyName }: { bands: BandRow[]; keyName: string }) {
  const tiers = [...new Set(bands.flatMap((b) => b.tiers.map((x) => x.t)))].sort((a, b) => a - b);
  return (
    <Table
      head={[keyName, ...tiers.map((t) => `${t}段目`), "2品の注文"]}
      rows={bands.map((b, i) => {
        const sum = b.tiers.reduce((a, x) => a + x.w, 0);
        const next = bands[i + 1];
        return [
          next ? `${b.from}〜${next.from - 1}` : `${b.from}〜`,
          ...tiers.map((t) => {
            const w = b.tiers.find((x) => x.t === t)?.w;
            return w ? pct(w / sum) : "-";
          }),
          pct(b.two),
        ];
      })}
      align={["c", ...tiers.map(() => "r" as const), "r"]}
    />
  );
}

// ---- ページ ----

function Top() {
  return (
    <>
      <InfoBox
        title={`${GAME_INFO.icon} ${G}`}
        rows={[
          ["ジャンル", `マージパズル（${GAME_INFO.genre}）`],
          ["盤面", "工房（ずっと続く）と、週替わりのイベント"],
          ["スタミナ", `工房 満タン${STAMINA.core.max}、イベント 満タン${STAMINA.event.max}（別々に回復）`],
          ["ゲームの通貨", <ItemText r={{ item: MG.coin, n: 1 }} />],
        ]}
      />
      <p>
        生成器を押して品を出し、<b>同じ品を2つ重ねると1段上がる</b>マージパズル。お客の注文の品を作って届けると、工房コインと工房の経験値がもらえます。
      </p>
      <p>
        工房とは別に、1週間ごとに替わるイベントの盤面があります。イベントには<b>工房とは別のスタミナ</b>があり、注文を届けて貯めたポイントで節目の報酬を受け取れます。
      </p>
      <Contents />
      <H2>ページ</H2>
      <ul class="list1">
        {[P.rules, P.chains, P.upgrade, P.event].map((p) => (
          <li>
            <L to={p} />
          </li>
        ))}
      </ul>
      <H2>工房の系統</H2>
      <Table
        head={["系統", "生成器", "1段目", "いちばん上"]}
        rows={CORE_CHAINS.map((c) => {
          const g = T.core.gens.find((x) => x.chain === c.id)!;
          return [<L to={P.chains} hash={c.name}>{c.name}</L>, `${g.glyph} ${g.name}${g.unlock > 1 ? `（工房Lv${g.unlock}から）` : ""}`, itemName(c, 1), itemName(c, c.tiers.length)];
        })}
      />
    </>
  );
}

function Rules() {
  const value = (t: number) => 2 ** (t - 1);
  return (
    <>
      <Contents />
      <H2>遊び方</H2>
      <ol class="list1">
        <li>盤面の下の生成器を押すと、スタミナを1使って、近くの空いたマスに1段目の品が出る（ときどき2段目）</li>
        <li>同じ系統・同じ段の品をドラッグで重ねると、1段上の品になる。違う品に重ねると入れ替わる</li>
        <li>上に並ぶ{ORDER_SLOTS}件の注文の品が盤面にそろうと、カードに「わたす」が出る。押すと品を渡して報酬をもらい、次のお客が来る</li>
      </ol>
      <p>
        品を押すと、名前と次の段が下の帯に出ます。そこから<b>売る</b>（工房コインになる）と、<b>ひと押しの粉で1段上げる</b>ができます。盤面が埋まると生成器から品が出ないので、使わない品は売って空けましょう。
      </p>
      <H2>注文</H2>
      <p>
        注文の報酬は、頼まれた品の<b>値打ち</b>（1段目に直した数。n段目は2<sup>n-1</sup>）で決まります。工房では値打ち1つにつき工房コイン{COINS_PER_VALUE}枚と工房の経験値1、{pct(ORDER_GEM_CHANCE)}の注文にはジェム（値打ち×0.6、{orderGems(1)}〜{orderGems(1000)}個）が付きます。イベントでは値打ち1つにつき{EVENT_PTS_PER_VALUE}ポイントです。
      </p>
      <Table
        head={["段", "値打ち", "工房コイン", "イベントのポイント"]}
        rows={[2, 3, 4, 5, 6, 7].map((t) => [`${t}段目`, value(t), num(value(t) * COINS_PER_VALUE), num(value(t) * EVENT_PTS_PER_VALUE)])}
        align={["c", "r", "r", "r"]}
      />
      <H3>頼まれる段</H3>
      <p>工房では工房レベルが上がるほど、上の段の品を頼まれるようになります。</p>
      <BandTable bands={T.core.bands} keyName="工房レベル" />
      <H3>あと1段</H3>
      <p>
        注文の品が1つだけ足りず、その1段下の品が盤面にあると、カードに「あと1段！」が出ます（足りない品が{NEAR_MIN_TIER}段目から上のときと、スタミナが切れたとき）。押すと、ひと押しの粉（無ければ💎{DUST_GEMS}）でその品を1段上げられます。
      </p>
      <H2>スタミナ</H2>
      <Table
        head={["", "満タン", "回復", "ジェムで回復", "アイテム"]}
        rows={[
          ["工房", STAMINA.core.max, `${STAMINA.core.ms / 60000}分で1`, `+${STAMINA.core.refill}：💎${STAMINA.core.gems.join("→")}`, <>
            <ItemText r={{ item: MG.stamina, n: 1 }} /> +{STAMINA_PACK}、<ItemText r={{ item: "acct:drink", n: 1 }} /> +{DRINK_STAMINA}
          </>],
          ["イベント", STAMINA.event.max, `${STAMINA.event.ms / 60000}分で1`, `+${STAMINA.event.refill}：💎${STAMINA.event.gems.join("→")}`, <>
            <ItemText r={{ item: MG.evStamina, n: 1 }} /> +{EV_STAMINA_PACK}
          </>],
        ]}
        align={["c", "r", "l", "l", "l"]}
      />
      <p>
        <Small>ジェムでの回復は、その日に使うたびに値段が上がり、朝{RESET_HOUR}時に戻ります。回復やアイテムでは満タンを超えて貯められます（超えている間は時間では回復しません）。</Small>
      </p>
      <H2>ひと仕事</H2>
      <p>
        届けた注文の値打ちが{PLAY_VALUE}貯まるごとに「ひと仕事」が終わり、工房コイン{PLAY_BONUS_COINS}枚のおまけが出ます。ひと仕事1回が、ほかのゲームの1プレイと同じ扱いです（遊んだ回数のミッション、パスとアカウントの経験値、ラッキーボーナス）。
        <Note>工房とイベントのどちらで届けても同じゲージが進みます。</Note>
      </p>
      <H2>工房レベル</H2>
      <p>
        工房の注文の値打ちが経験値になります。レベルが上がると、スタミナが{LEVEL_STAMINA}戻り（満タンを超えてもよい）、次の報酬がもらえます。
      </p>
      <Table
        head={["レベル", "次までの経験値", "上がったときの報酬"]}
        rows={[2, 3, 4, 5, 6, 10, 15, 20].map((lv) => [lv, xpNeed(lv), <Rewards list={levelRewards(lv)} />])}
        align={["c", "r", "l"]}
      />
      <H2>はじめて作った品</H2>
      <p>系統ごとに、はじめてその段の品を作るとジェムがもらえます。</p>
      <Table head={["段", ...DISCOVER_GEMS.slice(2).map((_, i) => `${i + 2}`)]} rows={[["💎", ...DISCOVER_GEMS.slice(2).map((g) => g)]]} align={["c", ...DISCOVER_GEMS.slice(2).map(() => "r" as const)]} />
    </>
  );
}

function ChainTable({ c }: { c: ChainRow }) {
  return (
    <Table
      head={["段", "品", "見た目", "1段目から作るのに要る数", "売値"]}
      rows={c.tiers.map((t, i) => [i + 1, itemName(c, i + 1), stars(t.rarity), num(2 ** i), <ItemText r={{ item: MG.coin, n: t.sell }} />])}
      align={["c", "l", "c", "r", "r"]}
    />
  );
}

function Chains() {
  return (
    <>
      <p>
        品の絵は、段が上がるほど複雑な図形の台座に載ります。見た目の★4から光り、★5は動いて色が回ります。
      </p>
      <Contents />
      <H2>工房</H2>
      {CORE_CHAINS.map((c) => (
        <>
          <H3>{c.name}</H3>
          <ChainTable c={c} />
        </>
      ))}
      <H2>イベント</H2>
      {T.events.flatMap((ev) =>
        ev.chains.map((id) => (
          <>
            <H3>{T.chains[id].name}</H3>
            <p>
              <Small>
                {ev.icon} {ev.name}
              </Small>
            </p>
            <ChainTable c={T.chains[id]} />
          </>
        )),
      )}
    </>
  );
}

function Upgrade() {
  const total = GEN_LEVELS.reduce((a, g) => a + g.cost, 0);
  return (
    <>
      <p>
        工房の生成器は、工房コインで強化できます。強化すると、押したときに2段目の品が出る確率が上がり、同じスタミナで作れる品が増えます。イベントの生成器は強化できず、いつも{pct(EVENT_GEN_TIER2)}で2段目が出ます。
      </p>
      <Contents />
      <H2>生成器</H2>
      <Table head={["生成器", "系統", "使えるようになる"]} rows={T.core.gens.map((g) => [`${g.glyph} ${g.name}`, T.chains[g.chain].name, g.unlock > 1 ? `工房Lv${g.unlock}` : "最初から"])} />
      <H2>強化の段階</H2>
      <Table
        head={["レベル", "2段目が出る確率", "上げるのに要る工房コイン"]}
        rows={GEN_LEVELS.map((g, i) => [`Lv${i + 1}`, pct(g.tier2), i === 0 ? "-" : num(g.cost)])}
        align={["c", "r", "r"]}
        foot={["合計", "", num(total)]}
      />
      <p>生成器1つを最大にするのに工房コイン{num(total)}、3つで{num(total * 3)}です。</p>
    </>
  );
}

/** これから数週のイベントの予定。週の番号で EVENTS を順に回す（state.ts の eventOfWeek と同じ決め方） */
function schedule(n: number): { start: Date; ev: EventRow }[] {
  const out: { start: Date; ev: EventRow }[] = [];
  const base = daysBetween(EVENT_EPOCH, weekKey());
  const [y, m, d] = EVENT_EPOCH.split("-").map(Number);
  for (let k = 0; k < n; k++) {
    const days = base + k * 7;
    const idx = Math.floor(days / 7);
    out.push({ start: new Date(y, m - 1, d + days, RESET_HOUR), ev: T.events[((idx % T.events.length) + T.events.length) % T.events.length] });
  }
  return out;
}

const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

function Event() {
  return (
    <>
      <p>
        イベントは毎週月曜の朝{RESET_HOUR}時から1週間。{T.events.length}つのテーマを順に回します。イベントの盤面は工房とは別で、系統・生成器・スタミナもイベントだけのものです。
      </p>
      <Contents />
      <H2>予定</H2>
      <Table head={["期間", "イベント"]} rows={schedule(6).map(({ start, ev }) => [`${md(start)}〜${md(new Date(start.getTime() + 7 * 86400_000))}`, `${ev.icon} ${ev.name}`])} />
      <H2>ポイントと節目</H2>
      <p>
        イベントの注文を届けると、値打ち×{EVENT_PTS_PER_VALUE}のポイントが貯まります。<ItemText r={{ item: MG.evBoost, n: 1 }} />を使うと{EV_BOOST_MIN}分間ポイントが2倍です。節目の報酬には、工房で使えるものも入っています。
      </p>
      <p>
        <Small>
          最後の節目は、毎日4回スタミナを使い切ると{EVENT_TARGET_DAYS}日目ごろに届くポイントにしてあります。
        </Small>
      </p>
      {T.events.map((ev) => (
        <>
          <H3>
            {ev.icon} {ev.name}
          </H3>
          <p>
            生成器：{ev.gens.map((g) => `${g.glyph} ${g.name}（${T.chains[g.chain].name}）`).join("、")}
          </p>
          <Table head={["節目", "ポイント", "報酬"]} rows={ev.milestones.map((m, i) => [i + 1, num(m.pts), <Rewards list={m.rewards} />])} align={["c", "r", "l"]} />
        </>
      ))}
      <H2>イベントが終わったとき</H2>
      <Caution>
        イベントが終わると盤面は片付けられます。次に菓子店を開いたときに、次のものを渡します。
      </Caution>
      <ul class="list1">
        <li>ポイントが届いていて受け取っていない節目の報酬</li>
        <li>残ったイベントのスタミナ → 同じ数だけ工房のスタミナに足す（ジェムで回復した分も無駄になりません）</li>
        <li>盤面に残った品 → 値打ち1つにつき工房コイン{EVENT_ITEM_COINS}枚</li>
      </ul>
      <p>
        <ItemText r={{ item: MG.evStamina, n: 1 }} />と<ItemText r={{ item: MG.evBoost, n: 1 }} />は、次のイベントでもそのまま使えます。
      </p>
      <H2>ショップの商品</H2>
      <Table
        head={["商品", "値段", "中身", "お得度"]}
        rows={PRODUCTS.map((p) => [p.name, `¥${num(p.price)}`, <Rewards list={p.contents} />, `${num(p.ratio * 100)}%`])}
        align={["l", "r", "l", "r"]}
      />
    </>
  );
}

export const mergeWiki: GameWiki = {
  id: "merge",
  name: G,
  icon: GAME_INFO.icon,
  pages: [
    { name: P.top, body: () => <Top /> },
    { name: P.rules, body: () => <Rules /> },
    { name: P.chains, body: () => <Chains /> },
    { name: P.upgrade, body: () => <Upgrade /> },
    { name: P.event, body: () => <Event /> },
  ],
  menu: [P.top, P.rules, P.chains, P.upgrade, P.event],
  sources: [
    { item: MG.coin, where: "菓子店の注文・ひと仕事・品を売る", page: P.rules },
    { item: GEM, where: "菓子店の注文（ときどき）・はじめて作った品・工房レベル", page: P.rules },
    ...[...new Set(T.events.flatMap((e) => e.milestones.flatMap((m) => m.rewards.map((r) => r.item))))].map((id) => ({ item: id, where: "菓子店のイベントの節目", page: P.event })),
  ],
};

