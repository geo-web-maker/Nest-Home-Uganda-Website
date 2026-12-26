import { isDemo } from '../../../shared/guide/isDemo';
/* eslint-disable @typescript-eslint/no-explicit-any */
import { LoadingNote } from '../../../components/admin/LoadingNote';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Button } from '@shared/components/ui/Button';
import { apiClient } from '@shared/lib/api/client';
import './stage30-38.css';
import { Notice } from '@shared/components/dialogs/Notice';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
import { SectionHeader } from '@shared/components/dialogs/SectionHeader';
import { friendlyError } from '../../../admin-native/connection';

type LastSeen = { nurse_id: string; visit_id: string; captured_at: string; lat: number; lng: number; accuracy_m?: number; verification?: string; event_type?: string };
const dateTime = (value: unknown) => { const d = new Date(String(value ?? '')); return Number.isNaN(d.getTime()) ? 'Time not recorded' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d); };

/** Real street tiles around a made-up point. The sealed frame cannot show the embedded map page. */
function PracticeMap({ lat, lng }: { lat: number; lng: number }) {
  const zoom = 14;
  const scale = 2 ** zoom;
  const x = ((lng + 180) / 360) * scale;
  const y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * scale;
  const tiles = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: Math.floor(x) + dx, y: Math.floor(y) + dy })));
  return <figure style={{ margin: 0 }}>
    <div role="img" aria-label="Practice map of a made-up location in Kampala" style={{ position: 'relative', height: 360, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', display: 'grid', gridTemplateColumns: 'repeat(3, 256px)', left: `calc(50% - ${256 + (x % 1) * 256}px)`, top: 180 - 256 - (y % 1) * 256 }}>
        {tiles.map((tile) => <img key={`${tile.x}-${tile.y}`} alt="" width={256} height={256} referrerPolicy="strict-origin-when-cross-origin" src={`https://tile.openstreetmap.org/${zoom}/${tile.x}/${tile.y}.png`} />)}
      </div>
      <span aria-hidden="true" style={{ position: 'absolute', left: 'calc(50% - 8px)', top: 172, width: 16, height: 16, borderRadius: '50%', background: '#b91c1c', border: '3px solid #fff' }} />
    </div>
    <figcaption className="stage-label-note">Made-up location. Map © OpenStreetMap contributors.</figcaption>
  </figure>;
}

export function LastSeenMapPage() {
  const [rows, setRows] = useState<LastSeen[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mapRequested, setMapRequested] = useState(false);
  const [focusNurse, setFocusNurse] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const result: any = await apiClient.get('/admin/care/last-seen'); setRows(Array.isArray(result) ? result : result.items ?? []); }
    catch (reason) { setError(friendlyError(reason, 'Last-seen positions could not be loaded.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const points = useMemo(() => rows.filter((row) => Number.isFinite(Number(row.lat)) && Number.isFinite(Number(row.lng)) && Math.abs(Number(row.lat)) <= 90 && Math.abs(Number(row.lng)) <= 180), [rows]);
  const focused = points.find((row) => row.nurse_id === focusNurse);
  const bounds = useMemo(() => {
    const source = focused ? [focused] : points;
    if (!source.length) return null;
    const lats = source.map((row) => Number(row.lat)); const lngs = source.map((row) => Number(row.lng));
    const latDelta = Math.max(0.008, (Math.max(...lats) - Math.min(...lats)) * .15);
    const lngDelta = Math.max(0.008, (Math.max(...lngs) - Math.min(...lngs)) * .15);
    return { west: Math.min(...lngs) - lngDelta, east: Math.max(...lngs) + lngDelta, south: Math.min(...lats) - latDelta, north: Math.max(...lats) + latDelta };
  }, [focused, points]);
  const mapMarker = focused ?? points[0];
  const mapUrl = bounds ? `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(`${bounds.west},${bounds.south},${bounds.east},${bounds.north}`)}&layer=mapnik${mapMarker ? `&marker=${encodeURIComponent(`${Number(mapMarker.lat)},${Number(mapMarker.lng)}`)}` : ''}` : '';
  return <div className="stage-page">
    <PageHeader title="Last-seen staff positions" onRefresh={() => void load()} refreshing={loading} guideRefreshAction />
    <div className="stage-callout"><strong>Privacy notice</strong><p>Positions come from a recorded visit event, not continuous background tracking. Map tiles are not loaded until you select “Load map”; loading them sends the displayed coordinate area to OpenStreetMap. Coordinates are never sent to a third-party map automatically.</p></div>
    {error && <Notice tone="error" floating onDismiss={() => setError('')}>{error}</Notice>}
    <section className="stage-panel" data-guide="admin.list"><SectionHeader title="Recorded positions" note={<>{loading ? <LoadingNote inline>Loading…</LoadingNote> : `${points.length} position${points.length === 1 ? '' : 's'} returned by the server`}</>} actions={<ButtonGroup><Button variant="outline" disabled={!points.length} onClick={() => { setMapRequested(false); setFocusNurse(''); }}>Clear map selection</Button><Button disabled={!points.length} onClick={() => setMapRequested(true)}>Load map</Button></ButtonGroup>} />
      {points.length === 0 && !loading ? <p className="stage-empty">No coordinates are available in the permitted record set. A check-in without a location is intentionally not shown as a position.</p> : <div className="stage-map-points">{points.map((row) => <article className="stage-map-point" key={`${row.nurse_id}:${row.visit_id}:${row.captured_at}`} data-guide={row.nurse_id === "DEMO-NURSE-001" ? "admin.record" : undefined}><div><strong>{row.nurse_id}</strong><p>Recorded: {dateTime(row.captured_at)}</p><p>Visit: {row.visit_id} · Accuracy: {row.accuracy_m == null ? 'not provided' : `${Math.round(Number(row.accuracy_m))} m`} · Verification: {row.verification ?? 'not provided'}</p><p>Coordinates: {Number(row.lat).toFixed(5)}, {Number(row.lng).toFixed(5)}</p></div><Button variant="outline" onClick={() => { setFocusNurse(row.nurse_id); setMapRequested(false); }}>Focus</Button></article>)}</div>}
    </section>
    {mapRequested && mapUrl && <section className="stage-panel"><SectionHeader title="Map of recorded coordinates" /><p className="stage-label-note">Map provider: OpenStreetMap. The selected nurse (or first listed coordinate) appears as a map marker; the full location list remains beside the map. This is a view of a recorded event, not the staff member’s current location.</p>{isDemo() ? <PracticeMap lat={Number(mapMarker?.lat ?? 0.3476)} lng={Number(mapMarker?.lng ?? 32.5825)} /> : <iframe className="stage-map" title="OpenStreetMap map of last-seen staff coordinates" src={mapUrl} loading="lazy" referrerPolicy="no-referrer" />}</section>}
    {focusNurse && !mapRequested && <Notice>Selected {focusNurse}. Select “Load map” to send this coordinate area to OpenStreetMap.</Notice>}
  </div>;
}
