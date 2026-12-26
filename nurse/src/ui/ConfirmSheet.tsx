import { copy } from '../copy';
import { PillButton } from './PillButton';
import { Sheet, SheetActions } from './Sheet';

type Props = { title: string; message: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void };

/** In-app replacement for window.confirm. */
export function ConfirmSheet({ title, message, confirmLabel, onConfirm, onCancel }: Props) {
  return <Sheet role="alertdialog" placement="center" labelledBy="confirm-title" describedBy="confirm-message">
    <h2 id="confirm-title">{title}</h2>
    <p id="confirm-message">{message}</p>
    <SheetActions>
      <PillButton type="button" size="full" showArrow={false} autoFocus onClick={onConfirm}>{confirmLabel}</PillButton>
      <PillButton type="button" tone="ghost" size="full" showArrow={false} onClick={onCancel}>{copy.generic.cancel}</PillButton>
    </SheetActions>
  </Sheet>;
}
