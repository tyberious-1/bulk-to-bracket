# Loop Builder (prototype, 2026-12-21)

A new deck builder that does not use the app's Loop. Idea: read each card once (by hand, into a record), play the deck alone in a simulator, and keep the
cards that make the commander's loop run harder. Spec: `../dev/docs/superpowers/specs/2026-12-21-plan-first-builder.md` (the older, smaller plan).

## Run it
- Page: serve this folder (`node` static server or any), open `index.html`; `?auto=1` builds Tellah at once, `?auto=2` builds Saheeli.
- Checks from the repo root (paths to the card data are under `dev/tools/forge-sim/work/`, which is git-ignored):
  - `node loop-builder/tools/rank_check.js <cards json> loop-builder/data/records_tellah.txt "Tellah, Great Sage" <deck.dck>...` plays decks alone and prints damage, cards drawn and spells cast by turn 6 and 8.
  - `node loop-builder/tools/build_deck.js <cards json> <records> <commander> <reference.dck> <out.dck> "<support;names>" <pool deck>...` runs the search builder and compares with a reference deck.
  - `node loop-builder/tools/make_pool.js` rewrites `data/pools.js` (the page's data).

## Files
- `data/records_*.txt`: hand-read card records (a small language, described at the top of `records_tellah.txt`). Cards not listed are plain (type and mana value only).
- `engine/sim.js`: the goldfish simulator. Every effect is data; nothing in it knows a card name (one exception: Vivi Ornitier's mana is its power).
- `engine/build.js`: the search (hill climb on identical shuffles).
- `app.js`, `index.html`, `data/pools.js`: the page.

## What it does not do yet
- It only knows cards someone has read. Plain cards (removal, counters, most creatures) cannot be told apart, so they fill fixed support slots. Reading the whole card pool
  (about 28,000 cards) is the next big step; it would use the weekly allowance, so it needs a plan.
- The simulator has no opponent: no blockers, no wipes, no removal. Cheap token spells look better in it than they are. Forge games are the check.
- Lands and the mana base are a flat count of basics; colours are not modelled.
