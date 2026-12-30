import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

// Run against a production build started with an unreachable database.
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3541';
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/', '/menu', '/namche-bar', '/drinks', '/about', '/catering', '/visit', '/reservations']) {
      const response = await page.goto(base + route);
      assert.equal(response.status(), 200, route);
      assert.equal(await page.getByText('A SMALL INTERRUPTION').count(), 0);
      const broken = await page.evaluate(async () => {
        const images = [...document.images];
        await Promise.all(images.map(img => {
          img.loading = 'eager';
          return img.decode().catch(() => {});
        }));
        return images.filter(img => !img.naturalWidth).map(img => img.src);
      });
      assert.deepEqual(broken, [], route + ' images');
      if (route === '/') assert.equal(await page.locator('.signature-card').count(), 4);
      if (['/menu', '/namche-bar', '/drinks'].includes(route)) {
        await page.getByText(/viewing a saved menu/).waitFor({ timeout: 5000 });
      }
      if (route === '/menu') {
        assert.equal(await page.locator('.menu-card').count(), 46);
        await page.getByRole('button', { name: 'Nepali Momo', exact: true }).click();
        assert.equal(await page.locator('.menu-card').count(), 4);
      }
      if (route === '/reservations') {
        await page.getByRole('button', { name: 'Retry availability' }).waitFor({ timeout: 10000 });
        assert.ok(await page.getByRole('button', { name: 'Request your table' }).isDisabled());
        assert.ok(await page.locator('[role="alert"] a[href^="tel:"]').isVisible());
      }
      console.log(width, route, 'OK');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
