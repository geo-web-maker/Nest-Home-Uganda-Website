import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Badge } from '@shared/components/ui/Badge';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { apiClient } from '@shared/lib/api/client';
import { formatUgPhone } from '@shared/lib/phone';
import type {
  ApplicationDetail,
  ApplicationNote,
  ApplicationStage,
  ApplicationUpdate,
  CvLink,
} from './types';
import styles from './ApplicationsPage.module.css';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import { LoadingNote } from '../../../components/admin/LoadingNote';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
const stageValues: ApplicationStage[] = [
  'received',
  'shortlisted',
  'interview',
  'checks',
  'offer',
  'hired',
  'declined',
];
/** The forward path; "declined" can happen from any step, so it is not part of it. */
const pipeline: ApplicationStage[] = stageValues.filter((value) => value !== 'declined');
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Kampala',
});
/** Applicant email always comes from the shared careers mailbox (the server sends automatic messages from it too). */
const CAREER_FROM = 'career';
export function ApplicantDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation('admin');
  const client = useQueryClient();
  const { user } = useAuth();
  const canWrite = hasScopes(user, ['applications:write']);
  const canMail = hasScopes(user, ['mail:use']);
  const [stage, setStage] = useState<ApplicationStage | null>(null);
  const [send, setSend] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [location, setLocation] = useState('');
  const [when, setWhen] = useState('');
  const [createAccount, setCreateAccount] = useState(false);
  const [rating, setRating] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const item = useQuery({
    queryKey: ['admin', 'application', id],
    queryFn: () =>
      apiClient.get<ApplicationDetail>(`/admin/applications/${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });
  const chosen = stage ?? item.data?.stage;
  const preview = useQuery({
    queryKey: ['admin', 'application', id, 'message', chosen, location, when],
    queryFn: () =>
      apiClient.get<{ subject: string; message: string; sms: string }>(
        `/admin/applications/${encodeURIComponent(id)}/message`,
        { params: { stage: chosen, location, when } },
      ),
    enabled: Boolean(stage && item.data && stage !== item.data.stage),
  });
  const update = useMutation({
    mutationFn: (body: ApplicationUpdate) =>
      apiClient.patch<ApplicationDetail>(`/admin/applications/${encodeURIComponent(id)}`, body),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['admin', 'application', id] });
      await client.invalidateQueries({ queryKey: ['admin', 'applications'] });
    },
  });
  const addNote = useMutation({
    mutationFn: (body: ApplicationNote) =>
      apiClient.post<ApplicationDetail>(
        `/admin/applications/${encodeURIComponent(id)}/notes`,
        body,
      ),
    onSuccess: async () => {
      setNote('');
      await client.invalidateQueries({ queryKey: ['admin', 'application', id] });
    },
  });
  const cv = useMutation({
    mutationFn: () => apiClient.get<CvLink>(`/admin/applications/${encodeURIComponent(id)}/cv`),
    onSuccess: (result) => {
      window.open(result.url, '_blank', 'noopener,noreferrer');
    },
  });
  const file = useMutation({
    mutationFn: (documentId: string) =>
      apiClient.get<CvLink>(
        `/admin/applications/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}`,
      ),
    onSuccess: (result) => {
      window.open(result.url, '_blank', 'noopener,noreferrer');
    },
  });
  if (item.isError)
    return (
      <Notice tone="error">
        <p>{t('applications.detail.error')}</p>
        <ButtonGroup><Button variant="outline" onClick={() => void item.refetch()}>
          {t('common.retry')}
        </Button></ButtonGroup>
      </Notice>
    );
  if (!item.data) return <LoadingNote>{t('applications.detail.loading')}</LoadingNote>;
  const application = item.data;
  const selectedStage = stage ?? application.stage;
  const moving = selectedStage !== application.stage;
  const position = pipeline.indexOf(application.stage);
  const nextStage = position >= 0 ? pipeline[position + 1] : undefined;
  return (
    <>
      <PageHeader
        onBack={() => navigate('/applications')}
        backLabel="Back to applications"
        title={application.name}
        subtitle={t('applications.detail.subtitle', {
          role: application.job_title,
          applied: dateFormat.format(new Date(application.applied_at)),
        })}
        actions={<Badge>{t(`applications.stages.${application.stage}`)}</Badge>}
      />
      <section className={styles.panel} aria-label="Hiring progress" data-guide="admin.record">
        <ol className={styles.steps}>
          {pipeline.map((value, index) => (
            <li
              key={value}
              aria-current={value === application.stage ? 'step' : undefined}
              data-done={index < position || undefined}
            >
              {t(`applications.stages.${value}`)}
            </li>
          ))}
        </ol>
        {nextStage && canWrite && (
          <ButtonGroup flush><Button
            type="button"
            disabled={update.isPending}
            data-guide="admin.action"
            onClick={() => {
              setStage(nextStage);
              setDraft(null);
              setWhen('');
            }}
          >
            Move to {t(`applications.stages.${nextStage}`)}
          </Button></ButtonGroup>
        )}
      </section>
      <div className={styles.detailGrid}>
        <section className={styles.panel}>
          <h2>{t('applications.detail.applicantInfo')}</h2>
          <dl className={styles.details}>
            {[
              ['phone', formatUgPhone(application.phone_e164)],
              ['email', application.email],
              ['registration', application.registration_number],
              ['qualification', application.qualification],
              [
                'experience',
                t('applications.experienceYears', { count: application.experience_years }),
              ],
              ['area', application.area],
              ['availability', application.availability],
              ['coverNote', application.cover_note || t('common.notProvided')],
            ].map(([key, value]) => (
              <div key={key}>
                <dt>{t(`applications.detail.fields.${key}`)}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <ButtonGroup>
          <Button
            type="button"
            onClick={() => cv.mutate()}
            disabled={!application.cv_available || cv.isPending}
          >
            {cv.isPending ? t('applications.detail.loadingCv') : t('applications.detail.viewCv')}
          </Button>
          {application.email && canMail ? (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigate('/mail', {
                  state: {
                    compose: {
                      to: [application.email],
                      subject: t('applications.detail.emailSubject', { role: application.job_title }),
                      body: t('applications.detail.emailGreeting', {
                        first: application.name.trim().split(/\s+/)[0] || t('applications.detail.emailThere'),
                      }),
                      fromAddress: CAREER_FROM,
                      letterhead: true,
                    },
                  },
                })
              }
            >
              {t('applications.detail.emailApplicant')}
            </Button>
          ) : null}
          </ButtonGroup>
          {cv.isError && <Notice tone="error">{t('applications.detail.cvError')}</Notice>}
        </section>
        <section className={styles.panel}>
          <h2>Education</h2>
          {!application.education?.length && <p>{t('common.notProvided')}</p>}
          <ul>
            {application.education?.map((entry) => (
              <li key={entry.id}>
                <strong>
                  {entry.level_label}
                  {entry.course ? `: ${entry.course}` : ''}
                </strong>
                <p>
                  {entry.institution}, {entry.year}
                </p>
                {entry.result && <p>Result: {entry.result}</p>}
                {entry.subjects && <p>Subjects: {entry.subjects}</p>}
                {entry.file_available && (
                  <ButtonGroup><Button
                    type="button"
                    variant="outline"
                    disabled={file.isPending}
                    onClick={() => file.mutate(entry.id)}
                  >
                    Open {entry.file_name}
                  </Button></ButtonGroup>
                )}
              </li>
            ))}
          </ul>
          <h2>Work experience</h2>
          {!application.experience?.length && <p>{t('common.notProvided')}</p>}
          <ul>
            {application.experience?.map((entry, index) => (
              <li key={index}>
                <strong>
                  {entry.role}, {entry.employer}
                </strong>
                <p>
                  {entry.start} to {entry.current ? 'present' : entry.end}
                </p>
                {entry.description && <p>{entry.description}</p>}
              </li>
            ))}
          </ul>
          {application.registration_expiry && (
            <p>Licence expires: {application.registration_expiry}</p>
          )}
          {application.registration_file_available && (
            <ButtonGroup flush><Button
              type="button"
              variant="outline"
              disabled={file.isPending}
              onClick={() => file.mutate('registration')}
            >
              Open licence card
            </Button></ButtonGroup>
          )}
          {file.isError && <Notice tone="error">We could not open that file.</Notice>}
        </section>
        <section className={styles.panel}>
          <h2>{t('applications.detail.review')}</h2>
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              const body: ApplicationUpdate = {
                stage: selectedStage,
                rating: rating ? Number(rating) : application.rating,
                decline_reason: selectedStage === 'declined' ? reason : null,
              };
              if (moving && send) {
                body.notify = true;
                body.message = draft ?? '';
                body.interview_location = location;
                body.interview_when = when;
              }
              if (moving && selectedStage === 'hired') body.create_account = createAccount;
              update.mutate(body);
            }}
          >
            <Field
              disabled={!canWrite}
              kind="select"
              label={t('applications.detail.stage')}
              value={selectedStage}
              onChange={(event) => {
                setStage(event.target.value as ApplicationStage);
                setDraft(null);
                setWhen('');
              }}
            >
              {stageValues.map((value) => (
                <option key={value} value={value}>
                  {t(`applications.stages.${value}`)}
                </option>
              ))}
            </Field>
            <Field
              disabled={!canWrite}
              kind="select"
              label={t('applications.detail.rating')}
              value={rating || String(application.rating ?? '')}
              onChange={(event) => setRating(event.target.value)}
            >
              <option value="">{t('common.notRated')}</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Field>
            {selectedStage === 'declined' && (
              <Field
                disabled={!canWrite}
                label={t('applications.detail.declineReason')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
                requiredLabel={t('common.required')}
                maxLength={300}
              />
            )}
            {moving && (
              <>
                {selectedStage === 'interview' && (
                  <>
                    <Field type="datetime-local" label="Interview date and time (optional)" value={when.replace(' ', 'T')} onChange={(event) => setWhen(event.target.value.replace('T', ' '))} />
                    <Field label="Interview location (optional)" value={location} maxLength={200} onChange={(event) => setLocation(event.target.value)} />
                  </>
                )}
                {selectedStage === 'offer' && (
                  <Field type="date" label="Start date (optional)" value={when} onChange={(event) => { setWhen(event.target.value); setDraft(null); }} />
                )}
                <Checkbox checked={send} onChange={(event) => setSend(event.target.checked)} label="Email and SMS the applicant" />
                {send && (
                  <>
                    <Field
                      kind="textarea"
                      label={selectedStage === 'offer' ? 'Offer (edit before sending)' : 'Email message'}
                      rows={8}
                      maxLength={4000}
                      value={draft ?? preview.data?.message ?? ''}
                      onChange={(event) => setDraft(event.target.value)}
                    />
                    <p>SMS: {preview.data?.sms}</p>
                    <p>The official number and WhatsApp are added to the email for replies.</p>
                  </>
                )}
                {selectedStage === 'hired' && (
                  <Checkbox checked={createAccount} onChange={(event) => setCreateAccount(event.target.checked)} label="Create a nurse account and send the link" />
                )}
              </>
            )}
            {update.isError && <Notice tone="error">{t('applications.detail.updateError')}</Notice>}
            <ButtonGroup flush><Button
              type="submit"
              data-guide="admin.dialogAction"
              disabled={
                !canWrite || update.isPending || (selectedStage === 'declined' && !reason.trim())
              }
            >
              {t('applications.detail.save')}
            </Button></ButtonGroup>
          </form>
        </section>
        <section className={styles.panel}>
          <h2>{t('applications.detail.answers')}</h2>
          <dl className={styles.details}>
            {Object.entries(application.answers ?? {}).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className={styles.panel}>
          <h2>{t('applications.detail.notes')}</h2>
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              if (note.trim()) addNote.mutate({ text: note.trim() });
            }}
          >
            <Field
              disabled={!canWrite}
              label={t('applications.detail.addNote')}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              required
              requiredLabel={t('common.required')}
              maxLength={1000}
            />
            <Button type="submit" disabled={!canWrite || addNote.isPending || !note.trim()}>
              Add note
            </Button>
            {addNote.isError && <Notice tone="error">{t('applications.detail.noteError')}</Notice>}
          </form>
          <ol className={styles.timeline}>
            {application.events.map((event, index) => (
              <li key={`${event.at}-${index}`}>
                <time dateTime={event.at}>{dateFormat.format(new Date(event.at))}</time>
                <p>{event.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
