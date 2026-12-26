/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DemoHost } from '../DemoHost';
import { DEMO_COPY } from '../copy';
import { READY_TIMEOUT_MS } from '../protocol';

const base = { tour: 'today', scopes: ['field:use'], app: 'nurse' as const, userId: 'DEMO-NURSE-001' };
const nonce = '0123456789abcdef0123456789abcdef';
const ready = (frame: HTMLIFrameElement) => fireEvent(window, new MessageEvent('message', {
  origin: window.location.origin, source: frame.contentWindow,
  data: { source: 'nest-demo', session: nonce, type: 'ready' },
}));
const started = (frame: HTMLIFrameElement) => fireEvent(window, new MessageEvent('message', {
  origin: window.location.origin, source: frame.contentWindow,
  data: { source: 'nest-demo', session: nonce, type: 'tour-started' },
}));
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('DemoHost', () => {
  it('fails closed when the frame never reports ready', () => {
    vi.useFakeTimers();
    const onExit = vi.fn(); const onFail = vi.fn();
    render(<DemoHost {...base} onExit={onExit} onFail={onFail} />);
    act(() => { vi.advanceTimersByTime(READY_TIMEOUT_MS); });
    expect(onFail).toHaveBeenCalledWith(DEMO_COPY.failed);
    expect(onExit).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(900); });
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('loads the practice page in a sealed, named frame', () => {
    render(<DemoHost {...base} onExit={vi.fn()} onFail={vi.fn()} />);
    const frame = screen.getByTitle(DEMO_COPY.frameTitle) as HTMLIFrameElement;
    expect(frame.name).toBe('nest-demo');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-forms');
    expect(frame.getAttribute('allow')).toBeNull();
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(frame.getAttribute('src')).toBe('/practice.html');
  });

  it('says practice needs a connection when the browser is offline', () => {
    vi.useFakeTimers();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const onExit = vi.fn(); const onFail = vi.fn();
    render(<DemoHost {...base} onExit={onExit} onFail={onFail} />);
    expect(onFail).toHaveBeenCalledWith(DEMO_COPY.offline);
    act(() => { vi.advanceTimersByTime(900); });
    expect(onExit).toHaveBeenCalledOnce();
    online.mockRestore();
  });

  it('shows the app only after the child acknowledges the requested tour', () => {
    const { container } = render(<DemoHost {...base} onExit={vi.fn()} onFail={vi.fn()} />);
    const frame = screen.getByTitle(DEMO_COPY.frameTitle) as HTMLIFrameElement;
    ready(frame);
    expect(container.firstChild).not.toHaveClass('demo-host--ready');
    started(frame);
    expect(container.firstChild).toHaveClass('demo-host--ready');
  });

  it('rejects wrong-origin and wrong-source frame messages', () => {
    const onExit = vi.fn();
    render(<DemoHost {...base} onExit={onExit} onFail={vi.fn()} />);
    const frame = screen.getByTitle(DEMO_COPY.frameTitle) as HTMLIFrameElement;
    fireEvent(window, new MessageEvent('message', { origin: 'https://other.example', source: frame.contentWindow, data: { source: 'nest-demo', session: nonce, type: 'ready' } }));
    fireEvent(window, new MessageEvent('message', { origin: window.location.origin, source: window, data: { source: 'nest-demo', session: nonce, type: 'exit-requested' } }));
    expect(onExit).not.toHaveBeenCalled();
  });

  it('works with a sealed frame, which reports a "null" origin', () => {
    const { container } = render(<DemoHost {...base} onExit={vi.fn()} onFail={vi.fn()} />);
    const frame = screen.getByTitle(DEMO_COPY.frameTitle) as HTMLIFrameElement;
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');
    const send = (type: string, source: Window) => fireEvent(window, new MessageEvent('message', {
      origin: 'null', source, data: { source: 'nest-demo', session: nonce, type },
    }));
    send('ready', window);
    expect(post).not.toHaveBeenCalled();
    send('ready', frame.contentWindow!);
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'start-tour', session: nonce }), '*');
    send('tour-started', frame.contentWindow!);
    expect(container.firstChild).toHaveClass('demo-host--ready');
  });

  it('exits practice and opens the real emergency synchronously', () => {
    vi.useFakeTimers();
    const calls: string[] = [];
    const onExit = vi.fn(() => calls.push('exit'));
    const { container } = render(<DemoHost {...base} onExit={onExit} onFail={vi.fn()}
      emergency={{ label: 'Real emergency', open: () => calls.push('sos') }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Real emergency' }));
    expect(calls).toEqual(['sos', 'exit']);
    expect(onExit).toHaveBeenCalledOnce();
    expect(container.firstChild).not.toHaveClass('demo-host--closing');
  });

  it('accepts a nonce-checked exit request from the child frame', () => {
    const onExit = vi.fn();
    render(<DemoHost {...base} onExit={onExit} onFail={vi.fn()} />);
    const frame = screen.getByTitle(DEMO_COPY.frameTitle) as HTMLIFrameElement;
    ready(frame);
    vi.useFakeTimers();
    fireEvent(window, new MessageEvent('message', { origin: window.location.origin, source: frame.contentWindow,
      data: { source: 'nest-demo', session: nonce, type: 'exit-requested' } }));
    expect(onExit).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(900); });
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('exits on Escape', () => {
    const onExit = vi.fn();
    render(<DemoHost {...base} onExit={onExit} onFail={vi.fn()} />);
    vi.useFakeTimers();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onExit).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(900); });
    expect(onExit).toHaveBeenCalledOnce();
  });
});
