import { writeFile } from 'node:fs/promises';
import { signIn } from './signin';
import { test, expect } from '@playwright/test';
import { screens } from './screens';
test('T09 T12 T30 reconnect and check before retry', async ({ page, request }) => {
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
  await signIn(page);
  await page.goto('http://localhost:15174/orders');
  await expect(page.locator('.order-row')).toHaveCount(1);
  await screens(page, 'Orders');
  await page.locator('.order-row').click();
  await page.getByLabel('I checked').check();
  await page.getByText('Confirm order and send receipt').click();
  const link = page.getByText(/Download receipt/);
  await expect(link).toBeVisible();
  await screens(page, 'Order');
  const url = await link.getAttribute('href');
  expect((await request.get('http://localhost:15174' + url)).status()).toBe(403);
  const pdf = await page.request.get('http://localhost:15174' + url);
  expect(pdf.status()).toBe(200);
  await writeFile('test-results/sample.pdf', await pdf.body(), { mode: 0o600 });
  expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');
  await page.getByText('Mail queue').click();
  await page.getByText('Send to local inbox').click();
  await expect(page.getByText('Receipt PDF')).toBeVisible({ timeout: 15000 });
  await screens(page, 'Mail');
  await page.getByText('View order status').first().click();
  await page.getByText('Open private order').click();
  await expect(page.getByText(/product paid/)).toBeVisible();
  await expect(page).toHaveURL('http://localhost:15173/status');
  await screens(page, 'Status');
  await page.goto('http://localhost:15174/orders');
  await page.locator('.order-row').click();
  await page.getByText('Start production').click();
  await page.getByText('Mark packed').click();
  await page.getByLabel('Service', { exact: true }).fill('Test parcel');
  for (const [key, value] of Object.entries({
    lengthMm: '100',
    widthMm: '200',
    heightMm: '150',
    grams: '1250',
    postagePaise: '125',
    transitDays: '3',
  }))
    await page.locator('[name=' + key + ']').fill(value);
  await page.getByLabel('Written quote').setInputFiles('test-results/sample.pdf');
  await expect(page.getByText('Private file ready')).toBeVisible();
  await screens(page, 'Parcel');
  await page.getByText('Save private quote').click();
  await page.getByText('Request shipping payment').click();
  await expect(page.getByText(/razorpay · requested/)).toBeVisible();
  await page.getByText('Mail queue').click();
  await page.getByText('Send to local inbox').click();
  await page.getByText('Open test payment link').click();
  await expect(page.getByText(/₹125.00/)).toBeVisible();
  await screens(page, 'Postage');
  await page.getByText('Simulate shipping payment').click();
  await expect(page.getByText('Postage verified.')).toBeVisible();
  await page.goto('http://localhost:15174/orders');
  await page.locator('.order-row').click();
  await page.getByLabel('Courier receipt').setInputFiles('test-results/sample.pdf');
  await expect(page.getByText('Private file ready')).toBeVisible();
  await page.getByLabel('Tracking reference').fill('test123');
  await page.getByLabel('Parcel handed').check();
  await screens(page, 'Dispatch');
  await page.getByRole('button', { name: 'Dispatch' }).click();
  await page.getByText('Record verified delivery').click();
  await expect(page.getByText(/Delivered .*IST/)).toBeVisible();
});
