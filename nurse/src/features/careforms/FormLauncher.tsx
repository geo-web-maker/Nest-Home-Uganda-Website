import { FormSheet } from './FormSheet';
import { TrackerSheet } from './TrackerSheet';
import { DocumentViewer } from './DocumentViewer';
import type { DocRow } from './store';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export type Launch = { formId: string; clientId: string; clientName: string; visitId: string | null; doc?: DocRow; weekStart?: string };
/** Opens the right page: signed documents open the sealed viewer first; everything else opens the editor. */
export function FormLauncher({ launch, onClose }: { launch: Launch | null; onClose: () => void }) {
  const [correcting, setCorrecting] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const pushed = useRef(false);
  const onPage = Boolean((location.state as { careForm?: boolean } | null)?.careForm);
  const close = () => {
    pushed.current = false;
    setCorrecting(false);
    onClose();
    if (onPage) navigate(-1);
  };
  // The form gets its own history entry on the same path, so Back closes it.
  useEffect(() => {
    if (!launch) return;
    if (!pushed.current) {
      pushed.current = true;
      navigate({ pathname: location.pathname, search: location.search }, { state: { careForm: true } });
    } else if (!onPage) {
      pushed.current = false;
      setCorrecting(false);
      onClose();
    }
  }, [launch, onPage]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!launch) return null;
  if (launch.doc?.status === 'signed' && launch.formId !== 'tracker' && !correcting) {
    return <DocumentViewer doc={launch.doc} clientName={launch.clientName} onClose={close} onCorrect={() => setCorrecting(true)} />;
  }
  if (launch.formId === 'tracker') return <TrackerSheet clientId={launch.clientId} clientName={launch.clientName} visitId={launch.visitId} weekStart={launch.weekStart ?? String(launch.doc?.data.week_start ?? '')} doc={launch.doc} onClose={close} />;
  return <FormSheet formId={launch.formId} clientId={launch.clientId} clientName={launch.clientName} visitId={launch.visitId} doc={launch.doc} onClose={close} />;
}
