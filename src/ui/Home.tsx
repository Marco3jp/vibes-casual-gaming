import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { play } from "../core/audio";
import { fmtYen } from "../core/items";
import { freeSpinsLeft } from "../core/progress";
import { allGames, type HomeBanner } from "../core/registry";
import { PRODUCTS, isVisible, monthlyDaysLeft, offerActive, product, remaining } from "../core/shop";
import { S, useSave, useTick } from "../core/store";
import { seasonEnd } from "../core/time";
import { Badge, Dot } from "./kit";
import { passYenBack } from "./Pass";
import { confirmBuy, openLogin, openRoulette } from "./popups";
import { go } from "./router";
import { Countdown } from "./widgets";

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
    out.push({ title: "プレミアムパス", sub: `${fmtYen(passYenBack())} が戻ってくる！実質無料`, icon: "🎫", hue: 45, until: seasonEnd(), onClick: () => go({ name: "pass" }) });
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
    <button class="banner panel" style={{ "--hue": b.hue }} onClick={b.onClick}>
      <span class="banner-rays" />
      <Icon icon={b.icon} size={76} class="banner-icon" />
      <div class="relative min-w-0 flex-1">
        <div class="txt-edge text-xl leading-tight font-black">{b.title}</div>
        <div class="mt-1 text-sm font-bold">{b.sub}</div>
        {b.until && (
          <div class="banner-until">
            <Countdown until={b.until} />
          </div>
        )}
      </div>
      {list.length > 1 && (
        <div class="absolute right-3 bottom-2 flex gap-1">
          {list.map((_, j) => (
            <span class={`size-1.5 rounded-full ${j === i % list.length ? "bg-base-content" : "bg-base-content/30"}`} />
          ))}
        </div>
      )}
    </button>
  );
}

function Quick({ icon, label, onClick, children }: { icon: string; label: string; onClick: () => void; children?: ComponentChildren }) {
  return (
    <button class="quick relative flex flex-1 flex-col items-center gap-1.5" onClick={onClick}>
      <span class="plate size-13 text-[28px] leading-none">{icon}</span>
      <span class="txt-edge text-xs font-black">{label}</span>
      {children}
    </button>
  );
}

export function Home() {
  const s = useSave();
  return (
    <div class="home flex flex-col gap-4">
      <Carousel />
      <div class="flex px-2">
        <Quick icon="📅" label="ログボ" onClick={openLogin}>
          <Dot on={!!s.login.pendingDay} class="right-1/4" />
        </Quick>
        <Quick icon="🎰" label="ルーレット" onClick={openRoulette}>
          <Badge n={freeSpinsLeft()} class="right-1/4" />
        </Quick>
        <Quick icon="📆" label={monthlyDaysLeft() > 0 ? `月パス 残${monthlyDaysLeft()}日` : "月パス"} onClick={() => go({ name: "shop", section: "パス・カード" })} />
      </div>

      <div class="arcade-row">
        {allGames().map((g) => (
          <button data-game={g.id} class="cabinet" onClick={() => (play("tap"), go({ name: "game", id: g.id }))}>
            <span class="cab-marquee" data-theme={g.theme}>
              <span class="txt-edge">{g.name}</span>
            </span>
            <span class="cab-screen" data-theme={g.theme}>
              <span class="cab-icon">{g.icon}</span>
              {g.status && (
                <span class="cab-status">
                  {g
                    .status()
                    .split("　")
                    .map((t) => (
                      <span class="block">{t}</span>
                    ))}
                </span>
              )}
              <span class="cab-play txt-edge">PLAY ▶</span>
            </span>
            <span class="cab-panel">
              <span class="cab-ctrl" data-theme={g.theme}>
                <span class="cab-stick" />
                <span class="cab-btn" />
                <span class="cab-btn" />
              </span>
            </span>
            <Badge n={g.badge?.() ?? 0} />
          </button>
        ))}
      </div>
    </div>
  );
}
