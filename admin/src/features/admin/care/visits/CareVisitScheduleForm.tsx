import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import type { CareRow } from '../careScreenTypes';

export function CareVisitScheduleForm({
  clientOptions,
  nurseOptions,
  placeOptions,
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
  onSchedule,
}: {
  clientOptions: CareRow[];
  nurseOptions: CareRow[];
  placeOptions: CareRow[];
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
  onSchedule: (payload: CareRow) => Promise<void>;
}) {
  return (
    <form
      className="care-form"
      onSubmit={async (event) => {
        event.preventDefault();
        await onSchedule({
          id: crypto.randomUUID(),
          client_id: clientId,
          nurse_id: nurseId,
          place_id: placeId,
          scheduled_start: new Date(start).toISOString(),
          scheduled_end: new Date(end).toISOString(),
          instructions: '',
          confirm_overlap: false,
          adhoc: false,
        });
      }}
    >
      <Field
        kind="select"
        label="Client"
        value={clientId}
        onChange={(event) => onClientIdChange(event.target.value)}
        required
        requiredLabel="required"
      >
        <option value="">Select client</option>
        {clientOptions.map((row) => (
          <option key={row.id} value={row.id}>
            {row.display_name ?? row.name ?? row.id}
          </option>
        ))}
      </Field>
      <Field
        kind="select"
        label="Nurse"
        value={nurseId}
        onChange={(event) => onNurseIdChange(event.target.value)}
        required
        requiredLabel="required"
      >
        <option value="">Select nurse</option>
        {nurseOptions.map((row) => (
          <option key={row.user_id ?? row.id} value={row.user_id ?? row.id}>
            {row.name ?? row.staff_number ?? row.user_id ?? row.id}
          </option>
        ))}
      </Field>
      <Field
        kind="select"
        label="Place"
        value={placeId}
        onChange={(event) => onPlaceIdChange(event.target.value)}
        required
        requiredLabel="required"
      >
        <option value="">Select place</option>
        {placeOptions.map((row) => (
          <option key={row.id} value={row.id}>
            {row.label ?? row.id}
          </option>
        ))}
      </Field>
      <Field
        label="Start"
        type="datetime-local"
        value={start}
        onChange={(event) => onStartChange(event.target.value)}
        required
        requiredLabel="required"
      />
      <Field
        label="End"
        type="datetime-local"
        value={end}
        onChange={(event) => onEndChange(event.target.value)}
        required
        requiredLabel="required"
      />
      <Button type="submit" disabled={!clientId || !nurseId || !placeId || !start || !end}>
        Schedule visit
      </Button>
    </form>
  );
}
