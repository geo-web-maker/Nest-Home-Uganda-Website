import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CtaBand } from '../../../components/site/CtaBand';
import { PageHero } from '../../../components/site/PageHero';
import { Seo } from '../../../components/site/Seo';
import { TeamCard } from '../../../components/site/TeamCard';
import { Button } from '../../../components/ui/Button';
import { apiClient } from '../../../lib/api/client';
import type { TeamMemberPublic } from './types';
import { Reveal } from '../../../components/ui/Reveal';
import { TeamDetails } from './TeamDetails';
import { teamPhotoUrl } from './teamPhoto';
import styles from './TeamPage.module.css';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

export function TeamPage() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const team = useQuery({
    queryKey: ['public', 'team'],
    queryFn: () => apiClient.get<TeamMemberPublic[]>('/public/team', { params: { lang: 'en' } }),
  });
  const [open, setOpen] = useState<TeamMemberPublic | null>(null);
  return (
    <>
      <Seo title={t('team.seoTitle')} description={t('team.seoDescription')} path="/team" />
      <PageHero
        rule={t('team.rule')}
        title={t('team.title')}
        lead={t('team.lead')}
        breadcrumb={[{ label: tc('nav.home'), to: '/' }, { label: t('team.rule') }]}
      />
      <section className={styles.section}>
        <div className="container">
          <h2 className={styles.srOnly}>{t('team.listLabel')}</h2>
          {team.isError ? (
            <div className={styles.state} role="alert">
              <p>{t('team.error')}</p>
              <ButtonGroup flush><Button variant="outline" onClick={() => void team.refetch()}>
                {tc('actions.retry')}
              </Button></ButtonGroup>
            </div>
          ) : team.data ? (
            team.data.length ? (
              <ul className={styles.grid}>
                {team.data.map((member, index) => (
                  <Reveal as="li" index={index % 4} key={member.id}>
                    <TeamCard
                      name={member.name}
                      role={[member.role, member.qualification].filter(Boolean).join(' · ')}
                      photoUrl={teamPhotoUrl(member.photo_media_id)}
                      placeholderLabel={t('team.photoPlaceholder')}
                    />
                    <button type="button" className={styles.more} onClick={() => setOpen(member)}
                      aria-label={`${t('team.viewDetails')}: ${member.name}`}>
                      <span>{t('team.viewDetails')}</span>
                    </button>
                  </Reveal>
                ))}
              </ul>
            ) : (
              <p>{t('team.empty')}</p>
            )
          ) : (
            <p aria-busy="true">{t('team.loading')}</p>
          )}
        </div>
      </section>
      {open && <TeamDetails member={open} closeLabel={t('team.closeDetails')} onClose={() => setOpen(null)} />}
      <CtaBand
        heading={t('team.ctaHeading')}
        bookLabel={t('team.ctaBook')}
        whatsappLabel={tc('actions.whatsapp')}
      />
    </>
  );
}
