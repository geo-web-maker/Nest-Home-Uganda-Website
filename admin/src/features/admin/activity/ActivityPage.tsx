import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, type DataColumn } from '../../../components/admin/DataTable';
import { FilterBar } from '../../../components/admin/FilterBar';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Pagination } from '../../../components/admin/Pagination';
import { Field } from '@shared/components/ui/Field';
import { Button } from '@shared/components/ui/Button';
import { apiClient } from '@shared/lib/api/client';
import { TotpGate } from '@shared/components/security/TotpGate';
import type { ActivityItem, ActivityPage } from './types';
import styles from './ActivityPage.module.css';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Kampala',
});
function ActivityPageContent() {
  const { t } = useTranslation('admin');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const activity = useQuery({
    queryKey: ['admin', 'activity', { from, to, page }],
    queryFn: () =>
      apiClient.get<ActivityPage>('/admin/activity', {
        params: { from: from || undefined, to: to || undefined, page, page_size: 25 },
      }),
  });
  const columns: DataColumn<ActivityItem>[] = [
    {
      key: 'at',
      header: t('activity.columns.when'),
      cell: (item) => dateFormat.format(new Date(item.at)),
    },
    {
      key: 'user',
      header: t('activity.columns.user'),
      cell: (item) => item.user_name || t('activity.system'),
    },
    { key: 'action', header: t('activity.columns.action'), cell: (item) => item.action },
    {
      key: 'item',
      header: t('activity.columns.item'),
      cell: (item) => [item.item_type, item.item_label].filter(Boolean).join(': '),
    },
  ];
  return (
    <>
      <PageHeader title={t('nav.activity')} />
      <div data-guide="admin.list">
      <div data-guide="admin.record">
      <FilterBar
        label={t('activity.filtersLabel')}
        onSubmit={() => setPage(1)}
        actions={<Button type="submit" data-guide="admin.action">{t('activity.apply')}</Button>}
      >
        <Field
          label={t('activity.from')}
          type="date"
          value={from}
          max={to || undefined}
          onChange={(event) => {
            setFrom(event.target.value);
            setPage(1);
          }}
        />
        <Field
          label={t('activity.to')}
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => {
            setTo(event.target.value);
            setPage(1);
          }}
        />
      </FilterBar>
      </div>
      </div>
      {activity.isError ? (
        <div className={styles.error} role="alert">
          <p>{t('activity.error')}</p>
          <ButtonGroup flush><Button variant="outline" onClick={() => void activity.refetch()}>
            {t('common.retry')}
          </Button></ButtonGroup>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={activity.data?.items ?? []}
            getRowKey={(item) => item.id}
            guideList
            guideRecordKey="DEMO-ACTIVITY-001"
            loading={activity.isFetching}
            labels={{
              caption: t('activity.table.caption'),
              loading: t('activity.table.loading'),
              empty: t('activity.table.empty'),
            }}
          />
          <Pagination
            page={page}
            pageSize={activity.data?.page_size ?? 25}
            total={activity.data?.total ?? 0}
            onChange={setPage}
            labels={{
              nav: t('activity.pagination.nav'),
              previous: t('activity.pagination.previous'),
              next: t('activity.pagination.next'),
              summary: (start, end, total) =>
                t('activity.pagination.summary', { from: start, to: end, total }),
            }}
          />
        </>
      )}
    </>
  );
}

export function ActivityPage() {
  return <TotpGate><ActivityPageContent /></TotpGate>;
}
