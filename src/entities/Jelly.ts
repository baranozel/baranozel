import Matter from 'matter-js';
import { CONFIG } from '../config/config';
import type { JellyType } from '../config/jellies';

/** Kontur nokta sayısı ve önceden hesaplanmış açı tabloları (tüm jelly'ler paylaşır). */
export const POINTS: number = CONFIG.jelly.points;
export const COS = new Float32Array(POINTS);
export const SIN = new Float32Array(POINTS);
for (let i = 0; i < POINTS; i++) {
  const a = (i / POINTS) * Math.PI * 2;
  COS[i] = Math.cos(a);
  SIN[i] = Math.sin(a);
}

/** Bir jelly'nin aynı anda takip ettiği en fazla temas sayısı (altıgen dizilim + zemin + duvar). */
export const MAX_CONTACTS = 8;

/**
 * Jelly = sert dairesel Matter gövdesi (fizik) + yay-kontur modeli (görsel yumuşaklık).
 * Fizik hep sağlam kalır; "jöle" hissi konturun deformasyonundan gelir.
 */
export class Jelly {
  body: Matter.Body;
  type: JellyType;
  active = false; // havuzdan alınmış mı

  // Kontur deformasyonu: her nokta için yarıçap sapması (yarıçapın oranı), hızı ve hedefi
  readonly d = new Float32Array(POINTS);
  readonly v = new Float32Array(POINTS);
  readonly t = new Float32Array(POINTS);
  /** Renderer'ın kullandığı nihai kontur yarıçapları (px). */
  readonly outline = new Float32Array(POINTS);

  // Her adımda yeniden kurulan temas listesi
  contactCount = 0;
  readonly cAngle = new Float32Array(MAX_CONTACTS); // temas yönü (radyan, y aşağı)
  readonly cPlane = new Float32Array(MAX_CONTACTS); // merkezden temas düzlemine mesafe
  readonly cForce = new Float32Array(MAX_CONTACTS); // bu temasa binen yük (kütle birimi)
  readonly cTouch = new Uint8Array(MAX_CONTACTS); // 1: gerçekten temas, 0: yakın
  readonly cOther: (Jelly | null)[] = new Array<Jelly | null>(MAX_CONTACTS).fill(null);
  incoming = 0; // üstten gelen toplam yük

  // Oyun durumu
  age = 0; // doğduktan beri geçen süre (sn)
  overTime = 0; // çizginin üstünde kalınan birikmiş süre (sn)
  merging = false; // bu adımda birleşmeye alındı mı
  joy = 0; // birleşme sonrası sevinç süresi (sn)
  blinkT = 1 + Math.random() * 3; // sonraki göz kırpmaya kalan süre (sn)

  // Yüz ofseti (yarıçap oranı): hareketin gerisinde kalan yaylı "sallanan yüz"
  fx = 0;
  fy = 0;
  fvx = 0;
  fvy = 0;

  // Bir önceki adımın sonundaki hız (çarpma şiddeti hesabı için)
  prevVx = 0;
  prevVy = 0;

  constructor(type: JellyType, body: Matter.Body) {
    this.type = type;
    this.body = body;
    body.plugin = { jelly: this };
    this.reset();
  }

  reset(): void {
    this.d.fill(0);
    this.v.fill(0);
    this.t.fill(0);
    this.outline.fill(this.type.radius * (1 + CONFIG.jelly.inflate));
    this.contactCount = 0;
    this.incoming = 0;
    this.prevVx = 0;
    this.prevVy = 0;
    this.age = 0;
    this.overTime = 0;
    this.merging = false;
    this.joy = 0;
    this.blinkT = 1 + Math.random() * 3;
    this.fx = this.fy = this.fvx = this.fvy = 0;
  }
}
