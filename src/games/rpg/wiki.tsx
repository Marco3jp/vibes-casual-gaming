// 星紋のアルカナの攻略wikiのページ。数字は data.ts・battle.ts の定義と生成したキャラ・ステージの表から出す
import dungeonsData from "../../data/rpg-dungeons.json";
import heroesData from "../../data/rpg-heroes.json";
import monstersData from "../../data/rpg-monsters.json";
import stagesData from "../../data/rpg-stages.json";
import shopData from "../../data/shop.json";
import { Emblem } from "../../art/Art";
import { RARITY_COLORS } from "../../art/emblem";
import { vipPerks, VIP_THRESHOLDS } from "../../content/common";
import { DRINK_FARM_H, GEM, type Reward } from "../../core/items";
import type { Product } from "../../core/shop";
import { RESET_HOUR, fmtCountdown, msToNextWeek } from "../../core/time";
import { Bad, Caution, Contents, Good, H2, H3, InfoBox, ItemText, L, Note, Red, Rewards, Small, Table, num, pct, fmtDate, type GameWiki, type ItemSource, type WikiPage } from "../../wiki/parts";
import { BATTLE } from "./battle";
import {
  CHAPTER_CLEAR_GEMS, DUNGEON_PER_DAY, DUPE_BONUS, DUST_SHOP, FARM_GEMS_PER_HOUR, FARM_PER_HOUR, IDLE_CAP_H, MAX_DUPES, MAX_RANK, PASSIVE_INFO, PULL_GEMS, ROLE_INFO, SWEEP_FARM_MIN,
  elemMul, expNeed, gachaRuleLines, goldNeed, heroStats, levelCap, powerOf, rankCost,
  type HeroDef, type MonsterDef, type Role, type StageDef,
} from "./data";
import { DUNGEONS } from "./gen";
import { heroSpec } from "./HeroCard";
import { GAME_INFO } from "./info";
import { ELEMENTS, ELEMENT_INFO, EXP_VALUE, RP, type Element } from "./items";
import { pickupFoursOf, pickupHeroOf } from "./pickup";

const HEROES = heroesData as HeroDef[];
const MONSTERS = monstersData as MonsterDef[];
const CHAPTERS = (stagesData as { chapters: { name: string; element: Element }[] }).chapters;
const STAGES = (stagesData as unknown as { stages: StageDef[] }).stages;
const DUNGEON_STAGES = dungeonsData as unknown as StageDef[];
const PRODUCTS = (shopData.products as Product[]).filter((p) => p.game === "rpg");
const ROLES = Object.keys(ROLE_INFO) as Role[];
const MAX_LV = levelCap(MAX_RANK);

const G = GAME_INFO.name;
const P = {
  top: G,
  battle: `${G}/基本ルール`,
  elements: `${G}/属性`,
  roles: `${G}/役割とパッシブ`,
  heroes: `${G}/キャラ一覧`,
  hero: (h: HeroDef) => `${G}/キャラ/${h.name}`,
  summon: `${G}/召喚`,
  grow: `${G}/育成`,
  adventure: `${G}/冒険とファーム`,
  list: `${G}/ステージ一覧`,
  chapter: (n: number) => `${G}/第${n}章`,
  dungeon: `${G}/ダンジョン`,
  monsters: `${G}/モンスター`,
};

const El = ({ e }: { e: Element }) => (
  <span class="wk-elem" style={{ "--hue": ELEMENT_INFO[e].hue }}>
    {ELEMENT_INFO[e].icon}
    {ELEMENT_INFO[e].name}
  </span>
);
const Stars = ({ n }: { n: number }) => <span style={{ color: RARITY_COLORS[n] }}>{"★".repeat(n)}</span>;
const HeroLink = ({ h }: { h: HeroDef }) => <L to={P.hero(h)}>{h.name}</L>;
const strongVs = (def: Element) => ELEMENTS.filter((a) => elemMul(a, def) > 1);
const maxPower = (h: HeroDef, dupes = 0) => powerOf(heroStats(h, MAX_LV, MAX_RANK, dupes), h.rarity);
const monster = (id: string) => MONSTERS.find((m) => m.id === id)!;

/** 今週のピックアップ。トップページのお知らせにも使う */
export function pickupNow() {
  const hero = pickupHeroOf(HEROES);
  return { hero, page: P.hero(hero), label: `${ELEMENT_INFO[hero.element].icon}${hero.title}・★5` };
}

function farmPerHour(s: StageDef): Reward[] {
  return [...s.rewards.map((r) => ({ item: r.item, n: r.n * FARM_PER_HOUR })), { item: GEM, n: FARM_GEMS_PER_HOUR }];
}

// ---- ページ ----

function Top() {
  const pick = pickupNow();
  return (
    <>
      <InfoBox
        title={`${GAME_INFO.icon} ${G}`}
        rows={[
          ["ジャンル", `ガチャとキャラ育成のオートバトルRPG（${GAME_INFO.genre}）`],
          ["キャラ", `${HEROES.length}人（★5 ${HEROES.filter((h) => h.rarity === 5).length}・★4 ${HEROES.filter((h) => h.rarity === 4).length}・★3 ${HEROES.filter((h) => h.rarity === 3).length}）`],
          ["ステージ", `${CHAPTERS.length}章 × ${STAGES.length / CHAPTERS.length}ステージ`],
          ["今週のピックアップ", <HeroLink h={pick.hero} />],
        ]}
      />
      <p>{GAME_INFO.tagline}。5人のパーティを組み、自動で戦うバトルで章を進めます。負けたステージの手前でファーム（放置）して育て、また挑みます。</p>
      <Contents />
      <H2>ページ</H2>
      <ul class="list1">
        {[P.battle, P.elements, P.roles, P.heroes, P.summon, P.grow, P.adventure, P.list, P.dungeon, P.monsters].map((p) => (
          <li>
            <L to={p} />
          </li>
        ))}
      </ul>
      <H2>序盤の進め方</H2>
      <ol class="list1">
        <li>最初にもらえる★3の5人で第1章を進める（想定レベルまで育てればほぼ勝てる）</li>
        <li>
          ジェムが貯まったら<L to={P.summon}>10連</L>。はじめての10連は★5が1人確定
        </li>
        <li>
          負けたら<L to={P.adventure}>ファーム</L>の報酬と<L to={P.dungeon}>ダンジョン</L>で育ててから挑み直す
        </li>
        <li>
          章ごとに敵の属性が決まっているので、<L to={P.elements}>有利な属性</L>のキャラを入れると楽になる
        </li>
      </ol>
      <H2>最大戦力ランキング</H2>
      <p>
        Lv{MAX_LV}・限界突破{MAX_RANK}・凸なしのときの戦力です（全員は<L to={P.heroes} />）。
      </p>
      <Table
        head={["順位", "キャラ", "属性", "役割", "最大戦力"]}
        rows={[...HEROES]
          .sort((a, b) => maxPower(b) - maxPower(a))
          .slice(0, 10)
          .map((h, i) => [i + 1, <><Stars n={h.rarity} /> <HeroLink h={h} /></>, <El e={h.element} />, ROLE_INFO[h.role].name, num(maxPower(h))])}
        align={["c", "l", "c", "c", "r"]}
      />
    </>
  );
}

function Battle() {
  return (
    <>
      <Contents />
      <H2>行動の順番</H2>
      <p>
        素早さに応じてたまるゲージが満タンになったキャラから動きます。素早さが倍なら2倍の回数動けます。{BATTLE.maxActions}回の行動で決着がつかなければ負けです。
      </p>
      <H2>必殺技とエネルギー</H2>
      <ul class="list1">
        <li>
          エネルギーが {BATTLE.energyFull} たまると、次の番に必殺技を撃ちます
        </li>
        <li>
          ふつうの攻撃1回で +{BATTLE.energyAct}、攻撃を受けると +{BATTLE.energyHit}
        </li>
        <li>
          パッシブ「{PASSIVE_INFO.first.name}」を持っていると、エネルギー{BATTLE.energyFull / 2}から始まります
        </li>
      </ul>
      <H2>ダメージの計算</H2>
      <p class="wk-formula">ダメージ ＝ 攻撃 × 倍率 × 攻撃 ÷（攻撃 ＋ 防御）× 属性 × 会心</p>
      <ul class="list1">
        <li>
          属性の倍率は<L to={P.elements} />を見てください
        </li>
        <li>
          会心は {pct(BATTLE.critRate)} で起きて {BATTLE.critMul}倍
        </li>
        <li>
          最後に ±{pct(BATTLE.spread)} のぶれがかかります
          <Note>ぶれが小さいので、戦力が少しでも上回るとほぼ勝ち、下回るとほぼ負けになります</Note>
        </li>
        <li>
          防御を下げる効果は重ねがけでき、最大で {pct(BATTLE.defDownCap)} まで下がります
        </li>
      </ul>
      <H2>狙われやすさ</H2>
      <p>ふつうの攻撃は、前の2人とタンクが狙われやすくなっています。タンクが挑発しているあいだは、そのタンクだけが狙われます。</p>
      <H2>戦力</H2>
      <p>キャラの強さの目安で、HP・攻撃・防御・素早さから計算します。★が高いほど少し上がります。ステージの推奨戦力は、そのステージを想定したチームの戦力の合計です。</p>
    </>
  );
}

function Elements() {
  return (
    <>
      <p>
        炎→風→地→水→炎 の順に有利（攻撃が {elemMul("fire", "wind")}倍）、逆向きは不利（{elemMul("wind", "fire")}倍）です。光と闇はお互いに{elemMul("light", "dark")}倍です。
      </p>
      <Contents />
      <H2>相性表</H2>
      <p>
        <Small>縦が攻撃する側、横が受ける側</Small>
      </p>
      <Table
        head={["", ...ELEMENTS.map((e) => <El e={e} />)]}
        rows={ELEMENTS.map((a) => [
          <El e={a} />,
          ...ELEMENTS.map((d) => {
            const m = elemMul(a, d);
            return m > 1 ? <Good>{m}</Good> : m < 1 ? <Bad>{m}</Bad> : <span class="small">{m}</span>;
          }),
        ])}
        align={["c", "c", "c", "c", "c", "c", "c"]}
      />
      <H2>章ごとの有利な属性</H2>
      <Table
        head={["章", "敵の属性", "有利な属性", "持っておきたい★5"]}
        rows={CHAPTERS.map((c, i) => {
          const good = strongVs(c.element);
          return [
            <L to={P.chapter(i + 1)}>{`第${i + 1}章 ${c.name}`}</L>,
            <El e={c.element} />,
            good.map((e) => <El e={e} />),
            HEROES.filter((h) => h.rarity === 5 && good.includes(h.element)).map((h, k) => (
              <>
                {k > 0 && "、"}
                <HeroLink h={h} />
              </>
            )),
          ];
        })}
      />
    </>
  );
}

function Roles() {
  return (
    <>
      <Contents />
      <H2>役割</H2>
      <p>役割ごとに、ふつうの攻撃と必殺技の動きが違います。★5の必殺技には追加の効果が付きます。</p>
      <Table
        head={["役割", "動き", "★3の必殺技の例", "★5の必殺技の例"]}
        rows={ROLES.map((r) => [
          <b>
            {ROLE_INFO[r].icon} {ROLE_INFO[r].name}
          </b>,
          ROLE_INFO[r].desc,
          HEROES.find((h) => h.role === r && h.rarity === 3)?.skill.desc ?? "-",
          HEROES.find((h) => h.role === r && h.rarity === 5)?.skill.desc ?? "-",
        ])}
      />
      <H2>パッシブ</H2>
      <p>★4は1つ、★5は2つのパッシブを持っています。</p>
      <Table
        head={["パッシブ", "効果", "持っているキャラ"]}
        rows={(Object.keys(PASSIVE_INFO) as (keyof typeof PASSIVE_INFO)[]).map((id) => [
          <b>{PASSIVE_INFO[id].name}</b>,
          PASSIVE_INFO[id].desc,
          HEROES.filter((h) => h.passives.includes(id)).map((h, k) => (
            <>
              {k > 0 && "、"}
              <HeroLink h={h} />
            </>
          )),
        ])}
      />
    </>
  );
}

function HeroList() {
  const rows = [...HEROES].sort((a, b) => b.rarity - a.rarity || ELEMENTS.indexOf(a.element) - ELEMENTS.indexOf(b.element));
  return (
    <>
      <p>
        全{HEROES.length}人。見出しを押すと並べ替えられます。能力値は Lv1、最大戦力は Lv{MAX_LV}・限界突破{MAX_RANK}・凸なしの値です。
      </p>
      <Table
        head={["", "★", "名前", "属性", "役割", "HP", "攻撃", "防御", "素早さ", "最大戦力", "必殺技"]}
        rows={rows.map((h) => [
          <Emblem spec={heroSpec(h)} size={32} animate={false} />,
          <Stars n={h.rarity} />,
          <>
            <HeroLink h={h} />
            <br />
            <Small>{h.title}</Small>
          </>,
          <El e={h.element} />,
          ROLE_INFO[h.role].name,
          num(heroStats(h, 1, 0, 0).hp),
          heroStats(h, 1, 0, 0).atk,
          heroStats(h, 1, 0, 0).def,
          heroStats(h, 1, 0, 0).spd,
          num(maxPower(h)),
          h.skill.name,
        ])}
        sort={rows.map((h) => {
          const s = heroStats(h, 1, 0, 0);
          return [0, h.rarity, h.name, ELEMENTS.indexOf(h.element), ROLES.indexOf(h.role), s.hp, s.atk, s.def, s.spd, maxPower(h), h.skill.name];
        })}
        align={["c", "c", "l", "c", "c", "r", "r", "r", "r", "r", "l"]}
      />
    </>
  );
}

function Hero({ h }: { h: HeroDef }) {
  const levels: [number, number][] = [
    [1, 0],
    [levelCap(0), 0],
    [levelCap(2), 2],
    [MAX_LV, MAX_RANK],
  ];
  const good = CHAPTERS.flatMap((c, i) => (elemMul(h.element, c.element) > 1 ? [i + 1] : []));
  const bad = CHAPTERS.flatMap((c, i) => (elemMul(c.element, h.element) > 1 ? [i + 1] : []));
  const same = HEROES.filter((x) => x.element === h.element && x.id !== h.id);
  return (
    <>
      <div class="wk-flex">
        <div class="wk-portrait">
          <Emblem spec={heroSpec(h)} size={120} animate={false} />
        </div>
        <InfoBox
          title={
            <>
              <Stars n={h.rarity} /> {h.name}
            </>
          }
          rows={[
            ["称号", h.title],
            ["属性", <L to={P.elements}><El e={h.element} /></L>],
            ["役割", `${ROLE_INFO[h.role].icon} ${ROLE_INFO[h.role].name}（${ROLE_INFO[h.role].desc}）`],
            ["入手", <L to={P.summon}>召喚{h.rarity === 5 ? "・★5確定チケット" : ""}</L>],
          ]}
        />
      </div>
      <H3>必殺技：{h.skill.name}</H3>
      <p>{h.skill.desc}</p>
      {h.passives.length > 0 && (
        <>
          <H3>パッシブ</H3>
          <ul class="list1">
            {h.passives.map((p) => (
              <li>
                <b>{PASSIVE_INFO[p].name}</b>：{PASSIVE_INFO[p].desc}
              </li>
            ))}
          </ul>
        </>
      )}
      <H3>能力値</H3>
      <Table
        head={["Lv", "限界突破", "HP", "攻撃", "防御", "素早さ", "戦力"]}
        rows={[
          ...levels.map(([lv, rank]) => {
            const s = heroStats(h, lv, rank, 0);
            return [lv, rank, num(s.hp), num(s.atk), num(s.def), s.spd, num(powerOf(s, h.rarity))];
          }),
          (() => {
            const s = heroStats(h, MAX_LV, MAX_RANK, MAX_DUPES);
            return [`${MAX_LV}（${MAX_DUPES}凸）`, MAX_RANK, num(s.hp), num(s.atk), num(s.def), s.spd, num(powerOf(s, h.rarity))];
          })(),
        ]}
        align={["c", "c", "r", "r", "r", "r", "r"]}
      />
      <H3>使いどころ</H3>
      <ul class="list1">
        <li>
          <Good>有利</Good>な章：{good.length ? good.map((n, k) => (<>{k > 0 && "、"}<L to={P.chapter(n)}>第{n}章</L></>)) : "なし"}
        </li>
        <li>
          <Bad>不利</Bad>な章：{bad.length ? bad.map((n, k) => (<>{k > 0 && "、"}<L to={P.chapter(n)}>第{n}章</L></>)) : "なし"}
        </li>
      </ul>
      <H3>同じ属性のキャラ</H3>
      <p>
        {same.map((x, k) => (
          <>
            {k > 0 && "、"}
            <Stars n={x.rarity} />
            <HeroLink h={x} />（{ROLE_INFO[x.role].name}）
          </>
        ))}
      </p>
    </>
  );
}

function Summon() {
  // 今週と、その先3週ぶんの月曜の切り替わり直後
  const weeks = [0, 1, 2, 3].map((k) => (k === 0 ? Date.now() : Date.now() + msToNextWeek() + (k - 1) * 7 * 86400_000 + 60_000));
  return (
    <>
      <Contents />
      <H2>提供割合</H2>
      <ul class="list1">
        {gachaRuleLines().map((l) => (
          <li>{l}</li>
        ))}
        <li>はじめての10連は★5が1人確定</li>
      </ul>
      <H2>値段</H2>
      <ul class="list1">
        <li>
          1回 💎{PULL_GEMS}、10連 💎{num(PULL_GEMS * 10)}
        </li>
        <li>
          ピックアップは <ItemText r={{ item: RP.pticket, n: 1 }} />、常設は <ItemText r={{ item: RP.ticket, n: 1 }} /> でも引けます
        </li>
        <li>
          <ItemText r={{ item: RP.ssr, n: 1 }} /> を使うと、常設の★5から1人が出ます
        </li>
      </ul>
      <H2>ピックアップの予定</H2>
      <p>
        ピックアップのキャラは毎週月曜{RESET_HOUR}時に入れ替わります（今週のぶんは残り {fmtCountdown(msToNextWeek())}）。
      </p>
      <Table
        head={["週", "★5", "★4"]}
        rows={weeks.map((t, k) => {
          const h = pickupHeroOf(HEROES, t);
          return [
            k === 0 ? <b>今週</b> : `${fmtDate(t).slice(0, 10)} から`,
            <>
              <El e={h.element} /> <HeroLink h={h} />
            </>,
            pickupFoursOf(HEROES, t).map((x, i) => (
              <>
                {i > 0 && "、"}
                <HeroLink h={x} />
              </>
            )),
          ];
        })}
      />
      <H2>星屑の交換所</H2>
      <p>
        凸が最大のキャラが重なると星屑になります。交換所の回数は毎週月曜に戻ります。
      </p>
      <Table
        head={["交換するもの", "星屑", "1週間の回数"]}
        rows={DUST_SHOP.map((x) => [<ItemText r={x.reward} />, `✨${x.cost}`, x.limit])}
        align={["l", "r", "r"]}
      />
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

function Grow() {
  const marks = [10, 20, 30, 40, 50, 60, 70].filter((l) => l <= MAX_LV);
  const cum = (to: number, f: (l: number) => number) => Array.from({ length: to - 1 }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0);
  return (
    <>
      <Contents />
      <H2>レベル</H2>
      <p>
        経験値アイテムとゴールドでレベルを上げます。上限は限界突破で上がり、最大はLv{MAX_LV}です。
      </p>
      <Table
        head={["経験値アイテム", "経験値"]}
        rows={Object.entries(EXP_VALUE).map(([id, v]) => [<ItemText r={{ item: id, n: 1 }} />, num(v)])}
        align={["l", "r"]}
      />
      <Table
        head={["Lv", "次のLvまでの経験値", "次のLvまでのゴールド", "Lv1からの経験値の合計", "Lv1からのゴールドの合計"]}
        rows={marks.map((l) => [l, num(expNeed(l)), num(goldNeed(l)), num(cum(l, expNeed)), num(cum(l, goldNeed))])}
        align={["c", "r", "r", "r", "r"]}
      />
      <H2>限界突破</H2>
      <p>
        レベルが上限に届いたら、属性ごとの結晶とゴールドで限界突破します。限界突破1回ごとに素早さも少し上がります。
      </p>
      <Table
        head={["限界突破", "上限Lv", "要るもの（炎の例）"]}
        rows={Array.from({ length: MAX_RANK }, (_, r) => [`${r}→${r + 1}`, `${levelCap(r)}→${levelCap(r + 1)}`, <Rewards list={rankCost(r, "fire")} />])}
        align={["c", "c", "l"]}
      />
      <H2>凸（重なり）</H2>
      <p>
        同じキャラを召喚すると凸になり、1つにつき能力値が +{pct(DUPE_BONUS)}。最大{MAX_DUPES}凸で、それ以上は星屑に変わります。
      </p>
    </>
  );
}

function Adventure() {
  const vipFirst = VIP_THRESHOLDS.findIndex((_, lv) => vipPerks(lv).idleCapH > 0);
  return (
    <>
      <Contents />
      <H2>冒険</H2>
      <ul class="list1">
        <li>パーティは自動で次のステージに挑み、勝つと先へ進みます</li>
        <li>負けるとそのステージで足止めされ、倒せた中でいちばん先のステージでファームします</li>
        <li>育成や編成で、足止めされたときより戦力が上がると自動で1回挑み直します。「挑む」ボタンでいつでも挑めます</li>
        <li>
          章の最後のステージ（ボス）を初めて倒すと、ジェム{CHAPTER_CLEAR_GEMS}と <ItemText r={{ item: RP.ticket, n: 1 }} /> が足されます
        </li>
      </ul>
      <H2>ファーム（放置報酬）</H2>
      <ul class="list1">
        <li>
          ファーム中のステージの報酬が、1時間に{FARM_PER_HOUR}戦ぶんたまります。ジェムも1時間に{FARM_GEMS_PER_HOUR}個
        </li>
        <li>
          たまるのは最大{IDLE_CAP_H}時間ぶん（VIP{vipFirst}から伸びる）
        </li>
        <li>
          <ItemText r={{ item: "acct:drink", n: 1 }} /> でファーム{DRINK_FARM_H}時間ぶん、<ItemText r={{ item: RP.sweep, n: 1 }} /> で{SWEEP_FARM_MIN}分ぶんをすぐ受け取れます
        </li>
      </ul>
      <p>
        ファームの報酬はステージが先なほど多くなります。1時間あたりの量は<L to={P.list}>章ごとのページ</L>にあります。
      </p>
      <Caution>画面を開いたままにしていても、ファームの戦闘そのものからは報酬は出ません。報酬は時間で数えています。</Caution>
    </>
  );
}

function StageList() {
  return (
    <>
      <p>
        {CHAPTERS.length}章 × {STAGES.length / CHAPTERS.length}ステージ。推奨戦力は、想定した育成段階のチームの戦力です。
      </p>
      <Table
        head={["章", "敵の属性", "ステージ", "想定Lv", "推奨戦力", "有利な属性"]}
        rows={CHAPTERS.map((c, i) => {
          const list = STAGES.filter((s) => s.chapter === i + 1);
          return [
            <L to={P.chapter(i + 1)}>{`第${i + 1}章 ${c.name}`}</L>,
            <El e={c.element} />,
            `${list[0].id}〜${list[list.length - 1].id}`,
            `${list[0].refLevel}〜${list[list.length - 1].refLevel}`,
            `${num(list[0].power)}〜${num(list[list.length - 1].power)}`,
            strongVs(c.element).map((e) => <El e={e} />),
          ];
        })}
        align={["l", "c", "c", "c", "r", "c"]}
      />
      <H2>勝ちにくいステージ</H2>
      <p>
        想定の育成段階で、属性が「普通」のチームの勝率が低いステージです
        <Note>ステージを作るときに、想定したチームで何十回も戦わせて測った勝率です</Note>。
      </p>
      <Table
        head={["ステージ", "推奨戦力", "普通の勝率", "有利の勝率"]}
        rows={[...STAGES]
          .filter((s) => s.rates)
          .sort((a, b) => a.rates!.neutral - b.rates!.neutral)
          .slice(0, 8)
          .map((s) => [<L to={P.chapter(s.chapter)} hash={s.name}>{s.name}</L>, num(s.power), <Red>{pct(s.rates!.neutral)}</Red>, pct(s.rates!.adv)])}
        align={["l", "r", "r", "r"]}
      />
    </>
  );
}

function Chapter({ n }: { n: number }) {
  const c = CHAPTERS[n - 1];
  const list = STAGES.filter((s) => s.chapter === n);
  const good = strongVs(c.element);
  const picks = HEROES.filter((h) => h.rarity >= 4 && good.includes(h.element));
  return (
    <>
      <p class="stage-nav">
        {n > 1 ? <L to={P.chapter(n - 1)}>← 第{n - 1}章</L> : <span />} ｜ <L to={P.list}>ステージ一覧</L> ｜ {n < CHAPTERS.length ? <L to={P.chapter(n + 1)}>第{n + 1}章 →</L> : <span />}
      </p>
      <InfoBox
        title={`第${n}章 ${c.name}`}
        rows={[
          ["敵の属性", <El e={c.element} />],
          ["有利な属性", good.map((e) => <El e={e} />)],
          ["想定Lv", `${list[0].refLevel}〜${list[list.length - 1].refLevel}`],
          ["推奨戦力", `${num(list[0].power)}〜${num(list[list.length - 1].power)}`],
        ]}
      />
      {n >= 7 && <p>この章からは、ほかの属性の敵も混ざります。</p>}
      <H2>おすすめのキャラ</H2>
      <p>
        {picks.map((h, k) => (
          <>
            {k > 0 && "、"}
            <Stars n={h.rarity} />
            <HeroLink h={h} />（{ROLE_INFO[h.role].name}）
          </>
        ))}
      </p>
      {list.map((s) => (
        <>
          <H3 id={s.name}>
            {s.chapter}-{s.index} {s.boss && <Red>BOSS</Red>}
          </H3>
          <InfoBox
            rows={[
              ["敵", s.enemies.map((e, k) => (<>{k > 0 && "、"}{monster(e.monster).emoji}{monster(e.monster).name}</>))],
              ["想定Lv／推奨戦力", `${s.refLevel}／${num(s.power)}`],
              [
                "勝率（想定チーム）",
                s.rates ? (
                  <>
                    <Good>有利 {pct(s.rates.adv)}</Good>・普通 {pct(s.rates.neutral)}・<Bad>不利 {pct(s.rates.disadv)}</Bad>・不利でLv+8 {pct(s.rates.over)}
                  </>
                ) : (
                  "-"
                ),
              ],
              ["初回クリア", <Rewards list={s.firstRewards} />],
              ["ファーム（1時間）", <Rewards list={farmPerHour(s)} />],
            ]}
          />
        </>
      ))}
    </>
  );
}

function Dungeons() {
  return (
    <>
      <p>
        ダンジョンは育成の素材をまとめて集める場所です。どれも1日{DUNGEON_PER_DAY}回まで（負けたときは減りません）。レベルは前のレベルを倒すと開きます。
      </p>
      <Contents />
      {DUNGEONS.map((d, k) => {
        const list = DUNGEON_STAGES.filter((s) => Math.floor((s.id - 1000) / 10) === k);
        return (
          <>
            <H2>
              {d.icon} {d.name}
            </H2>
            <p>
              敵の属性：<El e={d.element} />（有利：{strongVs(d.element).map((e) => <El e={e} />)}）
            </p>
            <Table
              head={["レベル", "敵のLv", "推奨戦力", "報酬"]}
              rows={list.map((s) => [s.index, s.refLevel, num(s.power), <Rewards list={s.rewards} />])}
              align={["c", "r", "r", "l"]}
            />
          </>
        );
      })}
    </>
  );
}

function Monsters() {
  return (
    <>
      <p>冒険とダンジョンに出てくるモンスターです。ボスは HP が多く、必殺技が強力です。</p>
      <Table
        head={["", "名前", "属性", "役割", "出てくる章"]}
        rows={MONSTERS.map((m) => {
          const chs = [...new Set(STAGES.filter((s) => s.enemies.some((e) => e.monster === m.id)).map((s) => s.chapter))];
          return [
            <span class="wk-emoji">{m.emoji}</span>,
            <b>
              {m.name}
              {m.boss && <Red> BOSS</Red>}
            </b>,
            <El e={m.element} />,
            ROLE_INFO[m.role].name,
            chs.map((n, k) => (
              <>
                {k > 0 && "、"}
                <L to={P.chapter(n)}>{n}</L>
              </>
            )),
          ];
        })}
        align={["c", "l", "c", "c", "l"]}
      />
    </>
  );
}

function sources(): ItemSource[] {
  const out: ItemSource[] = [];
  for (const id of new Set(STAGES.flatMap((s) => s.firstRewards.map((r) => r.item)))) out.push({ item: id, where: "アルカナのステージの初回クリア", page: P.list });
  for (const id of new Set(STAGES.flatMap((s) => s.rewards.map((r) => r.item)))) out.push({ item: id, where: "アルカナのファーム（放置報酬）", page: P.adventure });
  out.push({ item: GEM, where: "アルカナのファーム（放置報酬）", page: P.adventure });
  for (const d of DUNGEONS) for (const r of d.reward(1)) out.push({ item: r.item, where: `アルカナのダンジョン「${d.name}」`, page: P.dungeon });
  out.push({ item: RP.dust, where: "アルカナで凸が最大のキャラが重なる", page: P.summon });
  for (const x of DUST_SHOP) out.push({ item: x.reward.item, where: "アルカナの星屑の交換所", page: P.summon });
  return out;
}

export const rpgWiki: GameWiki = {
  id: "rpg",
  name: G,
  icon: GAME_INFO.icon,
  pages: [
    { name: P.top, body: () => <Top /> },
    { name: P.battle, body: () => <Battle /> },
    { name: P.elements, body: () => <Elements /> },
    { name: P.roles, body: () => <Roles /> },
    { name: P.heroes, body: () => <HeroList /> },
    { name: P.summon, body: () => <Summon /> },
    { name: P.grow, body: () => <Grow /> },
    { name: P.adventure, body: () => <Adventure /> },
    { name: P.list, body: () => <StageList /> },
    ...CHAPTERS.map((_, i) => ({ name: P.chapter(i + 1), body: () => <Chapter n={i + 1} /> })),
    { name: P.dungeon, body: () => <Dungeons /> },
    { name: P.monsters, body: () => <Monsters /> },
    ...HEROES.map((h): WikiPage => ({ name: P.hero(h), body: () => <Hero h={h} /> })),
  ],
  menu: [P.top, P.battle, P.elements, P.heroes, P.summon, P.grow, P.adventure, P.list, P.dungeon],
  sources: sources(),
};
