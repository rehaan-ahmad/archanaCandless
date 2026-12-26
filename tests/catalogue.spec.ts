import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin';
const store = 'http://localhost:15173';
const owner = 'http://localhost:15174';
const detail = store + '/p/amber-sample';
async function screens(page: Page, name: string) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.querySelectorAll('main img')].map((img) =>
            (img as HTMLImageElement).decode()
          )
        );
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(width);
      await page.screenshot({
        path: 'test-results/' + name + '-' + colorScheme + '-' + width + '.png',
        fullPage: true,
      });
    }
  }
}
test('T03 search, sort, price, Back and clear', async ({ page }) => {
  await page.goto(store + '/shop');
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByLabel('Search candles').filter({ visible: true }).fill('jar');
  await page.getByRole('dialog').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('status')).toHaveText('4 results');
  const filters = page.locator('.filter');
  await filters.getByLabel('Category').selectOption('samples');
  await page.getByLabel('Sort').selectOption('high');
  await expect(page.locator('article h3').first()).toHaveText('Ivory jar');
  await page.getByLabel('Sort').selectOption('low');
  await expect(page.locator('article h3').first()).toHaveText('Rose jar');
  await filters.getByLabel('Max ₹').fill('1');
  await filters.getByText('Apply').click();
  await expect(page.getByRole('alert')).toHaveText('No candles match these filters.');
  await expect(page).toHaveURL(/q=jar&category=samples&sort=low&maxPaise=100/);
  await page.goBack();
  await expect(page.getByRole('status')).toHaveText('4 results');
  await page.goForward();
  await page.getByText('Clear filters').click();
  await expect(page.getByRole('status')).toHaveText('4 results');
  await expect(page).toHaveURL(store + '/shop');
});
test('T07 T08 T22 publish, preview, race edits and hide with a separate visitor', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000);
  await signIn(page);
  await page.goto(owner + '/categories');
  await expect(page.getByLabel('Category name')).toHaveCount(2);
  await page.getByLabel('Category name').first().fill('Review');
  await page.getByLabel('Slug').first().fill('review');
  await page.getByText('Add category').click();
  await expect(page.getByLabel('Category name')).toHaveCount(3);
  await screens(page, 'Categories');
  await page.goto(owner + '/products');
  await expect(page.getByRole('article')).toHaveCount(4);
  await screens(page, 'Products');
  await page.getByText('Add product').click();
  await expect(page.getByLabel(/stock/i)).toHaveCount(0);
  await page.getByLabel('Product name').fill('Amber sample');
  await page.getByLabel('Slug').fill('amber-sample');
  await page.getByLabel('Base price').fill('275.50');
  await page.getByLabel('Category').selectOption({ label: 'Review' });
  await page.getByLabel('Description').fill('Synthetic test candle');
  await page.getByText('Verified details and featured order').click();
  await page.getByLabel('Size').fill('Mini');
  await page.getByLabel('Add photo').setInputFiles('apps/store/images/jar-0.webp');
  await page.getByLabel('Alternative text').fill('A sample jar');
  await page.getByLabel('Add photo').setInputFiles('apps/store/images/jar-1.webp');
  await page.getByLabel('Photo 2 · Alternative text').fill('A second jar');
  await page.getByText('Use as cover').click();
  await expect(page.getByLabel('Cover · Alternative text')).toHaveValue('A second jar');
  await page.getByText('+ Text', { exact: true }).click();
  await page.getByLabel('Option label').fill('Label');
  await page.getByLabel('Text charge').fill('25');
  await page.getByText('+ Single choice').click();
  const group = page
    .locator('fieldset')
    .filter({ has: page.locator('legend').filter({ hasText: 'Single choice' }) })
    .last();
  await group.getByLabel('Option label').fill('Finish');
  await group.getByLabel('Required').check();
  await group.getByLabel('Choice name').fill('Plain');
  await group.getByText('Add choice').click();
  await group.getByLabel('Choice name').last().fill('Gloss');
  await group.getByLabel('Extra charge').last().fill('20');
  await page.getByText('+ Extra', { exact: true }).click();
  await page.getByLabel('Option label').last().fill('Wrap');
  await page.getByLabel('Choice name').last().fill('Paper');
  await page.getByLabel('Extra charge').last().fill('10');
  await page.getByText('Preview product').click();
  await screens(page, 'Editor');
  const src = await page.locator('.photo-row img').first().getAttribute('src');
  const image = store + src!.replace('/api/v1/owner', '');
  expect((await request.get(owner + src)).status()).toBe(403);
  await page.getByText('Save draft').click();
  const row = page.locator('article').filter({ hasText: 'Amber sample' });
  await expect(row).toContainText('Draft');
  const visitor = await browser.newPage();
  await visitor.goto(detail);
  await expect(visitor.getByRole('alert')).toContainText('unavailable');
  expect((await request.get(image)).status()).toBe(403);
  await row.getByText('Publish', { exact: true }).click();
  await expect(row).toContainText('Published');
  await visitor.goto(store + '/shop?category=review&size=Mini');
  await expect(visitor.getByRole('article')).toHaveCount(1);
  await visitor.getByRole('link', { name: 'View Amber sample' }).click();
  await expect(visitor.getByRole('heading', { name: 'Amber sample' })).toBeVisible();
  expect((await request.get(image)).status()).toBe(200);
  await expect(visitor.locator('.product-view img').first()).toHaveAttribute('alt', 'A second jar');
  await visitor.getByRole('button', { name: 'Photo 2' }).click();
  await expect(visitor.locator('.product-view img').first()).toHaveAttribute('alt', 'A sample jar');
  await expect(visitor.getByText('Base price ₹275.50')).toBeVisible();
  await screens(visitor, 'Detail');
  const second = await page.context().newPage();
  await second.goto(owner + '/products');
  await second.locator('article').filter({ hasText: 'Amber sample' }).getByText('Edit').click();
  await row.getByText('Edit').click();
  await page.getByLabel('Product name').fill('Amber sample revised');
  await page.getByText('Save draft').click();
  await expect(row).toContainText('Published with draft');
  await second.getByText('Save draft').click();
  await expect(second.getByRole('alert')).toContainText('This item changed');
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'Amber sample', exact: true })).toBeVisible();
  await row.getByText('Hide').click();
  await expect(row).toContainText('Hidden');
  await visitor.reload();
  await expect(visitor.getByRole('alert')).toContainText('unavailable');
  expect((await request.get(image)).status()).toBe(403);
  await visitor.goto(store + '/shop?q=amber');
  await expect(visitor.getByRole('alert')).toContainText('No candles');
  await row.getByText('Duplicate').click();
  await expect(page.getByLabel('Slug')).toHaveValue('');
  await page.getByLabel('Slug').fill('another-sample');
  await page.getByText('Save draft').click();
  await expect(page.locator('article').filter({ hasText: 'Amber sample' })).toHaveCount(2);
  await visitor.close();
});
