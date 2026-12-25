/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
export type DemoNavItem = { path: string; label: string; scopes: string[]; anyScopes?: string[] };

/** Fail-closed scope filter shared by the demo shell and its tour registry. */
export function visibleDemoNavigation(items: readonly DemoNavItem[], scopes: readonly string[]): DemoNavItem[] {
  return items.filter((item) => {
    if (!item.scopes.every((scope) => scopes.includes(scope))) return false;
    return !item.anyScopes?.length || item.anyScopes.some((scope) => scopes.includes(scope));
  });
}

/** Missing tour policy is denied; optional anyScopes supports existing app-specific alternatives. */
export function canUseDemoTour(
  key: string,
  scopes: readonly string[],
  requiredByTour: Record<string, string[]>,
  anyScopesByTour: Record<string, string[]> = {},
): boolean {
  if (!Object.hasOwn(requiredByTour, key)) return false;
  const required = requiredByTour[key] ?? [];
  if (!required.every((scope) => scopes.includes(scope))) return false;
  const any = anyScopesByTour[key] ?? [];
  return !any.length || any.some((scope) => scopes.includes(scope));
}
