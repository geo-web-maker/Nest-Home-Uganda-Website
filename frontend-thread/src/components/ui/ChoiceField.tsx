import { useState } from 'react';
import { Field } from './Field';
import type { RequiredProps } from './Field';

type ChoiceFieldProps = {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  /** Shown first, while nothing is chosen. */
  placeholder: string;
  /** The last choice. It opens a text box so the visitor can type anything else. */
  otherLabel: string;
  /** Label of the text box under "other". */
  otherInputLabel: string;
  error?: string;
  autoComplete?: string;
  maxLength?: number;
} & RequiredProps;

/**
 * A select that works the same on every phone, with an "other" choice that opens a text box.
 * It replaces the text box with a suggestion list (datalist), which looks empty and
 * different on each browser. With no options it falls back to a plain text box.
 */
export function ChoiceField({
  label,
  options,
  value,
  onChange,
  placeholder,
  otherLabel,
  otherInputLabel,
  error,
  autoComplete,
  maxLength,
  ...required
}: ChoiceFieldProps) {
  const [other, setOther] = useState(() => value !== '' && !options.includes(value));
  if (options.length === 0) {
    return (
      <Field
        label={label}
        error={error}
        autoComplete={autoComplete}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...required}
      />
    );
  }
  const OTHER = '__other__';
  return (
    <>
      <Field
        kind="select"
        label={label}
        error={other ? undefined : error}
        value={other ? OTHER : value}
        onChange={(event) => {
          const next = event.target.value;
          setOther(next === OTHER);
          onChange(next === OTHER ? '' : next);
        }}
        {...required}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
        <option value={OTHER}>{otherLabel}</option>
      </Field>
      {other ? (
        <Field
          label={otherInputLabel}
          error={error}
          autoComplete={autoComplete}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          {...required}
        />
      ) : null}
    </>
  );
}
