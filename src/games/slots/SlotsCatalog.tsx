import { Sym } from "./SymArt";
import { MACHINES } from "./table";

export function SlotsCatalog() {
  return (
    <div class="flex flex-col gap-3">
      {MACHINES.map((m) => (
        <div>
          <p class="m-0 text-sm font-bold">
            {m.name}（払い戻し率 {(m.stats.rtp * 100).toFixed(1)}%・当たる確率 {(m.stats.hit * 100).toFixed(0)}%）
          </p>
          <div class="cat-row">
            {m.symbols.map((s, i) => (
              <span class="flex flex-col items-center text-[10px] text-muted">
                <Sym m={m} s={i} size={40} />
                {s.name}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
