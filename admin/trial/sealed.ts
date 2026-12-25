/** Must be the first import of the frame: it runs before any app module touches the browser. */
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { installGuards } from '../../shared/guide/lockdown';
import { adminDemoFetch } from '../src/demo/server';

function blocked(read: () => unknown): boolean {
  try { read(); return false; } catch { return true; }
}

const bridge = (window as unknown as { androidBridge?: unknown }).androidBridge;

/** Measured before the practice guards replace anything, so it shows what the sandbox itself does. */
export const seal = {
  'Cannot read the outer page': blocked(() => window.parent.document.body),
  'Cannot read saved data': blocked(() => window.localStorage.length),
  'Cannot read cookies': blocked(() => document.cookie),
  'Has no Android bridge': bridge === undefined,
};

// A sealed frame has no real database, so practice gets one that lives in memory.
Object.defineProperty(window, 'indexedDB', { configurable: true, value: new IDBFactory() });
Object.defineProperty(window, 'IDBKeyRange', { configurable: true, value: IDBKeyRange });
installGuards(window, adminDemoFetch);
