import { useEffect, useState } from 'react';

const noticeStyle = {
  position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 10000,
  maxWidth: 'calc(100% - 16px)', padding: '8px 16px', borderRadius: 8,
  background: '#1f2933', color: '#ffffff',
} as const;

/** Tells the user why an action did nothing in practice. */
export function DemoNotice() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    let timer: number | undefined;
    const onDisabled = (event: Event) => {
      setMessage((event as CustomEvent<string>).detail || 'Disabled in practice.');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(''), 4_000);
    };
    window.addEventListener('nest-demo:disabled', onDisabled);
    return () => { window.removeEventListener('nest-demo:disabled', onDisabled); window.clearTimeout(timer); };
  }, []);
  return <div role="status" aria-live="polite" style={message ? noticeStyle : undefined}>{message}</div>;
}
