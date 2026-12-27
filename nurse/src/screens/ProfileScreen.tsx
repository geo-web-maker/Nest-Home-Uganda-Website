import { ProfileCareSection } from '../features/careforms/ProfileCareSection';
import { LoadingNote } from '../ui/Loading';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useState, useCallback, useEffect } from 'react';
import type { FieldProfile } from '../app/useFieldProfile';
import type { CachedVisit } from '../offline/db';
import { UpdateNotice } from '../features/update/UpdateNotice';
import { copy } from '../copy';
import { apiRequest } from '../lib/api/client';
import { ThemeSwitch } from '../components/ThemeSwitch';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';
import { Row } from '../ui/Row';
import { Icon } from '../ui/Icon';
import { PillButton } from '../ui/PillButton';
import { Chip } from '../ui/Chip';
import { initials } from '../ui/greeting';
import { friendlyError } from '../lib/friendlyError';
import { ButtonRow } from '../ui/ButtonRow';
import { useCareFormsContext } from '../features/careforms/useCareForms';
import { TrustedDevices } from './TrustedDevices';

type MailLogEntry = {
  id: string;
  recipient: string;
  subject: string;
  status: 'delivered' | 'failed' | 'pending' | string;
  sent_at: string;
  error?: string | null;
};

function MailLogsDisclosure() {
  const [open, setOpen] = useState(false);
  const [logs, setLogs] = useState<MailLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (logs.length > 0) return; // already fetched this session
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{ items?: MailLogEntry[] }>('/field/mail/delivery-log?limit=20');
      setLogs(data.items ?? []);
    } catch (err) {
      console.warn('[nurse] mail delivery log failed', err);
      setError('The delivery log could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [logs.length]);

  function handleToggle(e: React.SyntheticEvent<HTMLDetailsElement>) {
    const isOpen = (e.currentTarget as HTMLDetailsElement).open;
    setOpen(isOpen);
    if (isOpen) void load();
  }

  const statusKind = (s: string): 'ok' | 'bad' | 'sc' =>
    s === 'delivered' ? 'ok' : s === 'failed' ? 'bad' : 'sc';

  return (
    <details className="mk-profile-disclosure mk-mail-logs" onToggle={handleToggle} open={open}>
      <summary className="mk-mail-logs__summary">
        <Icon name="mail" /><span>Mail delivery log</span>
      </summary>
      <div className="mk-mail-logs__body">
        {loading && <LoadingNote>Loading…</LoadingNote>}
        {error  && <p className="mk-mail-logs__state mk-mail-logs__state--err">{error}</p>}
        {!loading && !error && logs.length === 0 && <p className="mk-mail-logs__state">No delivery records.</p>}
        {logs.map((log) => (
          <div key={log.id} className="mk-mail-log-item">
            <div className="mk-mail-log-item__meta">
              <Chip kind={statusKind(log.status)}>{log.status}</Chip>
              <span className="mk-mail-log-item__to">{log.recipient}</span>
            </div>
            <p className="mk-mail-log-item__subject">{log.subject}</p>
            {log.error && <p className="mk-mail-log-item__err">{log.error}</p>}
            <time className="mk-mail-log-item__time" dateTime={log.sent_at}>
              {new Date(log.sent_at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
            </time>
          </div>
        ))}
      </div>
    </details>
  );
}

type InboxItem = { id: string; title: string; body: string; created_at?: string };
type ApkInfo = { url: string; sha256?: string | null; version: string };
type VersionInfo = { latest: string | null; min_supported: string; has_releases?: boolean; download_path?: string | null; apk_info?: ApkInfo | null };
type Props = {
  profile: FieldProfile | null; appVersion: string; versionInfo: VersionInfo | null; remindersEnabled: boolean;
  sosEnabled?: boolean; inboxEnabled: boolean; inbox: InboxItem[]; inboxMessage: string; visits: CachedVisit[]; busy: boolean;
  onSync: () => void; onEnableReminders: () => void; onDisableReminders: () => void; onCheckUpdate: () => void; onLogout: () => void;
};

export function ProfileScreen(props: Props) {
  const platform = typeof navigator === 'undefined' ? copy.profile.unknown : /Android/i.test(navigator.userAgent) ? copy.profile.android : /iPhone|iPad/i.test(navigator.userAgent) ? copy.profile.ios : copy.profile.web;
  const name = props.profile?.display_name?.trim() || copy.profile.account;
  const activeVisits = props.visits.filter((visit) => visit.status === 'in_progress').length;
  const [autoSso, setAutoSso] = useState<{ master_enabled: boolean; user_enabled: boolean; admin_allowed: boolean; effective_enabled: boolean } | null>(null);
  const [autoSsoLoading, setAutoSsoLoading] = useState(true);
  const [autoSsoSaving, setAutoSsoSaving] = useState(false);
  const [autoSsoError, setAutoSsoError] = useState('');
  useEffect(() => {
    let live = true;
    apiRequest<typeof autoSso>('/auth/auto-sso')
      .then((result) => { if (live) setAutoSso(result); })
      .catch((error) => { if (live) setAutoSsoError(friendlyError(error, 'Automatic sign-in settings could not be loaded.')); })
      .finally(() => { if (live) setAutoSsoLoading(false); });
    return () => { live = false; };
  }, [props.profile?.user_id]);
  async function saveAutoSso(enabled: boolean) {
    setAutoSsoSaving(true); setAutoSsoError('');
    try { setAutoSso(await apiRequest<typeof autoSso>('/auth/auto-sso', { method: 'PATCH', body: JSON.stringify({ enabled }) })); }
    catch (error) { setAutoSsoError(friendlyError(error, 'Automatic sign-in preference could not be saved.')); }
    finally { setAutoSsoSaving(false); }
  }
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const care = useCareFormsContext();
  const sections: { id: string; label: string; icon: 'user' | 'doc'; guide?: string }[] = [
    { id: 'updates', label: `${copy.profile.updates} (${props.appVersion})`, icon: 'doc' },
    { id: 'devices', label: 'My devices', icon: 'user', guide: 'profile.open-devices' },
    { id: 'device', label: copy.profile.deviceDetails, icon: 'doc' },
    { id: 'permissions', label: copy.profile.privacy, icon: 'user' },
    { id: 'reminders', label: copy.profile.reminders, icon: 'doc' },
    { id: 'inbox', label: copy.profile.inbox, icon: 'doc' },
    { id: 'saved', label: copy.profile.savedWork, icon: 'doc', guide: 'profile.saved-work' },
    ...(care ? [{ id: 'registration', label: 'Clinical registration and apps', icon: 'user' as const }] : []),
    { id: 'sso', label: 'Automatic sign-in', icon: 'user' },
    { id: 'appearance', label: copy.theme.heading, icon: 'user' },
  ];
  const section = sections.find((item) => item.id === params.get('section'))?.id;
  useEffect(() => { window.scrollTo?.(0, 0); }, [section]);
  function open(id: string) { setParams({ section: id }, { state: { fromMenu: true } }); }
  function back() {
    if ((location.state as { fromMenu?: boolean } | null)?.fromMenu) navigate(-1);
    else setParams({}, { replace: true });
  }
  return <section className="screen mk-profile-screen" aria-labelledby="profile-heading">
    <header className="screen-heading"><div><p className="eyebrow">{copy.profile.eyebrow}</p><h2 id="profile-heading">{copy.profile.title}</h2></div></header>
    {!section && <>
      <Card className="mk-profile-identity" data-guide="profile.identity">
        <div className="mk-profile-identity__row"><Avatar initials={initials(props.profile?.display_name, props.profile?.staff_number)} label={props.profile?.display_name || undefined} /><div><h3>{name}</h3><p>{props.profile?.email || copy.profile.unavailable}</p>{props.profile?.supervisor_name && <small>{copy.profile.supervisor}: {props.profile.supervisor_name}</small>}</div></div>
        {props.profile?.staff_number && <span className="mk-profile-staff">{props.profile.staff_number}</span>}
      </Card>
      <nav className="mk-profile-shortcuts" data-guide="profile.settings" aria-label={copy.profile.quickSettings}>
        <Link to="/sync"><Icon name="sync" /><span>{copy.profile.syncTitle}</span><Icon name="arrow-up-right" /></Link>
        <Link to="/app-center"><Icon name="check" /><span>App Center</span><Icon name="arrow-up-right" /></Link>
        {sections.map((item) => <button key={item.id} type="button" data-guide={item.guide} onClick={() => open(item.id)}>
          <Icon name={item.icon} /><span>{item.label}</span><Icon name="arrow-up-right" />
        </button>)}
      </nav>
      {props.sosEnabled === false && <Card className="mk-profile-section"><h3>{copy.shell.safetyAlert}</h3><p>{copy.shell.sosDisabled}</p></Card>}
      <div className="mk-profile-logout" data-guide="profile.sign-out">
        <PillButton tone="ghost" size="full" onClick={props.onLogout} showArrow={false}>{copy.profile.signOut}</PillButton>
        <p>{copy.profile.signOutHint}</p>
      </div>
    </>}
    {section && <div data-guide="profile.back"><PillButton tone="ghost" onClick={back} showArrow={false}>Back to Profile</PillButton></div>}
    {section === 'updates' && <>
      <Card className="mk-profile-section" id="profile-update" data-guide="profile.updates">
        <h3>{copy.profile.updates}</h3>
        <Row label={copy.profile.appVersion} value={props.appVersion} />
        {props.versionInfo
          ? <UpdateNotice currentVersion={props.appVersion} latestVersion={props.versionInfo.latest} minimumVersion={props.versionInfo.min_supported} downloadPath={props.versionInfo.download_path} apkInfo={props.versionInfo.apk_info} hasReleases={props.versionInfo.has_releases ?? true} />
          : <UpdateNotice currentVersion={props.appVersion} latestVersion={null} minimumVersion="0.0.0" hasReleases={false} />
        }
        <PillButton tone="ghost" onClick={props.onCheckUpdate}>{copy.profile.checkUpdate}</PillButton>
      </Card>
    </>}
    {section === 'device' && <>
      <Card className="mk-profile-section">
      <h3>{copy.profile.deviceDetails}</h3>
        <div className="mk-profile-detail-list">
          <Row label={copy.profile.accountRef} value={props.profile?.user_id ?? copy.profile.unavailable} />
          <Row label={copy.profile.staffNumber} value={props.profile?.staff_number ?? copy.profile.notSupplied} />
          <Row label={copy.profile.platform} value={platform} />
          <Row label={copy.profile.appVersion} value={props.appVersion} />
          {props.profile?.team_id && <Row label={copy.profile.teamRef} value={props.profile.team_id} />}
        </div>
      </Card>
    </>}
    {section === 'permissions' && <>
      <Card className="mk-profile-section" id="profile-permissions">
        <h3>{copy.profile.privacy}</h3><p>{copy.profile.locationPrivacy}</p><p>{copy.profile.notePrivacy}</p>
        <div className="device-help">
          <h4>{copy.profile.permissionsHelp}</h4>
          <div className="device-help-content">
            <h4>{copy.profile.allowLocation}</h4><p>{copy.profile.locationPermissionHelp}</p>
            <h4>{copy.photos.choose}</h4><p>{copy.profile.cameraPermissionHelp}</p>
            <h4>{copy.profile.reminders}</h4><p>{copy.profile.notificationPermissionHelp}</p>
            <h4>{copy.profile.deviceHelp}</h4><p>{copy.profile.batteryPermissionHelp}</p><p>{copy.profile.settingsManual}</p>
          </div>
        </div>
      </Card>
    </>}
    {section === 'reminders' && <>
      <Card className="mk-profile-section"><h3>{copy.profile.reminders}</h3><p>{copy.profile.reminderPrivacy}</p>
        <ButtonRow flush>
          {props.remindersEnabled ? <PillButton tone="ghost" onClick={props.onDisableReminders}>{copy.profile.disableReminders}</PillButton> : <PillButton onClick={props.onEnableReminders}>{copy.profile.enableReminders}</PillButton>}
        </ButtonRow>
      </Card>
    </>}
    {section === 'inbox' && <>
      <Card className="mk-profile-section" id="profile-inbox">
        <div className="mk-profile-section__heading">
          <h3>{copy.profile.inbox}</h3>
          <Chip kind={props.inboxEnabled ? 'ok' : 'sc'}>{props.inboxEnabled ? copy.profile.inboxEnabled : copy.profile.notConfigured}</Chip>
        </div>
        {!props.inboxEnabled
          ? <p>{copy.profile.inboxUnavailable}</p>
          : props.inboxMessage
            ? <p role="status">{props.inboxMessage}</p>
            : props.inbox.length === 0
              ? <p>{copy.profile.noNotifications}</p>
              : <ul className="inbox-list" role="list">
                  {props.inbox.map((item) => (
                    <li key={item.id}>
                      <article className="inbox-item">
                        <div className="inbox-item__body">
                          <h4 className="inbox-item__title">{item.title}</h4>
                          <p className="inbox-item__text">{item.body}</p>
                        </div>
                        {item.created_at && (
                          <time className="inbox-item__time" dateTime={item.created_at}>
                            {new Date(item.created_at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
                          </time>
                        )}
                      </article>
                    </li>
                  ))}
                </ul>
        }
        <MailLogsDisclosure />
      </Card>
    </>}
    {section === 'saved' && <>
      <Card className="mk-profile-section"><h3>{copy.profile.savedWork}</h3><Row icon={<Icon name="clock" />} label={copy.profile.cachedActiveLabel} value={`${activeVisits} ${copy.profile.activeCached}`} /><PillButton tone="ghost" onClick={props.onSync} disabled={props.busy}>{props.busy ? copy.today.syncing : copy.profile.syncNow}</PillButton></Card>
    </>}
    {section === 'registration' && <>
      <ProfileCareSection profile={props.profile} suppressSuggestion={activeVisits > 0} />
    </>}
    {section === 'sso' && <>
      <Card className="mk-profile-section" id="profile-auto-sso">
        <h3>Automatic sign-in between apps</h3>
        <p><strong>Disabled by default.</strong> When enabled and permitted by Superadmin, an eligible automatic handoff may sign you into the other authorised Nest app. Only enable this on devices you trust. It never grants additional app permissions.</p>
        {autoSsoLoading ? <LoadingNote>Loading automatic sign-in preference…</LoadingNote> : autoSso ? <>
          <label className="mk-profile-auto-sso-toggle"><input type="checkbox" checked={autoSso.user_enabled} disabled={autoSsoSaving || !autoSso.admin_allowed} onChange={(event) => void saveAutoSso(event.target.checked)} /> Allow automatic sign-in between the admin and nurse apps</label>
          <p>{autoSso.master_enabled ? 'The Superadmin master switch is ON.' : 'The Superadmin master switch is OFF. Your preference is saved, but automatic sign-in cannot become active until Superadmin enables it.'}</p>
          <p>Effective status: <strong>{autoSso.effective_enabled ? 'ON' : 'OFF'}</strong>.</p>
        </> : <p>Automatic sign-in settings are unavailable.</p>}
        {autoSsoError ? <p role="alert">{autoSsoError}</p> : null}
      </Card>
    </>}
    {section === 'devices' && <>
      <TrustedDevices />
    </>}
    {section === 'appearance' && <>
      <ThemeSwitch />
    </>}
  </section>;
}
