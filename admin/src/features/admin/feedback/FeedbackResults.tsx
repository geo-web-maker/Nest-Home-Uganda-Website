import { Notice } from '@shared/components/dialogs/Notice';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pagination } from '../../../components/admin/Pagination';
import { Button } from '@shared/components/ui/Button';
import { apiClient } from '@shared/lib/api/client';
import styles from './Feedback.module.css';
import type { FormDetail, QuestionSummary, ResponseItem } from './types';
import { RESPONSES_PAGE_SIZE, useResponses, useSummary } from './useFeedback';

const when = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Kampala',
});

function Bars({ counts, total }: { counts: Record<string, number>; total: number }) {
  return (
    <ul className={styles.bars}>
      {Object.entries(counts).map(([label, n]) => (
        <li key={label} className={styles.barRow}>
          <span className={styles.barLabel}>{label}</span>
          <span className={styles.barTrack} aria-hidden="true">
            <span className={styles.barFill} style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
          </span>
          <span className={styles.barCount}>{n}</span>
        </li>
      ))}
    </ul>
  );
}

function QuestionBlock({ item }: { item: QuestionSummary }) {
  const { t } = useTranslation('admin');
  const hasText = item.type === 'short_text' || item.type === 'long_text';
  return (
    <li className={styles.block}>
      <h3 className={styles.h3}>{item.text}</h3>
      <p className={styles.muted}>
        {t('feedback.types.' + item.type)}. {t('feedback.results.answered', { count: item.answered })}
        {item.average !== null && item.type !== 'yes_no' && (
          <> {t('feedback.results.average')}: <strong>{item.average}</strong></>
        )}
        {item.average !== null && item.type === 'yes_no' && (
          <> <strong>{t('feedback.results.yesShare', { percent: Math.round(item.average * 100) })}</strong></>
        )}
      </p>
      {hasText ? (
        item.recent_text.length ? (
          <ul className={styles.quotes}>
            {item.recent_text.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>{t('feedback.results.noTextAnswers')}</p>
        )
      ) : (
        <Bars counts={item.counts} total={item.answered} />
      )}
    </li>
  );
}

function show(value: ResponseItem['answers'][number]['value']): string {
  return Array.isArray(value) ? value.join(', ') : String(value);
}

/** Summary by question, the list of individual responses and the CSV export. */
export function FeedbackResults({ form }: { form: FormDetail }) {
  const { t } = useTranslation('admin');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const summary = useSummary(form.id);
  const responses = useResponses(form.id, page);

  const exportCsv = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const blob = await apiClient.getBlob(`/admin/feedback/${form.id}/export.csv`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `feedback-${form.slug}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  const data = summary.data;
  const names = new Map(form.questions.map((q) => [q.id, q.text]));

  return (
    <div className={styles.results}>
      <div className={styles.stats}>
        <div className={styles.stat}>
          <span className={styles.statValue}>{data?.total ?? form.response_count}</span>
          <span className={styles.statLabel}>{t('feedback.results.total')}</span>
        </div>
        {data?.nps != null && (
          <div className={styles.stat} title={t('feedback.results.npsHelp')}>
            <span className={styles.statValue}>{data.nps}</span>
            <span className={styles.statLabel}>{t('feedback.results.nps')}</span>
          </div>
        )}
        {data?.last_response_at && (
          <div className={styles.stat}>
            <span className={styles.statValueSmall}>{when.format(new Date(data.last_response_at))}</span>
            <span className={styles.statLabel}>{t('feedback.results.lastResponse')}</span>
          </div>
        )}
        <div className={styles.statAction}>
          <Button type="button" variant="outline" onClick={() => void exportCsv()} disabled={exporting || !(data?.total ?? form.response_count)}>
            {exporting ? t('feedback.results.exporting') : t('feedback.results.exportCsv')}
          </Button>
        </div>
      </div>
      {exportError && <Notice tone="error">{t('feedback.results.exportError')}</Notice>}

      {data && data.total === 0 ? (
        <p className={styles.muted}>{t('feedback.results.none')}</p>
      ) : (
        <>
          <section aria-labelledby="fb-summary">
            <h2 id="fb-summary" className={styles.h2}>{t('feedback.results.summaryHeading')}</h2>
            <ol className={styles.blocks}>
              {data?.questions.map((item) => <QuestionBlock key={item.question_id} item={item} />)}
            </ol>
          </section>

          <section aria-labelledby="fb-responses">
            <h2 id="fb-responses" className={styles.h2}>{t('feedback.results.responsesHeading')}</h2>
            {responses.isFetching && !responses.data && <p className={styles.muted}>{t('feedback.results.responsesLoading')}</p>}
            {responses.data && responses.data.items.length === 0 && (
              <p className={styles.muted}>{t('feedback.results.responsesEmpty')}</p>
            )}
            <ul className={styles.responseList} aria-label={t('feedback.results.responsesCaption')}>
              {responses.data?.items.map((r) => (
                <li key={r.id} className={styles.response}>
                  <p className={styles.responseWhen}>
                    {t('feedback.results.received')}: {when.format(new Date(r.created_at))}
                    {' - '}
                    {r.client_name ?? t('feedback.results.anonymousResponse')}
                  </p>
                  <dl className={styles.answers}>
                    {form.questions.map((q) => {
                      const a = r.answers.find((x) => x.question_id === q.id);
                      return (
                        <div key={q.id} className={styles.answer}>
                          <dt>{names.get(q.id)}</dt>
                          <dd>{a ? show(a.value) : <span className={styles.muted}>{t('feedback.results.skipped')}</span>}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </li>
              ))}
            </ul>
            <Pagination
              page={page}
              pageSize={responses.data?.page_size ?? RESPONSES_PAGE_SIZE}
              total={responses.data?.total ?? 0}
              onChange={setPage}
              labels={{
                nav: t('feedback.results.pageNav'),
                previous: t('feedback.pagination.previous'),
                next: t('feedback.pagination.next'),
                summary: (from, to, total) => t('feedback.results.summary', { from, to, total }),
              }}
            />
          </section>
        </>
      )}
    </div>
  );
}
