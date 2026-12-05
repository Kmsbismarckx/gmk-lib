// Run with Node.js, playwright-core, Chrome, and a catalog seeded with data/schema.sql,
// data/demo.sql and tests/catalog-desktop.sql:
// node tests/catalog-desktop.cjs http://127.0.0.1:3000
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const base = process.argv[2] ?? 'http://127.0.0.1:3000';
    const color = (name) => page.getByRole('checkbox', { name, exact: true });
    const matchMode = page.getByRole('combobox', { name: 'Match colors' });
    const year = page.getByRole('combobox', { name: 'Group buy year' });
    const next = page.getByRole('link', { name: 'Next', exact: true });
    const orbit = page.locator('.card[data-set="Demo Orbit"]');
    const count = (matched) => page.getByText(`${matched} / 27 matching sets`, { exact: true });

    await page.goto(base);
    assert.ok(await matchMode.isHidden());

    await color('Blue').check();
    await count(26).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('color'), 'blue');
    assert.equal(await orbit.getAttribute('data-round'), '2');
    assert.equal(await orbit.count(), 1);
    await next.click();
    await page.waitForURL(/page=2/);
    await page.locator('.card-main').first().click();
    await page.getByRole('link', { name: 'Back to catalog' }).click();
    await page.waitForURL(/page=2/);
    assert.equal(new URL(page.url()).searchParams.get('color'), 'blue');

    await color('Green').check();
    await count(27).waitFor();
    assert.equal(new URL(page.url()).searchParams.has('page'), false);
    assert.equal(await matchMode.inputValue(), 'any');
    await matchMode.selectOption('all');
    await count(0).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('match'), 'all');
    await color('Green').uncheck();
    await count(26).waitFor();
    assert.ok(await matchMode.isHidden());
    assert.equal(new URL(page.url()).searchParams.has('match'), false);
    await color('Green').check();
    await count(27).waitFor();
    assert.equal(await matchMode.inputValue(), 'any');

    await page.goto(new URL('/?color=purple&color=white&match=all&year=2024', base).href);
    await count(1).waitFor();
    assert.equal(await orbit.getAttribute('data-round'), '2');
    assert.ok(await color('Purple').isChecked());
    assert.ok(await color('White').isChecked());
    assert.equal(await matchMode.inputValue(), 'all');
    assert.equal(await year.inputValue(), '2024');
    await year.selectOption('2021');
    await count(0).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('year'), '2021');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
