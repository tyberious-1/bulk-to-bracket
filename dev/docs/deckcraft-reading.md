# Deck-craft reading notes

What published Commander deck-building guides say, distilled and checked against our own measurements. Opinion and data
are marked. Read with `.claude/skills/btb-deckcraft/SKILL.md` (lessons) and `deckcraft/` (our experiments) and `mtg-rules/09-colors-and-combos.md` (color pie).

## Sources read (2026-12-07)

| Source | Kind | Key point |
|---|---|---|
| [WitchPHD, "7x9, Every Time"](https://witchphd.substack.com/p/7x9-every-time) (2022) | opinion + one math claim | 7 copies of an effect in 99 cards gives the same opening-hand odds (41%) as a 4-of in 60; "card draw is the most important effect in the game ... over-stuff your draw category" |
| [EDHREC, "How to Build a Commander Deck"](https://edhrec.com/articles/how-to-build-a-commander-deck/) (2024) | opinion | start from "How do I win?" with at least 7 cards that answer it; ramp 8-12, draw 8-10, interaction 8-10 (2+ wipes), lands 36-38; split draw into burst vs value over time; fit draw to the commander |
| [Playgroup.gg deck template](https://playgroup.gg/commander/deck-template) | data (25th-75th percentile of tracked decks, Scryfall tags) | counts differ a lot by color: blue draw 17 and counterspells 6, red draw 5 and ramp 16, green ramp 19; bands describe what decks do, not what they should do |
| Search summary (several guides) | opinion | a template split of draw: about 4 repeatable / 6 single use; some guides do not count cantrips (Opt, Consider) as draw at all |
| mtgapp.com win-condition article | not read (site returned 503) | -- |

## What they agree on

1. **Card draw is the most cited need.** Every guide puts draw first or near it (8-13 cards typical).
2. **Ramp around 8-12 and lands 36-38** for most decks; more lands for a 5+ mana commander.
3. **Counts are a starting point, then fit the commander.** If the commander draws, run fewer draw cards; if it ramps,
   fewer ramp cards (EDHREC: draw that fits the commander, e.g. impulse draw for a red commander).
4. **One primary role per card,** counting dual-role cards in both.

## Where they are thin

- **Win conditions:** only EDHREC designs from "how do I win" first. None says how many finishers or how fast.
- **Repeatable vs one-shot draw:** EDHREC separates burst from value over time; one template asks for about 4 repeatable.
  None explains that a cantrip only replaces itself.
- **Judging a card as good vs on-theme:** only EDHREC touches it (a card that is on-theme can still be dead).

## Checked against our measurements

| Claim | Our evidence | Verdict |
|---|---|---|
| Draw matters most | builder decks run dry 3x-200x the friend decks; draw-commander decks (Vohar, Kraum, Tatyova) run dry least | agrees (goldfish) |
| Draw count alone is enough | Talrand: 18 draw cards but 15 one-shot, dry 2.11 | **incomplete**: kind of draw matters (notebook lesson) |
| Spell volume wins games | Traveler casts as many spells per turn as the friend decks in pods but wins half as often | **incomplete**: what is cast matters more |
| Start from "how do I win" | Traveler is in the last two in 21 of 48 games but leaves the winner at 37 life on average | agrees: its finisher is the gap (Inferred) |
| Ramp 8-12 regardless | builder's EDHREC ramp targets of 10-11 crowded out draw in low-curve decks | colors and curve change it (Playgroup bands, our ramp trace) |

## Open questions this raises (for the notebook)

1. How many *repeatable* draw sources does each friend deck run, and how many does the builder pick? (Count, then compare.)
2. How many cards in each deck actually answer "how do I win", and does that count predict wins or near-wins?
3. Do Playgroup's per-color bands match the friend decks, and where does the builder fall outside them?
