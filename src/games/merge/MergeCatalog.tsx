import { MergeIcon } from "./art";
import { T } from "./state";

/** 図鑑のページに出す、全系統の段の並び */
export function MergeCatalog() {
  return (
    <div class="flex flex-col gap-3">
      {Object.values(T.chains).map((c) => (
        <div>
          <div class="text-xs font-bold text-muted">{c.name}</div>
          <div class="flex flex-wrap gap-1">
            {c.tiers.map((_, i) => (
              <MergeIcon chain={c} tier={i + 1} size={44} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
