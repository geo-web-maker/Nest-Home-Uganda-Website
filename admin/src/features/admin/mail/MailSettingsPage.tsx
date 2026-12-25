import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fieldProblems } from '../../../admin-native/connection';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
import { Modal } from '@shared/components/dialogs/Modal';
import { Notice } from '@shared/components/dialogs/Notice';
import { PageHeader } from '../../../components/admin/PageHeader';
import { SectionHeader } from '@shared/components/dialogs/SectionHeader';
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { Field } from '@shared/components/ui/Field';
import { apiClient } from '@shared/lib/api/client';
import { MailboxAdminSection } from './MailboxAdminSection';
import { coerceSettingValue, displayValue, type MailSetting } from './settings';
import styles from './MailPage.module.css';

type Usage = {
  today: number;
  month: number;
  queue: { queued: number; deferred: number; failed: number };
  top_mailboxes: { local_part: string; sent: number }[];
};
type Message = { tone: 'success' | 'error'; text: string };

const PUSH_SETUP_KEYS = new Set([
  'mail.push_enabled',
  'mail.push_vapid_public',
  'mail.push_vapid_private',
  'mail.push_subject',
  'mail.push_show_preview',
]);

export function MailSettingsPage() {
  const { t } = useTranslation('admin');
  const client = useQueryClient();
  const [edits, setEdits] = useState<Record<string, string | boolean>>({});
  const [message, setMessage] = useState<Message | null>(null);
  const [preview, setPreview] = useState<{ count: number; sample: string[] } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reprocessPreview, setReprocessPreview] = useState<number | null>(null);
  const [reprocessConfirming, setReprocessConfirming] = useState(false);

  const settings = useQuery({
    queryKey: ['mail', 'settings'],
    queryFn: () => apiClient.get<{ items: MailSetting[] }>('/mail/settings'),
    retry: false,
  });
  const usage = useQuery({
    queryKey: ['mail', 'usage'],
    queryFn: () => apiClient.get<Usage>('/mail/usage'),
    retry: false,
  });
  const items = settings.data?.items ?? [];

  // Start each input from the stored value whenever the list is (re)loaded.
  useEffect(() => {
    setEdits(
      Object.fromEntries(
        items
          .filter((item) => !item.is_secret)
          .map((item) => [item.key, item.type === 'boolean' ? Boolean(item.value) : displayValue(item.type, item.value)]),
      ),
    );
  }, [settings.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (text: string) => setMessage({ tone: 'error', text });
  const ok = (text: string) => setMessage({ tone: 'success', text });
  const reload = () => client.invalidateQueries({ queryKey: ['mail'] });

  const save = useMutation({
    mutationFn: (input: { values: Record<string, unknown> }) => apiClient.patch('/mail/settings', input),
    onSuccess: async (_result, input) => {
      const secretKeys = new Set(items.filter((item) => item.is_secret).map((item) => item.key));
      setEdits((current) => Object.fromEntries(
        Object.entries(current).map(([key, value]) => [key, secretKeys.has(key) && key in input.values ? '' : value]),
      ));
      ok(t('mailSettings.saved'));
      await reload();
    },
    onError: (error) => fail(fieldProblems(error) ?? t('mailSettings.saveError')),
  });
  const reset = useMutation({
    mutationFn: (key: string) => apiClient.post(`/mail/settings/${encodeURIComponent(key)}/reset`),
    onSuccess: async () => {
      ok(t('mailSettings.reset'));
      await reload();
    },
    onError: (error) => fail(fieldProblems(error) ?? t('mailSettings.saveError')),
  });
  const backfillPreview = useMutation({
    mutationFn: () => apiClient.post<{ count: number; sample: string[] }>('/mail/backfill/preview', {}),
    onSuccess: setPreview,
    onError: () => fail(t('mailSettings.backfillError')),
  });
  const backfillRun = useMutation({
    mutationFn: () => apiClient.post<{ created: number; skipped: unknown[] }>('/mail/backfill/run', {}),
    onSuccess: async (result) => {
      setConfirming(false);
      setPreview(null);
      ok(t('mailSettings.backfillDone', { count: result.created, skipped: result.skipped.length }));
      await reload();
    },
    onError: () => {
      setConfirming(false);
      fail(t('mailSettings.backfillError'));
    },
  });
  const reprocessCheck = useMutation({
    mutationFn: () => apiClient.post<{ count: number }>('/mail/maintenance/reprocess/preview', {}),
    onSuccess: (result) => setReprocessPreview(result.count),
    onError: () => fail(t('mailSettings.reprocessError')),
  });
  const reprocessRun = useMutation({
    mutationFn: () => apiClient.post<{ processed: number; skipped: number }>('/mail/maintenance/reprocess/run', { limit: 50 }),
    onSuccess: async (result) => {
      setReprocessConfirming(false);
      setReprocessPreview(null);
      ok(t('mailSettings.reprocessDone', { processed: result.processed, skipped: result.skipped }));
      await reload();
    },
    onError: () => {
      setReprocessConfirming(false);
      fail(t('mailSettings.reprocessError'));
    },
  });

  const groups = [...new Set(items.map((item) => item.group))];
  const firstGuideSettingKey = items.find((item) => !PUSH_SETUP_KEYS.has(item.key))?.key;
  const setEdit = (key: string, value: string | boolean) => setEdits((current) => ({ ...current, [key]: value }));
  const isChanged = (item: MailSetting) => {
    const raw = edits[item.key];
    if (item.is_secret) return typeof raw === 'string' && raw.trim().length > 0;
    if (raw === undefined) return false;
    const current = coerceSettingValue(item.type, raw);
    const original = item.value ?? item.default;
    return JSON.stringify(current) !== JSON.stringify(original);
  };
  const saveGroup = (groupItems: MailSetting[]) => {
    const changedItems = groupItems.filter(isChanged);
    if (changedItems.length === 0) return;
    const values: Record<string, unknown> = {};
    for (const item of changedItems) {
      const value = coerceSettingValue(item.type, edits[item.key] ?? '');
      if (value === undefined) return fail(t('mailSettings.saveError'));
      values[item.key] = value;
    }
    save.mutate({ values });
  };
  const changedCount = (groupItems: MailSetting[]) => groupItems.filter(isChanged).length;

  const publicPushKey = String(items.find((item) => item.key === 'mail.push_vapid_public')?.value ?? '').trim();
  const privatePushKeyIsSet = Boolean(items.find((item) => item.key === 'mail.push_vapid_private')?.is_set);
  const pushContact = String(items.find((item) => item.key === 'mail.push_subject')?.value ?? '').trim();
  const pushSetupReady = Boolean(publicPushKey && privatePushKeyIsSet && pushContact);

  const control = (item: MailSetting) => {
    const edit = edits[item.key];
    if (item.is_secret) {
      return (
        <Field
          type="password"
          label={item.label}
          value={typeof edit === 'string' ? edit : ''}
          placeholder={item.is_set ? t('mailSettings.secretSet') : t('mailSettings.secretUnset')}
          onChange={(event) => setEdit(item.key, event.target.value)}
          autoComplete="new-password"
        />
      );
    }
    if (item.type === 'boolean') {
      const setupLock = item.key === 'mail.push_enabled' && !pushSetupReady && !edit;
      return <Checkbox label={item.label} checked={Boolean(edit)} disabled={setupLock} onChange={(event) => setEdit(item.key, event.target.checked)} />;
    }
    if (item.choices) {
      return (
        <Field kind="select" label={item.label} value={String(edit ?? '')} onChange={(event) => setEdit(item.key, event.target.value)}>
          {item.choices.map((choice) => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </Field>
      );
    }
    const numeric = item.type === 'integer' || item.type === 'number';
    return (
      <Field
        type={numeric ? 'number' : 'text'}
        label={item.label}
        value={String(edit ?? '')}
        min={item.minimum}
        max={item.maximum}
        onChange={(event) => setEdit(item.key, event.target.value)}
      />
    );
  };

  return (
    <section aria-label={t('mailSettings.title')}>
      <PageHeader
        title={t('mailSettings.title')}
        actions={
          <Button variant="outline" onClick={() => void reload()}>
            {t('mailSettings.refresh')}
          </Button>
        }
      />
      {settings.isError ? <Notice tone="info">{t('mailSettings.needsTotp')}</Notice> : null}
      {message ? <Notice tone={message.tone} floating onDismiss={() => setMessage(null)}>{message.text}</Notice> : null}

      <div className={styles.settingsStack} data-guide="admin.list">
        <MailboxAdminSection />

        {groups.map((group) => {
          const groupItems = items.filter((item) => item.group === group);
          const pushItems = groupItems.filter((item) => PUSH_SETUP_KEYS.has(item.key));
          const regularItems = groupItems.filter((item) => !PUSH_SETUP_KEYS.has(item.key));
          return (
            <Fragment key={group}>
              {regularItems.length > 0 ? (
                <section className={styles.panel} aria-label={group}>
                  <SectionHeader
                    title={group}
                    actions={changedCount(regularItems) > 0 ? (
                      <Button data-guide={regularItems.some((item) => item.key === firstGuideSettingKey) ? 'admin.dialogAction' : undefined} disabled={save.isPending} onClick={() => saveGroup(regularItems)}>
                        {t('mailSettings.save')} ({changedCount(regularItems)})
                      </Button>
                    ) : undefined}
                  />
                  {regularItems.map((item) => (
                    <div className={styles.settingRow} key={item.key} data-guide={item.key === firstGuideSettingKey ? 'admin.record' : undefined}>
                      <div data-guide={item.key === firstGuideSettingKey ? 'admin.action' : undefined}>{control(item)}</div>
                      {item.help ? <p className={styles.settingHelp}>{item.help}</p> : null}
                      {isChanged(item) ? (
                        <ButtonGroup size="compact">
                          <Button variant="outline" disabled={reset.isPending} onClick={() => reset.mutate(item.key)} aria-label={`${t('mailSettings.resetButton')}: ${item.label}`}>
                            {t('mailSettings.resetButton')}
                          </Button>
                        </ButtonGroup>
                      ) : null}
                    </div>
                  ))}
                </section>
              ) : null}
              {pushItems.length > 0 ? (
                <section className={`${styles.panel} ${styles.pushPanel}`} aria-label="Browser notifications setup">
                  <SectionHeader
                    title="Browser notifications"
                    actions={changedCount(pushItems) > 0 ? (
                      <Button disabled={save.isPending} onClick={() => saveGroup(pushItems)}>
                        {t('mailSettings.save')} ({changedCount(pushItems)})
                      </Button>
                    ) : undefined}
                  />
                  <p className={styles.settingHelp}>Configure the VAPID public and private keys and a contact address together. Save the keys and contact before enabling browser notifications.</p>
                  {!pushSetupReady ? <Notice tone="info">Browser notifications stay off until the public key, private key and contact address are saved.</Notice> : null}
                  {pushItems.map((item) => (
                    <div className={styles.settingRow} key={item.key}>
                      {control(item)}
                      {item.help ? <p className={styles.settingHelp}>{item.help}</p> : null}
                      {isChanged(item) ? (
                        <ButtonGroup size="compact">
                          <Button variant="outline" disabled={reset.isPending} onClick={() => reset.mutate(item.key)} aria-label={`${t('mailSettings.resetButton')}: ${item.label}`}>
                            {t('mailSettings.resetButton')}
                          </Button>
                        </ButtonGroup>
                      ) : null}
                    </div>
                  ))}
                </section>
              ) : null}
            </Fragment>
          );
        })}

        <section className={styles.panel} aria-label={t('mailSettings.backfill')}>
          <SectionHeader title={t('mailSettings.backfill')} />
          <ButtonGroup spaced>
            <Button variant="outline" onClick={() => backfillPreview.mutate()}>
              {t('mailSettings.preview')}
            </Button>
          </ButtonGroup>
          {preview ? (
            <>
              <p>{t('mailSettings.previewCount', { count: preview.count })}</p>
              {preview.sample.length > 0 ? <p className={styles.settingHelp}>{preview.sample.join(', ')}</p> : null}
              <ButtonGroup spaced>
                <Button disabled={preview.count === 0} onClick={() => setConfirming(true)}>
                  {t('mailSettings.run')}
                </Button>
              </ButtonGroup>
            </>
          ) : null}
        </section>

        <section className={styles.panel} aria-label={t('mailSettings.reprocess')}>
          <SectionHeader title={t('mailSettings.reprocess')} />
          <p className={styles.settingHelp}>{t('mailSettings.reprocessHelp')}</p>
          <ButtonGroup spaced>
            <Button variant="outline" onClick={() => reprocessCheck.mutate()} disabled={reprocessCheck.isPending}>
              {t('mailSettings.reprocessPreview')}
            </Button>
          </ButtonGroup>
          {reprocessPreview !== null ? (
            <>
              <p>{t('mailSettings.reprocessCount', { count: reprocessPreview })}</p>
              <ButtonGroup spaced>
                <Button disabled={reprocessPreview === 0} onClick={() => setReprocessConfirming(true)}>
                  {t('mailSettings.reprocessRun')}
                </Button>
              </ButtonGroup>
            </>
          ) : null}
        </section>

        <section className={styles.panel} aria-label={t('mailSettings.usage')}>
          <SectionHeader
            title={t('mailSettings.usage')}
            actions={
              <Button variant="outline" size="compact" onClick={() => void usage.refetch()}>
                {t('mailSettings.refreshUsage')}
              </Button>
            }
          />
          {usage.data ? (
            <>
              <p>
                {t('mailSettings.today')}: {usage.data.today} · {t('mailSettings.month')}: {usage.data.month}
              </p>
              <p>
                {t('mailSettings.queue')}: {usage.data.queue.queued} · {t('mailSettings.deferred')}: {usage.data.queue.deferred} · {t('mailSettings.failed')}: {usage.data.queue.failed}
              </p>
              {usage.data.top_mailboxes.length > 0 ? (
                <>
                  <h3>{t('mailSettings.topMailboxes')}</h3>
                  <ul className={styles.codes}>
                    {usage.data.top_mailboxes.map((box) => (
                      <li key={box.local_part}>
                        {box.local_part}: {box.sent}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          ) : null}
        </section>


      </div>

      {reprocessConfirming ? (
        <Modal id="mail-reprocess-title" title={t('mailSettings.reprocessConfirmTitle')} subtitle={t('mailSettings.reprocessConfirm')} onClose={() => setReprocessConfirming(false)} closeLabel={t('mail.cancel')}>
          <ButtonGroup spaced>
            <Button disabled={reprocessRun.isPending} onClick={() => reprocessRun.mutate()}>
              {t('mailSettings.reprocessConfirmYes')}
            </Button>
          </ButtonGroup>
        </Modal>
      ) : null}
      {confirming ? (
        <Modal id="mail-backfill-title" title={t('mailSettings.confirmTitle')} subtitle={t('mailSettings.confirmBackfill')} onClose={() => setConfirming(false)} closeLabel={t('mail.cancel')}>
          <ButtonGroup spaced>
            <Button disabled={backfillRun.isPending} onClick={() => backfillRun.mutate()}>
              {t('mailSettings.confirmYes')}
            </Button>
          </ButtonGroup>
        </Modal>
      ) : null}
    </section>
  );
}
