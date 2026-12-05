(() => {
  const storageKey = 'gmk-library-theme';
  const tileStorageKey = 'gmk-library-tile-color';
  const tileColors = new Set(['blue', 'teal', 'green', 'purple', 'pink', 'orange', 'red']);
  const themes = new Set(['light', 'dark', 'dracula', 'tokyo-night']);
  const system = matchMedia('(prefers-color-scheme: dark)');
  let saved;
  let savedTileColor;
  try {
    saved = localStorage.getItem(storageKey);
    savedTileColor = localStorage.getItem(tileStorageKey);
  } catch {
    // The theme can still be changed for the current page.
  }

  let choice = themes.has(saved) ? saved : null;
  const preferred = () => choice ?? (system.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = preferred();
  let tileColor = tileColors.has(savedTileColor) ? savedTileColor : 'auto';
  const applyTileColor = () => {
    if (tileColor === 'auto') delete document.documentElement.dataset.tileColor;
    else document.documentElement.dataset.tileColor = tileColor;
  };
  applyTileColor();

  document.addEventListener('DOMContentLoaded', () => {
    const select = document.querySelector('#theme-select');
    const meta = document.querySelector('meta[name="theme-color"]');

    const applyTheme = () => {
      const theme = preferred();
      document.documentElement.dataset.theme = theme;
      select.value = theme;
      meta.content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
    };

    applyTheme();
    const button = document.querySelector('[data-open-settings]');
    const dialog = document.querySelector('#settings-dialog');
    const languageCookie = 'gmk-language';
    const renderedLanguage = document.documentElement.lang;
    for (const option of dialog.querySelectorAll('[data-language]')) {
      option.addEventListener('click', () => {
        const language = option.dataset.language;
        if (language === renderedLanguage) return;
        const secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${languageCookie}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
        location.reload();
      });
    }
    const tileOptions = [...dialog.querySelectorAll('input[name="tile-color"]')];
    const settingsMain = dialog.querySelector('[data-settings-main]');
    const settingsColors = dialog.querySelector('[data-settings-colors]');
    const openColors = dialog.querySelector('[data-open-tile-color]');
    const backColors = dialog.querySelector('[data-back-settings]');
    const currentSample = dialog.querySelector('[data-current-sample]');
    const currentColor = dialog.querySelector('#current-tile-color');
    const syncTileOptions = () => {
      applyTileColor();
      for (const option of tileOptions) {
        option.checked = option.value === tileColor;
        if (option.checked) currentColor.textContent = option.labels[0].querySelector('.color-name').textContent;
      }
      currentSample.dataset.tileColor = tileColor;
    };
    syncTileOptions();
    for (const option of tileOptions) {
      option.addEventListener('change', () => {
        tileColor = option.value;
        syncTileOptions();
        try {
          if (tileColor === 'auto') localStorage.removeItem(tileStorageKey);
          else localStorage.setItem(tileStorageKey, tileColor);
        } catch {
          // Keep the selection for the current page.
        }
      });
    }
    if (button && typeof dialog.showModal === 'function') {
      button.hidden = false;
      const syncDialog = () => {
        const view = history.state?.siteSettings;
        button.setAttribute('aria-expanded', String(Boolean(view)));
        if (!view) {
          if (dialog.open) dialog.close();
          return;
        }
        const colors = view === 'tile-color';
        const wasOpen = dialog.open;
        const changed = settingsColors.hidden === colors;
        settingsMain.hidden = colors;
        settingsColors.hidden = !colors;
        dialog.setAttribute('aria-labelledby', colors ? 'tile-color-title' : 'settings-title');
        if (!wasOpen) dialog.showModal();
        if (colors && changed) tileOptions.find(option => option.checked).focus();
        if (!colors && changed && wasOpen) openColors.focus();
      };
      const openView = (view) => {
        history.pushState({ ...history.state, siteSettings: view }, '');
        syncDialog();
      };
      const goBack = () => history.back();
      button.addEventListener('click', () => openView('settings'));
      openColors.addEventListener('click', () => openView('tile-color'));
      backColors.addEventListener('click', goBack);
      const close = dialog.querySelector('[data-close-sheet]');
      close.hidden = false;
      close.addEventListener('click', goBack);
      dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        goBack();
      });
      addEventListener('popstate', syncDialog);
      addEventListener('pageshow', syncDialog);
      syncDialog();
    }
    select.addEventListener('change', () => {
      if (!themes.has(select.value)) return;
      choice = select.value;
      applyTheme();
      try {
        localStorage.setItem(storageKey, choice);
      } catch {
        // Keep the current selection even if storage is unavailable.
      }
    });
    system.addEventListener('change', applyTheme);
    // Refresh when returning via history or when another tab changes the theme.
    const sync = () => {
      try {
        const stored = localStorage.getItem(storageKey);
        choice = themes.has(stored) ? stored : null;
        const storedTile = localStorage.getItem(tileStorageKey);
        tileColor = tileColors.has(storedTile) ? storedTile : 'auto';
        applyTheme();
        syncTileOptions();
      } catch {
        // Keep the current selection if storage cannot be read.
      }
    };
    addEventListener('pageshow', event => {
      if (!event.persisted) return;
      const russian = document.cookie.split(';').some(cookie => cookie.trim() === `${languageCookie}=ru`);
      if (renderedLanguage !== (russian ? 'ru' : 'en')) location.reload();
      else sync();
    });
    addEventListener('storage', event => {
      if (event.key === storageKey || event.key === tileStorageKey || event.key === null) sync();
    });
  });
})();
