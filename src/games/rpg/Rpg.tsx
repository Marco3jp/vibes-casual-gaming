import { useState } from "preact/hooks";
import { Emblem, Icon } from "../../art/Art";
import { play } from "../../core/audio";
import { count, grant, pay, toast } from "../../core/economy";
import { GEM, item, type Reward } from "../../core/items";
import { reportPlay, startOffer, track, trackMax } from "../../core/progress";
import { commit, useSave, useTick } from "../../core/store";
import { fmtMinSec, weekKey } from "../../core/time";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { Badge, Btn, RewardRow } from "../../ui/widgets";
import { confetti } from "../../ui/fx";
import { simulate, type BattleResult } from "./battle";
import { BattleView } from "./BattleView";
import { CHAPTER_CLEAR_GEMS, elemMul, strongAgainst, type StageDef } from "./data";
import { DUNGEONS } from "./gen";
import { ElemBadge, HeroCard, heroSpec } from "./HeroCard";
import { HeroPage, Heroes, seeHero } from "./Heroes";
import {
  CHAPTERS, DUNGEON_STAGES, IDLE_CAP_H, MONSTERS, STAGES, STAMINA_MS, allyTeam, autoTeam, claimIdle, dungeonUsed, enemyTeamOf, hero,
  idlePreview, maxStamina, powerOfOwned, refillCost, refillWithGems, rpg, syncStamina, teamPower, useSsrTicket,
} from "./logic";
import { ELEMENT_INFO, RP } from "./items";
import { Summon } from "./Summon";

type Tab = "adventure" | "heroes" | "summon" | "dungeon" | "exchange";

function StaminaBar() {
  useSave();
  useTick(1000);
  syncStamina();
  const st = rpg();
  const max = maxStamina();
  return (
    <button class="stamina" onClick={openStaminaRefill}>
      ⚡ {st.stamina}/{max}
      {st.stamina < max && <small>{fmtMinSec(st.staminaAt + STAMINA_MS - Date.now())}</small>}
      <span class="pill-plus">+</span>
    </button>
  );
}

function openStaminaRefill() {
  openModal(() => (
    <Sheet title="スタミナ回復">
      <div class="col gap">
        {count("acct:drink") > 0 && (
          <Btn kind="green" onClick={() => pay([{ item: "acct:drink", n: 1 }]) && ((rpg().stamina += 60), commit(), closeModal(), toast("スタミナ+60", "⚡"))}>
            🥤 万能ドリンクで +60（{count("acct:drink")}）
          </Btn>
        )}
        <Btn kind="gold" onClick={() => refillWithGems() && (closeModal(), toast("スタミナ+120", "⚡"))}>
          💎{refillCost()} で +120
        </Btn>
        <div class="muted small center">ジェムでの回復は1日ごとに値段が上がる</div>
      </div>
    </Sheet>
  ));
}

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
      <div class="row gap">
        <Btn kind="primary" small onClick={() => ((st.team = autoTeam()), commit())}>
          おまかせ（戦力順）
        </Btn>
        {el && (
          <Btn kind="gold" small onClick={() => ((st.team = autoTeam(el)), commit())}>
            おまかせ（{ELEMENT_INFO[el].icon}に有利）
          </Btn>
        )}
      </div>
      <div class="muted small">先頭の2人は狙われやすい。タンクを前に置こう。戦力 {teamPower().toLocaleString("ja-JP")}</div>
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

function PreBattle({ stage, onFight, onSweep }: { stage: StageDef; onFight: () => void; onSweep: (n: number) => void }) {
  useSave();
  const st = rpg();
  const power = teamPower();
  const ratio = power / stage.power;
  const strong = strongAgainst(stage.element);
  const stars = st.cleared[stage.id] ?? 0;
  const first = !stars && stage.firstRewards.length > 0;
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
      <div class="pb-adv">
        敵の属性 <ElemBadge el={stage.element} /> ／ 有利：{strong.map((e) => ELEMENT_INFO[e].icon + ELEMENT_INFO[e].name).join("・")}
      </div>
      <div class={`pb-power ${ratio >= 1.1 ? "ok" : ratio >= 0.9 ? "close" : "low"}`}>
        推奨戦力 {stage.power.toLocaleString("ja-JP")} ／ あなた <b>{power.toLocaleString("ja-JP")}</b>
        {ratio < 0.9 && <div class="small">戦力不足。レベル上げか、有利な属性で挑もう</div>}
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
      <div class="muted small">{first ? "初回クリア報酬" : "クリア報酬"}</div>
      <RewardRow rewards={first ? stage.firstRewards : stage.rewards} size={22} />
      <Btn kind="green" disabled={st.team.length === 0} onClick={onFight}>
        戦う ⚡{stage.stamina}
      </Btn>
      {stars >= 3 && (
        <div class="row gap">
          <Btn kind="ghost" small onClick={() => onSweep(1)}>
            🧹 掃討 ×1
          </Btn>
          <Btn kind="ghost" small onClick={() => onSweep(5)}>
            🧹 掃討 ×5
          </Btn>
          <span class="muted small">チケット {count(RP.sweep)}</span>
        </div>
      )}
    </Sheet>
  );
}

function Adventure({ onBattle }: { onBattle: (s: StageDef) => void }) {
  useSave();
  useTick(5000);
  const st = rpg();
  const maxCh = Math.min(CHAPTERS.length, Math.floor(Object.keys(st.cleared).length / 8) + 1);
  const [ch, setCh] = useState(maxCh);
  const idle = idlePreview();
  const stages = STAGES.filter((s) => s.chapter === ch);
  const unlocked = (s: StageDef) => s.id === 1 || !!st.cleared[s.id - 1];
  return (
    <div class="adventure">
      <button class={`idle-card ${idle.hours >= 1 ? "ready" : ""}`} onClick={claimIdle}>
        <span class="idle-chest">🧰</span>
        <div>
          <b>放置報酬</b>
          <div class="muted small">
            {idle.hours.toFixed(1)}時間 / 最大{IDLE_CAP_H}時間
          </div>
          <RewardRow rewards={idle.rewards.slice(0, 3)} size={18} />
        </div>
        <span class="idle-get">受け取る</span>
      </button>
      <TeamBar onEdit={() => openModal(() => <TeamEdit />)} />
      <div class="chips-scroll">
        {CHAPTERS.map((c, i) => (
          <button class={`chip-tab ${ch === i + 1 ? "on" : ""}`} disabled={i + 1 > maxCh} onClick={() => setCh(i + 1)}>
            {i + 1 > maxCh ? "🔒" : ELEMENT_INFO[c.element].icon} 第{i + 1}章
          </button>
        ))}
      </div>
      <div class="chapter-head" style={{ "--hue": ELEMENT_INFO[CHAPTERS[ch - 1].element].hue }}>
        第{ch}章 {CHAPTERS[ch - 1].name}
        <small>クリアで 💎{CHAPTER_CLEAR_GEMS}</small>
      </div>
      <div class="stage-list">
        {stages.map((s) => {
          const stars = st.cleared[s.id] ?? 0;
          const open = unlocked(s);
          const ratio = teamPower() / s.power;
          return (
            <button class={`stage-row ${s.boss ? "boss" : ""} ${open ? "" : "locked"}`} disabled={!open} onClick={() => onBattle(s)}>
              <span class="sr-no">{s.boss ? "👑" : `${s.chapter}-${s.index}`}</span>
              <div class="sr-body">
                <b>{s.name}</b>
                <small class={ratio >= 1.1 ? "ok" : ratio >= 0.9 ? "close" : "low"}>推奨 {s.power.toLocaleString("ja-JP")}</small>
              </div>
              <span class="sr-stars">
                {[1, 2, 3].map((k) => (
                  <i class={k <= stars ? "on" : ""}>★</i>
                ))}
              </span>
              {!stars && open && <span class="sr-new">初回💎</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Dungeon({ onBattle }: { onBattle: (s: StageDef, dungeon: string) => void }) {
  useSave();
  const st = rpg();
  return (
    <div class="dungeon">
      <p class="muted small">各ダンジョンは1日3回まで。勝つと育成の素材がまとめて手に入る</p>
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
        <span class="muted small">完凸したキャラが重なると手に入る。毎週リセット</span>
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
              kind="primary"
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
          kind="gold"
          onClick={() => {
            const r = useSsrTicket();
            if (r) {
              play("reveal5");
              confetti(200);
              openModal(() => (
                <Sheet title="★5 召喚！">
                  <div class="center">
                    <Emblem spec={heroSpec(r.hero)} size={200} />
                    <div class="sc-name">{r.hero.name}</div>
                    <div class="muted">{r.kind === "new" ? "NEW!" : r.kind === "dupe" ? "凸+1" : `星屑+${r.dust}`}</div>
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
  dungeon?: string;
}

function Result({ b, onClose, onRetry }: { b: BattleState; onClose: () => void; onRetry: () => void }) {
  const st = rpg();
  const [res] = useState(() => {
    const stars = stageStars(b.result);
    const prev = st.cleared[b.stage.id] ?? 0;
    const rewards: Reward[] = [];
    if (b.result.win) {
      if (b.dungeon) rewards.push(...b.stage.rewards);
      else if (!prev) rewards.push(...b.stage.firstRewards);
      else rewards.push(...b.stage.rewards);
      st.cleared[b.stage.id] = Math.max(prev, stars);
      if (b.dungeon) {
        st.dungeon.used[b.dungeon] = dungeonUsed(b.dungeon) + 1;
        track("rpg.dungeon");
      } else {
        track("rpg.stage");
        trackMax("rpg.maxstage", b.stage.id);
      }
      commit();
      grant(rewards, { silent: !(b.stage.boss && !prev && !b.dungeon), title: "第" + b.stage.chapter + "章 クリア！" });
      confetti(stars * 40);
    } else {
      // 負けたらスタミナは半分戻す
      rpg().stamina += Math.floor(b.stage.stamina / 2);
      commit();
      startOffer("offer.rpg_lose", 30 * 60_000);
    }
    reportPlay("rpg", { win: b.result.win, xp: b.result.win ? 25 : 10 });
    return { stars, rewards };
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
          <div class="muted small">★3：だれも倒れずに勝つ</div>
          <RewardRow rewards={res.rewards} size={28} />
        </>
      ) : (
        <div class="lose-tips">
          <p>💡 敵は {ELEMENT_INFO[b.stage.element].icon}{ELEMENT_INFO[b.stage.element].name}属性。{strongAgainst(b.stage.element).map((e) => ELEMENT_INFO[e].icon + ELEMENT_INFO[e].name).join("・")}属性のキャラで弱点を突こう</p>
          <p>💡 キャラのレベル上げ・限界突破で戦力アップ（推奨 {b.stage.power.toLocaleString("ja-JP")}／今 {teamPower().toLocaleString("ja-JP")}）</p>
          <p class="muted small">スタミナを半分返しました</p>
        </div>
      )}
      <Btn kind="green" onClick={onRetry}>
        {b.result.win ? "もう一度" : "再挑戦"}
      </Btn>
      <Btn kind="ghost" onClick={onClose}>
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

  const fight = (stage: StageDef, dungeon?: string) => {
    closeModal();
    if (rpg().team.length === 0) {
      toast("パーティにキャラを入れよう", "⚠️");
      return;
    }
    if (!useStaminaOrOffer(stage.stamina)) return;
    const result = simulate(allyTeam(), enemyTeamOf(stage), Date.now() & 0xffffff);
    setBattle({ stage, result, dungeon });
    setPhase("fight");
  };
  const sweep = (stage: StageDef, n: number) => {
    const tickets = count(RP.sweep);
    const times = Math.min(n, tickets);
    if (times <= 0) return toast("掃討チケットがない。星屑の交換所で手に入る", "🧹");
    if (!useStaminaOrOffer(stage.stamina * times)) return;
    pay([{ item: RP.sweep, n: times }]);
    const rewards: Reward[] = [];
    for (let k = 0; k < times; k++) rewards.push(...stage.rewards);
    track("rpg.stage", times);
    for (let k = 0; k < times; k++) reportPlay("rpg", { win: true, xp: 10 });
    closeModal();
    grant(rewards, { title: `掃討 ×${times}` });
  };
  const open = (stage: StageDef, dungeon?: string) =>
    openModal(() => <PreBattle stage={stage} onFight={() => fight(stage, dungeon)} onSweep={(n) => sweep(stage, n)} />);

  if (battle) {
    return (
      <div class="game-shell rpg">
        {phase === "fight" ? (
          <BattleView result={battle.result} speed={speed} setSpeed={setSpeed} onDone={() => setPhase("result")} />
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
        <StaminaBar />
      </div>
      <div class="rpg-wallet">
        <span>
          <Icon icon="geo:coin:45" size={16} /> {(s.inv[RP.gold] ?? 0).toLocaleString("ja-JP")}
        </span>
        <span>💎{(s.inv[GEM] ?? 0).toLocaleString("ja-JP")}</span>
        <span>🎟️{count(RP.pticket)}</span>
        <span>✨{count(RP.dust)}</span>
      </div>
      <div class="rpg-tabs">
        {(
          [
            ["adventure", "冒険", "🗺️"],
            ["heroes", "キャラ", "🃏"],
            ["summon", "召喚", "🔮"],
            ["dungeon", "ダンジョン", "🏰"],
            ["exchange", "交換所", "✨"],
          ] as [Tab, string, string][]
        ).map(([k, l, ic]) => (
          <button class={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            <span>{ic}</span>
            {l}
            {k === "heroes" && <Badge n={st.fresh.length} />}
            {k === "adventure" && idlePreview().hours >= 4 && <Badge n={1} />}
          </button>
        ))}
      </div>
      {tab === "adventure" && <Adventure onBattle={(st2) => open(st2)} />}
      {tab === "heroes" && <Heroes onOpen={(id, ids) => (seeHero(id), setHeroPage({ id, ids }), scrollTo(0, 0))} />}
      {tab === "summon" && <Summon />}
      {tab === "dungeon" && <Dungeon onBattle={(st2, d) => open(st2, d)} />}
      {tab === "exchange" && <Exchange />}
    </div>
  );
}

function useStaminaOrOffer(n: number): boolean {
  syncStamina();
  const st = rpg();
  if (st.stamina < n) {
    openStaminaRefill();
    return false;
  }
  if (st.stamina >= maxStamina()) st.staminaAt = Date.now();
  st.stamina -= n;
  commit();
  return true;
}

