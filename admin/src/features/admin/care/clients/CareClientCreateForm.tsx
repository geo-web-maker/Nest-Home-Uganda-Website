import { useTranslation } from 'react-i18next';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import type { CareRow } from '../careScreenTypes';

export function CareClientCreateForm({
  agreements,
  canReadAgreements,
  onCreate,
}: {
  agreements: CareRow[];
  canReadAgreements: boolean;
  onCreate: (payload: CareRow) => Promise<void>;
}) {
  const { t } = useTranslation('admin');

  return (
    <form
      className="care-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        await onCreate({
          id: crypto.randomUUID(),
          display_name: String(data.get('name') || ''),
          notes_for_nurse: String(data.get('notes') || ''),
          patient_type: String(data.get('patient_type') || 'General'),
          agreement_id: String(data.get('agreement_id') || '') || null,
        });
        form.reset();
      }}
    >
      <Field label={t('care.clientName')} name="name" required requiredLabel="required" />
      <Field label={t('care.clientNotes')} name="notes" kind="textarea" />
      <Field kind="select" label="Patient type" name="patient_type" defaultValue="General">
        <option value="Mama">Mama</option>
        <option value="Baby">Baby</option>
        <option value="General">General</option>
      </Field>
      {canReadAgreements ? (
        <Field kind="select" label="Completed agreement" name="agreement_id" defaultValue="">
          <option value="">No linked agreement</option>
          {agreements.map((agreement) => (
            <option key={agreement.id} value={agreement.id}>
              {agreement.reference ?? agreement.id}
              {agreement.patient_name || agreement.client_name
                ? ` · ${agreement.patient_name ?? agreement.client_name}`
                : ''}
            </option>
          ))}
        </Field>
      ) : null}
      <Button type="submit">Create client</Button>
    </form>
  );
}
