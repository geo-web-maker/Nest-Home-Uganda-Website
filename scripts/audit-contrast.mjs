/**
 * Measures text contrast on the nurse and admin screens in dark and light mode, using the practice apps.
 *
 * Setup, once:
 *   (cd nurse && npm ci && npm run build && npx playwright install chromium)
 *   (cd admin && npm ci && npm run build)
 * Run from the repo root (build again first if you changed any code):
 *   node scripts/audit-contrast.mjs                 both apps, both themes
 *   node scripts/audit-contrast.mjs admin dark      one app, one theme
 * Set HEADED=1 to watch it, or CHROME_PATH to use your own Chrome.
 *
 * It writes contrast-report/report.txt and a screenshot of each screen with a problem. Exit code 1 means
 * it found problems or could not open an app.
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(join(root, 'nurse/package.json'));
const { chromium } = require('@playwright/test');
const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const [appArg, themeArg] = process.argv.slice(2);
const apps = appArg ? [appArg] : ['nurse', 'admin'];
const themes = themeArg ? [themeArg] : ['dark', 'light'];
const widths = [390, 768, 1440];
const out = join(root, 'contrast-report');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
// Written line by line, so stopping the run with Ctrl+C keeps what was found so far.
const log = (text) => { console.log(text); appendFileSync(join(out, 'report.txt'), `${text}\n`); };

/** The screens each app has. Detail screens are added as links to them turn up. */
function screensFor(app) {
  if (app === 'nurse') return ['/', '/history', '/timesheets', '/profile', '/documents', '/sync', '/mail', '/app-center', '/guide', '/audit'];
  const nav = readFileSync(join(root, 'admin/src/features/admin/nav.ts'), 'utf8');
  return [...new Set(['/', '/profile', ...[...nav.matchAll(/path: '([^']+)'/g)].map((m) => m[1])])];
}

/**
 * Changes screen through the app's own router. Clicking menu links is unreliable: menus close and panels cover them.
 * Runs inside the practice frame.
 */
function goTo(path) {
  const host = document.getElementById('root');
  const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'));
  const stack = [host[key].stateNode.current];
  while (stack.length) {
    const fiber = stack.pop();
    const navigator = fiber.memoizedProps?.navigator;
    if (navigator?.push) { navigator.push(path); return; }
    if (fiber.sibling) stack.push(fiber.sibling);
    if (fiber.child) stack.push(fiber.child);
  }
  throw new Error('no router found');
}

function scopesFor(app) {
  if (app === 'nurse') return ['field:use', 'mail:use', 'sos:send'];
  const nav = readFileSync(join(root, 'admin/src/features/admin/nav.ts'), 'utf8');
  return [...new Set([...nav.matchAll(/'([a-z_]+:[a-z_:]+)'/g)].map((m) => m[1]))].slice(0, 100);
}

/** The practice app only starts inside a frame that speaks its protocol (shared/guide/protocol.ts). */
function hostPage(app) {
  const start = JSON.stringify({ source: 'nest-demo', type: 'start-tour', tour: 'free', name: 'Demo', scopes: scopesFor(app), isSuperadmin: app === 'admin' });
  return `<!doctype html><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block}</style><iframe name="nest-demo"></iframe><script>
const f=document.querySelector('iframe');addEventListener('message',e=>{const d=e.data;if(d?.source!=='nest-demo')return;if(d.type==='ready')f.contentWindow.postMessage({...${start},session:d.session},location.origin);document.title=d.type;});f.src='/practice.html';</script>`;
}

async function serve(app) {
  const dist = join(root, app, 'dist');
  const host = hostPage(app);
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/host') { res.setHeader('content-type', 'text/html'); return res.end(host); }
    try {
      const body = await readFile(join(dist, normalize(path)));
      res.setHeader('content-type', types[extname(path)] ?? 'application/octet-stream');
      res.end(body);
    } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

/** Colour names a stylesheet asks for but never defines. This is how a dark mode card ends up white. */
function undefinedColours(app) {
  const files = readdirSync(join(root, app, 'src'), { recursive: true })
    .filter((f) => /\.(css|tsx?)$/.test(f) && !/\.test\./.test(f))
    .map((f) => ({ name: join(app, 'src', f), text: readFileSync(join(root, app, 'src', f), 'utf8') }));
  const defined = new Set(files.flatMap((f) => [...f.text.matchAll(/(--[\w-]+)['"]?\s*:/g)].map((m) => m[1])));
  return files.filter((f) => f.name.endsWith('.css')).flatMap((f) => f.text.split('\n').flatMap((line, i) =>
    [...line.matchAll(/(?<![\w-])(color|background|background-color)\s*:\s*var\((--[\w-]+)/g)]
      .filter((m) => !defined.has(m[2]))
      .map((m) => `${f.name}:${i + 1} ${m[1]} uses ${m[2]}`)));
}

async function audit(browser, app, theme, width, url, problems) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce' });
  const page = await context.newPage();
  let screens = 0;
  try {
    await page.goto(url);
    await page.waitForFunction(() => document.title === 'tour-started', null, { timeout: 30_000 });
    const frame = page.frames()[1];
    await page.waitForTimeout(1500);

    const check = async (name) => {
      await frame.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await page.waitForTimeout(400);
      if (!(await frame.evaluate(() => Boolean(window.axe)))) await frame.evaluate(axe);
      const bad = await frame.evaluate(async () => (await window.axe.run(document, { runOnly: ['color-contrast'] })).violations
        .flatMap((v) => v.nodes.map((n) => ({ target: n.target.join(' '), data: n.any[0]?.data, text: (document.querySelector(n.target[0])?.textContent ?? '').trim().slice(0, 50) }))));
      screens += 1;
      if (!bad.length) return;
      const shot = `${app}-${theme}-${width}-${name.replace(/[^a-z0-9]+/gi, '_')}.png`;
      await page.screenshot({ path: join(out, shot) });
      for (const b of bad) {
        const key = `${app} ${theme}: ${b.data?.fgColor} on ${b.data?.bgColor}, ${b.data?.contrastRatio}:1, ${b.target.replace(/:nth-child\(\d+\)/g, '')}`;
        if (problems.has(key)) continue;
        problems.set(key, `"${b.text}" (${shot})`);
        log(`  PROBLEM ${key} "${b.text}" (${shot})`);
      }
    };

    await check('home');

    // Nurse dialogs that open from the home screen.
    if (app === 'nurse') {
      for (const label of ['+ Unscheduled visit', 'Add note', 'Leave visit']) {
        const button = frame.getByRole('button', { name: label }).filter({ visible: true }).first();
        if (!(await button.count())) continue;
        await button.click();
        await check(label);
        await page.keyboard.press('Escape');
        const close = frame.getByRole('dialog').getByRole('button', { name: /^(cancel|close)$/i }).first();
        if (await close.count()) await close.click();
      }
    }

    // Every screen, then one detail screen of each kind that is linked from them.
    const queue = screensFor(app);
    const kind = (path) => path.replace(/[^/]*(DEMO|\d)[^/]*/g, ':id');
    const seen = new Set(queue.map(kind));
    for (let i = 0; i < queue.length; i += 1) {
      const path = queue[i];
      try {
        await frame.evaluate(goTo, path);
        await page.waitForTimeout(600);
        await check(path);
        const hrefs = await frame.locator('a[href^="/"]').evaluateAll((els) => els.map((e) => e.getAttribute('href').split(/[?#]/)[0]));
        for (const href of hrefs) {
          if (seen.has(kind(href)) || href.startsWith('/admin')) continue;
          seen.add(kind(href));
          queue.push(href);
        }
      } catch (error) {
        log(`  could not check ${app} ${theme} ${width} ${path}: ${error.message.split('\n')[0]}`);
      }
    }
  } finally {
    log(`${app} ${theme} ${width}px: ${screens} screens checked`);
    await context.close();
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: !process.env.HEADED });
const problems = new Map();
let failed = false;
for (const app of apps) {
  if (!existsSync(join(root, app, 'dist/practice.html'))) { log(`${app}: no build found. Run npm run build in ${app}/ first.`); failed = true; continue; }
  const server = await serve(app);
  const url = `http://127.0.0.1:${server.address().port}/host`;
  for (const theme of themes) for (const width of widths) {
    try { await audit(browser, app, theme, width, url, problems); }
    catch (error) { log(`${app} ${theme} ${width}px: stopped, ${error.message.split('\n')[0]}`); failed = true; }
  }
  server.close();
}
await browser.close();

log(`\nContrast problems: ${problems.size} (listed above as PROBLEM)`);
for (const app of apps) {
  const missing = undefinedColours(app);
  if (!missing.length) continue;
  log(`\nColour names ${app} uses but never defines. Check these by eye, some have a safe fallback:`);
  for (const item of missing) log(`  ${item}`);
}
log('\nReport: contrast-report/report.txt');
process.exit(problems.size || failed ? 1 : 0);
