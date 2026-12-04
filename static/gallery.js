for (const image of document.querySelectorAll('.art img')) {
  const hideImage = () => { image.hidden = true; };
  image.addEventListener('error', hideImage, { once: true });
  if (image.complete && !image.naturalWidth) hideImage();
}

const share = document.querySelector('[data-share]');
if (share && navigator.clipboard) {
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
