import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { dialogs } from '@shared/lib/dialogs';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@shared/components/ui/Button';
import { BackButton } from '../../../../components/admin/BackButton';
import { Field } from '@shared/components/ui/Field';
import { ApiError, apiClient } from '@shared/lib/api/client';
import { hasScopes } from '../../auth/hasScopes';
import { useAuth } from '../../auth/useAuth';
import '../care.css';
import './nurse-detail.css';
import { Notice } from '@shared/components/dialogs/Notice';
import { MIN_PASSWORD_LENGTH, isWeakPassword } from '@shared/lib/passwordStrength';
import { LoadingNote } from '../../../../components/admin/LoadingNote';
import { friendlyError } from '../../../../admin-native/connection';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

type NurseDetails = {
  person: { name?: string | null; email?: string | null; phone_e164?: string | null; is_active?: boolean; dual_account?: boolean };
  profile: {
    user_id: string; staff_number: string; staff_number_provisional?: boolean; supervisor_id?: string | null; team_id?: string | null;
    active: boolean; phone_e164?: string | null; last_seen_at?: string | null; app_version?: string | null;
    battery_pct?: number | null; adhoc_override?: boolean | null; consent_versions?: Record<string, string>;
    unmc_number?: string | null; unmc_category?: string | null; unmc_licence_expiry?: string | null;
    unmc_verified_by?: string | null; unmc_verified_at?: string | null;
  };
  devices: Array<{ device_id: string; platform: string; registered_at: string; revoked_at?: string | null; push_token_updated_at?: string | null; has_push_token: boolean }>;
  consents: Array<{ type: string; version: string; source: string; accepted_at: string }>;
};

function dateTime(value?: string | null): string {
  if (!value) return 'Not recorded';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}

export function NurseDetailPage() {
  const { userId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canWriteNurse = hasScopes(user, ['nurses:write']);
  const canWriteCareSettings = hasScopes(user, ['carecfg:write']);
  const [details, setDetails] = useState<NurseDetails | null>(null);
  const [supervisorId, setSupervisorId] = useState('');
  const [staffNumber, setStaffNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true); setError('');
    try {
      const result = await apiClient.get<NurseDetails>(`/admin/care/nurses/${encodeURIComponent(userId)}/details`);
      setDetails(result);
      setSupervisorId(result.profile.supervisor_id ?? '');
      setStaffNumber(result.profile.staff_number ?? '');
    } catch (reason) {
      setDetails(null);
      setError(reason instanceof ApiError ? reason.message : friendlyError(reason, 'Nurse details could not be loaded.'));
    } finally { setLoading(false); }
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  async function runAction(action: () => Promise<unknown>, success: string) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(success); await load(); }
    catch (reason) { setError(friendlyError(reason, 'The action could not be completed.')); }
    finally { setBusy(false); }
  }

  async function saveStaffNumber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(
      () => apiClient.patch(`/admin/care/nurses/${encodeURIComponent(userId)}`, { staff_number: staffNumber.trim() }),
      'Staff number updated and audited.',
    );
  }

  async function saveSupervisor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(
      () => apiClient.patch(`/admin/care/nurses/${encodeURIComponent(userId)}/supervisor`, { supervisor_id: supervisorId.trim() || null }),
      'Supervisor assignment saved and audited.',
    );
  }

  if (loading) return <section className="admin-page"><LoadingNote>Loading nurse details…</LoadingNote></section>;
  if (!details) return <section className="admin-page"><Notice tone="error">{error || 'Nurse not found.'}</Notice><ButtonGroup><BackButton onClick={() => navigate('/care/nurses')} label="Back to nurses" /></ButtonGroup></section>;

  const nurse = details.profile;
  const licenceExpiry = nurse.unmc_licence_expiry;
  const licenceExpiryDate = licenceExpiry && /^\d{4}-\d{2}-\d{2}$/.test(licenceExpiry)
    ? new Date(`${licenceExpiry}T00:00:00Z`)
    : null;
  const licenceDateIsReal = Boolean(licenceExpiryDate && !Number.isNaN(licenceExpiryDate.getTime()) && licenceExpiryDate.toISOString().slice(0, 10) === licenceExpiry);
  const licenceCurrent = Boolean(licenceDateIsReal && licenceExpiry && licenceExpiry >= new Date().toISOString().slice(0, 10));
  const canVerifyUnmc = canWriteNurse && Boolean(nurse.unmc_number) && licenceCurrent && !nurse.unmc_verified_by && user?.id !== userId;
  return (
    <section className="admin-page nurse-detail" aria-labelledby="nurse-detail-title">
      <BackButton onClick={() => navigate('/care/nurses')} label="Back to nurses" />
      <header className="page-header">
        <div><p className="eyebrow">Nurse profile</p><h1 id="nurse-detail-title" data-guide="admin.page">{details.person.name ?? nurse.staff_number}</h1><p>{nurse.staff_number} · {details.person.email ?? 'No email recorded'}{details.person.dual_account ? ' · Also an admin' : ''}</p></div>
        <div className="nurse-header-actions">{canWriteNurse && !details.person.dual_account && <Button type="button" disabled={busy} onClick={() => void runAction(() => apiClient.post(`/admin/care/nurses/${encodeURIComponent(userId)}/invite`, {}), 'Invitation resent.')}>Resend invite</Button>}{canWriteNurse && !details.person.dual_account && <Button type="button" variant="outline" disabled={busy} onClick={async () => { const pw = await dialogs.prompt('Set a password for this nurse (at least 12 characters). Share it with them privately.', '', { minLength: MIN_PASSWORD_LENGTH, secret: true, confirmLabel: 'Set password' }); if (!pw) return; if (isWeakPassword(pw)) { void dialogs.alert('That password is too easy to guess. Choose something less common.'); return; } void runAction(() => apiClient.post(`/admin/care/nurses/${encodeURIComponent(userId)}/password`, { password: pw }), 'Password set. The nurse can sign in now.'); }}>Set password</Button>}</div>
      </header>
      {error && <Notice tone="error" floating onDismiss={() => setError('')}>{error}</Notice>}
      {notice && <Notice floating onDismiss={() => setNotice('')}>{notice}</Notice>}

      {nurse.staff_number_provisional && <Notice tone="warning"><p>Provisional staff number, please confirm. Replace this generated number with the organisation's official staff number.</p></Notice>}
      {details.person.dual_account && <Notice tone="info"><p>This nurse profile belongs to an existing staff account. Sign-in, password, name and phone are managed under Users.</p></Notice>}
      <section className="nurse-detail-grid">
        <article className="care-form">
          <h2>Account and assignment</h2>
          <dl className="nurse-facts">
            <div><dt>Account</dt><dd>{details.person.is_active ? 'Active' : 'Inactive'}{details.person.dual_account ? ' · Also an admin' : ''}</dd></div>
            <div><dt>Nurse profile</dt><dd>{nurse.active ? 'Active' : 'Inactive'}</dd></div>
            <div><dt>Phone</dt><dd>{details.person.phone_e164 ?? nurse.phone_e164 ?? 'Not recorded'}</dd></div>
            <div><dt>Team</dt><dd>{nurse.team_id ?? 'Not assigned'}</dd></div>
            <div><dt>Last seen</dt><dd>{dateTime(nurse.last_seen_at)}</dd></div>
            <div><dt>App version</dt><dd>{nurse.app_version ?? 'Not reported'}</dd></div>
            <div><dt>Battery</dt><dd>{nurse.battery_pct == null ? 'Not reported' : `${nurse.battery_pct}%`}</dd></div>
          </dl>
          {canWriteNurse && <ButtonGroup flush><Button type="button" variant="outline" disabled={busy} onClick={() => void runAction(() => apiClient.patch(`/admin/care/nurses/${encodeURIComponent(userId)}`, { active: !nurse.active }), nurse.active ? 'Nurse access deactivated.' : 'Nurse access activated.')}>{nurse.active ? 'Deactivate nurse access' : 'Activate nurse access'}</Button></ButtonGroup>}
          {canWriteNurse && <form className="care-form nurse-supervisor-form" onSubmit={saveStaffNumber}><h3>Staff number</h3><Field label="Staff number" value={staffNumber} onChange={(event) => setStaffNumber(event.target.value)} maxLength={40} /><Button type="submit" loading={busy} disabled={staffNumber.trim().length < 2 || staffNumber.trim() === nurse.staff_number}>Save staff number</Button></form>}
          {canWriteNurse && <form className="care-form nurse-supervisor-form" onSubmit={saveSupervisor}>
            <h3>Supervisor assignment</h3>
            <Field label="Supervisor user ID" value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)} maxLength={160} />
            <p>Use the account ID of an active supervisor. Leave blank only when your operational policy allows an unassigned nurse.</p>
            <ButtonGroup flush><Button type="submit" loading={busy}>Save supervisor</Button></ButtonGroup>
          </form>}
        </article>

        <article className="care-form">
          <h2>Unscheduled visit override</h2>
          <p>Current setting: <strong>{nurse.adhoc_override == null ? 'Use organisation setting' : nurse.adhoc_override ? 'Allowed for this nurse' : 'Blocked for this nurse'}</strong></p>
          {canWriteCareSettings ? <div className="nurse-override-actions">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void runAction(() => apiClient.patch(`/admin/care/nurses/${encodeURIComponent(userId)}/adhoc-override`, { enabled: true }), 'Unscheduled visits enabled for this nurse.')}>Allow</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void runAction(() => apiClient.patch(`/admin/care/nurses/${encodeURIComponent(userId)}/adhoc-override`, { enabled: false }), 'Unscheduled visits blocked for this nurse.')}>Block</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void runAction(() => apiClient.patch(`/admin/care/nurses/${encodeURIComponent(userId)}/adhoc-override`, { enabled: null }), 'Nurse now follows the organisation setting.')}>Use organisation setting</Button>
          </div> : <p>Editing this override requires carecfg:write.</p>}
        </article>
      </section>

      <section className="care-form" aria-labelledby="nurse-unmc-title">
        <h2 id="nurse-unmc-title">UNMC registration</h2>
        <dl className="nurse-facts">
          <div><dt>Registration number</dt><dd>{nurse.unmc_number || 'Not supplied'}</dd></div>
          <div><dt>Category</dt><dd>{nurse.unmc_category || 'Not supplied'}</dd></div>
          <div><dt>Licence expiry</dt><dd>{nurse.unmc_licence_expiry || 'Not supplied'}</dd></div>
          <div><dt>Verification status</dt><dd>{nurse.unmc_verified_by ? `Verified · ${dateTime(nurse.unmc_verified_at)}` : nurse.unmc_number ? 'Self-declared — not verified' : 'Incomplete'}</dd></div>
          {nurse.unmc_verified_by && <div><dt>Verified by account</dt><dd>{nurse.unmc_verified_by}</dd></div>}
        </dl>
        {canVerifyUnmc && <ButtonGroup flush><Button type="button" disabled={busy} onClick={() => void runAction(() => apiClient.post(`/admin/care/nurses/${encodeURIComponent(userId)}/unmc/verify`, {}), 'UNMC details verified and recorded.')}>Verify registration details</Button></ButtonGroup>}
        {nurse.unmc_verified_by && <p>Any subsequent nurse edit clears this verification and returns the details to self-declared status.</p>}
        {(!nurse.unmc_number || !licenceCurrent) && <p>The nurse must enter a UNMC number and a current licence expiry date in the nurse app profile before an administrator can verify these details.</p>}
        {canWriteNurse && nurse.unmc_number && !nurse.unmc_verified_by && user?.id === userId && <p>You cannot verify your own registration details.</p>}
      </section>

      <section className="care-form">
        <h2>Registered devices</h2>
        <p>Push-token values are never displayed or returned by the detail endpoint.</p>
        {details.devices.length === 0 ? <p>No registered devices.</p> : <div className="nurse-device-list">{details.devices.map((device) => <article className="nurse-device" key={device.device_id}>
          <div><strong>{device.platform}</strong><p>{device.device_id}</p><small>Registered {dateTime(device.registered_at)} · token {device.has_push_token ? 'present' : 'missing'}</small></div>
          <span className={`nurse-device-state${device.revoked_at ? ' is-revoked' : ''}`}>{device.revoked_at ? `Revoked ${dateTime(device.revoked_at)}` : 'Active'}</span>
          {canWriteNurse && !device.revoked_at && <Button variant="danger-outline" disabled={busy} onClick={async () => { const accepted = await dialogs.confirm(`Revoke device ${device.device_id}?`, { confirmLabel: 'Revoke device', danger: true }); if (accepted) void runAction(() => apiClient.post(`/admin/care/nurses/${encodeURIComponent(userId)}/revoke-device`, { device_id: device.device_id }), 'Device revoked.'); }}>Revoke</Button>}
        </article>)}</div>}
      </section>

      <section className="care-form">
        <h2>Consent records</h2>
        {details.consents.length === 0 ? <p>No consent records are recorded.</p> : <div className="nurse-consent-list">{details.consents.map((consent, index) => <article className="nurse-consent" key={`${consent.type}:${consent.version}:${consent.accepted_at}:${index}`}><div><strong>{consent.type.replaceAll('_', ' ')}</strong><p>Version {consent.version} · Source {consent.source}</p></div><time>{dateTime(consent.accepted_at)}</time></article>)}</div>}
      </section>
    </section>
  );
}
