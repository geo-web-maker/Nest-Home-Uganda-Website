/** Walks every practice tour: does each highlighted action, screenshots each step and lists what looks wrong. */
import { expect, test, type FrameLocator, type Page } from '@playwright/test';

const APP = process.env.PRACTICE_APP === 'nurse' ? 'nurse' : 'admin';
const MAX_SECTIONS = 70; // Unused slots are skipped. Raise this if an app gets more tours.
const MAX_STEPS = 25;
const NOISE = /cloudflareinsights|beacon\.min\.js|chrome-extension/;

/** The link check is the only server call the page makes, so it is answered here. No token or backend needed. */
async function openPicker(page: Page) {
  await page.route('**/auth/guide-test-link', (route) => route.fulfill({
    json: { app: APP, expires_at: Math.floor(Date.now() / 1000) + 3600 },
    headers: { 'access-control-allow-origin': new URL(page.url()).origin, 'access-control-allow-credentials': 'true' },
  }));
  await page.goto('/practice-test#script');
  await expect(page.locator('.test-link__grid button').first()).toBeVisible();
}

/** Layout faults that a person would otherwise have to spot by eye. */
const layoutFaults = (frame: FrameLocator) => frame.locator('body').evaluate(() => {
  const faults: string[] = [];
  const card = document.querySelector('.nest-guide-tour__card');
  if (!card) return faults;
  const box = card.getBoundingClientRect();
  if (box.left < 0 || box.top < 0 || box.right > window.innerWidth + 1 || box.bottom > window.innerHeight + 1) faults.push('card is partly off screen');
  const buttons = [...card.querySelectorAll('button')];
  const hidden = buttons.filter((button) => {
    const r = button.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !hit || !button.contains(hit);
  });
  if (hidden.length) faults.push(`card button hidden or covered: ${hidden.map((button) => button.textContent).join(', ')}`);
  const ring = document.querySelector('.nest-guide-tour__ring')?.getBoundingClientRect();
  if (ring) {
    for (const node of document.querySelectorAll<HTMLElement>('header, nav, [class*="bottom"], [class*="topbar"]')) {
      if (!['fixed', 'sticky'].includes(getComputedStyle(node).position) || node.querySelector('.nest-guide-highlight') || node.closest('.nest-guide-highlight') || node.closest('.nest-guide-tour')) continue;
      const bar = node.getBoundingClientRect();
      if (!bar.height || bar.height > window.innerHeight / 2) continue;
      if (ring.left < bar.right && ring.right > bar.left && ring.top < bar.bottom - 1 && ring.bottom > bar.top + 1) { faults.push(`highlight ring overlaps ${node.tagName.toLowerCase()}.${node.className} (ring ${Math.round(ring.top)}-${Math.round(ring.bottom)}, bar ${Math.round(bar.top)}-${Math.round(bar.bottom)})`); break; }
    }
  }
  const cardBox = document.querySelector('.nest-guide-tour__card')?.getBoundingClientRect();
    if (ring && cardBox && ring.height <= cardBox.top - 80 && ring.top < cardBox.bottom && ring.bottom > cardBox.top + 1) faults.push(`tour card covers the highlighted item (ring ${Math.round(ring.top)}-${Math.round(ring.bottom)}, card ${Math.round(cardBox.top)}-${Math.round(cardBox.bottom)})`);
    if (document.documentElement.scrollWidth > window.innerWidth + 1) faults.push('page scrolls sideways');
  return faults;
}, undefined, { timeout: 5_000 }).catch(() => [] as string[]); // The tour may have just closed.

/** Does what the step asks, on the highlighted item. */
async function act(frame: FrameLocator) {
  const target = frame.locator('.nest-guide-highlight').first();
  const own = await target.evaluate((node) => node.matches('input, select, textarea, button, a'));
  const control = own ? target : target.locator('input, select, textarea, button, a').first();
  const found = (await control.count()) ? control : target;
  const kind = await found.evaluate((node) => (node instanceof HTMLInputElement ? node.type : node.tagName.toLowerCase()));
  if (kind === 'select') {
    const values = await found.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
    const current = await found.inputValue();
    await found.selectOption(values.find((value) => value && value !== current) ?? current);
  } else if (['text', 'search', 'email', 'tel', 'textarea', 'number', 'password'].includes(kind)) {
    await found.fill(kind === 'number' ? '1' : kind === 'email' ? 'demo@example.invalid' : 'Demo');
    await found.press('Tab'); // A "change" step only fires once the field loses focus.
  } else if (kind === 'date') {
    await found.fill('2030-01-15');
  } else {
    if (await found.isDisabled()) await target.locator('xpath=ancestor::form[1]').locator('textarea').first().fill('Demo reason', { timeout: 3_000 });
    await found.click({ timeout: 3_000 });
  }
}

for (let index = 0; index < MAX_SECTIONS; index += 1) {
  test(`${APP} tour ${String(index + 1).padStart(2, '0')}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const issues: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => { if (!/\/api\/(edge-ping|v1\/health) due to access control checks/.test(error.message)) errors.push(error.message); });
    page.on('console', (message) => { if (message.type() === 'error' && !NOISE.test(message.text()) && !/\/api\/(edge-ping|v1\/health) due to access control checks/.test(message.text())) errors.push(message.text()); });

    await page.goto('/');
    await openPicker(page);
    const buttons = page.locator('.test-link__grid button');
    test.skip(index >= await buttons.count(), 'No tour in this slot');
    const name = (await buttons.nth(index).innerText()).trim();
    info.annotations.push({ type: 'tour', description: name });
    await buttons.nth(index).click();
    await expect(page.locator('.demo-host--ready'), `${name} did not start`).toBeVisible({ timeout: 50_000 });

    const frame = page.frameLocator('.demo-host iframe');
    const card = frame.locator('.nest-guide-tour__card');
    let ended = false;
    for (let step = 1; step <= MAX_STEPS && !ended; step += 1) {
      // A closing demo takes a moment to leave; treat that as finished.
      await card.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
      if (await page.locator('.demo-host--closing').count() || !(await page.locator('.demo-host').count())) { ended = true; break; }
      await expect(card).toBeVisible();
      const bubble = card.locator('.nest-guide-tour__bubble');
      if (await bubble.count()) await bubble.click();
      const title = await card.locator('#nest-guide-tour-title').innerText();
      await page.waitForTimeout(600); // Let scrolling and the ring settle.
      const where = `${name}, step ${step} "${title}"`;
      await info.attach(`${String(step).padStart(2, '0')} ${title}`, { body: await page.screenshot(), contentType: 'image/png' });

      const primary = card.locator('.nest-guide-tour__primary');
      if (title.startsWith('Well done')) {
        await card.getByRole('button', { name: 'Exit' }).click();
        ended = true;
        break;
      }
      for (const fault of await layoutFaults(frame)) issues.push(`${where}: ${fault}`);
      if (await frame.locator('.nest-guide-tour__missing').count()) issues.push(`${where}: highlight target is missing`);

      const marker = `${await card.locator('.nest-guide-tour__meta span').first().innerText()}|${title}`;
      const now = async () => (await card.count())
        ? `${await card.locator('.nest-guide-tour__meta span').first().innerText({ timeout: 1000 }).catch(() => '')}|${await card.locator('#nest-guide-tour-title').innerText({ timeout: 1000 }).catch(() => '')}`
        : 'closed';
      if (await primary.isEnabled()) {
        const last = (await primary.innerText()).trim() === 'Done';
        await primary.click();
        if (last) { ended = true; break; }
      } else {
        try {
          await act(frame);
          await expect.poll(async () => (await now()) !== marker || await primary.isEnabled(), { timeout: 8_000 }).toBe(true);
          if ((await now()) === marker) await primary.click(); // Typing unlocks Next.
        } catch (error) {
          issues.push(`${where}: the action did not advance (${String(error).split('\n')[0]})`);
          await card.getByRole('button', { name: 'Skip' }).click();
        }
      }
      await page.waitForTimeout(300);
      if (!(await page.locator('.demo-host').count())) ended = true;
    }
    if (!ended) issues.push(`${name}: did not finish within ${MAX_STEPS} steps`);
    issues.push(...errors.map((error) => `${name}: console error: ${error.slice(0, 200)}`));
    await info.attach('issues', { body: issues.join('\n') || 'none', contentType: 'text/plain' });
    expect(issues).toEqual([]);
  });
}
