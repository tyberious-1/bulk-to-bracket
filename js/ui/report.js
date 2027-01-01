// The Deck Report panel: skeletons, empty/error states, stat cards, bracket
// badge, game changers, build breakdown, and warnings.
//
// Depends on: bracket.js, deck-stats.js, dom.js, text.js

function renderLoadingState() {
  const preview = document.getElementById("exportPreview");

  if (deckStats) {
    deckStats.innerHTML = `
      <div class="stat-skeleton-row">
        <div class="skeleton skeleton-title"></div>
        <div class="skeleton skeleton-pill"></div>
      </div>
      <div class="stat-grid">
        <div class="skeleton skeleton-stat"></div>
        <div class="skeleton skeleton-stat"></div>
        <div class="skeleton skeleton-stat"></div>
        <div class="skeleton skeleton-stat"></div>
      </div>
    `;
  }

  if (preview) {
    preview.innerHTML = `
      <div class="preview-section fade-up">
        <div class="skeleton skeleton-section-title"></div>
        <div class="skeleton skeleton-line"></div>
        <div class="skeleton skeleton-line"></div>
        <div class="skeleton skeleton-line short"></div>
      </div>
      <div class="preview-section fade-up">
        <div class="skeleton skeleton-section-title"></div>
        <div class="skeleton skeleton-line"></div>
        <div class="skeleton skeleton-line"></div>
        <div class="skeleton skeleton-line short"></div>
      </div>
    `;
  }
}

function renderPreviewEmptyState(message = "Build a deck to see the grouped preview.") {
  const preview = document.getElementById("exportPreview");
  if (!preview) return;
  preview.innerHTML = `
    <div class="empty-state-card fade-up">
      <div class="empty-state-icon">🃏</div>
      <div class="empty-state-title">Nothing to preview yet</div>
      <div class="empty-state-copy">${escapeHtml(message)}</div>
    </div>
  `;
}

function renderPreviewErrorState(message = "Something went wrong while preparing the preview.") {
  const preview = document.getElementById("exportPreview");
  if (!preview) return;
  preview.innerHTML = `
    <div class="error-state-card fade-up">
      <div class="empty-state-icon">⚠️</div>
      <div class="empty-state-title">Preview failed</div>
      <div class="empty-state-copy">${escapeHtml(message)}</div>
    </div>
  `;
}

function renderDeckStats(deck, commanderName, bracketInfo) {
  if (!deckStats) return;

  const typeCounts = countByType(deck);
  const total = deck?.length || 0;

  deckStats.innerHTML = `
    <div class="stat-panel-header fade-up">
      <div>
        <div class="eyebrow">Deck Snapshot</div>
        <div class="stat-panel-title">${escapeHtml(commanderName || "Commander Deck")}</div>
      </div>
      ${bracketInfo ? `<div class="mini-badge">Bracket ${escapeHtml(String(bracketInfo.bracket ?? "-"))}</div>` : ""}
    </div>
    <div class="stat-grid">
      <div class="stat-card fade-up"><div class="stat-label">Cards</div><div class="stat-value">${total}</div></div>
      <div class="stat-card fade-up"><div class="stat-label">Lands</div><div class="stat-value">${typeCounts.Land}</div></div>
      <div class="stat-card fade-up"><div class="stat-label">Creatures</div><div class="stat-value">${typeCounts.Creature}</div></div>
      <div class="stat-card fade-up"><div class="stat-label">Avg MV</div><div class="stat-value">${averageManaValue(deck)}</div></div>
    </div>
  `;
}

function displayDeckSummary(deck, commanderName, commanderColors) {
  const summary = document.getElementById("deckSummary");
  if (summary) summary.innerHTML = "";
}

// The combos behind a bracket, each linked to its page, with the credit Commander Spellbook's terms ask for.
function renderComboList(combos) {
  if (!combos.length) return "";
  const list = (items) => items
    .map(({ cards, url }) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(cards.join(" + "))}</a>`)
    .join("<br>");
  const firm = combos.filter((combo) => combo.level > 0);
  const maybe = combos.filter((combo) => combo.level === 0);
  return `<div class="power-card-subtitle power-card-reason" id="bracketCombos">${[
    firm.length ? `Two-card combos in this deck:<br>${list(firm)}` : "",
    maybe.length ? `Could combo with a little help, so talk it over with your table. Not counted in the bracket:<br>${list(maybe)}` : "",
    `Combo data from <a href="https://commanderspellbook.com" target="_blank" rel="noopener noreferrer">Commander Spellbook</a>.`
  ].filter(Boolean).join("<br>")}</div>`;
}

function displayDeckBracket(bracketInfo) {
  const el = document.getElementById("deckBracket");
  const badgeClass =
    bracketInfo.bracket === 1 ? "badge-b1" :
    bracketInfo.bracket === 2 ? "badge-b2" :
    bracketInfo.bracket === 3 ? "badge-b3" :
    bracketInfo.bracket === 4 ? "badge-b4" :
    "badge-b5";

  el.innerHTML = `
    <div class="power-card fade-up">
      <div class="power-card-copy">
        <div class="power-card-label">Deck Bracket</div>
        <div class="power-card-subtitle">A quick strength estimate based on your final list.</div>
      </div>
      <div class="badge ${badgeClass}">${escapeHtml(bracketInfo.label)}</div>
      <div class="power-card-subtitle power-card-reason" id="bracketReason">${escapeHtml(describeBracketReason(bracketInfo))}</div>
      ${renderComboList(bracketInfo.combos)}
    </div>
  `;
}

function displayGameChangers(bracketInfo) {
  const el = document.getElementById("deckGameChangers");
  if (!bracketInfo.gameChangers.length) {
    el.innerHTML = `
      <div class="info-card fade-up">
        <div class="info-card-title">Game Changers</div>
        <div class="info-card-copy">None detected in this build.</div>
      </div>
    `;
    return;
  }

  el.innerHTML = `
    <div class="info-card fade-up">
      <div class="info-card-title">Game Changers (${bracketInfo.gameChangers.length})</div>
      <div class="info-card-copy">${escapeHtml(bracketInfo.gameChangers.join(", "))}</div>
    </div>
  `;
}

const SUPPORT_ROLE_LABELS = {
  ramp: "Ramp",
  draw: "Card Draw",
  removal: "Removal",
  wipe: "Board Wipes"
};

// Two numbers per row: the cards whose main job this is, and -- where they
// differ -- how many contribute to it at all, counting cards that do two jobs.
// targets: what this build aimed for (getSupportTargets), sliders included.
function displaySupportPackage(deck, targets) {
  const el = document.getElementById("supportPackage");
  if (!el) return;

  const counts = getSupportPackageCounts(deck);

  el.innerHTML = `
    <div class="info-card fade-up">
      <div class="info-card-title">Support Package</div>
      <div class="info-card-copy">How many cards do each job, against what this build aimed for. A card that does two jobs counts for both.</div>
      <div class="support-grid">
        ${Object.keys(SUPPORT_ROLE_LABELS).map((role) => {
          const { primary, total } = counts[role];
          const target = targets[role];
          const short = total < target;
          const cards = getCardsForRole(deck, role);
          return `
            <details class="support-row">
              <summary>
                <span class="support-arrow">▼</span>
                <span class="support-label">${escapeHtml(SUPPORT_ROLE_LABELS[role])}</span>
                <span class="support-counts">
                  <strong class="${short ? "support-short" : ""}">${total}</strong>
                  <span class="support-target">of ${target}</span>
                  ${total > primary ? `<span class="support-secondary">${primary} as main job</span>` : ""}
                </span>
              </summary>
              <div class="support-cardlist">
                ${cards.primary.map((name) => `<span class="support-card">${escapeHtml(name)}</span>`).join("")}
                ${cards.secondary.map((name) => `<span class="support-card support-card-secondary">${escapeHtml(name)} <span class="support-card-tag">secondary</span></span>`).join("")}
                ${!cards.primary.length && !cards.secondary.length ? `<span class="support-cardlist-empty">No cards fill this role.</span>` : ""}
              </div>
            </details>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

// The sliders in the Build Mode panel. baseTargets: the numbers with every slider in the middle.
function renderSupportSliders(baseTargets, deck) {
  const wrap = document.getElementById("supportSliders");
  if (!wrap) return;
  const adjust = getSupportAdjust();
  const nonland = (deck || []).filter((card) => card.role !== "land");

  // Built once and updated after that, so a rebuild does not take the slider out from under a finger or the keyboard.
  if (!wrap.querySelector("input")) {
    wrap.innerHTML = `
      <h3 class="support-slider-heading">Support cards</h3>
      ${Object.keys(SUPPORT_ROLE_LABELS).map((role) => `
        <label class="support-slider">
          <span class="support-slider-label">${escapeHtml(SUPPORT_ROLE_LABELS[role])}</span>
          <input type="range" step="1" data-support-role="${role}" />
          <output class="support-slider-value"></output>
        </label>`).join("")}
      <p class="support-slider-room"></p>
      <button type="button" class="mode-toggle-btn" data-support-reset>Back to normal</button>`;
  }
  for (const input of wrap.querySelectorAll("[data-support-role]")) {
    const base = baseTargets[input.dataset.supportRole];
    input.dataset.base = base;
    input.min = -Math.min(SUPPORT_ADJUST_MAX, base);
    input.max = SUPPORT_ADJUST_MAX;
    input.value = adjust[input.dataset.supportRole];
  }
  wrap.dataset.nonland = nonland.length;
  wrap.dataset.themeOnly = nonland.filter((card) => !(card.roles || []).length).length;
  updateSupportSliderText(wrap, false);
}

// moved: the player is dragging, so the deck on screen no longer matches the sliders.
function updateSupportSliderText(wrap, moved) {
  let asked = 0;
  for (const input of wrap.querySelectorAll("[data-support-role]")) {
    const value = Number(input.value);
    const target = Number(input.dataset.base) + value;
    asked += target;
    const text = value ? `${target} (${value > 0 ? "+" : ""}${value})` : `${target}`;
    input.closest(".support-slider").querySelector("output").textContent = text;
    input.setAttribute("aria-valuetext", `${target} cards`);
  }
  const nonland = Number(wrap.dataset.nonland);
  wrap.querySelector(".support-slider-room").textContent = moved
    ? `Asking for ${asked} support cards out of about ${nonland} nonland cards.`
    : `This deck: ${wrap.dataset.themeOnly} of ${nonland} nonland cards do no support job: they are there for the theme or because they are popular with this commander. The rest do a support job, and some do both.`;
}

function bindSupportSliders(onChange) {
  const wrap = document.getElementById("supportSliders");
  if (!wrap) return;
  wrap.addEventListener("input", () => updateSupportSliderText(wrap, true));
  wrap.addEventListener("change", (event) => {
    const role = event.target.dataset.supportRole;
    if (!role) return;
    setSupportAdjust(role, event.target.value);
    onChange();
  });
  wrap.addEventListener("click", (event) => {
    if (!event.target.closest("[data-support-reset]")) return;
    for (const input of wrap.querySelectorAll("[data-support-role]")) {
      setSupportAdjust(input.dataset.supportRole, 0);
      input.value = 0;
    }
    updateSupportSliderText(wrap, true);
    onChange();
  });
}

function displayBuildBreakdown(deck, engineNote, eventNote = null) {
  const el = document.getElementById("buildBreakdown");

  const edhrecCount = deck.filter((c) => c.source === "edhrec").length;
  // Split by theme fit rather than by card type: the backfill is gated on
  // theme now, so "how many slots did the gate hold for" is the number worth
  // reading. A generic count above zero means the collection ran out of
  // on-theme cards, not that the builder chose to wander.
  const themeFallbackCount = deck.filter((c) => c.source === "fallback-theme").length;
  const genericFallbackCount = deck.filter((c) => c.source === "fallback-generic").length;
  const funPickCount = deck.filter((c) => c.source === "fun-pick").length;
  const nonbasicCount = deck.filter((c) => c.source === "nonbasic-land").length;
  const basicCount = deck.filter((c) => c.source === "basic-land").length;
  const engineHtml = engineNote && engineNote.items.length
    ? `<div class="build-breakdown-note"><strong>${escapeHtml(engineNote.label)}:</strong> ${engineNote.items.map((item) => escapeHtml(describeEngineEnablerItem(item))).join(", ")}</div>`
    : "";
  const eventHtml = eventNote && eventNote.items.length
    ? `<div class="build-breakdown-note"><strong>${escapeHtml(eventNote.label)}:</strong> ${eventNote.items.map((item) => escapeHtml(describeEngineEnablerItem(item))).join(", ")}${eventNote.more ? `, +${eventNote.more} more` : ""}</div>`
    : "";

  el.innerHTML = `
    <div class="info-card fade-up">
      <div class="info-card-title">Build Breakdown</div>
      <div class="build-breakdown-grid">
        <div class="build-breakdown-item"><span>EDHREC Matches</span><strong>${edhrecCount}</strong></div>
        <div class="build-breakdown-item"><span>On-Theme Fallbacks</span><strong>${themeFallbackCount}</strong></div>
        <div class="build-breakdown-item"><span>Generic Fallbacks</span><strong>${genericFallbackCount}</strong></div>
        ${funPickCount ? `<div class="build-breakdown-item"><span>Fun Picks</span><strong>${funPickCount}</strong></div>` : ""}
        <div class="build-breakdown-item"><span>Nonbasic Lands</span><strong>${nonbasicCount}</strong></div>
        <div class="build-breakdown-item"><span>Basic Lands</span><strong>${basicCount}</strong></div>
      </div>
      ${engineHtml}
      ${eventHtml}
    </div>
  `;
}

function displayWarnings(warnings) {
  const el = document.getElementById("warningsPanel");
  el.innerHTML = "";

  const title = document.createElement("div");
  title.className = "info-card-title";
  title.textContent = "Warnings / Confidence Notes";

  const card = document.createElement("div");
  card.className = "info-card fade-up";
  card.appendChild(title);

  if (!warnings.length) {
    const copy = document.createElement("div");
    copy.className = "info-card-copy";
    copy.textContent = "No major structural issues detected.";
    card.appendChild(copy);
    el.appendChild(card);
    return;
  }

  warnings.forEach((warning) => {
    const line = document.createElement("div");
    line.className = "warning-line";
    line.textContent = `• ${warning}`;
    card.appendChild(line);
  });

  el.appendChild(card);
}

// Separate from displayWarnings on purpose: this isn't a structural issue
// with the finished deck, it's a nudge toward a different build mode, so it
// lives in its own banner rather than reading like one more warning line.
function displayMinimalBuildHint(fallbackGenericRatio, minimalBuildActive) {
  const el = document.getElementById("buildModeHint");
  if (!el) return;

  el.innerHTML = "";

  if (minimalBuildActive || !(fallbackGenericRatio > 0)) {
    el.classList.add("hidden");
    return;
  }

  el.classList.remove("hidden");
  el.textContent = "Low theme-match confidence for this commander — try Minimal Build for a short, EDHREC-first support package instead of a full 99-card list.";
}
