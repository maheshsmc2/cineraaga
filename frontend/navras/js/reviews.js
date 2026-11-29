/* Filters on pages/reviews.html. The cards are already in the page. */
(function () {
  const language = document.getElementById('reviewLanguage');
  const rasa = document.getElementById('reviewRasa');
  if (!language || !rasa) return;

  function apply() {
    let shown = 0;
    document.querySelectorAll('#allReviews .lr-card').forEach(card => {
      const match = (!language.value || card.dataset.language === language.value)
        && (!rasa.value || card.dataset.rasas.split(' ').includes(rasa.value));
      card.hidden = !match;
      if (match) shown += 1;
    });
    document.getElementById('reviewNone').hidden = shown > 0;
  }

  language.addEventListener('change', apply);
  rasa.addEventListener('change', apply);
  apply();
})();
