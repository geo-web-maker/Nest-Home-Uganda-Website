import { visibleNav, type AdminNavItem } from '../features/admin/nav';
import { hasScopes } from '../features/admin/auth/hasScopes';
import type { UserPublic } from '@shared/types';
import { ADMIN_GUIDE_ARTICLES, ADMIN_GUIDE_SCOPED_STEPS } from './copy';

export type AdminGuideTopic = {
  key: string;
  version: number;
  titleKey: string;
  path: string;
  group: AdminNavItem['group'];
  scopes: readonly string[];
  summary: string;
  steps: readonly string[];
  warning?: string;
};

export function adminGuideTopicsForUser(user: Pick<UserPublic, 'scopes' | 'is_superadmin'> | null): AdminGuideTopic[] {
  return visibleNav(user)
    .filter((item) => item.path !== '/guide' && Boolean(ADMIN_GUIDE_ARTICLES[item.path]))
    .map((item) => ({
      key: item.path,
      version: 1,
      titleKey: item.labelKey,
      path: item.path,
      group: item.group,
      scopes: item.scopes,
      ...(() => {
        const article = ADMIN_GUIDE_ARTICLES[item.path]!; // filtered above
        const extraSteps = (ADMIN_GUIDE_SCOPED_STEPS[item.path] ?? [])
          .filter((entry) => hasScopes(user, entry.scopes))
          .flatMap((entry) => entry.steps);
        return { ...article, steps: [...article.steps, ...extraSteps] };
      })(),
    }));
}
