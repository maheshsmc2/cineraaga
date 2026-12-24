/* ===========================
   What to watch tonight (homepage)

   Pick a feeling, get films that can be streamed in India now, on any app.
   Only films CineRaaga covers: those reviewed at 70 or more, and list films
   that have a written reason. Nothing here is generated for the card:
     feeling  — the review's own rasas, else data/rasa-films.json (suggestions
                until its status is "approved"; the note under the cards says so)
     reason   — the review's verdict, or the list entry's why_it_ranks
     platform — TMDb watch providers for India, asked for each film shown
   =========================== */
(function () {
  const section = document.getElementById('watchTonight');
  if (!section) return;

  const grid = document.getElementById('watchGrid');
  const note = document.getElementById('watchNote');
  const language = document.getElementById('watchLanguage');
  const more = document.getElementById('watchMore');
  const chips = [...section.querySelectorAll('[data-feeling]')];
  const PER_PAGE = 4;
  const WORTH_WATCHING = 70;  // the score guide's own line; below it we don't recommend

  /* Apps people subscribe to directly. Add-on channels inside Prime Video or
     Apple TV need a second payment, so they don't count as "on Prime Video". */
  const APPS = {
    'Netflix': 'Netflix',
    'Amazon Prime Video': 'Prime Video',
    'Amazon Prime Video with Ads': 'Prime Video',
    'JioHotstar': 'JioHotstar',
    'Hotstar': 'JioHotstar',
    'Sony Liv': 'SonyLIV',
    'Zee5': 'ZEE5',
    'Sun Nxt': 'Sun NXT',
    'aha': 'aha',
    'ManoramaMax': 'ManoramaMAX',
    'Hoichoi': 'Hoichoi',
    'ShemarooMe': 'ShemarooMe'
  };

  let films = [];
  let queue = [];     // films for the current feeling and language, in order
  let next = 0;
  let turn = 0;       // ignores answers to a click that has been overtaken
  const appsById = {};

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* Resolves to the apps, or null when TMDb could not be asked. */
  function appsFor(id) {
    return appsById[id] || (appsById[id] = TMDB.get(`/movie/${id}/watch/providers`).then(d => {
      if (!d) { delete appsById[id]; return null; }
      const names = (d.results?.IN?.flatrate || []).map(p => APPS[p.provider_name.trim()]);
      return [...new Set(names.filter(Boolean))];
    }));
  }

  /* Same order all day, a different one tomorrow. */
  function dayOrder(id) {
    const day = Math.floor((Date.now() + 5.5 * 3600e3) / 86400e3);
    let h = (id ^ (day * 2654435761)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    return (h ^ (h >>> 13)) >>> 0;
  }

  /* One film per language in turn, so Hindi does not fill the row. */
  function takeTurns(list) {
    const seen = {};
    return list
      .sort((a, b) => dayOrder(a.id) - dayOrder(b.id))
      .map(f => ({ f, turn: seen[f.language] = (seen[f.language] || 0) + 1 }))
      .sort((a, b) => a.turn - b.turn)
      .map(x => x.f);
  }

  /* Reviewed films first, then films where this is the main feeling. */
  function buildQueue(rasa) {
    const match = films.filter(f => f.rasas.includes(rasa)
      && (!language.value || f.language === language.value));
    return [
      ...match.filter(f => f.review).sort((a, b) => b.review.added.localeCompare(a.review.added)),
      ...takeTurns(match.filter(f => !f.review && f.rasas[0] === rasa)),
      ...takeTurns(match.filter(f => !f.review && f.rasas[0] !== rasa))
    ];
  }

  function card(f) {
    const r = f.review;
    return `
      <a href="${r ? `pages/${r.slug}.html` : `pages/movie.html?id=${f.id}`}" class="lr-card">
        <div class="lr-poster">${f.poster ? `<img src="${TMDB.poster(f.poster, 'w342')}" alt="" loading="lazy" />` : ''}</div>
        <div class="lr-body">
          <div class="lr-meta">${escapeAttr(cap(f.language))} · ${f.year}</div>
          <div class="lr-title">${escapeAttr(f.title)}</div>
          <div class="wt-why">${escapeAttr(f.why)}</div>
          <div class="wt-apps">${f.apps.map(a => `<span>${a}</span>`).join('')}</div>
          <div class="lr-foot">
            ${r ? `<span class="lr-score ${r.score_class}">${r.navras_score} Navras</span>` : '<span></span>'}
            <span class="lr-read">${r ? 'Read review →' : 'Film details →'}</span>
          </div>
        </div>
      </a>`;
  }

  async function showNext() {
    const mine = ++turn;
    more.disabled = true;
    grid.setAttribute('aria-busy', 'true');
    const found = [];
    let failed = false;
    if (next >= queue.length) next = 0;
    while (found.length < PER_PAGE && next < queue.length) {
      const batch = queue.slice(next, next + 6);
      const apps = await Promise.all(batch.map(f => appsFor(f.id)));
      if (mine !== turn) return;
      if (apps.every(a => a === null)) { failed = true; break; }
      for (let i = 0; i < batch.length && found.length < PER_PAGE; i++) {
        next += 1;
        if (apps[i] && apps[i].length) found.push({ ...batch[i], apps: apps[i] });
      }
    }
    grid.removeAttribute('aria-busy');
    more.disabled = false;
    if (found.length) grid.innerHTML = found.map(card).join('');
    else grid.innerHTML = `<p class="wt-none">${failed
      ? 'We could not check the streaming apps just now. Please try again.'
      : 'No film from our lists for this feeling is streaming right now. Try another language.'}</p>`;
  }

  function choose(rasa) {
    chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.feeling === rasa)));
    queue = buildQueue(rasa);
    next = 0;
    showNext();
  }
  const current = () => chips.find(c => c.getAttribute('aria-pressed') === 'true').dataset.feeling;

  async function start() {
    const getJson = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
    const [placements, reviews, db] = await Promise.all([
      getJson('data/rasa-films.json'), loadPublishedReviews(), loadFilmDb(), ensureExplorerLists()
    ]);
    if (!placements) return;

    const byId = new Map();
    explorerListsData.forEach(list => list.entries.forEach(e => {
      const key = `${e.film.title}|${e.film.year}|${e.film.language}`;
      const rec = db[key];
      const why = e.why_it_ranks;
      // A few reasons talk about the list itself, which makes no sense here.
      if (!rec || !rec.tmdb_id || !why || /\b(list|rank)\b/i.test(why) || byId.has(rec.tmdb_id)) return;
      byId.set(rec.tmdb_id, { id: rec.tmdb_id, title: e.film.title, year: e.film.year,
        language: e.film.language, poster: rec.poster_path, why, rasas: placements.films[key] || [] });
    }));
    const posters = new Map(Object.values(db).map(r => [r.tmdb_id, r.poster_path]));
    reviews.forEach(r => {
      if (r.navras_score < WORTH_WATCHING) { byId.delete(r.tmdb_id); return; }
      if (!(r.rasas || []).length) return;
      byId.set(r.tmdb_id, { id: r.tmdb_id, title: r.title, year: r.year,
        language: r.language.toLowerCase(), poster: posters.get(r.tmdb_id),
        why: r.verdict || r.tagline, rasas: r.rasas, review: r });
    });
    films = [...byId.values()].filter(f => f.rasas.length);
    if (!films.length) return;

    language.innerHTML = '<option value="">All languages</option>'
      + [...new Set(films.map(f => f.language))].sort()
        .map(l => `<option value="${escapeAttr(l)}">${escapeAttr(cap(l))}</option>`).join('');
    note.textContent = (placements.status === 'approved' ? ''
      : 'Feelings are first suggestions, prepared with AI help and waiting for our editor’s check. ')
      + 'Streaming information: JustWatch, through TMDb. Check the app before you settle in.';

    chips.forEach(c => c.addEventListener('click', () => choose(c.dataset.feeling)));
    language.addEventListener('change', () => choose(current()));
    more.addEventListener('click', showNext);
    section.hidden = false;
    choose(current());
  }
  start();
})();
