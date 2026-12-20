import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ButtonRow } from './ButtonRow';
import { PillButton } from './PillButton';

const row = (ui: React.ReactElement) => render(ui).container.querySelector('[data-button-row]') as HTMLElement;

describe('ButtonRow', () => {
  it('has space above by default and stacks on a phone', () => {
    const el = row(<ButtonRow><PillButton>Save</PillButton></ButtonRow>);
    expect(el.className).not.toContain('mk-btnrow--flush');
    expect(el.className).toContain('mk-btnrow--stack');
  });

  it('can opt out of the space above with flush', () => {
    expect(row(<ButtonRow flush><PillButton>Save</PillButton></ButtonRow>).className).toContain('mk-btnrow--flush');
  });

  it('keeps every button inside the row', () => {
    const el = row(<ButtonRow><PillButton>One</PillButton><PillButton>Two</PillButton></ButtonRow>);
    expect(el.querySelectorAll('button')).toHaveLength(2);
  });
});
