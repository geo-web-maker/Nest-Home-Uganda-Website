import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@shared/components/ui/Button';
import { BackButton } from '../../../../components/admin/BackButton';
import { Field } from '@shared/components/ui/Field';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { ApiError, apiClient } from '@shared/lib/api/client';
import { MapPicker, type LocationSource } from '../components/MapPicker';
import { CareSheet } from '../components/CareSheet';
import { hasScopes } from '../../auth/hasScopes';
import { useAuth } from '../../auth/useAuth';
import '../care.css';
import './client-detail.css';
import { Notice } from '@shared/components/dialogs/Notice';
import { CareFormsAdminPanel } from './CareFormsAdminPanel';
import { LoadingNote } from '../../../../components/admin/LoadingNote';
import { friendlyError } from '../../../../admin-native/connection';

type Client = {
  id: string;
  display_name: string;
  notes_for_nurse?: string;
  status?: string;
  supervisor_id?: string | null;
  assigned_nurse_ids?: string[];
  photo_allowed?: boolean;
  photo_required?: 'none' | 'arrival' | 'departure' | 'either' | 'both' | null;
  photo_guidance_text?: string | null;
  patient_type?: 'Mama' | 'Baby' | 'General';
  agreement_id?: string | null;
  patient_overrides?: Record<string, unknown>;
};
type AgreementOption = { id: string; reference?: string; status?: string; client_name?: string | null; patient_name?: string | null };
type Place = {
  id: string;
  label?: string;
  address_text?: string;
  lat?: number;
  lng?: number;
  radius_m?: number;
  is_primary?: boolean;
  location_source?: LocationSource;
};
const SOURCE_LABEL: Record<LocationSource, string> = {
  pin: 'Pin placed on the map',
  gps: 'Device GPS',
  search: 'Place search (check the pin)',
  coordinates: 'Typed coordinates',
  unknown: 'Not recorded',
};
type Stay = { id: string; place_id: string; starts_on: string; ends_on?: string | null };

const PHOTO_REQUIREMENTS = [
  ['none', 'No photo required'],
  ['arrival', 'At arrival'],
  ['departure', 'At departure'],
  ['either', 'At arrival or departure'],
  ['both', 'At arrival and departure'],
] as const;

function localDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function mapLink(place: Place): string | null {
  return typeof place.lat === 'number' && typeof place.lng === 'number'
    ? `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`
    : null;
}

function daysBetween(from: string, to: string): number {
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  return Number.isFinite(days) && days >= 0 ? days : 0;
}

function durationText(days: number): string {
  if (days < 1) return 'less than a day';
  if (days < 60) return `${days} day${days === 1 ? '' : 's'}`;
  const months = Math.round(days / 30);
  return `about ${months} month${months === 1 ? '' : 's'}`;
}

export function ClientDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEditClient = hasScopes(user, ['clients:write']);
  const canReadPlaces = hasScopes(user, ['places:read']);
  const canCreatePlace = hasScopes(user, ['places:write']);
  const canEditPlace = canEditClient;
  const canMoveClient = canEditClient;
  const canReadMapConfig = hasScopes(user, ['carecfg:read']);
  const canReadAgreements = hasScopes(user, ['agreements:read']);
  const [client, setClient] = useState<Client | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [stays, setStays] = useState<Stay[]>([]);
  const [mapTileUrl, setMapTileUrl] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [notes, setNotes] = useState('');
  const [photoAllowed, setPhotoAllowed] = useState(false);
  const [photoRequired, setPhotoRequired] = useState('none');
  const [photoGuidance, setPhotoGuidance] = useState('');
  const [patientType, setPatientType] = useState<'Mama' | 'Baby' | 'General'>('General');
  const [agreementId, setAgreementId] = useState('');
  const [patientOverrides, setPatientOverrides] = useState('{}');
  const [agreementOptions, setAgreementOptions] = useState<AgreementOption[]>([]);
  const [editingPlaceId, setEditingPlaceId] = useState('');
  const [placeLabel, setPlaceLabel] = useState('Home');
  const [placeAddress, setPlaceAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: string; lng: string; radius: string; source: LocationSource }>({ lat: '', lng: '', radius: '150', source: 'unknown' });
  const [moveOpen, setMoveOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const editorRef = useRef<HTMLFormElement>(null);
  const [movePlaceId, setMovePlaceId] = useState('');
  const [moveStart, setMoveStart] = useState(localDate());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [placesError, setPlacesError] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    setPlacesError('');
    try {
      const value = await apiClient.get<Client>(`/admin/care/clients/${encodeURIComponent(id)}`);
      setClient(value);
      setDisplayName(value.display_name ?? '');
      setNotes(value.notes_for_nurse ?? '');
      setPhotoAllowed(Boolean(value.photo_allowed));
      setPhotoRequired(value.photo_required ?? 'none');
      setPhotoGuidance(value.photo_guidance_text ?? '');
      setPatientType(value.patient_type ?? 'General');
      setAgreementId(value.agreement_id ?? '');
      setPatientOverrides(JSON.stringify(value.patient_overrides ?? {}, null, 2));
      if (canReadAgreements) {
        try {
          const agreementResult = await apiClient.get<{ items?: AgreementOption[] }>('/admin/agreements', { params: { status: 'completed', limit: 100 } });
          setAgreementOptions(agreementResult.items ?? []);
        } catch {
          setAgreementOptions([]);
        }
      } else {
        setAgreementOptions([]);
      }
      if (canReadPlaces) {
        try {
          const [placeResult, stayResult] = await Promise.all([
            apiClient.get<{ items?: Place[] }>(`/admin/care/clients/${encodeURIComponent(id)}/places`),
            apiClient.get<{ items?: Stay[] }>(`/admin/care/clients/${encodeURIComponent(id)}/stays`),
          ]);
          setPlaces(Array.isArray(placeResult.items) ? placeResult.items : []);
          setStays(Array.isArray(stayResult.items) ? stayResult.items : []);
        } catch (reason) {
          setPlaces([]);
          setStays([]);
          setPlacesError(friendlyError(reason, 'Place history could not be loaded.'));
        }
      } else {
        setPlaces([]);
        setStays([]);
      }
      if (canReadMapConfig) {
        try {
          const settings = await apiClient.get<{ items?: Array<{ id: string; value: unknown }> }>('/admin/care/settings');
          const map = settings.items?.find((item) => item.id === 'care.map_tile_url');
          setMapTileUrl(typeof map?.value === 'string' ? map.value : '');
        } catch {
          setMapTileUrl('');
        }
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : friendlyError(reason, 'Client details could not be loaded.'));
      setClient(null);
    } finally {
      setLoading(false);
    }
  }, [id, canReadPlaces, canReadMapConfig, canReadAgreements]);

  useEffect(() => { void load(); }, [load]);

  const placeById = useMemo(() => new Map(places.map((place) => [place.id, place])), [places]);
  const currentStay = useMemo(() => stays.find((stay) => !stay.ends_on) ?? null, [stays]);
  const currentPlaceId = currentStay?.place_id ?? '';
  const openEditor = () => {
    setEditorOpen(true);
    // Bring the form into view (it opens above the place list on a long page).
    window.setTimeout(() => editorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
  };
  const resetPlaceEditor = () => {
    setEditorOpen(false);
    setEditingPlaceId('');
    setPlaceLabel('Home');
    setPlaceAddress('');
    setCoords({ lat: '', lng: '', radius: '150', source: 'unknown' });
  };

  function editPlace(place: Place) {
    setEditingPlaceId(place.id);
    setPlaceLabel(place.label ?? 'Home');
    setPlaceAddress(place.address_text ?? '');
    setCoords({ lat: String(place.lat ?? ''), lng: String(place.lng ?? ''), radius: String(place.radius_m ?? 150), source: place.location_source ?? 'unknown' });
    openEditor();
  }

  async function makePrimary(place: Place) {
    setBusy(true); setError(''); setNotice('');
    try {
      await apiClient.patch(`/admin/care/places/${encodeURIComponent(place.id)}`, { is_primary: true });
      setNotice(`${place.label ?? 'Place'} is now the primary location.`);
      await load();
    } catch (reason) {
      setError(friendlyError(reason, 'The primary location could not be changed.'));
    } finally { setBusy(false); }
  }

  async function saveClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      let parsedOverrides: Record<string, unknown>;
      try {
        const parsed = JSON.parse(patientOverrides || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Patient overrides must be a JSON object.');
        parsedOverrides = parsed as Record<string, unknown>;
      } catch (reason) {
        setError(friendlyError(reason, 'Patient overrides must be valid JSON.'));
        setBusy(false);
        return;
      }
      await apiClient.patch(`/admin/care/clients/${encodeURIComponent(id)}`, {
        display_name: displayName.trim(),
        notes_for_nurse: notes.trim(),
        photo_allowed: photoAllowed,
        photo_required: photoRequired,
        photo_guidance_text: photoGuidance.trim() || null,
        patient_type: patientType,
        agreement_id: agreementId || null,
        patient_overrides: parsedOverrides,
      });
      setNotice('Client details saved and audited.');
      await load();
    } catch (reason) {
      setError(friendlyError(reason, 'Client details could not be saved.'));
    } finally { setBusy(false); }
  }

  async function savePlace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!id || !placeLabel.trim()) return;
    const lat = Number(coords.lat);
    const lng = Number(coords.lng);
    const radius = Number(coords.radius);
    if (!coords.lat.trim() || !coords.lng.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError('Place the pin on the map first: search, use your location, or tap the map.');
      return;
    }
    if (!coords.radius.trim() || !Number.isFinite(radius) || radius < 50 || radius > 1000) {
      setError('Enter a radius between 50 and 1000 metres.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    const body = {
      label: placeLabel.trim(), address_text: placeAddress.trim(),
      lat, lng, radius_m: Math.round(radius), location_source: coords.source,
      // Editing keeps the place's current primary flag; a new place is primary only when none exists yet.
      is_primary: editingPlaceId ? Boolean(placeById.get(editingPlaceId)?.is_primary) : !places.some((place) => place.is_primary),
    };
    try {
      if (editingPlaceId) {
        await apiClient.patch(`/admin/care/places/${encodeURIComponent(editingPlaceId)}`, body);
      } else {
        await apiClient.post(`/admin/care/clients/${encodeURIComponent(id)}/places`, { id: crypto.randomUUID(), ...body });
      }
      resetPlaceEditor();
      setNotice(editingPlaceId ? 'Location updated.' : 'Location created.');
      await load();
    } catch (reason) {
      setError(friendlyError(reason, 'Location could not be saved.'));
    } finally { setBusy(false); }
  }

  async function moveClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!movePlaceId || !moveStart) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiClient.post(`/admin/care/clients/${encodeURIComponent(id)}/stays`, {
        id: crypto.randomUUID(), place_id: movePlaceId, starts_on: moveStart,
      });
      setMoveOpen(false);
      setNotice('Move recorded. The server closes the previous stay and preserves history.');
      await load();
    } catch (reason) {
      setError(friendlyError(reason, 'The client move could not be saved.'));
    } finally { setBusy(false); }
  }

  if (loading) return <section className="admin-page"><LoadingNote>Loading client details…</LoadingNote></section>;
  if (!client) return <section className="admin-page"><Notice tone="error">{error || 'Client not found.'}</Notice><BackButton onClick={() => navigate('/care/clients')} label="Back to clients" /></section>;

  return (
    <section className="admin-page client-detail" aria-labelledby="client-detail-title">
      <BackButton onClick={() => navigate('/care/clients')} label="Back to clients" />
      <header className="page-header">
        <div><p className="eyebrow">Client profile</p><h1 id="client-detail-title" data-guide="admin.page">{client.display_name}</h1><p>{client.id} · {client.status ?? 'active'}</p></div>
      </header>
      {error && <Notice tone="error" floating onDismiss={() => setError('')}>{error}</Notice>}
      {notice && <Notice floating onDismiss={() => setNotice('')}>{notice}</Notice>}
      <form className="care-form client-profile-form" onSubmit={saveClient}>
        <h2>Profile and care notes</h2>
        <Field label="Client display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required requiredLabel="required" maxLength={120} disabled={!canEditClient} />
        <Field kind="textarea" label="Notes for nurse" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={280} disabled={!canEditClient} />
        <h3>Patient form configuration</h3>
        <Field kind="select" label="Patient type" value={patientType} onChange={(event) => setPatientType(event.target.value as 'Mama' | 'Baby' | 'General')} disabled={!canEditClient}>
          <option value="Mama">Mama</option><option value="Baby">Baby</option><option value="General">General</option>
        </Field>
        {canReadAgreements ? <Field kind="select" label="Completed agreement (source of patient details)" value={agreementId} onChange={(event) => setAgreementId(event.target.value)} disabled={!canEditClient}>
          <option value="">No linked agreement</option>
          {agreementOptions.map((agreement) => <option key={agreement.id} value={agreement.id}>{agreement.reference ?? agreement.id}{agreement.patient_name || agreement.client_name ? ` · ${agreement.patient_name ?? agreement.client_name}` : ''}</option>)}
        </Field> : <p>Agreement linking is visible to staff with agreements:read.</p>}
        <Field kind="textarea" label="Patient detail overrides (JSON object)" value={patientOverrides} onChange={(event) => setPatientOverrides(event.target.value)} disabled={!canEditClient} />
        <p className="client-form-help">Use overrides only for corrections or details not present in the agreement. Keep the agreement as the source record; supported fields include name, date of birth, contact, address, caregiver, emergency contact, allergies and accessibility.</p>
        <div className="client-photo-permission"><Checkbox label="Photo evidence is permitted for this client" checked={photoAllowed} onChange={(event) => setPhotoAllowed(event.target.checked)} disabled={!canEditClient} /></div>
        <Field kind="select" label="Required photo evidence" value={photoRequired} onChange={(event) => setPhotoRequired(event.target.value)} disabled={!canEditClient}>
          {PHOTO_REQUIREMENTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field kind="textarea" label="Photo guidance for nurse" value={photoGuidance} onChange={(event) => setPhotoGuidance(event.target.value)} maxLength={2000} disabled={!canEditClient} />
        {canEditClient && <Button type="submit" loading={busy}>Save client details</Button>}
      </form>

      <CareFormsAdminPanel clientId={id} />

      <section className="client-places" aria-labelledby="client-places-title">
        <div className="client-section-heading">
          <h2 id="client-places-title">Places and stays</h2>
          {canReadPlaces && (
            <div className="client-form-actions">
              {canCreatePlace && <Button onClick={() => { resetPlaceEditor(); openEditor(); }}>Add location</Button>}
              {canMoveClient && <Button variant="outline" disabled={places.length === 0} onClick={() => { setMovePlaceId(places.find((place) => place.id !== currentPlaceId)?.id ?? places[0]?.id ?? ''); setMoveOpen(true); }}>Move client</Button>}
            </div>
          )}
        </div>
        {!canReadPlaces && <p>Place history is available to users with the places:read permission.</p>}
        {placesError && <Notice tone="error">{placesError}</Notice>}
        {canReadPlaces && (
          <>
            {editorOpen && (canCreatePlace || (canEditPlace && editingPlaceId)) && (
              <form ref={editorRef} className="care-form client-location-editor" onSubmit={savePlace}>
                <h3>{editingPlaceId ? 'Edit location' : 'Add location'}</h3>
                <Field label="Place label" value={placeLabel} onChange={(event) => setPlaceLabel(event.target.value)} required requiredLabel="required" maxLength={80} />
                <Field kind="textarea" label="Landmark or directions (optional)" value={placeAddress} onChange={(event) => setPlaceAddress(event.target.value)} maxLength={300} placeholder="For example, behind the church, blue gate, second house on the left" />
                <MapPicker tileUrl={mapTileUrl} lat={coords.lat} lng={coords.lng} radius={coords.radius} onChange={(value) => setCoords((previous) => ({ ...previous, ...value }))} />
                <div className="client-form-actions"><Button type="submit" disabled={busy || (!canCreatePlace && !editingPlaceId)}>Save location</Button><Button type="button" variant="outline" onClick={resetPlaceEditor}>Cancel</Button></div>
              </form>
            )}
            <div className="client-places-layout">
              <div className="client-place-list">
                {places.length === 0 && <p className="client-empty">No places recorded for this client yet. Use Add location to pin where the client lives.</p>}
                {places.map((place) => (
                  <article className={`client-place-card${currentPlaceId === place.id ? ' is-current' : ''}`} key={place.id}>
                    <div>
                      <h3>{place.label ?? 'Place'}</h3>
                      <p className="client-place-tags">
                        {place.is_primary && <span className="client-tag">Primary</span>}
                        {currentPlaceId === place.id && <span className="client-tag is-live">Lives here now</span>}
                      </p>
                      <p>{place.address_text || 'No landmark or directions added.'}</p>
                      <p>Arrival radius: {place.radius_m ?? 150} m · Location: {SOURCE_LABEL[place.location_source ?? 'unknown']}</p>
                    </div>
                    <div className="client-place-actions">
                      <div className="client-place-action-group">
                        {canEditPlace && <Button variant="outline" size="compact" onClick={() => editPlace(place)}>Edit</Button>}
                        {canMoveClient && currentPlaceId !== place.id && <Button variant="outline" size="compact" onClick={() => { setMovePlaceId(place.id); setMoveOpen(true); }}>Move client here</Button>}
                      </div>
                      <div className="client-place-action-group">
                        {canEditPlace && !place.is_primary && <Button variant="outline" size="compact" disabled={busy} onClick={() => void makePrimary(place)}>Make primary</Button>}
                        {mapLink(place) && <Button variant="outline" size="compact" href={mapLink(place) ?? ''} target="_blank" rel="noreferrer">Open in Maps</Button>}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              <div className="client-stay-history"><h3>Where the client has stayed</h3>
                {currentStay && <p className="client-stay-now">Currently staying at <strong>{placeById.get(currentStay.place_id)?.label ?? 'an unnamed place'}</strong>.</p>}
                {stays.length === 0 ? <p>No stays recorded. Add a place, then choose Move client to record where the client lives.</p> : [...stays].sort((a, b) => b.starts_on.localeCompare(a.starts_on)).map((stay) => (
                  <article className="client-stay" key={stay.id}>
                    <span className={`client-stay-dot${stay.ends_on ? '' : ' is-current'}`} aria-hidden="true" />
                    <div>
                      <strong>{placeById.get(stay.place_id)?.label ?? stay.place_id}</strong>
                      <p>{stay.starts_on} – {stay.ends_on ?? 'Current stay'} · {durationText(daysBetween(stay.starts_on, stay.ends_on ?? localDate()))}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </>
        )}
      </section>
      {moveOpen && <CareSheet title="Move client" onClose={() => setMoveOpen(false)}>
        <form className="care-form" onSubmit={moveClient}>
          <p>The prior stay is closed by the server; previous stays remain in the timeline.</p>
          <Field kind="select" label="New place" value={movePlaceId} onChange={(event) => setMovePlaceId(event.target.value)} required requiredLabel="required">
            <option value="">Choose a place</option>{places.map((place) => <option key={place.id} value={place.id}>{place.label ?? place.id}{place.address_text ? ` – ${place.address_text}` : ''}</option>)}
          </Field>
          <Field label="Move effective date" type="date" value={moveStart} onChange={(event) => setMoveStart(event.target.value)} required requiredLabel="required" />
          <Button type="submit" disabled={busy || !movePlaceId}>Record move</Button>
        </form>
      </CareSheet>}
      <p><Link to="/care/places">Open place management</Link></p>
    </section>
  );
}
