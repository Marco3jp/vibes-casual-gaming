import { useEffect, useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { play, vibrate } from "../core/audio";
import { DAILY_ALL_BONUS, LOGIN_BONUS, ROULETTE, VIP_THRESHOLDS, WEEKLY_ALL_BONUS, vipLevel, vipPerkLines } from "../content/common";

const yenIn = (rs: Reward[]) => rs.filter((r) => r.item === YEN).reduce((a, r) => a + r.n, 0);
import { count, grant, rewardLabel, sfx } from "../core/economy";
import { GEM, YEN, fmtNum, fmtYen, item, type Reward } from "../core/items";
import { claimLogin, claimVipGift, freeSpinsLeft, giveRoulette, spinRoulette, vip } from "../core/progress";
import { PRODUCTS, buy, firstBonusAvailable, offerActive, product, remaining, type Product } from "../core/shop";
import { S, useSave } from "../core/store";
import { dayKey } from "../core/time";
import { fly, hold, release } from "./flight";
import { confetti, moneyRain } from "./fx";
import { Sheet, closeModal, openModal } from "./modal";
import { current, go } from "./router";
import { Btn, Countdown, Ratio, RewardRow } from "./widgets";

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
    <div class="product-big" style={{ "--hue": p.hue }}>
      {p.tag && <div class="ribbon">{p.tag}</div>}
      <div class="pb-head">
        <Icon icon={p.icon} size={52} />
        <div>
          <div class="pb-name">{p.name}</div>
          {p.desc && <div class="pb-desc">{p.desc}</div>}
        </div>
        <Ratio ratio={p.ratio} />
      </div>
      <RewardRow rewards={[...p.contents, ...(firstBonusAvailable(p) ? p.firstBonus! : [])]} size={30} />
      {until && <Countdown until={until} />}
      <Btn kind="gold" onClick={() => buy(p.id) && onBought()}>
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
    <Sheet title={<span class="offer-title">⚡ あなただけの特別オファー ⚡</span>} class="offer-sheet" onClose={() => closeModal(mid)}>
      <ProductBig p={p} onBought={() => closeModal(mid)} />
      <button class="link" onClick={() => closeModal(mid)}>
        今はいい
      </button>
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
    <Sheet title="購入の確認" onClose={close}>
      <div class="confirm-product" style={{ "--hue": p.hue }}>
        <Icon icon={p.icon} size={56} />
        <div class="pb-name">{p.name}</div>
        {p.desc && <div class="pb-desc">{p.desc}</div>}
        <Ratio ratio={p.ratio} />
      </div>
      {contents.length > 0 && (
        <ul class="contents-list">
          {contents.map((r) => (
            <li key={r.item}>
              <Icon icon={item(r.item).icon} size={22} /> {rewardLabel(r)}
            </li>
          ))}
        </ul>
      )}
      <div class="wallet-calc">
        <div>
          ウォレット残高 <b>{fmtYen(wallet)}</b>
        </div>
        <div>
          購入後 <b class={wallet < p.price ? "neg" : ""}>{fmtYen(wallet - p.price)}</b>
        </div>
      </div>
      <Btn kind="gold" onClick={() => buy(p.id) && close()}>
        {p.price === 0 ? "受け取る" : `${fmtYen(p.price)} で購入する`}
      </Btn>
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
        <p class="center">
          <Icon icon={d.icon} size={28} /> あと ×{fmtNum(need)}
        </p>
        {itemId === GEM && <p class="center muted">ジェムはミッション・ログインボーナス・ルーレットで手に入ります</p>}
        <Btn kind="ghost" onClick={() => closeModal()}>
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
        <p class="center">
          あと <b>💎{fmtNum(need)}</b> 必要です
        </p>
        <div class="gem-quick">
          {packs.map((p) => (
            <button class="gem-pack" onClick={() => buy(p.id) && closeModal(id)}>
              {firstBonusAvailable(p) && <span class="first2x">初回2倍</span>}
              <Icon icon="💎" size={30} />
              <b>{p.name}</b>
              <span class="price">{fmtYen(p.price)}</span>
            </button>
          ))}
        </div>
        <Btn kind="ghost" onClick={() => (closeModal(), go({ name: "shop", section: "ジェム" }))}>
          ショップを見る
        </Btn>
      </Sheet>
    ));
    return;
  }
  if (itemId === YEN) {
    openModal(() => (
      <Sheet title="ウォレット残高が足りません">
        <p class="center">
          あと <b class="yen">{fmtYen(need)}</b> 必要です
        </p>
        <p class="center muted">デイリー全達成で {fmtYen(yenIn(DAILY_ALL_BONUS))}、ウィークリー全達成で {fmtYen(yenIn(WEEKLY_ALL_BONUS))}、ログイン7日目で {fmtYen(yenIn(LOGIN_BONUS[6]))}。ルーレットのジャックポットは ¥1,000！</p>
        <div class="row gap">
          <Btn kind="primary" onClick={() => (closeModal(), go({ name: "missions" }))}>
            ミッションへ
          </Btn>
          <Btn kind="green" onClick={() => (closeModal(), openRoulette())}>
            ルーレット
          </Btn>
        </div>
      </Sheet>
    ));
    return;
  }
  const d = item(itemId);
  const related = PRODUCTS.filter((p) => p.kind !== "offer" && p.contents.some((r) => r.item === itemId)).slice(0, 2);
  const id = openModal(() => (
    <Sheet title={`${d.name}が足りません`} onClose={() => closeModal(id)}>
      <p class="center">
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
          <Btn kind="gold" onClick={() => (closeModal(), claimLogin())}>
            受け取る
          </Btn>
        ) : (
          <p class="center muted">明日もログインしてね。7日目は {fmtYen(yenIn(LOGIN_BONUS[6]))}！</p>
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
      <p class="center muted">ジャックポットは ¥1,000！</p>
      <Btn kind="gold" disabled={spinning} onClick={spin}>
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
      <div class="vip-head">
        <div>
          累計購入額 <b>{fmtYen(s.spent)}</b>
        </div>
        {next !== undefined && (
          <div class="muted">
            VIP{lv + 1} まであと {fmtYen(next - s.spent)}
          </div>
        )}
      </div>
      {lv > 0 && (
        <Btn kind="gold" disabled={s.vipGiftDay === dayKey()} onClick={claimVipGift}>
          {s.vipGiftDay === dayKey() ? "今日のギフトは受け取り済み" : "VIPデイリーギフトを受け取る"}
        </Btn>
      )}
      <div class="vip-table">
        {VIP_THRESHOLDS.map((t, i) => (
          <div class={`vip-row ${i === lv ? "cur" : i < lv ? "done" : ""}`}>
            <div class="vip-lv">VIP{i}</div>
            <div class="vip-th">{fmtYen(t)}〜</div>
            <ul>
              {vipPerkLines(i).map((l) => (
                <li>{l}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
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
      <Sheet title="ようこそ！ポケットアーケードへ" class="welcome" closable={false}>
        <p>3つのゲームを遊んでアカウントを育てよう。ミッション・ログインボーナス・ルーレットで、ショップで使える<b class="yen">ウォレット残高</b>が貯まります。</p>
        <p class="center big-yen">はじめましてギフト ¥1,000</p>
        <p class="center">＋ 💎1,600（アルカナの初回10連ぶん）</p>
        <Btn
          kind="gold"
          onClick={() => {
            const s = S();
            s.tutorialDone = true;
            closeModal();
            grant([{ item: YEN, n: 1000 }, { item: GEM, n: 1600 }], { title: "はじめましてギフト", sub: "アルカナの初回10連は★5確定！" });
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
