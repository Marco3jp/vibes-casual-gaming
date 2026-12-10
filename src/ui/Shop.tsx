import { useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { fmtYen, item, YEN } from "../core/items";
import { PRODUCTS, SECTIONS, firstBonusAvailable, isVisible, offerActive, remaining, type Product } from "../core/shop";
import { useSave, useTick } from "../core/store";
import { msToNextDay, msToNextWeek, seasonEnd } from "../core/time";
import { List, Row, Tabs } from "./kit";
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
    <button data-product={p.id} class={`goods panel relative flex flex-col items-center gap-2 px-3 pt-8 pb-3 text-center ${sold ? "opacity-45" : ""}`} onClick={() => !sold && confirmBuy(p)}>
      {p.tag && <div class="ribbon">{p.tag}</div>}
      {first && <div class={`ribbon ${p.tag ? "ribbon-second" : ""}`}>初回2倍</div>}
      <Ratio ratio={p.ratio} />
      <span class="plate size-16">
        <Icon icon={p.icon} size={p.kind === "gems" ? 40 : 38} />
      </span>
      <div class="txt-edge text-base leading-tight font-black">{p.name}</div>
      {p.kind !== "gems" && (
        <div class="flex flex-wrap justify-center gap-x-2.5 gap-y-1 text-xs font-bold tabular-nums">
          {shown.map((r) => (
            <span class={`inline-flex items-center gap-0.5 ${r.item === YEN ? "text-yen" : ""}`}>
              <Icon icon={item(r.item).icon} size={16} />
              {r.item === YEN ? fmtYen(r.n) : `×${r.n.toLocaleString("ja-JP")}`}
            </span>
          ))}
          {p.contents.length > shown.length && <span class="text-muted">他{p.contents.length - shown.length}</span>}
        </div>
      )}
      {first && p.firstBonus && <div class="text-xs font-bold text-deal">+ 初回ボーナス 💎{p.firstBonus[0].n.toLocaleString("ja-JP")}</div>}
      <div class="mt-auto flex flex-col items-center gap-0.5 text-xs text-muted">
        {p.limit && !sold && (
          <span>
            {LIMIT_TEXT[p.limit.per]}
            {p.limit.per === "ever" ? "" : `${p.limit.n}回`}
            {left < Infinity && p.limit.n > 1 ? `（残${left}）` : ""}
          </span>
        )}
        {until && !sold && <Countdown until={until} />}
      </div>
      <span class={`btn btn-sm btn-block btn-soft pointer-events-none ${p.price === 0 ? "btn-confirm" : "btn-buy-yen"}`}>{sold ? "購入済み" : p.price === 0 ? "無料" : fmtYen(p.price)}</span>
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
    <div>
      <Tabs kind="line" class="mb-4" value={sec} onChange={setSec} items={secs.map((x) => ({ id: x, label: x }))} />
      <div class={`grid gap-3 ${sec === "ジェム" ? "grid-cols-3" : "grid-cols-2"}`}>
        {list.map((p) => (
          <ProductCard p={p} key={p.id} />
        ))}
      </div>
      {s.history.length > 0 && (
        <details class="mt-8">
          <summary class="cursor-pointer text-sm font-bold text-muted">購入履歴</summary>
          <List>
            {s.history.slice(0, 20).map((h) => (
              <Row class="py-2 text-sm" action={<span class="font-bold text-yen tabular-nums">{fmtYen(h.price)}</span>}>
                <div>{PRODUCTS.find((p) => p.id === h.id)?.name ?? h.id}</div>
                <div class="text-xs text-muted">{new Date(h.t).toLocaleString("ja-JP")}</div>
              </Row>
            ))}
          </List>
        </details>
      )}
    </div>
  );
}
