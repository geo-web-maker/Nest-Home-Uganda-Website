import { afterEach, describe, expect, it, vi } from 'vitest';
import { openSection } from './openSection';

afterEach(() => { document.body.innerHTML = ''; });

describe('openSection', () => {
  it('opens a <details> that is the target itself and scrolls to it', () => {
    document.body.innerHTML = '<details id="a"><summary>A</summary>text</details>';
    const el = document.getElementById('a') as HTMLDetailsElement;
    el.scrollIntoView = vi.fn();
    expect(openSection('a')).toBe(true);
    expect(el.open).toBe(true);
    expect(el.scrollIntoView).toHaveBeenCalled();
  });

  it('opens the <details> inside a card target', () => {
    document.body.innerHTML = '<section id="card"><details><summary>Help</summary>text</details></section>';
    document.getElementById('card')!.scrollIntoView = vi.fn();
    expect(openSection('card')).toBe(true);
    expect(document.querySelector('details')!.open).toBe(true);
  });

  it('scrolls to a plain section that has nothing to open', () => {
    document.body.innerHTML = '<section id="plain">x</section>';
    const el = document.getElementById('plain')!;
    el.scrollIntoView = vi.fn();
    expect(openSection('plain')).toBe(true);
    expect(el.scrollIntoView).toHaveBeenCalled();
  });

  it('returns false when the section is missing, so the link keeps its default', () => {
    expect(openSection('nope')).toBe(false);
  });
});
