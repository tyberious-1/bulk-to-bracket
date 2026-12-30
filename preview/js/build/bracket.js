// Bracket estimation and structural warnings.
//
// The bracket comes from the criteria the official system names -- Game
// Changers, mass land denial, chained extra turns, two-card combos, heavy
// tutoring -- each acting as a floor on the result. It is not a power score:
// brackets 1 and 2 are defined by what a deck does not do, and summing the
// things a good deck does have cannot express that.
//
// Depends on: cards.js, deck-stats.js, text.js, themes.js

function getBracketLabel(bracket) {
  const labels = {
    1: "Bracket 1 — Exhibition",
    2: "Bracket 2 — Battlecruiser",
    3: "Bracket 3 — Clash",
    4: "Bracket 4 — High-Power",
    5: "Bracket 5 — Unlimited"
  };
  return labels[bracket] || "Unknown";
}

// commanderNames accepts a single name or, for a partnered deck, both.
function detectGameChangers(deck, commanderNames) {
  const detected = [];
  const seen = new Set();

  const leaders = Array.isArray(commanderNames) ? commanderNames : [commanderNames];
  const allNames = [...leaders.filter(Boolean), ...deck.map((c) => c.name)];
  for (const name of allNames) {
    const normalized = normalizeCardName(name);
    if (isGameChanger(name) && !seen.has(normalized)) {
      detected.push(name);
      seen.add(normalized);
    }
  }

  return detected.sort((a, b) => a.localeCompare(b));
}

function estimateDeckBracket(deck, commanderThemes, commanderColors, commanderNames) {
  const names = deck.map((c) => normalizeCardName(c.name));
  const nonlands = deck.filter((c) => c.role !== "land");

  // By contribution, not by a card's single primary role -- the same reading
  // Phase 0 itself used to decide the deck was done drafting for each role.
  // A card whose primary role is "draw" still counts here if its text also
  // reads as removal (a counterspell that also cantrips, say), matching what
  // the builder actually built rather than detectRole's first-match label.
  const roleCounts = getSupportPackageCounts(deck);
  const rampCount = roleCounts.ramp.total;
  const drawCount = roleCounts.draw.total;
  const removalCount = roleCounts.removal.total;
  const wipeCount = roleCounts.wipe.total;

  const avgCmc =
    nonlands.length > 0
      ? nonlands.reduce((sum, c) => sum + (c.cmc || 0), 0) / nonlands.length
      : 0;

  const fastManaCards = [
    "sol ring", "mana crypt", "chrome mox", "mox diamond", "jeweled lotus", "mana vault", "grim monolith", "lotus petal"
  ];

  const tutorCards = [
    "demonic tutor", "vampiric tutor", "imperial seal", "worldly tutor", "enlightened tutor",
    "mystical tutor", "gamble", "diabolic intent", "eladamri's call", "green sun's zenith",
    "finale of devastation", "crop rotation"
  ];

  const extraTurnCards = [
    "time warp", "temporal manipulation", "capture of jingzhou", "nexus of fate", "time stretch", "expropriate"
  ];

  const massLandDenialCards = [
    "armageddon", "ravages of war", "ruination", "winter orb", "blood moon", "magus of the moon", "sunder"
  ];

  const compactComboCards = [
    "thassa's oracle", "underworld breach", "ad nauseam", "protean hulk", "bolas's citadel", "dockside extortionist", "food chain"
  ];

  // A Game Changer is counted as a Game Changer and nothing else. Four cards
  // sit on both the official list and one of the lists above -- Vampiric and
  // Worldly Tutor, Thassa's Oracle, Underworld Breach -- and counting them
  // twice overstated the very decks the gates below already catch.
  const gameChangers = detectGameChangers(deck, commanderNames);
  const gameChangerKeys = new Set(gameChangers.map((name) => normalizeCardName(name)));
  const countExcludingGameChangers = (list) =>
    names.filter((n) => list.includes(n) && !gameChangerKeys.has(n)).length;

  const fastManaCount = countExcludingGameChangers(fastManaCards);
  const tutorCount = countExcludingGameChangers(tutorCards);
  const extraTurnCount = countExcludingGameChangers(extraTurnCards);
  const massLandDenialCount = countExcludingGameChangers(massLandDenialCards);
  const compactComboCount = countExcludingGameChangers(compactComboCards);
  const gameChangerCount = gameChangers.length;

  // Brackets are decided by the criteria the official system names, not by a
  // weighted score. Brackets 1 and 2 are defined by what a deck does NOT do,
  // so a sum of desirable-deck qualities can only drift from them: the support
  // package this builder deliberately fills used to contribute 7.45 of a 8.95
  // total, which read every honest Bracket 2 deck as Bracket 4.
  const gates = [];
  let bracket = 2;

  function requireAtLeast(minimum, reason) {
    if (bracket < minimum) bracket = minimum;
    gates.push(reason);
  }

  // Brackets as of the 2026-12-14 update: 1-3 allow no intent to take more
  // than one extra turn and no two-card combos (4 does); 1-4 allow no mass land
  // denial (only 5, Unlimited, does). Game Changers: none at 1-2, up to three
  // at 3 with no fast-mana ones, up to six at 4 with at most three fast mana;
  // past that is 5. Any combo pair counts, since the card data cannot say when
  // it assembles.
  const fastManaGameChangerCount = gameChangers.filter((name) => GAME_CHANGER_FAST_MANA.has(normalizeCardName(name))).length;
  if (massLandDenialCount > 0) requireAtLeast(5, `mass land denial: ${massLandDenialCount}`);
  if (extraTurnCount >= 2) requireAtLeast(4, `more than one extra turn: ${extraTurnCount}`);
  if (compactComboCount >= 2) requireAtLeast(4, `two-card combo pieces: ${compactComboCount}`);
  if (gameChangerCount > 6) requireAtLeast(5, `more than six game changers: ${gameChangerCount}`);
  else if (fastManaGameChangerCount > 3) requireAtLeast(5, `more than three fast-mana game changers: ${fastManaGameChangerCount}`);
  else if (gameChangerCount > 3) requireAtLeast(4, `more than three game changers: ${gameChangerCount}`);
  else if (fastManaGameChangerCount > 0) requireAtLeast(4, `fast-mana game changers: ${fastManaGameChangerCount}`);
  else if (gameChangerCount > 0) requireAtLeast(3, `game changers: ${gameChangerCount}`);

  // Bracket 2 expects few tutors; past a handful the deck is playing a different
  // game even with no Game Changer in it. Most of the named tutors are
  // themselves Game Changers and were counted above, so in practice this fires
  // only for the handful that are not -- Diabolic Intent, Eladamri's Call,
  // Green Sun's Zenith, Finale of Devastation.
  if (tutorCount >= 3) requireAtLeast(3, `heavy tutoring: ${tutorCount}`);

  // Exhibition is a deliberate choice rather than an accident, so it takes a
  // deck with no acceleration, no selection, no combo, and a curve saying that
  // winning is not the point.
  const powerCardCount =
    fastManaCount + tutorCount + extraTurnCount +
    massLandDenialCount + compactComboCount + gameChangerCount;

  if (powerCardCount === 0 && avgCmc > 3.2 && removalCount + wipeCount < 6) {
    bracket = 1;
    gates.push("no accelerants, tutors or combos, and a slow curve");
  }

  // Bracket 5 (Unlimited, which includes cEDH) is assigned only by the card
  // limits above; whether a deck is built for a cEDH table is not in the cards.

  // Kept for the build log and for ordering two decks that land in the same
  // bracket. It decides nothing, and it ignores the support package.
  const score = Number((
    fastManaCount * 1.5 +
    tutorCount * 1.25 +
    extraTurnCount * 1.5 +
    massLandDenialCount * 2 +
    compactComboCount * 2 +
    gameChangerCount * 2
  ).toFixed(2));

  const reasons = [];
  if (gates.length) reasons.push(...gates);
  else reasons.push("no game changers, mass land denial, extra-turn chain or two-card combo");
  if (fastManaCount) reasons.push(`fast mana: ${fastManaCount}`);
  if (extraTurnCount === 1) reasons.push("one extra-turn spell, which cannot chain");
  if (compactComboCount === 1) reasons.push("one combo piece, no pair");
  reasons.push(`avg CMC: ${avgCmc.toFixed(2)}`);
  reasons.push(`ramp/draw/removal/wipes (by contribution): ${rampCount}/${drawCount}/${removalCount}/${wipeCount}`);

  return {
    bracket,
    label: getBracketLabel(bracket),
    score,
    reasons,
    gameChangers,
    roleCounts
  };
}

function generateWarnings(deck, commanderThemes, bracketInfo) {
  const warnings = [];
  const creatures = deck.filter((c) => getCardType(c).includes("creature")).length;
  // By contribution (estimateDeckBracket already computed this once) rather
  // than a card's single primary role -- see the comment there.
  const ramp = bracketInfo.roleCounts.ramp.total;
  const draw = bracketInfo.roleCounts.draw.total;
  const removal = bracketInfo.roleCounts.removal.total;
  const wipes = bracketInfo.roleCounts.wipe.total;
  const basics = deck.filter((c) => c.source === "basic-land").length;
  const nonbasics = deck.filter((c) => c.source === "nonbasic-land").length;
  const fallbackCards = deck.filter((c) => c.source === "fallback-theme" || c.source === "fallback-generic").length;
  const nonlandCount = deck.filter((c) => c.role !== "land").length;

  // Backfilling from the collection is what this builder is for, so only flag
  // it once it dominates. Measured as a share, because the nonland total moves
  // with the land count.
  const fallbackShare = fallbackCards / Math.max(nonlandCount, 1);

  // Unlike fallbackShare above, this isn't a "most of the deck is weak"
  // threshold -- the Rosheen Meanderer build that prompted this signal had
  // only 2 fallback-generic picks in ~60 nonland slots (~3%), which no flat
  // ratio threshold would catch without also firing constantly on sparse
  // collections. A fallback-generic card means nothing on-theme or EDHREC-
  // ranked fit the slot at all, so any presence of one is itself the signal
  // -- not how many. Drives the minimal-build UI hint in main.js.
  const fallbackGenericCards = deck.filter((c) => c.source === "fallback-generic").length;
  const fallbackGenericRatio = fallbackGenericCards / Math.max(nonlandCount, 1);

  if (getCommanderTribalThemes(commanderThemes).length && creatures < 22) {
    warnings.push("Low creature count for a typal deck.");
  }
  if (commanderHasTheme(commanderThemes, "gowide") && creatures < 20) {
    warnings.push("Go-wide strategy may be light on creatures or token bodies.");
  }
  if (ramp < 8) warnings.push("Ramp count is on the low side.");
  if (draw < 8) warnings.push("Card draw count is on the low side.");
  if (removal < 6) warnings.push("Interaction count may be low.");
  if (wipes < 2 && bracketInfo.bracket >= 3) warnings.push("Only a small number of board wipes found.");
  if (nonbasics > basics * 1.5 && basics < 10) warnings.push("Mana base may still be a bit too greedy on nonbasics.");
  if (fallbackShare >= 0.6) warnings.push("Most of this deck came from collection theme-matching rather than EDHREC overlap — your collection has few of this commander's staples.");
  if (bracketInfo.gameChangers.length >= 4) warnings.push("This build contains several Game Changers and may read stronger than expected at casual tables.");

  return { warnings, fallbackGenericRatio };
}
