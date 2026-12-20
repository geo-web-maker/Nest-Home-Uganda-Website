import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseJsx, scanBare, scanSource, visibleTogether } from '../audit-button-clusters.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const scan = (jsx, max = 3) => scanSource(`export const X = () => (${jsx});`, 'x.tsx', max);

test('three buttons together are fine, four are reported with their labels', () => {
  assert.equal(scan('<div><Button>A</Button><Button>B</Button><Button>C</Button></div>').length, 0);
  const found = scan('<div><Button>A</Button><Button>B</Button><Button>C</Button><button>D</button></div>');
  assert.equal(found.length, 1);
  assert.equal(found[0].count, 4);
  assert.equal(found[0].parent, 'div');
  assert.deepEqual(found[0].labels, ['A', 'B', 'C', 'D']);
});

test('buttons in different parents are not "together"', () => {
  assert.equal(scan('<div><p><Button>A</Button><Button>B</Button></p><p><Button>C</Button><Button>D</Button></p></div>').length, 0);
});

test('fragments and conditional expressions count as part of the parent', () => {
  const found = scan('<ButtonGroup><Button>A</Button>{ok && <><Button>B</Button><Button>C</Button></>}{more && <Button>D</Button>}</ButtonGroup>');
  assert.equal(found.length, 1);
  assert.equal(found[0].count, 4);
  assert.equal(found[0].conditional, 3);
});

test('buttons that belong to different values of one variable never show together', () => {
  const found = scan(`<ButtonGroup>
    {screen === 'nurses' && <><Button>A</Button><Button>B</Button><Button>C</Button></>}
    {screen === 'visits' && <><Button>D</Button><Button>E</Button></>}
    {screen === 'alerts' && <Button>F</Button>}
  </ButtonGroup>`);
  assert.equal(found.length, 0, 'at most 3 are visible at once');
  const six = scan(`<ButtonGroup>{screen === 'nurses' && <><Button>A</Button><Button>B</Button><Button>C</Button><Button>D</Button></>}{screen === 'x' && <Button>E</Button>}</ButtonGroup>`);
  assert.equal(six.length, 1);
  assert.equal(six[0].count, 4);
  assert.equal(six[0].total, 5);
});

test('the two branches of a ternary count once', () => {
  assert.equal(scan('<div><Button>A</Button><Button>B</Button><Button>C</Button>{on ? <Button>On</Button> : <Button>Off</Button>}</div>').length, 1);
  assert.equal(scan('<div><Button>A</Button><Button>B</Button>{on ? <Button>On</Button> : <Button>Off</Button>}</div>').length, 0);
});

test('labels come from text, from conditional strings, or from aria-label', () => {
  const [found] = scan(`<div><Button>Save</Button><Button>{busy ? 'Saving…' : 'Retry'}</Button><IconButton aria-label="Close" /><Button>Four</Button></div>`);
  assert.deepEqual(found.labels, ['Save', 'Saving… / Retry', 'Close', 'Four']);
});

test('TypeScript generics, comparisons and regexes are not mistaken for JSX', () => {
  const source = `
    import { useState } from 'react';
    type Row = Record<string, Array<{ id: number }>>;
    export function Panel({ items }: { items: Array<string> }) {
      const [value, setValue] = useState<string>('');
      const small = items.filter((item) => item.length < 3 && item.length > 0);
      const pattern = /<Button>/g;
      const text = "a < b && <Button>";
      const generic = <T,>(input: T) => input;
      if (small.length < 2) setValue('x');
      return <div><Button>A</Button><Button>B</Button><Button>C</Button><Button>D</Button></div>;
    }`;
  const found = scanSource(source, 'x.tsx');
  assert.equal(found.length, 1);
  assert.equal(found[0].count, 4);
});

test('elements passed as props are scanned as their own parents', () => {
  const found = scan('<Toolbar actions={<div><Button>A</Button><Button>B</Button><Button>C</Button><Button>D</Button></div>} />');
  assert.equal(found.length, 1);
});

test('components with type arguments, like <DataTable<Row>>, are read correctly', () => {
  const source = `export const X = () => (
    <DataTable<Payment, Array<string>> rows={rows} render={(row) => row.id} columns={[{ cell: (row) => <div><Button>A</Button><Button>B</Button><Button>C</Button><Button>D</Button></div> }]} />
  );`;
  assert.equal(parseJsx(source).unclosed, 0);
  assert.equal(scanSource(source, 'x.tsx').length, 1);
});

test('an element that is never closed is detected', () => {
  assert.equal(parseJsx('export const X = () => (<div><section><Button>A</Button></div>);').unclosed, 1);
  assert.equal(parseJsx('export const X = () => (<div><Button>A</Button></div>);').unclosed, 0);
});

test('visibleTogether counts guarded groups by their largest set', () => {
  const guarded = (value, n) => Array.from({ length: n }, () => ({ guards: [`tab === '${value}' && X`] }));
  assert.equal(visibleTogether([...guarded('a', 2), ...guarded('b', 3)]), 3);
  assert.equal(visibleTogether([{}, ...guarded('a', 2), ...guarded('b', 3)]), 4);
});

test('the repository has no group of more than three buttons that is not on the reviewed list', () => {
  const run = spawnSync(process.execPath, ['scripts/audit-button-clusters.mjs', '--check', 'docs/button-clusters.baseline.json'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});

const bare = (jsx) => scanBare(`export const X = () => (${jsx});`, 'x.tsx');

test('a button straight under a paragraph, list or fieldset is reported', () => {
  assert.equal(bare('<div><p>Text</p><Button>Retry</Button></div>').length, 1);
  assert.equal(bare('<form><fieldset>x</fieldset><Button>Save</Button></form>').length, 1);
  assert.equal(bare('<section><ul><li>a</li></ul><PillButton>Open</PillButton></section>').length, 1);
});

test('a run of adjacent buttons is one site, with every label', () => {
  const sites = bare('<div><p>Text</p><Button>One</Button><Button>Two</Button></div>');
  assert.equal(sites.length, 1);
  assert.deepEqual(sites[0].labels, ['One', 'Two']);
});

test('buttons inside ButtonGroup or ButtonRow are fine', () => {
  assert.equal(bare('<div><p>Text</p><ButtonGroup><Button>Retry</Button></ButtonGroup></div>').length, 0);
  assert.equal(bare('<div><p>Text</p><ButtonRow><PillButton>Retry</PillButton></ButtonRow></div>').length, 0);
});

test('a button beside an input or first in its container is not reported', () => {
  assert.equal(bare('<div><input /><Button>Apply</Button></div>').length, 0);
  assert.equal(bare('<div><Button>Save</Button><p>Text</p></div>').length, 0);
});

test('a conditional button under text is still reported', () => {
  assert.equal(bare('<div><p>Text</p>{ok && <Button>Retry</Button>}</div>').length, 1);
});

test('the repo has no bare button that is not on the reviewed list', () => {
  const run = spawnSync(process.execPath, ['scripts/audit-button-clusters.mjs', '--check-bare', 'docs/bare-buttons.baseline.json'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
});
