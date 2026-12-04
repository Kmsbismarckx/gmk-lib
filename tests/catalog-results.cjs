// Requires playwright-core, Chrome, and a catalog seeded with data/schema.sql,
// data/demo.sql and tests/catalog-desktop.sql.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function main() {
  const base = process.argv[2] ?? 'http://127.0.0.1:3000';
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      try {
        await page.goto(new URL('/?q=Demo&year=2024&color=green&color=purple&match=all&sort=za', base).href);
        const results = page.getByRole('region', { name: 'Sets' });
        const sort = results.getByRole('combobox', { name: 'Sort by' });
        const searchPill = results.getByRole('link', { name: 'Remove Search: Demo' });
        const yearPill = results.getByRole('link', { name: 'Remove Group buy year: 2024' });
        const greenPill = results.getByRole('link', { name: 'Remove Green' });
        const purplePill = results.getByRole('link', { name: 'Remove Purple' });
        const reset = results.getByRole('link', { name: 'Reset' });

        await results.getByText('No sets match these filters.').waitFor();
        await searchPill.waitFor({ timeout: 2000 });
        await yearPill.waitFor();
        await greenPill.waitFor();
        await purplePill.waitFor();
        await reset.waitFor();
        await results.getByText('All selected colors', { exact: true }).waitFor();
        assert.equal(await sort.inputValue(), 'za');

        await greenPill.click();
        await results.locator('.card[data-set="Demo Orbit"]').waitFor();
        assert.equal(await greenPill.count(), 0);
        assert.equal(await results.getByText('All selected colors', { exact: true }).count(), 0);
        assert.equal(new URL(page.url()).searchParams.has('match'), false);

        await sort.selectOption('az');
        await page.waitForURL(/sort=az/);
        assert.equal(await sort.inputValue(), 'az');
        await reset.click();
        await page.waitForURL(new URL('/?sort=az', base).href);
        await searchPill.waitFor({ state: 'detached' });
        assert.equal(await yearPill.count(), 0);
        assert.equal(await purplePill.count(), 0);
        assert.equal(await sort.inputValue(), 'az');
        assert.equal(await results.locator('.card').first().getAttribute('data-set'), 'Demo Grove');

        await sort.selectOption('old');
        await page.waitForURL(new URL('/?sort=old', base).href);
        assert.equal(await results.locator('.card').first().getAttribute('data-set'), 'demo-extra-01');

        await page.reload();
        assert.equal(await sort.inputValue(), 'old');
        assert.equal(await results.locator('.card').first().getAttribute('data-set'), 'demo-extra-01');
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
