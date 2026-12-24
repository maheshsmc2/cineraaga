#!/usr/bin/env python3
"""Generate frontend/navras/pages/reviews.html — every published review.

Usage (from repo root):  python3 scripts/build-reviews-page.py

The cards are written into the HTML itself, so every review has a plain link
that search engines and link previews can follow without running JavaScript.
Everything shown comes from data/reviews.json (copied from the review pages)
and the poster stored in data/film-db.json.

It also writes each review page's structured data (the block Google reads for
the film, score and verdict), so the score there always matches reviews.json.

After adding a review: run build-film-db.py, then this, then
generate-sitemap.py. Header and footer are copied from pages/lists.html.
"""
import datetime
import html
import json
import re
import sys
from pathlib import Path

from site_config import BASE_URL

NAVRAS_DIR = Path(__file__).resolve().parents[1] / "frontend" / "navras"
PAGES = NAVRAS_DIR / "pages"
e = lambda s: html.escape(str(s), quote=True)


SCHEMA_START = "  <!-- review data for search engines: written by scripts/build-reviews-page.py -->\n"
SCHEMA_END = "  <!-- /review data -->\n"


def write_schema(review: dict, film: dict) -> None:
    path = PAGES / f"{review['slug']}.html"
    url = f"{BASE_URL}/pages/{review['slug']}.html"
    org = {"@type": "Organization", "name": "CineRaaga", "url": f"{BASE_URL}/"}
    movie = {"@type": "Movie", "name": review["title"],
             "sameAs": f"https://www.themoviedb.org/movie/{review['tmdb_id']}"}
    if film.get("poster_path"):
        movie["image"] = f"https://image.tmdb.org/t/p/w500{film['poster_path']}"
    if film.get("release_date"):
        movie["dateCreated"] = film["release_date"]
    if film.get("director"):
        movie["director"] = [{"@type": "Person", "name": d} for d in film["director"]]
    data = {
        "@context": "https://schema.org", "@type": "Review", "url": url,
        "itemReviewed": movie, "author": org, "publisher": org,
        "datePublished": review["added"],
        "reviewBody": review.get("verdict") or review["tagline"],
        "reviewRating": {"@type": "Rating", "ratingValue": review["navras_score"],
                         "bestRating": 100, "worstRating": 0},
    }
    text = json.dumps(data, ensure_ascii=False, indent=2).replace("</", "<\\/")
    block = f'{SCHEMA_START}  <script type="application/ld+json">\n{text}\n  </script>\n{SCHEMA_END}'
    page = path.read_text(encoding="utf-8")
    if SCHEMA_START in page:
        page = page[:page.index(SCHEMA_START)] + page[page.index(SCHEMA_END) + len(SCHEMA_END):]
    path.write_text(page.replace("</head>", block + "</head>", 1), encoding="utf-8")


def main() -> None:
    reviews = json.loads((NAVRAS_DIR / "data" / "reviews.json").read_text(encoding="utf-8"))
    db = json.loads((NAVRAS_DIR / "data" / "film-db.json").read_text(encoding="utf-8"))
    posters = {r.get("tmdb_id"): r.get("poster_path") for r in db.values()}
    films = {r.get("tmdb_id"): r for r in db.values()}
    reviews.sort(key=lambda r: r["added"], reverse=True)

    cards = []
    for r in reviews:
        if not (PAGES / f"{r['slug']}.html").is_file():
            sys.exit(f"review page missing: {r['slug']}.html")
        write_schema(r, films.get(r["tmdb_id"]) or {})
        month = datetime.date.fromisoformat(r["published"][:7] + "-01").strftime("%B %Y")
        rasas = "".join(
            f'<span class="lr-rasa"><img src="../images/rasas/small/{e(n)}.jpg" alt="" loading="lazy" />{e(n.title())}</span>'
            for n in r.get("rasas") or [])
        who = (r.get("watch_with") or {}).get("who")
        poster = posters.get(r["tmdb_id"])
        art = (f'<img src="https://image.tmdb.org/t/p/w185{e(poster)}" alt="" loading="lazy" />'
               if poster else "")
        cards.append(f"""      <a href="{e(r['slug'])}.html" class="lr-card" data-language="{e(r['language'])}" data-rasas="{e(' '.join(r.get('rasas') or []))}">
        <div class="lr-poster">{art}</div>
        <div class="lr-body">
          <div class="lr-meta">{e(r['language'])} · {e(r['year'])} · {month}</div>
          <h2 class="lr-title">{e(r['title'])}</h2>
          <div class="lr-verdict">“{e(r.get('verdict') or r['tagline'])}”</div>
          {f'<div class="lr-rasas">{rasas}</div>' if rasas else ''}
          {f'<div class="lr-watch">Watch with: {e(who)}</div>' if who else ''}
          <div class="lr-foot">
            <span class="lr-score {e(r['score_class'])}">{e(r['navras_score'])} Navras</span>
            <span class="lr-read">Read review →</span>
          </div>
        </div>
      </a>""")

    def options(label, values):
        return f'<option value="">{label}</option>' + "".join(
            f'<option value="{e(v)}">{e(v if v[0].isupper() else v.title())}</option>' for v in values)

    languages = options("All languages", sorted({r["language"] for r in reviews}))
    rasa_options = options("All rasas", sorted({n for r in reviews for n in r.get("rasas") or []}))

    shell = (PAGES / "lists.html").read_text(encoding="utf-8")
    top = shell[shell.index("<body>"):shell.index("  <!-- Lists Hero -->")]
    bottom = shell[shell.index('  <footer class="footer">'):shell.index("  <script")]
    top = top.replace('class="nav-link active"', 'class="nav-link"').replace('class="mobile-link active"', 'class="mobile-link"')
    top = re.sub(r'(href="reviews\.html" class="(?:nav|mobile)-link)"', r'\1 active"', top)

    page = f"""<!DOCTYPE html>
<!-- Generated by scripts/build-reviews-page.py — don't hand-edit. -->
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" type="image/png" href="../images/brand/cineraaga-favicon.png" />
  <title>Indian Film Reviews | CineRaaga</title>
  <meta name="description" content="Every CineRaaga film review, newest first, with its Navras Score and rasas." />
  <link rel="canonical" href="{BASE_URL}/pages/reviews.html" />
  <meta property="og:title" content="CineRaaga film reviews" />
  <meta property="og:image" content="{BASE_URL}/images/brand/cineraaga-share.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Playfair+Display:ital,wght@0,600;1,600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../css/theme.css" />
  <link rel="stylesheet" href="../css/style.css" />
  <link rel="stylesheet" href="../css/home.css" />
</head>
{top}  <main class="latest-reviews all-reviews">
    <div class="lr-head">
      <h1 class="lr-heading">Reviews</h1>
      <div class="lr-filters">
        <select id="reviewLanguage" aria-label="Language">{languages}</select>
        <select id="reviewRasa" aria-label="Rasa">{rasa_options}</select>
      </div>
    </div>
    <div class="lr-grid" id="allReviews">
{chr(10).join(cards)}
    </div>
    <p class="lr-none" id="reviewNone" hidden>No review matches both filters yet.</p>
  </main>

{bottom}  <script src="../js/main.js"></script>
  <script src="../js/reviews.js"></script>
</body>
</html>
"""
    (PAGES / "reviews.html").write_text(page, encoding="utf-8")
    print(f"Wrote pages/reviews.html — {len(reviews)} reviews")


if __name__ == "__main__":
    main()
