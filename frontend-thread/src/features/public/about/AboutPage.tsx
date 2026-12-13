import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Arch } from '../../../components/thread/ThreadParts';
import { CtaBand } from '../../../components/site/CtaBand';
import { MapPlaceholder } from '../../../components/site/MapPlaceholder';
import { PageHero } from '../../../components/site/PageHero';
import { Rings } from '../../../components/site/Rings';
import { Seo } from '../../../components/site/Seo';
import { Button } from '../../../components/ui/Button';
import { apiClient } from '../../../lib/api/client';
import type { PublicPageContent } from './types';
import { Reveal } from '../../../components/ui/Reveal';
import { useSiteSettings } from '../../../lib/queries/site';
import styles from './AboutPage.module.css';

export function AboutPage() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const { data: site } = useSiteSettings();
  const story = useQuery({
    queryKey: ['public-page', 'about_story'],
    queryFn: () =>
      apiClient.get<PublicPageContent>('/public/pages/about_story', { params: { lang: 'en' } }),
  });
  const credentials = useQuery({
    queryKey: ['public-page', 'about_credentials'],
    queryFn: () =>
      apiClient.get<PublicPageContent>('/public/pages/about_credentials', {
        params: { lang: 'en' },
      }),
  });
  const storyParagraphs = (story.data?.body ?? '').split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean);
  const credentialParagraphs = (credentials.data?.body ?? '').split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean);
  const rings = [
    { id: 'trusted', title: t('about.promise.trustedTitle'), text: t('about.promise.trustedText') },
    {
      id: 'reliable',
      title: t('about.promise.reliableTitle'),
      text: t('about.promise.reliableText'),
    },
    {
      id: 'compassionate',
      title: t('about.promise.compassionateTitle'),
      text: t('about.promise.compassionateText'),
    },
  ];
  return (
    <>
      <Seo title={t('about.seoTitle')} description={t('about.seoDescription')} path="/about" />
      <PageHero
        rule={t('about.rule')}
        title={t('about.title')}
        lead={t('about.lead')}
        photo={site.site?.hero_images?.about ? { src: site.site.hero_images.about, alt: t('about.title') } : undefined}
        breadcrumb={[{ label: tc('nav.home'), to: '/' }, { label: t('about.rule') }]}
      />
      <section className={styles.story}>
        <div className={`container ${styles.storyGrid}`}>
          <Reveal>
            <h2>{t('about.storyHeading')}</h2>
            {story.isError ? (
              <div role="alert">
                <p>{t('about.error')}</p>
                <Button variant="outline" onClick={() => void story.refetch()}>
                  {tc('actions.retry')}
                </Button>
              </div>
            ) : storyParagraphs.length ? (
              storyParagraphs.map((paragraph, index) => <p key={`${index}-${paragraph}`}>{paragraph}</p>)
            ) : (
              <p>{t('about.clientToSupply')}</p>
            )}
          </Reveal>
          <Reveal index={1}>
            <MapPlaceholder label={t('about.teamPhotoPlaceholder')} />
          </Reveal>
        </div>
      </section>
      <section className={styles.promise}>
        <div className="container">
          <h2>{t('about.promiseHeading')}</h2>
          <Reveal>
            <Rings items={rings} label={t('about.promiseHeading')} />
          </Reveal>
        </div>
      </section>
      <section className={styles.credentials}>
        <div className="container">
          <h2>{t('about.credentialsHeading')}</h2>
          {credentials.isError ? (
            <div role="alert">
              <p>{t('about.error')}</p>
              <Button variant="outline" onClick={() => void credentials.refetch()}>
                {tc('actions.retry')}
              </Button>
            </div>
          ) : credentialParagraphs.length ? (
            credentialParagraphs.map((paragraph, index) => <p key={`${index}-${paragraph}`}>{paragraph}</p>)
          ) : (
              <p>{t('about.clientToSupply')}</p>
            )}
        </div>
      </section>
      <section className={styles.doors} aria-label={t('about.promiseHeading')}>
        <div className="container">
          <div className={styles.doorGrid}>
            <Link className={styles.door} to="/team"><Arch placeholder ratio="3/4" /><strong>{t('about.teamLinkTitle')}</strong><span>{t('about.teamLinkText')}</span></Link>
            <Link className={styles.door} to="/areas"><Arch placeholder ratio="3/4" /><strong>{t('about.areasLinkTitle')}</strong><span>{t('about.areasLinkText')}</span></Link>
            <Link className={styles.door} to="/careers"><Arch placeholder ratio="3/4" /><strong>{t('about.careersLinkTitle')}</strong><span>{t('about.careersLinkText')}</span></Link>
          </div>
        </div>
      </section>
      <CtaBand
        heading={t('about.ctaHeading')}
        bookLabel={t('about.ctaBook')}
        whatsappLabel={tc('actions.whatsapp')}
      />
    </>
  );
}
