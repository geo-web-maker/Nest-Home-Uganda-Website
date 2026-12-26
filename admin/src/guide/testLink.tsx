import { createRoot } from 'react-dom/client';
import { apiClient } from '@shared/lib/api/client';
import '@shared/design/tokens.css';
import '@shared/design/fonts.css';
import '@shared/design/global.css';
import '@shared/design/motion.css';
import { TestLinkPage } from '../shared/guide/TestLinkPage';
import i18n from '@shared/lib/i18n';
import { ADMIN_NAV } from '../features/admin/nav';
import { ADMIN_TOURS } from './tours';

const tours = ADMIN_TOURS.map((tour) => {
  const nav = ADMIN_NAV.find((entry) => entry.path === tour.key);
  return { ...tour, label: nav ? i18n.t(`admin:nav.${nav.labelKey}`) : undefined, group: tour.key.startsWith('/care') ? 'Care' : 'Site and system' };
});

const verify = (token: string) => apiClient.post<{ app: string; expires_at: number }>('/auth/guide-test-link', { token }, { retryOn401: false });

createRoot(document.getElementById('root')!).render(<TestLinkPage app="admin" tours={tours} verify={verify} />);
