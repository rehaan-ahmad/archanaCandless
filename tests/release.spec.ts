import { test, expect } from '@playwright/test';
import { signIn } from './signin';
import { screens } from './screens';
test('T22 T28 T29 T30 review local content, publish and pause new orders', async ({ page }) => {
  test.setTimeout(90000);
  await signIn(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const pin = page.getByLabel('Dispatch PIN');
  await pin.fill('110001');
  const pause = page.getByLabel('Pause new orders');
  await pause.check();
  async function save(name: string) {
    await Promise.all([
      page.waitForEvent('load'),
      page.getByRole('button', { name, exact: true }).click(),
    ]);
  }
  await save('Save settings');
  await expect(pause).toBeChecked();
  await screens(page, 'Settings');
  await pause.uncheck();
  await save('Save settings');
  await expect(pause).not.toBeChecked();
  await page.getByRole('link', { name: 'Content', exact: true }).click();
  const section = page.getByRole('combobox', { name: 'Section', exact: true });
  await section.selectOption('care');
  const body = page.getByRole('textbox', { name: 'Text', exact: true });
  const text = 'Review the sample care instructions before use. <strong>Local test</strong>';
  await body.fill(text);
  await save('Save draft');
  await section.selectOption('care');
  await expect(body).toHaveValue(text);
  await page.getByText('Preview', { exact: true }).click();
  await screens(page, 'Content');
  await save('Publish locally');
  await expect(page.locator('option[value="care"]')).toHaveText(/Published/);
  await page.goto('http://localhost:15173/care');
  await expect(page.getByText(text)).toBeVisible();
  await page.goto('http://localhost:15173/policies/delivery');
  await expect(page.getByRole('heading', { name: 'Delivery', exact: true })).toBeVisible();
  await screens(page, 'Policy');
});
