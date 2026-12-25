/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { apiClient, takeQueuedFlag } from '@shared/lib/api/client';
import { useCachedGet, savedLabel } from '../../../admin-native/cachedGet';
import { friendlyError } from '../../../admin-native/connection';
import { apiAssetUrl } from '../../../admin-native/apiAssetUrl';
import { CareTable } from './components/CareTable';
import { CareSheet } from './components/CareSheet';
import { buildCareScreenColumns } from './components/CareScreenColumns';
import { CARE_SCREEN_PATHS, CARE_SCREEN_SCOPES, endpoint, titles, type ScreenKey } from './careScreenConfig';
import { CreateNurseSheet } from './nurses/CreateNurseSheet';
import { InviteNurseSheet } from './nurses/InviteNurseSheet';
import { PageHeader } from '../../../components/admin/PageHeader';
import { FilterBar, filterBarGrow } from '../../../components/admin/FilterBar';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { VisitReviewPage } from './VisitReviewPage';
import { VisitListPage } from './VisitListAndPhotosPages';
import { RequireScopes } from '../auth/guards';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import './care.css';
import './care-screen.css';
import { Notice } from '@shared/components/dialogs/Notice';
import { CareScreenForm } from './CareScreenForm';
import type { CareRow } from './careScreenTypes';
import { TotpGate } from '@shared/components/security/TotpGate';

export { CARE_SCREEN_PATHS, CARE_SCREEN_SCOPES };

type Row = CareRow;
function CareScreenContent({ screen }: { screen: ScreenKey }) {
  const { t } = useTranslation('admin');
  const { user } = useAuth();
  const navigate = useNavigate();
  const { get, staleAt } = useCachedGet();
  const [rows, setRows] = useState<Row[]>([]);
  const [nextCursor, setNextCursor] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<Row | null>(null);
  const [mapTileUrl, setMapTileUrl] = useState('');
  const [coords, setCoords] = useState({ lat: '', lng: '', radius: '150' });
  const [clientOptions, setClientOptions] = useState<Row[]>([]);
  const [agreementOptions, setAgreementOptions] = useState<Row[]>([]);
  const [nurseOptions, setNurseOptions] = useState<Row[]>([]);
  const [placeOptions, setPlaceOptions] = useState<Row[]>([]);
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [stayPlaceId, setStayPlaceId] = useState('');
  const [stayStart, setStayStart] = useState('');
  const [clientId, setClientId] = useState('');
  const [nurseId, setNurseId] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [settings, setSettings] = useState<Row[]>([]);
  const [readiness, setReadiness] = useState<Row | null>(null);
  const [clientsFailed, setClientsFailed] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [auditFilters, setAuditFilters] = useState({
    actor: '',
    entity: '',
    entityId: '',
    from: '',
    to: '',
    severity: '',
    eventType: '',
    source: '',
    outcome: '',
    cursor: '',
  });

  async function load() {
    setLoading(true);
    setError('');
    try {
      const result: any = await get(endpoint[screen], {
        params:
          screen === 'audit'
            ? {
                actor_id: auditFilters.actor || undefined,
                item_type: auditFilters.entity || undefined,
                item_id: auditFilters.entityId || undefined,
                from: auditFilters.from || undefined,
                to: auditFilters.to || undefined,
                severity: auditFilters.severity || undefined,
                event_type: auditFilters.eventType || undefined,
                source: auditFilters.source || undefined,
                outcome: auditFilters.outcome || undefined,
                cursor: auditFilters.cursor || undefined,
                page_size: 25,
              }
            : screen === 'visits'
              ? {
                  status: filter || undefined,
                  nurse_id: nurseId || undefined,
                  client_id: clientId || undefined,
                }
              : screen === 'reports'
                ? {
                    nurse: nurseId || undefined,
                    client: clientId || undefined,
                    from: reportFrom || undefined,
                    to: reportTo || undefined,
                    format: 'json',
                  }
                : screen === 'alerts'
                  ? { status: filter || 'open' }
                  : screen === 'timesheets'
                    ? { nurse_id: nurseId || undefined, status: filter || undefined }
                    : undefined,
      });
      setRows(Array.isArray(result) ? result : (result.items ?? []));
      setNextCursor(result.next_cursor ?? '');
      if (screen === 'settings') setSettings(result.items ?? []);
      if (screen === 'clients' && hasScopes(user, ['clients:write']) && hasScopes(user, ['agreements:read'])) {
        try {
          const agreements: any = await get('/admin/agreements', { params: { status: 'completed', limit: 100 } });
          setAgreementOptions(agreements.items ?? []);
        } catch { setAgreementOptions([]); }
      }
      if (screen === 'readiness') {
        setReadiness(result);
        try {
          const cfg: any = await get('/admin/care/settings');
          setSettings(cfg.items ?? []);
        } catch { setSettings([]); }
      }
      if (screen === 'data') {
        try {
          const c: any = await get('/admin/care/clients');
          setClientOptions(Array.isArray(c) ? c : (c.items ?? []));
          setClientsFailed(false);
        } catch { setClientOptions([]); setClientsFailed(true); }
      }
      if (screen === 'visits') {
        const c: any = await get('/admin/care/clients');
        const n: any = await get('/admin/care/nurses');
        setClientOptions(c.items ?? c ?? []);
        setNurseOptions(n.items ?? n ?? []);
        if (clientId) {
          const p: any = await get(
            `/admin/care/clients/${encodeURIComponent(clientId)}/places`,
          );
          setPlaceOptions(p.items ?? []);
        }
      }
      if (screen === 'places') {
        try {
          const cfg: any = await get('/admin/care/settings');
          const map = cfg.items?.find((x: any) => x.id === 'care.map_tile_url');
          setMapTileUrl(String(map?.value ?? ''));
        } catch {
          setMapTileUrl('');
        }
      }
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, filter, nurseId, clientId, reportFrom, reportTo, auditFilters.cursor]);
  const visibleRows = useMemo(
    () =>
      filter && !['visits', 'alerts', 'timesheets'].includes(screen)
        ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(filter.toLowerCase()))
        : rows,
    [rows, filter, screen],
  );
  const columns = buildCareScreenColumns({
    screen,
    visibleRows,
    user,
    navigate,
    setSelected,
    setNotice,
    setError,
    load,
    act,
  });
  async function act(path: string, body: Row = {}, method: 'post' | 'patch' | 'put' = 'post') {
    try {
      setNotice('');
      if (method === 'patch') await apiClient.patch(path, body);
      else if (method === 'put') await apiClient.put(path, body);
      else await apiClient.post(path, body);
      if (takeQueuedFlag()) { setNotice('Saved on this device. It will send when the connection returns.'); return; }
      setNotice('Action completed.');
      await load();
    } catch (e) {
      setError(friendlyError(e, 'Action failed'));
    }
  }

  return (
    <>
      <PageHeader title={titles[screen]} onRefresh={() => void load()} refreshing={loading} guideRefreshAction={screen === 'places'} />
      {staleAt && <Notice role={null}>{savedLabel(staleAt)}</Notice>}
      {error && (
        <Notice tone="error">
          {error}
        </Notice>
      )}
      {notice && (
        <Notice>
          {notice}
        </Notice>
      )}
      <CareScreenForm
        screen={screen}
        rows={rows}
        agreements={agreementOptions}
        canWriteClients={hasScopes(user, ['clients:write'])}
        canReadAgreements={hasScopes(user, ['agreements:read'])}
        canWritePlaces={hasScopes(user, ['places:write'])}
        canWriteVisits={hasScopes(user, ['visits:write'])}
        canWriteNurses={hasScopes(user, ['nurses:write'])}
        isSuperadmin={Boolean(user?.is_superadmin)}
        canWriteCareConfig={hasScopes(user, ['carecfg:write'])}
        canReadCareConfig={hasScopes(user, ['carecfg:read'])}
        canExportReports={hasScopes(user, ['care-reports:export'])}
        clientId={clientId}
        onClientIdChange={setClientId}
        nurseId={nurseId}
        onNurseIdChange={setNurseId}
        placeId={placeId}
        onPlaceIdChange={setPlaceId}
        start={start}
        onStartChange={setStart}
        end={end}
        onEndChange={setEnd}
        clientOptions={clientOptions}
        nurseOptions={nurseOptions}
        placeOptions={placeOptions}
        mapTileUrl={mapTileUrl}
        coords={coords}
        onCoordsChange={setCoords}
        stayPlaceId={stayPlaceId}
        onStayPlaceIdChange={setStayPlaceId}
        stayStart={stayStart}
        onStayStartChange={setStayStart}
        onAction={act}
        onInviteNurse={() => setInviteOpen(true)}
        onCreateNurse={() => setCreateOpen(true)}
        onError={setError}
        reportFrom={reportFrom}
        onReportFromChange={setReportFrom}
        reportTo={reportTo}
        onReportToChange={setReportTo}
        onPreviewReport={() => void load()}
        auditFilters={auditFilters}
        onAuditFiltersChange={setAuditFilters}
        onApplyAuditFilters={() => void load()}
        settings={settings}
        onSaveSetting={(id, value) => act(`/admin/care/settings/${encodeURIComponent(id)}`, { value }, 'put')}
        onSaveSettingStrict={async (id, value) => {
          await apiClient.put(`/admin/care/settings/${encodeURIComponent(id)}`, { value });
          await load();
        }}
        clientsFailed={clientsFailed}
        readiness={readiness}
        selected={selected}
        onSelectedChange={setSelected}
        onPreviewData={async () => {
          const result: any = await apiClient.get(
            `/admin/care/data-requests/clients/${encodeURIComponent(clientId)}/export`,
          );
          setSelected(result);
          setNotice('Client data export prepared and audited.');
        }}
      />
      {screen === 'nurses' && inviteOpen && (
        <InviteNurseSheet
          onClose={() => setInviteOpen(false)}
          onCreated={() => {
            setInviteOpen(false);
            setNotice('Nurse invitation created.');
            void load();
          }}
        />
      )}
      {screen === 'nurses' && createOpen && (
        <CreateNurseSheet
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            setNotice('Nurse account created. They can sign in with the password you set.');
            void load();
          }}
        />
      )}
      {screen === 'photos' && (
        <Notice tone="success" role={null}>
          Photos are private by default. Open a row to request its short-lived audited stream;
          hidden/expired photos are excluded.
        </Notice>
      )}
      {screen === 'timesheets' && (
        <Notice tone="success" role={null}>
          Approved timesheets are locked. Export is available only after approval.
        </Notice>
      )}
      {screen === 'flags' && (
        <FilterBar label="Flag filters" role="search">
          <Field className={filterBarGrow} label="Search flags" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </FilterBar>
      )}
      {screen !== 'settings' && screen !== 'readiness' && screen !== 'data' && (
        <>
          {screen === 'places' && <h2 className="care-places-list-title">Clients and their places</h2>}
          <CareTable
            columns={columns}
            rows={visibleRows}
            getRowKey={(r) => String(r.id ?? JSON.stringify(r))}
            loading={loading}
            guideRecordKey={({ clients: 'DEMO-CLIENT-001', places: 'DEMO-PLACE-001', nurses: 'DEMO-NURSE-001', visits: 'DEMO-VISIT-001' } as Record<string, string | undefined>)[screen]}
            labels={{
              caption: `${titles[screen]} table`,
              loading: 'Loading',
              empty: t('care.empty'),
            }}
          />
          {screen === 'audit' && nextCursor && (
            <Button
              type="button"
              onClick={() => setAuditFilters({ ...auditFilters, cursor: nextCursor })}
            >
              Next page
            </Button>
          )}
        </>
      )}
      {selected && screen !== 'data' && (
        <CareSheet title={`${titles[screen]} details`} onClose={() => setSelected(null)}>
          {screen === 'photos' && selected.original_path?.path && (
            <img
              src={apiAssetUrl(selected.original_path.path)}
              alt="Private visit photo"
              loading="lazy"
              className="care-private-photo"
            />
          )}
          <pre>{JSON.stringify(selected, null, 2)}</pre>
        </CareSheet>
      )}
    </>
  );
}

export function CareScreenPage({ screen }: { screen: ScreenKey }) {
  return screen === 'audit'
    ? <TotpGate><CareScreenContent screen={screen} /></TotpGate>
    : <CareScreenContent screen={screen} />;
}

export function CareScreenRouter() {
  const location = useLocation();
  const tail = location.pathname.replace(/^\/care\/?/, '');
  if (tail === 'visits')
    return (
      <RequireScopes scopes={CARE_SCREEN_SCOPES.visits}>
        <VisitListPage />
      </RequireScopes>
    );
  if (tail.startsWith('visits/') && tail !== 'visits/')
    return (
      <RequireScopes scopes={CARE_SCREEN_SCOPES.visits}>
        <VisitReviewPage />
      </RequireScopes>
    );
  const screen = (Object.entries(CARE_SCREEN_PATHS).find(
    ([, p]) => tail === p || tail.startsWith(`${p}/`),
  )?.[0] ?? 'clients') as ScreenKey;
  return (
    <RequireScopes scopes={CARE_SCREEN_SCOPES[screen]}>
      <CareScreenPage screen={screen} />
    </RequireScopes>
  );
}
