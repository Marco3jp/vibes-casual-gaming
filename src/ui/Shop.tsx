import { useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { fmtYen, item, YEN } from "../core/items";
import { PRODUCTS, SECTIONS, firstBonusAvailable, isVisible, offerActive, remaining, type Product } from "../core/shop";
import { useSave, useTick } from "../core/store";
import { msToNextDay, msToNextWeek, seasonEnd } from "../core/time";
import { confirmBuy } from "./popups";
import { Countdown, Ratio } from "./widgets";

const LIMIT_TEXT = { ever: "1回限り", day: "1日", week: "1週", season: "シーズン" } as const;

function ProductCard({ p }: { p: Product }) {
  const left = remaining(p);
  const sold = left <= 0;
  const until = offerActive(p) ?? (p.limit?.per === "day" ? Date.now() + msToNextDay() : p.limit?.per === "week" ? Date.now() + msToNextWeek() : p.limit?.per === "season" ? seasonEnd() : null);
  const first = firstBonusAvailable(p);
  const shown = p.contents.slice(0, 5);
  return (
    <button class={`product ${sold ? "sold" : ""} ${p.kind}`} style={{ "--hue": p.hue }} onClick={() => !sold && confirmBuy(p)}>
      {p.tag && <div class="ribbon">{p.tag}</div>}
      {first && <div class="ribbon ribbon-first">初回2倍</div>}
      <Ratio ratio={p.ratio} />
      <div class="p-icon">
        <Icon icon={p.icon} size={p.kind === "gems" ? 44 : 40} />
      </div>
      <div class="p-name">{p.name}</div>
      {p.kind !== "gems" && (
        <div class="p-contents">
          {shown.map((r) => (
            <span class="p-chip">
              <Icon icon={item(r.item).icon} size={16} />
              {r.item === YEN ? fmtYen(r.n) : `×${r.n.toLocaleString("ja-JP")}`}
            </span>
          ))}
          {p.contents.length > shown.length && <span class="p-chip">他{p.contents.length - shown.length}</span>}
        </div>
      )}
      {first && p.firstBonus && <div class="p-bonus">+ 初回ボーナス 💎{p.firstBonus[0].n.toLocaleString("ja-JP")}</div>}
      <div class="p-foot">
        {p.limit && !sold && (
          <span class="p-limit">
            {LIMIT_TEXT[p.limit.per]}
            {p.limit.per === "ever" ? "" : `${p.limit.n}回`}
            {left < Infinity && p.limit.n > 1 ? `（残${left}）` : ""}
          </span>
        )}
        {until && !sold && <Countdown until={until} />}
      </div>
      <div class={`p-price ${p.price === 0 ? "free" : ""}`}>{sold ? "購入済み" : p.price === 0 ? "無料" : fmtYen(p.price)}</div>
    </button>
  );
}

export function Shop({ section }: { section?: string }) {
  const s = useSave();
  useTick(1000);
  const [sec, setSec] = useState(section ?? "おすすめ");
  const visible = PRODUCTS.filter(isVisible);
  const secs = SECTIONS.filter((x) => visible.some((p) => p.section === x));
  const list = visible.filter((p) => p.section === sec).sort((a, b) => Number(remaining(a) <= 0) - Number(remaining(b) <= 0));
  return (
    <div class="shop">
      <div class="shop-wallet">
        <span>ウォレット残高</span>
        <b>{fmtYen(s.inv[YEN] ?? 0)}</b>
        <span class="muted small">累計購入 {fmtYen(s.spent)}</span>
      </div>
      <div class="chips-scroll">
        {secs.map((x) => (
          <button class={`chip-tab ${x === sec ? "on" : ""} ${x === "期間限定" ? "hot" : ""}`} onClick={() => setSec(x)}>
            {x}
          </button>
        ))}
      </div>
      <div class={`product-grid ${sec === "ジェム" ? "gems" : ""}`}>
        {list.map((p) => (
          <ProductCard p={p} key={p.id} />
        ))}
      </div>
      {s.history.length > 0 && (
        <details class="history">
          <summary>購入履歴</summary>
          {s.history.slice(0, 20).map((h) => (
            <div class="hist-row">
              <span>{new Date(h.t).toLocaleString("ja-JP")}</span>
              <span>{PRODUCTS.find((p) => p.id === h.id)?.name ?? h.id}</span>
              <span>{fmtYen(h.price)}</span>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
