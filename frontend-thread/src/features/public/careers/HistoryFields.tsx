import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { Field } from '../../../components/ui/Field';
import {
  LEVELS,
  MAX_ENTRIES,
  needsCourse,
  newEducation,
  newExperience,
  resultLabel,
} from './history';
import type { Education, Experience } from './history';
import styles from './ApplicationForm.module.css';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

const FILE_TYPES = '.pdf,.doc,.docx,.jpg,.jpeg,.png';

type ListProps<T> = { entries: T[]; onChange: (entries: T[]) => void; requiredLabel: string };

export function EducationFields({ entries, onChange, requiredLabel }: ListProps<Education>) {
  const set = (key: number, patch: Partial<Education>) =>
    onChange(entries.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  const required = { required: true as const, requiredLabel };
  return (
    <div className={styles.list}>
      {entries.map((entry, index) => (
        <fieldset key={entry.key} className={styles.entry}>
          <legend>Qualification {index + 1}</legend>
          <Field
            kind="select"
            label="Level"
            {...required}
            value={entry.level}
            onChange={(e) => set(entry.key, { level: e.target.value })}
          >
            <option value="" disabled>
              Choose one
            </option>
            {LEVELS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Field>
          <Field
            label="School or institution"
            {...required}
            maxLength={150}
            value={entry.institution}
            onChange={(e) => set(entry.key, { institution: e.target.value })}
          />
          {needsCourse(entry.level) && (
            <Field
              label="Course name"
              {...required}
              maxLength={120}
              value={entry.course}
              onChange={(e) => set(entry.key, { course: e.target.value })}
            />
          )}
          <Field
            label="Year completed"
            {...required}
            inputMode="numeric"
            maxLength={4}
            value={entry.year}
            onChange={(e) => set(entry.key, { year: e.target.value.replace(/\D/g, '') })}
          />
          {entry.level && (
            <Field
              label={resultLabel(entry.level)}
              maxLength={120}
              value={entry.result}
              onChange={(e) => set(entry.key, { result: e.target.value })}
            />
          )}
          {entry.level === 'uce' && (
            <Field
              label="Subjects (optional)"
              maxLength={300}
              value={entry.subjects}
              onChange={(e) => set(entry.key, { subjects: e.target.value })}
            />
          )}
          <Field
            type="file"
            label="Results slip or certificate (optional)"
            accept={FILE_TYPES}
            onChange={(e) =>
              set(entry.key, { file: (e.target as HTMLInputElement).files?.[0] ?? null })
            }
          />
          {entries.length > 1 && (
            <Button
              variant="danger"
              size="compact"
              onClick={() => onChange(entries.filter((e) => e.key !== entry.key))}
            >
              Remove qualification {index + 1}
            </Button>
          )}
        </fieldset>
      ))}
      {entries.length < MAX_ENTRIES && (
        <ButtonGroup flush><Button variant="add" onClick={() => onChange([...entries, newEducation()])}>
          Add qualification
        </Button></ButtonGroup>
      )}
    </div>
  );
}

export function ExperienceFields({ entries, onChange, requiredLabel }: ListProps<Experience>) {
  const set = (key: number, patch: Partial<Experience>) =>
    onChange(entries.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  const required = { required: true as const, requiredLabel };
  return (
    <div className={styles.list}>
      {entries.map((entry, index) => (
        <fieldset key={entry.key} className={styles.entry}>
          <legend>Experience {index + 1}</legend>
          <Field
            label="Employer"
            {...required}
            maxLength={150}
            value={entry.employer}
            onChange={(e) => set(entry.key, { employer: e.target.value })}
          />
          <Field
            label="Your role"
            {...required}
            maxLength={120}
            value={entry.role}
            onChange={(e) => set(entry.key, { role: e.target.value })}
          />
          <Field
            type="month"
            label="Start month"
            {...required}
            value={entry.start}
            onChange={(e) => set(entry.key, { start: e.target.value })}
          />
          <Checkbox
            label="I work here now"
            checked={entry.current}
            onChange={(e) => set(entry.key, { current: e.target.checked, end: '' })}
          />
          {!entry.current && (
            <Field
              type="month"
              label="End month"
              {...required}
              value={entry.end}
              onChange={(e) => set(entry.key, { end: e.target.value })}
            />
          )}
          <Field
            label="What you did (optional)"
            maxLength={300}
            value={entry.description}
            onChange={(e) => set(entry.key, { description: e.target.value })}
          />
          <Button
            variant="danger"
            size="compact"
            onClick={() => onChange(entries.filter((e) => e.key !== entry.key))}
          >
            Remove experience {index + 1}
          </Button>
        </fieldset>
      ))}
      {entries.length < MAX_ENTRIES && (
        <ButtonGroup flush><Button variant="add" onClick={() => onChange([...entries, newExperience()])}>
          Add experience
        </Button></ButtonGroup>
      )}
    </div>
  );
}
