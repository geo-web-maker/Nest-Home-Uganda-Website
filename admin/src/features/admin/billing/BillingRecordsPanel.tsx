import { useTranslation } from 'react-i18next';
import { FilterTabs } from '../../../components/admin/FilterTabs';
import { FilterBar } from '../../../components/admin/FilterBar';
import { MoreActions } from '../../../components/admin/MoreActions';
import { Pagination } from '../../../components/admin/Pagination';
import { DataTable } from '../../../components/admin/DataTable';
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { Field } from '@shared/components/ui/Field';
import type { Invoice, Payment } from './billingTypes';
import type { DocKind, DocRef } from './downloadOptions';
import styles from './BillingPage.module.css';

type BillingRecordsPanelProps = {
  receiptsView: boolean;
  status: string;
  onStatusChange: (value: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  fromDate: string;
  onFromDateChange: (value: string) => void;
  toDate: string;
  onToDateChange: (value: string) => void;
  includeTest: boolean;
  onIncludeTestChange: (value: boolean) => void;
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (value: number) => void;
  loading: boolean;
  rows: Invoice[];
  receiptRows: Payment[];
  canWrite: boolean;
  canVoid: boolean;
  onDownload: (kind: DocKind, doc: DocRef) => void;
  onEmail: (path: string) => void;
  onVoidReceipt: (payment: Payment) => void;
  onDeleteRecord: (kind: DocKind, doc: DocRef) => void;
};

const formatAmount = (value?: number | null) => `UGX ${(Number.isFinite(value) ? Number(value) : 0).toLocaleString('en-UG')}`;

/** Invoice and receipt list screens. Query state and mutations remain in BillingPage. */
export function BillingRecordsPanel({
  receiptsView,
  status,
  onStatusChange,
  search,
  onSearchChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  includeTest,
  onIncludeTestChange,
  page,
  pageSize,
  totalCount,
  onPageChange,
  loading,
  rows,
  receiptRows,
  canWrite,
  canVoid,
  onDownload,
  onEmail,
  onVoidReceipt,
  onDeleteRecord,
}: BillingRecordsPanelProps) {
  const { t } = useTranslation('admin');

  return (
    <>
      <FilterTabs
        tabs={
          receiptsView
            ? [
                { value: '', label: t('billing.all') },
                { value: 'valid', label: t('billing.statuses.valid') },
                { value: 'void', label: t('billing.statuses.void') },
              ]
            : [
                { value: '', label: t('billing.all') },
                ...['draft', 'issued', 'part_paid', 'paid', 'void'].map((value) => ({
                  value,
                  label: t(`billing.statuses.${value}`),
                })),
              ]
        }
        value={status}
        onChange={onStatusChange}
        label={t('billing.status')}
        controls="billing-record-list"
      />
      <FilterBar
        label={t('billing.filterLabel')}
        role="search"
        onSubmit={() => onPageChange(1)}
        actions={
          <Button type="submit" variant="outline">
            {t('billing.refresh')}
          </Button>
        }
      >
        <Field label={t('billing.search')} value={search} onChange={(event) => onSearchChange(event.target.value)} />
        <Field
          label={t('billing.fromDate')}
          type="date"
          value={fromDate}
          onChange={(event) => onFromDateChange(event.target.value)}
        />
        <Field
          label={t('billing.toDate')}
          type="date"
          value={toDate}
          onChange={(event) => onToDateChange(event.target.value)}
        />
        <Checkbox
          className={styles.practiceFilter}
          checked={includeTest}
          onChange={(event) => onIncludeTestChange(event.target.checked)}
          label={t('billing.includePractice')}
        />
      </FilterBar>

      <div className={styles.list}>
        {receiptsView ? (
          <DataTable<Payment>
            columns={[
              { key: 'reference', header: t('billing.reference'), cell: (row) => row.reference },
              { key: 'invoice', header: t('billing.invoice'), cell: (row) => row.invoice_reference },
              { key: 'date', header: t('billing.date'), cell: (row) => row.paid_on },
              { key: 'amount', header: t('billing.amount'), cell: (row) => formatAmount(row.amount_ugx) },
              { key: 'balance', header: t('billing.balance'), cell: (row) => formatAmount(row.balance_after_ugx) },
              { key: 'status', header: t('billing.status'), cell: (row) => t(`billing.statuses.${row.status}`) },
              {
                key: 'actions',
                header: t('billing.actions'),
                cell: (row) => (
                  <div className={styles.actions}>
                    <Button variant="outline" size="compact" data-guide={row.id === 'DEMO-RECEIPT-001' ? 'admin.action' : undefined} onClick={() => onDownload('receipt', row)}>
                      {t('billing.download')}
                    </Button>
                    {canWrite ? (
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => onEmail(`/admin/billing/payments/${row.id}/email`)}
                      >
                        {t('billing.emailReceipt')}
                      </Button>
                    ) : null}
                    <MoreActions
                      size="compact"
                      actions={[
                        ...(canVoid && row.status === 'valid'
                          ? [{ label: t('billing.voidReceipt'), onSelect: () => onVoidReceipt(row) }]
                          : []),
                        ...(canVoid
                          ? [{ label: t('billing.deleteRecord'), danger: true, onSelect: () => onDeleteRecord('receipt', row) }]
                          : []),
                      ]}
                    />
                  </div>
                ),
              },
            ]}
            rows={receiptRows}
            getRowKey={(row) => row.id}
            guideList
            guideRecordKey="DEMO-RECEIPT-001"
            loading={loading}
            labels={{
              caption: t('billing.receiptsTableCaption'),
              loading: t('billing.loading'),
              empty: t('billing.empty'),
            }}
          />
        ) : (
          <DataTable<Invoice>
            columns={[
              {
                key: 'reference',
                header: t('billing.reference'),
                cell: (row) => row.reference || t('billing.draft'),
              },
              {
                key: 'client',
                header: t('billing.client'),
                cell: (row) => row.bill_to?.name || row.reference || '',
              },
              { key: 'date', header: t('billing.date'), cell: (row) => row.issue_date || '' },
              { key: 'amount', header: t('billing.amount'), cell: (row) => formatAmount(row.total_ugx || 0) },
              { key: 'balance', header: t('billing.balance'), cell: (row) => formatAmount(row.balance_ugx || 0) },
              { key: 'status', header: t('billing.status'), cell: (row) => t(`billing.statuses.${row.status}`) },
            ]}
            rows={rows}
            getRowKey={(row) => row.id}
            id="billing-record-list"
            guideList
            guideRecordKey="DEMO-INVOICE-001"
            getRowHref={(row) => `/billing?invoice=${row.id}`}
            loading={loading}
            labels={{
              caption: t('billing.tableCaption'),
              loading: t('billing.loading'),
              empty: t('billing.empty'),
            }}
          />
        )}
      </div>
      <Pagination
        page={page}
        pageSize={pageSize}
        total={totalCount}
        onChange={onPageChange}
        labels={{
          nav: t('billing.paginationNav'),
          previous: t('billing.previous'),
          next: t('billing.next'),
          summary: (from, to, count) => t('billing.paginationSummary', { from, to, total: count }),
        }}
      />
    </>
  );
}
