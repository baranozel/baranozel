import Matter from 'matter-js';
import { CONFIG } from '../config/config';
import type { Jelly } from '../entities/Jelly';
import type { PhysicsManager } from '../physics/PhysicsManager';
import type { JellyManager } from './JellyManager';

export interface MergeEvent {
  /** Oluşan jelly'nin seviyesi (en üstte iki jelly birbirini yok ettiğinde: yok edilenlerin seviyesi). */
  level: number;
  x: number;
  y: number;
  /** Art arda birleşme sayısı (1 = tek). */
  combo: number;
  /** En üst seviye çifti: ikisi de yok oldu, yeni jelly yok. */
  top: boolean;
  /** Oluşan jelly (top ise null). */
  jelly: Jelly | null;
}

/**
 * Aynı seviyedeki iki jelly değince birleşir: ikisi havuza döner, yerlerine bir üst seviye doğar.
 * Çarpışma olayları sadece kuyruğa yazar; asıl işlem fizik adımı bittikten sonra (güvenli noktada) yapılır.
 * Zincirleme: yeni jelly aynı seviyeden bir komşuya değerse bir sonraki adımda yine birleşir.
 */
export class MergeSystem {
  private queue: Jelly[] = [];
  private clock = 0;
  private lastMerge = -Infinity;
  private combo = 0;

  onMerge: ((e: MergeEvent) => void) | null = null;

  constructor(
    physics: PhysicsManager,
    private jm: JellyManager,
  ) {
    const collect = (e: { pairs: Matter.Pair[] }): void => {
      for (const p of e.pairs) {
        const a: Jelly | undefined = p.bodyA.plugin?.jelly;
        const b: Jelly | undefined = p.bodyB.plugin?.jelly;
        if (a && b && a !== b && a.active && b.active && a.type.id === b.type.id) {
          this.queue.push(a, b);
        }
      }
    };
    Matter.Events.on(physics.engine, 'collisionStart', collect);
    Matter.Events.on(physics.engine, 'collisionActive', collect);
    physics.addStepListener((dt) => this.process(dt));
  }

  /** Kombo zincirini ve bekleyen birleşmeleri sıfırlar (yeni oyun). */
  reset(): void {
    this.queue.length = 0;
    this.combo = 0;
    this.lastMerge = -Infinity;
  }

  /**
   * Yakınlık taraması: aynı seviyeden, görsel olarak değen (merkez mesafesi toleranslı toplam yarıçaptan az)
   * çiftleri kuyruğa ekler. Fizik motoru temas bildirmese de (uyuyan gövde, slop, deformasyon) birleşirler.
   */
  private scanProximity(): void {
    const js = this.jm.jellies;
    const n = js.length;
    const { mergeGapRatio, mergeGapPx } = CONFIG.game;
    for (let a = 0; a < n; a++) {
      const A = js[a];
      const pa = A.body.position;
      const ra = A.type.radius;
      for (let b = a + 1; b < n; b++) {
        const B = js[b];
        if (B.type.id !== A.type.id) continue;
        const lim = (ra + ra) * (1 + mergeGapRatio) + mergeGapPx;
        const dx = B.body.position.x - pa.x;
        const dy = B.body.position.y - pa.y;
        if (dx * dx + dy * dy <= lim * lim) this.queue.push(A, B);
      }
    }
  }

  private process(dt: number): void {
    this.clock += dt;
    this.scanProximity();
    const q = this.queue;
    if (q.length === 0) return;
    const { left, right, floor } = CONFIG.playfield;
    const comboWindowSec = CONFIG.game.comboWindowSec;

    for (let i = 0; i < q.length; i += 2) {
      const a = q[i];
      const b = q[i + 1];
      if (!a.active || !b.active || a.merging || b.merging) continue;
      a.merging = b.merging = true;

      const pa = a.body.position;
      const pb = b.body.position;
      const x = (pa.x + pb.x) / 2;
      const y = (pa.y + pb.y) / 2;
      const vx = (a.body.velocity.x + b.body.velocity.x) / 2;
      const vy = (a.body.velocity.y + b.body.velocity.y) / 2;
      const level = a.type.id;
      const next = a.type.nextLevel;

      this.jm.release(a);
      this.jm.release(b);

      this.combo = this.clock - this.lastMerge <= comboWindowSec ? this.combo + 1 : 1;
      this.lastMerge = this.clock;

      if (next === null) {
        this.onMerge?.({ level, x, y, combo: this.combo, top: true, jelly: null });
        continue;
      }

      const r = this.jm.typeRadius(next);
      const sx = Math.min(right - r, Math.max(left + r, x));
      const sy = Math.min(floor - r, y);
      const jelly = this.jm.spawn(next, sx, sy);
      if (jelly) {
        Matter.Body.setVelocity(jelly.body, { x: vx * 0.5, y: vy * 0.5 });
        jelly.joy = 0.9;
      }
      this.onMerge?.({ level: next, x: sx, y: sy, combo: this.combo, top: false, jelly });
    }
    q.length = 0;
  }
}
