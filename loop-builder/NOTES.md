CURRENT GOAL (2026-12-23 PM): make this builder the default for Pauper (labels for the whole Pauper pool, pauper.html serves it, 6-commander blind comparison vs the old builder, Forge check), then port the reader fixes into the remote builder. Full finish conditions: memory file goal-2026-12-23-pauper-default-and-remote-builder. Seth reviews before any merge or push.
KEEP: the binder check-off (Seth likes it: untick "temp out" to pull those cards out of builds). Do not remove it when shipping or merging.

# CURRENT GOAL (2026-12-23 ~04:00): sweep built decks with Haiku reviewers, fix reader gaps by category, rebuild to verify, re-run tools/gate.js. Seth found Fumulus (type list ignored) and The Great Goblin (no Goblin option) first: that must not happen again. Details: memory goal-2026-12-23-app-ready-by-morning.md. Packets: tools/make_packets.js.

# STATE 2026-12-22 night (read this first after any context reset; the older notes below are history)
Goal (Seth): the app is done by AM 2026-12-23 Eastern; his 7-point definition of done is in GOAL.md. "No breaks tonight." He found the Shelob failure (no Spiders) himself: never say done without `tools/gate.js` and `tools/ui_test.js` passing.
Run: `cd loop-builder && node tools/serve.js` then http://127.0.0.1:8765/ (server sends no-store; hard refresh if the page misbehaves).
Tools: `build_from_csv.js` (CLI; env PARTNER, FORMAT=pauper), `gate.js` (builds a list of commanders or "A + B" pairs, checks count/legal/colours/lands + audit), `audit_deck.js`, `eval_deck.js`, `ui_test.js` (real clicks and screenshots in headless Chromium), `page_test.js` (headless Firefox URL hook), `compare_deck.js`.
Engine: `pipeline.js` (prepare/buildDeck/analyze/audit/describe/partnersOf), `themes.js` (what a commander's text talks about: tokens, counters, sacrifice, Food, Clue, Vehicles, Spacecraft, Mounts, dungeon ...), typal reading (strong vs weak, Changelings low weight), fun picks, partners (two commanders in sim, lands, exports).
Data: `data/labels.txt` (git-ignored, lists a collection) and `data/cards_cache.json` (git-ignored; made by build_from_csv from Scryfall).
Measured so far: page runs real-click flow in Chromium (Shelob: 75 links, charts, no page errors); app-built Tellah in Forge pod: Tellah trigger 10.0/game over 8 games vs friend's real list 8.8 over 14; goldfish kill turn 9 vs 10 (Saheeli).
Status 00:50 Dec 23: 33 Commander + 15 Pauper commanders pass gate.js; ui_test.js passes (partner, pauper, via-tab, fun picks, regenerate). Forge goldfish kill 6/6 (turn 9-10) for Shelob, Kotori, Vastra+Flint; pods: new decks run their plan (Shelob 19 spells/game, both Vastra+Flint cast, 33 Clue/Food made) but win 1/8 and 0/8 against the friend Picard (7/8 in the Vastra pod). Known gaps: sim has no opponent; a commander trigger is only simulated if labelled; breakdown by job disagrees with the Removal stat (job uses plain-card tags only).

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

## 2026-12-22 day session (Seth: "continue working on the new builder until it performs as expected")
Found (Measured): the builder's mana base was wrong. Scryfall produced_mana made filter/energy/conditional utility lands (Aether Hub, Baxter Building, Castle Doom...) look like five-colour fixers, so the builder took 12 of them and no UR duals; the friend's real list has ~25 real duals. Fixed in plainRecord (read each land's own `{T}: Add` lines; filter, energy and "Activate only" lands count as colourless) and lands.js (up to 22 fixers, 6 tapped).
 overlap with hand lists after fix: Tellah 35-36/62 (two seeds, no change), Saheeli 42/60 (was 35)
 sim T8 damage Tellah: builder 53-72 (seed noise), real 47. Search result varies a lot with the seed.
Forge goldfish (Measured, 8 games vs 3 land-only decks, Hardest AI): real Tellah 1st kill median turn 10, last kill 12, 8/8 full kills; builder (g5) 1st kill 10, last 11, 7/8. So with nobody interacting the two run at the same speed. The survival gap is not speed; it is how they hold up against other decks.
Pods running: lb_pods/p_LB_Tellah_g5.txt, p_LB_Tellah_g6.txt (new lands, vs Picard, Squirrels, Seth Saheeli), baseline lb_pods/t_real.txt (real, 6 games).

## 2026-12-22 Forge result after the land fix (Measured; pods vs Picard, Squirrels, Seth Saheeli; Hardest AI)
Tellah seat, trigger = Tellah's own "whenever you cast a noncreature spell":
 real deck, 14 games (2 runs)      triggers/game 8.8   died 9/14 (64%)   spells/game 17.5
 builder, 24 games (3 seeds)       triggers/game 9.3   died 17/24 (71%)  spells/game 19.6
 old builder (bad lands), 6 games  triggers/game 5.0   died 5/6
Single builds: g5 11.1 / 5 of 8 died; g6 8.0 / 6 of 8; g7 8.7 / 6 of 8. Real: 10.5 / 3 of 6, then 7.5 / 6 of 8.
Goldfish in Forge (8 games each vs lands): real and builder both kill at median turn 10.
Verdict so far: Tellah builder now matches the real deck within noise on the plan measures. Saheeli pods (q_*.txt) running.
Saheeli seat (Measured, same pod type; 8 games each, same run): real list triggers/game 2.8, died 6/8, spells/game 13.8; builder (LB_Saheeli_n) triggers/game 2.8, died 7/8, spells/game 13.9. Earlier real run (6 games): 4.1 / 3 of 6 / 14.0. Parity within noise.
STATE: the builder reproduces both benchmark decks in Forge on plan measures. Limit: it only reads cards I hand-wrote (about 190); a new commander needs the Haiku labelling run (Seth has not answered the cost question). Nothing pushed.

## 2026-12-22 Seth's decisions (answered): full Haiku labelling (pattern-match, all cards); third test deck = Camellia/Squirrels (friend's list Friend_Squirrels.dck); done = also usable on the web page (collection import); keep on exp/saheeli-web.
Labelling: tools/make_label_batches.js made 53 batches of 100 (5,256 cards, friend's pool owned_tellah_clean.json) in work/labels/in_NNN.txt (git-ignored: it lists a collection). Haiku agents write out_NNN.txt. Test wave = batches 0-3; then check with tools/check_labels.js and score, then the rest in waves. Merged labels go to work/labels/all_records.txt (not committed).

## 2026-12-22 afternoon: full Haiku labelling done (Measured)
5,256 cards labelled in 4 batches of 100 + 25 batches of 200 (work/labels/, git-ignored: it lists a collection), all parse. Plus 135 hand-read cards relabelled by Haiku for scoring, 48 Camellia-deck cards, 162 Food/sacrifice cards relabelled after adding food:N, on:sac.food and act:2f to the language. Merged file: work/labels/haiku_final.txt (5,437 records). Tools: make_label_batches.js, merge_labels.js, fetch_cards.js.
Haiku vs my hand records (135 cards, some were worked examples so slightly generous): exact line 61%, feature precision 0.97, recall 0.88, engine cards fully right 45/60. Misses are skipped items (cost cuts, planeswalker abilities, dbl:, modal draws), rarely wrong ones.
Cost: harness count about 2.6M subagent tokens for all helpers (about 3x my 0.7-0.9M estimate; most of it is each helper re-reading its context). Not separable from real new tokens.
Tellah built from Haiku labels ONLY (commander too), objective capped at 45 damage (opponent life 40): overlap 24-26/62 (hand-read 33-36). Forge, 15 games: triggers/game 6.4, died 12/15; hand-read builds 9.3 and 17/24; real deck 8.8 and 9/14. So label-only is at about 70% of the real deck's trigger rate: closer than the old builder (5.0) but not parity.
Without a damage cap the Haiku-label search chases cheap token spells (T8 damage 84-112 in the sim against 43 for the real deck); cap added (opts.dmgCap, DMG_CAP env).
Camellia (Squirrels/Food), Haiku labels only, pool = 716 B/G cards of the friend's collection + the reference deck: overlap 8/62, builder picks draw engines (sim drawn 43 vs 9). The real deck's engine (Food sacrifice into Squirrels, typal) is barely visible to the sim (reference: 0.4 commander triggers). NOT reproduced. Needs typal (Squirrel) and sacrifice support, and a pool from a real collection (no collection for that deck exists locally).

## Haiku sweep 2026-12-23 (42 built decks read card by card against commander text; reports in $CLAUDE_JOB_DIR/tmp/reports)
Verdicts (Haiku, my reading of its counts): mostly "mixed", bad: Ivy, Khorvath+Sylvia, Koloth, Greasefang, Eleventh Doctor, Tenth Doctor.
Causes found and fixed by category (engine/pipeline.js): (1) creature-type LISTS and "your team controls" not read; (2) dead cards: restricted-mana rocks, "life total becomes half", tutors for named cards, Zombie-only removal, cost cuts for a colour the deck is not, opponent-draw spells, graveyard hate in graveyard decks, textless defenders, lords for a type the deck lacks (Gorbag in a Goblin-less deck); (3) label sanity: a label must be backed by the card's own text (57 of 5577 failed, mostly restricted mana); (4) engine cards with no link to the commander's themes/types no longer enter the pool unless the commander's own trigger is simulated.
Not fixable by the builder (collection limits, Inferred): no goad cards (Kaima, Koloth, Kitt), no suspend/time-counter cards (Doctors), only 3 Vehicles in the graveyard route (Greasefang), no Tribble type.
Re-verification: gates list_v1 (mine CSV) and list_v2 (Downloads CSV(2)) rebuilt Khorvath, Beast, Kaima, Ivy, Hope, Fumulus, Koloth, Loran, Niv-Mizzet; then re-review with Haiku.
Result of the sweep round (2026-12-23 ~07:00): rebuilt 9 worst decks + 10 regression decks, all pass tools/gate.js; Haiku re-read of the 9: on-plan counts Khorvath 6->27, Loran 34->44, Niv-Mizzet 26->32, Beast 23->28, Hope 24->29, Kaima 12->16, Ivy 8->11 (still bad: no Auras/target-pump in the collection), Koloth still bad (no Tribble/goad cards owned). Dead-card filter excludes 3.0% of spells (282 of 9289). Haiku's counts vary run to run: treat as rough.
Open: Ivy/Koloth/Doctors/Greasefang are limited by the collection; no Forge pod run on the post-sweep decks; page not re-clicked after the sweep fixes (engine only changed).

## 2026-12-23 night: Pauper labels and the blind comparison (Measured unless marked)
- data/labels_pauper.txt (committed): 5,111 records for the Pauper pool (Scryfall legal:paupercommander, 11,104 cards; 5,075 need a record; 2,586 were labelled by 13 Haiku batches, all valid, plus existing records). App loads it and uses private data/labels.txt as an override. Page test with ONLY the shipped file: Thopter Architect (pauper) builds, no page errors. Second-pass check flags ~27% of new records (dies triggers etc. the language cannot say); not re-run.
- Blind comparison, 6 Pauper commanders, same CSV(3), old builder = pauper.html page code, new = Loop Builder, Haiku read A/B without builder names: new picked 4 of 6 (The Thing, Scorn-Blade Berserker, Pardic Dragon, Gryffwing Cavalry), old picked 2 of 6 (Thopter Architect, Johann). Both lost on theme density: new deck had fewer artifacts (Thopter) and fewer instants/sorceries plus no put-back-on-top recursion (Johann). Inferred: theme quotas under-fill very dense themes. n=6 and a Haiku judge: not conclusive. Reviewers' on-plan counts are not comparable across commanders (one counted support cards).
- Pauper legality leaks (approximate, 134 pool names did not resolve): new 4 cards over 6 decks, old 6.
- Not done: Forge check on 3 Pauper decks; pauper.html still the old builder (only ?format=pauper link added in app.js).
- Ramp floor 7 -> 10 (+2 for a commander of mana value 6+; env RAMP_WANT overrides). Seth: "the loop builder really is not adding enough ramp". Measured on 85 earlier Commander decks: median 11 strict ramp cards (rock/dork/land fetch/ETB Treasure, mv<=4), 14 of 85 under 8, lowest 5 (Shelob). Rebuild of 7 low-ramp commanders, floor 7 vs 10: mean ramp 7.1 -> 9.1, every deck +1 to +3; goldfish score fell 1 to 5% on all 7 (e.g. 379 -> 359). Gate 7/7 pass. Inferred: the goldfish under-values ramp (it scores the deck's own plan), so the score drop is the cost of mana, not proof of a worse deck; not tested in Forge.
