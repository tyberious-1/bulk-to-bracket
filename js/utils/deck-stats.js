// Deck-shape counting. Shared by the build planner (which needs to know how
// full each type bucket is) and the report/chart renderers.

function getDeckTypeBucket(typeLine) {
  const type = String(typeLine || "").toLowerCase();
  if (type.includes("land")) return "Land";
  if (type.includes("creature")) return "Creature";
  if (type.includes("instant")) return "Instant";
  if (type.includes("sorcery")) return "Sorcery";
  if (type.includes("planeswalker")) return "Planeswalker";
  if (type.includes("battle")) return "Other";
  if (type.includes("enchantment")) return "Enchantment";
  if (type.includes("artifact")) return "Artifact";
  return "Other";
}

function countByType(deck) {
  const counts = {
    Land: 0,
    Creature: 0,
    Instant: 0,
    Sorcery: 0,
    Artifact: 0,
    Enchantment: 0,
    Planeswalker: 0,
    Other: 0
  };

  for (const card of deck || []) {
    const bucket = getDeckTypeBucket(card.type || card.type_line || "");
    counts[bucket] += 1;
  }

  return counts;
}

function averageManaValue(deck) {
  const spells = (deck || []).filter((card) => !String(card.type || card.type_line || "").toLowerCase().includes("land"));
  if (!spells.length) return "0";
  const total = spells.reduce((sum, card) => sum + (Number(card.cmc) || Number(card.mana_value) || 0), 0);
  return String(Math.round(total / spells.length));
}

// EDHREC's support-package numbers, with the defaults the builder falls back to
// when a commander's page does not report one. Shared with buildDeckFromScoredPool
// so the report shows the targets the deck was actually built against.
function normalizeRoleTargets(edhrecRoleTargets) {
  return {
    ramp: Math.round(Number(edhrecRoleTargets?.ramp) || 10),
    draw: Math.round(Number(edhrecRoleTargets?.draw) || 10),
    removal: Math.round(Number(edhrecRoleTargets?.removal) || 8),
    wipe: Math.round(Number(edhrecRoleTargets?.wipe) || 3)
  };
}

// A commander that makes mana over and over (a tap ability that adds mana, or one that keeps making mana rocks or
// Treasure) already is the deck's ramp: more ramp cards repeat what it does. Svella, Ice Shaper (makes Icy Manaliths) won
// 10 of 47 with looting and cheap removal and 3 of 47 when 10 slots drifted to Cultivate, Everflowing Chalice and other
// ramp (2026-12-09). The guides agree: if the commander ramps, run fewer ramp cards. Three ramp slots move to draw (2) and
// removal (1). One-time mana (an enters trigger) does not count.
const COMMANDER_RAMP_CUT = 3;
function commanderMakesMana(commanderTexts) {
  const own = (commanderTexts || []).filter(Boolean).join("\n").toLowerCase().replace(/\([^)]*\)/g, "");
  return own.split("\n").some((line) =>
    !/^when [^,]* enters/.test(line) &&
    (/\{t\}: add\b/.test(line) || /create[^.]*(?:treasure token|"\{t\}: add)/.test(line)));
}
function applyCommanderRoleTargets(targets, commanderTexts) {
  if (!commanderMakesMana(commanderTexts)) return targets;
  const cut = Math.min(COMMANDER_RAMP_CUT, Math.max(0, targets.ramp - 4));
  if (!cut) return targets;
  return { ...targets, ramp: targets.ramp - cut, draw: targets.draw + Math.ceil(cut * 2 / 3), removal: targets.removal + cut - Math.ceil(cut * 2 / 3) };
}

// Curve First mode (a personal toggle, not a public format -- see
// dev/docs/superpowers/specs/2026-10-12-curve-first-build-mode-theorycraft.md):
// caps ramp and wipes, and redirects that reclaimed deck space into draw
// (to offset the natural -1 card/turn attrition) and removal (cheap,
// targeted interaction over board resets). A cap, not a floor -- a
// commander whose own targets are already lower is left alone.
function applyCurveFirstRoleTargets(targets, modePrefs) {
  if (!modePrefs?.curveFirst) return targets;

  const RAMP_CAP = 4;
  const WIPE_CAP = 1;
  const DRAW_BOOST = 4;
  const REMOVAL_BOOST = 4;

  return {
    ramp: Math.min(targets.ramp, RAMP_CAP),
    draw: targets.draw + DRAW_BOOST,
    removal: targets.removal + REMOVAL_BOOST,
    wipe: Math.min(targets.wipe, WIPE_CAP)
  };
}

// Two readings of the same deck.
//
// `primary` is the role the builder assigned each card, one apiece, so the four
// numbers are exclusive and add up. `total` credits every job a card does, so
// the numbers overlap: a removal spell that draws appears under both, and a
// board wipe that draws is counted as a wipe here where its primary role is
// draw. The gap between the two is the deck's double duty.
//
// Reads the precomputed `roles` field addCard (deck.js) attaches to every
// entry, rather than calling getRoleContributions(card) here. A deck entry
// carries only name/type/cmc/colors/score -- never oracle text -- so that call
// would silently return [] for every card and `total` would sit at zero for
// every role. `roles` is resolved once, against the real collection record, at
// the only point the build still has that record in scope.
function getSupportPackageCounts(deck) {
  const counts = {};
  for (const role of SUPPORT_ROLES) counts[role] = { primary: 0, total: 0 };

  for (const card of deck || []) {
    if (card.role === "land") continue;
    if (counts[card.role]) counts[card.role].primary += 1;
    for (const role of card.roles || []) counts[role].total += 1;
  }

  return counts;
}

// Names behind a support-package count, split the same way `total` vs
// `primary` is: `primary` did this job as its main role, `secondary` only
// contributes to it while doing something else primarily.
function getCardsForRole(deck, role) {
  const primary = [];
  const secondary = [];

  for (const card of deck || []) {
    if (!(card.roles || []).includes(role)) continue;
    if (card.role === role) primary.push(card.name);
    else secondary.push(card.name);
  }

  primary.sort((a, b) => a.localeCompare(b));
  secondary.sort((a, b) => a.localeCompare(b));
  return { primary, secondary };
}
