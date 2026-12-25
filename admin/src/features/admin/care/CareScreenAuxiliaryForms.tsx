import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { FilterBar } from '../../../components/admin/FilterBar';
import type { AuditFilters } from './careScreenTypes';
import { apiAssetUrl } from '../../../admin-native/apiAssetUrl';
import { isDemo } from '../../../shared/guide/isDemo';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

export function NurseAccountActions({
  canInvite,
  isSuperadmin,
  onInvite,
  onCreate,
}: {
  canInvite: boolean;
  isSuperadmin: boolean;
  onInvite: () => void;
  onCreate: () => void;
}) {
  return (
    <div className="care-form">
      <h2>Nurse accounts</h2>
      <p>Open a nurse profile to review assignments, registered devices, and consent records.</p>
      {canInvite || isSuperadmin ? (
        <ButtonGroup>
          {canInvite ? <Button type="button" onClick={onInvite}>Invite nurse</Button> : null}
          {isSuperadmin ? (
            <Button type="button" variant="outline" onClick={onCreate}>
              Create nurse with password
            </Button>
          ) : null}
        </ButtonGroup>
      ) : null}
    </div>
  );
}

export function SosRosterForm({
  canWrite,
  onSave,
  onInvalid,
}: {
  canWrite: boolean;
  onSave: (value: unknown) => Promise<void>;
  onInvalid: (message: string) => void;
}) {
  return (
    <div className="care-actions">
      {canWrite ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const input = event.currentTarget.elements.namedItem('roster') as HTMLTextAreaElement;
            try {
              await onSave(JSON.parse(input.value));
            } catch {
              onInvalid('On-call roster must be valid JSON.');
            }
          }}
        >
          <Field label="On-call roster JSON" name="roster" kind="textarea" defaultValue="{}" />
          <Button type="submit">Save roster</Button>
        </form>
      ) : null}
      <p>
        Test delivery uses the configured <code>sms.test_number</code> and does not create an SOS case.
      </p>
    </div>
  );
}

export function VisitReportFilters({
  nurseId,
  onNurseIdChange,
  clientId,
  onClientIdChange,
  from,
  onFromChange,
  to,
  onToChange,
  canExport,
  onPreview,
}: {
  nurseId: string;
  onNurseIdChange: (value: string) => void;
  clientId: string;
  onClientIdChange: (value: string) => void;
  from: string;
  onFromChange: (value: string) => void;
  to: string;
  onToChange: (value: string) => void;
  canExport: boolean;
  onPreview: () => void;
}) {
  return (
    <>
      <FilterBar
        label="Visit report filters"
        onSubmit={onPreview}
        actions={
          <>
            <Button type="submit">Preview</Button>
            {canExport ? (
              <Button
                type="button"
                variant="outline"
                data-guide="admin.action"
                onClick={() => {
                  if (isDemo()) {
                    window.dispatchEvent(new CustomEvent('nest-demo:disabled', { detail: 'Downloads are disabled in practice.' }));
                    return;
                  }
                  const query = new URLSearchParams({ format: 'csv' });
                  if (nurseId) query.set('nurse', nurseId);
                  if (clientId) query.set('client', clientId);
                  if (from) query.set('from', from);
                  if (to) query.set('to', to);
                  window.location.assign(apiAssetUrl(`/api/v1/admin/care/reports/visits?${query.toString()}`));
                }}
              >
                Download CSV
              </Button>
            ) : null}
          </>
        }
      >
        <Field label="Nurse ID" value={nurseId} onChange={(event) => onNurseIdChange(event.target.value)} />
        <Field label="Client ID" value={clientId} onChange={(event) => onClientIdChange(event.target.value)} />
        <Field label="From" type="date" value={from} onChange={(event) => onFromChange(event.target.value)} />
        <Field label="To" type="date" value={to} onChange={(event) => onToChange(event.target.value)} />
      </FilterBar>
      <p className="stage-muted">
        Exports are audited and require <code>care-reports:export</code>.
      </p>
    </>
  );
}

export function AuditFiltersForm({
  filters,
  onChange,
  onApply,
}: {
  filters: AuditFilters;
  onChange: (filters: AuditFilters) => void;
  onApply: () => void;
}) {
  const update = (key: keyof AuditFilters, value: string) =>
    onChange({ ...filters, [key]: value, cursor: '' });

  return (
    <FilterBar
      label="Audit filters"
      onSubmit={onApply}
      actions={<Button type="submit">Apply filters</Button>}
    >
      <Field label="Actor ID" value={filters.actor} onChange={(event) => update('actor', event.target.value)} />
      <Field label="Entity type" value={filters.entity} onChange={(event) => update('entity', event.target.value)} />
      <Field label="Entity ID" value={filters.entityId} onChange={(event) => update('entityId', event.target.value)} />
      <Field label="From" type="date" value={filters.from} onChange={(event) => update('from', event.target.value)} />
      <Field label="To" type="date" value={filters.to} onChange={(event) => update('to', event.target.value)} />
      <Field
        label="Severity"
        value={filters.severity}
        onChange={(event) => update('severity', event.target.value)}
        placeholder="info / warning / error / critical"
      />
      <Field
        label="Event type"
        value={filters.eventType}
        onChange={(event) => update('eventType', event.target.value)}
        placeholder="activity / error / security / system"
      />
      <Field
        label="Source"
        value={filters.source}
        onChange={(event) => update('source', event.target.value)}
        placeholder="user / api / scheduler / integration"
      />
      <Field
        label="Outcome"
        value={filters.outcome}
        onChange={(event) => update('outcome', event.target.value)}
        placeholder="success / failure / blocked"
      />
    </FilterBar>
  );
}
