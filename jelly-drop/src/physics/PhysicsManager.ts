import Matter from 'matter-js';
import { CONFIG } from '../config/config';

const { Engine, Bodies, Composite } = Matter;

/**
 * Matter.js'i sarar: engine, duvarlar, sabit adımlı güncelleme.
 * Oyunun geri kalanı Matter'a doğrudan bağımlı olmak yerine bu sınıfı kullanır.
 */
export class PhysicsManager {
  readonly engine: Matter.Engine;
  private accumulator = 0;

  /** Her sabit fizik adımından sonra, kayıt sırasıyla çağrılır (birleşme, deformasyon...). dt saniye cinsinden. */
  private stepListeners: ((dtSec: number) => void)[] = [];

  addStepListener(fn: (dtSec: number) => void): void {
    this.stepListeners.push(fn);
  }

  constructor() {
    const p = CONFIG.physics;
    this.engine = Engine.create({
      enableSleeping: p.sleeping,
      positionIterations: p.positionIterations,
      velocityIterations: p.velocityIterations,
      constraintIterations: p.constraintIterations,
    });
    this.engine.gravity.x = 0;
    this.engine.gravity.y = p.gravityY;
    this.createWalls();
  }

  private createWalls(): void {
    const { left, right, floor, wallThickness: t } = CONFIG.playfield;
    const h = 4000; // duvarlar yukarı doğru çok uzun: dışarı kaçış yok
    const base: Matter.IChamferableBodyDefinition = {
      isStatic: true,
      friction: CONFIG.physics.friction,
      restitution: 0,
    };
    const floorBody = Bodies.rectangle((left + right) / 2, floor + t / 2, right - left + t * 2, t, { ...base, label: 'floor' });
    const leftWall = Bodies.rectangle(left - t / 2, floor - h / 2, t, h, { ...base, label: 'wallL' });
    const rightWall = Bodies.rectangle(right + t / 2, floor - h / 2, t, h, { ...base, label: 'wallR' });
    Composite.add(this.engine.world, [floorBody, leftWall, rightWall]);
  }

  add(body: Matter.Body): void {
    Composite.add(this.engine.world, body);
  }

  remove(body: Matter.Body): void {
    Composite.remove(this.engine.world, body);
  }

  /** Sabit adımlı simülasyon: frame süresinden bağımsız deterministik davranış. */
  step(dtMs: number): void {
    const { fixedStepMs, maxSubSteps } = CONFIG.physics;
    this.accumulator += Math.min(dtMs, fixedStepMs * maxSubSteps);
    while (this.accumulator >= fixedStepMs) {
      Engine.update(this.engine, fixedStepMs);
      for (const fn of this.stepListeners) fn(fixedStepMs / 1000);
      this.accumulator -= fixedStepMs;
    }
  }
}
