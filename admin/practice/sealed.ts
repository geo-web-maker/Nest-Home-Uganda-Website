/**
 * Must be the first import of the practice bundle: it runs before any app module touches the browser.
 * It works with or without the frame's sandbox.
 */
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { installGuards } from '../../shared/guide/lockdown';
import { adminDemoFetch } from '../src/demo/server';

// A sealed frame has no real database, so practice gets one that lives in memory.
Object.defineProperty(window, 'indexedDB', { configurable: true, value: new IDBFactory() });
Object.defineProperty(window, 'IDBKeyRange', { configurable: true, value: IDBKeyRange });
installGuards(window, adminDemoFetch);
