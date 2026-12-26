import { Notice } from '@shared/components/dialogs/Notice';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import { NativeUpdater } from '../../admin-native/nativeUpdater';
import { WebBundle } from '../../admin-native/webBundle';
import { formatSize, isNewerVersion, useAppCenter, type AppCenterPlugins } from '../../admin-native/appCenter';
import { useUpgradeRequired } from '../../admin-native/useUpgradeRequired';
import { CLIENT_BUILD } from '@shared/lib/api/clientBuild';
import { fetchAppAccess, type AppAccess } from '../../admin-native/appSwitch';
import { OtherAppSuggestion } from './OtherAppSuggestion';
import { apiClient } from '@shared/lib/api/client';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

const CHANNEL_LABEL = { native: 'Android app', pwa: 'Installed web app', browser: 'Web browser' } as const;

/** The small in-app store for the admin app: what is installed, what is newer, one button to get it. */
export function AppCenterPanel() {
  const [appAccess, setAppAccess] = useState<AppAccess | null>(null);
  useEffect(() => { let live = true; void fetchAppAccess(<T,>(path: string) => apiClient.get<T>(path)).then((value) => { if (live) setAppAccess(value); }).catch(() => { if (live) setAppAccess(null); }); return () => { live = false; }; }, []);
  const plugins = useMemo<AppCenterPlugins>(() => ({ nativeUpdater: NativeUpdater, webBundle: WebBundle }), []);
  const { channel, installed, apk, apkIsNewer, bundle, webLatest, pwa, phase, checkedAt, check, installApk, installBundle, updatePwa } = useAppCenter('admin', plugins);
  const busy = phase.kind === 'checking' || phase.kind === 'downloading' || phase.kind === 'installing';
  const upgradeRequired = useUpgradeRequired();
  const webIsNewer = channel !== 'native' && isNewerVersion(webLatest, installed.webVersion);
  const stagedBundle = channel === 'native' ? installed.stagedBundle : null;
  const nothingNew = !upgradeRequired && (channel === 'native' ? !apkIsNewer && !bundle && !stagedBundle : !pwa.updateReady && !webIsNewer);
  const [restart, setRestart] = useState<'idle' | 'working' | 'failed'>('idle');
  /** A staged bundle is already downloaded and verified. This switches to it now instead of waiting for the next cold start. */
  const restartNow = async () => {
    setRestart('working');
    try { await WebBundle.applyStaged(); } catch { setRestart('failed'); }
  };

  return <article className="care-form" aria-labelledby="app-center-title">
    <h2 id="app-center-title" data-guide="admin.page">App Center</h2>
    {appAccess && <OtherAppSuggestion access={appAccess} permanent />}
    {upgradeRequired && <Notice tone="error">The server needs a newer version of this app. Install the update below, then open the app again.</Notice>}
    <dl className="nurse-facts" data-guide="admin.list">
      <div><dt>Running as</dt><dd>{CHANNEL_LABEL[channel]}</dd></div>
      <div><dt>App version</dt><dd>{installed.nativeVersion ?? installed.webVersion}</dd></div>
      <div><dt>Client build</dt><dd>{CLIENT_BUILD}</dd></div>
      {channel !== 'native' && webLatest && <div><dt>Newest web version</dt><dd>{webLatest}</dd></div>}
      {channel === 'native' && <div><dt>Web content</dt><dd>{installed.runningBundle ?? installed.webVersion}</dd></div>}
      {channel === 'native' && installed.stagedBundle && <div><dt>Waiting for next launch</dt><dd>{installed.stagedBundle}</dd></div>}
      {checkedAt && <div><dt>Last checked</dt><dd>{checkedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</dd></div>}
    </dl>
    <p role="status">{phase.kind === 'checking' ? 'Checking for updates…' : nothingNew && phase.kind === 'idle' ? 'You have the latest version.' : ''}</p>
    {phase.kind === 'error' && <Notice tone="error">{phase.message}</Notice>}
    {phase.kind === 'downloading' && <p>{phase.what === 'apk' ? 'Downloading the app update' : 'Downloading the latest screens'}… {phase.pct}% <progress value={phase.pct} max={100} aria-label="Download progress" /></p>}
    {phase.kind === 'installing' && <p role="status">{channel === 'native' ? 'Opening the installer. Confirm on the next screen.' : 'Updating…'}</p>}

    {stagedBundle && <div className="app-center-block">
      <h3>Version {stagedBundle} is ready</h3>
      <p>It is already downloaded. Restart to start using it. Otherwise it starts the next time you open the app.</p>
      {restart === 'failed' && <Notice tone="error">Could not restart the app. Close it and open it again.</Notice>}
      <ButtonGroup flush stack><Button type="button" variant="forest" disabled={busy || restart === 'working'} onClick={() => void restartNow()}>{restart === 'working' ? 'Restarting…' : 'Restart now'}</Button></ButtonGroup>
    </div>}
    {channel === 'native' && bundle && <div className="app-center-block">
      <h3>Latest screens {bundle.version}</h3>
      <p>{bundle.release_notes || 'Improvements to the screens. No reinstall needed.'} {formatSize(bundle.size_bytes)}</p>
      <ButtonGroup flush stack><Button type="button" variant="forest" disabled={busy} onClick={() => void installBundle()}>Update now</Button></ButtonGroup>
    </div>}
    {channel === 'native' && apkIsNewer && apk && <div className="app-center-block">
      <h3>App version {apk.version}</h3>
      <p>{apk.release_notes || 'A new version of the app is ready to install.'} {formatSize(apk.size_bytes)}. Android asks you to confirm the install.</p>
      <ButtonGroup flush stack><Button type="button" variant="forest" disabled={busy} onClick={() => void installApk()}>Download and install</Button></ButtonGroup>
    </div>}
    {channel !== 'native' && pwa.updateReady && <div className="app-center-block">
      <h3>{webLatest ? `Version ${webLatest} is ready` : 'A new version is ready'}</h3>
      <p>The page reloads once.</p>
      <ButtonGroup flush stack><Button type="button" variant="forest" disabled={busy} onClick={() => void updatePwa()}>Update now</Button></ButtonGroup>
    </div>}
    {channel !== 'native' && !pwa.updateReady && webIsNewer && <div className="app-center-block">
      <h3>Version {webLatest} is available</h3>
      <p>You have {installed.webVersion}. Tap “Check for updates”; if it is still not offered, close and reopen the app once.</p>
    </div>}
    {channel !== 'native' && apk && <div className="app-center-block">
      <h3>Android app {apk.version}</h3>
      <p>Download the full app for an Android phone. Open the file afterwards and allow installs from this browser if Android asks. {formatSize(apk.size_bytes)}</p>
      <ButtonGroup flush stack><Button href={apk.url} variant="outline" rel="noopener">Download Android app</Button></ButtonGroup>
    </div>}
    <ButtonGroup stack><Button type="button" variant="outline" data-guide="admin.action" disabled={busy} onClick={() => void check()}>{phase.kind === 'checking' ? 'Checking…' : 'Check for updates'}</Button></ButtonGroup>
  </article>;
}
