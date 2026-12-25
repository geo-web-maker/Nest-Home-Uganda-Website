// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../app/App';
import { nurseDb } from '../offline/db';
import { NURSE_TOURS } from '../guide/tours';
import type { GuideAdvanceEvent, GuideTourDefinition, GuideTourStep } from '../../../shared/guide/tourTypes';
import { nurseDemoFetch, seedNurseDemoData } from './server';

vi.mock('../shared/guide/isDemo', () => ({
  isDemo: () => true,
  DEMO_IMAGE: 'data:image/svg+xml,demo',
}));

type DemoIssuesWindow = Window & { __nestDemoIssues?: string[] };


async function clearNurseDatabase(): Promise<void> {
  await nurseDb.transaction(
    'rw',
    // Passed as an array: Dexie's types allow only a few tables as separate arguments.
    [
      nurseDb.outbox,
      nurseDb.visits,
      nurseDb.consents,
      nurseDb.history,
      nurseDb.clients,
      nurseDb.photos,
      nurseDb.meta,
    ],
    async () => {
      await Promise.all([
        nurseDb.outbox.clear(),
        nurseDb.visits.clear(),
        nurseDb.consents.clear(),
        nurseDb.history.clear(),
        nurseDb.clients.clear(),
        nurseDb.photos.clear(),
        nurseDb.meta.clear(),
      ]);
    },
  );
}

function installDomLayoutStubs(): void {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (media: string) => ({
        matches: true,
        media,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => true,
      }) as MediaQueryList,
    });
  }
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: () => undefined });
  }
  if (!window.requestAnimationFrame) {
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      value: (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 0),
    });
  }
  if (!window.cancelAnimationFrame) {
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      value: (handle: number) => window.clearTimeout(handle),
    });
  }
}

function demoAccessToken(scopes: readonly string[]): string {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
    sub: 'DEMO-NURSE-001',
    name: 'Demo Nurse',
    scopes,
    exp: Math.floor(Date.now() / 1000) + 3_600,
  })))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.${payload}.demo`;
}

function interactiveTarget(anchor: HTMLElement, event: GuideAdvanceEvent): HTMLElement {
  const selector = event === 'click'
    ? 'button:not([disabled]), a[href], [role="button"], input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
    : event === 'focus'
      ? 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      : 'input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
  if (anchor.matches(selector)) return anchor;
  const child = anchor.querySelector<HTMLElement>(selector);
  if (!child) throw new Error(`The ${anchor.getAttribute('data-guide')} target has no control for ${event}.`);
  return child;
}

function runInteraction(target: HTMLElement, event: GuideAdvanceEvent): void {
  if (event === 'click') {
    fireEvent.click(target);
    return;
  }
  if (event === 'focus') {
    target.focus();
    return;
  }

  if (target instanceof HTMLSelectElement) {
    const option = Array.from(target.options).find((item) => !item.disabled && item.value !== '' && item.value !== target.value);
    if (!option) throw new Error('The practice select has no alternative selectable option.');
    fireEvent.change(target, { target: { value: option.value } });
    return;
  }

  if (target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio')) {
    fireEvent.click(target);
    return;
  }

  const value = target instanceof HTMLInputElement && target.type === 'number' ? '1' : 'Demo practice';
  if (event === 'input') fireEvent.input(target, { target: { value } });
  else fireEvent.change(target, { target: { value } });
}

async function checkStepTarget(tour: GuideTourDefinition, step: GuideTourStep): Promise<void> {
  if (!step.anchor) return;
  const selector = `[data-guide="${step.anchor}"]`;
  await waitFor(() => {
    const target = document.querySelector<HTMLElement>(selector);
    expect(target, `${tour.key}: "${step.title}" is missing ${selector}`).not.toBeNull();
    expect(target).toBeVisible();
  }, { timeout: 5_000 });
}

// The app can have its own dialog open, so pick the tour card by its class.
function tourCard(): HTMLElement {
  const card = document.querySelector<HTMLElement>('.nest-guide-tour__card');
  if (!card) throw new Error('The tour card is not on the screen.');
  return card;
}

async function advanceStep(
  tour: GuideTourDefinition,
  step: GuideTourStep,
  nextStep: GuideTourStep | undefined,
): Promise<void> {
  const dialog = tourCard();
  if (step.advance) {
    const anchor = step.anchor
      ? document.querySelector<HTMLElement>(`[data-guide="${step.anchor}"]`)
      : null;
    expect(anchor, `${tour.key}: action step "${step.title}" has no ${String(step.anchor)} target`).not.toBeNull();
    runInteraction(interactiveTarget(anchor!, step.advance.event), step.advance.event);
  } else {
    fireEvent.click(within(dialog).getByRole('button', { name: nextStep ? 'Next' : 'Done' }));
  }

  if (step.advance?.event === 'focus') {
    const nextLabel = nextStep ? 'Next' : 'Done';
    await waitFor(() => expect(within(dialog).getByRole('button', { name: nextLabel })).toBeEnabled());
    fireEvent.click(within(dialog).getByRole('button', { name: nextLabel }));
  }

  if (nextStep) {
    await waitFor(() => {
      const currentDialog = tourCard();
      expect(within(currentDialog).getByRole('heading', { level: 2, name: nextStep.title })).toBeInTheDocument();
    });
    if (nextStep.path) await waitFor(() => expect(window.location.pathname).toBe(nextStep.path), { timeout: 5_000 });
  }
}

async function mountNurseTour(tour: GuideTourDefinition) {
  const scopes = [...new Set([...(tour.scopes ?? []), ...tour.steps.flatMap((step) => step.scopes ?? [])])];
  const onFinish = vi.fn();
  const requestUrls: string[] = [];
  const practiceFetch: typeof fetch = async (input, init) => {
    const request = input instanceof Request
      ? new Request(input, init)
      : new Request(new URL(String(input), window.location.origin), init);
    const url = new URL(request.url);
    requestUrls.push(url.href);
    const configuredApi = new URL(import.meta.env.VITE_API_URL || '/', window.location.origin);
    const configuredPrefix = `${configuredApi.pathname.replace(/\/$/, '')}/api/v1/`;
    const isPracticeApi = url.pathname.startsWith('/api/v1/') || url.pathname.startsWith(configuredPrefix);
    if (url.origin !== window.location.origin || !isPracticeApi) {
      const message = `Practice request escaped the same-origin API boundary: ${url.href}`;
      (window as DemoIssuesWindow).__nestDemoIssues?.push(message);
      throw new Error(message);
    }
    return nurseDemoFetch(request);
  };
  vi.stubGlobal('fetch', practiceFetch);
  (window as DemoIssuesWindow).__nestDemoIssues = [];
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem('nurse_access_token', demoAccessToken(scopes));
  sessionStorage.setItem('nurse_csrf_token', 'DEMO-CSRF');
  localStorage.setItem('nest.nurse.cache-user-id', 'DEMO-NURSE-001');
  await seedNurseDemoData();
  window.history.replaceState({}, '', tour.path);
  render(<App demoTour={{ tour: tour.key, scopes, onFinish }} />);
  await waitFor(() => tourCard());
  await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: tour.steps[0]?.title })).toBeInTheDocument());
  return { onFinish, requestUrls };
}

describe('Nurse practice tour screen targets', () => {
  beforeEach(async () => {
    installDomLayoutStubs();
    await clearNurseDatabase();
  });

  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
    sessionStorage.clear();
    delete (window as DemoIssuesWindow).__nestDemoIssues;
    await clearNurseDatabase();
  });

  it.each(NURSE_TOURS)('renders and exercises every declared target for %s', async (tour) => {
    const { onFinish, requestUrls } = await mountNurseTour(tour);

    for (let index = 0; index < tour.steps.length; index += 1) {
      const step = tour.steps[index]!;
      const nextStep = tour.steps[index + 1];
      await checkStepTarget(tour, step);
      await advanceStep(tour, step, nextStep);
    }

    await waitFor(() => expect(onFinish).toHaveBeenCalledWith('complete'));
    expect(requestUrls.every((value) => {
      const url = new URL(value);
      const configuredApi = new URL(import.meta.env.VITE_API_URL || '/', window.location.origin);
      const configuredPrefix = `${configuredApi.pathname.replace(/\/$/, '')}/api/v1/`;
      return url.origin === window.location.origin && (url.pathname.startsWith('/api/v1/') || url.pathname.startsWith(configuredPrefix));
    })).toBe(true);
    expect((window as DemoIssuesWindow).__nestDemoIssues).toEqual([]);
  }, 30_000);
});
