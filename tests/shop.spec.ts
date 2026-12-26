import { test, expect } from '@playwright/test';
import { screens } from './screens';
const store = 'http://localhost:15173';
test('T05 T06 T30 distinct gifts and private details', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(store + '/p/rose-jar');
  for (const label of ['For Mira', 'अर्चना']) {
    await page.getByLabel('Rose ·').check();
    await page.getByLabel('Label ·').fill(label);
    if (label === 'For Mira') {
      await page.getByLabel('Quantity').fill('2');
      await expect(page.locator('main').getByText(/each · ₹1,096.00/)).toBeVisible();
      await screens(page, 'Personalise');
    }
    await page.getByRole('button', { name: 'Add to bag' }).click();
    await expect(page.locator('main').getByText('Product amount due today')).toBeVisible();
    if (label === 'For Mira') {
      await page.locator('main').getByText('Continue shopping').click();
      await page.getByLabel('View Rose jar').click();
    }
  }
  await page.locator('main').getByText('Edit', { exact: true }).first().click();
  await page.getByLabel('Label ·').fill('Second');
  await page.locator('main').getByText('Save changes').click();
  await expect(page.locator('main .line')).toHaveCount(2);
  await expect(page.locator('main .line').last()).toContainText('अर्चना');
  await screens(page, 'Bag');
  await page.locator('main').getByText('Continue to checkout').click();
  for (const [name, value] of Object.entries({
    name: 'Test',
    email: 'buyer@example.invalid',
    phone: '+91 90000 00000',
    address1: 'Test street',
    city: 'Test',
    state: 'Delhi',
    pin: '012345',
  }))
    await page.locator('input[name=' + name + ']').fill(value);
  await page.getByLabel('I accept').check();
  await page.getByRole('button', { name: /Review ₹/ }).click();
  await expect(page.getByRole('alert')).toContainText('PIN');
  await page.locator('main').getByText('Return to bag').click();
  await page.locator('main').getByText('Continue to checkout').click();
  await expect(page.getByLabel('PIN code')).toHaveValue('012345');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /Second|अर्चना|buyer@/
  );
  await page.reload();
  await expect(page.getByRole('button', { name: 'Review' })).toBeDisabled();
  await page.locator('main').getByText('Return to bag').click();
  await expect(page.locator('main .line')).toHaveCount(2);
  await expect(page.getByRole('alert')).toContainText('private label');
  await page.locator('main').getByText('Remove', { exact: true }).first().click();
  await expect(page.locator('main .line')).toHaveCount(1);
});
