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
      filters.elements.q.value = page.querySelector('.catalog-search input').value;
      restoreFilterControls(new FormData(results.querySelector('.results-sort')));
    }
    document.querySelector('.results').replaceWith(results);
    if (restoreFocus) results.querySelector(syncFilters ? '#results-title' : '[name="sort"]').focus();
    initializeGalleryContent(results);
  } catch {
    if (!controller.signal.aborted) location.assign(url);
  }
}

function restoreFilterControls(values) {
  filters.elements.year.value = values.get('year') ?? '';
  filters.elements.match.value = values.get('match') ?? 'any';
  const colors = new Set(values.getAll('color'));
  for (const input of filters.querySelectorAll('[name="color"]')) {
    input.checked = colors.has(input.value);
  }
  filters.querySelector('[data-color-mode]').hidden = colors.size < 2;
}

if (filters) {
  const sidebar = filters.parentElement;
  const search = filters.elements.namedItem('q');
  const matchMode = filters.querySelector('[data-color-mode]');
  const matchSelect = matchMode.querySelector('select');
  const openButton = sidebar.querySelector('[data-mobile-filters]');
  const panel = sidebar.querySelector('.filter-dialog');
  const closeButton = filters.querySelector('[data-close-filters]');
  const resetButton = filters.querySelector('[data-reset-draft]');
  const previewButton = filters.querySelector('[data-filter-preview]');
  const previewFallback = previewButton.textContent;
  let draftSearch;
  let pendingPreview;
  let submittedFilters;

  function catalogUrl(searchValue) {
    const query = new URLSearchParams(new FormData(filters));
    query.set('q', searchValue);
    for (const [name, defaultValue] of [['q', ''], ['year', ''], ['match', 'any'], ['sort', 'new']]) {
      if (query.get(name) === defaultValue) query.delete(name);
    }

    const url = new URL(filters.action);
    url.search = query;
    return url;
  }

  function applyCatalogFilters() {
    clearTimeout(searchTimer);
    navigateCatalog(catalogUrl(search.value.trim()));
  }

  function appliedFilters() {
    return new FormData(document.querySelector('.results-sort'));
  }

  function showPreview(count) {
    previewButton.textContent = previewButton.dataset.label.replace('{count}', count);
  }

  async function updatePreview() {
    pendingPreview?.abort();
    const controller = new AbortController();
    pendingPreview = controller;
    const url = catalogUrl(draftSearch);
    url.pathname = '/catalog/count';
    previewButton.textContent = previewFallback;
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) return;
      const count = await response.json();
      if (!controller.signal.aborted) showPreview(count);
    } catch {
      // The form can still be submitted when the preview request fails.
    }
  }

  function openPanel() {
    clearTimeout(searchTimer);
    pendingCatalogRequest?.abort();
    const applied = appliedFilters();
    restoreFilterControls(applied);
    draftSearch = applied.get('q') ?? '';
    showPreview(document.querySelector('.results').dataset.matchedSets);
    panel.append(filters);
    panel.showModal();
  }

  function closePanel() {
    pendingPreview?.abort();
    panel.close();
    sidebar.insertBefore(filters, panel);
    restoreFilterControls(appliedFilters());
    openButton.focus();
  }

  if (typeof panel.showModal === 'function') {
    sidebar.dataset.mobilePanel = '';
    openButton.hidden = false;
    closeButton.hidden = false;
    previewButton.parentElement.hidden = false;

    openButton.addEventListener('click', () => {
      history.pushState({ catalogFilters: true }, '');
      openPanel();
    });
    closeButton.addEventListener('click', () => history.back());
    panel.addEventListener('cancel', (event) => {
      event.preventDefault();
      history.back();
    });
    resetButton.addEventListener('click', () => {
      restoreFilterControls(new FormData());
      draftSearch = '';
      updatePreview();
    });
    filters.addEventListener('submit', (event) => {
      if (!panel.open) return;
      event.preventDefault();
      if (submittedFilters) return;
      submittedFilters = catalogUrl(draftSearch);
      history.back();
    });
    desktop.addEventListener('change', () => {
      if (desktop.matches && panel.open) history.back();
    });
    if (history.state?.catalogFilters && !desktop.matches) openPanel();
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
    if (!['color', 'year', 'match'].includes(event.target.name)) return;
    if (panel.open) updatePreview();
    else if (desktop.matches) applyCatalogFilters();
  });

  window.addEventListener('popstate', () => {
    if (panel.open && !history.state?.catalogFilters) {
      closePanel();
      const url = submittedFilters;
      submittedFilters = undefined;
      if (url && location.href === displayedCatalogUrl) {
        navigateCatalog(url, { syncFilters: true, focus: openButton });
        return;
      }
    }
    if (history.state?.catalogFilters && !desktop.matches && location.href === displayedCatalogUrl) {
      openPanel();
    }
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
