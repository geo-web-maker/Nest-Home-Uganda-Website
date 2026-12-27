import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api/client';
import { Card } from '../ui/Card';
import { PillButton } from '../ui/PillButton';

type Device = { id: string; label: string | null; last_seen_at: string; current: boolean };

/** The signed-in person's own devices. Removing one signs it out and it needs a code next time. */
export function TrustedDevices() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    apiRequest<Device[]>('/auth/devices')
      .then((rows) => setDevices(Array.isArray(rows) ? rows : []))
      .catch(() => setError('Your devices could not be loaded.'));
  }, []);
  async function remove(id: string) {
    try {
      await apiRequest(`/auth/devices/${id}`, { method: 'DELETE' });
      setDevices((rows) => rows.filter((row) => row.id !== id));
    } catch {
      setError('The device could not be removed.');
    }
  }
  return <Card className="mk-profile-section" data-guide="profile.devices">
    <h3>My devices</h3>
    <p>Removing a device signs it out. It will need a sign-in code next time.</p>
    {devices.map((device) => <div key={device.id}>
      <p>{device.label || 'Unknown device'}{device.current ? ' (this device)' : ''}</p>
      <p>Last sign-in {new Date(device.last_seen_at).toLocaleDateString()}</p>
      {!device.current && <PillButton tone="ghost" onClick={() => void remove(device.id)}>Remove</PillButton>}
    </div>)}
    {error && <p role="alert">{error}</p>}
  </Card>;
}
