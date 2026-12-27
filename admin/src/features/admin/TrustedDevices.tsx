import { useEffect, useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import { apiClient } from '@shared/lib/api/client';
import { DEVICE_HEADER, deviceId } from '../../admin-native/deviceId';

type Device = { id: string; label: string | null; last_seen_at: string; current: boolean };

/** The signed-in person's own devices. Removing one signs it out and it needs a code next time. */
export function TrustedDevices() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    apiClient.get<Device[]>('/auth/devices', { headers: { [DEVICE_HEADER]: deviceId() } })
      .then((rows) => setDevices(Array.isArray(rows) ? rows : []))
      .catch(() => setError('Your devices could not be loaded.'));
  }, []);
  async function remove(id: string) {
    try {
      await apiClient.delete(`/auth/devices/${id}`);
      setDevices((rows) => rows.filter((row) => row.id !== id));
    } catch {
      setError('The device could not be removed.');
    }
  }
  return <article className="care-form">
    <h2>My devices</h2>
    <p>Removing a device signs it out. It will need a sign-in code next time.</p>
    <ul>
      {devices.map((device) => <li key={device.id}>
        <p>{device.label || 'Unknown device'}{device.current ? ' (this device)' : ''}</p>
        <p>Last sign-in {new Date(device.last_seen_at).toLocaleDateString()}</p>
        {!device.current && <Button type="button" variant="outline" onClick={() => void remove(device.id)}>Remove</Button>}
      </li>)}
    </ul>
    {error && <p role="alert">{error}</p>}
  </article>;
}
