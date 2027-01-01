// Entry point: event wiring, the top-level build pipeline, and startup.
//
// generateDeck does the one-time work (parse CSV, resolve commander, fetch
// EDHREC, hydrate every owned card, detect themes) and stashes the result in
// currentRunContext. performBuildFromContext then scores and assembles from
// that context, so the priority buttons can rebuild without re-fetching.
//
// Depends on: autocomplete.js, bracket.js, cache.js, cards.js, charts.js,
//   commander.js, csv.js, deck.js, dom.js, edhrec.js, export.js,
//   hover-preview.js, pairing.js, report.js, scoring.js, scryfall.js,
//   state.js, status.js, text.js, themes.js

let currentRunContext = null;

// Resolves the entered name(s) into the commanders of the deck. A pair runs
// 98 cards plus two commanders and uses the union of both color identities, unless the player picked fewer colors for a
// hybrid commander (getHybridColorOptions; the Deck Colors panel). identityColors keeps the full identity.
async function resolveCommanders(primaryName, partnerName) {
  const commanders = await resolveCommanderCards(primaryName, partnerName);
  commanders.identityColors = sortColorsWubrg(commanders.colors);
  commanders.colorOptions = getHybridColorOptions([commanders.primary, commanders.partner]);
  const picked = getDeckColorChoice(commanders.names);
  if (picked && commanders.colorOptions.some((set) => set.join("") === picked.join(""))) commanders.colors = picked;
  return commanders;
}

async function resolveCommanderCards(primaryName, partnerName) {
  const primary = await getCommander(primaryName);
  if (!primary) throw new Error("Commander not found on Scryfall.");
  if (!canBeActiveCommander(primary)) throw new Error("Selected card does not appear to be a legal commander.");

  if (!partnerName) {
    return {
      primary,
      partner: null,
      names: [primary.name],
      colors: primary.colors || [],
      deckSize: 99
    };
  }

  const partner = await getCommander(partnerName);
  if (!partner) throw new Error(`Second commander "${partnerName}" was not found on Scryfall.`);
  if (!canBeActiveCommander(partner) && !isBackgroundCard(partner)) {
    throw new Error(`"${partner.name}" does not appear to be a legal commander.`);
  }
  if (!isLegalCommanderPair(primary, partner)) {
    throw new Error(`${primary.name} and ${partner.name} cannot be commanders together.`);
  }

  return {
    primary,
    partner,
    names: [primary.name, partner.name],
    colors: sortColorsWubrg([...(primary.colors || []), ...(partner.colors || [])]),
    deckSize: 98
  };
}

async function generateDeck() {
  const commanderName = commanderInput.value.trim();
  const partnerName = partnerRow && !partnerRow.classList.contains("hidden")
    ? partnerInput.value.trim()
    : "";
  const file = csvFileInput?.files?.[0];

  currentRunContext = null;
  setCurrentThemeFocus(takePendingThemeFocus() || "");
  setMinimalBuildEnabled(false);
  document.getElementById("postBuildControls").classList.add("hidden");
  document.getElementById("buildModeControls").classList.add("hidden");
  hidePlanOptions();
  hideDeckColorOptions();

  clearLog();
  clearCommanderCard();
  updateProgress(0, "Starting...");
  displayThemes([]);
  renderLoadingState();
  document.getElementById("deckSummary").textContent = "";
  document.getElementById("deckBracket").textContent = "";
  document.getElementById("deckGameChangers").textContent = "";
  document.getElementById("buildBreakdown").textContent = "";
  document.getElementById("supportPackage").textContent = "";
  document.getElementById("warningsPanel").textContent = "";
  document.getElementById("moxfieldExport").value = "";

  if (!commanderName || !file) {
    renderPreviewEmptyState("Enter a commander and upload a CSV to build a deck.");
    showToast("Enter a commander and upload a CSV.");
    updateProgress(0, "Idle");
    return;
  }

  document.getElementById("emptyState").classList.add("hidden");
  setGenerateEnabled(false);

  try {
    logMessage("Parsing uploaded CSV.");
    updateProgress(5, "Parsing CSV...");
    // Already parsed when the file was chosen, unless that parse failed.
    const collection = getOwnedCollection() || await parseCSV(file);
    setOwnedCollection(collection);
    logMessage(`Parsed ${collection.byNormalized.size} unique cards from CSV.`);

    updateProgress(10, "Validating commander...");
    logMessage(`Fetching commander info for "${commanderName}" from Scryfall.`);
    const commanders = await resolveCommanders(commanderName, partnerName);

    displayCommanderCard(commanders.primary, commanders.partner);
    renderDeckColorOptions(commanders);
    logMessage(`Commander found: ${commanders.names.join(" + ")} | Color identity: ${commanders.identityColors.join("") || "Colorless"}`);
    if (sortColorsWubrg(commanders.colors).join("") !== commanders.identityColors.join("")) logMessage(`Building in ${commanders.colors.join("")}, the colors you picked for this hybrid commander.`);

    let edhrecData = { cards: [], tags: [], allTags: [], typeAverages: null, roleTargets: null, themeCardLists: {} };

    if (!isPauperFormat()) {
      updateProgress(18, "Fetching EDHREC synergy data...");
      logMessage("Loading commander recommendations from EDHREC.");
      edhrecData = await getEDHREC(commanders.names, [commanders.primary?.text, commanders.partner?.text]);
      if (edhrecData?.unavailable) {
        logMessage("EDHREC could not be reached. Continuing with Scryfall + collection-based build logic.");
      }
    } else {
      logMessage("Pauper Commander mode: EDHREC has no data for uncommon commanders — building entirely from Scryfall and your collection.");
    }

    const edhrecCards = Array.isArray(edhrecData?.cards) ? edhrecData.cards : [];
    const edhrecTags = Array.isArray(edhrecData?.tags) ? edhrecData.tags : [];
    const edhrecAllTags = Array.isArray(edhrecData?.allTags) ? edhrecData.allTags : [];
    if (!edhrecCards.length) {
      if (!isPauperFormat()) {
        logMessage("No EDHREC card data available. Falling back to collection/theme-based build logic.");
      }
    } else {
      logMessage(`EDHREC returned ${edhrecCards.length} candidate cards.`);
    }
    if (edhrecTags.length) {
      logMessage(`Using EDHREC tags: ${edhrecTags.map(formatThemeLabel).join(", ")}`);
    }
    if (edhrecData.typeAverages) {
      const typeSummary = Object.entries(edhrecData.typeAverages)
        .filter(([, count]) => Number.isFinite(count) && count > 0)
        .map(([type, count]) => `${type}: ${count}`)
        .join(", ");
      if (typeSummary) logMessage(`Using EDHREC type targets: ${typeSummary}`);
    }
    if (edhrecData.roleTargets) {
      const roleSummary = Object.entries(edhrecData.roleTargets)
        .filter(([, count]) => Number.isFinite(count) && count > 0)
        .map(([role, count]) => `${role}: ${count}`)
        .join(", ");
      if (roleSummary) logMessage(`Using EDHREC support package targets: ${roleSummary}`);
    }

    updateProgress(30, "Analyzing all cards in collection...");
    const allOwnedNames = Array.isArray(collection.uniqueRawNames)
      ? collection.uniqueRawNames
      : getCollectionEntries(collection).map((x) => x.rawName);
    const allOwnedCardData = await fetchCardDataBatchWithProgress(
      allOwnedNames,
      (done, total) => {
        const pct = 30 + Math.floor((done / Math.max(total, 1)) * 18);
        updateProgress(pct, "Analyzing all cards in collection...", `Fetched ${done} / ${total}`);
      }
    );

    updateProgress(50, "Detecting commander themes...");
    logMessage("Analyzing EDHREC and your fetched collection metadata to infer deck themes.");
    const commanderThemes = await detectCommanderThemes(
      edhrecCards,
      edhrecTags,
      collection,
      allOwnedCardData,
      commanders.colors,
      [commanders.primary?.text, commanders.partner?.text]
    );
    displayThemes(commanderThemes);
    renderPriorityButtons(commanderThemes, allOwnedCardData, edhrecAllTags);
    const commanderPlanRead = readCommanderPlan([commanders.primary?.text, commanders.partner?.text], commanders.colors);
    let planOptions = applyCommanderPlanRead(addCollectionPlans(
      buildPlanOptions(
        edhrecData?.themeCardStats,
        edhrecData?.coreCards,
        // Owned and in the deck's colors: EDHREC lists only cards in the commander's identity, but a hybrid commander built
        // in fewer colors (Deck Colors) must not count its off-color cards as coverage.
        (name) => {
          if (!hasOwnedCard(collection, name) || isBasicLand(name)) return false;
          const card = allOwnedCardData.get(normalizeCardName(name)) || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(name)));
          return !card || legalForCommander(card.colors, commanders.colors, card);
        },
        getCommanderTextThemes([commanders.primary?.text, commanders.partner?.text])
      ),
      commanderThemes,
      allOwnedCardData,
      commanders.colors,
      commanders.primary.name,
      !(edhrecTags && edhrecTags.length),
      getCommanderTextThemes([commanders.primary?.text, commanders.partner?.text])
    ), commanderPlanRead,
      allOwnedCardData, commanders.colors, commanders.primary.name);
    if (!commanderPlanRead.length) {
      planOptions = applyTextEngineRead(planOptions, [commanders.primary?.text, commanders.partner?.text], allOwnedCardData, commanders.colors, commanders.primary.name);
    }
    // Start on the first plan the collection supports unless the player already picked one (the Theme tab can hand one over):
    // a blend of every theme serves no plan.
    if (!getCurrentThemeFocus()) setCurrentThemeFocus(pickDefaultPlanFocus(planOptions));
    renderPlanOptions(planOptions);
    logMessage(`Detected themes: ${commanderThemes.join(", ") || "none"}`);

    updateProgress(58, "Matching your collection...");
    const ownedCandidates = edhrecCards.length
      ? edhrecCards.filter((c) => hasOwnedCard(collection, c.name))
      : getCollectionEntries(collection).map((entry) => ({
          name: entry.rawName,
          synergy: 0,
          decks: 0,
          label: "Collection Fallback",
          labels: ["Collection Fallback"]
        }));

    if (edhrecCards.length) {
      logMessage(`${ownedCandidates.length} EDHREC cards overlap with your collection or basic lands.`);
    } else {
      logMessage(`${ownedCandidates.length} owned cards available for collection-based fallback scoring.`);
    }

    updateProgress(66, "Reusing fetched collection metadata for candidate scoring...");
    const ownedCardData = new Map();
    for (const candidate of ownedCandidates) {
      const normalizedName = normalizeCardName(candidate.name);
      if (!allOwnedCardData.has(normalizedName)) continue;
      ownedCardData.set(normalizedName, allOwnedCardData.get(normalizedName));
    }

    logMessage(`Reused cached metadata for ${ownedCardData.size} candidate cards for scoring.`);

    currentRunContext = {
      commanders,
      collection,
      edhrecCards,
      ownedCardData,
      allOwnedCardData,
      commanderThemes,
      edhrecAllTags,
      typeAverages: edhrecData?.typeAverages || null,
      roleTargets: edhrecData?.roleTargets || null,
      themeCardLists: edhrecData?.themeCardLists || {},
      themeSignatures: getThemeSignatures(edhrecData?.themeCardStats, edhrecData?.coreCards),
      planOptions
    };

    await performBuildFromContext();
    document.getElementById("postBuildControls").classList.remove("hidden");
    document.getElementById("buildModeControls").classList.remove("hidden");
  } catch (error) {
    console.error(error);
    currentRunContext = null;
    document.getElementById("postBuildControls").classList.add("hidden");
    document.getElementById("buildModeControls").classList.add("hidden");
    updateProgress(0, "Error");
    renderPreviewErrorState(error?.message || "Unable to render deck preview.");
    logMessage(`ERROR: ${error.message}`);
    showToast(error.message);
  } finally {
    setGenerateEnabled(true);
  }
}

// Shared by every control that rebuilds from currentRunContext without
// re-fetching (theme-priority buttons, the Minimal Build toggle). The mode
// string itself always comes fresh from getCurrentBuildMode() rather than
// being passed in, so a caller only needs to update state first.
async function runRegeneration() {
  updatePriorityButtons();
  updateBuildModeToggle();
  setGenerateEnabled(false);
  try {
    const modeLabel = formatBuildModeLabel(getCurrentBuildMode()) || "default";
    logMessage(`Regenerating with priority mode: ${modeLabel}.`);
    updateProgress(90, "Regenerating deck...", modeLabel);
    await performBuildFromContext();
    updateProgress(100, "Deck complete!", `${modeLabel}`);
  } catch (error) {
    console.error(error);
    renderPreviewErrorState(error?.message || "Unable to regenerate deck preview.");
    showToast(error.message);
    logMessage(`ERROR: ${error.message}`);
  } finally {
    setGenerateEnabled(true);
  }
}

async function regenerateWithMode(mode) {
  if (!currentRunContext) return;
  if (mode.startsWith("theme:")) {
    const pickedTheme = mode.slice(6);
    setCurrentThemeFocus(getCurrentThemeFocus() === pickedTheme ? "" : pickedTheme);
  }
  await runRegeneration();
}

// Combo build: the focus is already a finished "a~b~c" string, so set it directly (regenerateWithMode toggles a repeat pick off).
// The themes whose owned cards fill the theme pool: the commander's detected themes, then any focused app-only theme
// (APP_ONLY_THEMES: Lockdown), which otherwise gathered no cards and only nudged scores. Appended, so the detected themes
// keep their ranks. Limited to app-only themes: adding every focused theme the detection lacks moved default builds
// (Charix's Voltron + Equipment + Artifacts plan took more artifact filler and dropped Sol Ring, 2026-12-01).
function withFocusThemes(commanderThemes, focus) {
  const themes = Array.isArray(commanderThemes) ? [...commanderThemes] : [];
  const have = new Set(themes.map((theme) => normalizeThemeName(theme)));
  for (const theme of splitFocusThemes(focus)) {
    if (theme && APP_ONLY_THEMES.has(normalizeThemeName(theme)) && !have.has(normalizeThemeName(theme))) {
      themes.push(theme);
      have.add(normalizeThemeName(theme));
    }
  }
  return themes;
}

async function regenerateWithFocus(focus) {
  if (!currentRunContext) return;
  setCurrentThemeFocus(focus);
  await runRegeneration();
}

async function toggleMinimalBuild() {
  if (!currentRunContext) return;
  setMinimalBuildEnabled(!getMinimalBuildEnabled());
  await runRegeneration();
}

async function toggleCurveFirst() {
  if (!currentRunContext) return;
  setCurveFirstEnabled(!getCurveFirstEnabled());
  await runRegeneration();
}

async function toggleEventEngines() {
  if (!currentRunContext) return;
  setEventEnginesEnabled(!getEventEnginesEnabled());
  await runRegeneration();
}

// One rebuild at a time: a slider moved during a rebuild is picked up by one more rebuild after it.
let supportRebuildRunning = false;
let supportRebuildWanted = false;
async function rebuildForSupportSliders() {
  if (!currentRunContext) return;
  supportRebuildWanted = true;
  if (supportRebuildRunning) return;
  supportRebuildRunning = true;
  try {
    while (supportRebuildWanted) {
      supportRebuildWanted = false;
      await runRegeneration();
    }
  } finally {
    supportRebuildRunning = false;
  }
}

async function performBuildFromContext() {
  const { commanders } = currentRunContext || {};
  setCommanderCastBlock(commanders ? readCommanderCastBlock([commanders.primary?.text, commanders.partner?.text], commanders.names) : null);
  try {
    return await performBuildFromContextInner();
  } finally {
    setCommanderCastBlock(null);
  }
}

async function performBuildFromContextInner() {
  const {
    commanders,
    collection,
    edhrecCards,
    ownedCardData,
    allOwnedCardData,
    commanderThemes,
    edhrecAllTags,
    typeAverages,
    roleTargets
  } = currentRunContext;


  const strategyProfile = getCommanderStrategyProfile(
    commanders.primary.name,
    commanderThemes,
    commanders.colors
  );

  const modePrefs = getModePreferences(getCurrentBuildMode(), strategyProfile);
  modePrefs.planSignature = getActivePlanSignature(modePrefs.themeFocus, currentRunContext?.planOptions, currentRunContext?.themeSignatures);
  modePrefs.engineNeeds = applyEventSwitch(parseCommanderNeeds([commanders.primary?.text, commanders.partner?.text]), modePrefs);
  attachSharedTerms(modePrefs.engineNeeds, [commanders.primary?.text, commanders.partner?.text], allOwnedCardData, modePrefs);
  modePrefs.supportAdjust = getSupportAdjust();
  const isTribalDeck = isActiveBuildTribal(strategyProfile, modePrefs);

  updateProgress(78, "Checking legality and scoring cards...");
  const scoredNonlands = [];
  let processed = 0;
  const ownedCandidates = Array.isArray(edhrecCards) && edhrecCards.length
    ? edhrecCards.filter((c) => hasOwnedCard(collection, c.name))
    : getCollectionEntries(collection).map((entry) => ({
        name: entry.rawName,
        synergy: 0,
        decks: 0,
        label: "Collection Fallback",
        labels: ["Collection Fallback"]
      }));

  // A manually focused theme (the "Other Themes" dropdown) is often outside
  // this commander's own EDHREC page -- Vehicles for Saheeli, say -- so an
  // owned card can match the theme perfectly and never appear in edhrecCards.
  // pickBestCardForBucket draws from scoredNonlands almost exclusively (the
  // fallback pool is only reached once it runs dry), so a card that never
  // gets scored here never gets picked no matter how large its theme bonus
  // would be. Widen the pool to the full collection for theme matches only
  // when a theme is actually focused, so the theme bonus has cards to
  // apply to.
  if (modePrefs.themeFocus) {
    // By record, not name: a two-faced card is in allOwnedCardData under its full name and its front face.
    const alreadyIncluded = new Set(ownedCandidates.map((c) => allOwnedCardData.get(normalizeCardName(c.name))).filter(Boolean));

    // "Matches the focused theme" is, for almost any tribal focus, nearly the
    // same test as "is a creature of that type" -- the tribe's own creature
    // type dominates real card templating far more than its noncreature
    // support does. Left unbounded, that widens the pool to ~75% creatures
    // (measured: Lathril, Blade of the Elves with Elves focused -- 124 of the
    // 127 cards this step added were creatures), flooding Phase 2's flexible
    // fill with far more creature candidates than the deck's own type target
    // and overshooting it by double digits. Capping each bucket at its
    // EDHREC-reported average -- not a multiple of it -- keeps the widening
    // step from ever growing a type past what the deck is actually trying to
    // hit. A looser 1.5x cap still landed Lathril, Blade of the Elves 11
    // creatures over its own target (45 vs. 34); landing on the target
    // itself got that down to 2 over (36 vs. 34), with no quality cost since
    // sorting (below) keeps the strongest matches regardless of cap size.
    const bucketCounts = countByType(
      ownedCandidates
        .map((c) => allOwnedCardData.get(normalizeCardName(c.name)))
        .filter(Boolean)
    );
    const bucketCaps = {
      Creature: Number(typeAverages?.Creature) || 20,
      Instant: Number(typeAverages?.Instant) || 10,
      Sorcery: Number(typeAverages?.Sorcery) || 10,
      Artifact: Number(typeAverages?.Artifact) || 8,
      Enchantment: Number(typeAverages?.Enchantment) || 8,
      Planeswalker: Number(typeAverages?.Planeswalker) || 2,
      Other: 15
    };

    // Collected and ranked before the cap is applied -- "matches the theme"
    // is a yes/no filter with no notion of quality, so taking the first N
    // encountered in the collection Map's iteration order let a vanilla Elf
    // common fill a slot a genuine payoff could have had. Scored the same way
    // the fallback tiers already are, so the cards that make it through the
    // cap are the strongest matches, not an arbitrary subset of them.
    const widenedMatches = [];
    for (const [normalizedName, card] of allOwnedCardData) {
      if (!card || alreadyIncluded.has(card)) continue;
      alreadyIncluded.add(card);
      if (getCardType(card).includes("land")) continue;
      if (!legalForCommander(card.colors, commanders.colors, card) || deadForColors(card, commanders.colors)) continue;
      if (!cardMatchesThemeFocus(card, modePrefs)) continue;
      widenedMatches.push({
        normalizedName,
        card,
        score: scoreFallbackCard(card, commanderThemes, strategyProfile, commanders.colors, modePrefs)
      });
    }
    widenedMatches.sort((a, b) => b.score - a.score);

    for (const { normalizedName, card } of widenedMatches) {
      const bucket = getDeckTypeBucket(getCardType(card));
      if ((bucketCounts[bucket] || 0) >= (bucketCaps[bucket] ?? 15)) continue;
      bucketCounts[bucket] = (bucketCounts[bucket] || 0) + 1;

      ownedCandidates.push({ name: card.name, synergy: 0, decks: 0, label: "", labels: [] });
      ownedCardData.set(normalizedName, card);
    }
  }

  const totalToScore = ownedCandidates.length;
  // A user who explicitly focuses a Snow theme is choosing to build toward
  // snow mana on purpose -- EDHREC has no working theme-focus wiring for
  // "snow" yet (no tag detector, no alias table entry) and the land builder
  // never seeks out snow lands on its own, so refusing every {S} card here
  // would make picking Snow as a theme permanently self-defeating. Treat an
  // explicit snow focus as if a source were already owned.
  const isSnowFocused = (modePrefs.focusedThemeSignals || []).some((signal) => signal.includes("snow"));
  const hasSnowSource = isSnowFocused || collectionHasSnowManaSource(allOwnedCardData, commanders.colors);

  for (const edhrecCard of ownedCandidates) {
    processed += 1;
    const normalizedName = normalizeCardName(edhrecCard.name);
    const card = ownedCardData.get(normalizedName);

    if (!card || getCardType(card).includes("land") || !legalForCommander(card.colors, commanders.colors, card) || deadForColors(card, commanders.colors)) {
      maybeUpdateScoringProgress(processed, totalToScore);
      continue;
    }

    if (requiresUnavailableSnowMana(card, hasSnowSource)) {
      maybeUpdateScoringProgress(processed, totalToScore);
      continue;
    }

    const role = detectRole(card, isTribalDeck);
    // No score here: buildDeckFromScoredPool scores both pools on one scale.
    scoredNonlands.push({
      name: card.name,
      role,
      type: getCardType(card),
      cmc: card.cmc,
      colors: card.colors,
      popularity: popularityOf(card)
    });

    maybeUpdateScoringProgress(processed, totalToScore);
  }

  function maybeUpdateScoringProgress(done, total) {
    if (done % 20 === 0 || done === total) {
      updateProgress(
        78 + Math.floor((done / Math.max(total, 1)) * 8),
        "Checking legality and scoring cards...",
        `Processed ${done} / ${total}`
      );
    }
  }

  logMessage(
    Array.isArray(edhrecCards) && edhrecCards.length
      ? `After legality checks, ${scoredNonlands.length} nonland cards remain in the EDHREC candidate pool.`
      : `After legality checks, ${scoredNonlands.length} nonland cards remain in the collection fallback pool.`
  );
  renderPriorityButtons(commanderThemes, allOwnedCardData, edhrecAllTags);

  updateProgress(88, "Finding collection cards that fit the themes...");
  // Minimal Build skips this entirely: it's the keyword/tag/fingerprint
  // guessing layer that can produce unconvincing fallback-generic picks when
  // a theme isn't modeled well (e.g. Rosheen Meanderer's X-cost payoff,
  // which no detector here recognizes). An empty map here means every
  // leftover slot falls straight to EDHREC-ranked candidates, then plain
  // generic-score fallback -- see buildDeckFromScoredPool's phase order.
  //
  // Otherwise: resolved here rather than inside the builder, since local text
  // matching answers most themes, but the ones it cannot need a Scryfall
  // lookup, and the builder is synchronous.
  const themeCardNames = modePrefs.minimalBuild
    ? new Map()
    : await buildThemeCandidateNames(
        withFocusThemes(commanderThemes, getCurrentThemeFocus()),
        collection,
        allOwnedCardData,
        commanders.colors,
        currentRunContext.themeCardLists
      );
  if (!modePrefs.minimalBuild) {
    addEngineCandidates(themeCardNames, modePrefs.engineNeeds, allOwnedCardData, commanders.colors);
  }
  logMessage(
    modePrefs.minimalBuild
      ? "Minimal Build mode: skipping theme-based collection backfill."
      : `${themeCardNames.size} owned cards match the detected themes.`
  );

  updateProgress(90, "Building deck structure and mana base...");
  const finalDeck = buildDeckFromScoredPool(
    scoredNonlands,
    commanders.colors,
    collection,
    allOwnedCardData,
    commanderThemes,
    commanders.primary.name,
    modePrefs,
    typeAverages,
    roleTargets,
    edhrecCards,
    {
      commanderNames: commanders.names,
      commanderCards: [commanders.primary, commanders.partner].filter(Boolean),
      commanderTexts: [commanders.primary?.text, commanders.partner?.text],
      deckSize: commanders.deckSize,
      themeCardNames,
      supportOverhead: !edhrecCards.length,
      funPicks: getFunPickNames()
    }
  );
  updateFunPicksNote(getFunPickNames(), finalDeck, modePrefs.minimalBuild);

  logMessage(`Built final deck with ${finalDeck.length} cards.`);
  logMessage(`Final deck breakdown: ${finalDeck.filter(c => c.role !== "land").length} nonlands, ${finalDeck.filter(c => c.role === "land").length} lands.`);
  if (modePrefs.minimalBuild) {
    logMessage(`Minimal Build mode: list stops at ${finalDeck.length} cards (commander + mana base + support package only) — not a full, legal ${commanders.deckSize}-card list.`);
  }

  const sanitizedFinalDeck = sanitizeDeckCards(finalDeck);

  const bracketInfo = estimateDeckBracket(
    sanitizedFinalDeck,
    commanderThemes,
    commanders.colors,
    commanders.names
  );

  const { warnings, fallbackGenericRatio } = generateWarnings(sanitizedFinalDeck, commanderThemes, bracketInfo);

  updateProgress(97, "Rendering results...");
  displayDeckSummary(sanitizedFinalDeck, commanders.primary.name, commanders.colors);
  // Brackets and Game Changers are regular Commander's system; Pauper Commander has its own rules, so its page shows neither
  // (Seth 2026-12-15). bracketInfo is still computed: the warnings read its role counts.
  const showBracket = !isPauperFormat();
  renderDeckStats(sanitizedFinalDeck, commanders.names.join(" + "), showBracket ? bracketInfo : null);
  if (showBracket) {
    displayDeckBracket(bracketInfo);
    displayGameChangers(bracketInfo);
  }
  const engineItems = describeEngineEnablers(sanitizedFinalDeck, allOwnedCardData, modePrefs.engineNeeds);
  displayBuildBreakdown(
    sanitizedFinalDeck,
    engineItems.length ? { label: describeEngineNeeds(modePrefs.engineNeeds), items: engineItems } : null,
    describeEventProducers(sanitizedFinalDeck, allOwnedCardData, modePrefs.engineNeeds)
  );
  displaySupportPackage(sanitizedFinalDeck, getSupportTargets(roleTargets, modePrefs));
  renderSupportSliders(getSupportTargets(roleTargets, { ...modePrefs, supportAdjust: null }), sanitizedFinalDeck);
  displayMinimalBuildHint(fallbackGenericRatio, modePrefs.minimalBuild);
  displayWarnings(warnings);
  displayMoxfieldExport(sanitizedFinalDeck, commanders.names, commanderThemes, strategyProfile, commanders.colors);
  renderManaCurve(sanitizedFinalDeck);
  renderTypeBreakdown(sanitizedFinalDeck);

  if (showBracket) logMessage(`Estimated ${bracketInfo.label} (score ${bracketInfo.score}).`);
  updateProgress(100, "Deck complete!", `${finalDeck.length} cards selected`);
  logMessage("Finished.");
}

generateBtn.addEventListener("click", generateDeck);
copyExportBtn.addEventListener("click", copyMoxfieldExport);
copyPreviewBtn.addEventListener("click", copyPreviewText);

// Parse on selection rather than at build time, so the commanders tab has a
// collection to work from without waiting for a deck to be built.
csvFileInput.addEventListener("change", async () => {
  setOwnedCollection(null);
  updateGenerateButtonState();

  const file = csvFileInput?.files?.[0];
  if (file) {
    try {
      setOwnedCollection(await parseCSV(file));
    } catch (error) {
      showToast(error.message);
    }
  }

  renderBinderOptions(getOwnedCollection());
  resetCommanderScan();
  renderCommandersTab();
});

// A full ManaBox export holds binders, decks and wish lists. Wish lists are never
// owned; decks are owned but already built, so the player chooses whether their
// cards count, and which binders count. A single-binder export shows nothing here.
function renderBinderOptions(collection) {
  const wrap = document.getElementById("binderOptions");
  if (!wrap) return;

  const summary = collection?.binderSummary;
  const binders = summary?.binders || [];
  const pickBinders = binders.length > 1 || binders.some((b) => collection.offBinders.includes(b.name.toLowerCase()));
  if (!summary || (!summary.deck && !summary.list && !pickBinders)) {
    wrap.classList.add("hidden");
    wrap.innerHTML = "";
    return;
  }

  const listNote = summary.list
    ? ` ${summary.list} wish-list card${summary.list === 1 ? " is" : "s are"} left out, since you don't own them.`
    : "";
  const deckNote = collection.includesDecks
    ? `Cards in your decks are counted.`
    : `The ${summary.deck} card${summary.deck === 1 ? " in a deck is" : "s in decks are"} excluded.`;
  const binderList = pickBinders
    ? `<div class="binder-note">Binders to count:</div>` + binders.map((b) => `
      <label class="binder-option">
        <input type="checkbox" data-binder="${escapeHtml(b.name)}" ${collection.offBinders.includes(b.name.toLowerCase()) ? "" : "checked"} />
        ${escapeHtml(b.name)} (${b.quantity} card${b.quantity === 1 ? "" : "s"})
      </label>`).join("")
    : "";
  const deckToggle = summary.deck
    ? `
      <label class="binder-option">
        <input id="includeDecksToggle" type="checkbox" ${collection.includesDecks ? "checked" : ""} />
        Count the ${summary.deck} card${summary.deck === 1 ? "" : "s"} that are in my decks
      </label>
      <div class="binder-note">${deckNote}${listNote}</div>`
    : listNote ? `<div class="binder-note">${listNote.trim()}</div>` : "";
  // Without this, a build with everything unticked is 99 basic lands and no reason why.
  const nothingCounted = collection.entries.length
    ? ""
    : `<div class="binder-note" role="alert">⚠️ Nothing is ticked, so there are no cards to build with. Tick at least one.</div>`;
  wrap.innerHTML = binderList + deckToggle + nothingCounted;
  wrap.classList.remove("hidden");
}

document.addEventListener("change", (event) => {
  const { id, dataset, checked } = event.target;
  const binder = dataset?.binder;
  if (id !== "includeDecksToggle" && binder === undefined) return;
  const current = getOwnedCollection();
  if (!current?.sourceRows) return;

  let { includesDecks: includeDecks, offBinders } = current;
  if (binder === undefined) includeDecks = checked;
  else {
    offBinders = offBinders.filter((name) => name !== binder.toLowerCase());
    if (!checked) offBinders.push(binder.toLowerCase());
  }
  setOwnedCollection(buildCollectionFromRows(current.sourceRows, { includeDecks, offBinders }));
  renderBinderOptions(getOwnedCollection());
  currentRunContext = null;
  resetCommanderScan();
  renderCommandersTab();
  const what = binder === undefined ? "cards in decks" : binder;
  showToast(checked ? `Counting ${what}.` : `Leaving out ${what}.`);
});

// The partner field's eligibility filter reads the current primary pick on
// every keystroke, so it is a live lookup rather than a captured value.
const partnerAutocomplete = createNameAutocomplete({
  input: partnerInput,
  list: partnerAutocompleteList,
  isEligible: (card) => isLegalCommanderPair(getCommanderCard(), card),
  loadingLabel: "Searching...",
  emptyLabel: "No legal partners found",
  onSelect: async (name) => {
    updateGenerateButtonState();
    setPartnerCard(await getCommander(name));
  }
});

const commanderAutocomplete = createNameAutocomplete({
  input: commanderInput,
  list: autocompleteList,
  isEligible: canBeActiveCommander,
  onSelect: async (name) => {
    updateGenerateButtonState();
    const card = await getCommander(name);
    setCommanderCard(card);
    refreshPartnerField(card);

    // "Partner with X" names its mate, so offer it already filled in.
    const namedMate = getNamedCommanderPartner(card);
    if (namedMate && !partnerInput.value.trim()) {
      const mate = await getCommander(namedMate);
      if (mate) {
        partnerInput.value = mate.name;
        setPartnerCard(mate);
      }
    }
  }
});

document.addEventListener("click", (event) => {
  if (!commanderAutocomplete.ownsEvent(event.target)) commanderAutocomplete.hide();
  if (!partnerAutocomplete.ownsEvent(event.target)) partnerAutocomplete.hide();
});

if (priorityButtonsWrap) {
  priorityButtonsWrap.addEventListener("click", (event) => {
    const button = event.target.closest(".priority-btn");
    if (!button) return;
    if (button.disabled) return;
    regenerateWithMode(button.dataset.mode);
  });
}

// Plan options: "Build this plan" rebuilds with the plan's themes as the focus;
// the form checks a plan of the player's own against the collection.
const planOptionsWrap = document.getElementById("planOptions");
if (planOptionsWrap) {
  planOptionsWrap.addEventListener("click", (event) => {
    const button = event.target.closest(".plan-btn");
    if (!button || !currentRunContext) return;
    regenerateWithMode(`theme:${button.dataset.focus}`);
  });
  planOptionsWrap.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!currentRunContext) return;
    const text = document.getElementById("customPlanInput")?.value || "";
    const custom = buildCustomPlan(
      text,
      currentRunContext.allOwnedCardData,
      currentRunContext.commanders.colors,
      currentRunContext.commanders.primary.name
    );
    if (!custom) return;
    renderPlanOptions(currentRunContext.planOptions || [], custom);
  });
}

// Deck Colors: a hybrid commander can be built in fewer colors; picking one rebuilds from the start (the pool, EDHREC
// legality, plans and mana base all depend on the colors). The full identity clears the choice.
const deckColorOptionsWrap = document.getElementById("deckColorOptions");
if (deckColorOptionsWrap) {
  deckColorOptionsWrap.addEventListener("click", (event) => {
    const button = event.target.closest(".deck-color-btn");
    if (!button || !currentRunContext || button.classList.contains("active")) return;
    const { names, identityColors } = currentRunContext.commanders;
    const colors = button.dataset.colors.split("");
    setDeckColorChoice(names, colors.join("") === identityColors.join("") ? null : colors);
    generateDeck();
  });
}

// Combo picker: the selects live inside #priorityButtons, which is redrawn on every build, so listen on the wrapper
// (declared in dom.js).
if (priorityButtonsWrap) {
  priorityButtonsWrap.addEventListener("change", (event) => {
    if (event.target.closest(".combo-select")) refreshComboControls(currentRunContext);
  });
  priorityButtonsWrap.addEventListener("click", (event) => {
    if (!event.target.closest("#comboBuildBtn") || !currentRunContext) return;
    const picks = Array.from(priorityButtonsWrap.querySelectorAll(".combo-select")).map((select) => select.value);
    const focus = buildComboFocus(picks);
    if (focus) regenerateWithFocus(focus);
  });
}

if (minimalBuildToggle) {
  minimalBuildToggle.addEventListener("click", () => {
    toggleMinimalBuild();
  });
}

if (curveFirstToggle) {
  curveFirstToggle.addEventListener("click", () => {
    toggleCurveFirst();
  });
}

if (eventEnginesToggle) {
  eventEnginesToggle.addEventListener("click", () => {
    toggleEventEngines();
  });
}

bindSupportSliders(rebuildForSupportSliders);
bindPreviewHoverImages();
bindCommandersTab();
bindThemeTab();
bindBottomUpTab();
hydrateCardCacheFromStorage();
loadPauperCommanderNames();
renderPreviewEmptyState();
renderCommandersTab();
updateGenerateButtonState();
