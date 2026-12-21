---
name: btb-deck-tuning
description: Use when building a deck by hand, tuning a built or real deck (cuts and swaps), judging the draw/ramp/interaction trade for one commander, or turning Seth's grades on swaps into rules in the bulk-to-bracket repo.
---

# Deck building and deck tuning (learned by graded practice)

> **Summary:** Tune one commander + 99 as one machine: every swap names what the card feeds, what it costs, and the trade it
> makes for THIS deck. Before Seth grades, write down the grade you predict; his grade and the reason go in the casebook
> (`dev/docs/deckcraft/tuning-cases.md`). The share of predictions that match his grades is the learning score. A rule that
> holds across 3+ cases moves into the Rules below, and only then into the builder.
> **STOP here unless** you are about to tune a deck, hand-build one, or write a rule from a grade.
> How to read a card and its links: `btb-deck-thinking`. Running an experiment: `btb-deckcraft`. Builder code: `btb-build-pipeline`.

## Why this skill exists (Seth, 2026-12-20)

"The key is the right level of compromise per deck and commander; remember they have to act as one." One rule for every
deck (a draw floor of 10, "within 1 of plain Loop") judged Iron Man and Eutropia by the same numbers and got both wrong in
different ways (cases C1, C2). Tuning is judgment, so it is learned from graded cases, not tuned as weights.

## The tuning procedure

1. **State the machine.** The commander's engine in one line: what it consumes (fuel), what it pays out, how often it fires
   on a typical turn (put a number on it). Then what the 99's web already makes: mana, cards, answers.
2. **Read the whole commander card, then watch the deck play before proposing swaps** (Seth 2026-12-20, Sisay: batch 1 was
   written from the list with 0 games and missed that her fetch is instant-speed, repeatable and capped by power). Forge pods
   against the friend decks (`btb-forge-sim`), `dead_cards.js` on the logs; note what was cast, what sat dead, what the
   commander actually did each game.
3. **Find the deck's real shortfall,** in plan terms: runs dry by turn N, no answer to a flier or a wipe, fuel too thin to
   fire the engine, a dead card (`dead_cards.js` on game logs, `deck_lint.js` over many decks).
4. **Set this deck's compromise.** Ramp + draw + interaction gate every deck, but the right mix depends on the web: an
   artifact deck whose web makes mana and draw can give some up (C1); a deck that runs dry cannot.
5. **Prefer a card that does two jobs,** one of them feeding the commander: enchantment removal in a constellation deck (C2),
   a creature answer in a creature-count deck, a cantrip in a spells deck. A job card that starves the engine is a bad swap
   even when the job count goes up.
6. **Write each swap** as: `OUT card -> IN card | feeds: ... | costs: ... | trade: ...`. Read both cards' full text first.
   **Test one group of swaps at a time from the working build** (Seth 2026-12-20: Sisay batch 2 changed 37 cards, won 1/8 and
   0/8 vs the live 6/12, and could not tell the mana gain from the lost early bodies). The builder's list is the baseline to
   beat; keep a group only if it holds its stop rule, then add the next.
7. **Predict Seth's grade** for each swap (yes / no / unsure) and write it down BEFORE showing him.
8. **Record** his grade and reason in the casebook, with your prediction. Never argue a grade away: if you disagree, say why
   with evidence once (see memory `argue-with-evidence`), then record his call.

## Casebook and learning score

- File: `dev/docs/deckcraft/tuning-cases.md`. One case per graded decision: id, date, deck, the swap or trade, my
  prediction, Seth's grade, his reason, the rule it supports.
- Learning score: matches / graded, per batch, shown as an ASCII bar per batch. Rising = learning. Report it with each batch.
- Ungraded cases (my own reading, e.g. from a held-out test) are marked `ungraded` and do not count toward rules.

## Rules (each from 3+ graded cases; none yet at 3)

Candidate rules with their cases. Promote one when a third graded case agrees; drop it when a graded case contradicts it.
- **Interaction may cost draw when the web still draws** (13+ draw left): C1. 1 graded case.
- **Answers should feed the commander when owned answers can:** C2 (ungraded). 0 graded.
- **Off-filter cards in a filtered dig are wasted reveals:** C3. 1 graded.
- **A commander that only adds small bodies belongs in the 99:** C4. 1 graded.
- **Never cut a wipe as "hurts our board":** it is the way back when behind: C5. 1 graded.
- **Glass cannons (toughness 1, power 2+) are wanted by Tetsuko, never Toughness Matters:** C6. 1 graded.
