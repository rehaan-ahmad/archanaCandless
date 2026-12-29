import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { signIn } from './signin';
import { test, expect } from '@playwright/test';
import { screens } from './screens';
for (const method of ['razorpay', 'direct'])
  test('T09 T12 T16–20 T27 T30 delivery and retry via ' + method, async ({ page, request }) => {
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
    if (method === 'razorpay') await screens(page, 'Payment');
    await page.getByText('Simulate failure').click();
    await expect(page.getByRole('alert')).toContainText('Payment failed');
    await page.getByText('Check payment').click();
    await page.getByText(/Simulate payment/).click();
    await expect(page.getByText('Payment received')).toBeVisible();
    const reference = await page.getByText(/^Order AC-/).innerText();
    const ref = reference.replace('Order ', '');
    const row = page.locator('.order-row').filter({ hasText: ref });
    if (method === 'razorpay') await screens(page, 'Paid');
    await signIn(page);
    await page.goto('http://localhost:15174/orders');
    await expect(row).toHaveCount(1);
    await screens(page, 'Orders');
    await row.click();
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
    await expect(
      page.locator('.work-item').filter({ hasText: ref }).getByText('Receipt PDF')
    ).toBeVisible({ timeout: 15000 });
    await screens(page, 'Mail');
    await page
      .locator('.work-item')
      .filter({ hasText: ref })
      .getByText('View order status')
      .first()
      .click();
    await page.getByText('Open private order').click();
    await expect(page.getByText(/product paid/)).toBeVisible();
    await expect(page).toHaveURL('http://localhost:15173/status');
    await screens(page, 'Status');
    await page.goto('http://localhost:15174/orders');
    await row.click();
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
    await page.locator('select[name=method]').selectOption(method);
    const documentFixture = async (name: string) => ({
      name: name + '.png',
      mimeType: 'image/png',
      buffer: await sharp(
        Buffer.from(
          `<svg width="400" height="100"><text x="10" y="50">Synthetic ${name}</text></svg>`
        )
      )
        .png()
        .toBuffer(),
    });
    await page.getByLabel('Written quote').setInputFiles(await documentFixture('quote'));
    await expect(page.getByText('Private file ready')).toBeVisible();
    await screens(page, 'Parcel');
    await page.getByText('Save private quote').click();
    await page.getByText('Request shipping payment').click();
    if (method === 'direct') {
      const reference = await page.getByText(/Local courier test reference/).innerText();
      await expect(page.getByRole('button', { name: 'Dispatch', exact: true })).toHaveCount(0);
      await page.getByLabel('Courier reference').fill(reference.split(' · ')[1]);
      await page
        .getByLabel('Courier payment evidence')
        .setInputFiles(await documentFixture('evidence'));
      await expect(page.getByText('Private file ready')).toBeVisible();
      await screens(page, 'Direct');
      await page.getByText('Verify direct payment').click();
      await expect(page.getByText(/direct · paid/)).toBeVisible();
    } else {
      await expect(page.getByText(/razorpay · requested/)).toBeVisible();
      await page.getByText('Mail queue').click();
      await page.getByText('Send to local inbox').click();
      await page.getByText('Open test payment link').click();
      await expect(page.getByText(/₹125.00/)).toBeVisible();
      await screens(page, 'Postage');
      await page.getByText('Simulate shipping payment').click();
      await expect(page.getByText('Postage verified.')).toBeVisible();
      await page.goto('http://localhost:15174/orders');
      await row.click();
    }
    await page.getByLabel('Courier receipt').setInputFiles(await documentFixture('receipt'));
    await expect(page.getByText('Private file ready')).toBeVisible();
    await page.getByLabel('Tracking reference').fill('test123');
    await page.getByLabel('Parcel handed').check();
    await screens(page, 'Dispatch');
    await page.getByRole('button', { name: 'Dispatch' }).click();
    await page.getByText('Record verified delivery').click();
    await expect(page.getByText(/Delivered .*IST/)).toBeVisible();
    if (method === 'direct') {
      await page.getByText('Refund product payment').click();
      await page.getByLabel('Refund amount').fill('10');
      await page.getByLabel('Reason', { exact: true }).fill('Local retry test');
      await page.route(
        '**/payments/*/refunds',
        async (route) => {
          const response = await route.fetch();
          expect(response.status()).toBe(202);
          await route.abort('failed');
        },
        { times: 1 }
      );
      await page.getByText('Simulate refund').click();
      await expect(page.getByRole('alert')).toContainText('Response lost');
      await screens(page, 'RefundRetry');
      await page.getByText('Simulate refund').click();
      await expect(page.getByText(/Refund · ₹10.00 · processed/)).toHaveCount(1);
    }
  });
