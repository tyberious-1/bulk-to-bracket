# Loop Builder

Builds a Commander (or Pauper Commander) deck from YOUR collection for the commander you pick (or a pair of partners). No EDHREC.
It reads what the commander's text talks about, plays candidate decks alone in a simulator, keeps the cards that make the plan run, and checks the result against the commander's text.

## Use it (the page, laid out like the live builder)
1. In this folder: `./start.sh` (same as `node tools/serve.js`), then open http://127.0.0.1:8765/ in Firefox or Chrome. (A plain static server also works; opening the file directly does not, because of the worker. If the page misbehaves after an update, hard-refresh with Ctrl+Shift+R.)
2. Upload your ManaBox CSV. Choose which binders count (the "temp out" binder starts off; wish and buy lists never count; a box counts cards that sit in ManaBox decks).
   First time only: card data is read from Scryfall (card names only are sent, about 125 requests for 9,000 cards, about a minute) and kept in this browser.
3. Type a commander (autocomplete lists only commanders you own). If it has a Partner, Partner with, Friends forever, Background or Doctor's companion, a partner box appears.
4. Plan Options shows what the commander's text talks about (creature types such as Spider, themes such as tokens, counters, sacrifice, Food, Clue, Vehicles, Spacecraft, Mounts, dungeon) and how many matching cards you own. Click a chip to leave that plan out.
5. Optional: up to 5 fun picks (one per line; they go in if owned, legal and in colour), Pauper format, search effort.
6. Generate Deck. The report shows the commander card, stats, mana curve, type chart, the plan in words, warnings (gaps against the commander's text), how the deck plays alone, the grouped list (every name links to Scryfall; hover shows the card), Scryfall image grids, and exports: Download for Forge (.dck), Copy list (Moxfield text).
7. "Regenerate With Different Priorities": more removal, more ramp, more or fewer creatures.
The Your Commanders tab lists every commander you own with the types and themes it names and how many matching cards you own; "Build this" jumps to the Build tab.

## Use it (command line, same engine)
- `node tools/build_from_csv.js "<ManaBox.csv>" "<Commander, Name>" <out base>` writes `<out>.dck`, `<out>.txt` (Moxfield) and `<out>.links.md` (Scryfall links). No commander name = lists your commanders. Env: `PARTNER="<name>"`, `FORMAT=pauper`, `DECKS=1`, `GAMES=60 ROUNDS=2`, `SEED`, `MIN_CRE`.
- `node tools/serve.js [port]` serves the page.

## Test it (run these before trusting a change)
- `node tools/gate.js "<ManaBox.csv>" ["<Commander>" | "<Commander> + <Partner>" ...]` (or `GATE_LIST=<file>`): builds each and prints PASS or FAIL: card count (99, or 98 with two commanders), legal, inside the colours, no duplicates, 34-40 lands, creature types and themes the commander names (scaled to what you own), removal, ramp, creature count. Exit code 1 if any fail. Default list: 10 commanders.
- `node tools/ui_test.js "<ManaBox.csv>" "<Commander>" [--partner "<name>"] [--effort 30,2] [--format pauper] [--out <dir>]` drives the real page in headless Chromium (playwright's copy under ~/.cache/ms-playwright): real file upload, typing, clicking, Generate, then screenshots and a printout of what the page shows. Exit code 1 on failure or page errors.
- `node tools/audit_deck.js <deck.txt> "<Commander>"`, `node tools/eval_deck.js <deck.dck> "<Commander>" [games]` (plays any .dck alone), `node tools/compare_deck.js <built.dck> <reference.dck>`, `node tools/page_test.js` (headless Firefox, URL hook).

## Play the deck
- Forge (Docker setup in `dev/tools/forge-sim`, see the `btb-forge-sim` skill): copy the .dck into `dev/tools/forge-sim/work/decks/`, then from the repo root
  `FORGE_XMX=2560m FORGE_STALL=900 FORGE_OPTS="-a Hardest Hardest Hardest Hardest -mc max -c 1800" setsid nohup bash dev/tools/forge-sim/run_sim.sh 8 <log> <yourdeck>.dck <opp>.dck <opp>.dck <opp>.dck`
  (`LANDS_1..3.dck` as opponents = goldfish; read it with `FORGE_CLOCK_MS=1800000 node dev/tools/forge-sim/landsread.js <log>`).
- Paper or Moxfield: use the .txt list (commanders first, then the rest, lands with counts).

## How it works
- `data/labels.txt` (git-ignored, it lists a collection): one line per card, `name|mana value|types|spec`, in the language of `pilot/LANGUAGE.md`. About 5,700 cards are read (hand-read for the test decks, the rest by a model, then `tools/autofix_labels.js`). A card with no line is a plain body or spell. A commander whose trigger is read is marked "trigger simulated" and the search measures it; every commander is also built around the types and themes its text names.
- `engine/pipeline.js`: legal cards in the commander's colours -> records -> fun picks and support picked by card text (removal, ramp, counterspells) -> candidate pool (engine cards, typal members, themed cards, quota cards, best plain bodies) -> search (`engine/build.js`, swaps judged on identical simulated games) -> repair (any theme or strong creature type under its quota is topped up, quota = 80% of what you own up to 8, or 12 for types) -> lands (`engine/lands.js`) -> report (`describe`, `audit`).
- `engine/themes.js`: what a commander's text talks about and which cards make or use it. `engine/sim.js`: the goldfish simulator (one or two commanders castable from the command zone; every effect is data). `engine/collection.js`: ManaBox rows, binders.
- Partners: both commanders count (colours joined, 98 other cards, both in the `[Commander]` section of the .dck, both lines first in the Moxfield list).

## Limits (read before you trust a deck)
- The simulator plays alone: no blockers, wipes or removal. It shows how hard the plan runs, not how the deck does in a game.
- A commander's own trigger is only measured if it was labelled (marked in the list). Squirrel typal and most sacrifice engines are only supported through the type and theme quotas.
- The audit checks that the deck contains cards for what the commander's text names; it cannot tell whether those cards work well together.
- Goldfish and Forge results are noisy; judge over many games.
