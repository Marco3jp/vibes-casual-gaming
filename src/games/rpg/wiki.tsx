// 星紋のアルカナの攻略wikiのページ。数字は data.ts・battle.ts の定義と生成したキャラ・ステージの表から出す
import heroesData from "../../data/rpg-heroes.json";
import monstersData from "../../data/rpg-monsters.json";
import stagesData from "../../data/rpg-stages.json";
import shopData from "../../data/shop.json";
import { Emblem } from "../../art/Art";
import { RARITY_COLORS } from "../../art/emblem";
import { vipPerks, VIP_THRESHOLDS } from "../../content/common";
import { DRINK_FARM_H, GEM } from "../../core/items";
import type { Product } from "../../core/shop";
import { RESET_HOUR, fmtCountdown, msToNextWeek } from "../../core/time";
import { Bad, Caution, Contents, Good, H2, H3, InfoBox, ItemText, L, Note, Red, Rewards, Small, Table, num, pct, fmtDate, type GameWiki, type ItemSource, type WikiPage } from "../../wiki/parts";
import { BATTLE } from "./battle";
import {
  ASC_UPGRADES, ASCEND, AWAKEN_STEP, CRAFT_ORE, CRAFT_RATES, DUNGEON_PER_DAY, DUNGEON_STEP, DUPE_BONUS, DUST_SHOP, ELEM, GEAR_MAX_LV, GEAR_SLOTS, GEAR_SLOT_INFO, GEM_DROP, IDLE_CAP_H,
  KILL_GOLD, LEVEL, MAX_DUPES, MAX_RANK, PASSIVE_INFO, PULL_GEMS, RARITY_MUL, ROLE_INFO, SKILL_MAX, SKILL_STEP, SWEEP_FARM_MIN,
  ascendStones, awakenCost, elemMul, fmtBig, gachaRuleLines, gearUpCost, gearValue, heroStats, killGold, levelCost, levelMul, powerOf, skillCost,
  type HeroDef, type MonsterDef, type Role, type StageDef,
} from "./data";
import { DUNGEONS, STAGES_PER_CHAPTER, dungeonStage, stageAt, type StageTune } from "./gen";
import { heroSpec } from "./HeroCard";
import { FARM_BACK, RETRY_EVERY, RETRY_POWER } from "./idle";
import { GAME_INFO } from "./info";
import { ELEMENTS, ELEMENT_INFO, RP, type Element } from "./items";
import { pickupFoursOf, pickupHeroOf } from "./pickup";

const HEROES = heroesData as HeroDef[];
const MONSTERS = monstersData as MonsterDef[];
const CHAPTERS = (stagesData as { chapters: { name: string; element: Element }[] }).chapters;
const TUNE = (stagesData as { tune: StageTune }).tune;
/** 1巡目の10章ぶん。11章からは同じ景色を強くなった敵で回る */
const STAGES: StageDef[] = Array.from({ length: CHAPTERS.length * STAGES_PER_CHAPTER }, (_, i) => stageAt(i + 1, TUNE));
const PRODUCTS = (shopData.products as Product[]).filter((p) => p.game === "rpg");
const ROLES = Object.keys(ROLE_INFO) as Role[];
/** 強さを比べるときの目安のレベル */
const REF_LV = 100;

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
  ascend: `${G}/転生`,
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
const maxPower = (h: HeroDef, dupes = 0) => powerOf(heroStats(h, REF_LV, MAX_RANK, dupes), h.rarity);
const monster = (id: string) => MONSTERS.find((m) => m.id === id)!;

/** 今週のピックアップ。トップページのお知らせにも使う */
export function pickupNow() {
  const hero = pickupHeroOf(HEROES);
  return { hero, page: P.hero(hero), label: `${ELEMENT_INFO[hero.element].icon}${hero.title}・★5` };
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
          ["ステージ", `終わりなし（1章 ${STAGES_PER_CHAPTER}ステージ、${CHAPTERS.length}章の景色を繰り返す）`],
          ["今週のピックアップ", <HeroLink h={pick.hero} />],
        ]}
      />
      <p>{GAME_INFO.tagline}。闘技場ではいつも戦闘が流れていて、敵を倒すとゴールドが手に入ります。ゴールドでキャラのレベルを上げて先へ進み、進めなくなったら<L to={P.ascend}>転生</L>して強くなってやり直します。</p>
      <Contents />
      <H2>ページ</H2>
      <ul class="list1">
        {[P.battle, P.elements, P.roles, P.heroes, P.summon, P.grow, P.adventure, P.ascend, P.list, P.dungeon, P.monsters].map((p) => (
          <li>
            <L to={p} />
          </li>
        ))}
      </ul>
      <H2>序盤の進め方</H2>
      <ol class="list1">
        <li>最初にもらえる★3の5人で第1章を進める。ゴールドが貯まったら闘技場の下のボタンでレベルを上げる</li>
        <li>
          ジェムが貯まったら<L to={P.summon}>10連</L>。はじめての10連は★5が1人確定
        </li>
        <li>
          負けると<L to={P.adventure}>ファーム</L>に切り替わる。ファームで稼いだゴールドでレベルを上げると、自動で挑み直す
        </li>
        <li>
          章ごとに敵の属性が決まっているので、<L to={P.elements}>有利な属性</L>のキャラを入れると楽になる
        </li>
        <li>
          ステージ{ASCEND.unlock}を倒したら<L to={P.ascend}>転生</L>できる。進みが遅くなってきたら転生して、星紋石で強化する
        </li>
      </ol>
      <H2>最大戦力ランキング</H2>
      <p>
        Lv{REF_LV}・覚醒{MAX_RANK}・凸なし・装備なしのときの戦力です（全員は<L to={P.heroes} />）。
      </p>
      <Table
        head={["順位", "キャラ", "属性", "役割", "最大戦力"]}
        rows={[...HEROES]
          .sort((a, b) => maxPower(b) - maxPower(a))
          .slice(0, 10)
          .map((h, i) => [i + 1, <><Stars n={h.rarity} /> <HeroLink h={h} /></>, <El e={h.element} />, ROLE_INFO[h.role].name, fmtBig(maxPower(h))])}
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
      <p>キャラの強さの目安で、HP・攻撃・防御・素早さから計算します。★が高いほど少し上がります。ステージの推奨戦力は、レベルがステージの番号くらいの★5・★4・★4・★3・★3のチームの戦力の合計です。</p>
      <H2>見ているだけ</H2>
      <p>戦闘はいつも自動で流れます。スキップや倍速はありません。敵を倒すたびにゴールドが手に入るので、流れている時間がそのまま稼ぎになります。</p>
    </>
  );
}

function Elements() {
  return (
    <>
      <p>
        炎→風→地→水→炎 の順に有利（攻撃が {ELEM.strong}倍）、逆向きは不利（{ELEM.weak}倍）です。光と闇はお互いに{ELEM.strong}倍です。有利な属性でそろえると、レベル5つぶんくらい楽になります<Note>ステージに釣り合うチームで、勝率が5割になる戦力を比べた値です（npm run balance）。光と闇の章では、有利も不利も相手から同じだけ受けるので差が出ません</Note>。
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
          const good = strongVs(c.element).filter((e) => elemMul(c.element, e) <= 1);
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
        全{HEROES.length}人。見出しを押すと並べ替えられます。能力値は Lv1、Lv{REF_LV}の戦力は覚醒{MAX_RANK}・凸なし・装備なしの値です。
      </p>
      <Table
        head={["", "★", "名前", "属性", "役割", "HP", "攻撃", "防御", "素早さ", `Lv${REF_LV}の戦力`, "必殺技"]}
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
          fmtBig(maxPower(h)),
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
    [25, 0],
    [50, 0],
    [REF_LV, 0],
    [REF_LV, MAX_RANK],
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
        head={["Lv", "覚醒", "HP", "攻撃", "防御", "素早さ", "戦力"]}
        rows={[
          ...levels.map(([lv, rank]) => {
            const s = heroStats(h, lv, rank, 0);
            return [lv, rank, fmtBig(s.hp), fmtBig(s.atk), fmtBig(s.def), s.spd, fmtBig(powerOf(s, h.rarity))];
          }),
          (() => {
            const s = heroStats(h, REF_LV, MAX_RANK, MAX_DUPES);
            return [`${REF_LV}（${MAX_DUPES}凸）`, MAX_RANK, fmtBig(s.hp), fmtBig(s.atk), fmtBig(s.def), s.spd, fmtBig(powerOf(s, h.rarity))];
          })(),
        ]}
        align={["c", "c", "r", "r", "r", "r", "r"]}
      />
      <p>
        <Small>レベルは転生で戻ります。覚醒・凸・スキル・装備は残ります。</Small>
      </p>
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
  const marks = [1, 10, 24, 25, 50, 75, 100, 150, 200];
  const cum = (lv: number) => (lv <= 1 ? 0 : levelCost(1, lv - 1));
  return (
    <>
      <Contents />
      <H2>レベル（ゴールド）</H2>
      <p>
        ゴールドだけで上げます。闘技場の下のボタンか、キャラのページで上げられます（×1・×10・×25・最大を切り替えられる。×10と×25は次の10・25の倍数のレベルまで）。1レベルごとに能力が×{LEVEL.grow}、{LEVEL.milestone}の倍数のレベル（節目）でさらに×{LEVEL.milestoneMul}になります。レベルは<L to={P.ascend}>転生</L>すると戻ります。
      </p>
      <Table
        head={["Lv", "能力の倍率", "次のLvまで", "Lv1からの合計"]}
        rows={marks.map((l) => [l, `×${fmtBig(levelMul(l))}`, fmtBig(levelCost(l)), fmtBig(cum(l))])}
        align={["c", "r", "r", "r"]}
      />
      <H2>覚醒（結晶）</H2>
      <p>
        キャラの属性の結晶で上げます。1段ごとに能力 +{pct(AWAKEN_STEP)}・素早さ +2、最大{MAX_RANK}段。転生しても残ります。結晶は<L to={P.dungeon}>結晶の祭壇</L>とステージの初回クリアで手に入ります。
      </p>
      <Table
        head={["覚醒", "能力", "要るもの（炎の例）"]}
        rows={Array.from({ length: MAX_RANK }, (_, r) => [`${r}→${r + 1}`, `×${1 + AWAKEN_STEP * (r + 1)}`, <Rewards list={awakenCost(r, "fire")} />])}
        align={["c", "r", "l"]}
      />
      <H2>スキル（スキルの書）</H2>
      <p>
        必殺技の効果がスキルレベル1つごとに +{pct(SKILL_STEP)}、最大Lv{SKILL_MAX}。転生しても残ります。スキルの書は<L to={P.dungeon}>知恵の書庫</L>で手に入ります。
      </p>
      <Table
        head={["スキルLv", "必殺技の効果", "要るスキルの書"]}
        rows={Array.from({ length: SKILL_MAX - 1 }, (_, i) => [`${i + 1}→${i + 2}`, `×${(1 + SKILL_STEP * (i + 1)).toFixed(2)}`, skillCost(i + 1)])}
        align={["c", "r", "r"]}
      />
      <H2>装備（鉱石）</H2>
      <p>
        鉱石{CRAFT_ORE}個で、武器・防具・護符のどれかを作ります。1人に1つずつ着けられ、転生しても残ります。強化は+{GEAR_MAX_LV}まで。鉱石は<L to={P.dungeon}>鉱石の坑道</L>とボスの初回クリアで手に入ります。
      </p>
      <ul class="list1">
        {GEAR_SLOTS.map((g) => (
          <li>
            {GEAR_SLOT_INFO[g].icon} {GEAR_SLOT_INFO[g].name}：{GEAR_SLOT_INFO[g].desc}が上がる{g === "charm" && "（武器・防具の半分）"}
          </li>
        ))}
      </ul>
      <Table
        head={["レア度", "作ったときの確率", "+0の効果", `+${GEAR_MAX_LV}の効果`, `+${GEAR_MAX_LV}までの鉱石`]}
        rows={CRAFT_RATES.map((r, k) => {
          const rarity = k + 1;
          const total = Array.from({ length: GEAR_MAX_LV }, (_, l) => gearUpCost({ rarity, lv: l })).reduce((a, b) => a + b, 0);
          return [<span style={{ color: RARITY_COLORS[rarity] }}>{"★".repeat(rarity)}</span>, pct(r), `+${pct(gearValue({ rarity, lv: 0, slot: "weapon" }))}`, `+${pct(gearValue({ rarity, lv: GEAR_MAX_LV, slot: "weapon" }))}`, num(total)];
        })}
        align={["c", "r", "r", "r", "r"]}
      />
      <H2>凸（重なり）</H2>
      <p>
        同じキャラを召喚すると凸になり、1つにつき能力値が +{pct(DUPE_BONUS)}。最大{MAX_DUPES}凸で、それ以上は星屑に変わります。★ごとの能力の差は ★4 が×{RARITY_MUL[4]}、★5 が×{RARITY_MUL[5]}（★3 と比べて）です。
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
        <li>闘技場ではいつも戦闘が流れていて、勝つと次のステージへ進みます</li>
        <li>
          負けると、倒したいちばん先のステージから{FARM_BACK}つ戻ったステージでファームします。ファームでも負けるときは、勝てるところまでさらに戻ります
        </li>
        <li>
          戦力が負けたときの{RETRY_POWER}倍を超えるか、ファームを{RETRY_EVERY}回するたびに、自動で挑み直します
        </li>
        <li>
          ステージを初めて倒すとジェムと結晶。章の最後（ボス）を初めて倒すと、さらに <ItemText r={{ item: RP.ticket, n: 1 }} />・スキルの書・鉱石が足されます。転生したあとに同じステージを倒しても、初回の報酬は出ません
        </li>
      </ul>
      <H2>敵を倒すとゴールド</H2>
      <p>
        敵1体のゴールドは {KILL_GOLD.base} × {KILL_GOLD.grow}^(ステージ−1)、ボスは{KILL_GOLD.bossMul}倍。<L to={P.ascend}>黄金の星紋</L>で増えます。ジェムも1体につき{pct(GEM_DROP)}の確率で出ます。
      </p>
      <Table head={["ステージ", "敵1体", "ボス"]} rows={[1, 10, 25, 50, 100, 150, 200].map((s) => [s, fmtBig(killGold(s)), fmtBig(killGold(s, true))])} align={["c", "r", "r"]} />
      <H2>留守のあいだ</H2>
      <ul class="list1">
        <li>闘技場を開いていないあいだも、ファームのステージを流していたものとして、倒せた数のゴールドとジェムがたまります。次に闘技場を開いたときに受け取ります</li>
        <li>倒せる数は、今のパーティでファームのステージを何回か戦わせて、1戦の時間と倒した数から出します。強くなるほど速く倒せるので、たまる量も増えます</li>
        <li>
          たまるのは最大{IDLE_CAP_H}時間ぶん（VIP{vipFirst}と時の星紋で伸びる）
        </li>
        <li>
          <ItemText r={{ item: "acct:drink", n: 1 }} /> でファーム{DRINK_FARM_H}時間ぶん、<ItemText r={{ item: RP.sweep, n: 1 }} /> で{SWEEP_FARM_MIN}分ぶんのゴールドをすぐ受け取れます
        </li>
      </ul>
      <Caution>冒険のタブから離れているあいだは、闘技場の戦闘は止まり、留守と同じ数え方になります。</Caution>
    </>
  );
}

function Ascend() {
  return (
    <>
      <Contents />
      <H2>転生とは</H2>
      <p>
        ステージ{ASCEND.unlock}を倒すと転生できます。転生すると、今回のステージ・全キャラのレベル・ゴールドが最初に戻り、今回いちばん先まで倒したステージに応じた <ItemText r={{ item: RP.sigil, n: 1 }} /> をもらえます。キャラ・凸・覚醒・スキル・装備・転生の強化は残ります。
      </p>
      <Table head={["倒したステージ", "星紋石"]} rows={[40, 60, 80, 100, 120, 150, 200, 250].map((s) => [s, num(ascendStones(s))])} align={["c", "r"]} />
      <p>
        <Small>進みが遅くなってきたら転生するのが目安です。1日4回・15分ずつ遊ぶと、1回目の転生は2日目ごろになります（npm run balance）。</Small>
      </p>
      <H2>転生の強化</H2>
      <Table
        head={["強化", "効果", "最大", "1段目", "2段目", "3段目", "4段目", "5段目"]}
        rows={ASC_UPGRADES.map((u) => [
          <b>
            {u.icon} {u.name}
          </b>,
          `${u.desc}：${u.value(1)}${u.max > 1 ? `、${u.value(2)}…` : ""}`,
          u.max > 100 ? "なし" : u.max,
          ...[0, 1, 2, 3, 4].map((n) => (n < u.max ? num(u.cost(n)) : "-")),
        ])}
        align={["l", "l", "c", "r", "r", "r", "r", "r"]}
      />
    </>
  );
}

function StageList() {
  const marks = [1, 8, 16, 25, 40, 60, 80, 100, 150, 200, 300];
  return (
    <>
      <p>
        ステージに終わりはありません。1章は{STAGES_PER_CHAPTER}ステージで、{CHAPTERS.length}章の景色を繰り返します（第{CHAPTERS.length + 1}章からは「{CHAPTERS[0].name} II」のように2巡目）。敵はステージ1つごとに×{(stageAt(2, TUNE).scale / stageAt(1, TUNE).scale).toFixed(2)}くらい強くなります。
      </p>
      <Table
        head={["章", "敵の属性", "ステージ", "有利な属性"]}
        rows={CHAPTERS.map((c, i) => [
          <L to={P.chapter(i + 1)}>{`第${i + 1}章 ${c.name}`}</L>,
          <El e={c.element} />,
          `${i * STAGES_PER_CHAPTER + 1}〜${(i + 1) * STAGES_PER_CHAPTER}`,
          strongVs(c.element).map((e) => <El e={e} />),
        ])}
        align={["l", "c", "c", "c"]}
      />
      <H2>ステージごとの強さ</H2>
      <p>
        推奨戦力は、レベルがステージの番号くらいの★5・★4・★4・★3・★3のチームの戦力です。普通の相性で、ふだんのステージは7割ほど、各章の6〜7面は6割、ボスは5割ほど勝てる強さにしてあります。
      </p>
      <Table
        head={["ステージ", "敵の数", "推奨戦力", "敵1体のゴールド"]}
        rows={marks.map((n) => {
          const s = stageAt(n, TUNE);
          return [`${n}（${s.chapter}-${s.index}${s.boss ? " BOSS" : ""}）`, s.enemies.length, fmtBig(s.power), fmtBig(killGold(n))];
        })}
        align={["l", "c", "r", "r"]}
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
          ["推奨戦力", `${fmtBig(list[0].power)}〜${fmtBig(list[list.length - 1].power)}`],
          ["2巡目", `第${n + CHAPTERS.length}章（ステージ${(n + CHAPTERS.length - 1) * STAGES_PER_CHAPTER + 1}〜）`],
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
              ["推奨戦力", fmtBig(s.power)],
              ["敵1体のゴールド", fmtBig(killGold(s.id))],
              ["初回クリア", <Rewards list={s.firstRewards} />],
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
        ダンジョンは、転生しても残る強化の素材を集める場所です。どれも1日{DUNGEON_PER_DAY}回まで（負けたときは減りません）。レベル k はステージ k×{DUNGEON_STEP} と同じ強さで、そのステージを倒したことがあれば挑めます。転生してもレベルは閉じないので、転生する前の強いうちに高いレベルへ挑んでおくと多くもらえます。
      </p>
      <Contents />
      {DUNGEONS.map((d, k) => (
        <>
          <H2>
            {d.icon} {d.name}
          </H2>
          <p>
            {d.desc}。敵の属性：<El e={d.element} />（有利：{strongVs(d.element).map((e) => <El e={e} />)}）
          </p>
          <Table
            head={["レベル", "開くステージ", "推奨戦力", "報酬"]}
            rows={[1, 2, 3, 5, 8, 12, 20].map((lv) => [lv, lv * DUNGEON_STEP, fmtBig(dungeonStage(k, lv, TUNE).power), <Rewards list={d.reward(lv)} />])}
            align={["c", "r", "r", "l"]}
          />
        </>
      ))}
    </>
  );
}

function Monsters() {
  return (
    <>
      <p>冒険とダンジョンに出てくるモンスターです。ボスは HP が多く、必殺技が強力です。2巡目からは同じモンスターが強くなって出てきます。</p>
      <Table
        head={["", "名前", "属性", "役割", "出てくる章（1巡目）"]}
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
  out.push({ item: RP.gold, where: "アルカナで敵を倒す（留守のあいだも）", page: P.adventure });
  out.push({ item: GEM, where: "アルカナで敵を倒す（たまに）", page: P.adventure });
  out.push({ item: RP.sigil, where: "アルカナで転生する", page: P.ascend });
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
    { name: P.ascend, body: () => <Ascend /> },
    { name: P.list, body: () => <StageList /> },
    ...CHAPTERS.map((_, i) => ({ name: P.chapter(i + 1), body: () => <Chapter n={i + 1} /> })),
    { name: P.dungeon, body: () => <Dungeons /> },
    { name: P.monsters, body: () => <Monsters /> },
    ...HEROES.map((h): WikiPage => ({ name: P.hero(h), body: () => <Hero h={h} /> })),
  ],
  menu: [P.top, P.battle, P.elements, P.heroes, P.summon, P.grow, P.adventure, P.ascend, P.list, P.dungeon],
  sources: sources(),
};
