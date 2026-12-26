import type { CachedVisit } from '../offline/db';
import { formatKampalaTime } from '../lib/time';
import { copy } from '../copy';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { PillButton } from '../ui/PillButton';
import { PillLink } from '../ui/PillLink';
import { IconLink } from '../ui/IconLink';
import { statusKind, statusText } from '../ui/statusChip';
import { CareFormsCard } from '../features/careforms/CareFormsCard';

type Props = {
  visit: CachedVisit; photosEnabled: boolean; embedded?: boolean; summaryVisits?: CachedVisit[];
  onArrive: (visit: CachedVisit) => void; onLeave: (visit: CachedVisit) => void;
  onNote: (visit: CachedVisit) => void; onPhoto: (visit: CachedVisit) => void;
};

export function VisitDetail({ visit, photosEnabled, embedded = false, summaryVisits, onArrive, onLeave, onNote, onPhoto }: Props) {
  // The saved pin is exact; the typed address is only a fallback for places that have no pin.
  const hasPin = typeof visit.lat === 'number' && typeof visit.lng === 'number';
  const mapQuery = hasPin ? `${visit.lat},${visit.lng}` : visit.place_address_text ? encodeURIComponent(visit.place_address_text) : null;
  const mapUrl = mapQuery ? `https://www.google.com/maps/search/?api=1&query=${mapQuery}` : null;
  const Heading = embedded ? 'h2' : 'h1';
  return <section data-guide="visit.detail" className={`screen visit-detail-screen mk-visit-detail${embedded ? ' mk-visit-detail--embedded' : ''}`} aria-labelledby="visit-detail-heading">
    {!embedded && <IconLink to="/" label={copy.generic.backToToday} className="mk-back" />}
    <header className="visit-detail-heading mk-detail-heading">
      <div><p className="eyebrow">{copy.visit.detail}</p><Heading id="visit-detail-heading">{visit.client_display_name}</Heading><p>{formatKampalaTime(visit.scheduled_start)} – {formatKampalaTime(visit.scheduled_end)}</p></div>
      <Chip kind={statusKind(visit.status, visit.verification_label)}>{statusText(visit.status, visit.verification_label)}</Chip>
    </header>
    <Card className="detail-card mk-detail-card">
      <p className="eyebrow">{copy.visit.address}</p>
      <h3>{visit.place_address_text || (hasPin ? copy.address.pinned : copy.address.missingOffline)}</h3>
      {mapUrl && <PillLink href={mapUrl} target="_blank" rel="noreferrer" icon="map">{copy.generic.openMaps}</PillLink>}
    </Card>
    <Card className="detail-card mk-detail-card">
      <p className="eyebrow">{copy.visit.instructions}</p><p>{visit.instructions || copy.address.noInstructions}</p>
    </Card>
    <CareFormsCard visit={visit} summaryVisits={summaryVisits} />
    <div className="detail-primary-action mk-detail-actions" data-guide="visit.arrive">
      {visit.status === 'scheduled' && <PillButton size="full" onClick={() => onArrive(visit)}>{copy.visit.arrive}</PillButton>}
      {visit.status === 'in_progress' && <PillButton onClick={() => onLeave(visit)} tone="gold" size="full">{copy.visit.leave}</PillButton>}
    </div>
    <div className="visit-secondary-actions mk-secondary-actions" data-guide="visit.actions">
      {visit.status === 'in_progress' && <PillLink to={`/active/${encodeURIComponent(visit.id)}`} icon="arrow-up-right">{copy.active.openActive}</PillLink>}
      <PillButton tone="ghost" size="sm" showArrow={false} onClick={() => onNote(visit)}>{copy.visit.note}</PillButton>
      {photosEnabled && visit.photo_rules?.allowed && <PillButton tone="ghost" size="sm" showArrow={false} onClick={() => onPhoto(visit)}>{copy.visit.photo}</PillButton>}
    </div>
    {embedded && <p className="mk-pane-hint">{copy.today.paneHint}</p>}
  </section>;
}
