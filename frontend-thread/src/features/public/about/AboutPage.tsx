import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CtaBand } from '../../../components/site/CtaBand';
import { PageHero } from '../../../components/site/PageHero';
import { Rings } from '../../../components/site/Rings';
import { Seo } from '../../../components/site/Seo';
import { Button } from '../../../components/ui/Button';
import { Reveal } from '../../../components/ui/Reveal';
import { RichText } from '../../../components/ui/RichText';
import { ApiError, apiClient } from '../../../lib/api/client';
import { useSiteSettings } from '../../../lib/queries/site';
import type { PublicPageContent } from './types';
import styles from './AboutPage.module.css';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

/**
 * One editable block (`about_story`, `about_credentials`). The API answers 404 while a page is
 * missing or not published. That is "nothing to show yet", not a failure, so it resolves to null
 * and the section stays quiet instead of telling visitors that something broke.
 */
function usePageBlock(key: string) {
  return useQuery({
    queryKey: ['public-page', key],
    queryFn: async (): Promise<PublicPageContent | null> => {
      try {
        return await apiClient.get<PublicPageContent>(`/public/pages/${key}`, {
          params: { lang: 'en' },
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

function BlockError({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert">
      <p>{message}</p>
      <ButtonGroup><Button variant="outline" onClick={onRetry}>
        {retryLabel}
      </Button></ButtonGroup>
    </div>
  );
}

export function AboutPage() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const { data: site } = useSiteSettings();
  const story = usePageBlock('about_story');
  const credentials = usePageBlock('about_credentials');
  const storyBody = story.data?.body?.trim() ?? '';
  const credentialsBody = credentials.data?.body?.trim() ?? '';
  const showStory = story.isError || storyBody.length > 0;
  const showCredentials = credentials.isError || credentialsBody.length > 0;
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
        photo={
          site.site?.hero_images?.about
            ? { src: site.site.hero_images.about, alt: t('about.title') }
            : undefined
        }
        breadcrumb={[{ label: tc('nav.home'), to: '/' }, { label: t('about.rule') }]}
      />
      {(showStory || showCredentials) && (
        <section className={styles.story}>
          <div
            className={`container ${showStory && showCredentials ? styles.storyGrid : styles.storySolo}`}
          >
            {showStory && (
              <Reveal>
                <h2>{t('about.storyHeading')}</h2>
                {story.isError ? (
                  <BlockError
                    message={t('about.error')}
                    retryLabel={tc('actions.retry')}
                    onRetry={() => void story.refetch()}
                  />
                ) : (
                  <RichText className={styles.rich} text={storyBody} />
                )}
              </Reveal>
            )}
            {showCredentials && (
              <Reveal index={1}>
                <aside className={styles.credentials} aria-labelledby="about-credentials">
                  <h2 id="about-credentials">{t('about.credentialsHeading')}</h2>
                  {credentials.isError ? (
                    <BlockError
                      message={t('about.error')}
                      retryLabel={tc('actions.retry')}
                      onRetry={() => void credentials.refetch()}
                    />
                  ) : (
                    <RichText className={styles.rich} text={credentialsBody} />
                  )}
                </aside>
              </Reveal>
            )}
          </div>
        </section>
      )}
      <section className={styles.promise}>
        <div className="container">
          <h2>{t('about.promiseHeading')}</h2>
          <Reveal>
            <Rings items={rings} label={t('about.promiseHeading')} />
          </Reveal>
        </div>
      </section>
      <section className={styles.team}>
        <div className={`container ${styles.teamInner}`}>
          <Reveal>
            <h2>{t('about.teamHeading')}</h2>
            <p>{t('about.teamLead')}</p>
          </Reveal>
          <Reveal index={1}>
            <Button href="/team" variant="outline">
              {t('about.teamCta')}
            </Button>
          </Reveal>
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
