import { useEffect, useRef, useState } from "preact/hooks";
import { Emblem, Icon } from "../../art/Art";
import { play } from "../../core/audio";
import { count, grant, pay, toast } from "../../core/economy";
import { GEM, item } from "../../core/items";
import { reportPlay, startOffer, track } from "../../core/progress";
import { commit, useSave } from "../../core/store";
import { weekKey } from "../../core/time";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { Badge, Btn, Help, List, Row, Section } from "../../ui/kit";
import { RewardRow } from "../../ui/widgets";
import { confetti } from "../../ui/fx";
import { simulate, type BattleResult } from "./battle";
import { BattleView } from "./BattleView";
import {
  ASC_UPGRADES, ASCEND, DUNGEON_PER_DAY, DUNGEON_STEP, DUST_SHOP, LEVEL, affordableLevels, ascendStones, elemMul, fmtBig, levelCost, nextMilestone, strongAgainst,
  type StageDef,
} from "./data";
import { ElemBadge, HeroCard, heroSpec } from "./HeroCard";
import { HeroPage, Heroes, seeHero } from "./Heroes";
import {
  adventureTarget, allyTeam, ascLv, ascend, autoTeam, buyAsc, canAscend, dungeon, dungeonMaxLv, dungeonUsed, enemyTeamOf, finishBattle, hero, levelUp, onKill,
  powerOfOwned, rpg, settleAway, stageLabel, teamPower, useSsrTicket, type OwnedHero,
} from "./logic";
import { ELEMENT_INFO, RP } from "./items";
import { Summon } from "./Summon";
import { DUNGEONS, MONSTERS } from "./gen";

type Tab = "adventure" | "heroes" | "summon" | "dungeon" | "ascend";

export function TeamEdit({ el }: { el?: StageDef["element"] }) {
  useSave();
  const st = rpg();
  const toggle = (id: string) => {
    if (st.team.includes(id)) st.team = st.team.filter((x) => x !== id);
    else if (st.team.length < 5) st.team.push(id);
    commit();
  };
  const list = Object.values(st.heroes).sort((a, b) => powerOfOwned(b) - powerOfOwned(a));
  return (
    <Sheet title={`パーティ編成（${st.team.length}/5）`}>
      <div class="flex items-center gap-2.5">
        <Btn small onClick={() => ((st.team = autoTeam()), commit())}>
          おまかせ（戦力順）
        </Btn>
        {el && (
          <Btn small onClick={() => ((st.team = autoTeam(el)), commit())}>
            おまかせ（{ELEMENT_INFO[el].icon}に有利）
          </Btn>
        )}
      </div>
      <div class="text-muted text-xs">先頭の2人は狙われやすい。タンクを前に置こう。戦力 {fmtBig(teamPower())}</div>
      <div class="hero-grid">
        {list.map((o) => (
          <HeroCard h={hero(o.id)} lv={o.lv} dupes={o.dupes} size={52} sel={st.team.includes(o.id)} onClick={() => toggle(o.id)} animate={false} />
        ))}
      </div>
    </Sheet>
  );
}

// ---- レベル上げ（ゴールド） ----

/** 上げるレベルの数。10・25 は次の10・25の倍数のレベルまで（23 から ×25 なら 25、次は 50）。"max" は持っているゴールドで上げられるだけ */
export type LvMode = 1 | 10 | 25 | "max";
const LV_MODES: { v: LvMode; label: string }[] = [
  { v: 1, label: "×1" },
  { v: 10, label: "×10" },
  { v: 25, label: "×25" },
  { v: "max", label: "最大" },
];

export function useLvMode(): [LvMode, (m: LvMode) => void] {
  const [mode, setMode] = useState<LvMode>(() => LV_MODES.find((m) => String(m.v) === localStorage.getItem("rpg-lvmode"))?.v ?? 1);
  return [mode, (m) => (localStorage.setItem("rpg-lvmode", String(m)), setMode(m))];
}

/** 上げるレベルの数。「最大」はゴールドが足りなければ1 */
export function lvStep(o: OwnedHero, mode: LvMode): number {
  if (mode === "max") return Math.max(1, affordableLevels(o.lv, count(RP.gold)));
  return (Math.floor(o.lv / mode) + 1) * mode - o.lv;
}

export function LvModeSwitch({ mode, setMode }: { mode: LvMode; setMode: (m: LvMode) => void }) {
  return (
    <div class="lv-mode" role="radiogroup" aria-label="上げる数">
      {LV_MODES.map((m) => (
        <button role="radio" aria-checked={mode === m.v} class={mode === m.v ? "on" : ""} onClick={() => (play("tap"), setMode(m.v))}>
          {m.label}
        </button>
      ))}
    </div>
  );
}

export function LvUpButton({ o, mode, compact }: { o: OwnedHero; mode: LvMode; compact?: boolean }) {
  const n = lvStep(o, mode);
  const cost = levelCost(o.lv, n);
  const ok = count(RP.gold) >= cost;
  return (
    <button
      class={`lv-up ${ok ? "ok" : ""} ${compact ? "compact" : ""}`}
      disabled={!ok}
      aria-label={`${hero(o.id).name}のレベルを${n}上げる`}
      onClick={() => {
        const before = o.lv;
        if (levelUp(o, n)) {
          play(Math.floor(o.lv / LEVEL.milestone) > Math.floor(before / LEVEL.milestone) ? "levelup" : "tap");
          if (Math.floor(o.lv / LEVEL.milestone) > Math.floor(before / LEVEL.milestone)) confetti(40);
        }
      }}
    >
      <b>▲Lv{n > 1 ? `+${n}` : ""}</b>
      <span>
        <Icon icon="geo:coin:45" size={12} />
        {fmtBig(cost)}
      </span>
    </button>
  );
}

/** 闘技場の下に並べる、パーティの5人とレベル上げのボタン */
function PartyLevels({ onHero }: { onHero: (id: string) => void }) {
  useSave();
  const st = rpg();
  const [mode, setMode] = useLvMode();
  return (
    <div class="party-lv">
      <div class="flex items-center justify-between gap-2">
        <span class="txt-edge text-sm font-black">
          戦力 <span class="tabular-nums">{fmtBig(teamPower())}</span>
        </span>
        <LvModeSwitch mode={mode} setMode={setMode} />
      </div>
      <div class="lv-grid">
        {st.team.map((id) => {
          const o = st.heroes[id];
          const ms = nextMilestone(o.lv);
          const left = ms - o.lv;
          return (
            <div class="lv-cell" key={id}>
              <button class="lv-face" aria-label={hero(id).name} onClick={() => (play("tap"), onHero(id))}>
                <Emblem spec={heroSpec(hero(id))} size={46} animate={false} />
                <ElemBadge el={hero(id).element} />
              </button>
              <div class="lv-num">
                Lv<b>{o.lv}</b>
              </div>
              <div class={`lv-ms ${left <= 3 ? "near" : ""}`} title={`Lv${ms}で能力×${LEVEL.milestoneMul}`}>
                <div style={{ width: `${((LEVEL.milestone - left) / LEVEL.milestone) * 100}%` }} />
              </div>
              {left <= 3 && <div class="lv-near">あと{left}で×{LEVEL.milestoneMul}</div>}
              <LvUpButton o={o} mode={mode} compact />
            </div>
          );
        })}
        {Array.from({ length: 5 - st.team.length }, () => (
          <button class="lv-cell lv-empty tile" onClick={() => openModal(() => <TeamEdit />)}>
            ＋
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- 冒険（闘技場） ----

interface Run {
  k: number;
  stage: StageDef;
  push: boolean;
  result: BattleResult;
}

interface Flash {
  k: number;
  kind: "clear" | "first" | "wall" | "close";
  text: string;
}

let runSeq = 0;

function Adventure({ onHero }: { onHero: (id: string) => void }) {
  useSave();
  const st = rpg();
  const [run, setRun] = useState<Run | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const timer = useRef(0);

  const start = () => {
    clearTimeout(timer.current);
    if (rpg().team.length === 0) return setRun(null);
    const t = adventureTarget();
    runSeq++;
    const result = simulate(allyTeam(), enemyTeamOf(t.stage), (Date.now() + runSeq * 7919) & 0xffffff);
    setRun({ k: runSeq, stage: t.stage, push: t.push, result });
  };

  useEffect(() => {
    // 開いたときに、留守のあいだの稼ぎを受け取る
    settleAway();
    return () => {
      clearTimeout(timer.current);
      rpg().idleAt = Date.now();
      commit();
    };
  }, []);
  useEffect(() => {
    if (st.team.length === 0) setRun(null);
    else if (!run) start();
  }, [st.team.length]);

  const finish = (r: Run) => {
    const out = finishBattle({ stage: r.stage, push: r.push }, r.result.win);
    let f: Omit<Flash, "k"> | null = null;
    if (out.kind === "first" || out.kind === "clear") {
      confetti(r.stage.boss ? 160 : 40);
      f = { kind: out.kind, text: `${stageLabel(r.stage.id)} クリア！` };
    } else if (out.kind === "wall") {
      if (out.newWall) startOffer("offer.rpg_lose", 30 * 60_000);
      f = (out.ratio ?? 0) >= 0.9 ? { kind: "close", text: "あと少し！レベルを上げて挑み直そう" } : { kind: "wall", text: "敗北…ファームして強くなろう" };
    }
    if (r.push) reportPlay("rpg", { win: r.result.win, xp: r.result.win ? 25 : 10 });
    setFlash(f ? { ...f, k: r.k } : null);
    start();
  };

  const kill = (r: Run) => (key: string) => {
    const e = r.result.init.enemies.find((x) => x.key === key);
    return e ? onKill(r.stage, e) : undefined;
  };

  const shown = run?.stage;
  return (
    <div class="adventure">
      {run ? (
        <BattleView key={run.k} result={run.result} el={run.stage.element} compact onKill={kill(run)} onDone={() => finish(run)}>
          <div class="ar-head">
            <b class="txt-edge">
              {stageLabel(run.stage.id)} {shown && shown.name.replace(/ \d+$/, "")}
            </b>
            {!run.push && <span class="ar-mode">ファーム</span>}
            {run.stage.boss && <span class="ar-mode boss">BOSS</span>}
          </div>
          {flash && (
            <div class={`ar-flash ${flash.kind}`} key={flash.k}>
              <b>{flash.text}</b>
            </div>
          )}
        </BattleView>
      ) : (
        <div class="ar-empty">
          <p>パーティにキャラを入れると冒険が始まる</p>
          <Btn tone="main" small onClick={() => openModal(() => <TeamEdit />)}>
            編成する
          </Btn>
        </div>
      )}
      <PartyLevels onHero={onHero} />
    </div>
  );
}

// ---- ダンジョン ----

function PreBattle({ stage, reward, onFight }: { stage: StageDef; reward: { item: string; n: number }[]; onFight: () => void }) {
  useSave();
  const st = rpg();
  const power = teamPower();
  const ratio = power / stage.power;
  const strong = strongAgainst(stage.element);
  return (
    <Sheet title={stage.name}>
      <div class="pb-enemies">
        {stage.enemies.map((e) => {
          const m = MONSTERS.find((x) => x.id === e.monster)!;
          return (
            <div class={`pb-enemy ${m.boss ? "boss" : ""}`}>
              <span class="pe-emoji">{m.emoji}</span>
              <small>{ELEMENT_INFO[m.element].icon}</small>
            </div>
          );
        })}
      </div>
      <div class="pb-adv">
        敵の属性 <ElemBadge el={stage.element} /> ／ 有利：{strong.map((e) => ELEMENT_INFO[e].icon + ELEMENT_INFO[e].name).join("・")}
      </div>
      <div class={`pb-power ${ratio >= 1.1 ? "ok" : ratio >= 0.9 ? "close" : "low"}`}>
        推奨戦力 {fmtBig(stage.power)} ／ あなた <b>{fmtBig(power)}</b>
        {ratio < 0.9 && <div class="text-xs">戦力不足。冒険でレベルを上げるか、有利な属性で挑もう</div>}
      </div>
      <div class="pb-team" onClick={() => openModal(() => <TeamEdit el={stage.element} />)}>
        {st.team.map((id) => (
          <div class="pbt">
            <Emblem spec={heroSpec(hero(id))} size={44} animate={false} />
            <span class={strong.includes(hero(id).element) ? "good" : elemMul(stage.element, hero(id).element) > 1 ? "bad" : ""}>{ELEMENT_INFO[hero(id).element].icon}</span>
          </div>
        ))}
        <span class="pbt-edit">編成 ›</span>
      </div>
      <div class="text-muted text-xs">勝ったときの報酬</div>
      <RewardRow rewards={reward} size={22} />
      <Btn tone="main" disabled={st.team.length === 0} onClick={onFight}>
        戦う
      </Btn>
    </Sheet>
  );
}

function Dungeon({ onBattle }: { onBattle: (kind: number, lv: number) => void }) {
  useSave();
  const max = dungeonMaxLv();
  return (
    <div class="dungeon">
      <div class="flex items-center gap-2 text-xs text-muted">
        <span class="flex-1">
          各ダンジョンは1日{DUNGEON_PER_DAY}回まで。負けたときは回数を使わない
        </span>
        <Help>
          ダンジョンのレベル1はステージ{DUNGEON_STEP}、レベル2はステージ{DUNGEON_STEP * 2}…と同じ強さで、そのステージを倒したことがあれば挑める。転生してもレベルは戻らないので、転生する前に高いレベルへ挑んでおくと素材を多くもらえる。
        </Help>
      </div>
      {DUNGEONS.map((d, k) => {
        const used = dungeonUsed(d.id);
        const lvs = Array.from({ length: Math.max(1, max) + 1 }, (_, i) => i + 1);
        return (
          <div class="dg-card" style={{ "--hue": ELEMENT_INFO[d.element].hue }}>
            <div class="dg-head">
              <span class="dg-icon">{d.icon}</span>
              <b>{d.name}</b>
              <ElemBadge el={d.element} />
              <span class="dg-left">
                残り {DUNGEON_PER_DAY - used}/{DUNGEON_PER_DAY}
              </span>
            </div>
            <div class="dg-desc">{d.desc}</div>
            <div class="dg-levels">
              {lvs.map((lv) => (
                <button class="dg-lv" disabled={lv > max || used >= DUNGEON_PER_DAY} onClick={() => onBattle(k, lv)}>
                  <b>Lv{lv}</b>
                  <small>{lv > max ? `${lv * DUNGEON_STEP}面で解放` : `推奨${fmtBig(dungeon(k, lv).power)}`}</small>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface DungeonBattle {
  kind: number;
  lv: number;
  stage: StageDef;
  result: BattleResult;
}

function DungeonResult({ b, onClose }: { b: DungeonBattle; onClose: () => void }) {
  const d = DUNGEONS[b.kind];
  const reward = d.reward(b.lv);
  // 結果の画面を作り直しても二重に渡らないように、最初に描いたときだけ渡す
  useState(() => {
    if (b.result.win) {
      rpg().dungeon.used[d.id] = dungeonUsed(d.id) + 1;
      track("rpg.dungeon");
      commit();
      grant(reward, { silent: true });
      confetti(100);
    }
    reportPlay("rpg", { win: b.result.win, xp: b.result.win ? 25 : 10 });
    return 0;
  });
  return (
    <div class={`pz-result ${b.result.win ? "win" : "lose"}`}>
      <div class="res-title">{b.result.win ? "勝利！" : "敗北…"}</div>
      <div class="res-stage">{b.stage.name}</div>
      {b.result.win ? (
        <RewardRow rewards={reward} size={28} />
      ) : (
        <div class="lose-tips">
          <p>
            💡 敵は {ELEMENT_INFO[b.stage.element].icon}
            {ELEMENT_INFO[b.stage.element].name}属性。{strongAgainst(b.stage.element).map((e) => ELEMENT_INFO[e].icon + ELEMENT_INFO[e].name).join("・")}属性のキャラで弱点を突こう
          </p>
          <p>
            💡 推奨戦力 {fmtBig(b.stage.power)}／今 {fmtBig(teamPower())}。冒険でレベルを上げてから挑もう
          </p>
          <p class="text-muted text-xs">負けたときは回数を使わない</p>
        </div>
      )}
      <Btn tone="main" onClick={onClose}>
        もどる
      </Btn>
    </div>
  );
}

// ---- 転生 ----

function Ascension() {
  useSave();
  const st = rpg();
  const stones = ascendStones(st.stage);
  const can = canAscend();
  const confirm = () =>
    openModal(() => (
      <Sheet title="転生する？">
        <p class="text-sm">
          今回のステージ（{stageLabel(Math.max(1, st.stage))}まで）・全キャラのレベル・ゴールドが戻る。キャラ・凸・覚醒・スキル・装備・転生の強化はそのまま残る。
        </p>
        <div class="asc-get">
          <Icon icon={item(RP.sigil).icon} size={36} />
          <b class="txt-edge">×{stones}</b>
        </div>
        <Btn
          tone="main"
          onClick={() => {
            closeModal();
            ascend();
            play("reveal5");
            confetti(220);
          }}
        >
          転生する
        </Btn>
      </Sheet>
    ));
  return (
    <div class="ascension">
      <div class="asc-hero panel">
        <div class="asc-glyph">✴️</div>
        <div class="flex-1">
          <div class="text-xs text-muted">今回いちばん先</div>
          <div class="txt-edge text-xl font-black">ステージ {st.stage}</div>
          <div class="text-xs text-muted">
            転生 {st.asc.n}回 ／ これまでの最高 ステージ {st.best}
          </div>
        </div>
        <div class="asc-stones well">
          <Icon icon={item(RP.sigil).icon} size={22} />
          <b>{count(RP.sigil)}</b>
        </div>
      </div>
      {can ? (
        <Btn tone="main" block onClick={confirm}>
          転生して星紋石 ×{stones} を受け取る
        </Btn>
      ) : (
        <div class="asc-lock well">ステージ{ASCEND.unlock}を倒すと転生できる（あと{ASCEND.unlock - st.stage}）</div>
      )}
      <Section title="転生の強化" aside={<Help>星紋石で買う。転生しても残る。転生でもらえる星紋石は、今回いちばん先まで倒したステージが先なほど多い。</Help>}>
        <List>
          {ASC_UPGRADES.map((u) => {
            const n = ascLv(u.id);
            const maxed = n >= u.max;
            const cost = u.cost(n);
            return (
              <Row
                icon={u.icon}
                action={
                  maxed ? (
                    <span class="text-muted text-xs font-bold">MAX</span>
                  ) : (
                    <Btn small disabled={count(RP.sigil) < cost} onClick={() => buyAsc(u.id) && (play("levelup"), confetti(40))}>
                      <Icon icon={item(RP.sigil).icon} size={14} /> {cost}
                    </Btn>
                  )
                }
              >
                <div class="font-bold">
                  {u.name}
                  {u.max > 1 && <span class="ml-1 text-xs text-muted">Lv{n}</span>}
                </div>
                <div class="text-xs text-muted">
                  {u.desc}{" "}
                  <b class="text-base-content">{maxed ? u.value(n) : `${u.value(n)} → ${u.value(n + 1)}`}</b>
                </div>
              </Row>
            );
          })}
        </List>
      </Section>
    </div>
  );
}

// ---- 交換所（召喚のタブの下） ----

function Exchange() {
  useSave();
  const st = rpg();
  if (st.dust.week !== weekKey()) st.dust = { week: weekKey(), bought: {} };
  return (
    <Section class="mt-5" title="星屑の交換所" aside={<span class="text-xs text-muted">✨ {count(RP.dust).toLocaleString("ja-JP")}・毎週リセット</span>}>
      <List>
        {DUST_SHOP.map((x) => {
          const n = st.dust.bought[x.id] ?? 0;
          return (
            <Row
              icon={<Icon icon={item(x.reward.item).icon} size={26} />}
              action={
                <Btn
                  small
                  disabled={n >= x.limit}
                  onClick={() => {
                    if (!pay([{ item: RP.dust, n: x.cost }])) return;
                    st.dust.bought[x.id] = n + 1;
                    commit();
                    grant([x.reward], { title: "交換しました" });
                  }}
                >
                  ✨ {x.cost}
                </Btn>
              }
            >
              <div class="font-bold">
                {item(x.reward.item).name} ×{x.reward.n}
              </div>
              <div class="text-xs text-muted">今週あと {x.limit - n} 回</div>
            </Row>
          );
        })}
      </List>
      {count(RP.ssr) > 0 && (
        <Btn
          class="mt-3"
          block
          onClick={() => {
            const r = useSsrTicket();
            if (r) {
              play("reveal5");
              confetti(200);
              openModal(() => (
                <Sheet title="★5 召喚！">
                  <div class="text-center">
                    <Emblem spec={heroSpec(r.hero)} size={200} />
                    <div class="sc-name">{r.hero.name}</div>
                    <div class="text-muted">{r.kind === "new" ? "NEW!" : r.kind === "dupe" ? "凸+1" : `星屑+${r.dust}`}</div>
                  </div>
                </Sheet>
              ));
            }
          }}
        >
          🌟 ★5確定チケットを使う（{count(RP.ssr)}）
        </Btn>
      )}
    </Section>
  );
}

// ---- 外枠 ----

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "adventure", label: "冒険", icon: "⚔️" },
  { id: "heroes", label: "キャラ", icon: "🃏" },
  { id: "summon", label: "召喚", icon: "🔮" },
  { id: "dungeon", label: "ダンジョン", icon: "🗝️" },
  { id: "ascend", label: "転生", icon: "✴️" },
];

function Dock({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  useSave();
  const st = rpg();
  const badge: Record<Tab, number> = {
    adventure: 0,
    heroes: st.fresh.length,
    summon: 0,
    dungeon: dungeonMaxLv() > 0 ? DUNGEONS.reduce((a, d) => a + (dungeonUsed(d.id) < DUNGEON_PER_DAY ? 1 : 0), 0) : 0,
    ascend: canAscend() ? 1 : 0,
  };
  return (
    <nav class="dock rpg-dock" role="tablist">
      {TABS.map((t) => (
        <button role="tab" aria-selected={tab === t.id} class={`relative ${tab === t.id ? "dock-active" : ""}`} onClick={() => (play("tap"), setTab(t.id))}>
          <span class="dock-icon">{t.icon}</span>
          <span class="dock-label">{t.label}</span>
          <Badge n={badge[t.id]} class="top-0 right-1/4" />
        </button>
      ))}
    </nav>
  );
}

function MuteButton() {
  const s = useSave();
  return (
    <button
      class="rpg-mute"
      aria-label={s.settings.sound ? "音を消す" : "音を出す"}
      onClick={() => {
        s.settings.sound = !s.settings.sound;
        commit();
      }}
    >
      {s.settings.sound ? "🔊" : "🔇"}
    </button>
  );
}

export function RpgScreen({ exit }: { exit: () => void }) {
  const s = useSave();
  const [tab, setTab] = useState<Tab>("adventure");
  const [battle, setBattle] = useState<DungeonBattle | null>(null);
  const [phase, setPhase] = useState<"fight" | "result">("fight");
  const [heroPage, setHeroPage] = useState<{ id: string; ids: string[] } | null>(null);
  const st = rpg();

  // 冒険のタブを離れているあいだも、留守と同じく稼ぎを数える。戻ったときは演出を出さずに受け取る
  const go = (t: Tab) => {
    if (t === "adventure" && tab !== "adventure") settleAway(true);
    setTab(t);
  };

  const fight = (kind: number, lv: number) => {
    closeModal();
    if (rpg().team.length === 0) {
      toast("パーティにキャラを入れよう", "⚠️");
      return;
    }
    if (dungeonUsed(DUNGEONS[kind].id) >= DUNGEON_PER_DAY) return;
    const stage = dungeon(kind, lv);
    const result = simulate(allyTeam(), enemyTeamOf(stage), Date.now() & 0xffffff);
    setBattle({ kind, lv, stage, result });
    setPhase("fight");
  };
  const open = (kind: number, lv: number) => openModal(() => <PreBattle stage={dungeon(kind, lv)} reward={DUNGEONS[kind].reward(lv)} onFight={() => fight(kind, lv)} />);

  if (battle) {
    return (
      <div class="game-shell rpg">
        {phase === "fight" ? (
          <BattleView result={battle.result} el={battle.stage.element} onDone={() => setPhase("result")}>
            <div class="ar-head">
              <b class="txt-edge">{battle.stage.name}</b>
            </div>
          </BattleView>
        ) : (
          <DungeonResult b={battle} onClose={() => setBattle(null)} />
        )}
      </div>
    );
  }
  if (heroPage) {
    const show = (id: string) => (seeHero(id), setHeroPage({ ...heroPage, id }));
    return (
      <div class="game-shell rpg">
        <HeroPage id={heroPage.id} ids={heroPage.ids} onMove={show} onBack={() => setHeroPage(null)} />
      </div>
    );
  }
  return (
    <div class="game-shell rpg has-dock">
      <div class="gs-top">
        <button class="back" onClick={exit}>
          ←
        </button>
        <span class="gs-title">✴️ アルカナ</span>
        <span class="flex-1" />
        <span class="rpg-res" data-fly={RP.gold}>
          <Icon icon="geo:coin:45" size={16} />
          <b>{fmtBig(s.inv[RP.gold] ?? 0)}</b>
        </span>
        <span class="rpg-res">
          💎<b>{(s.inv[GEM] ?? 0).toLocaleString("ja-JP")}</b>
        </span>
        <MuteButton />
      </div>
      {tab === "adventure" && <Adventure onHero={(id) => (seeHero(id), setHeroPage({ id, ids: st.team }))} />}
      {tab === "heroes" && <Heroes onOpen={(id, ids) => (seeHero(id), setHeroPage({ id, ids }), scrollTo(0, 0))} />}
      {tab === "summon" && (
        <>
          <Summon />
          <Exchange />
        </>
      )}
      {tab === "dungeon" && <Dungeon onBattle={open} />}
      {tab === "ascend" && <Ascension />}
      <Dock tab={tab} setTab={go} />
    </div>
  );
}

