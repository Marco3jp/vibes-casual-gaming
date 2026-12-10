import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Icon } from "../../art/Art";
import { play, vibrate } from "../../core/audio";
import { count, toast } from "../../core/economy";
import { GEM, item } from "../../core/items";
import { useSave, useTick } from "../../core/store";
import { fmtCountdown, fmtMinSec } from "../../core/time";
import { confetti } from "../../ui/fx";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { Badge, Bar, Btn, Help, List, Row, Tabs } from "../../ui/kit";
import { RewardRow } from "../../ui/widgets";
import { MergeIcon } from "./art";
import { CUSTOMERS, DRINK_STAMINA, DUST_GEMS, GEN_LEVELS, NEAR_MIN_TIER, PLAY_BONUS_COINS, PLAY_VALUE, STAMINA, xpNeed } from "./data";
import { W, isGen, isItem, type Cell, type ChainRow, type Order } from "./engine";
import { EV_BOOST_MIN, EV_STAMINA_PACK, MG, STAMINA_PACK } from "./items";
import {
  T, canDeliver, claimMilestones, deliverOrder, eventRow, genLevel, genUnlocked, liveEvent, mapRow, mapState, mg, move, nearOrder, nextMilestone,
  nextStaminaMs, readyMilestones, refillPrice, refillWithGems, sell, staminaNow, syncEvent, tapGen, upgradeCost, upgradeGen, useBoost, useDrink, useDust, useStaminaItem,
  type MapKind,
} from "./state";

const GAP = 3;

const chainOf = (id: string): ChainRow => T.chains[id];
const tierName = (c: string, t: number) => chainOf(c).tiers[t - 1].name;

/** 盤面の1マスの大きさ。アプリの幅（最大480px）から7列に割る */
function useCellPx(): number {
  return useMemo(() => {
    const w = Math.min(480, typeof window === "undefined" ? 420 : window.innerWidth) - 24 - 8;
    return Math.floor((w - GAP * (W - 1)) / W);
  }, []);
}

// ---- 表示するだけの数字（くぼみ） ----

function Res({ icon, n, fly }: { icon: string; n: number; fly?: string }) {
  return (
    <span class="mg-res" data-fly={fly}>
      <Icon icon={icon} size={16} />
      <b>{n.toLocaleString("ja-JP")}</b>
    </span>
  );
}

function StaminaPill({ kind, onOpen }: { kind: MapKind; onOpen: () => void }) {
  useTick(1000);
  const n = staminaNow(kind);
  const { max } = STAMINA[kind];
  return (
    <div class="mg-stamina">
      <span class={`mg-st-well ${n === 0 ? "empty" : ""}`}>
        <span class="mg-st-icon">{kind === "core" ? "⚡" : "🔥"}</span>
        <b>
          {n}/{max}
        </b>
        {n < max && <small>{fmtMinSec(nextStaminaMs(kind))}</small>}
      </span>
      <button class="mg-plus" aria-label="スタミナを回復" onClick={() => (play("tap"), onOpen())}>
        +
      </button>
    </div>
  );
}

// ---- シート ----

function openStamina(kind: MapKind) {
  const id = openModal(() => <StaminaSheet kind={kind} close={() => closeModal(id)} />);
}

function StaminaSheet({ kind, close }: { kind: MapKind; close: () => void }) {
  useSave();
  useTick(1000);
  const n = staminaNow(kind);
  const pack = kind === "core" ? MG.stamina : MG.evStamina;
  const packN = kind === "core" ? STAMINA_PACK : EV_STAMINA_PACK;
  const price = refillPrice(kind);
  const near = kind === "event" ? nextMilestone() : null;
  const hasItem = count(pack) > 0 || (kind === "core" && count("acct:drink") > 0);
  const refilled = () => {
    play("reward");
    close();
  };
  return (
    <Sheet title={n === 0 ? "スタミナが切れた" : kind === "core" ? "工房のスタミナ" : "イベントのスタミナ"} onClose={close}>
      <p class="mt-0 text-center">
        <span class="txt-edge text-3xl font-black">
          {kind === "core" ? "⚡" : "🔥"} {n}
        </span>
        <span class="text-muted"> / {STAMINA[kind].max}</span>
      </p>
      {n < STAMINA[kind].max && <p class="text-center text-sm text-muted">次の回復まで {fmtMinSec(nextStaminaMs(kind))}</p>}
      {near && near.left <= near.step * 0.5 && <div class="cont-hype mb-2">次の報酬まで あと {near.left.toLocaleString("ja-JP")}pt！</div>}
      <div class="flex flex-col gap-2">
        {count(pack) > 0 && (
          <Btn tone="main" onClick={() => useStaminaItem(kind) && refilled()}>
            {item(pack).icon} {item(pack).name}を使う（+{packN}・残り{count(pack)}）
          </Btn>
        )}
        {kind === "core" && count("acct:drink") > 0 && (
          <Btn onClick={() => useDrink() && refilled()}>
            🥤 万能ドリンクを使う（+{DRINK_STAMINA}・残り{count("acct:drink")}）
          </Btn>
        )}
        <Btn act="buyGem" tone={hasItem ? "soft" : "main"} onClick={() => refillWithGems(kind) && refilled()}>
          💎{price} で +{STAMINA[kind].refill}
        </Btn>
        <Btn act="cancel" tone="soft" onClick={close}>
          やめておく（時間で回復するのを待つ）
        </Btn>
      </div>
      <p class="mb-0 text-center text-xs text-muted">ジェムでの回復は、その日に使うたびに値段が上がります</p>
    </Sheet>
  );
}

function openNear(kind: MapKind, i: number, onUp: (at: number, found?: { c: string; t: number; gems: number }) => void) {
  const near = nearOrder(kind, i);
  if (!near) return;
  const from = mapState(kind).cells[near.at] as { c: string; t: number };
  const id = openModal(() => (
    <Sheet title="😋 あと1段！" onClose={() => closeModal(id)}>
      <div class="mg-near-row">
        <MergeIcon chain={chainOf(from.c)} tier={from.t} size={56} />
        <span class="text-2xl font-black">→</span>
        <MergeIcon chain={chainOf(near.req.c)} tier={near.req.t} size={64} />
      </div>
      <p class="mt-1 text-center text-sm">
        {tierName(from.c, from.t)} を {tierName(near.req.c, near.req.t)} にすると、この注文を届けられます
      </p>
      <div class="flex flex-col gap-2">
        {count(MG.dust) > 0 ? (
          <Btn tone="main" onClick={() => doUp()}>
            ✨ ひと押しの粉で1段上げる（残り{count(MG.dust)}）
          </Btn>
        ) : (
          <Btn act="buyGem" tone="main" onClick={() => doUp()}>
            💎{DUST_GEMS} で1段上げる
          </Btn>
        )}
        <Btn act="cancel" tone="soft" onClick={() => closeModal(id)}>
          やめておく（自分で重ねて作る）
        </Btn>
      </div>
    </Sheet>
  ));
  const doUp = () => {
    const r = useDust(kind, near.at);
    if (r === false) return;
    closeModal(id);
    onUp(near.at, r);
  };
}

function MilestoneSheet() {
  useSave();
  useTick(1000);
  const ev = liveEvent();
  if (!ev) return <Sheet title="イベント">今はイベントがありません</Sheet>;
  const row = eventRow(ev);
  const ready = readyMilestones();
  return (
    <Sheet
      title={`${row.icon} ${row.name}`}
      foot={
        <Btn tone="main" disabled={!ready.length} onClick={() => claimMilestones()}>
          {ready.length ? `報酬を受け取る（${ready.length}）` : `いま ${ev.pts.toLocaleString("ja-JP")}pt`}
        </Btn>
      }
    >
      <div class="mb-2 flex items-center justify-between gap-2 text-sm">
        <span class="tabular-nums">
          残り <b>{fmtCountdown(ev.until - Date.now())}</b>
        </span>
        <Help>
          イベントの注文を届けるとポイントが貯まり、節目ごとに報酬を受け取れます。イベントが終わると盤面は片付けられ、受け取っていない報酬はそのまま渡し、残ったスタミナは工房のスタミナに、盤面に残った品は工房コインに換えて渡します。おでかけラムネと大入り袋は次のイベントでも使えます。
        </Help>
      </div>
      <List>
        {row.milestones.map((m, i) => {
          const got = ev.claimed.includes(i);
          const can = ready.includes(i);
          return (
            <Row
              dim={got}
              icon={<span class="text-sm font-black">{i + 1}</span>}
              action={got ? <span class="text-xs text-muted">受け取り済み</span> : can ? <span class="text-xs font-black text-good">受け取れる</span> : <span class="text-xs text-muted tabular-nums">あと{(m.pts - ev.pts).toLocaleString("ja-JP")}pt</span>}
            >
              <div class="text-xs text-muted tabular-nums">{m.pts.toLocaleString("ja-JP")}pt</div>
              <RewardRow rewards={m.rewards} size={20} />
            </Row>
          );
        })}
      </List>
    </Sheet>
  );
}

function UpgradeSheet() {
  const s = useSave();
  return (
    <Sheet title="工房の強化">
      <p class="mt-0 text-sm text-muted">生成器を強化すると、押したときに2段目の品が出やすくなります。</p>
      <List>
        {T.core.gens.map((g) => {
          const open = genUnlocked("core", g.id);
          const lv = genLevel(g.id);
          const cost = upgradeCost(g.id);
          return (
            <Row
              dim={!open}
              icon={g.glyph}
              action={
                !open ? (
                  <span class="text-xs text-muted">工房Lv{g.unlock}で開く</span>
                ) : cost === null ? (
                  <span class="txt-edge text-sm font-black">MAX</span>
                ) : (
                  <Btn small disabled={(s.inv[MG.coin] ?? 0) < cost} onClick={() => upgradeGen(g.id) && (play("levelup"), confetti(30))}>
                    <Icon icon={item(MG.coin).icon} size={14} />
                    {cost.toLocaleString("ja-JP")}
                  </Btn>
                )
              }
            >
              <div class="font-black">
                {g.name} <span class="text-sm">Lv{lv}</span>
              </div>
              <div class="text-xs text-muted">
                {chainOf(g.chain).name}・2段目が出る確率 {Math.round(GEN_LEVELS[lv - 1].tier2 * 100)}%
                {cost !== null && open && ` → ${Math.round(GEN_LEVELS[lv].tier2 * 100)}%`}
              </div>
            </Row>
          );
        })}
      </List>
    </Sheet>
  );
}

// ---- 注文 ----

function OrderCard({ kind, o, i, onDeliver, onNear }: { kind: MapKind; o: Order; i: number; onDeliver: (i: number) => void; onNear: (i: number) => void }) {
  const cells = mapState(kind).cells;
  const ready = canDeliver(kind, i);
  const short = !ready && nearOrder(kind, i);
  const near = short && (short.req.t >= NEAR_MIN_TIER || staminaNow(kind) === 0);
  const has = (c: string, t: number) => cells.some((x) => isItem(x) && x.c === c && x.t === t);
  const body = (
    <>
      <span class="mg-who">{CUSTOMERS[o.who]}</span>
      <span class="mg-reqs">
        {o.reqs.map((r) => (
          <span class={`mg-req ${has(r.c, r.t) ? "have" : ""}`}>
            <MergeIcon chain={chainOf(r.c)} tier={r.t} size={34} animate={false} />
            {has(r.c, r.t) && <span class="mg-check">✔</span>}
          </span>
        ))}
      </span>
      <span class="mg-reward">
        {kind === "core" ? (
          <>
            <span>
              <Icon icon={item(MG.coin).icon} size={13} />
              {o.coins}
            </span>
            {o.gems > 0 && <span>💎{o.gems}</span>}
          </>
        ) : (
          <span>{o.pts}pt</span>
        )}
      </span>
      {ready && <span class="mg-give">わたす</span>}
      {near && <span class="mg-near">あと1段！</span>}
    </>
  );
  if (ready || near)
    return (
      <button class={`mg-order panel ${ready ? "ready" : "near"}`} data-order={i} onClick={() => (ready ? onDeliver(i) : onNear(i))}>
        {body}
      </button>
    );
  return (
    <div class="mg-order panel" data-order={i}>
      {body}
    </div>
  );
}

// ---- 盤面 ----

type Fx = { i: number; kind: "spawn" | "merge" | "up"; k: number; dx?: number; dy?: number };

function CellView({ c, i, kind, px, fx, sel, drag, hover, match }: { c: Cell; i: number; kind: MapKind; px: number; fx?: Fx; sel: boolean; drag: boolean; hover: boolean; match: boolean }) {
  if (isGen(c)) {
    const g = mapRow(kind).gens.find((x) => x.id === c.g)!;
    const open = genUnlocked(kind, g.id);
    return (
      <div class="mg-cell" data-i={i}>
        <span class={`mg-gen ${open ? "" : "locked"}`} data-gen={g.id} aria-label={g.name}>
          <span class="mg-gen-glyph">{open ? g.glyph : "🔒"}</span>
          {open && kind === "core" && <span class="mg-gen-lv">Lv{genLevel(g.id)}</span>}
          {!open && <span class="mg-gen-lv">Lv{g.unlock}</span>}
        </span>
      </div>
    );
  }
  return (
    <div class={`mg-cell ${sel ? "sel" : ""} ${hover ? "hover" : ""} ${match ? "match" : ""}`} data-i={i}>
      {isItem(c) && (
        <span
          key={fx ? `${fx.kind}${fx.k}` : "s"}
          class={`mg-piece ${fx ? `fx-${fx.kind}` : ""} ${drag ? "src" : ""}`}
          style={fx?.kind === "spawn" ? { "--dx": fx.dx, "--dy": fx.dy } : undefined}
        >
          <MergeIcon chain={chainOf(c.c)} tier={c.t} size={px - 4} />
        </span>
      )}
    </div>
  );
}

interface DragState {
  from: number;
  x: number;
  y: number;
  id: number;
  moving: boolean;
}

function Board({
  kind, px, sel, setSel, fx, onTapGen, onMove,
}: {
  kind: MapKind; px: number; sel: number; setSel: (i: number) => void; fx: Fx[]; onTapGen: (i: number) => void; onMove: (from: number, to: number) => void;
}) {
  const cells = mapState(kind).cells;
  const ref = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const pd = useRef<DragState | null>(null);
  const [drag, setDrag] = useState<number>(-1);
  const [hover, setHover] = useState<number>(-1);
  const cellAt = (x: number, y: number): number => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-i]");
    return el && ref.current?.contains(el) ? Number(el.dataset.i) : -1;
  };
  const place = (x: number, y: number) => {
    const g = ghost.current;
    const r = ref.current?.getBoundingClientRect();
    if (g && r) g.style.transform = `translate(${x - r.left - px / 2}px, ${y - r.top - px * 0.75}px)`;
  };
  const down = (e: PointerEvent) => {
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || !cells[i]) return;
    pd.current = { from: i, x: e.clientX, y: e.clientY, id: e.pointerId, moving: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const moveP = (e: PointerEvent) => {
    const p = pd.current;
    if (!p || p.id !== e.pointerId || !isItem(cells[p.from])) return;
    if (!p.moving && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) {
      p.moving = true;
      setDrag(p.from);
      setSel(-1);
    }
    if (p.moving) {
      place(e.clientX, e.clientY);
      const h = cellAt(e.clientX, e.clientY);
      if (h !== hover) setHover(h);
    }
  };
  const up = (e: PointerEvent) => {
    const p = pd.current;
    pd.current = null;
    if (!p || p.id !== e.pointerId) return;
    if (p.moving) {
      const to = cellAt(e.clientX, e.clientY);
      setDrag(-1);
      setHover(-1);
      if (to >= 0 && to !== p.from) onMove(p.from, to);
      return;
    }
    const c = cells[p.from];
    if (isGen(c)) onTapGen(p.from);
    else if (isItem(c)) {
      play("tap");
      setSel(sel === p.from ? -1 : p.from);
    }
  };
  const cancel = () => {
    pd.current = null;
    setDrag(-1);
    setHover(-1);
  };
  useEffect(() => {
    if (drag >= 0 && pd.current) place(pd.current.x, pd.current.y);
  }, [drag]);
  const dragged = drag >= 0 ? cells[drag] : null;
  const fxOf = (i: number) => fx.find((f) => f.i === i);
  return (
    <div
      ref={ref}
      class="mg-board in-play"
      style={{ gridTemplateColumns: `repeat(${W}, ${px}px)`, gridAutoRows: `${px}px`, gap: `${GAP}px` }}
      onPointerDown={down}
      onPointerMove={moveP}
      onPointerUp={up}
      onPointerCancel={cancel}
    >
      {cells.map((c, i) => (
        <CellView
          c={c}
          i={i}
          kind={kind}
          px={px}
          fx={fxOf(i)}
          sel={sel === i}
          drag={drag === i}
          hover={hover === i && drag !== i}
          match={!!dragged && isItem(dragged) && isItem(c) && i !== drag && c.c === dragged.c && c.t === dragged.t && c.t < chainOf(c.c).tiers.length}
        />
      ))}
      {isItem(dragged) && (
        <div ref={ghost} class="mg-ghost">
          <MergeIcon chain={chainOf(dragged.c)} tier={dragged.t} size={px} animate={false} />
        </div>
      )}
    </div>
  );
}

// ---- 下の帯：選んだ品の説明と操作 ----

function InfoBar({ kind, sel, onSell, onUp }: { kind: MapKind; sel: number; onSell: () => void; onUp: () => void }) {
  useSave();
  const c = sel >= 0 ? mapState(kind).cells[sel] : null;
  if (isItem(c)) {
    const ch = chainOf(c.c);
    const row = ch.tiers[c.t - 1];
    const top = c.t >= ch.tiers.length;
    return (
      <div class="mg-info panel">
        <span class="well grid size-12 flex-none place-items-center">
          <MergeIcon chain={ch} tier={c.t} size={40} animate={false} />
        </span>
        <div class="min-w-0 flex-1">
          <div class="truncate font-black">{row.name}</div>
          <div class="text-xs text-muted">
            {ch.name} {c.t}/{ch.tiers.length}段{top ? "（いちばん上）" : `・次は${ch.tiers[c.t].name}`}
          </div>
        </div>
        {!top && (
          <Btn small act={count(MG.dust) > 0 ? "confirm" : "buyGem"} onClick={onUp}>
            {count(MG.dust) > 0 ? `✨×${count(MG.dust)}` : `✨💎${DUST_GEMS}`}
          </Btn>
        )}
        <Btn small act="cancel" onClick={onSell}>
          売る <Icon icon={item(MG.coin).icon} size={13} />
          {row.sell}
        </Btn>
      </div>
    );
  }
  if (kind === "core") {
    return (
      <div class="mg-info panel">
        <span class="min-w-0 flex-1 text-xs text-muted">品を押すと、説明と売る・1段上げるができます</span>
        <Btn small onClick={() => openModal(() => <UpgradeSheet />)}>
          🛠️ 工房の強化
        </Btn>
      </div>
    );
  }
  const ev = liveEvent();
  const boosted = ev && ev.boostUntil > Date.now();
  return (
    <div class="mg-info panel">
      <span class="min-w-0 flex-1 text-xs text-muted">{boosted ? <b class="text-good">🧧 ポイント2倍 残り {fmtMinSec(ev!.boostUntil - Date.now())}</b> : `大入り袋で${EV_BOOST_MIN}分間ポイント2倍`}</span>
      <Btn small disabled={count(MG.evBoost) <= 0} onClick={() => useBoost()}>
        🧧 使う（{count(MG.evBoost)}）
      </Btn>
    </div>
  );
}

// ---- 画面 ----

interface NewItem {
  c: string;
  t: number;
  gems: number;
  k: number;
}

export function MergeScreen({ exit }: { exit: () => void }) {
  const s = useSave();
  useTick(1000);
  const [tab, setKind] = useState<MapKind>("core");
  const [sel, setSel] = useState(-1);
  const [fx, setFx] = useState<Fx[]>([]);
  const [floats, setFloats] = useState<{ k: number; text: string; slot: number }[]>([]);
  const [fresh, setFresh] = useState<NewItem | null>(null);
  const px = useCellPx();
  useEffect(() => syncEvent(), []);
  const st = mg();
  const ev = liveEvent();
  const kind = tab === "event" && !ev ? "core" : tab;

  const addFx = (f: Omit<Fx, "k">) => {
    const k = Date.now() + Math.random();
    setFx((l) => [...l.filter((x) => x.i !== f.i), { ...f, k }]);
    setTimeout(() => setFx((l) => l.filter((x) => x.k !== k)), 700);
  };
  const showNew = (f?: { c: string; t: number; gems: number }) => {
    if (!f) return;
    const k = Date.now();
    setFresh({ ...f, k });
    play("reward");
    if (chainOf(f.c).tiers[f.t - 1].rarity >= 4) confetti(60);
    setTimeout(() => setFresh((x) => (x?.k === k ? null : x)), 1800);
  };
  const switchTo = (k: MapKind) => {
    setKind(k);
    setSel(-1);
    setFx([]);
    setFresh(null);
  };

  const onTapGen = (i: number) => {
    const cell = mapState(kind).cells[i];
    if (!isGen(cell)) return;
    const r = tapGen(kind, cell.g);
    if (!r.ok) {
      if (r.why === "stamina") openStamina(kind);
      else if (r.why === "full") (play("bad"), toast("置く場所がありません。重ねるか売って空けよう", "📦"));
      else if (r.why === "locked") play("bad");
      return;
    }
    play("pickup");
    vibrate(8);
    addFx({ i: r.at, kind: "spawn", dx: (i % W) - (r.at % W), dy: Math.floor(i / W) - Math.floor(r.at / W) });
  };
  const onMove = (from: number, to: number) => {
    const r = move(kind, from, to);
    if (r.res.k === "merge") {
      play("match");
      vibrate(15);
      addFx({ i: to, kind: "merge" });
      setSel(to);
      showNew(r.found);
    } else if (r.res.k !== "none") {
      play("swap");
      if (sel === from) setSel(to);
    }
  };
  const onDeliver = (i: number) => {
    const r = deliverOrder(kind, i);
    if (!r) return;
    play("coin");
    vibrate([20, 30, 20]);
    setSel(-1);
    const k = Date.now();
    const text = kind === "core" ? `+${r.coins}${r.gems ? `　💎+${r.gems}` : ""}` : `+${r.pts}pt`;
    setFloats((l) => [...l, { k, text, slot: i }]);
    setTimeout(() => setFloats((l) => l.filter((x) => x.k !== k)), 1200);
    if (r.played) setTimeout(() => toast(`ひと仕事おわり！工房コイン +${r.played * PLAY_BONUS_COINS}`, "🧁"), 300);
  };
  const onUpAt = (at: number, found?: { c: string; t: number; gems: number }) => {
    play("levelup");
    addFx({ i: at, kind: "up" });
    showNew(found);
  };
  const doSell = () => {
    if (sel < 0) return;
    const n = sell(kind, sel);
    if (n) play("coin");
    setSel(-1);
  };
  const doUp = () => {
    const r = useDust(kind, sel);
    if (r === false) return;
    onUpAt(sel, r);
  };

  const map = mapState(kind);
  const row = ev ? eventRow(ev) : null;
  const near = kind === "event" ? nextMilestone() : null;
  const ready = readyMilestones().length;
  return (
    <div class="game-shell merge">
      <div class="gs-top">
        <button class="back" onClick={exit}>
          ←
        </button>
        <span class="gs-title">🧁 菓子店</span>
        <Res icon={item(MG.coin).icon} n={s.inv[MG.coin] ?? 0} fly={MG.coin} />
        <Res icon={item(GEM).icon} n={s.inv[GEM] ?? 0} />
      </div>
      <Tabs
        class="mb-2"
        value={kind}
        onChange={switchTo}
        items={[
          { id: "core", label: "🏠 工房" },
          ...(row ? [{ id: "event" as const, label: `${row.icon} ${row.name}`, badge: ready }] : []),
        ]}
      />
      <div class="mg-hud">
        <StaminaPill kind={kind} onOpen={() => openStamina(kind)} />
        {kind === "core" ? (
          <div class="mg-level">
            <span class="txt-edge font-black">Lv{st.level}</span>
            <Bar value={st.xp} max={xpNeed(st.level)} class="flex-1" />
          </div>
        ) : (
          <button class="mg-level mg-ev-btn" aria-label="節目の報酬" onClick={() => openModal(() => <MilestoneSheet />)}>
            <span class="txt-edge font-black tabular-nums">{ev!.pts.toLocaleString("ja-JP")}pt</span>
            {near ? <Bar value={near.step - near.left} max={near.step} class="flex-1" /> : <span class="flex-1 text-xs font-black text-good">全部達成！</span>}
            <span class="mg-gift relative">
              🎁
              <Badge n={ready} />
            </span>
          </button>
        )}
        <Help>
          生成器を押すとスタミナを1使って品が出ます。同じ品を重ねると1段上がります。注文の品がそろったらカードを押して届けましょう。届けた注文の値打ちが{PLAY_VALUE}貯まるごとに「ひと仕事」になり、ミッションやパスが進みます。
        </Help>
      </div>
      <div class="mg-work" aria-label="ひと仕事">
        <span class="text-xs font-bold text-muted">ひと仕事</span>
        <Bar value={st.served} max={PLAY_VALUE} class="flex-1" />
        {kind === "event" && ev && <span class="text-xs text-muted tabular-nums">残り {fmtCountdown(ev.until - Date.now())}</span>}
      </div>
      <div class="mg-orders">
        {map.orders.map((o, i) => (
          <OrderCard key={o.id} kind={kind} o={o} i={i} onDeliver={onDeliver} onNear={(j) => openNear(kind, j, onUpAt)} />
        ))}
        {floats.map((f) => (
          <span key={f.k} class="mg-float txt-edge" style={{ left: `${(f.slot + 0.5) * 33.3}%` }}>
            {f.text}
          </span>
        ))}
      </div>
      <div class="mg-board-wrap">
        <Board kind={kind} px={px} sel={sel} setSel={setSel} fx={fx} onTapGen={onTapGen} onMove={onMove} />
        {fresh && (
          <div class="mg-new" key={fresh.k}>
            <span class="mg-new-tag txt-edge">NEW!</span>
            <MergeIcon chain={chainOf(fresh.c)} tier={fresh.t} size={84} />
            <b class="txt-edge">{tierName(fresh.c, fresh.t)}</b>
            {fresh.gems > 0 && <span class="txt-edge text-sm">💎+{fresh.gems}</span>}
          </div>
        )}
      </div>
      <InfoBar kind={kind} sel={sel} onSell={doSell} onUp={doUp} />
    </div>
  );
}
