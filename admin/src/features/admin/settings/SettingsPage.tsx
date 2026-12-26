import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fieldProblems } from '../../../admin-native/connection';
import { useMemo, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterTabs } from '../../../components/admin/FilterTabs';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { apiClient } from '@shared/lib/api/client';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import { SiteTextEditor } from './SiteTextEditor';
import { HolidayThemesPanel } from './HolidayThemesPanel';
import { readThemes } from './holidayThemes';
import type { SettingEntry, SettingsGroup } from './types';
import styles from './SettingsPage.module.css';
import { LoadingNote } from '../../../components/admin/LoadingNote';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
const tabs: Array<{ id: SettingsGroup; title: string }> = [
  { id: 'business', title: 'business' },
  { id: 'home', title: 'homepage' },
  { id: 'about', title: 'about' },
  { id: 'text', title: 'text' },
  { id: 'forms', title: 'forms' },
  { id: 'notify', title: 'notifications' },
  { id: 'theme', title: 'appearance' },
  { id: 'seo', title: 'seo' },
  { id: 'site', title: 'languages' },
  { id: 'sms', title: 'sms' },
  { id: 'system', title: 'system' },
];
const keys: Record<SettingsGroup, string[]> = {
  business: [
    'business.name',
    'business.tagline',
    'business.phone_display',
    'business.phone_dial',
    'business.whatsapp',
    'business.email',
    'business.address',
    'business.hours',
    'business.facebook',
    'business.instagram',
    'business.location_strip',
  ],
  home: [
    'home.headline',
    'home.accent',
    'home.btn1',
    'home.btn2',
    'home.lead',
    'home.hero_image_url',
    'home.arches',
    'home.promise',
    'home.show_team',
    'home.show_testimonials',
    'home.show_sticky_bar',
  ],
  forms: [
    'forms.who_options',
    'forms.start_options',
    'forms.consent_text',
    'forms.thanks_message',
    'forms.whatsapp_prefix',
    'forms.open_whatsapp_after',
  ],
  notify: [
    'notify.enquiry_emails',
    'notify.application_emails',
    'notify.sms_number',
    'notify.reminder_minutes',
    'notify.email_new_enquiry',
    'notify.daily_summary',
    'notify.hours_from',
    'notify.hours_to',
  ],
  theme: ['theme.forest', 'theme.gold', 'theme.leaf', 'theme.mint', 'theme.logo', 'theme.favicon'],
  about: ['about.mission', 'about.vision', 'about.values'],
  text: ['text.overrides'],
  seo: ['seo.home_title', 'seo.home_description', 'seo.google_business_url', 'seo.index'],
  site: ['site.default_language', 'site.languages_enabled', 'site.hero_images'],
  system: [
    'system.MAINTENANCE_MODE',
    'system.ENABLE_USER_REGISTRATION',
    'system.ENABLE_BETA_FEATURES',
    'system.MAX_DAILY_VISITS',
    'system.MAX_ITEMS_PER_USER',
    'system.SESSION_TIMEOUT_MINUTES',
    'system.MAX_UPLOAD_SIZE_MB',
    'system.DEFAULT_SENDER_EMAIL',
    'system.SMS_NOTIFICATIONS_ENABLED',
    'system.WEBHOOK_RETRY_ATTEMPTS',
    'system.PAYMENT_GATEWAY_MODE',
    'system.API_REQUEST_TIMEOUT_SEC',
    'system.SYNC_CRON_INTERVAL_MIN',
    'system.PLATFORM_SITE_NAME',
    'system.DEFAULT_TIMEZONE',
    'system.SUPPORT_CONTACT_EMAIL',
  ],
  sms: [
    'sms.provider',
    'sms.sender_id',
    'sms.message_category',
    'sms.staff_enabled',
    'sms.visitor_enabled',
    'sms.visitor_text',
    'sms.daily_limit',
  ],
};
function display(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (value === null || value === undefined) return '';
  return JSON.stringify(value, null, 2);
}
function coerce(value: string | boolean, original: unknown): unknown {
  if (typeof original === 'boolean') return Boolean(value);
  if (typeof original === 'number') return Number(value);
  if (Array.isArray(original) || (original !== null && typeof original === 'object')) {
    try {
      return JSON.parse(String(value));
    } catch {
      return value;
    }
  }
  return value;
}
const NUMBER_KEYS = [
  'notify.reminder_minutes',
  'sms.daily_limit',
  'system.MAX_DAILY_VISITS',
  'system.MAX_ITEMS_PER_USER',
  'system.SESSION_TIMEOUT_MINUTES',
  'system.MAX_UPLOAD_SIZE_MB',
  'system.WEBHOOK_RETRY_ATTEMPTS',
  'system.API_REQUEST_TIMEOUT_SEC',
  'system.SYNC_CRON_INTERVAL_MIN',
];
const NUMBER_BOUNDS: Record<string, { min: number; max: number }> = {
  'system.MAX_DAILY_VISITS': { min: 1, max: 100000 },
  'system.MAX_ITEMS_PER_USER': { min: 1, max: 100000 },
  'system.SESSION_TIMEOUT_MINUTES': { min: 5, max: 1440 },
  'system.MAX_UPLOAD_SIZE_MB': { min: 1, max: 1024 },
  'system.WEBHOOK_RETRY_ATTEMPTS': { min: 0, max: 20 },
  'system.API_REQUEST_TIMEOUT_SEC': { min: 1, max: 300 },
  'system.SYNC_CRON_INTERVAL_MIN': { min: 1, max: 1440 },
};
const EMAIL_KEYS = ['business.email', 'system.DEFAULT_SENDER_EMAIL', 'system.SUPPORT_CONTACT_EMAIL'];
const TEXTAREA_KEYS = [
  'about.mission',
  'about.vision',
  'about.values',
  'text.overrides',
  'home.arches',
  'home.promise',
  'forms.who_options',
  'forms.start_options',
  'forms.consent_text',
  'forms.thanks_message',
  'forms.whatsapp_prefix',
  'notify.enquiry_emails',
  'notify.application_emails',
  'notify.sms_number',
  'sms.visitor_text',
];

export function SettingsPage() {
  const { t } = useTranslation('admin');
  const { user } = useAuth();
  const client = useQueryClient();
  const canReadSettings = hasScopes(user, ['settings:read']);
  const canWrite = hasScopes(user, ['settings:write']);
  const canSms = hasScopes(user, ['system:manage']);
  const canSystem = hasScopes(user, ['system:manage']);
  const [tab, setTab] = useState<SettingsGroup>('business');
  const [edited, setEdited] = useState<Record<string, string | boolean>>({});
  const activeTab: SettingsGroup = canReadSettings
    ? tab
    : tab === 'sms' || tab === 'system'
      ? tab
      : canSystem
        ? 'system'
        : 'sms';
  const canWriteActiveTab = activeTab === 'sms' || activeTab === 'system' ? canSystem : canWrite;
  const data = useQuery({
    queryKey: ['admin', 'settings', canReadSettings ? 'all' : activeTab],
    queryFn: () =>
      apiClient.get<SettingEntry[]>(
        canReadSettings ? '/admin/settings' : `/admin/settings/${activeTab}`,
      ),
  });
  const byKey = useMemo(
    () => Object.fromEntries((data.data ?? []).map((entry) => [entry.key, entry.value])),
    [data.data],
  );
  const holidayThemes = useMemo(() => readThemes(byKey['theme.seasonal']), [byKey]);
  const save = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {};
      for (const key of keys[activeTab])
        if (edited[key] !== undefined) {
          body[key.slice(key.indexOf('.') + 1)] = coerce(edited[key], byKey[key]);
        }
      return apiClient.patch<SettingEntry[]>(`/admin/settings/${activeTab}`, body);
    },
    onSuccess: async () => {
      setEdited({});
      await client.invalidateQueries({ queryKey: ['admin', 'settings'] });
      await client.invalidateQueries({ queryKey: ['site'] });
    },
  });
  const resetTheme = useMutation({
    mutationFn: () => apiClient.post('/admin/settings/theme/reset', {}),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
  });
  const currentKeys = keys[activeTab].filter(
    (key) =>
      !(
        activeTab === 'notify' &&
        ['notify.sms_new_enquiry', 'notify.sms_confirm_visitor'].includes(key)
      ),
  );
  const valueFor = (key: string) => (edited[key] === undefined ? byKey[key] : edited[key]);
  const isBoolean = (key: string) =>
    typeof valueFor(key) === 'boolean' ||
    [
      'forms.open_whatsapp_after',
      'forms.save_enquiries',
      'forms.require_phone',
      'home.show_team',
      'home.show_testimonials',
      'home.show_sticky_bar',
      'notify.email_new_enquiry',
      'notify.daily_summary',
      'seo.index',
      'sms.staff_enabled',
      'sms.visitor_enabled',
      'system.MAINTENANCE_MODE',
      'system.ENABLE_USER_REGISTRATION',
      'system.ENABLE_BETA_FEATURES',
      'system.SMS_NOTIFICATIONS_ENABLED',
    ].includes(key);
  return (
    <>
      <PageHeader title={t('nav.settings')} />
      <FilterTabs
        label={t('settings.tabsLabel')}
        value={activeTab}
        tabs={tabs
          .filter((item) => (canReadSettings || item.id === 'sms' || item.id === 'system') &&
            (item.id !== 'sms' && item.id !== 'system' || canSystem))
          .map((item) => ({ value: item.id, label: t(`settings.tabs.${item.title}`) }))}
        onChange={(value) => {
          setTab(value as SettingsGroup);
          setEdited({});
        }}
      />
      {data.isError ? (
        <Notice tone="error">
          <p>{t('settings.error')}</p>
          <ButtonGroup><Button variant="outline" onClick={() => void data.refetch()}>
            {t('common.retry')}
          </Button></ButtonGroup>
        </Notice>
      ) : !data.data ? (
        <LoadingNote>{t('settings.loading')}</LoadingNote>
      ) : (
        <section className={styles.panel} data-guide="admin.list">
          <h2>
            {t(`settings.tabs.${tabs.find((item) => item.id === activeTab)?.title ?? 'business'}`)}
          </h2>
          {activeTab === 'sms' && !canSms ? (
            <Notice tone="error">{t('settings.sms.scopeRequired')}</Notice>
          ) : activeTab === 'text' ? (
            <SiteTextEditor
              overrides={(byKey['text.overrides'] as Record<string, string> | undefined) ?? {}}
              canWrite={canWriteActiveTab}
            />
          ) : (
            <form
              className={styles.fields}
              data-guide="admin.record"
              onSubmit={(event) => {
                event.preventDefault();
                save.mutate();
              }}
            >
              {currentKeys.map((key) => {
                const value = valueFor(key);
                const locked = key === 'sms.provider' || !canWriteActiveTab;
                return isBoolean(key) ? (
                  <Checkbox
                    key={key}
                    label={t(`settings.fields.${key}`)}
                    checked={Boolean(value)}
                    disabled={locked}
                    onChange={(event) =>
                      setEdited((current) => ({ ...current, [key]: event.target.checked }))
                    }
                  />
                ) : key === 'system.PAYMENT_GATEWAY_MODE' ? (
                  <Field
                    key={key}
                    kind="select"
                    label={t(`settings.fields.${key}`)}
                    value={edited[key] === undefined ? display(value || 'sandbox') : String(edited[key])}
                    onChange={(event) =>
                      setEdited((current) => ({ ...current, [key]: event.target.value }))
                    }
                    disabled={locked}
                  >
                    <option value="sandbox">Sandbox</option>
                    <option value="production">Production</option>
                  </Field>
                ) : (
                  <Field
                    key={key}
                    label={t(`settings.fields.${key}`)}
                    {...(TEXTAREA_KEYS.includes(key)
                      ? { kind: 'textarea' as const, rows: 3 }
                      : {
                          type: NUMBER_KEYS.includes(key)
                            ? ('number' as const)
                            : EMAIL_KEYS.includes(key)
                              ? ('email' as const)
                              : ('text' as const),
                          min: NUMBER_BOUNDS[key]?.min,
                          max: NUMBER_BOUNDS[key]?.max,
                          step: NUMBER_KEYS.includes(key) ? 1 : undefined,
                        })}
                    value={edited[key] === undefined ? display(value) : String(edited[key])}
                    onChange={(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                      setEdited((current) => ({ ...current, [key]: event.target.value }))
                    }
                    disabled={locked}
                  />
                );
              })}
              {activeTab === 'about' && <p className={styles.note}>{t('settings.aboutNote')}</p>}
              {activeTab === 'system' && (
                <p className={styles.note}>{t('settings.system.securityNote')}</p>
              )}
              {save.isError && <Notice tone="error">{fieldProblems(save.error) ?? t('settings.saveError')}</Notice>}
              <div className={styles.actions}>
                {canWriteActiveTab && (
                  <Button type="submit" data-guide="admin.action" disabled={save.isPending}>
                    {save.isPending ? t('settings.saving') : t('settings.save')}
                  </Button>
                )}
                {activeTab === 'theme' && canWrite && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={resetTheme.isPending}
                    onClick={() => resetTheme.mutate()}
                  >
                    {t('settings.resetTheme')}
                  </Button>
                )}
              </div>
            </form>
          )}
          {activeTab === 'theme' && (
            <HolidayThemesPanel
              saved={holidayThemes}
              canWrite={canWriteActiveTab}
            />
          )}
        </section>
      )}
    </>
  );
}
