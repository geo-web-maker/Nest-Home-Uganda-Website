import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CLIENT_BUILD, markUpgradeRequired, resetUpgradeRequired } from '@shared/lib/api/clientBuild';
import { AppCenterPanel } from './AppCenterPanel';

const mockWebLatest = vi.hoisted(() => ({ value: null as string | null }));
const mockNative = vi.hoisted(() => ({ on: false, staged: null as string | null, applyStaged: vi.fn() }));

vi.mock('../../admin-native/nativeUpdater', () => ({ NativeUpdater: {} }));
vi.mock('../../admin-native/webBundle', () => ({ WebBundle: { applyStaged: () => mockNative.applyStaged() } }));
vi.mock('../../admin-native/appCenter', () => ({
  formatSize: () => '',
  isNewerVersion: (a: string | null, b: string) => a === '9.9.10' && b === '9.9.9',
  useAppCenter: () => ({
    channel: mockNative.on ? 'native' : 'browser',
    installed: { channel: mockNative.on ? 'native' : 'browser', webVersion: '9.9.9', nativeVersion: mockNative.on ? '6.0.0' : null, nativeCode: null, runningBundle: mockNative.on ? '6.0.0' : null, stagedBundle: mockNative.staged },
    apk: null,
    apkIsNewer: false,
    bundle: null,
    webLatest: mockWebLatest.value,
    pwa: { supported: true, registered: true, updateReady: false },
    phase: { kind: 'idle' },
    checkedAt: null,
    check: vi.fn(),
    installApk: vi.fn(),
    installBundle: vi.fn(),
    updatePwa: vi.fn(),
  }),
}));

describe('AppCenterPanel and the update requirement', () => {
  beforeEach(() => { resetUpgradeRequired(); mockWebLatest.value = null; mockNative.on = false; mockNative.staged = null; mockNative.applyStaged.mockReset(); });

  it('shows which client build this copy is', () => {
    render(<AppCenterPanel />);
    expect(screen.getByText('Client build')).toBeInTheDocument();
    expect(screen.getByText(String(CLIENT_BUILD))).toBeInTheDocument();
  });

  it('says the latest version is installed while the server has no complaint', () => {
    render(<AppCenterPanel />);
    expect(screen.getByText('You have the latest version.')).toBeInTheDocument();
    expect(screen.queryByText(/server needs a newer version/i)).not.toBeInTheDocument();
  });

  it('warns, and stops saying "latest", once the server answers 426', () => {
    render(<AppCenterPanel />);
    act(() => markUpgradeRequired());
    expect(screen.getByRole('alert')).toHaveTextContent('The server needs a newer version of this app.');
    expect(screen.queryByText('You have the latest version.')).not.toBeInTheDocument();
  });

  it('shows the newest web version and says when it is newer than the one running', () => {
    mockWebLatest.value = '9.9.10';
    render(<AppCenterPanel />);
    expect(screen.getByText('Newest web version')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Version 9.9.10 is available' })).toBeInTheDocument();
    expect(screen.queryByText('You have the latest version.')).not.toBeInTheDocument();
  });

  it('does not say "latest" while a downloaded bundle is waiting, and offers Restart now', async () => {
    mockNative.on = true;
    mockNative.staged = '6.0.2';
    mockNative.applyStaged.mockResolvedValue(undefined);
    render(<AppCenterPanel />);

    expect(screen.queryByText('You have the latest version.')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Version 6.0.2 is ready' })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Restart now' }));
    expect(mockNative.applyStaged).toHaveBeenCalledTimes(1);
  });

  it('says so when the restart fails, and keeps the button available', async () => {
    mockNative.on = true;
    mockNative.staged = '6.0.2';
    mockNative.applyStaged.mockRejectedValue(new Error('no'));
    render(<AppCenterPanel />);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Restart now' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not restart the app.'));
    expect(screen.getByRole('button', { name: 'Restart now' })).toBeEnabled();
  });

  it('still says "latest" on the app when nothing is staged', () => {
    mockNative.on = true;
    render(<AppCenterPanel />);
    expect(screen.getByText('You have the latest version.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restart now' })).not.toBeInTheDocument();
  });
});
