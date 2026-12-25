import { DEMO_COPY } from './copy';

/** Warn before leaving any live screen for the isolated practice frame. */
export async function confirmDemoSwitch(
  start: () => void,
  confirmAction: (message: string) => boolean | Promise<boolean>,
): Promise<boolean> {
  if (!await confirmAction(DEMO_COPY.switchWarning)) return false;
  start();
  return true;
}
