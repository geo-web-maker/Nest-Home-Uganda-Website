import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PageHero } from '../../../components/site/PageHero';
import { Seo } from '../../../components/site/Seo';
import { apiClient } from '../../../lib/api/client';
import type { PublicPageContent } from './types';
import { Reveal } from '../../../components/ui/Reveal';
import { RichText, isRichHtml } from '../../../components/ui/RichText';
import styles from './PrivacyPage.module.css';

export function PrivacyPage() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const page = useQuery({
    queryKey: ['public', 'pages', 'privacy'],
    queryFn: () =>
      apiClient.get<PublicPageContent>('/public/pages/privacy', { params: { lang: 'en' } }),
  });
  const suppliedBody = page.data?.body?.trim();
  const richBody = suppliedBody && isRichHtml(suppliedBody) ? suppliedBody : null;
  const blocks = suppliedBody && !richBody
    ? suppliedBody
        .split(/\n\s*\n/)
        .map((body, index) => ({
          heading: index === 0 ? page.data?.title || t('privacy.title') : '',
          body: body.trim(),
        }))
        .filter((block) => block.body)
    : [];
  const draftBlocks = [
    t('privacy.collectHeading'),
    t('privacy.useHeading'),
    t('privacy.choicesHeading'),
    t('privacy.cookiesHeading'),
    t('privacy.retentionHeading'),
    t('privacy.contactHeading'),
  ];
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
            {richBody ? <RichText text={richBody} /> : null}
            {blocks.map((block) => (
              <Reveal as="section" className={styles.block} key={`${block.heading}-${block.body}`}>
                {block.heading ? <h2>{block.heading}</h2> : null}
                <p>{block.body}</p>
              </Reveal>
            ))}
            {!blocks.length && !richBody && (
              <>
                {draftBlocks.map((heading) => (
                  <Reveal as="section" className={styles.block} key={heading}>
                    <h2>{heading}</h2>
                    <p>{t('about.clientToSupply')}</p>
                  </Reveal>
                ))}
                <p className={styles.notice}>{t('privacy.reviewNotice')}</p>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
