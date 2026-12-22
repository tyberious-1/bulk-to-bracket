# Plan-first builder (overhaul proposal, 2026-12-21)

Status: proposal, written after Seth said "if the whole thing needs an overhaul then we should do it" (2026-12-21).
Branch: `exp/saheeli-web` (on top of `exp/card-reader`). Nothing here is merged or pushed.

## Why

Measured 2026-12-21 with `dev/tools/forge-sim/builder_eval.sh` (app build, hand-built lists as the benchmark; Seth: the list is not
claimed optimal, it is a deck that performs, and the builder's deck does not):

- Saheeli, Jewel of Avishkar: builder shares 26 to 40 of Seth's 71 nonbasic cards (EDHREC off 26 to 27, on 33 to 40).
- Tellah, Great Sage: builder shares 14 to 27 of the friend's 87.
- It skipped both finishers (Craterclaw Colossus, Kappa only with EDHREC), every cheap engine artifact (Replicating Ring) and
  picked Tezzeret, Cruel Captain, a card that fits any artifact deck (synergy 0.05, 7% of Saheeli decks) over Craterclaw (42%, synergy 0.40).
- EDHREC is not the cause: with it off the build is worse (27 of 71 against 40). Pauper has no EDHREC, so the reader must carry the build.

Cause (Loop trace): the Loop scores a card by the shortage it fills in a list of needs, so (1) outputs are not priced (a Thopter
maker and a plain artifact tie), (2) a card's own scaling trigger reads as nothing (Craterclaw: gain 0.5), (3) needs saturate (cast
noncreature 18 of 10) and ties and generic scores decide the rest. There is no step that states the commander's loop and checks the
deck against it, and no part for finishers.

## Design

1. **Say the loop first.** From the commander's text: the event it runs on (cast a noncreature spell), what it makes (a 1/1 flying
   Thopter), what multiplies it (artifact tokens, doublers), what scales (artifact count, tokens), how it ends the game.
2. **Slots, each with a count:** starters (cards that make the event), makers (cards that make the commander's output), multipliers,
   payoffs (convert output into cards, damage or board), finishers (effect scales with a number the deck makes, or gives the whole
   board evasion), support (ramp, draw, removal, wipes, protection). Counts come from the loop, not from fixed constants.
3. **Fill by connection to this commander**, not by the card type. A card that feeds this commander's outputs beats one that fits any
   deck of the type (Tezzeret). EDHREC synergy is one input when present; the reading must stand without it.
4. **Read the finished deck** like a player: per card its job, orphans (cards with no input or no output in the deck), fires per
   spell. Swap the worst-connected card for the best-connected unused one until the reading stops improving (local search).
5. **Count scaling text** as a payoff: "for each", "number of artifacts you control", "X is the number of" on the card's own enter or
   attack effect.

## Checks (written before building)

- Yardstick first: does the deck reading rank Seth's Saheeli list above the builder's, and the friend's Tellah above the builder's?
  If it does not, fix the reading before optimising against it. (Goldfish links per spell already did: Saheeli 8.4, Loop best 4.6.)
- Overlap with the hand lists, EDHREC off (pauper case), pools without the "temp out" binder.
- Forge games (AI pods) judged by plan: Thopters made, engine triggers fired, cards drawn; wins last.
- The 13-build diff and the JXA suites must not get worse for other commanders.
- Stop rule: three changes in a row that move neither overlap nor the reading, stop and report.

## Out of scope for now

Replacing the Loop everywhere in one step. The new step runs next to it on a flag, is measured against it on the same pools, and
replaces it only after Seth's review.
