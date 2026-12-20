import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'styles.css'), 'utf8');
const rule = (selector: string) => css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

describe('password Show / Hide toggle alignment', () => {
  it('moves the input margin onto the control so the toggle centres on the input', () => {
    expect(rule('.password-field__control')).toMatch(/margin:\s*0\.35rem 0 1rem/);
    expect(rule('.password-field__control input')).toMatch(/margin:\s*0\b/);
  });

  it('centres the toggle with equal insets, not a hand-tuned offset', () => {
    const toggle = rule('.password-field__toggle');
    expect(toggle).toMatch(/inset-block:\s*0/);
    expect(toggle).toMatch(/margin-block:\s*auto/);
    expect(toggle).not.toMatch(/calc\(/);
  });

  it('keeps a touch target of at least 44px', () => {
    expect(rule('.password-field__toggle')).toMatch(/min-height:\s*44px/);
  });
});
