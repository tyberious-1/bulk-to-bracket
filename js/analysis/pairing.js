// Commander pairing rules.
//
// Several printed mechanics let a deck have two commanders. Each is detected from
// rules text -- which survives the persistent card cache -- plus the type line
// for the two "is a" checks.
//
// Scryfall's `keywords` array is deliberately NOT used: it tags every Friends
// forever card as "Partner", which would permit illegal pairs.
//
// Partner abilities never mix (rule 702.124f): plain Partner pairs with plain
// Partner, "Partner with X" only with X, and "Partner-[text]" only with the same
// text. So each is read from its own line, not from the word "partner" anywhere.
//
// Depends on: cards.js, text.js

function isBackgroundCard(card) {
  return /\bbackground\b/.test(getCardType(card));
}

function isTimeLordDoctor(card) {
  return getCardType(card).includes("time lord doctor");
}

// The [text] of a "Partner-[text]" ability: "friends forever", "survivors",
// "character select", "father & son". Empty when the card has none.
function getPartnerVariant(card) {
  const match = getCardText(card).match(/^partner\s*[\u2014\u2013-]\s*([^(\n]+)/m);
  return match ? match[1].trim() : "";
}

function hasPartnerWith(card) {
  return Boolean(getNamedCommanderPartner(card));
}

// Plain Partner only: the word alone on its line, before any reminder text.
function hasPartnerAbility(card) {
  return /^partner\s*(?:\(|$)/m.test(getCardText(card));
}

// "Partner with X" on both cards, each naming the other.
function areNamedPartners(a, b) {
  const nameOf = (card) => normalizeCardName(getPrimaryCardName(card.name));
  return getNamedCommanderPartner(a) === nameOf(b) && getNamedCommanderPartner(b) === nameOf(a);
}

function hasChooseABackground(card) {
  return /\bchoose a background\b/.test(getCardText(card));
}

// Apostrophe class rather than a literal, since printings vary between ' and .
function hasDoctorsCompanion(card) {
  return /\bdoctor.s companion\b/.test(getCardText(card));
}

function canHaveCommanderPartner(card) {
  if (!card) return false;
  return hasPartnerAbility(card) ||
    hasPartnerWith(card) ||
    Boolean(getPartnerVariant(card)) ||
    hasChooseABackground(card) ||
    isBackgroundCard(card) ||
    isTimeLordDoctor(card) ||
    hasDoctorsCompanion(card);
}

function isLegalCommanderPair(primary, partner) {
  if (!primary || !partner) return false;
  if (normalizeCardName(primary.name) === normalizeCardName(partner.name)) return false;

  const variant = getPartnerVariant(primary);
  if (variant && variant === getPartnerVariant(partner)) return true;
  if (areNamedPartners(primary, partner)) return true;
  if (hasPartnerAbility(primary) && hasPartnerAbility(partner)) return true;
  if (hasChooseABackground(primary) && isBackgroundCard(partner)) return true;
  if (isBackgroundCard(primary) && hasChooseABackground(partner)) return true;
  if (isTimeLordDoctor(primary) && hasDoctorsCompanion(partner)) return true;
  if (hasDoctorsCompanion(primary) && isTimeLordDoctor(partner)) return true;

  return false;
}

// Names the mechanic in play, for the second input's label.
function getCommanderPartnerLabel(card) {
  if (!card) return "";
  if (hasChooseABackground(card)) return "Background";
  if (isBackgroundCard(card)) return "Commander";
  if (isTimeLordDoctor(card)) return "Companion";
  if (hasDoctorsCompanion(card)) return "Doctor";
  if (getPartnerVariant(card) === "friends forever") return "Friends forever partner";
  if (hasPartnerAbility(card) || hasPartnerWith(card) || getPartnerVariant(card)) return "Partner";
  return "";
}

// "Partner with X" names its mate, so the UI can pre-fill it. Returns the name
// lowercased as it appears in rules text; Scryfall lookups are case-insensitive.
function getNamedCommanderPartner(card) {
  const match = getCardText(card).match(/^partner with ([^(\n]+)/m);
  return match ? match[1].trim() : "";
}
