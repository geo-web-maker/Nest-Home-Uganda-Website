/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
// @vitest-environment jsdom
import { useState } from 'react';
import { useNavigate, MemoryRouter, Route, Routes } from 'react-router-dom';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANCHOR_WAIT_MS, GuideTourRunner } from '../TourRunner';
import type { GuideTourDefinition } from '../tourTypes';

function StartScreen() {
  const navigate = useNavigate();
  return <button type="button" data-guide="start" onClick={() => navigate('/next')}>Open next screen</button>;
}
function NextScreen() { return <h1 data-guide="next">Next screen content</h1>; }
function SettingsScreen() {
  const [enabled, setEnabled] = useState(false);
  return <section><label>Mail enabled <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /></label><button type="button" data-guide="save-setting" disabled={!enabled}>Save setting</button></section>;
}
const tour: GuideTourDefinition = {
  key: 'route-action', version: 1, path: '/', scopes: ['field:use'],
  steps: [
    { anchor: 'start', title: 'Open a record', body: 'Open the fictional record.', advance: { event: 'click' } },
    { path: '/next', anchor: 'next', title: 'Review the record', body: 'Review its details.' },
  ],
};
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('GuideTourRunner', () => {
  it('waits for the real action, follows route navigation and shows the next anchor', async () => {
    const onFinish = vi.fn();
    render(<MemoryRouter initialEntries={['/']}>
      <Routes><Route path="/" element={<StartScreen />} /><Route path="/next" element={<NextScreen />} /></Routes>
      <GuideTourRunner tours={[tour]} initialTour="route-action" scopes={['field:use']} onFinish={onFinish} />
    </MemoryRouter>);
    expect(await screen.findByText('Open a record')).toBeTruthy();
    await waitFor(() => expect(document.querySelector('[data-guide="start"]')).toHaveClass('nest-guide-highlight'));
    expect(screen.queryByText('Review the record')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open next screen' }));
    expect(await screen.findByText('Review the record')).toBeTruthy();
    await waitFor(() => expect(document.querySelector('[data-guide="next"]')).toHaveClass('nest-guide-highlight'));
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('waits for a change event and then the explicit save click', async () => {
    const staged: GuideTourDefinition = {
      key: 'staged-setting', version: 1, path: '/', scopes: ['mail:settings:manage'],
      steps: [
        { anchor: 'setting', title: 'Change the setting', body: 'Change the fictional setting.', advance: { event: 'change' } },
        { anchor: 'save-setting', title: 'Save the setting', body: 'Save the practice value.', advance: { event: 'click' } },
      ],
    };
    const onFinish = vi.fn();
    render(<MemoryRouter initialEntries={['/']}>
      <Routes><Route path="/" element={<><div data-guide="setting"><SettingsScreen /></div></>} /></Routes>
      <GuideTourRunner tours={[staged]} initialTour="staged-setting" scopes={['mail:settings:manage']} onFinish={onFinish} />
    </MemoryRouter>);

    expect(await screen.findByText('Change the setting')).toBeTruthy();
    expect(screen.queryByText('Save the setting')).not.toBeInTheDocument();
    const checkbox = screen.getByRole('checkbox', { name: 'Mail enabled' });
    fireEvent.click(checkbox);
    expect(await screen.findByText('Save the setting')).toBeTruthy();
    expect(onFinish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save setting' }));
    await waitFor(() => expect(onFinish).toHaveBeenCalledWith('complete'));
  });

  it('lets the user continue when a target is missing', { timeout: 10_000 }, async () => {
    const onFinish = vi.fn();
    const missing: GuideTourDefinition = { key: 'missing', version: 1, path: '/', steps: [
      { anchor: 'not-rendered', title: 'Unavailable section', body: 'Continue when ready.', advance: { event: 'click' } },
    ] };
    render(<MemoryRouter><GuideTourRunner tours={[missing]} initialTour="missing" scopes={[]} onFinish={onFinish} /></MemoryRouter>);
    expect(await screen.findByText(/This target is not on the current screen/, {}, { timeout: ANCHOR_WAIT_MS + 1000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onFinish).toHaveBeenCalledWith('complete');
  });

  it('filters tours by the required scopes', async () => {
    const onFinish = vi.fn();
    const { container } = render(<MemoryRouter><GuideTourRunner tours={[tour]} initialTour="route-action" scopes={[]} onFinish={onFinish} /></MemoryRouter>);
    await waitFor(() => expect(onFinish).toHaveBeenCalledWith('stopped'));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});

const two = (first: GuideTourDefinition['steps'][number]): GuideTourDefinition => ({
  key: 'two', version: 1, path: '/', steps: [first, { title: 'Second step', body: 'Done.' }],
});

function renderTour(definition: GuideTourDefinition, page: React.ReactNode) {
  return render(<MemoryRouter initialEntries={['/']}>
    {page}
    <GuideTourRunner tours={[definition]} initialTour={definition.key} scopes={[]} onFinish={vi.fn()} />
  </MemoryRouter>);
}

describe('GuideTourRunner input, targets and keyboard', () => {
  it('does not move on while the user is typing', async () => {
    renderTour(two({ anchor: 'box', title: 'Type a name', body: 'Type.', advance: { event: 'input' } }), <input aria-label="Name" data-guide="box" />);
    const input = screen.getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(input).toHaveClass('nest-guide-highlight'));
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.input(input, { target: { value: 'a' } });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.getByText('Type a name')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  it('highlights a target that appears late and one that is replaced', async () => {
    function Late() {
      const [version, setVersion] = useState(0);
      return <>
        <button type="button" onClick={() => setVersion((value) => value + 1)}>Render</button>
        {version > 0 && <p key={version} data-guide="late">Version {version}</p>}
      </>;
    }
    renderTour(two({ anchor: 'late', title: 'Late target', body: 'Wait.' }), <Late />);
    await screen.findByText('Late target');
    fireEvent.click(screen.getByRole('button', { name: 'Render' }));
    await waitFor(() => expect(screen.getByText('Version 1')).toHaveClass('nest-guide-highlight'));
    fireEvent.click(screen.getByRole('button', { name: 'Render' }));
    await waitFor(() => expect(screen.getByText('Version 2')).toHaveClass('nest-guide-highlight'));
  });

  it('does not count a click elsewhere while the target is absent', async () => {
    renderTour(two({ anchor: 'absent', title: 'Needs target', body: 'Wait.', advance: { event: 'click' } }), <button type="button">Elsewhere</button>);
    await screen.findByText('Needs target');
    fireEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.getByText('Needs target')).toBeTruthy();
  });

  it('lets Tab reach the target and come back to the card', async () => {
    renderTour(two({ anchor: 'go', title: 'Press it', body: 'Press.', advance: { event: 'click' } }), <button type="button" data-guide="go">Go</button>);
    const target = screen.getByRole('button', { name: 'Go' });
    await waitFor(() => expect(target).toHaveClass('nest-guide-highlight'));
    target.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement?.closest('.nest-guide-tour__card')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(target);
  });

  it('skips one step without ending the tour', async () => {
    renderTour(two({ anchor: 'go', title: 'Press it', body: 'Press.', advance: { event: 'click' } }), <button type="button" data-guide="go">Go</button>);
    await screen.findByText('Press it');
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('Second step')).toBeTruthy();
  });

  it('leaves closed sections out of the full tour and will not open one by name', async () => {
    const section = (key: string): GuideTourDefinition => ({
      key, version: 1, path: '/', scopes: ['field:use'], steps: [{ title: `Step in ${key}`, body: 'Read this.' }],
    });
    const view = (initialTour: string, onFinish: () => void) => <MemoryRouter initialEntries={['/']}>
      <GuideTourRunner tours={[section('first'), section('second')]} initialTour={initialTour} closed={['first']} scopes={['field:use']} onFinish={onFinish} />
    </MemoryRouter>;
    render(view('all', vi.fn()));
    expect(await screen.findByText('Step in second')).toBeTruthy();
    expect(screen.queryByText('Step in first')).not.toBeInTheDocument();
    cleanup();
    const onFinish = vi.fn();
    render(view('first', onFinish));
    await waitFor(() => expect(onFinish).toHaveBeenCalledWith('stopped'));
    expect(screen.queryByText('Step in first')).not.toBeInTheDocument();
  });
});
