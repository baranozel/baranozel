import { loadMuted, saveMuted } from './Storage';

const PENTA = [0, 2, 4, 7, 9]; // pentatonik: üst üste çalan sesler hep uyumlu
const noteFreq = (level: number): number => 262 * Math.pow(2, (PENTA[level % 5] + 12 * Math.floor(level / 5)) / 12);

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
  delay?: number;
}

/** WebAudio ile üretilen küçük, tatlı sesler (dosya yok). İlk kullanıcı jestinde başlar. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = loadMuted();

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    saveMuted(m);
  }

  private tone(freq: number, dur: number, o: ToneOpts = {}): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t0 + dur * 0.6);
    const peak = o.gain ?? 0.4;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  click(): void {
    this.tone(640, 0.07, { gain: 0.25, slideTo: 880 });
  }

  drop(): void {
    this.tone(240, 0.12, { gain: 0.3, slideTo: 110 });
  }

  merge(level: number, combo: number): void {
    const f = noteFreq(level);
    this.tone(f * 0.8, 0.2, { gain: 0.45, slideTo: f * 1.25 });
    this.tone(f * 2, 0.14, { gain: 0.12, type: 'triangle' });
    for (let c = 1; c < Math.min(combo, 4); c++) {
      this.tone(f * Math.pow(2, (c * 4) / 12) * 1.25, 0.16, { gain: 0.25, delay: c * 0.07, type: 'triangle' });
    }
  }

  top(): void {
    [0, 4, 7, 12, 16].forEach((s, i) => this.tone(523 * Math.pow(2, s / 12), 0.25, { gain: 0.35, delay: i * 0.08, type: 'triangle' }));
  }

  over(): void {
    [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, { gain: 0.35, delay: i * 0.2, type: 'triangle' }));
  }
}
