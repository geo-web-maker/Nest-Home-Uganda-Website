import { describe, expect, it } from 'vitest';
import { NURSE_TOURS } from './tours';

describe('nurse guide tours', () => {
  it('has unique keys, bounded steps and real route paths', () => {
    expect(new Set(NURSE_TOURS.map((tour) => tour.key)).size).toBe(NURSE_TOURS.length);
    for (const tour of NURSE_TOURS) {
      expect(tour.path.startsWith('/')).toBe(true);
      expect(tour.steps.length).toBeGreaterThanOrEqual(3);
      expect(tour.steps.length).toBeLessThanOrEqual(8);
      for (const step of tour.steps) expect(step.title && step.body).toBeTruthy();
    }
  });

  it('covers every required nurse guide topic', () => {
    expect(NURSE_TOURS.map((tour) => tour.key).sort()).toEqual([
      'active-visit', 'care-forms', 'device-help', 'documents', 'history', 'mail', 'notes-photos', 'offline', 'profile', 'safety', 'timesheets', 'today', 'visit-details',
    ].sort());
  });

  it('requires the correct scopes for mail and SOS topics', () => {
    expect(NURSE_TOURS.find((tour) => tour.key === 'mail')?.scopes).toContain('mail:use');
    expect(NURSE_TOURS.find((tour) => tour.key === 'safety')?.scopes).toContain('sos:send');
  });

  it('includes a list, a record and an action in visit workflows', () => {
    const today = NURSE_TOURS.find((tour) => tour.key === 'today');
    const visit = NURSE_TOURS.find((tour) => tour.key === 'visit-details');
    expect(today?.steps.some((step) => step.anchor === 'today.visits')).toBe(true);
    expect(today?.steps.some((step) => step.anchor === 'visit.open')).toBe(true);
    expect(visit?.steps.some((step) => step.anchor === 'visit.arrive')).toBe(true);
    const history = NURSE_TOURS.find((tour) => tour.key === 'history');
    expect(history?.steps.some((step) => step.anchor === 'history.close')).toBe(true);
  });

  it('closes the document before pointing at Refresh', () => {
    const anchors = NURSE_TOURS.find((tour) => tour.key === 'documents')?.steps.map((step) => step.anchor);
    expect(anchors).toEqual(['documents.list', 'documents.record', 'documents.close', 'documents.refresh']);
  });
});
