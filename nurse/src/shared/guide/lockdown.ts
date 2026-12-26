/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
/** Install before importing any live app module. The fake fetch is the only API transport. */
export class DemoBlocked extends Error {
  constructor(what: string) { super(`Disabled in practice: ${what}`); this.name = 'DemoBlocked'; }
}

export function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => { map.delete(key); },
    setItem: (key, value) => { map.set(key, String(value)); },
  };
}

function announceDisabled(win: Window, action: string): void {
  win.dispatchEvent(new CustomEvent('nest-demo:disabled', { detail: action }));
}

function prefixedIndexedDb(win: Window & typeof globalThis): IDBFactory {
  const original = win.indexedDB;
  if (!original) throw new DemoBlocked('IndexedDB is unavailable');
  const prefix = 'nest-demo-';
  return new Proxy(original, {
    get(target, property) {
      if (property === 'open') return (name: string, version?: number) => target.open(`${prefix}${name}`, version);
      if (property === 'deleteDatabase') return (name: string) => target.deleteDatabase(`${prefix}${name}`);
      if (property === 'databases') return typeof target.databases === 'function' ? () => target.databases().then((rows) => rows.filter((row) => row.name?.startsWith(prefix))) : undefined;
      const value = Reflect.get(target, property, target) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** Throws if a required isolation guard cannot be installed. */
export function installGuards(win: Window & typeof globalThis, fakeFetch: typeof fetch): void {
  const put = (target: object, name: PropertyKey, value: unknown) => {
    Object.defineProperty(target, name, { configurable: true, enumerable: false, writable: false, value });
  };
  const block = (what: string) => function blocked(): never { throw new DemoBlocked(what); };
  const local = memoryStorage();
  const session = memoryStorage();
  const blockedApi = ['XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker', 'SharedWorker'] as const;

  put(win, 'fetch', fakeFetch);
  put(win, 'localStorage', local);
  put(win, 'sessionStorage', session);
  put(win, 'indexedDB', prefixedIndexedDb(win));
  put(win, 'caches', undefined);
  put(win, 'open', () => { announceDisabled(win, 'Opening another window is disabled in practice.'); return null; });
  put(win.navigator, 'sendBeacon', () => false);
  put(win.navigator, 'serviceWorker', {
    register: block('service worker registration'),
    getRegistration: async () => undefined,
    getRegistrations: async () => [],
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
  put(win.navigator, 'geolocation', undefined);
  put(win.navigator, 'mediaDevices', undefined);
  put(win.navigator, 'credentials', undefined);
  put(win.navigator, 'clipboard', undefined);
  put(win.navigator, 'storage', undefined);
  put(win, 'Notification', undefined);
  // Cleared but writable: @capacitor/core assigns its own web object when it loads.
  // The native bridges are removed below, so that object can only run as a web app.
  Object.defineProperty(win, 'Capacitor', { configurable: true, enumerable: false, writable: true, value: undefined });
  put(win, 'CapacitorCustomPlatform', undefined);
  put(win, 'androidBridge', undefined);
  put(win, 'webkit', undefined);
  for (const name of blockedApi) put(win, name, block(name));
  // Libraries open a channel while loading, so this one must not throw. It sends and receives nothing.
  put(win, 'BroadcastChannel', class extends EventTarget {
    onmessage = null;
    onmessageerror = null;
    constructor(readonly name: string) { super(); }
    postMessage(): void {}
    close(): void {}
  });

  const cookieMap = new Map<string, string>();
  try {
    Object.defineProperty(win.document, 'cookie', {
      configurable: true,
      get: () => [...cookieMap].map(([key, value]) => `${key}=${value}`).join('; '),
      set: (raw: string) => {
        const pair = raw.split(';')[0] ?? '';
        const separator = pair.indexOf('=');
        if (separator < 1) return;
        const key = pair.slice(0, separator).trim();
        const value = pair.slice(separator + 1).trim();
        if (/(?:^|;\s*)max-age=0/i.test(raw) || /expires=Thu, 01 Jan 1970/i.test(raw)) cookieMap.delete(key);
        else cookieMap.set(key, value);
      },
    });
  } catch {
    throw new DemoBlocked('cannot isolate cookies');
  }

  const csp = win.document.createElement('meta');
  csp.httpEquiv = 'Content-Security-Policy';
  // Images and frames do not use fetch: keep other sites out of them too.
  // The one exception is OpenStreetMap tiles, so practice maps look real. They show only made-up places.
  csp.content = "connect-src 'none'; img-src 'self' data: blob: https://tile.openstreetmap.org; frame-src 'self' blob:; form-action 'none'";
  win.document.head.append(csp);

  const isBlockedLink = (raw: string): boolean => {
    const value = raw.trim().toLowerCase();
    if (/^(?:tel|sms|mailto):/.test(value)) return true;
    try { return new URL(raw, win.location.href).origin !== win.location.origin; }
    catch { return true; }
  };
  win.document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const link = target?.closest?.('a[href]');
    if (link && isBlockedLink(link.getAttribute('href') ?? '')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      announceDisabled(win, 'External links and device actions are disabled in practice.');
    }
  }, true);
  // Listens last, so the screen's own submit code has already run against the fake API.
  // Only a plain browser submit, which would leave the page, is left to stop here.
  win.addEventListener('submit', (event) => {
    if (event.defaultPrevented || (event.target as HTMLFormElement | null)?.method === 'dialog') return;
    event.preventDefault();
    announceDisabled(win, 'Browser form submission is disabled in practice.');
  });
  win.addEventListener('beforeunload', (event) => {
    // Keep same-origin SPA navigation available, but prevent accidental top-level escapes.
    if (win.parent === win) return;
    event.preventDefault();
  });
}
