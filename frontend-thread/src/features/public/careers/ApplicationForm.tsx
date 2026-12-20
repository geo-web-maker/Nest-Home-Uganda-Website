import { useTurnstile } from '../../../components/ui/Turnstile';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, requiredProps } from '../../../components/ui/Field';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ChoiceField } from '../../../components/ui/ChoiceField';
import { Chip } from '../../../components/ui/Chip';
import type { JobPublic } from './types';
import styles from './ApplicationForm.module.css';
import { ApplicationHoneypot, ApplicationUploadFields } from './ApplicationUploadFields';
import { EducationFields, ExperienceFields } from './HistoryFields';
import {
  MAX_FILE_BYTES,
  MAX_TOTAL_BYTES,
  appendHistory,
  historyProblem,
  newEducation,
} from './history';
import type { Experience } from './history';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

type ApplicationValues = {
  job_id: string;
  name: string;
  phone: string;
  email: string;
  registration_number: string;
  registration_expiry: string;
  area: string;
  availability: string;
  cover_note: string;
  consent: boolean;
};
type ApplicationFormProps = {
  jobs: ReadonlyArray<JobPublic>;
  selectedJobId?: string | null;
  areaSuggestions?: readonly string[];
};
const START_CHOICES = ['Immediately', 'Within 2 weeks', 'Within a month'];
const SHIFTS = ['Days', 'Nights', 'Weekends'];
const FROM_DATE = 'From a date';
const emptyValues: ApplicationValues = {
  job_id: '',
  name: '',
  phone: '',
  email: '',
  registration_number: '',
  registration_expiry: '',
  area: '',
  availability: '',
  cover_note: '',
  consent: false,
};
export function ApplicationForm({ jobs, selectedJobId = null, areaSuggestions = [] }: ApplicationFormProps) {
  const [startChoice, setStartChoice] = useState('');
  const [shifts, setShifts] = useState<string[]>([]);
  const [education, setEducation] = useState(() => [newEducation()]);
  const [experience, setExperience] = useState<Experience[]>([]);
  const [licence, setLicence] = useState<File | null>(null);
  const today = new Date().toLocaleDateString('en-CA');
  const { t } = useTranslation('site');
  const [values, setValues] = useState<ApplicationValues>({
    ...emptyValues,
    job_id: selectedJobId ?? '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<'editing' | 'sending' | 'success' | 'error' | 'rateLimited'>(
    'editing',
  );
  const [fieldError, setFieldError] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const selectedJob = jobs.find((job) => job.id === values.job_id);
  // Clinical and care roles show the registration section; administration roles and other
  // departments the admin excluded do not. With no role chosen the section stays (optional).
  const showRegistration = selectedJob?.registration_section !== false;
  const registrationRequired = showRegistration && selectedJob?.registration_required === true;
  useEffect(() => {
    if (phase === 'success') headingRef.current?.focus();
  }, [phase]);
  const update = (key: keyof ApplicationValues, value: string | boolean) =>
    setValues((current) => ({ ...current, [key]: value }));
  const security = useTurnstile();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldError('');
    if (file && file.size > MAX_FILE_BYTES) {
      setFieldError(t('careers.form.fileSize'));
      return;
    }
    if (file && !/\.(pdf|doc|docx)$/i.test(file.name)) {
      setFieldError(t('careers.form.fileType'));
      return;
    }
    const problem = historyProblem(education, experience);
    if (problem) {
      setFieldError(problem);
      return;
    }
    if (licence && licence.size > MAX_FILE_BYTES) {
      setFieldError('The licence card must be smaller than 5 MB.');
      return;
    }
    const totalBytes = [file, licence, ...education.map((entry) => entry.file)].reduce(
      (sum, item) => sum + (item?.size ?? 0),
      0,
    );
    if (totalBytes > MAX_TOTAL_BYTES) {
      setFieldError('Your files are too large together. Keep them under 20 MB.');
      return;
    }
    if (!values.availability) {
      setFieldError(t('careers.form.startRequired'));
      return;
    }
    if (!values.consent) {
      setFieldError(t('careers.form.consentRequired'));
      return;
    }
    if (registrationRequired && !values.registration_number.trim()) {
      setFieldError(t('careers.form.registrationRequired'));
      return;
    }
    if (security.blocked) return;
    setPhase('sending');
    const body = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (!showRegistration && (key === 'registration_number' || key === 'registration_expiry')) return;
      if (key === 'consent') body.append(key, value ? 'true' : 'false');
      else if (key === 'availability')
        body.append(key, shifts.length ? `${value}. Shifts: ${shifts.join(', ')}` : String(value));
      else if (key !== 'job_id') body.append(key, String(value));
    });
    if (values.job_id) body.append('job_id', values.job_id);
    body.append('website', honeypot);
    // The server works out total years from the experience list.
    body.append('experience_years', '0');
    appendHistory(body, education, experience);
    if (licence && showRegistration) body.append('registration_file', licence);
    if (file) body.append('cv', file);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? ''}/api/v1/public/applications?lang=en`,
        { method: 'POST', body, headers: security.token ? { 'X-Turnstile-Token': security.token } : undefined },
      );
      security.reset();
      if (response.status === 429) {
        setPhase('rateLimited');
        return;
      }
      if (!response.ok) {
        setPhase('error');
        return;
      }
      setPhase('success');
    } catch {
      security.reset();
      setPhase('error');
    }
  };
  if (phase === 'success')
    return (
      <section className={styles.success} aria-live="polite">
        <h3 ref={headingRef} tabIndex={-1}>
          {t('careers.form.successHeading')}
        </h3>
        <p>{t('careers.form.successText', { name: values.name })}</p>
        <p>{t('careers.form.retention')}</p>
      </section>
    );
  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
      <Field
        kind="select"
        label={t('careers.form.job')}
        required
        requiredLabel={t('careers.form.required')}
        value={values.job_id}
        onChange={(event) => update('job_id', event.target.value)}
      >
        <option value="">{t('careers.form.generalInterest')}</option>
        {jobs.map((job) => (
          <option key={job.id} value={job.id}>
            {job.title}
          </option>
        ))}
      </Field>
      <h4 className={styles.section}>{t('careers.form.aboutHeading')}</h4>
      <Field
        label={t('careers.form.name')}
        required
        requiredLabel={t('careers.form.required')}
        autoComplete="name"
        maxLength={100}
        value={values.name}
        onChange={(event) => update('name', event.target.value)}
      />
      <Field
        label={t('careers.form.phone')}
        required
        requiredLabel={t('careers.form.required')}
        type="tel"
        autoComplete="tel"
        maxLength={30}
        value={values.phone}
        onChange={(event) => update('phone', event.target.value)}
      />
      <Field
        label={t('careers.form.email')}
        required
        requiredLabel={t('careers.form.required')}
        type="email"
        autoComplete="email"
        value={values.email}
        onChange={(event) => update('email', event.target.value)}
      />
      <ChoiceField
        label={t('careers.form.area')}
        options={areaSuggestions}
        placeholder={t('careers.form.chooseOne')}
        otherLabel={t('careers.form.otherArea')}
        otherInputLabel={t('careers.form.areaOther')}
        autoComplete="address-level2"
        required
        requiredLabel={t('careers.form.required')}
        value={values.area}
        onChange={(value) => update('area', value)}
        maxLength={100}
      />
      <h4 className={styles.section}>Education</h4>
      <EducationFields
        entries={education}
        onChange={setEducation}
        requiredLabel={t('careers.form.required')}
      />
      <h4 className={styles.section}>Work experience</h4>
      <p className={styles.hint}>Leave this empty if you have not worked yet.</p>
      <ExperienceFields
        entries={experience}
        onChange={setExperience}
        requiredLabel={t('careers.form.required')}
      />
      {showRegistration && (
        <>
          <h4 className={styles.section}>Professional registration</h4>
          <Field
            label={t('careers.form.registration')}
            {...requiredProps(registrationRequired, t('careers.form.required'))}
            value={values.registration_number}
            onChange={(event) => update('registration_number', event.target.value)}
            maxLength={100}
          />
          <Field
            type="date"
            label="Licence expiry date (optional)"
            value={values.registration_expiry}
            onChange={(event) => update('registration_expiry', event.target.value)}
          />
          <Field
            type="file"
            label="Licence card (optional)"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
            onChange={(event) => setLicence((event.target as HTMLInputElement).files?.[0] ?? null)}
          />
        </>
      )}
      <h4 className={styles.section}>{t('careers.form.availabilityHeading')}</h4>
      <Field
        kind="select"
        label={t('careers.form.availability')}
        required
        requiredLabel={t('careers.form.required')}
        value={startChoice}
        onChange={(event) => {
          const choice = event.target.value;
          setStartChoice(choice);
          update('availability', choice === FROM_DATE ? '' : choice);
        }}
      >
        <option value="" disabled>{t('careers.form.chooseOne')}</option>
        {[...START_CHOICES, FROM_DATE].map((choice) => (
          <option key={choice} value={choice}>{choice}</option>
        ))}
      </Field>
      {startChoice === FROM_DATE && (
        <Field
          type="date"
          label={t('careers.form.earliestStart')}
          required
          requiredLabel={t('careers.form.required')}
          min={today}
          onChange={(event) => update('availability', event.target.value ? `From ${event.target.value}` : '')}
        />
      )}
      <fieldset className={styles.shifts}>
        <legend>{t('careers.form.shiftsLabel')}</legend>
        <div className={styles.shiftChips}>
          {SHIFTS.map((shift) => (
            <Chip
              key={shift}
              selected={shifts.includes(shift)}
              onToggle={() =>
                setShifts((current) =>
                  current.includes(shift) ? current.filter((item) => item !== shift) : [...current, shift],
                )
              }
            >
              {shift}
            </Chip>
          ))}
        </div>
      </fieldset>
      <h4 className={styles.section}>{t('careers.form.documentsHeading')}</h4>
      <ApplicationUploadFields
        label={t('careers.form.cv')}
        hint={t('careers.form.cvHint')}
        onFileChange={setFile}
      />
      <Field
        kind="textarea"
        label={t('careers.form.coverNote')}
        value={values.cover_note}
        onChange={(event) => update('cover_note', event.target.value)}
        maxLength={1000}
        rows={4}
      />
      <ApplicationHoneypot
        label={t('careers.form.website')}
        value={honeypot}
        onChange={setHoneypot}
      />
      <Checkbox
        className={styles.consent}
        checked={values.consent}
        onChange={(event) => update('consent', event.target.checked)}
        required
        label={
          <>
            {t('careers.form.consent')} <a href="/privacy">{t('careers.form.privacy')}</a>
          </>
        }
      />
      {fieldError && (
        <p className={styles.error} role="alert">
          {fieldError}
        </p>
      )}
      {phase === 'rateLimited' && (
        <p className={styles.error} role="alert">
          {t('careers.form.rateLimited')}
        </p>
      )}
      {phase === 'error' && (
        <p className={styles.error} role="alert">
          {t('careers.form.failed')}
        </p>
      )}
      {security.widget}
      <ButtonGroup flush><Button type="submit" disabled={phase === 'sending' || security.blocked} aria-busy={phase === 'sending'}>
        {phase === 'sending' ? t('careers.form.sending') : t('careers.form.submit')}
      </Button></ButtonGroup>
    </form>
  );
}
