/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
/** Keep device acceptance false until the owner completes and records all four device checks. */
export const DEMO_DEVICE_ACCEPTANCE = Object.freeze({
  desktopBrowser: false,
  phoneBrowser: false,
  androidNurse: false,
  androidAdmin: false,
});

export const DEMO_RELEASE_ENABLED = Object.values(DEMO_DEVICE_ACCEPTANCE).every(Boolean);
/** Preview mode is only enabled by the dedicated Vite preview mode files. */
export const DEMO_PREVIEW_ENABLED = import.meta.env.MODE === 'preview' && import.meta.env.VITE_DEMO_PREVIEW === 'true';
export const DEMO_CAN_LAUNCH = DEMO_RELEASE_ENABLED || DEMO_PREVIEW_ENABLED;
