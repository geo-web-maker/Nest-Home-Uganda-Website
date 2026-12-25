import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import { AuthProvider } from './auth/useAuth';
import { RequireAuth, RequireScopes } from './auth/guards';
import { LoginPage } from './auth/LoginPage';
import { SetPasswordPage } from './auth/SetPasswordPage';
import { SsoRelay } from './auth/SsoRelay';
import { ApplicantDetailPage } from './applications/ApplicantDetailPage';
import { ClientDetailPage } from './care/clients/ClientDetailPage';
import { NurseDetailPage } from './care/nurses/NurseDetailPage';
import { SOSConsolePage } from './care/SafetyAndSetupPages';
import { VisitReviewPage } from './care/VisitReviewPage';
import { EnquiryDetailPage } from './enquiry-detail';
import { FeedbackFormPage } from './feedback';
import { JobEditorPage } from './jobs/JobEditorPage';
import { ADMIN_NAV, scopesFor } from './nav';
import { AdminPlaceholder, adminScreens } from './screens';
import { ProfilePage } from './ProfilePage';

// Mounted at the admin origin root. The dashboard is the index route.

export function Component() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route path="set-password" element={<SetPasswordPage />} />
        <Route path="sso" element={<SsoRelay />} />
        <Route element={<RequireAuth />}>
          <Route element={<AdminLayout />}>
            {ADMIN_NAV.map((item) => {
              const Screen = adminScreens[item.path];
              const element = (
                <RequireScopes
                  scopes={item.scopes}
                  anyScopes={item.path === '/settings' ? ['system:manage'] : []}
                >
                  {Screen ? <Screen /> : <AdminPlaceholder item={item} />}
                </RequireScopes>
              );
              return item.path === '/' ? (
                <Route key={item.path} index element={element} />
              ) : item.path === '/care/visits' ? (
                <Route key={item.path} path="care/visits/*" element={element} />
              ) : (
                <Route key={item.path} path={item.path.slice(1)} element={element} />
              );
            })}
            <Route path="profile" element={<ProfilePage />} />
            <Route path="care" element={<Navigate to="/care/clients" replace />} />
            {/* Detail routes use their list's scopes (spec 12.3). The editors gate their own write actions. */}
            <Route
              path="care/visits/:id"
              element={
                <RequireScopes scopes={scopesFor('/care/visits')}>
                  <VisitReviewPage />
                </RequireScopes>
              }
            />
            <Route
              path="enquiries/:id"
              element={
                <RequireScopes scopes={scopesFor('/enquiries')}>
                  <EnquiryDetailPage />
                </RequireScopes>
              }
            />
            <Route
              path="feedback/:id"
              element={
                <RequireScopes scopes={scopesFor('/feedback')}>
                  <FeedbackFormPage />
                </RequireScopes>
              }
            />
            <Route
              path="careers/new"
              element={
                <RequireScopes scopes={scopesFor('/careers')}>
                  <JobEditorPage />
                </RequireScopes>
              }
            />
            <Route
              path="careers/:id"
              element={
                <RequireScopes scopes={scopesFor('/careers')}>
                  <JobEditorPage />
                </RequireScopes>
              }
            />
            <Route
              path="care/clients/:id"
              element={
                <RequireScopes scopes={['clients:read']}>
                  <ClientDetailPage />
                </RequireScopes>
              }
            />
            <Route
              path="care/nurses/:userId"
              element={
                <RequireScopes scopes={['nurses:read']}>
                  <NurseDetailPage />
                </RequireScopes>
              }
            />
            <Route
              path="care/sos/:id"
              element={
                <RequireScopes scopes={['alerts:read']}>
                  <SOSConsolePage />
                </RequireScopes>
              }
            />
            <Route
              path="applications/:id"
              element={
                <RequireScopes scopes={scopesFor('/applications')}>
                  <ApplicantDetailPage />
                </RequireScopes>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
