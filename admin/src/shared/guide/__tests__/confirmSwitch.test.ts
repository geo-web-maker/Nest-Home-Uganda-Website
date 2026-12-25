/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { describe, expect, it, vi } from 'vitest';
import { confirmDemoSwitch } from '../confirmSwitch';
import { DEMO_COPY } from '../copy';

describe('confirmDemoSwitch', () => {
  it('does not switch when the user cancels the unsaved-work warning', async () => {
    const start = vi.fn();
    const confirmAction = vi.fn(() => false);
    await expect(confirmDemoSwitch(start, confirmAction)).resolves.toBe(false);
    expect(confirmAction).toHaveBeenCalledWith(DEMO_COPY.switchWarning);
    expect(start).not.toHaveBeenCalled();
  });

  it('switches only after the warning is accepted', async () => {
    const start = vi.fn();
    const confirmAction = vi.fn(() => true);
    await expect(confirmDemoSwitch(start, confirmAction)).resolves.toBe(true);
    expect(confirmAction).toHaveBeenCalledWith(DEMO_COPY.switchWarning);
    expect(start).toHaveBeenCalledOnce();
  });
});
