import { useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { addRaw, toast } from "../core/economy";
import { allItems, fmtNum, fmtYen, YEN, type ItemDef, type Owner } from "../core/items";
import { allGames, usesOf } from "../core/registry";
import { S, commit, useSave } from "../core/store";
import { closeModal, openModal, Sheet } from "./modal";
import { openCapsule, openRoulette } from "./popups";
import { Btn } from "./widgets";

function builtinUses(d: ItemDef): { label: string; run: () => void }[] {
  if (d.id === "acct:lucky") return [{ label: "ルーレットをまわす", run: openRoulette }];
  if (d.id === "acct:emblem_box") return [{ label: "カプセルを開ける", run: openCapsule }];
  if (d.id === "acct:xpboost")
    return [
      {
        label: "使う（30分）",
        run: () => {
          const s = S();
          addRaw(d.id, -1);
          s.boostUntil = Math.max(Date.now(), s.boostUntil) + 30 * 60_000;
          commit();
          toast("経験値2倍 発動中！", "🚀");
        },
      },
    ];
  return [];
}

function openItem(d: ItemDef) {
  openModal(() => <ItemSheet d={d} />);
}

function ItemSheet({ d }: { d: ItemDef }) {
  const s = useSave();
  const n = s.inv[d.id] ?? 0;
  const uses = [...builtinUses(d), ...usesOf(d.id)];
  return (
    <Sheet title={d.name}>
      <div class="item-detail">
        <Icon icon={d.icon} size={72} />
        <div class="id-count">{d.id === YEN ? fmtYen(n) : `所持 ${fmtNum(n)}`}</div>
        <p>{d.desc}</p>
      </div>
      {n > 0 &&
        uses.map((u) => (
          <Btn kind="primary" onClick={() => (closeModal(), u.run())}>
            {u.label}
          </Btn>
        ))}
    </Sheet>
  );
}

export function Inventory() {
  const s = useSave();
  const [tab, setTab] = useState<Owner>("acct");
  const tabs: { id: Owner; label: string }[] = [{ id: "acct", label: "共通" }, ...allGames().map((g) => ({ id: g.id as Owner, label: `${g.icon} ${g.name}` }))];
  const items = allItems().filter((d) => d.owner === tab && !d.hidden);
  return (
    <div class="inventory">
      <div class="chips-scroll">
        {tabs.map((t) => (
          <button class={`chip-tab ${t.id === tab ? "on" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "acct" && <p class="muted small">ウォレット残高とジェムはすべてのゲームで共通。ゲームごとのアイテムは上のタブから</p>}
      <div class="inv-grid">
        {items.map((d) => {
          const n = s.inv[d.id] ?? 0;
          return (
            <button class={`inv-cell ${n === 0 ? "zero" : ""} ${d.id === YEN ? "yen" : ""}`} onClick={() => openItem(d)}>
              <Icon icon={d.icon} size={40} />
              <div class="inv-n">{d.id === YEN ? fmtYen(n) : fmtNum(n)}</div>
              <div class="inv-name">{d.name}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
