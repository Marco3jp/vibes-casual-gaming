// 戦闘の背景。奥に章の属性ごとの景色、手前に闘技場の床を図形とグラデーションで描く
import type { JSX } from "preact";
import { ELEMENT_INFO, type Element } from "./items";

const W = 400;
const H = 300;
/** 地平線。ここから下が闘技場の床 */
const HZ = 112;

function Floor({ hue }: { hue: number }) {
  const lines: JSX.Element[] = [];
  for (let k = 0; k <= 8; k++) lines.push(<line x1={40 + k * 40} y1={HZ} x2={-40 + k * 60} y2={H} />);
  for (let k = 1; k <= 6; k++) {
    const y = HZ + (H - HZ) * Math.pow(k / 6, 1.6);
    lines.push(<line x1={0} y1={y} x2={W} y2={y} />);
  }
  // 床の中央の紋章。バラ曲線 r = cos(3θ) を奥行きに合わせてつぶす
  const rose: string[] = [];
  for (let t = 0; t <= 360; t += 3) {
    const a = (t * Math.PI) / 180;
    const r = 58 * Math.cos(3 * a);
    rose.push(`${(200 + r * Math.cos(a)).toFixed(1)},${(212 + r * Math.sin(a) * 0.28).toFixed(1)}`);
  }
  return (
    <g>
      <polygon points={`40,${HZ} 360,${HZ} 440,${H} -40,${H}`} fill="url(#ab-floor)" />
      <g stroke={`hsla(${hue},70%,70%,0.16)`} stroke-width="1">{lines}</g>
      <ellipse cx="200" cy="212" rx="136" ry="40" fill="none" stroke={`hsla(${hue},80%,70%,0.35)`} stroke-width="2" />
      <ellipse cx="200" cy="212" rx="66" ry="19" fill={`hsla(${hue},80%,55%,0.08)`} stroke={`hsla(${hue},80%,75%,0.25)`} />
      <polyline points={rose.join(" ")} fill="none" stroke={`hsla(${hue},90%,75%,0.3)`} stroke-width="1.4" />
    </g>
  );
}

function trees(from: number, to: number, step: number, base: number, h: number, fill: string, seed: number) {
  const out: JSX.Element[] = [];
  for (let x = from, k = seed; x < to; x += step, k++) {
    const top = base - h * (0.7 + ((k * 37) % 10) / 30);
    out.push(<polygon points={`${x},${base} ${x + step / 2},${top} ${x + step},${base}`} fill={fill} />);
    out.push(<polygon points={`${x + step * 0.12},${base - h * 0.35} ${x + step / 2},${top + h * 0.12} ${x + step * 0.88},${base - h * 0.35}`} fill={fill} />);
  }
  return out;
}

function star(cx: number, cy: number, n: number, r1: number, r2: number): string {
  const pts: string[] = [];
  for (let k = 0; k < n * 2; k++) {
    const a = (k * Math.PI) / n - Math.PI / 2;
    const r = k % 2 ? r2 : r1;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

const SCENES: Record<Element, { sky: [string, string]; floor: [string, string]; draw: () => JSX.Element; particle: string }> = {
  // 森
  wind: {
    sky: ["#123a2c", "#0b1f18"],
    floor: ["#1d3a26", "#0c1a10"],
    particle: "leaf",
    draw: () => (
      <g>
        <circle cx="318" cy="46" r="24" fill="#f6ffd0" opacity="0.35" />
        {trees(-10, 410, 26, HZ, 62, "#0f2e1f", 0)}
        {trees(-20, 80, 40, HZ + 6, 110, "#08180f", 3)}
        {trees(320, 420, 40, HZ + 6, 110, "#08180f", 5)}
      </g>
    ),
  },
  // 火口・峡谷
  fire: {
    sky: ["#4a0f08", "#180504"],
    floor: ["#3a160c", "#150604"],
    particle: "ember",
    draw: () => (
      <g>
        <polygon points={`-10,${HZ} 60,50 110,80 150,${HZ}`} fill="#240a06" />
        <polygon points={`250,${HZ} 300,64 350,40 410,${HZ}`} fill="#240a06" />
        <polygon points={`110,${HZ} 172,38 228,38 290,${HZ}`} fill="#311009" />
        <ellipse cx="200" cy="39" rx="28" ry="6" fill="#ff7a2d" opacity="0.9" />
        <ellipse cx="200" cy="30" rx="60" ry="26" fill="#ff5a1f" opacity="0.18" />
        <path d={`M190,42 Q184,70 176,${HZ} M208,42 Q216,80 226,${HZ}`} stroke="#ff8a3d" stroke-width="3" fill="none" opacity="0.7" />
      </g>
    ),
  },
  // 海の底の神殿・海溝
  water: {
    sky: ["#08345a", "#020b1c"],
    floor: ["#0b2a44", "#030d1a"],
    particle: "bubble",
    draw: () => (
      <g>
        {[60, 150, 250, 330].map((x, k) => (
          <polygon points={`${x},0 ${x + 30},0 ${x + 70 - k * 10},${HZ} ${x - 10},${HZ}`} fill="#bfe6ff" opacity="0.05" />
        ))}
        {[30, 76, 324, 370].map((x, k) => (
          <g fill="#0b2540">
            <rect x={x - 10} y={HZ - 70 + (k % 2) * 22} width="20" height={70 - (k % 2) * 22} />
            <rect x={x - 14} y={HZ - 74 + (k % 2) * 22} width="28" height="6" />
          </g>
        ))}
        <polygon points={`120,${HZ} 200,58 280,${HZ}`} fill="#0a2238" />
        <polygon points={`150,${HZ} 200,76 250,${HZ}`} fill="#0e2d4a" />
      </g>
    ),
  },
  // 琥珀の坑道
  earth: {
    sky: ["#3a2408", "#140b02"],
    floor: ["#33210b", "#130b03"],
    particle: "dust",
    draw: () => (
      <g>
        <path d={`M-10,${HZ} L-10,0 L410,0 L410,${HZ} L360,${HZ} Q350,20 200,16 Q50,20 40,${HZ} Z`} fill="#1c1004" />
        {[
          [70, 96, 16],
          [92, 104, 10],
          [318, 92, 18],
          [342, 104, 11],
          [200, 30, 9],
        ].map(([x, y, s]) => (
          <g>
            <polygon points={`${x},${y - s * 2} ${x + s * 0.6},${y - s * 0.6} ${x + s * 0.4},${y + 4} ${x - s * 0.4},${y + 4} ${x - s * 0.6},${y - s * 0.6}`} fill="#ffb53d" opacity="0.75" />
            <circle cx={x} cy={y - s} r={s * 1.6} fill="#ffb53d" opacity="0.12" />
          </g>
        ))}
      </g>
    ),
  },
  // 白亜の聖堂
  light: {
    sky: ["#4a4024", "#18140a"],
    floor: ["#3d3620", "#16130a"],
    particle: "mote",
    draw: () => (
      <g>
        <polygon points={star(200, 40, 12, 120, 30)} fill="#fff6c8" opacity="0.08" />
        {[40, 110, 290, 360].map((x) => (
          <g>
            <rect x={x - 22} y="20" width="44" height={HZ - 20} fill="#2a2414" />
            <path d={`M${x - 12},${HZ - 14} L${x - 12},52 Q${x},34 ${x + 12},52 L${x + 12},${HZ - 14} Z`} fill="#ffe9a0" opacity="0.28" />
          </g>
        ))}
        <path d={`M160,${HZ} L160,46 Q200,8 240,46 L240,${HZ} Z`} fill="#fff3c0" opacity="0.18" />
        <circle cx="200" cy="56" r="16" fill="none" stroke="#fff3c0" stroke-width="2" opacity="0.5" />
      </g>
    ),
  },
  // 月夜の墓所・玉座
  dark: {
    sky: ["#22103a", "#07030f"],
    floor: ["#1f1233", "#09040f"],
    particle: "twinkle",
    draw: () => (
      <g>
        <circle cx="300" cy="48" r="26" fill="#efe6ff" opacity="0.85" />
        <circle cx="290" cy="42" r="24" fill="#22103a" />
        {[
          [30, 20],
          [90, 34],
          [140, 14],
          [230, 26],
          [370, 18],
          [350, 70],
        ].map(([x, y]) => (
          <polygon points={star(x, y, 4, 3, 1)} fill="#fff" opacity="0.7" />
        ))}
        {[24, 66, 104, 296, 336, 378].map((x, k) => (
          <path d={`M${x - 11},${HZ} L${x - 11},${HZ - 22 - (k % 3) * 6} Q${x},${HZ - 36 - (k % 3) * 6} ${x + 11},${HZ - 22 - (k % 3) * 6} L${x + 11},${HZ} Z`} fill="#140a24" />
        ))}
        <polygon points={`176,${HZ} 182,64 200,50 218,64 224,${HZ}`} fill="#180c2a" />
      </g>
    ),
  },
};

export function ArenaBg({ el }: { el: Element }) {
  const sc = SCENES[el];
  const hue = ELEMENT_INFO[el].hue;
  return (
    <div class={`arena-bg ab-${el}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="ab-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color={sc.sky[0]} />
            <stop offset="1" stop-color={sc.sky[1]} />
          </linearGradient>
          <linearGradient id="ab-floor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color={sc.floor[0]} />
            <stop offset="1" stop-color={sc.floor[1]} />
          </linearGradient>
        </defs>
        <rect width={W} height={H} fill="url(#ab-sky)" />
        {sc.draw()}
        <Floor hue={hue} />
      </svg>
      <div class={`ab-parts ${sc.particle}`}>
        {Array.from({ length: 6 }, (_, k) => (
          <i style={{ left: `${8 + k * 16 + (k % 2) * 5}%`, animationDelay: `${-k * 1.3}s` }} />
        ))}
      </div>
    </div>
  );
}
