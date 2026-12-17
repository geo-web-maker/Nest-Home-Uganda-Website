import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import { Footer } from '../components/site/Footer';
import { Header } from '../components/site/Header';
import { SeasonalLayer } from '../components/site/SeasonalLayer';
import { StickyBar } from '../components/site/StickyBar';
import { useSiteSettings } from '../lib/queries/site';
import {
  applySeason, finishSeasonBoot, readActive, readSeasonCache, writeSeasonCache, type SeasonalActive,
} from '../lib/seasonal';
import styles from './PublicLayout.module.css';

export function PublicLayout() {
  const { t } = useTranslation('common');
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);
  const { data: site, dataUpdatedAt, isError } = useSiteSettings();
  const fromServer = dataUpdatedAt > 0; // false while we only have the built-in defaults
  const [cached, setCached] = useState<SeasonalActive | null>(null);
  const season = fromServer ? readActive(site.theme?.seasonal_active) : cached;
  const seasonId = season ? JSON.stringify(season) : '';

  // Read after mount so the first render still matches the pre-rendered HTML.
  useEffect(() => setCached(readSeasonCache()), []);

  // Holiday colours are set by the admin (Settings > Appearance > Holiday themes); none is the normal look.
  // Until the server answers, leave the style that index.html restored from the cache alone.
  useEffect(() => {
    if (fromServer) {
      applySeason(season);
      writeSeasonCache(season);
    } else if (season) {
      applySeason(season);
    }
    if (fromServer || isError) finishSeasonBoot();
  }, [seasonId, fromServer, isError]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => applySeason(null), []);

  // On a route change (not the first render): back to the top and focus <main> for screen readers.
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className={styles.shell}>
      <a
        href="#main"
        className={styles.skip}
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        {t('a11y.skipToContent')}
      </a>
      <SeasonalLayer active={season} />
      <Header />
      <main id="main" ref={mainRef} tabIndex={-1} className={styles.main}>
        <div key={pathname} className={styles.routeContent} data-route-path={pathname}>
          <Outlet />
        </div>
      </main>
      <Footer />
      <StickyBar />
    </div>
  );
}
