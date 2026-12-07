import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@shared/components/ui/Button';
import { Badge } from '@shared/components/ui/Badge';
import { Field } from '@shared/components/ui/Field';
import { apiClient } from '@shared/lib/api/client';
import { hasScopes } from '../auth/hasScopes';
import { useAuth } from '../auth/useAuth';
import styles from './Feedback.module.css';
import type { FormDetail, Invite } from './types';
import { invitesKey, useClientOptions, useInvites } from './useFeedback';

const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Africa/Kampala' });

/** Send the form to one client: a personal single-use link per client. */
export function FeedbackInvites({ form, canWrite }: { form: FormDetail; canWrite: boolean }) {
  const { t } = useTranslation('admin');
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canPickClient = hasScopes(user, ['clients:read']);
  const invites = useInvites(form.id);
  const clients = useClientOptions(canWrite && canPickClient);
  const [clientId, setClientId] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState(false);

  const siteBase = ((import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ?? '').replace(/\/+$/, '');
  const linkFor = (invite: Invite) => `${siteBase}/feedback/${form.slug}?t=${invite.token}`;

  const refresh = () => queryClient.invalidateQueries({ queryKey: invitesKey(form.id) });
  const create = useMutation({
    mutationFn: () => apiClient.post<Invite>(`/admin/feedback/${form.id}/invites`, { client_id: clientId }),
    onSuccess: async () => {
      setError(false);
      setClientId('');
      await refresh();
    },
    onError: () => setError(true),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/admin/feedback/${form.id}/invites/${id}`),
    onSuccess: refresh,
    onError: () => setError(true),
  });

  const copy = async (invite: Invite) => {
    try {
      await navigator.clipboard.writeText(linkFor(invite));
      setCopiedId(invite.id);
      window.setTimeout(() => setCopiedId(''), 2000);
    } catch {
      setCopiedId('');
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="fb-invites">
      <h2 id="fb-invites" className={styles.h2}>{t('feedback.invites.heading')}</h2>
      <p className={styles.muted}>
        {form.anonymous ? t('feedback.invites.helpAnonymous') : t('feedback.invites.helpNamed')}
      </p>

      {canWrite && (
        canPickClient ? (
          <div className={styles.addRow}>
            <Field
              kind="select"
              label={t('feedback.invites.client')}
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
            >
              <option value="">{t('feedback.invites.chooseClient')}</option>
              {clients.data?.map((c) => (
                <option key={c.id} value={c.id}>{c.display_name}</option>
              ))}
            </Field>
            <Button type="button" disabled={!clientId || create.isPending} onClick={() => create.mutate()}>
              {t('feedback.invites.create')}
            </Button>
          </div>
        ) : (
          <p className={styles.muted}>{t('feedback.invites.needClients')}</p>
        )
      )}
      {form.status !== 'open' && <p className={styles.muted}>{t('feedback.invites.notOpen')}</p>}
      {error && <p className={styles.bad} role="alert">{t('feedback.invites.error')}</p>}

      {invites.data && invites.data.length === 0 && <p className={styles.muted}>{t('feedback.invites.none')}</p>}
      <ul className={styles.responseList} aria-label={t('feedback.invites.listLabel')}>
        {invites.data?.map((invite) => (
          <li key={invite.id} className={styles.response}>
            <div className={styles.questionHead}>
              <strong>{invite.client_name}</strong>
              {invite.used_at ? (
                <Badge tone="default">{t('feedback.invites.answered', { date: when.format(new Date(invite.used_at)) })}</Badge>
              ) : (
                <Badge tone="new">{t('feedback.invites.waiting')}</Badge>
              )}
            </div>
            {!invite.used_at && (
              <>
                <p className={styles.link}><code>{linkFor(invite)}</code></p>
                <div className={styles.row}>
                  <Button type="button" variant="outline" size="compact" onClick={() => void copy(invite)}>
                    {copiedId === invite.id ? t('feedback.editor.copied') : t('feedback.editor.copy')}
                  </Button>
                  {canWrite && (
                    <Button type="button" variant="outline" size="compact" onClick={() => revoke.mutate(invite.id)}>
                      {t('feedback.invites.revoke')}
                    </Button>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
