import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const feature = (name: string) => readFileSync(join(__dirname, name), 'utf8');

describe('App Center and restore check buttons use the shared ButtonGroup', () => {
  const appCenter = feature('AppCenterPanel.tsx');

  it('puts Check for updates and Download Android app in the same kind of row', () => {
    expect(appCenter).toMatch(/<ButtonGroup[^>]*stack[^>]*>\s*<Button[^>]*onClick=\{\(\) => void check\(\)\}/);
    expect(appCenter).toMatch(/<ButtonGroup[^>]*stack[^>]*>\s*<Button href=\{apk\.url\}/);
  });

  it('leaves no bare Button or removed ActionRow in App Center', () => {
    expect(appCenter).not.toMatch(/ActionRow/);
    expect(appCenter).not.toMatch(/<\/(p|div|dl)>\s*<Button\b/);
  });

  it('gives Run restore check now its own space above', () => {
    const drill = feature('RestoreDrillPanel.tsx');
    expect(drill).toMatch(/<ButtonGroup>\s*<Button variant="outline"/);
    expect(drill).toContain('Run restore check now');
    expect(drill).not.toMatch(/ActionRow/);
  });
});
