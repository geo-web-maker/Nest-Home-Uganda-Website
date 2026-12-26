import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../../ui/Banner';
import { Card } from '../../ui/Card';
import { Chip } from '../../ui/Chip';
import { kampalaDateKey } from '../../lib/time';
import type { CachedVisit } from '../../offline/db';
import { FormLauncher, type Launch } from './FormLauncher';
import { CareSummary, OpenDocuments } from './HomeSummaryCard';
import { FORM_GROUPS, clientOptional, clientTakesPart, formTitle, formsForGroup, scopeVisitId, statusChip, statusLabel, weekStartOf } from './rules';
import { useCareFormsContext } from './useCareForms';

/** Forms per tab on the home screen, so the card stays short enough for the columns to line up. */
const HOME_ROWS = 2;

/**
 * "Care forms" card on the visit: groups Before care / During the visit / Daily tracker / Events and end.
 * The home screen passes `summaryVisits`, so wide screens get one card with the day's counts and this visit's forms.
 */
export function CareFormsCard({ visit, summaryVisits }: { visit: Pick<CachedVisit, 'id' | 'client_id' | 'client_display_name' | 'status'>; summaryVisits?: CachedVisit[] }) {
  const care = useCareFormsContext();
  const [launch, setLaunch] = useState<Launch | null>(null);
  const [tab, setTab] = useState('');
  if (!care || !visit.client_id) return null;
  const clientId = visit.client_id;
  const type = care.typeOf(clientId);
  const week = weekStartOf(kampalaDateKey(new Date()));
  const find = (formId: string) => {
    const vid = scopeVisitId(formId, visit.id);
    const rows = care.docsFor(clientId).filter((d) => d.form_id === formId && (d.visit_id ?? null) === vid && (formId !== 'tracker' || d.data.week_start === week));
    return rows.find((d) => d.status !== 'signed') ?? rows[0];
  };
  const groups = FORM_GROUPS.map((g) => ({ ...g, ids: formsForGroup(g.forms, type) })).filter((g) => g.ids.length);
  const shown = groups.some((g) => g.id === tab) ? tab : groups[0]?.id;
  // Home shows a few forms per tab, unsigned ones first. The visit page lists them all.
  const rowsFor = (ids: string[]) => summaryVisits ? [...ids].sort((a, b) => Number(find(a)?.status === 'signed') - Number(find(b)?.status === 'signed')).slice(0, HOME_ROWS) : ids;
  const total = groups.reduce((sum, g) => sum + g.ids.length, 0);
  return <Card className="cf-card" aria-label="Care forms" data-guide="active.forms">
    <div className="mk-section-title cf-card__head"><p className="eyebrow">Care forms</p><Chip kind="sc">{type}</Chip>{summaryVisits && <OpenDocuments />}</div>
    {summaryVisits && <CareSummary visits={summaryVisits} />}
    {visit.status === 'scheduled' && care.arriveBlocked(clientId) && <Banner tone="warn">Form 03 (consent to care) must be signed before you can arrive. In an emergency, record it on Form 10.</Banner>}
    <div className="cf-tabs cf-card__tabs" role="group" aria-label="Form groups">{groups.map((g) => <button key={g.id} type="button" aria-pressed={g.id === shown} onClick={() => setTab(g.id)}>{g.title}</button>)}</div>
    <div className="cf-card__panels">{groups.map(({ ids, ...g }) => <section key={g.id} className={`cf-group${g.id === shown ? '' : ' cf-group--other'}`}><h3>{g.title}</h3>
      <ul>{rowsFor(ids).map((id, index) => { const d = find(id); return <li key={id}><button type="button" className="cf-item" data-guide={index === 0 ? 'active.forms-record' : undefined} onClick={() => setLaunch({ formId: id, clientId, clientName: visit.client_display_name, visitId: scopeVisitId(id, visit.id), doc: d, weekStart: week })}>
        <span className="cf-item__title">{formTitle(id)}<small>{clientTakesPart(id) ? 'Client takes part' : clientOptional(id) ? 'Nurse · client may acknowledge' : 'Nurse only'}</small></span>
        <Chip kind={statusChip(d?.status)}>{statusLabel(d?.status, d?.queued)}</Chip></button></li>; })}</ul></section>)}</div>
    {summaryVisits && <Link className="cf-all" to={`/${visit.status === 'in_progress' ? 'active' : 'visit'}/${encodeURIComponent(visit.id)}`}>All {total} forms for this visit</Link>}
    <FormLauncher launch={launch} onClose={() => setLaunch(null)} />
  </Card>;
}
