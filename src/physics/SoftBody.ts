import Matter from 'matter-js';
import { CONFIG } from '../config/config';
import { COS, SIN, POINTS, MAX_CONTACTS, Jelly } from '../entities/Jelly';
import type { JellyManager } from '../game/JellyManager';
import type { PhysicsManager } from './PhysicsManager';

const PI = Math.PI;
const cc = new Float32Array(MAX_CONTACTS); // geçici: temas yönü cos
const ss = new Float32Array(MAX_CONTACTS); // geçici: temas yönü sin

/**
 * Görsel soft-body katmanı.
 *
 * Fizik sert daireler üzerinde çözülür (stabil, hızlı). Bu sınıf her jelly için 28 noktalı
 * bir kontur tutar ve şu etkileri uygular:
 *  - Hıza bağlı uzama (düşerken dikey uzar, çarpınca ezilir)
 *  - Çarpma "kick"leri (çarpma anında yanlara fırlayan, sonra sallanan dalga)
 *  - Basınç: üstteki jelly'lerin ağırlığı alt jelly'lere yayılır; yük arttıkça alttaki jelly yana yayılır
 *  - Temas düzlemleri: komşuya/zemine değen yüzey düz kesilir, iki jelly asla görsel olarak içe geçmez
 *  - Nokta başına yay-sönüm + komşu bağı: hareket durunca jöle gibi sallanarak eski şekline döner
 */
export class SoftBody {
  private order: Jelly[] = [];

  constructor(
    physics: PhysicsManager,
    private jm: JellyManager,
  ) {
    physics.addStepListener((dt) => this.update(dt));
    Matter.Events.on(physics.engine, 'collisionStart', (e: any) => this.onCollisionStart(e.pairs));
  }

  // ---------------------------------------------------------------- çarpma kick'i

  private onCollisionStart(pairs: any[]): void {
    for (const p of pairs) {
      const A = p.bodyA as Matter.Body;
      const B = p.bodyB as Matter.Body;
      const ja: Jelly | undefined = A.plugin?.jelly;
      const jb: Jelly | undefined = B.plugin?.jelly;

      if (ja && jb) {
        const dx = B.position.x - A.position.x;
        const dy = B.position.y - A.position.y;
        const dist = Math.hypot(dx, dy) || 1;
        const rel = (ja.prevVx - jb.prevVx) * (dx / dist) + (ja.prevVy - jb.prevVy) * (dy / dist);
        if (rel < 0.3) continue;
        const phi = Math.atan2(dy, dx);
        const mA = A.mass;
        const mB = B.mass;
        // Hafif jelly daha çok sallanır, ağır olan daha az
        this.kick(ja, phi, (rel * 2 * mB) / (mA + mB));
        this.kick(jb, phi + PI, (rel * 2 * mA) / (mA + mB));
      } else if (ja || jb) {
        const jelly = (ja ?? jb) as Jelly;
        const wall = ja ? B : A;
        let phi = 0;
        let rel = 0;
        if (wall.label === 'floor') {
          phi = PI / 2;
          rel = jelly.prevVy;
        } else if (wall.label === 'wallL') {
          phi = PI;
          rel = -jelly.prevVx;
        } else if (wall.label === 'wallR') {
          phi = 0;
          rel = jelly.prevVx;
        } else continue;
        if (rel < 0.3) continue;
        this.kick(jelly, phi, rel * 1.4);
      }
    }
  }

  /** Temas yönüne dik noktaları dışarı fırlatır (yana yayılma), temas tarafını hafifçe içeri iter. */
  private kick(j: Jelly, phi: number, speed: number): void {
    const J = CONFIG.jelly;
    const amount = Math.min(speed * J.kickScale, J.maxKick) * J.deformationStrength;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    for (let i = 0; i < POINTS; i++) {
      const cd = COS[i] * cp + SIN[i] * sp;
      j.v[i] += amount * (1 - cd * cd);
      if (cd > 0) j.v[i] -= 0.25 * amount * cd * cd;
    }
  }

  /**
   * Birleşme "pop"u: jelly küçülmüş doğar, yaylarla şişip sallanarak oturur.
   * strength 1 = tam pop.
   */
  pop(j: Jelly, strength = 1): void {
    const s = -0.3 * strength;
    for (let i = 0; i < POINTS; i++) {
      j.d[i] = s;
      j.v[i] = 0;
    }
  }

  // ---------------------------------------------------------------- ana güncelleme

  private addContact(j: Jelly, angle: number, plane: number, other: Jelly | null, touching: boolean): void {
    const k = j.contactCount;
    if (k >= MAX_CONTACTS) return;
    j.cAngle[k] = angle;
    j.cPlane[k] = plane;
    j.cForce[k] = 0;
    j.cTouch[k] = touching ? 1 : 0;
    j.cOther[k] = other;
    j.contactCount = k + 1;
  }

  private update(dt: number): void {
    const J = CONFIG.jelly;
    const { left, right, floor } = CONFIG.playfield;
    const js = this.jm.jellies;
    const n = js.length;
    const gap = J.nearGap;

    for (let i = 0; i < n; i++) {
      js[i].contactCount = 0;
      js[i].incoming = 0;
    }

    // 1) Temas listesi (jelly-jelly ve duvar/zemin). 120 jelly'de bile ~7000 ucuz mesafe testi.
    for (let a = 0; a < n; a++) {
      const A = js[a];
      const pa = A.body.position;
      const ra = A.type.radius;
      for (let b = a + 1; b < n; b++) {
        const B = js[b];
        const pb = B.body.position;
        const rb = B.type.radius;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const lim = ra + rb + gap;
        const dsq = dx * dx + dy * dy;
        if (dsq > lim * lim) continue;
        const dist = Math.sqrt(dsq);
        if (dist < 0.001) continue;
        const ang = Math.atan2(dy, dx);
        const planeA = (dsq + ra * ra - rb * rb) / (2 * dist); // iki dairenin radikal düzlemi
        const touching = dist < ra + rb + 1.5;
        this.addContact(A, ang, planeA, B, touching);
        this.addContact(B, ang + PI, dist - planeA, A, touching);
      }
      const fd = floor - pa.y;
      if (fd < ra + gap) this.addContact(A, PI / 2, fd, null, fd < ra + 1.5);
      const ld = pa.x - left;
      if (ld < ra + gap) this.addContact(A, PI, ld, null, ld < ra + 1.5);
      const rd = right - pa.x;
      if (rd < ra + gap) this.addContact(A, 0, rd, null, rd < ra + 1.5);
    }

    // 2) Yük yayılımı: yukarıdan aşağıya, her jelly kendi + üstündekilerin ağırlığını altındakilere paylaştırır
    const order = this.order;
    order.length = 0;
    for (let i = 0; i < n; i++) order.push(js[i]);
    order.sort((p, q) => p.body.position.y - q.body.position.y);
    for (let i = 0; i < n; i++) {
      const j = order[i];
      const total = j.body.mass + j.incoming;
      let sumW = 0;
      for (let c = 0; c < j.contactCount; c++) {
        if (!j.cTouch[c]) continue;
        const w = Math.sin(j.cAngle[c]);
        if (w > 0.25) sumW += w;
      }
      if (sumW === 0) continue;
      for (let c = 0; c < j.contactCount; c++) {
        if (!j.cTouch[c]) continue;
        const w = Math.sin(j.cAngle[c]);
        if (w <= 0.25) continue;
        const f = (total * w) / sumW;
        j.cForce[c] = f;
        const o = j.cOther[c];
        if (o) {
          o.incoming += f;
          for (let r = 0; r < o.contactCount; r++) {
            if (o.cOther[r] === j) {
              o.cForce[r] = f;
              break;
            }
          }
        }
      }
    }

    // 3) Hedef şekil -> yay-sönüm -> nihai kontur
    const k = J.stiffness;
    const kn = J.coupling;
    const damp = J.damping;
    const strength = J.deformationStrength;
    for (let idx = 0; idx < n; idx++) {
      const j = js[idx];
      const r = j.type.radius;
      const m = j.body.mass;
      const t = j.t;
      const d = j.d;
      const v = j.v;
      t.fill(0);

      // hıza bağlı uzama: hız yönünde uzar, dik yönde ezilir (hacim yaklaşık korunur)
      const vx = j.body.velocity.x;
      const vy = j.body.velocity.y;
      const speed = Math.hypot(vx, vy);
      const s = Math.min(speed / J.stretchSpeed, J.maxStretch) * strength;
      if (s > 0.004) {
        const cp = vx / speed;
        const sp = vy / speed;
        for (let i = 0; i < POINTS; i++) {
          const c = COS[i] * cp + SIN[i] * sp;
          t[i] += s * (2 * c * c - 1);
        }
      }

      // basınç: temas yönüne dik tarafa yayılma (yük arttıkça artar)
      for (let c = 0; c < j.contactCount; c++) {
        cc[c] = Math.cos(j.cAngle[c]);
        ss[c] = Math.sin(j.cAngle[c]);
        if (!j.cTouch[c]) continue;
        const bulge = (J.baseBulge + J.maxBulge * (1 - Math.exp(-j.cForce[c] / (m * J.loadScale)))) * strength;
        for (let i = 0; i < POINTS; i++) {
          const cd = COS[i] * cc[c] + SIN[i] * ss[c];
          t[i] += bulge * (1 - cd * cd);
        }
      }

      // yay-sönüm + komşu bağı (iki geçiş: önce hızlar, sonra konumlar)
      for (let i = 0; i < POINTS; i++) {
        const prev = d[i === 0 ? POINTS - 1 : i - 1];
        const next = d[i === POINTS - 1 ? 0 : i + 1];
        const acc = k * (t[i] - d[i]) + kn * (prev + next - 2 * d[i]) - damp * v[i];
        v[i] += acc * dt;
      }
      for (let i = 0; i < POINTS; i++) {
        let x = d[i] + v[i] * dt;
        if (x > 0.6) x = 0.6;
        else if (x < -0.35) x = -0.35;
        d[i] = x;
      }

      // nihai kontur: temas düzlemlerinde düz kesilir (iç içe geçme yok, boşluk yok)
      const base = r * (1 + J.inflate);
      const minR = r * 0.35;
      const out = j.outline;
      for (let i = 0; i < POINTS; i++) {
        let R = base + r * d[i];
        for (let c = 0; c < j.contactCount; c++) {
          const cd = COS[i] * cc[c] + SIN[i] * ss[c];
          if (cd > 0.08) {
            const lim = j.cPlane[c] / cd;
            if (R > lim) R = lim;
          }
        }
        out[i] = R < minR ? minR : R;
      }

      j.prevVx = vx;
      j.prevVy = vy;
    }
  }
}
