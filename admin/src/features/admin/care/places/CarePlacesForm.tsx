import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { MapPicker } from '../components/MapPicker';
import type { CareAction, CareRow } from '../careScreenTypes';

type Coordinates = { lat: string; lng: string; radius: string };

export function CarePlacesForm({
  rows,
  canWritePlaces,
  canWriteClients,
  clientId,
  onClientIdChange,
  mapTileUrl,
  coords,
  onCoordsChange,
  stayPlaceId,
  onStayPlaceIdChange,
  stayStart,
  onStayStartChange,
  onAction,
}: {
  rows: CareRow[];
  canWritePlaces: boolean;
  canWriteClients: boolean;
  clientId: string;
  onClientIdChange: (value: string) => void;
  mapTileUrl: string;
  coords: Coordinates;
  onCoordsChange: (value: Coordinates) => void;
  stayPlaceId: string;
  onStayPlaceIdChange: (value: string) => void;
  stayStart: string;
  onStayStartChange: (value: string) => void;
  onAction: CareAction;
}) {
  return (
    <div className="care-form care-places">
      <section className="care-places-pick" aria-labelledby="places-pin-title">
        <h3 id="places-pin-title">1 · Pin the client’s location</h3>
        <Field
          kind="select"
          label="Client"
          value={clientId}
          onChange={(event) => onClientIdChange(event.target.value)}
          required
          requiredLabel="required"
        >
          <option value="">Choose a client</option>
          {rows.map((row) => (
            <option key={String(row.id)} value={String(row.id)}>
              {String(row.display_name ?? row.name ?? row.id)}
            </option>
          ))}
        </Field>
        {canWritePlaces ? (
          <>
            <MapPicker
              tileUrl={mapTileUrl}
              lat={coords.lat}
              lng={coords.lng}
              radius={coords.radius}
              onChange={onCoordsChange}
            />
            <Button
              type="button"
              disabled={!clientId || !coords.lat.trim() || !coords.lng.trim()}
              onClick={() => {
                if (!clientId) return;
                void onAction(`/admin/care/clients/${encodeURIComponent(clientId)}/places`, {
                  id: crypto.randomUUID(),
                  label: 'Home',
                  address_text: '',
                  lat: Number(coords.lat),
                  lng: Number(coords.lng),
                  radius_m: Number(coords.radius),
                  is_primary: true,
                });
              }}
            >
              Add place
            </Button>
          </>
        ) : null}
      </section>

      <section className="care-places-stay" aria-labelledby="places-stay-title">
        <h3 id="places-stay-title">2 · Record where the client is staying</h3>
        <Field
          label="Place ID for stay"
          value={stayPlaceId}
          onChange={(event) => onStayPlaceIdChange(event.target.value)}
        />
        <Field
          label="Stay start"
          type="date"
          value={stayStart}
          onChange={(event) => onStayStartChange(event.target.value)}
        />
        {canWriteClients ? (
          <Button
            type="button"
            disabled={!clientId || !stayPlaceId || !stayStart}
            onClick={() => {
              if (clientId && stayPlaceId && stayStart) {
                void onAction(`/admin/care/clients/${encodeURIComponent(clientId)}/stays`, {
                  id: crypto.randomUUID(),
                  place_id: stayPlaceId,
                  starts_on: stayStart,
                });
              }
            }}
          >
            Move client
          </Button>
        ) : null}
      </section>
    </div>
  );
}
