// スロットパレードの攻略wikiのページ。数字は生成したリールの表（table.ts）と rules.ts・machines.ts から出す
import shopData from "../../data/shop.json";
import { GEM } from "../../core/items";
import type { Product } from "../../core/shop";
import { Caution, Contents, H2, H3, InfoBox, ItemText, L, Note, Red, Rewards, Small, Table, num, pct, type GameWiki, type WikiPage } from "../../wiki/parts";
import { spinCost, type Machine } from "./engine";
import { GAME_INFO } from "./info";
import { SL } from "./items";
import { missions } from "./missions";
import { AUTO_COUNTS, AUTO_LOSS_LIMITS, AUTO_WIN_STOPS, BETS, BIG_WIN, DAILY_MEDALS, EXCHANGES, MEGA_WIN, OFFER_ID, PLAY_SPINS } from "./rules";
import { Sym } from "./SymArt";
import { MACHINES } from "./table";

const PRODUCTS = (shopData.products as Product[]).filter((p) => p.game === "slots");
const G = GAME_INFO.name;
const P = {
  top: G,
  rules: `${G}/基本ルール`,
  machine: (m: Machine) => `${G}/${m.name}`,
};

const kindName = { normal: "", wild: "ほかの絵柄の代わり", scatter: "どこに出ても数える", letter: "物語を進める" } as const;
const med = (n: number) => <ItemText r={{ item: SL.medal, n }} />;

function Top() {
  return (
    <>
      <InfoBox
        title={`${GAME_INFO.icon} ${G}`}
        rows={[
          ["ジャンル", `スロット（${GAME_INFO.genre}）`],
          ["台の数", `${MACHINES.length}`],
          ["ゲームの通貨", <ItemText r={{ item: SL.medal, n: 1 }} />],
        ]}
      />
      <p>{GAME_INFO.tagline}。ゲームの中で賭けるのはスロットメダルだけで、ウォレット残高（¥）は使いません。</p>
      <Contents />
      <H2>台の一覧</H2>
      <Table
        head={["台", "荒さ", "払い戻し率", "当たる確率", "1回のメダル"]}
        rows={MACHINES.map((m) => [
          <b>
            <L to={P.machine(m)} />
          </b>,
          m.vol,
          pct(m.stats.rtp, 1),
          pct(m.stats.hit, 0),
          `${spinCost(m, BETS[0])}〜${spinCost(m, BETS[BETS.length - 1])}枚`,
        ])}
        align={["l", "c", "r", "r", "r"]}
      />
      <p>
        <Small>払い戻し率は、使ったメダルに対して戻ってくるメダルの割合です。100%より低いので、長く回すほどメダルは少しずつ減ります。</Small>
      </p>
      <H2>どの台を回す？</H2>
      <ul class="list1">
        {MACHINES.map((m) => (
          <li>
            <L to={P.machine(m)} />：{m.vol === "低" ? "メダルが減りにくく、配布のメダルで長く遊べる。ミッションの「まわす」を進めるのに向く" : m.vol === "高" ? "ふだんはなかなか当たらないが、フリースピンで一気に増える。メダルに余裕があるときの勝負台" : "当たりは中くらい。回すほど物語が進み、1周目は章ごとにジェムがもらえる"}
          </li>
        ))}
      </ul>
      <H2>ページ</H2>
      <ul class="list1">
        <li>
          <L to={P.rules} />：メダルの入手・BET・オート・遊んだ回数の数え方
        </li>
        {MACHINES.map((m) => (
          <li>
            <L to={P.machine(m)} />：配当表・ペイライン・ボーナス・リールの並び
          </li>
        ))}
      </ul>
    </>
  );
}

function Rules() {
  const offer = (shopData.products as Product[]).find((p) => p.id === OFFER_ID);
  const daily = missions.filter((x) => x.period === "daily");
  return (
    <>
      <Contents />
      <H2>メダルの手に入れ方</H2>
      <ul class="list1">
        <li>
          <b>毎日の配布</b>：ロビーで1日1回 {med(DAILY_MEDALS)} を受け取れます（朝5時に切り替わり）。メダルが尽きても、次の日にはまた遊べます
        </li>
        <li>
          <b>ジェムとの交換</b>：{EXCHANGES.map((x) => `💎${x.gems}→${num(x.medals)}枚`).join("・")}。まとめて交換するほどおまけが付きます
        </li>
        <li>
          <b>ミッション</b>：{daily.filter((x) => x.rewards.some((r) => r.item === SL.medal)).map((x) => x.label).join("・")} など
        </li>
        <li>
          <b>ショップ</b>：{PRODUCTS.filter((p) => p.kind !== "offer").map((p) => p.name).join("・")}（
          <L to="共通/ショップ" hash="スロット">ショップ</L>）
        </li>
      </ul>
      <H2>BETとライン</H2>
      <p>
        1回に使うメダルは「ラインの数 × BET」です。BETは {BETS.map((b) => `×${b}`).join("・")} から選べ、配当もBETに比例します。払い戻し率と当たる確率はBETで変わりません。
      </p>
      <Table
        head={["台", "ライン", ...BETS.map((b) => `BET×${b}`)]}
        rows={MACHINES.map((m) => [<L to={P.machine(m)} />, `${m.lines.length}本`, ...BETS.map((b) => `${spinCost(m, b)}枚`)])}
        align={["l", "c", "r", "r", "r"]}
      />
      <H2>当たりの演出</H2>
      <ul class="list1">
        <li>1回で戻ったメダルがBETの{BIG_WIN}倍以上で「BIG WIN!」、{MEGA_WIN}倍以上で「MEGA WIN!!」</li>
        <li>リールは抽選した位置にそのまま止まります。止まった位置の上下に見える絵柄も、実際のリールの並びです（リールの並びは各台のページ）</li>
      </ul>
      <H2>オート</H2>
      <p>
        回数（{AUTO_COUNTS.map((n) => `${n}回`).join("・")}）と止める条件を決めて始めます。回している間も「オートを止める」でいつでも止められます。
      </p>
      <ul class="list1">
        <li>メダルがこれだけ減ったら止める：{AUTO_LOSS_LIMITS.map((n) => (n ? `${num(n)}枚` : "なし")).join("・")}</li>
        <li>1回でBETのこの倍数以上当たったら止める：{AUTO_WIN_STOPS.map((n) => (n ? `${n}倍` : "なし")).join("・")}</li>
        <li>フリースピン・章の宝箱で止めるかどうか</li>
      </ul>
      <p>台の画面には、その台に座ってから使ったメダル・戻ったメダル・収支がいつも出ています。</p>
      <H2>遊んだ回数の数え方</H2>
      <p>
        メダルを使って{PLAY_SPINS}回まわすごとに、1回遊んだことになります
        <Note>フリースピンは回数に入りません。フリースピンの途中では区切らず、終わってから数えます</Note>
        。デイリーの「遊ぶ」系ミッション・パス経験値・アカウント経験値・ラッキーボーナスは、ここで進みます。台を替えても回数は引き継がれます。
      </p>
      {offer && (
        <>
          <H2>メダルが足りなくなったら</H2>
          <p>
            1回に使うメダルが足りないと、BETを下げる・ジェムと交換する、を選べます。このとき「{offer.name}」（¥{num(offer.price)}・<Rewards list={offer.contents} />）が{offer.tag}で出ます。オファーはゲームから出たあとに表示されます。
          </p>
        </>
      )}
    </>
  );
}

function PayTable({ m }: { m: Machine }) {
  const runs = m.reels === 3 ? [2, 3] : [3, 4, 5];
  const normals = m.symbols.map((s, i) => ({ s, i })).filter((x) => x.s.kind === "normal").reverse();
  return (
    <Table
      head={["", "絵柄", ...runs.map((n) => `${n}つ`)]}
      rows={normals.map(({ s, i }) => [<Sym m={m} s={i} size={32} />, s.name, ...runs.map((n) => (s.pays?.[n] ? `${num(s.pays[n])}枚` : "-"))])}
      align={["c", "l", "r", "r", "r"]}
    />
  );
}

function LineTable({ m }: { m: Machine }) {
  return (
    <Table
      head={["ライン", ...Array.from({ length: m.reels }, (_, r) => `${r + 1}本目`)]}
      rows={m.lines.map((l, k) => [k + 1, ...l.map((row) => ["上", "中", "下"][row])])}
      align={["c", ...m.lines[0].map(() => "c" as const)]}
    />
  );
}

function StripTable({ m }: { m: Machine }) {
  const L = m.strips[0].length;
  return (
    <Table
      head={["位置", ...m.strips.map((_, r) => `${r + 1}本目`)]}
      rows={Array.from({ length: L }, (_, k) => [k + 1, ...m.strips.map((s) => (s[k] !== undefined ? <Sym m={m} s={s[k]} size={22} /> : "-"))])}
      align={["c", ...m.strips.map(() => "c" as const)]}
    />
  );
}

function CountTable({ m }: { m: Machine }) {
  return (
    <Table
      head={["絵柄", ...m.strips.map((_, r) => `${r + 1}本目`)]}
      rows={m.symbols.map((s, i) => [
        <>
          <Sym m={m} s={i} size={20} /> {s.name}
        </>,
        ...m.strips.map((st) => st.filter((x) => x === i).length),
      ])}
      align={["l", ...m.strips.map(() => "r" as const)]}
    />
  );
}

function MachinePage({ m }: { m: Machine }) {
  const fs = m.freeSpins;
  const story = m.story;
  const top = m.symbols.find((s) => s.tier === 5)!;
  return (
    <>
      <InfoBox
        title={`${top.glyph} ${m.name}`}
        rows={[
          ["荒さ", m.vol],
          ["リール", `${m.reels}本×${m.rows}段・${m.lines.length}ライン`],
          ["1回に使うメダル", `${spinCost(m, BETS[0])}枚（BET×1）〜${spinCost(m, BETS[BETS.length - 1])}枚（BET×${BETS[BETS.length - 1]}）`],
          ["払い戻し率", <b>{pct(m.stats.rtp, 2)}</b>],
          ["当たる確率", `${pct(m.stats.hit, 1)}（${(1 / m.stats.hit).toFixed(1)}回に1回）`],
          ...(fs ? [["フリースピン", `1/${Math.round(1 / m.stats.bonusRate)}`] as [string, string]] : []),
          ["1回の最大", `BETの${num(m.stats.maxWin)}倍`],
        ]}
      />
      <p>{m.tagline}。</p>
      <Contents />
      <H2>当たり方</H2>
      <p>{m.howto}。</p>
      <H3>払い戻し率の内訳</H3>
      <Table
        head={["どこから戻るか", "割合"]}
        rows={[
          ["ラインの配当", pct(m.stats.rtpLine, 1)],
          ...(fs ? [["🦪の配当", pct(m.stats.rtpScatter, 1)], ["フリースピン", pct(m.stats.rtpBonus, 1)]] : []),
          ...(story ? [["章の宝箱", pct(m.stats.rtpPot, 1)]] : []),
        ]}
        foot={["合計", pct(m.stats.rtp, 2)]}
        align={["l", "r"]}
      />
      <p>
        <Small>生成のときに、リールの並びから全部の組み合わせを数えて計算した値です（当たる確率は、{m.reels === 3 ? "全部の止まる位置を数えた値" : "40万回まわして測った値"}）。</Small>
      </p>
      <H2>配当表</H2>
      <p>BET×1のとき、1本のラインに左のリールから並んだ数でもらえるメダルです。BETを上げると配当も同じ倍率で増えます。1本のラインでは、いちばん高い配当だけを数えます。</p>
      <PayTable m={m} />
      <H3>特別な絵柄</H3>
      <ul class="list1">
        {m.symbols
          .map((s, i) => ({ s, i }))
          .filter((x) => x.s.kind !== "normal")
          .map(({ s, i }) => (
            <li>
              <Sym m={m} s={i} size={22} /> <b>{s.name}</b>：{kindName[s.kind]}。
              {s.kind === "wild" && `${s.fixed!.flatMap((n, r) => (n ? [r + 1] : [])).join("・")}本目のリールにだけ出る`}
              {s.kind === "scatter" && `${Object.entries(s.pays ?? {}).map(([n, x]) => `${n}つで総BETの${x}倍`).join("・")}`}
              {s.kind === "letter" && `1つで配達ポイント+${story!.perLetter}`}
            </li>
          ))}
      </ul>
      <H2>ペイライン</H2>
      <LineTable m={m} />
      {fs && (
        <>
          <H2>フリースピン</H2>
          <ul class="list1">
            <li>
              🦪が{fs.trigger}つ以上出るか、<b>真珠ゲージ</b>が{fs.gauge}個たまると、フリースピン{fs.spins}回
            </li>
            <li>真珠ゲージには、ふつうの回転で出た🦪が1つずつたまります。満タンになると0に戻ります。台から離れても、次の日になっても減りません</li>
            <li>
              フリースピンの配当は<Red>{fs.mul}倍</Red>。BETは入ったときのまま。メダルは使いません
            </li>
            <li>フリースピン中に🦪が{fs.trigger}つ以上出ると{fs.retrigger}回足されます</li>
            <li>途中で台を離れても、残りのフリースピンはロビーから続きを遊べます</li>
          </ul>
          <p>
            1回の突入で平均 {m.stats.fsSpins.toFixed(1)}回まわり、BETの{m.stats.fsValue.toFixed(1)}倍（BET×1で{num(m.stats.fsValue * spinCost(m, 1))}枚）が戻ります。
          </p>
        </>
      )}
      {story && (
        <>
          <H2>物語と宝箱</H2>
          <ul class="list1">
            <li>
              1回まわすと配達ポイント+{story.perSpin}、✉️1つで+{story.perLetter}。1回で平均 {m.stats.pointsPerSpin.toFixed(2)}進みます。BETを上げても進み方は同じです
            </li>
            <li>毎回のBETの{pct(story.potRate)}が<b>章の宝箱</b>にたまり、章を抜けたときに全部もらえます。BETを上げると宝箱も大きくなります</li>
            <li>1周目だけ、章を抜けるたびにジェムももらえます。第{story.chapters.length}章を抜けると、また第1章から旅が続きます（宝箱は毎回もらえます）</li>
          </ul>
          <Table
            head={["章", "場面", "要るポイント", "回す回数の目安", "1周目のジェム"]}
            rows={story.chapters.map((c, k) => [`第${k + 1}章`, `${c.scene} ${c.title}`, c.need, `約${Math.round(c.need / m.stats.pointsPerSpin)}回`, <ItemText r={{ item: GEM, n: c.gems }} />])}
            foot={[
              "合計",
              "",
              story.chapters.reduce((a, c) => a + c.need, 0),
              `約${Math.round(story.chapters.reduce((a, c) => a + c.need, 0) / m.stats.pointsPerSpin)}回`,
              <ItemText r={{ item: GEM, n: story.chapters.reduce((a, c) => a + c.gems, 0) }} />,
            ]}
            align={["c", "l", "r", "r", "r"]}
          />
          <H3>あらすじ</H3>
          <Caution>ここから先は物語のネタばれです。</Caution>
          <ul class="list1">
            {story.chapters.map((c, k) => (
              <li>
                <b>
                  第{k + 1}章「{c.title}」
                </b>
                ：{c.text}
              </li>
            ))}
          </ul>
        </>
      )}
      <H2>リールの並び</H2>
      <p>
        止まる位置は、リールごとに{m.strips[0].length}か所のどこも同じ確率で決まり、その位置から下の{m.rows}つが見えます（いちばん下まで行くと上に戻ります）。
      </p>
      <H3>絵柄の数</H3>
      <CountTable m={m} />
      <H3>並び</H3>
      <StripTable m={m} />
    </>
  );
}

const machinePages: WikiPage[] = MACHINES.map((m) => ({ name: P.machine(m), body: () => <MachinePage m={m} /> }));

export const slotsWiki: GameWiki = {
  id: "slots",
  name: G,
  icon: GAME_INFO.icon,
  pages: [{ name: P.top, body: () => <Top /> }, { name: P.rules, body: () => <Rules /> }, ...machinePages],
  menu: [P.top, P.rules, ...MACHINES.map((m) => P.machine(m))],
  sources: [
    { item: SL.medal, where: "スロットの毎日の配布", page: P.rules },
    { item: SL.medal, where: "スロットでジェムと交換", page: P.rules },
    { item: GEM, where: "ほうき星の郵便屋の章（1周目）", page: P.machine(MACHINES.find((m) => m.story)!) },
  ],
};
