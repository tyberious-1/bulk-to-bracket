# Builder fix plan: the right plan when a theme or typal is picked

> **2026-12-30: Loop Build was removed from the app.** Every line here about "the Loop" describes that removed builder and is history.
> The rest still needs checking against the phase builder before it is used.

Written 2026-12-16 from live web builds. **Nothing here is built. Each step waits for Seth's OK.**
**M** = measured, **I** = inferred. Method and limits are at the end.

## What is wrong, ranked

40 random commanders, one random offered theme or typal each, built on the live page (M). A pick is right when the deck holds at least
70% of the fitting cards it could (25, or all owned if fewer).

```
Loop had the cards, did not take them   13 |#############
Right                                   13 |#############   (6 were already right before the pick)
Not enough owned (not a builder fault)   6 |######
Theme reads the wrong or too few cards   5 |#####
Theme has no card tag                    3 |###
```

1. **The Loop is never asked for the theme: 13 of 40 decks (33%).** A picked theme is only a score bonus, and the Loop divides scores by
   25. Being on theme is worth about 1 point; feeding other cards is worth 3 to 13. On top of that, a theme from the "Other Themes" list is put in
   the lowest pool, because `withFocusThemes` in `main.js` gathers cards only for themes the app had already detected. Moon Girl and Devil
   Dinosaur with Dinosaurs: 33 recognized, **0 in the deck**. In the 31 picks with enough cards, the deck went from 10.6 fitting cards to 14.8;
   24.3 were possible.
2. **Themes mean the wrong cards: 8 of 40 decks (20%), and 128 of 312 themes the app knows (41%).** 65 read wrong or too few cards, 15 read
   none, 48 have no card tag anywhere. Typals are fine: 75 of 81 read correctly, and 5 of the other 6 have no tag or under 3 owned cards. The trouble is in themes such as Reanimator, Equipment,
   Blink, Lifegain, Sagas, Tokens.
3. **The app offers themes that do not suit the commander: 18 of 31 picks (58%).** About 42 options per commander, most from EDHREC's long
   tail, with no sign of which fit. These decks held 9.4 fitting cards against 22.2 when the theme suited the commander.
4. **The Loop cannot read the commander: 26 of 40 (65%).** In this test it did not decide whether a theme pick worked (8 of 20 right when blind, 5
   of 11 when read), so it comes after the theme work. It matters for the default deck.

Also found: 443 of the 583 Scryfall tag lookups that got an answer (76%) asked for a tag that does not exist.

**Tags can read commanders (M):** 87% of 762 owned commanders carry a "wants" tag, 79% one that names what the 99 should supply. In 30 read
by hand the tags missed the plan, or half of it, in 4. For 83% Seth owns 25 or more cards that fit at least one of those wants.

## The steps

Each works alone, sits on its own branch, and can be undone by reverting it. Every test is on the live page, against the saved 40 builds, then once
on 40 new random commanders. One try each: a miss is dropped, not tuned.

### Step 1. Make the picked theme something the Loop must fill
- **Fixes:** cause 1 (33% of decks). **Size:** medium. **Needs first:** nothing.
- **Change:** add a "theme" part next to removal and draw in `js/build/loop-deck.js`, aiming for 25 cards or what is owned, and count a card by
  whether it fits the picked theme. `js/build/deck.js` passes the theme in and keeps the late swaps from removing those cards.
  `js/main.js` gathers cards for any picked theme, not only detected ones.
- **Could break:** removal and draw may get squeezed; creature-heavy typals may run to 45 creatures. Pauper Commander uses the same Loop, so it
  changes too. Bottom-Up does not use the Loop. Default builds stay the same if the part is used only for a theme the player picks.
- **Passes if:** 24 or more of the 31 picks are right (now 13), and removal plus draw falls by no more than 2 cards on average.
  Land-only games: theme cards cast by turn 10 reach 2.5 a game (now 1.3). **Dropped if** under 20, or removal plus draw falls by more than 3.

### Step 2. Tell the player what happened
- **Fixes:** silent failures. **Size:** small. **Needs first:** step 1.
- **Change:** `js/ui/report.js` shows "Dinosaurs: 22 of 25 wanted, 51 owned", and says so when the commander was not understood.
- **Could break:** little; it only displays. **Passes if** the numbers match the deck in all 40 builds.

### Step 3. One theme table with real Scryfall tags
- **Fixes:** cause 2 (20% of decks, 41% of themes), and the lookups for tags that do not exist. **Size:** large. **Needs first:** nothing, but
  it helps more after step 1.
- **Change:** a new data file, one row per theme: the tags for cards that do it, the tags for cards that reward it. Typals use creature type plus
  Scryfall's typal tag. `cardMatchesThemeFocus` in `js/analysis/scoring.js` and the theme search in `themes.js` read it.
  A script in `dev/tools/` rebuilds the file from Scryfall's daily tag list. Measured size: about 630 KB (264 KB compressed) for 510 tags.
- **Could break:** `detectCardTags` also feeds scores, Pauper Commander and Bottom-Up. Leave it alone and change only "is this card in the
  theme". Cards newer than the file have no tags until it is rebuilt, so the old word match stays as the fallback.
- **Passes if:** of the 80 themes that read wrong or nothing today, 70 read right against a hand check of 10 cards each, and step 1's result does not drop.
  **Dropped if** under 60.

### Step 4. Offer only themes that suit the commander, and say how many cards are owned
- **Fixes:** cause 3 (58% of picks). **Size:** medium. **Needs first:** step 3.
- **Change:** `js/ui/status.js`, `js/analysis/plans.js` and the Theme / Typal tab. Put themes that match the commander's tags first, with the owned
  count. Move the rest under "does not match this commander". Join themes into a plan only when both match the commander.
- **Could break:** odd but fun picks must stay possible. EDHREC knows some plans that tags miss.
- **Passes if:** Seth agrees with the top 3 themes for 8 of 10 random commanders. **Dropped if** under 6.

### Step 5. Read the commander with the same tags
- **Fixes:** cause 4 (65% of commanders). **Size:** large. **Needs first:** step 3.
- **Change:** when `machineConsumes` finds nothing, give the Loop the commander's "wants" from the table. Merge the waiting fix for commanders not
  in the collection (`exp/loop-reader`, c7a0658) first.
- **Could break:** this changes default decks, Pauper Commander included, so it is the riskiest step.
- **Passes if:** Seth prefers the new default deck, shown unlabeled next to the old one, in 7 of 10 random commanders. **Dropped if** under 5.

### Step 6. Add the theme "Strange New Worlds" (differently named lands)
- **Asked for by Seth, 2026-12-16.** **Size:** small to medium. **Needs first:** steps 1 and 3.
- **Wording (M, read on the cards):** The Traveler: "Strange new worlds - The Traveler's power is equal to the number of differently named
  lands you control." All-Fates Scroll: "Draw X cards, where X is the number of differently named lands you control", without the words
  "strange new worlds". So match "differently named lands", not the ability name.
- **Source:** Scryfall tag `differently-named-lands-matter`, which lists "strange new worlds" as its alias. 28 cards in all, Seth owns 14. Its text
  says the same as the cards. It is better than a word search, which also caught Fblthp (basic lands with different names, a different thing).
- **Two halves:** the cards that reward it, and the **lands**, which are the engine. Ten Forests count once.
- **Today (M, live):** the app offers The Traveler Lands Matter and Landfall, not this. The deck holds 8 or 9 of the 12 other payoffs Seth owns in its
  colors, but only **14 different land names in 42 lands** (17 Forests, 13 Islands). Seth owns 38 untapped lands that make green or blue.
- **Change:** one row in the theme table, and a rule in `js/build/manabase.js` used only when this theme is picked: prefer a new name over another
  basic, only untapped lands that make the deck's colors, and keep enough basics for fetch lands.
- **Could break:** speed. A wider version was dropped on 2026-12-16: 27 names, colorless lands included, cast 2 fewer spells by turn 8 for
  The Traveler (9.7 to 7.6). This one leaves the colorless lands out, which was never tested.
- **Passes if:** on the live page The Traveler and Captain Pike reach 20 or more land names, all owned payoffs in their colors are in, and 30 or more
  land-only games lose no more than 0.5 spells by turn 8. **Dropped if** they lose more than 1.

**The steps are numbered in the order to build them.**

## Decisions (Seth, 2026-12-16)

1. **Decided:** aim for 25 theme cards as a starting point.
2. **Open:** what gives up the slots. In the 18 live picks that went wrong the deck held (M, by Scryfall tags) 5.4 theme cards, 10.7 removal, 16.3 draw,
   8.0 ramp and **19.2 cards that are neither on theme nor do one of those jobs**. Options:
   A. off-theme filler goes first. B. then extra draw and ramp above what the deck needs. C. a theme card that also removes or draws counts for
   both. D. a fixed limit (give up at most 2). E. the player chooses with a slider. Proposed: A, then C, then B, and never below 8 removal
   and 8 draw. 24 of 31 picks had 8 or more owned theme cards that remove or draw.
3. **Decided:** take aggro, combo and midrange off the theme list (step 3 or 4, main page and theme tab).
4. **Decided:** themes that do not suit the commander are shown lower, with a note.

## How it was measured, and what to doubt

- Live `index.html`, live EDHREC and Scryfall, Seth's 2026-12-16 collection, builds 30 seconds apart. No partners, Rosheen, Ivy or TMNT. One
  build per pick. Two commanders (Ghalta the Unstoppable and Yue) had some failed lookups.
- Themes were picked at random from everything offered, so misfits are more common than when a player chooses.
- "Fits" comes from Scryfall tags plus my list of which tags belong to which theme. I corrected that list once, before the builds. Broad themes
  pass easily. The tags are both the idea and the measure, so Seth's own look at 5 decks matters.
- Goldfish (1,000 games each, 80 decks) barely moved: damage by turn 8 was 44.1 with the default deck and 44.5 with the theme. Land-only Forge games (10
  random pairs, 5 games a deck): theme cards cast by turn 10 went from 0.9 to 1.3 a game, theme triggers from 1.5 to 1.2.
  Five games a deck is a small sample. Neither shows how a deck holds up against opponents.
- The tools and results are in git-ignored `dev/tools/forge-sim/work/reader/plan/` (`run40.sh`, `live40.js`, `s6.js`).
- Not checked: small collections, two-commander decks, Pauper Commander.
