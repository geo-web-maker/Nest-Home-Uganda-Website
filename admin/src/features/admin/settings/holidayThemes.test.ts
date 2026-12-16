import {
  hasProblem,
  newTheme,
  readThemes,
  scheduleProblem,
  uniqueId,
  withMode,
  type HolidayTheme,
} from './holidayThemes';

const base = (over: Partial<HolidayTheme>): HolidayTheme => ({
  id: 'a',
  name: 'A',
  mode: 'off',
  ...over,
});

describe('holiday themes helpers', () => {
  it('lets only one theme be On now', () => {
    const list = [base({ id: 'a', mode: 'on' }), base({ id: 'b' }), base({ id: 'c', mode: 'scheduled' })];
    const next = withMode(list, 'b', 'on');
    expect(next.map((item) => item.mode)).toEqual(['off', 'on', 'scheduled']);
  });
  it('does not touch other themes when switching one to scheduled or off', () => {
    const list = [base({ id: 'a', mode: 'on' }), base({ id: 'b' })];
    expect(withMode(list, 'b', 'scheduled').map((item) => item.mode)).toEqual(['on', 'scheduled']);
  });
  it('asks for both dates and a sensible order', () => {
    expect(scheduleProblem(base({ mode: 'scheduled', start: '2026-12-15' }))).toBe('dates');
    expect(scheduleProblem(base({ mode: 'scheduled', start: '2026-12-15', end: '2026-12-01' }))).toBe('order');
    expect(scheduleProblem(base({ mode: 'off' }))).toBeNull();
  });
  it('allows an end before the start when the theme repeats yearly (wraps over New Year)', () => {
    const wrap = base({ mode: 'scheduled', start: '2026-12-15', end: '2027-01-02', repeat_yearly: true });
    expect(scheduleProblem(wrap)).toBeNull();
    expect(scheduleProblem({ ...wrap, start: '2026-12-15', end: '2026-01-02' })).toBeNull();
    expect(hasProblem([wrap, base({ mode: 'scheduled' })])).toBe(true);
  });
  it('makes unique ids for custom themes', () => {
    const list = [base({ id: 'heroes-day' })];
    expect(uniqueId('Heroes Day', list)).toBe('heroes-day-2');
    const made = newTheme('  Founders Day ', list);
    expect(made).toMatchObject({ id: 'founders-day', name: 'Founders Day', mode: 'off' });
  });
  it('ignores a saved value that is not a list', () => {
    expect(readThemes(undefined)).toEqual([]);
    expect(readThemes([{ id: 'x', name: 'X' }, 5])).toHaveLength(1);
  });
});
