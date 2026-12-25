import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { DataTable, type DataColumn } from '../../../components/admin/DataTable';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Pagination } from '../../../components/admin/Pagination';
import { SearchBar } from '../../../components/admin/SearchBar';
import { Badge, type BadgeTone } from '@shared/components/ui/Badge';
import { Button } from '@shared/components/ui/Button';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import styles from './Feedback.module.css';
import type { FormListItem, FormStatus } from './types';
import { FORMS_PAGE_SIZE, useForms } from './useFeedback';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

const TONES: Record<FormStatus, BadgeTone> = { draft: 'new', open: 'default', closed: 'muted' };

const updatedFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeZone: 'Africa/Kampala',
});

/** Feedback forms list. Needs `feedback:read`; creating a form needs `feedback:write`. */
export function FeedbackListPage() {
  const { t } = useTranslation('admin');
  const { user } = useAuth();
  const canWrite = hasScopes(user, ['feedback:write']);
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const pageParam = Number(params.get('page'));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;
  const forms = useForms(q, page);

  const update = (patch: { q?: string; page?: number }) => {
    const next = new URLSearchParams(params);
    if (patch.q !== undefined) {
      if (patch.q) next.set('q', patch.q);
      else next.delete('q');
      next.delete('page');
    }
    if (patch.page !== undefined) {
      if (patch.page > 1) next.set('page', String(patch.page));
      else next.delete('page');
    }
    setParams(next);
  };

  const columns: DataColumn<FormListItem>[] = [
    { key: 'title', header: t('feedback.columns.title'), cell: (row) => row.title },
    {
      key: 'status',
      header: t('feedback.columns.status'),
      cell: (row) => <Badge tone={TONES[row.status]}>{t(`feedback.statuses.${row.status}`)}</Badge>,
    },
    { key: 'questions', header: t('feedback.columns.questions'), cell: (row) => row.question_count },
    { key: 'responses', header: t('feedback.columns.responses'), cell: (row) => row.response_count },
    {
      key: 'updated',
      header: t('feedback.columns.updated'),
      cell: (row) => { const date = new Date(row.updated_at); return Number.isNaN(date.getTime()) ? '—' : updatedFormat.format(date); },
    },
  ];
  const data = forms.data;

  return (
    <>
      <PageHeader
        title={t('feedback.title')}
        subtitle={t('feedback.subtitle')}
        actions={
          canWrite ? (
            <Button href="/feedback/new" size="control" data-guide="admin.action">
              {t('feedback.newForm')}
            </Button>
          ) : undefined
        }
      />
      <SearchBar
        label={t('feedback.search')}
        searchLabel={t('feedback.search')}
        placeholder={t('feedback.searchPlaceholder')}
        buttonLabel={t('feedback.searchButton')}
        value={q}
        onSearch={(value) => update({ q: value })}
      />
      {forms.isError && !data ? (
        <div className={styles.error} role="alert">
          <p>{t('feedback.error')}</p>
          <ButtonGroup flush><Button type="button" variant="outline" onClick={() => void forms.refetch()}>
            {t('feedback.retry')}
          </Button></ButtonGroup>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data?.items ?? []}
            getRowKey={(row) => row.id}
            guideList
            guideRecordKey="DEMO-FEEDBACK-001"
            getRowHref={(row) => `/feedback/${row.id}`}
            loading={forms.isFetching}
            labels={{
              caption: t('feedback.table.caption'),
              loading: t('feedback.table.loading'),
              empty: t('feedback.table.empty'),
            }}
          />
          <Pagination
            page={page}
            pageSize={data?.page_size ?? FORMS_PAGE_SIZE}
            total={data?.total ?? 0}
            onChange={(next) => update({ page: next })}
            labels={{
              nav: t('feedback.pagination.nav'),
              previous: t('feedback.pagination.previous'),
              next: t('feedback.pagination.next'),
              summary: (from, to, total) => t('feedback.pagination.summary', { from, to, total }),
            }}
          />
        </>
      )}
    </>
  );
}
