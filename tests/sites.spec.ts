import { signIn } from './signin';
import { test, expect } from '@playwright/test';
test('T21 storage limit and local audience isolation', async ({ page, request }) => {
  const store = 'http://localhost:15173';
  const owner = 'http://localhost:15174';
  const summary = '/api/v1/owner/summary';
  expect((await request.get(owner + summary)).status()).toBe(401);
  expect(
    (await request.get(store + summary, { headers: { 'x-audience': 'owner' } })).status()
  ).toBe(403);
  expect((await request.get(owner + '/api/v1/catalogue')).status()).toBe(403);
  expect(
    (await request.get(owner, { headers: { origin: 'https://example.invalid' } })).status()
  ).toBe(403);
  expect((await request.post(store + '/api/v1/checkout', { data: {} })).status()).toBe(503);
  for (const [site, url] of Object.entries({ store, owner })) {
    if (site === 'owner') await signIn(page);
    else await page.goto(url);
    await expect(
      page
        .locator('main')
        .getByText(site === 'store' ? 'Rose jar' : 'Storage limit reached. Payments paused.', {
          exact: true,
        })
        .filter({ visible: true })
    ).toBeVisible();
    if (site === 'owner') await expect(page.getByText('No test messages.')).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width
        );
        await page.screenshot({
          path: 'test-results/' + site + '-' + colorScheme + '-' + width + '.png',
        });
      }
    }
  }
});
