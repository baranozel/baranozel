/**
 * Eski Android WebView sürümleri (Chrome < 99) için CanvasRenderingContext2D.roundRect yedeği.
 */
type Radii = number | number[];

if (typeof CanvasRenderingContext2D !== 'undefined' && !('roundRect' in CanvasRenderingContext2D.prototype)) {
  (CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>).roundRect = function (
    this: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radii: Radii = 0,
  ): void {
    const r = Array.isArray(radii) ? radii : [radii];
    const [tl, tr, br, bl] =
      r.length === 1 ? [r[0], r[0], r[0], r[0]] : r.length === 2 ? [r[0], r[1], r[0], r[1]] : r.length === 3 ? [r[0], r[1], r[2], r[1]] : r;
    const k = Math.min(1, w / Math.max(1, tl + tr), w / Math.max(1, bl + br), h / Math.max(1, tl + bl), h / Math.max(1, tr + br));
    const a = tl * k;
    const b = tr * k;
    const c = br * k;
    const d = bl * k;
    this.moveTo(x + a, y);
    this.lineTo(x + w - b, y);
    this.arcTo(x + w, y, x + w, y + b, b);
    this.lineTo(x + w, y + h - c);
    this.arcTo(x + w, y + h, x + w - c, y + h, c);
    this.lineTo(x + d, y + h);
    this.arcTo(x, y + h, x, y + h - d, d);
    this.lineTo(x, y + a);
    this.arcTo(x, y, x + a, y, a);
    this.closePath();
  };
}

export {};
