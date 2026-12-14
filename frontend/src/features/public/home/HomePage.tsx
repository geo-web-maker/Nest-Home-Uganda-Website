import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AccentText } from '../../../components/ui/AccentText';
import { Button } from '../../../components/ui/Button';
import { Reveal } from '../../../components/ui/Reveal';
import { CtaBand } from '../../../components/site/CtaBand';
import { Rings } from '../../../components/site/Rings';
import { ServiceCard } from '../../../components/site/ServiceCard';
import { Steps } from '../../../components/site/Steps';
import { Strip } from '../../../components/site/Strip';
import { TeamCard } from '../../../components/site/TeamCard';
import { Seo } from '../../../components/site/Seo';
import { apiClient } from '../../../lib/api/client';
import { useServices } from '../../../lib/queries/services';
import { useSiteSettings } from '../../../lib/queries/site';
import { servicePhotoUrl } from '../services/servicePhotos';
import type { TeamMemberPublic } from '../team/types';
import type { HomeSettings, TestimonialPublic } from './types';
import { realText } from '../../../lib/siteText';
import styles from './HomePage.module.css';

export function HomePage() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const services = useServices();
  const { data: site } = useSiteSettings();
  const team = useQuery({
    queryKey: ['public', 'team'],
    queryFn: () => apiClient.get<TeamMemberPublic[]>('/public/team', { params: { lang: 'en' } }),
  });
  const settings = useQuery({
    queryKey: ['public', 'site-settings'],
    queryFn: () => apiClient.get<HomeSettings>('/public/site'),
  });
  const testimonials = useQuery({
    queryKey: ['public', 'testimonials'],
    enabled: settings.data?.home?.show_testimonials === true,
    queryFn: () =>
      apiClient.get<TestimonialPublic[]>('/public/testimonials', { params: { lang: 'en' } }),
  });
  const home = site.home;
  const adminPromise = (home?.promise ?? []).filter((item) => realText(item.title));
  const promise = (adminPromise.length === 3 ? adminPromise : [0, 1, 2].map((index) => ({
    title: t(`home.promise.${index}.title`),
    text: t(`home.promise.${index}.text`),
  }))).map((item, index) => ({ id: String(index), title: item.title ?? '', text: item.text ?? '' }));
  const steps = [0, 1, 2].map((index) => ({
    id: String(index),
    number: `0${index + 1}`,
    title: t(`home.steps.${index}.title`),
    text: t(`home.steps.${index}.text`),
  }));
  const adminArches = (home?.arches ?? []).filter((item) => realText(item.title));
  const arches = (adminArches.length === 3 ? adminArches : [0, 1, 2].map((index) => ({
    title: t(`home.arches.${index}.title`),
    caption: t(`home.arches.${index}.caption`),
  }))).map((item) => ({ title: item.title ?? '', caption: item.caption ?? '' }));
  return (
    <>
      <Seo title={realText(settings.data?.seo?.home_title) ?? t('home.seoTitle')} description={realText(settings.data?.seo?.home_description) ?? t('home.seoDescription')} path="/" 
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Bloomwell Home Care Uganda",
          url: "https://bhcug.com",
          email: "info@bhcug.com",
          telephone: "+256787499988",
          logo: "https://bhcug.com/brand/bloomwell-logo.svg",
        }} />
      <section className={styles.hero} style={home?.hero_image_url ? { backgroundImage: `linear-gradient(90deg, rgba(11,46,42,.96) 0%, rgba(11,46,42,.72) 48%, rgba(11,46,42,.22) 100%), url(${home.hero_image_url})` } : undefined}>
        <div className={`container ${styles.heroInner}`}>
          <div className={styles.heroCopy}>
            <p className={styles.rule}>{t('home.rule')}</p>
            <h1>
              {home?.headline || `${t('home.heroBefore')} ${t('home.heroAccent')} ${t('home.heroAfter')}`}
            </h1>
            <p className={styles.lead}>{home?.lead || t('home.lead')}</p>
            <div className={styles.actions}>
              <Button href="/contact">{home?.btn1 || t('home.primaryAction')}</Button>
              <Button href="/services" variant="outline">
                {home?.btn2 || t('home.secondaryAction')}
              </Button>
            </div>
          </div>
          <div className={styles.arches} aria-label={t('home.archesLabel')}>
            {arches.map((arch, index) => (
              <div key={arch.title} className={`${styles.archCard} ${styles[`arch${index + 1}`]}`}>
                <span>{arch.title}</span>
                <small>{arch.caption}</small>
              </div>
            ))}
          </div>
        </div>
      </section>
      <Strip
        text={realText(settings.data?.business?.location_strip) ?? realText(settings.data?.home?.location_strip) ?? t('home.strip')}
        label={t('home.stripLabel')}
      />
      <section className={styles.services}>
        <div className="container">
          <p className={styles.rule}>{t('home.servicesRule')}</p>
          <h2>
            {t('home.servicesTitleBefore')} <AccentText>{t('home.servicesTitleAccent')}</AccentText>{' '}
            {t('home.servicesTitleAfter')}
          </h2>
          {services.isError ? (
            <p role="alert">{t('services.error')}</p>
          ) : services.data?.length ? (
            <ul className={styles.serviceGrid}>
              {services.data.map((service, index) => (
                <Reveal as="li" index={index % 4} key={service.id}>
                  <ServiceCard service={service} photoUrl={servicePhotoUrl(service)} />
                </Reveal>
              ))}
            </ul>
          ) : (
            <p aria-busy="true">{t('services.loading')}</p>
          )}
          <div className={styles.center}>
            <Button href="/services" variant="outline">
              {t('home.allServices')}
            </Button>
          </div>
        </div>
      </section>
      <section className={styles.promise}>
        <div className="container">
          <p className={styles.rule}>{t('home.promiseRule')}</p>
          <h2>
            {t('home.promiseTitleBefore')} <AccentText>{t('home.promiseTitleAccent')}</AccentText>
          </h2>
          <Reveal>
            <Rings items={promise} label={t('home.promiseRule')} />
          </Reveal>
        </div>
      </section>
      <section className={styles.how}>
        <div className="container">
          <p className={styles.rule}>{t('home.stepsRule')}</p>
          <h2>
            {t('home.stepsTitleBefore')} <AccentText>{t('home.stepsTitleAccent')}</AccentText>
          </h2>
          <Reveal>
            <Steps items={steps} label={t('home.stepsRule')} />
          </Reveal>
        </div>
      </section>
      {settings.data?.home?.show_testimonials === true && testimonials.data?.length ? (
        <section className={styles.testimonials}>
          <div className="container">
            <p className={styles.rule}>{t('home.testimonialsRule')}</p>
            <h2>{t('home.testimonialsTitle')}</h2>
            <ul className={styles.testimonialGrid}>
              {testimonials.data.slice(0, 3).map((item, index) => (
                <Reveal as="li" index={index} key={item.id}>
                  <blockquote>{item.quote}</blockquote>
                  <p>
                    {item.first_name}, {item.area}
                  </p>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
      {settings.data?.home?.show_team !== false && team.data?.length ? (
        <section className={styles.team}>
          <div className="container">
            <p className={styles.rule}>{t('home.teamRule')}</p>
            <h2>
              {t('home.teamTitleBefore')} <AccentText>{t('home.teamTitleAccent')}</AccentText>
            </h2>
            <ul className={styles.teamGrid}>
              {team.data.slice(0, 4).map((member, index) => (
                <Reveal as="li" index={index} key={member.id}>
                  <TeamCard
                    name={member.name}
                    role={[member.role, member.qualification].filter(Boolean).join(' · ')}
                    placeholderLabel={t('team.photoPlaceholder')}
                  />
                </Reveal>
              ))}
            </ul>
            <div className={styles.center}>
              <Button href="/team" variant="outline">
                {t('home.meetTeam')}
              </Button>
            </div>
          </div>
        </section>
      ) : null}
      <CtaBand
        heading={t('home.ctaHeading')}
        bookLabel={t('home.ctaBook')}
        whatsappLabel={tc('actions.whatsapp')}
      />
    </>
  );
}
