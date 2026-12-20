#!/usr/bin/env node
/**
 * Finds places where more than three buttons sit together as siblings in the same JSX parent.
 *
 * Why: more choices side by side slow people down (Hick's law) and make small touch targets
 * easy to miss. The rule of thumb used here is one primary action, at most two secondary
 * actions, and everything else behind a "More" menu. See docs/UI_RULES.md.
 *
 * Usage (from the repo root):
 *   node scripts/audit-button-clusters.mjs                    readable report, exit 0
 *   node scripts/audit-button-clusters.mjs --max 3            change the threshold (default 3)
 *   node scripts/audit-button-clusters.mjs --json             machine-readable report
 *   node scripts/audit-button-clusters.mjs --check docs/button-clusters.baseline.json
 *                                                             exit 1 if a cluster is not in the baseline
 *   node scripts/audit-button-clusters.mjs --write-baseline docs/button-clusters.baseline.json
 *   node scripts/audit-button-clusters.mjs --check-bare docs/bare-buttons.baseline.json
 *                                                             exit 1 if a button sits under text outside ButtonGroup / ButtonRow
 *   node scripts/audit-button-clusters.mjs --write-bare-baseline docs/bare-buttons.baseline.json
 *
 * It is a heuristic reader, not a compiler: it understands JSX, conditionals (`&&`, `?:`) and
 * `.map()` well enough to count siblings, and it reports what it cannot be sure of ("conditional",
 * "repeated") so a person can judge. No dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_DIRS = ['admin/src', 'nurse/src', 'frontend/src', 'frontend-thread/src', 'shared'];
// Generated copies are skipped so each button is counted once, where it is really edited:
// `_shared` (copied from frontend/src) and `*/src/shared/mail-rich` (copied from shared/mail-rich).
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', 'playwright-report', 'test-results', '_shared', '.git']);
const MIRRORS = ['admin/src/shared/mail-rich', 'nurse/src/shared/mail-rich'];
const FRAGMENTS = new Set(['', 'Fragment', 'React.Fragment']);

/** `button`, `Button`, `IconButton`, `ToolbarButton`... */
export function isButtonLike(name) {
  return name === 'button' || /(^|\.)[A-Za-z]*Button$/.test(name);
}

/* ------------------------------------------------------------------ parsing */

class Reader {
  constructor(source) {
    this.s = source;
    this.i = 0;
    this.detached = []; // elements that appear inside props (icon={<X/>}); they are scanned as their own parents
    this.exclusiveCount = 0;
    this.unclosed = 0; // elements still open at the end of the file: the sign of a broken or misread file
    this.lineStarts = [0];
    for (let n = 0; n < source.length; n += 1) if (source[n] === '\n') this.lineStarts.push(n + 1);
  }

  lineOf(index) {
    let low = 0;
    let high = this.lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (this.lineStarts[mid] <= index) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  }

  skipString(quote) {
    const { s } = this;
    this.i += 1;
    while (this.i < s.length && s[this.i] !== quote) this.i += s[this.i] === '\\' ? 2 : 1;
    this.i += 1;
  }

  skipTemplate(found) {
    const { s } = this;
    this.i += 1;
    while (this.i < s.length && s[this.i] !== '`') {
      if (s[this.i] === '\\') this.i += 2;
      else if (s[this.i] === '$' && s[this.i + 1] === '{') {
        this.i += 2;
        found.push(...this.parseJs('}').found);
        if (s[this.i] === '}') this.i += 1;
      } else this.i += 1;
    }
    this.i += 1;
  }

  skipRegex() {
    const { s } = this;
    this.i += 1;
    let inClass = false;
    while (this.i < s.length && s[this.i] !== '\n') {
      const c = s[this.i];
      if (c === '\\') this.i += 2;
      else if (c === '[') { inClass = true; this.i += 1; }
      else if (c === ']') { inClass = false; this.i += 1; }
      else if (c === '/' && !inClass) { this.i += 1; break; }
      else this.i += 1;
    }
    while (/[a-z]/.test(this.s[this.i] ?? '')) this.i += 1; // flags
  }

  /** Is the `<` at this.i the start of a JSX element rather than a comparison or a type argument? */
  looksLikeJsx(js) {
    const next = this.s[this.i + 1];
    if (!(next === '>' || /[A-Za-z_$]/.test(next ?? ''))) return false;
    const tail = js.slice(-24).trimEnd();
    if (tail === '') return true;
    if ('(,=?:&|{};[>!'.includes(tail.at(-1))) return true;
    return /\b(return|default|case|else|yield|await)$/.test(tail);
  }

  /**
   * Reads JavaScript up to the closing bracket that ends this expression (not consumed).
   * Returns the JSX elements found at the top level of the expression, and the non-JSX text (to spot `&&`, `?`, `.map(`).
   */
  parseJs(closer) {
    const { s } = this;
    const found = [];
    const strings = []; // string literals in this expression; the best label when a button's text is conditional
    let js = '';
    let raw = ''; // like js, but string literals keep their text: `screen === 'nurses' && X`
    let depth = 0;
    while (this.i < s.length) {
      const c = s[this.i];
      const n = s[this.i + 1];
      if (c === '/' && n === '/') { while (this.i < s.length && s[this.i] !== '\n') this.i += 1; continue; }
      if (c === '/' && n === '*') { const end = s.indexOf('*/', this.i + 2); this.i = end < 0 ? s.length : end + 2; continue; }
      if (c === '"' || c === "'") {
        const from = this.i + 1;
        this.skipString(c);
        strings.push(s.slice(from, this.i - 1));
        raw += `${c}${s.slice(from, this.i - 1)}${c}`;
        js += 'S';
        continue;
      }
      if (c === '`') { this.skipTemplate(found); js += 'S'; raw += 'S'; continue; }
      if (c === '/') {
        const prev = js.slice(-24).trimEnd().at(-1);
        if (prev === undefined || '(,=:[!&|?{};'.includes(prev)) { this.skipRegex(); js += 'R'; raw += 'R'; continue; }
      }
      if (c === '(' || c === '[' || c === '{') { depth += 1; js += c; raw += c; this.i += 1; continue; }
      if (c === ')' || c === ']' || c === '}') {
        if (depth === 0) {
          if (closer === null) { this.i += 1; continue; }
          return { found, js, raw, strings };
        }
        depth -= 1; js += c; raw += c; this.i += 1; continue;
      }
      if (c === '<' && this.looksLikeJsx(js)) {
        const node = this.parseElement();
        if (node) { found.push(node); js += 'X'; raw += 'X'; continue; }
      }
      js += c;
      raw += c;
      this.i += 1;
    }
    return { found, js, raw, strings };
  }

  parseElement() {
    const { s } = this;
    const start = this.i;
    const node = { name: '', start, end: start, line: this.lineOf(start), attrs: '', children: [], text: '', exprs: [], selfClosing: false, cond: false, mapped: false };
    this.i += 1;
    const nameMatch = /[A-Za-z_$][\w$.:-]*/y;
    nameMatch.lastIndex = this.i;
    const found = nameMatch.exec(s);
    if (found) { node.name = found[0]; this.i += node.name.length; }
    else if (s[this.i] !== '>') { this.i = start; return null; }
    if (node.name && /^\s*,|^\s+extends\b/.test(s.slice(this.i, this.i + 14))) { this.i = start; return null; } // generic arrow `<T,>`
    // Type arguments on a component: `<DataTable<Row> columns={...}>`. Skip them, or their `>` looks like the end of the tag.
    if (node.name && s[this.i] === '<') {
      let angle = 0;
      while (this.i < s.length) {
        const c = s[this.i];
        if (c === '=' && s[this.i + 1] === '>') { this.i += 2; continue; } // arrow type `(a) => b`
        if (c === '<') angle += 1;
        else if (c === '>') { angle -= 1; if (angle === 0) { this.i += 1; break; } }
        this.i += 1;
      }
    }

    // Attributes.
    while (this.i < s.length) {
      const c = s[this.i];
      if (/\s/.test(c)) { this.i += 1; continue; }
      if (c === '/' && s[this.i + 1] === '>') { this.i += 2; node.selfClosing = true; node.end = this.i; return node; }
      if (c === '>') { this.i += 1; break; }
      if (c === '{') {
        this.i += 1;
        const inner = this.parseJs('}');
        if (s[this.i] === '}') this.i += 1;
        this.detached.push(...inner.found);
        node.attrs += `{${inner.js.slice(0, 60)}}`;
        continue;
      }
      if (c === '"' || c === "'") {
        const from = this.i;
        this.skipString(c);
        node.attrs += s.slice(from, this.i);
        continue;
      }
      node.attrs += c;
      this.i += 1;
    }

    // Children.
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === '<') {
        if (s[this.i + 1] === '/') { node.closeStart = this.i; const end = s.indexOf('>', this.i); this.i = end < 0 ? s.length : end + 1; node.end = this.i; return node; }
        const child = this.parseElement();
        if (child) { node.children.push(child); continue; }
        node.text += c;
        this.i += 1;
        continue;
      }
      if (c === '{') {
        this.i += 1;
        const inner = this.parseJs('}');
        if (s[this.i] === '}') this.i += 1;
        const cond = /&&|\?(?!\.)|\|\|/.test(inner.js);
        const mapped = /\.(map|flatMap)\s*\(/.test(inner.js);
        // `a ? <A/> : <B/>` shows one branch, never both.
        const ternary = inner.found.length >= 2 && /\?(?!\.)/.test(inner.js) && inner.js.includes(':');
        const group = ternary ? (this.exclusiveCount += 1) : 0;
        for (const child of inner.found) {
          child.cond ||= cond;
          child.mapped ||= mapped;
          child.guards = [...(child.guards ?? []), inner.raw];
          if (group) child.exclusive = [...(child.exclusive ?? []), group];
          node.children.push(child);
        }
        if (inner.found.length === 0) {
          const label = inner.strings.length ? inner.strings.join(' / ') : inner.js.trim();
          if (label) node.exprs.push(label);
        }
        continue;
      }
      node.text += c;
      this.i += 1;
    }
    this.unclosed += 1;
    (this.unclosedAt ??= []).push(`${node.name || 'Fragment'}@${node.line}`);
    return node;
  }
}

/** All JSX trees in a source file. */
export function parseJsx(source) {
  const reader = new Reader(source);
  const top = reader.parseJs(null);
  return { roots: [...top.found, ...reader.detached], reader, unclosed: reader.unclosed, unclosedAt: reader.unclosedAt ?? [] };
}

/* ----------------------------------------------------------------- analysis */

function effectiveChildren(node) {
  const out = [];
  for (const child of node.children) {
    if (FRAGMENTS.has(child.name)) {
      for (const inner of effectiveChildren(child)) {
        out.push({
          ...inner,
          cond: inner.cond || child.cond,
          mapped: inner.mapped || child.mapped,
          guards: [...(child.guards ?? []), ...(inner.guards ?? [])],
          exclusive: [...(child.exclusive ?? []), ...(inner.exclusive ?? [])],
        });
      }
    } else out.push(child);
  }
  return out;
}

function labelOf(node) {
  const aria = /aria-label=(?:"([^"]*)"|'([^']*)')/.exec(node.attrs);
  const text = collectText(node).replace(/\s+/g, ' ').trim();
  const label = text || (aria ? aria[1] ?? aria[2] : '') || node.exprs.join(' ').slice(0, 32) || '(icon)';
  return label.length > 40 ? `${label.slice(0, 37)}...` : label;
}

function collectText(node) {
  return node.text + node.children.map(collectText).join(' ');
}

const SWITCH = /([A-Za-z_$][\w$.]*)\s*===\s*(['"])([^'"]*)\2/;

/** Buttons that are never on screen together count once: `a ? <A/> : <B/>` shows one of them. */
function slots(buttons) {
  const seen = new Set();
  let n = 0;
  for (const b of buttons) {
    if (!b.exclusive?.length) { n += 1; continue; }
    const id = b.exclusive.join(',');
    if (!seen.has(id)) { seen.add(id); n += 1; }
  }
  return n;
}

/**
 * The most buttons a person can see at once. Buttons guarded by different values of the same variable
 * (`screen === 'nurses'` versus `screen === 'visits'`) never appear together, so only the largest such set counts.
 */
export function visibleTogether(buttons) {
  const free = [];
  const switches = new Map(); // variable -> value -> buttons
  for (const button of buttons) {
    const hit = (button.guards ?? []).map((guard) => SWITCH.exec(guard)).find(Boolean);
    if (!hit) { free.push(button); continue; }
    const [, variable, , value] = hit;
    if (!switches.has(variable)) switches.set(variable, new Map());
    const byValue = switches.get(variable);
    byValue.set(value, [...(byValue.get(value) ?? []), button]);
  }
  let total = slots(free);
  for (const byValue of switches.values()) total += Math.max(...[...byValue.values()].map(slots));
  return total;
}

/** Clusters of more than `max` button-like siblings in `source`. */
export function scanSource(source, file = '<memory>', max = 3) {
  const { roots, reader } = parseJsx(source);
  const clusters = [];
  const visit = (node) => {
    const kids = effectiveChildren(node);
    const buttons = kids.filter((kid) => isButtonLike(kid.name));
    const visible = buttons.length > max ? visibleTogether(buttons) : 0;
    if (visible > max) {
      clusters.push({
        file,
        line: node.line,
        parent: node.name || 'Fragment',
        count: visible,
        total: buttons.length,
        conditional: buttons.filter((b) => b.cond).length,
        repeated: buttons.filter((b) => b.mapped).length,
        labels: buttons.map(labelOf),
      });
    }
    kids.forEach(visit);
  };
  roots.forEach(visit);
  void reader;
  return clusters;
}

export function clusterKey(cluster) {
  return `${cluster.file}::${cluster.parent}::${cluster.labels.join('|')}`;
}


/* ------------------------------------------------------------- bare buttons */

/** Components that are a row of buttons and add their own space above. */
export const BUTTON_ROWS = new Set(['ButtonGroup', 'ButtonRow']);
const TEXT_BLOCKS = new Set(['p', 'h2', 'h3', 'h4', 'h5', 'h6', 'fieldset', 'ul', 'ol', 'dl', 'pre', 'small', 'table', 'Banner', 'Checkbox']);

/**
 * Buttons placed straight after a block of text, a list or a fieldset, outside a ButtonGroup / ButtonRow.
 * Paragraphs have no margin, so such a button touches the text above it. Use ButtonGroup (admin, public site)
 * or ButtonRow (nurse), which add the space themselves. Returns one entry per run of adjacent buttons.
 */
export function scanBare(source, file = '<memory>') {
  const { roots } = parseJsx(source);
  const found = [];
  const visit = (node) => {
    if (BUTTON_ROWS.has(node.name)) return; // buttons in a row are spaced by the row; nested rows are checked as their own parents below
    const kids = effectiveChildren(node);
    for (let i = 1; i < kids.length; i += 1) {
      if (!isButtonLike(kids[i].name) || !TEXT_BLOCKS.has(kids[i - 1].name)) continue;
      let last = i;
      while (last + 1 < kids.length && isButtonLike(kids[last + 1].name)) last += 1;
      found.push({
        file, line: kids[i].line, parent: node.name || 'Fragment', after: kids[i - 1].name,
        labels: kids.slice(i, last + 1).map(labelOf), start: kids[i].start, end: kids[last].end, parentAttrs: node.attrs,
      });
      i = last;
    }
    kids.forEach(visit);
  };
  roots.forEach(visit);
  return found;
}

export function bareKey(site) {
  return `${site.file}::${site.parent}::${site.after}::${site.labels.join('|')}`;
}

export function scanRepoBare(root) {
  const found = [];
  for (const dir of SOURCE_DIRS) {
    const full = path.join(root, dir);
    if (fs.existsSync(full)) walk(full, found);
  }
  const sites = [];
  for (const file of found.sort()) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    if (MIRRORS.some((mirror) => rel.startsWith(`${mirror}/`))) continue;
    sites.push(...scanBare(fs.readFileSync(file, 'utf8'), rel));
  }
  return sites;
}

/* --------------------------------------------------------------------- files */

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx$/.test(entry.name) && !/\.(test|spec)\.tsx$/.test(entry.name)) out.push(full);
  }
}

export function scanRepo(root, max = 3) {
  const found = [];
  for (const dir of SOURCE_DIRS) {
    const full = path.join(root, dir);
    if (fs.existsSync(full)) walk(full, found);
  }
  const files = found.filter((file) => {
    const rel = path.relative(root, file).split(path.sep).join('/');
    return !MIRRORS.some((mirror) => rel.startsWith(`${mirror}/`));
  });
  const clusters = [];
  for (const file of files.sort()) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    clusters.push(...scanSource(fs.readFileSync(file, 'utf8'), rel, max));
  }
  return { filesScanned: files.length, clusters: clusters.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file) || a.line - b.line) };
}

/* ----------------------------------------------------------------------- CLI */

function main(argv) {
  const flag = (name) => argv.includes(name);
  const value = (name) => { const at = argv.indexOf(name); return at >= 0 ? argv[at + 1] : undefined; };
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const max = Number(value('--max') ?? 3);
  const bareBaseline = value('--check-bare');
  const writeBare = value('--write-bare-baseline');
  if (bareBaseline || writeBare) {
    const sites = scanRepoBare(root);
    if (writeBare) {
      fs.writeFileSync(path.resolve(root, writeBare), `${JSON.stringify({ keys: sites.map(bareKey).sort() }, null, 2)}\n`);
      console.log(`Wrote ${sites.length} known bare buttons to ${writeBare}`);
      return 0;
    }
    const known = new Set(JSON.parse(fs.readFileSync(path.resolve(root, bareBaseline), 'utf8')).keys);
    const fresh = sites.filter((site) => !known.has(bareKey(site)));
    if (fresh.length === 0) {
      console.log(`OK: no new bare buttons under text (${sites.length} known).`);
      return 0;
    }
    console.error(`FAIL: ${fresh.length} button(s) sit straight under text, a list or a fieldset outside a button row. Wrap them in ButtonGroup (admin, public site) or ButtonRow (nurse), see docs/UI_RULES.md.`);
    for (const site of fresh) console.error(`  ${site.file}:${site.line}  <${site.parent}> after <${site.after}>  ${site.labels.join(' | ')}`);
    return 1;
  }
  const { filesScanned, clusters } = scanRepo(root, max);

  const writeTo = value('--write-baseline');
  if (writeTo) {
    fs.writeFileSync(path.resolve(root, writeTo), `${JSON.stringify({ max, keys: clusters.map(clusterKey).sort() }, null, 2)}\n`);
    console.log(`Wrote ${clusters.length} known clusters to ${writeTo}`);
    return 0;
  }

  const checkAgainst = value('--check');
  if (checkAgainst) {
    const known = new Set(JSON.parse(fs.readFileSync(path.resolve(root, checkAgainst), 'utf8')).keys);
    const fresh = clusters.filter((cluster) => !known.has(clusterKey(cluster)));
    if (fresh.length === 0) {
      console.log(`OK: no new groups of more than ${max} buttons (${clusters.length} known, ${filesScanned} files scanned).`);
      return 0;
    }
    console.error(`FAIL: ${fresh.length} new group(s) of more than ${max} buttons. Keep one primary and at most two secondary actions; move the rest into a "More" menu (docs/UI_RULES.md).`);
    for (const cluster of fresh) console.error(`  ${cluster.file}:${cluster.line}  <${cluster.parent}>  ${cluster.count} buttons: ${cluster.labels.join(' | ')}`);
    return 1;
  }

  if (flag('--json')) {
    console.log(JSON.stringify({ max, filesScanned, clusters }, null, 2));
    return 0;
  }

  console.log(`Groups of more than ${max} buttons visible together: ${clusters.length} (${filesScanned} files scanned)\n`);
  for (const cluster of clusters) {
    const notes = [cluster.conditional ? `${cluster.conditional} conditional` : '', cluster.repeated ? `${cluster.repeated} repeated` : ''].filter(Boolean).join(', ');
    const of = cluster.total > cluster.count ? ` of ${cluster.total} in code` : '';
    console.log(`${String(cluster.count).padStart(2)}  ${cluster.file}:${cluster.line}  <${cluster.parent}>${of}${notes ? `  (${notes})` : ''}`);
    console.log(`      ${cluster.labels.join(' | ')}`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
