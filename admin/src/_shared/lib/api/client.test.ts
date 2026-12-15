/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import { ApiError, REQUEST_TIMEOUT_MS, apiClient, createApiClient, setAuthHooks } from './client';
import { CLIENT_BUILD, isUpgradeRequired, resetUpgradeRequired } from './clientBuild';

const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status });

const BASE = 'https://api.test';

describe('createApiClient', () => {
  it('sends JSON with credentials and a bearer token, and returns the parsed body', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(200, { ok: true }));
    const client = createApiClient({ baseUrl: BASE, fetchImpl, getAccessToken: () => 'tok' });
    const out = await client.post<{ ok: boolean }>('/auth/login', { a: 1 });
    expect(out).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('https://api.test/api/v1/auth/login');
    expect(init).toMatchObject({ method: 'POST', credentials: 'include', body: '{"a":1}' });
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer tok',
      'Content-Type': 'application/json',
    });
  });

  it('sends a JSON PUT for settings updates', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(200, { saved: true }));
    const client = createApiClient({ baseUrl: BASE, fetchImpl });
    await expect(client.put('/admin/care/settings/sms.monthly_cap', { value: 500 })).resolves.toEqual({ saved: true });
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({ method: 'PUT', body: '{"value":500}', credentials: 'include' });
  });

  it('sends a DELETE with no body and accepts an empty 204 reply', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(204, null));
    const client = createApiClient({ baseUrl: BASE, fetchImpl, getAccessToken: () => 'tok' });
    await expect(client.delete('/mail/drafts/d1')).resolves.toBeUndefined();
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('https://api.test/api/v1/mail/drafts/d1');
    expect(init).toMatchObject({ method: 'DELETE', credentials: 'include' });
    expect(init?.body).toBeUndefined();
  });

  it('builds the query string and skips empty params', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(200, []));
    await createApiClient({ baseUrl: BASE, fetchImpl }).get('/x', {
      params: { q: 'a b', page: 2, none: undefined, empty: '' },
    });
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('https://api.test/api/v1/x?q=a+b&page=2');
  });

  it('throws ApiError with fields for a 422', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      json(422, {
        error: { code: 'validation_error', message: 'Bad', fields: { phone: 'bad' } },
      }),
    );
    const call = createApiClient({ baseUrl: BASE, fetchImpl }).post('/p', {});
    await expect(call).rejects.toBeInstanceOf(ApiError);
    await expect(call).rejects.toMatchObject({
      status: 422,
      code: 'validation_error',
      message: 'Bad',
      fields: { phone: 'bad' },
    });
  });

  it('maps 429 without a body to rate_limited', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(429, null));
    await expect(createApiClient({ baseUrl: BASE, fetchImpl }).get('/x')).rejects.toMatchObject({
      status: 429,
      code: 'rate_limited',
    });
  });

  it('turns a network failure into an actionable endpoint-specific diagnosis', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'));
    await expect(createApiClient({ baseUrl: BASE, fetchImpl }).get('/mail/attachments/presign')).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
      message: expect.stringContaining('Check your internet connection, API base URL, DNS/TLS, and browser CORS configuration'),
      endpoint: 'GET /api/v1/mail/attachments/presign',
    });
  });

  it('preserves server request IDs and useful proxy error text', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response('upstream storage unavailable', { status: 502, headers: { 'X-Request-ID': 'req-123' } }));
    await expect(createApiClient({ baseUrl: BASE, fetchImpl }).post('/mail/attachments/presign', {})).rejects.toMatchObject({
      status: 502, message: expect.stringContaining('upstream storage unavailable'), requestId: 'req-123',
    });
  });

  it('retries once after a 401 when the session refreshes, then gives up', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(401, { error: { code: 'unauthorized', message: 'No' } }))
      .mockResolvedValueOnce(json(200, { n: 1 }));
    const onUnauthorized = vi.fn().mockResolvedValue(true);
    const client = createApiClient({ baseUrl: BASE, fetchImpl, onUnauthorized });
    await expect(client.get('/me')).resolves.toEqual({ n: 1 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    const still401 = vi.fn<typeof fetch>().mockImplementation(async () => json(401, {}));
    const again = createApiClient({ baseUrl: BASE, fetchImpl: still401, onUnauthorized });
    await expect(again.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(still401).toHaveBeenCalledTimes(2);
  });

  it('does not retry when refresh fails or retryOn401 is false', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => json(401, {}));
    const failed = createApiClient({
      baseUrl: BASE,
      fetchImpl,
      onUnauthorized: () => Promise.resolve(false),
    });
    await expect(failed.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const onUnauthorized = vi.fn().mockResolvedValue(true);
    const login = createApiClient({ baseUrl: BASE, fetchImpl, onUnauthorized });
    await expect(login.post('/auth/login', {}, { retryOn401: false })).rejects.toMatchObject({
      status: 401,
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('sends extra headers from the request options', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(200, {}));
    await createApiClient({ baseUrl: BASE, fetchImpl }).post('/auth/refresh', undefined, {
      headers: { 'X-CSRF-Token': 'c1' },
    });
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'c1' });
  });
});

describe('default apiClient auth hooks', () => {
  afterEach(() => {
    setAuthHooks({});
    vi.unstubAllGlobals();
  });

  it('sends no token until hooks are installed, then sends the installed one', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(json(200, {})));
    vi.stubGlobal('fetch', fetchMock);
    await apiClient.get('/public/services');
    expect(fetchMock.mock.calls[0]?.[1]?.headers).not.toHaveProperty('Authorization');

    setAuthHooks({ getAccessToken: () => 'late-token' });
    await apiClient.get('/admin/scopes');
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toMatchObject({
      Authorization: 'Bearer late-token',
    });
  });
});

describe('client build header and upgrade signal', () => {
  beforeEach(() => resetUpgradeRequired());

  it('sends X-Client-Build on signed-in requests only', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => json(200, {}));
    await createApiClient({ baseUrl: BASE, fetchImpl, getAccessToken: () => 'tok' }).get('/mail/unread');
    await createApiClient({ baseUrl: BASE, fetchImpl }).get('/public/services');
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({ 'X-Client-Build': String(CLIENT_BUILD) });
    expect(fetchImpl.mock.calls[1]?.[1]?.headers).not.toHaveProperty('X-Client-Build');
  });

  it('raises the upgrade signal and a typed error on a 426', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      json(426, { error: { code: 'upgrade_required', message: 'Please update.' } }),
    );
    const client = createApiClient({ baseUrl: BASE, fetchImpl, getAccessToken: () => 'tok' });
    await expect(client.get('/mail/mailboxes')).rejects.toMatchObject({ status: 426, code: 'upgrade_required' });
    expect(isUpgradeRequired()).toBe(true);
  });

  it('shows a pause as an error without asking for an update', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      json(403, { error: { code: 'client_blocked', message: 'Paused.' } }),
    );
    const client = createApiClient({ baseUrl: BASE, fetchImpl, getAccessToken: () => 'tok' });
    await expect(client.get('/mail/unread')).rejects.toMatchObject({ status: 403, code: 'client_blocked' });
    expect(isUpgradeRequired()).toBe(false);
  });
});


describe('request timeout', () => {
  it('turns a stalled request into a network ApiError instead of hanging', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn<typeof fetch>((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const client = createApiClient({ baseUrl: BASE, fetchImpl });
    const pending = client.get('/slow').catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 1);
    const error = await pending;
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(0);
    expect((error as ApiError).message).toMatch(/timed out/i);
    vi.useRealTimers();
  });

  it('still honours the caller abort and does not call it a timeout', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn<typeof fetch>((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const client = createApiClient({ baseUrl: BASE, fetchImpl });
    const pending = client.get('/slow', { signal: controller.signal }).catch((error: unknown) => error);
    controller.abort();
    expect(((await pending) as ApiError).message).not.toMatch(/timed out/i);
  });

  it('does not cut off a response once its headers have arrived', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(200, { ok: true }));
    const client = createApiClient({ baseUrl: BASE, fetchImpl });
    await expect(client.get('/ok')).resolves.toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS * 2);
    vi.useRealTimers();
  });
});
