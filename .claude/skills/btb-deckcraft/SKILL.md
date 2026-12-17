---
name: btb-deckcraft
description: Use before judging a deck, a measure (goldfish, pods) or a builder change in the bulk-to-bracket repo, and whenever you run or record an experiment: the lab method (12 questions), the lessons learned so far, and where the experiment entries live.
---

# Deck-craft lab notebook

> **Summary:** What we have learned about building decks that play like a precon, as short lessons, plus the method for
> every experiment (write a prediction first, record the result, add a lesson). Entries: `dev/docs/deckcraft/YYYY-MM.md`
> (newest month last). Published guides checked against our data: `dev/docs/deckcraft-reading.md`.
> **Read the Lessons below before judging a build or a measure.** Record every experiment as an entry with the template.
> **STOP after the Lessons unless** you are running or recording an experiment.

## Lessons (newest first)

- 2026-12-17: An average build has the right theme and a thin web: about 28 freeze cards, 4 payoffs, all damage from 3 plain creatures. For each
  theme ask what the deck does WITH it, not only how many cards share it.
- 2026-12-17: Two decks, two webs. Saheeli multiplies cheap casts; Discovery wants ramp, then free spells. After Chain Reaction it rebuilt
  from lands, noncreature permanents and held creatures (one game). Ask of each card: what does it set off, and what is left after a wipe?
- 2026-12-17 (Seth): In a cast-trigger deck, a held spell is also unmade creatures. I held Izzet Charm "just in case" while Forge was
  tapped out; with two Automatons out it would have made 3 hasty Thopters before combat and drawn two. Hold a spell only when the
  opponent can do something worth answering; otherwise cast it before attacking, at the moment the multipliers are highest.
- 2026-12-17: Removal and wipes cannot be judged without an opponent's board. In solo games Chain Reaction looked dead; at the table it
  was Seth's only way to win. Judge a wipe by how the deck does when it is behind, and by how fast it rebuilds afterward.
- 2026-12-17: Play a deck before cutting from it. Three wipe cuts and Sweep the Skies, chosen from card text, were wrong once the
  deck was played. A cheap spell's worth includes every trigger it sets off.
- 2026-12-17 (one game; check in more): Multipliers stack. Automaton (one more token each time) with Gadgeteer (a token per artifact
  spell) and the commander (a token per noncreature spell) beat any single strong card. Look for cards that multiply what the deck
  already makes, and for cheap ways to copy that multiplier.
- 2026-12-17 (one game; check in more): Aim cheap removal at the card that makes the others work. One mana on Bello stopped two big attackers.

- 2026-12-16: Ask what the default path really runs before explaining a build. The skills described the older phase builder for ten
  days after Loop Build became the default, and fixes went to a reader the Loop does not use.
- 2026-12-16: Check a reader against an outside source. The theme test used the same word patterns that pick the cards, so it passed
  while blink, theft, wheels and lifegain disagreed with Scryfall's tags on most cards.
- 2026-12-16: A commander read as nothing looks the same as one read well. Check that the reader found something first.

- 2026-12-10: A change to shared code (js/analysis/, scoring.js) reaches Pauper Commander (pauper.html loads every js
  file) and often the Bottom-Up builder (detectRole -> cardMatchesRole). Say which it reaches and check it, or write "not
  checked". Build Pauper Commander decks with `APP_PAGE=pauper node app_build.js ...`. Call it Pauper Commander, not Pauper.
- 2026-12-10: Before 144 games, rebuild the set both ways the same hour and diff: only decks that change need pods
  (plan-read changed 3 of 27). Build main twice to see build noise (0 cards in 21 of 27, up to 8).

- 2026-12-08: Plan choice is the biggest lever measured: Svella 0 wins (default and goldfish-best plans) vs 7 of 23
  (Seth's Stompy); Geist 1 vs 6. Seth's read of the commander picks the plan; goldfish dry and EDHREC words do not.

- 2026-12-08 (Seth): The builder does not know what a commander is FOR, and EDHREC makes it worse: a commander is built
  several ways, its page averages them, and the builder blends or picks by words, so the deck mixes builds (a camel). Read
  the commander (what it consumes, what makes the payout big), pick ONE build, fill from that build only. Forest first.

- 2026-12-08: Compare every new measure with the friend decks before reading it. podread "close" (near-win with 10+
  damage to the winner) looked like proof Svella and Nog only survive (10 near, 1 close), but friend decks are close as rarely
  (about 6%): losers seldom hurt the winner. Only Kraum and Sokka (17%) stand out.

- 2026-12-08: Goldfish "dry" predicts pod wins (r -0.70 over 8 decks picked from the extremes; low-dry 16/96 wins vs
  high-dry 7/96) though it means "hand emptied in solitaire", not "idle turn": high-dry Traveler and Svella cast every
  turn in Forge. Read it as "refills", keep it as the fast check.
- 2026-12-08: Busy is not winning. Decks that reach the last two but do not close (Svella 10 near-wins, 1 win, 8 damage a
  game vs 30-52 for the friends) lack a damage plan, not card flow. Look at damage and finisher share for near-wins.
- 2026-12-07: The machine reader's "fed" estimate did not predict how often a draw engine fires in games (r -0.04 to
  0.17 over 21 engines); reading timing and comparison qualifiers raised it to 0.33 (exp/fed-draw). Calibrate a reader
  against game logs before trusting its numbers.
- 2026-12-07: Check a winner's win reasons before studying why it wins: 9 of Picard's 16 wins were Peace in Our Time,
  which Forge misplays. Swap cards Forge is known to misplay out of pod decks.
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

## How to run an experiment (the questions)

Two rules come before the questions (Seth 2026-12-08):
- **Ask why, at least three times, before measuring anything new.** "Why" is how people learn: every result gets a chain of
  whys until it reaches a cause (Svella lost -> little damage -> few threats, 20 mana cards -> plan Snow+Tokens+Artifacts ->
  picked by words in her text -> the builder never asks what her ability is for: a big spell for free). A correlation is not
  an answer; it is the next "why". Ask the builder "why is this card in this deck?" and Seth "why that plan?".
- **Eat the elephant one bite at a time.** One commander, one cause, one fix, checked on that commander first; then the next
  commander; then the set; pods last. A rule tried on 27 decks at once cannot show why it failed.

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

## Where entries go

Append to `dev/docs/deckcraft/<year>-<month>.md` (start a new file when the month changes). When a lesson is replaced,
edit it here and name the entry that replaced it. If this file passes about 200 lines, merge older lessons.
