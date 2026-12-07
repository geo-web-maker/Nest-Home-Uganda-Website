import { useId } from 'react';
import { cx } from '../../../lib/cx';
import { feedbackCopyEn as copy } from '../../../locales/en/feedback';
import styles from './FeedbackPage.module.css';
import type { AnswerValue, PublicQuestion } from './types';

type Props = {
  question: PublicQuestion;
  value: AnswerValue | undefined;
  error?: string;
  onChange: (value: AnswerValue | undefined) => void;
};

/** One question: a fieldset so every group of choices has a name for screen readers. */
export function QuestionField({ question, value, error, onChange }: Props) {
  const uid = useId();
  const name = `q-${uid}`;
  const errorId = `${name}-error`;
  const described = error ? errorId : undefined;

  let control;
  if (question.type === 'rating') {
    const current = typeof value === 'number' ? value : 0;
    control = (
      <div className={styles.stars} role="radiogroup" aria-describedby={described}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={cx(styles.star, n <= current && styles.starOn)}>
            <input
              className={styles.native}
              type="radio"
              name={name}
              checked={current === n}
              onChange={() => onChange(n)}
            />
            <span aria-hidden="true">{'★'}</span>
            <span className={styles.srOnly}>{copy.starLabel.replace('{{n}}', String(n))}</span>
          </label>
        ))}
      </div>
    );
  } else if (question.type === 'score') {
    control = (
      <div>
        <div className={styles.scale} role="radiogroup" aria-describedby={described}>
          {Array.from({ length: 11 }, (_, n) => (
            <label key={n} className={cx(styles.pill, value === n && styles.pillOn)}>
              <input
                className={styles.native}
                type="radio"
                name={name}
                checked={value === n}
                onChange={() => onChange(n)}
              />
              <span>{n}</span>
            </label>
          ))}
        </div>
        <p className={styles.scaleEnds} aria-hidden="true">
          <span>{copy.scoreLow}</span>
          <span>{copy.scoreHigh}</span>
        </p>
      </div>
    );
  } else if (question.type === 'yes_no' || question.type === 'single_choice') {
    const options =
      question.type === 'yes_no'
        ? [
            { value: 'yes', label: copy.yes },
            { value: 'no', label: copy.no },
          ]
        : question.options.map((o) => ({ value: o, label: o }));
    control = (
      <div className={styles.choices} role="radiogroup" aria-describedby={described}>
        {options.map((o) => (
          <label key={o.value} className={cx(styles.choice, value === o.value && styles.choiceOn)}>
            <input
              className={styles.native}
              type="radio"
              name={name}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    );
  } else if (question.type === 'multi_choice') {
    const picked = Array.isArray(value) ? value : [];
    control = (
      <div className={styles.choices} aria-describedby={described}>
        {question.options.map((o) => (
          <label key={o} className={cx(styles.choice, picked.includes(o) && styles.choiceOn)}>
            <input
              className={styles.native}
              type="checkbox"
              checked={picked.includes(o)}
              onChange={(event) => {
                const next = event.target.checked ? [...picked, o] : picked.filter((x) => x !== o);
                onChange(next.length ? next : undefined);
              }}
            />
            <span>{o}</span>
          </label>
        ))}
      </div>
    );
  } else if (question.type === 'long_text') {
    control = (
      <textarea
        className={styles.text}
        rows={4}
        maxLength={2000}
        placeholder={copy.textPlaceholder}
        value={typeof value === 'string' ? value : ''}
        aria-describedby={described}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value || undefined)}
      />
    );
  } else {
    control = (
      <input
        className={styles.text}
        type="text"
        maxLength={300}
        placeholder={copy.textPlaceholder}
        value={typeof value === 'string' ? value : ''}
        aria-describedby={described}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value || undefined)}
      />
    );
  }

  return (
    <fieldset className={cx(styles.question, error && styles.questionError)}>
      <legend className={styles.legend}>
        {question.text}{' '}
        <span className={styles.hint}>{question.required ? copy.required : copy.optional}</span>
      </legend>
      {control}
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
