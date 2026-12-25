import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { StatusBadge } from '@shared/components/ui/Badge';
import { PageHeader } from '../../components/admin/PageHeader';
import { AppBuildsPanel } from './AppBuildsPanel';
import { RestoreDrillPanel } from './RestoreDrillPanel';
import { DataTable } from '../../components/admin/DataTable';
import { Pagination } from '../../components/admin/Pagination';
import { POLICY_PAGE_SIZE, clipNotes, pageOf } from './policyPaging';
import { apiClient } from '@shared/lib/api/client';
import { useAuth } from './auth/useAuth';
import styles from './GovernancePages.module.css';
import { FilterBar, filterBarGrow } from '../../components/admin/FilterBar';
import { LoadingNote } from '../../components/admin/LoadingNote';
import { ReadinessSection, useReadiness } from './care/ReadinessChecklist';
import { hasScopes } from './auth/hasScopes';
import { friendlyError } from '../../admin-native/connection';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

type Release = {
  id: string;
  platform: 'android' | 'ios' | 'web';
  version: string;
  min_supported_version: string;
  download_path: string | null;
  release_notes: string;
  active: boolean;
  published_at: string;
};
type ReleaseResponse = { items: Release[] };
type CareSetting = { id: string; type: string; value: unknown; default: unknown; source: string; required_before_go_live: boolean; overridable_at: string[]; group: string };
type UserRow = { id: string; name: string; email: string; scopes: string[]; is_superadmin: boolean; status?: string };
type ScopeRow = { id: string; group: string; label: string };

const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

export function AppReleasesPage() {
  const { user } = useAuth();
  const allowed = Boolean(user?.is_superadmin);
  const queryClient = useQueryClient();
  const [platform, setPlatform] = useState<'android' | 'ios' | 'web'>('android');
  const [version, setVersion] = useState('');
  const [minimum, setMinimum] = useState('');
  const [downloadPath, setDownloadPath] = useState('');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [policyPage, setPolicyPage] = useState(1);
  const releases = useQuery({
    queryKey: ['admin', 'app-releases'],
    queryFn: () => apiClient.get<ReleaseResponse>('/admin/app-releases'),
    enabled: allowed,
    retry: false,
  });
  const publish = useMutation({
    mutationFn: () => apiClient.post<Release>('/admin/app-releases', {
      id: `${platform}-${version.trim()}`,
      platform, version: version.trim(), min_supported_version: minimum.trim(),
      download_path: downloadPath.trim() || null, release_notes: notes.trim(), active,
    }),
    onSuccess: async () => {
      setFormError(''); setVersion(''); setMinimum(''); setDownloadPath(''); setNotes(''); setActive(true);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'app-releases'] });
    },
    onError: (error) => setFormError(friendlyError(error, 'Release could not be published.')),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFormError('');
    if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version.trim()) || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(minimum.trim())) {
      setFormError('Enter valid semantic versions, for example 1.2.3.'); return;
    }
    if (downloadPath && !(downloadPath.startsWith('/') && !downloadPath.startsWith('//')) && !downloadPath.startsWith('https://')) {
      setFormError('Download path must be a same-origin path or HTTPS URL.'); return;
    }
    publish.mutate();
  };
  return (
    <section className={styles.page}>
      <PageHeader title="App releases" />

      {!allowed && (
        <p role="alert">Super administrator access is required to view or publish app releases.</p>
      )}

      {/* ── APK build store ──────────────────────────────────────────────── */}
      {allowed && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Build store</h2>
          {releases.isPending && <LoadingNote>Loading release records…</LoadingNote>}
          {releases.isError && (
            <div role="alert" className={styles.sectionAlert}>
              <p>Release records could not be loaded. Check your access and API connection.</p>
              <ButtonGroup flush><Button variant="outline" onClick={() => void releases.refetch()}>Retry</Button></ButtonGroup>
            </div>
          )}
          <AppBuildsPanel />
        </div>
      )}

      {/* ── Version policy ───────────────────────────────────────────────── */}
      {allowed && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Version policy</h2>
          <p className={styles.sectionMeta}>
            Publishing a policy changes the version floor consumed by field apps.
            Confirm the minimum version before publishing.{' '}
            Need to slow down, update-lock or pause an old build?{' '}
            <Link to="/mail/clients">Open Client control</Link>.
          </p>
          <form className={styles.card} onSubmit={submit}>
            <div className={styles.formGrid}>
              <Field kind="select" label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value as typeof platform)}>
                <option value="android">Android</option>
                <option value="ios">iOS</option>
                <option value="web">Web</option>
              </Field>
              <Field label="Version" value={version} onChange={(e: ChangeEvent<HTMLInputElement>) => setVersion(e.target.value)} placeholder="1.2.3" required requiredLabel="(required)" />
              <Field label="Minimum supported" value={minimum} onChange={(e: ChangeEvent<HTMLInputElement>) => setMinimum(e.target.value)} placeholder="1.0.0" required requiredLabel="(required)" />
              <Field label="Download path (optional)" value={downloadPath} onChange={(e: ChangeEvent<HTMLInputElement>) => setDownloadPath(e.target.value)} placeholder="/downloads/app.apk or https://…" />
            </div>
            <Field kind="textarea" label="Release notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={3} />
            <Checkbox label="Activate this release policy immediately" checked={active} onChange={(e) => setActive(e.target.checked)} />
            {formError       && <p role="alert" className={styles.formError}>{formError}</p>}
            {publish.isError && <p role="alert" className={styles.formError}>{formError || 'Release was not published.'}</p>}
            {publish.isSuccess && <p role="status" className={styles.formOk}>Release published successfully.</p>}
            <ButtonGroup flush><Button type="submit" data-guide="admin.action" disabled={publish.isPending}>
              {publish.isPending ? 'Publishing…' : 'Publish release'}
            </Button></ButtonGroup>
          </form>
        </div>
      )}

      {/* ── Published policies table ─────────────────────────────────────── */}
      {allowed && releases.data && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Published policies</h2>
          {releases.data.items.length === 0
            ? <p className={styles.sectionMeta}>No release policies have been published yet.</p>
            : <>
              <DataTable
                columns={[
                  { key: 'platform',   header: 'Platform',   cell: (r) => r.platform },
                  { key: 'version',    header: 'Version',    cell: (r) => r.version },
                  { key: 'minimum',    header: 'Min supported', cell: (r) => r.min_supported_version },
                  { key: 'policy',     header: 'Policy',     cell: (r) => r.active ? 'Active' : 'Inactive' },
                  { key: 'published',  header: 'Published',  cell: (r) => dateLabel(r.published_at) },
                  { key: 'notes',      header: 'Notes',      cell: (r) => <span title={r.release_notes || undefined}>{clipNotes(r.release_notes)}</span> },
                ]}
                rows={pageOf(releases.data.items, policyPage)}
                getRowKey={(r) => r.id}
                guideList
                guideRecordKey="DEMO-RELEASE-001"
                labels={{ caption: 'Published app release policies', loading: 'Loading…', empty: 'Nothing to show.' }}
              />
              <Pagination
                page={policyPage}
                pageSize={POLICY_PAGE_SIZE}
                total={releases.data.items.length}
                onChange={setPolicyPage}
                labels={{ nav: 'Published policy pages', previous: 'Previous', next: 'Next', summary: (from, to, total) => `${from} to ${to} of ${total} policies` }}
              />
            </>
          }
        </div>
      )}

      {/* ── Adoption analytics placeholder ───────────────────────────────── */}
      {allowed && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Adoption analytics</h2>
          <p className={styles.sectionMeta}>
            Not connected yet. Release policies are recorded but installed versions, active device counts, rollout
            percentage and adoption over time are not tracked. Do not infer adoption from release records.
          </p>
        </div>
      )}
    </section>
  );
}

type BackupCheck = { key: string; label: string; status: string; detail: string; missing?: string[] };
type BackupMarker = { finished_at: string; age_seconds: number; fresh: boolean; source: string; size?: number; documents?: number } | null;
type BackupRun = { id?: number; run_number?: number; status?: string; conclusion?: string | null; event?: string; created_at?: string; updated_at?: string; url?: string };
type BackupHealth = {
  generated_at: string;
  internal: {
    ready: boolean;
    checks: BackupCheck[];
    last_backups: { primary?: BackupMarker; care?: BackupMarker };
    schedule: { enabled: boolean; hour: number; minute: number; timezone: string };
  };
  github: {
    configured: boolean;
    repository?: string | null;
    status: string;
    detail: string;
    workflow: { status: string; name: string; state?: string; url?: string };
    secrets: {
      status: string;
      detail?: string;
      required: { name: string; present: boolean | null }[];
      optional: { name: string; present: boolean | null }[];
      missing: string[];
      optional_missing?: string[];
    };
    variables: { status: string; detail?: string; optional: { name: string; present: boolean | null }[]; present: string[] };
    runs: BackupRun[];
    runs_status?: string;
  };
};
type InternalBackupResult = { status: string; message: string; results: Record<string, { status?: string; error?: string; reason?: string; documents?: number; finishedAt?: string }> };
type GithubBackupResult = { status: string; force: boolean; repository: string; url: string; workflow_run_id?: number };

const BACKUP_HEALTH_KEY = ['admin', 'care', 'backup-health'] as const;
const displayCheckStatus = (status: string) => status === 'ready' ? 'success' : status === 'failed' || status === 'missing' ? 'failed' : status;
const statusText = (status: string) => status === 'ready' ? 'Passed' : status === 'failed' ? 'Failed' : status === 'missing' ? 'Missing' : status === 'warning' ? 'Needs attention' : status === 'unknown' ? 'Not verified' : status;
const ageLabel = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Age unavailable';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h old` : `${hours}h ${minutes}m old`;
};

export function BackupsHealthPage() {
  const { user } = useAuth();
  const canManage = hasScopes(user, ['system:manage']);
  const queryClient = useQueryClient();
  const [confirmInternal, setConfirmInternal] = useState(false);
  const [confirmGithub, setConfirmGithub] = useState(false);
  const [forceGithub, setForceGithub] = useState(false);
  const health = useQuery({
    queryKey: BACKUP_HEALTH_KEY,
    enabled: canManage,
    retry: false,
    queryFn: () => apiClient.get<BackupHealth>('/admin/care/ops/backup/health'),
  });
  const internalRun = useMutation({
    mutationFn: () => apiClient.post<InternalBackupResult>('/admin/care/ops/backup/internal/run', { confirm: true, force: true }),
    onSuccess: async () => {
      setConfirmInternal(false);
      await queryClient.invalidateQueries({ queryKey: BACKUP_HEALTH_KEY });
    },
  });
  const githubRun = useMutation({
    mutationFn: () => apiClient.post<GithubBackupResult>('/admin/care/ops/backup/github/run', { confirm: true, force: forceGithub }),
    onSuccess: async () => {
      setConfirmGithub(false);
      await queryClient.invalidateQueries({ queryKey: BACKUP_HEALTH_KEY });
    },
  });
  const refresh = () => { if (canManage) void health.refetch(); };
  const checks = health.data?.internal?.checks ?? [];
  const internalPreflight = ['config', 'database', 'storage', 'encryption'].every((key) => checks.find((item) => item.key === key)?.status === 'ready');
  const github = health.data?.github;

  return (
    <section className={styles.page}>
      <PageHeader title="Backups and hosting health" onRefresh={refresh} refreshing={health.isFetching} guideRefreshAction />

      <div className={styles.card} data-guide="admin.list">
        <h2>What this page checks</h2>
        <p>Live checks cover the Nest backend database connections, its nightly scheduler, Backblaze B2 access, recent backup markers, and the GitHub Actions fallback. A bucket connection check is read-only; running a backup is what tests the actual encrypted upload and write permissions.</p>
        <p className={styles.sectionMeta}>This page does not read Render or Vercel billing, machine CPU/memory, or provider-level uptime metrics. Check those in the hosting provider dashboard.</p>
      </div>

      {!canManage ? (
        <div className={styles.card}>
          <h2>Live diagnostics are restricted</h2>
          <p>Live backup, database and GitHub checks require the system:manage permission.</p>
        </div>
      ) : null}

      {canManage && health.isPending ? <LoadingNote>Checking database, storage and GitHub backup configuration…</LoadingNote> : null}
      {canManage && health.isError ? (
        <div role="alert" className={styles.card}>
          <h2>Live diagnostics could not be loaded</h2>
          <p>{friendlyError(health.error, 'The live health endpoint did not respond. Check API connectivity and system:manage access.')}</p>
          <ButtonGroup flush><Button variant="outline" onClick={() => void health.refetch()}>Try again</Button></ButtonGroup>
        </div>
      ) : null}

      {canManage && health.data?.internal ? <>
        <div className={styles.section}>
          <div className={styles.healthCheckHead}>
            <h2 className={styles.sectionTitle}>Internal backup and app health</h2>
            <StatusBadge status={health.data.internal.ready ? 'success' : 'warning'}>
              {health.data.internal.ready ? 'Healthy' : 'Needs attention'}
            </StatusBadge>
          </div>
          <p className={styles.sectionMeta}>
            Nightly schedule: {health.data.internal.schedule.enabled ? 'enabled' : 'disabled'} · {String(health.data.internal.schedule.hour).padStart(2, '0')}:{String(health.data.internal.schedule.minute).padStart(2, '0')} ({health.data.internal.schedule.timezone})
          </p>
          <div className={styles.healthGrid} data-guide="admin.list">
            {health.data.internal.checks.map((item) => (
              <article className={styles.healthCheck} key={item.key}>
                <div className={styles.healthCheckHead}>
                  <h3>{item.label}</h3>
                  <StatusBadge status={displayCheckStatus(item.status)}>{statusText(item.status)}</StatusBadge>
                </div>
                <p>{item.detail}</p>
                {item.missing?.length ? <p className={styles.missingVars}>Missing: {item.missing.map((name) => <code key={name}>{name}</code>)}</p> : null}
              </article>
            ))}
          </div>
          <div className={styles.card}>
            <h3>Latest backup markers</h3>
            <p className={styles.sectionMeta}>A marker is written only after the backup object and checksum upload have been verified. The marker confirms upload completion, not a successful restore.</p>
            <div className={styles.markerGrid}>
              {(['primary', 'care'] as const).map((label) => {
                const marker = health.data!.internal.last_backups[label];
                return <div className={styles.markerCard} key={label}>
                  <strong>{label === 'primary' ? 'Primary database' : 'Care database'}</strong>
                  {marker ? <>
                    <StatusBadge status={marker.fresh ? 'success' : 'warning'}>{marker.fresh ? 'Fresh' : 'Stale'}</StatusBadge>
                    <span>{ageLabel(marker.age_seconds)}</span>
                    <span>Source: {marker.source}</span>
                    <span>{marker.documents ?? '—'} documents recorded</span>
                  </> : <span>No valid latest.json backup marker was found.</span>}
                </div>;
              })}
            </div>
          </div>
          <div className={styles.card}>
            <h3>Run an internal backup test</h3>
            <p>This creates a new encrypted dump of the live primary/care database and uploads it to B2, then verifies the uploaded object and marker. It does not restore over, edit or delete the live database. This is a real backup operation and may consume storage and database resources.</p>
            <Checkbox label="I understand this will create and upload a fresh backup of the live database." checked={confirmInternal} onChange={(event) => setConfirmInternal(event.target.checked)} />
            {internalRun.isError ? <p role="alert" className={styles.formError}>{friendlyError(internalRun.error, 'The internal backup did not complete.')}</p> : null}
            {internalRun.data ? <div role="status" className={internalRun.data.status === 'succeeded' ? styles.formOk : styles.formError}>
              <p>{internalRun.data.message}</p>
              <ul className={styles.statusList}>{Object.entries(internalRun.data.results).map(([label, result]) => <li key={label}>{label}: <strong>{result.status ?? 'unknown'}</strong>{result.documents !== undefined ? ` · ${result.documents} documents` : ''}{result.error ? ` · ${result.error}` : ''}{result.reason ? ` · ${result.reason}` : ''}</li>)}</ul>
            </div> : null}
            <Button disabled={!confirmInternal || !internalPreflight || internalRun.isPending} loading={internalRun.isPending} onClick={() => internalRun.mutate()}>
              {internalRun.isPending ? 'Running internal backup…' : 'Run internal backup now'}
            </Button>
            {!internalPreflight ? <p className={styles.sectionMeta}>The test is disabled until the required variables, live databases, B2 access and encryption checks pass.</p> : null}
          </div>
        </div>

        <RestoreDrillPanel />

        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>GitHub Actions fallback</h2>
          <div className={styles.card}>
            <div className={styles.healthCheckHead}>
              <h3>{github?.repository || 'GitHub repository not configured'}</h3>
              <StatusBadge status={displayCheckStatus(github?.status ?? 'unknown')}>{statusText(github?.status ?? 'unknown')}</StatusBadge>
            </div>
            <p>{github?.detail ?? 'GitHub diagnostics are unavailable.'}</p>
            <p>Workflow: <strong>{github?.workflow?.name ?? 'backup.yml'}</strong> · {statusText(github?.workflow?.status ?? 'unknown')}</p>
            {github?.workflow?.url ? <p><a href={github.workflow.url} target="_blank" rel="noreferrer">Open backup workflow on GitHub</a></p> : null}
          </div>
          <div className={styles.card}>
            <h3>Required GitHub repository secrets</h3>
            <p className={styles.sectionMeta}>GitHub only returns secret names, never their values. A “present” result confirms the name exists; the workflow validates non-empty values at run time.</p>
            {github?.secrets.required?.length ? <ul className={styles.secretList}>{github.secrets.required.map((item) => <li key={item.name}><code>{item.name}</code><StatusBadge status={item.present === true ? 'success' : item.present === false ? 'failed' : 'unknown'}>{item.present === true ? 'Present' : item.present === false ? 'Missing' : 'Not verified'}</StatusBadge></li>)}</ul> : null}
            {github?.secrets.status !== 'ready' ? <p>{github?.secrets.detail ?? 'Secret names are not verified. Configure a GitHub token with repository Secrets: read permission.'}</p> : null}
            {github?.secrets.optional?.length ? <>
              <h4>Optional secret</h4>
              <ul className={styles.secretList}>{github.secrets.optional.map((item) => <li key={item.name}><code>{item.name}</code><StatusBadge status={item.present === true ? 'success' : item.present === false ? 'warning' : 'unknown'}>{item.present === true ? 'Present' : item.present === false ? 'Not set' : 'Not verified'}</StatusBadge></li>)}</ul>
              <p className={styles.sectionMeta}>Without <code>BACKUP_SOURCE_URI_CARE</code>, the GitHub fallback skips the separate care database.</p>
            </> : null}
          </div>
          <div className={styles.card}>
            <h3>Optional GitHub Actions variables</h3>
            {github?.variables.optional?.length ? <ul className={styles.secretList}>{github.variables.optional.map((item) => <li key={item.name}><code>{item.name}</code><StatusBadge status={item.present === true ? 'success' : item.present === false ? 'muted' : 'unknown'}>{item.present === true ? 'Present' : item.present === false ? 'Uses default' : 'Not verified'}</StatusBadge></li>)}</ul> : null}
            {github?.variables.status !== 'ready' ? <p>{github?.variables.detail ?? 'GitHub variable names are not verified. Configure Variables: read permission for this check.'}</p> : null}
          </div>
          <div className={styles.card}>
            <h3>Recent backup workflow runs</h3>
            {github?.runs.length ? <ul className={styles.runList}>{github.runs.map((run) => <li key={run.id ?? `${run.run_number}-${run.created_at}`}>
              <div><strong>Run #{run.run_number ?? run.id ?? '—'}</strong><span>{run.event ?? 'event'} · {run.created_at ? dateLabel(run.created_at) : 'time unavailable'}</span></div>
              <StatusBadge status={displayCheckStatus(run.conclusion ?? run.status ?? 'unknown')}>{run.conclusion ?? run.status ?? 'Unknown'}</StatusBadge>
              {run.url ? <a href={run.url} target="_blank" rel="noreferrer">View run</a> : null}
            </li>)}</ul> : <p className={styles.sectionMeta}>{github?.runs_status === 'unknown' ? 'GitHub could not provide workflow run history with the current token.' : 'No backup workflow runs were returned.'}</p>}
          </div>
          <div className={styles.card}>
            <h3>Dispatch a GitHub backup test</h3>
            <p>This sends a workflow-dispatch request to <code>backup.yml</code>. By default, the workflow checks B2 markers and skips databases that already have a recent backup. Tick force to make GitHub run a fresh fallback dump even when markers are recent. The run needs GitHub Actions: write permission and valid repository secrets.</p>
            <Checkbox label="Force a fresh backup even when the existing marker is recent." checked={forceGithub} onChange={(event) => setForceGithub(event.target.checked)} />
            <Checkbox label="I understand this dispatches the backup workflow using the saved GitHub Actions secrets." checked={confirmGithub} onChange={(event) => setConfirmGithub(event.target.checked)} />
            {githubRun.isError ? <p role="alert" className={styles.formError}>{friendlyError(githubRun.error, 'GitHub did not accept the workflow dispatch.')}</p> : null}
            {githubRun.data ? <p role="status" className={styles.formOk}>Workflow dispatch accepted. <a href={githubRun.data.url} target="_blank" rel="noreferrer">Open GitHub Actions</a>. GitHub may take a short time to create the run entry.</p> : null}
            <ButtonGroup flush><Button disabled={!confirmGithub || !github?.configured || githubRun.isPending} loading={githubRun.isPending} onClick={() => githubRun.mutate()}>
              {githubRun.isPending ? 'Dispatching…' : 'Dispatch GitHub backup'}
            </Button></ButtonGroup>
            {!github?.configured ? <p className={styles.sectionMeta}>Set <code>NEST_GITHUB_REPO</code> and <code>NEST_GITHUB_TOKEN</code> on the backend to enable dispatch and status checks.</p> : null}
          </div>
        </div>
        <p className={styles.sectionMeta}>Last checked: {dateLabel(health.data.generated_at)}. A successful upload does not prove the archive can be restored. The automatic restore check above does that after each nightly backup.</p>
      </> : null}

      <p className={styles.sectionMeta}>Next: set how long data is kept in <Link to="/care/data-retention">Data and retention</Link>.</p>
    </section>
  );
}

export function PermissionsPage() {
  const { user: current } = useAuth();
  const users = useQuery({ queryKey: ['admin', 'permissions', 'users'], queryFn: () => apiClient.get<{ items: UserRow[] } | UserRow[]>('/admin/users', { params: { page: 1, page_size: 100 } }), retry: false });
  const scopes = useQuery({ queryKey: ['admin', 'permissions', 'scopes'], queryFn: () => apiClient.get<ScopeRow[]>('/admin/scopes'), retry: false });
  const [query, setQuery] = useState('');
  const userRows = Array.isArray(users.data) ? users.data : (users.data?.items ?? []);
  const scopeRows = scopes.data ?? [];
  const visibleUsers = userRows.filter((item) => `${item.name} ${item.email}`.toLowerCase().includes(query.toLowerCase()));
  const firstScopeId = scopeRows[0]?.id;
  const scopeGroups = new Map<string, ScopeRow[]>();
  for (const scope of scopeRows) {
    const key = (scope.group || 'other').replaceAll('_', ' ');
    scopeGroups.set(key, [...(scopeGroups.get(key) ?? []), scope]);
  }
  return <section className={styles.page}>
    <PageHeader title="Permissions" />
    {!current ? <LoadingNote>Loading current access…</LoadingNote> : null}
    {(users.isError || scopes.isError) ? <div role="alert"><p>The permission matrix could not be fully loaded. Your account may lack users:read or the API may be unavailable.</p><ButtonGroup><Button variant="outline" onClick={() => { void users.refetch(); void scopes.refetch(); }}>Retry</Button></ButtonGroup></div> : null}
    {users.isPending || scopes.isPending ? <LoadingNote>Loading users and resource scopes…</LoadingNote> : null}
    {!users.isPending && !scopes.isPending && !users.isError && !scopes.isError ? <>
      <div className={styles.card}><p><strong>{userRows.length}</strong> users · <strong>{scopeRows.length}</strong> available scopes</p><Field label="Find a person" data-guide="admin.action" value={query} onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)} placeholder="Name or email" /><p>Superadmins are marked explicitly; the check matrix shows direct scopes only. It does not simulate all server-side reach or policy logic.</p></div>
      {visibleUsers.length === 0 ? <p role="status">No people match “{query}”.</p> : <div className={styles.matrixWrap} data-guide="admin.list" role="region" aria-label="Permission matrix (scrolls sideways when there are many people)" tabIndex={0}>
        <table className={styles.matrix}>
          <caption>Direct user scopes (read-only)</caption>
          <thead><tr>
            <th scope="col" className={styles.matrixCorner}>Scope</th>
            {visibleUsers.map((person) => <th scope="col" key={person.id} className={styles.matrixPerson}>
              <span className={styles.matrixName}>{person.name}</span>
              <small>{person.email}</small>
              <span className={styles.matrixTags}>{person.is_superadmin ? <strong>Superadmin</strong> : null}<em>{person.status || '—'}</em></span>
            </th>)}
          </tr></thead>
          {[...scopeGroups.entries()].map(([group, list]) => <tbody key={group}>
            <tr><th scope="rowgroup" colSpan={visibleUsers.length + 1} className={styles.matrixGroup}>{group}</th></tr>
            {list.map((scope) => <tr key={scope.id} data-guide={scope.id === firstScopeId ? 'admin.record' : undefined}>
              <th scope="row" className={styles.matrixScope}>{scope.label || scope.id}<small>{scope.id}</small></th>
              {visibleUsers.map((person) => {
                const granted = person.is_superadmin || person.scopes.includes(scope.id);
                return <td key={person.id} className={granted ? styles.matrixYes : styles.matrixNo} aria-label={`${person.name}: ${scope.id}: ${granted ? 'granted' : 'not granted'}`}>{granted ? '✓' : '—'}</td>;
              })}
            </tr>)}
          </tbody>)}
        </table>
      </div>}
      <p><a href="/users">Manage user assignments in Users and scopes</a>. This matrix is intentionally read-only and never grants permissions.</p>
    </> : null}
  </section>;
}

export function CareSettingCataloguePage() {
  const settings = useQuery({ queryKey: ['admin', 'care-setting-catalogue'], queryFn: () => apiClient.get<{ items: CareSetting[] }>('/admin/care/settings'), retry: false });
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const rows = settings.data?.items ?? [];
  const groups = [...new Set(rows.map((row) => row.group))].sort();
  const filtered = rows.filter((row) => (group === 'all' || row.group === group) && `${row.id} ${row.group} ${row.type}`.toLowerCase().includes(query.toLowerCase()));
  return <section className={styles.page}><PageHeader title="Care setting catalogue" />
    {settings.isPending ? <LoadingNote>Loading setting catalogue…</LoadingNote> : null}
    {settings.isError ? <div role="alert"><p>Catalogue unavailable. Confirm carecfg:read access and API connectivity.</p><ButtonGroup><Button variant="outline" onClick={() => void settings.refetch()}>Retry</Button></ButtonGroup></div> : null}
    {settings.data ? <><FilterBar label="Filter settings" meta={`${rows.length} registered settings`}><Field label="Search settings" data-guide="admin.action" type="search" className={filterBarGrow} value={query} onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)} placeholder="Key, group or type" /><Field kind="select" label="Group" value={group} onChange={(e) => setGroup(e.target.value)}><option value="all">All groups</option>{groups.map((item) => <option key={item}>{item}</option>)}</Field></FilterBar>
    <DataTable
    columns={[
      { key: 'setting', header: 'Setting', cell: (row) => row.id },
      { key: 'group', header: 'Group', cell: (row) => row.group },
      { key: 'type', header: 'Type', cell: (row) => row.type },
      { key: 'current-value', header: 'Current value', cell: (row) => <code>{JSON.stringify(row.value)}</code> },
      { key: 'source', header: 'Source', cell: (row) => row.source },
      { key: 'default', header: 'Default', cell: (row) => <code>{JSON.stringify(row.default)}</code> },
      { key: 'override-levels', header: 'Override levels', cell: (row) => row.overridable_at.join(', ') || 'None' },
      { key: 'go-live', header: 'Go-live', cell: (row) => row.required_before_go_live ? 'Required' : '—' },
    ]}
    rows={filtered}
    getRowKey={(row) => row.id}
    guideList
    guideRecordKey="retention.photos_months"
    labels={{ caption: 'Care settings schema and current values', loading: 'Loading…', empty: 'Nothing to show.' }}
  /></> : null}
  </section>;
}

export function DataRetentionPage() {
  const { user } = useAuth();
  const canWrite = hasScopes(user, ['carecfg:write']);
  const data = useReadiness();
  return (
    <section className={styles.page}>
      <PageHeader title="Data and retention" onRefresh={data.refetch} refreshing={data.fetching} />
      <div className={styles.card}>
        <h2>How long each kind of data is kept</h2>
        <p>Set a number of months for each kind of data. Saving sets the policy only. It does not show that a deletion job has run.</p>
      </div>
      <ReadinessSection data={data} include={(id) => id.startsWith('retention.')} noun="retention periods" canWrite={canWrite} />
      <div className={styles.card}>
        <h2>Requests and consent</h2>
        <p>Handle requests from clients in Data requests. Privacy and consent wording is set in Care readiness.</p>
        <p><Link to="/care/data-requests">Open data requests</Link> · <Link to="/care/readiness">Open care readiness</Link> · <Link to="/backups">Open backups and hosting</Link></p>
      </div>
    </section>
  );
}
