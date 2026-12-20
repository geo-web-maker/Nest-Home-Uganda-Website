import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FilterTabs } from '../../../components/admin/FilterTabs';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Badge } from '@shared/components/ui/Badge';
import { Button } from '@shared/components/ui/Button';
import { hasScopes } from '../auth/hasScopes';
import { useAuth } from '../auth/useAuth';
import { FeedbackEditor } from './FeedbackEditor';
import { FeedbackResults } from './FeedbackResults';
import styles from './Feedback.module.css';
import { useForm } from './useFeedback';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

/** One feedback form: results and the editor. `/feedback/new` starts a blank form. */
export function FeedbackFormPage() {
  const { id = 'new' } = useParams();
  const isNew = id === 'new';
  const { t } = useTranslation('admin');
  const navigate = useNavigate();
  const { user } = useAuth();
  const canWrite = hasScopes(user, ['feedback:write']);
  const [params, setParams] = useSearchParams();
  const form = useForm(id, !isNew);
  const tab = isNew || params.get('tab') === 'edit' ? 'edit' : 'results';

  if (!isNew && form.isError && !form.data) {
    return (
      <div className={styles.error} role="alert">
        <p>{t('feedback.page.loadError')}</p>
        <ButtonGroup flush><Button type="button" variant="outline" onClick={() => void form.refetch()}>
          {t('feedback.retry')}
        </Button></ButtonGroup>
      </div>
    );
  }

  const detail = form.data;
  return (
    <>
      <PageHeader
        onBack={() => navigate('/feedback')}
        backLabel={t('feedback.page.back')}
        title={isNew ? t('feedback.page.newTitle') : (detail?.title ?? '')}
        actions={
          detail ? <Badge tone={detail.status === 'open' ? 'default' : detail.status === 'draft' ? 'new' : 'muted'}>{t(`feedback.statuses.${detail.status}`)}</Badge> : undefined
        }
      />
      {!isNew && (
        <FilterTabs
          label={t('feedback.page.tabs.label')}
          value={tab}
          onChange={(value) => setParams(value === 'edit' ? { tab: 'edit' } : {})}
          tabs={[
            { value: 'results', label: t('feedback.page.tabs.results') },
            { value: 'edit', label: t('feedback.page.tabs.edit') },
          ]}
        />
      )}
      {!isNew && !detail ? null : tab === 'edit' ? (
        <FeedbackEditor form={detail} canWrite={canWrite} />
      ) : (
        detail && <FeedbackResults form={detail} />
      )}
    </>
  );
}
