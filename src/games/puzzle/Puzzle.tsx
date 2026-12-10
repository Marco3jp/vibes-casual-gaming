import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../../art/Art";
import { play } from "../../core/audio";
import { addRaw, count, grant, pay, toast } from "../../core/economy";
import { GEM, type Reward } from "../../core/items";
import { reportPlay, startOffer, track, trackMax } from "../../core/progress";
import { commit, useSave, useTick } from "../../core/store";
import { fmtMinSec } from "../../core/time";
import { confetti } from "../../ui/fx";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { go } from "../../ui/router";
import { Btn } from "../../ui/kit";
import { RewardRow } from "../../ui/widgets";
import { Board, goalProgress, goalsDone, type Goal, type StageDef } from "./engine";
import { PZ } from "./items";
import { STAGES, currentStage, infinite, maxLives, nextLifeMs, pz, syncLives, totalStars } from "./state";
import { TILE_HUES, tileSprite } from "./tiles";
import { PuzzleView } from "./view";

const START_BOOSTERS = [
  { item: PZ.startLine, special: "lineH" as const, n: 2, coins: 300 },
  { item: PZ.startBomb, special: "bomb" as const, n: 1, coins: 400 },
  { item: PZ.startPrism, special: "prism" as const, n: 1, coins: 700 },
];
const CONTINUE_GEMS = [40, 80, 120];
/** ショップでパズルの商品を並べている区分 */
const GAME_SECTION = "パズル";
/** 10ステージごとの初回クリアのご褒美 */
const MILESTONE_GEMS = 60;
/** 連鎖数ごとの文字の色相。2連鎖の水色から始めて、続くほど暖色に寄せる */
const COMBO_HUES = [190, 190, 190, 140, 55, 25, 330];
const LIFE_REFILL_GEMS = 60;

function GoalIcon({ g, size = 28 }: { g: Goal; size?: number }) {
  if (g.kind === "color") {
    const url = tileSprite(g.color!, "none", size * 2).toDataURL();
    return <img src={url} width={size} height={size} />;
  }
  return <span style={{ fontSize: `${size * 0.8}px` }}>{g.kind === "ice" ? "🧊" : g.kind === "crate" ? "📦" : "⭐"}</span>;
}

function stageRewards(def: StageDef, stars: number, first: boolean, prevStars: number): Reward[] {
  const out: Reward[] = [{ item: PZ.coin, n: 40 + stars * 25 + def.id * 2 }];
  if (first) out.push({ item: GEM, n: def.tier === "super" ? 50 : def.tier === "hard" ? 20 : 10 });
  if (first && def.id % 10 === 0) out.push({ item: GEM, n: MILESTONE_GEMS });
  if (stars === 3 && prevStars < 3) out.push({ item: GEM, n: 10 }, { item: PZ.hammer, n: 1 });
  return out;
}

function LivesBar() {
  const s = useSave();
  useTick(1000);
  syncLives();
  const st = pz();
  const max = maxLives();
  return (
    <div class="pz-lives">
      {infinite() ? (
        <span class="inf">💗∞ {fmtMinSec(st.infUntil - Date.now())}</span>
      ) : (
        <>
          <span class="hearts">❤️ {st.lives}/{max}</span>
          {st.lives < max && <span class="text-muted text-xs">次まで {fmtMinSec(nextLifeMs())}</span>}
        </>
      )}
      <span class="pz-coin">
        <Icon icon="geo:coin:48" size={18} /> {(s.inv[PZ.coin] ?? 0).toLocaleString("ja-JP")}
      </span>
    </div>
  );
}

function openNoLives() {
  openModal(() => (
    <Sheet title="ライフがありません">
      <p class="text-center">
        次の回復まで <b>{fmtMinSec(nextLifeMs())}</b>
      </p>
      <div class="flex flex-col gap-2">
        {count("acct:drink") > 0 && (
          <Btn tone="main" onClick={() => (pay([{ item: "acct:drink", n: 1 }]) && ((pz().lives = maxLives()), commit(), closeModal()))}>
            🥤 万能ドリンクで全回復（{count("acct:drink")}）
          </Btn>
        )}
        <Btn act="buyGem" tone={count("acct:drink") > 0 ? "soft" : "main"} onClick={() => pay([{ item: GEM, n: LIFE_REFILL_GEMS }]) && ((pz().lives = maxLives()), commit(), closeModal())}>
          💎{LIFE_REFILL_GEMS} で全回復
        </Btn>
        <Btn tone="ghost" onClick={() => (closeModal(), go({ name: "shop", section: GAME_SECTION }))}>
          💗 ショップでライフ無限を見る
        </Btn>
      </div>
    </Sheet>
  ));
}

function PreStage({ def, onStart }: { def: StageDef; onStart: (boosts: string[]) => void }) {
  useSave();
  const [sel, setSel] = useState<string[]>([]);
  const toggle = (id: string, coins: number) => {
    if (sel.includes(id)) return setSel(sel.filter((x) => x !== id));
    if (count(id) <= 0) {
      if (!pay([{ item: PZ.coin, n: coins }])) return;
      addRaw(id, 1);
      commit();
      toast("ブースターを買いました", "🪙");
    }
    setSel([...sel, id]);
  };
  const best = pz().stars[def.id] ?? 0;
  return (
    <Sheet title={`ステージ ${def.id}`} class={`prestage tier-${def.tier}`}>
      {def.tier !== "normal" && <div class={`tier-badge ${def.tier}`}>{def.tier === "super" ? "💀 超高難度" : "🔥 高難度"}</div>}
      <div class="ps-stars">
        {[1, 2, 3].map((k) => (
          <span class={k <= best ? "on" : ""}>★</span>
        ))}
      </div>
      <div class="ps-goals">
        {def.goals.map((g) => (
          <div class="ps-goal">
            <GoalIcon g={g} size={34} />
            <b>{g.kind === "score" ? g.n.toLocaleString("ja-JP") : g.n}</b>
          </div>
        ))}
        <div class="ps-goal">
          <span style={{ fontSize: "26px" }}>👆</span>
          <b>{def.moves}手</b>
        </div>
      </div>
      <div class="sec-title self-start">開始ブースター</div>
      <div class="ps-boosts">
        {START_BOOSTERS.map((b) => {
          const on = sel.includes(b.item);
          const n = count(b.item);
          return (
            <button class={`ps-boost tile ${on ? "tile-selected" : ""}`} onClick={() => toggle(b.item, b.coins)}>
              <Icon icon={b.item === PZ.startLine ? "geo:line:200" : b.item === PZ.startBomb ? "💣" : "geo:prism:300"} size={36} />
              <small>{n > 0 ? `×${n}` : `🪙${b.coins}`}</small>
            </button>
          );
        })}
      </div>
      <Btn tone="main" onClick={() => onStart(sel)}>
        スタート {infinite() ? "💗∞" : "❤️-1"}
      </Btn>
      <div class="text-muted text-xs text-center">クリアするとライフは戻ってくる</div>
    </Sheet>
  );
}

type Result = { win: boolean; stars: number; score: number; rewards: Reward[]; milestone?: boolean };

function Play({ def, boosts, onEnd }: { def: StageDef; boosts: string[]; onEnd: (r: Result) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<PuzzleView | null>(null);
  const [, setN] = useState(0);
  const [combo, setCombo] = useState<{ n: number; k: number } | null>(null);
  const continues = useRef(0);
  const ended = useRef(false);
  const s = useSave();

  useEffect(() => {
    const board = new Board(def, Date.now() & 0xffffff);
    for (const b of boosts) {
      const sb = START_BOOSTERS.find((x) => x.item === b);
      if (sb && pay([{ item: b, n: 1 }])) board.placeSpecial(sb.special, sb.n);
    }
    const v = new PuzzleView(ref.current!, board, def, {
      onChange: () => setN((x) => x + 1),
      onCombo: (n) => {
        setCombo({ n, k: Date.now() });
        const el = wrapRef.current;
        if (el && n >= 4) {
          el.classList.remove("shake");
          void el.offsetWidth;
          el.classList.add("shake");
        }
      },
      onHammer: () => pay([{ item: PZ.hammer, n: 1 }]),
      onSettled: () => check(),
    });
    v.shown = board.snapshot();
    v.disp.clear();
    v.syncDisp(true);
    v.movesLeft = def.moves;
    viewRef.current = v;
    return () => v.destroy();
  }, []);

  const finishWin = () => {
    const v = viewRef.current!;
    // 残り手数を1手300点に変えながら演出する
    let left = v.movesLeft;
    const tick = () => {
      if (left <= 0) {
        const score = v.board.score;
        const stars = score >= def.stars[2] ? 3 : score >= def.stars[1] ? 2 : 1;
        const st = pz();
        const prev = st.stars[def.id] ?? 0;
        const rewards = stageRewards(def, stars, prev === 0, prev);
        st.stars[def.id] = Math.max(prev, stars);
        if (!infinite()) st.lives = Math.min(maxLives(), st.lives + 1);
        st.fails[def.id] = 0;
        commit();
        track("puzzle.clear");
        if (stars > prev) track("puzzle.stars", stars - prev);
        trackMax("puzzle.stage", def.id);
        reportPlay("puzzle", { win: true, xp: 20 + stars * 5 });
        onEnd({ win: true, stars, score, rewards, milestone: prev === 0 && def.id % 10 === 0 });
        return;
      }
      left--;
      v.movesLeft = left;
      v.board.score += 300;
      v.bonusSparkle();
      play("match");
      setN((x) => x + 1);
      setTimeout(tick, 140);
    };
    play("win");
    setTimeout(tick, 600);
  };

  const finishLose = () => {
    const st = pz();
    st.fails[def.id] = (st.fails[def.id] ?? 0) + 1;
    commit();
    reportPlay("puzzle", { win: false, xp: 10 });
    if (st.fails[def.id] >= 2) startOffer("offer.puzzle", 30 * 60_000);
    play("lose");
    onEnd({ win: false, stars: 0, score: viewRef.current!.board.score, rewards: [] });
  };

  const check = () => {
    const v = viewRef.current;
    if (!v || ended.current) return;
    setN((x) => x + 1);
    if (goalsDone(v.board, def.goals)) {
      ended.current = true;
      finishWin();
    } else if (v.movesLeft <= 0) {
      openContinue();
    }
  };

  const openContinue = () => {
    const v = viewRef.current!;
    const price = CONTINUE_GEMS[Math.min(continues.current, CONTINUE_GEMS.length - 1)];
    const left = def.goals.map((g) => ({ g, rest: Math.max(0, g.n - goalProgress(v.board, g)) })).filter((x) => x.rest > 0);
    const total = def.goals.reduce((a, g) => a + g.n, 0);
    const restSum = left.reduce((a, x) => a + (x.g.kind === "score" ? (x.rest / x.g.n) * 10 : x.rest), 0);
    const close = restSum <= Math.max(5, total * 0.15);
    const add5 = () => {
      continues.current++;
      v.movesLeft += 5;
      setN((x) => x + 1);
      closeModal();
    };
    openModal(
      () => (
        <Sheet title={close ? "😭 あと少し！" : "手数がなくなった"} class="continue-sheet" closable={false}>
          <div class="cont-left">
            {left.map(({ g, rest }) => (
              <div class="ps-goal">
                <GoalIcon g={g} size={34} />
                <b>あと{g.kind === "score" ? rest.toLocaleString("ja-JP") : rest}</b>
              </div>
            ))}
          </div>
          {close && <div class="cont-hype">ここでやめるのはもったいない！</div>}
          <div class="flex flex-col gap-2">
            {count(PZ.moves5) > 0 ? (
              <Btn tone="main" onClick={() => pay([{ item: PZ.moves5, n: 1 }]) && add5()}>
                ➕ +5手を使う（{count(PZ.moves5)}）
              </Btn>
            ) : (
              <Btn act="buyGem" tone="main" onClick={() => pay([{ item: GEM, n: price }]) && add5()}>
                💎{price} で +5手
              </Btn>
            )}
            <Btn
              act="cancel"
              tone="ghost"
              onClick={() => {
                closeModal();
                ended.current = true;
                finishLose();
              }}
            >
              あきらめる（ライフを失う）
            </Btn>
          </div>
        </Sheet>
      ),
      { dismissable: false },
    );
  };

  const v = viewRef.current;
  const score = v?.board.score ?? 0;
  const starPct = Math.min(100, (score / def.stars[2]) * 100);
  const useShuffle = () => {
    if (!v || v.busy) return;
    if (count(PZ.shuffle) > 0 ? pay([{ item: PZ.shuffle, n: 1 }]) : pay([{ item: GEM, n: 20 }])) v.doShuffle();
  };
  const useHammer = () => {
    if (!v || v.busy) return;
    if (count(PZ.hammer) <= 0) {
      if (!pay([{ item: GEM, n: 30 }])) return;
      addRaw(PZ.hammer, 1);
      commit();
    }
    v.hammer = !v.hammer;
    v.dirty = true;
    setN((x) => x + 1);
  };
  const useMoves = () => {
    if (!v || v.busy) return;
    if (count(PZ.moves5) > 0 ? pay([{ item: PZ.moves5, n: 1 }]) : pay([{ item: GEM, n: 40 }])) {
      v.movesLeft += 5;
      setN((x) => x + 1);
    }
  };
  return (
    <div class="pz-play in-play">
      <div class="pz-hud">
        <div class={`pz-moves ${v && v.movesLeft <= 3 ? "low" : ""}`}>
          <small>のこり</small>
          <b>{v?.movesLeft ?? def.moves}</b>
        </div>
        <div class="pz-goals">
          {def.goals.map((g) => {
            const prog = v ? goalProgress(v.board, g) : 0;
            const done = prog >= g.n;
            return (
              <div class={`pz-goal ${done ? "done" : ""}`}>
                <GoalIcon g={g} />
                <b>{done ? "✔" : g.kind === "score" ? `${Math.max(0, g.n - prog).toLocaleString("ja-JP")}` : g.n - prog}</b>
              </div>
            );
          })}
        </div>
        <div class="pz-score">
          <b>{score.toLocaleString("ja-JP")}</b>
          <div class="pz-starbar">
            <div style={{ width: `${starPct}%` }} />
            {[1, 2].map((k) => (
              <span class={score >= def.stars[k] ? "on" : ""} style={{ left: `${(def.stars[k] / def.stars[2]) * 100}%` }}>
                ★
              </span>
            ))}
          </div>
        </div>
      </div>
      <div ref={wrapRef} class="pz-board-wrap" style={{ "--hue": TILE_HUES[def.id % 6] }}>
        <canvas ref={ref} class="pz-board" />
        {combo && (
          <div class={`combo-pop ${combo.n >= 6 ? "c-max" : ""}`} key={combo.k} style={{ "--size": `${Math.min(36 + combo.n * 10, 110)}px`, "--hue": COMBO_HUES[Math.min(combo.n, COMBO_HUES.length - 1)] }}>
            <b>{combo.n}</b>
            <small>連鎖</small>
          </div>
        )}
      </div>
      <div class="pz-tools">
        <button class={`tool tile ${v?.hammer ? "tile-selected" : ""}`} onClick={useHammer}>
          🔨<small>{count(PZ.hammer) > 0 ? `×${count(PZ.hammer)}` : "💎30"}</small>
        </button>
        <button class="tool tile" onClick={useShuffle}>
          🔀<small>{count(PZ.shuffle) > 0 ? `×${count(PZ.shuffle)}` : "💎20"}</small>
        </button>
        <button class="tool tile" onClick={useMoves}>
          ➕<small>{count(PZ.moves5) > 0 ? `×${count(PZ.moves5)}` : "💎40"}</small>
        </button>
        <span class="text-muted text-xs">💎{(s.inv[GEM] ?? 0).toLocaleString("ja-JP")}</span>
      </div>
    </div>
  );
}

function ResultView({ def, r, onNext, onMap, onRetry }: { def: StageDef; r: Result; onNext: () => void; onMap: () => void; onRetry: () => void }) {
  useEffect(() => {
    if (r.win) {
      confetti(r.stars * 50);
      grant(r.rewards, { silent: !r.milestone, title: "10ステージ突破ボーナス！" });
    }
  }, []);
  return (
    <div class={`pz-result ${r.win ? "win" : "lose"}`}>
      <div class="res-title">{r.win ? "ステージクリア！" : "失敗…"}</div>
      <div class="res-stage">ステージ {def.id}</div>
      {r.win && (
        <div class="res-stars">
          {[1, 2, 3].map((k) => (
            <span class={k <= r.stars ? "on" : ""} style={{ animationDelay: `${k * 0.25}s` }}>
              ★
            </span>
          ))}
        </div>
      )}
      <div class="res-score">スコア {r.score.toLocaleString("ja-JP")}</div>
      {r.win && <RewardRow rewards={r.rewards} size={30} />}
      <div class="flex w-full flex-col gap-2">
        {r.win && def.id < STAGES.length && (
          <Btn tone="main" onClick={onNext}>
            次のステージへ
          </Btn>
        )}
        {!r.win && (
          <Btn tone="main" onClick={onRetry}>
            もう一度
          </Btn>
        )}
        <Btn act="cancel" tone="ghost" onClick={onMap}>
          マップへ
        </Btn>
      </div>
    </div>
  );
}

function StageMap({ onPick }: { onPick: (def: StageDef) => void }) {
  useSave();
  const cur = currentStage();
  const curRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    curRef.current?.scrollIntoView({ block: "center" });
  }, []);
  const st = pz();
  return (
    <div class="pz-map">
      {[...STAGES].reverse().map((d) => {
        const stars = st.stars[d.id] ?? 0;
        const locked = d.id > cur;
        const offset = Math.sin(d.id * 0.9) * 32;
        return (
          <div class="pz-node-row" style={{ transform: `translateX(${offset}%)` }}>
            <button ref={d.id === cur ? curRef : undefined} class={`pz-node tier-${d.tier} ${locked ? "locked" : ""} ${d.id === cur ? "cur" : ""}`} disabled={locked} onClick={() => onPick(d)}>
              <span class="pn-num">{d.tier === "super" ? "💀" : ""}{d.id}</span>
              <span class="pn-stars">
                {[1, 2, 3].map((k) => (
                  <i class={k <= stars ? "on" : ""}>★</i>
                ))}
              </span>
              {d.id % 10 === 0 && !stars && <span class="pn-bonus">💎{MILESTONE_GEMS}</span>}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function PuzzleScreen({ exit }: { exit: () => void }) {
  const [mode, setMode] = useState<{ k: "map" } | { k: "play"; def: StageDef; boosts: string[]; key: number } | { k: "result"; def: StageDef; r: Result }>({ k: "map" });
  useSave();
  const start = (def: StageDef) => {
    syncLives();
    openModal(() => (
      <PreStage
        def={def}
        onStart={(boosts) => {
          const st = pz();
          if (!infinite()) {
            if (st.lives <= 0) {
              closeModal();
              openNoLives();
              return;
            }
            if (st.lives >= maxLives()) st.lifeAt = Date.now();
            st.lives--;
          }
          commit();
          closeModal();
          setMode({ k: "play", def, boosts, key: Date.now() });
        }}
      />
    ));
  };
  if (mode.k === "play") {
    return (
      <div class="game-shell puzzle">
        <div class="gs-top">
          <button class="back" onClick={() => openModal(() => (
            <Sheet title="やめますか？">
              <p class="mt-0">途中でやめるとライフを1つ失います。</p>
              <Btn act="cancel" onClick={() => (closeModal(), reportPlay("puzzle", { win: false, xp: 5 }), setMode({ k: "map" }))}>
                やめる
              </Btn>
            </Sheet>
          ))}>
            ✕
          </button>
          <span class="gs-title">ステージ {mode.def.id}</span>
        </div>
        <Play key={mode.key} def={mode.def} boosts={mode.boosts} onEnd={(r) => setTimeout(() => setMode({ k: "result", def: mode.def, r }), r.win ? 400 : 200)} />
      </div>
    );
  }
  if (mode.k === "result") {
    return (
      <div class="game-shell puzzle">
        <ResultView
          def={mode.def}
          r={mode.r}
          onNext={() => start(STAGES[mode.def.id] ?? mode.def)}
          onRetry={() => start(mode.def)}
          onMap={() => setMode({ k: "map" })}
        />
      </div>
    );
  }
  return (
    <div class="game-shell puzzle">
      <div class="gs-top">
        <button class="back" onClick={exit}>
          ←
        </button>
        <span class="gs-title">💠 プリズムポップ</span>
        <span class="gs-sub">★{totalStars()}</span>
      </div>
      <LivesBar />
      <StageMap onPick={start} />
      <div class="pz-cta">
        <Btn tone="main" onClick={() => start(STAGES[currentStage() - 1])}>
          ステージ {currentStage()} をプレイ
        </Btn>
      </div>
    </div>
  );
}

