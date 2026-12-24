# CineRaaga

Editorial site about Indian cinema — reviews, ranked lists, rasa-based discovery.
Hand-curated, not algorithmically generated. That distinction drives most of the
rules below.

Read `docs/LEARNING_LOG.md` before non-trivial work. It is the record of what has
already gone wrong here and why the current design is the way it is.

## The non-negotiable rule: never fabricate editorial content

Most of this project's history is cleaning up invented content. Do not add to it.

- **Navras Scores and rasa tags are hand-assigned editorial judgments.** Never
  derive them, never estimate them, never carry one over from a similar film.
  A score badge renders only when `score_status === "official"`.
- **Never invent film metadata** — counts, rankings, dates, blurbs, "top 5"
  orders, platform availability. If it isn't in the data files or a live API
  response, it doesn't go on the page.
- **A template field that looks like it just needs data is not a field that was
  supplied.** Leave placeholders alone rather than filling them with plausible
  numbers. Say what you left unfilled.
- **When a section's label makes a claim ("new on OTT", "coming soon",
  "most searched"), the source must actually support that claim.** TMDb
  popularity data does not track Indian OTT windows. Where no reliable source
  exists, use a hand-maintained file under `data/` seeded empty.
- **Empty is fine; fake is not.** Hide the section or show an honest empty
  state. Never fall back to stale catalog content.

Fabrication lives in the render path too, not just the data. Deleting a JSON file
doesn't remove the generator that would refill it. Dead code targeting a
non-existent element is one `<div>` away from going live again.

## Layout

- **`frontend/navras/` is the only frontend that deploys** (Vercel). The old
  `frontend/js|css|pages` were deleted as stale duplicates — don't recreate them.
- `data/lists/*.json` + `index.json` — ranked lists. `count` in the index is a
  hand-maintained mirror and drifts; **count real `entries` arrays**, never the
  index field.
- A list with `"ranked": false` is in release order: no position numbers on the
  page or in search, never the featured banner. Don't word it as a ranking.
- `data/film-db.json` — generated: one TMDb match per listed film. **After adding
  or editing list entries run `python3 scripts/build-film-db.py`**; settle doubtful
  films (`docs/FILM_MATCHES_TO_REVIEW.md`) in `scripts/film-overrides.json`, with
  the editor's approval. Run with `--refresh` at least every six months (TMDb
  cache limit; first fetched 2026-11-26). `data/films/` is an unrelated, unused
  backend export.
- Search: `js/search-engine.js` + `pages/search.html`. It answers only from lists,
  notes, reviews, bridges and `film-db.json`, and shows why each film was picked.
  **It does not use `data/mood` rasa tags** until the editor confirms them (they
  came from the prototype export; Drishyam is tagged Hasya).
- `data/bridges.json` ("liked X, try Y") and `watch_with` in `data/reviews.json`
  are editorial. Never write or suggest-and-save them without the editor's words.
  Bridge shape: `{"from":{title,year,language},"to":{...},"why":"..."}`.
- `data/rasa-films.json` — rasas per listed film, read by the Mood page. First
  filled by AI analysis **because Mahe asked for it (2026-11-28)**; that is a
  specific permission, not a change to the never-derive rule. Extended on
  2026-12-05, again at Mahe's request, to the 47 films new in that day's lists. While `status` is
  `suggested` the page says so; set `approved` only on Mahe's word. Don't add or
  change placements unasked. Review sheet: `docs/RASA_ASSIGNMENTS.md`. A review's
  own rasas always win. `data/mood/*.json` is the old prototype export, no longer
  read by any page.
- `data/mood-extra.json` — Mood page films beyond the lists (702, added at
  Mahe's request 2026-11-28: "add more from your search"). TMDb title/year/poster
  plus AI-suggested rasas, same approval rule as above. Not CineRaaga picks: the
  page marks our own films and says the rest come from TMDb; keep that
  distinction, and don't feed these into lists, search or the homepage. Indian
  films only — check `origin_country`, since bn/pa results include Bangladeshi and
  Pakistani films. Run `python3 scripts/build-mood-extra.py` at least every six
  months. Review sheet: `docs/RASA_ASSIGNMENTS_EXTRA.md` (update it with edits).
- `data/reviews.json` — one entry per published review page, fields copied from
  the page itself (score box, og:description, byline date). Add an entry when a
  review is published; the homepage strip and banner read it. `added` is the full
  first-publish date and decides order (newest leads the homepage, large). Then
  run `build-film-db.py`, `build-reviews-page.py` (`pages/reviews.html` is
  generated; never hand-edit) and `generate-sitemap.py`. Each review page needs
  an `og:image` (the film's backdrop) so shared links show a picture.
- **Two scores, two looks.** A Navras Score is coloured and says "Navras"; TMDb's
  audience rating is a neutral `★ 7.6` out of ten (`TMDB.audienceStars`), hidden
  under five votes. Never colour it, scale it to 100 or put it in structured data.
- `build-reviews-page.py` also writes each review page's structured data (JSON-LD)
  from `data/reviews.json`; don't hand-edit that block.
- `data/coming_to_ott.json` — hand-maintained, seeded empty. TMDb can't source
  upcoming OTT dates.
- **"What to watch tonight"** (`js/watch-tonight.js`) replaced "New on OTT" on
  2026-12-24: Mahe's point was that every OTT app already shows its own new
  arrivals. It picks by feeling across all apps, from list films with a written
  `why_it_ranks` and reviews scoring 70+. Platforms come live from
  `/movie/{id}/watch/providers`; the JustWatch credit under the cards is required.
  Keep the "suggestions" note until `rasa-films.json` is `approved`.
- `data/new_on_ott.json` — now only keeps films out of "In cinemas now" when TMDb
  doesn't yet show them streaming. Verify a platform with
  `/movie/{id}/watch/providers`, never an aggregator.
- TMDb `with_original_language`: pipe (`hi|ta|te`) is OR; a comma list silently
  returns nothing.
- `pages/review-template.html` — locked structure (changed 2026-11 at Mahe's
  request; long passages read as routine):
  **What's different → Who steals the show → What will you feel (one line per
  rasa) → What stays with you → Music → Should you watch it**, then an optional
  folded "full review". One or two sentences each; drop unanswered questions.
  Don't add sections. Which line sits under which rasa is the editor's call.
  The two July reviews keep the old structure.
- **Theme (Mahe's choice):** review pages are white with black text
  (`<body class="reading-page">`, no dark/light button); the homepage and all other
  pages stay dark by default. Don't change one to match the other.
- `css/style.css` loads before `home.css` — check for a duplicate selector in the
  later file before adding specificity or `!important`.

## Naming: "Navras" means two things

- **Site brand → CineRaaga.** Page titles, meta, headers, footer, bylines.
- **Scoring methodology → stays "Navras".** `navras_score`, `NAVRAS_CONFIG`,
  `.navras-*` CSS classes, "Navras Score" labels, the `frontend/navras/` path,
  and `hello@navras.app`.
- **Public origin is `https://www.cineraaga.com`** (`scripts/site_config.py`). Never
  put `navras.vercel.app` (stale pre-rebrand deployment) or `cineraaga.vercel.app`
  in a sitemap, robots.txt or canonical tag.

Never blanket-regex across this distinction. Classify each occurrence.

## Working style

- **One commit per file or concern**, not one big commit.
- **Append to files, don't overwrite.** A spec giving "the full contents" of a
  file usually means "add this" — check what's there first. This nearly deleted
  13 lists once.
- **New pages must handle old data shapes.** List entries may or may not pin a
  `tmdb_id`; `data/film-db.json` covers both.
- **Never resolve a film by title search in the browser.** Use `filmRecord()`
  (`js/film-db.js`).
- **A file marked "already fixed" in a previous pass may not be.** Re-grep for
  `score:`, `Navras`, and hardcoded numbers rather than trusting the label.
- **Check whether "leftover" code is still *called*,** not just whether its
  markup exists. An unguarded write to a missing element threw and silently
  killed the hamburger menu, language switcher, and search on every page load.
- **Log substantive passes to `docs/LEARNING_LOG.md`** — What happened / Concept /
  Traps.

## Verification gotchas

- Browser HTTP caching has faked failures repeatedly. Hard-reload or serve from a
  fresh port before believing a fix didn't work.
- `preview_start`'s named-server launcher sandbox breaks `python3 -m http.server`.
  Start static servers via Bash, then `preview_start({url})`.
- Before assuming you caused a rendering artifact, `git stash` and check whether
  it predates your change.
