import { Field } from '@shared/components/ui/Field';
import type { FormEvent, Dispatch, SetStateAction } from 'react';
import { Button } from '@shared/components/ui/Button';
import { LoadingNote } from '../../../../components/admin/LoadingNote';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
type Row = Record<string, unknown>;
type VisitReview = { visit?: Row; events?: Row[]; track?: Row[]; notes?: Row[]; flags?: Row[]; photos?: Row[]; annotations?: Row[]; audit?: Row[]; audit_locked?: boolean };
type Props = {
  visitId: string; review: VisitReview | null; loading: boolean; busy: boolean;
  photoPanelOpen: boolean; setPhotoPanelOpen: Dispatch<SetStateAction<boolean>>;
  annotation: string; setAnnotation: (value: string) => void;
  onClose: () => void;
  onResolveFlag: (flagId: string) => void;
  onUnlockAudit: () => void;
  onSaveAnnotation: (event: FormEvent<HTMLFormElement>) => void;
  printable: (value: unknown) => string;
};

/** The visit evidence/review panel. Network actions remain owned by CareWorkspace. */
export function VisitReviewPanel(props: Props) {
  const { review, printable } = props;
  return <section className="care-review" aria-labelledby="visit-review-title">
    <header className="care-review-header">
      <div><h2 id="visit-review-title">Visit review</h2><p>Visit ID: {props.visitId}</p></div>
      <Button type="button" variant="outline" onClick={props.onClose}>Close review</Button>
    </header>
    {props.loading && <LoadingNote>Loading visit timeline and audit details.</LoadingNote>}
    {review?.visit && <>
      <dl className="care-review-summary">
        {(['status', 'nurse_id', 'client_id', 'scheduled_start', 'scheduled_end', 'adhoc'] as const).map((key) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{printable(review.visit?.[key])}</dd></div>)}
      </dl>
      <section aria-labelledby="visit-track-title"><h3 id="visit-track-title">Work-time location record</h3>
        {(review.track ?? []).length === 0 ? <p>No location samples were recorded during this visit.</p> : <>
          <p>{review.track?.length} samples recorded while the visit timer was running. Samples taken with the app closed are marked as background.</p>
          <ol className="care-timeline">
            {(review.track ?? []).map((item, index) => {
              const seconds = Number(item.elapsed_s ?? 0);
              const clock = `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
              const hasFix = typeof item.lat === 'number' && typeof item.lng === 'number';
              return <li key={String(item.id ?? index)}>
                <strong>{clock} into the visit{item.background ? ' · background' : ''}</strong><time>{printable(item.device_time)}</time>
                <p>{hasFix ? <a href={`https://www.google.com/maps/search/?api=1&query=${item.lat},${item.lng}`} target="_blank" rel="noopener noreferrer">{Number(item.lat).toFixed(5)}, {Number(item.lng).toFixed(5)}</a> : `No location (${String(item.state ?? 'unavailable').replace('_', ' ')})`}{hasFix ? ` · accuracy ${Math.round(Number(item.accuracy_m ?? 0))} m${item.state === 'low_accuracy' ? ' (low)' : ''}` : ''}</p>
              </li>;
            })}
          </ol>
        </>}
      </section>
      <section aria-labelledby="visit-events-title"><h3 id="visit-events-title">Visit timeline</h3>
        {[...(review.events ?? [])].sort((a, b) => String(a.at ?? a.created_at ?? '').localeCompare(String(b.at ?? b.created_at ?? ''))).length === 0 ? <p>No visit events are recorded.</p> : <ol className="care-timeline">
          {[...(review.events ?? [])].sort((a, b) => String(a.at ?? a.created_at ?? '').localeCompare(String(b.at ?? b.created_at ?? ''))).map((item, index) => <li key={String(item.id ?? `${item.type ?? 'event'}-${index}`)}>
            <strong>{String(item.type ?? item.event_type ?? 'Visit event')}</strong><time>{printable(item.at ?? item.created_at)}</time><p>{String(item.verification ?? item.status ?? '')}</p>
          </li>)}
        </ol>}
      </section>
      <section aria-labelledby="visit-notes-title"><h3 id="visit-notes-title">Nurse notes</h3>
        {(review.notes ?? []).length ? <ul>{review.notes?.map((item, index) => <li key={String(item.id ?? index)}>{String(item.body ?? item.note ?? item.text ?? 'Note')} <small>{printable(item.created_at ?? item.at)}</small></li>)}</ul> : <p>No notes are recorded.</p>}
      </section>
      <section aria-labelledby="visit-flags-title"><h3 id="visit-flags-title">Flags</h3>
        {(review.flags ?? []).length ? <ul>{review.flags?.map((item, index) => <li key={String(item.id ?? index)}>
          {String(item.reason ?? item.type ?? 'Visit flag')} · {String(item.status ?? 'open')} {item.status === 'open' && <Button type="button" variant="outline" disabled={props.busy} onClick={() => props.onResolveFlag(String(item.id ?? ''))}>Resolve flag</Button>}
        </li>)}</ul> : <p>No flags are recorded.</p>}
      </section>
      <section aria-labelledby="visit-photos-title"><h3 id="visit-photos-title">Photos</h3>
        <ButtonGroup><Button type="button" variant="outline" aria-expanded={props.photoPanelOpen} onClick={() => props.setPhotoPanelOpen((open) => !open)}>{props.photoPanelOpen ? 'Hide photo records' : 'Open photo records'} ({review.photos?.length ?? 0})</Button></ButtonGroup>
        {props.photoPanelOpen && <div className="care-photo-records">{(review.photos ?? []).length ? review.photos?.map((photo, index) => <article key={String(photo.id ?? index)}>
          <strong>Photo record {String(photo.id ?? index + 1)}</strong><p>Status: {printable(photo.status)}</p><p>Added: {printable(photo.created_at)}</p>
          <p>Image preview is unavailable until the audited private image endpoint is implemented.</p>
        </article>) : <p>No photo records are attached to this visit.</p>}</div>}
      </section>
      <section aria-labelledby="visit-annotations-title"><h3 id="visit-annotations-title">Annotations</h3>
        {(review.annotations ?? []).map((item, index) => <p key={String(item.id ?? index)}>{String(item.comment ?? '')} <small>{printable(item.created_at ?? item.at)}</small></p>)}
        <form className="care-form" onSubmit={props.onSaveAnnotation}><Field kind="textarea" label="Add annotation" required requiredLabel="required" minLength={3} maxLength={1000} value={props.annotation} onChange={(event) => props.setAnnotation(event.target.value)} />
          <Button type="submit" disabled={props.busy || props.annotation.trim().length < 3}>Save annotation</Button>
        </form>
      </section>
      <section aria-labelledby="visit-audit-title"><h3 id="visit-audit-title">Audit trail</h3>
        {review.audit_locked ? <p>The audit trail is locked. <Button variant="outline" size="compact" onClick={props.onUnlockAudit}>Verify authenticator to view</Button></p> : (review.audit ?? []).length ? <ol>{review.audit?.map((item, index) => <li key={String(item.id ?? index)}>{String(item.action ?? item.event ?? 'Recorded action')} · {printable(item.at ?? item.created_at)} · {printable(item.actor_id ?? item.user_id)}</li>)}</ol> : <p>No audit entries are attached to this visit.</p>}
      </section>
    </>}
  </section>;
}
