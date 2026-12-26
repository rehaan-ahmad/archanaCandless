import { test, expect } from '@playwright/test';
import { screens } from './screens';
test('T09 T12 T30 reconnect and check before retry', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('http://localhost:15173/p/rose-jar');
  await page.getByLabel('Rose ·').check();
  await page.getByLabel('Label ·').fill('अर्चना');
  await page.getByLabel('Quantity').fill('2');
  await page.getByRole('button', { name: 'Add to bag' }).click();
  await page.locator('main').getByText('Continue to checkout').click();
  for (const [name, value] of Object.entries({
    name: 'Test',
    email: 'buyer@example.invalid',
    phone: '+91 90000 00000',
    address1: 'Test street',
    city: 'Test',
    state: 'Delhi',
    pin: '110001',
  }))
    await page.locator('input[name=' + name + ']').fill(value);
  await page.getByLabel('I accept').check();
  await page.getByRole('button', { name: /Review ₹/ }).click();
  await page.context().setOffline(true);
  await page.getByText('Pay ₹1,096.00').click();
  await expect(page.getByText(/Connection lost/)).toBeVisible();
  await page.context().setOffline(false);
  await page.getByText('Pay ₹1,096.00').click();
  await page.getByText('Close checkout').click();
  await page.getByText('Check payment').click();
  await expect(page.getByText(/Simulate payment/)).toBeVisible();
  await screens(page, 'Payment');
  await page.getByText('Simulate failure').click();
  await expect(page.getByRole('alert')).toContainText('Payment failed');
  await page.getByText('Check payment').click();
  await page.getByText(/Simulate payment/).click();
  await expect(page.getByText('Payment received')).toBeVisible();
  await screens(page, 'Paid');
});
