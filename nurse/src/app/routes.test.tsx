import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NurseRoutes, type NurseRouteViews } from './routes';

const views: NurseRouteViews = {
  login: <h2>Login view</h2>,
  setPassword: <h2>Set password view</h2>,
  today: <h2>Today view</h2>,
  onboarding: <h2>Onboarding view</h2>,
  history: <h2>History view</h2>,
  timesheets: <h2>Timesheets view</h2>,
  profile: <h2>Profile view</h2>,
  sync: <h2>Sync view</h2>,
  mail: <h2>Mail view</h2>,
  audit: <h2>Audit view</h2>,
  guide: <h2>Guide view</h2>,
  visit: (id) => <h2>Visit {id}</h2>,
  activeVisit: (id) => <h2>Active {id}</h2>,
};

function renderRoute(path: string, authenticated = true) {
  return render(<MemoryRouter initialEntries={[path]}><NurseRoutes views={views} authenticated={authenticated} /></MemoryRouter>);
}

describe('nurse route table', () => {
  it('serves the set-password page without a session', () => {
    renderRoute('/set-password?token=t&purpose=invite', false);
    expect(screen.getByRole('heading', { name: 'Set password view' })).toBeTruthy();
  });

  it('routes authenticated tabs and visit detail paths', () => {
    const historyRoute = renderRoute('/history');
    expect(screen.getByRole('heading', { name: 'History view' })).toBeTruthy();
    historyRoute.unmount();

    const visitRoute = renderRoute('/visit/visit-123');
    expect(screen.getByRole('heading', { name: 'Visit visit-123' })).toBeTruthy();
    visitRoute.unmount();

    renderRoute('/timesheets');
    expect(screen.getByRole('heading', { name: 'Timesheets view' })).toBeTruthy();
  });

  it('routes the signed-in nurse activity history', () => {
    renderRoute('/audit');
    expect(screen.getByRole('heading', { name: 'Audit view' })).toBeTruthy();
  });

  it('routes the signed-in Guide screen', () => {
    renderRoute('/guide');
    expect(screen.getByRole('heading', { name: 'Guide view' })).toBeTruthy();
  });

  it('routes an active visit separately and protects authenticated routes', () => {
    const { unmount } = renderRoute('/active/visit-456');
    expect(screen.getByRole('heading', { name: 'Active visit-456' })).toBeTruthy();
    unmount();
    renderRoute('/timesheets', false);
    expect(screen.getByRole('heading', { name: 'Login view' })).toBeTruthy();
  });

  it('redirects unknown paths to the root route', () => {
    renderRoute('/not-a-route');
    expect(screen.getByRole('heading', { name: 'Today view' })).toBeTruthy();
  });
});
