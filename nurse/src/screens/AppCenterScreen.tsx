import { useEffect, useMemo, useState } from 'react';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Row } from '../ui/Row';
import { Banner } from '../ui/Banner';
import { PillButton } from '../ui/PillButton';
import { PillLink } from '../ui/PillLink';
import { NativeUpdater } from '../plugins/NativeUpdater';
import { WebBundle } from '../platform/webBundle';
import { formatSize, isNewerVersion, useAppCenter, type AppCenterPlugins } from '../platform/appCenter';
import { useUpgradeRequired } from '../lib/useUpgradeRequired';
import { CLIENT_BUILD } from '../lib/clientBuild';
import { fetchAppAccess, type AppAccess } from '../platform/appSwitch';
import { apiRequest } from '../lib/api/client';
import { OtherAppSuggestion } from '../features/careforms/OtherAppSuggestion';
import { ButtonRow } from '../ui/ButtonRow';

const CHANNEL_LABEL = { native: 'Android app', pwa: 'Installed web app', browser: 'Web browser' } as const;

/** The small in-app store: what is installed, what is newer, and one button to get it. */
export function AppCenterScreen() {
  const [appAccess, setAppAccess] = useState<AppAccess | null>(null);
  useEffect(() => { let live = true; void fetchAppAccess(<T,>(path: string) => apiRequest<T>(path)).then((value) => { if (live) setAppAccess(value); }).catch(() => { if (live) setAppAccess(null); }); return () => { live = false; }; }, []);
  const plugins = useMemo<AppCenterPlugins>(() => ({ nativeUpdater: NativeUpdater, webBundle: WebBundle }), []);
  const { channel, installed, apk, apkIsNewer, bundle, webLatest, pwa, phase, checkedAt, check, installApk, installBundle, updatePwa } = useAppCenter('nurse', plugins);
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

  return <section className="screen" aria-labelledby="appcenter-heading">
    <header className="screen-heading"><div><p className="eyebrow">APP CENTER</p><h2 id="appcenter-heading">Get and update the app</h2><p>See which version you have and install updates yourself.</p></div></header>
    {appAccess && <OtherAppSuggestion access={appAccess} permanent />}

    <Card data-guide="app-center.version">
      <div className="mk-profile-section__heading"><h3>This device</h3><Chip kind={nothingNew && phase.kind !== 'error' ? 'ok' : 'rv'}>{nothingNew ? 'Up to date' : 'Update ready'}</Chip></div>
      <Row label="Running as" value={CHANNEL_LABEL[channel]} />
      <Row label="App version" value={installed.nativeVersion ?? installed.webVersion} />
      <Row label="Client build" value={String(CLIENT_BUILD)} />
      {channel !== 'native' && webLatest && <Row label="Newest web version" value={webLatest} />}
      {channel === 'native' && <Row label="Web content" value={installed.runningBundle ?? installed.webVersion} />}
      {channel === 'native' && installed.stagedBundle && <Row label="Waiting for next launch" value={installed.stagedBundle} />}
      {checkedAt && <Row label="Last checked" value={checkedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} />}
      <PillButton data-guide="app-center.update" tone="ghost" disabled={busy} onClick={() => void check()}>{phase.kind === 'checking' ? 'Checking…' : 'Check for updates'}</PillButton>
    </Card>

    {upgradeRequired && <Banner tone="bad" role="alert">The server needs a newer version of this app. Install the update below, then open the app again.</Banner>}
    {phase.kind === 'error' && <Banner tone="bad" role="alert">{phase.message}</Banner>}
    {phase.kind === 'downloading' && <Card><p>{phase.what === 'apk' ? 'Downloading the app update' : 'Downloading the latest screens'}… {phase.pct}%</p><progress value={phase.pct} max={100} aria-label="Download progress" /></Card>}
    {phase.kind === 'installing' && <Banner tone="info">{channel === 'native' ? 'Opening the installer. Confirm on the next screen. Saved work stays on this phone.' : 'Updating…'}</Banner>}

    {stagedBundle && <Card>
      <div className="mk-profile-section__heading"><h3>Version {stagedBundle} is ready</h3><Chip kind="new">Quick update</Chip></div>
      <p>It is already downloaded. Restart to start using it. Saved work stays on this phone. Otherwise it starts the next time you open the app.</p>
      {restart === 'failed' && <Banner tone="bad" role="alert">Could not restart the app. Close it and open it again.</Banner>}
      <ButtonRow><PillButton tone="gold" disabled={busy || restart === 'working'} onClick={() => void restartNow()}>{restart === 'working' ? 'Restarting…' : 'Restart now'}</PillButton></ButtonRow>
    </Card>}

    {channel === 'native' && bundle && <Card>
      <div className="mk-profile-section__heading"><h3>Latest screens {bundle.version}</h3><Chip kind="new">Quick update</Chip></div>
      <p>{bundle.release_notes || 'Improvements to the screens. No reinstall needed.'}</p>
      <p className="mk-hint">{formatSize(bundle.size_bytes)}</p>
      <ButtonRow><PillButton tone="gold" disabled={busy} onClick={() => void installBundle()}>Update now</PillButton></ButtonRow>
    </Card>}

    {channel === 'native' && apkIsNewer && apk && <Card>
      <div className="mk-profile-section__heading"><h3>App version {apk.version}</h3><Chip kind="new">New app</Chip></div>
      <p>{apk.release_notes || 'A new version of the app is ready to install.'}</p>
      <p className="mk-hint">{formatSize(apk.size_bytes)} · Android will ask you to confirm the install.</p>
      <ButtonRow><PillButton tone="gold" disabled={busy} onClick={() => void installApk()}>Download and install</PillButton></ButtonRow>
    </Card>}

    {channel !== 'native' && pwa.updateReady && <Card>
      <div className="mk-profile-section__heading"><h3>{webLatest ? `Version ${webLatest} is ready` : 'A new version is ready'}</h3><Chip kind="new">Web update</Chip></div>
      <p>Saved work stays on this phone. The app reloads once.</p>
      <ButtonRow><PillButton tone="gold" disabled={busy} onClick={() => void updatePwa()}>Update now</PillButton></ButtonRow>
    </Card>}

    {channel !== 'native' && !pwa.updateReady && webIsNewer && <Card>
      <div className="mk-profile-section__heading"><h3>Version {webLatest} is available</h3><Chip kind="new">Web update</Chip></div>
      <p>You have {installed.webVersion}. Tap “Check for updates”; if it is still not offered, close and reopen the app once.</p>
    </Card>}

    {channel !== 'native' && apk && <Card>
      <div className="mk-profile-section__heading"><h3>Android app</h3><Chip kind="pg">v{apk.version}</Chip></div>
      <p>Prefer a full app on your Android phone? Download it here. Open the file afterwards and allow installs from this browser if Android asks.</p>
      <p className="mk-hint">{formatSize(apk.size_bytes)}</p>
      <PillLink tone="gold" href={apk.url} rel="noopener">Download Android app</PillLink>
    </Card>}

    {channel === 'browser' && <Card><h3>Install as an app</h3><p>On Android Chrome use the menu, then Install app. On iPhone use Share, then Add to Home Screen.</p></Card>}

    {nothingNew && phase.kind === 'idle' && <Banner tone="ok">You have the latest version.</Banner>}
  </section>;
}
