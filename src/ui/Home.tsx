import { useEffect, useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { play } from "../core/audio";
import { count } from "../core/economy";
import { fmtYen } from "../core/items";
import { DAILY_ALL_BONUS } from "../content/common";
import { PASS, freeSpinsLeft, missionDef, missionProgress, passLevel, vip } from "../core/progress";
import { allGames, type HomeBanner } from "../core/registry";
import { PRODUCTS, isVisible, monthlyDaysLeft, offerActive, product, remaining } from "../core/shop";
import { S, useSave, useTick } from "../core/store";
import { dayKey, seasonEnd } from "../core/time";
import { confirmBuy, openCapsule, openLogin, openRoulette, openVip } from "./popups";
import { go } from "./router";
import { Badge, Bar, Countdown, Dot } from "./widgets";

function banners(): HomeBanner[] {
  const out: HomeBanner[] = [];
  for (const p of PRODUCTS.filter((x) => x.kind === "offer" && isVisible(x))) {
    out.push({ title: p.name, sub: `お得度 ${Math.round(p.ratio * 100)}%`, icon: p.icon, hue: p.hue, until: offerActive(p) ?? undefined, onClick: () => confirmBuy(p) });
  }
  const starter = product("starter");
  if (starter && remaining(starter) > 0) {
    out.push({ title: "スターターパック", sub: `初回限定 お得度 ${Math.round(starter.ratio * 100)}%`, icon: "🌠", hue: 280, onClick: () => confirmBuy(starter) });
  }
  for (const g of allGames()) {
    const b = g.banner?.();
    if (b) out.push(b);
  }
  if (!S().pass.premium) {
    out.push({ title: "プレミアムパス", sub: "¥1,000 が戻ってくる！実質無料", icon: "🎫", hue: 45, until: seasonEnd(), onClick: () => go({ name: "pass" }) });
  }
  return out;
}

function Carousel() {
  useTick(1000);
  const list = banners();
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => x + 1), 4500);
    return () => clearInterval(id);
  }, []);
  if (list.length === 0) return null;
  const b = list[i % list.length];
  return (
    <div class="carousel" style={{ "--hue": b.hue }} onClick={b.onClick}>
      <div class="car-shine" />
      <Icon icon={b.icon} size={64} />
      <div class="car-text">
        <div class="car-title">{b.title}</div>
        <div class="car-sub">{b.sub}</div>
        {b.until && <Countdown until={b.until} />}
      </div>
      <div class="car-dots">
        {list.map((_, j) => (
          <span class={j === i % list.length ? "on" : ""} />
        ))}
      </div>
    </div>
  );
}

export function Home() {
  const s = useSave();
  const daily = s.daily.missionIds.map(missionDef).filter((m) => !!m);
  const dailyDone = daily.filter((m) => missionProgress(m!) >= m!.target).length;
  return (
    <div class="home">
      <Carousel />
      <div class="quick">
        <button class="q" onClick={openLogin}>
          <span>📅</span>ログボ
          <Dot on={!!s.login.pendingDay} />
        </button>
        <button class="q" onClick={openRoulette}>
          <span>🎰</span>ルーレット
          <Badge n={freeSpinsLeft()} />
        </button>
        <button class="q" onClick={openVip}>
          <span>👑</span>VIP{vip()}
          <Dot on={vip() > 0 && s.vipGiftDay !== dayKey()} />
        </button>
        <button class="q" onClick={() => (count("acct:emblem_box") > 0 ? openCapsule() : go({ name: "profile" }))}>
          <span>🔮</span>カプセル
          <Badge n={count("acct:emblem_box")} />
        </button>
        <button class="q" onClick={() => go({ name: "shop", section: "パス・カード" })}>
          <span>📆</span>
          {monthlyDaysLeft() > 0 ? `残${monthlyDaysLeft()}日` : "月パス"}
        </button>
      </div>

      <div class="games">
        {allGames().map((g) => (
          <button class="game-card" style={{ "--hue": g.hue }} onClick={() => (play("tap"), go({ name: "game", id: g.id }))}>
            <div class="gc-icon">{g.icon}</div>
            <div class="gc-body">
              <div class="gc-top">
                <span class={`genre genre-${g.genre}`}>{g.genre}</span>
                <span class="gc-name">{g.name}</span>
              </div>
              <div class="gc-tag">{g.tagline}</div>
              {g.status && <div class="gc-status">{g.status()}</div>}
            </div>
            <div class="gc-play">PLAY</div>
            <Badge n={g.badge?.() ?? 0} />
          </button>
        ))}
      </div>

      <div class="home-panels">
        <button class="panel" onClick={() => go({ name: "missions" })}>
          <div class="panel-title">📋 デイリー {dailyDone}/{daily.length}</div>
          <Bar value={dailyDone} max={daily.length} color="linear-gradient(90deg,#4cd3ff,#7c5cff)" />
          <div class="panel-sub">全達成で {DAILY_ALL_BONUS.map((r) => (r.item === "acct:yen" ? fmtYen(r.n) : `💎${r.n}`)).join(" ＋")}</div>
        </button>
        <button class="panel" onClick={() => go({ name: "pass" })}>
          <div class="panel-title">🎫 パス Lv{passLevel()}/{PASS.levels}</div>
          <Bar value={s.pass.xp % PASS.xpPerLevel} max={PASS.xpPerLevel} color="linear-gradient(90deg,#ffd75e,#ff8a3d)" />
          <div class="panel-sub">{s.pass.premium ? "プレミアム有効" : "プレミアムで ¥1,000 戻ってくる"}</div>
        </button>
      </div>
    </div>
  );
}
