import { test, expect } from '@playwright/test';
const store = 'http://localhost:15173';
const owner = 'http://localhost:15174';
const pages = {
  Home: store,
  Collection: store + '/shop',
  Checkout: store + '/checkout',
  'Owner dashboard': owner,
};
for (const [title, url] of Object.entries(pages)) {
  test('T01 T29 ' + title, async ({ page }) => {
    test.setTimeout(90000);
    await page.goto(url);
    await expect(page).toHaveTitle(title + ' · अर्चना Candles');
    const logo = page.locator('header .logo img');
    await expect(logo).toHaveAccessibleName('अर्चना Candles');
    await page.evaluate(() => {
      document.querySelectorAll('img').forEach((i) => (i.loading = 'eager'));
    });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      for (const [width, columns] of [
        [320, 1],
        [390, 2],
        [768, 3],
        [1024, 4],
        [1440, 4],
      ]) {
        await page.setViewportSize({ width, height: 860 });
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((i) => i.decode()));
        });
        expect(await logo.evaluate((i) => (i as HTMLImageElement).currentSrc)).toContain(
          width < 768 ? 'seal-' : 'wordmark-'
        );
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        if (title === 'Home' || title === 'Collection')
          expect(
            await page
              .locator('.products')
              .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length)
          ).toBe(columns);
        await page.screenshot({
          path: 'test-results/' + title.split(' ')[0] + '-' + colorScheme + '-' + width + '.png',
          fullPage: true,
        });
      }
    }
  });
}
test('T02 independent preferences and device changes', async ({ page }) => {
  for (const url of [store, owner]) {
    await page.goto(url);
    const theme = page.getByLabel('Theme');
    await expect(theme).toHaveValue('system');
    const logo = page.locator('header .logo img');
    const src = await logo.getAttribute('src');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
    }
    await theme.selectOption('light');
    await page.reload();
    await expect(theme).toHaveValue('light');
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await theme.selectOption('dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await expect(logo).toHaveAttribute('src', src!);
    await theme.selectOption('system');
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await theme.selectOption(url === store ? 'dark' : 'light');
  }
  await page.goto(store);
  await expect(page.getByLabel('Theme')).toHaveValue('dark');
});
test('T28 keyboard, focus, reduced motion, accessible names and magnification', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(store);
  await page.keyboard.press('Tab');
  await expect(page.getByText('Skip to content')).toBeFocused();
  await page.keyboard.press('Tab');
  const menu = page.getByRole('button', { name: 'Menu' });
  await expect(menu).toBeFocused();
  await expect(menu).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.getByRole('link', { name: 'Explore candles' }).click();
  const filter = page.getByRole('button', { name: 'Filters' });
  await filter.press('Enter');
  await page.getByRole('dialog').getByLabel('Scent').selectOption('Rose');
  await expect(page.getByRole('status')).toHaveText('2 results');
  await page.goto(store + '/shop?q=missing');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Bag' }).press('Enter');
  await page.getByText('Continue to checkout').press('Enter');
  await page.locator('summary').press('Enter');
  await expect(
    page.getByText('Shipping costs extra.', { exact: false }).filter({ visible: true })
  ).toBeVisible();
  expect(await page.locator('main').ariaSnapshot()).toContain('textbox "PIN code"');
  await expect(page.getByRole('button', { name: 'Pay ₹1,096.00' })).toBeDisabled();
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const url of Object.values(pages)) {
    await page.goto(url);
    await page.evaluate(() => (document.documentElement.style.zoom = '200%'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      1280
    );
  }
});
test('T28 fallback fonts and dashboard menu', async ({ page }) => {
  await page.route('**/*.woff2', (route) => route.abort());
  await page.setViewportSize({ width: 320, height: 800 });
  for (const url of Object.values(pages)) {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await page.getByRole('button', { name: 'Menu' }).press('Enter');
  await page.getByRole('dialog').getByText('Local mail').press('Enter');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page).toHaveURL(owner + '/#mail');
});
