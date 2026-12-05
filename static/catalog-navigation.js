function initializeArt(content) {
  for (const image of content.querySelectorAll('.art img')) {
    const hideImage = () => { image.hidden = true; };
    image.addEventListener('error', hideImage, { once: true });
    if (image.complete) {
      if (!image.naturalWidth) hideImage();
    } else {
      image.dataset.loading = '';
      image.addEventListener('load', () => { delete image.dataset.loading; }, { once: true });
    }
  }
}

function initializeRoundNavigation() {
  const transitionPrefix = '#catalog-return=';
  const detail = document.querySelector('.detail');

  function documentUrl(href) {
    const url = new URL(href);
    url.hash = '';
    return url.href;
  }

  function takeTransition() {
    if (!location.hash.startsWith(transitionPrefix)) return;

    const payload = location.hash.slice(transitionPrefix.length);
    const current = new URL(location.href);
    current.hash = '';
    history.replaceState(history.state, '', current);

    try {
      const catalog = JSON.parse(decodeURIComponent(payload));
      const origin = new URL(catalog.url);
      if (origin.origin !== location.origin || origin.pathname !== '/' ||
          !Number.isFinite(catalog.scroll) || catalog.scroll < 0 ||
          typeof catalog.card !== 'string') return;

      if (detail) return catalog;
      if (documentUrl(origin.href) === current.href) {
        history.replaceState(history.state, '', origin);
        return catalog;
      }
    } catch {
      // Ignore malformed return fragments.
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
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const target = new URL(link.href);
    if (target.origin !== location.origin || documentUrl(target.href) === documentUrl(location.href)) return;

    let catalog = catalogOrigin;
    if (link.matches('[data-catalog-round]')) {
      catalog = { url: location.href, scroll: window.scrollY, card: link.href };
      history.replaceState({ ...history.state, catalogReturn: catalog }, '');
    }
    if (!catalog) return;

    event.preventDefault();
    target.hash = transitionPrefix + encodeURIComponent(JSON.stringify(catalog));
    location.assign(target);
  });
}

initializeRoundNavigation();
