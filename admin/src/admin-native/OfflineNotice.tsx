import { useEffect, useState } from 'react';
import { useConnectionStatus } from './connectionStatus';
import styles from './OfflineNotice.module.css';

const SHOW_MS = 6_000;

/**
 * A thin bar at the bottom for "offline", "server unreachable" and changes waiting to send.
 * It stays for a few seconds whenever the situation changes, then slides away and leaves the
 * status dot (ConnectionDot, next to the profile circle) to carry the state.
 */
export function OfflineNotice() {
  const { level, message, signature } = useConnectionStatus();
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [signature]);
  if (level === 'ok') return null;
  return (
    <div role="status" aria-hidden={!visible} className={styles.notice} data-level={level} data-visible={visible}>
      {message}
    </div>
  );
}
