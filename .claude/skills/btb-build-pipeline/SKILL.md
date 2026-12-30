---
name: btb-build-pipeline
description: Use when changing js/build/deck.js, loop-deck.js, type-plan.js or js/analysis/machine.js, the Loop Build fill, the older phase order (Phase -1 to 5), what picking a theme does, tie-breaks, role reading in scoring.js, or the Machine Build / Minimal Build / Event Engines / Curve First modes in the bulk-to-bracket repo.
---

# Commander-first deck builder

> **Summary:** Since 2026-12-30 the live default is the **older phase builder** (role quotas, then type targets): Seth found it
> better on the site than Loop Build. **Loop Build** (fills each nonland slot by what the deck is shortest of) runs when the
> Machine Build toggle is on. Branches cut before 9d8a02a still default to Loop Build.
> **Know its limits before you trust or explain a build:** the Loop reads a need from only 188 of 629 owned commanders, and a
> theme the player picks is never one of its needs. Gaps and open conflicts: `dev/docs/builder-gaps.md`.
> **STOP here unless** you are editing the fill, a score, a role wording or a build mode.

Checked against the code on 2026-12-16. Offline measurements: no EDHREC theme pages or Scryfall lookups.

## Loop Build (Machine Build on; not the live default)

`MACHINE_BUILD_DEFAULT` is true (`state.js`) -> mode token `machine` -> `PC` in `buildDeckFromScoredPool`. `LOOP` is on inside that
unless `options.loopBuild === false` or `window.BTB_LOOP === false`.

1. **`main.js` makes the pool.** EDHREC cards that are owned (or the whole collection when there is no EDHREC data), plus owned cards
   of a focused theme up to EDHREC's average per card type. `buildThemeCandidateNames` adds theme cards. Cards that are off theme and
   have no support role are dropped.
2. **Fun picks** (up to 5) go in first.
3. **Loop fill** (`loop-deck.js`) fills all nonland slots. Each pick has the highest
   `loopGain + card.score / 25 - redundancy / 10 - (3 if its mana-value band is full)`.
   - Commander needs: target 10, importance 3. Any other card's need: target 4, importance 1, plus 0.6 of the need it feeds.
   - Support parts: removal at least 6 (1.4), draw at least 6 (1.2), wipes at most 2 (0.8), ramp 1-6 by commander cost (1).
   - Creatures: a minimum (0.5), no maximum.
   - Needs come from `machineConsumes` in `machine.js`.
4. **Dead-text swaps**, up to 10 (`PC_DEAD_MAX`): a card whose text does nothing here is replaced.
5. **Phase 5 center swaps** (see below): they can replace Loop picks, 2.5 cards a deck on average, 0 to 9.
6. **Lands:** 38 or more, untapped first.

Skipped on this path: Phases -1 to 4 and 6. A change to them does not reach a default build.

## What the builder does not do

- **It does not read most commanders.** `machineConsumes` reads event chains (enter, dies, token, counter, cast, landfall, discard...).
  It skips the commander's own attack, hit, enter and upkeep triggers, most static text, tap abilities and cost cuts. Then there is
  no commander need and **no warning**. Check with `machineConsumes(card)` before you explain a build.
- **It does not build toward the picked theme.** The theme changes the pool and `card.score` only. On the live page (40 random
  commanders) a pick changes 16 cards and adds about 4 fitting ones; the Loop has the rest in its pool and passes them over.
  Proposed fix: `dev/docs/builder-fix-plan.md`.
- **It does not know what a theme word means.** Plans join EDHREC themes by shared cards (10% overlap), not by sense. Before you repeat
  a plan name to Seth, check that each word fits the commander's text.
- **It does not check the finished deck against its plan.** `loopReport` goes to `window.__btbLoopReport`; the page never shows it.
- **It does not see a commander missing from the collection** (6 lookups in `deck.js`; fixed only on `exp/loop-reader`).

## Three readers of the commander (do not confuse them)

| Reader | Where | Reads (of 629 owned) | Used for |
|---|---|---|---|
| `readCommanderPlan` | `themes.js` | 80 | which plan is offered first |
| `machineConsumes` | `machine.js` | 188 | the Loop's commander needs |
| `getCommanderCenter` and needs | `engines.js` | 598 | card scores and Phase 5 swaps |

## Plans and themes

- `buildPlanOptions` (`plans.js`) offers up to 3 plans of up to 3 themes, from the top 12 EDHREC theme pages with 20 or more decks.
  `addCollectionPlans` adds detected themes; `applyCommanderPlanRead` moves a plan read from the commander to the front;
  `pickDefaultPlanFocus` starts the build on the first plan that is not light.
- Whether a card is in a theme is decided in four places: `detectCardTags` patterns, the theme's name in the text, a Scryfall `otag:`
  lookup (only when the name finds under 8 cards), and the EDHREC page's cards.
- **Seth's rule (2026-12-16), not built yet:** every theme or typal offered must match a card tag from a trusted source, Scryfall
  first, then EDHREC. Scryfall's bulk file `oracle_tags` holds them all.

**One score, and a clicked theme's own cards (2026-12-30).** `scoreCard` is gone: since 2026-11-25 its number was overwritten in `buildDeckFromScoredPool`
before anything read it. A clicked theme that is not an offered plan now boosts the cards that set its EDHREC page apart
(`getThemeSignatures`, `getActivePlanSignature` in `plans.js`), the same boost offered plans had. Only themes whose page was loaded have
one: about 6 of the 60 themes offered per commander.

## The older phase builder (Machine Build off, or Minimal Build)

It differs from a default build by about 34 of 60 cards. Phase 5, ties and role reading below also apply to the default path.

Inside `buildDeckFromScoredPool` (`js/build/deck.js`) the order is: Phase -1
cheap theme seeds → Phase 0 support roles (ramp/draw/removal/wipe) → Phase 1
type *minimums* (Creature 15, everything else 1 -- they sum to only ~19 of ~60
slots) → **Phase 1b** type *targets* for every bucket → Phase 2
flexible fill (`chooseBestFlexibleCard`) → eviction/emergency phases → **Phase 5
center upgrades** (2026-11-05: after Phase 4, up to `CENTER_UPGRADE_MAX` cards with a
strong link into the commander's center, `centerWeight` 14+, replace the lowest-scoring
card with a center bonus under `CENTER_LINK_KEEP`; never a fun pick, equipment or a card a
support role still needs; a victim with no link at all is replaced even if it outscores the
candidate, because scores from different sources are not on one scale: a Dinosaur theme card
beat a power-6 card with an 18-point link; a weakly linked victim must lose on score; **changed 2026-12-30**: every swap now needs the new
card to be on the picked theme and to score higher, `centerUpgradeWins`). Phase 1b
exists because Phase 2 asks the theme tier first and stops at the first tier
that returns any card: a creature-rich theme tier never let the generic tier's
spells in (Kaza, Roil Chaser built 36 creatures against EDHREC's 24). Phase 1b
asks theme-then-generic *per bucket* instead (since 2026-11-03 the generic tier is asked only for the
Instant and Sorcery buckets; creature, artifact and enchantment buckets take the theme tier only and
leave a dry bucket to Phase 2, because generic padding there was arbitrary: Omnath's Apes of Rath, Arms
Race, Altar of the Pantheon; measured on the 13 builds with theme pages and Scryfall tags replayed,
generic filler 71 -> 26, the rest instants and sorceries in spell-heavy builds; baselines
`2026-11-03-13-builds-phase1b-generic-events-on.json` and `-events-off.json`; the reference builds after the role-wording and tie-break work below are `2026-11-03-13-builds-roles-tiebreak-events-on.json` and `-events-off.json`), with two guards: a card must
clear `clearsTypeTargetFloor` (≥60% of the average score of deck cards from
the same source; the sources share one scale since 2026-11-25, see `getEdhrecEvidenceScore`), and it must fit its support role's target
(`roomInRole`), since spells carry role tags and ignoring that pushed removal
from ~10 to 13-17. A bucket stops filling the first time its best candidate
fails the floor; Phase 2 takes the slot. Phase 2 is live code: measured 2026-11-03 on the 13 builds,
`chooseBestFlexibleCard` returned a card on 6 (Kardur 14 picks, Council of Four 12, Omnath 10, Tormod 3,
Fynn 2, Strefan 1) and on none of the other 7.

**Ties and role reading (2026-11-03).** `scoreFallbackCard` has no term for what a card does beyond its role
tag and mana value, so groups of fallback cards score alike, and every picker keeps the first of equal scores.
Measured over the 13 live-like builds: 0 of 552 EDHREC picks were decided by a tie, 18% of theme-fallback picks
and 22 of 25 generic picks were, with about 7 equal rivals each, so collection order (the alphabet in the
fixture) chose. Two fixes: `cardMatchesRole` now also reads wordings the literal `ROLE_TEXT_PATTERNS` lists
cannot hold (`drawsByWording`, `removesByWording` in `scoring.js`: "target player draws two cards", "draw X
cards", burn of 2+ to any target, "exile up to one target", tucking, bounce of a target that is not yours,
auras that stop a permanent untapping; each checked against Scryfall otags, 88-100% agreement on the cards it
added; removal misses against the otags 673 -> 472 of 1,520, draw 82 -> 40 of 919), and both fallback tiers are
sorted by score then `raw.edhrec_rank` (`popularityOf` in `deck.js`). Result: role counts per build did not move,
73 swaps from the wording and 44 more from the tie-break across 13 builds, generic picks 26 -> 24, Kaza unchanged
on the plain fixtures. The tie-break removes the alphabet. Still missing from the roles
(otag misses): chip burn and small -N/-N, ramp 212 of 564, wipes 100 of 130, counterspell wordings.

**Fallback themes and the default plan (2026-11-17).** With no EDHREC tags `detectCommanderThemes` calls `deriveCommanderThemes` (`themes.js`): the center reader's
creature types, keywords and non-thin terms, kept when the collection owns 5+ matches (`findLocalThemeMatches`), types first, at most 5; only if that is empty does it
fall back to the old count over the first 80 pool cards (which ignores the commander: Shelob and Sethron both got "human tribal"). A creature type outside the fixed tribal
table gets a tribal alias in `getThemeAliases`. `main.js` starts a build on `pickDefaultPlanFocus(planOptions)` (the first plan not "light") unless a focus is already set.
Do not add center-linked cards to `addEngineCandidates`: tried, it cost Fynn cheap carriers (a test records it). Spec: `dev/docs/superpowers/specs/2026-11-17-owned-plan-cards-shelob-sethron.md`.

**Support sliders (2026-12-30).** `getSupportTargets` (`js/utils/deck-stats.js`) gives the ramp/draw/removal/wipe targets: the defaults, then Curve First,
then the player's sliders (`modePrefs.supportAdjust`, -5 to +5, from `state.js`). The builder and the report both read it. Every step and the report count
every job a card does (`roles`), not only its main job. A low slider is a target, not a wall: theme cards that also do the job still go in.

### Build modes

Four independent toggles in `main.js`/`state.js`/`dom.js` fold into a single
pipe-joined `mode` string (plus an optional `theme:<name>` segment) that
`getModePreferences` (`js/analysis/themes.js`) parses into a `modePrefs`
object read throughout `js/analysis/` and `js/build/`:

- **Machine Build** (`modePrefs.machineBuild`, token `machine`, on by default 2026-12-06 to 2026-12-30, off on the live site since): the Loop Build path above. Off
  gives the older phase builder. Minimal Build overrides it.
- **Minimal Build** (`modePrefs.minimalBuild`) — skips theme-based
  collection backfill entirely and stops the list at commander + mana base
  + support package, rather than padding out to a full, legal deck size.
- **Event Engines** (`modePrefs.eventEngines`, on by default, build-mode token
  `noEvents` when off) — scores event producers (see `engines.js` above). Off empties
  `needs.events` through `applyEventSwitch`, which restores the pre-event builds
  exactly (checked over the sample builds). It is a button in the Build Mode panel,
  shown after a build; clicking rebuilds; the flag survives new commanders in a session
  and resets on reload. The harness honors `MODE_OVERRIDE = "noEvents"`.
- **Curve First** (`modePrefs.curveFirst`; on the Loop path it changes only about 4 cards) — caps ramp/wipe targets and
  boosts draw/removal targets (`js/utils/deck-stats.js`'s
  `applyCurveFirstRoleTargets`), and adds a scoring bonus for cheap
  (CMC ≤ 2) removal (`js/analysis/scoring.js`). See the
  `curve-first-build-mode-theorycraft` memory/spec doc for the design
  rationale and known caveats.
  Beyond the role targets, Curve First also changes: the land count
  (`estimateLandCount` skips its "low ramp → more lands" adjustment, since
  the mode caps ramp on purpose -- it used to land on 40+); the curve plan's
  band shares (`buildLandDropCurveShares` in `type-plan.js` derives them from
  the odds of making each turn's land drop, so the 6-7 bands shrink and 2-4
  grow, with a 3% floor on 6-7); and an effective-cost layer for commanders
  with a *typed* cost reducer (`getCommanderCostReduction`: Kaza's "next
  instant or sorcery costs {X} less" files those cards one band lower, floored
  at their colored pips; a variable {X} counts as 1, capped at 2). Candidates
  carry `curveCmc`; every curve-plan call reads it through `curveCmcOf(card)`,
  never `card.cmc` directly.


