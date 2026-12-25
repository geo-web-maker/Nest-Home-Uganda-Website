/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { describe, expect, it } from 'vitest';
import { canUseDemoTour, visibleDemoNavigation } from '../access';
import type { DemoNavItem } from '../access';

const nav: DemoNavItem[] = [
  { path: '/', label: 'Dashboard', scopes: ['dashboard:view'] },
  { path: '/mail', label: 'Mail', scopes: ['mail:use'] },
  { path: '/settings', label: 'Settings', scopes: [], anyScopes: ['settings:read', 'system:manage'] },
  { path: '/app-center', label: 'App Center', scopes: [] },
];

describe('demo access filtering', () => {
  it('hides navigation without the required scope', () => {
    expect(visibleDemoNavigation(nav, ['dashboard:view']).map((item) => item.path)).toEqual(['/', '/app-center']);
  });

  it('supports scope alternatives without widening access to other screens', () => {
    expect(visibleDemoNavigation(nav, ['system:manage']).map((item) => item.path)).toEqual(['/settings', '/app-center']);
  });

  it('denies tours with missing policy or missing required scope', () => {
    const required = { today: ['field:use'], mail: ['field:use', 'mail:use'], dashboard: [] };
    expect(canUseDemoTour('not-registered', ['field:use'], required)).toBe(false);
    expect(canUseDemoTour('mail', ['field:use'], required)).toBe(false);
    expect(canUseDemoTour('today', ['field:use'], required)).toBe(true);
  });

  it('supports a scoped alternative for the settings tour', () => {
    expect(canUseDemoTour('/settings', ['system:manage'], { '/settings': [] }, { '/settings': ['settings:read', 'system:manage'] })).toBe(true);
    expect(canUseDemoTour('/settings', ['dashboard:view'], { '/settings': [] }, { '/settings': ['settings:read', 'system:manage'] })).toBe(false);
  });
});
