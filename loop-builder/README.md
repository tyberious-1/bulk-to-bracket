# Loop Builder

Builds a Commander (or Pauper Commander) deck from YOUR collection, for the commander you pick. No EDHREC. It reads what each card does,
plays the deck alone in a simulator thousands of times, and keeps the cards that make the commander's plan run. Then it exports a deck you can play.

## Use it (the page)
1. In this folder run: `node tools/serve.js` (then open http://127.0.0.1:8765/ in Firefox or Chrome). Any static server works; opening the file directly will not (the worker needs http).
2. Choose your ManaBox CSV. Only cards in binders count (wish lists, and the "temp out" binder, are skipped; tick the box to also count cards sitting in ManaBox decks).
   The first time, it reads card data from Scryfall (card names only; about 125 requests for 9,000 cards, about 1 minute) and keeps it in your browser, so the next visit is instant.
3. Pick a commander (the list is the legendary creatures you own; ● means the builder has read the commander's trigger). Pauper: pick the Pauper format first.
4. Press Build. Quick is about 1 minute, Normal a few minutes, Thorough longer. It shows the deck by job, the plan in words, and how it plays alone (damage, cards, spells by turn).
5. Download for Forge (.dck), or download or copy the list for Moxfield.

## Use it (command line, same engine)
- `node tools/build_from_csv.js "<ManaBox.csv>" "<Commander, Name>" <out base>` writes `<out base>.dck` and `<out base>.txt`. No commander name = lists the commanders you own.
  Env: `FORMAT=pauper`, `DECKS=1`, `GAMES=60 ROUNDS=2` (search effort), `SEED`, `SIZE`, `MIN_CRE`.
- `node tools/eval_deck.js <deck.dck> "<Commander>" [games]` plays any .dck alone in the simulator with the same readings.
- `node tools/compare_deck.js <built.dck> <reference.dck>` counts shared cards.
- `node tools/page_test.js "<ManaBox.csv>" "<Commander>" 30,2 out.dck` drives the real page in headless Firefox (needs `firefox` on PATH).

## Play the deck
- Forge (the Docker setup in `dev/tools/forge-sim`, see the `btb-forge-sim` skill): copy the .dck into `dev/tools/forge-sim/work/decks/`, then from the repo root
  `FORGE_XMX=2560m FORGE_OPTS="-a Hardest Hardest Hardest Hardest -mc max -c 1800" setsid nohup bash dev/tools/forge-sim/run_sim.sh 8 <log> <yourdeck>.dck <opp>.dck <opp>.dck <opp>.dck`
  (opponents: any other commander decks in that folder; `LANDS_1..3.dck` for a goldfish).
- Paper or Moxfield: use the .txt list (commander first, then the 99, lands with counts).

## How it works
- `data/labels.txt` (git-ignored, it lists a collection): one line per card, `name|mana value|types|spec`, in the small language in `pilot/LANGUAGE.md`. About 5,700 cards are read
  (hand-read for the test decks, the rest by a model with `pilot/examples.txt`, then `tools/autofix_labels.js` fills the usual gaps). A card with no line is treated as a plain body or spell.
- `engine/pipeline.js`: legal cards in the commander's colours -> records -> support picks by card text (removal, ramp, counterspells) -> candidate pool -> search -> lands.
- `engine/build.js`: the search (swap cards on identical shuffles, keep what scores higher: damage by turn 6 and 8, spells cast, cards drawn, commander triggers; each capped at what a real game reaches, plus a small popularity tie-break from Scryfall's `edhrec_rank`).
- `engine/lands.js`: the mana base from the chosen spells' colour pips and the real lands you own (reads each land's own mana text).
- `engine/sim.js`: the goldfish simulator. Every effect is data; nothing in it knows a card name.
- `demo.html` + `demo.js` + `data/pools.js`: the older two-deck demo page.

## Limits (read before you trust a deck)
- The simulator plays alone: no blockers, wipes or removal. It shows how hard the plan runs, not how the deck does in a game.
- Commanders whose plan the simulator cannot see (Squirrel typal, most sacrifice engines, voltron) get a deck built around their body and the cards that do something on their own. Camellia scored 8 of 62 against a hand-built list.
- A commander's trigger is only read if it was labelled; the ● in the list marks those.
- Support slots (6 removal, 7 ramp, 2 counterspells if blue) come from card-text patterns; check them.
- Goldfish results are noisy; judge over many games.
