import { describe, expect, it } from 'vitest';
import { hasGuideScopes, scopesFromAccessToken } from './scopes';

const token = (claims: unknown) => `header.${btoa(JSON.stringify(claims)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}.signature`;

describe('guide scope filtering', () => {
  it('reads scopes from the current access token', () => {
    expect(scopesFromAccessToken(token({ scopes: ['field:use', 'mail:use'] }))).toEqual(['field:use', 'mail:use']);
  });

  it('fails closed for malformed or incomplete tokens', () => {
    expect(scopesFromAccessToken('broken')).toEqual([]);
    expect(scopesFromAccessToken(token({ scopes: 'field:use' }))).toEqual([]);
  });

  it('requires every scope before showing a topic and fails closed with no scopes', () => {
    expect(hasGuideScopes(['field:use', 'mail:use'], ['field:use'])).toBe(true);
    expect(hasGuideScopes(['field:use'], ['field:use', 'sos:send'])).toBe(false);
    expect(hasGuideScopes([], [])).toBe(true);
  });
});
