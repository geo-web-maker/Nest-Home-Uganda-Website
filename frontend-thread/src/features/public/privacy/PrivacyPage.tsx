import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHero } from '../../../components/site/PageHero';
import { Seo } from '../../../components/site/Seo';
import { RichNodes, splitRichSections } from '../../../components/ui/RichContent';
import { apiClient } from '../../../lib/api/client';
import type { PublicPageContent } from './types';
import { Reveal } from '../../../components/ui/Reveal';
import styles from './PrivacyPage.module.css';

export function PrivacyPage() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const page = useQuery({
    queryKey: ['public', 'pages', 'privacy'],
    queryFn: () =>
      apiClient.get<PublicPageContent>('/public/pages/privacy', { params: { lang: 'en' } }),
  });
  const suppliedBody = page.data?.body?.trim() ?? '';
  const parts = useMemo(() => splitRichSections(suppliedBody), [suppliedBody]);
  const hasContent = parts.intro.length > 0 || parts.sections.length > 0;
  return (
    <>
      <Seo
        title={t('privacy.seoTitle')}
        description={t('privacy.seoDescription')}
        path="/privacy"
      />
      <PageHero
        rule={t('privacy.rule')}
        title={page.data?.title || t('privacy.title')}
        lead={t('privacy.lead')}
        breadcrumb={[{ label: tc('nav.home'), to: '/' }, { label: t('privacy.rule') }]}
      />
      <section className={styles.section}>
        <div className="container">
          <div className={styles.body}>
            {page.isError && <p role="alert">{t('privacy.error')}</p>}
            {parts.sections.length > 1 ? (
              <nav className={styles.toc} aria-label={t('privacy.onThisPage')}>
                <p>{t('privacy.onThisPage')}</p>
                <ol>
                  {parts.sections.map((section) => (
                    <li key={section.id}>
                      <a href={`#${section.id}`}>{section.heading}</a>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            {parts.intro.length ? (
              <div className={styles.block}>
                <RichNodes nodes={parts.intro} keyPrefix="i" />
              </div>
            ) : null}
            {parts.sections.map((section) => (
              <section className={styles.block} key={section.id} id={section.id}>
                <Reveal>
                  <h2>{section.heading}</h2>
                  <RichNodes nodes={section.nodes} keyPrefix={section.id} />
                </Reveal>
              </section>
            ))}
            {!page.isError && !hasContent ? <p>{t('privacy.empty')}</p> : null}
          </div>
        </div>
      </section>
    </>
  );
}
