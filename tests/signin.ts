import { expect, type Page } from '@playwright/test';
export async function signIn(page: Page) {
  await page.goto('http://localhost:15174');
  await page.getByLabel('Local access code').fill(process.env.E2E_OWNER_CODE!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Owner dashboard' })).toBeVisible();
  await expect(page.getByText('No test messages.')).toBeVisible();
}
