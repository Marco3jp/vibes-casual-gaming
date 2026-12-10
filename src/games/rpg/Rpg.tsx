import { useEffect, useRef, useState } from "preact/hooks";
import { Emblem, Icon } from "../../art/Art";
import { play } from "../../core/audio";
import { count, grant, pay, toast } from "../../core/economy";
import { GEM, item, type Reward } from "../../core/items";
import { reportPlay, startOffer, track, trackMax } from "../../core/progress";
import { commit, useSave, useTick } from "../../core/store";
import { weekKey } from "../../core/time";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { Btn, Section, Tabs } from "../../ui/kit";
import { RewardRow } from "../../ui/widgets";
import { confetti } from "../../ui/fx";
import { simulate, type BattleResult } from "./battle";
import { BattleView } from "./BattleView";
import { CHAPTER_CLEAR_GEMS, FARM_PER_HOUR, SWEEP_FARM_MIN, elemMul, strongAgainst, type StageDef } from "./data";
import { DUNGEONS } from "./gen";
import { ElemBadge, HeroCard, heroSpec } from "./HeroCard";
import { HeroPage, Heroes, seeHero } from "./Heroes";
import {
  CHAPTERS, DUNGEON_STAGES, MONSTERS, STAGES, adventureTarget, allyTeam, autoTeam, claimIdle, dungeonUsed, enemyTeamOf, farmNow, farmStage,
  hero, idleCapH, idlePreview, nextStage, powerOfOwned, rpg, settleIdle, teamPower, useSsrTicket,
} from "./logic";
import { ELEMENT_INFO, RP } from "./items";
import { Summon } from "./Summon";

type Tab = "adventure" | "heroes" | "summon" | "dungeon" | "exchange";

function TeamBar({ onEdit }: { onEdit: () => void }) {
  useSave();
  const st = rpg();
  return (
    <div class="team-bar" onClick={onEdit}>
      <div class="tb-heroes">
        {st.team.map((id) => (
          <Emblem spec={heroSpec(hero(id))} size={40} animate={false} />
        ))}
        {Array.from({ length: 5 - st.team.length }, () => (
          <span class="tb-empty">＋</span>
        ))}
      </div>
      <div class="tb-power">
        <small>戦力</small>
        <b>{teamPower().toLocaleString("ja-JP")}</b>
      </div>
    </div>
  );
}

function TeamEdit({ el }: { el?: StageDef["element"] }) {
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
      <div class="text-muted text-xs">先頭の2人は狙われやすい。タンクを前に置こう。戦力 {teamPower().toLocaleString("ja-JP")}</div>
      <div class="hero-grid">
        {list.map((o) => (
          <HeroCard h={hero(o.id)} lv={o.lv} dupes={o.dupes} size={52} sel={st.team.includes(o.id)} onClick={() => toggle(o.id)} animate={false} />
        ))}
      </div>
    </Sheet>
  );
}

function stageStars(r: BattleResult): number {
  if (!r.win) return 0;
  return r.deaths === 0 ? 3 : r.deaths <= 1 ? 2 : 1;
}

const label = (s: StageDef) => `${s.chapter}-${s.index}`;

function AdvantageTip({ el }: { el: StageDef["element"] }) {
  return (
    <div class="pb-adv">
      敵の属性 <ElemBadge el={el} /> ／ 有利：{strongAgainst(el).map((e) => ELEMENT_INFO[e].icon + ELEMENT_INFO[e].name).join("・")}
    </div>
  );
}

function PreBattle({ stage, onFight }: { stage: StageDef; onFight: () => void }) {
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
              <small>
                {ELEMENT_INFO[m.element].icon} Lv{e.level}
              </small>
            </div>
          );
        })}
      </div>
      <AdvantageTip el={stage.element} />
      <div class={`pb-power ${ratio >= 1.1 ? "ok" : ratio >= 0.9 ? "close" : "low"}`}>
        推奨戦力 {stage.power.toLocaleString("ja-JP")} ／ あなた <b>{power.toLocaleString("ja-JP")}</b>
        {ratio < 0.9 && <div class="text-xs">戦力不足。レベル上げか、有利な属性で挑もう</div>}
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
      <div class="text-muted text-xs">クリア報酬</div>
      <RewardRow rewards={stage.rewards} size={22} />
      <Btn tone="main" disabled={st.team.length === 0} onClick={onFight}>
        戦う
      </Btn>
    </Sheet>
  );
}

interface Run {
  k: number;
  stage: StageDef;
  /** 次のステージへの挑戦。false ならファーム */
  push: boolean;
  result: BattleResult;
}

interface Flash {
  k: number;
  kind: "clear" | "wall" | "farm" | "retreat";
  text: string;
  rewards?: Reward[];
}

let runSeq = 0;

function Adventure({ speed, setSpeed, onGrow }: { speed: number; setSpeed: (n: number) => void; onGrow: () => void }) {
  useSave();
  useTick(5000);
  const st = rpg();
  const [run, setRun] = useState<Run | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const timer = useRef(0);

  const start = (forcePush = false) => {
    clearTimeout(timer.current);
    setFlash(null);
    if (rpg().team.length === 0) return setRun(null);
    const next = nextStage();
    const t = forcePush && next ? { stage: next, push: true } : adventureTarget();
    runSeq++;
    const result = simulate(allyTeam(), enemyTeamOf(t.stage), (Date.now() + runSeq * 7919) & 0xffffff);
    setRun({ k: runSeq, stage: t.stage, push: t.push, result });
  };

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (st.team.length === 0) setRun(null);
    else if (!run) start();
  }, [st.team.length]);

  const finish = (r: Run) => {
    const win = r.result.win;
    let f: Omit<Flash, "k">;
    if (r.push) {
      if (win) {
        // ファームするステージが変わるので、ここまでの放置報酬を前のステージの報酬で貯めておく
        settleIdle();
        const prev = st.cleared[r.stage.id] ?? 0;
        const rewards = prev ? r.stage.rewards : r.stage.firstRewards;
        st.cleared[r.stage.id] = Math.max(prev, stageStars(r.result));
        st.wall = undefined;
        track("rpg.stage");
        trackMax("rpg.maxstage", r.stage.id);
        commit();
        grant(rewards, { silent: !r.stage.boss, title: `第${r.stage.chapter}章 クリア！` });
        confetti(r.stage.boss ? 200 : 70);
        f = { kind: "clear", text: `${label(r.stage)} クリア！`, rewards: r.stage.boss ? undefined : rewards };
      } else {
        st.wall = { stage: r.stage.id, power: teamPower() };
        commit();
        startOffer("offer.rpg_lose", 30 * 60_000);
        f = { kind: "wall", text: `${label(r.stage)} で足止め` };
      }
      reportPlay("rpg", { win, xp: win ? 25 : 10 });
    } else {
      if (win) track("rpg.stage");
      f = win ? { kind: "farm", text: "ファーム中" } : { kind: "retreat", text: "撤退…" };
    }
    setFlash({ ...f, k: r.k });
    timer.current = window.setTimeout(() => start(), (r.push ? 2200 : 900) / Math.sqrt(speed));
  };

  const next = nextStage();
  const farm = farmStage();
  const wall = st.wall && next && st.wall.stage === next.id ? next : null;
  const ratio = wall ? teamPower() / wall.power : 1;
  const idle = idlePreview();
  const shown = run?.stage ?? next ?? farm;
  const chStages = STAGES.filter((x) => x.chapter === shown.chapter);
  return (
    <div class="adventure">
      {run ? (
        <BattleView key={run.k} result={run.result} speed={speed} setSpeed={setSpeed} el={run.stage.element} compact onDone={() => finish(run)}>
          <div class="ar-head">
            <span class={`ar-mode ${run.push ? "push" : "farm"}`}>{run.push ? (st.wall?.stage === run.stage.id ? "再挑戦" : "挑戦") : "ファーム"}</span>
            <b>
              {label(run.stage)} {run.stage.name}
            </b>
          </div>
          {flash && flash.k === run.k && (
            <div class={`ar-flash ${flash.kind}`}>
              <b>{flash.text}</b>
              {flash.rewards && <RewardRow rewards={flash.rewards} size={22} />}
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
      <Section class="mt-4" title={`第${shown.chapter}章 ${CHAPTERS[shown.chapter - 1].name}`} aside={`章クリアで 💎${CHAPTER_CLEAR_GEMS}`}>
        <div class="ch-pips">
          {chStages.map((x) => {
            const stars = st.cleared[x.id] ?? 0;
            const cls = stars ? "done" : x.id === next?.id ? (wall ? "stuck" : "now") : "";
            return (
              <div class={`ch-pip ${cls} ${x.boss ? "boss" : ""}`}>
                <span>{x.boss ? "👑" : x.index}</span>
                <small>{stars ? "★".repeat(stars) : cls === "stuck" ? "⛔" : cls === "now" ? "⚔️" : ""}</small>
              </div>
            );
          })}
        </div>
        {wall ? (
          <div class={`wall-card ${ratio >= 0.9 ? "close" : ""}`}>
            <div class="flex items-center gap-2 font-black">
              ⛔ {label(wall)} で足止め中
              {ratio >= 0.9 && <span class="wc-close">あと少し！</span>}
            </div>
            <div class={`pb-power ${ratio >= 1.1 ? "ok" : ratio >= 0.9 ? "close" : "low"}`}>
              推奨戦力 {wall.power.toLocaleString("ja-JP")} ／ あなた <b>{teamPower().toLocaleString("ja-JP")}</b>
            </div>
            <AdvantageTip el={wall.element} />
            <div class="grid grid-cols-3 gap-1.5">
              <Btn tone="main" small block onClick={() => start(true)}>
                ⚔️ 挑む
              </Btn>
              <Btn small block onClick={() => openModal(() => <TeamEdit el={wall.element} />)}>
                {ELEMENT_INFO[strongAgainst(wall.element)[0]].icon} 有利な編成
              </Btn>
              <Btn small block onClick={onGrow}>
                🃏 育てる
              </Btn>
            </div>
            <div class="text-xs text-muted">{label(farm)} をファームして稼ぎ中。戦力が上がると自動で挑み直す</div>
          </div>
        ) : (
          <div class="mt-3 flex items-baseline justify-between text-sm">
            {next ? (
              <>
                <span>
                  次は <b>{label(next)}</b> {next.boss && "👑"}
                </span>
                <span class="text-muted tabular-nums">推奨 {next.power.toLocaleString("ja-JP")}</span>
              </>
            ) : (
              <b>🏆 全ステージ制覇！ {label(farm)} をファーム中</b>
            )}
          </div>
        )}
        <TeamBar onEdit={() => openModal(() => <TeamEdit el={next?.element} />)} />
      </Section>

      <Section title="ファーム報酬" aside={`${label(farm)}・${idle.hours.toFixed(1)}/${idleCapH()}時間`}>
        <div class="flex items-center gap-3">
          <span class={`idle-chest ${idle.hours >= 1 ? "ready" : ""}`}>🧰</span>
          <RewardRow rewards={idle.rewards.slice(0, 4)} size={20} />
          <Btn small tone={idle.hours >= 1 && !wall ? "main" : "soft"} class="ml-auto" onClick={claimIdle}>
            受け取る
          </Btn>
        </div>
        <div class="mt-2 flex items-center gap-2 text-xs text-muted">
          <span class="flex-none">1時間あたり</span>
          <RewardRow rewards={farm.rewards.map((r) => ({ item: r.item, n: r.n * FARM_PER_HOUR }))} size={16} />
          <Btn
            tone="ghost"
            small
            class="ml-auto"
            disabled={count(RP.sweep) === 0}
            onClick={() => pay([{ item: RP.sweep, n: 1 }]) && farmNow(SWEEP_FARM_MIN / 60, "掃討")}
          >
            🧹 掃討 {count(RP.sweep)}
          </Btn>
        </div>
      </Section>
    </div>
  );
}

function Dungeon({ onBattle }: { onBattle: (s: StageDef, dungeon: string) => void }) {
  useSave();
  const st = rpg();
  return (
    <div class="dungeon">
      <p class="text-muted text-xs">各ダンジョンは1日3回まで。勝つと育成の素材がまとめて手に入る</p>
      {DUNGEONS.map((d, k) => {
        const used = dungeonUsed(d.id);
        return (
          <div class="dg-card" style={{ "--hue": ELEMENT_INFO[d.element].hue }}>
            <div class="dg-head">
              <span class="dg-icon">{d.icon}</span>
              <b>{d.name}</b>
              <ElemBadge el={d.element} />
              <span class="dg-left">残り {3 - used}/3</span>
            </div>
            <div class="dg-levels">
              {DUNGEON_STAGES.filter((s) => Math.floor((s.id - 1000) / 10) === k).map((s, l) => {
                const cleared = st.cleared[s.id];
                const open = l === 0 || !!st.cleared[s.id - 1];
                return (
                  <button class={`dg-lv ${cleared ? "done" : ""}`} disabled={!open || used >= 3} onClick={() => onBattle(s, d.id)}>
                    <b>Lv{l + 1}</b>
                    <small>推奨{(s.power / 1000).toFixed(1)}k</small>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const DUST_SHOP: { id: string; reward: Reward; cost: number; limit: number }[] = [
  { id: "ssr", reward: { item: RP.ssr, n: 1 }, cost: 400, limit: 1 },
  { id: "pticket", reward: { item: RP.pticket, n: 1 }, cost: 25, limit: 5 },
  { id: "exp3", reward: { item: RP.exp3, n: 5 }, cost: 12, limit: 10 },
  { id: "sweep", reward: { item: RP.sweep, n: 10 }, cost: 8, limit: 5 },
];

function Exchange() {
  useSave();
  const st = rpg();
  if (st.dust.week !== weekKey()) st.dust = { week: weekKey(), bought: {} };
  return (
    <div class="exchange">
      <div class="ex-head">
        ✨ 星屑 <b>{count(RP.dust).toLocaleString("ja-JP")}</b>
        <span class="text-muted text-xs">完凸したキャラが重なると手に入る。毎週リセット</span>
      </div>
      {DUST_SHOP.map((x) => {
        const n = st.dust.bought[x.id] ?? 0;
        return (
          <div class="ex-row">
            <Icon icon={item(x.reward.item).icon} size={36} />
            <div class="ex-body">
              <b>
                {item(x.reward.item).name} ×{x.reward.n}
              </b>
              <small>
                今週あと {x.limit - n} 回
              </small>
            </div>
            <Btn
              small
              class="ex-buy"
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
          </div>
        );
      })}
      {count(RP.ssr) > 0 && (
        <Btn
          tone="main"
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
    </div>
  );
}

interface BattleState {
  stage: StageDef;
  result: BattleResult;
  dungeon: string;
}

function Result({ b, onClose, onRetry }: { b: BattleState; onClose: () => void; onRetry: () => void }) {
  const st = rpg();
  const [res] = useState(() => {
    const stars = stageStars(b.result);
    if (b.result.win) {
      st.cleared[b.stage.id] = Math.max(st.cleared[b.stage.id] ?? 0, stars);
      st.dungeon.used[b.dungeon] = dungeonUsed(b.dungeon) + 1;
      track("rpg.dungeon");
      commit();
      grant(b.stage.rewards, { silent: true });
      confetti(stars * 40);
    }
    reportPlay("rpg", { win: b.result.win, xp: b.result.win ? 25 : 10 });
    return { stars };
  });
  return (
    <div class={`pz-result ${b.result.win ? "win" : "lose"}`}>
      <div class="res-title">{b.result.win ? "勝利！" : "敗北…"}</div>
      <div class="res-stage">{b.stage.name}</div>
      {b.result.win ? (
        <>
          <div class="res-stars">
            {[1, 2, 3].map((k) => (
              <span class={k <= res.stars ? "on" : ""} style={{ animationDelay: `${k * 0.25}s` }}>
                ★
              </span>
            ))}
          </div>
          <div class="text-muted text-xs">★3：だれも倒れずに勝つ</div>
          <RewardRow rewards={b.stage.rewards} size={28} />
        </>
      ) : (
        <div class="lose-tips">
          <p>💡 敵は {ELEMENT_INFO[b.stage.element].icon}{ELEMENT_INFO[b.stage.element].name}属性。{strongAgainst(b.stage.element).map((e) => ELEMENT_INFO[e].icon + ELEMENT_INFO[e].name).join("・")}属性のキャラで弱点を突こう</p>
          <p>💡 キャラのレベル上げ・限界突破で戦力アップ（推奨 {b.stage.power.toLocaleString("ja-JP")}／今 {teamPower().toLocaleString("ja-JP")}）</p>
          <p class="text-muted text-xs">負けたときは回数を使わない</p>
        </div>
      )}
      <Btn tone="main" onClick={onRetry}>
        {b.result.win ? "もう一度" : "再挑戦"}
      </Btn>
      <Btn act="cancel" tone="ghost" onClick={onClose}>
        もどる
      </Btn>
    </div>
  );
}

export function RpgScreen({ exit }: { exit: () => void }) {
  const s = useSave();
  const [tab, setTab] = useState<Tab>("adventure");
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [heroPage, setHeroPage] = useState<{ id: string; ids: string[] } | null>(null);
  const [phase, setPhase] = useState<"fight" | "result">("fight");
  const [speed, setSpeedState] = useState(() => Number(localStorage.getItem("rpg-speed") ?? 2));
  const setSpeed = (n: number) => {
    localStorage.setItem("rpg-speed", String(n));
    setSpeedState(n);
  };
  const st = rpg();

  const fight = (stage: StageDef, dungeon: string) => {
    closeModal();
    if (rpg().team.length === 0) {
      toast("パーティにキャラを入れよう", "⚠️");
      return;
    }
    if (dungeonUsed(dungeon) >= 3) return;
    const result = simulate(allyTeam(), enemyTeamOf(stage), Date.now() & 0xffffff);
    setBattle({ stage, result, dungeon });
    setPhase("fight");
  };
  const open = (stage: StageDef, dungeon: string) => openModal(() => <PreBattle stage={stage} onFight={() => fight(stage, dungeon)} />);

  if (battle) {
    return (
      <div class="game-shell rpg">
        {phase === "fight" ? (
          <BattleView result={battle.result} speed={speed} setSpeed={setSpeed} el={battle.stage.element} onDone={() => setPhase("result")}>
            <div class="ar-head">
              <span class="ar-mode push">ダンジョン</span>
              <b>{battle.stage.name}</b>
            </div>
          </BattleView>
        ) : (
          <Result b={battle} onClose={() => setBattle(null)} onRetry={() => (setBattle(null), open(battle.stage, battle.dungeon))} />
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
    <div class="game-shell rpg">
      <div class="gs-top">
        <button class="back" onClick={exit}>
          ←
        </button>
        <span class="gs-title">✴️ 星紋のアルカナ</span>
      </div>
      <div class="rpg-wallet">
        <span>
          <Icon icon="geo:coin:45" size={16} /> {(s.inv[RP.gold] ?? 0).toLocaleString("ja-JP")}
        </span>
        <span>💎{(s.inv[GEM] ?? 0).toLocaleString("ja-JP")}</span>
        <span>🎟️{count(RP.pticket)}</span>
        <span>🎫{count(RP.ticket)}</span>
        <span>✨{count(RP.dust)}</span>
      </div>
      <Tabs
        class="mb-3"
        value={tab}
        onChange={setTab}
        items={[
          { id: "adventure", label: "冒険", badge: idlePreview().hours >= 4 ? 1 : 0 },
          { id: "heroes", label: "キャラ", badge: st.fresh.length },
          { id: "summon", label: "召喚" },
          { id: "dungeon", label: "ダンジョン" },
          { id: "exchange", label: "交換所" },
        ]}
      />
      {tab === "adventure" && <Adventure speed={speed} setSpeed={setSpeed} onGrow={() => setTab("heroes")} />}
      {tab === "heroes" && <Heroes onOpen={(id, ids) => (seeHero(id), setHeroPage({ id, ids }), scrollTo(0, 0))} />}
      {tab === "summon" && <Summon />}
      {tab === "dungeon" && <Dungeon onBattle={(st2, d) => open(st2, d)} />}
      {tab === "exchange" && <Exchange />}
    </div>
  );
}
