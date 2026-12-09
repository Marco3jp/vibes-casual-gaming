// 絵文字にない独自のアイコンを幾何図形で描く。"geo:形:色相"
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h}, ${s}%, ${l}%, ${a})`;

function poly(ctx: CanvasRenderingContext2D, n: number, r: number, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

export function drawGeoIcon(ctx: CanvasRenderingContext2D, kind: string, hue: number, size: number) {
  const R = size / 2;
  ctx.save();
  ctx.translate(R, R);
  ctx.lineJoin = "round";
  switch (kind) {
    case "coin": {
      const g = ctx.createLinearGradient(-R, -R, R, R);
      g.addColorStop(0, hsl(hue, 90, 72));
      g.addColorStop(1, hsl(hue, 80, 38));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.86, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hsl(hue, 90, 85);
      ctx.lineWidth = R * 0.08;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = hsl(hue, 90, 88);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 ? R * 0.2 : R * 0.44;
        ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.fill();
      break;
    }
    case "line": {
      poly(ctx, 4, R * 0.85);
      ctx.fillStyle = hsl(hue, 80, 55);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = hsl(hue, 90, 88);
      for (let i = -3; i <= 3; i++) ctx.fillRect(-R, i * R * 0.3 - R * 0.06, R * 2, R * 0.12);
      ctx.restore();
      break;
    }
    case "prism": {
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const a0 = -Math.PI / 2 + (i / 6) * Math.PI * 2;
        const a1 = a0 + Math.PI / 3;
        ctx.lineTo(Math.cos(a0) * R * 0.88, Math.sin(a0) * R * 0.88);
        ctx.lineTo(Math.cos(a1) * R * 0.88, Math.sin(a1) * R * 0.88);
        ctx.closePath();
        ctx.fillStyle = hsl(i * 60, 85, 60);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      poly(ctx, 6, R * 0.3);
      ctx.fill();
      break;
    }
    case "core": {
      ctx.shadowColor = hsl(hue, 100, 60);
      ctx.shadowBlur = R * 0.4;
      poly(ctx, 4, R * 0.8);
      ctx.strokeStyle = hsl(hue, 100, 70);
      ctx.lineWidth = R * 0.12;
      ctx.stroke();
      poly(ctx, 4, R * 0.42, 0);
      ctx.fillStyle = hsl(hue, 100, 80);
      ctx.fill();
      break;
    }
    case "drop": {
      const g = ctx.createRadialGradient(-R * 0.2, 0, R * 0.1, 0, R * 0.1, R);
      g.addColorStop(0, hsl(hue, 90, 85));
      g.addColorStop(1, hsl(hue, 80, 40));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.88);
      ctx.bezierCurveTo(R * 0.25, -R * 0.4, R * 0.7, 0, R * 0.62, R * 0.3);
      ctx.arc(0, R * 0.3, R * 0.62, 0, Math.PI);
      ctx.bezierCurveTo(-R * 0.7, 0, -R * 0.25, -R * 0.4, 0, -R * 0.88);
      ctx.fill();
      break;
    }
    case "crystal": {
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.92);
      ctx.lineTo(R * 0.48, -R * 0.35);
      ctx.lineTo(R * 0.36, R * 0.6);
      ctx.lineTo(0, R * 0.92);
      ctx.lineTo(-R * 0.36, R * 0.6);
      ctx.lineTo(-R * 0.48, -R * 0.35);
      ctx.closePath();
      const g = ctx.createLinearGradient(-R, -R, R, R);
      g.addColorStop(0, hsl(hue, 90, 80));
      g.addColorStop(1, hsl(hue, 80, 35));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = hsl(hue, 90, 90, 0.8);
      ctx.lineWidth = R * 0.05;
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.92);
      ctx.lineTo(0, R * 0.92);
      ctx.moveTo(-R * 0.48, -R * 0.35);
      ctx.lineTo(0, -R * 0.1);
      ctx.lineTo(R * 0.48, -R * 0.35);
      ctx.stroke();
      break;
    }
    default:
      poly(ctx, 6, R * 0.8);
      ctx.fillStyle = hsl(hue, 70, 55);
      ctx.fill();
  }
  ctx.restore();
}
