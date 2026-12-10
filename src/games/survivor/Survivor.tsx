import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../../art/Art";
import { play, vibrate } from "../../core/audio";
import { count, grant, pay, toast } from "../../core/economy";
import { GEM, item, type Reward } from "../../core/items";
import { reportPlay, startOffer, track, trackMax } from "../../core/progress";
import { S, commit, useSave } from "../../core/store";
import { fmtMinSec } from "../../core/time";
import { confetti } from "../../ui/fx";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { Btn, Help, Section, Stats } from "../../ui/kit";
import { RewardRow } from "../../ui/widgets";
import { vipLevel, vipPerks } from "../../content/common";
import {
  CHARS, CLEAR_GEMS, DOUBLE_COIN_GEMS, DTYPE_NAME, ENEMIES, FREE_REROLLS, HARD, MASTERY, META, MILESTONE_GEMS, MILESTONE_GEMS_HARD, PASSIVES, REVIVE_GEMS, WEAPONS, WEAPON_MAX,
  autoLoadout, evoPassive, evoWeapon, masteryCost, metaCost, passiveEffect, runCoins,
  type CharDef, type SurvivorStage,
} from "./data";
import { describeChoice } from "./describe";
import { advantage } from "./gen";
import { SV } from "./items";
import { glowSpriteUrl, render } from "./render";
import { World, xpNeed, type Choice } from "./sim";
import { STAGES, sv } from "./state";

function ShapeIcon({ shape, hue, size = 40 }: { shape: string; hue: number; size?: number }) {
  return <img src={glowSpriteUrl(shape, hue, size * 0.28, 62)} width={size} height={size} />;
}

function Coin({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span class="inline-flex items-center gap-0.5">
      <Icon icon={item(SV.coin).icon} size={size} />
      {n.toLocaleString("ja-JP")}
    </span>
  );
}

const WEAPON_SHAPE: Record<string, string> = { bolt: "tri", orbit: "diamond", aura: "circle", laser: "diamond", chain: "star", missile: "tri", nova: "hex", boomerang: "star" };

function WeaponIcon({ id, size }: { id: string; size: number }) {
  return <ShapeIcon shape={WEAPON_SHAPE[id] ?? "circle"} hue={WEAPONS.find((w) => w.id === id)!.hue} size={size} />;
}

function ChoiceIcon({ c }: { c: Choice }) {
  if (c.kind === "weapon" || c.kind === "evo") return <WeaponIcon id={c.id} size={48} />;
  if (c.kind === "coin") return <Icon icon={item(SV.coin).icon} size={40} />;
  return <span style={{ fontSize: "34px" }}>{c.icon}</span>;
}

function buyMeta(id: string) {
  const st = sv();
  const m = META.find((x) => x.id === id)!;
  const lv = st.meta[id] ?? 0;
  if (lv >= m.max) return;
  if (!pay([{ item: SV.coin, n: metaCost(m, lv) }])) return;
  st.meta[id] = lv + 1;
  play("levelup");
  commit();
}

/** パワーアップの解説と強化。続けて強化できるように、強化しても閉じない */
function MetaSheet({ id }: { id: string }) {
  useSave();
  const m = META.find((x) => x.id === id)!;
  const lv = sv().meta[id] ?? 0;
  const max = lv >= m.max;
  return (
    <Sheet title={`${m.icon} ${m.name}`}>
      <Stats
        items={[
          { label: `いま（段階 ${lv}/${m.max}）`, value: m.text(lv) },
          { label: "次の段階", value: max ? "MAX" : m.text(lv + 1) },
        ]}
      />
      <Btn tone="main" disabled={max} onClick={() => buyMeta(id)}>
        {max ? (
          "MAX"
        ) : (
          <>
            <Coin n={metaCost(m, lv)} /> で強化
          </>
        )}
      </Btn>
    </Sheet>
  );
}

type SlotKind = "weapons" | "passives";

function buyMastery(id: string) {
  const st = sv();
  const lv = st.mastery[id] ?? 0;
  if (lv >= MASTERY.max) return;
  if (!pay([{ item: SV.coin, n: masteryCost(lv) }])) return;
  st.mastery[id] = lv + 1;
  play("levelup");
  commit();
}

/** 熟練度の段階 m のときの効果の文 */
function masteryText(kind: SlotKind, id: string, m: number): string {
  if (kind === "weapons") return m ? `威力+${Math.round(m * MASTERY.per * 100)}%` : "なし";
  const p = PASSIVES.find((x) => x.id === id)!;
  return `Lv${p.max}で${p.text(passiveEffect(p, p.max, m))}`;
}

function SlotIcon({ kind, id, size }: { kind: SlotKind; id: string; size: number }) {
  if (kind === "weapons") return <WeaponIcon id={id} size={size} />;
  return <span style={{ fontSize: `${Math.round(size * 0.7)}px`, lineHeight: `${size}px` }}>{PASSIVES.find((p) => p.id === id)!.icon}</span>;
}

/** 進化の相方の名前。持ち込みに入っていれば ready */
function partner(kind: SlotKind, id: string, lo: { weapons: string[]; passives: string[] }): { name: string; ready: boolean } | null {
  if (kind === "weapons") {
    const p = evoPassive(id);
    return p ? { name: `${p.icon}${p.name}`, ready: lo.passives.includes(p.id) } : null;
  }
  const w = evoWeapon(id);
  return w ? { name: w.name, ready: lo.weapons.includes(w.id) } : null;
}

/** 持ち込みの1枠。いまの中身の熟練度を上げるのと、ほかのものと入れ替えるのをここでする */
function SlotSheet({ kind, index }: { kind: SlotKind; index: number }) {
  useSave();
  const st = sv();
  const lo = st.loadout;
  const id = lo[kind][index];
  const fixed = kind === "weapons" && index === 0;
  const m = st.mastery[id] ?? 0;
  const max = m >= MASTERY.max;
  const all = kind === "weapons" ? WEAPONS : PASSIVES;
  const def = all.find((x) => x.id === id)!;
  const w = kind === "weapons" ? WEAPONS.find((x) => x.id === id)! : undefined;
  const evoW = w ?? evoWeapon(id);
  const evoP = w ? evoPassive(id) : PASSIVES.find((p) => p.id === id);
  const swap = (to: string) => {
    lo[kind][index] = to;
    play("tap");
    commit();
  };
  return (
    <Sheet
      title={def.name}
      foot={
        <Btn tone="main" disabled={max} onClick={() => buyMastery(id)}>
          {max ? (
            "MAX"
          ) : (
            <>
              <Coin n={masteryCost(m)} /> で熟練度を上げる
            </>
          )}
        </Btn>
      }
    >
      <div class="flex items-center gap-3">
        <SlotIcon kind={kind} id={id} size={48} />
        <div class="flex-1 text-sm">
          {w ? (
            <>
              <b>{DTYPE_NAME[w.dtype]}</b>：{w.desc}
            </>
          ) : (
            <>1レベルで{(def as (typeof PASSIVES)[number]).text(passiveEffect(def as (typeof PASSIVES)[number], 1, m))}</>
          )}
          {evoW?.evo && evoP && (
            <div class="mt-1 text-xs text-muted">
              ✨ {evoW.name} Lv{WEAPON_MAX}＋{evoP.icon}
              {evoP.name}で「{evoW.evo.name}」に進化（{evoW.evo.desc}）
            </div>
          )}
          {fixed && <div class="mt-1 text-xs text-muted">キャラの武器なので入れ替えられない</div>}
        </div>
      </div>
      <Stats
        items={[
          { label: `熟練度（段階 ${m}/${MASTERY.max}）`, value: masteryText(kind, id, m) },
          { label: "次の段階", value: max ? "MAX" : masteryText(kind, id, m + 1) },
        ]}
      />
      {!fixed && (
        <>
          <div class="mt-4 mb-2 text-sm font-bold text-muted">入れ替える</div>
          <div class="grid grid-cols-2 gap-2">
            {all
              .filter((x) => !lo[kind].includes(x.id))
              .map((x) => {
                const pt = partner(kind, x.id, lo);
                return (
                  <button class="tile flex items-center gap-2 px-2 py-1.5 text-left text-xs" onClick={() => swap(x.id)}>
                    <SlotIcon kind={kind} id={x.id} size={30} />
                    <span class="flex min-w-0 flex-col">
                      <b class="truncate text-sm">{x.name}</b>
                      <span class="text-muted">
                        {kind === "weapons" ? DTYPE_NAME[(x as (typeof WEAPONS)[number]).dtype] : "パッシブ"}・熟練{st.mastery[x.id] ?? 0}
                      </span>
                      {pt && <span class={pt.ready ? "text-good" : "text-muted"}>✨ {pt.name}</span>}
                    </span>
                  </button>
                );
              })}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** レベルアップに出す武器とパッシブ。武器と、それを進化させるパッシブが両方入っていると ✨ を光らせる */
function LoadoutSection({ stage }: { stage: SurvivorStage }) {
  const st = sv();
  const lo = st.loadout;
  const auto = () => {
    const adv = advantage(stage);
    st.loadout = autoLoadout(lo.weapons[0], WEAPONS.filter((w) => adv.good.includes(w.dtype)).map((w) => w.id));
    play("swap");
    commit();
  };
  return (
    <Section
      title="持ち込み"
      aside={
        <Btn small block={false} onClick={auto}>
          おまかせ
        </Btn>
      }
    >
      <div class="flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <span class="flex-1">レベルアップにはここに入れたものだけが出る</span>
        <Help>
          武器をLv{WEAPON_MAX}にして、対になるパッシブを持っていると、レベルアップと宝箱で進化を選べる。✨が光っている枠は、相方も持ち込んでいる。熟練度は枠を押してネオンコインで上げ、1段階ごとに武器の威力かパッシブの効果が{Math.round(MASTERY.per * 100)}%増える。おまかせは、いまのステージの有利な攻撃の武器と、その相方のパッシブを入れる。
        </Help>
      </div>
      {(["weapons", "passives"] as SlotKind[]).map((kind) => (
        <div class="mt-2 grid grid-cols-4 gap-1.5" aria-label={kind === "weapons" ? "持ち込む武器" : "持ち込むパッシブ"}>
          {lo[kind].map((id, i) => {
            const pt = partner(kind, id, lo);
            const def = (kind === "weapons" ? WEAPONS : PASSIVES).find((x) => x.id === id)!;
            return (
              <button class="tile relative flex flex-col items-center py-1.5 text-[10px]" onClick={() => openModal(() => <SlotSheet kind={kind} index={i} />)}>
                <SlotIcon kind={kind} id={id} size={32} />
                <b class="w-full truncate px-0.5 text-center text-[11px]">{def.name}</b>
                <span class="text-muted tabular-nums">熟練{st.mastery[id] ?? 0}</span>
                {pt && <span class={`sv-pair ${pt.ready ? "ready" : ""}`}>✨</span>}
              </button>
            );
          })}
        </div>
      ))}
    </Section>
  );
}

function Lobby({ onStart, exit }: { onStart: (stage: SurvivorStage, hard: boolean, dash: boolean) => void; exit: () => void }) {
  const s = useSave();
  const st = sv();
  const [stageId, setStageId] = useState(Math.min(STAGES.length, (Math.max(0, ...Object.keys(st.cleared).map(Number)) || 0) + 1));
  const [hard, setHard] = useState(false);
  const [dash, setDash] = useState(false);
  const stage = STAGES[stageId - 1];
  const unlocked = (id: number) => id === 1 || !!st.cleared[id - 1];
  const adv = advantage(stage);
  const coins = s.inv[SV.coin] ?? 0;
  const unlockChar = (c: CharDef) => {
    if (count(SV.charTicket) > 0) {
      openModal(() => (
        <Sheet title={`${c.name} を解放`}>
          <div class="flex flex-col gap-2">
            <Btn tone="main" onClick={() => pay([{ item: SV.charTicket, n: 1 }]) && (st.chars.push(c.id), (st.char = c.id), commit(), closeModal())}>
              🎟️ キャラ解放チケットを使う
            </Btn>
            <Btn onClick={() => pay([{ item: SV.coin, n: c.cost }]) && (st.chars.push(c.id), (st.char = c.id), commit(), closeModal())}>
              <Coin n={c.cost} /> で解放
            </Btn>
          </div>
        </Sheet>
      ));
      return;
    }
    if (pay([{ item: SV.coin, n: c.cost }])) {
      st.chars.push(c.id);
      st.char = c.id;
      play("levelup");
      commit();
    }
  };
  const metaTotal = Object.values(st.meta).reduce((a, b) => a + b, 0);
  return (
    <div class="game-shell survivor">
      <div class="gs-top">
        <button class="back" onClick={exit}>
          ←
        </button>
        <span class="gs-title">🔺 ネオンサバイバー</span>
        <span class="gs-sub">
          <Coin n={coins} size={16} />
        </span>
      </div>
      <div class="grid grid-cols-4 gap-1.5">
        {STAGES.map((x) => (
          <button
            class={`tile relative flex flex-col items-center py-2 ${x.id === stageId ? "tile-selected" : ""} ${unlocked(x.id) ? "" : "opacity-35"}`}
            disabled={!unlocked(x.id)}
            onClick={() => setStageId(x.id)}
          >
            <b class="text-lg leading-tight">{x.id}</b>
            <small class="text-[10px] text-muted">{x.name}</small>
            {st.cleared[x.id] ? <span class="absolute top-0.5 right-1 text-xs">{st.cleared[x.id] >= 2 ? "👑" : "✔"}</span> : null}
          </button>
        ))}
      </div>

      <Section class="mt-5" title={`ステージ${stage.id} ${stage.name}`} aside={st.best[stage.id] ? `最高 ${fmtMinSec(st.best[stage.id] * 1000)}` : undefined}>
        <div class="flex flex-col gap-1.5">
          {stage.featured.map((id) => {
            const e = ENEMIES.find((x) => x.id === id)!;
            return (
              <div class="flex items-center gap-2 text-sm">
                <ShapeIcon shape={e.shape} hue={e.hue} size={30} />
                <b>{e.name}</b>
                <span class="text-xs text-muted">{e.hint}</span>
              </div>
            );
          })}
        </div>
        <div class="mt-2 flex gap-3 text-xs font-bold">
          {adv.good.length > 0 && <span class="text-good">有利: {adv.good.map((d) => DTYPE_NAME[d]).join("・")}</span>}
          {adv.bad.length > 0 && <span class="text-bad">不利: {adv.bad.map((d) => DTYPE_NAME[d]).join("・")}</span>}
        </div>
        <div class="mt-1 text-xs text-muted">
          ボス: {stage.boss.name}（{fmtMinSec(stage.bossAt * 1000)} に出現）
        </div>
        {st.cleared[stage.id] ? (
          <label class="mt-2 flex cursor-pointer items-center justify-between text-sm">
            ハードモード（敵が強い・報酬{HARD.coins}倍）
            <input type="checkbox" class="toggle toggle-sm" checked={hard} onChange={(e) => setHard((e.target as HTMLInputElement).checked)} />
          </label>
        ) : null}
      </Section>

      <Section title="キャラ">
        <div class="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3">
          {CHARS.map((c) => {
            const own = st.chars.includes(c.id);
            const w = WEAPONS.find((x) => x.id === c.weapon)!;
            return (
              <button
                class={`tile flex w-26 flex-none flex-col items-center gap-0.5 px-1 py-2 text-[11px] ${st.char === c.id ? "tile-selected" : ""} ${own ? "" : "opacity-60"}`}
                onClick={() => (own ? ((st.char = c.id), commit()) : unlockChar(c))}
              >
                <ShapeIcon shape={c.shape} hue={c.hue} size={44} />
                <b class="text-sm">{c.name}</b>
                <span>{w.name}</span>
                <span class="text-muted">{c.bonusText}</span>
                {!own && (
                  <span class="font-black">
                    <Coin n={c.cost} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Section>

      <LoadoutSection stage={stage} />

      <Section title="パワーアップ" aside={`合計Lv${metaTotal}`}>
        <div class="grid grid-cols-3 gap-x-2 gap-y-3">
          {META.map((m) => {
            const lv = st.meta[m.id] ?? 0;
            const max = lv >= m.max;
            const cost = metaCost(m, lv);
            return (
              <button class={`tile flex flex-col items-center py-2 text-xs ${max ? "opacity-50" : ""}`} onClick={() => openModal(() => <MetaSheet id={m.id} />)}>
                <span class="text-2xl leading-tight">{m.icon}</span>
                <b class="text-sm">{m.name}</b>
                <span class="text-muted tabular-nums">
                  Lv{lv}/{m.max}
                </span>
                <span class={`font-bold tabular-nums ${!max && coins >= cost ? "text-good" : "text-muted"}`}>{max ? "MAX" : <Coin n={cost} />}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <div class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span>
          <Icon icon="geo:core:170" size={20} /> 復活コア ×{count(SV.revive)}
        </span>
        <span>🎲 リロール ×{count(SV.reroll)}</span>
        <label class="flex cursor-pointer items-center gap-2">
          <input type="checkbox" class="toggle toggle-sm" checked={dash} disabled={count(SV.dash) === 0} onChange={(e) => setDash((e.target as HTMLInputElement).checked)} />
          ⚡スタートダッシュ（×{count(SV.dash)}）
        </label>
      </div>
      <div class="pz-cta">
        <Btn tone="main" onClick={() => onStart(stage, hard, dash && pay([{ item: SV.dash, n: 1 }]))}>
          出撃！
        </Btn>
      </div>
    </div>
  );
}

interface RunEnd {
  clear: boolean;
  stage: SurvivorStage;
  hard: boolean;
  time: number;
  kills: number;
  level: number;
  coins: number;
}

function Run({ stage, hard, dash, onEnd }: { stage: SurvivorStage; hard: boolean; dash: boolean; onEnd: (r: RunEnd) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const [, setTick] = useState(0);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [freeRerolls, setFreeRerolls] = useState(() => FREE_REROLLS + (sv().meta.reroll ?? 0));
  const [dead, setDead] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const revives = useRef(0);
  const ended = useRef(false);
  const st = sv();
  const char = CHARS.find((c) => c.id === st.char) ?? CHARS[0];

  useEffect(() => {
    const w = new World({ stage, char, meta: st.meta, loadout: st.loadout, mastery: st.mastery, seed: Date.now() & 0xffffff, dash, hard });
    worldRef.current = w;
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const resize = () => {
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    resize();
    addEventListener("resize", resize);
    const keys = new Set<string>();
    const kd = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    addEventListener("keydown", kd);
    addEventListener("keyup", ku);
    let stick: { ox: number; oy: number; x: number; y: number } | null = null;
    const pd = (e: PointerEvent) => {
      stick = { ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };
    const pm = (e: PointerEvent) => {
      if (stick) {
        stick.x = e.clientX;
        stick.y = e.clientY;
      }
    };
    const pu = () => (stick = null);
    canvas.addEventListener("pointerdown", pd);
    canvas.addEventListener("pointermove", pm);
    canvas.addEventListener("pointerup", pu);
    canvas.addEventListener("pointercancel", pu);
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let hudT = 0;
    const lastSfx: Record<string, number> = {};
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let mx = 0;
      let my = 0;
      if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
      if (keys.has("d") || keys.has("arrowright")) mx += 1;
      if (keys.has("w") || keys.has("arrowup")) my -= 1;
      if (keys.has("s") || keys.has("arrowdown")) my += 1;
      if (stick) {
        const dx = stick.x - stick.ox;
        const dy = stick.y - stick.oy;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
          mx = (dx / d) * Math.min(1, d / 40);
          my = (dy / d) * Math.min(1, d / 40);
        }
      }
      if (!pausedRef.current && w.state === "play" && w.pendingLevels === 0 && w.pendingChests === 0) {
        acc += dt;
        while (acc >= 1 / 60) {
          w.step(1 / 60, mx, my);
          acc -= 1 / 60;
        }
      } else acc = 0;
      for (const name of new Set(w.sfxQueue)) {
        const gap = name === "shoot" ? 0.12 : name === "pickup" ? 0.05 : name === "hit" ? 0.15 : 0;
        if (now / 1000 - (lastSfx[name] ?? 0) >= gap) {
          play(name);
          lastSfx[name] = now / 1000;
          if (name === "hit") vibrate(20);
        }
      }
      w.sfxQueue.length = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      render(ctx, w, canvas.clientWidth, canvas.clientHeight, char.shape, char.hue);
      if (stick) {
        const rc = canvas.getBoundingClientRect();
        const ox = stick.ox - rc.left;
        const oy = stick.oy - rc.top;
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ox, oy, 40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        const dx = stick.x - stick.ox;
        const dy = stick.y - stick.oy;
        const d = Math.min(40, Math.hypot(dx, dy));
        const a = Math.atan2(dy, dx);
        ctx.arc(ox + Math.cos(a) * d, oy + Math.sin(a) * d, 16, 0, Math.PI * 2);
        ctx.fill();
      }
      if (now - hudT > 100) {
        hudT = now;
        setTick((x) => x + 1);
      }
      if ((w.pendingLevels > 0 || w.pendingChests > 0) && !choiceOpen.current) {
        choiceOpen.current = true;
        setChoices(w.choices(3 + (w.pendingChests > 0 ? 0 : 0)));
      }
      if (w.state === "dead" && !deadOpen.current) {
        deadOpen.current = true;
        setDead(true);
        play("lose");
      }
      if (w.state === "clear" && !ended.current) {
        ended.current = true;
        setTimeout(() => finish(true), 900);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      removeEventListener("keydown", kd);
      removeEventListener("keyup", ku);
    };
  }, []);
  const choiceOpen = useRef(false);
  const deadOpen = useRef(false);

  const finish = (clear: boolean) => {
    const w = worldRef.current!;
    onEnd({ clear, stage, hard, time: w.t, kills: w.kills, level: w.level, coins: w.coins });
  };

  const pickChoice = (c: Choice) => {
    const w = worldRef.current!;
    w.pick(c);
    play(c.kind === "evo" ? "reveal5" : "tap");
    if (c.kind === "evo") confetti(60);
    choiceOpen.current = false;
    setChoices(null);
  };

  const reroll = () => {
    const w = worldRef.current!;
    if (freeRerolls > 0) setFreeRerolls(freeRerolls - 1);
    else if (!pay([{ item: SV.reroll, n: 1 }])) return;
    play("swap");
    setChoices(w.choices(3));
  };

  const revive = (useItem: boolean) => {
    const price = REVIVE_GEMS * (revives.current + 1);
    if (useItem ? !pay([{ item: SV.revive, n: 1 }]) : !pay([{ item: GEM, n: price }])) return;
    revives.current++;
    worldRef.current!.revive();
    deadOpen.current = false;
    setDead(false);
  };

  const w = worldRef.current;
  const timeLeft = w ? stage.bossAt - w.t : stage.bossAt;
  return (
    <div class="sv-run in-play">
      <canvas ref={ref} class="sv-canvas" />
      {w && (
        <div class="sv-hud">
          <div class="sv-xp">
            <div style={{ width: `${(w.xp / xpNeed(w.level)) * 100}%` }} />
            <span>Lv{w.level}</span>
          </div>
          <div class="sv-row">
            <span class="sv-time">{w.bossSpawned ? "⚠ BOSS" : fmtMinSec(timeLeft * 1000)}</span>
            <span>💀{w.kills}</span>
            <Coin n={w.coins} />
            <button class="sv-pause" onClick={() => ((pausedRef.current = !paused), setPaused(!paused))}>
              {paused ? "▶" : "❚❚"}
            </button>
          </div>
          <div class="sv-hp">
            <div style={{ width: `${(Math.max(0, w.hp) / w.maxHp) * 100}%` }} />
            <span>
              {Math.ceil(Math.max(0, w.hp))}/{w.maxHp}
            </span>
          </div>
          {w.boss && !w.boss.dead && (
            <div class="sv-bossbar">
              <span>{stage.boss.name}</span>
              <div style={{ width: `${(w.boss.hp / w.boss.maxHp) * 100}%` }} />
            </div>
          )}
          <div class="sv-slots">
            {w.weapons.map((x) => (
              <span class={x.evo ? "evo" : ""} style={{ "--hue": WEAPONS.find((d) => d.id === x.id)!.hue }}>
                {x.evo ? "✦" : x.lv}
              </span>
            ))}
            {Object.entries(w.passives).map(([id, lv]) => (
              <span class="ps">
                {PASSIVES.find((p) => p.id === id)!.icon}
                {lv}
              </span>
            ))}
          </div>
        </div>
      )}
      {choices && (
        <div class="sv-levelup">
          <div class="lu-title">{w && w.pendingChests > 0 ? "📦 宝箱！" : "LEVEL UP!"}</div>
          {choices.map((c) => {
            const d = describeChoice(w!, c);
            return (
              <button class={`lu-card ${c.kind}`} onClick={() => pickChoice(c)}>
                <ChoiceIcon c={c} />
                <div>
                  <b>
                    {c.name}
                    {c.kind === "weapon" || c.kind === "passive" ? <span class="lu-lv">{c.lv > 1 ? `Lv${c.lv}` : "NEW"}</span> : null}
                    {d.dtype && <span class="lu-dtype">{d.dtype}</span>}
                  </b>
                  <small>{d.main}</small>
                  {d.change && <em class="lu-change">{d.change}</em>}
                  {d.syn && <span class={`lu-syn ${d.syn.ready ? "ready" : ""}`}>✨ {d.syn.text}</span>}
                </div>
              </button>
            );
          })}
          <button class="lu-reroll" disabled={freeRerolls === 0 && count(SV.reroll) === 0} onClick={reroll}>
            🎲 引き直す（{freeRerolls > 0 ? `無料 あと${freeRerolls}回` : `リロール ×${count(SV.reroll)}`}）
          </button>
        </div>
      )}
      {paused && !choices && (
        <div class="sv-levelup">
          <div class="lu-title">一時停止</div>
          <Btn tone="main" onClick={() => ((pausedRef.current = false), setPaused(false))}>
            再開
          </Btn>
          <Btn act="cancel" tone="soft" onClick={() => ((ended.current = true), finish(false))}>
            あきらめる
          </Btn>
        </div>
      )}
      {dead && (
        <div class="sv-levelup dead">
          <div class="lu-title">💥 やられた！</div>
          {w?.boss && !w.boss.dead && <div class="cont-hype">ボスのHPはあと {Math.round((w.boss.hp / w.boss.maxHp) * 100)}%！</div>}
          <div class="flex flex-col gap-2">
            {count(SV.revive) > 0 && (
              <Btn tone="main" onClick={() => revive(true)}>
                💠 復活コアで復活（{count(SV.revive)}）
              </Btn>
            )}
            <Btn act="buyGem" tone={count(SV.revive) > 0 ? "soft" : "main"} onClick={() => revive(false)}>
              💎{REVIVE_GEMS * (revives.current + 1)} で復活
            </Btn>
            <Btn act="cancel" tone="soft" onClick={() => ((ended.current = true), finish(false))}>
              結果を見る
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}

function Results({ r, onBack }: { r: RunEnd; onBack: () => void }) {
  const st = sv();
  const [doubled, setDoubled] = useState(false);
  const greed = 1 + (st.meta.greed ?? 0) * 0.12 + vipPerks(vipLevel(S().spent)).coinBonus;
  const base = runCoins({ ...r, stageId: r.stage.id }, greed);
  const [{ rewards, milestone }] = useState(() => {
    const out: Reward[] = [{ item: SV.coin, n: base }];
    const prev = st.cleared[r.stage.id] ?? 0;
    const tier = r.hard ? 2 : 1;
    const bonus = r.clear && prev < tier ? (r.hard ? MILESTONE_GEMS_HARD : MILESTONE_GEMS)[r.stage.id] : undefined;
    if (r.clear && prev < tier) out.push({ item: GEM, n: (r.hard ? CLEAR_GEMS.hard : CLEAR_GEMS.normal) + (bonus ?? 0) });
    return { rewards: out, milestone: !!bonus };
  });
  useEffect(() => {
    const prev = st.cleared[r.stage.id] ?? 0;
    if (r.clear) st.cleared[r.stage.id] = Math.max(prev, r.hard ? 2 : 1);
    st.best[r.stage.id] = Math.max(st.best[r.stage.id] ?? 0, Math.round(r.time));
    commit();
    track("survivor.kills", r.kills);
    // 1プレイが2分半ほどなので、分で切り捨てると半端の30秒が毎回消える
    track("survivor.minutes", Math.floor(r.time / 30) / 2);
    if (r.clear) {
      track("survivor.clear");
      trackMax("survivor.stage", r.stage.id);
      confetti(150);
      play("win");
    } else startOffer("offer.survivor", 30 * 60_000);
    trackMax("survivor.level", r.level);
    reportPlay("survivor", { win: r.clear, xp: 20 + Math.floor(r.time / 15) });
    grant(rewards, { silent: !milestone, title: r.clear ? "ステージクリア報酬" : "獲得報酬" });
  }, []);
  const double = () => {
    if (!pay([{ item: GEM, n: DOUBLE_COIN_GEMS }])) return;
    grant([{ item: SV.coin, n: base }], { title: "コイン2倍！" });
    setDoubled(true);
  };
  return (
    <div class="game-shell survivor">
      <div class={`pz-result ${r.clear ? "win" : "lose"}`}>
        <div class="res-title">{r.clear ? "ステージクリア！" : "ゲームオーバー"}</div>
        <div class="res-stage">
          ステージ{r.stage.id} {r.stage.name}
          {r.hard ? "（ハード）" : ""}
        </div>
        <div class="sv-res-grid">
          <div>
            <small>生存時間</small>
            <b>{fmtMinSec(r.time * 1000)}</b>
          </div>
          <div>
            <small>撃破</small>
            <b>{r.kills.toLocaleString("ja-JP")}</b>
          </div>
          <div>
            <small>レベル</small>
            <b>{r.level}</b>
          </div>
        </div>
        <RewardRow rewards={rewards} size={30} />
        {!doubled ? (
          <Btn act="buyGem" tone="main" onClick={double}>
            💎{DOUBLE_COIN_GEMS} でコインを2倍にする
          </Btn>
        ) : (
          <div class="text-muted">2倍で受け取りました</div>
        )}
        <Btn act="cancel" onClick={onBack}>
          ロビーへ
        </Btn>
      </div>
    </div>
  );
}

export function SurvivorScreen({ exit }: { exit: () => void }) {
  const [mode, setMode] = useState<{ k: "lobby" } | { k: "run"; stage: SurvivorStage; hard: boolean; dash: boolean; key: number } | { k: "result"; r: RunEnd }>({ k: "lobby" });
  if (mode.k === "run") return <Run key={mode.key} stage={mode.stage} hard={mode.hard} dash={mode.dash} onEnd={(r) => setMode({ k: "result", r })} />;
  if (mode.k === "result") return <Results r={mode.r} onBack={() => setMode({ k: "lobby" })} />;
  return <Lobby exit={exit} onStart={(stage, hard, dash) => (toast("ジョイスティック：画面をドラッグ／WASD", "🕹️"), setMode({ k: "run", stage, hard, dash, key: Date.now() }))} />;
}
