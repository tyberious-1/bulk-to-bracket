# Overnight state (2026-12-21) - read this first after any context reset
Goal (Seth): by morning a working new builder that reproduces decks like the friend's Tellah, or an honest "not possible". Haiku is approved for labelling (pilot first, 150 cards, scored against hand records). No questions to Seth while he sleeps. No 3-fix stop rule.
Done: sim (engine/sim.js, colours+lands via opts.colors), search (engine/build.js, opts.landsFn), lands.js, records_tellah/saheeli, tools/build_deck.js (Tellah+Saheeli build with colours on), page (index.html, app.js, data/pools.js).
Measured so far (colours OFF): sim ranks real Tellah 48 dmg T8 above old builder 30-41; search deck 69 (beats real on sim's own score). Forge pods: work/lb_pods/t_search.txt vs t_real.txt (judge plan, not wins).
Next: (1) read colour-on build results (task byabkiihp output); (2) read Forge pods; (3) fix what Forge shows; (4) Haiku pilot labelling; (5) page: add lands to deck + colours; (6) morning report with numbers + run commands.

## 00:15 Haiku pilot (Measured)
Round 1 (language header only): engine cards fully right 39/61 (64%). Round 2 (fuller LANGUAGE.md + 34 worked examples, 101 unseen test cards, flag order ignored): 36/47 (77%), feature precision 0.91 recall 0.88.
Remaining misses are mostly: trigger skipped entirely (Etherium Spinner, Chimil), "free" counts, and cases where my key is the odd one (Foundry act: vs upk:). Plan: full run only with a checker that flags any card whose text has whenever/at the beginning/when ... enters but whose record has no on:/upk:/cmb:/etb:/hit:/act:, and send those to a second pass. Not started (Seth asked for Tellah-like builder first).
Forge pod 2 (colour-correct search Tellah): work/lb_pods/t_search2.txt started 00:07. First Forge deck had 37 Islands (test bug), t_search.txt is INVALID for judging the builder.

## 01:30 Forge result for search-built Tellah (Measured, 6 games each vs Picard, Squirrels, Seth's Saheeli; judge plan, not wins)
First search deck had 37 Islands (test bug) - discarded. Corrected deck (real lands, colours on): Tellah-seat spells cast 14.7/game vs real deck 15.5; effect draws 2.7 vs 0.8; but Tellah's own trigger fired 25 vs 63 times in 6 games (0.45 vs 1.17 per noncreature cast); search deck died in 5 of 6 (lowest life <=0), real deck in 3 of 6; wins 0 vs 2 (noise-sized).
Cause found: real deck's engine cards Veyran, Harmonic Prodigy, Archmage Emeritus, Prismari Pianist fired 37/26/38/21 times; Veyran and Prodigy were unread (plain) in my records. Added dbl:cast.is / dbl:cast.cre, Furygale, Planisphere. Objective now has a commander-trigger term (W_DMG=0.3 W_CTRIG=6 in tools/build_deck.js; app.js uses the same). Search now ranks deck cards by leave-one-out value and swaps out the weakest.
Pods running: lb_pods/t_search3.txt (Tellah, trigger-weighted), lb_pods/s_search.txt (Saheeli builder deck vs Friend Tellah/Picard/Squirrels). Real-Saheeli baseline in same pod still needed.

## 02:30 Final overnight state (Measured; Forge 6 games per deck vs Picard/Squirrels + one more, judge plan not wins)
Builder decks (no EDHREC, colours + real lands, creature floor 21, objective 0.3*dmg + 6*commander triggers + cast + drawn):
 overlap with hand lists: Tellah 36/62, Saheeli 35/60 (old builder, EDHREC OFF: Saheeli 27/71; old builder EDHREC ON 40/71)
 Forge Tellah triggers: real 63, builder 30 (52 in a version without the creature floor, 25 in the first); Saheeli triggers: real 25, builder 37
 spells cast per game: Tellah real 15.5 vs builder 17.2; Saheeli real 14.0 vs builder 17.5
 decks alive at game end: Tellah real 3/6 vs builder 1/6; Saheeli real 3/6 vs builder 1/6  <- remaining gap: builder decks die more
Tried and dropped: scoring on 10 turns (overlap fell 36 -> 32).
n=6 is noise-sized for triggers (22..52 across near-identical decks). Next: more games per deck (duels are faster), model opponent pressure in the sim, full Haiku labelling with tools/check_labels.js second pass, pauper rarity filter, export tables.
