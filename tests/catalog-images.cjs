async function mockCatalogImages(page) {
  await page.route('https://example.com/**/*.png', (route) => {
    if (route.request().url().endsWith('/unavailable.png')) return route.abort();
    return route.fulfill({
      contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=', 'base64'),
    });
  });
}

module.exports = { mockCatalogImages };
