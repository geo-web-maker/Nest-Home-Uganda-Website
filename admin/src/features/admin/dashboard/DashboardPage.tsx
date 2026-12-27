import { Notice } from '@shared/components/dialogs/Notice';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Badge } from '@shared/components/ui/Badge';
import { Button } from '@shared/components/ui/Button';
import { apiClient } from '@shared/lib/api/client';
import type { DashboardData } from './types';
import styles from './DashboardPage.module.css';
import { friendlyError } from '../../../admin-native/connection';
import { LoadingNote } from '../../../components/admin/LoadingNote';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

function Breakdown({ title, rows }: { title: string; rows: Array<{ label: string; count: number }> }) {
  const largest = Math.max(1, ...rows.map((row) => row.count));
  return (
    <>
      <h2>{title}</h2>
      {rows.length ? (
        <ul className={styles.chart} aria-label={title}>
          {rows.map((row) => (
            <li key={row.label} className={styles.wideRow}>
              <span>{row.label}</span>
              <span className={styles.track}>
                <span className={styles.bar} style={{ width: `${(row.count / largest) * 100}%` }} />
              </span>
              <strong>{row.count}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing to show yet.</p>
      )}
    </>
  );
}

export function DashboardPage() {
  const { t } = useTranslation('admin');
  const data = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => apiClient.get<DashboardData>('/admin/dashboard'),
  });
  const stats = data.data?.stats;
  const cards = stats
    ? [
        { key: 'newEnquiries', value: stats.new_enquiries_this_week },
        {
          key: 'unanswered',
          value: stats.unanswered_over_reminder_minutes,
          detail: t('dashboard.overMinutes', { minutes: stats.reminder_minutes }),
        },
        { key: 'applications', value: stats.applications_waiting },
        { key: 'careStarted', value: stats.care_started_this_month },
      ]
    : [];
  const maximum = Math.max(1, ...(data.data?.enquiries_per_day.map((item) => item.count) ?? []));
  return (
    <>
      <PageHeader
        title={t('nav.dashboard')}
        actions={<Button href="/enquiries" data-guide="admin.action">{t('dashboard.viewEnquiries')}</Button>}
      />
      {data.isError && !data.data ? (
        <Notice tone="error">
          <p>{t('dashboard.error')} {friendlyError(data.error, '')}</p>
          <ButtonGroup flush><Button variant="outline" onClick={() => void data.refetch()}>
            {t('common.retry')}
          </Button></ButtonGroup>
        </Notice>
      ) : !data.data ? (
        <LoadingNote>{t('dashboard.loading')}</LoadingNote>
      ) : (
        <>
          {data.dataUpdatedAt ? (
            <p className={styles.updated} role="status">
              {data.isError ? `${friendlyError(data.error, '')} ` : ''}Last updated {new Date(data.dataUpdatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.
            </p>
          ) : null}
          <section className={styles.stats} data-guide="admin.list" aria-label={t('dashboard.statsLabel')}>
            {cards.map((card) => (
              <article className={styles.stat} key={card.key}>
                <p>{t(`dashboard.stats.${card.key}`)}</p>
                <strong>{card.value}</strong>
                {'detail' in card && card.detail ? <span>{card.detail}</span> : null}
              </article>
            ))}
          </section>
          <div className={styles.columns}>
            <section className={styles.panel}>
              <h2>{t('dashboard.perDay')}</h2>
              <ul className={styles.chart} aria-label={t('dashboard.perDay')}>
                {data.data.enquiries_per_day.map((item) => (
                  <li key={item.date}>
                    <span>{item.date}</span>
                    <span className={styles.track}>
                      <span
                        className={styles.bar}
                        style={{ width: `${(item.count / maximum) * 100}%` }}
                      />
                    </span>
                    <strong>{item.count}</strong>
                  </li>
                ))}
              </ul>
              {data.data.enquiries_by_status ? (
                <div className={styles.extra}>
                  <Breakdown
                    title="Enquiry pipeline"
                    rows={data.data.enquiries_by_status.map((row) => ({ ...row, label: t(`enquiries.statuses.${row.label}`) }))}
                  />
                  <Breakdown title="Services, last 30 days" rows={data.data.top_services ?? []} />
                  <Breakdown title="Areas, last 30 days" rows={data.data.top_areas ?? []} />
                </div>
              ) : null}
            </section>
            <section className={styles.panel} data-guide="admin.record">
              <h2>{t('dashboard.needsReply')}</h2>
              {data.data.needs_reply.length ? (
                <ul className={styles.list}>
                  {data.data.needs_reply.map((item) => (
                    <li key={item.id}>
                      <Link to={`/enquiries/${item.id}`}>
                        <strong>{item.name}</strong>
                        <span>
                          {item.service} · {item.area}
                        </span>
                      </Link>
                      <Badge tone="new">{t('enquiries.statuses.new')}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t('dashboard.noneNeedReply')}</p>
              )}
              <h2>{t('dashboard.waitingApplications')}</h2>
              {data.data.applications_waiting_by_job.length ? (
                <ul className={styles.list}>
                  {data.data.applications_waiting_by_job.map((item) => (
                    <li key={item.job_id}>
                      <span>{item.job_title}</span>
                      <Badge>{t('dashboard.reviewCount', { count: item.count })}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t('dashboard.noneWaiting')}</p>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
