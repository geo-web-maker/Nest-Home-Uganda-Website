/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { Capacitor } from '@capacitor/core';

export type DemoTarget = 'desktopBrowser' | 'phoneBrowser' | 'androidNurse' | 'androidAdmin';
/** One tour the user got to the end of. */
export type DemoSection = { key: string; version: number; skipped: number; missing: number };

/** Which of the four device checks this device can count towards. Tablets count towards none. */
export function demoTarget(app: 'nurse' | 'admin'): DemoTarget | null {
  if (Capacitor.isNativePlatform()) return app === 'nurse' ? 'androidNurse' : 'androidAdmin';
  if (!window.matchMedia?.('(pointer: coarse)').matches) return 'desktopBrowser';
  return Math.min(window.screen.width, window.screen.height) < 600 ? 'phoneBrowser' : null;
}
