import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@shared/lib/api/client';
import { useOpenSosPriority } from './useOpenSosCount';

vi.mock('@shared/lib/api/client', () => ({ apiClient: { get: vi.fn() } }));

const get = vi.mocked(apiClient.get);

describe('useOpenSosPriority', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('distinguishes an empty live queue from an unverified queue', async () => {
    get.mockResolvedValueOnce([
      { status: 'open', test: false },
      { status: 'resolved', test: false },
      { status: 'open', test: true },
    ]);
    const { result } = renderHook(() => useOpenSosPriority(true));
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current).toEqual({ count: 1, status: 'ready' }));
  });

  it('fails closed when the live SOS request fails', async () => {
    get.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useOpenSosPriority(true));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.count).toBe(0);
  });

  it('does not request the live SOS queue when the user lacks its scope', () => {
    const { result } = renderHook(() => useOpenSosPriority(false));
    expect(result.current).toEqual({ count: 0, status: 'disabled' });
    expect(get).not.toHaveBeenCalled();
  });
});
