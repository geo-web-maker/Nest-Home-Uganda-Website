import type { CachedVisit } from '../offline/db';
import { formatKampalaTime } from '../lib/time';
import { copy } from '../copy';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { PillButton } from '../ui/PillButton';
import { IconLink } from '../ui/IconLink';
import { Icon } from '../ui/Icon';
import { Timer } from '../ui/Timer';
import { statusKind, statusText } from '../ui/statusChip';
import { CareFormsCard } from '../features/careforms/CareFormsCard';
import { ButtonRow } from '../ui/ButtonRow';

type Props = { visit: CachedVisit; onNote: (visit: CachedVisit) => void; onPhoto: (visit: CachedVisit) => void; onLeave: (visit: CachedVisit) => void; photosEnabled: boolean; embedded?: boolean; summaryVisits?: CachedVisit[] };
export function ActiveVisit({ visit, onNote, onPhoto, onLeave, photosEnabled, embedded = false, summaryVisits }: Props) {
  const start = visit.check_in_at ?? visit.scheduled_start;
  const photoCount = Math.max(0, visit.photo_count ?? 0);
  const Heading = embedded ? 'h2' : 'h1';
  return <section className={`screen active-visit-screen mk-active-visit${embedded ? ' mk-active-visit--embedded' : ''}`} aria-labelledby="active-visit-title">
    <header className="active-visit-heading mk-detail-heading">
      {!embedded && <IconLink to={`/visit/${encodeURIComponent(visit.id)}`} label={copy.active.back} />}
      <div><p className="eyebrow">{copy.active.eyebrow}</p><Heading id="active-visit-title">{visit.client_display_name}</Heading><p>{copy.active.arrived} {formatKampalaTime(start)} · {visit.verification_label || copy.history.verified}</p></div>
      <div className="mk-active-badges">
        <Chip kind={statusKind(visit.status, visit.verification_label)}>{statusText(visit.status, visit.verification_label)}</Chip>
        {visit.safety_timer_until && <Chip kind="pg">{copy.active.safetyTimer} · {formatSafetyDeadline(visit.safety_timer_until)}</Chip>}
      </div>
      {embedded && <IconLink to={`/active/${encodeURIComponent(visit.id)}`} label={copy.active.openFullView} icon="arrow-up-right" />}
    </header>
    {visit.place_address_text && <p className="mk-active-address"><Icon name="pin" />{visit.place_address_text}</p>}
    {visit.instructions && <Card className="mk-active-instructions"><p className="eyebrow">{copy.visit.instructions}</p><p>{visit.instructions}</p></Card>}
    <div className="mk-timer-panel" data-guide="active.timer"><Timer startedAt={start} size="lg" /><p>{copy.active.timerExplanation}</p></div>
    {photosEnabled && visit.photo_rules?.allowed && <Card className="active-section mk-active-section" data-guide="active.photo">
      <div className="mk-section-title"><p className="eyebrow">{copy.active.photosTitle} ({photoCount} of 5)</p></div>
      <div className="photo-strip mk-photo-strip">
        {Array.from({ length: Math.min(photoCount, 2) }, (_, index) => <span key={index} className="photo-thumb" aria-label={`${copy.photos.registeredPhoto} ${index + 1}`}><Icon name="check" /></span>)}
        {photoCount < 5 && <button type="button" className="photo-add mk-photo-add" onClick={() => onPhoto(visit)}><Icon name="plus" /><span>{copy.active.addPhoto}</span></button>}
      </div>
    </Card>}
    <CareFormsCard visit={visit} summaryVisits={summaryVisits} />
    <Card className="active-section mk-active-section" data-guide="active.note">
      <p className="eyebrow">{copy.active.quickNoteTitle}</p>
      <ButtonRow><button type="button" className="quick-note-input mk-quick-note" onClick={() => onNote(visit)}>{copy.active.quickNotePlaceholder}</button>
      <PillButton tone="ghost" showArrow={false} onClick={() => onNote(visit)}>{copy.active.addNote}</PillButton></ButtonRow>
    </Card>
    <div className="detail-primary-action mk-detail-actions" data-guide="active.leave"><PillButton tone="gold" onClick={() => onLeave(visit)}>{copy.active.leave}</PillButton></div>
  </section>;
}

function formatSafetyDeadline(value: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kampala', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
}
