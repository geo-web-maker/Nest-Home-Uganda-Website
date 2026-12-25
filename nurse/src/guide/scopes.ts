/** Read the display-only scope claims from the current access token.
 * This is a UI filter, not an authorisation check. The API remains authoritative.
 */
export function scopesFromAccessToken(token: string): string[] {
  try {
    const payload = token.split('.')[1];
    if (!payload) return [];
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const decoded: unknown = JSON.parse(atob(base64));
    if (!decoded || typeof decoded !== 'object' || !('scopes' in decoded)) return [];
    const scopes = (decoded as { scopes?: unknown }).scopes;
    return Array.isArray(scopes) ? scopes.filter((scope): scope is string => typeof scope === 'string') : [];
  } catch {
    return [];
  }
}

export function hasGuideScopes(available: readonly string[], required: readonly string[]): boolean {
  return required.every((scope) => available.includes(scope));
}
