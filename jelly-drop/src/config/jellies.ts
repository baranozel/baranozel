/**
 * Jelly türleri. Yeni obje eklemek = bu diziye bir satır eklemek.
 * Dizi sırası seviye sırasıdır; nextLevel son eleman için null.
 * Puan: bu seviyeye BİRLEŞEREK ulaşıldığında kazanılır (üçgen sayılar).
 */
export interface JellyType {
  id: number;
  name: string;
  radius: number;
  density: number; // mass = density * area (Matter hesaplar)
  score: number;
  color: string; // ana renk
  colorLight: string; // gradient açık ton
  colorDark: string; // gradient koyu ton / kontur
  rainbow?: boolean; // en üst seviye: gökkuşağı jelly
  nextLevel: number | null;
}

type Raw = Omit<JellyType, 'id' | 'nextLevel' | 'score' | 'density'>;

// Alan 360px genişliğinde: en küçük jelly (24) alanın ~%13'ü, en büyük (117) ~%65'i.
const RAW: Raw[] = [
  { name: 'Çilek',     radius: 24, color: '#ff6b9a', colorLight: '#ffc2d8', colorDark: '#e23f7b' },
  { name: 'Şeftali',   radius: 28, color: '#ffa07a', colorLight: '#ffd6c4', colorDark: '#ea7448' },
  { name: 'Limon',     radius: 32, color: '#ffd84a', colorLight: '#fff3a8', colorDark: '#e8b012' },
  { name: 'Kivi',      radius: 37, color: '#a8e24c', colorLight: '#dcf7a6', colorDark: '#78bb1f' },
  { name: 'Nane',      radius: 43, color: '#4fe0b4', colorLight: '#aaf5de', colorDark: '#1fb68a' },
  { name: 'Gökyüzü',   radius: 50, color: '#55c2ff', colorLight: '#b5e5ff', colorDark: '#2b95e0' },
  { name: 'Yabanmersini', radius: 57, color: '#7f86ff', colorLight: '#c0c4ff', colorDark: '#555ce2' },
  { name: 'Üzüm',      radius: 66, color: '#b378ff', colorLight: '#dcbcff', colorDark: '#8c48e2' },
  { name: 'Böğürtlen', radius: 76, color: '#ea52c8', colorLight: '#fab5ec', colorDark: '#bf2da0' },
  { name: 'Kiraz',     radius: 88, color: '#ff5a5a', colorLight: '#ffb0b0', colorDark: '#d93030' },
  { name: 'Karamel',   radius: 101, color: '#e9a35f', colorLight: '#f8d5ac', colorDark: '#bf7430' },
  { name: 'Gökkuşağı', radius: 117, color: '#fff3fb', colorLight: '#ffffff', colorDark: '#c79be6', rainbow: true },
];

export const JELLY_TYPES: JellyType[] = RAW.map((r, i) => ({
  ...r,
  id: i,
  density: 0.001,
  score: ((i + 1) * (i + 2)) / 2, // 1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66, 78
  nextLevel: i < RAW.length - 1 ? i + 1 : null,
}));
