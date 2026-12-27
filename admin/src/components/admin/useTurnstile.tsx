import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useRef, useState } from 'react';

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type Api = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
const api = () => (window as unknown as { turnstile?: Api }).turnstile;

/** Turnstile for the browser sign-in page. The Android app never shows it. */
export function useTurnstile() {
  const siteKey = Capacitor.isNativePlatform() ? undefined : import.meta.env.VITE_TURNSTILE_SITE_KEY;
  const [token, setToken] = useState('');
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const widget = useRef<string>();

  useEffect(() => {
    if (!siteKey || !node) return;
    const draw = () => {
      if (widget.current || !api()) return;
      widget.current = api()?.render(node, {
        sitekey: siteKey,
        callback: (value: string) => setToken(value),
        'expired-callback': () => setToken(''),
        'error-callback': () => setToken(''),
      });
    };
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', draw);
    draw();
    return () => {
      script?.removeEventListener('load', draw);
      if (widget.current) api()?.remove(widget.current);
      widget.current = undefined;
      setToken('');
    };
  }, [siteKey, node]);

  /** A token works once, so call this after a failed attempt. */
  const reset = useCallback(() => {
    setToken('');
    if (widget.current) api()?.reset(widget.current);
  }, []);

  return {
    token,
    reset,
    blocked: Boolean(siteKey) && !token,
    widget: siteKey ? <div ref={setNode} aria-label="Security check" style={{ minHeight: 65 }} /> : null,
  };
}
