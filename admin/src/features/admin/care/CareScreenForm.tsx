import { CareDataRequestPanel, CareReadinessPanel, CareSettingsPanel } from './components/CareScreenPanels';
import { CareClientCreateForm } from './clients/CareClientCreateForm';
import { CarePlacesForm } from './places/CarePlacesForm';
import { CareVisitScheduleForm } from './visits/CareVisitScheduleForm';
import {
  AuditFiltersForm,
  NurseAccountActions,
  SosRosterForm,
  VisitReportFilters,
} from './CareScreenAuxiliaryForms';
import type { AuditFilters, CareAction, CareRow } from './careScreenTypes';
import type { ScreenKey } from './careScreenConfig';

type Coordinates = { lat: string; lng: string; radius: string };

type CareScreenFormProps = {
  screen: ScreenKey;
  rows: CareRow[];
  agreements: CareRow[];
  canWriteClients: boolean;
  canReadAgreements: boolean;
  canWritePlaces: boolean;
  canWriteVisits: boolean;
  canWriteNurses: boolean;
  isSuperadmin: boolean;
  canWriteCareConfig: boolean;
  canReadCareConfig: boolean;
  canExportReports: boolean;
  clientId: string;
  onClientIdChange: (value: string) => void;
  nurseId: string;
  onNurseIdChange: (value: string) => void;
  placeId: string;
  onPlaceIdChange: (value: string) => void;
  start: string;
  onStartChange: (value: string) => void;
  end: string;
  onEndChange: (value: string) => void;
  clientOptions: CareRow[];
  nurseOptions: CareRow[];
  placeOptions: CareRow[];
  mapTileUrl: string;
  coords: Coordinates;
  onCoordsChange: (value: Coordinates) => void;
  stayPlaceId: string;
  onStayPlaceIdChange: (value: string) => void;
  stayStart: string;
  onStayStartChange: (value: string) => void;
  onAction: CareAction;
  onInviteNurse: () => void;
  onCreateNurse: () => void;
  onError: (message: string) => void;
  reportFrom: string;
  onReportFromChange: (value: string) => void;
  reportTo: string;
  onReportToChange: (value: string) => void;
  onPreviewReport: () => void;
  auditFilters: AuditFilters;
  onAuditFiltersChange: (filters: AuditFilters) => void;
  onApplyAuditFilters: () => void;
  settings: CareRow[];
  onSaveSetting: (id: string, value: unknown) => Promise<void>;
  /** Like onSaveSetting, but throws on failure so the checklist can show the error beside the field. */
  onSaveSettingStrict: (id: string, value: unknown) => Promise<void>;
  clientsFailed?: boolean;
  readiness: CareRow | null;
  selected: CareRow | null;
  onSelectedChange: (value: CareRow | null) => void;
  onPreviewData: () => Promise<void>;
};

/** Routes each care feature to a focused screen form while CareScreenPage owns data and actions. */
export function CareScreenForm({
  screen,
  rows,
  agreements,
  canWriteClients,
  canReadAgreements,
  canWritePlaces,
  canWriteVisits,
  canWriteNurses,
  isSuperadmin,
  canWriteCareConfig,
  canReadCareConfig,
  canExportReports,
  clientId,
  onClientIdChange,
  nurseId,
  onNurseIdChange,
  placeId,
  onPlaceIdChange,
  start,
  onStartChange,
  end,
  onEndChange,
  clientOptions,
  nurseOptions,
  placeOptions,
  mapTileUrl,
  coords,
  onCoordsChange,
  stayPlaceId,
  onStayPlaceIdChange,
  stayStart,
  onStayStartChange,
  onAction,
  onInviteNurse,
  onCreateNurse,
  onError,
  reportFrom,
  onReportFromChange,
  reportTo,
  onReportToChange,
  onPreviewReport,
  auditFilters,
  onAuditFiltersChange,
  onApplyAuditFilters,
  settings,
  onSaveSetting,
  onSaveSettingStrict,
  clientsFailed,
  readiness,
  selected,
  onPreviewData,
}: CareScreenFormProps) {
  switch (screen) {
    case 'clients':
      return canWriteClients ? (
        <CareClientCreateForm
          agreements={agreements}
          canReadAgreements={canReadAgreements}
          onCreate={(payload) => onAction('/admin/care/clients', payload)}
        />
      ) : null;
    case 'places':
      return canWritePlaces || canWriteClients ? (
        <CarePlacesForm
          rows={rows}
          canWritePlaces={canWritePlaces}
          canWriteClients={canWriteClients}
          clientId={clientId}
          onClientIdChange={onClientIdChange}
          mapTileUrl={mapTileUrl}
          coords={coords}
          onCoordsChange={onCoordsChange}
          stayPlaceId={stayPlaceId}
          onStayPlaceIdChange={onStayPlaceIdChange}
          stayStart={stayStart}
          onStayStartChange={onStayStartChange}
          onAction={onAction}
        />
      ) : null;
    case 'visits':
      return canWriteVisits ? (
        <CareVisitScheduleForm
          clientOptions={clientOptions}
          nurseOptions={nurseOptions}
          placeOptions={placeOptions}
          clientId={clientId}
          onClientIdChange={onClientIdChange}
          nurseId={nurseId}
          onNurseIdChange={onNurseIdChange}
          placeId={placeId}
          onPlaceIdChange={onPlaceIdChange}
          start={start}
          onStartChange={onStartChange}
          end={end}
          onEndChange={onEndChange}
          onSchedule={(payload) => onAction('/admin/care/visits', payload)}
        />
      ) : null;
    case 'nurses':
      return (
        <NurseAccountActions
          canInvite={canWriteNurses}
          isSuperadmin={isSuperadmin}
          onInvite={onInviteNurse}
          onCreate={onCreateNurse}
        />
      );
    case 'sos':
      return (
        <SosRosterForm
          canWrite={canWriteCareConfig}
          onSave={(value) => onAction('/admin/care/settings/sos.on_call_contacts', { value }, 'put')}
          onInvalid={onError}
        />
      );
    case 'reports':
      return (
        <VisitReportFilters
          nurseId={nurseId}
          onNurseIdChange={onNurseIdChange}
          clientId={clientId}
          onClientIdChange={onClientIdChange}
          from={reportFrom}
          onFromChange={onReportFromChange}
          to={reportTo}
          onToChange={onReportToChange}
          canExport={canExportReports}
          onPreview={onPreviewReport}
        />
      );
    case 'audit':
      return (
        <AuditFiltersForm
          filters={auditFilters}
          onChange={onAuditFiltersChange}
          onApply={onApplyAuditFilters}
        />
      );
    case 'settings':
      return (
        <CareSettingsPanel
          settings={settings}
          canWrite={canWriteCareConfig}
          canRead={canReadCareConfig}
          onSave={onSaveSetting}
        />
      );
    case 'readiness':
      return <CareReadinessPanel readiness={readiness} settings={settings} canWrite={canWriteCareConfig} onSave={onSaveSettingStrict} />;
    case 'data':
      return (
        <CareDataRequestPanel
          clientId={clientId}
          clients={clientOptions}
          clientsFailed={clientsFailed}
          selected={selected}
          onClientIdChange={onClientIdChange}
          onPreview={onPreviewData}
        />
      );
    default:
      return null;
  }
}
