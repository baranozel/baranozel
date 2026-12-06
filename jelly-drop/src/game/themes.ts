/**
 * Arka plan temaları. Her yeni oyunda sırayla farklı bir tema rastgele seçilir.
 * Tema sadece sabit arka plan katmanını (gradyan, desen, kavanoz rengi) etkiler; çalışma zamanı maliyeti yoktur
 * (arka plan tek seferde bir canvas'a çizilir).
 */
export type Pattern = 'dots' | 'sparkles' | 'stripes';

export interface Theme {
  id: string;
  /** Üst / orta / alt gradyan renkleri. */
  grad: [string, string, string];
  /** Yumuşak ışık lekeleri: [x oranı (dünya genişliği), y oranı (dünya yüksekliği), yarıçap, renk]. */
  blobs: [number, number, number, string][];
  pattern: Pattern;
  patternColor: string;
  /** Kavanoz ince kenar rengi. */
  accent: string;
  /** Kavanoz zemin parıltısı (rgb, alfa eklenir). */
  glow: string;
  /** Kavanoz gölgesi. */
  shadow: string;
  /** Tarayıcı / sistem çubuğu rengi. */
  meta: string;
}

export const THEMES: Theme[] = [
  {
    id: 'candy',
    grad: ['#ffd3e8', '#f1dcff', '#cfe4ff'],
    blobs: [
      [0.2, 0.17, 280, 'rgba(255,255,255,0.55)'],
      [0.9, 0.64, 300, 'rgba(255,240,170,0.28)'],
      [0.1, 0.88, 260, 'rgba(160,230,255,0.35)'],
    ],
    pattern: 'dots',
    patternColor: 'rgba(255,255,255,0.42)',
    accent: '#ffc4dd',
    glow: '255,190,225',
    shadow: 'rgba(170,110,210,0.38)',
    meta: '#ffd3e8',
  },
  {
    id: 'mint',
    grad: ['#c8f6e4', '#d6efff', '#e4d9ff'],
    blobs: [
      [0.8, 0.14, 290, 'rgba(255,255,255,0.6)'],
      [0.1, 0.55, 280, 'rgba(255,248,170,0.3)'],
      [0.85, 0.9, 260, 'rgba(255,190,225,0.32)'],
    ],
    pattern: 'sparkles',
    patternColor: 'rgba(255,255,255,0.65)',
    accent: '#9fe3cc',
    glow: '150,235,205',
    shadow: 'rgba(80,160,200,0.35)',
    meta: '#c8f6e4',
  },
  {
    id: 'sunset',
    grad: ['#ffe2bf', '#ffd0dc', '#e0d0ff'],
    blobs: [
      [0.25, 0.12, 300, 'rgba(255,255,255,0.5)'],
      [0.9, 0.5, 280, 'rgba(255,255,190,0.4)'],
      [0.15, 0.9, 270, 'rgba(255,150,190,0.3)'],
    ],
    pattern: 'stripes',
    patternColor: 'rgba(255,255,255,0.3)',
    accent: '#ffb89a',
    glow: '255,200,160',
    shadow: 'rgba(210,120,120,0.35)',
    meta: '#ffe2bf',
  },
];

/** `exclude` dışında rastgele bir tema indeksi (art arda aynı arka plan gelmesin). */
export function randomThemeIndex(exclude = -1): number {
  if (THEMES.length < 2) return 0;
  let i = Math.floor(Math.random() * THEMES.length);
  if (i === exclude) i = (i + 1 + Math.floor(Math.random() * (THEMES.length - 1))) % THEMES.length;
  return i;
}
