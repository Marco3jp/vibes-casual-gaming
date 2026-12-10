import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../../art/Art";
import { vibrate } from "../../core/audio";
import { addRaw, count, grant, pay } from "../../core/economy";
import { GEM, item } from "../../core/items";
import { reportPlay, startOffer, track, trackMax } from "../../core/progress";
import { commit, useSave, useTick } from "../../core/store";
import { dayKey, fmtCountdown, msToNextDay } from "../../core/time";
import { confetti, moneyRain } from "../../ui/fx";
import { Bar, Btn, Card, Help, Section, Stats, Tabs } from "../../ui/kit";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { go } from "../../ui/router";
import { RewardRow } from "../../ui/widgets";
import { takeDevStops } from "./dev";
import { Sym } from "./SymArt";
import { pointsLeft, randomStops, spinCost, step, type Machine, type SpinResult } from "./engine";
import { SL } from "./items";
import type { MachineId } from "./machines";
import {
  AUTO_COUNTS, AUTO_LOSS_LIMITS, AUTO_PAUSE_MS, AUTO_WIN_STOPS, BETS, BIG_WIN, DAILY_MEDALS, EXCHANGES, MEGA_WIN, OFFER_ID, OFFER_MS, PLAY_SPINS, REEL_GAP_MS, REEL_MS, WIN_PAUSE_MS,
} from "./rules";
import { sfxFanfare, sfxSpin, sfxStop, sfxTick, sfxWin } from "./sound";
import { dailyReady, engineOf, sl } from "./state";
import { MACHINES, machine } from "./table";

/** ショップでスロットの商品を並べている区分 */
const GAME_SECTION = "スロット";
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const fmt = (n: number) => Math.floor(n).toLocaleString("ja-JP");
const pctOf = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

function Medals({ n, size = 18 }: { n: number; size?: number }) {
  return (
    <span class="inline-flex items-center gap-1 font-black tabular-nums">
      <Icon icon={item(SL.medal).icon} size={size} />
      {fmt(n)}
    </span>
  );
}

// ---- リール ----

interface ReelsApi {
  spin: (stops: number[]) => Promise<void>;
}

/**
 * リール。帯には生成した並びをそのまま並べ、抽選した止まる位置まで回して止める。
 * 帯の位置は requestAnimationFrame で動かし、止まった位置の上下に見えるのも実際の並び
 */
function Reels({ m, apiRef, win, fs }: { m: Machine; apiRef: { current: ReelsApi | null }; win: SpinResult | null; fs: boolean }) {
  const cols = useRef<(HTMLDivElement | null)[]>([]);
  const pos = useRef<number[]>(randomStops(m, Math.random));
  const L = m.strips[0].length;
  const cells = L + m.rows + 1;
  const place = (r: number) => {
    const el = cols.current[r];
    if (!el) return;
    const p = ((pos.current[r] % L) + L) % L;
    el.style.transform = `translateY(${(-p * 100) / cells}%)`;
  };
  useEffect(() => {
    m.strips.forEach((_, r) => place(r));
    apiRef.current = {
      spin: (target) =>
        new Promise((resolve) => {
          const t0 = performance.now();
          const p0 = [...pos.current];
          // 下へ流す。リールごとに周回を1つずつ増やし、左から順に止める
          const dist = p0.map((p, r) => (2 + r) * L + ((((p - target[r]) % L) + L) % L));
          const dur = p0.map((_, r) => REEL_MS + REEL_GAP_MS * r);
          const done = p0.map(() => false);
          cols.current.forEach((c) => c?.classList.add("spinning"));
          const frame = (now: number) => {
            let all = true;
            for (let r = 0; r < p0.length; r++) {
              if (done[r]) continue;
              const u = Math.min(1, (now - t0) / dur[r]);
              const e = 1 - (1 - u) ** 3;
              pos.current[r] = p0[r] - dist[r] * e;
              place(r);
              if (u >= 1) {
                done[r] = true;
                pos.current[r] = target[r];
                place(r);
                const c = cols.current[r];
                c?.classList.remove("spinning");
                c?.parentElement?.classList.remove("bump");
                void c?.parentElement?.offsetWidth;
                c?.parentElement?.classList.add("bump");
                sfxStop(m.id, r);
              } else all = false;
            }
            if (all) resolve();
            else requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        }),
    };
    return () => {
      apiRef.current = null;
    };
  }, [m.id]);

  // 当たったマス。ラインは左から並んだ数だけ、🦪と✉️はどこでも
  const lit = new Set<string>();
  if (win) {
    for (const w of win.ev.lines) for (let r = 0; r < w.n; r++) lit.add(`${r}:${m.lines[w.line][r]}`);
    win.grid.forEach((col, r) => col.forEach((s, row) => (s === m.scatter || s === m.letter) && lit.add(`${r}:${row}`)));
  }
  return (
    <div class={`sl-reels ${fs ? "fs" : ""}`} style={{ "--reels": m.reels, "--rows": m.rows }}>
      {m.strips.map((strip, r) => (
        <div class="sl-reel">
          <div class="sl-strip" ref={(el) => {
            cols.current[r] = el;
          }} style={{ height: `${(cells / m.rows) * 100}%` }}>
            {Array.from({ length: cells }, (_, k) => (
              <div class="sl-cell">
                <Sym m={m} s={strip[k % L]} size={m.reels === 3 ? 88 : 56} />
              </div>
            ))}
          </div>
        </div>
      ))}
      <div class="sl-hl" aria-hidden="true">
        {Array.from({ length: m.rows }, (_, row) =>
          Array.from({ length: m.reels }, (_, r) => <i class={lit.has(`${r}:${row}`) ? "on" : ""} style={{ gridRow: row + 1, gridColumn: r + 1 }} />),
        )}
      </div>
      {win && win.ev.lines.length > 0 && (
        <svg class="sl-lines" viewBox={`0 0 ${m.reels} ${m.rows}`} preserveAspectRatio="none" aria-hidden="true">
          {win.ev.lines.map((w) => (
            <polyline points={m.lines[w.line].map((row, r) => `${r + 0.5},${row + 0.5}`).join(" ")} style={{ "--k": w.line }} />
          ))}
        </svg>
      )}
    </div>
  );
}

// ---- 説明のシート ----

/** 小さな盤面にラインを描く。ペイラインの説明に使う */
function LineMap({ m, line }: { m: Machine; line: number }) {
  return (
    <svg class="sl-linemap" viewBox={`0 0 ${m.reels} ${m.rows}`} aria-label={`ライン${line + 1}`}>
      {Array.from({ length: m.rows }, (_, row) => Array.from({ length: m.reels }, (_, r) => <rect x={r + 0.08} y={row + 0.08} width="0.84" height="0.84" rx="0.15" class={m.lines[line][r] === row ? "on" : ""} />))}
    </svg>
  );
}

function openPaytable(m: Machine, bet: number) {
  const cost = spinCost(m, bet);
  const fs = m.freeSpins;
  const story = m.story;
  const normals = m.symbols.map((s, i) => ({ s, i })).filter((x) => x.s.kind === "normal").reverse();
  const runs = m.reels === 3 ? [3] : [3, 4, 5];
  openModal(() => (
    <Sheet title={`${m.name} の遊び方`} class={`sl-sheet m-${m.id}`}>
      <p class="mt-0 text-sm">{m.howto}</p>
      <Section title="1回に使うメダル">
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {BETS.map((b) => (
            <span class={b === bet ? "font-black" : "text-muted"}>
              BET×{b}：<Medals n={spinCost(m, b)} size={14} />（{m.lines.length}ライン×{b}枚）
            </span>
          ))}
        </div>
      </Section>
      <Section title="払い戻し率と当たる確率">
        <Stats
          cols={2}
          items={[
            { label: "払い戻し率", value: pctOf(m.stats.rtp) },
            { label: `当たる確率（${(1 / m.stats.hit).toFixed(1)}回に1回）`, value: pctOf(m.stats.hit, 0) },
            ...(fs ? [{ label: "フリースピンに入る確率", value: `1/${Math.round(1 / m.stats.bonusRate)}` }] : []),
            { label: "1回の最大", value: `BETの${fmt(m.stats.maxWin)}倍` },
          ]}
        />
        <p class="mb-0 text-xs text-muted">
          払い戻し率は、使ったメダルに対して戻るメダルの割合。内訳はライン {pctOf(m.stats.rtpLine)}
          {fs && `・フリースピン ${pctOf(m.stats.rtpBonus)}・🦪 ${pctOf(m.stats.rtpScatter)}`}
          {story && `・章の宝箱 ${pctOf(m.stats.rtpPot)}`}。生成のときに全部の並びから計算した値。
        </p>
      </Section>
      <Section title={`配当表（BET×${bet}）`}>
        <div class="list divide-y divide-line">
          {normals.map(({ s, i }) => (
            <div class="flex items-center gap-3 py-1.5">
              <Sym m={m} s={i} size={40} live />
              <span class="flex-1 text-sm font-bold">{s.name}</span>
              {Object.entries(s.pays ?? {}).map(([n, mult]) => (
                <span class="w-20 text-right text-sm tabular-nums">
                  <small class="text-muted">{n}つ </small>
                  <b>{fmt(mult * bet)}</b>
                </span>
              ))}
            </div>
          ))}
          {m.wild >= 0 && (
            <div class="flex items-center gap-3 py-1.5">
              <Sym m={m} s={m.wild} size={40} live />
              <span class="flex-1 text-sm">
                <b>{m.symbols[m.wild].name}</b>：どの絵柄の代わりにもなる（{m.symbols[m.wild].fixed!.flatMap((n, r) => (n ? [r + 1] : [])).join("・")}本目のリール）
              </span>
            </div>
          )}
          {m.scatter >= 0 && (
            <div class="flex items-center gap-3 py-1.5">
              <Sym m={m} s={m.scatter} size={40} live />
              <span class="flex-1 text-sm">
                <b>{m.symbols[m.scatter].name}</b>：どこに出ても数える。
                {Object.entries(m.symbols[m.scatter].pays ?? {}).map(([n, mult]) => `${n}つで${fmt(mult * cost)}枚`).join("・")}
              </span>
            </div>
          )}
          {m.letter >= 0 && (
            <div class="flex items-center gap-3 py-1.5">
              <Sym m={m} s={m.letter} size={40} live />
              <span class="flex-1 text-sm">
                <b>{m.symbols[m.letter].name}</b>：どこに出ても、1つで配達ポイント+{story!.perLetter}
              </span>
            </div>
          )}
        </div>
        <p class="mb-0 text-xs text-muted">
          ラインの配当は、左のリールから{runs.join("・")}つ並んだとき{m.symbols.some((s) => s.pays?.[2]) && "（🍒は2つから）"}。1本のラインでは、いちばん高い配当だけを数える。
        </p>
      </Section>
      <Section title={`ペイライン（${m.lines.length}本）`}>
        <div class="flex flex-wrap gap-2">
          {m.lines.map((_, k) => (
            <span class="flex flex-col items-center text-[10px] text-muted">
              <LineMap m={m} line={k} />
              {k + 1}
            </span>
          ))}
        </div>
      </Section>
      {fs && (
        <Section title="フリースピン">
          <ul class="m-0 pl-5 text-sm">
            <li>🦪が{fs.trigger}つ以上出るか、真珠ゲージが{fs.gauge}個たまると、フリースピン{fs.spins}回</li>
            <li>フリースピンの配当は{fs.mul}倍。BETは入ったときのまま。メダルは使わない</li>
            <li>フリースピン中に🦪が{fs.trigger}つ以上出ると、{fs.retrigger}回足される</li>
            <li>1回の突入で平均 {m.stats.fsSpins.toFixed(1)}回まわり、BETの{m.stats.fsValue.toFixed(0)}倍が戻る</li>
          </ul>
        </Section>
      )}
      {story && (
        <Section title="物語と宝箱">
          <ul class="m-0 pl-5 text-sm">
            <li>1回まわすと配達ポイント+{story.perSpin}、✉️1つで+{story.perLetter}。1回で平均 {m.stats.pointsPerSpin.toFixed(2)}進む</li>
            <li>毎回のBETの{pctOf(story.potRate, 0)}が宝箱に貯まり、章を抜けたときに全部もらえる</li>
            <li>1周目は、章を抜けるたびにジェムももらえる。8章を抜けると、また第1章から旅が続く</li>
          </ul>
        </Section>
      )}
      <p class="mb-0 text-xs text-muted">止まる位置は、リールの並びのどこも同じ確率で決まり、その位置の並びをそのまま見せている。リールの並びは攻略wikiの台のページにある。</p>
    </Sheet>
  ));
}

interface AutoConfig {
  count: number;
  /** 使った−戻ったがこの枚数に届いたら止める。0 は止めない */
  lossLimit: number;
  /** 1回でBETのこの倍数以上戻ったら止める。0 は止めない */
  winStop: number;
  /** フリースピンや章の宝箱が出たら止める */
  stopOnBonus: boolean;
}

type AutoRun = AutoConfig & { left: number; spent: number; won: number };

function AutoSheet({ m, bet, onStart }: { m: Machine; bet: number; onStart: (c: AutoConfig) => void }) {
  const [c, setC] = useState<AutoConfig>({ count: AUTO_COUNTS[1], lossLimit: AUTO_LOSS_LIMITS[2], winStop: AUTO_WIN_STOPS[1], stopOnBonus: true });
  const cost = spinCost(m, bet);
  const pick = <T,>(label: string, list: T[], value: T, text: (v: T) => string, set: (v: T) => void) => (
    <Section title={label}>
      <div class="grid grid-cols-4 gap-1.5">
        {list.map((v) => (
          <button class={`tile py-2 text-sm font-black ${v === value ? "tile-selected" : ""}`} onClick={() => set(v)}>
            {text(v)}
          </button>
        ))}
      </div>
    </Section>
  );
  return (
    <Sheet
      title="オートで回す"
      foot={
        <div class="flex flex-col gap-2">
          <Btn tone="main" onClick={() => (closeModal(), onStart(c))}>
            {c.count}回まわす（最大 <Medals n={cost * c.count} size={14} />）
          </Btn>
          <Btn act="cancel" onClick={() => closeModal()}>
            やめる（手で回す）
          </Btn>
        </div>
      }
    >
      <p class="mt-0 text-sm text-muted">回している間も「止める」でいつでも止められる。下の条件のどれかに当てはまっても止まる。</p>
      {pick("回数", AUTO_COUNTS, c.count, (v) => `${v}回`, (v) => setC({ ...c, count: v }))}
      {pick("メダルがこれだけ減ったら止める", AUTO_LOSS_LIMITS, c.lossLimit, (v) => (v ? `${fmt(v)}枚` : "なし"), (v) => setC({ ...c, lossLimit: v }))}
      {pick("1回でBETのこの倍数以上当たったら止める", AUTO_WIN_STOPS, c.winStop, (v) => (v ? `${v}倍` : "なし"), (v) => setC({ ...c, winStop: v }))}
      {(m.freeSpins || m.story) && (
        <Section title={m.freeSpins ? "フリースピンに入ったら止める" : "章の宝箱が開いたら止める"}>
          <div class="grid grid-cols-2 gap-1.5">
            {[true, false].map((v) => (
              <button class={`tile py-2 text-sm font-black ${c.stopOnBonus === v ? "tile-selected" : ""}`} onClick={() => setC({ ...c, stopOnBonus: v })}>
                {v ? "止める" : "続ける"}
              </button>
            ))}
          </div>
        </Section>
      )}
    </Sheet>
  );
}

function ExchangeSheet() {
  const s = useSave();
  return (
    <Sheet title="ジェムでメダルと交換">
      <p class="mt-0 text-sm">
        持っているジェム 💎{fmt(s.inv[GEM] ?? 0)}・メダル <Medals n={s.inv[SL.medal] ?? 0} size={14} />
      </p>
      <div class="flex flex-col gap-2">
        {EXCHANGES.map((x, k) => (
          <Btn
            act="buyGem"
            onClick={() => {
              if (!pay([{ item: GEM, n: x.gems }])) return;
              grant([{ item: SL.medal, n: x.medals }], { title: "メダルと交換した" });
            }}
          >
            💎{x.gems} → <Medals n={x.medals} size={16} />
            {k > 0 && <small class="ml-1 font-bold">（1枚あたり{Math.round((1 - x.gems / x.medals / (EXCHANGES[0].gems / EXCHANGES[0].medals)) * 100)}%おまけ）</small>}
          </Btn>
        ))}
      </div>
    </Sheet>
  );
}

function openShortage(m: Machine, bet: number, setBet: (b: number) => void) {
  startOffer(OFFER_ID, OFFER_MS);
  openModal(() => {
    const have = count(SL.medal);
    const lower = BETS.map((b, i) => ({ b, i })).filter((x) => x.b < bet && spinCost(m, x.b) <= have).pop();
    return (
      <Sheet title="メダルが足りない">
        <p class="mt-0 text-center">
          1回に <Medals n={spinCost(m, bet)} size={16} /> 要る。持っているのは <Medals n={have} size={16} />
        </p>
        <div class="flex flex-col gap-2">
          {lower && (
            <Btn tone="main" onClick={() => (setBet(lower.i), closeModal())}>
              BETを×{lower.b}に下げる（1回 {spinCost(m, lower.b)}枚）
            </Btn>
          )}
          <Btn act="buyGem" tone={lower ? "soft" : "main"} onClick={() => (closeModal(), openModal(() => <ExchangeSheet />))}>
            💎ジェムでメダルと交換する
          </Btn>
          <Btn onClick={() => (closeModal(), go({ name: "shop", section: GAME_SECTION }))}>ショップでメダルの箱を見る</Btn>
          <Btn act="cancel" onClick={() => closeModal()}>
            閉じる（明日の配布を待つ）
          </Btn>
        </div>
        <p class="mb-0 text-center text-xs text-muted">次の配布（{DAILY_MEDALS}枚）まで {fmtCountdown(msToNextDay())}</p>
      </Sheet>
    );
  });
}

// ---- 物語 ----

function ChapterSheet({ m, clear, onClose }: { m: Machine; clear: { chapter: number; lap: number; medals: number; gems: number }; onClose: () => void }) {
  const chapters = m.story!.chapters;
  const ch = chapters[clear.chapter];
  const next = chapters[(clear.chapter + 1) % chapters.length];
  useEffect(() => {
    confetti(160);
    sfxFanfare(m.id);
    vibrate([60, 40, 120]);
  }, []);
  const rewards = [{ item: SL.medal, n: clear.medals }, ...(clear.gems ? [{ item: GEM, n: clear.gems }] : [])];
  return (
    <Sheet title={`第${clear.chapter + 1}章 クリア！`} class="sl-chapter" closable={false}>
      <div class="sl-scene" style={{ "--ch-hue": ch.hue }}>
        <span>{ch.scene}</span>
      </div>
      <h3 class="txt-edge m-0 text-center text-xl font-black">「{ch.title}」</h3>
      <p class="sl-story">{ch.text}</p>
      <div class="sl-chest">
        <span class="text-sm font-black">宝箱が開いた！</span>
        <RewardRow rewards={rewards} size={28} />
      </div>
      <p class="m-0 text-center text-sm text-muted">
        次は {clear.chapter + 1 === chapters.length ? `${clear.lap + 2}周目の` : ""}第{((clear.chapter + 1) % chapters.length) + 1}章「{next.title}」
      </p>
      <Btn tone="main" onClick={() => (closeModal(), onClose())}>
        旅を続ける
      </Btn>
    </Sheet>
  );
}

function StoryBook({ m }: { m: Machine }) {
  const st = engineOf(m.id);
  const chapters = m.story!.chapters;
  return (
    <Sheet title="これまでの物語">
      <div class="list divide-y divide-line">
        {chapters.map((c, k) => {
          const seen = st.lap > 0 || k < st.chapter;
          return (
            <div class="flex gap-3 py-2.5">
              <span class="row-icon grid flex-none place-items-center">{seen ? c.scene : "？"}</span>
              <div class="min-w-0 flex-1">
                <b class="text-sm">
                  第{k + 1}章 {seen || k === st.chapter ? c.title : "？？？"}
                </b>
                <p class="m-0 text-sm text-muted">{seen ? c.text : k === st.chapter ? `いまの章。あと ${pointsLeft(m, st)}ポイントで抜ける` : "まだ届いていない"}</p>
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

// ---- 台ごとの進み具合 ----

function Progress({ m, compact = false }: { m: Machine; compact?: boolean }) {
  useSave();
  const st = engineOf(m.id);
  if (m.freeSpins) {
    const fs = m.freeSpins;
    if (st.fsLeft > 0) {
      return (
        <div class="sl-progress fs">
          <b class="txt-edge text-lg">フリースピン 残り{st.fsLeft}回</b>
          <span class="text-sm font-bold">
            配当×{fs.mul}・ここまで <Medals n={st.fsWin} size={14} />
          </span>
        </div>
      );
    }
    const left = fs.gauge - st.gauge;
    return (
      <div class="sl-progress">
        <div class="flex items-baseline justify-between text-sm font-bold">
          <span>🦪 真珠ゲージ</span>
          <span class={left <= 10 ? "text-deal" : ""}>
            {st.gauge}/{fs.gauge}・あと{left}個でフリースピン
          </span>
        </div>
        <Bar value={st.gauge} max={fs.gauge} />
      </div>
    );
  }
  if (m.story) {
    const ch = m.story.chapters[st.chapter];
    const left = pointsLeft(m, st);
    return (
      <div class="sl-progress" style={{ "--ch-hue": ch.hue }}>
        <div class="flex items-baseline justify-between gap-2 text-sm font-bold">
          <span class="truncate">
            {ch.scene} {st.lap > 0 && `${st.lap + 1}周目 `}第{st.chapter + 1}章「{ch.title}」
          </span>
          <span class={`flex-none ${left <= 20 ? "text-deal" : ""}`}>あと{left}</span>
        </div>
        <Bar value={st.points} max={ch.need} />
        {!compact && (
          <div class="flex items-center justify-between text-xs text-muted">
            <span>
              宝箱 <Medals n={st.pot} size={12} />
              {st.lap === 0 && ` ＋💎${ch.gems}`}
            </span>
            <button class="font-bold underline" onClick={() => openModal(() => <StoryBook m={m} />)}>
              これまでの物語
            </button>
          </div>
        )}
      </div>
    );
  }
  return null;
}

// ---- 台 ----

type BannerKind = "big" | "mega" | "fs" | "fsEnd";

function Banner({ kind, n, m, onDone }: { kind: BannerKind; n: number; m: Machine; onDone: () => void }) {
  useEffect(() => {
    if (kind === "fs") {
      sfxFanfare(m.id);
      confetti(120);
    } else {
      sfxWin(m.id, kind === "mega" ? 3 : 2);
      moneyRain("🪙", kind === "mega" ? 70 : kind === "big" ? 35 : 12);
      if (kind === "mega") confetti(200);
    }
    vibrate(kind === "mega" ? [80, 40, 80, 40, 200] : [60, 40, 100]);
    const t = setTimeout(onDone, kind === "fs" ? 1800 : 2200);
    return () => clearTimeout(t);
  }, []);
  const fs = m.freeSpins;
  return (
    <div class={`sl-banner ${kind}`} onClick={onDone}>
      <div class="sl-banner-inner">
        {kind === "fs" ? (
          <>
            <b class="txt-edge">フリースピン突入！</b>
            <span>
              {n}回・配当×{fs?.mul}
            </span>
          </>
        ) : (
          <>
            <b class="txt-edge">{kind === "mega" ? "MEGA WIN!!" : kind === "big" ? "BIG WIN!" : "フリースピン終了"}</b>
            <span class="sl-banner-num">
              <Medals n={n} size={30} />
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function MachineView({ id, onBack }: { id: MachineId; onBack: () => void }) {
  const s = useSave();
  const m = machine(id);
  const st = sl();
  const eng = engineOf(id);
  const [betIdx, setBetIdxRaw] = useState(st.bet[id] ?? 0);
  const setBetIdx = (i: number) => {
    st.bet[id] = i;
    commit();
    setBetIdxRaw(i);
  };
  const bet = BETS[betIdx];
  const cost = spinCost(m, bet);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<SpinResult | null>(null);
  /** 回している間は、もう渡したメダルを残高の表示から引いておく */
  const [held, setHeld] = useState(0);
  const [session, setSession] = useState({ spent: 0, won: 0, spins: 0 });
  const [auto, setAuto] = useState<AutoRun | null>(null);
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const [banner, setBanner] = useState<{ kind: BannerKind; n: number; done: () => void } | null>(null);
  const reels = useRef<ReelsApi | null>(null);
  const alive = useRef(true);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const showBanner = (kind: BannerKind, n: number) => new Promise<void>((resolve) => setBanner({ kind, n, done: () => (setBanner(null), resolve()) }));

  /** 1回まわす。結果はすぐセーブに入れ、画面はリールが止まってから見せる。続けられないときは false */
  const spinOnce = async (): Promise<SpinResult | null> => {
    const free = eng.fsLeft > 0;
    if (!free && count(SL.medal) < cost) {
      setAuto(null);
      openShortage(m, bet, setBetIdx);
      return null;
    }
    const r = step(m, eng, bet, Math.random, takeDevStops(m));
    const ret = r.win;
    addRaw(SL.medal, ret - r.cost);
    applyStats(m, r);
    commit();
    setHeld(ret);
    setShown(null);
    setSession((x) => ({ spent: x.spent + r.cost, won: x.won + ret, spins: x.spins + (r.free ? 0 : 1) }));
    if (autoRef.current) setAuto((a) => a && { ...a, spent: a.spent + r.cost, won: a.won + ret });
    sfxSpin(m.id);
    await reels.current?.spin(r.stops);
    if (!alive.current) return r;
    setHeld(0);
    setShown(r);
    const big = r.ev.pay / spinCost(m, r.bet);
    if (big >= MEGA_WIN) await showBanner("mega", r.ev.pay);
    else if (big >= BIG_WIN) await showBanner("big", r.ev.pay);
    else if (r.ev.pay > 0) sfxWin(m.id, big >= 3 ? 1 : 0);
    if (r.points > 1 || r.ev.scatters > 0) sfxTick(m.id);
    for (const c of r.chapters) {
      await new Promise<void>((resolve) => openModal(() => <ChapterSheet m={m} clear={c} onClose={resolve} />, { dismissable: false }));
    }
    if (r.fsAdded > 0) await showBanner("fs", r.fsAdded);
    if (r.fsEnded !== null) {
      const x = r.fsEnded / spinCost(m, r.bet);
      if (x >= BIG_WIN) await showBanner(x >= MEGA_WIN ? "mega" : "big", r.fsEnded);
      else await showBanner("fsEnd", r.fsEnded);
    }
    return r;
  };

  /** 手で1回、またはオートの1回。フリースピンに入ったら、終わるまで続けて回す */
  const playRound = async (): Promise<SpinResult | null> => {
    const r = await spinOnce();
    if (!r) return null;
    let any = r.fsAdded > 0 || r.chapters.length > 0;
    let maxWin = r.ev.pay;
    while (alive.current && eng.fsLeft > 0) {
      await wait(WIN_PAUSE_MS);
      const f = await spinOnce();
      if (!f) break;
      any ||= f.fsAdded > 0;
      maxWin = Math.max(maxWin, f.ev.pay);
    }
    return { ...r, fsAdded: any ? Math.max(1, r.fsAdded) : 0, ev: { ...r.ev, pay: maxWin } };
  };

  const spin = async () => {
    if (busy) return;
    setBusy(true);
    await playRound();
    if (alive.current) setBusy(false);
  };

  const startAuto = async (c: AutoConfig) => {
    if (busy) return;
    const a: AutoRun = { ...c, left: c.count, spent: 0, won: 0 };
    autoRef.current = a;
    setAuto(a);
    setBusy(true);
    while (alive.current && autoRef.current && autoRef.current.left > 0) {
      const r = await playRound();
      if (!r) break;
      const cur: AutoRun | null = autoRef.current;
      if (!cur) break;
      const left: number = cur.left - 1;
      const stop =
        left <= 0 ||
        (c.lossLimit > 0 && cur.spent - cur.won >= c.lossLimit) ||
        (c.winStop > 0 && r.ev.pay >= c.winStop * spinCost(m, bet)) ||
        (c.stopOnBonus && (r.fsAdded > 0 || r.chapters.length > 0));
      if (stop) break;
      setAuto({ ...cur, left });
      autoRef.current = { ...cur, left };
      await wait(r.ev.pay > 0 ? WIN_PAUSE_MS : AUTO_PAUSE_MS);
    }
    if (!alive.current) return;
    setAuto(null);
    setBusy(false);
  };

  const net = session.won - session.spent;
  const lastWin = shown ? shown.win : 0;
  const lines = shown?.ev.lines ?? [];
  return (
    <div class={`game-shell slots m-${m.id}`} style={{ "--m-hue": m.hue }}>
      <div class="gs-top">
        <button class="back" onClick={() => ((autoRef.current = null), setAuto(null), onBack())} aria-label="台を選びなおす">
          ←
        </button>
        <span class="gs-title truncate">{m.name}</span>
        <span class="sl-medals well" data-fly={SL.medal}>
          <Medals n={(s.inv[SL.medal] ?? 0) - held} size={18} />
        </span>
      </div>
      <Progress m={m} />
      <div class={`sl-cabinet ${eng.fsLeft > 0 ? "fs" : ""}`}>
        <div class="sl-marquee">
          <Sym m={m} s={m.symbols.findIndex((x) => x.tier === 5)} size={34} live />
          <span class="txt-edge">{m.name}</span>
          <span class="sl-vol">荒さ {m.vol}</span>
        </div>
        <Reels m={m} apiRef={reels} win={shown} fs={eng.fsLeft > 0} />
      </div>
      <div class="sl-win well" aria-live="polite">
        {lastWin > 0 ? (
          <>
            <small>WIN</small>
            <b class="txt-edge" key={shown?.stops.join()}>
              {fmt(lastWin)}
            </b>
            <span class="sl-winlines">
              {lines.slice(0, 2).map((w) => `${m.symbols[w.sym].glyph}×${w.n}`).join(" ")}
              {shown && shown.ev.scatterPay > 0 && ` 🦪×${shown.ev.scatters}`}
              {shown && shown.chapters.length > 0 && " 宝箱"}
            </span>
          </>
        ) : (
          <small>{busy ? "…" : shown ? "はずれ" : "BETを選んでスピン"}</small>
        )}
      </div>
      <Stats
        cols={3}
        class="sl-session"
        items={[
          { label: "今回 使った", value: <Medals n={session.spent} size={14} /> },
          { label: "戻った", value: <Medals n={session.won - held} size={14} /> },
          { label: "収支", value: <span class={net - held > 0 ? "text-good" : net - held < 0 ? "text-bad" : ""}>{net - held > 0 ? "+" : ""}{fmt(net - held)}</span> },
        ]}
      />
      <Tabs
        class="mt-3"
        items={BETS.map((b, i) => ({ id: String(i), label: `×${b}（${spinCost(m, b)}枚）` }))}
        value={String(betIdx)}
        onChange={(v) => !busy && eng.fsLeft === 0 && setBetIdx(Number(v))}
      />
      <div class="sl-controls">
        {auto ? (
          <Btn act="cancel" class="col-span-2" onClick={() => ((autoRef.current = null), setAuto(null))}>
            オートを止める
            <small class="ml-1 font-bold">
              残り{auto.left}回・オートの収支 {auto.won - auto.spent >= 0 ? "+" : ""}
              {fmt(auto.won - auto.spent)}
            </small>
          </Btn>
        ) : (
          <>
            <Btn disabled={busy} onClick={() => openModal(() => <AutoSheet m={m} bet={bet} onStart={startAuto} />)}>
              オート
            </Btn>
            <Btn tone="main" disabled={busy} class="sl-spin" onClick={spin}>
              {eng.fsLeft > 0 ? `フリースピン（残り${eng.fsLeft}）` : "SPIN"}
              {eng.fsLeft === 0 && <small class="ml-1 font-bold opacity-80">{cost}枚</small>}
            </Btn>
          </>
        )}
        <button class="sl-help tile" aria-label="遊び方と配当表" onClick={() => openPaytable(m, bet)}>
          ？
        </button>
      </div>
      {banner && <Banner kind={banner.kind} n={banner.n} m={m} onDone={banner.done} />}
    </div>
  );
}

/** ミッション・実績・1回遊んだことの区切りを進める */
function applyStats(m: Machine, r: SpinResult) {
  const st = sl();
  const unit = spinCost(m, r.bet);
  if (!r.free) {
    track("slots.spins");
    st.spins[m.id] = (st.spins[m.id] ?? 0) + 1;
  }
  if (r.win > 0) track("slots.won", r.win);
  if (r.ev.pay > (st.best[m.id] ?? 0)) st.best[m.id] = r.ev.pay;
  trackMax("slots.bestx", Math.floor(r.ev.pay / unit));
  if (r.fsEnded !== null) trackMax("slots.bestx", Math.floor(r.fsEnded / unit));
  if (!r.free && r.fsAdded > 0) track("slots.bonus");
  for (const c of r.chapters) {
    track("slots.chapter");
    trackMax("slots.chapters", c.lap * m.story!.chapters.length + c.chapter + 1);
    if (c.gems) grant([{ item: GEM, n: c.gems }], { silent: true });
  }
  const p = st.play;
  p.spent += r.cost;
  p.won += r.win;
  if (!r.free) p.spins++;
  // フリースピンの途中では区切らない
  if (p.spins >= PLAY_SPINS && engineOf(m.id).fsLeft === 0) {
    reportPlay("slots", { win: p.won >= p.spent, xp: p.won >= p.spent ? 25 : 15 });
    st.play = { spins: 0, spent: 0, won: 0 };
  }
}

// ---- ロビー ----

function DailyPanel() {
  useSave();
  useTick(1000);
  const ready = dailyReady();
  const claim = () => {
    if (!dailyReady()) return;
    sl().daily = dayKey();
    commit();
    grant([{ item: SL.medal, n: DAILY_MEDALS }], { title: "毎日のメダル配布" });
  };
  return (
    <div class="grid grid-cols-[1fr_6rem] items-stretch gap-2">
      {ready ? (
        <Card onClick={claim} class="relative flex items-center gap-3 p-2.5">
          <span class="plate size-11 text-2xl">🎁</span>
          <span class="flex-1">
            <b class="block text-sm">毎日のメダル配布</b>
            <span class="text-sm">
              <Medals n={DAILY_MEDALS} size={14} /> を受け取る
            </span>
          </span>
          <span class="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-notice" />
        </Card>
      ) : (
        <div class="well flex items-center gap-3 p-2.5">
          <span class="text-2xl opacity-60">🎁</span>
          <span class="text-sm">
            <b class="block">配布は受け取りずみ</b>
            <span class="text-muted">次の{DAILY_MEDALS}枚まで {fmtCountdown(msToNextDay())}</span>
          </span>
        </div>
      )}
      <Card onClick={() => openModal(() => <ExchangeSheet />)} class="flex flex-col items-center justify-center gap-0.5 p-2">
        <span class="text-xl">💎</span>
        <b class="text-xs">メダルと交換</b>
      </Card>
    </div>
  );
}

/** 配当の高い絵柄を3つ。BET×1 で1ラインにそろったときのメダル */
function TopPays({ m }: { m: Machine }) {
  const top = m.symbols
    .map((s, i) => ({ s, i, pay: s.pays?.[m.reels] ?? 0 }))
    .filter((x) => x.s.kind === "normal")
    .sort((a, b) => b.pay - a.pay)
    .slice(0, 3);
  return (
    <div class="mt-3 grid grid-cols-3 gap-2">
      {top.map((x) => (
        <div class="well flex flex-col items-center gap-1 py-2">
          <Sym m={m} s={x.i} size={56} live />
          <span class="text-xs text-muted">{m.reels}つそろうと</span>
          <Medals n={x.pay * BETS[0]} size={14} />
        </div>
      ))}
    </div>
  );
}

function Hall({ onPlay, exit }: { onPlay: (id: MachineId) => void; exit: () => void }) {
  const s = useSave();
  const st = sl();
  const [sel, setSel] = useState<MachineId>(st.machine);
  const m = machine(sel);
  const choose = (id: MachineId) => {
    setSel(id);
    st.machine = id;
    commit();
  };
  return (
    <div class="game-shell slots hall">
      <div class="gs-top">
        <button class="back" onClick={exit}>
          ←
        </button>
        <span class="gs-title">🎰 スロットパレード</span>
        <span class="sl-medals well" data-fly={SL.medal}>
          <Medals n={s.inv[SL.medal] ?? 0} size={18} />
        </span>
      </div>
      <DailyPanel />
      <div class="sl-hall-row" role="tablist" aria-label="台を選ぶ">
        {MACHINES.map((x) => (
          <button role="tab" class={`sl-cab tile ${x.id === sel ? "tile-selected" : ""}`} style={{ "--m-hue": x.hue }} data-machine={x.id} onClick={() => choose(x.id)}>
            <span class="sl-cab-sign txt-edge">{x.name}</span>
            <span class="sl-cab-screen">
              <Sym m={x} s={x.symbols.findIndex((y) => y.tier === 5)} size={76} live={x.id === sel} />
            </span>
            <span class="sl-cab-foot">荒さ {x.vol}</span>
            {(engineOf(x.id).fsLeft > 0 || (x.freeSpins && x.freeSpins.gauge - engineOf(x.id).gauge <= 10)) && <span class="sl-cab-hot">🦪</span>}
          </button>
        ))}
      </div>
      <Section
        class="mt-4"
        title={m.name}
        aside={
          <span class="inline-flex items-center gap-1">
            <Help>{m.howto}</Help>
          </span>
        }
      >
        <p class="mt-0 text-sm">{m.tagline}</p>
        <Stats
          cols={3}
          items={[
            { label: "払い戻し率", value: pctOf(m.stats.rtp) },
            { label: "当たる確率", value: pctOf(m.stats.hit, 0) },
            { label: m.freeSpins ? "フリースピン" : "1回の最大", value: m.freeSpins ? `1/${Math.round(1 / m.stats.bonusRate)}` : `×${fmt(m.stats.maxWin)}` },
          ]}
        />
        <div class="mt-3">
          <Progress m={m} compact />
        </div>
        <TopPays m={m} />
        {(st.spins[m.id] ?? 0) > 0 && (
          <p class="mb-0 text-xs text-muted">
            この台で {fmt(st.spins[m.id] ?? 0)}回まわした・1回の最高 <Medals n={st.best[m.id] ?? 0} size={12} />
          </p>
        )}
      </Section>
      <div class="pz-cta mt-auto flex flex-col gap-2 pt-3">
        <Btn onClick={() => openPaytable(m, BETS[st.bet[m.id] ?? 0])}>配当表と確率を見る</Btn>
        <Btn tone="main" onClick={() => onPlay(sel)}>
          {engineOf(sel).fsLeft > 0 ? `フリースピンの続きを遊ぶ（残り${engineOf(sel).fsLeft}回）` : "この台で遊ぶ"}
        </Btn>
      </div>
    </div>
  );
}

export function SlotsScreen({ exit }: { exit: () => void }) {
  const [view, setView] = useState<{ k: "hall" } | { k: "machine"; id: MachineId }>({ k: "hall" });
  if (view.k === "machine") return <MachineView key={view.id} id={view.id} onBack={() => setView({ k: "hall" })} />;
  return <Hall onPlay={(id) => setView({ k: "machine", id })} exit={exit} />;
}

