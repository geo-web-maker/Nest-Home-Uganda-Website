import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SeasonalActive, SeasonalDecor } from '../../lib/seasonal';
import styles from './SeasonalLayer.module.css';
import { ButtonGroup } from '../ui/ButtonGroup';

const GLYPH: Record<Exclude<SeasonalDecor, 'none' | 'lights'>, string> = {
  snow: '❄', confetti: '▮', hearts: '♥', stars: '✦',
};
const CONFETTI = ['#F8991E', '#E5484D', '#3C9AE8', '#46B37A', '#C06CE0'];
const COUNT = 22;

function key(id: string): string {
  return `season-banner-dismissed:${id}`;
}
function wasDismissed(id: string): boolean {
  try {
    return window.sessionStorage.getItem(key(id)) === '1';
  } catch {
    return false;
  }
}

/** Greeting banner (dismissible) and decorations. Decorations are decorative only and never take clicks. */
export function SeasonalLayer({ active }: { active: SeasonalActive | null }) {
  const { t } = useTranslation('common');
  const [hidden, setHidden] = useState<string | null>(null);
  if (!active) return null;
  const showBanner = active.banner.trim() !== '' && hidden !== active.id && !wasDismissed(active.id);
  return (
    <>
      {showBanner && (
        <div className={styles.banner} role="region" aria-label={t('a11y.seasonGreeting')}>
          <p>{active.banner}</p>
          <ButtonGroup flush><button
            type="button"
            aria-label={t('a11y.seasonDismiss')}
            onClick={() => {
              setHidden(active.id);
              try {
                window.sessionStorage.setItem(key(active.id), '1');
              } catch {
                /* private mode: it simply comes back on the next visit */
              }
            }}
          >
            ×
          </button></ButtonGroup>
        </div>
      )}
      {active.decor === 'lights' && (
        <div className={styles.lights} aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 5) * 0.35}s` }} />)}
        </div>
      )}
      {active.decor !== 'none' && active.decor !== 'lights' && (
        <div className={`${styles.field} ${styles[active.decor]}`} aria-hidden="true" data-decor={active.decor}>
          {Array.from({ length: COUNT }, (_, i) => (
            <span
              key={i}
              style={{
                left: `${(i * 37 + 11) % 100}%`,
                animationDelay: `${-((i * 53) % 90) / 10}s`,
                animationDuration: `${7 + ((i * 29) % 70) / 10}s`,
                fontSize: `${0.7 + ((i * 17) % 10) / 14}rem`,
                color: active.decor === 'confetti' ? CONFETTI[i % CONFETTI.length] : undefined,
              }}
            >
              {GLYPH[active.decor as keyof typeof GLYPH]}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
