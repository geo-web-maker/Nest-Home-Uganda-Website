/** The trial has no service worker. */
export function useRegisterSW() {
  return { needRefresh: [false, () => undefined] as const, offlineReady: [false, () => undefined] as const, updateServiceWorker: async () => undefined };
}
