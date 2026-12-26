import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@shared/components/ui/Button';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
import { StatusBadge } from '@shared/components/ui/Badge';
import { apiClient } from '@shared/lib/api/client';
import { friendlyError } from '../../admin-native/connection';
import styles from './GovernancePages.module.css';

interface Drill {
  status: 'passed' | 'failed';
  reason?: string | null;
  ran_at: string;
  backup_finished_at?: string;
  documents?: number;
  restored_checked?: number;
  live_checked?: number;
  changed_since?: number;
  deleted_since?: number;
  mismatches?: Record<string, { expected: number; restored: number }>;
  missing?: Record<string, number>;
}
interface DrillStatus { running: boolean; results: Partial<Record<'primary' | 'care', Drill | null>> }

const KEY = ['admin', 'backup-restore-drill'];
const when = (value?: string) => (value ? new Date(value).toLocaleString() : '—');

export function RestoreDrillPanel() {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: KEY, retry: false, queryFn: () => apiClient.get<DrillStatus>('/admin/care/ops/backup/drill') });
  const run = useMutation({
    mutationFn: () => apiClient.post('/admin/care/ops/backup/drill/run', { confirm: true }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  const running = run.isPending || Boolean(status.data?.running);

  return (
    <div className={styles.card} data-guide="admin.record">
      <h3>Phase 2: automatic restore check</h3>
      <p className={styles.sectionMeta}>After the nightly backup, the latest archive is restored into a temporary database, compared with live data, then removed. Live data is only read.</p>
      {status.isError ? <Notice tone="error">{friendlyError(status.error, 'Restore check results could not be loaded.')}</Notice> : null}
      <div className={styles.markerGrid}>
        {(['primary', 'care'] as const).map((label) => {
          const drill = status.data?.results?.[label];
          return <div className={styles.markerCard} key={label}>
            <strong>{label === 'primary' ? 'Primary database' : 'Care database'}</strong>
            {drill ? <>
              <StatusBadge status={drill.status === 'passed' ? 'success' : 'failed'}>{drill.status === 'passed' ? 'Passed' : 'Failed'}</StatusBadge>
              <span>Checked {when(drill.ran_at)}</span>
              <span>Backup from {when(drill.backup_finished_at)}</span>
              {drill.documents !== undefined ? <span>{drill.documents} documents restored</span> : null}
              {drill.live_checked !== undefined ? <span>Samples: {drill.restored_checked} restored, {drill.live_checked} live</span> : null}
              {drill.live_checked !== undefined ? <span>Since backup: {drill.changed_since} changed, {drill.deleted_since} deleted</span> : null}
              {drill.reason ? <span>{drill.reason}</span> : null}
              {Object.entries(drill.mismatches ?? {}).map(([name, count]) => <span key={name}>{name}: expected {count.expected}, restored {count.restored}</span>)}
              {Object.entries(drill.missing ?? {}).map(([name, count]) => <span key={name}>{name}: {count} missing</span>)}
            </> : <span>No restore check recorded yet.</span>}
          </div>;
        })}
      </div>
      {run.isError ? <Notice tone="error">{friendlyError(run.error, 'The restore check did not run.')}</Notice> : null}
      <ButtonGroup>
        <Button variant="outline" loading={running} disabled={running} onClick={() => run.mutate()}>
          {running ? 'Checking restore…' : 'Run restore check now'}
        </Button>
      </ButtonGroup>
    </div>
  );
}
