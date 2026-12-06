import type { JellyType } from '../config/jellies';

export type Expr = 'happy' | 'surprised' | 'joy' | 'worried' | 'sad';

const INK = '#4b2a5c'; // göz / ağız rengi (tatlı koyu erik)

const RAINBOW = ['#ff9ec4', '#ffc79a', '#fff0a0', '#c4f0a0', '#9eeedd', '#a8d8ff', '#c4b8ff', '#f0a8ff', '#ff9ec4'];

/**
 * Jelly gövdesi için gradient'ler. Merkez (0,0) kabul edilir: çizimde translate ile kullanılır.
 * Gökkuşağı jelly: conic gradient + üstüne inci gibi radial katman.
 */
export interface BodyFill {
  base: CanvasGradient;
  overlay: CanvasGradient | null;
}

export function makeBodyFill(ctx: CanvasRenderingContext2D, t: JellyType, r: number): BodyFill {
  if (t.rainbow && typeof ctx.createConicGradient === 'function') {
    const base = ctx.createConicGradient(-Math.PI / 2, 0, 0);
    RAINBOW.forEach((c, i) => base.addColorStop(i / (RAINBOW.length - 1), c));
    const overlay = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r * 1.15);
    overlay.addColorStop(0, 'rgba(255,255,255,0.85)');
    overlay.addColorStop(0.55, 'rgba(255,255,255,0.28)');
    overlay.addColorStop(1, 'rgba(150,100,200,0.28)');
    return { base, overlay };
  }
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
  g.addColorStop(0, t.colorLight);
  g.addColorStop(0.5, t.color);
  g.addColorStop(1, t.colorDark);
  return { base: g, overlay: null };
}

/** Parlak "jöle" vurguları: sol üst gloss + sağ alt ışık kıvrımı + minik nokta. Merkez (0,0). */
export function drawGloss(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.5, r * 0.26, r * 0.13, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(-r * 0.12, -r * 0.7, r * 0.05, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, Math.PI * 0.12, Math.PI * 0.46);
  ctx.stroke();
}

/** Gözler, ağız, yanaklar. Merkez (0,0), r = görsel yarıçap, ox/oy = yüz ofseti (yarıçap oranı). */
export function drawFace(
  ctx: CanvasRenderingContext2D,
  r: number,
  expr: Expr,
  blink: number,
  ox = 0,
  oy = 0,
  crown = false,
): void {
  const cx = ox * r;
  const cy = oy * r + r * 0.07;
  const eyeDX = r * 0.3;
  const eyeY = cy - r * 0.03;
  const er = Math.max(2.3, r * 0.092); // göz yarıçapı
  const lw = Math.max(1.5, r * 0.035);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // yanaklar
  const bx = Math.max(3, r * 0.1);
  ctx.fillStyle = expr === 'sad' ? 'rgba(255,120,160,0.28)' : 'rgba(255,100,150,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.44, cy + r * 0.13, bx, bx * 0.62, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + r * 0.44, cy + r * 0.13, bx, bx * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;

  const closedEyes = expr === 'joy' || blink > 0.85;
  if (expr === 'joy') {
    // ^ ^ gözler
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * eyeDX, eyeY + er * 0.7, er * 1.05, Math.PI * 1.1, Math.PI * 1.9);
      ctx.lineWidth = Math.max(1.8, er * 0.6);
      ctx.stroke();
    }
    ctx.lineWidth = lw;
  } else if (closedEyes) {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * eyeDX - er, eyeY);
      ctx.quadraticCurveTo(cx + s * eyeDX, eyeY + er * 0.7, cx + s * eyeDX + er, eyeY);
      ctx.lineWidth = Math.max(1.6, er * 0.5);
      ctx.stroke();
    }
    ctx.lineWidth = lw;
  } else {
    const big = expr === 'surprised' ? 1.22 : 1;
    const ry = er * 1.18 * big * (1 - blink * 0.8);
    const rx = er * 0.98 * big;
    for (const s of [-1, 1]) {
      const ex = cx + s * eyeDX;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // göz parıltıları
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex - rx * 0.3, eyeY - ry * 0.32, Math.max(0.9, rx * 0.38), 0, Math.PI * 2);
      ctx.fill();
      if (rx > 4) {
        ctx.beginPath();
        ctx.arc(ex + rx * 0.35, eyeY + ry * 0.38, rx * 0.17, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = INK;
  }

  // kaşlar / gözyaşı
  if (expr === 'worried' || expr === 'sad') {
    ctx.lineWidth = Math.max(1.4, lw * 0.9);
    for (const s of [-1, 1]) {
      const ex = cx + s * eyeDX;
      ctx.beginPath();
      ctx.moveTo(ex - s * er * 1.5, eyeY - er * 2.1);
      ctx.lineTo(ex + s * er * 1.3, eyeY - er * 2.6);
      ctx.stroke();
    }
    ctx.lineWidth = lw;
    ctx.fillStyle = '#7fd6ff';
    ctx.beginPath();
    const tx = cx + eyeDX + er * 2.2;
    const ty = eyeY + er * (expr === 'sad' ? 1.6 : -0.6);
    ctx.moveTo(tx, ty - er * 1.6);
    ctx.quadraticCurveTo(tx + er * 1.2, ty + er * 0.3, tx, ty + er * 1.0);
    ctx.quadraticCurveTo(tx - er * 1.2, ty + er * 0.3, tx, ty - er * 1.6);
    ctx.fill();
    ctx.fillStyle = INK;
  }

  // ağız
  const my = cy + r * 0.2;
  const mw = Math.max(3.2, r * 0.085);
  if (expr === 'joy') {
    // açık gülen ağız
    ctx.beginPath();
    ctx.moveTo(cx - mw * 1.25, my - mw * 0.2);
    ctx.quadraticCurveTo(cx, my + mw * 2.6, cx + mw * 1.25, my - mw * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff8fb0';
    ctx.beginPath();
    ctx.ellipse(cx, my + mw * 0.95, mw * 0.6, mw * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'surprised') {
    ctx.beginPath();
    ctx.ellipse(cx, my + mw * 0.3, mw * 0.62, mw * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'worried') {
    ctx.beginPath();
    ctx.moveTo(cx - mw, my + mw * 0.5);
    ctx.bezierCurveTo(cx - mw * 0.4, my - mw * 0.3, cx + mw * 0.1, my + mw * 1.1, cx + mw, my + mw * 0.2);
    ctx.stroke();
  } else if (expr === 'sad') {
    ctx.beginPath();
    ctx.moveTo(cx - mw, my + mw * 0.9);
    ctx.quadraticCurveTo(cx, my - mw * 0.7, cx + mw, my + mw * 0.9);
    ctx.stroke();
  } else if (r >= 34) {
    // kedi ağzı "w"
    ctx.beginPath();
    ctx.moveTo(cx - mw, my);
    ctx.quadraticCurveTo(cx - mw * 0.5, my + mw * 0.95, cx, my);
    ctx.quadraticCurveTo(cx + mw * 0.5, my + mw * 0.95, cx + mw, my);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - mw * 0.8, my);
    ctx.quadraticCurveTo(cx, my + mw * 1.1, cx + mw * 0.8, my);
    ctx.stroke();
  }

  if (crown) drawStar(ctx, cx, cy - r * 0.62, r * 0.17, '#ffd34d', '#e8a200');
  ctx.restore();
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  R: number,
  fill: string,
  stroke?: string,
  rot = -Math.PI / 2,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? R : R * 0.48;
    const a = rot + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(1, R * 0.14);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/** Tek bir yuvarlak jelly'yi (gövde + gloss + yüz) hazır bir canvas'a çizer. NEXT / önizleme / evrim şeridi için. */
export function makeSprite(t: JellyType, radius: number, ss: number, expr: Expr = 'happy'): HTMLCanvasElement {
  const pad = 4;
  const size = Math.ceil((radius + pad) * 2 * ss);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.translate(size / 2, size / 2);
  g.scale(ss, ss);

  const fill = makeBodyFill(g, t, radius);
  g.beginPath();
  g.arc(0, 0, radius, 0, Math.PI * 2);
  g.fillStyle = fill.base;
  g.fill();
  if (fill.overlay) {
    g.fillStyle = fill.overlay;
    g.fill();
  }
  g.strokeStyle = hexA(t.colorDark, 0.55);
  g.lineWidth = Math.max(1.4, radius * 0.06);
  g.stroke();
  drawGloss(g, radius);
  drawFace(g, radius, expr, 0, 0, 0, t.rainbow === true);
  return c;
}

/** '#rrggbb' + alfa -> rgba(). */
export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
