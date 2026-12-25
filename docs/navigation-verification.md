# Recipe navigation verification

Verified in the Codex integrated browser on 2026-09-17 against the development server
(`http://localhost:4321/`) and the built site (`http://localhost:4322/`). Desktop and
390 × 844 layouts were checked. Browser checks below are a repeatable manual regression
suite; the controller/history tests run automatically with `npm test`.

Search grouping was checked again on 2026-09-27 in Arc against the built site
(`http://127.0.0.1:4322/`), on desktop and in the iPhone 16 viewport (393 × 852).
The checks covered field navigation, recipe opening/return and mobile layout.
The real generated Pagefind index was also queried for `Pfifferling`,
`Lachs Pfifferling`, `Pfifferling unbekannt` and `Kartoffel`.

## Before and after

| Before                                                                    | After                                                                                          |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Category links cleared search and tags.                                   | Search uses field links that navigate within results and preserve filters.                     |
| Search grouped results by cookbook category, obscuring relevance.         | Groups appear as Im Titel, In den Zutaten, Im Rezepttext, Passt dazu; empty groups are hidden. |
| Fresh searches disappeared on reload.                                     | `q` and repeated `tag` parameters reconstruct the view.                                        |
| Recipe tags all linked to the recipe's category.                          | Each tag opens the corresponding filtered overview.                                            |
| The overview link created another history entry.                          | Known in-site journeys use `history.back()`; direct visits retain an overview fallback.        |
| Returning to search exposed unavailable categories.                       | Only matching field groups are shown; clearing search restores categories.                     |
| Selected filters scrolled out of sight; the mobile switch lost its label. | Removable filters remain in the sticky bar and Versuchsküche stays labelled.                   |
| Related recipes ignored the untested preference.                          | Suggestions select up to three eligible recipes.                                               |

## Browser regression journeys

Start in a fresh tab with Versuchsküche off. When comparing scroll positions, click a
visible card at its screen position: automated locator clicks may scroll the card into
view before activation, changing the position legitimately recorded by the application.

| Journey                                                                                       | Expected / observed result                                                                                             |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Scroll naturally, then click a category.                                                      | Active category follows scrolling; the clicked heading clears the sticky controls. Scrolling does not rewrite the URL. |
| Search `kartoffel`, press Enter, choose In den Zutaten, Back, reload.                         | Search and grouped results survive; Back restores the previous viewport.                                               |
| Search `Pfifferling` with Versuchsküche off.                                                  | The soup and filet appear under Im Titel; Kurz gebeizter Lachs appears last under Passt dazu.                          |
| Search `Lachs Pfifferling`, then `Pfifferling unbekannt`.                                     | Both matching recipes appear under Im Titel; adding an unknown required word returns no results.                       |
| Open `/?q=Kartoffel#suppen` or `/?q=Kartoffel#suche-suppen`.                                  | Legacy category anchors lead to the search results heading without clearing the query.                                 |
| Search, open Pastinakensuppe, scroll, reload.                                                 | Recipe stays open at its reading position; both return controls say Zurück.                                            |
| Pastinakensuppe → related Käse-Lauch-Suppe → Zurück → Zurück.                                 | First returns to Pastinakensuppe, second to the original search.                                                       |
| Click vegetarisch on Pastinakensuppe.                                                         | Opens `/?tag=vegetarisch`, showing matching recipes and a removable tag.                                               |
| Activate In den Zutaten with Enter during search, or Suppen without search.                   | The visible section receives keyboard focus below the sticky bar.                                                      |
| Search `quantum spaceship`, then clear it.                                                    | Shows Keine Treffer and Keine Rezepte gefunden; clearing restores the overview and keeps focus.                        |
| Open Pastinakensuppe directly in a fresh tab.                                                 | Both controls say Zur Übersicht and lead to `/#rezept-pastinakensuppe`.                                                |
| Phone width: scroll the field row using its arrow, choose Passt dazu, clear the search field. | Overflow is discoverable; heading is visible; clearing restores ordinary browsing with focus retained.                 |
| Toggle Versuchsküche and inspect related suggestions.                                         | Off excludes untested suggestions; on permits them.                                                                    |

The overview already contains every searchable text, so matches come from the page itself
on each letter, without a pause or a request. Matching ignores case, accents and umlaut
spellings (`nuoc cham`, `haehnchen`), finds the singular for a plural and looks inside
compounds. One- and two-letter words only match at the start of a word. Within a group,
words starting with the term come first, then German title order.

Pagefind is only asked when the page has no match, after a 180 ms pause, e.g. for the
misspelled `zitronne`. It uses the same four fields and group priorities and keeps its
relevance order. Pagefind 1.5 can return partial metadata matches for multiword queries,
so the explorer intersects per-term result IDs while retaining the full query's ordering
and excerpts. All query terms must match somewhere in a recipe, but any matching title
term puts it in Im Titel. The page's search data includes pairing labels without Markdown
destinations, tips and notes. `astro dev` has no Pagefind index and shows no typo matches.

Typing must never move the search field. Three things ensure this:

- The page's scroll padding is removed while focus is inside the sticky bar. Browsers
  otherwise scroll the page up on every letter to bring the field below that padding.
- The query is not repeated as a chip, so the bar keeps its height. Only tags appear there.
- The results area fills the viewport. If the results would start above the bar, the page
  moves to their start in the same step. A single letter leaves the overview untouched.

With Versuchsküche off, a button next to the results heading counts the matches it hides
and turns the switch on. A query that only matches there does not ask Pagefind. Results
reuse the overview photos and mark untested recipes once they are shown.

| Key             | Action                                                               |
| --------------- | -------------------------------------------------------------------- |
| `/`             | Focuses the search field and selects its text.                       |
| Arrow down / up | Moves from the field through the results and back.                   |
| Enter           | In the field scrolls to the results; on a result opens the recipe.   |
| Escape          | In the results returns to the field; in the field clears the search. |

While Pagefind is loading, the previous list and navigation remain visible. The new groups
replace the old ones in one DOM operation. Enter and explicit filter/group actions still
scroll to their destination. The navigation row keeps its height even when there are no
matching groups.

## Automated coverage

- History provenance, recipe A/B Back behavior, reload/traversal, direct visits,
  modified/new-tab clicks, external referrers, stale handoffs, and blocked storage.
- Overview state before any recipe visit; URL-based query/tag initialization; search
  history coalescing; category Back restoration; reset behavior; category visibility.
- Asynchronous search cancellation, layout restoration, cancellation by user interaction,
  Pagefind failure fallback, and temporary reveal of directly linked untested cards.
- Immediate results while typing, one Pagefind request after a pause for unknown words,
  a stable position while typing and deleting, Enter scrolling, and retaining the current
  list/navigation through delayed searches and fragment loading before an atomic replacement.
- Accent, umlaut and plural matching, word-start ranking and highlighted extracts.
- Search-field extraction and priority, multiword AND across fields, recipe deduplication,
  group counts/order, field navigation and legacy search anchors. A real in-memory Pagefind
  index checks metadata matches, German compounds/inflections and partial-match exclusion.
- Related-suggestion filtering and re-synchronization when a cached page is restored.
- Full project checks, plus built HTML links, fragments, duplicate IDs, nesting, and
  Pagefind index coverage.

The implementation keeps ordinary anchors as progressive-enhancement fallbacks. When
session storage cannot prove a previous in-site entry, it deliberately uses Zur Übersicht.
