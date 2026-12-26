import { signIn } from './signin';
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
    if (url === owner) await signIn(page);
    else {
      if (title === 'Checkout') await seedBag(page);
      await page.goto(url);
    }
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page).toHaveTitle(title + ' · अर्चना Candles');
    const logo = page.locator('header .logo img');
    await expect(logo).toHaveAccessibleName('अर्चना Candles');
    if (title === 'Home' || title === 'Collection')
      await expect(page.locator('article')).toHaveCount(4);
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
        await expect
          .poll(() => logo.evaluate((i) => (i as HTMLImageElement).currentSrc))
          .toContain(width < 768 ? 'seal-' : 'wordmark-');
        await expect
          .poll(() =>
            page.evaluate(async () => {
              await document.fonts.ready;
              const images = [...document.images];
              const sources = images.map((i) => i.currentSrc);
              try {
                await Promise.all(images.map((i) => i.decode()));
              } catch {
                return false;
              }
              return images.every(
                (i, index) => i.naturalWidth > 0 && i.currentSrc === sources[index]
              );
            })
          )
          .toBe(true);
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
    if (url === owner) await signIn(page);
    else await page.goto(url);
    await expect(page.locator('main h1')).toBeVisible();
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
  await expect(filter).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('status')).toHaveText('4 results');
  await seedBag(page);
  await page.goto(store + '/shop?q=missing');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Bag' }).press('Enter');
  await page.getByText('Continue to checkout').press('Enter');
  await page.locator('summary').press('Enter');
  await expect(
    page.getByText('Shipping costs extra.', { exact: false }).filter({ visible: true })
  ).toBeVisible();
  expect(await page.locator('main').ariaSnapshot()).toContain('textbox "PIN code"');
  await expect(page.getByRole('button', { name: 'Review ₹998.00' })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const url of Object.values(pages)) {
    if (url === owner) await signIn(page);
    else await page.goto(url);
    await expect(page.locator('main h1')).toBeVisible();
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
    if (url === owner) await signIn(page);
    else await page.goto(url);
    await expect(page.locator('main h1')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await page.getByRole('button', { name: 'Menu' }).press('Enter');
  await page.getByRole('dialog').getByText('Local mail').press('Enter');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page).toHaveURL(owner + '/#mail');
});
test('T28 responsive dialogs release the page when the trigger disappears', async ({ page }) => {
  for (const [label, from, to] of [
    ['Filters', 390, 768],
    ['Menu', 390, 1024],
    ['Search', 1024, 390],
  ] as const) {
    await page.setViewportSize({ width: from, height: 820 });
    await page.goto(store + '/shop');
    await page.getByRole('button', { name: label }).click();
    await expect(page.locator('dialog:modal')).toHaveCount(1);
    await page.setViewportSize({ width: to, height: 820 });
    await expect(page.locator('dialog:modal')).toHaveCount(0);
    await expect(page.locator('header .logo')).toBeFocused();
    await page.getByRole('button', { name: 'Bag' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
  }
});
test('T22 owner root cannot create a session. Logout revokes it.', async ({ page }) => {
  const response = await page.goto(owner);
  expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  await expect(page.getByRole('heading', { name: 'Owner sign-in' })).toBeVisible();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.screenshot({ path: 'test-results/sign-in-' + colorScheme + '-' + width + '.png' });
    }
  }
  expect((await page.request.get(owner + '/api/v1/owner/summary')).status()).toBe(401);
  await signIn(page);
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'owner_session')).toMatchObject({
    secure: true,
    httpOnly: true,
    sameSite: 'Strict',
  });
  await page.reload();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Local access code')).toBeVisible();
  expect((await page.request.get(owner + '/api/v1/owner/mail')).status()).toBe(401);
});
test('T06 stale quote removes the amount and checkout action', async ({ page }) => {
  await page.route('**/api/v1/price', (route) =>
    route.fulfill({ status: 409, json: { code: 'PRICE_CHANGED' } })
  );
  await seedBag(page);
  await page.goto(store + '/checkout');
  await expect(page.getByRole('alert')).toContainText('order changed');
  await expect(page.getByText(/₹/)).toHaveCount(0);
});
async function seedBag(page: import('@playwright/test').Page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      'bag',
      JSON.stringify([
        { productId: 'p01', revision: 3, quantity: 2, options: { scent: 'rose' }, text: [] },
      ])
    )
  );
}
