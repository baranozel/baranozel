import { CONFIG } from '../config/config';
import { JELLY_TYPES, type JellyType } from '../config/jellies';
import { COS, SIN, POINTS, type Jelly } from '../entities/Jelly';
import { THEMES, randomThemeIndex, type Theme } from './themes';
import { drawFace, drawGloss, hexA, makeBodyFill, makeSprite, type BodyFill, type Expr } from './Sprites';

const SPRITE_SS = 2; // sprite süpersampling (önizleme / NEXT için)

// Kontur çizimi için tekrar kullanılan geçici diziler (frame başına allocation yok)
const px = new Float32Array(POINTS);
const py = new Float32Array(POINTS);

type LayoutListener = (cssScale: number, cssOffX: number, cssOffY: number) => void;

/** Arka planda süzülen baloncuklar (ekran uzayı, 0..1 normalize). */
const BUBBLES = Array.from({ length: 12 }, (_, i) => ({
  x: ((i * 0.6180339) % 1) * 0.96 + 0.02,
  r: 10 + ((i * 37) % 26),
  speed: 0.012 + ((i * 13) % 10) * 0.0035,
  phase: (i * 0.173) % 1,
  sway: 8 + ((i * 7) % 14),
}));

/**
 * Canvas 2D renderer. Dünya (540x1040) ekrana letterbox ile sığdırılır.
 * Sabit arka plan (gradyan, puantiye, kavanoz, evrim şeridi) resize'da bir kez çizilir.
 * Sahadaki jelly'ler deforme olmuş kontur + yüz olarak, NEXT/önizleme hazır sprite olarak çizilir.
 */
export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private cssScale = 1;
  private cssOffX = 0;
  private cssOffY = 0;
  private fills: BodyFill[] = [];
  private sprites: (HTMLCanvasElement | undefined)[] = [];
  private bg: HTMLCanvasElement | null = null;
  private ladder: HTMLCanvasElement[] | null = null;
  private themeIndex = randomThemeIndex();
  /** Piksel yoğunluğu üst sınırı; yavaş cihazlarda Game tarafından düşürülür. */
  private dprCap = 2;
  private fancyBubbles = true;
  private layoutListener: LayoutListener | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D desteklenmiyor');
    this.ctx = ctx;
    JELLY_TYPES.forEach((t) => this.fills.push(makeBodyFill(ctx, t, t.radius)));
    this.resize();
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
    // Android WebView'da döndürme / klavye / sistem çubuğu değişimlerinde resize olayı geç ya da hiç gelmeyebilir
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.resize()).observe(canvas);
    window.visualViewport?.addEventListener('resize', this.resize);
  }

  get theme(): Theme {
    return THEMES[this.themeIndex];
  }

  /** Yeni rastgele arka plan (öncekinden farklı). */
  nextTheme(): void {
    this.themeIndex = randomThemeIndex(this.themeIndex);
    this.buildBackground();
  }

  /** Yavaş cihazda çözünürlüğü ve süslemeleri azaltır. false: daha fazla düşürülemez. */
  lowerQuality(): boolean {
    if (this.dprCap <= 1) return false;
    this.dprCap = Math.max(1, this.dprCap - 0.5);
    this.fancyBubbles = this.dprCap > 1.25;
    this.resize();
    return true;
  }

  /** UI katmanı dünya koordinatlarını CSS ile aynı şekilde ölçekleyebilsin diye. */
  setLayoutListener(fn: LayoutListener): void {
    this.layoutListener = fn;
    fn(this.cssScale, this.cssOffX, this.cssOffY);
  }

  resize = (): void => {
    const { width: WW, height: WH } = CONFIG.world;
    const cw = Math.max(1, this.canvas.clientWidth);
    const ch = Math.max(1, this.canvas.clientHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.dprCap); // mobilde fill-rate'i sınırla
    const w = Math.max(1, Math.floor(cw * this.dpr));
    const h = Math.max(1, Math.floor(ch * this.dpr));
    if (w === this.canvas.width && h === this.canvas.height && this.bg) {
      this.layoutListener?.(this.cssScale, this.cssOffX, this.cssOffY);
      return; // boyut değişmedi: arka planı yeniden çizme
    }
    this.canvas.width = w;
    this.canvas.height = h;
    this.scale = Math.min(w / WW, h / WH);
    this.offsetX = (w - WW * this.scale) / 2;
    this.offsetY = (h - WH * this.scale) / 2;
    this.cssScale = Math.min(cw / WW, ch / WH);
    this.cssOffX = (cw - WW * this.cssScale) / 2;
    this.cssOffY = (ch - WH * this.cssScale) / 2;
    this.buildBackground();
    this.layoutListener?.(this.cssScale, this.cssOffX, this.cssOffY);
  };

  /** clientX -> dünya X */
  toWorldX = (clientX: number): number => {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * this.dpr;
    return (x - this.offsetX) / this.scale;
  };

  // ------------------------------------------------------------------ sprite'lar

  /** Önizleme / NEXT için tam boy sprite (ilk istekte üretilir). Yarıçap = jelly yarıçapı. */
  spriteFor(level: number): HTMLCanvasElement {
    let s = this.sprites[level];
    if (!s) {
      const t = JELLY_TYPES[level];
      s = makeSprite(t, t.radius, SPRITE_SS);
      this.sprites[level] = s;
    }
    return s;
  }

  // ------------------------------------------------------------------ sabit arka plan

  private buildBackground(): void {
    const th = this.theme;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;

    // yumuşak şeker gradyanı (tüm ekran, letterbox dahil)
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, th.grad[0]);
    bg.addColorStop(0.5, th.grad[1]);
    bg.addColorStop(1, th.grad[2]);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    // dünya koordinatlarına geç
    g.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
    const x0 = -this.offsetX / this.scale;
    const x1 = (w - this.offsetX) / this.scale;
    const y0 = -this.offsetY / this.scale;
    const y1 = (h - this.offsetY) / this.scale;

    // yumuşak ışık lekeleri
    for (const [fx, fy, r, col] of th.blobs) {
      const x = fx * CONFIG.world.width;
      const y = fy * CONFIG.world.height;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    this.paintPattern(g, th, x0, y0, x1, y1);
    this.paintJar(g, th);
    this.paintLadder(g);
    this.bg = c;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', th.meta);
  }

  /** Tema deseni: puantiye / ışıltı yıldızları / çapraz şeritler. Ekranın tamamını kaplar. */
  private paintPattern(g: CanvasRenderingContext2D, th: Theme, x0: number, y0: number, x1: number, y1: number): void {
    g.fillStyle = th.patternColor;
    g.strokeStyle = th.patternColor;
    if (th.pattern === 'stripes') {
      g.lineWidth = 16;
      g.lineCap = 'butt';
      const span = y1 - y0;
      for (let d = x0 - span; d < x1; d += 52) {
        g.beginPath();
        g.moveTo(d, y0);
        g.lineTo(d + span, y1);
        g.stroke();
      }
      return;
    }
    const step = th.pattern === 'sparkles' ? 62 : 56;
    for (let row = 0, y = Math.floor(y0 / step) * step; y < y1 + step; y += step, row++) {
      for (let x = Math.floor(x0 / step) * step + (row % 2 ? step / 2 : 0); x < x1 + step; x += step) {
        g.beginPath();
        if (th.pattern === 'sparkles') {
          // 4 köşeli ışıltı
          const R = 9;
          const r = 2.6;
          g.moveTo(x, y - R);
          g.quadraticCurveTo(x + r, y - r, x + R, y);
          g.quadraticCurveTo(x + r, y + r, x, y + R);
          g.quadraticCurveTo(x - r, y + r, x - R, y);
          g.quadraticCurveTo(x - r, y - r, x, y - R);
        } else {
          g.arc(x, y, 5, 0, Math.PI * 2);
        }
        g.fill();
      }
    }
  }

  private paintJar(g: CanvasRenderingContext2D, th: Theme): void {
    const { left, right, top, floor } = CONFIG.playfield;
    const jl = left - 10;
    const jr = right + 10;
    const jt = top - 24;
    const jb = floor + 14;
    const R = 36;

    // cam gibi yarı saydam gövde + yumuşak gölge
    g.save();
    g.shadowColor = th.shadow;
    g.shadowBlur = 40;
    g.shadowOffsetY = 14;
    const fill = g.createLinearGradient(0, jt, 0, jb);
    fill.addColorStop(0, 'rgba(255,255,255,0.5)');
    fill.addColorStop(1, 'rgba(255,255,255,0.72)');
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(jl, jt, jr - jl, jb - jt, [0, 0, R, R]);
    g.fill();
    g.restore();

    // iç yüzey: hafif renkli zemin parıltısı
    const floorGlow = g.createLinearGradient(0, floor - 160, 0, jb);
    floorGlow.addColorStop(0, `rgba(${th.glow},0)`);
    floorGlow.addColorStop(1, `rgba(${th.glow},0.38)`);
    g.fillStyle = floorGlow;
    g.beginPath();
    g.roundRect(jl, floor - 160, jr - jl, jb - floor + 160, [0, 0, R, R]);
    g.fill();

    // kenar: kalın beyaz + ince tema rengi
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const u = (): void => {
      g.beginPath();
      g.moveTo(jl, jt);
      g.lineTo(jl, jb - R);
      g.arcTo(jl, jb, jl + R, jb, R);
      g.lineTo(jr - R, jb);
      g.arcTo(jr, jb, jr, jb - R, R);
      g.lineTo(jr, jt);
    };
    u();
    g.strokeStyle = '#fff';
    g.lineWidth = 14;
    g.stroke();
    u();
    g.strokeStyle = th.accent;
    g.lineWidth = 4;
    g.stroke();

    // cam parlaması (sol kenarda dikey şerit)
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(jl + 12, top + 40);
    g.lineTo(jl + 12, top + 210);
    g.stroke();
    g.beginPath();
    g.moveTo(jl + 12, top + 232);
    g.lineTo(jl + 12, top + 246);
    g.stroke();
  }

  /** Alt şerit: 12 jelly'nin evrim sırası (küçükten büyüğe). İkonlar bir kez üretilir, tema/resize'da yeniden kullanılır. */
  private paintLadder(g: CanvasRenderingContext2D): void {
    const { width, height } = CONFIG.world;
    const sh = 50;
    const y = height - sh - 10;
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(16, y, width - 32, sh, sh / 2);
    g.fill();
    g.stroke();

    const n = JELLY_TYPES.length;
    const x0 = 50;
    const x1 = width - 50;
    if (!this.ladder) this.ladder = JELLY_TYPES.map((t, i) => makeSprite(t, 7 + i * 0.75, 3));
    for (let i = 0; i < n; i++) {
      const s = this.ladder[i];
      const sz = s.width / 3;
      const cx = x0 + ((x1 - x0) * i) / (n - 1);
      g.drawImage(s, cx - sz / 2, y + sh / 2 - sz / 2, sz, sz);
    }
  }

  // ------------------------------------------------------------------ kare başı

  begin(t: number): void {
    const { ctx } = this;
    const { width, height } = this.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bg) ctx.drawImage(this.bg, 0, 0);
    else {
      ctx.fillStyle = '#f1dcff';
      ctx.fillRect(0, 0, width, height);
    }

    // süzülen baloncuklar (ekran uzayı)
    ctx.lineWidth = 2 * this.dpr;
    const bubbles = this.fancyBubbles ? BUBBLES : BUBBLES.slice(0, 5);
    for (const b of bubbles) {
      const k = (b.phase + (t / 1000) * b.speed) % 1;
      const x = b.x * width + Math.sin(t / 1400 + b.phase * 9) * b.sway * this.dpr;
      const y = height * (1.08 - k * 1.2);
      const r = b.r * this.dpr * Math.min(1.4, this.scale / this.dpr + 0.3);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
  }

  /** Kırmızı sınır çizgisi. warn: 0..1 (tehlike yoğunluğu). */
  drawDeadline(warn: number, t: number): void {
    const { ctx } = this;
    const { left, right, deadlineY: y } = CONFIG.playfield;
    const x1 = left - 6;
    const x2 = right + 6;
    const pulse = 0.5 + 0.5 * Math.sin(t / 110);

    if (warn > 0) {
      const gl = ctx.createLinearGradient(0, y - 46, 0, y);
      gl.addColorStop(0, 'rgba(255,70,110,0)');
      gl.addColorStop(1, `rgba(255,70,110,${0.22 * warn * (0.5 + pulse * 0.5)})`);
      ctx.fillStyle = gl;
      ctx.fillRect(x1, y - 46, x2 - x1, 46);
    }

    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255,70,110,${0.6 + warn * 0.4 * pulse})`;
    ctx.lineWidth = 3.5 + warn * 2;
    ctx.setLineDash([2, 13]);
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = `rgba(255,70,110,${0.8 + warn * 0.2})`;
    for (const x of [x1 - 6, x2 + 6]) {
      ctx.beginPath();
      ctx.arc(x, y, 6 + warn * 2 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Deforme olmuş kontur: noktalar arası yumuşatılmış eğri, gradient dolgu, kontur, gloss ve yüz. */
  drawJelly(j: Jelly, sad: boolean): void {
    const { ctx } = this;
    const o = j.outline;
    const r = j.type.radius;
    const pos = j.body.position;

    for (let i = 0; i < POINTS; i++) {
      px[i] = COS[i] * o[i];
      py[i] = SIN[i] * o[i];
    }

    ctx.save();
    ctx.translate(pos.x, pos.y);

    ctx.beginPath();
    ctx.moveTo((px[POINTS - 1] + px[0]) / 2, (py[POINTS - 1] + py[0]) / 2);
    for (let i = 0; i < POINTS; i++) {
      const nx = i === POINTS - 1 ? 0 : i + 1;
      ctx.quadraticCurveTo(px[i], py[i], (px[i] + px[nx]) / 2, (py[i] + py[nx]) / 2);
    }
    ctx.closePath();

    const f = this.fills[j.type.id];
    ctx.fillStyle = f.base;
    ctx.fill();
    if (f.overlay) {
      ctx.fillStyle = f.overlay;
      ctx.fill();
    }
    ctx.strokeStyle = hexA(j.type.colorDark, 0.5);
    ctx.lineWidth = Math.max(1.5, r * 0.055);
    ctx.lineJoin = 'round';
    ctx.stroke();

    drawGloss(ctx, r);

    // yüz ifadesi
    const v = j.body.velocity;
    let expr: Expr = 'happy';
    if (sad) expr = 'sad';
    else if (j.joy > 0) expr = 'joy';
    else if (j.overTime > 0.05) expr = 'worried';
    else if (v.x * v.x + v.y * v.y > 64) expr = 'surprised';
    const b = j.blinkT < 0.14 ? 1 - Math.abs(j.blinkT - 0.07) / 0.07 : 0;
    drawFace(ctx, r, expr, b, j.fx, j.fy, j.type.rainbow === true);

    ctx.restore();
  }

  /** Elde tutulan jelly + hedef çizgisi. */
  drawPreview(level: number, x: number, y: number, t: number): void {
    const { ctx } = this;
    const type = JELLY_TYPES[level];
    const sprite = this.spriteFor(level);
    const sz = sprite.width / SPRITE_SS;

    ctx.strokeStyle = 'rgba(160,100,200,0.32)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.setLineDash([1, 13]);
    ctx.beginPath();
    ctx.moveTo(x, y + type.radius + 8);
    ctx.lineTo(x, CONFIG.playfield.floor);
    ctx.stroke();
    ctx.setLineDash([]);

    const bob = 1 + Math.sin(t / 260) * 0.025;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 / bob, bob);
    ctx.drawImage(sprite, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  }

  typeOf(level: number): JellyType {
    return JELLY_TYPES[level];
  }
}
