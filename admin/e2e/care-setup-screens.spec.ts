import { expect, test, type Page } from '@playwright/test';
import { mockAdminApi, navigateToAdminPath, signInReferenceAdmin } from './admin-fixtures';
import { json } from './helpers';

/**
 * Phone, tablet and desktop checks for the go-live screens: Care readiness, Data requests,
 * Data and retention, Backups and hosting. Not part of the unit run; `npm run test:e2e` runs it.
 */
const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1280, height: 900 },
] as const;

const routes = [
  { path: '/care/readiness', title: 'Care readiness' },
  { path: '/care/data-requests', title: 'Data requests' },
  { path: '/care/data-retention', title: 'Data and retention' },
  { path: '/backups', title: 'Backups and hosting health' },
] as const;

const READINESS = {
  ready: false,
  items: [
    { id: 'care.module_enabled', label: 'Care Module Enabled', status: 'missing' },
    { id: 'field.max_accuracy_m', label: 'Field Max Accuracy M', status: 'set' },
    { id: 'privacy.notice_text', label: 'Privacy Notice Text', status: 'missing' },
    { id: 'privacy.notice_version', label: 'Privacy Notice Version', status: 'missing' },
    { id: 'retention.coordinates_months', label: 'Retention Coordinates Months', status: 'missing' },
    { id: 'retention.photos_months', label: 'Retention Photos Months', status: 'missing' },
    { id: 'retention.sos_months', label: 'Retention Sos Months', status: 'missing' },
    { id: 'retention.requests_months', label: 'Retention Requests Months', status: 'missing' },
    { id: 'ops.database_tier_ok', label: 'Ops Database Tier Ok', status: 'missing' },
    { id: 'ops.restore_test_passed', label: 'Ops Restore Test Passed', status: 'missing' },
    { id: 'ops.database_off_m0', label: 'Ops Database Off M0', status: 'missing' },
  ],
};
const SETTINGS = { items: READINESS.items.map((item) => ({ id: item.id, type: item.id.startsWith('ops.') || item.id === 'care.module_enabled' ? 'boolean' : item.id.startsWith('retention.') || item.id.startsWith('field.') ? 'integer' : 'text', value: item.id.startsWith('field.') ? 100 : item.id.startsWith('retention.') ? 0 : item.id.startsWith('ops.') || item.id === 'care.module_enabled' ? false : '' })) };
const CLIENTS = { items: [{ id: 'c-1001', display_name: 'Amina Kato' }, { id: 'c-1002', display_name: 'Zawadi Namuli' }] };

async function mockSetupApi(page: Page) {
  await mockAdminApi(page);
  // Routes added later win, so these replace the empty care answers from mockAdminApi.
  await page.route('**/api/v1/admin/care/readiness', (route) => json(200, READINESS)(route));
  await page.route('**/api/v1/admin/care/settings', (route) => json(200, SETTINGS)(route));
  await page.route('**/api/v1/admin/care/clients', (route) => json(200, CLIENTS)(route));
}

for (const size of sizes) {
  for (const route of routes) {
    test.describe(`${route.path} on ${size.name}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await mockSetupApi(page);
        await signInReferenceAdmin(page);
        await navigateToAdminPath(page, route.path);
        await page.setViewportSize({ width: size.width, height: size.height });
        await expect(page.getByRole('main').getByRole('heading', { level: 1, name: route.title })).toBeVisible();
      });

      test('does not scroll sideways', async ({ page }) => {
        const d = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
        expect(d.content).toBeLessThanOrEqual(d.viewport + 1);
      });

      test('has one icon Refresh at the top right, at least 44px', async ({ page }) => {
        const refresh = page.getByRole('main').getByRole('button', { name: 'Refresh' });
        await expect(refresh).toHaveCount(1);
        await expect(refresh).toHaveText('');
        const box = (await refresh.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x + box.width / 2).toBeGreaterThan(size.width / 2);
        const h1 = (await page.getByRole('main').getByRole('heading', { level: 1 }).boundingBox())!;
        expect(box.y).toBeLessThan(h1.y + h1.height + 8);
      });

      test('has no oversized gap between the title and the first block', async ({ page }) => {
        const gap = await page.evaluate(() => {
          const header = document.querySelector('[data-page-header]') as HTMLElement | null;
          const next = header?.nextElementSibling as HTMLElement | null;
          if (!header || !next) return null;
          return next.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
        });
        expect(gap).not.toBeNull();
        expect(gap!).toBeLessThanOrEqual(24);
      });

      test('every button in the page is at least 44px tall', async ({ page }) => {
        const heights = await page.getByRole('main').getByRole('button').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)).filter((h) => h > 0));
        for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
      });
    });
  }

  test(`data requests lists clients by name and ID on ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockSetupApi(page);
    await signInReferenceAdmin(page);
    await navigateToAdminPath(page, '/care/data-requests');
    await page.setViewportSize({ width: size.width, height: size.height });
    const picker = page.getByRole('combobox', { name: 'Client' });
    await expect(picker).toBeVisible();
    await expect(picker.locator('option')).toHaveText(['Choose a client', 'Amina Kato (c-1001)', 'Zawadi Namuli (c-1002)']);
    await expect(page.getByRole('button', { name: 'Preview export' })).toBeDisabled();
    await picker.selectOption('c-1002');
    await expect(page.getByRole('button', { name: 'Preview export' })).toBeEnabled();
    await expect(page.getByText('c-1002', { exact: true })).toBeVisible();
  });

  test(`care readiness lets every missing item be finished on ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockSetupApi(page);
    await signInReferenceAdmin(page);
    await navigateToAdminPath(page, '/care/readiness');
    await page.setViewportSize({ width: size.width, height: size.height });
    await expect(page.getByRole('status').first()).toContainText('1 of 11 go-live checks done');
    const todo = page.locator('[data-status="todo"]');
    expect(await todo.count()).toBe(10);
    for (let i = 0; i < 10; i += 1) {
      await expect(todo.nth(i).getByRole('button', { name: /^Save/ })).toBeVisible();
    }
  });
}
