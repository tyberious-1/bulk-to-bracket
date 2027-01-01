---
name: btb-architecture
description: Use when adding or moving a js/ file, touching script load order, legalForCommander/canBeActiveCommander, the format switch, the API wrappers, the UI tabs, or ManaBox CSV parsing in the bulk-to-bracket repo.
---

# Bulk to Bracket: architecture map

> **Summary:** Where each js/ file lives and what it owns, the global-script load-order rule (new file = script tag in BOTH index.html and pauper.html plus build_harness.sh), the format-aware legality functions, and ManaBox export handling.
> **STOP here unless** you are adding, moving or wiring a js/ file, changing legality or the pauper format switch, or need to know which file owns something.
> Everything below is detail moved verbatim from the old AGENTS.md; skip it if the summary answers your question.

## Architecture

All JS is plain global-scope script files (no ES modules, no bundler).
`index.html` and `pauper.html` each load them via `<script>` tags in a
specific dependency order — a file must be loaded *after* every other file
whose functions it calls at parse time or top-level scope. **When you add a
new `js/` file, add its `<script>` tag to BOTH `index.html` and
`pauper.html` in the same position** (and to `dev/tools/jxa-harness/build_harness.sh`'s
script list), or its functions won't exist yet when later scripts run on
one of the two pages.

Layout:
- `js/constants.js`, `js/dom.js`, `js/state.js` — shared config/DOM refs/state
- `js/format.js` — the format switch: `setActiveFormat`/`isPauperFormat`/
  `canBeActiveCommander`. `activeFormat` defaults to `"commander"` and
  `index.html` never calls `setActiveFormat`, so it's a no-op there;
  `pauper.html` sets it once, inline, right after loading this file.
- `js/utils/` — generic helpers (text, cards, deck-stats). `cards.js` holds
  `canBePauperCommander`, the rarity-aware `legalForCommander`, and `deadForColors` (a card whose ability keys on "black creature spells you cast" in a deck with no black; both builders skip it).

- `js/api/` — `scryfall.js`, `edhrec.js`, `http.js` (fetch wrappers).
  `scryfall.js`'s `convertScryfallCard` captures each card's `legality`
  (Scryfall's verdict for Commander and Pauper Commander, "" when it has none), which `legalForCommander` and
  `canBeActiveCommander` check first, and its `rarity`, the pauper fallback and the uncommon-commander test. The saved card
  cache never expires, so a new ban reaches a returning player only when the cache version in `cache.js` is bumped.
- `js/collection/csv.js` — ManaBox CSV parsing
- `js/analysis/` — theme detection, scoring/role detection, commander matching, pairing,
  `plans.js` (plan options with owned-card coverage; see the plan-first spec)

- `js/build/` — the deck builder itself: `type-plan.js` (target buckets by
  card type; also `CENTER_UPGRADE_MAX` 12, `CENTER_LINK_KEEP` 3, `CENTER_STRONG_LINK` 14 and `curveHasRoom(curvePlan, cmc, card)`,
  which lets a card with `centerWeight` of 14 or more skip the curve band cap), `deck.js` (pools, the fill, swaps;
  the dead-text swaps read cards through `js/analysis/machine.js`),
  `manabase.js`, `bracket.js` (two-card combos come from `js/analysis/combo-data.js`, a generated file: refresh it with
  `node dev/tools/make_combo_data.js`, never by hand, and keep the Commander Spellbook credit in the report and README)
- `js/ui/` — tab rendering (`commanders-tab.js`, `theme-tab.js`,
  `collection-analytics.js`, `commander.js`, `report.js`, `status.js`),
  autocomplete, charts, export, hover previews
- `js/cache.js` — localStorage-backed API response caching
- `js/main.js` — wires the above together: CSV upload → commander resolution
  → EDHREC fetch → `buildDeckFromScoredPool` → rendering/export; owns
  `generateDeck()`/`runRegeneration()`, the entry points every rebuild path
  (theme-priority buttons, Minimal Build toggle) calls back into.
- Outside data: Scryfall card data and `otag:` lookups (a failure returns an empty list, no retry), EDHREC pages (top 12 theme
  pages with 20+ decks). Scryfall's whole tag list is one bulk file (`oracle_tags`, 6 MB compressed); the app does not use it yet.

Every place in the pipeline that decides "is this card legal" or "can this
card be the commander" goes through `legalForCommander(cardColors,
commanderColors, card)` or `canBeActiveCommander(card)` — both are
format-aware and behave exactly as before under the default `"commander"`
format. Under pauper format, `main.js`'s EDHREC fetch is skipped entirely
(no PDH-equivalent synergy API exists); pauper builds run on Scryfall +
collection data only, through the same "Collection Fallback" path that
already exists for any commander EDHREC has no data for.


**Pauper commanders** need one uncommon printing, but a card record holds one printing's rarity. `loadPauperCommanderNames`
(`scryfall.js`, Pauper page only) loads the cards that qualify through another printing (Scryfall `is:paupercommander`, about 970
names, 6 requests, kept a week in localStorage); `getCommander` and the batch loader wait for it. If it fails, only the record's rarity
counts. Creatures, Vehicles and Spacecraft all count (Seth, 2026-12-31; the PDH rules page agrees).

## ManaBox exports

A single-binder export has no `Binder Type` column; a full export has binder /
deck / list rows. `js/collection/csv.js` keeps the type on every row: wish-list
rows are never owned, deck rows are excluded unless the player ticks "Count the cards
in my decks" (the `binderOptions` control under the file input). The same control ticks each binder on or off; a binder named
"temp out" starts off (`DEFAULT_OFF_BINDERS`, Seth's rule). The choice lasts until the next upload or reload. The friend's
export (see memory) is the multi-binder case for testing.


