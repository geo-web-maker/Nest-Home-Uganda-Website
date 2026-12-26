/** Practice has no service worker, so there is never an update to offer. */
export function useRegisterSW() {
  const unused = () => undefined;
  return {
    needRefresh: [false, unused] as const,
    offlineReady: [false, unused] as const,
    updateServiceWorker: async () => undefined,
  };
}
