import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { firstReachablePath, visibleNav } from '../nav';
import { hasScopes } from './hasScopes';
import { NoAccessPage } from './NoAccessPage';
import { LoadingScreen } from '../../../components/admin/LoadingScreen';
import { useAuth } from './useAuth';
import { apiClient } from '@shared/lib/api/client';
import { loadAdminAccess, type AccessOutcome } from './appAccessCheck';

type GuardProps = { children?: ReactNode };

/** Signed-out users go to login. The server's app-access policy gates the entire admin shell. */
export function RequireAuth({ children }: GuardProps) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingScreen label="Opening your workspace…" />;
  if (status === 'signedOut') {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from }} replace />;
  }
  return <RequireAdminAppAccess userId={user?.id ?? ''}>{children ?? <Outlet />}</RequireAdminAppAccess>;
}

function RequireAdminAppAccess({ children, userId }: GuardProps & { userId: string }) {
  const { user } = useAuth();
  const [outcome, setOutcome] = useState<AccessOutcome | null>(null);

  useEffect(() => {
    let live = true;
    setOutcome(null);
    loadAdminAccess(<T,>(path: string) => apiClient.get<T>(path), userId, () => !live)
      .then((result) => { if (live) setOutcome(result); });
    return () => { live = false; };
  }, [userId]);

  if (!outcome) return <LoadingScreen label="Checking application access…" />;
  // Only a refusal from the server closes the shell. If the check could not be reached, or the server predates the
  // route, the account's own scopes decide; every admin endpoint still enforces its scope on the server.
  if (outcome.kind === 'legacy' || outcome.kind === 'scopes') return visibleNav(user).length > 0 ? <>{children ?? <Outlet />}</> : <NoAccessPage />;
  if (outcome.kind === 'error') return <NoAccessPage accessError={outcome.message} />;
  if (!outcome.access.admin.allowed) return <NoAccessPage access={outcome.access} />;
  if (visibleNav(user).length === 0) return <NoAccessPage access={outcome.access} />;
  return <>{children ?? <Outlet />}</>;
}

/** Use inside RequireAuth. A user without all `scopes` is sent to their first reachable screen. */
export function RequireScopes({
  scopes,
  anyScopes = [],
  children,
}: GuardProps & { scopes: readonly string[]; anyScopes?: readonly string[] }) {
  const { user } = useAuth();
  if (hasScopes(user, scopes) || anyScopes.some((scope) => hasScopes(user, [scope]))) {
    return <>{children ?? <Outlet />}</>;
  }
  const fallback = firstReachablePath(user);
  return fallback ? <Navigate to={fallback} replace /> : <NoAccessPage />;
}
