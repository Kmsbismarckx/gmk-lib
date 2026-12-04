function initializeGalleryContent(content) {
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
let displayedCatalogUrl = location.href;

async function navigateCatalog(url) {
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
    document.querySelector('.results').replaceWith(results);
    initializeGalleryContent(results);
  } catch {
    if (!controller.signal.aborted) location.assign(url);
  }
}

if (filters) {
  const matchMode = filters.querySelector('[data-color-mode]');
  const matchSelect = matchMode.querySelector('select');

  filters.addEventListener('change', (event) => {
    if (event.target.name === 'color') {
      matchMode.hidden = filters.querySelectorAll('[name="color"]:checked').length < 2;
      if (matchMode.hidden) matchSelect.value = 'any';
    }
    if (!desktop.matches || !['color', 'year', 'match'].includes(event.target.name)) return;

    const query = new URLSearchParams(new FormData(filters));
    for (const [name, defaultValue] of [['q', ''], ['year', ''], ['match', 'any'], ['sort', 'new']]) {
      if (query.get(name) === defaultValue) query.delete(name);
    }

    const url = new URL(filters.action);
    url.search = query;
    navigateCatalog(url);
  });

  window.addEventListener('popstate', () => {
    if (location.href !== displayedCatalogUrl) {
      pendingCatalogRequest?.abort();
      location.reload();
    }
  });
}
