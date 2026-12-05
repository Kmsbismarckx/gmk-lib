// Seed the catalog with data/schema.sql, data/demo.sql, tests/catalog-desktop.sql,
// and tests/catalog-detail.sql. Run with Node.js, playwright-core, and Chrome.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { mockCatalogImages } = require('./catalog-images.cjs');

const base = process.argv[2] ?? 'http://127.0.0.1:3000';

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const viewport of [{ width: 1280, height: 480 }, { width: 390, height: 520 }]) {
      const page = await browser.newPage({ viewport, isMobile: viewport.width < 750 });
      page.setDefaultTimeout(5000);
      if (viewport.width < 750) {
        await page.addInitScript(() => {
          Object.defineProperty(window, 'sessionStorage', {
            get() { throw new DOMException('Storage is disabled', 'SecurityError'); },
          });
        });
        await page.route((url) => url.origin === new URL(base).origin, async (route) => {
          if (!route.request().isNavigationRequest()) return route.continue();
          const response = await route.fetch();
          await route.fulfill({ response, headers: { ...response.headers(), 'referrer-policy': 'no-referrer' } });
        });
      }
      await mockCatalogImages(page);
      const catalog = new URL('/?q=demo&color=blue&sort=za&page=2', base).href;
      await page.goto(catalog);
      const orbit = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Demo Orbit' }) });
      const round = orbit.getByRole('link');
      await round.scrollIntoViewIfNeeded();
      const scroll = await page.evaluate(() => window.scrollY);
      assert.ok(scroll > 0);
      await round.press('Enter');
      await page.waitForURL(/\/demo-orbit\/r2/);
      await page.goBack();
      await page.waitForURL(catalog);
      await page.waitForFunction((y) => window.scrollY === y, scroll);
      await round.press('Enter');
      await page.waitForURL(/\/demo-orbit\/r2/);
      await page.getByRole('heading', { name: 'Demo Orbit' }).waitFor();
      const kitsJump = page.getByRole('tab', { name: 'Kits', exact: true });
      const firstImage = page.getByRole('img', { name: 'Demo Orbit R2', exact: true });
      await firstImage.waitFor();
      assert.equal(await firstImage.getAttribute('src'), 'https://example.com/demo-orbit/r2.png');
      assert.equal(await page.locator('#round-panel img[src$="/spacebars.png"]').count(), 0);
      await page.getByRole('button', { name: 'Image 2', exact: true }).press('Enter');
      await page.getByRole('img', { name: 'Demo Orbit R2, image 2', exact: true }).waitFor();
      await kitsJump.press('Enter');
      const kitsHeading = page.getByRole('heading', { name: 'Kits', exact: true });
      assert.equal(await kitsHeading.evaluate((element) => element === document.activeElement), true);
      const kit = page.getByRole('link', { name: 'Spacebars', exact: true });
      const preview = kit.locator('img');
      await preview.waitFor();
      assert.equal(await preview.getAttribute('src'), 'https://example.com/demo-orbit/spacebars.png');
      const previewBounds = await preview.boundingBox();
      assert.ok(await page.locator('[data-round-panel]').isHidden());
      assert.equal(await kitsJump.getAttribute('aria-selected'), 'true');
      assert.ok(await kit.boundingBox());

      await kit.press('Enter');
      await page.waitForURL(/kit=1/);
      await page.getByRole('heading', { name: 'Spacebars', exact: true }).waitFor();
      const enlarged = page.getByRole('img', { name: 'Demo Orbit R2 · Spacebars', exact: true });
      assert.equal(await enlarged.getAttribute('src'), 'https://example.com/demo-orbit/spacebars.png');
      assert.ok((await enlarged.boundingBox()).width > previewBounds.width);
      assert.equal(await page.locator('.kit-preview').count(), 0);
      await page.getByRole('link', { name: 'Back to kits' }).click();
      await kit.waitFor();
      assert.equal(new URL(page.url()).searchParams.get('kit'), null);
      assert.equal(new URL(page.url()).searchParams.get('from'), 'q=demo&color=blue&sort=za&page=2');
      assert.equal(await kitsJump.getAttribute('aria-selected'), 'true');
      await kitsJump.focus();
      await page.keyboard.press('ArrowLeft');
      assert.ok(await page.locator('[data-kit-panel]').isHidden());
      await firstImage.waitFor();
      await page.getByRole('link', { name: 'R1', exact: true }).click();
      await page.waitForURL(/\/demo-orbit\/r1/);
      const switched = new URL(page.url());
      assert.equal(switched.searchParams.get('kit'), null);
      assert.equal(switched.searchParams.get('from'), 'q=demo&color=blue&sort=za&page=2');
      await page.getByText('2021-05-01', { exact: true }).waitFor();
      await page.getByRole('tabpanel', { name: 'Rounds' }).getByText('Blue', { exact: true }).waitFor();
      await page.getByRole('img', { name: 'Demo Orbit R1', exact: true }).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Spacebars', exact: true }).count(), 0);

      await page.getByRole('link', { name: 'Back to catalog' }).press('Enter');
      await page.waitForURL(catalog);
      await page.waitForFunction((y) => window.scrollY === y, scroll);
      assert.equal(await page.getByRole('searchbox').inputValue(), 'demo');
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
      const filters = page.getByRole('dialog', { name: 'Filters' });
      assert.equal(await filters.getByRole('combobox', { name: 'Sort by' }).inputValue(), 'za');
      await filters.getByRole('button', { name: 'Close filters' }).click();
      await filters.waitFor({ state: 'hidden' });

      await page.goto(new URL('/sets/demo-orbit/r2?kit=1', base).href);
      await page.getByRole('img', { name: 'Demo Orbit R2 · Spacebars', exact: true }).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Back to catalog' }).getAttribute('href'), '/');
      await page.getByRole('link', { name: 'Back to catalog' }).click();
      await page.waitForURL(new URL('/', base).href);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      const unfilteredRound = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Demo Orbit' }) }).getByRole('link');
      await unfilteredRound.scrollIntoViewIfNeeded();
      const unfilteredScroll = await page.evaluate(() => window.scrollY);
      await unfilteredRound.press('Enter');
      await page.waitForURL(/\/demo-orbit\/r2$/);
      await page.getByRole('link', { name: 'R1', exact: true }).press('Enter');
      await page.waitForURL(/\/demo-orbit\/r1$/);
      await page.getByRole('tab', { name: 'Kits', exact: true }).press('Enter');
      await page.getByRole('link', { name: 'Base', exact: true }).press('Enter');
      await page.waitForURL(/\?kit=0$/);
      await page.getByRole('link', { name: 'Back to catalog' }).press('Enter');
      await page.waitForURL(new URL('/', base).href);
      await page.waitForFunction((y) => window.scrollY === y, unfilteredScroll);
      assert.ok(await unfilteredRound.evaluate((link) => link === document.activeElement));

      await page.goto(new URL('/sets/demo-grove/r1', base).href);
      await page.locator('.detail-images').getByText('Image coming soon', { exact: true }).waitFor();
      assert.equal(await page.getByRole('img', { name: 'Demo Grove R1', exact: true }).count(), 0);
      await page.goto(new URL('/sets/demo-extra-01/r1', base).href);
      await page.getByRole('tab', { name: 'Kits', exact: true }).click();
      await page.getByText('Kit information coming soon.').waitFor();
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
