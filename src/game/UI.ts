import { CONFIG } from '../config/config';
import { JELLY_TYPES } from '../config/jellies';
import { applyDom, fmtNum, getLang, setLang } from '../i18n';
import { makeSprite, type Expr } from './Sprites';
import type { Renderer } from './Renderer';

export interface UIHandlers {
  onPlay(): void;
  onPause(): void;
  onResume(): void;
  onRestart(): void;
  onMenu(): void;
  /** Yeni sessiz durumunu döndürür. */
  onToggleSound(): boolean;
  onClick(): void;
}

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} bulunamadı`);
  return el as T;
};

/** Sayıyı ham değeriyle (data-n) saklar; dil değişince yeniden biçimlenir. */
const setNum = (el: HTMLElement, n: number): void => {
  el.dataset.n = String(n);
  el.textContent = fmtNum(n);
};

/**
 * DOM arayüz katmanı. Dünya koordinatlarıyla (540x1040) aynı şekilde ölçeklenir,
 * böylece canvas'taki öğelerle birebir hizalı kalır.
 */
export class UI {
  private root = $('ui');
  private hud = $('hud');
  private screens: Record<'menu' | 'pause' | 'over' | 'how', HTMLElement> = {
    menu: $('menu'),
    pause: $('pause'),
    over: $('over'),
    how: $('how'),
  };
  private scoreEl = $('score');
  private bestEl = $('best');
  private nextCanvas = $<HTMLCanvasElement>('next');
  private shownScore = -1;

  constructor(
    private h: UIHandlers,
    renderer: Renderer,
  ) {
    this.root.style.width = `${CONFIG.world.width}px`;
    this.root.style.height = `${CONFIG.world.height}px`;
    renderer.setLayoutListener((s, ox, oy) => {
      this.root.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
    });

    applyDom();
    this.buildLogo();
    this.buildMascots();

    const on = (id: string, fn: () => void): void => {
      $(id).addEventListener('click', () => {
        this.h.onClick();
        fn();
      });
    };
    on('btnPlay', () => this.h.onPlay());
    on('btnPause', () => this.h.onPause());
    on('btnResume', () => this.h.onResume());
    on('btnRestartP', () => this.h.onRestart());
    on('btnMenuP', () => this.h.onMenu());
    on('btnAgain', () => this.h.onRestart());
    on('btnMenuO', () => this.h.onMenu());
    on('btnHow', () => this.show('how'));
    on('btnHowOk', () => this.hide('how'));
    this.updateLangButton();
    $('btnLang').addEventListener('click', () => {
      setLang(getLang() === 'tr' ? 'en' : 'tr');
      applyDom();
      this.updateLangButton();
      document.querySelectorAll<HTMLElement>('[data-n]').forEach((el) => setNum(el, Number(el.dataset.n)));
      this.h.onClick();
    });
    $('btnSound').addEventListener('click', () => {
      const muted = this.h.onToggleSound();
      this.setMuted(muted);
      if (!muted) this.h.onClick();
    });
  }

  // ------------------------------------------------------------------ kurulum

  private buildLogo(): void {
    const rows: [string, number][] = [
      ['Jelly', 0],
      ['Drop', 5],
    ];
    rows.forEach(([word, offset], r) => {
      const row = $(`logo${r + 1}`);
      row.textContent = '';
      [...word].forEach((ch, i) => {
        const t = JELLY_TYPES[offset + i];
        const s = document.createElement('span');
        s.textContent = ch;
        s.style.setProperty('--c', t.color);
        s.style.setProperty('--d', t.colorDark);
        s.style.setProperty('--i', String(i + r * 5));
        row.appendChild(s);
      });
    });
  }

  private buildMascots(): void {
    this.drawMascot($('mascotPause') as HTMLCanvasElement, 5, 'happy');
    this.drawMascot($('mascotOver') as HTMLCanvasElement, 0, 'sad');
  }

  private drawMascot(c: HTMLCanvasElement, level: number, expr: Expr): void {
    const s = makeSprite(JELLY_TYPES[level], 44, 2.5, expr);
    c.width = s.width;
    c.height = s.height;
    c.getContext('2d')!.drawImage(s, 0, 0);
  }

  // ------------------------------------------------------------------ gösterim

  private veil = $('veil');

  private show(name: keyof UI['screens']): void {
    this.screens[name].classList.add('show');
    this.syncVeil();
  }

  private hide(name: keyof UI['screens']): void {
    this.screens[name].classList.remove('show');
    this.syncVeil();
  }

  /** Perde, perdeli (scrim) ekranlardan biri açıkken görünür. */
  private syncVeil(): void {
    const any = (['pause', 'over', 'how'] as const).some((k) => this.screens[k].classList.contains('show'));
    this.veil.classList.toggle('on', any);
  }

  private hideAll(): void {
    (Object.keys(this.screens) as (keyof UI['screens'])[]).forEach((k) => this.hide(k));
  }

  /** Nasıl oynanır açıksa kapatır (Android geri tuşu için). */
  closeHow(): boolean {
    if (!this.screens.how.classList.contains('show')) return false;
    this.hide('how');
    return true;
  }

  showMenu(best: number): void {
    this.hideAll();
    this.hud.classList.add('hidden');
    setNum($('menuBest'), best);
    this.show('menu');
  }

  showPlaying(): void {
    this.hideAll();
    this.hud.classList.remove('hidden');
  }

  showPause(): void {
    this.show('pause');
  }

  hidePause(): void {
    this.hide('pause');
  }

  showOver(score: number, best: number, isNew: boolean): void {
    setNum($('overScore'), score);
    setNum($('overBest'), Math.max(best, score));
    $('newBest').classList.toggle('on', isNew);
    this.show('over');
  }

  // ------------------------------------------------------------------ HUD

  setScore(n: number, bump = false): void {
    if (n === this.shownScore) return;
    this.shownScore = n;
    setNum(this.scoreEl, n);
    this.scoreEl.classList.toggle('long', n >= 100000);
    if (bump) {
      this.scoreEl.classList.remove('bump');
      void this.scoreEl.offsetWidth; // animasyonu yeniden başlat
      this.scoreEl.classList.add('bump');
    }
  }

  setBest(n: number): void {
    setNum(this.bestEl, n);
    this.bestEl.classList.toggle('long', n >= 100000);
  }

  setNext(sprite: HTMLCanvasElement, radius: number): void {
    const c = this.nextCanvas;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    const k = Math.min(1, 22 / radius);
    const w = sprite.width * k;
    const h = sprite.height * k;
    g.drawImage(sprite, (c.width - w) / 2, (c.height - h) / 2, w, h);
  }

  private updateLangButton(): void {
    $('btnLang').textContent = getLang().toUpperCase();
  }

  setMuted(m: boolean): void {
    $('btnSound').textContent = m ? '🔇' : '🔊';
    $('btnSound').classList.toggle('off', m);
  }
}
