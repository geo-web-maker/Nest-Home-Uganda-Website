/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createDemoFetch } from '../fakeServer';
import { DemoBlocked, installGuards } from '../lockdown';
import { readFrameMessage, readHostMessage } from '../protocol';

const session = '0123456789abcdef0123456789abcdef';
const parentOrigin = window.location.origin;

describe('demo fake API', () => {
  it('returns real Responses, supports the configured /nest API base, and rejects unknown routes without forwarding', async () => {
    const issues: string[] = [];
    const fetcher = createDemoFetch([{ method: 'GET', path: /^\/clients$/, handle: () => ({ items: [{ id: 'DEMO-CLIENT-001' }] }) }], (issue) => issues.push(issue));
    const response = await fetcher('/api/v1/clients');
    expect(response).toBeInstanceOf(Response);
    expect(await response.json()).toEqual({ items: [{ id: 'DEMO-CLIENT-001' }] });
    await expect(fetcher('/api/v1/not-configured')).rejects.toBeInstanceOf(DemoBlocked);
    expect(issues[0]).toContain('unknown route');
    await expect(fetcher('https://external.example.test/data')).rejects.toBeInstanceOf(DemoBlocked);
  });

  it('normalizes the multi-site API base path without admitting requests outside it', async () => {
    const issues: string[] = [];
    vi.stubEnv('VITE_API_URL', 'https://api.example.test/nest');
    const fetcher = createDemoFetch([{ method: 'GET', path: /^\/clients$/, handle: () => ({ items: [{ id: 'DEMO-CLIENT-002' }] }) }], (issue) => issues.push(issue));
    const response = await fetcher('https://api.example.test/nest/api/v1/clients');
    expect(await response.json()).toEqual({ items: [{ id: 'DEMO-CLIENT-002' }] });
    await expect(fetcher('https://api.example.test/other/api/v1/clients')).rejects.toBeInstanceOf(DemoBlocked);
    expect(issues[0]).toContain('outside demo API');
    vi.unstubAllEnvs();
  });
});

describe('lockdown', () => {
  it('replaces browser storage and blocks network and device capabilities', async () => {
    const oldLocal = window.localStorage;
    // jsdom has no IndexedDB, and the guard refuses to install without one.
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: {} });
    const fakeFetch = createDemoFetch([], () => undefined);
    installGuards(window, fakeFetch);
    await expect(window.fetch('/api/v1/unknown')).rejects.toBeInstanceOf(DemoBlocked);
    for (const name of ['XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker', 'SharedWorker'] as const) {
      expect(() => new (window[name] as unknown as new (url: string) => unknown)('/x')).toThrow(DemoBlocked);
    }
    expect(window.navigator.sendBeacon('/x')).toBe(false);
    expect(window.indexedDB).toBeDefined();
    expect(window.caches).toBeUndefined();
    expect(window.navigator.geolocation).toBeUndefined();
    expect((window as unknown as { Capacitor?: unknown }).Capacitor).toBeUndefined();
    window.localStorage.setItem('live', 'changed');
    expect(window.localStorage.getItem('live')).toBe('changed');
    expect(oldLocal.getItem('live')).toBeNull();
    expect(document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toContain("connect-src 'none'");
  });
});

describe('frame protocol', () => {
  const data = { source: 'nest-demo', session, type: 'ready' };
  const frameEvent = (origin: string, source: Window | null, value: unknown = data) => ({ data: value, origin, source }) as unknown as MessageEvent;
  const hostEvent = (origin: string, source: Window | null, value: unknown) => ({ data: value, origin, source }) as unknown as MessageEvent;

  it('accepts frame messages only from same-origin frame and matching session', () => {
    expect(readFrameMessage(frameEvent(parentOrigin, window), window, session, ['ready'])).toEqual(data);
    expect(readFrameMessage(frameEvent('null', window), window, session, ['ready'])).toEqual(data); // sealed frame
    expect(readFrameMessage(frameEvent('https://attacker.test', window), window, session, ['ready'])).toBeNull();
    expect(readFrameMessage(frameEvent('null', null), window, session, ['ready'])).toBeNull();
    expect(readFrameMessage(frameEvent(parentOrigin, null), window, session, ['ready'])).toBeNull();
    expect(readFrameMessage(frameEvent(parentOrigin, window, { ...data, session: 'wrong' }), window, session, ['ready'])).toBeNull();
    expect(readFrameMessage(frameEvent(parentOrigin, window, { ...data, type: 'exit-requested' }), window, session, ['exit-requested'])?.type).toBe('exit-requested');
  });

  it('accepts host commands only from the actual parent, exact origin and frame session', () => {
    const command = { source: 'nest-demo', type: 'start-tour', session, tour: 'today', name: 'Demo Nurse', scopes: ['field:use'] };
    expect(readHostMessage(hostEvent(parentOrigin, window, command), window, parentOrigin, session)).toEqual(command);
    expect(readHostMessage(hostEvent('https://attacker.test', window, command), window, parentOrigin, session)).toBeNull();
    expect(readHostMessage(hostEvent(parentOrigin, null, command), window, parentOrigin, session)).toBeNull();
    expect(readHostMessage(hostEvent(parentOrigin, window, { ...command, session: 'wrong' }), window, parentOrigin, session)).toBeNull();
    expect(readHostMessage(hostEvent(parentOrigin, window, { ...command, scopes: [42] }), window, parentOrigin, session)).toBeNull();
  });
});

describe('demo lockdown in a fresh frame', () => {
  function locked() {
    const element = document.createElement('iframe');
    document.body.append(element);
    const frame = element.contentWindow as Window & typeof globalThis & { Capacitor?: unknown };
    Object.defineProperty(frame, 'indexedDB', { configurable: true, value: {} });
    installGuards(frame, vi.fn() as unknown as typeof fetch);
    return { element, frame };
  }

  it('clears the native object but lets the web runtime assign its own', () => {
    const { element, frame } = locked();
    expect(frame.Capacitor).toBeUndefined();
    expect(() => { frame.Capacitor = { platform: 'web' }; }).not.toThrow();
    element.remove();
  });

  it('gives libraries a channel that sends nothing', () => {
    const { element, frame } = locked();
    const channel = new frame.BroadcastChannel('auth');
    expect(() => { channel.postMessage('x'); channel.close(); }).not.toThrow();
    element.remove();
  });

  it('keeps images and frames on this origin', () => {
    const { element, frame } = locked();
    const policy = frame.document.querySelector<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy"]')?.content;
    expect(policy).toContain("img-src 'self' data: blob:");
    expect(policy).toContain("frame-src 'self' blob:");
    element.remove();
  });
});
