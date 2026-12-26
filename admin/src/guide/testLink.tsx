import { createRoot } from 'react-dom/client';
import { apiClient } from '@shared/lib/api/client';
import '@shared/design/tokens.css';
import '@shared/design/fonts.css';
import '@shared/design/global.css';
import '@shared/design/motion.css';
import { TestLinkPage } from '../shared/guide/TestLinkPage';
import { ADMIN_TOURS } from './tours';

const verify = (token: string) => apiClient.post<{ app: string; expires_at: number }>('/auth/guide-test-link', { token }, { retryOn401: false });

createRoot(document.getElementById('root')!).render(<TestLinkPage app="admin" tours={ADMIN_TOURS} verify={verify} />);
