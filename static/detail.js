initializeArt(document);

for (const imagePicker of document.querySelectorAll('.image-picker')) {
  const choices = [...imagePicker.querySelectorAll('button')];
  function showImage(current) {
    for (const choice of choices) {
      const view = document.getElementById(choice.getAttribute('aria-controls'));
      const selected = choice === current;
      view.hidden = !selected;
      choice.setAttribute('aria-pressed', String(selected));
    }
  }
  for (const choice of choices) {
    choice.addEventListener('click', () => showImage(choice));
  }
  showImage(choices[0]);
  imagePicker.hidden = false;
}

const pivot = document.querySelector('[data-detail-pivot]');
if (pivot) {
  const links = [...pivot.querySelectorAll('[data-detail-section]')];
  const layout = document.querySelector('[data-detail-layout]');
  const panels = [layout.querySelector('[data-round-panel]'), layout.querySelector('[data-kit-panel]')];
  const kitDetail = layout.querySelector('[data-kit-detail]');
  pivot.setAttribute('role', 'tablist');
  links.forEach((link, index) => {
    link.setAttribute('role', 'tab');
    link.setAttribute('aria-controls', panels[index].id);
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].setAttribute('aria-labelledby', link.id);
  });

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let selected;
  let transition;
  function select(index, focus) {
    const previous = selected;
    selected = index;
    transition?.cancel();
    links.forEach((link, position) => {
      const active = position === index;
      link.setAttribute('aria-selected', String(active));
      link.tabIndex = active ? 0 : -1;
      panels[position].hidden = !active;
    });
    if (focus) document.getElementById(links[index].hash.slice(1)).focus();
    if (previous !== undefined && previous !== index && !reduceMotion.matches) {
      const offset = index > previous ? 12 : -12;
      transition = panels[index].animate(
        [{ opacity: 0, transform: `translateX(${offset}px)` }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: 180, easing: 'ease-out' },
      );
    }
  }

  links.forEach((link, index) => {
    link.addEventListener('click', event => {
      event.preventDefault();
      select(index, true);
    });
    link.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'ArrowLeft' || event.key === 'Home' ? 0 : 1;
      select(next, false);
      links[next].focus();
    });
  });

  let start;
  layout.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  layout.addEventListener('touchcancel', () => { start = null; });
  layout.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const x = end.clientX - start.clientX;
    const y = end.clientY - start.clientY;
    start = null;
    if (Math.abs(x) > 65 && Math.abs(x) > Math.abs(y) * 1.5) select(x < 0 ? 1 : 0, true);
  }, { passive: true });
  const kitsView = new URLSearchParams(location.search).get('view') === 'kits';
  select(kitDetail || kitsView || location.hash === '#kits' ? 1 : 0, false);
}
