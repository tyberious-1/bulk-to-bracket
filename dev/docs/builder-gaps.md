# Builder gaps and conflicting ideas

> **2026-12-30: Loop Build was removed from the app.** Every line here about "the Loop" describes that removed builder and is history.
> The rest still needs checking against the phase builder before it is used.

From a read of the code on `main`, 2026-12-16, at Seth's request. Nothing in `js/` was changed. How the builder works today is in
`.claude/skills/btb-build-pipeline/SKILL.md`. When a gap is closed, delete its row and fix the skill in the same commit.

**M** = measured (run or counted). **R** = read in the code. **I** = inferred (reasoning, not tested).
Builds were the 12 single-commander sample builds, offline. The offline harness has no EDHREC theme pages and no Scryfall tag
lookups, so in the live app a picked theme may steer more than shown here. Theme effect in the live app: not checked.

**Live results and the fix plan (2026-12-16): `dev/docs/builder-fix-plan.md`.** Where the two differ, trust the plan: its builds ran on the live page.

## The main finding

The app has three readers of the commander, and the default builder uses one that understands fewer than a third of them.

```
Owned legendary creatures each reader gets something from (M, 629)
plan reader    readCommanderPlan   80 |####
Loop reader    machineConsumes    188 |##########
center reader  getCommanderCenter 598 |################################
```

For the other 441 commanders the Loop has no commander need, so it fills the deck from general parts (removal, draw, creatures) and
from what the cards it happens to pick want. 9 of the 14 sample commanders are in this group, among them Greasefang, Kaza, Callaphe
and Eriette. The center reader still reaches the deck through card scores (divided by 25) and the late center swaps (2.5 cards a
deck on average).
"Gets something" is not "reads correctly": no reader's accuracy was checked here.

## Conflicting ideas, to discuss

Each needs a decision from Seth. The last column is a proposal, not a plan.

| # | Idea A | Idea B | What happens now | Proposal |
|---|---|---|---|---|
| C1 | The Loop reads the commander (188 of 629) | The center reader reads it too (598), separately | The builder uses the weaker one to choose cards | One reading of the commander, used everywhere |
| C2 | The player picks a theme | The Loop fills by the commander's needs and never sees the theme (R) | The pick only changes the card pool and scores | A picked theme becomes a need the Loop must fill |
| C3 | A theme is what the app's own word patterns find | A theme is what Scryfall or EDHREC tag | Four definitions of "in this theme" (see T1) | One theme table, backed by Scryfall tags |
| C4 | Themes in a plan should make sense together | Plans join EDHREC themes whose card lists overlap by 10% (R) | "Unblockable + Aggro + Wheels" for Tetsuko | Start from the commander's text; join a theme only if it serves that plan |
| C5 | "The 99 matters more than the commander" (product goal); the deck should work without the commander | The Loop weights a commander need 3x any other card's need (R) | The deck leans on the commander when it can be read | Decide: which one is the rule, and when |
| C6 | The report marks ramp, draw, removal and wipes short against EDHREC averages (R) | The Loop aims at its own numbers (ramp 1-6 by commander cost, wipes at most 2) | A deck built as intended can be shown as short | Show the Loop's own targets |
| C7 | The Loop picks cards that feed each other | Dead-text swaps and center swaps then replace some of its picks (R) | 0 to 9 cards changed by center swaps (M) | Put both ideas in the Loop, drop the late swaps |
| C8 | Widening the pool for a theme stops at EDHREC's creature average (R) | The Loop has a creature minimum and no maximum (R) | Creature counts can run high with no check | Decide if a creature-heavy deck needs a limit |
| C9 | Voltron means commander damage (Seth) | In code "voltron" means any Aura or Equipment (R) | For Callaphe, Auras and Voltron build the same deck (M) | Separate themes: Auras, Equipment, Commander damage |
| C10 | Main page: EDHREC leads | Pauper Commander page: no EDHREC, same builder | Two sources of truth | Wait for the theme table; the tags work for both |

## Themes and typals

**Rule (Seth, 2026-12-16): a theme or typal a player can select must match a card tag from a trusted source, Scryfall first,
EDHREC as the second choice.**

Scryfall now publishes all of its card tags as one file (bulk data type `oracle_tags`; M, 2026-12-16): 4,611 tags, 6.2 MB compressed
and 19 MB open, updated daily, and browsers may load it from another site. It covers 9,155 of Seth's 9,241 nonland cards (99%). Tags
have parents and children, so a parent must include its children (`removal` itself lists 0 cards).

| # | Gap | Evidence |
|---|---|---|
| T1 | Theme membership has four sources: `detectCardTags` (word patterns), name search on the card, Scryfall lookup, EDHREC page cards. The Scryfall lookup runs only when the name search finds fewer than 8 cards, and it reads only the first page of results | R |
| T2 | Our patterns disagree with Scryfall's tags. Owned cards, ours / Scryfall's / both: blink 115/45/24, theft 117/103/49, wheels 9/23/3, burn 304/765/292, lifegain 65/758/44, counterspells 200/162/139 | M |
| T3 | Different theme names are one thing in code: mill = graveyard = reanimator = self mill (1,260 cards), auras = equipment = voltron (699), -1/-1 counters includes all counters. Reanimator and Graveyard build the same deck for Old Rutstein, as do Landfall and Lands Matter for Omnath | M |
| T4 | Some themes match no card at all: aggro, combo, midrange, ramp, weenies, big mana, stompy, tempo, good stuff. Picking Aggro still changes 22 cards for Fynn and 29 for Strefan, though the app recognizes no card as Aggro | M |
| T5 | Some themes match so much they say little: spellslinger 27% of owned cards (any instant or sorcery), ETB 22%, toughness matters 19%, tokens 13% | M |
| T6 | 58 of 98 theme names tried find a Scryfall tag by simple name matching; 40 do not. A few of the 40 are only named differently (self mill, +1/+1 counters). Others are strategies with no tag (aggro, combo, midrange). Matches were by name; only their size was checked, not their meaning | M |
| T7 | Live, 40 random commanders: picking a theme changes 16 cards and adds 4.2 fitting ones (10.6 to 14.8; 24.3 possible). Main cause: the Loop has the cards in its pool but the theme is not one of its needs (13 of 40 decks) | M, live |
| T12 | 128 of 312 themes read wrong cards (65), no cards (15) or have no tag (48); 75 of 81 typals read correctly | M |
| T13 | 18 of 31 offered themes picked at random do not match the commander's tags; about 42 are offered per commander, unmarked | M, live |
| T14 | Cards of a theme from the "Other Themes" list go to the lowest pool: `withFocusThemes` gathers cards only for detected themes and Lockdown | R |
| T8 | Small EDHREC themes are never offered: only the top 12 pages with 20 or more decks are read. Weenies (15 decks) and Attack Triggers (5) for Tetsuko | R |
| T9 | Text typed as a custom plan is matched against theme names and creature types only. An unknown word shows 0 owned cards but can still be built, and then steers nothing | R |
| T10 | A failed Scryfall lookup returns an empty list with no retry and no message, so the same deck can build differently | R |
| T11 | Live page, one commander (Kaza, 7 builds 30 s apart): no lookup failed, but 13 of the 14 tag names tried per build do not exist on Scryfall (404): the app guesses names such as `spellslinger-matters`. Back-to-back builds had 71 of 98 lookups fail, yet gave the same decks | M, one commander |

**A commander is a card, so the same tags should read it (Seth, 2026-12-16).** M: 622 of 629 owned commanders carry a useful tag and 603 carry
three or more (median 7), as do 434 and 415 of the 441 the Loop reads nothing from. Tetsuko: `synergy-1-1`, `synergy-low-power`, `gives-unblockable`.
Greasefang: `synergy-vehicle`, `reanimate-vehicle`. Not checked: whether the tags are enough to choose the 99, or complete (Kaza and Old
Rutstein look thinner). Look at gaps across the whole collection, not at a handful of commanders.

Proposed shape (I): one table, one row per theme, with the Scryfall tags for cards that **do** the thing and for cards that **reward**
it, and for typals the creature type plus `typal-<type>`. A theme with no tag is not offered as a theme; "aggro" or "midrange" could
be a build style instead. The file must be cut down to the tags the table uses before the app ships it.

## Reading the commander

| # | Gap | Evidence |
|---|---|---|
| R1 | The Loop reads nothing from 441 of 629 owned commanders. By text: own enter trigger 97, tap or paid ability 83, static text only 82, own attack or hit trigger 82, other triggers 57, upkeep or end step 40 | M |
| R2 | A commander not in the collection is ignored at 6 places in `deck.js`. Fixed only on `exp/loop-reader` (c7a0658) | R |
| R3 | "Toughness 1 or less" is read as wanting high toughness. Fixed only on `exp/team-evasion` | R |
| R4 | The player is never told that a commander was not understood. The Loop's report goes to a hidden variable | R |
| R5 | The report's wording describes the older builder ("theme tier", "backfill") | R |
| R6 | When the Loop does read a commander it often gets only part of it. 24 of the 188 read by hand: all had a real need, 6 lost an important half (Dina's sacrifice, Celeborn's Elves, Gadrak's four artifacts, Mockingbird's "targets a creature", Zuko's combat hit, Katara's opponent's-turn spells) | M, my judgment |
| R7 | The other 99 are read better than commanders: of 919 owned cards with a "whenever you / another / one or more" trigger, 728 (79%) give a need. Missed: triggers on a token the card makes (Mysidian Elder), "leaves the battlefield", explore, ninjutsu | M, rough word match |

## Filling the deck

| # | Gap | Evidence |
|---|---|---|
| F1 | Removal is worth little next to creatures once many cards want creatures, so removal runs short (Tetsuko 4.8 of 8) | M for that deck, I for the cause in general |
| F2 | A creature that draws when it hits counts as 0.35 of a draw source, even in a deck that always connects | R |
| F3 | Card score (EDHREC plus theme) is divided by 25, yet it still decides 21 of about 60 cards on average | M |
| F4 | Curve First changes only 4 cards on average; it was designed for the older builder | M |
| F5 | One commander is special-cased by name: Ib Halfheart, in `getCommanderStrategyProfile` | R |
| F6 | Parked by Seth 2026-12-16 (the right plan for a picked theme comes first). Nothing asks how the deck wins. The Loop's parts are removal, draw, wipes, ramp and creatures; there is no finisher part, though "engine plus finisher" is Seth's rule (2026-12-01) | R |
| F7 | (2026-12-18) One removal part holds creature answers and artifact/enchantment answers alike, so it reads full (8-9 cards in 5 traced live builds) with about 3 that can answer a creature. Boulder: 6 of 9 were artifact/enchantment only. Owned removal in colors is 116-532 per build, so the pool is not the limit. Friend decks run about 6 creature answers | M (deckcraft 2026-12-18) |
| F8 | (2026-12-18) The role reader misreads: Primary Research (returns your own card) and Pegasus Guardian // Rescue the Foal (blinks your own creature) count as removal; Goremand (one edict) counts as a wipe. Narrow answers count in full: Witherbloom Charm (MV 2 or less), pings (Juri, Weapons Manufacturing, Toggo), Locutus (2 damage) | M |
| F9 | (2026-12-18) Wipes: target min(2, role target), importance 0.8, no urgency. 5 of 9 live builds have none (Ghalta owns Farewell, Fumigate, Damning Verdict); 3 of the 4 found are one card, Ajani Unrelenting. Friend decks run 2-5. Seth: 0 is fine when ahead, but wipes are the way back when behind | M |
| F10 | (2026-12-18) An engine commander that must stay on the table gets no protection (Dathon live build; removed twice in game 13). Commander-dependence rule: protect it if the deck leans on it | M for one deck, not traced |

## The web: how much a card does (2026-12-17, from playing Saheeli and Discovery)

| # | Gap | Evidence |
|---|---|---|
| W1 | A commander that gives free spells (discover) reads as needing nothing, so the Loop has nothing to fill for it. Ramp and 4-5 mana spells feed it | M (reading), I (what feeds it) |
| W2 | Multipliers read as needing nothing: Stridehangar Automaton, Panharmonicon, Unnatural Growth | M |
| W3 | A cheap spell is credited one cast per payoff it feeds, with no count of what that cast makes once several multipliers are in | M |
| W4 | Ramp target is the commander's cost minus 2 (3 for a 5-drop); Seth's Discovery list runs 11 | M |
| W5 | Nothing credits a card that survives a creature wipe (Chimil, Saheeli, Sublime Artificer) | M |
| W6 | Needs that name a color find no feeders: Gadwick, the Wizened reads cast(blue) with 0 feeders in a mono-blue deck (cards carry no color word) | M |
| W7 | "Whenever this becomes tapped" and tap/freeze commanders read as needing nothing (Hapatra, the Desert Frost; Nanoform Sentinel; Pestered Wellguard) | M |
| W8 | A theme can fill with cards that all do the same job and nothing that uses it: about 28 freeze cards, 4 that care about a tapped creature | M (one deck) |
| W9 | Counting statics and self-triggers with a condition read as needing nothing (2026-12-19, Iron Man game 21): "gets +1/+0 for each other artifact you control" (machine.js static branch reads only counters, token anthems, tap costs, sac outlets) and "whenever ~ attacks, if an artifact entered ... this turn" (a self-trigger is skipped before its intervening-if is read). Owned commanders with an empty Loop need and one of these wordings: 11 "for each X you control", 17 "number of X you control", 7 "if ... this turn" (about 34 distinct; e.g. Iron Man, Pia, Armix, Kaza, Shanna, Ragost, Traxos). 504 of 763 owned commanders read empty overall, most for other reasons | M (loop_needs.js over owned commanders), I (that filling these changes builds) |
| W10 | Why 504 of 763 owned commanders read as needing nothing (2026-12-19): the Loop reads needs only from machine.js event shapes ("whenever another X enters/dies/attacks", cast triggers, a few statics). Rough split of the 504 by wording: 123 only self triggers (skipped on purpose: "its own action needs nothing"), 103 activated abilities, 101 other statics, 48 phase triggers, 39 count something, 39 type lords that are not token anthems (Bruenor: Equipment), 36 triggers with no event (scry, becomes tapped), 15 keywords or opponent triggers. Hand read of 12: about 8-9 had a real need (Ash: two nonland permanents entered; Admiral Brass: Pirate cards in the graveyard; Callaphe: blue pips; Glorfindel: scry; Beckett Mariner, Maria Hill: tapping). The older center reader sees something in 467 of the 504; the Loop does not use it for commander needs | M (classifier, 12 read by hand), I (share with a real need) |

## Overnight find, 2026-12-20: 12 new commanders, live builds, 4-player pods

Find only, no fixes (Seth's pick). Main 4ae883d, live Loop builds of 12 owned commanders that should lead (weak ones skipped:
Stegron, Vulture, Zalto, Toluz, Master Pakku, Karumonix): Haliya, Garna, Niv-Mizzet (Firemind), Jhoira, Ziatora, The Mechanist,
Long Feng, Queza, Yisan, Eutropia, Kitt Kanto, Suki. Each deck read by hand, then 8 Forge games (`-mc on`) against the friend
pod (Picard or FFX + Tellah + Squirrels). Dead cards in play from `dev/tools/forge-sim/dead_cards.js`. Notebook entry:
`dev/docs/deckcraft/2026-12.md`. Ranked by how many of the 12 decks show the problem.

| # | Problem | Decks | Evidence |
|---|---|---|---|
| N1 | No wipes: 0 in 11 of 12 builds (Suki 1) although the colors own many (loose count: Ziatora 51, Garna 45, Kitt 39, Queza 36). 22 of 39 eliminations of our decks came from 4+ token attackers (Tellah's Elementals, Squirrels). Same as F9; the round 5/6 floors on `exp/removal-split` are not on main | 11 | M |
| N2 | Needs with a stat condition never fill: "with power 2 or less" became the words with/power/2/les, which no card makes. 8 owned cards (corrected from 22, which also counted "+1/+1 counter on it" subjects): Mentor of the Meek, Garruk's Uprising, Territorial Boar, Kiora, Irreverent Gremlin, Marketwatch Phantom. Fixed on exp/overnight-fixes f070e01 | 3 (Kitt, Suki: Mentor of the Meek 0/4 with many small creatures; Ziatora "power 4 or greater" 0/4 with 4 such bodies) | M (code + collection count) |
| N3 | Thin spot creature removal on main: Haliya 2 real answers (Wanderer's Strike, Warg Tactics, which only hits fliers), Yisan 3 (but 6 artifact/enchantment answers and 6 hexproof tricks), Eutropia mostly pacifism Auras | 3 | M (hand read) |
| N4 | Draw below the Loop's own target: Suki 5.7/15, Haliya 5.7/14, Yisan 8.3/14 | 3 | M (loop report) |
| N5 | Cards that pay off an attack plan the deck does not have, dead in play: Gorbag and Mordor Trebuchet (Goblin/Orc attack triggers in Garna's sacrifice deck), Fblthp (combat damage in Queza's draw-drain deck), Accorder's Shield and vehicles in 6-10 creature decks (Jhoira, Mechanist) | 4 | M (pods), I (why) |
| N6 | The default plan misses the commander's engine. Ziatora: "Tokens + Artifacts + Treasure", Fling plan offered at 3. The end-step trigger resolved 15 times in 4 games but sacrificed only 4 times (2, 3, 6, 7 damage): little worth throwing. Jhoira's label "Tokens + Card Draw + Burn" sits on an artifact deck (the open plan-label bug) | 2 | M Cause found 2026-12-20 (Measured): the center reader turns Ziatora's Fling into a plain sacrifice exchange (pays creature, gets value) and drops the payout (damage equal to the power), so text themes are sacrifice, tokens, power matters, treasure; Tokens + Artifacts + Treasure matches 2 of them and wins on owned count. Jhoira reads only card draw (historic is not read), so no plan gets a text match. Fix idea: an exchange whose payout scales with the sacrificed creature's power adds big creatures as fuel. Not built. |
| N7 | "Forced combat" counts a creature's own drawback: `scoring.js:759` matches "attacks each combat if able", so Graaz (8 MV), Manticore Eternal and Rubblebelt Recluse are 3 of Kitt Kanto's 7 forced-combat cards. Goad means the opponent's creature | 1 (category) | M |
| N8 | A need far past full keeps pulling the same job: Haliya's counter need was 59.3 of 4, and the deck runs about 10 one-shot "+1/+1 counter on target creature" spells and 6 copies of "creatures with counters have trample" (a repeated static adds nothing after the first). Like W8 | 1 | M (list) |
| | N8 fix constraint (Seth 2026-12-20, after Sisay pulled 13 Shrines for a need of 4): a cap must not keep "the first N picked" (Sanctum of Shattered Heights was pick 3, not the best Shrine). Rank every candidate for the need by its whole-web value, let a better one replace a weaker one once the need is full, keep cards that also enter on other links, and check the target itself (a real Shrine commander wants many). Judge: picked set vs a hand-picked best set on several commanders | | |
| N9 | Dead text: Urborg Panther (names Feral Shadow and Breathstealer), Dungeon Delver (no venture in Eutropia), Skemfar Avenger (Elf/Berserker: Garna is the only Berserker) | 3 | M (read) |
| N10 | Not a problem (Seth 2026-12-20: "weak commanders are a thing"). Stegron and Vulture build complete decks with no warning; a weak commander losing is the commander, not the builder. Keep them out of builder judgments | n/a | M (2 builds) |
| N11 | The loop report lists feeder needs that no owned card fills as SHORT 0/4 (lore, gate, "attacks you", "enchanted player is attacked"): noise next to real shortfalls | 9 | M |
| N12 | Scryfall tag lookups (`fetchScryfallTaggedCardNames`) have no gap and no retry, and a failure returns [] silently, so a 429 drops a theme's tag cards with no notice. Scryfall returned 429 after 9 live builds in 10 minutes | n/a | R, M (curl 429) |

Checked and NOT problems: commanders were cast 1.9 times a game, the same as the friend decks (1.6-2.6). Thrumming Hivepool
makes its own Slivers, Test of Identity has a draw mode, and Valley Questcaller is a Warrior (an early "missing type" read was wrong).
Most permanents did something: 3-9 dead rows a deck over 8 games, most in one game. Repeat dead cards were mostly Forge not
using sacrifice and mana-sink abilities (K6), or enter-creatures whose body idles after the effect.

## Checking the deck

| # | Gap | Evidence |
|---|---|---|
| K1 | No step asks "does this deck do what its plan says?" | R |
| K2 | The sample set has only commanders in the collection, so R2 could not show up | R |
| K3 | The test for a theme used the same word patterns that pick the cards, so it could not see T2. Scryfall's tags are an independent check | R |
| K4 | `parse.js` prints "commander cast in 0/N games" when a deck was renamed | M |
| K5 | (2026-12-18) A game against builder decks is softer than one against the friend pod: they carry less creature removal (F7) and fewer wipes (F9), so a win there says little. The friend pod is one C deck (Picard or FFX) + Tellah + Squirrels | M (games 13-14) |
| K6 | (2026-12-20) Forge's AI rarely uses sacrifice outlets and mana sinks (Pyre of Heroes 4 of 4 games idle, Skyclave Shadowcat, Dai Li Censor, Collector's Vault) and never activated Yisan's search in 4 games, though Yisan stayed 3-4 own turns. `forge_fit.js` flags Goblin Bombardment; since 2026-12-20 it also flags these as aiIdle (sacrifice outlets that cost mana, self-counter costs; commander aiIdle = RED). A Yisan deck, or one built around sacrifice outlets, cannot be judged in Forge | M (pods), I (cause) |

## Known small bug, not fixed (2026-12-30)

- Some two-faced cards lose their EDHREC score: EDHREC lists the front face, the collection the full "Front // Back" name, and
  `edhrecCardLookup` in `deck.js` matches the full name only (M). Fixing it in a trial changed 8 cards in 3 of 36 decks.

## Not checked yet

- Two-commander decks (partners, Backgrounds): in the code, but not built or judged in this scan.
- The live app with EDHREC theme pages and Scryfall lookups: every number here is offline.
- Small or sparse collections, the product's main case: every number here used Seth's large one.
- Whether the center reader's 598 are read correctly. Check before making it the one reader (C1).
- Land code, Bottom-Up, Analytics, the Theme / Typal tab and commander discovery: skimmed only.

## Suggested order (I)

1. C3 and T1-T6: the theme table. It is the smallest piece and gives an independent way to check the rest.
2. C1, R1 and R4: one commander reader, and say so when it finds nothing.
3. C2 and C4: the picked theme becomes something the Loop must fill.
4. The rest after Seth settles the conflicts.
