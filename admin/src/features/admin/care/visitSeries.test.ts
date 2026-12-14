import { describe, expect, it } from 'vitest';
import { buildVisitOccurrences } from './visitSeries';

describe('buildVisitOccurrences', () => {
  it('keeps a single visit when repetition is off', () => {
    expect(buildVisitOccurrences('2026-12-14T09:00', '2026-12-14T10:30', 'none')).toEqual([
      { start: '2026-12-14T09:00', end: '2026-12-14T10:30' },
    ]);
  });

  it('creates daily visits through the inclusive end date', () => {
    const visits = buildVisitOccurrences('2026-12-14T09:00', '2026-12-14T10:00', 'daily', '2026-12-17');
    expect(visits.map((visit) => visit.start)).toEqual([
      '2026-12-14T09:00', '2026-12-15T09:00', '2026-12-16T09:00', '2026-12-17T09:00',
    ]);
    expect(visits.every((visit) => visit.end.endsWith('T10:00'))).toBe(true);
  });

  it('creates only the selected weekdays and preserves overnight duration', () => {
    const visits = buildVisitOccurrences('2026-12-14T22:00', '2026-12-15T01:00', 'weekly', '2026-12-28', [1, 3]);
    expect(visits.map((visit) => visit.start)).toEqual([
      '2026-12-14T22:00', '2026-12-16T22:00', '2026-12-21T22:00', '2026-12-23T22:00', '2026-12-28T22:00',
    ]);
    expect(visits.every((visit) => visit.end.endsWith('T01:00'))).toBe(true);
  });

  it('rejects a missing weekly weekday, reversed date range and excessive series', () => {
    expect(() => buildVisitOccurrences('2026-12-14T09:00', '2026-12-14T10:00', 'weekly', '2026-12-20', [])).toThrow(/weekday/);
    expect(() => buildVisitOccurrences('2026-12-14T09:00', '2026-12-14T10:00', 'daily', '2026-12-13')).toThrow(/before/);
    expect(() => buildVisitOccurrences('2026-12-14T09:00', '2026-12-14T10:00', 'daily', '2028-01-01')).toThrow(/at most/);
  });
});
