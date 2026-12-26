import { createRoot } from 'react-dom/client';
import { apiRequest } from '../lib/api/client';
import '../styles.css';
import { TestLinkPage } from '../shared/guide/TestLinkPage';
import { NURSE_TOURS } from './tours';

const verify = (token: string) => apiRequest<{ app: string; expires_at: number }>('/auth/guide-test-link', { method: 'POST', body: JSON.stringify({ token }) });

createRoot(document.getElementById('root')!).render(<TestLinkPage app="nurse" tours={NURSE_TOURS} verify={verify} />);
