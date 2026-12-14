import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

/** Close the active detail on Escape or the native Android back button. */
export function useDetailBack(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let removeNativeListener: (() => void) | undefined;

    const closeTopmostLayer = () => {
      // A dialog owns Escape/back while it is open. Let its own handler close it
      // rather than unexpectedly navigating away from the underlying detail.
      const modal = document.querySelector<HTMLElement>('[aria-modal="true"]');
      const dismissable = document.querySelector<HTMLElement>('[data-dismiss-on-escape="true"]');
      if (modal || dismissable) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }
      onBackRef.current();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[aria-modal="true"], [data-dismiss-on-escape="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      closeTopmostLayer();
    };
    document.addEventListener('keydown', handleKeyDown);

    if (Capacitor.isNativePlatform()) {
      void App.addListener('backButton', closeTopmostLayer)
        .then((listener) => {
          const remove = () => { void listener.remove(); };
          if (disposed) remove();
          else removeNativeListener = remove;
        })
        .catch(() => undefined);
    }

    return () => {
      disposed = true;
      document.removeEventListener('keydown', handleKeyDown);
      removeNativeListener?.();
    };
  }, [active]);
}
