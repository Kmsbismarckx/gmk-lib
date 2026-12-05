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

const imagePicker = document.querySelector('.image-picker');
if (imagePicker) {
  const views = [...document.querySelectorAll('.detail-images .art')];
  const choices = [...imagePicker.querySelectorAll('button')];
  function showImage(index) {
    for (const [position, view] of views.entries()) {
      view.hidden = position !== index;
      choices[position].setAttribute('aria-pressed', String(position === index));
    }
  }
  for (const [index, choice] of choices.entries()) {
    choice.addEventListener('click', () => showImage(index));
  }
  showImage(0);
  imagePicker.hidden = false;
}

function initializeRoundNavigation() {
  const transitionKey = 'catalog-round-transition';
  const detail = document.querySelector('.detail');

  function documentUrl(href) {
    const url = new URL(href);
    url.hash = '';
    return url.href;
  }

  function takeTransition() {
    try {
      const transition = JSON.parse(sessionStorage.getItem(transitionKey));
      sessionStorage.removeItem(transitionKey);
      if (transition?.target === documentUrl(location.href) &&
          transition.source === document.referrer) return transition.catalog;
    } catch {
      // Navigation still works when storage is unavailable.
    }
  }

  function stageTransition(target, catalog) {
    try {
      sessionStorage.setItem(transitionKey, JSON.stringify({
        source: documentUrl(location.href), target: documentUrl(target), catalog,
      }));
    } catch {
      // The link still carries the catalog query.
    }
  }

  let arrival = takeTransition();
  const catalogOrigin = detail && (arrival ?? history.state?.roundCatalog);
  if (catalogOrigin) {
    detail.querySelector('[data-back-to-catalog]').href = catalogOrigin.url;
    const saveOrigin = () => history.replaceState({ ...history.state, roundCatalog: catalogOrigin }, '');
    saveOrigin();
    window.addEventListener('hashchange', saveOrigin);
  }

  if (!detail) {
    window.addEventListener('pageshow', () => {
      const catalog = arrival ?? history.state?.catalogReturn;
      arrival = undefined;
      if (!catalog || catalog.url !== location.href) return;
      const state = { ...history.state };
      delete state.catalogReturn;
      history.replaceState(state, '');
      const card = [...document.querySelectorAll('[data-catalog-round]')]
        .find((link) => link.href === catalog.card);
      card?.focus({ preventScroll: true });
      window.scrollTo({ top: catalog.scroll, behavior: 'instant' });
    });
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-catalog-round], [data-back-to-catalog], [data-round-navigation]');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        documentUrl(link.href) === documentUrl(location.href)) return;

    if (link.matches('[data-catalog-round]')) {
      const catalog = { url: location.href, scroll: window.scrollY, card: link.href };
      history.replaceState({ ...history.state, catalogReturn: catalog }, '');
      stageTransition(link.href, catalog);
    } else if (catalogOrigin) {
      stageTransition(link.href, catalogOrigin);
    }
  });
}

initializeRoundNavigation();

const filters = document.querySelector('.filters');

if (filters) {
  const controls = filters.parentElement;
  const desktop = matchMedia('(width > 750px)');
  const search = filters.elements.namedItem('q');
  const matchMode = filters.querySelector('[data-color-mode]');
  const matchSelect = matchMode.querySelector('select');
  const openButton = controls.querySelector('[data-mobile-filters]');
  const panel = controls.querySelector('.filter-dialog');
  const closeButton = filters.querySelector('[data-close-filters]');
  const resetButton = filters.querySelector('[data-reset-draft]');
  const previewButton = filters.querySelector('[data-filter-preview]');
  const previewFallback = previewButton.textContent;

  let displayedUrl = location.href;
  let applied = new URLSearchParams(new FormData(document.querySelector('.results-sort')));
  let requested = new URLSearchParams(applied);
  let pendingCatalogRequest;
  let searchTimer;
  let pendingPreview;
  let resetDraftSearch = false;
  let dialogBaseUrl;
  let submittedDraft;

  function normalizeQuery(query) {
    for (const [name, defaultValue] of [['q', ''], ['year', ''], ['match', 'any'], ['sort', 'new']]) {
      if (query.get(name) === defaultValue) query.delete(name);
    }
    if (query.getAll('color').length < 2) query.delete('match');
  }

  function catalogUrl(query) {
    const url = new URL(filters.action);
    url.search = query;
    return url;
  }

  async function navigateCatalog(query, focus) {
    normalizeQuery(query);
    requested = query;
    const url = catalogUrl(query);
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
      if (url.href !== location.href) {
        if (panel.open) history.replaceState(history.state, '', url);
        else history.pushState(null, '', url);
      }
      displayedUrl = location.href;
      applied = new URLSearchParams(new FormData(results.querySelector('.results-sort')));
      requested = new URLSearchParams(applied);
      filters.elements.sort.value = applied.get('sort');
      const restoreFocus = focus && document.activeElement === focus;
      document.querySelector('.results').replaceWith(results);
      if (restoreFocus) results.querySelector(focus.name === 'sort' ? '[name="sort"]' : '#results-title').focus();
      initializeGalleryContent(results);
      if (panel.open) updatePreview();
      else restoreFilterControls(applied);
    } catch {
      if (!controller.signal.aborted) location.assign(url);
    } finally {
      if (pendingCatalogRequest === controller) pendingCatalogRequest = undefined;
    }
  }

  function updateColorMode() {
    matchMode.hidden = filters.querySelectorAll('[name="color"]:checked').length < 2;
    if (matchMode.hidden) matchSelect.value = 'any';
  }

  function restoreFilterControls(values) {
    filters.elements.year.value = values.get('year') ?? '';
    matchSelect.value = values.get('match') ?? 'any';
    const colors = new Set(values.getAll('color'));
    for (const input of filters.querySelectorAll('[name="color"]')) {
      input.checked = colors.has(input.value);
    }
    updateColorMode();
  }

  function applyPalette(query, palette) {
    for (const name of ['year', 'color', 'match']) {
      query.delete(name);
      for (const value of palette.getAll(name)) query.append(name, value);
    }
  }

  function applySearch() {
    clearTimeout(searchTimer);
    const query = new URLSearchParams(requested);
    query.set('q', search.value.trim());
    navigateCatalog(query);
  }

  function showPreview(count) {
    previewButton.textContent = previewButton.dataset.label.replace('{count}', count);
  }

  async function updatePreview() {
    pendingPreview?.abort();
    const controller = new AbortController();
    pendingPreview = controller;
    const query = new URLSearchParams(applied);
    applyPalette(query, new FormData(filters));
    if (resetDraftSearch) query.delete('q');
    normalizeQuery(query);
    const url = catalogUrl(query);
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
    dialogBaseUrl = history.state.catalogFilters;
    resetDraftSearch = false;
    restoreFilterControls(requested);
    panel.append(filters);
    panel.showModal();
    if (pendingCatalogRequest) updatePreview();
    else showPreview(document.querySelector('.results').dataset.matchedSets);
  }

  function closePanel() {
    pendingPreview?.abort();
    panel.close();
    controls.insertBefore(filters, panel);
    restoreFilterControls(requested);
    openButton.focus();
  }

  if (typeof panel.showModal === 'function') {
    controls.dataset.mobilePanel = '';
    openButton.hidden = false;
    closeButton.hidden = false;
    previewButton.parentElement.hidden = false;

    openButton.addEventListener('click', () => {
      history.pushState({ catalogFilters: displayedUrl }, '');
      openPanel();
    });
    closeButton.addEventListener('click', () => history.back());
    panel.addEventListener('cancel', (event) => {
      event.preventDefault();
      history.back();
    });
    resetButton.addEventListener('click', () => {
      restoreFilterControls(new FormData());
      resetDraftSearch = true;
      updatePreview();
    });
    filters.addEventListener('submit', (event) => {
      if (!panel.open) return;
      event.preventDefault();
      if (submittedDraft) return;
      submittedDraft = { palette: new FormData(filters), clearSearch: resetDraftSearch };
      history.back();
    });
    desktop.addEventListener('change', () => {
      if (desktop.matches && panel.open) history.back();
    });
    if (history.state?.catalogFilters && !desktop.matches) openPanel();
  }

  search.addEventListener('input', (event) => {
    clearTimeout(searchTimer);
    if (!event.isComposing) searchTimer = setTimeout(applySearch, 250);
  });

  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    applySearch();
  });

  filters.addEventListener('change', (event) => {
    if (event.target.name === 'color') updateColorMode();
    if (!['color', 'year', 'match'].includes(event.target.name)) return;
    if (panel.open) updatePreview();
    else if (desktop.matches) {
      const query = new URLSearchParams(requested);
      applyPalette(query, new FormData(filters));
      navigateCatalog(query);
    }
  });

  window.addEventListener('popstate', () => {
    if (panel.open && !history.state?.catalogFilters) {
      closePanel();
      const draft = submittedDraft;
      submittedDraft = undefined;
      if (location.href === dialogBaseUrl || location.href === displayedUrl) {
        // The modal entry can receive newer results while it is open. Keep them on close.
        if (location.href !== displayedUrl) history.replaceState(null, '', displayedUrl);
        if (draft) {
          const query = new URLSearchParams(requested);
          applyPalette(query, draft.palette);
          if (draft.clearSearch) {
            clearTimeout(searchTimer);
            search.value = '';
            query.delete('q');
          }
          navigateCatalog(query, openButton);
        }
        return;
      }
    }
    if (history.state?.catalogFilters && !desktop.matches && location.href === displayedUrl) {
      openPanel();
    }
    if (location.href !== displayedUrl) {
      clearTimeout(searchTimer);
      pendingCatalogRequest?.abort();
      location.reload();
    }
  });

  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-catalog-action]');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const action = link.dataset.catalogAction;
    const query = new URLSearchParams(requested);
    if (action === 'q' || action === 'reset') {
      clearTimeout(searchTimer);
      search.value = '';
    }
    if (action === 'color') query.delete('color', link.dataset.color);
    else if (action === 'reset') {
      for (const name of ['q', 'year', 'color', 'match']) query.delete(name);
    } else query.delete(action);
    navigateCatalog(query, link);
  });

  document.addEventListener('change', (event) => {
    const sort = event.target;
    if (sort.name !== 'sort' || !sort.closest('.results-sort')) return;
    const query = new URLSearchParams(requested);
    query.set('sort', sort.value);
    navigateCatalog(query, sort);
  });
}
