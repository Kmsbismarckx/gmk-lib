// Run with the same fixture and browser dependencies as tests/catalog-desktop.cjs.
// node tests/catalog-request-races.cjs http://127.0.0.1:3000
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const base = process.argv[2] ?? 'http://127.0.0.1:3000';

async function delayCatalogRequest(page, matches) {
  let started;
  let release;
  const requested = new Promise((resolve) => { started = resolve; });
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === '/' && matches(url.searchParams), async (route) => {
    if (route.request().resourceType() === 'fetch') {
      started();
      await held;
    }
    await route.continue().catch(() => {});
  });
  return {
    async waitForRequest() {
      let timer;
      try {
        await Promise.race([
          requested,
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Expected catalog request was not sent')), 3000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    },
    release,
  };
}

async function liveControls(page) {
  await page.goto(base);
  const held = await delayCatalogRequest(page, (query) => query.has('color') && !query.has('sort'));
  const sort = await delayCatalogRequest(page, (query) => query.has('sort') && !query.has('q'));
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  const panel = page.getByRole('dialog', { name: 'Filters' });
  try {
    await filters.click();
    await page.getByRole('checkbox', { name: 'Blue' }).check();
    await panel.getByRole('button', { name: /^Show/ }).click();
    await held.waitForRequest();
    await filters.click();
    await panel.getByRole('combobox', { name: 'Sort by' }).selectOption('az');
    await panel.getByRole('button', { name: /^Show/ }).click();
    await sort.waitForRequest();
    await page.getByRole('searchbox').fill('Orbit');
    await page.getByRole('searchbox').press('Enter');
    await page.waitForURL((url) => url.searchParams.get('q') === 'Orbit');
    assert.equal(new URL(page.url()).searchParams.get('sort'), 'az');
    assert.equal(new URL(page.url()).searchParams.get('color'), 'blue');
  } finally {
    held.release();
    sort.release();
  }
}

async function removeChips(page) {
  await page.goto(new URL('/?year=2024&color=blue&color=purple&match=all&sort=az', base).href);
  const held = await delayCatalogRequest(page, (query) => query.has('year') && !query.getAll('color').includes('blue'));
  try {
    await page.getByRole('link', { name: 'Remove Blue' }).click();
    await held.waitForRequest();
    await page.getByRole('link', { name: 'Remove Group buy year: 2024' }).click();
    await page.waitForURL((url) => !url.searchParams.has('year'));
    const query = new URL(page.url()).searchParams;
    assert.deepEqual(query.getAll('color'), ['purple']);
    assert.equal(query.has('match'), false);
    assert.equal(query.get('sort'), 'az');
  } finally {
    held.release();
  }
}

async function searchWhileOpeningPanel(page, inFlight) {
  await page.goto(base);
  const held = await delayCatalogRequest(page, (query) => query.get('q') === 'Orbit');
  try {
    const search = page.getByRole('searchbox');
    const open = page.getByRole('button', { name: 'Filters', exact: true });
    if (inFlight) {
      await search.fill('Orbit');
      await held.waitForRequest();
      await open.tap();
    } else {
      await search.evaluate((field) => {
        field.value = 'Orbit';
        field.dispatchEvent(new Event('input'));
        document.querySelector('[data-mobile-filters]').click();
      });
    }
    const panel = page.getByRole('dialog');
    await panel.getByRole('button', { name: 'Show 27 sets' }).waitFor();
    held.release();
    await panel.getByRole('button', { name: 'Show 1 sets' }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('q'), 'Orbit');
    await page.goBack();
    await panel.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).searchParams.get('q'), 'Orbit');
    assert.equal(await page.getByRole('searchbox').inputValue(), 'Orbit');
  } finally {
    held.release();
  }
}

async function reopenAfterApply(page) {
  await page.goto(base);
  const held = await delayCatalogRequest(page, (query) => query.has('color'));
  const open = page.getByRole('button', { name: 'Filters', exact: true });
  const panel = page.getByRole('dialog');
  const blue = panel.getByRole('checkbox', { name: 'Blue' });
  try {
    await open.tap();
    await blue.check();
    await panel.getByRole('button', { name: 'Show 26 sets' }).tap();
    await panel.waitFor({ state: 'hidden' });
    await held.waitForRequest();
    await open.tap();
    assert.ok(await blue.isChecked());
    held.release();
    await page.waitForURL((url) => url.searchParams.get('color') === 'blue');
    await panel.getByRole('button', { name: 'Show 26 sets' }).waitFor();
    await panel.getByRole('button', { name: 'Close filters' }).tap();
    await panel.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).searchParams.get('color'), 'blue');
  } finally {
    held.release();
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const cases = [
    [liveControls],
    [removeChips],
    [(page) => searchWhileOpeningPanel(page, false), true],
    [(page) => searchWhileOpeningPanel(page, true), true],
    [reopenAfterApply, true],
  ];
  try {
    const outcomes = await Promise.allSettled(cases.map(async ([run, mobile]) => {
      const page = await browser.newPage(mobile ? {
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      } : { viewport: { width: 1280, height: 900 } });
      page.setDefaultTimeout(3000);
      try {
        await run(page);
      } finally {
        await page.close();
      }
    }));
    const failures = outcomes.filter((outcome) => outcome.status === 'rejected');
    if (failures.length) {
      for (const { reason } of failures) console.error(reason);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
