import { beforeEach, describe, expect, it } from 'vitest';
import { DEVICE_HEADER, deviceId } from './deviceId';

describe('deviceId', () => {
  beforeEach(() => localStorage.clear());

  it('is made once and reused', () => {
    const first = deviceId();
    expect(first).toMatch(/^[a-f0-9]{48}$/);
    expect(deviceId()).toBe(first);
  });

  it('is replaced when the stored value is too short for the server to accept', () => {
    localStorage.setItem('nest_device_id', 'short');
    expect(deviceId().length).toBeGreaterThanOrEqual(16);
  });

  it('uses the header the server and CORS already allow', () => {
    expect(DEVICE_HEADER).toBe('X-Device-ID');
  });
});
