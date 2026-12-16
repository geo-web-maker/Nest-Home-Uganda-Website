/** Shape and rules for holiday themes. Mirrors backend/app/modules/settings/seasonal.py. */
export type HolidayMode = 'off' | 'on' | 'scheduled';
export type HolidayDecor = 'none' | 'snow' | 'lights' | 'confetti' | 'hearts' | 'stars';
export type HolidayColours = { forest?: string; gold?: string; leaf?: string; mint?: string };
export type HolidayTheme = {
  id: string;
  name: string;
  mode: HolidayMode;
  start?: string;
  end?: string;
  repeat_yearly?: boolean;
  colours?: HolidayColours;
  banner?: string;
  decor?: HolidayDecor;
};

export const MAX_THEMES = 24;
export const MAX_BANNER = 140;
export const DECORS: HolidayDecor[] = ['none', 'snow', 'lights', 'confetti', 'hearts', 'stars'];
export const COLOUR_KEYS = ['forest', 'gold', 'leaf', 'mint'] as const;
export const BRAND_COLOURS: Required<HolidayColours> = {
  forest: '#0B2E2A',
  gold: '#F8991E',
  leaf: '#1F8A5B',
  mint: '#DFF0E6',
};

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return base || 'occasion';
}

/** A new id that is not used by any other theme. */
export function uniqueId(name: string, list: HolidayTheme[]): string {
  const taken = new Set(list.map((item) => item.id));
  const base = slugify(name);
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

export function newTheme(name: string, list: HolidayTheme[]): HolidayTheme {
  return {
    id: uniqueId(name, list),
    name: name.trim().slice(0, 60),
    mode: 'off',
    start: '',
    end: '',
    repeat_yearly: false,
    colours: { ...BRAND_COLOURS },
    banner: '',
    decor: 'none',
  };
}

/** Only one theme can be "On now". Turning one on sets every other "On now" theme back to Off. */
export function withMode(list: HolidayTheme[], id: string, mode: HolidayMode): HolidayTheme[] {
  return list.map((item) => {
    if (item.id === id) return { ...item, mode };
    return mode === 'on' && item.mode === 'on' ? { ...item, mode: 'off' as const } : item;
  });
}

/** The first problem with a scheduled theme, or null. Matches the backend's rules. */
export function scheduleProblem(item: HolidayTheme): 'dates' | 'order' | null {
  if (item.mode !== 'scheduled') return null;
  if (!item.start || !item.end) return 'dates';
  if (!item.repeat_yearly && item.end < item.start) return 'order';
  return null;
}

export function hasProblem(list: HolidayTheme[]): boolean {
  return list.some((item) => scheduleProblem(item) !== null);
}

/** Parse the saved setting defensively so a bad value never breaks the page. */
export function readThemes(value: unknown): HolidayTheme[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is HolidayTheme =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as HolidayTheme).id === 'string' &&
      typeof (item as HolidayTheme).name === 'string',
  );
}
