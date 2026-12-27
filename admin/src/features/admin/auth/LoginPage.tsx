import { Notice } from '@shared/components/dialogs/Notice';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoadingScreen } from '../../../components/admin/LoadingScreen';
import { useTurnstile } from '../../../components/admin/useTurnstile';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { z } from 'zod';
import { LoginMark } from '@shared/components/brand/Logo';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { ApiError } from '@shared/lib/api/client';
import styles from './LoginPage.module.css';
import { firstReachablePath, navItemFor, visibleNav } from '../nav';
import { DeviceCodeRequiredError, PasswordChangeRequiredError } from './session';
import { useAuth } from './useAuth';
import { startPull } from '../../../admin-native/appSwitch';
import { isNativeAppSwitchAvailable, requestOtherAppHandoff } from '../../../admin-native/nativeAppSwitch';
import { NURSE_NATIVE_APP_ID } from '../../../admin-native/identity';
import { friendlyError } from '../../../admin-native/connection';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

const DEFAULT_LANDING = '/';

type LoginValues = { email: string; password: string };

// Only paths inside the admin are honoured, so a crafted link cannot send a user elsewhere.
// Otherwise the user lands on their first reachable screen.
function landingPath(state: unknown, fallback: string | null, user: Parameters<typeof visibleNav>[0]): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (typeof from !== 'string' || !from.startsWith('/')) return fallback ?? DEFAULT_LANDING;

  try {
    const target = new URL(from, 'https://admin.invalid');
    if (target.origin !== 'https://admin.invalid') return fallback ?? DEFAULT_LANDING;
    const item = navItemFor(target.pathname);
    const canReach = item && visibleNav(user).some((entry) => entry.path === item.path);
    return canReach ? `${target.pathname}${target.search}${target.hash}` : fallback ?? DEFAULT_LANDING;
  } catch {
    return fallback ?? DEFAULT_LANDING;
  }
}

export function LoginPage() {
  const { t } = useTranslation('admin');
  const { status, user, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [deviceCode, setDeviceCode] = useState('');
  useEffect(() => {
    const notice = window.sessionStorage.getItem('nhc.handoff.notice');
    if (notice) {
      setFormError(notice);
      window.sessionStorage.removeItem('nhc.handoff.notice');
    }
  }, []);

  const schema = z.object({
    email: z
      .string()
      .trim()
      .pipe(z.email(t('login.errors.email'))),
    password: z.string().min(1, t('login.errors.password')),
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  // `register` also returns `required`, `min` and so on, which clash with Field's typed `required`.
  const bind = (name: keyof LoginValues) => {
    const { onChange, onBlur, ref, name: fieldName } = register(name);
    return { onChange, onBlur, ref, name: fieldName };
  };

  const showPull = window.localStorage.getItem('nhc.dual_access') === '1' || import.meta.env.VITE_SHOW_PULL_SSO === 'true';
  async function continueWithNurseApp() {
    const sourceUrl = import.meta.env.VITE_NURSE_APP_URL as string | undefined;
    try { await startPull('nurse', 'admin', sourceUrl, isNativeAppSwitchAvailable() ? { packageName: (import.meta.env.VITE_NURSE_ANDROID_PACKAGE as string | undefined) || NURSE_NATIVE_APP_ID, request: requestOtherAppHandoff } : undefined); }
    catch { setFormError(t('login.errors.handoffUnavailable')); }
  }

  const turnstile = useTurnstile();

  const onValid = async ({ email, password }: LoginValues) => {
    setFormError(null);
    try {
      const token = turnstile.token || undefined;
      if (codeSentTo !== null && deviceCode) await login(email, password, token, deviceCode);
      else await (token ? login(email, password, token) : login(email, password));
    } catch (error) {
      turnstile.reset();
      if (error instanceof DeviceCodeRequiredError) {
        setCodeSentTo(error.sentTo);
        setDeviceCode('');
        return;
      }
      if (error instanceof ApiError && error.status === 422 && codeSentTo !== null) {
        setFormError('That code is wrong or has expired. Clear the box and sign in again to get a new one.');
        return;
      }
      if (error instanceof PasswordChangeRequiredError) {
        // Temporary password accepted: choose a real one before getting in.
        const query = new URLSearchParams({
          token: error.token,
          purpose: error.purpose,
          from: 'temp',
        });
        navigate(`/set-password?${query.toString()}`, { replace: true });
        return;
      }
      if (error instanceof ApiError && error.status === 401) {
        setFormError(t('login.errors.credentials'));
      } else if (error instanceof ApiError && error.status === 429) {
        setFormError(t('login.errors.rateLimited'));
      } else if (error instanceof ApiError && error.status === 403) {
        setFormError(friendlyError(error, 'Sign-in failed. Check your details and try again.')); // the server names the reason, e.g. two-step sign-in not available
      } else {
        setFormError(t('login.errors.failed'));
      }
    }
  };

  if (status === 'loading') return <LoadingScreen label="Checking your session…" />;
  if (status === 'signedIn')
    return <Navigate to={landingPath(location.state, firstReachablePath(user), user)} replace />;

  return (
    <main className={styles.screen}>
      <Helmet>
        <title>{`${t('login.title')} | Bloomwell Home Care Uganda Admin`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <form
        className={styles.card}
        onSubmit={(event) => void handleSubmit(onValid)(event)}
        noValidate
      >
        <LoginMark />
        <div>
          <h1 className={styles.title}>{t('login.title')}</h1>
          <p className={styles.subtitle}>{t('login.subtitle')}</p>
        </div>
        <Field
          label={t('login.email')}
          type="email"
          autoComplete="email"
          required
          requiredLabel={t('login.required')}
          error={errors.email?.message}
          {...bind('email')}
        />
        <Field
          label={t('login.password')}
          type="password"
          autoComplete="current-password"
          required
          requiredLabel={t('login.required')}
          error={errors.password?.message}
          {...bind('password')}
        />
        {codeSentTo !== null && (
          <>
            <Notice tone="warning">This is a new device. Enter the 6-digit code sent to {codeSentTo}.</Notice>
            <Field
              label="Sign-in code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={deviceCode}
              onChange={(event) => setDeviceCode(event.target.value.replace(/\D/g, ''))}
            />
          </>
        )}
        {formError && (
          <Notice tone="error">
            {formError}
          </Notice>
        )}
        {turnstile.widget}
        <ButtonGroup flush>
        <Button type="submit" fullWidth arrow disabled={isSubmitting || turnstile.blocked}>
          {isSubmitting ? t('login.submitting') : t('login.submit')}
        </Button>
        {showPull && <Button type="button" fullWidth variant="outline" onClick={() => void continueWithNurseApp()}>{t('login.continueWithNurseApp')}</Button>}
        </ButtonGroup>
        <p className={styles.forgot}>
          <span>{t('login.forgot')}</span>
          <small>{t('login.forgotHelp')}</small>
        </p>
      </form>
    </main>
  );
}
