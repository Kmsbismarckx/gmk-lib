(() => {
  const storageKey = 'gmk-library-theme';
  const themes = new Set(['light', 'dark', 'dracula', 'tokyo-night']);
  const system = matchMedia('(prefers-color-scheme: dark)');
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    // The theme can still be changed for the current page.
  }

  let choice = themes.has(saved) ? saved : null;
  const preferred = () => choice ?? (system.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = preferred();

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
    select.closest('label').hidden = false;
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
        applyTheme();
      } catch {
        // Keep the current selection if storage cannot be read.
      }
    };
    addEventListener('pageshow', event => { if (event.persisted) sync(); });
    addEventListener('storage', event => {
      if (event.key === storageKey || event.key === null) sync();
    });
  });
})();
