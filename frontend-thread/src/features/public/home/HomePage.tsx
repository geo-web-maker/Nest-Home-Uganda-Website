import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/ui/Button';
import { Reveal } from '../../../components/ui/Reveal';
import { CtaBand } from '../../../components/site/CtaBand';
import { Strip } from '../../../components/site/Strip';
import { Seo } from '../../../components/site/Seo';
import {
  Arch,
  FillWords,
  Hang,
  Rail,
  RailCard,
  ShapeField,
  Story,
  Tape,
} from '../../../components/thread/ThreadParts';
import { apiClient } from '../../../lib/api/client';
import { normaliseUgPhone } from '../../../lib/phone';
import { useServices } from '../../../lib/queries/services';
import { DEFAULT_SITE, useSiteSettings } from '../../../lib/queries/site';
import { servicePhotoUrl } from '../services/servicePhotos';
import type { TeamMemberPublic } from '../team/types';
import type { HomeSettings, TestimonialPublic } from './types';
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
  const phone = (site.business ?? DEFAULT_SITE.business).phone;
  const telHref = `tel:${normaliseUgPhone(phone) ?? phone.replace(/\s/g, '')}`;
  const promise = [0, 1, 2].map((index) => ({
    word: t(`home.promise.${index}.title`),
    text: t(`home.promise.${index}.text`),
  }));
  const steps = [0, 1, 2].map((index) => ({
    title: t(`home.steps.${index}.title`),
    text: t(`home.steps.${index}.text`),
  }));
  // Who we care for: each arch opens the matching service (by number), or the service list.
  const who = [
    { number: 1, photo: '/images/services/service-0-elderly.jpg' },
    { number: 2, photo: '/images/services/service-1-postnatal.jpg' },
    { number: 8, photo: '/images/services/service-2-wound-care.jpg' },
  ].map(({ number, photo }, index) => {
    const slug = services.data?.find((service) => service.number === number)?.slug;
    return {
      title: t(`home.arches.${index}.title`),
      caption: t(`home.arches.${index}.caption`),
      href: slug ? `/services/${slug}` : '/services',
      photo,
    };
  });
  const tones = ['f', 's', 'l', 'w'] as const;
  const servicesHead = (
    <div className={styles.sectionIntro}>
      <p className={styles.rule}>{t('home.servicesRule')}</p>
      <h2>
        {t('home.servicesTitleBefore')} <em>{t('home.servicesTitleAccent')}</em>{' '}
        {t('home.servicesTitleAfter')}
      </h2>
      <p>{t('home.lead')}</p>
    </div>
  );
  return (
    <>
      <Seo title={t('home.seoTitle')} description={t('home.seoDescription')} path="/" 
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Bloomwell Home Care Uganda",
          url: "https://bhcug.com",
          email: "info@bhcug.com",
          telephone: "+256787499988",
          logo: "https://bhcug.com/brand/bloomwell-logo.svg",
        }} />
      <section
        className={`${styles.hero} on-hero`}
        style={home?.hero_image_url ? { backgroundImage: `linear-gradient(90deg, rgba(11,46,42,.96) 0%, rgba(11,46,42,.72) 48%, rgba(11,46,42,.22) 100%), url(${home.hero_image_url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
      >
        {!home?.hero_image_url && <ShapeField variant="hero" />}
        <div className={`container ${styles.heroInner}`}>
          <p className={styles.rule}>{t('home.rule')}</p>
          {home?.headline ? (
            <h1>{home.headline}</h1>
          ) : (
            <h1>
              {t('home.heroBefore')} <span className={styles.heroAccent}>{t('home.heroAccent')}</span>{' '}
              {t('home.heroAfter')}
            </h1>
          )}
          <p className={styles.lead}>{home?.lead || t('home.lead')}</p>
          <div className={styles.actions}>
            <Button href="/contact">{home?.btn1 || t('home.primaryAction')}</Button>
            <Button href="/services" variant="outline">
              {home?.btn2 || t('home.secondaryAction')}
            </Button>
          </div>
          <a href="#care" className={styles.scrollCue}>
            <span aria-hidden="true">↓</span> {t('thread.scrollToExplore')}
          </a>
        </div>
      </section>
      <Tape items={services.data?.map((service) => service.name) ?? []} />
      <Strip
        text={settings.data?.home?.location_strip ?? t('home.strip')}
        label={t('home.stripLabel')}
      />
      <section id="care" className={styles.railSection}>
        {services.data?.length ? (
          <Rail
            head={servicesHead}
            label={t('services.listLabel')}
            previousLabel={t('thread.previousServices')}
            nextLabel={t('thread.nextServices')}
          >
            {services.data.map((service, index) => (
              <RailCard
                key={service.id}
                number={service.number}
                title={service.name}
                summary={service.summary ?? ''}
                href={`/services/${service.slug}`}
                photo={servicePhotoUrl(service)}
                tone={tones[index % tones.length]}
              />
            ))}
          </Rail>
        ) : (
          <div className="container">
            {servicesHead}
            {services.isError ? (
              <p role="alert">{t('services.error')}</p>
            ) : (
              <p aria-busy="true">{t('services.loading')}</p>
            )}
          </div>
        )}
        <div className="container">
          <Button href="/services" variant="outline">
            {t('home.allServices')}
          </Button>
        </div>
      </section>
      <section className={styles.hangSection}>
        <div className="container">
          <div className={styles.sectionIntro}>
            <p className={styles.rule}>{t('thread.hangRule')}</p>
            <h2>{t('thread.hangHeading')}</h2>
          </div>
          <Hang items={who} label={t('thread.hangLabel')} />
        </div>
      </section>
      <Story
        steps={steps}
        phone={phone}
        telHref={telHref}
        planItems={steps.map((step) => step.title)}
        photo="/images/services/service-0-elderly.jpg"
        heading={t('thread.storyHeading')}
        callLabel={t('home.ctaBook')}
        callSay={t('thread.firstCall')}
        callSame={t('thread.talkToTeam')}
        caption={t('thread.homeVisit')}
      />
      <section className={styles.promiseSection}>
        <div className="container">
          <p className={styles.rule}>{t('home.promiseRule')}</p>
          <h2>
            {t('home.promiseTitleBefore')} <em>{t('home.promiseTitleAccent')}</em>
          </h2>
          <FillWords items={promise} />
        </div>
      </section>
      {settings.data?.home?.show_team !== false && team.data?.length ? (
        <section className={styles.teamSection}>
          <div className="container">
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.rule}>{t('home.teamRule')}</p>
                <h2>
                  {t('home.teamTitleBefore')} <em>{t('home.teamTitleAccent')}</em>
                </h2>
              </div>
              <Button href="/team" variant="outline">
                {t('home.meetTeam')}
              </Button>
            </div>
            <ul className={styles.teamGrid}>
              {team.data.slice(0, 4).map((member, index) => (
                <Reveal as="li" index={index} key={member.id} className={styles.teamDoor}>
                  <Arch className={styles.arch} />
                  <h3>{member.name}</h3>
                  <p>{[member.role, member.qualification].filter(Boolean).join(', ')}</p>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
      {settings.data?.home?.show_testimonials === true && testimonials.data?.length ? (
        <section className={`${styles.testimonials} on-strong`}>
          <div className="container">
            <p className={styles.rule}>{t('home.testimonialsRule')}</p>
            <h2>{t('home.testimonialsTitle')}</h2>
            <div className={styles.quoteGrid}>
              {testimonials.data.slice(0, 3).map((item, index) => (
                <Reveal index={index} key={item.id}>
                  <blockquote>
                    <span aria-hidden="true">“</span>
                    <p>{item.quote}</p>
                    <footer>
                      {item.first_name}, {item.area}
                    </footer>
                  </blockquote>
                </Reveal>
              ))}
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
