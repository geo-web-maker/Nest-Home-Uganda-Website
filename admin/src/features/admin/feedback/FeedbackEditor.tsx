import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { fieldProblems } from '../../../admin-native/connection';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { Field } from '@shared/components/ui/Field';
import { ApiError, apiClient } from '@shared/lib/api/client';
import styles from './Feedback.module.css';
import {
  QUESTION_TYPES,
  type FormDetail,
  type FormInput,
  type FormStatus,
  type QuestionType,
  type StandardQuestion,
} from './types';
import { formKey, formsKey, useStandardQuestions } from './useFeedback';
import { FeedbackInvites } from './FeedbackInvites';

type DraftQuestion = {
  key: string;
  id?: string;
  type: QuestionType;
  text: string;
  required: boolean;
  optionsText: string;
};

const isChoice = (type: QuestionType) => type === 'single_choice' || type === 'multi_choice';
const STATUSES: FormStatus[] = ['draft', 'open', 'closed'];

function toDraft(form: FormDetail | undefined): {
  title: string;
  description: string;
  thankYou: string;
  status: FormStatus;
  anonymous: boolean;
  questions: Omit<DraftQuestion, 'key'>[];
} {
  return {
    title: form?.title ?? '',
    description: form?.description ?? '',
    thankYou: form?.thank_you ?? '',
    status: form?.status ?? 'draft',
    anonymous: form?.anonymous ?? true,
    questions: (form?.questions ?? []).map((q) => ({
      id: q.id,
      type: q.type,
      text: q.text,
      required: q.required,
      optionsText: q.options.join('\n'),
    })),
  };
}

type Props = { form?: FormDetail; canWrite: boolean };

/** Create or change a form: details, status and the list of questions. */
export function FeedbackEditor({ form, canWrite }: Props) {
  const { t } = useTranslation('admin');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const counter = useRef(0);
  const nextKey = () => `k${(counter.current += 1)}`;
  const initial = toDraft(form);
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [thankYou, setThankYou] = useState(initial.thankYou);
  const [status, setStatus] = useState<FormStatus>(initial.status);
  const [anonymous, setAnonymous] = useState(initial.anonymous);
  const [questions, setQuestions] = useState<DraftQuestion[]>(() =>
    initial.questions.map((q) => ({ ...q, key: nextKey() })),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  const standard = useStandardQuestions(canWrite);

  // Reload the fields only when a different saved version arrives (after a save or on first load).
  const version = form?.updated_at;
  useEffect(() => {
    if (!form) return;
    const next = toDraft(form);
    setTitle(next.title);
    setDescription(next.description);
    setThankYou(next.thankYou);
    setStatus(next.status);
    setAnonymous(next.anonymous);
    setQuestions(next.questions.map((q) => ({ ...q, key: nextKey() })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const buildInput = (): FormInput => ({
    title,
    description,
    thank_you: thankYou,
    status,
    anonymous,
    questions: questions.map((q) => ({
      ...(q.id ? { id: q.id } : {}),
      type: q.type,
      text: q.text,
      required: q.required,
      options: isChoice(q.type)
        ? q.optionsText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
        : [],
    })),
  });

  const save = useMutation({
    mutationFn: (input: FormInput) =>
      form
        ? apiClient.patch<FormDetail>(`/admin/feedback/${form.id}`, input)
        : apiClient.post<FormDetail>('/admin/feedback', input),
    onSuccess: async (saved) => {
      setFieldErrors({});
      setMessage({ ok: true, text: t('feedback.editor.saved') });
      queryClient.setQueryData(formKey(saved.id), saved);
      await queryClient.invalidateQueries({ queryKey: formsKey });
      if (!form) navigate(`/feedback/${saved.id}?tab=edit`, { replace: true });
    },
    onError: (error) => {
      setFieldErrors(error instanceof ApiError ? error.fields : {});
      setMessage({ ok: false, text: fieldProblems(error) ?? t('feedback.editor.saveError') });
    },
  });

  const remove = useMutation({
    mutationFn: () => apiClient.delete<void>(`/admin/feedback/${form?.id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: formsKey });
      navigate('/feedback', { replace: true });
    },
    onError: (error) => setMessage({ ok: false, text: fieldProblems(error) ?? t('feedback.editor.saveError') }),
  });

  const patchQuestion = (key: string, patch: Partial<DraftQuestion>) =>
    setQuestions((list) => list.map((q) => (q.key === key ? { ...q, ...patch } : q)));
  const move = (index: number, by: -1 | 1) =>
    setQuestions((list) => {
      const target = index + by;
      if (target < 0 || target >= list.length) return list;
      const copy = [...list];
      const [item] = copy.splice(index, 1);
      if (!item) return list;
      copy.splice(target, 0, item);
      return copy;
    });
  const addStandard = (item: StandardQuestion) =>
    setQuestions((list) => [
      ...list,
      {
        key: nextKey(),
        type: item.type,
        text: item.text,
        required: false,
        optionsText: item.options.join('\n'),
      },
    ]);
  const addCustom = () =>
    setQuestions((list) => [
      ...list,
      { key: nextKey(), type: 'rating', text: '', required: false, optionsText: '' },
    ]);

  const sitePath = form ? `/feedback/${form.slug}` : '';
  const fullLink = form?.public_url ?? '';
  const [sampling, setSampling] = useState(false);
  const [sampleError, setSampleError] = useState(false);
  const downloadSample = async () => {
    if (!form) return;
    setSampling(true);
    setSampleError(false);
    try {
      const blob = await apiClient.getBlob(`/admin/feedback/${form.id}/sample.pdf`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `feedback-${form.slug}-sample.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setSampleError(true);
    } finally {
      setSampling(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fullLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  // Server field names look like `questions.2.options`, so match on the question's position.
  const errorFor = (index: number) => {
    const hit = Object.keys(fieldErrors).find((name) => name === `questions.${index}` || name.startsWith(`questions.${index}.`));
    return hit ? fieldErrors[hit] : undefined;
  };

  return (
    <form
      className={styles.editor}
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        if (canWrite) save.mutate(buildInput());
      }}
    >
      {!canWrite && <p className={styles.note}>{t('feedback.editor.readOnly')}</p>}

      {form && (
        <section className={styles.panel} aria-labelledby="fb-share">
          <h2 id="fb-share" className={styles.h2}>{t('feedback.editor.shareHeading')}</h2>
          <p className={styles.muted}>
            {form.status === 'open' ? t('feedback.editor.shareOpen') : t('feedback.editor.shareNotOpen')}
          </p>
          <p className={styles.link}><code>{fullLink || sitePath}</code></p>
          <div className={styles.row}>
            <Button type="button" variant="outline" disabled={!fullLink} onClick={() => void copy()}>
              {copied ? t('feedback.editor.copied') : t('feedback.editor.copy')}
            </Button>
            {form.status === 'open' && fullLink && (
              <Button href={fullLink} variant="outline" target="_blank" rel="noopener noreferrer">
                {t('feedback.editor.openLink')}
              </Button>
            )}
            <Button type="button" variant="outline" disabled={sampling} onClick={() => void downloadSample()}>
              {sampling ? t('feedback.editor.sampling') : t('feedback.editor.sample')}
            </Button>
          </div>
          <p className={styles.muted}>{t('feedback.editor.sampleHelp')}</p>
          {sampleError && <Notice tone="error">{t('feedback.editor.sampleError')}</Notice>}
        </section>
      )}

      {form && <FeedbackInvites form={form} canWrite={canWrite} />}

      <section className={styles.panel} aria-labelledby="fb-details">
        <h2 id="fb-details" className={styles.h2}>{t('feedback.editor.detailsHeading')}</h2>
        <Field
          label={t('feedback.editor.formTitle')}
          value={title}
          maxLength={120}
          placeholder={t('feedback.editor.formTitlePlaceholder')}
          error={fieldErrors.title}
          disabled={!canWrite}
          required
          requiredLabel={t('common.required')}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Field
          kind="textarea"
          label={t('feedback.editor.description')}
          value={description}
          maxLength={600}
          rows={3}
          disabled={!canWrite}
          onChange={(event) => setDescription(event.target.value)}
        />
        <Field
          kind="textarea"
          label={t('feedback.editor.thankYou')}
          value={thankYou}
          maxLength={400}
          rows={2}
          placeholder={t('feedback.editor.thankYouPlaceholder')}
          disabled={!canWrite}
          onChange={(event) => setThankYou(event.target.value)}
        />
        <Field
          kind="select"
          label={t('feedback.editor.status')}
          value={status}
          disabled={!canWrite}
          error={fieldErrors.questions}
          onChange={(event) => setStatus(event.target.value as FormStatus)}
        >
          {STATUSES.map((value) => (
            <option key={value} value={value}>{t(`feedback.statuses.${value}`)}</option>
          ))}
        </Field>
        <p className={styles.muted}>{t(`feedback.statusHelp.${status}`)}</p>
        <Checkbox
          label={t('feedback.editor.anonymous')}
          checked={anonymous}
          disabled={!canWrite}
          onChange={(event) => setAnonymous(event.target.checked)}
        />
        <p className={styles.muted}>
          {anonymous ? t('feedback.editor.anonymousHelp') : t('feedback.editor.namedHelp')}
        </p>
      </section>

      <section className={styles.panel} aria-labelledby="fb-questions">
        <h2 id="fb-questions" className={styles.h2}>{t('feedback.editor.questionsHeading')}</h2>
        {questions.length === 0 && <p className={styles.muted}>{t('feedback.editor.noQuestions')}</p>}
        <ol className={styles.questions}>
          {questions.map((q, index) => (
            <li key={q.key} className={styles.question}>
              <div className={styles.questionHead}>
                <h3 className={styles.h3}>{t('feedback.editor.question', { n: index + 1 })}</h3>
                {canWrite && (
                  <div className={styles.row}>
                    <Button type="button" variant="outline" size="compact" disabled={index === 0}
                      onClick={() => move(index, -1)} aria-label={t('feedback.editor.moveUp')}>
                      {t('feedback.editor.moveUp')}
                    </Button>
                    <Button type="button" variant="outline" size="compact"
                      disabled={index === questions.length - 1}
                      onClick={() => move(index, 1)} aria-label={t('feedback.editor.moveDown')}>
                      {t('feedback.editor.moveDown')}
                    </Button>
                    <Button type="button" variant="danger-outline" size="compact"
                      onClick={() => setQuestions((list) => list.filter((x) => x.key !== q.key))}>
                      {t('feedback.editor.remove')}
                    </Button>
                  </div>
                )}
              </div>
              <Field
                label={t('feedback.editor.questionText')}
                value={q.text}
                maxLength={300}
                error={errorFor(index)}
                disabled={!canWrite}
                onChange={(event) => patchQuestion(q.key, { text: event.target.value })}
              />
              <Field
                kind="select"
                label={t('feedback.editor.type')}
                value={q.type}
                disabled={!canWrite}
                onChange={(event) => patchQuestion(q.key, { type: event.target.value as QuestionType })}
              >
                {QUESTION_TYPES.map((type) => (
                  <option key={type} value={type}>{t(`feedback.types.${type}`)}</option>
                ))}
              </Field>
              {isChoice(q.type) && (
                <Field
                  kind="textarea"
                  label={t('feedback.editor.options')}
                  value={q.optionsText}
                  rows={4}
                  disabled={!canWrite}
                  onChange={(event) => patchQuestion(q.key, { optionsText: event.target.value })}
                />
              )}
              <Checkbox
                label={t('feedback.editor.required')}
                checked={q.required}
                disabled={!canWrite}
                onChange={(event) => patchQuestion(q.key, { required: event.target.checked })}
              />
            </li>
          ))}
        </ol>
        {canWrite && (
          <div className={styles.addRow}>
            <Field
              kind="select"
              label={t('feedback.editor.addStandard')}
              value=""
              onChange={(event) => {
                const item = (Array.isArray(standard.data) ? standard.data : []).find((s) => s.key === event.target.value);
                if (item) addStandard(item);
              }}
            >
              <option value="">{t('feedback.editor.chooseStandard')}</option>
              {(Array.isArray(standard.data) ? standard.data : []).map((s) => (
                <option key={s.key} value={s.key}>{s.text}</option>
              ))}
            </Field>
            <Button type="button" variant="outline" onClick={addCustom}>
              {t('feedback.editor.addCustom')}
            </Button>
          </div>
        )}
      </section>

      {message && (
        <p className={message.ok ? styles.ok : styles.bad} role={message.ok ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}

      {canWrite && (
        <div className={styles.row}>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t('feedback.editor.saving') : t('feedback.editor.save')}
          </Button>
          {form && !confirmDelete && (
            <Button type="button" variant="danger-outline" onClick={() => setConfirmDelete(true)}>
              {t('feedback.editor.delete')}
            </Button>
          )}
        </div>
      )}
      {canWrite && form && confirmDelete && (
        <Notice tone="error">
          <p>{t('feedback.editor.deleteConfirm')}</p>
          <div className={styles.row}>
            <Button variant="danger" type="button" onClick={() => remove.mutate()} disabled={remove.isPending}>
              {t('feedback.editor.deleteYes')}
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
              {t('feedback.editor.deleteNo')}
            </Button>
          </div>
        </Notice>
      )}
    </form>
  );
}
