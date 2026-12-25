import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { apiRequest } from '../../lib/api/client';
import { APP_VERSION, copy, getInstalledVersion } from '../../copy';
import { isForcedUpdate } from '../../lib/version';
import { isDemo } from '../../shared/guide/isDemo';

export type NurseVersionInfo = {
  latest: string | null;
  min_supported: string;
  has_releases?: boolean;
  download_path?: string | null;
  apk_info?: { url: string; sha256?: string | null; version: string } | null;
};

type UseNurseAppVersionOptions = {
  token: string;
  signedIn: boolean;
  setMessage: (message: string) => void;
};

/** Owns authenticated version checks and the public pre-login minimum-version gate. */
export function useNurseAppVersion({ token, signedIn, setMessage }: UseNurseAppVersionOptions) {
  const [versionInfo, setVersionInfo] = useState<NurseVersionInfo | null>(null);
  const [preLoginBlocked, setPreLoginBlocked] = useState(false);
  const [preLoginMinimum, setPreLoginMinimum] = useState('0.0.0');
  const [installedVersion, setInstalledVersion] = useState<string | null>(null);
  const appVersion = installedVersion ?? APP_VERSION;

  useEffect(() => {
    if (isDemo()) return;
    void getInstalledVersion().then(setInstalledVersion).catch(() => setInstalledVersion(null));
  }, []);

  /**
   * `silent` is for the automatic check after sign-in: it must never put a warning on screen, because a failure
   * there is usually the session still being renewed or the server still waking, not a real problem.
   * A person pressing "check again" gets a clear answer.
   */
  const checkForUpdate = useCallback(async (options: { silent?: boolean } = {}) => {
    if (isDemo()) return;
    const silent = options.silent === true;
    try {
      const platform = Capacitor.getPlatform();
      const version = await apiRequest<{
        latest: string | null;
        min_supported: string;
        has_releases?: boolean;
        download_path?: string | null;
      }>(`/field/app/version?platform=${platform === 'ios' || platform === 'android' ? platform : 'web'}`);
      // Reject malformed responses before they can reach the version comparator or render path.
      // "No release published yet" is a valid answer (latest is null), not an outage.
      const latestOk = typeof version?.latest === 'string' || (version?.latest === null && version?.has_releases === false);
      if (!latestOk || typeof version?.min_supported !== 'string') {
        throw new Error('Invalid version response');
      }
      let apk_info: NurseVersionInfo['apk_info'] = null;
      if (platform === 'android') {
        try {
          const apk = await apiRequest<{ url: string; sha256?: string | null; version: string }>('/field/app/apk?platform=android');
          if (apk?.url) apk_info = apk;
        } catch {
          // APK endpoint is optional until a signed release is available.
        }
      }
      setVersionInfo({ ...version, apk_info });
      if (!silent) setMessage(copy.messages.versionRefreshed);
    } catch (error) {
      // A refused session is handled by the sign-in flow; saying "update service unavailable" there would be false.
      const status = typeof error === 'object' && error !== null && 'status' in error ? Number((error as { status?: unknown }).status) : -1;
      if (silent || status === 401 || status === 403) return;
      setMessage(copy.messages.updateUnavailable);
    }
  }, [setMessage]);

  useEffect(() => {
    if (!isDemo() && token) void checkForUpdate({ silent: true });
  }, [token, checkForUpdate]);

  useEffect(() => {
    if (isDemo() || signedIn || installedVersion === null) return;
    const platform = Capacitor.getPlatform();
    if (platform !== 'android' && platform !== 'ios') {
      setPreLoginBlocked(false);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const apiBase = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');
        const url = `${apiBase}/api/v1/app-bundles/nurse/version?current=${encodeURIComponent(installedVersion)}&platform=${platform}`;
        const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
        if (!response.ok) return;
        const data = await response.json() as { blocked?: boolean; min_supported?: string };
        if (!active) return;
        if (
          data.blocked &&
          typeof data.min_supported === 'string' &&
          isForcedUpdate(installedVersion, data.min_supported)
        ) {
          setPreLoginMinimum(data.min_supported);
          setPreLoginBlocked(true);
        } else {
          setPreLoginBlocked(false);
        }
      } catch {
        // Network unavailable: allow a sign-in attempt; the server remains authoritative.
      }
    })();
    return () => { active = false; };
  }, [installedVersion, signedIn]);

  const updateBlocked = preLoginBlocked || Boolean(versionInfo && isForcedUpdate(appVersion, versionInfo.min_supported));

  return {
    versionInfo,
    preLoginBlocked,
    preLoginMinimum,
    installedVersion,
    appVersion,
    updateBlocked,
    checkForUpdate,
  };
}
