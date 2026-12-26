/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { DemoBlocked } from './lockdown';

export type DemoRoute = {
  method: string;
  path: RegExp;
  handle: (match: RegExpMatchArray, body: unknown, request: Request, url: URL) => unknown | Promise<unknown>;
};

function response(value: unknown, status = 200): Response {
  return new Response(value === undefined ? null : JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** A same-origin API fake. Every unmatched request is recorded and rejected, never forwarded. */
export function createDemoFetch(routes: readonly DemoRoute[], record: (message: string) => void) {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let request: Request;
    try { request = new Request(typeof input === 'string' ? new URL(input, window.location.origin) : input, init); }
    catch (error) {
      record(`Invalid request: ${error instanceof Error ? error.message : String(error)}`);
      throw new DemoBlocked('invalid fetch request');
    }
    const url = new URL(request.url, window.location.origin);
    let configuredApi: URL;
    try {
      configuredApi = new URL(import.meta.env.VITE_API_URL || '/', window.location.origin);
    } catch {
      record('Invalid VITE_API_URL configuration in demo build');
      throw new DemoBlocked('invalid demo API base URL');
    }
    const configuredPrefix = `${configuredApi.pathname.replace(/\/$/, '')}/api/v1`;
    const localPrefix = '/api/v1';
    const acceptedPrefixes = [
      { origin: window.location.origin, prefix: localPrefix },
      { origin: configuredApi.origin, prefix: configuredPrefix },
    ];
    const accepted = acceptedPrefixes.find(({ origin, prefix }) => url.origin === origin && url.pathname.startsWith(`${prefix}/`));
    if (!accepted) {
      record(`${request.method.toUpperCase()} ${url.origin}${url.pathname} (outside demo API)`);
      throw new DemoBlocked(`${request.method.toUpperCase()} ${url.pathname}`);
    }
    const path = url.pathname.slice(accepted.prefix.length);
    const method = request.method.toUpperCase();
    for (const route of routes) {
      const match = method === route.method.toUpperCase() ? path.match(route.path) : null;
      if (!match) continue;
      let body: unknown;
      const raw = await request.clone().text();
      if (raw && request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
        try { body = JSON.parse(raw) as unknown; }
        catch { throw new DemoBlocked(`invalid JSON body for ${method} ${path}`); }
      }
      try {
        const result = await route.handle(match, body, request, url);
        return result instanceof Response ? result : response(result);
      } catch (error) {
        record(`${method} ${path} failed: ${error instanceof Error ? error.message : String(error)}`);
        throw error;
      }
    }
    record(`${method} ${path} (unknown route)`);
    // A save with no fixture still succeeds, so the form can be tried. Nothing is sent anywhere.
    if (method !== 'GET' && method !== 'HEAD') {
      let sent: unknown;
      try { sent = JSON.parse(await request.clone().text()); } catch { sent = undefined; }
      const fields = sent && typeof sent === 'object' && !Array.isArray(sent) ? sent : {};
      return response({ ...fields, id: 'DEMO-NEW-001', status: 'accepted', practice: true });
    }
    throw new DemoBlocked(`${method} ${path}`);
  };
}
