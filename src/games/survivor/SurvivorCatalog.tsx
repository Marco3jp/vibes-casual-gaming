import { CHARS, DTYPE_NAME, ENEMIES, WEAPONS } from "./data";
import { glowSprite } from "./render";
import { STAGES } from "./state";

export function SurvivorCatalog() {
  return (
    <div>
      <div class="cat-row flex-wrap">
        {ENEMIES.map((e) => (
          <div class="cat-item">
            <img src={glowSprite(e.shape, e.hue, 14, 60, e.trait === "ghost").toDataURL()} width={48} height={48} />
            <small>{e.name}</small>
            <small class="text-muted">
              {Object.entries(e.resist)
                .map(([k, v]) => `${DTYPE_NAME[k as keyof typeof DTYPE_NAME]}×${v}`)
                .join(" ")}
            </small>
          </div>
        ))}
      </div>
      <div class="cat-row flex-wrap">
        {CHARS.map((c) => (
          <div class="cat-item">
            <img src={glowSprite(c.shape, c.hue, 14, 65).toDataURL()} width={48} height={48} />
            <small>{c.name}</small>
          </div>
        ))}
      </div>
      <table class="cat-table">
        <thead>
          <tr>
            <th>武器</th>
            <th>種類</th>
            <th>Lv1→7 威力</th>
            <th>間隔</th>
            <th>進化</th>
          </tr>
        </thead>
        <tbody>
          {WEAPONS.map((w) => (
            <tr>
              <td>{w.name}</td>
              <td>{DTYPE_NAME[w.dtype]}</td>
              <td>
                {w.levels[0].dmg}→{w.levels[6].dmg}
              </td>
              <td>
                {w.levels[0].cd}→{w.levels[6].cd}
              </td>
              <td>{w.evo ? `${w.evo.name}` : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="text-muted text-xs">ステージ {STAGES.length}。HP倍率 {STAGES.map((s) => s.hpMul).join(" / ")}</p>
    </div>
  );
}
