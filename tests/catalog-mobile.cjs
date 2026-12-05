// Run with the same fixture and browser dependencies as tests/catalog-desktop.cjs:
// node tests/catalog-mobile.cjs http://127.0.0.1:3000
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const base = process.argv[2] ?? 'http://127.0.0.1:3000';
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    });
    page.setDefaultTimeout(5000);
    const open = page.getByRole('button', { name: 'Filters', exact: true });
    const panel = page.getByRole('dialog', { name: 'Filters' });
    const blue = panel.getByRole('checkbox', { name: 'Blue' });
    const purple = panel.getByRole('checkbox', { name: 'Purple' });
    const green = panel.getByRole('checkbox', { name: 'Green' });
    const year = panel.getByLabel('Group buy year');
    const mode = panel.getByRole('combobox', { name: 'Match colors' });
    const show = (count) => panel.getByRole('button', { name: `Show ${count} sets`, exact: true });
    const results = (count) => page.getByText(`${count} / 27 matching sets`, { exact: true });
    const query = () => new URL(page.url()).searchParams;
    await page.setViewportSize({ width: 600, height: 844 });
    await page.goto(base);
    const cards = page.getByRole('article');
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    assert.ok(first && second && first.y === second.y && second.x > first.x);
    assert.deepEqual([first.width, first.height], [second.width, second.height]);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    assert.ok(await page.evaluate(() => window.scrollY > window.innerHeight));
    const filterButton = await open.boundingBox();
    assert.ok(filterButton && filterButton.y >= 0 && filterButton.y + filterButton.height <= 844);
    await open.tap();
    await panel.waitFor();
    await panel.getByRole('button', { name: 'Close filters' }).tap();
    await panel.waitFor({ state: 'hidden' });

    await page.setViewportSize({ width: 390, height: 844 });
    const start = new URL('/?q=Demo&color=blue&year=2021&sort=az&page=2', base);
    await page.goto(start.href);
    await results(26).waitFor();
    assert.equal(await page.getByRole('group', { name: 'Main colors' }).count(), 0);
    await open.tap();
    assert.ok(await blue.isChecked());
    assert.equal(await year.inputValue(), '2021');
    await show(26).waitFor();
    await purple.check();
    await mode.selectOption('all');
    await year.selectOption('2024');
    await show(1).waitFor();
    assert.equal(page.url(), start.href);
    assert.equal(await results(26).count(), 1);
    for (const name of ['Remove Search: Demo', 'Remove Group buy year: 2021', 'Remove Blue']) {
      assert.equal(await page.getByRole('link', { name, exact: true }).count(), 1);
    }
    assert.equal(await page.getByRole('link', { name: 'Remove Purple' }).count(), 0);
    assert.equal(await page.locator('.card').count(), 2);
    await show(1).tap();
    await panel.waitFor({ state: 'hidden' });
    await results(1).waitFor();
    assert.equal(query().has('page'), false);
    assert.deepEqual(query().getAll('color'), ['blue', 'purple']);
    assert.equal(query().get('year'), '2024');
    assert.equal(query().get('match'), 'all');
    assert.equal(await page.locator('.card').getAttribute('data-set'), 'Demo Orbit');

    await page.getByRole('button', { name: 'Search', exact: true }).click();
    assert.ok(await page.getByRole('searchbox').evaluate(input => input === document.activeElement));
    await page.getByRole('searchbox').fill('Orbit');
    await page.getByRole('searchbox').press('Enter');
    await page.getByText('Search: Orbit', { exact: true }).waitFor();
    await open.tap();
    assert.ok(await purple.isChecked());
    await blue.uncheck();
    await purple.uncheck();
    await green.check();
    await show(0).waitFor();
    assert.ok(await show(0).isEnabled());
    assert.equal(query().get('q'), 'Orbit');
    await show(0).tap();
    await results(0).waitFor();
    assert.equal(query().get('color'), 'green');
    assert.equal(query().has('match'), false);

    const applied = page.url();
    await open.tap();
    await panel.getByRole('button', { name: 'Reset' }).tap();
    await show(27).waitFor();
    assert.equal(page.url(), applied);
    assert.equal(await results(0).count(), 1);
    await panel.getByRole('button', { name: 'Close filters' }).tap();
    await panel.waitFor({ state: 'hidden' });
    assert.equal(page.url(), applied);
    await open.tap();
    assert.ok(await green.isChecked());
    assert.equal(await year.inputValue(), '2024');
    await year.selectOption('2021');
    await page.goBack();
    await panel.waitFor({ state: 'hidden' });
    assert.equal(page.url(), applied);
    await open.tap();
    assert.ok(await green.isChecked());
    assert.equal(await year.inputValue(), '2024');
    await panel.getByRole('button', { name: 'Reset' }).tap();
    await show(27).tap();
    await results(27).waitFor();
    assert.equal(query().toString(), 'sort=az');
    assert.equal(await page.getByRole('searchbox').inputValue(), '');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
