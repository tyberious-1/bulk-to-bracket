# Deck-craft lab notebook

What we have learned about building decks that play like a precon, recorded so it is not lost between sessions.
Read the **Lessons** section first. Add an entry for every experiment; never delete one, mark it superseded instead.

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
