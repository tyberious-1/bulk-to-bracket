# GOAL (Seth, 2026-12-22 evening)
The Loop Builder app is finished by the morning of 2026-12-23 (Eastern) so Seth can build a deck from his collection and play it.
Done = page + CLI take the ManaBox CSV, pick a commander, build, export Forge .dck and Moxfield text; README says how to run and how to play it in Forge. Cost is ignored until then.

## Done means (Seth, 2026-12-22 night: work until it is what he would call done)
1. Works first try on his CSV; clear errors; no stale cache.
2. Deck built around what the commander's text says: creature types, themes, Vehicles/Spacecraft/Mounts, partners (two commanders, union colours, 98 others).
3. Interface like the live builder: tabs, progress, autocomplete, binders, fun picks, plan options, deck report with charts, Scryfall links, Forge and Moxfield export, Your Commanders tab.
4. `node tools/gate.js <csv>` passes on many of his commanders, including partner pairs, Vehicle and Spacecraft commanders and Pauper.
5. Decks load and run their plan in Forge (goldfish and a pod against the friend's decks).
6. Tested by real clicks in a headless browser, screenshots checked.
7. Honest Measured/Inferred report.
