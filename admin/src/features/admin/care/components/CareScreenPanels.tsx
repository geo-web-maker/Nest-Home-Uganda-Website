/* eslint-disable @typescript-eslint/no-explicit-any */
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { Field } from '@shared/components/ui/Field';
import { FilterBar } from '../../../../components/admin/FilterBar';
import { CareFormsCopyLog } from '../settings/CareFormsCopyLog';
import { ReadinessChecklist, type ReadinessItem, type SettingRow } from '../ReadinessChecklist';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

type Setting = Record<string, any>;
type Readiness = Record<string, any> | null;

/** Editable care configuration list; saving and refresh remain owned by CareScreenContent. */
export function CareSettingsPanel({
  settings,
  canWrite,
  canRead,
  onSave,
}: {
  settings: Setting[];
  canWrite: boolean;
  canRead: boolean;
  onSave: (id: string, value: any) => Promise<void>;
}) {
  return (
    <div className="care-settings" data-guide="admin.list">
      {settings.map((setting) => (
        <form
          key={setting.id}
          className="care-setting"
          data-guide={setting.id === 'retention.photos_months' ? 'admin.record' : undefined}
          onSubmit={async (event) => {
            event.preventDefault();
            if (!canWrite) return;
            const input = event.currentTarget.elements.namedItem('value') as HTMLInputElement;
            let value: any = input.value;
            if (setting.type === 'boolean') value = input.checked;
            if (setting.type === 'integer') value = Number(input.value);
            await onSave(setting.id, value);
          }}
        >
          <Field
            label={setting.id}
            name="value"
            defaultValue={setting.type === 'boolean' ? undefined : setting.value}
            type={setting.type === 'integer' ? 'number' : 'text'}
            disabled={!canWrite}
          />
          {setting.type === 'boolean' && (
            <Checkbox
              label={`${setting.id} enabled`}
              hideLabel
              name="value"
              defaultChecked={Boolean(setting.value)}
              disabled={!canWrite}
            />
          )}
          <small>Source: {setting.source}; group: {setting.group}</small>
          {canWrite && <ButtonGroup flush><Button type="submit" data-guide={setting.id === 'retention.photos_months' ? 'admin.action' : undefined}>Save</Button></ButtonGroup>}
        </form>
      ))}
      {canRead && <CareFormsCopyLog />}
    </div>
  );
}

/** Go-live checklist: every missing item carries the control to finish it. */
export function CareReadinessPanel({
  readiness,
  settings = [],
  canWrite = false,
  onSave,
}: {
  readiness: Readiness;
  settings?: Setting[];
  canWrite?: boolean;
  onSave?: (id: string, value: unknown) => Promise<void>;
}) {
  const items = (readiness?.items ?? []) as ReadinessItem[];
  if (!readiness) return <p role="status">Loading checks…</p>;
  return (
    <ReadinessChecklist
      items={items}
      settings={settings as SettingRow[]}
      canWrite={canWrite && Boolean(onSave)}
      onSave={onSave ?? (async () => {})}
      noun="go-live checks"
      grouped
    />
  );
}

type ClientChoice = { id?: string; display_name?: string; name?: string };

/** Client data export: pick the client by name. The ID is shown, never typed. */
export function CareDataRequestPanel({
  clientId,
  clients,
  clientsFailed = false,
  selected,
  onClientIdChange,
  onPreview,
}: {
  clientId: string;
  clients: ClientChoice[];
  /** The list could not be loaded: fall back to typing an ID so the screen still works. */
  clientsFailed?: boolean;
  selected: Record<string, any> | null;
  onClientIdChange: (value: string) => void;
  onPreview: () => void;
}) {
  const named = clients
    .filter((client): client is ClientChoice & { id: string } => Boolean(client.id))
    .map((client) => ({ id: client.id, name: String(client.display_name ?? client.name ?? 'Unnamed client') }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const current = named.find((client) => client.id === clientId);
  return (
    <>
      <div data-guide="admin.list">
      <FilterBar
        label="Client data export"
        onSubmit={onPreview}
        actions={<Button type="submit" data-guide="admin.action" disabled={!clientId.trim()}>Preview export</Button>}
      >
        <div data-guide="admin.record">
        {clientsFailed ? (
          <Field label="Client ID" value={clientId} onChange={(event) => onClientIdChange(event.target.value)} />
        ) : (
          <Field kind="select" label="Client" value={clientId} onChange={(event) => onClientIdChange(event.target.value)}>
            <option value="">{named.length ? 'Choose a client' : 'No clients yet'}</option>
            {named.map((client) => (
              <option key={client.id} value={client.id}>{`${client.name} (${client.id})`}</option>
            ))}
          </Field>
        )}
        </div>
      </FilterBar>
      </div>
      {current && <p className="care-data-client">Client ID: <code>{current.id}</code></p>}
      {clientsFailed && <p role="status">The client list could not be loaded, so type the client ID instead.</p>}
      {selected && <pre className="care-data-export">{JSON.stringify(selected, null, 2)}</pre>}
    </>
  );
}
