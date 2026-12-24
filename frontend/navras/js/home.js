/* ===========================
   NAVRAS — Home Page JS v3
   Indian films only, fixed gaps, OTT posters
   =========================== */

const langNames = {
  hi:'Hindi', ta:'Tamil', te:'Telugu', ml:'Malayalam',
  kn:'Kannada', bn:'Bengali', mr:'Marathi', pa:'Punjabi',
  gu:'Gujarati', en:'English'
};

const INDIAN_LANGS = ['hi','ta','te','ml','kn','mr','bn','pa','gu'];

/* TMDb's discover endpoints only accept a SINGLE with_original_language
   value — a comma list like 'ta,te,ml,kn' silently returns zero results,
   it is not treated as an OR match. This issues one call per language
   and merges the results, which is what several sections here actually
   needed all along. */
async function discoverByLanguages(endpoint, langs, params = {}) {
  const results = await Promise.all(
    langs.map(lang => TMDB.get(endpoint, { ...params, with_original_language: lang }))
  );
  return results.flatMap(d => d?.results || []);
}

function scoreClass(s) { return s >= 75 ? 'green' : s >= 55 ? 'amber' : 'red'; }

/* A Navras Score is coloured and named; an audience rating is a plain star. */
function scoreBadge(review, voteAvg, voteCount) {
  if (review) return `<div class="cinema-score ${review.score_class}">${review.navras_score} Navras</div>`;
  const stars = TMDB.audienceStars(voteAvg, voteCount);
  return stars ? `<div class="cinema-score audience" title="TMDb audience rating">${stars}</div>` : '';
}

/* ---- Render poster card ---- */
function renderCinemaCard(film, type) {
  const isTV = type === 'tv';
  const title = isTV ? (film.name||film.original_name) : (film.title||film.original_title);
  const posterUrl = film.poster_path ? TMDB.poster(film.poster_path, 'w342') : null;
  const lang = film.original_language;
  const langName = langNames[lang] || (lang ? lang.toUpperCase() : '');
  const year = (film.release_date||film.first_air_date||'').slice(0,4);
  const rasas = TMDB.genreTags((film.genre_ids||[]).map(id=>({id})));

  // A film with a CineRaaga review (data/reviews.json) links to it and shows
  // its Navras Score instead of TMDb's audience rating.
  const review = isTV ? null : (reviewsCache || []).find(r => r.tmdb_id === film.id);
  const link = review ? `pages/${review.slug}.html` : `pages/movie.html?id=${film.id}`;
  // movie.html only knows films: a series id there opens an unrelated film.
  const open = isTV ? '<div class="cinema-card">' : `<a href="${link}" class="cinema-card">`;

  return `
    ${open}
      <div class="cinema-poster">
        ${posterUrl
          ? `<img src="${posterUrl}" alt="${title}" loading="lazy" onerror="this.parentElement.style.background='var(--ink3)';this.remove()" />`
          : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:40px;">🎬</div>`}
        ${langName ? `<div class="cinema-lang">${langName}</div>` : ''}
        ${scoreBadge(review, film.vote_average, film.vote_count)}
      </div>
      <div class="cinema-info">
        <div class="cinema-title">${title||'Unknown'}</div>
        <div class="cinema-meta">${year}</div>
      </div>
    ${isTV ? '</div>' : '</a>'}`;
}

/* ---- Render review row ---- */
function renderReviewRow(film, type) {
  const isTV = type === 'tv';
  const title = isTV ? (film.name||film.original_name) : (film.title||film.original_title);
  const posterUrl = film.poster_path ? TMDB.poster(film.poster_path,'w92') : null;
  const score = TMDB.audienceRating(film.vote_average, film.vote_count);
  const lang = film.original_language;
  const langName = langNames[lang] || (lang ? lang.toUpperCase() : '');
  const year = (film.release_date||film.first_air_date||'').slice(0,4);
  const rasas = TMDB.genreTags((film.genre_ids||[]).map(id=>({id})));
  const userScore = film.vote_average ? film.vote_average.toFixed(1) : '?';
  const usc = parseFloat(userScore)>=7 ? '#2ECC71' : parseFloat(userScore)>=5 ? '#F39C12' : '#E74C3C';

  return `
    <a href="pages/movie.html?id=${film.id}" class="review-row">
      <div class="rr-score ${scoreClass(score)}">
        <div class="rr-score-num">${score||'?'}</div>
        <div class="rr-score-lbl">AUDIENCE</div>
      </div>
      ${posterUrl
        ? `<img src="${posterUrl}" class="rr-poster" alt="${title}" loading="lazy" onerror="this.style.display='none'" />`
        : `<div class="rr-poster"></div>`}
      <div class="rr-info">
        <div class="rr-top">
          <div class="rr-title">${title||'Unknown'}</div>
          <div class="rr-year">${year}</div>
          ${langName ? `<div class="rr-lang">${langName}</div>` : ''}
        </div>
        <div class="rr-rasas">${rasas.slice(0,2).map(r=>`<span class="rtag">${r}</span>`).join('')}</div>
      </div>
      <div class="rr-right">
        <div class="rr-user-score" style="color:${usc};">${userScore}</div>
        <div class="rr-user-label">User score</div>
      </div>
    </a>`;
}



/* ---- LOAD FUNCTIONS ---- */

/* In cinemas — real Indian releases only. The old hardcoded ID list here
   turned out to be entirely wrong (IDs resolved to unrelated Western/
   international titles — Smile 2, Anora, Damsel, etc.), so this now
   always pulls from TMDb's actual India-region now_playing feed,
   filtered to Indian-language originals. Films CineRaaga has reviewed are
   pinned first — but only while their release date still falls inside the
   window TMDb reports for now_playing. Pinning unconditionally once kept a
   July release under "In cinemas now" into November. */
async function loadCinemas() {
  const grid = document.getElementById('cinemasGrid');
  if (!grid) return;

  const [nowPlaying, reviews, streaming] = await Promise.all([
    TMDB.get('/movie/now_playing', { region: 'IN' }),
    loadPublishedReviews(),
    fetchStreamingIds()
  ]);

  const { minimum, maximum } = nowPlaying?.dates || {};
  const pinned = (await Promise.all(reviews.map(r => TMDB.get(`/movie/${r.tmdb_id}`, {}))))
    .filter(f => f && f.release_date && minimum && maximum
      && f.release_date >= minimum && f.release_date <= maximum);
  const pinnedIds = new Set(pinned.map(f => f.id));

  const films = (nowPlaying?.results || [])
    .filter(f => INDIAN_LANGS.includes(f.original_language) && !pinnedIds.has(f.id));

  grid.innerHTML = [...pinned, ...films].filter(f => !streaming.has(f.id)).slice(0, 10)
    .map(f => renderCinemaCard(f, 'movie')).join('');
}

/* Recent reviews — Indian films */
async function loadReviews(sort) {
  const list = document.getElementById('reviewsList');
  if (!list) return;
  list.innerHTML = '<div class="review-skeleton"></div>'.repeat(5);

  let data;
  if (sort === 'top') {
    data = await TMDB.get('/discover/movie', {
      with_original_language: 'hi',
      sort_by: 'vote_average.desc',
      'vote_count.gte': 500
    });
  } else {
    // Trending Indian films this week
    const trending = await TMDB.get('/trending/movie/week', {});
    const indianFilms = (trending?.results || []).filter(f => INDIAN_LANGS.includes(f.original_language));

    if (indianFilms.length >= 4) {
      list.innerHTML = indianFilms.slice(0, 6).map(f => renderReviewRow(f, 'movie')).join('');
      return;
    }

    // Supplement with discover
    data = await TMDB.get('/discover/movie', {
      with_original_language: 'hi',
      sort_by: 'popularity.desc',
      'vote_count.gte': 100
    });
  }

  const results = (data?.results || [])
    .filter(f => INDIAN_LANGS.includes(f.original_language))
    .slice(0, 6);

  list.innerHTML = results.length
    ? results.map(f => renderReviewRow(f, 'movie')).join('')
    : '<div style="color:var(--text-muted);padding:20px;">No reviews available</div>';
}


/* Coming soon — Indian upcoming */
async function loadComingSoon() {
  const grid = document.getElementById('comingGrid');
  if (!grid) return;

  // Fetch upcoming Indian films. TMDb's "upcoming" feed also carries films
  // already out, including old ones re-released, so only dates after today
  // may appear under "Coming soon".
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const releaseWindow = {
    sort_by: 'primary_release_date.asc',
    'primary_release_date.gte': today,
    'primary_release_date.lte': new Date(Date.now() + 60*24*60*60*1000).toISOString().slice(0,10)
  };
  const [upcoming, southUpcoming] = await Promise.all([
    TMDB.get('/movie/upcoming', { region: 'IN' }),
    discoverByLanguages('/discover/movie', ['hi','ta','te','ml','kn'], releaseWindow)
  ]);

  const future = [
    ...(upcoming?.results || []).filter(f => INDIAN_LANGS.includes(f.original_language)),
    ...southUpcoming.filter(f => INDIAN_LANGS.includes(f.original_language))
  ]
  .filter((f, i, arr) => arr.findIndex(x => x.id === f.id) === i)
  .filter(f => f.release_date > today);

  // Many films share a release day. Take turns by language within a day, so
  // one industry doesn't fill all five places.
  const seen = {};
  future.forEach(f => {
    const key = `${f.release_date}|${f.original_language}`;
    f.turn = seen[key] = (seen[key] || 0) + 1;
  });
  const results = future
    .sort((a, b) => a.release_date.localeCompare(b.release_date) || a.turn - b.turn)
    .slice(0, 5);

  if (!results.length) {
    grid.innerHTML = '<div style="color:var(--text-muted);padding:12px;">No upcoming releases found</div>';
    return;
  }

  // Render matching trending-list-item structure for alignment
  grid.innerHTML = results.map((film, i) => {
    const lang = film.original_language;
    const langName = langNames[lang] || (lang ? lang.toUpperCase() : '');
    const rd = film.release_date
      ? new Date(film.release_date).toLocaleDateString('en-IN', {day:'numeric', month:'short'})
      : '';
    return `
      <a href="pages/movie.html?id=${film.id}" class="trending-list-item">
        <div class="tli-rank">${i+1}</div>
        <div class="tli-title">${film.title || film.name}</div>
        <div class="tli-lang">${langName}</div>
        <div class="tli-score">
          <div class="tli-score-num" style="color:var(--text-muted);font-size:11px;white-space:nowrap;">${rd}</div>
        </div>
      </a>`;
  }).join('');
}

/* TV Shows */
async function loadTV() {
  const grid = document.getElementById('tvGrid');
  const list = document.getElementById('tvReviewsList');

  const data = await TMDB.get('/trending/tv/week', {});
  let indianTV = (data?.results || []).filter(f => INDIAN_LANGS.includes(f.original_language));

  // Trending-this-week rarely has 6+ Indian shows — supplement with a
  // language-filtered discover call instead of padding with global shows.
  if (indianTV.length < 6) {
    const supplement = await discoverByLanguages('/discover/tv', ['hi','ta','te','ml','kn'], { sort_by: 'popularity.desc' });
    indianTV = [...indianTV, ...supplement.filter(f => INDIAN_LANGS.includes(f.original_language))]
      .filter((f,i,arr) => arr.findIndex(x=>x.id===f.id)===i);
  }

  const mixed = indianTV.slice(0,6);

  if (grid) grid.innerHTML = mixed.map(f => renderCinemaCard(f, 'tv')).join('');
  if (list) list.innerHTML = mixed.slice(0,4).map(f => renderReviewRow(f,'tv')).join('');
}




function initTopTabs() {
  document.querySelectorAll('.top-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.top-tab').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.getElementById('tab-movies').style.display = tab==='movies'?'block':'none';
      document.getElementById('tab-tv').style.display = tab==='tv'?'block':'none';
      if (tab==='tv') loadTV();
    });
  });
}

function initReviewSort() {
  document.querySelectorAll('.rsort-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.rsort-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      loadReviews(btn.dataset.sort);
    });
  });
}

/* ---- Fix gap CSS issue inline ---- */
function fixGaps() {
  // Remove empty space between sections
  document.querySelectorAll('.home-section').forEach(s => {
    s.style.paddingTop = '20px';
    s.style.paddingBottom = '20px';
  });
}

/* ---- Init ---- */
document.addEventListener('DOMContentLoaded', () => {
  initTopTabs();
  loadCinemas();
  loadComingSoon();
  renderExplorerSections();
});

/* ===========================
   TRENDING THIS WEEK LISTS
   RT-style clean list
   =========================== */

let trendingMoviesData = [];
let trendingTVData = [];

function renderTrendingItem(film, rank, type) {
  const isTV = type === 'tv';
  const title = isTV ? (film.name||film.original_name) : (film.title||film.original_title);
  const score = TMDB.audienceRating(film.vote_average, film.vote_count);
  const lang = film.original_language;
  const langName = langNames[lang] || (lang ? lang.toUpperCase() : '');
  const sc = score >= 75 ? 'green' : score >= 55 ? 'amber' : 'red';
  const icon = sc === 'green' ? '▲' : sc === 'amber' ? '●' : '▼';

  return `
    <a href="pages/movie.html?id=${film.id}" class="trending-list-item">
      <div class="tli-rank">${rank}</div>
      <div class="tli-title">${title||'Unknown'}</div>
      <div class="tli-lang">${langName}</div>
      <div class="tli-score">
        <div class="tli-score-icon ${sc}">${icon}</div>
        <div class="tli-score-num">${score ? score+'%' : '—'}</div>
      </div>
    </a>`;
}

async function loadTrendingMovies(langFilter) {
  const list = document.getElementById('trendingMoviesList');
  if (!list) return;

  if (!trendingMoviesData.length) {
    list.innerHTML = '<div class="trending-skeleton-item"></div>'.repeat(10);
    // Fetch Indian trending movies
    const [hi, south] = await Promise.all([
      TMDB.get('/trending/movie/week', {}),
      TMDB.discover({ with_original_language:'ta,te,ml,kn', sort_by:'popularity.desc', 'vote_count.gte':50 })
    ]);
    const hiFilms = (hi?.results||[]).filter(f => INDIAN_LANGS.includes(f.original_language));
    const southFilms = (south?.results||[]).filter(f => INDIAN_LANGS.includes(f.original_language));

    // Merge and deduplicate
    trendingMoviesData = [...hiFilms, ...southFilms]
      .filter((f,i,arr) => arr.findIndex(x=>x.id===f.id)===i)
      .sort((a,b) => b.popularity - a.popularity);
  }

  let filtered = langFilter && langFilter !== 'all'
    ? trendingMoviesData.filter(f => f.original_language === langFilter)
    : trendingMoviesData;

  // If filtered is empty, show all
  if (!filtered.length) filtered = trendingMoviesData;

  list.innerHTML = filtered.slice(0,10).map((f,i) => renderTrendingItem(f, i+1, 'movie')).join('') ||
    '<div style="color:var(--text-muted);padding:12px;">No results</div>';
}

async function loadTrendingTV(langFilter) {
  const list = document.getElementById('trendingTVList');
  if (!list) return;

  if (!trendingTVData.length) {
    list.innerHTML = '<div class="trending-skeleton-item"></div>'.repeat(10);
    const data = await TMDB.get('/trending/tv/week', {});
    trendingTVData = (data?.results||[]);
  }

  let filtered = langFilter && langFilter !== 'all'
    ? trendingTVData.filter(f => f.original_language === langFilter)
    : trendingTVData.filter(f => INDIAN_LANGS.includes(f.original_language));

  // Fallback to global if no Indian TV found
  if (!filtered.length) filtered = trendingTVData.slice(0,10);

  list.innerHTML = filtered.slice(0,10).map((f,i) => renderTrendingItem(f, i+1, 'tv')).join('') ||
    '<div style="color:var(--text-muted);padding:12px;">No results</div>';
}

function initTrendingTabs() {
  // Movies tabs
  document.querySelectorAll('.trending-col-tab[data-col="movies"]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.trending-col-tab[data-col="movies"]').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      loadTrendingMovies(btn.dataset.filter);
    });
  });

  // TV tabs
  document.querySelectorAll('.trending-col-tab[data-col="tv"]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.trending-col-tab[data-col="tv"]').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      loadTrendingTV(btn.dataset.filter);
    });
  });

  // Initial load
  loadTrendingMovies('all');
  loadTrendingTV('all');
}

// Add to DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => {
  initTrendingTabs();
});


/* Titles are hand-maintained, but an apostrophe or quote in one would
   otherwise break out of the attribute it lands in. */
function escapeAttr(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/* ===========================
   RANKER-STYLE EXPLORER LISTS
   Visual cards with collage thumbnails
   =========================== */

const explorerCategoryLabel = {
  evergreen: 'All time',
  ott: 'OTT',
  trending: 'Trending',
  language: 'Language',
  awards: 'Awards',
  genre: 'Genre',
  actor: 'Actor',
  director: 'Director',
  setting: 'Setting'
};

/* Section heading + subtitle per category — mirrors js/lists.js's
   categoryHeading so the two pages describe the same category the same
   way, without sharing code across two separately-loaded page bundles. */
const explorerCategoryHeading = {
  evergreen: ['All-time greats', 'The definitive canon of Indian cinema'],
  ott:       ['OTT picks', 'The best Indian content streaming right now'],
  trending:  ['Trending now', 'Lists people are reading this week'],
  language:  ['By language', 'The best films from every Indian cinema industry'],
  awards:    ['Awards & recognition', 'Indian cinema on the world stage'],
  /* Named to match how Mahe refers to this tier: country-wide,
     every-language genre rankings — as distinct from the actor-specific
     section below it. */
  genre:     ['All India Best Films', 'The films that define each kind of story, across every Indian language'],
  actor:     ['By actor', 'Careers worth revisiting, one performer at a time'],
  director:  ['By director', 'The filmmakers whose work rewards a full retrospective'],
  setting:   ['By setting', 'Where a film takes place, and why it matters']
};

let explorerListsData = [];

/* Populated lists first, most recently updated first within that group;
   seeded-but-empty lists fill in behind them, keeping index order. Used
   for both the initial load and every filter re-render. */
function orderForDisplay(a, b) {
  const aHas = a.entries.length > 0, bHas = b.entries.length > 0;
  if (aHas !== bHas) return aHas ? -1 : 1;
  if (aHas && a.updated !== b.updated) {
    return String(b.updated || '').localeCompare(String(a.updated || ''));
  }
  return 0;
}

/* ---- Load real curated lists (data/lists/*.json) — counts and
   preview titles come straight from the data, never hand-typed ---- */
async function loadExplorerListsData() {
  try {
    const indexRes = await fetch('data/lists/index.json');
    const index = await indexRes.json();
    const fullLists = await Promise.all(
      index.map(entry => fetch(`data/lists/${entry.slug}.json`).then(r => r.json()).catch(() => null))
    );
    /* Empty lists are kept, not filtered out — a seeded-but-uncurated list
       renders an honest "0 films — coming soon" card rather than being
       silently hidden. Populated lists sort first so the featured slot is
       never an empty one. */
    const mapped = index.map((entry, i) => ({
      id: entry.slug,
      filter: entry.category === 'evergreen' ? 'alltime' : entry.category,
      /* Raw category key, kept alongside the display label above — used
         to group lists into sections and to build the "See all" link to
         pages/lists.html?cat=<rawCategory>. */
      rawCategory: entry.category,
      category: explorerCategoryLabel[entry.category] || entry.category,
      title: entry.title,
      description: entry.description || '',
      /* The per-list file wins: that's the file an editor touches when adding
         entries, so its date is the one that actually tracks curation. The
         index copy is a hand-maintained mirror and drifts. */
      updated: fullLists[i]?.updated_at || fullLists[i]?.updated
        || entry.updated_at || entry.updated || null,
      count: (fullLists[i]?.entries || []).length,
      /* Path is relative to frontend/navras, so it works as-is from
         index.html; a renderer under pages/ would need to prefix '../'. */
      thumbnail: fullLists[i]?.thumbnail || null,
      entries: fullLists[i]?.entries || []
    }));

    /* Covers are assigned in index.json's own order — BEFORE the
       recency sort below reorders the array for display. pages/lists.html
       computes covers the same way, over the same untouched index.json
       order, so the two pages agree on which film is each list's cover
       without sharing any other state.

       A list with its own thumbnail never shows a cover poster at all —
       it must not still claim one from the shared pool, or its top film
       becomes unavailable to every other list for a poster nobody ever
       sees. */
    const covers = pickListCovers(mapped.filter(l => !l.thumbnail).map(l => ({ id: l.id, entries: l.entries })));
    mapped.forEach(l => { l.coverEntry = covers[l.id] || null; });

    explorerListsData = mapped.sort(orderForDisplay);
  } catch (e) {
    explorerListsData = [];
  }
}

/* The lists are needed by both the Lists section and the strip beside the
   banner; both go through here so the files are fetched once. */
let explorerListsPromise = null;
function ensureExplorerLists() {
  return explorerListsPromise || (explorerListsPromise = loadExplorerListsData());
}

let explorerPosterCache = {};

/* One poster for the whole list — list.coverEntry (see js/list-covers.js)
   already picked which film; its art comes from our film database
   (js/film-db.js). */
async function fetchCoverPoster(list) {
  if (!list.coverEntry) return null;
  if (explorerPosterCache[list.id] !== undefined) return explorerPosterCache[list.id];

  const path = (await filmRecord(list.coverEntry.film))?.poster_path;
  const url = path ? `https://image.tmdb.org/t/p/w342${path}` : null;

  explorerPosterCache[list.id] = url;
  return url;
}

/* Every list renders as an equal-sized card — no featured mega-card, since
   all ten deserve the same weight until editorial curation says otherwise.
   A populated list shows a single poster — its own cover film, picked and
   deduplicated across every list by pickListCovers — rather than a
   collage of four unrelated crops. An empty one gets an honest
   "Coming soon" tag rather than a poster of nothing. */
function renderExplorerCard(list, coverUrl) {
  const isEmpty = !list.entries.length;
  /* The real, distinct, crawlable URL — see scripts/generate-list-pages.py.
     pages/list.html?slug=… still works as a fallback; nothing here needs it. */
  const href = `pages/list-${encodeURIComponent(list.id)}.html`;

  /* A list may supply its own artwork. It wins over the generated cover
     poster, which is a stand-in for lists that have none. */
  const media = list.thumbnail
    ? `<div class="elc-thumb"><img src="${list.thumbnail}" alt="${escapeAttr(list.title)}" loading="lazy" /></div>`
    : isEmpty
    ? `<div class="elc-soon"><span class="elc-soon-tag">Coming soon</span></div>`
    : `<div class="elc-poster-cover">${coverUrl ? `<img src="${coverUrl}" alt="" loading="lazy" />` : ''}</div>`;

  return `
    <a href="${href}" class="elc-card${isEmpty ? ' elc-empty' : ''}" data-id="${list.id}">
      ${media}
      <div class="elc-body">
        <div class="elc-category">${list.category}${isEmpty ? '' : ` · ${list.count} films`}</div>
        <div class="elc-title">${list.title}</div>
        ${list.description ? `<div class="elc-desc">${list.description}</div>` : ''}
      </div>
    </a>`;
}

/* Ten "coming soon" cards read as an unfinished site, not as editorial
   work in progress. The homepage section appears once a single list is
   meaningfully curated — one card with three real films is enough to show
   what the section is for. Below that it stays hidden; the lists themselves
   are untouched and stay reachable at pages/list-<slug>.html and
   pages/lists.html. The gate lifts by itself, with no code change. */
const MIN_ENTRIES_FOR_CURATED = 3;

/* The homepage is a shop window, not the catalogue — pages/lists.html
   deliberately shows every list, in full, within its category.

   Per-section cap: trims coming-soon filler only, never a curated list.
   A category with more curated lists than this simply shows all of them
   — the cap exists to keep an all-coming-soon category from padding
   itself out to a full row, not to hide finished work. */
const SECTION_MAX_CARDS = 8;

/* Render one section per category — By genre, By actor, … — instead of a
   single grid behind filter tabs. A shared recency-sorted grid buried the
   one actor list among eleven genre lists; grouping by category is what
   actually answers "show me the actor lists" without a click.

   Categories with zero curated lists (still all "coming soon") are
   collected into one trailing section instead of each getting its own
   near-empty row — a "By setting" section with a single coming-soon card
   reads as a bug, not as a category. */
async function renderExplorerSections() {
  const section = document.getElementById('explorerListsSection');
  const host = document.getElementById('explorerCategorySections');
  if (!section || !host) return;

  await ensureExplorerLists();

  const curatedExists = explorerListsData.some(l => l.entries.length >= MIN_ENTRIES_FOR_CURATED);
  if (!curatedExists) {
    section.hidden = true;
    return;
  }
  section.hidden = false;

  // Preserve index.json's category order rather than imposing one here —
  // a new category needs no code change to appear in the right place.
  const catOrder = [];
  explorerListsData.forEach(l => { if (!catOrder.includes(l.rawCategory)) catOrder.push(l.rawCategory); });

  const populatedCats = catOrder.filter(cat =>
    explorerListsData.some(l => l.rawCategory === cat && l.entries.length));
  const emptyCats = catOrder.filter(cat => !populatedCats.includes(cat));

  const sectionsHtml = populatedCats.map(cat => {
    const listsInCat = explorerListsData.filter(l => l.rawCategory === cat).sort(orderForDisplay);
    const curated = listsInCat.filter(l => l.entries.length);
    const soon = listsInCat.filter(l => !l.entries.length);
    const shown = [...curated, ...soon.slice(0, Math.max(0, SECTION_MAX_CARDS - curated.length))];
    const [heading, sub] = explorerCategoryHeading[cat] || [explorerCategoryLabel[cat] || cat, ''];

    return `
      <div class="elg-cat-section" data-cat="${cat}">
        <div class="elg-cat-head">
          <div>
            <div class="elg-cat-title">${heading}</div>
            ${sub ? `<div class="elg-cat-sub">${sub}</div>` : ''}
          </div>
          <a href="pages/lists.html?cat=${encodeURIComponent(cat)}" class="home-see-all">See all →</a>
        </div>
        <div class="explorer-lists-grid">${shown.map(l => renderExplorerCard(l, null)).join('')}</div>
      </div>`;
  });

  if (emptyCats.length) {
    const soonCards = emptyCats.flatMap(cat => explorerListsData.filter(l => l.rawCategory === cat));
    sectionsHtml.push(`
      <div class="elg-cat-section" data-cat="_soon">
        <div class="elg-cat-head">
          <div>
            <div class="elg-cat-title">More categories, coming soon</div>
            <div class="elg-cat-sub">Seeded, not yet curated — hand-ranked entries are still being written.</div>
          </div>
        </div>
        <div class="explorer-lists-grid">${soonCards.map(l => renderExplorerCard(l, null)).join('')}</div>
      </div>`);
  }

  host.innerHTML = sectionsHtml.join('');

  // Cover art only exists on populated lists — skip the TMDb round-trip
  // entirely for seeded-but-empty ones and for lists with their own
  // supplied thumbnail.
  const needPosters = explorerListsData.filter(l =>
    l.entries.length && !l.thumbnail && host.querySelector(`[data-id="${CSS.escape(l.id)}"]`));
  for (const list of needPosters) {
    const url = await fetchCoverPoster(list);
    if (!url) continue;
    const card = host.querySelector(`[data-id="${CSS.escape(list.id)}"]`);
    const cover = card?.querySelector('.elc-poster-cover');
    if (cover) cover.innerHTML = `<img src="${url}" alt="" loading="lazy" />`;
  }
}

/* ===========================
   EDITORIAL STRIP
   Featured story + trending list
   =========================== */

/* The list beside the banner holds only things CineRaaga has actually
   published: its reviews (data/reviews.json) and its most recently updated
   curated lists. It used to be a hand-typed array of headlines, most of them
   for reviews that were never written, all pointing at one generic article
   page. Nothing here is typed in any more — a new review or list shows up
   because it exists.

   Review fields are copied from the review page itself: score from its score
   box, tagline from its og:description. Those are real hand-assigned Navras
   Scores, so they are shown. */
const STRIP_MAX_LISTS = 6;

let reviewsCache = null;

async function loadPublishedReviews() {
  if (reviewsCache) return reviewsCache;
  try {
    const res = await fetch('data/reviews.json');
    reviewsCache = await res.json();
  } catch (e) {
    reviewsCache = [];
  }
  return reviewsCache;
}

async function loadStripStories() {
  const [reviews] = await Promise.all([loadPublishedReviews(), ensureExplorerLists()]);

  const reviewStories = [...reviews]
    .sort((x, y) => String(y.added || '').localeCompare(String(x.added || '')))
    .map(r => ({
      key: `review-${r.slug}`,
      category: 'Review',
      title: `${r.title}: ${String(r.tagline || '').replace(/\.$/, '')}`,
      meta: [r.language, r.year].filter(Boolean).join(' · '),
      score: r.navras_score,
      scoreClass: r.score_class,
      tmdbId: r.tmdb_id,
      type: 'movie',
      link: `pages/${r.slug}.html`,
      thumb: async () => {
        const data = await TMDB.get(`/movie/${r.tmdb_id}`, {});
        const path = data?.poster_path || data?.backdrop_path;
        return path ? `https://image.tmdb.org/t/p/w185${path}` : null;
      }
    }));

  // explorerListsData is already sorted populated-first, newest update first.
  const listStories = explorerListsData
    .filter(l => l.entries.length >= MIN_ENTRIES_FOR_CURATED)
    .slice(0, STRIP_MAX_LISTS)
    .map(l => ({
      key: `list-${l.id}`,
      category: 'List',
      title: l.title,
      meta: `${l.count} films · ${l.category}`,
      score: null,
      link: `pages/list-${encodeURIComponent(l.id)}.html`,
      thumb: async () => l.thumbnail || fetchCoverPoster(l)
    }));

  /* Reviews have their own section above the banner; they stand in here only
     if there are no lists. */
  return listStories.length ? listStories : reviewStories;
}

/* The main banner follows whatever Indian film is trending right now, so it
   never needs re-pointing by hand and never goes stale the way a hardcoded
   "now playing" pick did. Sources, in order:

     1. TMDb trending, today      — top Indian-language film
     2. TMDb trending, this week  — same, if today's chart has none
     3. TMDb now_playing (IN)     — most popular Indian film in cinemas

   The label says which one answered, so the banner only ever claims what its
   source supports. Title, language and year are TMDb's; nothing editorial is
   written for the slot. A film that has a real CineRaaga review links to the
   review and carries its real score. Returns null if TMDb is unreachable. */
async function pickBannerFilm(reviews = []) {
  const usable = m => INDIAN_LANGS.includes(m.original_language) && m.backdrop_path;
  const sources = [
    { label: 'Trending now', load: () => TMDB.get('/trending/movie/day', {}) },
    { label: 'Trending this week', load: () => TMDB.get('/trending/movie/week', {}) },
    {
      label: 'In cinemas now',
      load: async () => {
        const d = await TMDB.get('/movie/now_playing', { region: 'IN' });
        return d && { results: [...(d.results || [])].sort((x, y) => y.popularity - x.popularity) };
      }
    }
  ];

  for (const src of sources) {
    const data = await src.load();
    const film = (data?.results || []).find(usable);
    if (!film) continue;

    const review = reviews.find(r => r.tmdb_id === film.id);
    const year = (film.release_date || '').slice(0, 4);
    return {
      category: src.label,
      title: film.title || film.original_title,
      meta: [langNames[film.original_language], year].filter(Boolean).join(' · '),
      score: review ? review.navras_score : null,
      scoreClass: review ? review.score_class : null,
      tmdbId: film.id,
      type: 'movie',
      backdropPath: film.backdrop_path,
      link: review ? `pages/${review.slug}.html` : `pages/movie.html?id=${film.id}`
    };
  }
  return null;
}

async function buildEditorialStrip() {
  const strip = document.querySelector('.editorial-strip');
  const [reviews, allStories] = await Promise.all([loadPublishedReviews(), loadStripStories()]);

  // With TMDb unreachable the banner falls back to the newest review.
  const live = await pickBannerFilm(reviews);
  const featured = live || allStories[0];
  const stories = live ? allStories : allStories.slice(1);

  // Nothing to feature and nothing to list: no strip, rather than a frame.
  if (!featured) {
    if (strip) strip.hidden = true;
    return;
  }
  if (strip) strip.classList.toggle('no-stories', !stories.length);

  // Load featured backdrop — only use backdrop_path (wide image), never poster
  try {
    const data = featured.backdropPath
      ? { backdrop_path: featured.backdropPath }
      : await TMDB.get(`/${featured.type}/${featured.tmdbId}`, {});
    const efImg = document.getElementById('efImg');
    if (efImg && data?.backdrop_path) {
      const imgUrl = `https://image.tmdb.org/t/p/w1280${data.backdrop_path}`;
      // Preload to verify it works before setting
      const testImg = new Image();
      testImg.onload = () => { efImg.style.backgroundImage = `url('${imgUrl}')`; };
      testImg.onerror = () => { efImg.style.background = 'linear-gradient(135deg, #2a1a3e, #1a1a2e)'; };
      testImg.src = imgUrl;
    } else if (efImg) {
      efImg.style.background = 'linear-gradient(135deg, #2a1a3e, #1a1a2e)';
    }
  } catch(e) {
    const efImg = document.getElementById('efImg');
    if (efImg) efImg.style.background = 'linear-gradient(135deg, #2a1a3e, #1a1a2e)';
  }

  // Set featured content
  const efCat = document.getElementById('efCategory');
  const efTitle = document.getElementById('efTitle');
  const efMeta = document.getElementById('efMeta');

  if (efCat) efCat.innerHTML = `<span class="ef-cat-dot"></span>${featured.category}`;
  if (efTitle) efTitle.textContent = featured.title;
  if (efMeta) efMeta.innerHTML = `
    ${featured.score ? `<span class="ef-score ${featured.scoreClass}">${featured.score} Navras</span>` : ''}
    <span>${featured.meta}</span>
  `;

  // Make featured clickable
  const featuredEl = document.getElementById('editorialFeatured');
  if (featuredEl) featuredEl.onclick = () => window.location.href = featured.link;

  // Build story list
  const esList = document.getElementById('esList');
  if (!esList) return;

  const scoreColour = { green: '#2ECC71', amber: '#F39C12', red: '#E74C3C' };

  esList.innerHTML = stories.map(s => `
    <a href="${s.link}" class="es-story">
      <div class="es-story-img" id="es-img-${s.key}">
        <div style="width:100%;height:100%;background:var(--ink3);"></div>
      </div>
      <div class="es-story-info">
        <div class="es-story-cat">${s.category}</div>
        <div class="es-story-title">${s.title}</div>
        <div class="es-story-meta">
          ${s.score ? `<span style="color:${scoreColour[s.scoreClass] || 'inherit'};font-weight:600;">${s.score} Navras</span> · ` : ''}
          ${s.meta}
        </div>
      </div>
    </a>
  `).join('');

  // Load story thumbnails progressively
  for (const s of stories) {
    try {
      const url = await s.thumb();
      if (url) {
        const el = document.getElementById(`es-img-${s.key}`);
        if (el) el.innerHTML = `<img src="${url}" alt="" loading="lazy" />`;
      }
    } catch(e) {}
  }
}

/* Latest reviews: the editor's own words lead, with the poster small. */
async function buildLatestReviews() {
  const section = document.getElementById('latestReviews');
  const grid = document.getElementById('latestReviewsGrid');
  if (!section || !grid) return;

  const reviews = [...await loadPublishedReviews()]
    .sort((a, b) => String(b.added || '').localeCompare(String(a.added || '')))
    .slice(0, 6);
  if (!reviews.length) return;

  const when = p => p ? new Date(`${p}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : '';

  grid.innerHTML = reviews.map(r => `
    <a href="pages/${r.slug}.html" class="lr-card">
      <div class="lr-poster" id="lr-img-${r.tmdb_id}"></div>
      <div class="lr-body">
        <div class="lr-meta">${[r.language, r.year, when(r.published)].filter(Boolean).join(' · ')}</div>
        <div class="lr-title">${r.title}</div>
        <div class="lr-verdict">“${r.verdict || r.tagline}”</div>
        ${(r.rasas || []).length ? `<div class="lr-rasas">${r.rasas.map(n => `
          <span class="lr-rasa"><img src="images/rasas/small/${n}.jpg" alt="" loading="lazy" />${n.charAt(0).toUpperCase() + n.slice(1)}</span>`).join('')}</div>` : ''}
        ${r.watch_with && r.watch_with.who ? `<div class="lr-watch">Watch with: ${r.watch_with.who}</div>` : ''}
        <div class="lr-foot">
          <span class="lr-score ${r.score_class}">${r.navras_score} Navras</span>
          <span class="lr-read">Read review →</span>
        </div>
      </div>
    </a>`).join('');
  section.hidden = false;

  for (const r of reviews) {
    try {
      const data = await TMDB.get(`/movie/${r.tmdb_id}`, {});
      const el = document.getElementById(`lr-img-${r.tmdb_id}`);
      if (el && data?.poster_path) el.innerHTML = `<img src="${TMDB.poster(data.poster_path, 'w342')}" alt="" loading="lazy" />`;
    } catch (e) {}
  }
}

document.addEventListener('DOMContentLoaded', () => {
  buildEditorialStrip();
  buildLatestReviews();
});

/* ===========================
   ALREADY ON OTT
   TMDb keeps a film in now_playing for weeks after it starts streaming. These
   ids are left out of "In cinemas now": films released in the last 60 days
   that TMDb shows streaming in India, plus data/new_on_ott.json by hand.
   =========================== */

/* TMDb watch-provider ids for region IN (GET /watch/providers/movie):
   Netflix, Prime Video, Hotstar, SonyLIV, ZEE5. */
const OTT_PROVIDER_IDS = [8, 119, 2336, 237, 232];
const OTT_WINDOW_DAYS = 60;

/* Languages and providers are pipe-separated: on these two parameters a pipe
   is an OR. A comma list of languages silently matches nothing. */
async function fetchStreamingIds() {
  const day = d => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const query = page => TMDB.get('/discover/movie', {
    watch_region: 'IN',
    with_watch_providers: OTT_PROVIDER_IDS.join('|'),
    with_watch_monetization_types: 'flatrate',
    with_original_language: INDIAN_LANGS.join('|'),
    'primary_release_date.gte': day(new Date(Date.now() - OTT_WINDOW_DAYS * 864e5)),
    'primary_release_date.lte': day(new Date()),
    page
  });
  const [first, byHand] = await Promise.all([
    query(1),
    fetch('data/new_on_ott.json').then(r => r.json()).catch(() => [])
  ]);
  const rest = await Promise.all(
    Array.from({ length: Math.min(first?.total_pages || 1, 5) - 1 }, (_, i) => query(i + 2)));
  return new Set([
    ...[first, ...rest].flatMap(d => d?.results || []).map(m => m.id),
    ...byHand.filter(f => f.type !== 'tv' && new Date(f.release_date) <= new Date()).map(f => f.tmdb_id)
  ]);
}

/* ===========================
   COMING SOON ON OTT — text list
   Manually-curated upcoming OTT releases.
   TMDb doesn't reliably surface Indian OTT release dates,
   so this reads from a hand-maintained data file instead.
   =========================== */
async function loadOttComingList() {
  const col = document.getElementById('ottComingCol');
  const list = document.getElementById('ottComingList');
  if (!list || !col) return;

  let entries = [];
  try {
    const res = await fetch('data/coming_to_ott.json');
    entries = await res.json();
  } catch (e) {
    entries = [];
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcoming = entries
    .filter(f => new Date(f.release_date) > today)
    .sort((a, b) => new Date(a.release_date) - new Date(b.release_date));

  if (!upcoming.length) {
    col.style.display = 'none';
    return;
  }

  col.style.display = '';
  list.innerHTML = upcoming.slice(0, 5).map((f, i) => {
    const d = new Date(f.release_date);
    const dateLabel = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return `
    <a href="pages/browse.html" class="trending-list-item">
      <div class="tli-rank">${i+1}</div>
      <div class="tli-title">${f.title}</div>
      <div class="tli-lang">${f.language}</div>
      <div class="tli-score">
        <div class="tli-score-num" style="color:var(--text-muted);font-size:11px;white-space:nowrap;">${dateLabel}</div>
      </div>
    </a>
  `;
  }).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  loadOttComingList();
});
