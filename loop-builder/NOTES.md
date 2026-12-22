# Overnight state (2026-12-21) - read this first after any context reset
Goal (Seth): by morning a working new builder that reproduces decks like the friend's Tellah, or an honest "not possible". Haiku is approved for labelling (pilot first, 150 cards, scored against hand records). No questions to Seth while he sleeps. No 3-fix stop rule.
Done: sim (engine/sim.js, colours+lands via opts.colors), search (engine/build.js, opts.landsFn), lands.js, records_tellah/saheeli, tools/build_deck.js (Tellah+Saheeli build with colours on), page (index.html, app.js, data/pools.js).
Measured so far (colours OFF): sim ranks real Tellah 48 dmg T8 above old builder 30-41; search deck 69 (beats real on sim's own score). Forge pods: work/lb_pods/t_search.txt vs t_real.txt (judge plan, not wins).
Next: (1) read colour-on build results (task byabkiihp output); (2) read Forge pods; (3) fix what Forge shows; (4) Haiku pilot labelling; (5) page: add lands to deck + colours; (6) morning report with numbers + run commands.

## 00:15 Haiku pilot (Measured)
Round 1 (language header only): engine cards fully right 39/61 (64%). Round 2 (fuller LANGUAGE.md + 34 worked examples, 101 unseen test cards, flag order ignored): 36/47 (77%), feature precision 0.91 recall 0.88.
Remaining misses are mostly: trigger skipped entirely (Etherium Spinner, Chimil), "free" counts, and cases where my key is the odd one (Foundry act: vs upk:). Plan: full run only with a checker that flags any card whose text has whenever/at the beginning/when ... enters but whose record has no on:/upk:/cmb:/etb:/hit:/act:, and send those to a second pass. Not started (Seth asked for Tellah-like builder first).
Forge pod 2 (colour-correct search Tellah): work/lb_pods/t_search2.txt started 00:07. First Forge deck had 37 Islands (test bug), t_search.txt is INVALID for judging the builder.
