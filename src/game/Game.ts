import { CONFIG } from '../config/config';
import { JELLY_TYPES } from '../config/jellies';
import { PhysicsManager } from '../physics/PhysicsManager';
import { SoftBody } from '../physics/SoftBody';
import { Effects } from './Effects';
import { InputManager } from './InputManager';
import { JellyManager } from './JellyManager';
import { MergeSystem, type MergeEvent } from './MergeSystem';
import { Renderer } from './Renderer';
import { Sfx } from './Audio';
import { loadBest, saveBest } from './Storage';
import { UI } from './UI';
import { t as tr } from '../i18n';

type State = 'menu' | 'playing' | 'paused' | 'gameover';

const CONFETTI = ['#ff6b9a', '#ffd84a', '#4fe0b4', '#55c2ff', '#b378ff', '#ffa07a'];

/**
 * Oyun akışı: ana menü -> oyun -> (duraklat) -> game over.
 * Fizik/deformasyon sistemleri (PhysicsManager, SoftBody) ve birleşme (MergeSystem) burada birleşir.
 */
export class Game {
  private physics = new PhysicsManager();
  private jellies = new JellyManager(this.physics);
  private merge = new MergeSystem(this.physics, this.jellies); // SoftBody'den ÖNCE: birleşmeler deformasyondan önce işlensin
  private soft: SoftBody;
  private effects = new Effects();
  private sfx = new Sfx();
  private renderer: Renderer;
  private input: InputManager;
  private ui: UI;

  private state: State = 'menu';
  private score = 0;
  private shownScore = 0;
  private best = loadBest();
  private bestAtStart = 0;

  private currentLevel = 0;
  private nextLevel = 0;
  private aimX = CONFIG.world.width / 2;
  private lastDrop = -Infinity;

  private warn = 0; // 0..1 sınır çizgisi tehlikesi
  private overDelay = 0; // game over ekranı gecikmesi (sn)
  private attractTimer = 0.4;

  private now = 0;
  private slowMs = 0;
  private lastTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.soft = new SoftBody(this.physics, this.jellies);
    this.merge.onMerge = (e) => this.onMerge(e);

    this.renderer = new Renderer(canvas);
    this.ui = new UI(
      {
        onPlay: () => this.startGame(),
        onPause: () => this.pause(),
        onResume: () => this.resume(),
        onRestart: () => this.startGame(),
        onMenu: () => this.goMenu(),
        onToggleSound: () => {
          this.sfx.setMuted(!this.sfx.muted);
          return this.sfx.muted;
        },
        onClick: () => this.sfx.click(),
      },
      this.renderer,
    );
    this.ui.setMuted(this.sfx.muted);

    this.input = new InputManager(canvas, this.renderer.toWorldX, {
      onMove: (x) => {
        if (this.state === 'playing') this.setAim(x);
      },
      onRelease: (x) => {
        if (this.state !== 'playing') return;
        this.setAim(x);
        this.drop();
      },
    });
    void this.input;

    this.rollLevels();
    this.goMenu();

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    this.hookCapacitor();
  }

  /**
   * Capacitor (Android) entegrasyonu. Eklenti yoksa / tarayıcıdaysa hiçbir şey yapmaz.
   * Geri tuşu: oyunda duraklat, duraklatılmışta devam, game over'da menüye, menüde uygulamadan çık.
   */
  private hookCapacitor(): void {
    type AppPlugin = {
      addListener?: (ev: string, cb: (e: { isActive?: boolean }) => void) => unknown;
      exitApp?: () => void;
    };
    const app = (window as unknown as { Capacitor?: { Plugins?: { App?: AppPlugin } } }).Capacitor?.Plugins?.App;
    if (!app?.addListener) return;
    app.addListener('backButton', () => {
      if (this.ui.closeHow()) return;
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'gameover') this.goMenu();
      else app.exitApp?.();
    });
    app.addListener('appStateChange', (e) => {
      if (e.isActive === false && this.state === 'playing') this.pause();
    });
  }

  // ------------------------------------------------------------------ durum geçişleri

  private startGame(): void {
    this.jellies.clear();
    this.effects.clear();
    this.merge.reset();
    this.score = 0;
    this.shownScore = 0;
    this.bestAtStart = this.best;
    this.warn = 0;
    this.overDelay = 0;
    this.rollLevels();
    this.aimX = CONFIG.world.width / 2;
    this.setAim(this.aimX);
    this.lastDrop = this.now; // menü tıklamasının kazara jelly bırakmasını önler
    this.renderer.nextTheme(); // her oyun farklı rastgele arka plan
    this.state = 'playing';
    this.ui.setScore(0);
    this.ui.setBest(this.best);
    this.ui.showPlaying();
  }

  private goMenu(): void {
    this.jellies.clear();
    this.effects.clear();
    this.merge.reset();
    this.warn = 0;
    this.state = 'menu';
    this.attractTimer = 0.3;
    this.ui.showMenu(this.best);
  }

  private pause(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.ui.showPause();
  }

  private resume(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastDrop = this.now; // devam ederken kazara bırakma olmasın
    this.ui.hidePause();
  }

  private gameOver(): void {
    this.state = 'gameover';
    this.warn = 1;
    this.overDelay = 1.0;
    this.sfx.over();
  }

  // ------------------------------------------------------------------ oynanış

  /** Ağırlıklı rastgele seviye: küçükler sık, büyükler seyrek gelir. */
  private randomLevel(): number {
    const w = CONFIG.spawn.weights;
    let total = 0;
    for (const x of w) total += x;
    let r = Math.random() * total;
    for (let i = 0; i < w.length; i++) {
      r -= w[i];
      if (r < 0) return i;
    }
    return 0;
  }

  private rollLevels(): void {
    this.currentLevel = this.randomLevel();
    this.nextLevel = this.randomLevel();
    this.pushNext();
  }

  private pushNext(): void {
    this.ui.setNext(this.renderer.spriteFor(this.nextLevel), JELLY_TYPES[this.nextLevel].radius);
  }

  private setAim(x: number): void {
    const r = JELLY_TYPES[this.currentLevel].radius;
    const { left, right } = CONFIG.playfield;
    this.aimX = Math.min(right - r, Math.max(left + r, x));
  }

  private drop(): void {
    if (this.now - this.lastDrop < CONFIG.spawn.cooldownMs) return;
    const spawned = this.jellies.spawn(this.currentLevel, this.aimX, CONFIG.spawn.y);
    if (!spawned) return;
    this.lastDrop = this.now;
    this.sfx.drop();
    this.currentLevel = this.nextLevel;
    this.nextLevel = this.randomLevel();
    this.pushNext();
    this.setAim(this.aimX); // yeni yarıçapa göre sınırla
  }

  private onMerge(e: MergeEvent): void {
    const playing = this.state === 'playing';
    const t = JELLY_TYPES[e.level];
    const fx = this.effects;

    if (e.jelly) this.soft.pop(e.jelly);

    if (e.top) {
      fx.confetti(e.x, e.y, CONFETTI);
      fx.ring(e.x, e.y, 30, 190, '#ffd84a');
      if (playing) {
        this.addScore(CONFIG.game.topBonus);
        fx.popup(Math.min(CONFIG.playfield.right - 110, Math.max(CONFIG.playfield.left + 110, e.x)), e.y - 20, `${tr('superPop')} +${CONFIG.game.topBonus}`, '#e8a200', 32, 1.8);
        this.sfx.top();
      }
      return;
    }

    fx.burst(e.x, e.y, t.radius, [t.color, t.colorLight, '#ffffff'], 8 + e.level * 2);
    fx.ring(e.x, e.y, t.radius * 0.6, t.radius * 1.7, t.colorLight);

    if (!playing) return;
    const { left, right } = CONFIG.playfield;
    const px = Math.min(right - 70, Math.max(left + 70, e.x)); // yazılar kavanozdan taşmasın
    const mult = 1 + (e.combo - 1) * CONFIG.game.comboStep;
    const gain = Math.round(t.score * mult);
    this.addScore(gain);
    fx.popup(px, e.y, `+${gain}`, t.colorDark, 26 + Math.min(e.level, 8) * 2);
    if (e.combo >= 2) fx.popup(px, e.y - t.radius - 24, `${tr('combo')} ×${e.combo}!`, '#ff4f8f', 30 + Math.min(e.combo, 5) * 2, 1.2);
    this.sfx.merge(e.level, e.combo);
  }

  private addScore(n: number): void {
    this.score += n;
    if (this.score > this.best) {
      this.best = this.score; // rekor anında kaydedilir: sekme aniden kapansa bile kaybolmaz
      saveBest(this.best);
    }
  }

  // ------------------------------------------------------------------ güncelleme

  start(): void {
    requestAnimationFrame(this.frame);
  }

  private frame = (t: number): void => {
    const dtMs = this.lastTime ? Math.min(t - this.lastTime, 50) : CONFIG.physics.fixedStepMs;
    this.lastTime = t;
    this.now = t;
    const dt = dtMs / 1000;

    if (this.state !== 'paused') {
      this.physics.step(dtMs);
      this.updateJellies(dt);
      this.effects.update(dt);
      if (this.state === 'playing') this.checkGameOver(dt);
      else if (this.state === 'menu') this.attract(dt);
      else if (this.state === 'gameover' && this.overDelay > 0) {
        this.overDelay -= dt;
        if (this.overDelay <= 0) {
          const isNew = this.score > this.bestAtStart && this.score > 0;
          this.ui.showOver(this.score, this.best, isNew);
        }
      }
      this.updateScoreDisplay(dt);
    }

    this.watchPerformance(dtMs);
    this.render(t);
    requestAnimationFrame(this.frame);
  };

  /** Kare süresi uzun giderse (yavaş telefon) çözünürlüğü kademeli düşürür. */
  private watchPerformance(dtMs: number): void {
    if (document.hidden || this.state === 'paused') return;
    if (dtMs > 24) this.slowMs += dtMs;
    else this.slowMs = Math.max(0, this.slowMs - dtMs * 0.5);
    if (this.slowMs > 4000) {
      this.slowMs = 0;
      this.renderer.lowerQuality();
    }
  }

  private updateScoreDisplay(dt: number): void {
    if (this.shownScore !== this.score) {
      const diff = this.score - this.shownScore;
      this.shownScore += Math.max(1, Math.round(diff * Math.min(1, dt * 9)));
      if (this.shownScore > this.score) this.shownScore = this.score;
      this.ui.setScore(this.shownScore, true);
    }
    this.ui.setBest(Math.max(this.best, this.shownScore));
  }

  /** Jelly başına zamanlayıcılar: yaş, göz kırpma, sevinç, sallanan yüz. */
  private updateJellies(dt: number): void {
    for (const j of this.jellies.jellies) {
      j.age += dt;
      if (j.joy > 0) j.joy -= dt;
      j.blinkT -= dt;
      if (j.blinkT < 0) j.blinkT = 2.2 + Math.random() * 3.3;

      // yüz, hareketin gerisinde yaylanır
      const v = j.body.velocity;
      const tx = Math.max(-0.15, Math.min(0.15, -v.x * 0.012));
      const ty = Math.max(-0.15, Math.min(0.15, -v.y * 0.012));
      j.fvx += (110 * (tx - j.fx) - 9 * j.fvx) * dt;
      j.fvy += (110 * (ty - j.fy) - 9 * j.fvy) * dt;
      j.fx += j.fvx * dt;
      j.fy += j.fvy * dt;
    }
  }

  /** Doğduktan sonra (grace) kırmızı çizginin üstünde kalan jelly'ler süre biriktirir; dolunca oyun biter. */
  private checkGameOver(dt: number): void {
    const { graceSec, overSec } = CONFIG.game;
    const line = CONFIG.playfield.deadlineY;
    let worst = 0;
    for (const j of this.jellies.jellies) {
      const top = j.body.position.y - j.type.radius;
      if (j.age > graceSec && top < line) j.overTime += dt;
      else j.overTime = Math.max(0, j.overTime - dt * 1.5);
      if (j.overTime > worst) worst = j.overTime;
    }
    this.warn = Math.min(1, worst / overSec);
    if (worst >= overSec) this.gameOver();
  }

  /** Ana menü arkasında kendiliğinden jelly yağdırır. */
  private attract(dt: number): void {
    this.attractTimer -= dt;
    if (this.attractTimer > 0) return;
    this.attractTimer = 0.55 + Math.random() * 0.5;

    if (this.jellies.count > 15) {
      const old = this.jellies.jellies[0];
      const p = old.body.position;
      this.effects.burst(p.x, p.y, old.type.radius, [old.type.color, old.type.colorLight, '#fff'], 8);
      this.jellies.release(old);
    }
    const level = Math.min(this.randomLevel(), 3);
    const r = JELLY_TYPES[level].radius;
    const { left, right } = CONFIG.playfield;
    const x = left + r + Math.random() * (right - left - 2 * r);
    this.jellies.spawn(level, x, CONFIG.spawn.y);
  }

  // ------------------------------------------------------------------ çizim

  private render(t: number): void {
    const r = this.renderer;
    r.begin(t);
    const sad = this.state === 'gameover';
    for (const j of this.jellies.jellies) r.drawJelly(j, sad);
    if (this.state !== 'menu') r.drawDeadline(this.warn, t); // jelly'lerin üstünde: taşan jelly çizgiyle birlikte görünür

    if (this.state === 'playing' && this.now - this.lastDrop >= CONFIG.spawn.cooldownMs) {
      r.drawPreview(this.currentLevel, this.aimX, CONFIG.spawn.y, t);
    }
    this.effects.draw(r.ctx);
  }
}

