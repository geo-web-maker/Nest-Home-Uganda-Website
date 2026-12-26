import { useCallback, useState, type FormEvent } from 'react';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
import { Notice } from '@shared/components/dialogs/Notice';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { apiClient } from '@shared/lib/api/client';
import { friendlyError } from '../../../admin-native/connection';
import styles from './Diagnostics.module.css';

/** A one-hour link to practice only. A fresh authenticator code is needed for each link. */
export function TestLinkCard() {
  const [app, setApp] = useState<'admin' | 'nurse'>('admin');
  const [code, setCode] = useState('');
  const [link, setLink] = useState<{ url: string; expires_at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const dismiss = useCallback(() => setMessage(''), []);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setLink(null);
    try {
      setLink(await apiClient.post<{ url: string; expires_at: number }>('/admin/guide-checks/test-link', { app, code: code.trim() }));
    } catch (reason) {
      setMessage(friendlyError(reason, 'The test link was not created.'));
    } finally {
      setCode('');
      setBusy(false);
    }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied.');
    } catch {
      setMessage('Select the link and copy it.');
    }
  };

  return (
    <form className={styles.block} onSubmit={(event) => void create(event)}>
      <h3>Temporary test link</h3>
      <p className={styles.help}>Opens practice only, with made-up data and no sign-in, for 1 hour. Anyone with the link can use it, and it cannot be cancelled early.</p>
      <Field kind="select" label="App" value={app} onChange={(event) => setApp(event.target.value as 'admin' | 'nurse')}>
        <option value="admin">Admin</option>
        <option value="nurse">Nurse</option>
      </Field>
      <Field label="Authenticator code" value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" minLength={6} required requiredLabel="(required)" />
      <ButtonGroup flush>
        <Button type="submit" disabled={busy}>{busy ? 'Working…' : 'Create test link'}</Button>
      </ButtonGroup>
      {message ? <Notice floating onDismiss={dismiss} tone={message === 'Link copied.' ? 'success' : 'info'}>{message}</Notice> : null}
      {link ? (
        <>
          <Field label="Test link" readOnly value={link.url} onFocus={(event) => event.target.select()} />
          <p className={styles.help}>Expires at {new Date(link.expires_at * 1000).toLocaleTimeString()}.</p>
          <ButtonGroup flush>
            <Button variant="outline" type="button" onClick={() => void copy(link.url)}>Copy link</Button>
          </ButtonGroup>
        </>
      ) : null}
    </form>
  );
}
