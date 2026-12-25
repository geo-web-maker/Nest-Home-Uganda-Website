import { describe, expect, it } from 'vitest';
import { adminGuideTopicsForUser } from './topics';

const user = (scopes: string[], is_superadmin = false) => ({ scopes, is_superadmin });

describe('admin guide topic registry', () => {
  it('uses the admin navigation scopes for a custom mix', () => {
    const topics = adminGuideTopicsForUser(user(['clients:read', 'billing:read']));
    expect(topics.map((topic) => topic.path)).toEqual(expect.arrayContaining(['/care/clients', '/billing', '/app-center']));
  });

  it('does not show write guidance to a read-only user', () => {
    const topics = adminGuideTopicsForUser(user(['clients:read', 'billing:read', 'users:read', 'content:read']));
    expect(topics.some((topic) => topic.path === '/care/clients')).toBe(true);
    expect(topics.find((topic) => topic.path === '/care/clients')?.steps.join(' ')).not.toMatch(/edit|delete|deactivate/i);
    expect(topics.find((topic) => topic.path === '/billing')?.steps.join(' ')).not.toMatch(/save draft|issue and lock|void/i);
    expect(topics.find((topic) => topic.path === '/users')?.steps.join(' ')).not.toMatch(/invite user|deactivating/i);
    expect(topics.find((topic) => topic.path === '/content')?.steps.join(' ')).not.toMatch(/publish/i);
  });

  it('adds each write instruction only when its exact scope is present', () => {
    const billingWriter = adminGuideTopicsForUser(user(['billing:read', 'billing:write'])).find((topic) => topic.path === '/billing');
    expect(billingWriter?.steps.join(' ')).toMatch(/Save draft/);
    expect(billingWriter?.steps.join(' ')).not.toMatch(/Use Void/);
    const billingVoider = adminGuideTopicsForUser(user(['billing:read', 'billing:void'])).find((topic) => topic.path === '/billing');
    expect(billingVoider?.steps.join(' ')).toMatch(/Use Void/);
    expect(billingVoider?.steps.join(' ')).not.toMatch(/Save draft/);
    const publisher = adminGuideTopicsForUser(user(['content:read', 'content:publish'])).find((topic) => topic.path === '/content');
    expect(publisher?.steps.join(' ')).toMatch(/Use Publish/);
    expect(publisher?.steps.join(' ')).not.toMatch(/Edit the draft/);
  });

  it('uses visibleNav rules for superadmins and the settings exception', () => {
    const superadmin = adminGuideTopicsForUser(user([], true));
    expect(superadmin.some((topic) => topic.path === '/care/data-requests')).toBe(true);
    const systemManager = adminGuideTopicsForUser(user(['system:manage']));
    expect(systemManager.some((topic) => topic.path === '/settings')).toBe(true);
    expect(systemManager.some((topic) => topic.path === '/cross-app-auth')).toBe(false);
  });

  it('includes explicit warnings for destructive and public actions', () => {
    const topics = adminGuideTopicsForUser(user([], true));
    for (const path of ['/billing', '/users', '/content', '/care/data-retention', '/backups', '/care/data-requests']) {
      expect(topics.find((topic) => topic.path === path)?.warning).toBeTruthy();
    }
  });

  it('assigns stable topic versions for future host-owned progress', () => {
    expect(adminGuideTopicsForUser(user([], true)).every((topic) => topic.version === 1)).toBe(true);
  });

  it('shows only the unscoped screens when an account has no navigation scopes', () => {
    // App Center needs no scope, so it stays visible in the navigation and in the Guide.
    expect(adminGuideTopicsForUser(user([])).map((topic) => topic.path)).toEqual(['/app-center']);
  });

  it('excludes the Guide route itself from the topic list', () => {
    expect(adminGuideTopicsForUser(user([], true)).some((topic) => topic.path === '/guide')).toBe(false);
  });
});
