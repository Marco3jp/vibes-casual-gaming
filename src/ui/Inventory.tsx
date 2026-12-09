import { useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { addRaw, toast } from "../core/economy";
import { allItems, fmtNum, fmtYen, YEN, type ItemDef, type Owner } from "../core/items";
import { allGames, usesOf } from "../core/registry";
import { S, commit, useSave } from "../core/store";
import { closeModal, openModal, Sheet } from "./modal";
import { openRoulette } from "./popups";
import { Btn, Tabs } from "./kit";

function builtinUses(d: ItemDef): { label: string; run: () => void }[] {
  if (d.id === "acct:lucky") return [{ label: "ルーレットをまわす", run: openRoulette }];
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
      <div class="flex flex-col items-center gap-2 pb-2 text-center">
        <Icon icon={d.icon} size={72} />
        <div class={`text-lg font-black tabular-nums ${d.id === YEN ? "text-yen" : ""}`}>{d.id === YEN ? fmtYen(n) : `所持 ${fmtNum(n)}`}</div>
        <p class="m-0 text-sm text-muted">{d.desc}</p>
      </div>
      {n > 0 && (
        <div class="flex flex-col gap-2">
          {uses.map((u, i) => (
            <Btn tone={i === 0 ? "main" : "soft"} onClick={() => (closeModal(), u.run())}>
              {u.label}
            </Btn>
          ))}
        </div>
      )}
    </Sheet>
  );
}

export function Inventory() {
  const s = useSave();
  const [tab, setTab] = useState<Owner>("acct");
  const tabs: { id: Owner; label: string }[] = [{ id: "acct", label: "共通" }, ...allGames().map((g) => ({ id: g.id as Owner, label: `${g.icon} ${g.name}` }))];
  const items = allItems().filter((d) => d.owner === tab && !d.hidden);
  return (
    <div>
      <Tabs kind="line" class="mb-4" value={tab} onChange={setTab} items={tabs.map((t) => ({ id: t.id, label: t.label }))} />
      <div class="grid grid-cols-4 gap-2">
        {items.map((d) => {
          const n = s.inv[d.id] ?? 0;
          return (
            <button class={`flex flex-col items-center gap-1 rounded-box bg-surface px-1 py-2.5 ${n === 0 ? "opacity-40" : ""}`} onClick={() => openItem(d)}>
              <Icon icon={d.icon} size={40} />
              <div class={`text-sm font-black tabular-nums ${d.id === YEN ? "text-yen" : ""}`}>{d.id === YEN ? fmtYen(n) : fmtNum(n)}</div>
              <div class="line-clamp-2 text-[11px] leading-tight text-muted">{d.name}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
