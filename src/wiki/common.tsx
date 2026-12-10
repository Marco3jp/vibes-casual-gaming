// 攻略wikiの、ゲームをまたいだページ（トップ・はじめに・通貨・ミッション・パス・ショップなど）
import passData from "../data/pass.json";
import shopData from "../data/shop.json";
import {
  COMMON_ACHIEVEMENTS, COMMON_MISSIONS, DAILY_ALL_BONUS, DAILY_PICKS, LOGIN_BONUS, PLAY_CASHBACK, PLAY_PASS_XP, ROULETTE, VIP_THRESHOLDS,
  WEEKLY_ALL_BONUS, WEEKLY_PICKS, WELCOME_GIFT, acctLevelRewards, acctXpNeed, vipPerkLines, vipPerks,
} from "../content/common";
import { ACCT_ITEMS, GEM, YEN, YEN_PER_GEM, allItems, type ItemDef, type ItemKind, type Reward } from "../core/items";
import type { AchievementDef, MissionDef } from "../core/registry";
import type { Product } from "../core/shop";
import { RESET_HOUR, SEASON_DAYS, seasonEnd, seasonIndex } from "../core/time";
import { GAME_INFO as PUZZLE } from "../games/puzzle/info";
import { achievements as puzzleAch, missions as puzzleMissions } from "../games/puzzle/missions";
import { PULL_GEMS } from "../games/rpg/data";
import { GAME_INFO as RPG } from "../games/rpg/info";
import { achievements as rpgAch, missions as rpgMissions } from "../games/rpg/missions";
import { GAME_INFO as SURVIVOR } from "../games/survivor/info";
import { achievements as survivorAch, missions as survivorMissions } from "../games/survivor/missions";
import { GAME_INFO as MERGE } from "../games/merge/info";
import { achievements as mergeAch, missions as mergeMissions } from "../games/merge/missions";
import { GAME_INFO as SLOTS } from "../games/slots/info";
import { achievements as slotsAch, missions as slotsMissions } from "../games/slots/missions";
import {
  Caution, Contents, FRONT, H2, H3, ItemIcon, ItemText, L, Note, Rewards, Small, Table, fmtDate, num, pct, yenValue,
  type GameWiki, type ItemSource, type WikiPage,
} from "./parts";
import { pickupNow } from "../games/rpg/wiki";

const PASS = passData as { levels: number; xpPerLevel: number; free: Reward[][]; premium: Reward[][] };
const PRODUCTS = shopData.products as Product[];
const SECTIONS = shopData.sections as string[];
const GAMES = [PUZZLE, SURVIVOR, RPG, MERGE, SLOTS];
const MISSIONS: MissionDef[] = [...COMMON_MISSIONS, ...puzzleMissions, ...survivorMissions, ...rpgMissions, ...mergeMissions, ...slotsMissions];
const ACHIEVEMENTS: AchievementDef[] = [...COMMON_ACHIEVEMENTS, ...puzzleAch, ...survivorAch, ...rpgAch, ...mergeAch, ...slotsAch];

const KIND_NAME: Record<ItemKind, string> = { money: "お金", currency: "通貨", consumable: "消費アイテム", ticket: "チケット", material: "素材", cosmetic: "見た目" };
const LIMIT_TEXT = { ever: "1回限り", day: "1日", week: "1週", season: "シーズン" } as const;

/** 期間限定オファーが出る条件。ゲームの中で startOffer() を呼んでいるところを読んで書いたもの */
const OFFER_TRIGGERS: Record<string, string> = {
  "offer.levelup": "アカウントレベルが5の倍数になったとき",
  "offer.puzzle": "パズルの同じステージで2回続けて失敗したとき",
  "offer.survivor": "サバイバーでクリアできずに終わったとき",
  "offer.rpg_lose": "アルカナの冒険で、まだ倒したことのないステージに初めて負けたとき",
  "offer.rpg_unlucky": "アルカナの10連で★5が出ず、天井のカウントが40回以上のとき",
  "offer.merge": "菓子店で工房のスタミナが切れたまま生成器を押したとき",
  "offer.merge_event": "菓子店でイベントのスタミナが切れたまま生成器を押し、次の節目まで残りが節目の間の25%以下のとき",
  "offer.slots": "スロットで、1回に使うメダルが足りなくなったとき",
};

const ACHIEVEMENT_PAGE = "共通/実績";
const MISSION_PAGE = "共通/ミッション";

const gameName = (id?: string) => GAMES.find((g) => g.id === id)?.name ?? "共通";
const achLabel = (a: AchievementDef) => a.label.replace("{n}", "◯");

function passLevels(track: Reward[][], id: string): number[] {
  return track.flatMap((rs, i) => (rs.some((r) => r.item === id) ? [i + 1] : []));
}

/** アイテムの入手先。ゲームをまたいだものと、各ゲームの wiki が挙げたもの */
function commonSources(games: GameWiki[]): ItemSource[] {
  const out: ItemSource[] = [];
  const add = (rs: Reward[], where: string, page: string) => {
    for (const r of rs) out.push({ item: r.item, where, page });
  };
  LOGIN_BONUS.forEach((rs, i) => add(rs, `ログインボーナス${i + 1}日目`, "共通/ログインボーナス"));
  add(WELCOME_GIFT, "はじめましてギフト", "はじめに");
  const totalW = ROULETTE.reduce((a, s) => a + s.weight, 0);
  for (const s of ROULETTE) add(s.rewards, `ラッキールーレット（${pct(s.weight / totalW, 1)}）`, "共通/ルーレット");
  add(DAILY_ALL_BONUS, "デイリーミッション全達成", MISSION_PAGE);
  add(WEEKLY_ALL_BONUS, "ウィークリーミッション全達成", MISSION_PAGE);
  for (const m of MISSIONS) add(m.rewards, `ミッション「${m.label}」`, MISSION_PAGE);
  for (const a of ACHIEVEMENTS) {
    const ids = new Set(a.tiers.flatMap((t) => t.rewards.map((r) => r.item)));
    for (const id of ids) out.push({ item: id, where: `実績「${achLabel(a)}」`, page: ACHIEVEMENT_PAGE });
  }
  for (const id of new Set([...PASS.free, ...PASS.premium].flat().map((r) => r.item))) {
    const f = passLevels(PASS.free, id);
    const p = passLevels(PASS.premium, id);
    if (f.length) out.push({ item: id, where: `パス無料（Lv${f.join("・")}）`, page: "共通/パス" });
    if (p.length) out.push({ item: id, where: `パスプレミアム（Lv${p.join("・")}）`, page: "共通/パス" });
  }
  out.push({ item: GEM, where: "アカウントレベルアップ", page: "共通/アカウントレベル" }, { item: YEN, where: "アカウントレベル5の倍数", page: "共通/アカウントレベル" });
  out.push({ item: GEM, where: "VIPデイリーギフト（VIP1以上）", page: "共通/VIP" });
  for (const c of PLAY_CASHBACK) add(c.rewards, `遊び終えたときのラッキーボーナス（${pct(c.chance)}）`, "共通/通貨とアイテム");
  for (const p of PRODUCTS) add([...p.contents, ...(p.firstBonus ?? [])], `ショップ「${p.name}」`, "共通/ショップ");
  out.push(...games.flatMap((g) => g.sources));
  const seen = new Set<string>();
  return out.filter((s) => {
    const k = `${s.item}|${s.where}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

let SOURCES: ItemSource[] = [];

function SourceList({ id, shop = true }: { id: string; shop?: boolean }) {
  const list = SOURCES.filter((s) => s.item === id && (shop || !s.where.startsWith("ショップ")));
  if (!list.length) return <span>-</span>;
  return (
    <ul class="list1 tight">
      {list.map((s) => (
        <li>
          <L to={s.page}>{s.where}</L>
        </li>
      ))}
    </ul>
  );
}

// ---- ページ ----

function Front({ games }: { games: GameWiki[] }) {
  const pick = pickupNow();
  const season = seasonIndex() + 1;
  return (
    <>
      <p>
        <b>ポケットアーケード攻略wiki</b>へようこそ！
      </p>
      <p>
        このwikiは、スマホのブラウザで遊べるゲーム集「ポケットアーケード」に入っている{GAMES.length}つのゲームの攻略情報をまとめた非公式wikiです。
        <br />
        数字はゲームの中の表から自動で作っています。バランスが変わっても、このwikiの数字はいつも今の遊びと同じです。
      </p>
      <Contents />
      <H2>お知らせ</H2>
      <ul class="list1">
        <li>
          シーズン{season}開催中（{fmtDate(seasonEnd())} まで）。パスの報酬は<L to="共通/パス" />
        </li>
        <li>
          今週のピックアップ召喚は <L to={pick.page}>{pick.hero.name}</L>（{pick.label}）。詳しくは<L to="星紋のアルカナ/召喚" />
        </li>
        <li>
          はじめての人は <L to="はじめに" /> から読んでください
        </li>
      </ul>
      <H2>収録ゲーム</H2>
      <Table
        head={["ゲーム", "重さ", "どんなゲーム？"]}
        rows={GAMES.map((g) => [
          <b>
            {g.icon} <L to={g.name} />
          </b>,
          g.genre,
          g.tagline,
        ])}
        align={["l", "c", "l"]}
      />
      <H2>よく見られているページ</H2>
      <ul class="list1">
        <li>
          <L to="共通/通貨とアイテム" hash="¥の稼ぎ方">¥の稼ぎ方</L>
        </li>
        <li>
          <L to="共通/ショップ" hash="お得度ランキング">ショップのお得度ランキング</L>
        </li>
        {games.map((g) => (
          <li>
            {g.icon} {g.menu.slice(1, 4).map((p, i) => (
              <>
                {i > 0 && "／"}
                <L to={p} />
              </>
            ))}
          </li>
        ))}
      </ul>
      <H2>このwikiについて</H2>
      <p>
        ページの下のコメント欄には自由に書き込めます（書き込みはこの端末のブラウザにだけ残ります）。雑談は <L to="雑談" /> へどうぞ。
        <br />
        くわしくは <L to="このwikiについて" />。
      </p>
    </>
  );
}

function Beginner() {
  const giftGems = WELCOME_GIFT.find((r) => r.item === GEM)?.n ?? 0;
  const giftYen = WELCOME_GIFT.find((r) => r.item === YEN)?.n ?? 0;
  const best = PRODUCTS.filter((p) => p.price > 0 && p.price <= giftYen && p.kind !== "offer" && p.limit?.per !== "season").sort((a, b) => b.ratio - a.ratio)[0];
  return (
    <>
      <p>はじめて遊ぶ人向けに、最初の数日の進め方をまとめました。</p>
      <Contents />
      <H2>最初にもらえるもの</H2>
      <p>
        はじめて起動すると「はじめましてギフト」で <Rewards list={WELCOME_GIFT} /> がもらえます。
      </p>
      <ul class="list1">
        <li>
          💎{num(giftGems)} は、ちょうどアルカナの10連（💎{num(PULL_GEMS * 10)}）1回ぶん。<b>はじめての10連は★5が1人確定</b>なので、まずは
          <L to="星紋のアルカナ/召喚">アルカナで10連</L>を引くのがおすすめ
          {giftGems < PULL_GEMS * 10 && <Note>ギフトのジェムだけでは足りないので、ログインボーナスやミッションで貯めてから引きましょう</Note>}
        </li>
        <li>
          ¥{num(giftYen)} で買える中でお得度がいちばん高いのは
          {best ? (
            <>
              「<L to="共通/ショップ" hash={best.section}>{best.name}</L>」（¥{num(best.price)}・お得度 {num(best.ratio * 100)}%）
            </>
          ) : (
            "なし"
          )}
          。迷ったらこれ
        </li>
      </ul>
      <H2>毎日やること</H2>
      <ol class="list1">
        <li>
          <L to="共通/ログインボーナス" />を受け取る（7日目に¥が入る）
        </li>
        <li>
          <L to="共通/ルーレット">ラッキールーレット</L>の無料の1回をまわす
        </li>
        <li>
          <L to="共通/ミッション">デイリーミッション</L>を全部終わらせて、全達成ボーナス（<Rewards list={DAILY_ALL_BONUS} />）をもらう
        </li>
        <li>{GAMES.length}つのゲームを1回ずつ遊ぶ（「2種類のゲームを遊ぶ」系のミッションが進む）</li>
      </ol>
      <p>
        日付が切り替わるのは毎朝{RESET_HOUR}時です。<L to="共通/日付の切り替え" />も見てください。
      </p>
      <H2>¥（ウォレット残高）について</H2>
      <p>
        ¥ は本物のお金ではなく、遊んで貯めるゲームの中のお金です。ショップでパックやパスを買うのに使います。貯め方は <L to="共通/通貨とアイテム" hash="¥の稼ぎ方">¥の稼ぎ方</L>。
      </p>
      <Caution>
        プレミアムパス（¥{num(PRODUCTS.find((p) => p.kind === "pass")?.price ?? 0)}）は、パスを進めると¥が戻ってくるので最優先で買いたい商品です。詳しくは <L to="共通/パス" />。
      </Caution>
      <H2>ゲームごとの序盤</H2>
      <ul class="list1">
        {GAMES.map((g) => (
          <li>
            {g.icon} <L to={g.name} />：<L to={`${g.name}/基本ルール`}>基本ルール</L>から
          </li>
        ))}
      </ul>
    </>
  );
}

function Common() {
  return (
    <>
      <p>どのゲームを遊んでも共通で使うもの・育つもののページです。</p>
      <ul class="list1">
        {COMMON_PAGES.map((p) => (
          <li>
            <L to={p} />
          </li>
        ))}
      </ul>
    </>
  );
}

function ItemTable({ items }: { items: ItemDef[] }) {
  return (
    <Table
      head={["", "名前", "種類", "値打ち", "説明", "入手先"]}
      rows={items.map((d) => [
        <ItemIcon id={d.id} size={24} />,
        <b id={d.name}>{d.name}</b>,
        KIND_NAME[d.kind],
        d.yen >= 1 ? `¥${num(d.yen)}` : `¥${d.yen}`,
        d.desc,
        <SourceList id={d.id} />,
      ])}
      align={["c", "l", "c", "r", "l", "l"]}
    />
  );
}

function Items({ games }: { games: GameWiki[] }) {
  const yenSources = SOURCES.filter((s) => s.item === YEN && !s.where.startsWith("ショップ"));
  return (
    <>
      <p>
        アイテムには「値打ち」があり、ショップのお得度やパスの値打ちはこの値で計算されています。基準は <b>ジェム1個＝¥{YEN_PER_GEM}</b>
        <Note>💎100 が ¥160 のジェムパックと同じ値段です</Note>。
      </p>
      <Contents />
      <H2>共通のアイテム</H2>
      <p>どのゲームでも使えるものです。</p>
      <ItemTable items={ACCT_ITEMS} />
      {games.map((g) => (
        <>
          <H2>
            {g.icon} {g.name}のアイテム
          </H2>
          <ItemTable items={allItems().filter((d) => d.owner === g.id && !d.hidden)} />
        </>
      ))}
      <H2 id="¥の稼ぎ方">¥の稼ぎ方</H2>
      <p>¥ はショップで買い物をするためのお金です。手に入るのは次のところです（ショップの商品を除く）。</p>
      <ul class="list1">
        {yenSources.map((s) => (
          <li>
            <L to={s.page}>{s.where}</L>
          </li>
        ))}
      </ul>
      <p>
        遊び終えるたびに、
        {PLAY_CASHBACK.map((c, i) => (
          <>
            {i > 0 && "、"}
            {pct(c.chance)}で <Rewards list={c.rewards} />
          </>
        ))}
        のラッキーボーナスが当たります（ゲームから出たあとに受け取ります）。
      </p>
    </>
  );
}

function Reset() {
  const idx = seasonIndex();
  return (
    <>
      <p>
        ゲームの1日は <b>毎朝{RESET_HOUR}時</b> に切り替わります。週は月曜の{RESET_HOUR}時から、シーズンは{SEASON_DAYS}日ごとです。
      </p>
      <Contents />
      <H2>毎日{RESET_HOUR}時に戻るもの</H2>
      <ul class="list1">
        <li>ログインボーナス（次の日のぶんが受け取れる）</li>
        <li>デイリーミッションと全達成ボーナス</li>
        <li>ラッキールーレットの無料回数</li>
        <li>VIPデイリーギフト、マンスリーカードの毎日のジェム</li>
        <li>ショップの「1日」の回数制限の商品</li>
        <li>アルカナのダンジョンの挑戦回数</li>
      </ul>
      <H2>毎週月曜{RESET_HOUR}時に戻るもの</H2>
      <ul class="list1">
        <li>ウィークリーミッションと全達成ボーナス</li>
        <li>ショップの「1週」の回数制限の商品</li>
        <li>アルカナのピックアップ召喚のキャラ、星屑の交換所の回数</li>
      </ul>
      <H2>シーズン（{SEASON_DAYS}日）で戻るもの</H2>
      <ul class="list1">
        <li>
          <L to="共通/パス">パス</L>のレベルと報酬
        </li>
        <li>ショップの「シーズン」の回数制限の商品</li>
      </ul>
      <Table
        head={["シーズン", "終わり"]}
        rows={[0, 1, 2].map((k) => {
          const end = seasonEnd() + k * SEASON_DAYS * 86400_000;
          return [k === 0 ? <b>シーズン{idx + 1}（開催中）</b> : `シーズン${idx + 1 + k}`, fmtDate(end)];
        })}
      />
    </>
  );
}

function Login() {
  const total = LOGIN_BONUS.flat();
  return (
    <>
      <p>ログインボーナスは7日で1周します。日付が変わってから最初に起動すると受け取れます。</p>
      <Table
        head={["日目", "もらえるもの", "値打ち"]}
        rows={LOGIN_BONUS.map((rs, i) => [`${i + 1}日目`, <Rewards list={rs} />, `¥${num(yenValue(rs))}`])}
        foot={["7日の合計", <Rewards list={mergeRewards(total)} />, `¥${num(yenValue(total))}`]}
        align={["c", "l", "r"]}
      />
      <p>
        <Small>値打ちは<L to="共通/通貨とアイテム">アイテムの値打ち</L>の合計です。</Small>
      </p>
    </>
  );
}

function mergeRewards(list: Reward[]): Reward[] {
  const m = new Map<string, number>();
  for (const r of list) m.set(r.item, (m.get(r.item) ?? 0) + r.n);
  return [...m].map(([id, n]) => ({ item: id, n }));
}

function MissionTable({ list }: { list: MissionDef[] }) {
  return (
    <Table
      head={["内容", "報酬", "パス経験値"]}
      rows={list.map((m) => [m.label, <Rewards list={m.rewards} />, m.passXp])}
      align={["l", "l", "r"]}
    />
  );
}

function Missions() {
  const by = (period: string, game?: string) => MISSIONS.filter((m) => m.period === period && m.game === game);
  return (
    <>
      <p>
        デイリーは毎朝{RESET_HOUR}時、ウィークリーは毎週月曜{RESET_HOUR}時に入れ替わります。並ぶのは下の候補から
        <b>
          共通{DAILY_PICKS.common}つ＋各ゲーム{DAILY_PICKS.perGame}つ
        </b>
        （ウィークリーは共通{WEEKLY_PICKS.common}つ＋各ゲーム{WEEKLY_PICKS.perGame}つ）で、共通のものは数え方が同じミッションが並ばないように選ばれます。
      </p>
      <p>
        全部達成すると、デイリーは <Rewards list={DAILY_ALL_BONUS} />、ウィークリーは <Rewards list={WEEKLY_ALL_BONUS} /> の全達成ボーナスがもらえます。
      </p>
      <Contents />
      <H2>デイリーミッション</H2>
      <H3>共通</H3>
      <MissionTable list={by("daily")} />
      {GAMES.map((g) => (
        <>
          <H3>
            {g.icon} {g.name}
          </H3>
          <MissionTable list={by("daily", g.id)} />
        </>
      ))}
      <H2>ウィークリーミッション</H2>
      <H3 id="ウィークリー共通">共通</H3>
      <MissionTable list={by("weekly")} />
      {GAMES.map((g) => (
        <>
          <H3 id={`ウィークリー${g.name}`}>
            {g.icon} {g.name}
          </H3>
          <MissionTable list={by("weekly", g.id)} />
        </>
      ))}
    </>
  );
}

function Achievements() {
  return (
    <>
      <p>実績は一度きりの目標です。段階ごとに報酬があり、¥ がまとまって手に入ります。</p>
      <Contents />
      {[undefined, ...GAMES.map((g) => g.id)].map((gid) => (
        <>
          <H2>{gameName(gid)}</H2>
          {ACHIEVEMENTS.filter((a) => a.game === gid).map((a) => (
            <>
              <H3>{achLabel(a)}</H3>
              <Table
                head={["段階", "目標", "報酬", "値打ち"]}
                rows={a.tiers.map((t, i) => [i + 1, num(t.target), <Rewards list={t.rewards} />, `¥${num(yenValue(t.rewards))}`])}
                align={["c", "r", "l", "r"]}
              />
            </>
          ))}
        </>
      ))}
    </>
  );
}

function Roulette() {
  const total = ROULETTE.reduce((a, s) => a + s.weight, 0);
  const ev = ROULETTE.reduce((a, s) => a + (s.weight / total) * yenValue(s.rewards), 0);
  const evYen = ROULETTE.reduce((a, s) => a + (s.weight / total) * s.rewards.filter((r) => r.item === YEN).reduce((b, r) => b + r.n, 0), 0);
  return (
    <>
      <p>
        ホームのラッキールーレットは、1日の無料の回数のほか、<ItemText r={{ item: "acct:lucky", n: 1 }} /> を1枚使うと1回まわせます。
      </p>
      <Contents />
      <H2>景品と確率</H2>
      <Table
        head={["景品", "確率", "値打ち"]}
        rows={ROULETTE.map((s) => [
          <>
            <Rewards list={s.rewards} />
            {s.jackpot && <b class="wk-red"> ジャックポット！</b>}
          </>,
          pct(s.weight / total, 1),
          `¥${num(yenValue(s.rewards))}`,
        ])}
        align={["l", "r", "r"]}
      />
      <p>
        1回の期待値は <b>¥{ev.toFixed(1)}ぶん</b>（そのうち ¥ で入るのは ¥{evYen.toFixed(1)}）です。
      </p>
      <H2>無料の回数</H2>
      <p>
        無料の回数は <L to="共通/VIP">VIP</L> で増えます。
      </p>
      <Table head={["VIP", "1日の無料回数"]} rows={VIP_THRESHOLDS.map((_, lv) => [`VIP${lv}`, `${vipPerks(lv).rouletteSpins}回`])} align={["c", "r"]} />
    </>
  );
}

function Vip() {
  return (
    <>
      <p>ショップで ¥ を使った累計の金額で VIP のランクが上がります。ランクは下がりません。</p>
      <Table
        head={["ランク", "累計の購入額", "特典"]}
        rows={VIP_THRESHOLDS.map((t, lv) => [
          <b>VIP{lv}</b>,
          `¥${num(t)}`,
          <ul class="list1 tight">
            {vipPerkLines(lv).map((l) => (
              <li>{l}</li>
            ))}
          </ul>,
        ])}
        align={["c", "r", "l"]}
      />
    </>
  );
}

function Pass() {
  const pass = PRODUCTS.find((p) => p.kind === "pass");
  const plus = PRODUCTS.find((p) => p.kind === "passplus");
  const freeAll = PASS.free.flat();
  const premAll = PASS.premium.flat();
  const premYen = premAll.filter((r) => r.item === YEN).reduce((a, r) => a + r.n, 0);
  return (
    <>
      <p>
        パスはシーズン（{SEASON_DAYS}日）ごとに最大Lv{PASS.levels}まで上がり、レベルごとに報酬がもらえます。パス経験値 {PASS.xpPerLevel} ごとに1レベル上がります。
      </p>
      <Contents />
      <H2>パス経験値の稼ぎ方</H2>
      <ul class="list1">
        <li>ゲームを1回遊び終えるごとに {PLAY_PASS_XP}</li>
        <li>
          <L to={MISSION_PAGE}>ミッション</L>を達成すると、ミッションごとに決まった量（{Math.min(...MISSIONS.map((m) => m.passXp))}〜{Math.max(...MISSIONS.map((m) => m.passXp))}）
        </li>
        <li>
          <ItemText r={{ item: "acct:xpboost", n: 1 }} /> を使っている間は2倍
        </li>
      </ul>
      <H2>プレミアムパス</H2>
      {pass && (
        <p>
          ¥{num(pass.price)} の「{pass.name}」を買うと、プレミアムの列の報酬も受け取れます。プレミアムの報酬には合計 <b>¥{num(premYen)}</b> が入っていて、
          {premYen >= pass.price ? <b class="wk-red">最後まで進めれば買った値段より多くの ¥ が戻ってきます</b> : `買った値段の${pct(premYen / pass.price)}が戻ってきます`}
          。お得度は {num(pass.ratio * 100)}%。
        </p>
      )}
      {plus && (
        <p>
          「{plus.name}」（¥{num(plus.price)}）は、プレミアムに加えてパスのレベルがすぐ10上がります。
        </p>
      )}
      <H2>報酬の一覧</H2>
      <Table
        head={["Lv", "無料", "プレミアム"]}
        rows={PASS.free.map((f, i) => [i + 1, <Rewards list={f} />, <Rewards list={PASS.premium[i] ?? []} />])}
        foot={["合計の値打ち", `¥${num(yenValue(freeAll))}`, `¥${num(yenValue(premAll))}`]}
        align={["c", "l", "l"]}
      />
    </>
  );
}

function limitText(p: Product): string {
  if (!p.limit) return "-";
  return p.limit.per === "ever" ? LIMIT_TEXT.ever : `${LIMIT_TEXT[p.limit.per]}${p.limit.n}回`;
}

function ProductTable({ list }: { list: Product[] }) {
  return (
    <Table
      head={["商品", "値段", "中身", "回数", "お得度"]}
      rows={list.map((p) => [
        <>
          {p.icon} <b>{p.name}</b>
          {p.tag && <span class="wk-tag">{p.tag}</span>}
          {p.desc && (
            <>
              <br />
              <Small>{p.desc}</Small>
            </>
          )}
        </>,
        p.price ? `¥${num(p.price)}` : "無料",
        <>
          <Rewards list={p.contents} />
          {p.firstBonus && (
            <>
              <br />
              <Small>
                初回はさらに <Rewards list={p.firstBonus} />
              </Small>
            </>
          )}
        </>,
        limitText(p),
        p.price ? `${num(p.ratio * 100)}%` : "-",
      ])}
      align={["l", "r", "l", "c", "r"]}
    />
  );
}

function Shop() {
  const ranking = PRODUCTS.filter((p) => p.price > 0 && p.kind !== "gems").sort((a, b) => b.ratio - a.ratio);
  const offers = PRODUCTS.filter((p) => p.kind === "offer");
  return (
    <>
      <p>
        ショップの商品は ¥ で買います。お得度は「中身の値打ちの合計 ÷ 値段」で、100% ならジェムを ¥{YEN_PER_GEM}/個で買うのと同じです
        <Note>
          中身の値打ちは<L to="共通/通貨とアイテム">アイテムの値打ち</L>の合計です
        </Note>
        。
      </p>
      <Contents />
      <H2 id="お得度ランキング">お得度ランキング</H2>
      <p>ジェムパックを除いた商品をお得度の高い順に並べました。</p>
      <Table
        head={["順位", "商品", "値段", "お得度", "回数"]}
        rows={ranking.map((p, i) => [i + 1, <L to="共通/ショップ" hash={p.section}>{`${p.icon} ${p.name}`}</L>, `¥${num(p.price)}`, `${num(p.ratio * 100)}%`, limitText(p)])}
        sort={ranking.map((p, i) => [i + 1, p.name, p.price, p.ratio, limitText(p)])}
        align={["c", "l", "r", "r", "c"]}
      />
      {SECTIONS.filter((sec) => sec !== "期間限定").map((sec) => (
        <>
          <H2 id={sec}>{sec}</H2>
          <ProductTable list={PRODUCTS.filter((p) => p.section === sec && p.kind !== "offer")} />
        </>
      ))}
      <H2 id="期間限定">期間限定オファー</H2>
      <p>条件を満たすと、ゲームから出たあとに出てくるセールです。出ている間だけ買えます。</p>
      <Table
        head={["商品", "出る条件", "値段", "中身", "お得度"]}
        rows={offers.map((p) => [
          <>
            {p.icon} <b>{p.name}</b>
            {p.tag && <span class="wk-tag">{p.tag}</span>}
          </>,
          OFFER_TRIGGERS[p.id] ?? "不明",
          `¥${num(p.price)}`,
          <Rewards list={p.contents} />,
          `${num(p.ratio * 100)}%`,
        ])}
        align={["l", "l", "r", "l", "r"]}
      />
    </>
  );
}

function AcctLevel() {
  const levels = Array.from({ length: 49 }, (_, i) => i + 2);
  return (
    <>
      <p>
        アカウントレベルは、どのゲームでも遊び終えるたびに経験値が入って上がります。1回でもらえる経験値はゲームと結果によって変わります（勝つと多い）。
      </p>
      <p>
        レベルが5の倍数になると ¥ がもらえるうえ、
        <L to="共通/ショップ" hash="期間限定">期間限定オファー</L>が出ます。
      </p>
      <p>
        <ItemText r={{ item: "acct:xpboost", n: 1 }} /> を使っている間は、もらえる経験値が2倍になります。
      </p>
      <Table
        head={["Lv", "前のレベルから要る経験値", "報酬"]}
        rows={levels.map((lv) => [lv, num(acctXpNeed(lv - 1)), <Rewards list={acctLevelRewards(lv)} />])}
        align={["c", "r", "l"]}
      />
    </>
  );
}

function Chat() {
  return (
    <>
      <p>雑談用のページです。攻略に関係ないことでもどうぞ。</p>
      <Caution>書き込みはこの端末のブラウザにだけ残ります。ほかの人には見えません。</Caution>
    </>
  );
}

function About() {
  return (
    <>
      <Contents />
      <H2>このwikiは</H2>
      <p>ポケットアーケードの攻略情報をまとめた非公式wikiです。ゲームの中の表と定義から、ページを自動で作っています。</p>
      <ul class="list1">
        <li>ステージ・キャラ・武器・商品の数字は、ゲームで使っているものと同じです</li>
        <li>
          パズルのボットのクリア率・アルカナの勝率は、ステージを作るときにシミュレーションで測った値です。人が遊ぶと変わります
        </li>
      </ul>
      <H2>書き込みについて</H2>
      <p>
        各ページの下のコメント欄に書き込めます。書き込みはこのブラウザの中にだけ保存され、ほかの端末やほかの人には見えません。ゲームのセーブデータとは別に保存されるので、書き込みを消してもゲームには影響しません。
      </p>
      <p>
        書き込んだものは <a href="?cmd=recent">最近の書き込み</a> でまとめて見られます。
      </p>
      <H2>ページの探し方</H2>
      <p>
        左のメニューにない細かいページ（ステージやキャラごとのページ）は、各ゲームのページの表からたどれます。
        <br />
        すべてのページは <a href="?cmd=list">一覧</a> から見られます。
      </p>
    </>
  );
}

export const COMMON_PAGES = [
  "共通/通貨とアイテム",
  "共通/日付の切り替え",
  "共通/ログインボーナス",
  "共通/ミッション",
  "共通/実績",
  "共通/ルーレット",
  "共通/VIP",
  "共通/パス",
  "共通/ショップ",
  "共通/アカウントレベル",
];

export function commonPages(games: GameWiki[]): WikiPage[] {
  SOURCES = commonSources(games);
  return [
    { name: FRONT, body: () => <Front games={games} /> },
    { name: "はじめに", body: () => <Beginner /> },
    { name: "共通", body: () => <Common /> },
    { name: "共通/通貨とアイテム", body: () => <Items games={games} /> },
    { name: "共通/日付の切り替え", body: () => <Reset /> },
    { name: "共通/ログインボーナス", body: () => <Login /> },
    { name: MISSION_PAGE, body: () => <Missions /> },
    { name: ACHIEVEMENT_PAGE, body: () => <Achievements /> },
    { name: "共通/ルーレット", body: () => <Roulette /> },
    { name: "共通/VIP", body: () => <Vip /> },
    { name: "共通/パス", body: () => <Pass /> },
    { name: "共通/ショップ", body: () => <Shop /> },
    { name: "共通/アカウントレベル", body: () => <AcctLevel /> },
    { name: "雑談", body: () => <Chat /> },
    { name: "このwikiについて", body: () => <About /> },
  ];
}

