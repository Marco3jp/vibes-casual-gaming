import { STAGES } from "./state";
import { tileSprite } from "./tiles";

export function PuzzleCatalog() {
  const specials = ["none", "lineH", "lineV", "bomb"] as const;
  const byTier = { normal: 0, hard: 0, super: 0 };
  for (const s of STAGES) byTier[s.tier]++;
  return (
    <div>
      <div class="cat-row">
        {specials.map((sp) => (
          <div class="flex flex-col">
            {[0, 1, 2, 3, 4, 5].map((c) => (
              <img src={tileSprite(c, sp, 80).toDataURL()} width={40} height={40} />
            ))}
          </div>
        ))}
        <img src={tileSprite(0, "prism", 80).toDataURL()} width={40} height={40} />
      </div>
      <p class="text-muted text-xs">
        ステージ {STAGES.length}（通常 {byTier.normal}・高難度 {byTier.hard}・超高難度 {byTier.super}）
      </p>
      <table class="cat-table">
        <thead>
          <tr>
            <th>#</th>
            <th>手数</th>
            <th>色</th>
            <th>目標</th>
            <th>ボットのクリア率</th>
          </tr>
        </thead>
        <tbody>
          {STAGES.map((s) => (
            <tr class={`tier-${s.tier}`}>
              <td>{s.id}</td>
              <td>{s.moves}</td>
              <td>{s.colors}</td>
              <td>{s.goals.map((g) => `${g.kind === "color" ? "色" : g.kind === "ice" ? "氷" : g.kind === "crate" ? "箱" : "点"}${g.n}`).join(" ")}</td>
              <td>{s.botRate !== undefined ? `${Math.round(s.botRate * 100)}%` : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
