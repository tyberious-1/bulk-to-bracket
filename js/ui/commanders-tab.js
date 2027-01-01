// The "Your Commanders" tab: every commander the uploaded collection owns,
// ranked by how many decks EDHREC has for it, with a match percentage fetched
// one commander at a time.
//
// Ranking is deliberately separate from matching. The ranking costs 32 requests
// for the whole list and caches for a week; a match costs one request per
// commander, so it happens only when asked for.
//
// Depends on: cache.js, commander-match.js, commander.js, csv.js, dom.js,
//   edhrec.js, scryfall.js, state.js, status.js, text.js

let ownedCommanders = [];
// Commanders EDHREC does not rank, found by reading the collection's card data
// rather than EDHREC's lists. Collection-wide rather than per-color, so the
// scan runs at most once and every colour filter afterwards is instant.
let unrankedCommanders = [];
let unrankedScanDone = false;
let commanderMatches = new Map();
let commanderSortMode = "decks";
let commanderScanBusy = false;
// Owned pairings (findOwnedCommanderPairings), read on demand, and which view the tab shows: "list" or "pairings".
let commanderPairings = null;
let commanderView = "list";

// Empty means no filter. "C" stands in for the colorless identity, which is the
// empty set of colors and so has no pip of its own to toggle.
let commanderColorFilter = new Set();
// Empty means no filter on color count. Values are 0-5 representing mono to 5-color.
let commanderColorCountFilter = new Set();

function activateTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.tab !== tabName);
  });

  if (tabName === "commanders") renderCommandersTab();
  if (tabName === "theme") renderThemeTab();
  if (tabName === "bottomup") renderBottomUpTab();
  if (tabName === "analytics") activateAnalyticsTab();
}

// A new collection invalidates everything derived from the old one: which
// commanders are owned, and every percentage measured against it. Without this
// the tab keeps rendering the previous upload's list, and the button that would
// rank the new one is hidden because that stale list is not empty.
//
// The rankings themselves are the same for every collection, so a cached copy
// rebuilds the list on the spot rather than asking to rank again.
function resetCommanderScan() {
  ownedCommanders = [];
  unrankedCommanders = [];
  unrankedScanDone = false;
  commanderMatches = new Map();
  commanderPairings = null;
  commanderView = "list";
  resetAnalyticsCache();
  if (typeof resetThemeTabSupport === "function") resetThemeTabSupport();
  if (typeof resetBottomUpTab === "function") resetBottomUpTab();

  const collection = getOwnedCollection();
  if (!collection) return;

  // EDHREC's rankings are full-Commander data (any rarity) with no PDH
  // equivalent -- under pauper format they're not just stale, they're the
  // wrong card pool entirely, so skip them the same way main.js skips the
  // EDHREC fetch for pauper builds.
  if (isPauperFormat()) return;

  const cached = readPersistedCommanderRankings();
  if (cached) ownedCommanders = findOwnedRankedCommanders(collection, cached);
}

function setCommanderScanBusy(busy) {
  commanderScanBusy = busy;
  document.querySelectorAll("#commandersPanel button").forEach((btn) => {
    btn.disabled = busy;
  });
}

function renderCommanderPips(colors) {
  const displayColors = sortColorsWubrg(colors);
  const pips = displayColors.length ? displayColors : ["C"];
  return pips
    .map((color) => `<span class="color-pip pip-${escapeHtml(color)}">${escapeHtml(color)}</span>`)
    .join("");
}

// A commander EDHREC has no page for is recorded so the row stops offering a
// button, but it has no percentage -- it is not a scored row.
function getCommanderMatchResult(commander) {
  const match = commanderMatches.get(commander.slug);
  return match && match !== "unavailable" ? match : null;
}

// When only color identity is selected: exact match (picking U and B = Dimir only).
// When color count is also selected: any commander with those colors and that count.
function matchesColorFilter(commander) {
  const colors = commander.colors || [];
  const hasColorCountFilter = commanderColorCountFilter.size > 0;

  if (commanderColorFilter.size) {
    if (commanderColorFilter.has("C")) {
      if (colors.length !== 0) return false;
    } else if (hasColorCountFilter) {
      // With color count filter: selected colors must all be present
      for (const color of commanderColorFilter) {
        if (!colors.includes(color)) return false;
      }
    } else {
      // Without color count filter: exact match on identity
      if (colors.length !== commanderColorFilter.size) return false;
      if (!colors.every((color) => commanderColorFilter.has(color))) return false;
    }
  }

  if (commanderColorCountFilter.size) {
    if (!commanderColorCountFilter.has(colors.length)) return false;
  }

  return true;
}

// Checked rows sort by match, and anything unchecked sinks below them -- an
// unchecked row is an unknown percentage, not a zero.
//
// Under pauper format there is no ranked (EDHREC) list at all -- the
// collection scan's format-aware canBeActiveCommander filter is the only
// source, so it stands in as the primary list rather than a long tail.
function getSortedCommanders() {
  const source = isPauperFormat() ? unrankedCommanders : ownedCommanders;
  const rows = source.filter(matchesColorFilter);
  if (commanderSortMode !== "match") return rows;

  return rows.sort((a, b) => {
    const left = getCommanderMatchResult(a);
    const right = getCommanderMatchResult(b);
    // Coverage caps at 100, so a raw candidate count separates the commanders
    // the collection can more than fill.
    if (left && right) {
      return right.percent - left.percent || right.usable - left.usable || b.decks - a.decks;
    }
    if (left) return -1;
    if (right) return 1;
    return b.decks - a.decks;
  });
}

// Only offered under a colour filter: unranked commanders are the long tail of
// the collection, and the unfiltered list is already every commander EDHREC
// ranks.
//
// Under pauper format, getSortedCommanders() already draws from
// unrankedCommanders directly (there's no ranked list to tail onto), so this
// returns nothing to avoid rendering the same rows twice under a second
// "Not ranked by EDHREC" heading.
function getFilteredUnrankedCommanders() {
  if (isPauperFormat()) return [];
  if (!commanderColorFilter.size) return [];
  return unrankedCommanders.filter(matchesColorFilter);
}

function findOwnedCommanderBySlugInList(slug, list) {
  return list.find((commander) => commander.slug === slug) || null;
}

function renderMatchCell(commander) {
  const match = commanderMatches.get(commander.slug);

  if (match === "unavailable") {
    return `<span class="match-empty">no EDHREC page</span>`;
  }

  if (!match) {
    return `<button class="match-btn" type="button" data-check-slug="${escapeHtml(commander.slug)}">Check</button>`;
  }

  return `
    <div class="match-value">${match.percent}%</div>
    <div class="match-detail">${match.usable} candidates / ${match.slots} slots</div>
  `;
}

// One row, ranked or not. An unranked commander has no deck count to show --
// EDHREC may still have a page for it, so the Check button is offered all the
// same and records "no EDHREC page" if there is none.
function renderCommanderRow(commander, position) {
  return `
    <tr${commander.unranked ? ` class="commander-unranked"` : ""}>
      <td class="col-rank">${position}</td>
      <td>
        <span class="commander-name">${escapeHtml(commander.name)}</span>
        ${commander.isPair ? `<span class="commander-tag">partners</span>` : ""}
      </td>
      <td class="col-colors">${renderCommanderPips(commander.colors)}</td>
      <td class="col-decks">${commander.unranked ? `<span class="match-empty">&mdash;</span>` : commander.decks.toLocaleString()}</td>
      <td class="col-match">${renderMatchCell(commander)}</td>
      <td class="col-build">
        <button class="build-btn" type="button" data-build-slug="${escapeHtml(commander.slug)}">Build</button>
      </td>
    </tr>
  `;
}

function renderCommandersTab() {
  const panel = document.getElementById("commandersPanel");
  if (!panel) return;

  const collection = getOwnedCollection();
  if (!collection) {
    panel.innerHTML = `
      <div class="empty-state">
        <p>Upload a ManaBox CSV on the Build a Deck tab, and every commander you
        own shows up here ranked by how many decks EDHREC has for it.</p>
      </div>
    `;
    return;
  }

  const pauper = isPauperFormat();
  const scanned = pauper ? unrankedScanDone : ownedCommanders.length > 0;

  if (!pauper && commanderView === "pairings" && commanderPairings) {
    panel.innerHTML = renderPairingsView();
    if (commanderScanBusy) setCommanderScanBusy(true);
    return;
  }

  if (!scanned) {
    panel.innerHTML = pauper
      ? `
      <div class="empty-state">
        <p>Find the uncommon creatures, Vehicles and Spacecraft in your collection that are eligible to
        lead a Pauper Commander deck. EDHREC has no Pauper Commander data, so
        this reads your collection's own card data instead.</p>
        <button id="findUnrankedBtn" type="button">Find my commanders</button>
      </div>
    `
      : `
      <div class="empty-state">
        <p>Rank the commanders in your collection against EDHREC's most-played
        lists. This reads 32 pages once and caches them for a week.</p>
        <button id="rankCommandersBtn" type="button">Rank my commanders</button>
        <p>Or see every Partner and Background pairing you own.</p>
        <button id="findPairingsBtn" type="button">Show my pairings</button>
      </div>
    `;
    return;
  }

  const rows = getSortedCommanders();
  const unrankedRows = getFilteredUnrankedCommanders();
  const checkedCount = [...rows, ...unrankedRows].filter(getCommanderMatchResult).length;
  const filtered = commanderColorFilter.size > 0;
  const canScanUnranked = pauper ? false : filtered && !unrankedScanDone;

  panel.innerHTML = `
    ${renderCommanderColorFilters()}

    <div class="commanders-toolbar">
      <div class="commanders-count">
        ${filtered && !pauper
          ? `${rows.length} of ${ownedCommanders.length} commanders shown${unrankedRows.length ? ` &middot; ${unrankedRows.length} unranked` : ""}`
          : `${rows.length} commanders owned`} &middot; ${checkedCount} checked
      </div>
      <div class="commanders-actions">
        ${pauper ? "" : `<button id="findPairingsBtn" type="button">Pairings</button>`}
        ${canScanUnranked ? `<button id="findUnrankedBtn" type="button">Find unranked commanders</button>` : ""}
        <button id="sortCommandersBtn" type="button">
          Sort by ${commanderSortMode === "match" ? "EDHREC decks" : "match"}
        </button>
        <button id="checkTopCommandersBtn" type="button">Check top 10</button>
        <button id="randomCommanderBtn" type="button">Random</button>
      </div>
    </div>

    <table class="commanders-table">
      <thead>
        <tr>
          <th class="col-rank">#</th>
          <th>Commander</th>
          <th class="col-colors">Colors</th>
          <th class="col-decks">EDHREC decks</th>
          <th class="col-match">Match</th>
          <th class="col-build"></th>
        </tr>
      </thead>
      <tbody>
        ${rows.length || unrankedRows.length ? "" : `
          <tr>
            <td colspan="6" class="commanders-empty">
              You own no commander of exactly that color identity.${canScanUnranked
                ? " Commanders EDHREC does not rank are not searched yet -- use Find unranked commanders."
                : ""}
            </td>
          </tr>
        `}
        ${rows.map((commander, index) => renderCommanderRow(commander, index + 1)).join("")}
        ${unrankedRows.length ? `
          <tr class="commanders-group">
            <td colspan="6">Not ranked by EDHREC &middot; ${unrankedRows.length} owned</td>
          </tr>
        ` : ""}
        ${unrankedRows.map((commander, index) => renderCommanderRow(commander, rows.length + index + 1)).join("")}
      </tbody>
    </table>
  `;

  if (commanderScanBusy) setCommanderScanBusy(true);
}

// The color and color-count filter rows, shared by the commander list and the pairings view (which filters on the
// pair's combined identity).
function renderCommanderColorFilters() {
  const filtered = commanderColorFilter.size > 0;
  return `
    <div class="color-filter">
      ${["C", "W", "U", "B", "R", "G"].map((color) => `
        <button
          class="color-pip pip-${color} color-pip-btn ${commanderColorFilter.has(color) ? "active" : ""}"
          type="button"
          data-filter-color="${color}"
          title="${color === "C" ? "Colorless commanders" : `Commanders whose identity is exactly this${commanderColorFilter.size ? " combination" : ""}`}"
        >${color}</button>
      `).join("")}
      ${filtered ? `<button id="clearColorFilterBtn" class="clear-filter-btn" type="button">Clear</button>` : ""}
    </div>

    <div class="color-count-filter">
      ${[
        { count: 0, label: "Colorless" },
        { count: 1, label: "Mono" },
        { count: 2, label: "Dual" },
        { count: 3, label: "Tri" },
        { count: 4, label: "4-Color" },
        { count: 5, label: "5-Color" }
      ].map(({ count, label }) => `
        <button
          class="color-count-btn ${commanderColorCountFilter.has(count) ? "active" : ""}"
          type="button"
          data-filter-count="${count}"
          title="${label}-color commanders"
        >${label}</button>
      `).join("")}
      ${commanderColorCountFilter.size > 0 ? `<button id="clearColorCountFilterBtn" class="clear-filter-btn" type="button">Clear</button>` : ""}
    </div>

  `;
}

// Pairings view: every owned commander that takes a second commander, each with the owned cards it can pair with. The
// color filters apply to the pair's combined identity. A pair's EDHREC deck count shows only when EDHREC's color pages
// rank that pair (most pairs are not ranked).
function renderPairingsView() {
  const groups = (commanderPairings || [])
    .map((group) => ({ ...group, mates: group.mates.filter((mate) => matchesColorFilter(mate)) }))
    .filter((group) => group.mates.length);
  const pairCount = groups.reduce((sum, group) => sum + group.mates.length, 0);

  return `
    ${renderCommanderColorFilters()}

    <div class="commanders-toolbar">
      <div class="commanders-count">${groups.length} commanders with a partner or Background &middot; ${pairCount} owned pairings</div>
      <div class="commanders-actions">
        <button id="showCommandersBtn" type="button">Back to commanders</button>
      </div>
    </div>

    ${groups.length ? "" : `<p class="commanders-empty">No owned pairing has that color identity.</p>`}
    ${groups.map((group) => `
      <details class="pairing-group">
        <summary>
          <span class="commander-name">${escapeHtml(group.name)}</span>
          <span class="col-colors">${renderCommanderPips(group.colors)}</span>
          <span class="commander-tag">${escapeHtml(group.label || "pair")}</span>
          <span class="pairing-count">${group.mates.length} owned</span>
        </summary>
        <table class="commanders-table">
          <thead>
            <tr><th>${escapeHtml(group.label || "Pair")}</th><th class="col-colors">Pair colors</th><th class="col-decks">EDHREC decks</th><th>What it adds</th><th class="col-build"></th></tr>
          </thead>
          <tbody>
            ${group.mates.map((mate) => `
              <tr>
                <td><span class="commander-name">${escapeHtml(mate.name)}</span></td>
                <td class="col-colors">${renderCommanderPips(mate.colors)}</td>
                <td class="col-decks">${mate.decks ? mate.decks.toLocaleString() : `<span class="match-empty">&mdash;</span>`}</td>
                <td class="pairing-text">${escapeHtml(mate.text.length > 160 ? mate.text.slice(0, 157) + "..." : mate.text)}</td>
                <td class="col-build">
                  <button class="build-btn" type="button" data-pair-lead="${escapeHtml(group.name)}" data-pair-mate="${escapeHtml(mate.name)}">Build</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </details>
    `).join("")}
  `;
}

// Pairings need every owned card's data (which cards take a partner, which are Backgrounds). That is the same
// collection read Find unranked commanders does: about 84 Scryfall requests cold, free after a build.
async function findOwnedPairings() {
  const collection = getOwnedCollection();
  if (!collection || commanderScanBusy) return;
  if (commanderPairings) {
    commanderView = "pairings";
    renderCommandersTab();
    return;
  }

  setCommanderScanBusy(true);
  try {
    updateProgress(5, "Reading your collection...");
    const cardData = await fetchCardDataBatchWithProgress(
      collection.uniqueRawNames,
      (done, total) => {
        updateProgress(5 + Math.floor((done / Math.max(total, 1)) * 90), "Reading your collection...", `${done} / ${total}`);
      }
    );
    commanderPairings = findOwnedCommanderPairings(collection, cardData, ownedCommanders);
    commanderView = "pairings";
    const pairCount = commanderPairings.reduce((sum, group) => sum + group.mates.length, 0);
    updateProgress(100, "Pairings found", `${commanderPairings.length} commanders, ${pairCount} pairings`);
    if (!commanderPairings.length) showToast("No owned commander with Partner or a Background pairing was found.");
  } catch (error) {
    console.error(error);
    showToast(error.message || "Unable to read the collection for pairings.");
    updateProgress(0, "Error");
  } finally {
    setCommanderScanBusy(false);
    renderCommandersTab();
  }
}

async function rankOwnedCommanders() {
  const collection = getOwnedCollection();
  if (!collection || commanderScanBusy) return;

  setCommanderScanBusy(true);
  try {
    let rankings = readPersistedCommanderRankings();

    if (!rankings) {
      updateProgress(10, "Reading EDHREC commander rankings...");
      rankings = await getEdhrecCommanderRankings((done, total) => {
        updateProgress(
          10 + Math.floor((done / Math.max(total, 1)) * 80),
          "Reading EDHREC commander rankings...",
          `${done} / ${total} color pages`
        );
      });
      if (rankings.length) persistCommanderRankings(rankings);
    }

    ownedCommanders = findOwnedRankedCommanders(collection, rankings);

    if (!ownedCommanders.length) {
      showToast("No EDHREC-ranked commanders found in this collection.");
      updateProgress(0, "Idle");
      return;
    }

    updateProgress(100, "Commanders ranked", `${ownedCommanders.length} owned`);
  } catch (error) {
    console.error(error);
    showToast(error.message || "Unable to read EDHREC commander rankings.");
    updateProgress(0, "Error");
  } finally {
    setCommanderScanBusy(false);
    renderCommandersTab();
  }
}

// The one place this tab pays for Scryfall data.
//
// Ranking reads names alone; deciding whether an unlisted card could be a
// commander needs the card. That is the whole collection hydrated -- about 84
// requests cold, but free after a build, which fills the same persisted cache
// with every owned name. Kept behind a button for the cold case.
async function scanUnrankedCommanders() {
  const collection = getOwnedCollection();
  if (!collection || commanderScanBusy) return;

  setCommanderScanBusy(true);
  try {
    updateProgress(5, "Reading your collection...");
    const cardData = await fetchCardDataBatchWithProgress(
      collection.uniqueRawNames,
      (done, total) => {
        updateProgress(
          5 + Math.floor((done / Math.max(total, 1)) * 90),
          "Reading your collection...",
          `${done} / ${total}`
        );
      }
    );

    unrankedCommanders = findOwnedUnrankedCommanders(collection, cardData, ownedCommanders);
    unrankedScanDone = true;

    const pauper = isPauperFormat();
    updateProgress(
      100,
      "Collection scanned",
      pauper ? `${unrankedCommanders.length} eligible commanders` : `${unrankedCommanders.length} unranked commanders`
    );
    if (!unrankedCommanders.length) {
      showToast(pauper
        ? "No uncommon creatures, Vehicles or Spacecraft eligible to be a Pauper Commander were found in this collection."
        : "Every commander you own is already ranked by EDHREC.");
    }
  } catch (error) {
    console.error(error);
    showToast(error.message || "Unable to scan the collection for commanders.");
    updateProgress(0, "Error");
  } finally {
    setCommanderScanBusy(false);
    renderCommandersTab();
  }
}

// One commander: its recommendation pool from EDHREC, then card data for just
// the owned slice of that pool. The card cache is shared with the build flow,
// so a commander checked after a build costs no Scryfall traffic at all.
async function checkCommanderMatch(commander) {
  const collection = getOwnedCollection();
  if (!collection) return;

  const pool = await getEdhrecCommanderPool(commander.slug);
  if (!pool || !pool.cards.length) {
    commanderMatches.set(commander.slug, "unavailable");
    return;
  }

  const ownedPoolNames = pool.cards
    .map((entry) => entry.name)
    .filter((name) => hasOwnedCard(collection, name));

  const cardData = await fetchCardDataBatchWithProgress(
    [...ownedPoolNames, ...commander.names],
    null
  );

  commanderMatches.set(commander.slug, computeCommanderMatch(commander, pool, collection, cardData));
}

async function checkCommanderMatches(commanders) {
  if (commanderScanBusy) return;

  const pending = commanders.filter((commander) => !commanderMatches.get(commander.slug));
  if (!pending.length) return;

  setCommanderScanBusy(true);
  try {
    let done = 0;
    for (const commander of pending) {
      updateProgress(
        Math.floor((done / pending.length) * 100),
        "Checking collection match...",
        commander.name
      );
      await checkCommanderMatch(commander);
      done += 1;
      renderCommandersTab();
    }
    updateProgress(100, "Match check complete", `${done} checked`);
  } catch (error) {
    console.error(error);
    showToast(error.message || "Unable to check that commander.");
    updateProgress(0, "Error");
  } finally {
    setCommanderScanBusy(false);
    renderCommandersTab();
  }
}

// Hand a commander to the build flow: fill the fields the same way picking it
// from the autocomplete would, so the partner row and button state follow.
async function buildFromCommander(commander) {
  activateTab("build");

  commanderInput.value = commander.names[0];
  const card = await getCommander(commander.names[0]);
  setCommanderCard(card);
  refreshPartnerField(card);

  if (commander.isPair && commander.names[1]) {
    partnerInput.value = commander.names[1];
    setPartnerCard(await getCommander(commander.names[1]));
  }

  updateGenerateButtonState();
  showToast(`${commander.name} loaded. Upload is already set -- hit Generate Deck.`);
}

function pickRandomCommander() {
  const rows = getSortedCommanders();
  const unrankedRows = getFilteredUnrankedCommanders();
  const allVisible = [...rows, ...unrankedRows];

  if (!allVisible.length) {
    showToast("No commanders to pick from. Try removing the color filter or ranking your commanders.");
    return;
  }

  const random = allVisible[Math.floor(Math.random() * allVisible.length)];
  buildFromCommander(random);
}

function findOwnedCommanderBySlug(slug) {
  return findOwnedCommanderBySlugInList(slug, ownedCommanders)
    || findOwnedCommanderBySlugInList(slug, unrankedCommanders);
}

function bindCommandersTab() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });

  const panel = document.getElementById("commandersPanel");
  if (!panel) return;

  panel.addEventListener("click", (event) => {
    if (event.target.id === "rankCommandersBtn") {
      rankOwnedCommanders();
      return;
    }

    if (event.target.id === "findPairingsBtn") {
      findOwnedPairings();
      return;
    }

    if (event.target.id === "showCommandersBtn") {
      commanderView = "list";
      renderCommandersTab();
      return;
    }

    const pairLead = event.target.dataset?.pairLead;
    if (pairLead) {
      const mate = event.target.dataset.pairMate;
      buildFromCommander({ name: `${pairLead} + ${mate}`, names: [pairLead, mate], isPair: true });
      return;
    }

    if (event.target.id === "findUnrankedBtn") {
      scanUnrankedCommanders();
      return;
    }

    // Colorless is the empty identity, so it cannot be held alongside a color.
    const filterColor = event.target.dataset?.filterColor;
    if (filterColor) {
      if (commanderColorFilter.has(filterColor)) commanderColorFilter.delete(filterColor);
      else if (filterColor === "C") commanderColorFilter = new Set(["C"]);
      else {
        commanderColorFilter.delete("C");
        commanderColorFilter.add(filterColor);
      }
      renderCommandersTab();
      return;
    }

    if (event.target.id === "clearColorFilterBtn") {
      commanderColorFilter = new Set();
      renderCommandersTab();
      return;
    }

    const filterCount = event.target.dataset?.filterCount;
    if (filterCount !== undefined) {
      const count = parseInt(filterCount);
      if (commanderColorCountFilter.has(count)) commanderColorCountFilter.delete(count);
      else commanderColorCountFilter.add(count);
      renderCommandersTab();
      return;
    }

    if (event.target.id === "clearColorCountFilterBtn") {
      commanderColorCountFilter = new Set();
      renderCommandersTab();
      return;
    }

    if (event.target.id === "sortCommandersBtn") {
      commanderSortMode = commanderSortMode === "match" ? "decks" : "match";
      renderCommandersTab();
      return;
    }

    if (event.target.id === "checkTopCommandersBtn") {
      checkCommanderMatches(getSortedCommanders().slice(0, 10));
      return;
    }

    if (event.target.id === "randomCommanderBtn") {
      pickRandomCommander();
      return;
    }

    const checkSlug = event.target.dataset?.checkSlug;
    if (checkSlug) {
      const commander = findOwnedCommanderBySlug(checkSlug);
      if (commander) checkCommanderMatches([commander]);
      return;
    }

    const buildSlug = event.target.dataset?.buildSlug;
    if (buildSlug) {
      const commander = findOwnedCommanderBySlug(buildSlug);
      if (commander) buildFromCommander(commander);
    }
  });
}
