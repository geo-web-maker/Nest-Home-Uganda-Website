const KEY = 'nest_device_id';

function randomId(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A random id made once per install and kept on this device only. Sign-in and refresh send it, and the
 * server only accepts a refresh token from the device that signed in with it. It is not a secret on its own,
 * but a refresh token copied off the phone is useless anywhere that does not hold this id as well.
 */
export function deviceId(): string {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored && stored.length >= 16) return stored;
    const made = randomId();
    localStorage.setItem(KEY, made);
    return made;
  } catch {
    return randomId(); // storage blocked: this id will not match next time, so the server asks for a new sign-in
  }
}

export const DEVICE_HEADER = 'X-Device-ID';
