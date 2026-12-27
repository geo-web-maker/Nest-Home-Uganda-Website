import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { apiRequest } from '../lib/api/client';
import { SESSION_EXPIRED_EVENT } from '../lib/api/sessionEvents';
import { clearStoredWebCredential, saveWebCredential } from '../lib/api/webCredential';
import { clearRefreshToken, saveRefreshToken } from '../platform/secureTokenStorage';
import { copy } from '../copy';

type SessionResponse = { access_token: string; refresh_token?: string; csrf_token?: string };
type PasswordChangeResponse = { password_change_required: true; set_password_token: string; purpose: 'invite' | 'reset' };

/** The password was a temporary one: no session is issued until the nurse chooses their own. */
export class PasswordChangeRequiredError extends Error {
  constructor(readonly token: string, readonly purpose: 'invite' | 'reset') { super('password_change_required'); }
}
/** The password was right but this phone is new: a code has been sent to the account owner. */
export class DeviceCodeRequiredError extends Error {
  constructor(readonly sentTo: string) { super('device_code_required'); }
}
export type SessionCallbacks = {
  onAuthenticated?: (token: string) => Promise<void> | void;
  onMessage?: (message: string) => void;
  clearLocalSession?: () => Promise<void> | void;
};

/** Session mutation helpers; the caller owns profile hydration and logout warning UI. */
export function useSession(callbacks: SessionCallbacks = {}) {
  const [token, setToken] = useState(() => sessionStorage.getItem('nurse_access_token') ?? '');
  /** True when the phone holds a stored refresh token and a cached account but has no live access token yet
   *  (cold start without a network). The app opens signed in and the token is refreshed in the background. */
  const [offlineTrusted, setOfflineTrusted] = useState(false);
  const signIn = useCallback(async (identifier: string, password: string, turnstileToken?: string, deviceCode?: string) => {
    const path = Capacitor.isNativePlatform() ? '/auth/native/login' : '/auth/login';
    const result = await apiRequest<SessionResponse | PasswordChangeResponse | { device_code_required: true; sent_to: string }>(path, { method: 'POST', body: JSON.stringify({ email: identifier, password, ...(deviceCode ? { device_code: deviceCode } : {}) }), ...(turnstileToken ? { headers: { 'X-Turnstile-Token': turnstileToken } } : {}) });
    if ('device_code_required' in result) throw new DeviceCodeRequiredError(result.sent_to);
    if ('password_change_required' in result && result.password_change_required) throw new PasswordChangeRequiredError(result.set_password_token, result.purpose);
    const body = result as SessionResponse;
    sessionStorage.setItem('nurse_access_token', body.access_token);
    if (Capacitor.isNativePlatform() && body.refresh_token) await saveRefreshToken(body.refresh_token);
    if (!Capacitor.isNativePlatform() && body.csrf_token) { sessionStorage.setItem('nurse_csrf_token', body.csrf_token); saveWebCredential(body.csrf_token); }
    setToken(body.access_token);
    setOfflineTrusted(false);
    await callbacks.onAuthenticated?.(body.access_token);
    callbacks.onMessage?.(copy.messages.signedIn);
    return body.access_token;
  }, [callbacks]);
  const signOutLocal = useCallback(async () => {
    sessionStorage.removeItem('nurse_csrf_token');
    clearStoredWebCredential();
    sessionStorage.removeItem('nurse_access_token');
    try { await clearRefreshToken(); } catch { /* Local sign-out must complete. */ }
    await callbacks.clearLocalSession?.();
    setToken('');
    setOfflineTrusted(false);
  }, [callbacks]);
  // The server refused the stored session for good: show the sign-in screen instead of failing quietly.
  // Local data is kept, so queued offline work is still there after signing back in.
  useEffect(() => {
    const onExpired = () => setToken('');
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);
  return { token, setToken, offlineTrusted, setOfflineTrusted, signIn, signOutLocal };
}
