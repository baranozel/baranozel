import Matter from 'matter-js';
import { CONFIG } from '../config/config';
import { JELLY_TYPES } from '../config/jellies';
import { Jelly } from '../entities/Jelly';
import type { PhysicsManager } from '../physics/PhysicsManager';

/**
 * Jelly'lerin oluşturulması ve havuzlanması.
 * Her seviye için ayrı havuz: radius sabit olduğundan Matter gövdeleri yeniden kullanılabilir.
 */
export class JellyManager {
  readonly jellies: Jelly[] = [];
  private pools: Jelly[][] = JELLY_TYPES.map(() => []);

  constructor(private physics: PhysicsManager) {}

  get count(): number {
    return this.jellies.length;
  }

  typeRadius(level: number): number {
    return JELLY_TYPES[level].radius;
  }

  spawn(level: number, x: number, y: number): Jelly | null {
    if (this.jellies.length >= CONFIG.limits.maxObjects) return null;
    const type = JELLY_TYPES[level];
    let jelly = this.pools[level].pop();
    if (!jelly) {
      const p = CONFIG.physics;
      const body = Matter.Bodies.circle(x, y, type.radius, {
        density: type.density,
        friction: p.friction,
        frictionStatic: p.frictionStatic,
        frictionAir: p.frictionAir,
        restitution: p.restitution,
        slop: 0.04, // küçük tolerans: sıkışmada hafif iç içe geçmeye izin
        sleepThreshold: p.sleepThreshold,
        label: 'jelly',
      });
      jelly = new Jelly(type, body);
    }
    Matter.Body.setPosition(jelly.body, { x, y });
    Matter.Body.setVelocity(jelly.body, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(jelly.body, 0);
    Matter.Body.setAngle(jelly.body, 0);
    Matter.Sleeping.set(jelly.body, false);
    jelly.reset();
    jelly.active = true;
    this.physics.add(jelly.body);
    this.jellies.push(jelly);
    return jelly;
  }

  release(jelly: Jelly): void {
    const i = this.jellies.indexOf(jelly);
    if (i === -1) return;
    this.jellies.splice(i, 1);
    this.physics.remove(jelly.body);
    jelly.active = false;
    this.pools[jelly.type.id].push(jelly);
  }

  clear(): void {
    while (this.jellies.length) this.release(this.jellies[this.jellies.length - 1]);
  }
}
