initializeArt(document);

const imagePicker = document.querySelector('.image-picker');
if (imagePicker) {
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
