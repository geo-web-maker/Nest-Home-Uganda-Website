// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { Component as AdminApp } from '../features/admin/AdminApp';
import { authStore } from '../features/admin/auth/authStore';
import { ADMIN_NAV } from '../features/admin/nav';
import { ADMIN_TOURS } from '../guide/tours';
import { GuideTourRunner } from '../shared/guide/TourRunner';
import type { GuideAdvanceEvent, GuideTourDefinition, GuideTourStep } from '../../../shared/guide/tourTypes';
import { adminDemoFetch } from './server';

vi.mock('../shared/guide/isDemo', () => ({
  isDemo: () => true,
  DEMO_IMAGE: 'data:image/svg+xml,demo',
}));

const ALL_SCOPES = [...new Set([
  ...ADMIN_NAV.flatMap((item) => item.scopes),
  ...ADMIN_TOURS.flatMap((tour) => [
    ...(tour.scopes ?? []),
    ...tour.steps.flatMap((step) => step.scopes ?? []),
  ]),
])];

type DemoIssuesWindow = Window & { __nestDemoIssues?: string[] };
const queryClients = new Set<QueryClient>();

function RoutePath() {
  const location = useLocation();
  return <output data-testid="admin-tour-route">{location.pathname}</output>;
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
    if (!option) throw new Error(`The ${target.getAttribute('aria-label') ?? 'select'} control has no alternative selectable option.`);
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
    expect(target, `${tour.path}: "${step.title}" is missing ${selector}. Issues: ${JSON.stringify((window as DemoIssuesWindow).__nestDemoIssues)}. Headings: ${[...document.querySelectorAll('h1,h2')].map((h) => h.textContent).join(' | ')}`).not.toBeNull();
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
    expect(anchor, `${tour.path}: action step "${step.title}" has no ${String(step.anchor)} target`).not.toBeNull();
    // Dialog buttons stay off until the required note is written, as a user would do first.
    if (step.anchor === 'admin.dialogAction' && anchor instanceof HTMLButtonElement && anchor.disabled) {
      const note = anchor.closest('form')?.querySelector<HTMLTextAreaElement>('textarea[aria-required="true"]');
      if (note) fireEvent.change(note, { target: { value: 'Demo practice' } });
    }
    runInteraction(interactiveTarget(anchor!, step.advance.event), step.advance.event);
  } else {
    const label = nextStep ? 'Next' : 'Done';
    fireEvent.click(within(dialog).getByRole('button', { name: label }));
  }

  // Focusing or typing only unlocks the button, the user still presses it.
  if (step.advance?.event === 'focus' || step.advance?.event === 'input') {
    const nextLabel = nextStep ? 'Next' : 'Done';
    await waitFor(() => expect(within(dialog).getByRole('button', { name: nextLabel })).toBeEnabled());
    fireEvent.click(within(dialog).getByRole('button', { name: nextLabel }));
  }

  if (nextStep) {
    await waitFor(() => {
      const currentDialog = tourCard();
      expect(within(currentDialog).getByRole('heading', { level: 2, name: nextStep.title })).toBeInTheDocument();
    }, { timeout: 5_000 });
    if (nextStep.path) {
      await waitFor(() => expect(screen.getByTestId('admin-tour-route')).toHaveTextContent(nextStep.path!), { timeout: 5_000 });
    }
  }
}

async function mountAdminTour(tour: GuideTourDefinition) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  queryClients.add(client);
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
    return adminDemoFetch(request);
  };
  vi.stubGlobal('fetch', practiceFetch);
  (window as DemoIssuesWindow).__nestDemoIssues = [];

  authStore.reset();
  authStore.setSession({
    access_token: 'DEMO.ADMIN.ACCESS.TOKEN',
    csrf_token: 'DEMO-CSRF',
    user: {
      id: 'DEMO-ADMIN-001',
      name: 'Demo Administrator',
      email: 'demo.admin@example.invalid',
      scopes: ALL_SCOPES,
      is_superadmin: true,
    },
  });

  render(
    <HelmetProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[tour.path]}>
          <AdminApp />
          <GuideTourRunner
            tours={[tour]}
            initialTour={tour.key}
            scopes={ALL_SCOPES}
            isSuperadmin
            onFinish={onFinish}
          />
          <RoutePath />
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );

  await waitFor(() => tourCard());
  await waitFor(() => expect(within(tourCard()).getByRole('heading', { level: 2, name: tour.steps[0]?.title })).toBeInTheDocument());
  return { client, onFinish, requestUrls };
}

describe('Admin practice tour screen targets', () => {
  beforeEach(() => installDomLayoutStubs());

  afterEach(() => {
    cleanup();
    authStore.reset();
    queryClients.forEach((client) => client.clear());
    queryClients.clear();
    vi.unstubAllGlobals();
  });

  it.each(ADMIN_TOURS)('renders and exercises every declared target for %s', async (tour) => {
    const { onFinish, requestUrls } = await mountAdminTour(tour);

    for (let index = 0; index < tour.steps.length; index += 1) {
      const step = tour.steps[index]!;
      const nextStep = tour.steps[index + 1];
      await checkStepTarget(tour, step);

      if (step.anchor === 'admin.dialogAction') {
        const previous = tour.steps[index - 1];
        expect(previous?.anchor, `${tour.path}: a dialog action must follow the action that opens it`).toBe('admin.action');
        expect(previous?.advance, `${tour.path}: the preceding action must be performed before the dialog appears`).toBeDefined();
      }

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
