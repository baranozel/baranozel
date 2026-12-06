/**
 * Merkezi ayarlar. Fizik hissini tune etmek için sadece bu dosyayı değiştir.
 * Tüm birimler "dünya koordinatı" (logical px) cinsindendir; canvas bunu ekrana ölçekler.
 */
export const CONFIG = {
  world: {
    width: 460, // mantıksal alan: 9:16'ya yakın; kavanoz telefon ekranını verimli doldursun (HUD / kavanoz / evrim şeridi)
    height: 810,
  },

  playfield: {
    left: 30,
    right: 430, // alan genişliği 400, yüksekliği 460: kareye yakın, kısa oyun
    top: 240, // kavanozun üst kenarı
    floor: 700,
    deadlineY: 300, // bu çizginin üstünde kalıcı jelly varsa game over
    wallThickness: 80,
  },

  physics: {
    gravityY: 1.8,
    friction: 0.12,
    frictionStatic: 0.4,
    restitution: 0.08, // düşük: jelly zıplamaz, "plop" yapar
    frictionAir: 0.012,
    positionIterations: 12, // yüksek: yığılmada sıkışma/içe geçme azalır
    velocityIterations: 8,
    constraintIterations: 4,
    sleepThreshold: 20, // adım; küçük = yığın daha çabuk uyur, titreme azalır
    fixedStepMs: 1000 / 60,
    maxSubSteps: 3, // yavaş cihazda spiral-of-death'i engeller
    sleeping: true,
  },

  spawn: {
    y: 175,
    cooldownMs: 450,
    // Rastgele gelen jelly'lerin seviye ağırlıkları (indeks = seviye). Uzunluk = en yüksek gelebilecek seviye + 1.
    weights: [32, 28, 20, 12, 8],
  },

  limits: {
    maxObjects: 220,
  },

  game: {
    /** Yeni oluşan / düşen jelly'nin çizgiyi geçmesine izin verilen süre (sn). */
    graceSec: 1.1,
    /** Çizginin üstünde bu kadar süre (sn) kalıcı jelly varsa oyun biter. */
    overSec: 2.0,
    /** Bu süre (sn) içinde art arda gelen birleşmeler kombo sayılır. */
    comboWindowSec: 1.4,
    /**
     * Birleşme mesafesi toleransı: iki jelly'nin merkez mesafesi (r1+r2)*(1+oran)+px'den küçükse
     * fiziksel çarpışma olmasa da birleşir. Görsel kontur (şişme/deformasyon) fiziksel daireden büyük
     * olduğu için "değiyor gibi görünen" jelly'ler de birleşsin diye.
     */
    mergeGapRatio: 0.07,
    mergeGapPx: 3,
    /** Kombo çarpanı: 1 + (kombo-1) * bu değer. */
    comboStep: 0.5,
    /** En büyük iki jelly birleşince verilen bonus. */
    topBonus: 250,
  },

  /**
   * Jelly deformasyonu (görsel soft-body). Hepsi "yarıçapın oranı" cinsindendir.
   * Önce stiffness / damping ile "sallanma" hissini, sonra maxBulge ile ezilme miktarını ayarla.
   */
  jelly: {
    points: 28, // kontur nokta sayısı (performans: jelly başına 28 nokta)
    stiffness: 220, // yay sertliği; yüksek = çabuk toparlanır
    damping: 5.5, // sönüm; düşük = daha uzun sallanır (jöle gibi)
    coupling: 110, // komşu noktalar arası bağ; dalga/titreşimin yayılmasını sağlar
    inflate: 0.05, // görsel yarıçap fiziksel yarıçaptan bu kadar büyük (temas yüzeyleri düz görünür)
    stretchSpeed: 40, // bu hızda (px/adım) maksimum uzama
    maxStretch: 0.2, // düşerken en fazla uzama
    kickScale: 0.28, // çarpma hızı -> sallanma gücü
    maxKick: 5.5,
    maxBulge: 0.3, // basınç altında yana genişleme üst sınırı
    baseBulge: 0.04, // temas halindeki minimum yayılma
    loadScale: 4, // üstteki yük, kendi kütlesinin kaç katında bulge %63'e ulaşır
    deformationStrength: 1, // tüm deformasyonun genel çarpanı
    nearGap: 8, // bu mesafedeki komşular için temas düzlemi hesaplanır (içe geçmeyi önler)
  },
} as const;
