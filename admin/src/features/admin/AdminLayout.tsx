import { useEffect, useRef, useState } from 'react';
import { DialogHost } from '@shared/components/dialogs/DialogHost';
import { TotpPromptHost } from '@shared/components/security/TotpPromptHost';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { cx } from '@shared/lib/cx';
import { useAuth } from './auth/useAuth';
import { apiClient } from '@shared/lib/api/client';
import { fetchAppAccess, pushToApp, type AppAccess } from '../../admin-native/appSwitch';
import { isNativeAppSwitchAvailable, isOtherAppInstalled, launchOtherApp } from '../../admin-native/nativeAppSwitch';
import { hasScopes } from './auth/hasScopes';
import { useMailUnread } from './mail/useMailUnread';
import { useAdminPwa } from './mail/useMailPush';
import { AdminIcon } from './icons';
import { ButtonSizeProvider } from '@shared/components/ui/Button';
import { ThemeSwitch } from '@shared/components/ui/ThemeSwitch';
import { LogoMark } from '@shared/components/brand/Logo';
import { useOpenSosCount } from './care/useOpenSosCount';
import { bottomNav, navItemFor, visibleNav, type AdminNavItem } from './nav';
import styles from './AdminLayout.module.css';
import { InstallHint } from '../../pwa/InstallHint';
import { ApkUpdateBanner } from '../../admin-native/ApkUpdateBanner';
import { AvatarStatusDot } from '../../admin-native/AvatarStatusDot';
import { PushNotifier } from './PushNotifier';
import { OtherAppSuggestion } from './OtherAppSuggestion';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

const GROUPS = ['website', 'careOperations', 'monitoring', 'safety', 'setup'] as const;

/** Shell for every signed-in admin screen: sidebar, phone bottom nav, top bar, content area. */
export function AdminLayout() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const previousPath = useRef(pathname);
  const [moreOpen, setMoreOpen] = useState(false);
  const [guideOfferVisible, setGuideOfferVisible] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [appAccess, setAppAccess] = useState<AppAccess | null>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  // On a route change: close the More list, go to the top and focus <main> for screen readers.
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    setMoreOpen(false);
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);


  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMoreOpen(false);
      moreRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const mailUnread = useMailUnread(hasScopes(user, ['mail:use']));
  useAdminPwa(hasScopes(user, ['mail:use']));
  const openSos = useOpenSosCount(hasScopes(user, ['alerts:read']));
  const badgeFor = (item: AdminNavItem) =>
    item.path === '/mail' && mailUnread > 0 ? (
      <span className={styles.badge} role="img" aria-label={t('mail.unreadCount', { count: mailUnread })}>
        {mailUnread > 99 ? '99+' : mailUnread}
      </span>
    ) : item.path === '/care/sos' && openSos > 0 ? (
      <span className={`${styles.badge} ${styles.badgeUrgent ?? ''}`} role="img" aria-label={t('layout.sosOpenCount', { count: openSos })}>
        {openSos > 99 ? '99+' : openSos}
      </span>
    ) : null;
  const items = visibleNav(user);
  const { primary, more } = bottomNav(user);
  const title = navItemFor(pathname);
  const activePath = title?.path;
  const label = (item: AdminNavItem) => t(`nav.${item.labelKey}`);
  const initial = user?.name.trim().charAt(0).toUpperCase() ?? '';

  // Close the account menu on a route change, an outside tap or Escape.
  useEffect(() => { setAccountOpen(false); }, [pathname]);
  useEffect(() => {
    if (!accountOpen) return;
    const away = (event: Event) => { if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [accountOpen]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId || window.name === 'nest-demo') { setGuideOfferVisible(false); return; }
    try { setGuideOfferVisible(window.localStorage.getItem(`nest.guide.first-sign-in.admin.${userId}`) !== 'seen'); }
    catch { setGuideOfferVisible(false); }
  }, [userId]);
  const dismissGuideOffer = () => {
    try { if (userId) window.localStorage.setItem(`nest.guide.first-sign-in.admin.${userId}`, 'seen'); } catch { /* The optional offer must not block app use. */ }
    setGuideOfferVisible(false);
  };
  useEffect(() => {
    if (!userId) { setAppAccess(null); return; }
    let live = true;
    void fetchAppAccess(<T,>(path: string) => apiClient.get<T>(path))
      .then((access) => { if (live) setAppAccess(access); })
      .catch(() => { if (live) setAppAccess(null); });
    return () => { live = false; };
  }, [userId]);

  async function openNurseAppFromMenu() {
    setAccountOpen(false);
    try {
      const outcome = await pushToApp('nurse', {
        currentApp: 'admin',
        get: <T,>(path: string) => apiClient.get<T>(path),
        post: <T,>(path: string, body: unknown, headers?: Record<string, string>) => apiClient.post<T>(path, body, { headers }),
        fallbackUrl: appAccess?.nurse.url ?? undefined,
        native: isNativeAppSwitchAvailable() ? { isInstalled: isOtherAppInstalled, launch: launchOtherApp } : undefined,
      });
      if (outcome === 'denied') {
        const refreshed = await fetchAppAccess(<T,>(path: string) => apiClient.get<T>(path));
        setAppAccess(refreshed);
      }
    } catch { /* The Profile screen remains available if a switch is unavailable. */ }
  }

  const signOut = () => {
    setAccountOpen(false);
    setMoreOpen(false);
    void logout();
  };

  return (
    <div className={styles.shell}>
      <a
        href="#admin-main"
        className={styles.skip}
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        {tc('a11y.skipToContent')}
      </a>

      <aside className={styles.sidebar}>
        <nav aria-label={t('layout.sidebarLabel')} className={styles.sidebarNav} data-guide="admin.navigation">
          {GROUPS.map((group) => {
            const groupItems = items.filter((item) => item.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group} className={styles.group} role="group" aria-label={t(`groups.${group}`)}>
                <p className={styles.groupLabel}>{t(`groups.${group}`)}</p>
                <p className={styles.groupShort} aria-hidden="true">{t(`groupsShort.${group}`)}</p>
                {groupItems.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    title={label(item)}
                    aria-current={item.path === activePath ? 'page' : undefined}
                    className={cx(styles.item, item.path === activePath && styles.current)}
                  >
                    <AdminIcon name={item.icon} />
                    <span className={styles.itemLabel}>{label(item)}</span>
                    {badgeFor(item)}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <button type="button" className={cx(styles.item, styles.signOut)} onClick={signOut}>
          <AdminIcon name="signOut" />
          <span className={styles.itemLabel}>{t('layout.signOut')}</span>
        </button>
      </aside>

      <div className={styles.body}>
        <InstallHint />
        <ApkUpdateBanner />
        <PushNotifier />
        <header className={styles.topBar}>
          {/* The page heading lives in the page itself; the bar carries the brand so the title is not shown twice. */}
          <Link to="/" className={styles.brand} aria-label="Bloomwell Admin, home">
            <LogoMark variant="admin" />
            <span className={styles.brandName}>Bloomwell</span>
          </Link>
          <div className={styles.topActions}>
          <ThemeSwitch
            compact
            label={t('layout.themeLabel')}
            lightLabel={t('layout.light')}
            darkLabel={t('layout.dark')}
          />
          <div className={styles.user} ref={accountRef}>
            <button
              type="button"
              className={styles.userButton}
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              aria-controls="admin-account-menu"
              aria-label="Account menu"
              onClick={() => setAccountOpen((open) => !open)}
            >
              <span className={styles.userText}>
                <span className={styles.userName}>{user?.name}</span>
                {user?.is_superadmin && (
                  <span className={styles.userNote}>{t('layout.superadmin')}</span>
                )}
              </span>
              <span className={styles.initial} aria-hidden="true">{initial}<AvatarStatusDot /></span>
            </button>
            {accountOpen && (
              <div id="admin-account-menu" className={styles.accountMenu} role="menu" aria-label="Account">
                <div className={styles.accountHead}>
                  <strong>{user?.name}</strong>
                  <span>{user?.email}</span>
                  <span>{user?.is_superadmin ? t('layout.superadmin') : 'Staff account'}</span>
                </div>
                <Link to="/profile" role="menuitem" className={styles.accountItem}>My profile</Link>
                <Link to="/app-center" role="menuitem" className={styles.accountItem}>App Center</Link>
                {appAccess?.nurse.allowed && appAccess.nurse.url && (
                  <button type="button" role="menuitem" className={styles.accountItem} onClick={() => void openNurseAppFromMenu()}>
                    {t('layout.openNurseApp')}
                  </button>
                )}
                <button type="button" role="menuitem" className={cx(styles.accountItem, styles.accountSignOut)} onClick={signOut}>
                  {t('layout.signOut')}
                </button>
              </div>
            )}
          </div>
          </div>
        </header>
        <main id="admin-main" ref={mainRef} tabIndex={-1} className={styles.main}>
          {guideOfferVisible && pathname !== '/guide' && <aside className={styles.guideFirstSignIn} aria-labelledby="admin-guide-first-sign-in-title">
            <div><strong id="admin-guide-first-sign-in-title">{t('guideFirstSignIn.title')}</strong><p>{t('guideFirstSignIn.body')}</p></div>
            <div className={styles.guideFirstSignInActions}><Link to="/guide" onClick={dismissGuideOffer}>{t('guideFirstSignIn.start')}</Link><button type="button" onClick={dismissGuideOffer}>{t('guideFirstSignIn.later')}</button></div>
          </aside>}
          <ButtonSizeProvider value="control">
            {user?.id && (pathname === '/' || pathname === '/profile') && (
              <OtherAppSuggestion key={user.id} userId={user.id} access={appAccess} visibleOnThisPage />
            )}
            <Outlet />
            <DialogHost />
            <TotpPromptHost />
          </ButtonSizeProvider>
        </main>
      </div>

      {moreOpen && (
        <>
          <div className={styles.scrim} onClick={() => setMoreOpen(false)} aria-hidden="true" />
          <div id="admin-more" className={styles.moreSheet} role="dialog" aria-label={t('layout.more')}>
            <div className={styles.moreHead}>
              <span className={styles.moreGrab} aria-hidden="true" />
              <p className={styles.moreTitle}>{t('layout.more')}</p>
              <ButtonGroup><button type="button" className={styles.moreClose} onClick={() => setMoreOpen(false)}>
                {t('layout.closeMore')}
              </button></ButtonGroup>
            </div>
            <div className={styles.moreBody}>
              {GROUPS.map((group) => {
                const groupItems = more.filter((item) => item.group === group);
                if (groupItems.length === 0) return null;
                return (
                  <section key={group} className={styles.moreSection}>
                    <h2 className={styles.moreGroup}>{t(`groups.${group}`)}</h2>
                    <ul className={styles.moreGrid}>
                      {groupItems.map((item) => (
                        <li key={item.path}>
                          <Link
                            to={item.path}
                            aria-current={item.path === activePath ? 'page' : undefined}
                            className={cx(styles.moreTile, item.path === activePath && styles.moreCurrent)}
                          >
                            <AdminIcon name={item.icon} />
                            <span>{label(item)}</span>
                            {badgeFor(item)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
            <div className={styles.moreFoot}>
              <button type="button" className={styles.moreSignOut} onClick={signOut}>
                <AdminIcon name="signOut" />
                {t('layout.signOut')}
              </button>
            </div>
          </div>
        </>
      )}
      <nav aria-label={t('layout.shortcutsLabel')} className={styles.bottomNav}>
        {primary.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            aria-current={item.path === activePath ? 'page' : undefined}
            className={cx(styles.tab, item.path === activePath && styles.tabCurrent)}
          >
            <AdminIcon name={item.icon} />
            <span>{item.path === '/' ? t('nav.today') : label(item)}</span>
            {badgeFor(item)}
          </Link>
        ))}
        <button
          ref={moreRef}
          type="button"
          className={cx(styles.tab, moreOpen && styles.tabCurrent)}
          aria-expanded={moreOpen}
          aria-controls="admin-more"
          onClick={() => setMoreOpen((open) => !open)}
        >
          <AdminIcon name="more" />
          <span>{t('layout.more')}</span>
        </button>
      </nav>
    </div>
  );
}
