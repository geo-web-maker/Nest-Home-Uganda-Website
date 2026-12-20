import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CtaBand } from '../../../components/site/CtaBand';
import { MapPlaceholder } from '../../../components/site/MapPlaceholder';
import { PageHero } from '../../../components/site/PageHero';
import { Seo } from '../../../components/site/Seo';
import { Button } from '../../../components/ui/Button';
import { apiClient } from '../../../lib/api/client';
import type { AreaPublic } from './types';
import { Reveal } from '../../../components/ui/Reveal';
import styles from './AreasPage.module.css';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

export function AreasPage() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const areas = useQuery({
    queryKey: ['public', 'areas'],
    queryFn: () => apiClient.get<AreaPublic[]>('/public/areas', { params: { lang: 'en' } }),
  });
  return (
    <>
      <Seo title={t('areas.seoTitle')} description={t('areas.seoDescription')} path="/areas" />
      <PageHero
        rule={t('areas.rule')}
        title={t('areas.title')}
        lead={t('areas.lead')}
        breadcrumb={[{ label: tc('nav.home'), to: '/' }, { label: t('areas.rule') }]}
      />
      <section className={styles.section}>
        <div className={`container ${styles.cols}`}>
          <div>
          <h2>{t('areas.neighbourhoodsHeading')}</h2>
          {areas.isError ? (
            <div role="alert">
              <p>{t('areas.error')}</p>
              <ButtonGroup><Button variant="outline" onClick={() => void areas.refetch()}>
                {tc('actions.retry')}
              </Button></ButtonGroup>
            </div>
          ) : areas.data ? (
            areas.data.length ? (
              <ul className={styles.chips}>
                {areas.data.map((area, index) => (
                  <Reveal as="li" index={index % 6} key={area.id} className={styles.chip}>
                    {area.name}
                  </Reveal>
                ))}
              </ul>
            ) : (
              <p>{t('areas.empty')}</p>
            )
          ) : (
            <p aria-busy="true">{t('areas.loading')}</p>
          )}
          <p className={styles.note}>{t('areas.notListed')}</p>
          </div>
          <Reveal className={styles.map}>
            <MapPlaceholder label={t('areas.mapLabel')} description={t('areas.mapDescription')} />
          </Reveal>
        </div>
      </section>
      <CtaBand
        heading={t('areas.ctaHeading')}
        bookLabel={t('areas.ctaBook')}
        whatsappLabel={tc('actions.whatsapp')}
      />
    </>
  );
}
