// Mutable state shared across module boundaries. Accessor functions rather
// than an exported binding, because imported `let` bindings are read-only
// for the importing module.
//
// State used by only one module (autocomplete timers, chart instances, the
// active run context) stays private to that module.

let currentThemeFocus = "";

function getCurrentThemeFocus() {
  return currentThemeFocus;
}

function setCurrentThemeFocus(theme) {
  currentThemeFocus = String(theme || "");
}

// Minimal Build mode: skip theme-based collection backfill and fill leftover
// slots straight from EDHREC's own ranking instead. Opt-in only, toggled from
// its own control rather than folded into the theme-focus buttons above.
let minimalBuildEnabled = false;

function getMinimalBuildEnabled() {
  return minimalBuildEnabled;
}

function setMinimalBuildEnabled(enabled) {
  minimalBuildEnabled = Boolean(enabled);
}

// Curve First mode: a personal preference toggle (not a public format) that
// caps ramp and board wipes and boosts draw/removal targets. See
// dev/docs/superpowers/specs/2026-10-12-curve-first-build-mode-theorycraft.md.
let curveFirstEnabled = false;

// Event engines: cards that cause the events a commander's own abilities run on score a little.
// On by default; the build-mode switch turns it off, and a build then runs without any event.
let eventEnginesEnabled = true;

// Machine Build: fill the deck by how cards feed each other (machine.js event chains) instead of by role and type quotas.
// Off by default since 2026-12-30: Seth compared both on the live site and the older builder came out better. The toggle
// still turns it on. (It was the default from 2026-12-06.)
const MACHINE_BUILD_DEFAULT = false;
let machineBuildEnabled = MACHINE_BUILD_DEFAULT;

function getMachineBuildEnabled() {
  return machineBuildEnabled;
}

function setMachineBuildEnabled(enabled) {
  machineBuildEnabled = Boolean(enabled);
}

// Support sliders: how many more or fewer ramp, draw, removal and wipe cards the player wants than the normal number.
// 0 is the middle. Like the build-mode switches, they hold for the session and reset on reload.
const supportAdjust = { ramp: 0, draw: 0, removal: 0, wipe: 0 };

function getSupportAdjust() {
  return { ...supportAdjust };
}

function setSupportAdjust(role, value) {
  if (!(role in supportAdjust)) return;
  supportAdjust[role] = Math.max(-SUPPORT_ADJUST_MAX, Math.min(SUPPORT_ADJUST_MAX, Math.round(Number(value) || 0)));
}

// Deck colors picked for a hybrid commander (getHybridColorOptions), as { key: "<commander names joined by |>", colors }.
// Kept only while the same commander(s) are built; null means the full color identity.
let deckColorChoice = null;

function getDeckColorChoice(names) {
  return deckColorChoice && deckColorChoice.key === (names || []).join("|") ? deckColorChoice.colors : null;
}

function setDeckColorChoice(names, colors) {
  deckColorChoice = colors ? { key: (names || []).join("|"), colors: sortColorsWubrg(colors) } : null;
}

function getEventEnginesEnabled() {
  return eventEnginesEnabled;
}

function setEventEnginesEnabled(enabled) {
  eventEnginesEnabled = Boolean(enabled);
}

function getCurveFirstEnabled() {
  return curveFirstEnabled;
}

function setCurveFirstEnabled(enabled) {
  curveFirstEnabled = Boolean(enabled);
}

// Set by the Theme/Typal tab before handing a commander to the build flow,
// so the very first generateDeck() run already focuses that theme instead of
// requiring a manual click on a priority button after the fact. Consumed
// once (takePendingThemeFocus clears it) so a later plain rebuild -- typing a
// new commander by hand -- doesn't inherit a stale focus.
let pendingThemeFocus = null;

function setPendingThemeFocus(theme) {
  pendingThemeFocus = theme || null;
}

function takePendingThemeFocus() {
  const theme = pendingThemeFocus;
  pendingThemeFocus = null;
  return theme;
}

// The resolved commander cards, kept here because the partner field's
// legality filter has to consult the current primary pick on every keystroke.
let commanderCard = null;
let partnerCard = null;

function getCommanderCard() {
  return commanderCard;
}

function setCommanderCard(card) {
  commanderCard = card || null;
}

function getPartnerCard() {
  return partnerCard;
}

function setPartnerCard(card) {
  partnerCard = card || null;
}

// The uploaded collection, parsed once when the file is chosen so the build
// flow and the commanders tab read the same object rather than each parsing the
// file again.
let ownedCollection = null;

function getOwnedCollection() {
  return ownedCollection;
}

function setOwnedCollection(collection) {
  ownedCollection = collection || null;
}
