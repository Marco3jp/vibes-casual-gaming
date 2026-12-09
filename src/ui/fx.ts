// 画面全体に重ねる演出用のキャンバス。紙吹雪・お金の雨・光の粒
interface P {
  x: number; y: number; vx: number; vy: number; rot: number; vr: number;
  life: number; max: number; size: number; hue: number; kind: "confetti" | "text" | "spark" | "ring"; text?: string;
}

let canvas: HTMLCanvasElement | null = null;
let ps: P[] = [];
let raf = 0;
let last = 0;

function ensure() {
  if (canvas) return canvas;
  canvas = document.createElement("canvas");
  canvas.className = "fx-layer";
  document.body.appendChild(canvas);
  const resize = () => {
    canvas!.width = innerWidth * devicePixelRatio;
    canvas!.height = innerHeight * devicePixelRatio;
  };
  resize();
  addEventListener("resize", resize);
  return canvas;
}

function frame(now: number) {
  const c = ensure();
  const ctx = c.getContext("2d")!;
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ps = ps.filter((p) => (p.life += dt) < p.max);
  for (const p of ps) {
    p.vy += (p.kind === "spark" ? 300 : p.kind === "ring" ? 0 : 520) * dt;
    if (p.kind === "confetti") p.vx *= 0.99;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    const a = Math.min(1, (p.max - p.life) * 2.5);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === "confetti") {
      ctx.fillStyle = `hsl(${p.hue}, 90%, 62%)`;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * Math.abs(Math.cos(p.rot * 3)) + 1);
    } else if (p.kind === "text") {
      ctx.font = `${p.size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji"`;
      ctx.textAlign = "center";
      ctx.fillText(p.text!, 0, 0);
    } else if (p.kind === "ring") {
      ctx.strokeStyle = `hsl(${p.hue}, 100%, 70%)`;
      ctx.lineWidth = 4 * a;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.2 + p.life / p.max), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = `hsl(${p.hue}, 100%, 75%)`;
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.3, 0);
      ctx.lineTo(0, p.size);
      ctx.lineTo(-p.size * 0.3, 0);
      ctx.fill();
    }
    ctx.restore();
  }
  raf = ps.length ? requestAnimationFrame(frame) : 0;
  if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
}

function kick() {
  ensure();
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

export function confetti(n = 120) {
  for (let i = 0; i < n; i++) {
    ps.push({
      x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35,
      vx: (Math.random() - 0.5) * 900, vy: -Math.random() * 700 - 200,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, life: 0, max: 2 + Math.random() * 1.5,
      size: 8 + Math.random() * 8, hue: Math.random() * 360, kind: "confetti",
    });
  }
  kick();
}

export function moneyRain(symbol: string, n = 40) {
  for (let i = 0; i < n; i++) {
    ps.push({
      x: Math.random() * innerWidth, y: -40 - Math.random() * innerHeight * 0.6,
      vx: (Math.random() - 0.5) * 60, vy: 100 + Math.random() * 200,
      rot: (Math.random() - 0.5) * 0.6, vr: (Math.random() - 0.5) * 3, life: 0, max: 2.4 + Math.random(),
      size: 22 + Math.random() * 18, hue: 0, kind: "text", text: symbol,
    });
  }
  kick();
}

export function sparkle(x: number, y: number, hue = 50, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 120 + Math.random() * 260;
    ps.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, rot: a, vr: 4, life: 0, max: 0.6 + Math.random() * 0.4, size: 6 + Math.random() * 6, hue, kind: "spark" });
  }
  ps.push({ x, y, vx: 0, vy: 0, rot: 0, vr: 0, life: 0, max: 0.5, size: 80, hue, kind: "ring" });
  kick();
}
