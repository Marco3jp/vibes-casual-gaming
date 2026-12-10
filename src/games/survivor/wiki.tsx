// ネオンサバイバーの攻略wikiのページ。数字は data.ts の定義と生成したステージの表から出す
import stagesData from "../../data/survivor-stages.json";
import shopData from "../../data/shop.json";
import { vipPerks, VIP_THRESHOLDS } from "../../content/common";
import { GEM } from "../../core/items";
import type { Product } from "../../core/shop";
import { fmtMinSec } from "../../core/time";
import { Bad, Caution, Contents, Good, H2, H3, InfoBox, ItemText, L, Note, Rewards, Small, Table, num, pct, type GameWiki, type WikiPage } from "../../wiki/parts";
import {
  CHARS, CLEAR_GEMS, DOUBLE_COIN_GEMS, DTYPE_NAME, ENEMIES, FREE_REROLLS, HARD, LOADOUT, MASTERY, META, MILESTONE_GEMS, MILESTONE_GEMS_HARD, PASSIVES, REVIVE_GEMS, WEAPONS, WEAPON_MAX,
  masteryCost, metaCost, passiveEffect,
  type DType, type EnemyDef, type SurvivorStage, type WeaponDef,
} from "./data";
import { MASTERY_PROFILES, META_PROFILES, STAGE_PROFILE, advantage } from "./gen";
import { GAME_INFO } from "./info";
import { SV } from "./items";
import { glowSpriteUrl } from "./render";
import { ELITE_EVERY } from "./sim";

const STAGES = stagesData as SurvivorStage[];
const PRODUCTS = (shopData.products as Product[]).filter((p) => p.game === "survivor");
const G = GAME_INFO.name;
const P = {
  top: G,
  rules: `${G}/基本ルール`,
  chars: `${G}/キャラ`,
  weapons: `${G}/武器`,
  evo: `${G}/進化`,
  passives: `${G}/パッシブ`,
  enemies: `${G}/敵`,
  meta: `${G}/パワーアップ`,
  list: `${G}/ステージ一覧`,
  stage: (id: number) => `${G}/ステージ${id}`,
};
const DTYPES = Object.keys(DTYPE_NAME) as DType[];
const PATTERN_TEXT: Record<SurvivorStage["boss"]["pattern"], string> = {
  ring: "全方位に弾を輪の形に撃つ",
  spiral: "回りながら2方向へ弾を撃ち続ける",
  burst: "こちらへ5方向の弾をまとめて撃つ",
};

function Shape({ shape, hue, ghost = false, size = 28 }: { shape: string; hue: number; ghost?: boolean; size?: number }) {
  return (
    <span class="wk-dark">
      <img src={glowSpriteUrl(shape, hue, 14, 62, ghost)} width={size} height={size} alt="" />
    </span>
  );
}

const EnemyShape = ({ e, size }: { e: EnemyDef; size?: number }) => <Shape shape={e.shape} hue={e.hue} ghost={e.trait === "ghost"} size={size} />;

/** 倍率の表示。1より大きい（弱点）は緑、小さいは赤 */
function Mul({ v }: { v: number | undefined }) {
  const x = v ?? 1;
  if (x > 1) return <Good>×{x}</Good>;
  if (x < 1) return <Bad>×{x}</Bad>;
  return <span class="small">×1</span>;
}

const weaponLink = (w: WeaponDef) => <L to={P.weapons} hash={w.name}>{w.name}</L>;
/** 熟練度を 0 から lv まで上げるコイン */
const masteryTotal = (lv: number) => Array.from({ length: lv }, (_, k) => masteryCost(k)).reduce((a, b) => a + b, 0);
/** 段階の強化をそろえるコイン。熟練度は持ち込む武器とパッシブのぶん */
const profileCost = (name: string) =>
  META.reduce((a, m) => a + Array.from({ length: META_PROFILES[name][m.id] ?? 0 }, (_, lv) => metaCost(m, lv)).reduce((x, y) => x + y, 0), 0) +
  masteryTotal(MASTERY_PROFILES[name]) * (LOADOUT.weapons + LOADOUT.passives);

// ---- ページ ----

function Top() {
  return (
    <>
      <InfoBox
        title={`${GAME_INFO.icon} ${G}`}
        rows={[
          ["ジャンル", `サバイバーアクション（${GAME_INFO.genre}）`],
          ["ステージ数", STAGES.length],
          ["1プレイ", `ボスは ${fmtMinSec(STAGES[0].bossAt * 1000)} に出現。倒せばクリア`],
          ["ゲームの通貨", <ItemText r={{ item: SV.coin, n: 1 }} />],
        ]}
      />
      <p>
        押し寄せる図形の群れを、自動で撃つ武器でしのぐアクション。レベルアップで武器とパッシブを選んで強くなり、最後に出てくるボスを倒せばクリアです。
      </p>
      <p>
        ステージごとに多く出てくる敵が違い、<b>敵の弱点の攻撃の種類を持った武器を選ぶ</b>と楽に進めます。
      </p>
      <Contents />
      <H2>ページ</H2>
      <ul class="list1">
        {[P.rules, P.chars, P.weapons, P.evo, P.passives, P.enemies, P.meta, P.list].map((p) => (
          <li>
            <L to={p} />
          </li>
        ))}
      </ul>
      <H2>ステージと弱点の早見表</H2>
      <StageSummary />
    </>
  );
}

function StageSummary() {
  return (
    <Table
      head={["ステージ", "多い敵", "有利", "不利", "ボス", "目安の強化"]}
      rows={STAGES.map((s, i) => {
        const adv = advantage(s);
        return [
          <L to={P.stage(s.id)}>{`${s.id} ${s.name}`}</L>,
          s.featured.map((id) => ENEMIES.find((e) => e.id === id)!.name).join("・"),
          <Good>{adv.good.map((d) => DTYPE_NAME[d]).join("・") || "-"}</Good>,
          <Bad>{adv.bad.map((d) => DTYPE_NAME[d]).join("・") || "-"}</Bad>,
          s.boss.name,
          <L to={P.meta} hash="強化の段階">{STAGE_PROFILE[i]}</L>,
        ];
      })}
      align={["l", "l", "c", "c", "l", "c"]}
    />
  );
}

function Rules() {
  const vipFirst = VIP_THRESHOLDS.findIndex((_, lv) => vipPerks(lv).coinBonus > 0);
  return (
    <>
      <Contents />
      <H2>1プレイの流れ</H2>
      <ol class="list1">
        <li>キャラの初期武器1つで始まる。画面をドラッグ（PC は WASD）で動く。攻撃は自動</li>
        <li>敵を倒すと経験値。レベルが上がると、持ち込んだ武器かパッシブを3つから1つ選ぶ</li>
        <li>
          {ELITE_EVERY}秒ごとに精鋭（大きくて硬い敵）が出る。倒すと宝箱を落とし、まれにコイン袋も落とす
        </li>
        <li>
          {fmtMinSec(STAGES[0].bossAt * 1000)} にボスが出る。倒せばクリア
        </li>
      </ol>
      <H2>レベルアップと選択肢</H2>
      <ul class="list1">
        <li>
          選択肢は、持っている武器の強化・新しい武器・パッシブから3つ。出てくるのは<L to={P.rules} hash="持ち込みと熟練度">持ち込み</L>に入れたものだけ
        </li>
        <li>
          気に入らなければ引き直せる。無料で引き直せるのは1プレイ{FREE_REROLLS}回（<L to={P.meta}>パワーアップ</L>の「引き直し」で増える）。使い切ったら <ItemText r={{ item: SV.reroll, n: 1 }} /> を使う
        </li>
        <li>
          武器がLv{WEAPON_MAX}で、対になるパッシブを持っていると<L to={P.evo}>進化</L>を選べるようになる。進化は宝箱からも出る。選択肢には、その武器やパッシブで進化する相手も書いてある
        </li>
        <li>
          <ItemText r={{ item: SV.dash, n: 1 }} /> を使うと、レベル3から始まる
        </li>
      </ul>
      <H2 id="持ち込みと熟練度">持ち込みと熟練度</H2>
      <ul class="list1">
        <li>
          ロビーの「持ち込み」で、レベルアップに出す武器を{LOADOUT.weapons}つ（1つはキャラの初期武器で外せない）、<L to={P.passives}>パッシブ</L>を{LOADOUT.passives}つ選ぶ。1回のプレイで持てる数も同じ
        </li>
        <li>武器と、それを進化させるパッシブを両方持ち込むと、枠の ✨ が光る</li>
        <li>「おまかせ」は、選んでいるステージで有利な攻撃の武器と、先頭2つの武器の進化の相方・パワー・ヘイストを入れる</li>
        <li>
          枠を押すと熟練度を上げられる。1段階ごとに、武器は威力、パッシブは効果が{Math.round(MASTERY.per * 100)}%増える（最大{MASTERY.max}段階）。値段は<L to={P.meta} hash="熟練度">パワーアップ</L>
        </li>
      </ul>
      <H2>倒れたとき</H2>
      <p>
        <ItemText r={{ item: SV.revive, n: 1 }} /> か、ジェムでその場で復活できます。ジェムの値段は1回目 💎{REVIVE_GEMS}、2回目 💎{REVIVE_GEMS * 2}、3回目 💎{REVIVE_GEMS * 3} と上がります。
      </p>
      <H2>報酬</H2>
      <ul class="list1">
        <li>ネオンコインは、拾ったコイン・倒した数・生き残った秒数から決まる。クリアすると1.5倍、後半のステージほど多い</li>
        <li>
          <L to={P.meta}>パワーアップ</L>の「強欲」と VIP（VIP{vipFirst}から）でさらに増える
        </li>
        <li>結果の画面で 💎{DOUBLE_COIN_GEMS} を払うと、コインをもう1回ぶんもらえる</li>
        <li>
          初回クリアで <ItemText r={{ item: GEM, n: CLEAR_GEMS.normal }} />（ハードは <ItemText r={{ item: GEM, n: CLEAR_GEMS.hard }} />）
        </li>
      </ul>
      <Table
        head={["ステージ", "初回クリアのおまけ", "ハードの初回クリアのおまけ"]}
        rows={Object.keys(MILESTONE_GEMS).map((id) => [
          <L to={P.stage(Number(id))}>ステージ{id}</L>,
          <ItemText r={{ item: GEM, n: MILESTONE_GEMS[Number(id)] }} />,
          <ItemText r={{ item: GEM, n: MILESTONE_GEMS_HARD[Number(id)] ?? 0 }} />,
        ])}
      />
      <H2>ハードモード</H2>
      <p>
        一度クリアしたステージでは、ハードモードを選べます。敵の HP が{HARD.hp}倍、受けるダメージが{HARD.dmg}倍になるかわりに、コインが{HARD.coins}倍です。
      </p>
    </>
  );
}

function Chars() {
  return (
    <>
      <p>キャラごとに初期武器と能力のボーナスが違います。ネオンコインか <ItemText r={{ item: SV.charTicket, n: 1 }} /> で解放します。</p>
      <Table
        head={["", "名前", "初期武器", "攻撃の種類", "ボーナス", "解放"]}
        rows={CHARS.map((c) => {
          const w = WEAPONS.find((x) => x.id === c.weapon)!;
          return [<Shape shape={c.shape} hue={c.hue} />, <b>{c.name}</b>, weaponLink(w), DTYPE_NAME[w.dtype], c.bonusText, c.cost ? `🪙${num(c.cost)}` : "最初から"];
        })}
        align={["c", "l", "l", "c", "l", "r"]}
      />
      <p>
        初期武器の攻撃の種類が、そのキャラの得意なステージを決めます。<L to={P.top} hash="ステージと弱点の早見表">ステージと弱点の早見表</L>と見比べてください。
      </p>
    </>
  );
}

function Weapons() {
  return (
    <>
      <p>武器はレベル1〜{WEAPON_MAX}。間隔は秒で、短いほど速く撃ちます。範囲・数・貫通は武器ごとに意味が少し違います（説明を見てください）。威力は熟練度で上がります。</p>
      <Contents />
      <H2>一覧</H2>
      <Table
        head={["武器", "種類", `Lv1→${WEAPON_MAX} 威力`, `Lv1→${WEAPON_MAX} 間隔`, "進化"]}
        rows={WEAPONS.map((w) => [weaponLink(w), DTYPE_NAME[w.dtype], `${w.levels[0].dmg}→${w.levels[WEAPON_MAX - 1].dmg}`, `${w.levels[0].cd}→${w.levels[WEAPON_MAX - 1].cd}`, w.evo ? w.evo.name : "-"])}
        sort={WEAPONS.map((w) => [w.name, w.dtype, w.levels[WEAPON_MAX - 1].dmg, w.levels[WEAPON_MAX - 1].cd, w.evo?.name ?? ""])}
        align={["l", "c", "r", "r", "l"]}
      />
      {WEAPONS.map((w) => {
        const char = CHARS.find((c) => c.weapon === w.id);
        const pas = PASSIVES.find((p) => p.id === w.evo?.passive);
        return (
          <>
            <H3 id={w.name}>{w.name}</H3>
            <p>
              <b>{DTYPE_NAME[w.dtype]}</b>：{w.desc}
              {char && <>。{char.name}の初期武器</>}
            </p>
            <Table
              head={["Lv", "威力", "間隔", "数", "範囲", "貫通"]}
              rows={w.levels.map((l, i) => [i + 1, l.dmg, l.cd, l.count, l.area, l.pierce >= 99 ? "∞" : l.pierce])}
              align={["c", "r", "r", "r", "r", "r"]}
            />
            {w.evo && pas && (
              <p>
                進化：<b>{w.evo.name}</b>（Lv{WEAPON_MAX} ＋ {pas.icon}{pas.name}）— {w.evo.desc}
              </p>
            )}
          </>
        );
      })}
    </>
  );
}

function Evo() {
  return (
    <>
      <p>
        武器がLv{WEAPON_MAX}のときに、対になるパッシブを1つでも持っていると、レベルアップや宝箱の選択肢に進化が出ます。進化は選択肢の中でいちばん強い強化です。武器とパッシブは1つずつ組になっているので、進化させたい武器の相方をロビーで<L to={P.rules} hash="持ち込みと熟練度">持ち込んで</L>おきましょう。
      </p>
      <Table
        head={["武器", "要るパッシブ", "進化後", "効果"]}
        rows={WEAPONS.filter((w) => w.evo).map((w) => {
          const p = PASSIVES.find((x) => x.id === w.evo!.passive)!;
          return [weaponLink(w), `${p.icon} ${p.name}`, <b>{w.evo!.name}</b>, w.evo!.desc];
        })}
      />
      {WEAPONS.some((w) => !w.evo) && (
        <p>
          進化の無い武器：{WEAPONS.filter((w) => !w.evo).map((w, i) => (
            <>
              {i > 0 && "、"}
              {weaponLink(w)}
            </>
          ))}
        </p>
      )}
    </>
  );
}

function Passives() {
  return (
    <>
      <p>パッシブは持っているだけで効果がある強化です。効果は熟練度で、1段階ごとに{Math.round(MASTERY.per * 100)}%増えます（下の表は熟練度0のとき）。</p>
      <Table
        head={["", "名前", "効果（Lvごと）", "最大Lv", "進化に使う武器"]}
        rows={PASSIVES.map((p) => [
          p.icon,
          <b>{p.name}</b>,
          Array.from({ length: p.max }, (_, lv) => p.text(passiveEffect(p, lv + 1, 0))).join(" → "),
          p.max,
          WEAPONS.filter((w) => w.evo?.passive === p.id).map((w, i) => (
            <>
              {i > 0 && "、"}
              {weaponLink(w)}
            </>
          )),
        ])}
        align={["c", "l", "l", "r", "l"]}
      />
    </>
  );
}

function Enemies() {
  return (
    <>
      <p>
        攻撃の種類ごとのダメージの倍率です。<Good>緑</Good>は弱点（ダメージが増える）、<Bad>赤</Bad>は耐性（ダメージが減る）。HP は1面の始めの値で、ステージと時間で増えます。
      </p>
      <Contents />
      <H2>雑魚</H2>
      <Table
        head={["", "名前", "HP", "速さ", "ダメージ", ...DTYPES.map((d) => DTYPE_NAME[d]), "特徴"]}
        rows={ENEMIES.map((e) => [<EnemyShape e={e} />, <b id={e.name}>{e.name}</b>, e.hp, e.speed, e.dmg, ...DTYPES.map((d) => <Mul v={e.resist[d]} />), e.hint])}
        sort={ENEMIES.map((e) => [0, e.name, e.hp, e.speed, e.dmg, ...DTYPES.map((d) => e.resist[d] ?? 1), e.hint])}
        align={["c", "l", "r", "r", "r", "c", "c", "c", "c", "l"]}
      />
      <H2>ボス</H2>
      <Table
        head={["ステージ", "ボス", "HP", ...DTYPES.map((d) => DTYPE_NAME[d]), "攻撃"]}
        rows={STAGES.map((s) => [<L to={P.stage(s.id)}>{s.id}</L>, <b>{s.boss.name}</b>, num(s.bossHp), ...DTYPES.map((d) => <Mul v={s.boss.resist[d]} />), PATTERN_TEXT[s.boss.pattern]])}
        align={["c", "l", "r", "c", "c", "c", "c", "l"]}
      />
    </>
  );
}

function Meta() {
  return (
    <>
      <p>ロビーのパワーアップは、ネオンコインで永続的に能力を上げます。どのキャラにも効果があります。</p>
      <Contents />
      <H2>パワーアップの一覧</H2>
      <Table
        head={["", "名前", "最大", "効果（最大のとき）", "次のLvの値段", "最大までの合計"]}
        rows={META.map((m) => [
          m.icon,
          <b>{m.name}</b>,
          m.max,
          m.text(m.max),
          Array.from({ length: Math.min(m.max, 5) }, (_, lv) => num(metaCost(m, lv))).join(" → ") + (m.max > 5 ? " …" : ""),
          `🪙${num(Array.from({ length: m.max }, (_, lv) => metaCost(m, lv)).reduce((a, b) => a + b, 0))}`,
        ])}
        align={["c", "l", "c", "l", "l", "r"]}
      />
      <H2 id="熟練度">熟練度</H2>
      <p>
        持ち込みの枠から、武器とパッシブを1つずつ強くします。1段階ごとに武器は威力、パッシブは効果が{Math.round(MASTERY.per * 100)}%増えます。値段はどの武器・パッシブも同じです。
      </p>
      <Table
        head={["段階", ...Array.from({ length: MASTERY.max }, (_, k) => k + 1), "合計"]}
        rows={[["値段", ...Array.from({ length: MASTERY.max }, (_, k) => `🪙${num(masteryCost(k))}`), `🪙${num(masteryTotal(MASTERY.max))}`]]}
      />
      <H2 id="強化の段階">強化の段階</H2>
      <p>
        ステージの強さは、下の段階まで強化したプレイヤーが越えられるように作られています
        <Note>ボスの HP は、その段階のボットがボスが出た時点の火力で30秒ほどで倒せる量に決めてあります</Note>。
      </p>
      <Table
        head={["段階", "強化のレベル", "熟練度", "合計のコイン", "目安のステージ"]}
        rows={Object.keys(META_PROFILES).map((name) => [
          <b>{name}</b>,
          Object.entries(META_PROFILES[name])
            .map(([id, lv]) => `${META.find((m) => m.id === id)?.name}${lv}`)
            .join("・") || "なし",
          MASTERY_PROFILES[name],
          `🪙${num(profileCost(name))}`,
          STAGE_PROFILE.flatMap((p, i) => (p === name ? [i + 1] : [])).join("・") || "-",
        ])}
        align={["c", "l", "c", "r", "c"]}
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

function StageList() {
  return (
    <>
      <p>どのステージも {fmtMinSec(STAGES[0].bossAt * 1000)} にボスが出ます。HP倍率は始めの値で、1分ごとに「伸び」のぶん増えます。</p>
      <Table
        head={["ステージ", "HP倍率", "1分の伸び", "ダメージ倍率", "ボス", "ボスHP"]}
        rows={STAGES.map((s) => [<L to={P.stage(s.id)}>{`${s.id} ${s.name}`}</L>, `×${s.hpMul}`, `+${pct(s.hpGrowth)}`, `×${s.dmgMul}`, s.boss.name, num(s.bossHp)])}
        align={["l", "r", "r", "r", "l", "r"]}
      />
      <H2>弱点の早見表</H2>
      <StageSummary />
    </>
  );
}

/** 出現数を数える区切り。30秒ごとと、ボスが出たあとの30秒 */
function spans(s: SurvivorStage): [number, number][] {
  const out: [number, number][] = [];
  for (let t = 0; t < s.bossAt; t += 30) out.push([t, Math.min(t + 30, s.bossAt)]);
  out.push([s.bossAt, s.bossAt + 30]);
  return out;
}

function Stage({ s }: { s: SurvivorStage }) {
  const i = s.id - 1;
  const adv = advantage(s);
  const goodWeapons = WEAPONS.filter((w) => adv.good.includes(w.dtype));
  const badWeapons = WEAPONS.filter((w) => adv.bad.includes(w.dtype));
  const goodChars = CHARS.filter((c) => goodWeapons.some((w) => w.id === c.weapon));
  const ids = [...new Set(s.waves.flatMap((w) => Object.keys(w.rates)))];
  const prev = STAGES.find((x) => x.id === s.id - 1);
  const next = STAGES.find((x) => x.id === s.id + 1);
  const swarm = (id: string) => (ENEMIES.find((e) => e.id === id)!.trait === "swarm" ? 4 : 1);
  return (
    <>
      <p class="stage-nav">
        {prev ? <L to={P.stage(prev.id)}>← {prev.name}</L> : <span />} ｜ <L to={P.list}>ステージ一覧</L> ｜ {next ? <L to={P.stage(next.id)}>{next.name} →</L> : <span />}
      </p>
      <InfoBox
        title={`ステージ${s.id} ${s.name}`}
        rows={[
          ["多い敵", s.featured.map((id) => ENEMIES.find((e) => e.id === id)!.name).join("・")],
          ["有利な攻撃", <Good>{adv.good.map((d) => DTYPE_NAME[d]).join("・") || "なし"}</Good>],
          ["不利な攻撃", <Bad>{adv.bad.map((d) => DTYPE_NAME[d]).join("・") || "なし"}</Bad>],
          ["敵のHP倍率", `×${s.hpMul}（1分ごとに +${pct(s.hpGrowth)}）`],
          ["敵のダメージ倍率", `×${s.dmgMul}`],
          ["ボス", `${s.boss.name}（${fmtMinSec(s.bossAt * 1000)} に出現・HP ${num(s.bossHp)}・ハードは ${num(s.bossHp * HARD.hp)}）`],
          ["目安の強化", <L to={P.meta} hash="強化の段階">{`「${STAGE_PROFILE[i]}」（🪙${num(profileCost(STAGE_PROFILE[i]))}ぶん）`}</L>],
        ]}
      />
      <H3>おすすめの武器とキャラ</H3>
      {goodWeapons.length ? (
        <p>
          有利な攻撃の武器：
          {goodWeapons.map((w, k) => (
            <>
              {k > 0 && "、"}
              {weaponLink(w)}
            </>
          ))}
          {goodChars.length > 0 && <>。初期武器が有利なキャラは {goodChars.map((c) => c.name).join("・")}</>}
        </p>
      ) : (
        <p>弱点の偏りが小さいステージです。好きな武器で火力を伸ばしましょう。</p>
      )}
      {badWeapons.length > 0 && (
        <p>
          <Bad>耐性でダメージが減る武器</Bad>：
          {badWeapons.map((w, k) => (
            <>
              {k > 0 && "、"}
              {weaponLink(w)}
            </>
          ))}
        </p>
      )}
      <H3>出てくる敵</H3>
      <p>
        <Small>30秒あたりのおおよその出現数{ids.some((id) => swarm(id) > 1) ? "（スウォームは4体ずつ固まって出る）" : ""}。ボスが出たあとは雑魚が半分になります。</Small>
      </p>
      <Table
        head={["敵", ...spans(s).map(([a, b]) => `${fmtMinSec(a * 1000)}〜${fmtMinSec(b * 1000)}`)]}
        rows={ids.map((id) => {
          const e = ENEMIES.find((x) => x.id === id)!;
          return [
            <span class="nw">
              <EnemyShape e={e} size={20} /> <L to={P.enemies} hash={e.name}>{e.name}</L>
            </span>,
            ...spans(s).map(([a, b]) => {
              const n = s.waves.filter((w) => w.t0 >= a && w.t1 <= b).reduce((acc, w) => acc + (w.rates[id] ?? 0) * (w.t1 - w.t0), 0) * swarm(id);
              return n ? Math.round(n) : "-";
            }),
          ];
        })}
        align={["l", "r", "r", "r", "r", "r"]}
      />
      <H3>ボス：{s.boss.name}</H3>
      <p>
        {PATTERN_TEXT[s.boss.pattern]}。攻撃の種類ごとの倍率：
        {DTYPES.map((d, k) => (
          <>
            {k > 0 && "／"}
            {DTYPE_NAME[d]} <Mul v={s.boss.resist[d]} />
          </>
        ))}
      </p>
      {s.id === STAGES.length && <Caution>最後のステージ。ボスはすべての攻撃に少し強いので、進化した武器をそろえてから挑みましょう。</Caution>}
    </>
  );
}

const stagePages: WikiPage[] = STAGES.map((s) => ({ name: P.stage(s.id), body: () => <Stage s={s} /> }));

export const survivorWiki: GameWiki = {
  id: "survivor",
  name: G,
  icon: GAME_INFO.icon,
  pages: [
    { name: P.top, body: () => <Top /> },
    { name: P.rules, body: () => <Rules /> },
    { name: P.chars, body: () => <Chars /> },
    { name: P.weapons, body: () => <Weapons /> },
    { name: P.evo, body: () => <Evo /> },
    { name: P.passives, body: () => <Passives /> },
    { name: P.enemies, body: () => <Enemies /> },
    { name: P.meta, body: () => <Meta /> },
    { name: P.list, body: () => <StageList /> },
    ...stagePages,
  ],
  menu: [P.top, P.rules, P.chars, P.weapons, P.evo, P.enemies, P.meta, P.list],
  sources: [
    { item: SV.coin, where: "サバイバーを遊び終えたとき", page: P.rules },
    { item: GEM, where: "サバイバーのステージの初回クリア", page: P.rules },
  ],
};
