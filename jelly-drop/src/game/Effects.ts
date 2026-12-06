import { drawStar } from './Sprites';

const FONT = "'Fredoka', ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  star: boolean;
  spin: number;
  rot: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
}

/** Parçacıklar, yüzen skor yazıları ve dalga halkaları. Tamamı dünya koordinatında. */
export class Effects {
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private rings: Ring[] = [];

  clear(): void {
    this.particles.length = 0;
    this.popups.length = 0;
    this.rings.length = 0;
  }

  burst(x: number, y: number, radius: number, colors: string[], count: number, speed = 1): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (90 + Math.random() * 220) * speed;
      const max = 0.5 + Math.random() * 0.5;
      this.particles.push({
        x: x + Math.cos(a) * radius * 0.6,
        y: y + Math.sin(a) * radius * 0.6,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 70,
        life: max,
        max,
        size: 3 + Math.random() * 5,
        color: colors[(Math.random() * colors.length) | 0],
        star: Math.random() < 0.4,
        spin: (Math.random() - 0.5) * 10,
        rot: Math.random() * 6,
      });
    }
  }

  confetti(x: number, y: number, colors: string[]): void {
    this.burst(x, y, 20, colors, 60, 1.7);
  }

  ring(x: number, y: number, r0: number, r1: number, color: string): void {
    this.rings.push({ x, y, r0, r1, life: 0.45, max: 0.45, color });
  }

  popup(x: number, y: number, text: string, color: string, size = 30, max = 1.0): void {
    this.popups.push({ x, y, text, color, size, life: max, max });
  }

  update(dt: number): void {
    const P = this.particles;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.life -= dt;
      if (p.life <= 0) {
        P[i] = P[P.length - 1];
        P.pop();
        continue;
      }
      p.vy += 520 * dt;
      p.vx *= 1 - 1.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.y -= 38 * dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      const e = 1 - (1 - k) * (1 - k);
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.particles) {
      const k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      if (p.star) {
        drawStar(ctx, p.x, p.y, p.size * 1.5 * (0.5 + k * 0.5), p.color, '#fff', p.rot);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const p of this.popups) {
      const age = 1 - p.life / p.max;
      const pop = age < 0.18 ? 0.6 + (age / 0.18) * 0.6 : 1.2 - Math.min(0.2, (age - 0.18) * 0.5);
      ctx.globalAlpha = Math.min(1, p.life / p.max * 2.2);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(pop, pop);
      ctx.font = `700 ${p.size}px ${FONT}`;
      ctx.lineWidth = p.size * 0.28;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }
}
