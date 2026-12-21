// The deck assembler.
//
// buildDeckFromScoredPool runs six phases: hit the EDHREC type mix from
// EDHREC-owned matches, fill the support package the deck needs (ramp, draw,
// removal, sweepers), satisfy any unmet type minimums, fill the remainder
// with whatever best serves the shortest type and role, evict into a role
// that a type bucket has starved, then force creatures in if the collection
// turned out to be spell-heavy. Lands are added last.
//
// Depends on: cards.js, csv.js, deck-stats.js, manabase.js, scoring.js,
//   text.js, themes.js, type-plan.js

// Backfill redundancy.
//
// scoreFallbackCard's tribal term is +12 against a base of 5, so when EDHREC
// reports a creature-type theme every card of that type outranks everything
// else and the backfill becomes one card seven times: a Krydle build took seven
// Rogues, five of them "unblockable", three contributing no ramp, draw or
// removal at all. The bonus a shared trait earns the first pick should not be
// earned in full by the fifth.
//
// A candidate is charged for its *most* repeated trait rather than the sum over
// all of them -- summing would punish a card for being described in more words
// than its rivals. At this weight the tribal bonus is spent by the fourth copy,
// and the slot goes to something that does a different job.
const FALLBACK_REDUNDANCY_WEIGHT = 4;

// Theme fit, for ordering within the on-theme tier.
//
// This used to be a flat +10 added to every theme match, competing against
// generic bonuses that add up to about the same -- base 5, curve 4, "is a
// creature" 6 -- so a vanilla body in the right colors regularly outbid a card
// doing what the deck was built to do. The tier split below settles that
// contest instead: theme cards are no longer scored against generic ones, only
// against each other. What is left for the score to decide is which theme card,
// and there the answer is the one serving the theme EDHREC ranked highest, or
// the most of them.
//
// Sized to matter against the curve and role terms it now competes with, which
// span about 4 points each.
const FALLBACK_THEME_RANK_BONUS = 12;
const FALLBACK_THEME_RANK_DECAY = 2;
const FALLBACK_THEME_BREADTH_BONUS = 3;

// Floored rather than allowed to reach zero: a fifth-ranked theme is still the
// commander's, and should still beat a card that matches nothing.
function getThemeFitBonus(match) {
  if (!match) return 0;

  const rank = Math.max(0, Number(match.rank) || 0);
  const hits = Math.max(1, Number(match.hits) || 1);

  return Math.max(2, FALLBACK_THEME_RANK_BONUS - rank * FALLBACK_THEME_RANK_DECAY)
    + (hits - 1) * FALLBACK_THEME_BREADTH_BONUS;
}

// exemptTraits holds what the deck is *trying* to repeat. A Dragon tribal
// commander wants its fourth and tenth Dragon as much as its first, so charging
// for them fights the plan: Rivaz of the Claw went from 13 dragons to 8, with
// none of 23 backfilled slots going to a dragon out of the 35 legal ones owned.
// Accidental sameness is what this penalty is for.
function getCardRedundancyKeys(card, exemptTraits) {
  // Theme-reader tags (keywords like flying) steer theme matching only; charging for them would penalize ordinary decks.
  const keys = new Set([...detectCardTags(card).filter((tag) => !THEME_TEXT_READER_TAGS.has(tag)), ...getCardSubtypes(card)]);
  if (exemptTraits) {
    for (const trait of exemptTraits) keys.delete(trait);
  }
  return Array.from(keys);
}

function getRedundancyPenalty(keys, redundancyCounts) {
  let mostRepeated = 0;
  for (const key of keys || []) {
    const seen = redundancyCounts.get(key) || 0;
    if (seen > mostRepeated) mostRepeated = seen;
  }
  return mostRepeated * FALLBACK_REDUNDANCY_WEIGHT;
}

// The backfill is gated on theme rather than nudged towards it: the on-theme
// tier is offered to every picker first, and the generic tier is only reached
// once nothing on-theme can fill the slot.
//
// Scoring the two together never worked, because the terms that decide a
// generic card -- curve, "is a creature", role -- are the same for every
// commander sharing a color identity. Whatever weight the theme term carried,
// four Dimir commanders drew nearly half the same backfill. Ordering by tier
// makes theme the first question and leaves score to break ties inside it.
function pickFromTiers(tiers, pick) {
  for (const tier of tiers) {
    const found = pick(tier);
    if (found) return found;
  }
  return null;
}

function isThemeFallback(card) {
  return Boolean(card && card.themeMatch);
}

// Theme-match cards almost never carry a ramp/draw/removal/wipe role tag, so
// Phase 0 (the role-filling loop below) never looks at them no matter their
// CMC. Left alone, Phase 0 spends the entire cheap end of the curve on
// generic role cards before Phase 1/2 ever reach the theme tier -- by then
// the low bands are full and a commander's actual strategy doesn't show up
// until CMC 4+. This claims a few of the cheapest bands for the theme tier
// first, so a real build still starts on time.
//
// `pool` must already be sorted best-score-first (themeFallbackPool is, by
// the time this runs) -- this takes the first match per band rather than
// re-sorting.
const THEME_SEED_BAND_LIMITS = { 1: 1, 2: 2, 3: 2 };

// Phase 0 fills ramp/draw/removal/wipe by score alone, so a role card that also feeds the commander's
// plan (engines.js getCenterBonus, carried as `centerWeight`) lost to a slightly higher-scoring generic
// one. Within this many points of the best candidate, the stronger plan link wins; farther behind it does
// not. Scores swing 20+ points between cards, so 3 means "close". With no center (centerWeight 0 on
// every card) the pick is exactly the highest score, first of equals, as before.
const ROLE_PLAN_TIE_MARGIN = 3;

// How well a card does a support job as its main job (ramp, draw, removal, wipe), for choosing among support
// cards that have no tie to the plan. Their scores tie (the fallback score has no term for the job), and the
// tie went to whatever was most played: a creature that only touches the role beat a mana rock. A card that is
// not a creature, costs little, and (for ramp) makes mana or fetches a land does the job best. 0 when unknown.
function supportRoleFit(source, role) {
  if (!source) return 0;
  const type = String(source.type || source.rawType || "").toLowerCase();
  const text = String(source.text || source.rawText || "").toLowerCase();
  const cmc = Number(source.cmc) || 0;
  let fit = type.includes("creature") ? 0 : 4;
  fit -= Math.max(0, cmc - (role === "wipe" ? 5 : 3)) * 1.5;
  if (role === "ramp" && (/add \{|adds? (?:one|two|three|an additional)/.test(text) || /search your library for (?:a|up to \w+) (?:basic )?land/.test(text))) fit += 3;
  return fit;
}

// entries: [{ card, adjusted }]. Returns the card to take for the role, or null.
// Support roles filled by plan cards (2026-11-25). Players fill ramp, draw and removal with cards that also serve the
// plan: on six builder-vs-YouTube pairs the role counts were alike, but the YouTube lists' role cards were creatures
// far more often (Doran 17 of 23 against the builder's 8 of 24). A role candidate that is on the plan (a theme card or
// one linked to the commander's center) gets this much on top, and both pools compete on one scale.
// Lands are the reliable mana (user, 2026-11-25): removal rarely targets a land, while mana creatures and rocks die to
// wipes and artifact removal. Ramp that puts a land onto the battlefield leaves a land behind, so it ranks above other
// ramp by LAND_RAMP_BONUS, and a deck whose pool holds fewer than LAND_RAMP_MIN such cards plays LAND_RAMP_SHORT_EXTRA
// more lands (up to LAND_COUNT_MAX).
const LAND_RAMP_BONUS = 8;
const LAND_RAMP_MIN = 5;
const LAND_RAMP_SHORT_EXTRA = 2;
const LAND_COUNT_MAX = 40;
const LAND_CURVE_STEP_1 = 3.0;
const LAND_CURVE_STEP_2 = 3.4;
// Landfall needs more lands than normal (user, 2026-11-25): each land is a plan card, not only mana. EDHREC average
// decks agree: twelve landfall commanders run 37-40 lands (mean 39), twelve others 30-36 (mean 35). A deck whose
// commander triggers on lands entering, or whose plan is landfall / lands matter, plays LANDFALL_EXTRA more, up to
// LANDFALL_LAND_MAX (our 38 floor sits 3 over EDHREC's normal; 39 + 3 = 42).
const LANDFALL_EXTRA = 2;
const LANDFALL_LAND_MAX = 42;
function isLandfallPlan(modePrefs) {
  const events = (modePrefs && modePrefs.engineNeeds && modePrefs.engineNeeds.events) || [];
  if (events.some((e) => e && e.event === "landfall")) return true;
  return ((modePrefs && modePrefs.focusedThemeSignals) || []).some((t) => t === "landfall" || t === "lands matter" || t === "lands");
}
function isLandRamp(card) {
  const text = getCardText(card);
  return /onto the battlefield/.test(text)
    && /search your library for [^.]*\b(?:lands?|forests?|plains|islands?|swamps?|mountains?|deserts?)\b[^.]*onto the battlefield|put (?:a|up to (?:one|two)|that|those) (?:basic )?land cards? [^.]*onto the battlefield|put (?:it|them|that card|those cards) onto the battlefield[^.]*\bif (?:it's|they're) a land/.test(text);
}

const PLAN_ROLE_OVERFLOW = 4;
const PLAN_ROLE_OVERFLOW_LINK = 6;
const PLAN_ROLE_BONUS = 12;
// Plan-curve support readers (experiment). Ramp: a land onto the battlefield is the best ramp (it stays); a tap
// ability counts the mana it nets (Sol Ring 2, a Signet 1); a land to hand only fixes; Treasure and attack mana are one-shot.
function pcRampQuality(card) {
  const text = getCardText(card).replace(/\([^)]*\)/g, " ");
  if (/search your library for (?:up to two|two)[^.]*lands?[^.]*onto the battlefield/.test(text)) return 4;
  if (/search your library for [^.]*\blands?\b[^.]*onto the battlefield|put (?:a|up to one) (?:basic )?land card[^.]*onto the battlefield/.test(text)) return 3;
  const tap = text.split("\n").find((line) => /^(?:\{[^}]+\}, )?\{t\}[^:]*: add /.test(line));
  if (tap) {
    const add = tap.slice(tap.indexOf(": add ") + 6).split(".")[0];
    const produced = Math.max(...add.split(/ or |, /).map((alt) => (alt.match(/\{[wubrgc]\}/g) || []).length + (/one mana/.test(alt) ? 1 : 0) + (/two mana/.test(alt) ? 2 : 0)));
    const paid = (tap.slice(0, tap.indexOf("{t}")).match(/\{\d+\}/g) || []).reduce((n, sym) => n + Number(sym.slice(1, -1)), 0);
    return Math.max(0, Math.min(4, (produced - paid) * 1.5));
  }
  if (/search your library for [^.]*\blands?\b[^.]*into your hand/.test(text)) return 1;
  return 0;
}
// Draw: "whenever you draw" is a payoff, not a draw.
// Impulse draw: exile the top card(s) and play them for a while. Red's main way to refill (Seth 2026-12-01: red and white
// are not great at draw), invisible to a reader that looks for the word "draw".
const PC_IMPULSE = /exile the top (?:card|\w+ cards) of your library[^.]*\.(?:[^.]*\.)?[^.]*\byou may (?:play|cast) (?:it|them|that card|those cards|cards exiled)/;
function pcIsImpulse(card) {
  return PC_IMPULSE.test(getCardText(card));
}
function pcDrawQuality(card) {
  if (pcIsImpulse(card)) return /\b(?:whenever|at the beginning of)\b[^.]*\.?[^.]*exile the top/.test(getCardText(card)) ? 3 : 2;
  const text = getCardText(card).replace(/(?:whenever|if) you(?: would)? draw (?:a|your \w+) card/g, " ");
  if (!/\bdraws? /.test(text)) return 0;
  return DRAW_QUALITY[drawKind({ ...card, text, oracle_text: text })] || 0;
}

function isPlanCard(card) {
  return Boolean(card && (card.themeMatch || card.planTagged || Number(card.centerWeight || 0) >= CENTER_LINK_KEEP));
}

function pickRoleCandidate(entries) {
  if (!entries.length) return null;
  const top = Math.max(...entries.map((e) => e.adjusted));
  let best = null;
  for (const entry of entries) {
    if (entry.adjusted < top - ROLE_PLAN_TIE_MARGIN) continue;
    if (!best) { best = entry; continue; }
    const link = Number(entry.card.centerWeight || 0);
    const bestLink = Number(best.card.centerWeight || 0);
    if (link > bestLink || (link === bestLink && entry.adjusted > best.adjusted)) best = entry;
  }
  return best.card;
}

// Fun slots: cards the player names because they like them (a favourite that
// "looks interesting"), kept out of every synergy and score floor. Commander is
// casual, so a few flavour picks can matter more than the last point of synergy
// (spec: 2026-10-13-plan-first-prototyping.md, requirement 6).
const FUN_PICK_MAX = 5;

// The named cards that can actually go in this deck: owned, nonland, legal in
// the commander's colors, not the commander, no repeats, capped at FUN_PICK_MAX.
// Returns candidate objects shaped like the fallback pool's.
function pickFunCards(names, allOwnedCardData, collectionData, commanderColors, commanderKeys, isTribalDeck = false) {
  const picks = [];
  const seen = new Set();
  for (const raw of names || []) {
    if (picks.length >= FUN_PICK_MAX) break;
    const name = String(raw || "").trim();
    if (!name) continue;
    const key = normalizeCardName(name);
    if (seen.has(key) || commanderKeys.has(key)) continue;
    seen.add(key);

    const card = allOwnedCardData.get(key) || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(name)));
    if (!card || !hasOwnedCard(collectionData, card.name)) continue;
    if (getCardType(card).includes("land")) continue;
    if (!legalForCommander(card.colors, commanderColors, card) || deadForColors(card, commanderColors)) continue;

    picks.push({
      name: card.name,
      role: detectRole(card, isTribalDeck),
      manaCost: card.manaCost,
      score: 0,
      type: getCardType(card),
      cmc: card.cmc,
      curveCmc: card.cmc,
      colors: card.colors,
      fun: true
    });
  }
  return picks;
}

function pickCheapThemeSeeds(pool, curvePlan, usedNames, commanderKeys) {
  const picks = [];
  const claimedKeys = new Set();

  for (const [bandKey, limit] of Object.entries(THEME_SEED_BAND_LIMITS)) {
    const band = Number(bandKey);
    let claimed = 0;

    for (const card of pool) {
      if (claimed >= limit) break;

      const key = normalizeCardName(card.name);
      if (usedNames.has(key) || commanderKeys.has(key) || claimedKeys.has(key)) continue;
      if (getCmcBand(curveCmcOf(card)) !== band) continue;
      if (!curveHasRoom(curvePlan, curveCmcOf(card), card)) continue;

      picks.push(card);
      claimedKeys.add(key);
      claimed += 1;
    }
  }

  return picks;
}

// Scryfall's popularity rank (edhrec_rank, 1 is the most played), the same tie-break the bottom-up builder
// uses (popularityRank in archetypes.js, not called here so this file keeps its own load order). A card without
// one -- a test fixture, a very new card -- ranks last.
const UNRANKED_POPULARITY = 1e9;
function popularityOf(card) {
  const rank = card && card.raw ? Number(card.raw.edhrec_rank) : NaN;
  return Number.isFinite(rank) && rank > 0 ? rank : UNRANKED_POPULARITY;
}

// The curve term scoreCard and scoreFallbackCard give a card by mana value (scoring.js).
function curveTermOf(cmc) {
  return getCurveTerm(cmc);
}

function getFallbackSource(card) {
  return isThemeFallback(card) ? "fallback-theme" : "fallback-generic";
}

// Same contract as pickBestCardForBucket, but the ranking has to be re-decided
// on every call: the penalty depends on what the deck already holds, so a
// pre-sorted pool cannot answer it.
function pickBestFallbackCard(pool, usedNames, commanderKeys, bucket, curvePlan, redundancyCounts, accept = null) {
  let best = null;
  let bestScore = -Infinity;

  for (const card of pool) {
    const key = normalizeCardName(card.name);
    if (usedNames.has(key) || commanderKeys.has(key)) continue;
    if (getDeckTypeBucket(card.type || card.type_line || "") !== bucket) continue;
    if (accept && !accept(card)) continue;

    const adjusted = Number(card.score || 0) - getRedundancyPenalty(card.redundancyKeys, redundancyCounts)
      - curveCost(curvePlan, curveCmcOf(card), card);
    if (adjusted > bestScore) {
      best = card;
      bestScore = adjusted;
    }
  }

  return best;
}

function buildDeckFromScoredPool(
  scoredNonlands,
  commanderColors,
  collectionData,
  allOwnedCardData,
  commanderThemes,
  commanderName,
  modePrefs,
  edhrecTypeAverages = null,
  edhrecRoleTargets = null,
  edhrecCards = [],
  options = {}
) {
  const deck = [];
  const usedNames = new Set();

  // A deck may have two commanders (partner, Background, Doctor's companion).
  // Both must be excluded from the 98, under their full name and their front
  // face, since Scryfall reports two-faced cards as "Front // Back".
  const commanderNames = Array.isArray(options.commanderNames) && options.commanderNames.length
    ? options.commanderNames
    : [commanderName];
  const commanderKeys = new Set();
  for (const name of commanderNames) {
    if (!name) continue;
    commanderKeys.add(normalizeCardName(name));
    commanderKeys.add(normalizeCardName(getPrimaryCardName(name)));
  }

  // Cards besides the commanders: 99 alone, 98 for a pair.
  const deckSize = Number(options.deckSize) || 99;

  // Owned cards that serve one of this commander's themes, mapped to the rank
  // of the best theme they serve and how many they serve. Resolved before the
  // build because finding them can require a network lookup.
  const themeCardNames = options.themeCardNames instanceof Map ? options.themeCardNames : new Map();

  const strategyProfile = getCommanderStrategyProfile(commanderName, commanderThemes, commanderColors);
  const isTribalDeck = isActiveBuildTribal(strategyProfile, modePrefs);

  // The traits this deck is built to repeat, which the backfill must not be
  // charged for pursuing -- a Dragon tribal deck wants its tenth Dragon as much
  // as its first.
  //
  // Only the headline tribe counts. EDHREC lists themes by how many decks play
  // them, so the first is what the deck is about: Rivaz of the Claw leads with
  // "dragons" and turns 35 owned dragons into 25 in the deck, while Krydle of
  // Baldur's Gate leads with "mill" and is merely itself a Rogue -- there,
  // seven more Rogues is seven copies of the same card, none of which do
  // anything. Exempting every tribe named anywhere in the themes brought that
  // straight back.
  //
  // A tribe reaches the trait list under two names, "dragon" from the type line
  // and "dragon tribal" from detectCardTags, and exempting one leaves the other
  // charging full price.
  const planTraits = new Set();
  if (strategyProfile.wantsTribal) {
    for (const alias of getCommanderTribalThemes((commanderThemes || []).slice(0, 1))) {
      planTraits.add(alias);
      planTraits.add(alias.replace(" tribal", ""));
    }
  }

  const edhrecCardLookup = new Map(
    (Array.isArray(edhrecCards) ? edhrecCards : []).map((entry) => [normalizeCardName(entry.name), entry])
  );

  const roleTargets = applyCurveFirstRoleTargets(normalizeRoleTargets(edhrecRoleTargets), modePrefs);

  // Curve First only: a commander that discounts a card type (Kaza, Roil
  // Chaser's instants and sorceries) makes those cards cheaper than printed
  // for curve purposes, so the band caps file them under the effective cost.
  const costReduction = modePrefs.curveFirst ? getCommanderCostReduction(options.commanderTexts) : null;
  if (costReduction) {
    for (const entry of scoredNonlands) {
      const source = allOwnedCardData.get(normalizeCardName(entry.name));
      entry.curveCmc = getEffectiveCurveCmc(entry, source, costReduction);
    }
  }

  const themeFallbackPool = [];
  const genericFallbackPool = [];
  // Plan-curve experiment: off-plan cards (fitTier 2) still compete for the support package.
  const PC = Boolean(options.planCurve || modePrefs.machineBuild || (typeof window !== "undefined" && window.BTB_PLAN_CURVE)) && !modePrefs.minimalBuild;
  const offPlanSupportPool = [];
  const excludeNames = new Set([...(options.exclude || []), ...((typeof window !== "undefined" && window.BTB_EXCLUDE) || [])].map((n) => normalizeCardName(n)));
  if (excludeNames.size) for (let k = scoredNonlands.length - 1; k >= 0; k--) if (excludeNames.has(normalizeCardName(scoredNonlands[k].name))) scoredNonlands.splice(k, 1);
  const collectionEntries = getCollectionEntries(collectionData);
  for (const entry of collectionEntries) {
    const normalizedName = entry.normalizedName;
    if (commanderKeys.has(normalizedName) || excludeNames.has(normalizedName)) continue;

    const card = allOwnedCardData.get(normalizedName);
    if (!card) continue;
    if (getCardType(card).includes("land")) continue;
    if (!legalForCommander(card.colors, commanderColors, card) || deadForColors(card, commanderColors)) continue;

    const fit = classifyBackfillModeFit(card, modePrefs, isTribalDeck);
    if (fit.tier >= 2) {
      if (PC) {
        const roles = getRoleContributions(card, isTribalDeck);
        if (roles.length) offPlanSupportPool.push({
          name: card.name, role: detectRole(card, isTribalDeck), manaCost: card.manaCost,
          score: scoreFallbackCard(card, commanderThemes, strategyProfile, commanderColors, modePrefs) - 10,
          type: getCardType(card), cmc: card.cmc, curveCmc: card.cmc, colors: card.colors, modeFitTier: fit.tier,
          themeMatch: null, popularity: popularityOf(card), redundancyKeys: getCardRedundancyKeys(card, planTraits), roles
        });
      }
      continue;
    }
    const modeFitAdjustment = fit.tier === 0 ? 12 : -10;

    const themeMatch = themeCardNames.get(normalizedName) || null;

    // When a theme is focused, filter to cards matching that specific theme.
    // fit.tier === 0 is exactly cardMatchesThemeFocus (classifyBackfillModeFit
    // computed it above) -- checking tribal types only here missed every
    // non-tribal focused theme (Vehicles, Spellslinger, Aristocrats, ...),
    // silently routing real matches into the generic tier instead.
    const matchesFocusedTheme = !modePrefs.themeFocus || fit.tier === 0;

    const candidate = {
      name: card.name,
      role: detectRole(card, isTribalDeck),
      manaCost: card.manaCost,
      score: scoreFallbackCard(card, commanderThemes, strategyProfile, commanderColors, modePrefs)
        + modeFitAdjustment
        + getThemeFitBonus(themeMatch),
      type: getCardType(card),
      cmc: card.cmc,
      curveCmc: getEffectiveCurveCmc({ cmc: card.cmc, type: getCardType(card) }, card, costReduction),
      colors: card.colors,
      modeFitTier: fit.tier,
      themeMatch,
      popularity: popularityOf(card),
      // Precomputed: the pickers read these once per candidate per slot.
      redundancyKeys: getCardRedundancyKeys(card, planTraits),
      roles: getRoleContributions(card, isTribalDeck)
    };

    if (themeMatch && matchesFocusedTheme) themeFallbackPool.push(candidate);
    else genericFallbackPool.push(candidate);
  }

  // One scale for both pools (2026-11-25): an EDHREC candidate is scored the way a collection card is, plus what
  // EDHREC knows about it (getEdhrecEvidenceScore). Before, the same on-theme card scored about 20 points higher from
  // the collection than from EDHREC, so the per-source floors and every EDHREC-versus-collection choice compared two
  // scales: Fynn's cheap EDHREC deathtouch creatures lost their slots to 4-6 mana collection ones.
  // A card whose own tags name one of the commander's themes (Rampant Growth's "lands" for a landfall commander) is a
  // plan card for the role picker even when no theme list named it.
  const planSignals = buildThemeSignalSet(commanderThemes);
  const isPlanTagged = (card) => detectCardTags(card).some((tag) => planSignals.has(normalizeThemeName(tag)));
  for (const pool of [themeFallbackPool, genericFallbackPool]) {
    for (const candidate of pool) {
      const owned = allOwnedCardData.get(normalizeCardName(candidate.name));
      candidate.planTagged = Boolean(owned && isPlanTagged(owned));
    }
  }
  if (options.unifiedScores !== false) {
    for (const entry of scoredNonlands) {
      const key = normalizeCardName(entry.name);
      const card = allOwnedCardData.get(key);
      if (!card) continue;
      const fit = classifyBackfillModeFit(card, modePrefs, isTribalDeck);
      entry.themeMatch = themeCardNames.get(key) || null;
      entry.planTagged = isPlanTagged(card);
      entry.score = scoreFallbackCard(card, commanderThemes, strategyProfile, commanderColors, modePrefs)
        + (fit.tier === 0 ? 12 : -10)
        + getThemeFitBonus(themeCardNames.get(key) || null)
        + getEdhrecEvidenceScore(edhrecCardLookup.get(key), modePrefs);
    }
  }

  // Asked in order, so a generic card is only ever reached once the on-theme
  // tier has nothing left that fits the slot.
  const fallbackTiers = [themeFallbackPool, genericFallbackPool];

  // A card that links strongly into the commander's center (engines.js getCenterLinks) is a plan card: it
  // does not wait on the curve band's cap (type-plan.js curveHasRoom reads centerWeight).
  for (const pool of [scoredNonlands, themeFallbackPool, genericFallbackPool]) {
    for (const candidate of pool) {
      const owned = allOwnedCardData.get(normalizeCardName(candidate.name));
      candidate.centerWeight = owned ? getCenterBonus(owned, modePrefs.engineNeeds) : 0;
      candidate.engineWeight = owned ? getEngineBonus(owned, modePrefs.engineNeeds) : 0;
      // A payload the commander returns from the graveyard (Greasefang's vehicles) is put onto the battlefield, not
      // cast, so its printed cost takes no curve slot. With the curve a soft cost (curveCost), a 7-mana vehicle
      // otherwise lost every slot to cheaper cards; the hard caps had only kept them by accident.
      candidate.cheatedIn = Boolean(owned && modePrefs.engineNeeds && modePrefs.engineNeeds.returnsFromGraveyard
        && getEngineClassDetails(owned, modePrefs.engineNeeds).some((d) => d.cls === "payload"));
      // Its cost is never paid, so it gets the best curve term the scorers give (the cheapest band) instead of its own.
      if (candidate.cheatedIn) candidate.score = Number(candidate.score || 0) + (curveTermOf(0) - curveTermOf(Number(candidate.cmc) || 0));
    }
  }
  // With no EDHREC page this pool is the whole collection and thousands of cards tie, so the tie-break matters
  // here as much as in the fallback tiers below (a candidate without a popularity ranks last, as before).
  scoredNonlands.sort((a, b) => b.score - a.score
    || (a.popularity ?? UNRANKED_POPULARITY) - (b.popularity ?? UNRANKED_POPULARITY));
  // The fallback score has no term for what a card does beyond its role tag and mana value, so whole groups
  // of cards tie (on Callaphe 118 blue instants scored alike, and in the 13 sample builds 22 of 25 generic
  // picks and 18% of theme-fallback picks were decided by a tie). Every picker keeps the first of equal scores,
  // so the order here is the tie-break: the more played card first (the collection's order only when the rank also ties).
  for (const tier of fallbackTiers) {
    tier.sort((a, b) => b.score - a.score || a.popularity - b.popularity);
  }

  const recommendedLandCount = recommendLandCount(commanderColors);
  const combinedPool = [...themeFallbackPool, ...genericFallbackPool];
  const pipEstimate = estimateLandCount(combinedPool, commanderColors, roleTargets, modePrefs) || recommendedLandCount;
  let targetLandCount = resolveLandCount(pipEstimate, edhrecTypeAverages);
  const targetNonlandCount = deckSize - targetLandCount;

  const plan = buildRoleTargetPlan(edhrecTypeAverages, strategyProfile, targetLandCount, roleTargets, commanderThemes, deckSize, modePrefs);
  const typePlan = { landCount: plan.landCount, nonlandCount: plan.nonlandCount, buckets: plan.typeBuckets };
  const vehicleCeiling = planPayloadVehicles(typePlan.buckets.Creature, modePrefs.engineNeeds, typePlan.buckets.Artifact);
  const vehiclePools = [scoredNonlands, themeFallbackPool, genericFallbackPool];
  let vehiclesPicked = 0;
  if (commanderCostScalesWithCreaturePower(options.commanderTexts)) dropSpareVehicles(vehiclePools);

  // Curve First derives its shares from the land-drop odds instead (its ramp
  // cap is already baked into that shape, so only the strategy nudge applies).
  const curveShares = modePrefs.curveFirst
    ? adjustCurveShares(buildLandDropCurveShares(targetLandCount, deckSize), {}, strategyProfile)
    : adjustCurveShares(DEFAULT_CURVE_SHARES, roleTargets, strategyProfile);
  const curvePlan = buildCurvePlan(targetNonlandCount, curveShares);

  // Support overhead (collection fallback only): ramp, draw, removal and wipes are a must-have, so they are
  // a fixed overhead and do not use up the plan's slots. A support card with no tie to the plan is marked
  // `supportOnly`; it is left out of the curve bands and the type counts, and the plan's type targets and
  // curve caps are scaled to the slots left after the support package.
  const supportOverhead = Boolean(options.supportOverhead) && !modePrefs.minimalBuild;
  if (supportOverhead) {
    const supportTotal = ["ramp", "draw", "removal", "wipe"].reduce((sum, role) => sum + (plan.roleBuckets[role]?.target || 0), 0);
    const planFraction = Math.max(0.2, (targetNonlandCount - Math.min(supportTotal, targetNonlandCount * 0.8)) / targetNonlandCount);
    for (const [bucket, rule] of Object.entries(plan.typeBuckets || {})) {
      if (bucket === "Land" || !rule) continue;
      plan.typeBuckets[bucket] = { ...rule, target: Math.round((rule.target || 0) * planFraction), min: Math.round((rule.min || 0) * planFraction) };
    }
    for (const band of Object.keys(curvePlan.caps)) curvePlan.caps[band] = Math.max(1, Math.round(curvePlan.caps[band] * planFraction));
  }
  const planCards = () => (supportOverhead ? deck.filter((entry) => !entry.supportOnly) : deck);
  function releaseDeckPick(entry) {
    if (!entry || entry.supportOnly) return;
    if (!entry.cheatedIn) releaseCurvePick(curvePlan, curveCmcOf(entry));
  }

  // Traits of everything already drafted, EDHREC picks included -- a Rogue
  // taken from the EDHREC pool makes the next Rogue no less of a repeat.
  const redundancyCounts = new Map();

  function getRedundancySource(card) {
    return allOwnedCardData.get(normalizeCardName(card.name))
      || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(card.name)))
      || null;
  }

  function adjustRedundancy(card, delta) {
    const source = getRedundancySource(card);
    if (!source) return;

    for (const key of getCardRedundancyKeys(source, planTraits)) {
      const next = (redundancyCounts.get(key) || 0) + delta;
      if (next > 0) redundancyCounts.set(key, next);
      else redundancyCounts.delete(key);
    }
  }

  function addCard(card, source, supportOnly = false) {
    if (!card) return false;
    const key = normalizeCardName(card.name);
    if (usedNames.has(key) || commanderKeys.has(key)) return false;

    // Candidate objects (scoredNonlands, both fallback tiers) never carry
    // oracle text -- only name/type/cmc/colors/score -- so getRoleContributions
    // returns [] if called on one directly. Resolved here, once, against the
    // real collection record, and stashed on the deck entry as `roles`: this is
    // the only reliable way anything downstream (getSupportPackageCounts, and
    // through it bracket.js) can read "every job this card does" rather than
    // silently getting nothing back.
    const roles = getRoleContributions(getRedundancySource(card) || card, isTribalDeck);

    deck.push({ ...card, source, roles, supportOnly });
    usedNames.add(key);
    if (vehicleCeiling && isNoncreatureVehicle(card)) {
      vehiclesPicked += 1;
      if (vehiclesPicked >= vehicleCeiling) dropSpareVehicles(vehiclePools);
    }
    if (!supportOnly && !card.cheatedIn) recordCurvePick(curvePlan, curveCmcOf(card));
    adjustRedundancy(card, 1);
    return true;
  }

  // Phase -2: the player's fun picks go in first and are never evicted. Minimal
  // Build skips them along with everything else past the support package.
  if (!modePrefs.minimalBuild) {
    for (const card of pickFunCards(options.funPicks, allOwnedCardData, collectionData, commanderColors, commanderKeys, isTribalDeck)) {
      addCard(card, "fun-pick");
    }
  }

  // Plan-curve build (experiment, Seth 2026-12-01): plan cards fill the mana curve first, best score per slot; then the
  // support package (draw, removal, wipe, ramp -- draw and removal first) goes in outside the curve, cheaper preferred,
  // and never displaces a plan card. Replaces Phases -1 to 4 when on; Phase 5 and the mana base run as before.
  const PC_ROLE_ORDER = ["draw", "removal", "wipe", "ramp"];
  if (PC) {
    // A machine spends its hand fast; the friend decks rebuild from fuller hands after a wipe (goldfish wipe test 2026-12-01:
    // 4.1-5.2 cards in hand at the wipe against 3.1-3.9 for builder decks). Machine builds keep a larger draw share.
    const machineMode = typeof getMachineProfile === "function" && options.webLinks !== false;
    const PC_MACHINE_EXTRA_DRAW = 3;
    // A commander that pays per body (an anthem, "whenever you create a token", "attack with three or more") wants bodies
    // down early, and a go-wide curve is low enough to need little ramp (Seth: draw and removal over ramp; curve before
    // ramp). Three ramp slots go back to the plan. King Darien 2026-12-12: Machine Build ran ramp 6 against 3 and lost
    // 1-2 mana token makers 22 -> 16; goldfish engine triggers by turn 8 20.2 -> 15.1, anthem damage by turn 8 19.9 -> 14.8.
    const PC_PER_BODY_RAMP_CUT = 3;
    const perBody = machineMode && commanderNames.some((n) => {
      const c = allOwnedCardData.get(normalizeCardName(n)) || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(n)));
      return c && getMachineProfile(c).consumes.some((need) => need.event === "token" || (need.event === "attack" && need.filter.includes("least")) || (need.event === "enter" && need.filter.includes("creature")))
        || /\battack with (?:two|three|four|five) or more creatures\b|\bcreatures you control have total power\b/.test(getCardText(c));
    });
    // Ramp scales with what the deck has to reach (Seth: compensate with the curve; draw and removal over ramp): a 5-mana
    // commander in a 2.7-curve deck ran 9 rocks and land-fetch artifacts (Fumulus 2026-12-12). Cap: 2 + (commander mana value - 3),
    // at least 2; a deck with bigger needs still reaches its target through plan cards that make mana.
    const cmdCmc = Math.max(0, ...commanderNames.map((n) => Number((allOwnedCardData.get(normalizeCardName(n)) || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(n))) || {}).cmc) || 0));
    const PC_RAMP_CAP = Math.max(2, 2 + cmdCmc - 3);
    const roleTarget = (role) => {
      const base = Number(plan.roleBuckets[role]?.target || 0) + (machineMode && role === "draw" ? PC_MACHINE_EXTRA_DRAW : 0) - (perBody && role === "ramp" ? PC_PER_BODY_RAMP_CUT : 0);
      return Math.max(0, role === "ramp" && machineMode ? Math.min(base, PC_RAMP_CAP) : base);
    };
    const allPools = [scoredNonlands, themeFallbackPool, genericFallbackPool];
    const sourceOf = (card) => (scoredNonlands.includes(card) ? "edhrec" : offPlanSupportPool.includes(card) ? "support-offplan" : getFallbackSource(card));
    const rolesOf = (card) => {
      const src = getRedundancySource(card) || card;
      const roles = card.roles || getRoleContributions(src, isTribalDeck);
      return pcIsImpulse(src) && !roles.includes("draw") ? [...roles, "draw"] : roles;
    };
    const supportSlots = Math.min(Math.round(targetNonlandCount * 0.45), PC_ROLE_ORDER.reduce((sum, role) => sum + roleTarget(role), 0));
    const planSlots = Math.max(0, targetNonlandCount - deck.length - supportSlots);
    // The curve is shaped over the plan's slots only: support cards take no band.
    Object.assign(curvePlan.caps, buildCurvePlan(planSlots + deck.length, curveShares).caps);

    // 1. Plan cards fill the curve, best score per slot (a full band is a cost, not a wall).
    const planPool = allPools.flat().filter((card) => isPlanCard(card));
    // Creatures the deck still needs (EDHREC's creature share): a plan of spells alone left Ivy with nothing to target.
    // Soft: a noncreature card pays once the slots left are only enough for the creatures still needed.
    const creatureTarget = Math.round(Number(plan.typeBuckets?.Creature?.target || 0) * (planSlots + deck.length) / Math.max(1, targetNonlandCount));
    const isCreatureCard = (card) => /creature/.test(String(card.type || card.type_line || "").toLowerCase());
    // The web (Seth 2026-11-04, 2026-12-01: a deck is a well-oiled machine): a card is worth the links it adds to what the
    // deck already holds. A link is one card making what another needs (terms.js: makes / need clauses), weighted by how
    // rare the need is in the pool; a link with the commander counts double. (Replaced by machine.js event chains: terms.js
    // links counted shared types and ranked TMNT near the bottom; machine.js agrees with in-play goldfish links, 0.55.) Gains are kept per candidate and updated as
    // each card goes in, so feeders gather around engines and a second feeder is insurance, not a repeat.
    // Candidates: plan cards and every other owned card in the pools; the links decide, not the plan tags alone.
    const webOn = typeof getMachineProfile === "function" && options.webLinks !== false;
    const webPool = webOn ? allPools.flat() : planPool;
    let webGainOf = null, webAdd = null, webSrc = null, webFedOf = null, webRebuild = null, webOwnFed = null;
    if (webOn) {
      const src = (card) => getRedundancySource(card) || null;
      const cmdSources = commanderNames.map((n) => allOwnedCardData.get(normalizeCardName(n)) || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(n)))).filter(Boolean);
      const capped = (fed) => Math.min(fed, MACHINE_FEEDER_FULL) + Math.max(0, fed - MACHINE_FEEDER_FULL) * MACHINE_FEEDER_EXTRA;
      // The machine so far: its members and every consumer among them (the commanders' count double) with how much it is fed.
      const web = { members: [], consumers: [] };
      const addMember = (card, mult) => {
        for (const c of web.consumers) c.fed += machineFeeds(card, c.need);
        for (const need of getMachineProfile(card).consumes) {
          let fed = 0;
          for (const m of web.members) fed += machineFeeds(m, need);
          web.consumers.push({ need, fed, mult });
        }
        web.members.push(card);
      };
      for (const c of cmdSources) addMember(c, 2);
      for (const d of deck) { const ds = src(d); if (ds) addMember(ds, 1); }
      // What a card would add: feeding consumers already in (up to their cap), and its own needs fed by the members.
      webGainOf = (card) => {
        let g = 0;
        for (const c of web.consumers) { const fv = machineFeeds(card, c.need); if (fv) g += (capped(c.fed + fv) - capped(c.fed)) * c.need.weight * c.mult; }
        for (const need of getMachineProfile(card).consumes) { let fed = 0; for (const m of web.members) fed += machineFeeds(m, need); g += capped(fed) * need.weight; }
        return g;
      };
      webAdd = (added) => { const as = src(added); if (as) addMember(as, 1); };
      // only the links into the card's own triggers: how often its payoff (a draw engine's draw) is set off by the deck
      webFedOf = (card) => { let g = 0; for (const need of getMachineProfile(card).consumes) { let fed = 0; for (const m of web.members) fed += machineFeeds(m, need); g += capped(fed) * need.weight; } return g; };
      webSrc = src;
      webRebuild = () => {
        web.members = []; web.consumers = [];
        for (const c of cmdSources) addMember(c, 2);
        for (const d of deck) { const ds = src(d); if (ds) addMember(ds, 1); }
      };
      // dead text: machine.js machineOwnFed
      const known = machineKnownWords([...webPool.map(src), ...cmdSources]);
      webOwnFed = (card) => machineOwnFed(card, web.members, known);
    }
    // a plan card whose own triggers the finished deck sets off fewer times than this is dead text (step 4 below)
    const PC_DEAD_FED = MACHINE_DEAD_FED;
    const PC_DEAD_MAX = 10;
    const PC_WEB_OVER_CAP = 40;
    const WEB_LINK_WEIGHT = Number(options.webLinkWeight || (typeof window !== "undefined" && window.BTB_WEB_WEIGHT) || 6);
    let planned = 0;
    // skipDead: leave out cards whose own triggers or costs the deck barely sets off (the dead-text pass below)
    const pickPlanCard = (creatureShort, skipDead) => {
      let best = null;
      let bestScore = -Infinity;
      for (const card of webPool) {
        const key = normalizeCardName(card.name);
        if (usedNames.has(key) || commanderKeys.has(key)) continue;
        if (skipDead && webSrc(card) && webOwnFed(webSrc(card)) < PC_DEAD_FED) continue;
        const adjusted = Number(card.score || 0) - getRedundancyPenalty(card.redundancyKeys, redundancyCounts)
          // link gains run to 60+ points, so the usual 10-point over-cap cost let cheap feeders flood the low bands (machine
          // builds averaged 2.5-2.7 mana against 3.0-3.3 for the friend decks, and rebuilt small after a wipe)
          - (curveHasRoom(curvePlan, curveCmcOf(card), card) ? 0 : (webOn ? PC_WEB_OVER_CAP : CURVE_OVER_CAP_COST))
          - (creatureShort && !isCreatureCard(card) ? 25 : 0)
          + (webOn && webSrc(card) ? WEB_LINK_WEIGHT * webGainOf(webSrc(card)) : 0);
        if (adjusted > bestScore) { best = card; bestScore = adjusted; }
      }
      return best;
    };
    // Loop Build (loop-deck.js): one fill by shortage across the commander's loop and the support parts, in place of the
    // plan-then-support steps below; those steps and step 3 still top up whatever the loop fill leaves.
    // On by default since 2026-12-12 (goldfish on 10 held-out commanders: damage by turn 8 50.7 against 43.3 for the
    // previous builder and 42.8 for the original upstream app; quick duels 6/8 against 4/8). Off: options.loopBuild === false
    // or window.BTB_LOOP === false; the Machine Build toggle off still gives the role-and-type builder.
    const LOOP = webOn && typeof createLoopModel === "function" && options.loopBuild !== false && !(typeof window !== "undefined" && window.BTB_LOOP === false);
    if (LOOP) {
      const srcOf = (card) => getRedundancySource(card) || null;
      const cmdSrcs = commanderNames.map((n) => allOwnedCardData.get(normalizeCardName(n)) || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(n)))).filter(Boolean);
      const cmdCmc = Math.max(0, ...cmdSrcs.map((c) => Number(c.cmc) || 0));
      const model = createLoopModel(cmdSrcs, loopSupportParts(roleTarget, cmdCmc, creatureTarget, cmdSrcs));
      const infoCache = new Map();
      const infoOf = (card) => {
        if (infoCache.has(card)) return infoCache.get(card);
        const src = srcOf(card);
        const roles = rolesOf(card);
        let quality = null;
        if (src && typeof removalKind === "function") {
          // a role card's quality scales its share of the part (a loot is a weak draw, Doom Blade a full removal)
          const q = [];
          if (roles.includes("removal")) q.push(Math.max(REMOVAL_QUALITY[removalKind(src)] || 0, /\bsacrifices? (?:a|an|two)\b/.test(getCardText(src)) ? 2 : 0) / 3);
          if (roles.includes("draw")) q.push(pcDrawQuality(src) / DRAW_QUALITY.engine);
          if (roles.includes("ramp")) q.push(pcRampQuality(src) / 4);
          if (q.length) quality = Math.max(0.25, Math.max(...q));
        }
        const info = { roles, quality, creature: isCreatureCard(card) };
        infoCache.set(card, info);
        return info;
      };
      for (const d of deck) loopAddMember(model, srcOf(d), false, infoOf(d));
      const loopPool = [...allPools.flat(), ...offPlanSupportPool];
      // Repeated traits cost every candidate alike (2026-12-21): the keys come from the card itself, so an EDHREC pick (which
      // carries none) pays the same as a collection card, and the charge stops at LOOP_REDUNDANCY_CAP. Charged one way and
      // uncapped, it kept real draw and removal out of Madame Hydra (Archive Arbiter -9.2) while equipment from the page paid 0.
      // Kept rather than dropped: without it a sacrifice deck feeds its own outlets forever (Garna: dies fed 104 of 10).
      const loopKeys = new Map();
      const loopRedundancyOf = (card) => {
        if (!loopKeys.has(card)) { const src = srcOf(card); loopKeys.set(card, src ? getCardRedundancyKeys(src, planTraits) : card.redundancyKeys || []); }
        return Math.min(LOOP_REDUNDANCY_CAP, getRedundancyPenalty(loopKeys.get(card), redundancyCounts) / 10);
      };
      while (deck.length < targetNonlandCount) {
        let best = null, bestScore = -Infinity;
        for (const card of loopPool) {
          const key = normalizeCardName(card.name);
          if (usedNames.has(key) || commanderKeys.has(key)) continue;
          const s = loopGain(model, srcOf(card), infoOf(card))
            + Math.max(Number(card.score || 0) / LOOP_SCORE_DIV, typeof loopCommanderScore === "function" ? loopCommanderScore(model, srcOf(card)) : -Infinity)
            - loopRedundancyOf(card)
            - (curveHasRoom(curvePlan, curveCmcOf(card), card) ? 0 : LOOP_OVER_CAP);
          if (s > bestScore) { best = card; bestScore = s; }
        }
        if (!best || !addCard(best, sourceOf(best))) break;
        loopAddMember(model, srcOf(best), false, infoOf(best));
        webAdd(best);
        if (typeof window !== "undefined" && window.__btbTrace) window.__btbTrace.push({ name: best.name, phase: "loop", score: +bestScore.toFixed(2) });
      }
      if (typeof window !== "undefined") window.__btbLoopReport = loopReport(model);
      planned = planSlots;
    }
    while (planned < planSlots) {
      const creatureShort = Math.max(0, creatureTarget - deck.filter(isCreatureCard).length) >= planSlots - planned;
      const best = pickPlanCard(creatureShort, false);
      if (!best || !addCard(best, sourceOf(best))) break;
      if (webOn) webAdd(best);
      if (typeof window !== "undefined" && window.__btbTrace) window.__btbTrace.push({ name: best.name, phase: "pc-plan", score: webOn && webSrc(best) ? webGainOf(webSrc(best)) : 0 });
      planned += 1;
    }

    // 2. Support package outside the curve: the role furthest under target, draw and removal first on ties.
    const exhausted = new Set();
    while (deck.length < targetNonlandCount) {
      const counts = getDeckRoleCounts();
      let role = null;
      let gap = 0;
      for (const r of PC_ROLE_ORDER) {
        if (exhausted.has(r)) continue;
        const g = roleTarget(r) - counts[r];
        if (g > gap) { role = r; gap = g; }
      }
      if (!role) break;
      let best = null;
      let bestScore = -Infinity;
      for (const card of [...allPools.flat(), ...offPlanSupportPool]) {
        const key = normalizeCardName(card.name);
        if (usedNames.has(key) || commanderKeys.has(key)) continue;
        if (!rolesOf(card).includes(role)) continue;
        const source = getRedundancySource(card);
        // How well it does the job (archetypes.js readers): the role tags are loose (a one-shot Treasure is "ramp",
        // a loot is "draw"), so without this Shiny Impetus took ramp slots over Sol Ring.
        let quality = 0;
        if (source && typeof removalKind === "function") {
          if (role === "removal") quality = REMOVAL_QUALITY[removalKind(source)] || 0;
          else if (role === "draw") {
            quality = pcDrawQuality(source);
            // a draw engine is only as good as what sets it off in this deck: full engine value once the machine reader
            // finds about six feeders, a cantrip's worth with none (Triton Fortune Hunter's heroic, Tanufel Rimespeaker's
            // 4-drops in a 2.8-curve deck: picked as engines, they drew under once a game in pods)
            if (webOn && quality === DRAW_QUALITY.engine && !pcIsImpulse(source)) quality = DRAW_QUALITY.cantrip + (DRAW_QUALITY.engine - DRAW_QUALITY.cantrip) * Math.min(1, webFedOf(source) / 6);
          }
          else if (role === "ramp") quality = pcRampQuality(source);
          else quality = 2;
        }
        // an X spell lists mana value 1 or 2 but needs X of 3-4 to answer a threat
        const xCost = source && role === "removal" && /\{x\}/i.test(String(card.manaCost || source.manaCost || (source.raw && source.raw.mana_cost) || source.mana_cost || "")) ? 3 : 0;
        // sacrificing a creature or discarding a card to cast it is about two mana more (Bone Shards, Eaten Alive)
        const extraCost = source && role === "removal" && /as an additional cost to cast this spell, [^.]*\b(?:sacrifice|discard|pay \{\d)/.test(getCardText(source)) ? 2 : 0;
        // removal on an activated ability costs its activation too (Lunatic Pandora {6}, Barrels of Blasting Jelly {5})
        // (every mana symbol of the activation, plus two for a discard: Sinister Concoction)
        const actCosts = source && role === "removal" ? [...getCardText(source).matchAll(/(?:^|\n)([^:\n]*\{[^:\n]*):[^\n]*\b(?:destroy target|exile target|deals? \d+ damage to target)/g)].map((m) =>
          [...m[1].matchAll(/\{([^}]+)\}/g)].reduce((n, x) => n + (/^\d+$/.test(x[1]) ? Number(x[1]) : /^[wubrgc]$/i.test(x[1]) ? 1 : 0), 0) + (/discard/.test(m[1]) ? 2 : 0)) : [];
        const actCost = actCosts.length ? Math.min(...actCosts) : 0;
        // an artifact or enchantment answer is as strong as creature removal (Seth 2026-11-05), but a deck needs creature
        // answers too: past two of them, the next one counts half
        if (role === "removal" && source && typeof removalKind === "function" && removalKind(source) === "permanent"
          && deck.filter((d) => { const ds = getRedundancySource(d); return ds && removalKind(ds) === "permanent"; }).length >= 2) quality *= 0.5;
        let adjusted = quality * 4 + supportRoleFit(source, role) - ((Number(card.cmc) || 0) + xCost + extraCost + actCost) * 1.5 + Number(card.score || 0) / 40;
        if (isPlanCard(card)) adjusted += 1;
        // removal at instant speed answers an attacker or a fresh engine on another player's turn; the hand-built Evelyn
        // (12/48 in pods) ran instant removal, the machine build (1/48) sorceries and auras
        if (role === "removal" && source && (/instant/.test(String(getCardType(source)).toLowerCase()) || /^flash\b|\nflash\b/.test(getCardText(source)))) adjusted += 3;
        // Draw that the deck's own machine sets off (an attack or token trigger that draws) refills the hand while the
        // engine runs, the TMNT and Picard pattern; standalone draw does not grow with the deck.
        if (role === "draw" && webOn && source) adjusted += Math.min(12, webGainOf(source)) * 1.5;
        // removal that also feeds the machine (an edict for a commander that reads any player's sacrifice) is two jobs in one slot
        if (role === "removal" && webOn && source) adjusted += Math.min(12, webGainOf(source)) * 1.5;
        if (role === "ramp" && source && isLandRamp(source)) adjusted += 3;
        if (adjusted > bestScore) { best = card; bestScore = adjusted; }
      }
      if (!best) { exhausted.add(role); continue; }
      addCard(best, sourceOf(best), true);
      if (typeof window !== "undefined" && window.__btbTrace) window.__btbTrace.push({ name: best.name, phase: "pc-support-" + role });
    }

    // 3. Slots left (plan pool dry, roles full): best card left, plan cards first, curve as a cost. With the machine reader,
    // a card whose own triggers or costs the deck does not set off is skipped (this step took Crackling Perimeter with no
    // Gates and Lightning Rift with no cycling for Dathon).
    if (webOn) webRebuild();
    for (const pool of [planPool, allPools.flat()]) {
      while (deck.length < targetNonlandCount) {
        let best = null;
        let bestScore = -Infinity;
        for (const card of pool) {
          const key = normalizeCardName(card.name);
          if (usedNames.has(key) || commanderKeys.has(key)) continue;
          if (webOn && webSrc(card) && webOwnFed(webSrc(card)) < PC_DEAD_FED) continue;
          const adjusted = Number(card.score || 0) - getRedundancyPenalty(card.redundancyKeys, redundancyCounts)
            - curveCost(curvePlan, curveCmcOf(card), card);
          if (adjusted > bestScore) { best = card; bestScore = adjusted; }
        }
        if (!best || !addCard(best, sourceOf(best))) break;
        if (webOn) webAdd(best);
        if (typeof window !== "undefined" && window.__btbTrace) window.__btbTrace.push({ name: best.name, phase: "pc-rest" });
      }
    }

    // 4. Dead text (Seth 2026-12-04, Dathon: Crackling Perimeter with no Gates, Lightning Rift with no cycling): links INTO
    // a card were counted while the deck was still filling, so a payoff could go in on feeders that never came. A plan card
    // whose own triggers or costs the finished deck sets off fewer than PC_DEAD_FED times is swapped for the best card whose
    // text works here, the weakest-fed first. A card with no trigger of its own (removal, a plain enchantment for an
    // enchantment commander) is never dead.
    if (webOn) {
      for (let swaps = 0; swaps < PC_DEAD_MAX; swaps += 1) {
        let victim = -1;
        let low = PC_DEAD_FED;
        deck.forEach((d, i) => {
          if (d.source === "fun-pick" || d.supportOnly || !webSrc(d)) return;
          const fed = webOwnFed(webSrc(d));
          if (fed < low) { low = fed; victim = i; }
        });
        if (victim < 0) break;
        const gone = deck[victim];
        releaseDeckPick(gone);
        adjustRedundancy(gone, -1);
        deck.splice(victim, 1);
        webRebuild();
        // the name stays in usedNames: the refill must not take the dead card again
        const creatureShort = Math.max(0, creatureTarget - deck.filter(isCreatureCard).length) >= 1;
        const best = pickPlanCard(creatureShort, true);
        if (typeof window !== "undefined" && window.__btbTrace) window.__btbTrace.push({ name: gone.name, phase: "pc-dead-out", score: low });
        if (!best || !addCard(best, sourceOf(best))) continue;
        webAdd(best);
        if (typeof window !== "undefined" && window.__btbTrace) window.__btbTrace.push({ name: best.name, phase: "pc-dead-in" });
      }
    }
  }

  // Phase -1: seed a few cheap theme-payoff cards before Phase 0 can spend
  // the whole low end of the curve on generic support cards (see
  // pickCheapThemeSeeds above).
  if (!PC) for (const card of pickCheapThemeSeeds(themeFallbackPool, curvePlan, usedNames, commanderKeys)) {
    addCard(card, getFallbackSource(card));
  }

  // Phase 0: fill the support package (ramp, draw, removal, wipe) first.
  // Support roles are the hard constraint; type buckets are a soft diversity
  // floor layered on top, not a competing quota.
  const supportRoles = ["ramp", "draw", "removal", "wipe"];
  const exhaustedRoles = new Set();

  // Counted by contribution, not by primary role: a removal spell that draws is
  // filed as draw, and asking for removal anyway would double up.
  function getDeckRoleCounts() {
    const counts = { ramp: 0, draw: 0, removal: 0, wipe: 0 };

    for (const card of deck) {
      const source = getRedundancySource(card);
      if (!source) continue;
      for (const role of getRoleContributions(source, isTribalDeck)) counts[role] += 1;
    }

    return counts;
  }

  // A support hole is still worse than a bump in the curve, so being over a
  // band's cap never excludes a card outright -- bestIgnoringCurve stays
  // available if nothing in-budget can fill the role. But preferring an
  // over-cap card by score alone (a flat penalty) let EDHREC-pool scores,
  // which can swing 20+ points on role/popularity/theme terms, blow straight
  // through a band's cap during this phase even though it fills the bulk of
  // the deck's slots -- the same prefer-in-budget-else-fallback split Phase 1's
  // pickBestCardForBucket used to use. (2026-11-25: the other pickers now charge curveCost instead, on one score
  // scale; this phase keeps the split until the support-role phase is reworked.)
  // A support card with no tie to the plan (see supportOverhead above).
  function isSupportOnly(card) {
    return supportOverhead && !isThemeFallback(card) && Number(card.centerWeight || 0) < CENTER_LINK_KEEP;
  }

  function pickBestForRole(pool, role, chargeRedundancy) {
    const inBudget = [];
    const ignoringCurve = [];
    const typeCounts = countByType(planCards());

    for (const card of pool) {
      const key = normalizeCardName(card.name);
      if (usedNames.has(key) || commanderKeys.has(key)) continue;

      const roles = card.roles || getRoleContributions(getRedundancySource(card) || card, isTribalDeck);
      if (!roles.includes(role)) continue;

      let adjusted = Number(card.score || 0);
      if (chargeRedundancy) adjusted -= getRedundancyPenalty(card.redundancyKeys, redundancyCounts);
      // No plan tie: the score is mostly noise (spells score ~5 below creatures for no reason), so rank by job fit.
      if (isSupportOnly(card)) adjusted = supportRoleFit(getRedundancySource(card), role) * 2 + adjusted / 10;
      else if (isPlanCard(card)) adjusted += PLAN_ROLE_BONUS;
      if (role === "ramp" && !isSupportOnly(card)) {
        const source = getRedundancySource(card);
        if (source && isLandRamp(source)) adjusted += LAND_RAMP_BONUS;
      }

      const bucket = getDeckTypeBucket(card.type || card.type_line || "");
      const typeRule = typePlan?.buckets?.[bucket];
      if (typeRule && (typeCounts[bucket] || 0) > Number(typeRule.target || 0)) adjusted -= 6;

      ignoringCurve.push({ card, adjusted });

      if (!curveHasRoom(curvePlan, curveCmcOf(card), card)) continue;

      inBudget.push({ card, adjusted });
    }

    return pickRoleCandidate(inBudget) || pickRoleCandidate(ignoringCurve);
  }

  while (!PC && deck.length < targetNonlandCount) {
    const counts = getDeckRoleCounts();

    let neediestRole = null;
    let largestGap = 0;
    for (const role of supportRoles) {
      if (exhaustedRoles.has(role)) continue;
      const gap = (plan.roleBuckets[role]?.target || 0) - counts[role];
      if (gap > largestGap) {
        neediestRole = role;
        largestGap = gap;
      }
    }
    if (!neediestRole) break;

    // EDHREC and on-theme collection cards compete together (one scale since 2026-11-25), so a collection creature
    // that ramps or removes and serves the plan can take a role slot an off-plan EDHREC staple used to get first.
    const sharedPick = pickBestForRole([...scoredNonlands, ...themeFallbackPool], neediestRole, true);
    if (sharedPick) {
      addCard(sharedPick, scoredNonlands.includes(sharedPick) ? "edhrec" : getFallbackSource(sharedPick), isSupportOnly(sharedPick));
      continue;
    }

    const fallbackPick = pickFromTiers([genericFallbackPool], (tier) => pickBestForRole(tier, neediestRole, true));
    if (!fallbackPick) {
      // Nothing owned and legal can serve this role -- a collection with no
      // board wipes in these colors, say. Stop asking rather than spin.
      exhaustedRoles.add(neediestRole);
      continue;
    }

    addCard(fallbackPick, getFallbackSource(fallbackPick), isSupportOnly(fallbackPick));
  }

  // Minimal Build stops here: the support package (Phase 0 above) plus
  // the mana base below is the whole list. Phases 1-4 exist to turn
  // leftover slots into a full, legal 99-card deck -- backfilling type
  // minimums, flexible fill, eviction, and emergency creatures -- which is
  // exactly what Minimal Build is asking to skip.
  if (!modePrefs.minimalBuild) {
    // Phase 1: satisfy missing type minimums from the rest of the collection.
    for (const neededBucket of (PC ? [] : getCardsNeededForTypeMinimums(planCards(), typePlan.buckets))) {
      if (deck.length >= targetNonlandCount) break;

      const edhrecPick = pickBestCardForBucket(scoredNonlands, usedNames, commanderKeys, neededBucket, curvePlan);
      if (edhrecPick) {
        addCard(edhrecPick, "edhrec");
        continue;
      }

      const fallbackPick = pickFromTiers(fallbackTiers, (tier) =>
        pickBestFallbackCard(tier, usedNames, commanderKeys, neededBucket, curvePlan, redundancyCounts));
      if (fallbackPick) {
        addCard(fallbackPick, getFallbackSource(fallbackPick));
      }
    }

    // Phase 1b: bring every type bucket up to its target from the EDHREC
    // pool, then the theme tier, *per bucket*. Phase 2 below asks the tiers
    // in order for whatever card scores best overall, so a theme tier that
    // still holds creatures but no spells keeps winning slots and the spells
    // are never reached -- a Kaza, Roil Chaser build ended on 36
    // creatures against EDHREC's 24 with ~790 owned instants and sorceries
    // untouched. Asking per bucket fixes that. The generic tier is not asked here
    // (changed 2026-11-03): topping a bucket up from it padded builds with unconnected
    // cards; a bucket the theme tier cannot fill is left to Phase 2.
    // A bucket stops being filled the first time its best remaining candidate
    // fails the quality floor (clearsTypeTargetFloor): padding it with filler
    // is worse than leaving the slot to Phase 2's score-ordered fill.
    const bucketsPastFloor = new Set();
    for (const neededBucket of (PC ? [] : getCardsNeededForTypeTargets(planCards(), typePlan.buckets))) {
      if (deck.length >= targetNonlandCount) break;
      if (bucketsPastFloor.has(neededBucket)) continue;

      // Spells carry role tags (a removal spell, a cantrip), so filling a type
      // bucket must not spend past a role's own target -- Phase 0 already
      // filled those, and ignoring them pushed removal from ~10 to 13-17 and
      // one deck's draw from 15 to 29.
      const roleCounts = getDeckRoleCounts();

      const roomInRole = (card) => {
        const rule = plan.roleBuckets[card.role];
        // A card the commander's own text links to (engine bonus PLAN_ROLE_OVERFLOW_LINK+, not just an EDHREC theme tag,
        // which let draw and removal bloat past target) may run PLAN_ROLE_OVERFLOW past its role's target (2026-11-25): Omnath's land ramp is its landfall
        // engine, but the ramp target was full of ramp Elementals, so Rampant Growth (score 47) lost its sorcery slot to Lava
        // Axe (22) from the generic tier.
        return !rule || (roleCounts[card.role] || 0) < rule.target + (Number(card.engineWeight || 0) >= PLAN_ROLE_OVERFLOW_LINK ? PLAN_ROLE_OVERFLOW : 0);
      };

      const edhrecPick = pickBestCardForBucket(scoredNonlands, usedNames, commanderKeys, neededBucket, curvePlan, roomInRole);
      if (edhrecPick && clearsTypeTargetFloor(edhrecPick, "edhrec", planCards())) {
        addCard(edhrecPick, "edhrec");
        continue;
      }

      // A generic card has no tie to the plan, so topping a creature, artifact or
      // enchantment bucket up from it left builds with arbitrary padding (Omnath: Apes of
      // Rath, Arms Race, Altar of the Pantheon) while on-plan cards of other types waited.
      // Those buckets ask the theme tier only and fall through to Phase 2 when it is dry.
      // Instants and sorceries still reach the generic tier: a theme tier of creatures
      // alone otherwise drafts far past the creature target (the Kaza case above).
      const spellBucket = neededBucket === "Instant" || neededBucket === "Sorcery";
      const fallbackPick = pickFromTiers(spellBucket ? fallbackTiers : [themeFallbackPool], (tier) => {
        const candidate = pickBestFallbackCard(tier, usedNames, commanderKeys, neededBucket, curvePlan, redundancyCounts, roomInRole);
        return candidate && clearsTypeTargetFloor(candidate, getFallbackSource(candidate), planCards()) ? candidate : null;
      });
      if (fallbackPick) addCard(fallbackPick, getFallbackSource(fallbackPick));
      else bucketsPastFloor.add(neededBucket);
    }

    // Phase 2: fill the remaining slots with the best cards, prioritizing whatever type and role is still short.
    //
    // The EDHREC pool rides along with both tiers rather than sitting in one of
    // them: it is this commander's own card list, so it is on-theme by
    // construction and should never be skipped in favour of a generic backfill.
    const flexibleTiers = fallbackTiers.map((tier) => [...scoredNonlands, ...tier]);
    while (!PC && deck.length < targetNonlandCount) {
      const best = pickFromTiers(flexibleTiers, (tier) =>
        chooseBestFlexibleCard(tier, deck, plan, usedNames, commanderKeys, curvePlan, planCards()));
      if (!best) break;

      addCard(best, scoredNonlands.includes(best) ? "edhrec" : getFallbackSource(best));
    }

    // Phase 3: emergency support-role backfill via eviction.
    //
    // The role loop runs first now (Phase 0), so by the time this phase starts
    // a role is normally already at target or already marked exhausted -- this
    // rarely finds anything left to do. It stays as a safety net for the case
    // that got it written: a theme living in the same type bucket as a role
    // (Equipment in Artifact) can still starve that role if the role loop's own
    // pool was thin and Phase 2's flexible fill then leaned the deck's Artifact
    // slots toward theme picks before the role's target was reached. A Sokka
    // and Suki build left 29 owned, color-legal ramp rocks undrafted while
    // short 5 of its ramp target, purely because Artifact had already hit
    // 28/28.
    //
    // Rather than raise the Artifact bucket's target -- which would let the
    // theme itself balloon -- evict the worst card from a bucket that has room
    // above its floor and spend that slot on the missing role instead. An
    // Equipment is never evicted: growing the deck's Artifact count to make
    // room for ramp is fine, thinning the theme the fix was asked to leave
    // alone is not.
    function isEquipmentCard(card) {
      // getCardSubtypes reads through getCardType, which lowercases -- an
      // uppercase needle here would silently never match and this whole
      // protection would be a no-op.
      return getCardSubtypes(getRedundancySource(card) || card).includes("equipment");
    }

    function pickForRoleIgnoringBucketRoom(pool, role, chargeRedundancy) {
      let best = null;
      let bestScore = -Infinity;

      for (const card of pool) {
        const key = normalizeCardName(card.name);
        if (usedNames.has(key) || commanderKeys.has(key)) continue;

        const roles = card.roles || getRoleContributions(getRedundancySource(card) || card, isTribalDeck);
        if (!roles.includes(role)) continue;

        let adjusted = Number(card.score || 0);
        if (chargeRedundancy) adjusted -= getRedundancyPenalty(card.redundancyKeys, redundancyCounts);
        if (!curveHasRoom(curvePlan, curveCmcOf(card), card)) adjusted -= 8;

        if (adjusted > bestScore) {
          best = card;
          bestScore = adjusted;
        }
      }

      return best;
    }

    for (const role of (PC ? [] : supportRoles)) {
      let guard = Number(plan.roleBuckets[role]?.target || 0) * 2;
      while (getDeckRoleCounts()[role] < Number(plan.roleBuckets[role]?.target || 0) && guard-- > 0) {
        const edhrecPick = pickForRoleIgnoringBucketRoom(scoredNonlands, role, false);
        const pick = edhrecPick || pickFromTiers(fallbackTiers, (tier) => pickForRoleIgnoringBucketRoom(tier, role, true));
        if (!pick) break;

        let replaceIndex = -1;
        let replaceScore = Infinity;
        const counts = countByType(deck);
        const roleCounts = getDeckRoleCounts();
        for (let i = 0; i < deck.length; i++) {
          const existing = deck[i];
          if (isEquipmentCard(existing) || existing.fun) continue;
          const bucket = getDeckTypeBucket(existing.type || existing.type_line || "");
          const rule = typePlan?.buckets?.[bucket];
          if (rule && (counts[bucket] || 0) <= rule.min) continue;

          // Robbing a card another role still needs just moves the shortage
          // around -- only spend a card whose roles are already at or above
          // their own targets (or that carries no support role at all).
          const existingRoles = existing.roles || getRoleContributions(getRedundancySource(existing) || existing, isTribalDeck);
          const stillNeeded = existingRoles.some((r) => roleCounts[r] <= Number(plan.roleBuckets[r]?.target || 0));
          if (stillNeeded) continue;

          if ((existing.score || 0) < replaceScore) {
            replaceScore = existing.score || 0;
            replaceIndex = i;
          }
        }

        if (replaceIndex === -1) break;
        usedNames.delete(normalizeCardName(deck[replaceIndex].name));
        releaseDeckPick(deck[replaceIndex]);
        adjustRedundancy(deck[replaceIndex], -1);
        deck.splice(replaceIndex, 1);
        addCard(pick, edhrecPick ? "edhrec" : getFallbackSource(pick));
      }
    }

    // Phase 4: emergency creature backfill if the collection was extremely spell-heavy.
    const creatureRule = typePlan?.buckets?.Creature;
    if (creatureRule && !PC) {
      while ((countByType(deck).Creature || 0) < creatureRule.min && deck.length) {
        const fallbackCreature = pickFromTiers(fallbackTiers, (tier) =>
          pickBestFallbackCard(tier, usedNames, commanderKeys, "Creature", curvePlan, redundancyCounts));
        if (!fallbackCreature) break;

        let replaceIndex = -1;
        let replaceScore = Infinity;
        const counts = countByType(deck);
        for (let i = 0; i < deck.length; i++) {
          const existing = deck[i];
          if (existing.fun) continue;
          const bucket = getDeckTypeBucket(existing.type || existing.type_line || "");
          if (bucket === "Creature") continue;
          const rule = typePlan?.buckets?.[bucket];
          if (rule && (counts[bucket] || 0) <= rule.min) continue;
          if ((existing.score || 0) < replaceScore) {
            replaceScore = existing.score || 0;
            replaceIndex = i;
          }
        }

        if (replaceIndex === -1) break;
        usedNames.delete(normalizeCardName(deck[replaceIndex].name));
        releaseDeckPick(deck[replaceIndex]);
        adjustRedundancy(deck[replaceIndex], -1);
        deck.splice(replaceIndex, 1);
        addCard(fallbackCreature, getFallbackSource(fallbackCreature));
      }
    }

    // Phase 5: center upgrades. A card that links strongly into the commander's center (engines.js getCenterLinks)
    // replaces the lowest-scoring deck card that has no such link, when a type target or the plan-card cap
    // was already full. A victim must not be a fun pick, equipment, or a card a support role still needs.
    if (hasCenterNeeds(modePrefs.engineNeeds)) {
      const strong = [scoredNonlands, themeFallbackPool, genericFallbackPool]
        .flatMap((pool, i) => pool.map((c) => ({ card: c, source: i === 0 ? "edhrec" : null })))
        .filter(({ card }) => Number(card.centerWeight || 0) >= CENTER_STRONG_LINK)
        .sort((a, b) => b.card.centerWeight - a.card.centerWeight || (b.card.score || 0) - (a.card.score || 0));
      let swaps = 0;
      for (const { card: cand, source } of strong) {
        if (swaps >= CENTER_UPGRADE_MAX) break;
        const key = normalizeCardName(cand.name);
        if (usedNames.has(key) || commanderKeys.has(key)) continue;
        const roleCounts = getDeckRoleCounts();
        let victimIndex = -1;
        let victimScore = Infinity;
        for (let i = 0; i < deck.length; i++) {
          const existing = deck[i];
          if (existing.fun || isEquipmentCard(existing) || Number(existing.centerWeight || 0) >= CENTER_LINK_KEEP) continue;
          const existingRoles = existing.roles || getRoleContributions(getRedundancySource(existing) || existing, isTribalDeck);
          if (existingRoles.some((r) => supportRoles.includes(r) && roleCounts[r] <= Number(plan.roleBuckets[r]?.target || 0))) continue;
          if ((existing.score || 0) < victimScore) { victimScore = existing.score || 0; victimIndex = i; }
        }
        // A card with no link at all (centerWeight 0) holds its slot on score alone, and the scores come from
        // different sources: a Dinosaur theme card outscored a power-6 card with an 18-point link. So against
        // a victim with no link the candidate's strong link is enough; a weakly linked victim still has to lose on score.
        if (victimIndex === -1) continue;
        if (Number(deck[victimIndex].centerWeight || 0) > 0 && (cand.score || 0) <= victimScore) continue;
        usedNames.delete(normalizeCardName(deck[victimIndex].name));
        releaseDeckPick(deck[victimIndex]);
        adjustRedundancy(deck[victimIndex], -1);
        deck.splice(victimIndex, 1);
        addCard(cand, source || getFallbackSource(cand));
        swaps++;
      }
    }

    // Phase 6: dead text (machine.js machineOwnFed). A card whose own triggers or costs the finished deck sets off fewer
    // than MACHINE_DEAD_FED times (Dathon: Crackling Perimeter with no Gates, Lightning Rift with no cycling) gives way to
    // the best card Phase 2 would take that is not dead itself, the weakest-fed first. Fun picks and cards a support role
    // still needs stay. Machine Build does this inside its own fill.
    if (!PC && typeof machineOwnFed === "function") {
      const src = (card) => getRedundancySource(card) || null;
      const cmdSources = commanderNames.map((n) => allOwnedCardData.get(normalizeCardName(n)) || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(n)))).filter(Boolean);
      const pool = [...scoredNonlands, ...themeFallbackPool, ...genericFallbackPool];
      const known = machineKnownWords([...pool.map(src), ...cmdSources]);
      const out = new Set();
      for (let swaps = 0; swaps < DEAD_TEXT_SWAP_MAX; swaps += 1) {
        const members = [...cmdSources, ...deck.map(src)];
        const roleCounts = getDeckRoleCounts();
        let victimIndex = -1;
        let low = MACHINE_DEAD_FED;
        deck.forEach((existing, i) => {
          if (existing.fun || existing.source === "fun-pick" || !src(existing)) return;
          const existingRoles = existing.roles || getRoleContributions(src(existing), isTribalDeck);
          if (existingRoles.some((r) => supportRoles.includes(r) && roleCounts[r] <= Number(plan.roleBuckets[r]?.target || 0))) return;
          const fed = machineOwnFed(src(existing), members, known);
          if (fed < low) { low = fed; victimIndex = i; }
        });
        if (victimIndex === -1) break;
        const gone = deck[victimIndex];
        releaseDeckPick(gone);
        adjustRedundancy(gone, -1);
        deck.splice(victimIndex, 1);
        out.add(normalizeCardName(gone.name));
        // candidates: not used, not taken out, not dead against the deck without the victim
        const rest = [...cmdSources, ...deck.map(src)];
        const blocked = new Set([...usedNames, ...out]);
        const alive = (card) => { const cs = src(card); return !cs || machineOwnFed(cs, rest, known) >= MACHINE_DEAD_FED; };
        const tiers = flexibleTiers.map((tier) => tier.filter((c) => !blocked.has(normalizeCardName(c.name)) && alive(c)));
        const best = pickFromTiers(tiers, (tier) => chooseBestFlexibleCard(tier, deck, plan, blocked, commanderKeys, curvePlan, planCards()));
        // nothing better: the card goes back (its name never left usedNames, so nothing later re-adds it)
        if (!best) { deck.splice(victimIndex, 0, gone); if (!gone.supportOnly && !gone.cheatedIn) recordCurvePick(curvePlan, curveCmcOf(gone)); adjustRedundancy(gone, 1); break; }
        addCard(best, scoredNonlands.includes(best) ? "edhrec" : getFallbackSource(best));
      }
    }
  }

  // Lands for a deck short on land ramp (2026-11-25): counted in the finished deck, not the pool (a pool can hold Lander
  // makers the deck never took). The weakest cards with no role, no plan tie and no fun-pick status make room.
  // Only a Commander-sized mana base (30+ lands): small fixture decks have no ramp at all.
  // and only when every spell slot was filled: a short deck already gets lands for the gap.
  if (!modePrefs.minimalBuild && targetLandCount >= 30 && deck.length >= targetNonlandCount) {
    const landRampInDeck = deck.filter((entry) => { const src = getRedundancySource(entry); return src && isLandRamp(src); }).length;
    // The deck ramps, but mostly with what removal can take (rocks, mana creatures, Treasure): red, blue, white and black
    // have little else (user, 2026-11-25). A deck with no ramp at all is left alone.
    const rampInDeck = deck.filter((entry) => entry.role === "ramp" || (entry.roles || []).includes("ramp")).length;
    // One land for ramp that removal can take, and one or two more as the deck's own curve rises (a 2.3-mana deck needs
    // fewer lands than a 3.4-mana one; Fynn went to 40 on the ramp rule alone).
    const nonlandCmcs = deck.map((entry) => Number(curveCmcOf(entry)) || 0);
    const averageCmc = nonlandCmcs.length ? nonlandCmcs.reduce((sum, v) => sum + v, 0) / nonlandCmcs.length : 0;
    const removableRamp = rampInDeck > 0 && landRampInDeck < LAND_RAMP_MIN ? 1 : 0;
    const curveNeed = (averageCmc >= LAND_CURVE_STEP_1 ? 1 : 0) + (averageCmc >= LAND_CURVE_STEP_2 ? 1 : 0);
    const landfall = isLandfallPlan(modePrefs);
    const landfallExtra = landfall ? LANDFALL_EXTRA : 0;
    let extra = Math.min(LAND_RAMP_SHORT_EXTRA + landfallExtra, removableRamp + curveNeed + landfallExtra,
      (landfall ? LANDFALL_LAND_MAX : LAND_COUNT_MAX) - targetLandCount);
    while (extra > 0) {
      let victimIndex = -1;
      // In a landfall deck a land is itself a plan card, so once the off-plan cards are gone the weakest plan card
      // makes room (Omnath had one off-plan card, Swiftfoot Boots, and stopped at 41 lands). Role cards stay.
      for (const allowPlan of landfall ? [false, true] : [false]) {
        for (let i = 0; i < deck.length; i += 1) {
          const entry = deck[i];
          if (entry.source === "fun-pick" || (!allowPlan && isPlanCard(entry))) continue;
          if (["ramp", "draw", "removal", "wipe"].includes(entry.role)) continue;
          if (victimIndex < 0 || Number(entry.score || 0) < Number(deck[victimIndex].score || 0)) victimIndex = i;
        }
        if (victimIndex >= 0) break;
      }
      if (victimIndex < 0) break;
      releaseDeckPick(deck[victimIndex]);
      adjustRedundancy(deck[victimIndex], -1);
      usedNames.delete(normalizeCardName(deck[victimIndex].name));
      deck.splice(victimIndex, 1);
      targetLandCount += 1;
      extra -= 1;
    }
  }

  // Resolve every deck entry back to its full record (candidates only carry
  // name/type/cmc/score/etc, same reason getRedundancySource exists above)
  // so pip-counting sees real manaCost strings, not undefined. The commander's
  // own card(s) are prepended too -- otherwise a color that's only in the
  // commander's cost (never in the deck's other spells) gets zero pips and
  // computeColorSourceTargets's splash floor never triggers for it, leaving
  // the mana base with ~0 sources for a color needed to cast the commander.
  const resolvedCommanderCards = commanderNames
    .map((name) => name && (allOwnedCardData.get(normalizeCardName(name))
      || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(name)))))
    .filter(Boolean);
  const resolvedNonlandCards = [
    ...resolvedCommanderCards,
    ...deck.map((card) => getRedundancySource(card) || card)
  ];
  const colorTargets = computeColorSourceTargets(resolvedNonlandCards, commanderColors, targetLandCount);

  // The land rule: untapped lands first, as the bottom-up builder does. Path of Ancestry stays for a tribal build, where its
  // scry is the point (evaluateNonbasicLand already favors it there).
  const landRuleData = new Map();
  for (const [key, card] of allOwnedCardData) {
    const keepsTribalPath = strategyProfile.wantsTribal && normalizeCardName(card.name) === "path of ancestry";
    if (excludeNames.has(normalizeCardName(card.name))) continue;
    if (!getCardType(card).includes("land") || isBasicLand(card.name) || keepsTribalPath || landRuleAllows(card)) landRuleData.set(key, card);
  }

  const selectedNonbasicLands = buildNonbasicManaBase(
    collectionData,
    landRuleData,
    commanderColors,
    targetLandCount,
    strategyProfile,
    modePrefs,
    edhrecCardLookup,
    colorTargets
  );

  let remainingLandCount = targetLandCount - selectedNonbasicLands.length;
  if (remainingLandCount < 0) remainingLandCount = 0;

  const basicLands = buildBasicManaBase(
    commanderColors,
    remainingLandCount,
    selectedNonbasicLands,
    colorTargets
  );

  let finalDeck = [...deck, ...selectedNonbasicLands, ...basicLands];

  // Minimal Build's list is deliberately shorter than deckSize -- padding it
  // out with basic lands here would silently turn the "support package only"
  // promise back into a full, deckSize-sized list.
  if (!modePrefs.minimalBuild) {
    while (finalDeck.length < deckSize) {
      const extra = buildBasicManaBase(
        commanderColors,
        1,
        finalDeck.filter((c) => c.role === "land"),
        colorTargets
      );
      finalDeck.push(...extra);
    }

    if (finalDeck.length > deckSize) {
      finalDeck = finalDeck.slice(0, deckSize);
    }
  }

  return finalDeck;
}

function mergeDeckCounts(deck) {
  const map = new Map();

  for (const card of deck) {
    const key = normalizeCardName(card.name);
    if (!map.has(key)) {
      map.set(key, {
        name: card.name,
        count: 1,
        type: getCardType(card),
        text: getCardText(card),
        role: card.role,
        source: card.source,
        reasons: card.reasons || [],
        scryfallUrl: card.scryfallUrl || card.scryfall_uri || "",
        imageUrl: getCardImageUrl(card)
      });
    } else {
      const existing = map.get(key);
      existing.count += 1;
      existing.reasons = Array.from(new Set([...(existing.reasons || []), ...(card.reasons || [])]));
    }
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function getCardSection(cardType) {
  const type = String(cardType || "").toLowerCase();
  if (type.includes("creature")) return "Creatures";
  if (type.includes("artifact")) return "Artifacts";
  if (type.includes("enchantment")) return "Enchantments";
  if (type.includes("planeswalker")) return "Planeswalkers";
  if (type.includes("instant")) return "Instants";
  if (type.includes("sorcery")) return "Sorceries";
  if (type.includes("land")) return "Lands";
  return "Other";
}

function generateCardReasons(card, commanderThemes, strategyProfile, commanderColors) {
  const reasons = [];
  const tags = detectCardTags(card);
  const role = detectRole(card, strategyProfile.wantsTribal);

  if (role === "ramp") reasons.push("ramp");
  if (role === "draw") reasons.push("draw");
  if (role === "removal") reasons.push("removal");
  if (role === "wipe") reasons.push("wipe");
  if (isTokenMaker(card)) reasons.push("token maker");
  if (isSacrificeCard(card)) reasons.push("sac outlet");
  if (isGameChanger(card.name)) reasons.push("game changer");

  const themeSignals = buildThemeSignalSet(commanderThemes);
  for (const theme of commanderThemes) {
    const aliases = getThemeAliases(theme);
    if (aliases.some((alias) => tags.includes(alias)) || themeSignals.has(normalizeThemeName(theme)) && tags.includes(normalizeThemeName(theme))) {
      reasons.push(theme);
    }
  }

  if (strategyProfile.wantsTribal) {
    for (const tribe of strategyProfile.tribalTypes) {
      if (hasTribalType(card, tribe)) reasons.push(`${tribe} tribal`);
    }
  }

  if (card.role === "land") {
    if (card.source === "basic-land") reasons.push("basic fixing");
    if (card.source === "nonbasic-land") reasons.push("mana land");
  }

  if (card.source === "fun-pick") reasons.push("fun pick");
  if (card.source === "edhrec") reasons.push("edhrec match");
  if (card.source === "fallback-theme") reasons.push("theme fallback");
  if (card.source === "fallback-generic") reasons.push("collection fallback");

  return Array.from(new Set(reasons)).slice(0, 5);
}
