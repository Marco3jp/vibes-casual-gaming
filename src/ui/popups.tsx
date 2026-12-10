import { useEffect, useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { play, vibrate } from "../core/audio";
import { DAILY_ALL_BONUS, LOGIN_BONUS, ROULETTE, VIP_THRESHOLDS, WELCOME_GIFT, WEEKLY_ALL_BONUS, vipLevel, vipPerkLines } from "../content/common";
import { count, grant, sfx } from "../core/economy";
import { GEM, YEN, fmtNum, fmtYen, item, type Reward } from "../core/items";
import { claimLogin, claimVipGift, freeSpinsLeft, giveRoulette, spinRoulette, vip } from "../core/progress";
import { allGames } from "../core/registry";
import { PRODUCTS, buy, firstBonusAvailable, offerActive, product, remaining, type Product } from "../core/shop";
import { S, useSave } from "../core/store";
import { dayKey } from "../core/time";
import { fly, hold, release } from "./flight";
import { confetti, moneyRain } from "./fx";
import { Sheet, closeModal, openModal } from "./modal";
import { current, go } from "./router";
import { Btn, List, Row } from "./kit";
import { Countdown, Ratio, RewardRow, Slot } from "./widgets";

const yenIn = (rs: Reward[]) => rs.filter((r) => r.item === YEN).reduce((a, r) => a + r.n, 0);
const gemIn = (rs: Reward[]) => rs.filter((r) => r.item === GEM).reduce((a, r) => a + r.n, 0);
const JACKPOT_YEN = yenIn(ROULETTE.find((x) => x.jackpot)?.rewards ?? []);

export function showRewards(rewards: Reward[], title: string, sub?: string, purchase = false) {
  const yen = rewards.find((r) => r.item === YEN);
  const gem = rewards.find((r) => r.item === GEM);
  const big = yen || rewards.some((r) => (item(r.item).rarity ?? 0) >= 5 || (r.item === GEM && r.n >= 300));
  if (purchase) {
    confetti(70);
    vibrate([30, 30, 30]);
  }
  if (yen) {
    moneyRain("💴", Math.min(60, 12 + Math.floor(yen.n / 25)));
    sfx("yen");
    vibrate([40, 40, 80]);
  } else {
    sfx("reward");
  }
  if (big) confetti(yen && yen.n >= 500 ? 200 : 90);
  hold(rewards);
  let flown = false;
  let ref: HTMLDivElement | null = null;
  const close = () => {
    flown = true;
    const sources = ref ? [...ref.querySelectorAll<HTMLElement>("[data-item]")].map((el) => ({ el, reward: rewards.find((r) => r.item === el.dataset.item)! })).filter((x) => x.reward) : [];
    closeModal(id);
    fly(sources);
    const rest = rewards.filter((r) => !sources.some((x) => x.reward === r));
    if (rest.length) release(rest);
  };
  const id = openModal(
    () => (
      <div class={`reward-pop ${yen ? "has-yen" : ""} ${purchase ? "purchase" : ""}`} ref={(el) => {
          ref = el;
        }} onClick={close}>
        {purchase && <div class="buy-stamp">購入完了</div>}
        <div class="reward-title">{title}</div>
        {sub && <div class="reward-sub">{sub}</div>}
        {yen && (
          <div class="yen-get" data-item={YEN}>
            <span class="icon yen-icon">💴</span>
            <span class="yen-amount">{fmtYen(yen.n)}</span>
            <span class="yen-label">GET!!</span>
          </div>
        )}
        {gem && gem.n >= 100 && (
          <div class="gem-get" data-item={GEM}>
            <Icon icon={item(GEM).icon} size={52} />
            <span class="gem-amount">
              +<CountUp to={gem.n} />
            </span>
          </div>
        )}
        <div class="reward-grid">
          {rewards
            .filter((r) => r !== yen && !(r === gem && gem.n >= 100))
            .map((r, i) => (
              <div class="reward-cell" style={{ animationDelay: `${i * 70}ms` }} key={r.item} data-item={r.item}>
                <Icon icon={item(r.item).icon} size={44} />
                <div class="reward-n">×{fmtNum(r.n)}</div>
                <div class="reward-name">{item(r.item).name}</div>
              </div>
            ))}
        </div>
        <div class="tap-hint">タップして受け取る</div>
      </div>
    ),
    { onClose: () => !flown && release(rewards) },
  );
}

/** 0 から数え上げる。ジェムの大きな受け取りで使う */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const dur = Math.min(1400, 500 + to / 4);
    let raf = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / dur);
      setN(Math.round(to * (1 - Math.pow(1 - u, 3))));
      if (u < 1) raf = requestAnimationFrame(step);
      else play("coin");
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{fmtNum(n)}</>;
}

export function showLevelUp(level: number, rewards: Reward[]) {
  sfx("levelup");
  confetti(80);
  openModal(() => (
    <div class="reward-pop levelup" onClick={() => closeModal()}>
      <div class="lv-burst">LEVEL UP!</div>
      <div class="lv-num">アカウントレベル {level}</div>
      <RewardRow rewards={rewards} size={32} />
      <div class="tap-hint">タップして閉じる</div>
    </div>
  ));
}

function ProductBig({ p, onBought }: { p: Product; onBought: () => void }) {
  const until = offerActive(p);
  return (
    <div class="panel relative flex flex-col gap-3 p-4 pt-8">
      {p.tag && <div class="ribbon">{p.tag}</div>}
      <Ratio ratio={p.ratio} />
      <div class="flex items-center gap-3">
        <Icon icon={p.icon} size={52} />
        <div class="min-w-0">
          <div class="text-lg font-black">{p.name}</div>
          {p.desc && <div class="text-sm text-muted">{p.desc}</div>}
        </div>
      </div>
      <RewardRow rewards={[...p.contents, ...(firstBonusAvailable(p) ? p.firstBonus! : [])]} size={28} />
      {until && <Countdown until={until} />}
      <Btn act="buyYen" tone="main" onClick={() => buy(p.id) && onBought()}>
        {p.price === 0 ? "無料で受け取る" : `${fmtYen(p.price)} で購入`}
      </Btn>
    </div>
  );
}

export function showOffer(id: string) {
  const p = product(id);
  if (!p || !offerActive(p) || remaining(p) <= 0) return;
  play("levelup");
  const mid = openModal(() => (
    <Sheet title={<span class="offer-title">⚡ あなただけの特別オファー ⚡</span>} onClose={() => closeModal(mid)}>
      <ProductBig p={p} onBought={() => closeModal(mid)} />
      <Btn act="cancel" tone="soft" class="mt-2" onClick={() => closeModal(mid)}>
        今はいい
      </Btn>
    </Sheet>
  ));
}

export function confirmBuy(p: Product) {
  const id = openModal(() => <ConfirmBuy p={p} close={() => closeModal(id)} />);
}

// buy() の中で受け取り演出のモーダルが上に積まれるので、閉じるときは一番上ではなく自分を id で閉じる
function ConfirmBuy({ p, close }: { p: Product; close: () => void }) {
  const s = useSave();
  const wallet = s.inv[YEN] ?? 0;
  const contents = [...p.contents, ...(firstBonusAvailable(p) ? p.firstBonus! : [])];
  return (
    <Sheet
      title="購入の確認"
      onClose={close}
      foot={
        <>
          <div class="flex justify-between text-sm tabular-nums">
            <span>
              ウォレット残高 <b class="text-yen">{fmtYen(wallet)}</b>
            </span>
            <span>
              購入後 <b class={wallet < p.price ? "text-bad" : "text-yen"}>{fmtYen(wallet - p.price)}</b>
            </span>
          </div>
          <Btn act={p.price === 0 ? "confirm" : "buyYen"} tone="main" onClick={() => buy(p.id) && close()}>
            {p.price === 0 ? "受け取る" : `${fmtYen(p.price)} で購入する`}
          </Btn>
        </>
      }
    >
      <div class="relative flex flex-col items-center gap-1 pb-2 text-center">
        <Icon icon={p.icon} size={56} />
        <div class="text-lg font-black">{p.name}</div>
        {p.desc && <div class="text-sm text-muted">{p.desc}</div>}
        <Ratio ratio={p.ratio} />
      </div>
      {contents.length > 0 && (
        <div class="grid grid-cols-4 gap-x-2 gap-y-3">
          {contents.map((r) => (
            <Slot icon={item(r.item).icon} size={32} count={r.item === YEN ? fmtYen(r.n) : `×${fmtNum(r.n)}`} yen={r.item === YEN} label={item(r.item).name} />
          ))}
        </div>
      )}
    </Sheet>
  );
}

export function showShortage(itemId: string, need: number) {
  sfx("bad");
  if (current().name === "game") {
    // ゲームの中では ¥ の値札を出さない。足りない数と手に入る場所だけ伝える
    const d = item(itemId);
    openModal(() => (
      <Sheet title={`${d.name}が足りません`}>
        <p class="mt-0 text-center text-lg font-bold">
          <Icon icon={d.icon} size={28} /> あと ×{fmtNum(need)}
        </p>
        {itemId === GEM && <p class="text-center text-sm text-muted">ジェムはミッション・ログインボーナス・ルーレットで手に入ります</p>}
        <Btn act="cancel" onClick={() => closeModal()}>
          とじる
        </Btn>
      </Sheet>
    ));
    return;
  }
  if (itemId === GEM) {
    const packs = PRODUCTS.filter((p) => p.kind === "gems").slice(0, 4);
    const id = openModal(() => (
      <Sheet title="ジェムが足りません" onClose={() => closeModal(id)}>
        <p class="mt-0 text-center text-lg">
          あと <b>💎{fmtNum(need)}</b> 必要です
        </p>
        <div class="mb-3 grid grid-cols-2 gap-2">
          {packs.map((p) => (
            <button class="panel relative flex flex-col items-center gap-1 px-2 pt-6 pb-3" onClick={() => buy(p.id) && closeModal(id)}>
              {firstBonusAvailable(p) && <span class="ribbon">初回2倍</span>}
              <Icon icon="💎" size={30} />
              <b class="text-sm">{p.name}</b>
              <span class="btn btn-buy-yen btn-soft btn-sm btn-block pointer-events-none">{fmtYen(p.price)}</span>
            </button>
          ))}
        </div>
        <Btn act="cancel" tone="ghost" onClick={() => (closeModal(), go({ name: "shop", section: "ジェム" }))}>
          ショップを見る
        </Btn>
      </Sheet>
    ));
    return;
  }
  if (itemId === YEN) {
    openModal(() => (
      <Sheet title="ウォレット残高が足りません">
        <p class="mt-0 text-center text-lg">
          あと <b class="text-yen">{fmtYen(need)}</b> 必要です
        </p>
        <p class="text-center text-sm text-muted">デイリー全達成で {fmtYen(yenIn(DAILY_ALL_BONUS))}、ウィークリー全達成で {fmtYen(yenIn(WEEKLY_ALL_BONUS))}、ログイン7日目で {fmtYen(yenIn(LOGIN_BONUS[6]))}。ルーレットのジャックポットは {fmtYen(JACKPOT_YEN)}！</p>
        <div class="grid grid-cols-2 gap-2">
          <Btn tone="main" onClick={() => (closeModal(), go({ name: "missions" }))}>
            ミッションへ
          </Btn>
          <Btn onClick={() => (closeModal(), openRoulette())}>ルーレット</Btn>
        </div>
      </Sheet>
    ));
    return;
  }
  const d = item(itemId);
  const related = PRODUCTS.filter((p) => p.kind !== "offer" && p.contents.some((r) => r.item === itemId)).slice(0, 2);
  const id = openModal(() => (
    <Sheet title={`${d.name}が足りません`} onClose={() => closeModal(id)}>
      <p class="mt-0 text-center text-lg font-bold">
        <Icon icon={d.icon} size={28} /> あと ×{fmtNum(need)}
      </p>
      {related.map((p) => (
        <ProductBig p={p} onBought={() => closeModal(id)} />
      ))}
    </Sheet>
  ));
}

export function openLogin() {
  const s = S();
  const day = s.login.pendingDay || s.login.streak;
  const pending = !!s.login.pendingDay;
  openModal(
    () => (
      <Sheet title="ログインボーナス" closable={!pending}>
        <div class="login-grid">
          {LOGIN_BONUS.map((rw, i) => {
            const d = i + 1;
            const state = d < day ? "got" : d === day ? (pending ? "today" : "got") : "future";
            return (
              <div class={`login-day ${state} ${d === 7 ? "day7" : ""}`}>
                <div class="ld-num">{d}日目</div>
                <RewardRow rewards={rw} size={d === 7 ? 30 : 22} />
                {state === "got" && <div class="stamp">済</div>}
              </div>
            );
          })}
        </div>
        {pending ? (
          <Btn tone="main" onClick={() => (closeModal(), claimLogin())}>
            受け取る
          </Btn>
        ) : (
          <p class="mb-0 text-center text-sm text-muted">明日もログインしてね。7日目は {fmtYen(yenIn(LOGIN_BONUS[6]))}！</p>
        )}
      </Sheet>
    ),
    { dismissable: !pending },
  );
}

function Wheel() {
  useSave();
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const n = ROULETTE.length;
  const seg = 360 / n;
  const grad = ROULETTE.map((s, i) => `hsl(${s.hue} 75% ${s.jackpot ? 50 : 42}%) ${i * seg}deg ${(i + 1) * seg}deg`).join(",");
  const spin = () => {
    if (spinning) return;
    const idx = spinRoulette();
    if (idx === null) {
      closeModal();
      showShortage("acct:lucky", 1);
      return;
    }
    setSpinning(true);
    play("charge");
    // 針は上。idx 番目の区画の中央を上に持ってくる
    const target = 360 * 6 + (360 - (idx * seg + seg / 2)) + (Math.random() - 0.5) * seg * 0.6;
    setAngle(angle - (angle % 360) + target);
    let ticks = 0;
    const tid = setInterval(() => {
      if (++ticks < 30) play("spin");
    }, 110);
    setTimeout(() => {
      clearInterval(tid);
      setSpinning(false);
      giveRoulette(idx);
    }, 4200);
  };
  const free = freeSpinsLeft();
  return (
    <Sheet title="ラッキールーレット" closable={!spinning}>
      <div class="wheel-wrap">
        <div class="wheel-pin">▼</div>
        <div class="wheel" style={{ background: `conic-gradient(${grad})`, transform: `rotate(${angle}deg)` }}>
          {ROULETTE.map((s, i) => (
            <div class="wheel-label" style={{ transform: `rotate(${i * seg + seg / 2}deg)` }}>
              <span class={s.jackpot ? "jp" : ""}>{s.label}</span>
            </div>
          ))}
        </div>
      </div>
      <p class="text-center text-sm text-muted">ジャックポットは {fmtYen(JACKPOT_YEN)}！</p>
      <Btn tone="main" disabled={spinning} onClick={spin}>
        {free > 0 ? `無料でまわす（残り${free}回）` : `🍀 ラッキーコインでまわす（${count("acct:lucky")}枚）`}
      </Btn>
    </Sheet>
  );
}

export function openRoulette() {
  openModal(() => <Wheel />, { dismissable: false });
}

function VipSheet() {
  const s = useSave();
  const lv = vipLevel(s.spent);
  const next = VIP_THRESHOLDS[lv + 1];
  return (
    <Sheet title={`👑 VIP${lv}`}>
      <div class="mb-3 flex items-baseline justify-between text-sm">
        <span>
          累計購入額 <b class="text-yen">{fmtYen(s.spent)}</b>
        </span>
        {next !== undefined && <span class="text-muted">VIP{lv + 1} まであと {fmtYen(next - s.spent)}</span>}
      </div>
      {lv > 0 && (
        <Btn tone="main" class="mb-3" disabled={s.vipGiftDay === dayKey()} onClick={claimVipGift}>
          {s.vipGiftDay === dayKey() ? "今日のギフトは受け取り済み" : "VIPデイリーギフトを受け取る"}
        </Btn>
      )}
      <List>
        {VIP_THRESHOLDS.map((t, i) => (
          <Row class={i < lv ? "opacity-50" : ""}>
            <div class="flex items-start gap-3">
              <span class={`well flex-none px-2 py-0.5 text-sm font-black tabular-nums ${i === lv ? "text-yen" : ""}`} style={i === lv ? { borderColor: "var(--ui-yen)" } : undefined}>
                VIP{i}
              </span>
              <div class="min-w-0">
                <div class="text-xs text-muted tabular-nums">{fmtYen(t)}〜</div>
                <ul class="m-0 list-none p-0 text-sm">
                  {vipPerkLines(i).map((l) => (
                    <li>{l}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Row>
        ))}
      </List>
    </Sheet>
  );
}

export function openVip() {
  openModal(() => <VipSheet />);
}

/** はじめて起動したときの贈り物。最初からバンドルを買える額にする */
export function welcome() {
  openModal(
    () => (
      <Sheet title="ようこそ！ポケットアーケードへ" closable={false}>
        <p class="mt-0">
          {allGames().length}つのゲームを遊んでアカウントを育てよう。ミッション・ログインボーナス・ルーレットで、ショップで使える<b class="text-yen">ウォレット残高</b>が貯まります。
        </p>
        <p class="text-center text-2xl font-black text-yen">はじめましてギフト {fmtYen(yenIn(WELCOME_GIFT))}</p>
        <p class="text-center">＋ 💎{fmtNum(gemIn(WELCOME_GIFT))}（アルカナの初回10連ぶん）</p>
        <Btn
          tone="main"
          onClick={() => {
            const s = S();
            s.tutorialDone = true;
            closeModal();
            grant(WELCOME_GIFT, { title: "はじめましてギフト", sub: "アルカナの初回10連は★5確定！" });
          }}
        >
          受け取る
        </Btn>
      </Sheet>
    ),
    { dismissable: false },
  );
}

export { vip };
