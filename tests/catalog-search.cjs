// Run with the same fixture and browser dependencies as tests/catalog-desktop.cjs:
// node tests/catalog-search.cjs http://127.0.0.1:3000
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const base = process.argv[2] ?? 'http://127.0.0.1:3000';
    for (const width of [1280, 800, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(5000);
      const search = page.getByRole('searchbox', { name: 'Search' });
      const count = (matched) => page.getByText(`${matched} / 27 matching sets`, { exact: true });
      const orbit = page.locator('.card[data-set="Demo Orbit"]');
      const params = () => new URL(page.url()).searchParams;
      const start = new URL('/?color=blue&year=2021&page=2', base);
      await page.goto(start.href);
      await count(26).waitFor();
      const bounds = await search.boundingBox();
      const results = await page.getByRole('heading', { name: 'Sets', exact: true }).boundingBox();
      assert.ok(bounds && results);
      assert.ok(bounds.y + bounds.height < results.y);
      if (width > 750) {
        const colors = await page.getByRole('group', { name: 'Main colors' }).boundingBox();
        const year = await page.getByRole('combobox', { name: 'Group buy year' }).boundingBox();
        assert.ok(colors && year && bounds.y + bounds.height < colors.y);
        if (width > 900) {
          assert.ok(colors.x + colors.width < results.x);
          assert.ok(year.x + year.width < results.x);
        } else {
          assert.ok(colors.y + colors.height < results.y);
          assert.ok(year.y + year.height < results.y);
        }
      }

      const now = new Date();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(new Date(now.getTime() + 1000));
      await search.fill('Orb');
      await page.clock.runFor(100);
      assert.equal(params().has('q'), false);
      await search.fill('Orbit');
      await page.clock.runFor(500);
      await count(1).waitFor();
      assert.equal(params().get('q'), 'Orbit');
      assert.equal(params().get('year'), '2021');
      assert.equal(params().get('color'), 'blue');
      assert.equal(params().has('page'), false);
      assert.equal(await orbit.getAttribute('data-round'), '1');
      assert.ok(await search.evaluate((input) => document.activeElement === input));

      await page.evaluate(() => { window.catalogSearchTestPage = true; });
      await search.fill('Spiral');
      assert.equal(params().get('q'), 'Orbit');
      await search.press('Enter');
      await count(0).waitFor();
      assert.equal(params().get('q'), 'Spiral');
      assert.equal(params().get('year'), '2021');
      assert.equal(params().get('color'), 'blue');
      assert.ok(await page.evaluate(() => window.catalogSearchTestPage));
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
