import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { getAdminDeviceId, PUSH_ENABLED, registerAdminPush } from '../../../admin-native/push';
import { apiClient } from '@shared/lib/api/client';
import { MAIL_CHANGED_EVENT } from './useMailUnread';
import { isDemo } from '../../../shared/guide/isDemo';

const SW_URL = '/sw.js';
const MANIFEST_URL = '/manifest.webmanifest';

const canPush = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyToBytes(base64Url: string): Uint8Array {
  const padded = base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

/**
 * Makes the admin installable and ready for notifications: links the manifest, registers the worker, and
 * refreshes the unread badge when a push arrives. Mount once in the admin shell.
 */
export function useAdminPwa(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || isDemo()) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const added = !link;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'manifest';
      link.href = MANIFEST_URL;
      document.head.appendChild(link);
    }
    if (canPush()) void navigator.serviceWorker.register(SW_URL, { scope: '/' }).catch(() => undefined);
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'nest-mail-push') window.dispatchEvent(new Event(MAIL_CHANGED_EVENT));
    };
    if (canPush()) navigator.serviceWorker.addEventListener('message', onMessage);
    return () => {
      if (added) link?.remove();
      if (canPush()) navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, [enabled]);
}

export type MailPush = {
  /** True when this browser can do push and the server has notifications switched on. */
  available: boolean;
  subscribed: boolean;
  blocked: boolean;
  busy: boolean;
  error: string;
  /** Plain-English reason the control is unavailable, or an empty string. */
  note: string;
  toggle: () => Promise<void>;
};

export function useMailPush(enabled: boolean): MailPush {
  const native = Capacitor.isNativePlatform();
  const [serverKey, setServerKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!enabled) return;
    if (native) {
      if (!PUSH_ENABLED) {
        setNote('Push notifications are not enabled in this Android build, so this device cannot register for them. Install a build made with Firebase push enabled.');
        return;
      }
      let alive = true;
      void PushNotifications.checkPermissions().then((permission) => {
        if (!alive) return;
        setBlocked(permission.receive === 'denied');
        setSubscribed(permission.receive === 'granted');
      }).catch(() => {
        if (alive) setNote('Android notification permission could not be checked. Review this app’s notification permission in Android Settings.');
      });
      return () => { alive = false; };
    }
    if (!canPush()) {
      setNote('This browser cannot show notifications. On iPhone, install the app to your Home Screen first.');
      return;
    }
    let alive = true;
    (async () => {
      try {
        const info = await apiClient.get<{ enabled: boolean; public_key: string | null }>('/mail/push/key');
        if (!alive) return;
        if (!info.enabled || !info.public_key) {
          setNote('Browser notifications are not set up yet. Turn on Browser notifications and add the VAPID keys in Mail settings.');
          return;
        }
        setServerKey(info.public_key);
        setBlocked(Notification.permission === 'denied');
        const registration = await navigator.serviceWorker.getRegistration('/');
        const existing = await registration?.pushManager.getSubscription();
        if (alive) setSubscribed(Boolean(existing) && Notification.permission === 'granted');
      } catch {
        if (alive) setNote('Could not check browser notifications. Your account may not have access, or the server is unreachable.');
      }
    })();
    return () => { alive = false; };
  }, [enabled, native]);

  const toggle = useCallback(async () => {
    if (native) {
      if (!PUSH_ENABLED) return;
      setBusy(true);
      setError('');
      try {
        const registered = await registerAdminPush(async (pushToken) => {
          await apiClient.post('/admin/care/devices', {
            device_id: getAdminDeviceId(),
            platform: Capacitor.getPlatform(),
            push_token: pushToken,
          });
        });
        const permission = await PushNotifications.checkPermissions();
        setBlocked(permission.receive === 'denied');
        setSubscribed(permission.receive === 'granted');
        if (permission.receive !== 'granted') {
          setError('Notifications were not allowed. Enable notifications for this app in Android Settings, then try again.');
        } else if (!registered) {
          setError('Android permission is enabled, but this device could not register for push. Check the app configuration and try again.');
        } else {
          setNote('Android notifications are enabled for this device. Delivery is managed by the app notification service.');
        }
      } catch {
        setError('Android could not enable notifications. Review this app’s notification permission in Android Settings.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!serverKey) return;
    setBusy(true);
    setError('');
    try {
      const registration = await navigator.serviceWorker.register(SW_URL, { scope: '/' });
      await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        await apiClient.post('/mail/push/unsubscribe', { endpoint: existing.endpoint }).catch(() => undefined);
        await existing.unsubscribe();
        setSubscribed(false);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setBlocked(permission === 'denied');
        setError('Notifications were not allowed. Allow them in your browser or phone settings, then try again.');
        return;
      }
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(serverKey) as BufferSource,
      });
      await apiClient.post('/mail/push/subscribe', subscription.toJSON());
      setSubscribed(true);
    } catch {
      setError('Could not turn notifications on. On iPhone, install the app to your Home Screen first.');
    } finally {
      setBusy(false);
    }
  }, [native, serverKey]);

  return { available: native ? PUSH_ENABLED : Boolean(serverKey), subscribed, blocked, busy, error, note: native ? note : serverKey ? '' : note, toggle };
}
