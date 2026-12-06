import { Notice } from '@shared/components/dialogs/Notice';
import { Button } from '@shared/components/ui/Button';
import type { MailPush } from './useMailPush';

/**
 * The one control for browser notifications. They cover every app notification, not only mail. It shows a short
 * reason instead of hiding when notifications cannot be turned on.
 */
export function BrowserNotifications({ push }: { push: MailPush }) {
  return (
    <div data-testid="browser-notifications">
      {push.available ? (
        <Button variant="outline" disabled={push.busy || push.blocked} onClick={() => void push.toggle()}>
          {push.subscribed ? 'Notifications on' : push.blocked ? 'Notifications blocked' : 'Turn on notifications'}
        </Button>
      ) : push.note ? (
        <Notice tone="info">{push.note}</Notice>
      ) : null}
      {push.error ? <Notice tone="error">{push.error}</Notice> : null}
    </div>
  );
}
