import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
import { realText } from '../../../lib/siteText';
import { RichText } from '../../../components/ui/RichText';
import styles from './AboutPage.module.css';
import { ButtonGroup } from '../../../components/dialogs/ButtonGroup';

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
  const mission = realText(site.about?.mission);
  const vision = realText(site.about?.vision);
  const values = (site.about?.values ?? []).filter((item) => realText(item.title) || realText(item.text));
  const showPurpose = Boolean(mission || vision || values.length);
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
                <ButtonGroup><Button variant="outline" onClick={() => void story.refetch()}>
                  {tc('actions.retry')}
                </Button></ButtonGroup>
              </div>
            ) : storyParagraphs.length ? (
              <RichText text={story.data?.body ?? ''} />
            ) : (
              <>
                <MapPlaceholder label={t('about.teamPhotoPlaceholder')} />
                <p>{t('about.clientToSupply')}</p>
              </>
            )}
          </Reveal>
          <Reveal index={1}>
            <div className={styles.teamLink}>
              <h3>{t('about.teamHeading')}</h3>
              <p>{t('about.teamLead')}</p>
              <ButtonGroup><Button href="/team" variant="outline">{t('about.teamCta')}</Button></ButtonGroup>
            </div>
          </Reveal>
        </div>
      </section>
      {showPurpose ? (
        <section className={styles.purpose} aria-labelledby="about-purpose">
          <div className="container">
            <h2 id="about-purpose" className={styles.srOnly}>{t('about.purposeHeading')}</h2>
            <div className={styles.purposeGrid}>
              {mission ? (
                <Reveal>
                  <h3>{t('about.missionHeading')}</h3>
                  <p>{mission}</p>
                </Reveal>
              ) : null}
              {vision ? (
                <Reveal index={1}>
                  <h3>{t('about.visionHeading')}</h3>
                  <p>{vision}</p>
                </Reveal>
              ) : null}
            </div>
            {values.length ? (
              <Reveal index={2}>
                <h3>{t('about.valuesHeading')}</h3>
                <ul className={styles.values}>
                  {values.map((item, index) => (
                    <li key={`${index}-${item.title}`}>
                      <strong>{item.title}</strong>
                      {item.text ? <span>{item.text}</span> : null}
                    </li>
                  ))}
                </ul>
              </Reveal>
            ) : null}
          </div>
        </section>
      ) : null}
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
              <ButtonGroup><Button variant="outline" onClick={() => void credentials.refetch()}>
                {tc('actions.retry')}
              </Button></ButtonGroup>
            </div>
          ) : credentialParagraphs.length ? (
            <RichText text={credentials.data?.body ?? ''} />
          ) : <p>{t('about.clientToSupply')}</p>}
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
