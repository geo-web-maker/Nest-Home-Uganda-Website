import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../../lib/api/client';
import { copy } from '../../copy';
import { useNurseAppVersion } from './useNurseAppVersion';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } }));
vi.mock('../../lib/api/client', () => ({ apiRequest: vi.fn() }));
vi.mock('../../copy', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../copy')>()), getInstalledVersion: async () => '1.0.0' }));

const mount = (setMessage = vi.fn()) => ({ setMessage, ...renderHook(() => useNurseAppVersion({ token: 'tok', signedIn: true, setMessage })) });

beforeEach(() => vi.clearAllMocks());

describe('update check messages', () => {
  it('treats "no release published yet" as a normal answer, not as an unavailable service', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ has_releases: false, latest: null, min_supported: '0.1.0' } as never);
    const { setMessage, result } = mount();
    await waitFor(() => expect(result.current.versionInfo).not.toBeNull());
    expect(setMessage).not.toHaveBeenCalled();
    expect(result.current.updateBlocked).toBe(false);
  });

  it('the automatic check after sign-in never shows a warning when it fails', async () => {
    vi.mocked(apiRequest).mockRejectedValue({ status: 503, detail: 'starting' });
    const { setMessage } = mount();
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(setMessage).not.toHaveBeenCalled();
  });

  it('a person pressing check again is told when the service cannot be reached', async () => {
    vi.mocked(apiRequest).mockRejectedValue({ status: 0, code: 'network_error' });
    const { setMessage, result } = mount();
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    await act(async () => { await result.current.checkForUpdate(); });
    expect(setMessage).toHaveBeenCalledWith(copy.messages.updateUnavailable);
  });

  it('a refused session (401) is never reported as an unavailable update service', async () => {
    vi.mocked(apiRequest).mockRejectedValue({ status: 401, detail: 'expired' });
    const { setMessage, result } = mount();
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    await act(async () => { await result.current.checkForUpdate(); });
    expect(setMessage).not.toHaveBeenCalled();
  });

  it('a manual check that works says the status was refreshed', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ has_releases: true, latest: '1.2.0', min_supported: '1.0.0' } as never);
    const { setMessage, result } = mount();
    await waitFor(() => expect(result.current.versionInfo?.latest).toBe('1.2.0'));
    expect(setMessage).not.toHaveBeenCalled();
    await act(async () => { await result.current.checkForUpdate(); });
    expect(setMessage).toHaveBeenCalledWith(copy.messages.versionRefreshed);
  });
});
