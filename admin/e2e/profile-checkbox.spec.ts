import { expect, test } from '@playwright/test';
import { mockAdminApi, navigateToAdminPath, signInReferenceAdmin } from './admin-fixtures';

// Phone, tablet and desktop: the sign-in tick box must stay small and sit beside its label.
const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1000 },
  { name: 'desktop', width: 1280, height: 900 },
];

for (const size of sizes) {
  test(`profile automatic sign-in tick box is small and beside its label (${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockAdminApi(page);
    await page.route('**/api/v1/auth/auto-sso', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ master_enabled: true, user_enabled: false, admin_allowed: true, effective_enabled: false }),
    }));
    await signInReferenceAdmin(page);
    await navigateToAdminPath(page, '/profile');
    await page.setViewportSize({ width: size.width, height: size.height });

    const box = page.getByRole('checkbox', { name: /automatic sign-in/i });
    await expect(box).toBeVisible();
    const boxRect = await box.boundingBox();
    const labelRect = await page.getByText('Allow automatic sign-in between the admin and nurse apps').boundingBox();
    expect(boxRect!.width, 'tick box is not text-field wide').toBeLessThanOrEqual(32);
    expect(boxRect!.height).toBeLessThanOrEqual(32);
    // Same line: the label starts to the right of the box and overlaps it vertically.
    expect(labelRect!.x).toBeGreaterThanOrEqual(boxRect!.x + boxRect!.width - 1);
    expect(labelRect!.y).toBeLessThan(boxRect!.y + boxRect!.height);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
