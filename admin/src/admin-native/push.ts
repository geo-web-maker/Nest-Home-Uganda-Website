import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

/** The server names these channels in every push. Android drops to a silent default channel if they do not exist yet. */
async function ensurePushChannels() {
  try {
    await PushNotifications.createChannel({ id: 'nest_normal', name: 'Updates', description: 'Mail and care updates', importance: 3, visibility: 1, vibration: true });
    await PushNotifications.createChannel({ id: 'nest_critical', name: 'Urgent safety alerts', description: 'SOS and critical care alerts', importance: 5, visibility: 1, vibration: true });
  } catch { /* Channels only exist on Android 8 and later. */ }
}

/** The layout (inside the router) listens for these, so a tap can open the right screen and a push can show while the app is open. */
export const PUSH_OPEN_EVENT = 'nest:push-open';
export const PUSH_RECEIVED_EVENT = 'nest:push-received';

/**
 * Push needs a Firebase config (google-services.json) compiled into the APK. Without one, the native
 * PushNotifications.register() call throws "Default FirebaseApp is not initialized" and the app closes as soon
 * as the person signs in. Push therefore stays off unless the build sets VITE_PUSH_ENABLED=true, which the
 * release workflow should do only when it also generates google-services.json.
 */
export const PUSH_ENABLED = import.meta.env.VITE_PUSH_ENABLED === 'true';

let tokenHandler: ((token: string) => Promise<void>) | null = null;
let listenerSetup: Promise<void> | null = null;

export function getAdminDeviceId(): string {
  let deviceId = window.localStorage.getItem('nhc.admin.device-id');
  if (!deviceId) {
    deviceId = crypto.randomUUID();
    window.localStorage.setItem('nhc.admin.device-id', deviceId);
  }
  return deviceId;
}

/**
 * Register the current admin account's native device token. The handler is refreshed when the signed-in
 * account changes, while native listeners are installed only once per app process. Returning false means
 * this build cannot register push or the permission was not granted.
 */
export async function registerAdminPush(onToken: (token: string) => Promise<void>): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || !PUSH_ENABLED) return false;
  tokenHandler = onToken;
  try {
    const permission = await PushNotifications.requestPermissions();
    if (permission.receive !== 'granted') return false;
    await ensurePushChannels();
    if (!listenerSetup) {
      listenerSetup = (async () => {
        await PushNotifications.addListener('registration', (token) => {
          const handler = tokenHandler;
          if (handler) void handler(token.value).catch(() => undefined);
        });
        await PushNotifications.addListener('pushNotificationReceived', (notification) => {
          window.dispatchEvent(new CustomEvent(PUSH_RECEIVED_EVENT, { detail: { title: notification.title ?? '', body: notification.body ?? '' } }));
        });
        await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
          window.dispatchEvent(new CustomEvent(PUSH_OPEN_EVENT, { detail: action.notification.data ?? {} }));
        });
      })().catch((reason) => {
        listenerSetup = null;
        throw reason;
      });
    }
    await listenerSetup;
    await PushNotifications.register();
    return true;
  } catch {
    /* Push is optional: a registration problem must never take the app down or block sign-in. */
    return false;
  }
}
