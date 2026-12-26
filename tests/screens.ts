import { expect, type Page } from '@playwright/test';
export async function screens(page: Page, name: string) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 768, 1024, 1440]) {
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
