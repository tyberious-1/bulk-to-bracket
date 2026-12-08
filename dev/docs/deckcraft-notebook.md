# Deck-craft lab notebook

What we have learned about building decks that play like a precon, recorded so it is not lost between sessions.
Read the **Lessons** section first. Published guides, checked against our data: `deckcraft-reading.md`. Add an entry for every experiment; never delete one, mark it superseded instead.

## How to run an experiment (the questions)

Before:
1. **Question:** what exactly do we want to know? One question per entry.
2. **Prediction:** what do I expect, written down *before* running it? (If I cannot predict, I do not understand it yet.)
3. **What would prove me wrong?** Name the result that would change my mind.
4. **Fair test:** what is held the same (seed decks, friend lineup, games, builder commit)? What is the control?
5. **Is the measure measuring the right thing?** Does goldfish "dry" mean the same as running out of cards in a real game?

After:
6. **Measured vs inferred:** which parts did I count, which did I reason?
7. **Enough data?** How many games? Could the difference be noise (e.g. 3 vs 5 wins of 48 is noise)?
8. **Too good (or too bad) to be true?** If so, trace one case by hand before trusting it (TMNT).
9. **Do two measures agree?** Goldfish vs Forge pods vs Seth's judgment. Disagreement is a finding, not a nuisance.
10. **Does it hold elsewhere?** One commander is an anecdote; check the color reference set (`dev/tools/forge-sim/color_set.txt`).
11. **Does Seth agree?** His play judgment is the answer key for card and commander quality. Record where I differed.
12. **Lesson:** one sentence I would tell a future session. Add it to Lessons below.

## Entry template

```
### YYYY-MM-DD  <short title>
Question:
Prediction (before):
Would prove me wrong:
Method (decks, games, commit, tools):
Result (Measured):
Interpretation (Inferred):
Seth's view:
Lesson:
Status: open | answered | superseded by <entry>
```

## Lessons (newest first)

- 2026-12-08: Goldfish "dry" still predicts pod wins (r -0.70 over 8 decks, extremes picked) though it means "hand emptied
  in solitaire", not "idle turn". Two decks with high dry
  (Traveler 2.2, Svella 3.1) cast every turn in Forge. Use pace (casts per turn) and damage for "runs out of gas".
- 2026-12-07: In winning friend decks the commander is the main draw engine and the 99 feeds it (Picard 448 fires,
  Tellah 310; Tellah tokens feed Curiosity Crafter). Draw that fires is draw the deck feeds.
- 2026-12-07: A card that can draw is not an engine unless the deck sets it off; repeatable-source counts did not predict
  dry (r = 0.01 over 27 decks). Measure firing, not cards.
- 2026-12-07: Wins are one metric. Coming close many times (last two alive, winner left low) points at a bad matchup or a
  small flaw; count near-wins too.
- 2026-12-07: One-shot draw (cantrips) keeps hand size level; only repeating draw grows it. Talrand: 15 one-shot, 3
  repeating, dry 2.11. (Inferred from one deck; check across the set.)
- 2026-12-07: A sim result can be an artifact of the sim. Check who wins too often before reading the rest (TMNT).
- 2026-12-07: Keyword matching does not tell me whether a commander represents its colors; reading how it plays does.
  Seth overrode 11 of my 27 color picks.
- 2026-12-07: Tools written for duels (`win_cards.js`, `howwon.js` winner labels) misread four-player logs. Check a
  tool's output against the raw log before using it.

## Entries

### 2026-12-07  TMNT in pods
Question: Does Friend_TMNT distort pod results?
Prediction (before): none recorded (this entry was written after the fact).
Method: Traveler pod, 48 games, Hardest AI, with TMNT vs Picard + FFX + Tellah.
Result (Measured): TMNT won 38-50% of every pod. Traveler 3/48 with TMNT, 8/48 without (fair share 12/48).
Interpretation (Inferred): Forge AI never ganges up on the leader, so one strong deck takes wins from all others.
Seth's view: "its causing issues with the results"; TMNT removed from pods.
Lesson: see Lessons.
Status: answered

### 2026-12-07  Picking a commander to represent each color identity
Question: Can I pick a commander that represents each color identity?
Prediction (before): keyword counts of each color's plan words would pick well.
Method: scored owned commanders by color-plan words, then read the shortlists; Seth reviewed.
Result (Measured): Seth replaced 11 of 27 (W, B, R, G, WU, RG, BG, UBR, URG, WUBRG, C). Gollum was among the worst.
Interpretation (Inferred): his picks are resilient, self-sufficient engines that every on-color card feeds (Picard
go-wide, Sisay needs all five colors, Me the Immortal keeps counters through death, Zodiark, Geist). Mine matched words.
Seth's view: "You arent great at picking commanders"; "EDHREC isnt going to help you understand the commanders".
Lesson: see Lessons. Final set: `dev/tools/forge-sim/color_set.txt`.
Status: answered

### 2026-12-07  Goldfish "dry" vs Forge pace (OPEN)
Question: The Traveler runs dry 2.2 turns in goldfish (friends 0.01-0.73). Does it also run out of spells in Forge games?
Prediction (before): yes, it should cast fewer spells per turn than the friend decks from turn 5 on.
Would prove me wrong: Traveler casts as many spells per turn as the friends in pods.
Method: `pace.js` on the four lanes of the TMNT-free Traveler pod (48 games).
Result (Measured): Traveler casts 1.3-1.8 spells per own turn on turns 4-8 with 4-13% empty turns; Picard 1.0-1.7 /
4-15%, Tidus 1.2-1.5 / 0-10%, Tellah 1.0-2.2 / 6-15%. The prediction was wrong.
Interpretation (Inferred): either goldfish "dry" does not measure what loses games, or the Traveler casts many cheap,
low-impact spells. Wins differ (Traveler 8, Picard 16) while spell counts do not, so what is cast matters more than how much.
Next: compare what the winners' spells do (engine, card flow, finisher), not how many there are.
Status: open

### 2026-12-07  Color reference set goldfish (main builder, 2000 games each)
Question: How does the builder do on each color identity, measured by dry turns, cards seen by turn 8 and damage?
Prediction (before, written before the results were read): decks whose commander itself draws or turns spells into
cards (Talrand, Kraum, Tatyova, Vohar, Queza, Sisay) run dry under 1.2; commanders with no card flow of their own
(Zodiark, Samut Hazoret's Champion, Oviya, Svella, Doran, Garna, Fire Lord Zuko) run dry over 2.0; the set averages
about 1.7, every deck above the friend decks (0.01-0.73). Colorless Weatherlight is the worst (about 2.8).
Would prove me wrong: decks without commander card flow at or under the friend decks, or no gap between the two groups.
Method: `color_set.sh`-equivalent run on commit 1c8b3af (builder on main), decks in work/decks/colors3/.
Result (Measured): friends 0.01-0.73. Builder set mean 1.67 (prediction 1.7). Lowest: Vohar 0.45, Kraum 0.57,
Tatyova 0.58, Sokka 1.05, Samut Hazoret's Champion 1.11. Highest: Svella 3.12, Weatherlight 2.76, Geist 2.48, Nog 2.45,
Tatsunari 2.26, Syr Vondam 2.21, Talrand 2.11. Three builder decks (Vohar, Kraum, Tatyova) beat Tidus (0.73).
Prediction score: card-flow commanders under 1.2: 3 of 6 right (Talrand 2.11, Queza 1.71, Sisay 1.40 wrong). No-flow
commanders over 2.0: 1 of 7 right (only Svella; Samut 1.11, Doran 1.30, Zuko 1.34, Oviya 1.40, Zodiark 1.59 were not).
Interpretation (Inferred): commander card flow explains part of it, not most. Talrand (a spells deck, blue) running dry
2.11 is the clearest surprise: a spells commander should come with cantrips. Trace that build.
Lesson: "the commander draws" is not enough to predict a deck's card flow; the 99 decides it.
Status: answered (Talrand trace open)

### 2026-12-07  Does goldfish "dry" predict pod wins? (RUNNING overnight)
Question: Do decks that run dry less in goldfish win more TMNT-free pods?
Prediction (before): the 4 lowest-dry decks (Vohar, Kraum, Tatyova, Sokka) average at least 20% wins; the 4 highest
(Svella, Weatherlight, Geist, Nog) average 12% or less.
Would prove me wrong: no gap, or the high-dry group winning as often (then "dry" does not measure what loses games, as the
Traveler pace entry suggests).
Method: Picard + FFX + Tellah + deck, Hardest AI, 24 games each (2 lanes x 12), logs work/pod_CS_<deck>_<lane>.txt.
Friend_Picard has Ghostly Prison in place of Peace in Our Time (Seth 2026-12-07: swap cards Forge is known to misplay;
original kept as decks/Friend_Picard.with_peace.dck.bak). Not comparable to earlier pods with Peace.
Also measure (Seth 2026-12-07: wins are one metric): near-wins, meaning games where the deck was one of the last two
alive, and how low it had the eventual winner. Many near-wins with few wins points at a matchup or a small flaw.

### 2026-12-07  How does Picard win, and how close does the Traveler come?
Question: Why does Friend_Picard win a third of TMNT-free pods? How often does the Traveler come close?
Prediction (before): Picard wins by drawing more cards than anyone (dry 0.03 in goldfish).
Method: new `podread.js` (four-player reader: wins by how, near-wins, elimination order) on the 4 lanes of
pod_TravelerNT (48 games).
Result (Measured): Picard 16 wins = 7 by all opponents losing + 9 by Peace in Our Time (Forge AI always takes the draw,
a known Forge limit). Tellah 13, Tidus 11, Traveler 8, all by eliminating everyone. Last two alive without winning:
Picard 13, Tellah 13, Tidus 9, Traveler 13. Winner's life left when the Traveler was runner-up: 37 on average (Picard 21,
Tellah 29, Tidus 29). First out: Tidus 38%, Picard 27%, Traveler 25%, Tellah 10%.
Interpretation (Inferred): my prediction was wrong; over half of Picard's wins are a Forge artifact, so its real rate is
nearer 15%. The Traveler is in the last two in 21 of 48 games (wins + near) but leaves the winner at 37 life: it survives
but does not pressure. That points at the finisher, not survival or card flow.
Caveat: in the 9 Peace in Our Time games all three losers lose together, so who counts as "near" there is log order.
Seth's view: (to ask) should pods use a Picard copy without Peace in Our Time, as with TMNT?
Lesson: check a winner's win reasons before studying why it wins.
Status: answered (Traveler finisher trace open)

### 2026-12-07  Repeatable vs one-shot draw: friend decks vs the color set
Question: How many repeatable draw sources (triggers or activated abilities that draw again and again) do the friend
decks run compared with the builder's color-set decks, and does that count track goldfish dry?
Prediction (before): friend decks run 10+ repeatable draw sources; builder decks 5 or fewer; across the 30 decks, more
repeatable draw means fewer dry turns (clear negative relation).
Would prove me wrong: builder decks with as many repeatable sources as the friends, or no relation to dry.
Method: new scratch reader over the Forge card scripts: repeatable = a triggered ability (not the card's own
enters/cast trigger) or an activated ability whose effect draws, digs into hand, or impulse-exiles to play; one-shot =
a spell or an enters/cast trigger that does so.
Result (Measured, after fixing the reader: self-sacrificing and exhaust draw count as one-shot): repeatable sources per
deck: Picard 10, Tidus 7, Tellah 8; builder set 0-12 (Talrand 0, Kraum 4, Azula 4, Tatsunari 5, Zodiark 5 ... Tori 12,
Ziatora 12). Across the 27 builder decks the correlation with goldfish dry is 0.01 for repeatable, -0.25 for one-shot,
-0.16 for all draw.
Interpretation (Inferred): prediction wrong on both counts. The friends do not run more repeatable sources than the
builder, and the number of sources does not predict dry. Two readings: (1) what matters is how often a source fires (a
"whenever a creature with power 4+ enters" card in a deck with few such creatures is a source on paper only); (2) goldfish
only fires the triggers it can model, so "dry" partly measures the goldfish. Both say: count firing, not cards.
Seth's view: (to ask)
Lesson: a card that can draw is not a draw engine unless the deck sets it off often; measure firing, not card counts.
Next: hold "step 2 = prefer repeating draw" until the overnight pods show whether goldfish dry predicts wins at all;
then measure draw that actually fired in Forge logs (cards drawn per turn is not logged; count draw-ability resolutions).
Status: answered (prediction wrong)

### 2026-12-07  Draw that fires in Forge games
Question: Does draw that actually fires during Forge games separate the decks better than draw counts do?
Prediction (before): the two decks that win by card flow (Picard, Tellah) fire draw abilities at least twice as often per
turn as the Traveler.
Method: scratchpad drawfire.js over the 4 lanes of pod_TravelerNT: stack items (triggered or activated) from cards
whose script draws or digs into hand, per own turn; one-shot draw spells cast, per own turn.
Result (Measured): repeat fires per turn Picard 1.49, Tellah 1.27, Traveler 0.33, Tidus 0.27; one-shot casts per turn
0.03-0.18 for all four.
Interpretation (Inferred): prediction right (4x). Firing separates the decks where counts did not (Traveler has about
as many draw cards as Tellah on paper). Tidus wins 23% with almost no draw firing, so card flow is one way to win;
board pressure is another. Caveat: a stack item is not a card drawn (a trigger may draw 0 or 3), and 1 pod only.
Lesson: measure engines by how often they fire in games.
Status: answered (check on the color-set pods when they finish)

### 2026-12-07  Which draw cards fire, and why (Traveler vs Tellah vs Picard)
Question: In the Traveler pod, which draw cards fire in each deck, and what makes them fire?
Prediction (before): the friend decks' draw comes from several independent draw engines; the Traveler's draw cards are
the same kind but fewer.
Method: scratchpad drawcards.js (per draw card in the list: games cast, ability fires) on pod_TravelerNT (48 games).
Result (Measured): Picard: the commander fired 448 times ("whenever another historic permanent with mana value 3+ enters,
draw"), then Deep Space 9 93, Enterprise-D 53. Tellah: the commander 310 ("whenever you cast a noncreature spell, make a
Hero token; draw two if 4+ mana was spent"), Curiosity Crafter 198 (draws when a creature token deals combat damage, fed by
Tellah's Hero tokens), Uncover the Moon-Letters 125. Traveler: commander 0 (no draw text), best Agna Qel'a 53, Tatyova 39,
Bident of Thassa 38; five one-shot draw spells cast 7-13 times fired 0-2.
Interpretation (Inferred): prediction wrong. In both friend decks the commander IS the main draw engine and the 99 is
chosen to set it off (Picard: historic permanents of MV 3+; Tellah: noncreature spells, 4+ mana), with a second engine fed
by the commander's own output (Tellah's tokens -> Curiosity Crafter). The Traveler's draw cards stand alone. This is the
"deck is a web" principle measured: engines fire because the deck feeds them.
Lesson: draw that fires is draw the deck feeds; the best engine is one the commander or the plan triggers every turn.
Next (builder experiment): give draw-role picks credit for being triggered by what the deck already does (its commander's
output and the plan's events), and test on the color set by goldfish and pods.
Status: answered

### 2026-12-07  Why the builder's "fed draw" credit did not give the Traveler a draw engine
Question: The builder already credits draw cards the deck feeds (deck.js support step, webFedOf / webGainOf). Why did the
Traveler still end up with draw that rarely fires?
Prediction (before): the fed-draw credit is too small next to cost and role fit, so cheap standalone draw wins.
Method: throwaway worktree exp/fed-draw (../btb-fed) with a debug trace of the top draw candidates per pick; built the
Traveler on main's builder.
Result (Measured): the credit works as written: the six draw picks are the six highest "fed" candidates (The Blue Spirit
fed 13.0, Sharp-Eyed Rookie 13.8, Jake Sisko 10.0, Moon Girl 6.6, Spell Satchel 8.3, Agent's Toolkit 9.0). In the
Traveler pod (land-names build, same kind of picks) Sharp-Eyed Rookie fired 13 times in 48 games and The Blue Spirit 8.
Most picks are investigate or loot-sized (quality 1), not multi-card engines. Prediction wrong: the weight is not the issue.
Interpretation (Inferred): the machine reader's "fed" number is a promise the games do not keep: about 13 feeders on paper
became well under one fire per game. Friend engines fire 4-9 times a game and draw 1-2 cards each (Picard, Tellah,
Curiosity Crafter). Two gaps: (1) the reader counts feeders, not how often they reach play and meet the condition;
(2) investigate/loot-sized draw ranks with real engines.
Next: calibrate the reader against games: for builder decks in pods, reader fed estimate vs Forge fires per game, per
draw card. If the relation is weak, the fix belongs in machine.js (how feeds are counted), not in deck.js weights.
Status: answered (calibration open)

### 2026-12-07  Calibration: does the machine reader's "fed" predict how often a draw engine fires?
Question: For draw engines in builder decks, does machine.js's fed estimate (what deck.js uses to rank draw) match how
often the card fires in Forge pods once cast?
Prediction (before): a weak positive relation (r about 0.3): right direction, too optimistic.
Would prove me wrong: r near 0 or negative.
Method: scratchpad calib.js: loads the app scripts in node, computes fed per draw card inside its finished deck (same
formula as deck.js webFedOf), and counts Forge fires (triggered/activated stack items) per cast. Decks: Traveler (TMNT-free,
48 games), Depala, DepalaR, Minthara, Gwyndala (with-TMNT pods; firing per cast is still the deck's own).
Result (Measured): engines (draw quality 3, cast at least once, not the commander): n = 21, r(fed, fires per cast) =
-0.04. Examples: The Blue Spirit fed 19 -> 0.57 and 0 fires per cast (two decks); Losheel fed 13 -> 0.33 and 0; Haliya
fed 13 -> 5-7; Tatyova fed 10 -> 3.6; Dawn of Hope fed 4 -> 1.2-4.8.
Caveat: a fire is any triggered/activated stack item of the card, not only a draw (Wizard Class level-ups count).
Interpretation (Inferred): prediction wrong, worse than expected: the fed number carries no information about firing.
Likely cause, from reading the misses: the reader counts feeders for an event but drops the trigger's qualifiers
(The Blue Spirit: a creature entering *during combat*; Sharp-Eyed Rookie: *greater power or toughness than it*), so
narrow engines look as fed as broad ones.
Next: read machine.js machineConsumes for how qualifiers are handled; fix by category (timing and comparison
qualifiers), then re-run this calibration as the test (target: r clearly positive).
Status: answered (fix in progress on exp/fed-draw)

### 2026-12-07  Fix: narrow enter triggers and "artifact creature" filters in machine.js (exp/fed-draw)
Question: Does reading the two qualifier kinds the reader dropped make its fed estimate track engine firing?
Prediction (before): r(fed, fires per cast) rises from about 0 to about 0.3; no test suite breaks.
Method: exp/fed-draw (../btb-fed): an enter trigger narrowed by timing ("enters during combat") counts 0.25, by a
comparison with the card ("greater power than ~") 0.5; an "artifact creature" filter needs a creature producer (Vehicles
no longer feed Losheel). Calibration as above, counting triggered abilities only (crew and equip activations were noise).
Result (Measured): r 0.17 (main) -> 0.33 (branch), n = 21 engines. The Blue Spirit fed 19 -> 4.8; Losheel 13.5 -> 6.5.
Suites: 29 SUITE OK, no failures. (The untriggered count, -0.04 -> 0.12, also rose.)
Interpretation (Inferred): right direction, small sample. Remaining misses: lifegain-fed end-step draw (Haliya fires 5-7
per cast at fed 6.5) and cards fed by their own equip or crew. The reader still counts feeders, not how often a feeder
reaches play.
Next: rebuild the color set on the branch and goldfish it against main (prediction below).
Status: answered

### 2026-12-07  Color set rebuilt on exp/fed-draw vs main (goldfish)
Question: Does the qualifier fix change what the builder picks, and does goldfish dry move?
Prediction (before): few decks change (those with a combat-timing or artifact-creature draw engine in reach, 3-6 of 27);
the set's mean dry moves by less than 0.1 (goldfish cannot see most of these triggers well).
Method: color_set.sh on ../btb-fed into work/decks/color_set_fed, goldfish 2000 games, compared with work/decks/colors3.
Result (Measured): 21 of 27 decks changed (1-7 swaps each). The Blue Spirit left 9 decks, Sharp-Eyed Rookie 3, Losheel 1;
in came Coastal Piracy, Bident of Thassa, Political Triumph, Mister Fantastic, Experimental Synthesizer and similar. Goldfish
mean change over 27 decks: dry 0.000, seen8 +0.16, dmg10 -0.3. Largest moves: Tatsunari dry 2.26 -> 1.76 (seen8 17.5 ->
19.9), Perrie 1.52 -> 1.30; Doran 1.30 -> 1.71, Fire Lord Zuko 1.34 -> 1.70, Tori 1.52 -> 1.87 worse.
Interpretation (Inferred): prediction half right: the mean did not move, but far more decks changed than predicted, because
one card (The Blue Spirit) was a default draw pick across blue decks. Goldfish cannot judge this fix (it barely models
these triggers either way); pods must.
Next: pod the two biggest movers (Tatsunari better, Doran worse) on both branches when the overnight queue is done.
Status: answered (pod check open)
Partial result, pair 1 of 4 (Measured, 24 games each, Picard with Ghostly Prison): Vohar (dry 0.45) 7 wins 29%, near
4, first out 29%. Svella (dry 3.12) 1 win 4%, near 10 (42%), first out 38%, winner left at 30 life when Svella was runner-up.
Friend Picard without Peace in Our Time: 6/24 in both pods (25%).
So far for the prediction. Svella's 10 near-wins with 1 win is the pattern Seth described: it survives to the end but
does not close (winner still at 30): a finisher question, to trace.
Svella trace (Measured, playprof + pace on its 24 games): casts 1.4-1.6 spells per own turn on turns 4-8 with 0-8% empty
turns (as busy as the friends), commander out turn 3, but deals 8 damage per game against 30-52 for the friend seats;
finisher share 13% (friends 58-83%). Second deck (after the Traveler) where goldfish "dry" is high (3.12) yet Forge shows
no empty turns.
Interpretation (Inferred): Svella's deck is busy but has no damage plan: it spends its turns on mana and value. Its
near-wins are survival, not pressure. Goldfish dry, as measured, does not show running out of things to do in Forge;
it may track something else (hand size with cheap permanents dumped early).
Lesson candidate (needs the other 3 pairs): a deck's damage output, not its card flow, separates near-wins from wins.
Measure check (Measured, goldfish.js:567): "dry" counts own turns 4-10 that END with no nonland card in hand. The goldfish
casts everything it can each turn (no opponents, no reason to hold), so a cheap deck empties its hand and scores dry while
still casting its draw every turn. Forge's AI holds cards, and pace.js counts casts per turn: that is why the two disagree.
"Dry" means "hand emptied in a solitaire game", not "nothing to do". Whether it still predicts wins is the open test.
Result, all 4 pairs (Measured, 24 games each, Picard with Ghostly Prison; wins / near / first out / damage per game):
  low dry:  Vohar 7/4/29%/14, Kraum 4/7/29%/24, Tatyova 2/3/29%/19, Sokka 3/9/25%/14 -> 16 wins of 96 (17%)
  high dry: Svella 1/10/38%/8, Weatherlight 1/4/63%/8, Geist 3/4/33%/19, Nog 2/10/25%/13 -> 7 wins of 96 (7%)
Over the 8 decks: r(wins, goldfish dry) = -0.70; r(wins, damage) 0.40; r(wins, finisher share) 0.44; r(wins, draw
stack items per turn) 0.45.
Prediction score: low-dry group at least 20%: wrong (17%). High-dry group 12% or less: right (7%). The gap (2.3x) is
there; a two-proportion test gives z about 2.0 (p about 0.05), so it is borderline, not proven.
Interpretation (Inferred): goldfish dry predicts wins better than anything else measured here, even though it does not
mean "idle turns" in Forge (see the measure check above). Most likely it stands in for how much the deck refills: decks
that empty their hand early have less to answer threats and rebuild with. Caveat: decks were picked from the extremes of
dry, which inflates r; n = 8. High-dry decks reach the last two as often or more (near 28 vs 23) but do not close.
Lesson (revised): keep goldfish dry as a fast check (it tracked wins, r -0.70 on 8 decks), but read it as "refill", not
"idle"; damage and finisher share explain the near-wins that do not close.
Status: answered
