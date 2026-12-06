/** localStorage sarmalayıcı: gizli sekme / kapalı depolama durumunda hata vermez. */
const KEY_BEST = 'jellydrop.best';
const KEY_MUTED = 'jellydrop.muted';

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function set(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* yoksay */
  }
}

export function loadBest(): number {
  const n = Number(get(KEY_BEST));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function saveBest(n: number): void {
  set(KEY_BEST, String(Math.floor(n)));
}

export function loadMuted(): boolean {
  return get(KEY_MUTED) === '1';
}

export function saveMuted(m: boolean): void {
  set(KEY_MUTED, m ? '1' : '0');
}
