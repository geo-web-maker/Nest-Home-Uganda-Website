import { useTurnstile } from '../../../components/ui/Turnstile';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Head } from 'vite-react-ssg';
import { useParams, useSearchParams } from 'react-router-dom';
import { PageHero } from '../../../components/site/PageHero';
import { Button } from '../../../components/ui/Button';
import { ApiError, apiClient } from '../../../lib/api/client';
import { feedbackCopyEn as copy } from '../../../locales/en/feedback';
import styles from './FeedbackPage.module.css';
import { QuestionField } from './QuestionField';
import type { AnswerValue, PublicForm } from './types';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

/** Public feedback form. The link is `/feedback/<slug>`. Answers are anonymous. */
export function FeedbackPage() {
  const { slug = '' } = useParams();
  const [search] = useSearchParams();
  const token = search.get('t') ?? '';
  const { t: tc } = useTranslation('common');
  const [answers, setAnswers] = useState<Record<string, AnswerValue | undefined>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [website, setWebsite] = useState('');
  const [failed, setFailed] = useState(false);
  const [thanks, setThanks] = useState<string | null>(null);

  const form = useQuery({
    queryKey: ['public', 'feedback', slug, token],
    queryFn: () =>
      apiClient.get<PublicForm>(`/public/feedback/${encodeURIComponent(slug)}`, {
        params: { t: token },
      }),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 1,
  });

  const security = useTurnstile();
  const send = useMutation({
    mutationFn: () =>
      apiClient.post<{ thank_you: string }>(`/public/feedback/${encodeURIComponent(slug)}/responses`, {
        website,
        token: token || undefined,
        answers: Object.entries(answers)
          .filter(([, value]) => value !== undefined)
          .map(([question_id, value]) => ({ question_id, value })),
      }, security.token ? { headers: { 'X-Turnstile-Token': security.token } } : undefined),
    onSuccess: (result) => setThanks(result.thank_you || copy.thanksDefault),
    onError: (error) => {
      security.reset();
      setFailed(true);
      setErrors(error instanceof ApiError ? error.fields : {});
    },
  });

  const submit = (event: FormEvent) => {
    if (security.blocked) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    setFailed(false);
    const missing: Record<string, string> = {};
    for (const q of form.data?.questions ?? []) {
      const v = answers[q.id];
      if (q.required && (v === undefined || v === '' || (Array.isArray(v) && !v.length))) {
        missing[q.id] = copy.pleaseAnswer;
      }
    }
    setErrors(missing);
    if (Object.keys(missing).length) {
      setFailed(true);
      return;
    }
    send.mutate();
  };

  const notFound = form.error instanceof ApiError && form.error.status === 404;
  const title = form.data?.title ?? copy.fallbackTitle;

  return (
    <>
      <Head>
        <title>{`${title} | Bloomwell Home Care Uganda`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <PageHero
        rule={copy.rule}
        title={title}
        lead={form.data?.description || copy.fallbackLead}
        breadcrumb={[{ label: tc('nav.home'), to: '/' }, { label: copy.breadcrumb }]}
      />
      <section className={styles.section}>
        <div className={`container ${styles.wrap}`}>
          {form.isPending && <p className={styles.note}>{copy.loading}</p>}

          {notFound && (
            <div className={styles.card} role="status">
              <h2 className={styles.cardTitle}>{copy.unavailableTitle}</h2>
              <p>{token ? copy.badLink : copy.unavailableBody}</p>
              <ButtonGroup flush><Button href="/contact">{copy.contactUs}</Button></ButtonGroup>
            </div>
          )}

          {form.isError && !notFound && (
            <div className={styles.card} role="alert">
              <p>{copy.loadError}</p>
              <ButtonGroup flush><Button type="button" onClick={() => void form.refetch()}>
                {copy.retry}
              </Button></ButtonGroup>
            </div>
          )}

          {thanks !== null && (
            <div className={styles.card} role="status">
              <h2 className={styles.cardTitle}>{copy.thanksTitle}</h2>
              <p>{thanks}</p>
              <ButtonGroup flush><Button href="/">{copy.home}</Button></ButtonGroup>
            </div>
          )}

          {form.data && thanks === null && (
            <form className={styles.form} onSubmit={submit} noValidate>
              <p className={styles.note}>
                {form.data.anonymous ? copy.anonymous : copy.named}
              </p>
              {form.data.questions.map((q) => (
                <QuestionField
                  key={q.id}
                  question={q}
                  value={answers[q.id]}
                  error={errors[q.id]}
                  onChange={(value) => setAnswers((prev) => ({ ...prev, [q.id]: value }))}
                />
              ))}
              {/* Honeypot: hidden from people, filled in by simple bots. */}
              <div className={styles.trap} aria-hidden="true">
                <label>
                  Website
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                  />
                </label>
              </div>
              {failed && (
                <p className={styles.error} role="alert">
                  {Object.keys(errors).length ? copy.checkAnswers : copy.submitError}
                </p>
              )}
              <div>
                {security.widget}
                <Button type="submit" disabled={send.isPending || security.blocked}>
                  {send.isPending ? copy.sending : copy.submit}
                </Button>
              </div>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
