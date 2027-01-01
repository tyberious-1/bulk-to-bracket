// Deck export: the plain-text Moxfield list, the grouped visual preview,
// and the copy-to-clipboard button.
//
// Depends on: cards.js, constants.js, deck.js, hover-preview.js, report.js,
//   status.js, text.js

// The card's own page when the caller has it (deck entries do not carry it), else a search by exact name. That search also
// returns a two-part card with this name on one half (Joined Researchers // Secret Rendezvous for Secret Rendezvous), so a
// one-part name leaves two-part names out.
function scryfallCardUrl(cardName, card) {
  const page = String(card?.scryfallUrl || "");
  if (page.startsWith("https://scryfall.com/")) return page;
  const onePart = String(cardName).includes("//") ? "" : ' -name:"//"';
  return `${SCRYFALL_CARD_SEARCH}${encodeURIComponent(`"${cardName}"${onePart}`)}`;
}

// Scryfall searches that list the commander(s) and every nonland pick, so the player
// can scan the card text in one place. Lands are left out on purpose: the picks are what
// is worth spot-checking. Scryfall cuts a query off near 1,000 characters, so a full deck
// comes back as a few searches, each covering a share of the cards. Empty array when
// there is nothing to show.
//
// A one-part card is searched with two-part names left out, because an exact name also matches either half of a two-part
// card. Two-part picks are searched by front face; commanders stay plain since their name may be a front face alone.
function scryfallDeckSearchUrls(deck, commanderNames) {
  if (!deck?.length) return [];
  const leaders = (Array.isArray(commanderNames) ? commanderNames : [commanderNames]).filter(Boolean);
  const plain = [];
  const onePart = [];
  const seen = new Set();
  const add = (name, isLeader) => {
    const front = getPrimaryCardName(name);
    const key = normalizeCardName(front);
    if (!key || seen.has(key)) return;
    seen.add(key);
    (isLeader || String(name).includes("//") ? plain : onePart).push(`!"${front}"`);
  };
  leaders.forEach((name) => add(name, true));
  for (const item of mergeDeckCounts(deck)) {
    if (/\bland\b/.test(item.type)) continue;
    add(item.name, false);
  }

  const buildQuery = (group) => [
    ...group.plain,
    ...(group.onePart.length ? [`((${group.onePart.join(" or ")}) -name:"//")`] : [])
  ].join(" or ");
  const queries = [];
  let group = { plain: [], onePart: [] };
  for (const [kind, terms] of [["plain", plain], ["onePart", onePart]]) {
    for (const term of terms) {
      const next = { ...group, [kind]: [...group[kind], term] };
      if (buildQuery(group) && buildQuery(next).length > SCRYFALL_QUERY_LIMIT) {
        queries.push(buildQuery(group));
        group = { plain: [], onePart: [], [kind]: [term] };
      } else {
        group = next;
      }
    }
  }
  if (buildQuery(group)) queries.push(buildQuery(group));
  return queries.map((query) => `${SCRYFALL_SEARCH_BASE}${encodeURIComponent(query)}&unique=cards&order=name`);
}

// Decklists name a two-faced card by its front face. Scryfall hands us
// "Front // Back", so trim to the front face here -- the grouped preview above
// still shows the full name.
function generateMoxfieldExport(deck, commanderNames) {
  const leaders = Array.isArray(commanderNames) ? commanderNames : [commanderNames];
  const merged = mergeDeckCounts(deck);
  const lines = leaders
    .filter(Boolean)
    .map((name) => `1 ${getPrimaryCardName(name)}`);
  for (const item of merged) {
    lines.push(`${item.count} ${getPrimaryCardName(item.name)}`);
  }
  return lines.join("\n");
}

function updateScryfallDeckLinks(deck, commanderName) {
  const box = document.getElementById("scryfallDeckLinks");
  if (!box) return;
  const urls = scryfallDeckSearchUrls(deck, commanderName);
  box.innerHTML = "";
  box.classList.toggle("hidden", !urls.length);
  urls.forEach((url, index) => {
    const link = document.createElement("a");
    link.className = "preview-link";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = urls.length === 1
      ? "View picks on Scryfall"
      : `Scryfall picks, part ${index + 1} of ${urls.length}`;
    box.appendChild(link);
  });
}

function displayExportPreview(deck, commanderName, commanderThemes, strategyProfile, commanderColors) {
  const preview = document.getElementById("exportPreview");
  preview.innerHTML = "";
  updateScryfallDeckLinks(deck, commanderName);

  if (!deck?.length) {
    bindPreviewHoverImages();
    renderPreviewEmptyState();
    return;
  }

  const leaders = (Array.isArray(commanderName) ? commanderName : [commanderName]).filter(Boolean);
  const commanderSection = document.createElement("div");
  commanderSection.className = "preview-section fade-up";
  commanderSection.innerHTML = `<div class="preview-section-title">${leaders.length > 1 ? "Commanders" : "Commander"}</div>`;
  for (const leaderName of leaders) {
    const commanderLine = document.createElement("div");
    commanderLine.className = "preview-line";
    const commanderSourceCard = deck.find((card) => normalizeCardName(card.name) === normalizeCardName(leaderName));
    commanderLine.innerHTML = `<span class="preview-qty">1</span> ${renderPreviewCardLink(
      leaderName,
      scryfallCardUrl(leaderName),
      getCardImageUrl(commanderSourceCard)
    )}`;
    commanderSection.appendChild(commanderLine);
  }
  preview.appendChild(commanderSection);

  const merged = mergeDeckCounts(deck);
  const sections = new Map();

  for (const item of merged) {
    const section = getCardSection(item.type);
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(item);
  }

  const sectionOrder = ["Creatures", "Artifacts", "Enchantments", "Planeswalkers", "Instants", "Sorceries", "Lands", "Other"];
  let renderedSections = 0;

  for (const sectionName of sectionOrder) {
    const items = sections.get(sectionName);
    if (!items || !items.length) continue;

    renderedSections += 1;
    const section = document.createElement("div");
    section.className = "preview-section fade-up";
    section.innerHTML = `<div class="preview-section-title">${escapeHtml(sectionName)} <span class="preview-count">${items.reduce((sum, item) => sum + item.count, 0)}</span></div>`;

    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "preview-row";

      const line = document.createElement("div");
      line.className = "preview-line";

      const sourceCard = deck.find((c) => normalizeCardName(c.name) === normalizeCardName(item.name));
      line.innerHTML = `<span class="preview-qty">${item.count}</span> ${renderPreviewCardLink(
        item.name,
        scryfallCardUrl(item.name),
        getCardImageUrl(sourceCard)
      )}`;
      row.appendChild(line);

      const reasons = sourceCard
        ? generateCardReasons(sourceCard, commanderThemes, strategyProfile, commanderColors).map(formatThemeLabel)
        : (item.reasons || []).map(formatThemeLabel);

      if (reasons.length) {
        const badges = document.createElement("div");
        badges.className = "reason-badges";
        reasons.forEach((reason) => {
          const badge = document.createElement("span");
          badge.className = "reason-badge";
          badge.textContent = reason;
          badges.appendChild(badge);
        });
        row.appendChild(badges);
      }

      section.appendChild(row);
    });

    preview.appendChild(section);
  }

  if (renderedSections === 0) {
    renderPreviewErrorState("The deck preview did not contain any grouped cards.");
    return;
  }

  bindPreviewHoverImages();
}

function displayMoxfieldExport(deck, commanderName, commanderThemes, strategyProfile, commanderColors) {
  document.getElementById("moxfieldExport").value = generateMoxfieldExport(deck, commanderName);
  displayExportPreview(deck, commanderName, commanderThemes, strategyProfile, commanderColors);
}

// Copies through a selected text box, for browsers that refuse the clipboard API. True only when the browser says it copied.
function copyTextWithSelection(text, doc = document) {
  const box = doc.createElement("textarea");
  box.value = text;
  box.setAttribute("readonly", "");
  box.style.position = "fixed";
  box.style.opacity = "0";
  doc.body.appendChild(box);
  box.select();
  try {
    return Boolean(doc.execCommand("copy"));
  } catch (error) {
    return false;
  } finally {
    box.remove();
  }
}

async function copyTextAndReport(text, copiedMessage) {
  let copied = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    copied = copyTextWithSelection(text);
  }
  showToast(copied ? copiedMessage : "Copy failed. Select the text and copy it yourself.");
}

async function copyMoxfieldExport() {
  const box = document.getElementById("moxfieldExport");
  if (!box.value.trim()) return;

  await copyTextAndReport(box.value, "Decklist copied.");
}

async function copyPreviewText() {
  const preview = document.getElementById("exportPreview");
  if (!preview.textContent.trim()) return;

  await copyTextAndReport(preview.textContent, "Preview copied.");
}
