import { Capacitor } from '@capacitor/core';
import { getAdminDeviceId, registerAdminPush } from '../../../admin-native/push';
import { apiClient } from '@shared/lib/api/client';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import type { UserPublic } from '@shared/types';
import { authStore } from './authStore';
import { isDemo } from '../../../shared/guide/isDemo';
import { installAuthHooks, installOfflineRecovery, login, logout, restoreSession } from './session';

type AuthValue = {
  status: 'loading' | 'signedIn' | 'signedOut';
  user: UserPublic | null;
  login: (email: string, password: string, turnstileToken?: string, deviceCode?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

/** Wrap the admin routes. Installs the token and refresh hooks, then restores the session once. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(authStore.subscribe, authStore.getState, authStore.getState);

  // Layout effects run before any child's data fetching effect, so the first request has its token.
  useLayoutEffect(() => installAuthHooks(), []);
  useEffect(() => {
    if (isDemo()) return;
    void restoreSession();
  }, []);
  useEffect(() => isDemo() ? undefined : installOfflineRecovery(), []);

  useEffect(() => {
    if (isDemo() || !Capacitor.isNativePlatform() || state.status !== 'signedIn') return;
    void registerAdminPush(async (pushToken) => {
      await apiClient.post('/admin/care/devices', {
        device_id: getAdminDeviceId(),
        platform: Capacitor.getPlatform(),
        push_token: pushToken,
      });
    });
  }, [state.status]);

  const value = useMemo<AuthValue>(
    () => ({
      status: state.status,
      user: state.user,
      login: (e, p, token, code) => (token || code ? login(e, p, undefined, token, code) : login(e, p)),
      logout: () => logout(),
    }),
    [state.status, state.user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
