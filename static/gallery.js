function initializeGalleryContent(content) {
  const sortSubmit = content.querySelector('.results-sort button');
  if (sortSubmit) sortSubmit.hidden = true;

  for (const image of content.querySelectorAll('.art img')) {
    const hideImage = () => { image.hidden = true; };
    image.addEventListener('error', hideImage, { once: true });
    if (image.complete && !image.naturalWidth) hideImage();
  }

  const share = content.querySelector('[data-share]');
  if (!share || !navigator.clipboard) return;

  share.hidden = false;
  const label = share.textContent;
  let reset;
  share.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      share.textContent = share.dataset.copied;
      clearTimeout(reset);
      reset = setTimeout(() => { share.textContent = label; }, 1800);
    } catch {
      const field = document.createElement('input');
      field.value = location.href;
      field.readOnly = true;
      field.setAttribute('aria-label', label);
      share.replaceWith(field);
      field.select();
    }
  });
}

initializeGalleryContent(document);

const filters = document.querySelector('.filters');
const desktop = matchMedia('(width > 750px)');
let pendingCatalogRequest;
let searchTimer;
let displayedCatalogUrl = location.href;

async function navigateCatalog(url, { syncFilters = false, focus } = {}) {
  if (syncFilters) clearTimeout(searchTimer);
  pendingCatalogRequest?.abort();
  const controller = new AbortController();
  pendingCatalogRequest = controller;
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(response.statusText);
    const markup = await response.text();
    if (controller.signal.aborted) return;

    const page = new DOMParser().parseFromString(markup, 'text/html');
    const results = page.querySelector('.results');
    if (!results) throw new Error('Missing catalog results');
    if (url.href !== location.href) history.pushState(null, '', url);
    displayedCatalogUrl = location.href;
    const restoreFocus = focus && document.activeElement === focus;
    filters.elements.sort.value = results.querySelector('[name="sort"]').value;
    if (syncFilters) {
      for (const name of ['q', 'year', 'match']) {
        const selector = `[name="${name}"]`;
        document.querySelector(selector).value = page.querySelector(selector).value;
      }
      const selectedColors = new Set(
        Array.from(page.querySelectorAll('.filters [name="color"]:checked'), (input) => input.value)
      );
      for (const input of filters.querySelectorAll('[name="color"]')) {
        input.checked = selectedColors.has(input.value);
      }
      filters.querySelector('[data-color-mode]').hidden = selectedColors.size < 2;
    }
    document.querySelector('.results').replaceWith(results);
    if (restoreFocus) results.querySelector(syncFilters ? '#results-title' : '[name="sort"]').focus();
    initializeGalleryContent(results);
  } catch {
    if (!controller.signal.aborted) location.assign(url);
  }
}

if (filters) {
  const search = filters.elements.namedItem('q');
  const matchMode = filters.querySelector('[data-color-mode]');
  const matchSelect = matchMode.querySelector('select');

  function applyCatalogFilters() {
    clearTimeout(searchTimer);
    const query = new URLSearchParams(new FormData(filters));
    query.set('q', search.value.trim());
    for (const [name, defaultValue] of [['q', ''], ['year', ''], ['match', 'any'], ['sort', 'new']]) {
      if (query.get(name) === defaultValue) query.delete(name);
    }

    const url = new URL(filters.action);
    url.search = query;
    navigateCatalog(url);
  }

  search.addEventListener('input', (event) => {
    clearTimeout(searchTimer);
    if (!event.isComposing) searchTimer = setTimeout(applyCatalogFilters, 250);
  });

  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    applyCatalogFilters();
  });

  filters.addEventListener('change', (event) => {
    if (event.target.name === 'color') {
      matchMode.hidden = filters.querySelectorAll('[name="color"]:checked').length < 2;
      if (matchMode.hidden) matchSelect.value = 'any';
    }
    if (desktop.matches && ['color', 'year', 'match'].includes(event.target.name)) {
      applyCatalogFilters();
    }
  });

  window.addEventListener('popstate', () => {
    if (location.href !== displayedCatalogUrl) {
      clearTimeout(searchTimer);
      pendingCatalogRequest?.abort();
      location.reload();
    }
  });
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-catalog-action]');
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  navigateCatalog(new URL(link.href), { syncFilters: true, focus: link });
});

document.addEventListener('change', (event) => {
  const sort = event.target;
  const form = sort.closest('.results-sort');
  if (!form) return;
  const query = new URLSearchParams(new FormData(form));
  if (sort.value === 'new') query.delete('sort');
  const url = new URL(form.action);
  url.search = query;
  navigateCatalog(url, { focus: sort });
});
