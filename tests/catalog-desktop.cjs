// Run with Node.js, playwright-core, Chrome, and a catalog seeded with data/schema.sql,
// data/demo.sql and tests/catalog-desktop.sql:
// node tests/catalog-desktop.cjs http://127.0.0.1:3000
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { mockCatalogImages } = require('./catalog-images.cjs');

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(5000);
    const base = process.argv[2] ?? 'http://127.0.0.1:3000';
    const color = (name) => page.getByRole('checkbox', { name, exact: true });
    const matchMode = page.getByRole('combobox', { name: 'Match colors' });
    const year = page.getByRole('combobox', { name: 'Group buy year' });
    const next = page.getByRole('link', { name: 'Next', exact: true });
    const orbit = page.locator('.card[data-set="Demo Orbit"]');
    const count = (matched) => page.getByText(`${matched} / 27 matching sets`, { exact: true });
    const filters = page.getByRole('button', { name: 'Filters', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Filters' });
    async function applyFilters(edit) {
      await filters.click();
      await edit();
      await dialog.getByRole('button', { name: /^Show/ }).click();
      await dialog.waitFor({ state: 'hidden' });
    }

    await mockCatalogImages(page);

    await page.goto(base);
    const cards = page.getByRole('article');
    const [first, second, third, fourth] = await Promise.all(
      [0, 1, 2, 3].map((index) => cards.nth(index).boundingBox()),
    );
    assert.ok(first && second && third && fourth);
    assert.ok(first.y === second.y && first.y === third.y && fourth.y > first.y);
    const broken = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Demo Grove' }) });
    await broken.locator('img').waitFor({ state: 'hidden' });
    await broken.getByText('Image coming soon').waitFor();
    const withoutImage = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'demo-extra-01', exact: true }) });
    await withoutImage.getByText('Image coming soon').waitFor();
    assert.equal(await withoutImage.locator('img').count(), 0);
    const imageHeight = (await orbit.locator('.art').boundingBox()).height;
    assert.ok(Math.abs((await broken.locator('.art').boundingBox()).height - imageHeight) < 1);
    assert.ok(Math.abs((await withoutImage.locator('.art').boundingBox()).height - imageHeight) < 1);

    assert.equal(await color('Blue').count(), 0);
    const filterBounds = await filters.boundingBox();
    assert.ok(filterBounds.y > 820);
    await applyFilters(async () => {
      assert.ok(await matchMode.isHidden());
      await color('Blue').check();
    });
    await count(26).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('color'), 'blue');
    assert.equal(await orbit.getAttribute('data-round'), '2');
    assert.equal(await orbit.count(), 1);
    await orbit.getByText('Purple', { exact: true }).waitFor();
    await orbit.getByText('White', { exact: true }).waitFor();
    await orbit.getByText(/^R2 · \d{4}$/).waitFor();
    assert.equal(await orbit.getByRole('link').count(), 1);
    assert.equal(await orbit.locator('img').getAttribute('src'), 'https://example.com/demo-orbit/r2.png');
    await next.click();
    await page.waitForURL(/page=2/);
    await page.locator('.card-main').first().click();
    await page.getByRole('link', { name: 'Back to catalog' }).click();
    await page.waitForURL(/page=2/);
    assert.equal(new URL(page.url()).searchParams.get('color'), 'blue');

    await applyFilters(() => color('Green').check());
    await count(27).waitFor();
    assert.equal(new URL(page.url()).searchParams.has('page'), false);
    await filters.click();
    assert.equal(await matchMode.inputValue(), 'any');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await applyFilters(() => matchMode.selectOption('all'));
    await count(0).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('match'), 'all');
    await applyFilters(() => color('Green').uncheck());
    await count(26).waitFor();
    assert.ok(await matchMode.isHidden());
    assert.equal(new URL(page.url()).searchParams.has('match'), false);
    await applyFilters(() => color('Green').check());
    await count(27).waitFor();
    await filters.click();
    assert.equal(await matchMode.inputValue(), 'any');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    await page.goto(new URL('/?color=purple&color=white&match=all&year=2024', base).href);
    await count(1).waitFor();
    assert.equal(await orbit.getAttribute('data-round'), '2');
    await filters.click();
    assert.ok(await color('Purple').isChecked());
    assert.ok(await color('White').isChecked());
    assert.equal(await matchMode.inputValue(), 'all');
    assert.equal(await year.inputValue(), '2024');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await orbit.getByRole('link').focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/sets\/demo-orbit\/r2\?/);
    await page.locator('img[src="https://example.com/demo-orbit/r2.png"]').first().waitFor();
    await page.getByRole('link', { name: 'Back to catalog' }).click();
    await count(1).waitFor();
    await applyFilters(() => year.selectOption('2021'));
    await count(0).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('year'), '2021');

    await page.goto(new URL('/?color=blue&year=2021&q=Orbit', base).href);
    const r1Link = orbit.getByRole('link');
    await r1Link.getByText('Blue', { exact: true }).waitFor();
    await r1Link.getByText(/^R1 · \d{4}$/).waitFor();
    assert.equal(await r1Link.locator('img').getAttribute('src'), 'https://example.com/demo-orbit/r1.png');
    await r1Link.click();
    await page.waitForURL(/\/sets\/demo-orbit\/r1\?/);
    await page.locator('img[src="https://example.com/demo-orbit/r1.png"]').first().waitFor();

    const roundUrl = page.url();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Русский', exact: true }).click();
    const russianSettings = page.getByRole('dialog', { name: 'Настройки' });
    await russianSettings.getByRole('button', { name: 'Русский', pressed: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'ru');
    assert.equal(page.url(), roundUrl);
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Вернуться в каталог' }).click();
    await page.getByRole('heading', { name: 'Наборы кейкапов GMK' }).waitFor();
    await orbit.getByText('Синий', { exact: true }).waitFor();
    const catalogUrl = page.url();
    const search = new URL(catalogUrl).searchParams;
    assert.equal(search.get('q'), 'Orbit');
    assert.equal(search.get('year'), '2021');
    assert.equal(search.get('color'), 'blue');

    await page.getByRole('button', { name: 'Настройки', exact: true }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.getByRole('dialog', { name: 'Settings' })
      .getByRole('button', { name: 'English', pressed: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(page.url(), catalogUrl);
    await count(1).waitFor();
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
