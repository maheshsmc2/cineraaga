# Learning Log

## 2026-07-19 — Purged fabricated scores and dead legacy code from frontend/navras

**What happened:**

A full audit of `frontend/navras/` turned up fabricated editorial content in far more places than the one file (`movie.html`) that prompted the pass. Fixed, one commit per file/concern:

- `pages/movie.html` — deleted the "Desi Score™ breakdown," six identical hardcoded sub-scores (cultural resonance, music, performances, direction, family viewability, rewatch value) shown on every film regardless of what film it was. Cleaned up the matching `animateBars()` call in `js/movie.js`.
- `frontend/js`, `frontend/css`, `frontend/pages` — deleted outright. Stale duplicates of the pre-Navras frontend; Vercel only ever deploys `frontend/navras`.
- `js/home.js` (previously believed fixed) — three separate live fabrications survived an earlier pass:
  - `editorialStories` hardcoded "Navras 72/100" style badges. Every curated film is currently `score_status:"placeholder"`, so none should show a badge at all.
  - `loadOttPosterGrid` rendered a hand-typed fake number as the score badge instead of the real `vote_average`/`vote_count` TMDb had already returned in the same request.
  - The homepage "Explore lists" section used a hardcoded array with invented counts ("50 Greatest Bollywood Films" when only 10 are actually curated) and fake preview titles, totally disconnected from `data/lists/*.json`. Rewired to fetch the real data.
- `js/mood.js` — the entire mood-search page ran on a hand-typed `filmDatabase` with fabricated Navras scores per film, and the nine rasa cards showed fake film counts ("142 films" for Shringara; the real number is 16). Rewrote to fetch `data/mood/*.json` for all nine rasas and apply the score display rule.
- `pages/article.html` — a "Best Malayalam Films of 2025" article with hardcoded "NAVRAS" score badges (91/88/85/83/72) for films that are curated-but-placeholder or not curated at all.
- `pages/review-template.html` — same "Desi Score breakdown" fabrication as `movie.html`, in the hand-editing review template. The single Navras-score field in that template is legitimate (real schema, editor fills it in); the six-dimension breakdown is not — that concept doesn't exist anywhere in the data model.
- `pages/lists.html` + `js/lists.js` — the "Featured list" banner at the top of the Lists page hardcoded a "50 films" count (real: 10) and a top-5 order (Mughal-E-Azam, DDLJ, Lagaan, Dangal, 3 Idiots) that didn't even match the real ranked order in `data/lists/bollywood50.json`. Rewired to render from the actually-loaded list data.
- `js/main.js` — `rasaData` and `ottData`, two more hand-typed fabricated-score objects, turned out to be pure dead code: the `.mood-card`, `#moodResultsLabel`, and `#ottCardsGrid` elements they targeted don't exist anywhere in the current `index.html`. Worse, the init call `selectMood('shringara')` threw an uncaught `TypeError` on every homepage load, which silently killed the rest of that `DOMContentLoaded` handler — breaking the hamburger menu, the language switcher, and the hero search's Enter-to-browse. Confirmed the crash with a direct console reproduction, removed the dead code, confirmed the hamburger menu works again.

**Concept:**

The project's non-negotiable rule is that Navras Scores and rasa tags are hand-assigned editorial judgments, never derived algorithmically, and a score badge only renders when `score_status === "official"` — which, as of this pass, is zero films in the entire curated dataset. Any numeric "Navras" badge visible anywhere on the site right now is therefore fabricated by construction, whether it's baked into JS as a data object or typed directly into HTML.

**Traps:**

- A file being labeled "already fixed" in a previous pass doesn't mean it's fully fixed — `home.js` and `main.js` were both marked done and both still had live fabrication. Worth re-grepping fixed files for `score:`, `Navras`, and hardcoded numbers rather than trusting the label.
- Dead code isn't harmless. `main.js`'s unused mood-card feature wasn't just clutter — an unguarded `document.getElementById(...).textContent = ...` on a missing element threw and silently broke unrelated same-handler functionality (hamburger, language switcher, search). Always check whether a "leftover" function is still being *called*, not just whether its target markup still exists.
- Browser HTTP caching made local verification unreliable — editing a JS file and reloading the same `localhost` origin kept serving the old cached script even across new tabs. Confirmed fixes by serving from a fresh port instead of fighting the cache.
- Two independent CSS files (`movie.css`, `review.css`) still contain orphaned `.desi-bar-*` / `.rv-desi-*` rules after the matching HTML was deleted. Left untouched per explicit instruction not to touch CSS — dead but harmless (no matching elements left to select).

## 2026-07-21 — CineRaaga brand rollout: logo, favicon, site-wide rebrand

**What happened:**

Rolled out the new CineRaaga brand assets and renamed the site across every user-facing surface, one commit per step:

- Added the three supplied brand PNGs (full wordmark, nav wordmark, favicon "C" mark) under the new `frontend/navras/images/brand/`.
- Replaced the SVG-mark + "Navras" text logo in the header with an `<img>` of the new wordmark (`height: 36px`, width auto) on `index.html` and every page in `pages/`, keeping the "Cinema · Music · Art" tagline beside it.
- Discovered the supplied PNGs had no alpha channel — flat RGB with a near-white (~244–254) background baked in, which rendered as a visible white box on the dark navbar. Unblended the near-white background into real transparency (recover true color via `alpha = 255 - min(R,G,B)`, then un-premultiply the RGB channels), confirmed by compositing onto a dark background before shipping.
- Added `<link rel="icon" type="image/png">` favicon tags to every page, path-adjusted for root (`index.html`) vs `pages/` depth.
- Swept every user-facing "Navras" brand mention (page titles, meta descriptions, section headers like "Trending on Navras", footer logo/column/copyright, editorial bylines, "Curated by Navras" copy) to "CineRaaga" — cataloged all ~150 occurrences across HTML/JS first, classified each as brand vs. methodology, then applied as exact literal-string replacements per file (not a blanket regex) so nothing genuinely ambiguous got auto-changed.
- Left untouched, deliberately: `navras_score` fields, `NAVRAS_CONFIG`, any `.navras-*`/`.rv-navras-*` CSS class name, "Navras Score"/"Navras /100"/"72 Navras" style score labels (including the "Navras score guide" widget), the `frontend/navras/` folder and all file names, and the real infrastructure strings `hello@navras.app` / `navras.vercel.app`.

**Concept:**

"Navras" now means two different things in this codebase and the task required telling them apart: the **site brand** (renaming to CineRaaga) and the **scoring methodology name** (staying "Navras Score" — it's the hand-assigned rating system, not the site identity, and the task explicitly protected it). Treating every string match the same way would have either left the rebrand half-done or broken the one non-negotiable methodology label from the previous cleanup pass.

**Traps:**

- Supplied "final" brand assets aren't guaranteed to be production-ready — always open image files and check the actual pixel data (`img.mode`, alpha extrema) rather than trusting that a logo PNG is transparent because it looks transparent in a preview tool that renders a checkerboard for missing alpha.
- `preview_start`'s named-server launcher runs child processes in a sandbox where even `os.listdir('.')` and `os.getcwd()` raise `PermissionError` — this broke a plain `python3 -m http.server --directory ...` command in ways that had nothing to do with the command being wrong. `python3 -P` (isolate from cwd) got the process to start, but absolute/relative directory serving still 404'd in that sandbox; starting the same static server via the Bash tool instead worked immediately. When a `.claude/launch.json` server won't start for reasons that look environmental rather than command-related, falling back to Bash + `preview_start({url})` is a faster path than debugging the sandbox.
- Browser HTTP/tab caching (same issue as the previous entry) made two separate pieces of this work look broken when they weren't — the logo transparency fix and the text rebrand both initially "failed" in a screenshot until a hard reload (`location.reload(true)`) proved the served file was already correct.

## 2026-07-25 — First real review published: Dhamaal 4 (2026)

**What happened:**

Published `pages/dhamaal-4-2026.html` — the first piece of real editorial content on CineRaaga, as opposed to template/sample copy. Copied `pages/review-template.html` and filled every "CHANGE THIS" marker (title, TMDb ID, category pills, meta row, rasas, one-line verdict, Navras Score of 42 with the `red` color class, watch status, byline, and the full review body) from Mahe's supplied content, verified it renders correctly (poster loads from the TMDb ID, score badge color, verdict box), then committed and pushed.

Workflow behind this one: Mahe records the review as voice notes, cleans up the transcript into structured copy with Claude (chat), then hands the finished text to Claude Code to slot into the template and publish. This log entry exists to mark that this pipeline produced a real, shipped page for the first time.

**Concept:**

Filling a template isn't the same job as writing one. The task was explicit that nothing should be invented beyond the supplied content — several "CHANGE THIS" markers (the three-word tags, IMDb/RT scores, the "trending" sidebar, related-reviews links) had no corresponding data in this batch, so the instruction was to leave the template's original placeholder values in place rather than guess. A published page can legitimately still contain scaffolding left for a later pass, as long as that's a deliberate, stated choice and not a gap nobody noticed.

**Traps:**

- The template's four generic `.rv-para` slots (opening hook / good / problem / final verdict) don't map onto arbitrarily-named content sections. Mahe's copy came pre-divided into five labeled sections (Mood, Story, Direction, Performances, CineRaaga Take) — one more than the template had paragraph slots for. Resolved by reading where each was explicitly aimed: the first four filled the `.rv-body` paragraphs in the order given, and "CineRaaga Take (final verdict box)" was explicit enough about its destination to justify adding one `<p class="rv-para">` inside `.rv-verdict-box` — reusing an existing class rather than writing new CSS.
- "Do not invent details" cuts both ways: it blocks filling gaps with made-up content, but it doesn't mean deleting or "fixing" content that's merely mismatched to the new film (leftover Saiyaara-era three-word tags, IMDb/RT numbers, and a "More Hindi romance" sidebar all stayed untouched here, exactly as instructed, even though they visibly don't describe a comedy sequel).

## 2026-07-30 — Home page was serving global TMDb data, not Indian films

**What happened:**

Mahe reported the home page showing wrong films — Western titles like Smile 2, Anora, Damsel, Hellboy instead of the expected Indian lineup (Peddi, Maa Inti Bangaram, Dhamaal 4, Alpha, Idhayam Murali, Lenin, Carry On Jatta 4). Root-caused to two separate bugs in `js/home.js`, both fixed:

1. **"In Cinemas Now" ran on a hardcoded ID list that was simply wrong.** `currentInCinemas` had specific TMDb IDs with comments claiming which film each was ("Saiyaara (Hindi)", "Vikram (Tamil)", etc.) — every single one, checked individually against the live TMDb API, resolved to a completely unrelated title. This had been silently masked by an unrelated validation bug fixed in an earlier session; fixing that bug made the (broken) curated path start "succeeding" instead of falling through to the properly-filtered `now_playing` fallback that was already there. Replaced the whole hardcoded list with a live `region=IN` + Indian-language-filtered query, with Dhamaal 4 (our one real review) pinned first by TMDb ID.
2. **TMDb's `/discover` endpoints only accept a single `with_original_language` value.** Several functions (`loadTV`, `loadComingSoon`, `loadPopularNow`) passed comma-separated lists like `'ta,te,ml,kn'` expecting an OR match — TMDb silently returns zero results for that instead of erroring, so every "South Indian supplement" call in the codebase had been contributing nothing. `loadTV()` was explicitly compensating by padding its row with non-Indian trending shows. Added a `discoverByLanguages()` helper that fires one request per language and merges results, and removed the "mix Indian + global" fallback now that the real supplement works.

Also fixed a stale score (62 vs. the correct 42) that had drifted across the homepage hero card and the `dhamaal-4-2026.html` review page itself (poster badge, score row, title, meta description), and removed a Music section that had been added to the review outside the locked Mood → Script → Direction → Acting → CineRaaga Take format.

**Concept:**

A filter that "looks" correct in the code (region: 'IN', a `lang:` comment on every array entry) is not the same as a filter that's actually being exercised. Two completely different failure modes — wrong hardcoded IDs, and a misunderstood API parameter — both produced the identical symptom (non-Indian content on an Indian-only platform), and both had been sitting unnoticed because their broken paths returned *successfully*, just with the wrong data, rather than erroring.

**Traps:**

- Silent wrong-data bugs don't show up in `console.error` — they show up as "why is Anora on my Indian cinema homepage." When a data-quality complaint comes in, verify the actual API responses for the specific IDs/params in use rather than trusting that filter-shaped code is filtering.
- Fixing one bug can unmask another. The `!data.success === false` operator-precedence fix from the previous session was correct in isolation, but it flipped `loadCinemas()` from "always silently fails to the good fallback" to "always succeeds with bad curated data" — a net regression until the curated list itself was replaced.
- TMDb's discover-family endpoints accept `with_genres` as a comma/pipe list (AND/OR) but `with_original_language` as a single value only — an easy assumption to get wrong by analogy, and one that fails without any error, just an empty `results` array.

## 2026-07-31 — Header redesign: centered masthead, heavier-serif logo

**What happened:**

Replaced the CineRaaga logo assets (full wordmark, nav wordmark, favicon) with a redesigned heavier serif — the previous version's "C" had an open aperture that read as ambiguous/illegible at small nav sizes, especially the favicon. The new files already had real alpha transparency (unlike the first logo drop, no background-strip fix was needed this time — checked corner-pixel alpha before assuming).

Restructured the site nav on every page (`index.html` + all of `pages/`) from a single left-to-right row (logo, links, utilities) into a centered two-row masthead: logo on top at 58px (was 36px), nav links centered directly beneath it, with the language switcher/theme toggle/hamburger pulled out of flow into a small floating cluster pinned to the top-right so they don't compete with the centered identity. Logo drops to 40px and the links row collapses into the existing hamburger/mobile-menu at narrow widths.

While doing this, found that 6 of the 11 pages (`bestof-template`, `dhamaal-4-2026`, `ott-template`, `review-template`, and partially `lists`/`mood`) were missing the hamburger button and/or `.mobile-menu` markup entirely — on mobile, once the centered masthead's nav-links row hides at the 700px breakpoint, those pages had no way to reach Home/Browse/Mood Search/Lists at all. Added the missing markup to all six, mirroring each page's existing links (left `lists.html`/`mood.html`'s non-standard Films/Series/Music/Awards link set untouched — that's a separate content inconsistency, not something this task asked to fix).

**Concept:**

A centered masthead needs to center regardless of what's on the right, so the logo+links block is pulled out of normal flow (`position: absolute; left/top 50%; transform: translate(-50%,-50%)`) inside a `position: sticky` nav that's given a `min-height` tall enough to contain it — since absolutely-positioned children don't contribute to their parent's size, the parent needs an explicit height or the masthead would visually overflow a nav box sized only by the (much shorter) utility cluster.

**Traps:**

- "Apply this to every page, all pages should have the same nav" surfaced a real, pre-existing gap rather than just being a style instruction: several pages could never open their mobile nav at all. Worth checking sitewide for structural completeness (does every page have X), not just restyling the copy that's already there.
- The browser preview tool's screenshot renderer had an unrelated, pre-existing quirk on `mood.html` (content shrunk into a corner of the canvas) that looked exactly like a layout bug caused by this change. Confirmed via `git stash` that the same broken rendering happened with the *old* nav code too, before spending more time chasing it — when a rendering artifact looks too specific to one page, check whether it predates your change before assuming you caused it.

## 2026-08-02 — Second review published; Watch/Skip verdict replaced with Streaming On

**What happened:**

Published the second CineRaaga review, `maa-inti-bangaram-2026.html` (Maa Inti Bangaaram, Telugu, 2026, Navras 68/amber), following the same locked Mood → Story → Direction → Performances → CineRaaga Take structure as the Dhamaal 4 review, with byline "Mahe" per explicit instruction this time (unlike Dhamaal 4, which uses the generic "CineRaaga Editorial" byline).

Also evolved `review-template.html` itself: the old "CineRaaga says" verdict box — a row of ✓/✗ pills like "✓ Watch on OTT" / "✗ Skip in theatres" — is gone, replaced by a plain "Streaming on" row that just lists the platform(s) currently carrying the film. The old pills encoded a theatre-vs-OTT judgment that goes stale within weeks as a film moves between windows; a streaming-platform list is a fact that can just be updated in place rather than a verdict that needs re-litigating. Applied to the template and the new review only — the already-published Dhamaal 4 review keeps its original verdict-pill box, since retroactively rewriting a published review wasn't part of this task.

**Concept:**

Not every piece of review content is equally durable. A one-sentence critical verdict ages fine; a theatre/OTT recommendation is really a snapshot of distribution status at publish time, which is exactly the kind of thing that should be phrased as an observable fact ("streaming on X") rather than a standing recommendation ("watch on OTT") — the former just gets updated, the latter goes quietly wrong.

**Traps:**

- Score guide, external critic scores (IMDb/RT), and the "three words" descriptor block are all present as filled-in-looking defaults in the template with plausible-sounding numbers. None of these were part of the given content spec for Maa Inti Bangaaram, so they were left out entirely rather than filled with invented numbers — a template field that "looks like it just needs data" is not the same as a field that was actually supplied.

## 2026-08-06 — Coming-soon-on-OTT: hardcoded dates replaced with manual curated JSON

**What happened:**

The homepage's "Coming soon on OTT" column (`js/home.js`'s `ottComingSoon` array) was showing films with July dates that had already passed by August — most of them already streaming, not "coming soon" at all. Unlike theatrical release dates, TMDb doesn't reliably expose upcoming OTT release dates for the Indian region, so this can't be fixed the same way the theatrical "Coming soon" column was (a live `/discover` query). Replaced the hardcoded array with a fetch from a new hand-maintained file, `data/coming_to_ott.json` — seeded empty for now, to be filled in by Mahe as OTT dates are confirmed. `loadOttComingList()` now filters entries to `release_date > today`, sorts by soonest first, and — if nothing qualifies — hides the whole column (`#ottComingCol`, not just the inner list) rather than leaving stale or empty-looking content on the page. Left the other three sections in that row (Coming soon theatres, New on OTT, Popular right now) untouched.

**Concept:**

Not everything can be sourced live. When a section's source data (TMDb, in this case) is a known unreliable proxy for what the section actually claims to show ("upcoming OTT," not "upcoming theatrical"), forcing a live feed produces confident-looking wrong answers. The honest fallback is a small manually-curated data file plus a rule for what to render when it's empty — hide, don't fake.

**Traps:**

- The instinct to "just filter what we show" doesn't fix a hardcoded list — the dates were still fixed at write-time and would go stale again on the same schedule. The fix had to be the source of truth (a file Mahe edits going forward), not a smarter filter over static data.
- A section with no content should disappear, not render an empty label with nothing under it — an empty "Coming soon on OTT" heading with no rows reads as broken, not as "nothing scheduled yet."

## 2026-08-06 — New-on-OTT: same fabrication pattern, same fix

**What happened:**

The homepage's "New on OTT" poster grid (`js/home.js`'s hardcoded `ottFilms` object) was showing films like Tumbbad (2018), 3 Idiots (2009), RRR (2022), and Dangal (2016) under a "New on OTT" label — a globally-popular TMDb catalog list with no actual connection to when anything arrived on Indian streaming. Same root cause as the coming-to-OTT bug fixed earlier today: TMDb doesn't reliably expose Indian OTT release dates, so nothing about that list was ever going to reflect what's actually recent. Deleted `ottFilms` outright and replaced it with a fetch from a new hand-maintained file, `data/new_on_ott.json` — seeded empty, schema matches `coming_to_ott.json` (title, language, ott_platform, release_date, tmdb_id). `loadOttPosterGrid()` now filters to entries within the last 60 days, grouped by the clicked platform tab, and still fetches the real poster/audience-score from TMDb per `tmdb_id` for whatever qualifies. A platform tab with nothing recent shows "Nothing new here — check back soon" instead of falling back to old catalog titles.

**Concept:**

This is the same shape of problem as the coming-to-OTT fix, on the same day: a section whose *label* makes a time-bound claim ("new," "coming soon") needs a *source* that actually tracks time, and TMDb's popularity/catalog data doesn't. `frontend/navras/data/*.json` is now the established pattern for exactly this — anything that needs editorial judgment or currency that no API reliably provides for the Indian market lives there as a small hand-maintained file, seeded empty until Mahe fills it in, with an explicit empty/stale-data fallback rather than a silent wrong default.

**Traps:**

- `loadOttPosterGrid` and `loadOttWithPosters` (a second, dead function targeting a `#ottGrid` element that doesn't exist anywhere in `index.html`) both read from the same `ottFilms` object. Before deleting it, had to confirm the dead function's early `if (!grid) return` happens before it ever touches `ottFilms` — otherwise removing the object would've thrown on a code path that looked unrelated to the visible page.
- An empty grid needed a per-tab message, not a page-level one — "nothing new on Netflix" doesn't mean "nothing new on Prime," so the empty state had to be re-evaluated on every tab click, not just on first load.

## 2026-08-07 — Ranked-lists infrastructure; three seed lists pending curation

**What happened:**

Built the system that will hold CineRaaga's ranked lists over time, and seeded the first three — All-Time Great Indian Comedies (genre), The Best of Shah Rukh Khan (actor), Best Village-Set Indian Films (setting). All three `entries` arrays are deliberately empty; Mahe hand-curates them.

Three new categories (`genre`, `actor`, `setting`) joined the existing five, with matching homepage filter pills. New `pages/list.html` + `js/list.js` + `css/list.css` render a single list from `?slug=`: category tag, title, description, intro, then ranked rows with poster, blurb, rasa tags, and a collapsible "why it ranks here" block. An empty list renders "This list is being curated" rather than a blank page, and homepage cards for empty lists say "0 films — coming soon" instead of being hidden.

**Concept:**

The homepage list section previously ended with `.filter(l => l.entries.length)` — empty lists simply vanished. That's the safe default when the only empty lists are broken ones, but it's wrong once "seeded but not yet curated" is a real, intentional state. Swapped the filter for a sort that pushes populated lists first: empty lists stay visible and honest, but never occupy the featured slot. Same integrity principle as everywhere else on the site — say "nothing here yet," don't quietly pretend the thing doesn't exist.

**Traps:**

- The prompt specified an `index.json` containing only the three new lists. Writing that file as given would have silently deleted the 13 existing lists it already held — every list the homepage and `lists.html` currently render. Appended instead. When a spec hands over the full contents of a file, check what's actually in that file first; "create this file" often means "add this to it."
- The three new list files use the specified `tmdb_id` field, but the 13 older ones predate it and carry only title + year. `list.html` would have rendered every legacy list with blank poster slots. Added a title-search fallback (the same one `home.js` already used) so both schema generations work — worth checking that a new page handles the old data shape, not just the one the new spec describes.
- The existing index used `updated_at`; the spec said `updated`. Went with `updated_at` to keep one field name across all 16 entries, and made the reader accept either.

## 2026-08-08 — Second fabrication sweep: the ranked-lists section

**What happened:**

The ranked-lists section was still showing 13 pre-rebrand lists, several of which were fabrications of the exact kind cleaned up elsewhere: "Most Searched Indian Films of 2025 on Google" claimed search-ranking data CineRaaga never had, "Best Indian Films of 2025 — Navras Ranked" presented TMDb-derived numbers as editorial rankings, and the Netflix/Prime lists were dated 2025 and stale by definition. Deleted all 13 and their data files.

Deleting them exposed a second layer underneath. `home.js` still held `rankingsData` — a hardcoded top-5 with invented 99/98/97 scores — plus `renderRankRow`, `initRankingTabs`, `loadRankingWithPosters` and `rankingTmdbIds` to render it. None of it ever appeared on screen: it targeted a `#rankingsList` element that doesn't exist in `index.html`. Also removed `ottSeries` / `loadOttWithPosters` / `initOttTabs`, dead since the new-on-OTT fix deleted the `ottFilms` object they read.

Expanded the curated system to 10 seed lists (all `entries: []`), added a `director` category, and rebuilt the section as an equal-weight card grid — no featured mega-card, working category filters, and a "Coming soon" panel on uncurated lists.

**Concept:**

Fabricated content doesn't only live in the data file — it lives in the render path too. Deleting the JSON removed what users saw; the generator that would happily fabricate again was still sitting in `home.js`, invisible only because its target element had been removed from the HTML at some point. Invisible isn't deleted. A dormant fabrication is one `<div id="rankingsList">` away from being live again.

**Traps:**

- `initOttTabs` bound a *second* click handler to the same `.ott-tab` buttons the working new-on-OTT switcher uses. It did nothing visible only because the function it called bailed at `if (!grid) return`. Two handlers on one button, one of them reading a deleted global — worth grepping for other binders on a selector before assuming the visible behaviour is the only behaviour.
- `home.css` loads after `style.css` and carried its own copy of `.explorer-lists-grid` and the `.elc-*` card rules. New styles written in `style.css` were silently overridden — the responsive breakpoints in particular resolved to the wrong column count. Consolidated into `style.css`. When a rule "doesn't apply," check whether a later stylesheet defines the same selector before adding specificity or `!important`.

## 2026-08-08 — Gating the lists section: honest empty ≠ empty visible

**What happened:**

The homepage's CineRaaga Lists section was rendering all ten seed lists as "Coming soon" cards. Each individual card was honest — none claimed films it didn't have — but ten of them stacked together said "this site is unfinished" rather than "editorial content is being built carefully." Gated the section behind `MIN_POPULATED_LISTS = 3`: `initExplorerFilter` now loads the list data first, counts how many have non-empty `entries`, and only reveals the section past that threshold. The `<section>` ships with the `hidden` attribute so a gated section never flashes on screen before the async check resolves.

Nothing was deleted. All ten seed lists, `pages/list.html`, and `pages/lists.html` stay intact; direct URLs like `pages/list.html?slug=best-of-vetrimaaran` still resolve and still show their own "This list is being curated" state. The gate lifts by itself the moment a third list gets entries — verified by temporarily seeding three lists (section appeared, 3 populated + 7 coming-soon cards), dropping back to two (section vanished), then reverting the test data.

**Concept:**

Being honest about emptiness and *displaying* that emptiness are different decisions. The earlier fix — replacing fabricated rankings with "0 films — coming soon" — was about not lying. This one is about editorial judgment: an honest empty state still earns its place on the page only when it tells the reader something worth knowing. A single "coming soon" card is a promise; ten is an apology. Honest empty ≠ empty visible.

**Traps:**

- Gating with CSS alone (or a JS `display:none` applied after render) would have let the section paint and then disappear. Starting from the `hidden` attribute in the markup and clearing it only on success means the failure mode is "stays hidden," which is the safe direction for a gate.
- The threshold check needed the per-list files, not `index.json` — the index carries a `count` field that is currently `0` on every seed list but is hand-maintained, so it can drift from the actual `entries` length. Counted the real arrays instead, reusing the fetch `loadExplorerListsData` already performs rather than adding a second pass.

## 2026-08-22 — Fixed-column grid vs. a column that hides itself

**What happened:**

Mahe reported the "Coming soon" / "Popular right now" row on the home page looking off. Two separate defects, both in `css/home.css`'s `.bottom-three-row`:

- The row was `grid-template-columns: 1fr 1fr 1fr`, but `#ottComingCol` sets `style.display = 'none'` whenever `data/coming_to_ott.json` has no future-dated entries — its current state, since that file is still seeded empty. The two surviving columns occupied the left two-thirds and left 454px of dead space on the right at 1440px. Replaced the fixed template with `grid-auto-flow: column` + `grid-auto-columns: 1fr`, which sizes the row to the columns that are actually visible.
- "Popular right now" is the only column with a Movies/TV toggle (`.prt-col-tabs`), so its list started 49px lower than its neighbour's. Added a three-band subgrid (header / optional tabs / list) behind `@supports`, so every column's list lands on the same line and tab-less columns just leave the middle band empty.

Verified by measurement at 1440px (dead gap 454 → 0; list tops 1473/1522 → 1502/1502), with the OTT column force-shown to confirm the three-column case still splits evenly, and at 800px to confirm the stacked layout still reverts cleanly.

**Concept:**

A grid template is a promise about how many children will be there. When a child hides itself based on data — which is the honest-empty pattern this project uses everywhere — a fixed template keeps reserving its track, so "hide the section when it has nothing to say" quietly becomes "leave a third of the row blank." Auto-flow columns make the layout a function of what is actually rendered, which is the same principle the empty-state rules already follow: let the data decide what exists, and don't hard-code a count that can drift from it.

**Traps:**

- The HTTP-caching trap again, and it cost a full verification cycle: the CSS edit was correct, but the page kept computing `grid-template-columns: 453.66px x3` because the old stylesheet was cached. Serving from a fresh port immediately showed the new rule. Check `getComputedStyle` for the property you just changed before concluding a fix didn't work.
- `hidden` as an attribute does not hide `.btrow-col` — the class sets `display: flex`/`grid`, which outranks the UA `[hidden]` rule. `loadOttComingList` happens to use inline `style.display`, which wins over everything, so the behaviour was safe; but a future switch to the `hidden` attribute here would silently stop hiding the column.
- The Browser pane's screenshot renderer returned all-black frames for this page while the DOM was fully populated with real data. Same family as the `mood.html` rendering quirk logged on 2026-07-31 — don't read a blank or broken frame as a layout failure without checking the DOM.

## 2026-08-23 — Curated lists arrive; the poster fallback matches the wrong film

**What happened:**

Mahe began sending ranked lists in bulk. Five are now curated — comedies (20), Shah Rukh Khan (20), romances (25), action (25), thrillers (25) — 115 ranked films. Two new slugs were created and appended to `index.json`; thrillers filled its existing seeded slug rather than duplicating it.

The substantive find was in the poster path. `list.js` resolves posters for entries without a `tmdb_id` by searching TMDb for title + year, and that search is global. Four entries were silently rendering the wrong film's poster:

- "War" (2019, Hindi) returned *Captain America: Civil War* (2016, en)
- "Commando" (2013, Hindi) returned an unrelated English film of the same name
- "Game Over" (2019, Tamil) returned an English film of the same name
- "Lucia" (2013, Kannada) returned *Después de Lucía* (2012, es)

All four now pin `tmdb_id`. Two further entries — Panchathanthiram and Appula Appa Rao — had been rendering empty poster slots since the comedies list shipped; both failed because TMDb's transliteration and release year differ from ours, and both are now pinned too. Six pinned ids in total.

Wrote an audit to catch the whole class: for every entry without a `tmdb_id`, compare TMDb's `original_language` on the top result against the language declared in the list file. Run across all five lists (115 films), it now reports zero suspects.

Also added `honourable_mentions` to the list schema, synced `index.json`'s stale `count`/`updated_at` mirrors, and gave list headers optional rasa artwork plus optional supplied thumbnails on the home cards.

**Concept:**

A poster is a factual claim about which film a row describes, so a wrong poster is the same category of error as an invented score — it just arrives through an API instead of a hardcoded array. The failure mode is specific and predictable: short, generic, English-word titles. "War", "Commando", "Game Over", "Lucia", "96", "Indian", "Kill" are all real entries here, and a global search ranks the Hollywood film first for most of them. The year filter rescues some ("96" resolves correctly only because of it) but not all, and it actively hurts when our year disagrees with TMDb's.

The general lesson is that a fallback which *usually* works needs a check that proves it worked this time. Comparing the returned `original_language` against the language the editor already declared costs one field that is always present, and turns a silent wrong answer into a listed one.

**Traps:**

- Counting rendered `<img>` elements does not verify posters. An early check reported "15 of 20 loaded" on the Shah Rukh list; all 20 had resolved, and the five below the fold simply had `loading="lazy"` so `naturalWidth` was still 0. Conversely a poster can load perfectly and be the wrong film — presence and correctness are different questions.
- `year` cuts both ways. Passing it is what makes "96" resolve to the right Tamil film, and what makes Appula Appa Rao resolve to nothing (our 1991 vs TMDb's 1992-01-24). The year discrepancy was left as the editor wrote it and flagged, rather than overwritten from the API — an editorial field is not TMDb's to correct.
- Supplied "close misses" are not always near-misses. The action list's omissions mixed genuine contenders with films named as deliberate exclusions ("Arjun Reddy — not really action enough", "Lucia — definitely not action"). Putting the second group under "just outside the top 25" would have asserted the opposite of what the editor said. Only the contenders were imported.
- The dual-language entries (Game Over as Tamil/Telugu, 13B as Tamil/Hindi) do not fit a schema with one `language` per film. Recorded under the primary production language, with the second dropped and flagged — worth revisiting if simultaneous bilingual releases keep appearing.

## 2026-10-14 — New-on-OTT had quietly expired; TMDb watch providers as the real source

**What happened:**

The homepage "New on OTT" section was showing five platform tabs that each
said "Nothing new here — check back soon". Nothing had broken: every one of the
eight entries in `new_on_ott.json` had simply aged past the 60-day window, the
newest being 2026-07-31 against an 2026-08-15 cutoff. The file had been correct
in August and became a dead section by sitting still.

Two fixes. The section and its divider now start `hidden` and are revealed only
when the file still has arrivals inside the window — the same gate already used
by coming-to-OTT and the lists section. It also opens on a platform that
actually has arrivals rather than defaulting to an empty Netflix tab. Then the
file itself was refreshed with seven September/October arrivals.

The sourcing is the part worth recording. Web search produced candidate titles
from aggregator listicles whose dates contradicted each other — not good enough
for a platform-availability claim. TMDb's
`/movie/{id}/watch/providers?region=IN` is a live API response and settles it.
Checking all ten candidates against it corrected one (Sardar 2 was listed as
Hotstar, is actually Prime Video) and eliminated three (Thudakkam is on
ManoramaMax, which we have no tab for; Mango Pachcha and The India Story have no
Indian streaming provider at all). Three more candidates had no TMDb record or
matched the wrong film entirely.

**Concept:**

A hand-maintained file does not fail loudly — it expires. The gating work in
August asked "is this empty?" when the question that matters over time is "is
this still current?". Any section fed by a hand-maintained file needs a
staleness state as well as an empty one, and should disappear rather than
advertise a tab bar with nothing behind it.

On sourcing: `watch/providers` was available the whole time and is exactly the
"live API response" the fabrication rule permits. The earlier note that "TMDb
can't source these" is half right — TMDb can't tell you *when* a title landed on
OTT, but it can tell you *where it is streaming now*, which is the claim the
section actually makes. Worth checking whether an API can answer the specific
claim being made before falling back to hand maintenance for all of it.

**Traps:**

- The aggregators were wrong about 30% of the time on platform, and confidently
  so. Had the listicle dates been taken at face value the site would have told
  readers Sardar 2 was on Hotstar.
- `release_date` in this file is never displayed — the card renders only
  `getFullYear()`. That makes an unverified arrival date tolerable (it drives the
  window filter and sort) while an unverified *platform* would have been a false
  claim on the page. Worth knowing which uncertain fields reach the reader.
- The expired entries were kept, not deleted. The window filter already excludes
  them and they are the record of what ran.
- Hotstar, SonyLIV and ZEE5 ended up with no verified arrivals and show their
  per-tab empty state. Left that way deliberately rather than reaching for
  weaker sources to fill all five tabs.

## 2026-11-10 — Three hardcoded "now" claims replaced with live sources

**What happened:**

A month after the last refresh, New on OTT was decaying on schedule again: one
entry expiring that day, the Netflix tab a week from empty, the whole section
due to go dark on 8 December. Refreshing the file a second time would only have
reset the clock, so the section was re-sourced instead. A film *first released*
inside the 60-day window that TMDb's watch-provider data shows streaming in
India has necessarily *arrived on OTT* inside that window — a claim the API can
support outright. `/discover/movie` with `watch_region=IN`,
`with_watch_providers` and `with_watch_monetization_types=flatrate` returns
that set in one call per platform. `data/new_on_ott.json` stays as a supplement
for what the query cannot prove (older theatrical releases that just reached
OTT, and series). All five platform tabs have content for the first time.

Two more claims of the same shape turned up while checking that work:

- **"In cinemas now"** pinned the reviewed film (Dhamaal 4, released 10 July)
  first in the row unconditionally. In November it was still there, though TMDb's
  India now_playing window began on 30 September. Now pinned only while its
  release date falls inside the window the feed itself reports.
- **The main banner** was a hand-picked film with a hardcoded "now playing"
  headline. At Mahe's request it now follows the top Indian-language film in
  TMDb's trending chart (daily, then weekly, then the most popular film in
  India now_playing), labelled by whichever source answered.

**Concept:**

The October entry concluded that a hand-maintained file "expires by sitting
still" and added a staleness gate. That treated the symptom. Any hardcoded
value attached to a time-bound label — *new*, *now*, *trending* — starts
becoming false the day it is written, and a gate only decides how gracefully it
fails. The durable fix is to ask whether a live source can support the label,
and to phrase the query so that it provably does. "Released in the last 60 days
and streaming now" is a weaker, checkable claim that implies the stronger one
the section makes.

**Traps:**

- "TMDb can't source OTT arrivals" was written down in August and then repeated
  as fact, including in CLAUDE.md. It was true of the question as first posed
  (*when did this land?*) and false of a reformulated one. A recorded limitation
  deserves a second look before it is built around a third time.
- Pipe, not comma: `with_original_language=hi|ta|te` is an OR. The August finding
  that a comma list silently returns nothing was right, but the conclusion drawn
  from it — one request per language — was not the only way out.
  `discoverByLanguages` still fans out per language and could be collapsed.
- Live sourcing surfaces titles nobody has vetted. One arrival showed an audience
  badge of "100" resting on a single TMDb vote. Cards in this section now carry
  no badge below five votes, and need a poster to appear at all. The same
  one-vote problem exists in the other TMDb-fed rows and was left alone.
- The live query under-counts by design: a film that ran in cinemas three months
  ago and reached OTT last week is invisible to it. That is what the curated
  file is now for — Awarapan 2 and Sardar 2 are both in that position today.
- Still open, found in the same pass: the "Trending on CineRaaga" strip beside
  the banner. Several headlines advertise reviews that do not exist and link to
  a generic article page; one says "In Cinemas" of a March release; one is a
  "Coming Soon" piece about July. The Maa Inti Bangaaram review, meanwhile, is
  linked from nowhere but the sitemap. Left untouched pending a decision on what
  the strip should hold.

## 2026-11-10 — The strip beside the banner: headlines for reviews that were never written

**What happened:**

Closing the item left open in the previous entry. The "Trending on CineRaaga"
list was a hand-typed array, `editorialStories`, of eight headlines. Three
advertised reviews that do not exist (Saiyaara, IC 814, a Dhurandhar piece), one
labelled a March release "In Cinemas", one was a "Coming Soon" item about July,
and nearly all of them linked to the same generic article page. The July
fabrication sweep had visited this array and removed its invented score badges,
but left the headlines.

Replaced the array with `loadStripStories()`, which builds the list from
`data/reviews.json` (new — the two published reviews, every field copied from
the review pages) and the four most recently updated curated lists. The heading
is now "From CineRaaga". The banner's review lookup uses the same file instead
of one hardcoded TMDb id.

**Concept:**

The earlier sweep asked "is this number invented?" and a headline is not a
number, so it passed. But a headline is a claim that a piece exists. A link is
the cheapest test of that claim: eight stories resolving to one URL is the
tell. Auditing for fabrication means following what each item points at, not
only reading what it displays.

**Traps:**

- The Maa Inti Bangaaram review had been published since August and was linked
  from nowhere on the site except the sitemap. Fake headlines were occupying the
  slots a real review should have had. Publishing a page is not the same as
  making it reachable — `data/reviews.json` is now the step that does that.
- `.editorial-stories` is `display: none` below the tablet breakpoint, so on a
  phone the homepage still has no path to either review. Not changed here.
- `REVIEWED_TMDB_ID` still special-cases Dhamaal 4 in the cinema and browse
  cards. The banner no longer depends on it; those two call sites could read
  `reviews.json` as well.

## 2026-11-10 — The sitemap pointed at a different website

**What happened:**

Asked whether the site is listed in Google. It almost certainly is not, and the
reason was in the repo: `robots.txt`, `sitemap.xml` and the sitemap generator all
named `navras.vercel.app`. That host is a stale pre-rebrand deployment still
serving the old "Navras" homepage; 24 of the sitemap's 25 URLs return 404 there.
The site people actually visit is `https://www.cineraaga.com` (with
`cineraaga.com` redirecting to it and `cineraaga.vercel.app` serving the same
build). A sitemap whose URLs sit on a different host from the one serving it is
ignored, so since September the SEO work had been describing the wrong site.

Fixed: `scripts/site_config.py` now holds the one canonical origin, both
generators import it, the sitemap and 21 list pages were regenerated, and
`robots.txt` was corrected. List-page canonicals went from relative to absolute,
and the homepage, lists page and both reviews gained canonical tags, because
the Vercel alias serves identical pages and nothing said which host is the real
one. The sitemap's review URLs now come from `data/reviews.json`.

**Concept:**

The September SEO commits were verified against the files — the sitemap was
valid XML, the URLs were well-formed, the generator ran. Nobody fetched one of
those URLs. A sitemap is a set of claims about the live web, and the only test
of it is a request to the live web. "Generated correctly" and "true" were
different properties here for two months.

**Traps:**

- CLAUDE.md itself listed `navras.vercel.app` as a real infrastructure string to
  preserve, and the generator cited that note as its authority. The instruction
  was written during the rebrand, when it was true. A protected literal is still
  a fact about the world that can expire; it was the one string nobody was
  allowed to question.
- Three hosts serve this codebase. Only one should ever appear in a sitemap,
  robots.txt or canonical tag — and the stale one is still up, still branded
  "Navras", still showing content removed in the fabrication sweeps. Taking it
  down or redirecting it is a Vercel dashboard action, not a code change.
- Still not done, and not doable from the repo: Google Search Console
  verification and sitemap submission. Without it there is no way to see what
  is indexed.
- Noticed, left alone: the homepage meta description promises ratings "for every
  Indian film across every language", and the lists page description names
  lists deleted in August (best Tamil films, top films on Netflix). These are
  the lines a search result would show.

## 2026-11-26 — A film database of our own, for the films we cover

**What happened:**

Mahe asked whether the site could have its own Indian film database instead of
fetching from TMDb. A full one is not practical — posters and live signals have
no other source, and stored TMDb data has a cache limit. But the site only needs
the films it features: 367 list entries, 331 distinct films, of which 28 had a
pinned id. The other 303 were resolved in each visitor's browser by title search,
first result wins.

`scripts/build-film-db.py` now matches each once into `data/film-db.json`. 295
matched automatically, 25 came from pinned ids, 11 went to the editor (festival
versus release years, bilingual films filed under the other language, spelling
differences, one two-part film). List pages, the lists page and home list covers
read the file; they make no TMDb API calls for those.

**Concept:**

The wrong-poster bug was not a bad query to be tuned. It was a decision —
"which film is this?" — being re-made by a heuristic on every page view, with
nobody seeing the answer. Making it once, storing it, and refusing to guess when
two answers are possible turns a recurring bug into a one-time editorial check.

**Traps:**

- Strictness found real data differences rather than errors in the lists: the
  editor's years were kept where TMDb dates a festival premiere.
- Pinned ids were verified too, not trusted: three disagreed with the entry's
  year or language (all intentional, bilingual or festival dating).
- A generated file goes stale silently. A new list entry has no poster until the
  script is run (unless it pins an id) — that is deliberate, and recorded in
  CLAUDE.md.
- Still title-searched or fetched live: trending, cinemas, OTT, mood and film
  detail pages, which are live by nature or outside the lists.
- `data/films/` (84 files, an old backend export) is read by no page and was left
  alone; the new file is named `film-db.json` to keep the two apart.

## 2026-11-27 — Invented content on the live reviews; search and a reviews-first homepage

**What happened:**

Both published reviews carried content nobody wrote. Dhamaal 4 showed IMDb 6.4
and RT 68% — the review template's sample numbers. Both advertised reviews that
did not exist, with scores, plus a Hindi romance sidebar. The homepage had a
News tab of six typed headlines, film pages labelled the TMDb vote "IMDb", and
on four pages the phone menu button did nothing (bound twice, so every tap
opened and closed it). All fixed; external scores dropped at Mahe's request.

Then, also at Mahe's request: a search box leading the homepage (mood and "films
like X" over our own curation, no AI), the latest reviews directly under it, and
editor-written "Watch with" and "Liked it? Try" blocks that stay hidden until
filled. A "How we score" page is drafted in `docs/drafts/` pending confirmation
of its promises.

**Concept:**

A template with realistic sample values publishes them. "Dhamaal 4" was made by
copying the template and replacing what the brief named; everything the brief
did not name went live as fact. Placeholders now look like placeholders
(`[SCORE]`), and shared blocks are filled from data, not copied markup.

Search follows the same rule as the rest of the site: it may only combine what
the editor wrote with checkable facts, and must show which.

**Traps:**

- An earlier pass recorded the external scores as "probably real" without
  comparing them to the template. Compare a published page against its template.
- "Fixed" menus had never been clicked: the markup was added in July, and the
  double binding made it inert. Test behaviour, not presence.
- The rasa tags in `data/mood` look curated but include plainly wrong ones, and
  the Mood page shows them today. Needs an editor pass.
- Score bands disagree: the guide says "Worth watching" from 70, the code turns
  amber at 65. Open question.
- `pages/youtube.html` requests a script that does not exist and claims 48
  channels; `article.html`, `ott-template.html` and `bestof-template.html` still
  deploy with invented rankings and scores. Awaiting a decision to remove them.

## 2026-11-27 — Third review, reading theme and a shorter review format

**What happened:**

Published the Ramayana review (75; Veera, Adbhuta) from Mahe's draft. Mahe then
asked, in turn, for: white pages with black text (reviews only — the homepage and
other pages stay dark), rasa artwork on reviews, and a format that reads less
like a long routine essay. The review and template now answer five short
questions plus "Should you watch it?", show each rasa beside the moment that
evoked it, and fold the longer text away.

While adding the review, found Browse still showing Dhamaal 4 as 62 (the review
says 42): two files special-cased one TMDb id with a typed-in score. Both now
read `data/reviews.json`.

**Concept:**

Samples before changes. Three formats were mocked up from Mahe's own sentences,
and the choice was made on something visible rather than described. A request
about one page ("white background") is not a request about the site: the first
attempt made every page light and had to be narrowed.

**Traps:**

- A score typed into code goes stale the moment the review changes. Scores come
  from `reviews.json` only.
- Rasa artwork is ~2 MB per file; pages use `images/rasas/small/`.
- Condensing an editor's sentences changes their wording. Each rewording was
  listed for approval; keep doing that.
- Right after a deploy the HTML and CSS can briefly be from different versions;
  verify both before concluding anything.

## 2026-11-28 — Mood page: 334 films by rasa, suggested at the editor's request

**What happened:**

Clicking a rasa showed only 10–30 films, from a prototype export whose tags were
visibly wrong, with no posters and cards linking to a blank film page. Mahe asked
for at least 100 films placed by AI analysis. All 331 listed films were placed
(1–3 rasas, strongest first) into `data/rasa-films.json`, using film knowledge
and Mahe's list notes; the three reviewed films keep Mahe's own rasas. The page
now shows posters, real links, working language and era filters, and a note that
placements are unchecked suggestions. The platform filter (unverified
availability) and score sorting (no scores) were removed, and the line "No
algorithm. No black box." was dropped because it is no longer true. Homepage rasa
images now open that rasa.

**Concept:**

The never-derive rule exists so readers are not shown a machine's judgement
dressed as the editor's. When the editor asks for suggestions, the rule is kept
by labelling them and making approval an explicit step, not by refusing.

**Traps:**

- A first pass of placements was three entries short; positional data would have
  silently shifted onto the wrong films. The count check and anchor films caught
  it.
- Review CTAs linked `mood.html?rasa=…` for months and the page ignored it.

## 2026-11-28 — Mood page: 702 more films from TMDb

**What happened:**

Mahe asked why the page should stop at the 331 listed films. 730 well-rated
Indian-language candidates were pulled from TMDb across eleven languages; 702
went into `data/mood-extra.json` with AI-suggested rasas, bringing the page to
1,036 films. Listed and reviewed films still come first and are marked; the page
says the rest are picked up from TMDb. Others take turns by language so one
industry does not fill a page. 26 non-Indian results and two with too little
description to place were left out. `scripts/build-mood-extra.py` refreshes the
TMDb fields without touching rasas.

**Concept:**

Volume and curation are different claims. The page can offer more films as long
as it never presents a TMDb filter as the editor's choice.

**Traps:**

- A language filter is not a country filter. Bengali and Punjabi results included
  Bangladeshi and Pakistani films; `origin_country` had to be checked per film.
  TMDb also files a few Indian films under another country (Subarnarekha, Monsoon
  Wedding), so those were allowed by hand.
- Placements were made from titles and short plot descriptions. Expect errors,
  especially for lesser-known films.

## 2026-11-29 — Site check: reviews page, share pictures, Coming soon

**What happened:**

A pass over the live site found "Coming soon" listing released films (one from
1993, re-released), no page holding all reviews, no plain links to reviews, and
no sharing picture on any page. Added a generated `pages/reviews.html` with
language and rasa filters, a Reviews menu link, the newest review shown large on
the homepage, `og:image` tags, and a future-date filter on Coming soon.

**Concept:**

A section's label is a claim. An API endpoint called "upcoming" does not make
every item in it upcoming; check the date yourself.

**Traps:**

- Review order used month-only dates, so two reviews in one month would sort by
  file position. Weekly publishing needs a full date.
- Anything added only by JavaScript is invisible to link previews.

## 2026-12-05 — 16 lists added (33 lists in all)

**What happened.** The drafted actor, actress, director and theme lists went into
`data/lists/` as unranked, release-order lists. Search, the list page, the
featured banner and the Mood page learned to treat them that way.

**Concept.** An order that is not a judgment must not look like one: every place
that printed or rewarded a position had to be told the list has none.

**Traps.**
- Adding a film to a list removed it from the Mood page's extra films, which
  would have dropped its rasas. `mood.js` now falls back to `mood-extra.json`,
  and `build-mood-extra.py` keeps those entries.
- The same film spelled two ways (title or year) becomes two films. Reuse the
  spelling already in `film-db.json`.
- 47 newly listed films have no rasas yet, so they are not on the Mood page.
- Later the same day Mahe asked for rasas for those 47; they were added to
  `rasa-films.json`, still marked `suggested`.

## 2026-12-24 — Homepage and trust fixes

**What happened.** A comparison with other Indian film sites turned up faults of
our own. TMDb ratings looked exactly like Navras Scores; "Popular right now" mixed
in ten series with hand-typed ratings and vote counts; films already on OTT stayed
under "In cinemas now"; series cards opened unrelated films; the language buttons
did nothing; four sample pages full of placeholder copy were public; the rasa
pictures weighed 17 MB. All fixed or removed. Added an About page, review
structured data, and Browse and Mood to the sitemap.

**Concept.** Two numbers that mean different things must not share a look. A
label in a tooltip or a comment does not count; the reader sees the badge.

**Traps.**
- The invented ratings sat in a fallback array inside the loader, live for months.
  Grep for `vote_average:` with a literal number after it.
- "Top rated Indian series" was the popularity list again, cut to four.
- TMDb's `now_playing` keeps a film for weeks after it starts streaming. Only the
  five platforms we query are excluded, so a film on another app can still show.
- The film page's "Rate this film" thanked visitors for a score it never saved,
  and "Watchlist" forgot on reload. Both removed. A button must do what it says.

## 2026-12-24 — "What to watch tonight" replaces "New on OTT"

**What happened.** Mahe pointed out that the OTT row showed what every app shows
on its own home screen. It gave way to a picker: choose a feeling, get four films
from our lists and reviews with the reason, the app and any Navras Score.

**Concept.** Show what only this site has. The platforms own their catalogues;
we own the reasons and the feelings, and can recommend across all of them.

**Traps.**
- The first version recommended Dhamaal 4 (42) because it is reviewed and funny.
  Being covered is not being recommended; reviews under 70 are left out.
- TMDb lists add-on channels ("... Amazon Channel") as providers. They need a
  second subscription, so they are not shown as Prime Video.
- A few `why_it_ranks` lines talk about "the list"; they are skipped here.

## 2026-12-26 — Browse stops calling genres rasas

**What happened.** The Browse filter's rasa buttons were TMDb genre ids: Karuna was
"Drama" (3 Idiots, Jailer 2), Shanta was "Documentary". They are now plain genre
names, with a link to Mood Search for feelings. Browse search also drops series,
whose cards opened unrelated films. Added a contact address and a 404 page.

**Concept.** The never-derive rule covers filters too. A mapping hidden in a
button's `data-val` is still a derived rasa.

**Traps.**
- Earlier passes cleaned rasa tags off the cards and missed the filter beside them.
- `404.html` is served at any path, so its links and assets must start with `/`.
