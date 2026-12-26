import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fieldProblems } from '../../../admin-native/connection';
import { useNavigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { apiClient } from '@shared/lib/api/client';
import type { JobAdmin, JobInput } from './types';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import styles from './JobsPage.module.css';
const initial: JobInput = {
  title: '',
  department: 'clinical',
  department_label: '',
  registration_section: null,
  location: '',
  type: 'full_time',
  closes_on: null,
  registration_required: false,
  description: 'client to supply',
  requirements: 'client to supply',
  show_closing: true,
  published: false,
};
export function JobEditorPage() {
  const { id = '' } = useParams();
  const isNew = id === '' || id === 'new';
  const navigate = useNavigate();
  const { t } = useTranslation('admin');
  const client = useQueryClient();
  const { user } = useAuth();
  const canWrite = hasScopes(user, ['jobs:write']);
  const [form, setForm] = useState<JobInput>(initial);
  const query = useQuery({
    queryKey: ['admin', 'job', id],
    enabled: !isNew,
    queryFn: () => apiClient.get<JobAdmin>(`/admin/jobs/${encodeURIComponent(id)}`),
    select: (item) => ({
      title: item.title.en ?? 'client to supply',
      department: item.department,
      department_label: item.department_label ?? '',
      registration_section: item.registration_section ?? null,
      location: item.location,
      type: item.type,
      closes_on: item.closes_on,
      registration_required: item.registration_required,
      description: item.description.en ?? 'client to supply',
      requirements: item.requirements.en ?? 'client to supply',
      show_closing: item.show_closing,
      published: item.published,
    }),
  });
  useEffect(() => {
    if (!isNew && query.data) setForm(query.data);
  }, [id, isNew, query.data]);
  const save = useMutation({
    mutationFn: async (payload: JobInput) => {
      const { published, title, description, requirements, ...rest } = payload;
      const body = {
        ...rest,
        title: { en: title },
        description: { en: description },
        requirements: { en: requirements },
      };
      let item: JobAdmin;
      if (isNew) {
        item = await apiClient.post<JobAdmin>('/admin/jobs', { ...body, published: false });
      } else {
        item = await apiClient.patch<JobAdmin>(`/admin/jobs/${encodeURIComponent(id)}`, body);
      }
      const wasPublished = !isNew && Boolean(query.data?.published);
      if (published && !wasPublished) {
        item = await apiClient.post<JobAdmin>(
          `/admin/jobs/${encodeURIComponent(item.id)}/publish`,
          {},
        );
      } else if (!published && wasPublished) {
        item = await apiClient.patch<JobAdmin>(`/admin/jobs/${encodeURIComponent(item.id)}`, {
          published: false,
        });
      }
      return item;
    },
    onSuccess: async (item) => {
      await client.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      await client.invalidateQueries({ queryKey: ['admin', 'job', item.id] });
      navigate(`/careers/${item.id}`, { replace: true });
    },
  });
  const close = useMutation({
    mutationFn: () => apiClient.post<JobAdmin>(`/admin/jobs/${encodeURIComponent(id)}/close`, {}),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      await query.refetch();
    },
  });
  const isOther = form.department === 'other';
  const sectionShown =
    form.department === 'clinical' ||
    form.department === 'care' ||
    (isOther && form.registration_section === true);
  const otherProblem = !isOther
    ? ''
    : !form.department_label.trim()
      ? t('jobs.editor.otherNameRequired')
      : form.registration_section === null
        ? t('jobs.editor.sectionChoiceRequired')
        : '';
  const change = <K extends keyof JobInput>(key: K, value: JobInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  return (
    <>
      <PageHeader
        onBack={() => navigate('/careers')}
        backLabel="Back to careers"
        title={isNew ? t('jobs.editor.newTitle') : t('jobs.editor.title')}
      />
      {query.isError && <Notice tone="error">{t('jobs.editor.loadError')}</Notice>}
      <form
        className={styles.editor}
        data-guide="admin.record"
        onSubmit={(event) => {
          event.preventDefault();
          if (canWrite && !otherProblem) {
            save.mutate({
              ...form,
              department_label: isOther ? form.department_label.trim() : '',
              registration_section: isOther ? form.registration_section : null,
              registration_required: sectionShown && form.registration_required,
            });
          }
        }}
      >
        <Field
          label={t('jobs.editor.titleLabel')}
          required
          requiredLabel={t('common.required')}
          value={form.title}
          disabled={!canWrite}
          onChange={(event) => change('title', event.target.value)}
          maxLength={120}
        />
        <Field
          kind="select"
          label={t('jobs.editor.department')}
          value={form.department}
          disabled={!canWrite}
          onChange={(event) => change('department', event.target.value as JobInput['department'])}
        >
          {(['clinical', 'care', 'admin', 'other'] as const).map((value) => (
            <option key={value} value={value}>
              {t(`jobs.departments.${value}`)}
            </option>
          ))}
        </Field>
        {isOther && (
          <>
            <Field
              label={t('jobs.editor.otherName')}
              required
              requiredLabel={t('common.required')}
              value={form.department_label}
              disabled={!canWrite}
              onChange={(event) => change('department_label', event.target.value)}
              maxLength={60}
            />
            <fieldset className={styles.choice}>
              <legend>{t('jobs.editor.sectionQuestion')}</legend>
              <Checkbox
                label={t('jobs.editor.sectionInclude')}
                checked={form.registration_section === true}
                disabled={!canWrite}
                onChange={() => change('registration_section', true)}
              />
              <Checkbox
                label={t('jobs.editor.sectionExclude')}
                checked={form.registration_section === false}
                disabled={!canWrite}
                onChange={() => change('registration_section', false)}
              />
              {otherProblem && form.department_label.trim() && (
                <Notice tone="error">{otherProblem}</Notice>
              )}
            </fieldset>
          </>
        )}
        {!isOther && (
          <p className={styles.note}>
            {sectionShown ? t('jobs.editor.sectionAuto') : t('jobs.editor.sectionAutoHidden')}
          </p>
        )}
        <Field
          label={t('jobs.columns.location')}
          required
          requiredLabel={t('common.required')}
          value={form.location}
          disabled={!canWrite}
          onChange={(event) => change('location', event.target.value)}
          maxLength={100}
        />
        <Field
          kind="select"
          label={t('jobs.columns.type')}
          value={form.type}
          disabled={!canWrite}
          onChange={(event) => change('type', event.target.value as JobInput['type'])}
        >
          {(['full_time', 'part_time', 'contract'] as const).map((value) => (
            <option key={value} value={value}>
              {t(`jobs.types.${value}`)}
            </option>
          ))}
        </Field>
        <Field
          label={t('jobs.editor.closingDate')}
          type="date"
          value={form.closes_on ?? ''}
          disabled={!canWrite}
          onChange={(event) => change('closes_on', event.target.value || null)}
        />
        <Field
          kind="textarea"
          label={t('jobs.editor.description')}
          value={form.description}
          disabled={!canWrite}
          onChange={(event) => change('description', event.target.value)}
          rows={6}
        />
        <Field
          kind="textarea"
          label={t('jobs.editor.requirements')}
          value={form.requirements}
          disabled={!canWrite}
          onChange={(event) => change('requirements', event.target.value)}
          rows={6}
        />
        <Checkbox
          label={t('jobs.editor.registrationRequired')}
          checked={sectionShown && form.registration_required}
          disabled={!canWrite || !sectionShown}
          onChange={(event) => change('registration_required', event.target.checked)}
        />
        <Checkbox
          label={t('jobs.editor.showClosingDate')}
          checked={form.show_closing}
          disabled={!canWrite}
          onChange={(event) => change('show_closing', event.target.checked)}
        />
        <Checkbox
          label={t('jobs.editor.published')}
          checked={form.published}
          disabled={!canWrite}
          onChange={(event) => change('published', event.target.checked)}
        />
        {save.isError && <Notice tone="error">{fieldProblems(save.error) ?? t('jobs.editor.saveError')}</Notice>}
        <div className={styles.actions}>
          <Button type="submit" data-guide="admin.action" disabled={!canWrite || save.isPending || Boolean(otherProblem)}>
            {save.isPending
              ? t('jobs.editor.saving')
              : form.published
                ? t('jobs.editor.savePublish')
                : t('jobs.editor.saveDraft')}
          </Button>
          {!isNew && (
            <Button
              type="button"
              variant="outline"
              disabled={!canWrite || close.isPending}
              onClick={() => close.mutate()}
            >
              {t('jobs.editor.closeJob')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => navigate('/careers')}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </>
  );
}
