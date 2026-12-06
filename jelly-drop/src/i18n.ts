/** Basit çeviri sistemi: TR / EN. Seçim localStorage'da saklanır; yoksa tarayıcı diline bakılır. */
export type Lang = 'tr' | 'en';

const KEY = 'jellydrop.lang';

const DICT = {
  tr: {
    title: 'Jelly Drop',
    score: 'SKOR',
    best: '★ EN İYİ',
    next: 'SIRADAKİ',
    bestChip: '★ En İyi',
    play: 'Oyna',
    pause: 'Duraklat',
    howBtn: 'Nasıl oynanır',
    soundBtn: 'Ses',
    langBtn: 'Dil',
    paused: 'Duraklatıldı',
    resume: 'Devam Et',
    restart: 'Yeniden Başla',
    menu: 'Ana Menü',
    gameOver: 'Oyun Bitti!',
    newRecord: '🎉 Yeni Rekor!',
    playAgain: 'Tekrar Oyna',
    howTitle: 'Nasıl Oynanır?',
    how1: 'Ekrana dokun, sağa sola sürükle, bırak: jelly aşağı düşer.',
    how2: 'Aynı iki jelly birleşir ve bir üst boya geçer. Alttaki şeritte sırayı görebilirsin!',
    how3: 'Art arda birleşmeler <b>kombo</b> puanı kazandırır.',
    how4: "Jelly'ler kırmızı çizginin üstünde kalırsa oyun biter.",
    gotIt: 'Anladım',
    combo: 'KOMBO',
    superPop: 'SÜPER POP!',
    numLocale: 'tr-TR',
  },
  en: {
    title: 'Jelly Drop',
    score: 'SCORE',
    best: '★ BEST',
    next: 'NEXT',
    bestChip: '★ Best',
    play: 'Play',
    pause: 'Pause',
    howBtn: 'How to play',
    soundBtn: 'Sound',
    langBtn: 'Language',
    paused: 'Paused',
    resume: 'Resume',
    restart: 'Restart',
    menu: 'Main Menu',
    gameOver: 'Game Over!',
    newRecord: '🎉 New Record!',
    playAgain: 'Play Again',
    howTitle: 'How to Play',
    how1: 'Touch the screen, slide left or right, then release: the jelly drops.',
    how2: 'Two matching jellies merge into the next size up. The strip at the bottom shows the order!',
    how3: 'Back-to-back merges earn <b>combo</b> bonus points.',
    how4: "If jellies stay above the red line, it's game over.",
    gotIt: 'Got it',
    combo: 'COMBO',
    superPop: 'SUPER POP!',
    numLocale: 'en-US',
  },
} as const;

export type Key = keyof (typeof DICT)['tr'];

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'tr' || saved === 'en') return saved;
  } catch {
    /* yoksay */
  }
  return (navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

let lang: Lang = detect();

export const getLang = (): Lang => lang;

export function setLang(l: Lang): void {
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* yoksay */
  }
  document.documentElement.lang = l;
}

export const t = (k: Key): string => DICT[lang][k];

export const fmtNum = (n: number): string => n.toLocaleString(DICT[lang].numLocale);

/** HTML'deki data-i18n / data-i18n-html / data-i18n-aria özniteliklerini mevcut dille doldurur. */
export function applyDom(root: ParentNode = document): void {
  document.documentElement.lang = lang;
  document.title = t('title');
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as Key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml as Key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria as Key));
  });
}
