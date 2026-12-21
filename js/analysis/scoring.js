// Card classification and scoring.
//
// detectRole / detectCardTags read oracle text to decide what a card *does*;
// scoreCard and scoreFallbackCard turn that plus commander themes, EDHREC
// synergy and the active mode preferences into a single sortable number.
//
// Depends on: cards.js, constants.js, edhrec.js, text.js, themes.js

// Weights for the two EDHREC signals in scoreCard, sized against the theme/tag
// term, which spans roughly 25 points. Inclusion rate is the broad "do decks
// for this commander play this" measure; synergy is narrower but sharper, and
// tops out near 0.5 on a theme page against 0.3 on a commander page.
const EDHREC_CARD_INCLUSION_WEIGHT = 18;
const EDHREC_CARD_SYNERGY_WEIGHT = 12;

function isCreatureCard(card) {
  return getCardType(card).includes("creature");
}

function hasTribalType(card, tribe) {
  const pattern = new RegExp(`\\b${tribe}\\b`);
  return pattern.test(`${getCardType(card)} ${getCardText(card)}`);
}

function isTokenMaker(card) {
  return getCardText(card).includes("create") && getCardText(card).includes("token");
}

// A token maker whose only trigger is "whenever you cast an artifact/enchantment/instant... spell"
// makes nothing unless the deck casts that type (Efficient Construction in a Fractal deck with two
// artifacts). It counts as a token maker only when the commander's themes name that type.
const TYPE_KEYED_TOKEN_TRIGGER = /whenever you cast an? (artifact|enchantment|instant|sorcery|noncreature)\b/;
function tokenMakerPaysOff(card, themeSignals) {
  if (!isTokenMaker(card)) return false;
  const m = getCardText(card).match(TYPE_KEYED_TOKEN_TRIGGER);
  if (!m) return true;
  return [...themeSignals].some((t) => t.includes(m[1]) || (m[1] === "instant" || m[1] === "sorcery") && t.includes("spellslinger"));
}

// Scope words (2026-11-25): a broad tag word aimed only at other players is not this deck's plan. An edict (Barter in
// Blood, annihilator's "defending player sacrifices") is removal, exiling a card from a graveyard (Crossroads
// Candleguide) is graveyard hate, a token given to a removed creature's controller (Generous Gift) is theirs, and
// "can't gain life" (Skullcrack) is denial. Those clauses are dropped before the broad word tags read the text.
const OTHER_PLAYER_CLAUSES = [
  /\b(?:each (?:other )?(?:player|opponent)|target (?:player|opponent)|that player|defending player) sacrifices?\b[^.]*/g,
  /\bexile [^.]*?\b(?:cards? )?from (?:target player's|a|any|all|each opponent's|an opponent's|target opponent's) graveyards?[^.]*/g,
  /\b(?:destroy|exile) (?:target|all|each|up to \w+ target) [^.]*?\btokens?\b[^.]*/g,
  /\b(?:its|their) controller creates?\b[^.]*|\b(?:target|each) (?:player|opponent) creates?\b[^.]*|\bthat player creates?\b[^.]*/g,
  /\b(?:can't|cannot) gain life\b[^.]*|\b(?:target|each) (?:player|opponent)'s life total\b[^.]*|\btarget opponent's life total\b[^.]*/g
];

function getOwnScopeText(text) {
  // A death payoff that makes others sacrifice (Grave Pact) still wants your creatures dying: keep it whole.
  if (/\b(?:creatures? you control|another creature you control) dies?\b|\bwhenever you sacrifice\b/.test(text)) return text;
  return OTHER_PLAYER_CLAUSES.reduce((t, re) => t.replace(re, ""), text);
}

function isSacrificeCard(card) {
  return getOwnScopeText(getCardText(card)).includes("sacrifice");
}

function isSynergisticMonoColorLand(card, commanderColors, profile) {
  const name = normalizeCardName(card.name);
  const text = getCardText(card);

  if (commanderColors.length !== 1) return true;

  if (name === "path of ancestry" && profile.wantsTribal) return true;
  if (name === "secluded courtyard" && profile.wantsTribal) return true;
  if (name === "unclaimed territory" && profile.wantsTribal) return true;
  if (name === "dwarven mine" && commanderColors[0] === "R") return true;
  if (name === "mines of moria" && profile.wantsTokens) return true;
  if (text.includes("create") && text.includes("token")) return true;
  if (text.includes("sacrifice") || text.includes("whenever a creature dies")) return true;

  return false;
}

function isLowPriorityMonoColorFixer(card, commanderColors) {
  if (commanderColors.length !== 1) return false;

  const name = normalizeCardName(card.name);
  const lowPriorityNames = new Set([
    "command tower",
    "exotic orchard",
    "rupture spire",
    "gateway plaza",
    "transguild promenade",
    "unclaimed territory",
    "secluded courtyard",
    "path of ancestry",
    "thriving bluff",
    "public thoroughfare",
    "vibrant cityscape",
    "tendo ice bridge",
    "uncharted haven",
    "command bridge",
    "crossroads village",
    "capital city",
    "gallifrey council chamber",
    "opal palace",
    "corrupted crossroads",
    "cascading cataracts",
    "secluded starforge"
  ]);

  return lowPriorityNames.has(name);
}

function isLowPriorityMonoColorRock(card, commanderColors, profile) {
  if (commanderColors.length !== 1) return false;
  if (!getCardType(card).includes("artifact")) return false;

  const name = normalizeCardName(card.name);
  if (name === "arcane signet") return true;
  if (name === "commander's sphere") return true;
  if (name === "heraldic banner") return false;
  if (name === "sol ring") return false;
  if (name === "mind stone") return false;
  if (name === "skullclamp") return false;
  if (name === "idol of oblivion" && profile.wantsTokens) return false;

  return false;
}

function isGenericStaple(card) {
  const staples = new Set([
    "sol ring",
    "arcane signet",
    "command tower",
    "swiftfoot boots",
    "skullclamp",
    "swords to plowshares",
    "path to exile",
    "cyclonic rift",
    "rhystic study",
    "smothering tithe",
    "demonic tutor",
    "vampiric tutor",
    "teferi's protection"
  ]);
  return staples.has(normalizeCardName(card.name));
}

// The oracle text that marks a card as doing one of the four support jobs.
// Shared by detectRole and getRoleContributions so the two can never disagree
// about what counts as ramp.
const ROLE_TEXT_PATTERNS = {
  // "Add {" catches mana rocks/dorks and the land-search trigger below catches
  // fetch effects, and neither matches an extra-land-drop effect -- Exploration,
  // Azusa's Many Journeys, Ghirapur Orrery -- which ramps by a different
  // mechanism (more lands per turn, not more mana per land). None of this
  // collection's 6 owned extra-land-drop cards were reaching any pattern here;
  // two (Ghirapur Orrery, Beanstalk Wurm) got no role at all.
  //
  // "search your library for" is a trigger phrase here, not a literal match on
  // its own -- cardMatchesRole narrows it with searchesLibraryForLand below.
  // The old literal pattern was "search your library for a land", which only
  // matches that exact untyped wording. Nearly every real land tutor is typed
  // differently: "for a basic land card", "for a basic Forest card", "for a
  // Mountain card" (a cycling reminder). Enumerating every basic-type
  // combination as flat substrings isn't tenable -- six types times
  // basic/untyped times singular/plural -- so this collection's 127 owned land
  // tutors were caught 3 different ways and missed the other 124, Cultivate and
  // Rampant Growth included.
  // "less to cast" is a trigger for cost reduction ("Spells you cast cost {1}
  // less to cast", "This spell costs {2} less to cast if..."), and covers every
  // magnitude with one substring rather than enumerating {1} through {5} --
  // MTG's templating always ends the clause with that exact phrase regardless
  // of the number. "convoke" and "affinity for" are their own fixed reminder
  // text, no magnitude to worry about. All three accelerate the game plan the
  // same way a mana rock does; they were previously invisible to ramp
  // entirely. 113 owned cards carry one of the three.
  ramp: [
    "add {", "create a treasure", "create treasure", "search your library for",
    "play an additional land", "play two additional lands",
    "land card from your hand onto the battlefield", "land cards from your hand onto the battlefield",
    "lands from your hand onto the battlefield",
    // "convoke" and "affinity for" left 2026-12-21: they only make that one spell cheaper, the self-discount costReductionIsGeneral
    // already rejects (10 of 29 false ramp tags on the new bulk binder against Scryfall otag:ramp).
    "less to cast", "searches their library for", "create a tapped treasure", "or a treasure token"
  ],
  draw: ["draw a card", "draw two cards", "draw three cards", "whenever you draw"],
  // Green rarely gets "destroy target creature" and answers a board almost
  // entirely through fight and power-damage effects instead -- across this
  // collection's 48 owned mono-green fight/power-damage cards, exactly none
  // were reaching any of these four patterns. Every fight/power-damage removal
  // slot in every green deck was falling through to no role at all, which the
  // support-package phase reads as "the collection owns 8 fewer removal cards
  // than it does," pushing generic backfill in to make up a gap that wasn't
  // really there.
  //
  // Both the "fights"/"fight" verb forms are needed: MTG templates them
  // differently depending on the sentence's grammatical subject ("it fights
  // target creature" vs. "you may have it fight target creature"). "fight
  // each other" covers the "choose target creature you control and target
  // creature you don't control ... fight each other" template, which refers
  // back to two already-named creatures rather than repeating "target".
  // "damage to target creature" catches fixed-amount burn removal the same
  // way "damage equal to its power to" above catches fight-adjacent burn --
  // one substring covers every magnitude ("deals 2 damage...", "deals 5
  // damage...") since the amount sits before the phrase, not inside it.
  // "target opponent/player sacrifices" is the edict this file's own comment
  // on the wipe list below already says is removal, not a wipe -- it just was
  // never added. "return target creature to its owner's hand" is bounce,
  // template-fixed the same way. None of the three have a numeral to worry
  // about; "gets -" does (see hasLethalStatDrop below).
  removal: [
    "destroy target", "exile target", "counter target spell", "return target permanent",
    "fights target creature", "fight target creature",
    "fights up to one target creature", "fight up to one target creature",
    "fights another target creature", "fight another target creature",
    "fight each other",
    "damage equal to its power to",
    "damage to target creature",
    "target opponent sacrifices", "target player sacrifices",
    "return target creature to its owner's hand",
    "gets -",
    // Casual decks answer a threat with whatever the colors have, and the player
    // counts those as removal (interview, 2026-10-13): pacifism-style auras and
    // "disable" effects, theft, tucking, and bounce that isn't worded
    // "target creature". Counterspells and bounce were already counted above.
    "enchanted creature can't attack or block",
    "enchanted creature doesn't untap",
    "enchanted creature loses all abilities",
    "target creature loses all abilities",
    "gain control of target creature",
    "gain control of target permanent",
    "you control enchanted creature",
    "put target creature on",
    "return target nonland permanent"
  ],
  // Sweepers are written a dozen ways and this list used to know three of them,
  // one of which ("each creature gets") matches no card ever printed -- the
  // wording is "all creatures get -X/-X". Across 6,056 owned nonland cards the
  // old list found 10 while missing 67, including every damage-based sweeper:
  // Savage Twister, Storm's Wrath, Gale Force, Needle Storm.
  //
  // Kept deliberately literal rather than reaching for "destroy all", which
  // also catches "destroy all Equipment attached to that creature" and "destroy
  // all Auras attached to target land". Single-target edicts are left out for
  // the same reason -- "target opponent sacrifices a creature" is removal, not
  // a wipe -- while "each player" and "each opponent" forms are counted, since
  // at a four-player table they clear three bodies.
  wipe: [
    "destroy all creatures",
    "destroy all other creatures",
    "destroy all non",
    "destroy all permanents",
    "exile all creatures",
    "all creatures get -",
    "damage to each creature",
    "each player sacrifices",
    "each opponent sacrifices"
  ]
};

// getRoleContributions treats this list as an unordered set (every role a
// card qualifies for), but detectRole's first-match-wins scan treats it as a
// priority order, and that order matters: a removal spell that also creates
// a Treasure (Deadly Derision), has Convoke (Vote Out), or has basic
// landcycling (Fiery Fall) is still fundamentally a removal spell -- the
// mana/land rider is the reason you'd run a worse removal spell over a
// better one, not the card's primary job. Wipe/removal outrank ramp/draw so
// those 36 owned cards file under the role a player actually drafted them
// for.
const SUPPORT_ROLES = ["wipe", "removal", "ramp", "draw"];

// A sweeper pattern can be narrowed by the words that follow it, and the
// widened wipe list above matches on the prefix alone. "Deals 4 damage to each
// creature with flying" is an anti-flier card, not a board wipe. Same idea
// covers three more shapes found the same way (full collection scan against
// every owned "wipe" hit, 2026-10-12): combat-only scope ("deals 2 damage to
// each creature blocking it" -- Trailblazer's Torch; "each creature defending
// player controls" -- Swathcutter Giant, Gouged Zealot), single-player scope
// ("each creature that player controls" -- Radiating Lightning, Incinerator
// of the Guilty, which only clears the one player hit in combat, not the
// table), and a damage-after-the-fact condition ("destroy all other creatures
// that were dealt damage this turn" -- Death-Rattle Oni, which only finishes
// creatures some other effect already hit).
//
// This is not a rare edge. Green has almost no real sweepers, so the false
// positives were the *only* wipes it had: all six cards this collection offered
// a mono-green deck -- Needle Storm, Silklash Spider, Gale Force, Canopy Surge,
// Howling Gale, Clip Wings -- clear nothing but fliers. The support phase runs
// before anything else and has a wipe target to hit, so every green build spent
// two or three slots on the same handful of them. Silklash Spider turned up in
// 11 of 12 green decks and Needle Storm in 10, every one a generic backfill.
//
// One-sided sweepers stay sweepers on purpose: "each creature your opponents
// control" clears three boards at a four-player table, which is the job.
const WIPE_SCOPE_NARROWER =
  /\b(?:with|without)\s+(?:flying|reach|defender|shadow|horsemanship|protection)\b|\b(?:that|target|defending)\s+player\s+controls\b|\bblocking (?:it|them)\b|\bdealt damage this turn\b|^\s*you control\b/;

// True when every occurrence of the pattern is narrowed to a slice of the board
// rather than the whole of it. Bounded to the sentence the match sits in, so a
// later clause like "Creatures with flying can't block" cannot disqualify a
// genuine sweeper.
function wipeMatchIsNarrowed(text, pattern) {
  let from = 0;

  for (;;) {
    const at = text.indexOf(pattern, from);
    if (at === -1) return true;

    const sentence = text.slice(at + pattern.length).split(".")[0];
    if (!WIPE_SCOPE_NARROWER.test(sentence)) return false;

    from = at + pattern.length;
  }
}

// A sweeper's magnitude matters as much as its scope, and the wipe list
// above matches on the pattern alone regardless of how much damage it deals.
// Full collection scan (2026-10-12) found Cosmotronic Wave, Hazardous Blast,
// Iroh's Demonstration, Smash to Dust, Underworld Fires, Village Pillagers,
// Fulminous Forte and Gangrenous Zombies all dealing 1-2 damage "to each
// creature" -- enough to matter against 1-2 toughness tokens, not enough to
// be a sweeper against a real Commander board. 3+ clears most of a board;
// below that it's a glorified anthem-of-annoyance, not a wrath effect.
// Variable amounts ("X damage", "that much damage" off a counter count) get
// the benefit of the doubt since they're written to scale with board state,
// the same reasoning Chain Reaction and Ashling the Pilgrim already lean on.
const MASS_DAMAGE_LETHAL_MINIMUM = 3;
const MASS_DAMAGE_PATTERN = /(\d+|x|that much)\s+damage to each creature\b/g;

function hasLethalMassDamage(text) {
  for (const match of text.matchAll(MASS_DAMAGE_PATTERN)) {
    const sentence = text.slice(match.index + match[0].length).split(".")[0];
    if (WIPE_SCOPE_NARROWER.test(sentence)) continue;

    const amount = match[1];
    if (amount === "x" || amount === "that much") return true;
    if (Number(amount) >= MASS_DAMAGE_LETHAL_MINIMUM) return true;
  }

  return false;
}

// Same magnitude problem as hasLethalMassDamage, for the "-X/-X to the board"
// shape instead of the damage shape. Nausea and Shrivel (-1/-1) and Choking
// Miasma/Cloudkill/Flaying Tendrils/Glistening Deluge/Malicious
// Malfunction/Pestilent Haze/Ruinous Waterbending/Sandman's Quicksand (-2/-2)
// were all counting as board wipes while killing nothing with 2+ toughness --
// most of a Commander board. Reuses removal's LETHAL_STAT_DROP_MINIMUM so a
// stat-drop is judged by the same bar whether it's hitting one creature or
// all of them. Variable X (Cloudkill, scaling off a commander's mana value)
// gets the same benefit of the doubt as variable damage above.
const MASS_STAT_DROP_PATTERN = /all creatures get -(\d+|x)\/-\1\b/;

function hasLethalMassStatDrop(text) {
  const match = text.match(MASS_STAT_DROP_PATTERN);
  if (!match) return false;
  if (match[1] === "x") return true;
  return Number(match[1]) >= LETHAL_STAT_DROP_MINIMUM;
}

// "Each opponent/player sacrifices" is only a wipe if what's sacrificed is a
// creature, and still narrowed by scope the same way as any other sweeper --
// Clip Wings ("each opponent sacrifices a creature of their choice with
// flying") is the same anti-flier shape as the original board-wipe bug, just
// phrased as an edict instead of damage. The pattern alone also doesn't check
// what's sacrificed: Baleful Beholder sacrifices an enchantment, Lorehold
// Charm a nontoken artifact, Rishadan Cutpurse/Footpad and Earth-Cult
// Elemental a permanent of the sacrificer's choice (and in Earth-Cult
// Elemental's case, only on some d20 rolls) -- none of them touch a single
// creature, yet all matched. True when at least one occurrence's own
// sentence names a creature and isn't scope-narrowed.
function massSacrificeHitsCreatures(text, pattern) {
  let from = 0;

  for (;;) {
    const at = text.indexOf(pattern, from);
    if (at === -1) return false;

    const periodAt = text.indexOf(".", at);
    const sentence = text.slice(at, periodAt === -1 ? text.length : periodAt + 1);
    if (sentence.includes("creature") && !WIPE_SCOPE_NARROWER.test(sentence)) return true;

    from = at + pattern.length;
  }
}

// "search your library for" alone would also match a creature tutor, an
// artifact tutor, any tutor at all -- it only counts as ramp if the same
// sentence names something land-shaped. Inverted from wipeMatchIsNarrowed:
// that one disqualifies a match unless every occurrence is narrowed; this one
// counts the card as soon as one occurrence is broadened by a nearby land
// word, since a card with several search modes only needs one of them to
// fetch land. Checked against every owned card that searches the library for
// anything (180 total): 127 of 127 real land tutors caught, 0 of 53 true
// non-land tutors (creature/artifact/etc. searches) false-matched.
const LAND_SEARCH_KEYWORD = /\b(?:basic|lands?|forest|plains|island|swamp|mountain|wastes)\b/;

function searchesLibraryForLand(text, pattern) {
  let from = 0;

  for (;;) {
    const at = text.indexOf(pattern, from);
    if (at === -1) return false;

    const periodAt = text.indexOf(".", at);
    const sentence = text.slice(at, periodAt === -1 ? text.length : periodAt + 1);
    // A land put into the hand (landcycling, Fblthp) smooths draws but adds no mana: ramp puts it onto the battlefield (2026-12-21).
    if (LAND_SEARCH_KEYWORD.test(sentence) && /onto the battlefield/.test(sentence)) return true;

    from = at + pattern.length;
  }
}

// "Add {" alone also matches a mana ability that's restricted to one narrow
// purpose -- Karfell Harbinger's "{T}: Add {U}. Spend this mana only to
// foretell a card from your hand or cast an instant or sorcery spell." can't
// pay for a creature, an artifact, or the commander, so it isn't ramp despite
// the literal match. True when at least one "add {" occurrence isn't followed
// by that restriction clause.
const RESTRICTED_MANA_CLAUSE = "spend this mana only";

function addManaIsGeneral(text, pattern) {
  let from = 0;

  for (;;) {
    const at = text.indexOf(pattern, from);
    if (at === -1) return false;

    const periodAt = text.indexOf(".", at);
    const afterPeriod = periodAt === -1 ? text.length : periodAt + 1;
    const nextPeriodAt = text.indexOf(".", afterPeriod);
    const followingSentence = text.slice(afterPeriod, nextPeriodAt === -1 ? text.length : nextPeriodAt + 1);

    if (!followingSentence.includes(RESTRICTED_MANA_CLAUSE)) return true;

    from = at + pattern.length;
  }
}

// "Less to cast" also matches a one-time, self-only discount -- Chill of the
// Grave's "This spell costs {1} less to cast if you control a Zombie" is a
// removal/draw spell with an incidental discount on itself, not a static
// reducer like "Spells you cast cost {1} less" that actually accelerates the
// rest of the game plan. True when at least one occurrence's own sentence
// isn't phrased as a self-only discount.
function costReductionIsGeneral(text, pattern) {
  let from = 0;

  for (;;) {
    const at = text.indexOf(pattern, from);
    if (at === -1) return false;

    const sentenceStart = text.lastIndexOf(".", at);
    const sentence = text.slice(sentenceStart === -1 ? 0 : sentenceStart + 1, at + pattern.length);

    if (!sentence.includes("this spell costs") && !sentence.includes("this ability costs")) return true;

    from = at + pattern.length;
  }
}

// Whether the owned collection has any legal, mana-producing snow permanent
// -- the only thing that can pay a {S} cost. {S} means "one mana from a snow
// source," not a specific color, so a Snow-Covered Forest satisfies it for
// any card that needs it even though its own ability only ever reads
// "{T}: Add {G}." -- the literal {S} symbol never appears on the source
// itself, only the snow supertype does. That's why this checks the type line
// rather than oracle text.
function collectionHasSnowManaSource(collection, commanderColors) {
  for (const card of collection.values()) {
    if (!card) continue;
    const type = getCardType(card);
    if (!type.includes("snow")) continue;
    if (!type.includes("land") && !getCardText(card).includes("add {")) continue;
    if (!legalForCommander(card.colors, commanderColors, card)) continue;
    return true;
  }
  return false;
}

// True when a card's payoff is gated behind {S}, a cost the deck can never
// pay without an owned snow mana source -- Pilfering Hawk's "{S}, {T}: Draw a
// card, then discard a card" is a dead ability in a build with no snow lands,
// yet EDHREC's page for a snow-matters commander (Narfi, Betrayed King's flat
// bonus to snow permanents) recommends every snow card regardless of whether
// the collection can actually turn its snow cost on.
function requiresUnavailableSnowMana(card, hasSnowSource) {
  return !hasSnowSource && getCardText(card).includes("{s}");
}

// A -X/-X effect below this magnitude is a combat trick -- it shrinks a
// blocker, it doesn't kill one -- while at or above it, it's lethal to nearly
// anything played in Commander. The threshold is a judgment call, not a rules
// number: picked so Grasp of Darkness and Lash of the Whip (-4/-4) count while
// Rookie Mistake (-2/-0) and Waker of Waves (a static -1/-0) don't. It also
// sits on a real gap in this collection's numbers: 47 cards read -1/-1, 30
// read -2/-2, 8 read -3/-3, then only 9 read -4/-4 -- the population thins out
// exactly where "kills most things" starts being true, rather than splitting a
// dense curve in the middle.
const LETHAL_STAT_DROP_MINIMUM = 4;

function hasLethalStatDrop(text) {
  const match = text.match(/gets? -(\d+)\/-\1\b/);
  return Boolean(match) && Number(match[1]) >= LETHAL_STAT_DROP_MINIMUM;
}

// "As this [artifact/creature/enchantment] enters, choose a creature type" is
// the fixed templating for the whole flexible-typal-payoff family (Herald's
// Horn, Kindred Discovery, Adaptive Automaton, Metallic Mimic, Door of
// Destinies, Vanquisher's Banner, ...). Every other clause on these cards --
// a cost reduction, a card-advantage trigger, a +1/+1 anthem -- only does
// anything if the deck actually runs enough of the chosen type, so outside an
// actual tribal deck they read as ramp/draw/etc. to a naive text match while
// functionally doing nothing. `isTribalDeck` restores that condition instead
// of guessing which type would be chosen.
function isFlexibleTribalPayoff(card) {
  return getCardText(card).includes("choose a creature type");
}

// Whether *this build* is actually leaning tribal, for isFlexibleTribalPayoff's
// benefit. strategyProfile.wantsTribal is the commander's own overall
// tendency and applies to the unfocused/default build the same way its other
// archetype bonuses always have -- but once a theme is focused, the active
// build narrows to that theme alone, and a commander that supports a tribal
// path (Charix and crabs, say) while the user is focused on something else
// entirely (Control) is not, right now, building tribal.
function isActiveBuildTribal(strategyProfile, modePrefs) {
  return modePrefs.themeFocus
    ? modePrefs.focusedTribalTypes.length > 0
    : strategyProfile.wantsTribal;
}

// "Whenever you draw" also matches the "draw your second/third card each
// turn" payoff template (Jolrael, Prince Imrahil the Fair, Atlantean
// Cavalry, ...) -- a +1/+1 counter, a token, a pump, never a card. These
// cards draw nothing themselves; they only do anything if some other card in
// the deck is already drawing extra, so they're not a draw source. True when
// at least one "whenever you draw" occurrence isn't phrased as that payoff
// template; a card with a genuine draw-doubler trigger elsewhere still
// counts via that one.
const DRAW_MATTERS_PAYOFF = /\b(?:second|third|fourth|fifth)\s+card\s+each\s+turn\b/;

function wheneverYouDrawIsRealDraw(text, pattern) {
  let from = 0;

  for (;;) {
    const at = text.indexOf(pattern, from);
    if (at === -1) return false;

    const periodAt = text.indexOf(".", at);
    const sentence = text.slice(at, periodAt === -1 ? text.length : periodAt + 1);
    // The trigger gives cards only when its effect draws again (2026-12-21: Human Torch, "whenever you draw a card ... deals 1
    // damage", read as draw; Seth: a payoff for drawing, not draw).
    const effect = sentence.slice(sentence.indexOf(",") + 1);
    if (!DRAW_MATTERS_PAYOFF.test(sentence) && /\bdraws?\b/.test(effect)) return true;

    from = at + pattern.length;
  }
}

// Reminder text that says "draw a card" without the card drawing: a Blood token (discard first), dredge (replaces a draw), learn
// (a Lesson or a loot), a gift (the opponent draws), the empower Jace token. Clue, blitz, cycling and connive are real draw
// and stay. Used for the draw role only; the ramp patterns lean on reminder text on purpose.
const FALSE_DRAW_REMINDER = /\([^)]*(?:discard a card, sacrifice (?:this|it)[^)]*draw a card|if you would draw a card|reveal a lesson|promise an opponent a gift|jace token)[^)]*\)/g;

// Wordings the literal lists in ROLE_TEXT_PATTERNS cannot hold, because they carry a number, a verb ending
// or an "up to" (found 2026-11-03 by checking every owned card against Scryfall's oracle tags: the lists
// missed 673 of 1,520 removal cards and 82 of 919 draw cards, and a card with no role is generic filler to
// the builder, ordered by collection order). Each wording below agreed with the tags 88-100% of the time on
// the cards it added.
// Draw: "target player draws two cards", "draw X cards", "draw cards equal to". Left out on purpose:
// wheels and rummages ("discard ... then draw that many cards"), cards where the opponent draws, and
// anything with a discard clause, since those are not net card advantage.
const DRAW_WORDING = /\bdraws? (?:x|two|three|four|five|six|seven) cards\b|\bdraws a card\b|\bdraws? cards (?:equal|for each)\b/;

function drawsByWording(text) {
  if (!DRAW_WORDING.test(text)) return false;
  if (/(?:its|their) controller draws|opponent draws|each player (?:discards|draws)/.test(text)) return false;
  return !text.includes("discard");
}

// Removal: burn of 2 or more (or X) to any target, an "exile up to one target" enchantment or
// creature (not a flicker that returns it, not a graveyard exile), tucking a creature or permanent into a
// library, bouncing a target that is not yours, and auras that stop a permanent attacking or untapping.
function removesByWording(text) {
  // 2026-12-21 (new bulk vs Scryfall otag:removal): "destroy up to one target" (She-Hulk's artifact/enchantment answer), tuck
  // worded by the owner ("the owner of target creature ... puts it into their library") or with two types ("put target artifact
  // or creature on top of its owner's library"), narrow counterspells ("counter target artifact or enchantment spell"; the
  // strength reader already grades them narrowcounter) and bounce of "one or two target" permanents.
  // Bounce of the permanent you don't control beside your own (Aether Tradewinds).
  if (/\btarget (?:creature|permanent|nonland permanent)s? (?:you don't control|an opponent controls) to (?:its|their) owners?['’]?s? hands?/.test(text)) return true;
  if (/\bdestroy up to (?:one|two|three) (?:other )?target\b(?![^.]*\byou control\b)/.test(text)) return true;
  if (/\bthe owner of (?:up to one )?(?:other )?target [^.]*?\bputs it (?:into|on)\b[^.]*\blibrary\b|\bput target (?:(?!card\b)[a-z]+ ){1,4}on (?:the )?(?:top|bottom) of (?:its|their) owner's library\b/.test(text)) return true;
  if (/\bcounter target (?:non)?(?:[a-z]+ )?(?:or [a-z]+ )?spell\b/.test(text)) return true;
  if (/\breturn (?:one or two|up to two|two) target [^.]*?\bto (?:its|their) owners?['\u2019]?s? hands?/.test(text) && !/target [^.]*you control[^.]*to (?:its|their) owner/.test(text)) return true;
  const burn = text.match(/(\d+|x) damage (?:to any target|divided as you choose among any number of targets)/);
  if (burn && (burn[1] === "x" || Number(burn[1]) >= 2)) return true;

  const exile = text.match(/exile up to \w+ (?:other )?target (?:nonland )?(?:permanent|creature|artifact|enchantment)s?\b[^.]*/);
  if (exile && !/graveyard|you control/.test(exile[0]) && !/return (?:it|that card|them|those cards) to the battlefield/.test(text)) return true;

  if (/(?:put|puts) (?:up to \w+ )?target (?:nonland )?(?:creature|permanent)s? (?:on|into)\b[^.]*library|owner puts it (?:on|into)[^.]*library/.test(text)) return true;

  if (/return (?:up to \w+ )?(?:other )?target [^.:;]*?to (?:its|their) owners?['\u2019]s? hands?/.test(text)
    && !/you control[^.:;]*to (?:its|their) owner/.test(text)) return true;

  return /enchanted (?:creature|permanent) (?:can't attack or block|doesn't untap|loses all abilities)/.test(text);
}

// Card flow that never says "draw" (2026-12-21, new bulk binder against Scryfall otag:card-advantage): impulse draw ("exile the
// top two cards ... you may play them"), red's main refill and already scored by pcDrawQuality, and digging ("look at the top five
// cards ... put two of them into your hand"). Recursion (return a card from your graveyard) stays out: a different job.
const DRAW_IMPULSE = /exile the top (?:card|\w+ cards) of your library[^.]*\.(?:[^.]*\.)?[^.]*\byou may (?:play|cast) (?:it|them|that card|those cards|cards exiled)/;
const DRAW_DIG = /\blook at the top (?:two|three|four|five|six|seven|x) cards of your library\b[^]*?\b(?:put|reveal) (?:one|two|three|a|an|any number) [^.]*?(?:into your hand|from among them)[^.]*?\binto your hand|\blook at the top (?:two|three|four|five|six|seven|x) cards of your library\b[^.]*\.\s*put (?:one|two|three) of (?:them|those cards) into your hand/;
function drawsByImpulseOrDig(text) {
  const plain = text.replace(/\([^)]*\)/g, " ");
  return DRAW_IMPULSE.test(plain) || DRAW_DIG.test(plain);
}

function matchesRoleWording(role, text) {
  if (role === "draw") return drawsByWording(text) || drawsByImpulseOrDig(text);
  if (role === "removal") return removesByWording(text);
  return false;
}

// A Treasure counts as acceleration only when the card makes it on its own timing (when it enters, at your
// upkeep, as an activated ability). One that waits for combat damage, a death or another "whenever" trigger
// (Goldvein Pick, Prying Blade) is not reliable mana, and a Treasure riding on a draw spell (Deadly Dispute)
// is a draw card first. Measured 2026-11-19 on a Shelob build: its "ramp" slots held Goldvein Pick and
// Collector's Vault, which were cast in none of 60 games.
const TREASURE_CONDITIONAL = /\b(?:whenever|dies|deals (?:combat )?damage|attacks|leaves the battlefield|is put into a graveyard)\b/;

// Red is the Treasure colour and its creatures attack early, so a red card's attack or combat-damage Treasure
// is real acceleration there (the user, 2026-11-19); the same trigger on a card outside red is a bonus.
const TREASURE_CONDITIONAL_RED = /\b(?:dies|leaves the battlefield|is put into a graveyard)\b/;

function treasureIsRamp(text, pattern, card) {
  const conditional = card && Array.isArray(card.colors) && card.colors.includes("R") ? TREASURE_CONDITIONAL_RED : TREASURE_CONDITIONAL;
  if (drawsByWording(text)) return false;

  let from = 0;

  for (;;) {
    const at = text.indexOf(pattern, from);
    if (at === -1) return false;

    const start = text.lastIndexOf(".", at) + 1;
    const end = text.indexOf(".", at);
    const sentence = text.slice(start, end === -1 ? text.length : end);
    if (!conditional.test(sentence)) return true;

    from = at + pattern.length;
  }
}

// Removal that only answers a creature tied to one creature type (Time to Reflect: "exile target creature that blocked or
// was blocked by a Zombie this turn") is not removal in a deck without that type. Measured 2026-12-10 (cut_check.js over
// 80 builder decks): Time to Reflect sat in 8 decks as 1-mana removal, with 0-2 Zombies. The type is read in the same
// sentence as the removal; an optional upgrade in its own sentence (Dragon's Fire: "you may reveal a Dragon") stays.
function removalNeedsCreatureType(text) {
  for (const sentence of text.split(/[.\n]/)) {
    if (!/(?:exile|destroy) target|damage to target/.test(sentence)) continue;
    for (const m of sentence.matchAll(/\b(?:blocked by|by|if you control|you control) an? ([a-z]+)\b/g)) {
      if (typeof CATALOG_CREATURE_TYPES !== "undefined" && CATALOG_CREATURE_TYPES.has(m[1])) return true;
    }
  }
  return false;
}

// Removal that can only hit the creature blocking (or blocked by) this one is a combat trick: it never answers a threat
// that stays home. Measured 2026-12-21: Urborg Panther ("destroy target creature blocking it") sat in 7 of 30 Loop builds
// as removal. "Target attacking or blocking creature" (Divine Verdict) hits any creature in a combat and stays removal.
const REMOVAL_BLOCKER_ONLY = /(?:destroy|exile) (?:target creature blocking (?:it|this creature|~)|(?:that|each) creature (?:blocking|blocked by) (?:it|this creature))|becomes blocked by a creature, destroy that creature/;
function removalOnlyHitsItsBlocker(text) {
  for (const sentence of text.split(/[.\n]/)) {
    if (/(?:exile|destroy) target|damage to target|destroy that creature/.test(sentence) && !REMOVAL_BLOCKER_ONLY.test(sentence)) return false;
  }
  return REMOVAL_BLOCKER_ONLY.test(text);
}

// Mana written in words ("{T}: Add one mana of any color", "add two mana in any combination", "add X mana"), read without
// reminder text so a Treasure or convoke reminder does not count. The pattern list only knew "add {", so 6 mana dorks and rocks
// on the new bulk binder (Great Forest Druid, Firdoch Core) read as no ramp (2026-12-21). A restricted mana clause still disqualifies.
const RAMP_WORDING = /\badds? (?:one|two|three|four|x|an additional(?: one)?) mana\b|\badd an amount of mana\b/;
function rampByWording(text) {
  const plain = text.replace(/\([^)]*\)/g, " ");
  const sentences = plain.split(/(?<=\.)\s+|\n/);
  // A paid filter ("{2}: Add one mana of any color", Foraging Wickermaw's "{1}: ...") turns mana into mana, it adds none.
  // Also with a sacrifice in the cost (Omni-Cheese Pizza "{1}, {T}, Sacrifice this artifact: Add one mana") or X for X (Wizard's Rockets).
  const isFilter = (sentence) => /\{\d+\}[^:]*: adds? one mana\b|\{x\}[^:]*: add x mana\b/.test(sentence);
  return sentences.some((sentence, i) => RAMP_WORDING.test(sentence) && !isFilter(sentence)
    && !sentence.includes(RESTRICTED_MANA_CLAUSE) && !(sentences[i + 1] || "").includes(RESTRICTED_MANA_CLAUSE));
}

function cardMatchesRole(card, role, isTribalDeck = false) {
  if (!isTribalDeck && isFlexibleTribalPayoff(card)) return false;

  const raw = role === "draw" ? getCardText(card).replace(FALSE_DRAW_REMINDER, " ") : getCardText(card);
  // A target in your own graveyard (recursion: Golgari Findbroker; Practiced Scrollsmith's "exile target noncreature, nonland card
  // from your graveyard") or your own creature (Rile pings it, Personify flickers it) answers nothing (2026-12-21).
  const text = role === "removal"
    ? raw.replace(/\b(?:return|exile|put) (?:up to \w+ )?(?:another )?target (?:(?!then\b|and\b)[a-z-]+,? ){0,4}cards? (?:from|in) (?:your|a|an opponent's) graveyard\b[^.]*/g, " ").replace(/\btarget (creature|permanent|artifact|creature or artifact)s? you control\b/g, "your $1")
    : raw;
  if (role === "removal" && removalNeedsCreatureType(text)) return false;
  if (role === "removal" && removalOnlyHitsItsBlocker(text)) return false;

  if (matchesRoleWording(role, text)) return true;
  if (role === "ramp" && rampByWording(text)) return true;

  return (ROLE_TEXT_PATTERNS[role] || []).some((pattern) => {
    if (role === "ramp" && (pattern === "search your library for" || pattern === "searches their library for")) {
      return searchesLibraryForLand(text, pattern);
    }
    if (role === "ramp" && pattern === "add {") {
      return addManaIsGeneral(text, pattern);
    }
    if (role === "ramp" && pattern === "less to cast") {
      return costReductionIsGeneral(text, pattern);
    }
    if (role === "ramp" && (pattern === "create a treasure" || pattern === "create treasure" || pattern === "create a tapped treasure" || pattern === "or a treasure token")) {
      return text.includes(pattern) && treasureIsRamp(text, pattern, card);
    }
    // Threaten effects (Act of Treason) borrow the creature for a turn; that
    // is a combat trick, not an answer.
    if (role === "removal" && (pattern === "gain control of target creature" || pattern === "gain control of target permanent")) {
      return text.includes(pattern) && !text.includes("until end of turn");
    }
    // Exiling a card from a graveyard (Inherited Fiend, Lantern of the Lost) answers no threat.
    if (role === "removal" && pattern === "exile target") {
      return text.replace(/exile (?:up to \w+ )?target [^.,:;\n]*?\bgraveyards?\b/g, "").includes(pattern);
    }
    if (role === "removal" && pattern === "gets -") {
      return hasLethalStatDrop(text);
    }
    if (role === "draw" && pattern === "whenever you draw") {
      return wheneverYouDrawIsRealDraw(text, pattern);
    }
    // "draw a card" inside a trigger condition ("whenever you draw a card, ...") is not a draw (pcDrawQuality strips it too).
    if (role === "draw" && /^draw /.test(pattern)) return text.replace(/(?:whenever|when|if) you(?: would)? draw (?:a|your \w+) card/g, " ").includes(pattern);
    if (role === "wipe" && pattern === "damage to each creature") {
      return hasLethalMassDamage(text);
    }
    if (role === "wipe" && pattern === "all creatures get -") {
      return hasLethalMassStatDrop(text);
    }
    if (role === "wipe" && (pattern === "each player sacrifices" || pattern === "each opponent sacrifices")) {
      return massSacrificeHitsCreatures(text, pattern);
    }
    if (!text.includes(pattern)) return false;
    if (role === "wipe" && wipeMatchIsNarrowed(text, pattern)) return false;
    return true;
  });
}

// One role per card, first match winning, which is what the builder's role
// targets and the curve planner are written against.
function detectRole(card, isTribalDeck = false) {
  if (getCardType(card).includes("land")) return "land";

  for (const role of SUPPORT_ROLES) {
    if (cardMatchesRole(card, role, isTribalDeck)) return role;
  }

  return "synergy";
}

// Every job a card does, rather than the first one detectRole stops at. A
// removal spell that also draws is both, and a board wipe that draws is
// reported as a wipe here where detectRole would only ever call it draw.
function getRoleContributions(card, isTribalDeck = false) {
  if (getCardType(card).includes("land")) return [];
  return SUPPORT_ROLES.filter((role) => cardMatchesRole(card, role, isTribalDeck));
}

// EDHREC themes that are a card's own words: a keyword, a mechanic or a kind of effect (2026-11-25). Each tag is the
// theme's normalized name, so getThemeAliases finds it with no alias entry. Before this table, 224 of EDHREC's 421 themes
// matched no owned card at all, and a commander whose plan named one (Flying, Exile, Anthems) could only take the cards
// on EDHREC's own list. A pattern is tested against "type text", so a type word (Snow, Curse) reads too; a function gets (type, text).
// These tags steer theme matching only; getCardRedundancyKeys leaves them out, so a deck's fifth flier is not "repeated".
const THEME_TEXT_READERS = [
  ["flying", /\bflying\b/],
  ["deathtouch", /\bdeathtouch\b/],
  ["haste", /\bhaste\b/],
  ["flash", /\bflash\b/],
  ["prowess", /\bprowess\b|\bwhenever you cast a noncreature spell\b/],
  ["legends", /\blegendary\b/],
  // Not the word alone: "target creature or planeswalker" is removal text on hundreds of cards.
  ["planeswalkers", (type, text) => type.includes("planeswalker") || /\bloyalty\b|\bplaneswalkers? you control\b|\bplaneswalker spells? you cast\b|\bplaneswalker card\b/.test(text)],
  ["commander matters", /\byour commanders?\b|\bcommander you own\b/],
  ["multicolor matters", /\bmulticolored\b/],
  ["lifedrain", /\b(?:opponent|player)s? loses? (?:\d+|x|that much) life\b|\bloses? life equal to\b/],
  ["group slug", /\beach (?:opponent|player) loses (?:\d+|x) life\b|\bdamage to each (?:opponent|player)\b/],
  ["self damage", /\bdamage to you\b|\byou lose (?:\d+|x|that much) life\b|\bpay (?:\d+|x)? ?life\b/],
  ["pingers", /\bdeals? 1 damage to (?:any target|target|each opponent|each creature)/],
  ["life exchange", /\bexchange (?:your )?life totals?\b|\blife total becomes\b/],
  ["exile", /\bfrom exile\b|\bin exile\b|\bexiled (?:card|cards|with|this way)\b|\bcards? exiled\b/],
  ["counterspells", /\bcounter (?:target|that|it|up to)\b[^.]*\b(?:spell|ability)\b|\bcounter it\b/],
  ["bounce", /\bto (?:its|their) owner'?s'? hands?\b/],
  ["fight", /\bfights?\b/],
  ["land destruction", /\bdestroy (?:target|all|each|up to \w+ target)\b[^.]*\blands?\b|\beach player sacrifices [^.]*\blands?\b/],
  ["donate", /\b(?:target|an) (?:opponent|player) gains control\b/],
  ["cycling", /\bcycling\b|\bwhenever you cycle\b/],
  ["flashback", /\bflashback\b|\bcast [^.]*\bfrom your graveyard\b/],
  ["self discard", /\bwhenever you discard\b|\bmadness\b|\b(?:as an additional cost to cast [^.]*, |, )?discard (?:a|two|three|x|your hand|up to|one or more|any number)\b/],
  ["looting", /\bdraw (?:a card|two cards|x cards), then discard\b/],
  ["scry", /\bscry\b/],
  ["surveil", /\bsurveil\b/],
  ["impulse draw", /\bexile the top [^.]*\.? ?[^.]*\byou may (?:play|cast)\b/],
  ["topdeck", /\btop card of your library\b|\blook at the top\b|\bon top of your library\b/],
  ["hand size", /\bmaximum hand size\b/],
  ["energy", /\{e\}|\benergy counter/],
  ["monarch", /\bmonarch\b/],
  ["morph", /\bmorph\b|\bdisguise\b|\bmanifest\b|\bface[- ]down\b|\bturned face up\b/],
  ["modular", /\bmodular\b/],
  ["snow", /\bsnow\b/],
  ["devotion", /\bdevotion\b/],
  ["coin flip", /\bflip (?:a|one or more|two|that many) coins?\b/],
  ["die roll", /\broll (?:a|one or more|two) (?:d\d+|six-sided die|die|dice)\b|\bwhenever you roll\b/],
  ["chaos", /\bat random\b|\bflip a coin\b|\broll a d\d+\b/],
  ["anthems", /\b(?:creatures|other [\w ]+?) you control get \+\d+\/\+\d+/],
  ["attack triggers", /\bwhenever [^.]*\battacks\b/],
  ["forced combat", /\battacks? each (?:combat|turn) if able\b|\bgoad/],
  ["tap untap", /\b(?:un)?tap (?:target|all|each|another|up to|two|x)\b|\bbecomes (?:un)?tapped\b/],
  ["activated abilities", /\bactivated abilit/],
  ["triggered abilities", /\btriggered abilit|\btriggers an additional time\b/],
  ["party", /\bparty\b/],
  ["land animation", /\blands? [^.]*becomes? (?:a|an) [^.]*creature\b|\bland creatures?\b/],
  ["experience counters", /\bexperience counter/],
  ["charge counters", /\bcharge counter/],
  ["time counters", /\btime counter|\bsuspend\b/],
  ["suspend", /\bsuspend\b/],
  ["rad counters", /\brad counter/],
  ["connive", /\bconniv/],
  ["devoid", /\bdevoid\b/],
  ["foretell", /\bforetell/],
  ["curses", /\bcurse\b/],
  ["annihilator", /\bannihilator\b/],
  ["shrines", /\bshrines?\b/],
  ["blood", /\bblood tokens?\b/],
  ["madness", /\bmadness\b/],
  ["convoke", /\bconvoke\b/],
  ["myriad", /\bmyriad\b/],
  ["crime", /\bcommit(?:s|ted)? a crime\b/],
  ["lessons", /\blessons?\b/],
  ["deserts", /\bdeserts?\b/],
  ["sneak attack", /\bput (?:a|an) [^.]*creature card from your hand onto the battlefield\b/],
  // 2026-12-05 audit of all 426 EDHREC tags: these had no reader at all (the theme's own name is on no card)
  ["forests matter", /\bforests?\b/],
  ["islands matter", /\bislands?\b/],
  ["mountains matter", /\bmountains?\b/],
  ["swamps matter", /\bswamps?\b/],
  ["plains matter", /\bplains\b/],
  ["pillow fort", /\bcan't attack you\b|\battacks? you (?:or (?:a )?planeswalkers? you control )?unless\b|\bcreatures can't attack (?:you|planeswalkers you control)\b/],
  ["lure", /\bmust be blocked\b|\ball creatures able to block [^.]*do so\b|\bblocks? (?:~|it|enchanted creature|equipped creature) (?:this turn )?if able\b/],
  ["turbo fog", /\bprevent all combat damage\b/],
  ["aikido", /\bredirect\b|\bprevent [^.]*damage[^.]*\.[^.]*\bdeals? (?:that much|damage equal to)\b|\binstead (?:deals|that damage)\b/],
  ["fling", /\bsacrifice (?:a|another) creature\b[^.]*\bdamage equal to (?:the sacrificed creature's|its) power\b/],
  ["voting", /\bvotes?\b|\bwill of the council\b|\bcouncil's dilemma\b/],
  ["plot", /\bplot(?:ted)?\b/],
  ["day night", /\bdaybound\b|\bnightbound\b|\bit becomes (?:day|night)\b/],
  ["transform", (type, text, card) => /\btransforms?\b|\bdaybound\b|\bnightbound\b/.test(text) || Boolean(card && card.raw && card.raw.layout === "transform")],
  ["second draw", /\bsecond card (?:each|this) turn\b/],
  ["color hack", /\bchange the text\b|\bcolor word\b|\bbasic land type of your choice\b|\bbecomes? the colors? of your choice\b/],
  ["type hack", /\bevery creature type\b|\ball creature types\b|\bchangeling\b|\bcreature type of your choice\b/],
  ["polymorph", /\breveal cards from the top of your library until you reveal a creature card\b[^.]*\bonto the battlefield\b|\bpolymorph/],
  ["power up", /\bpower-up\b/],
  ["web slinging", /\bweb-slinging\b/],
  ["speed", /\bstart your engines\b|\byour speed\b|\bmax speed\b/],
  ["stun", /\bstun counters?\b/],
  ["clash", /\bclash/],
  ["incubate", /\bincubat/],
  ["villainous choice", /\bvillainous choice\b/],
  ["spacecraft", /\bspacecraft\b|\bstation\b/],
  ["-1 -1 counters", /-1\/-1 counters?\b|\bwither\b|\bpersist\b/],
  ["mana dorks", (type, text) => type.includes("creature") && /\{t\}: add\b/.test(text)],
  ["mana rocks", (type, text) => type.includes("artifact") && !type.includes("creature") && /\{t\}(?:, [^:]*)?: add\b/.test(text)],
  ["ltb effects", /\bleaves the battlefield\b/],
  ["modal spells", /\bchoose (?:one|two|three|one or more|one or both|any number)\b/],
  ["extra upkeeps", /\badditional upkeep\b|\bat the beginning of your upkeep\b/],
  ["saboteurs", /\bdeals combat damage to (?:a player|an opponent|one or more players)\b/],
  ["guildgates", /\bgates?\b/],
  ["sea creatures", (type) => /\b(?:kraken|leviathan|octopus|serpent|squid|whale|cephalid)\b/.test(type)],
  ["stax", /\bcosts? \{\d+\} more\b|\bdon't untap\b|\bcan't (?:cast|untap|search|draw more)\b|\bplayers can't\b|\beach player can't\b/],
  ["prison", /\bcosts? \{\d+\} more\b|\bdon't untap\b|\bcan't attack you\b|\bcan't (?:cast|untap|be activated)\b/],
  ["discover", /\bdiscover\b/],
  ["explore", /\bexplores?\b/],
  ["treasure", /\btreasures?\b/],
  ["food", /\bfoods?\b/],
  ["clues", /\bclues?\b|\binvestigate/],
  ["thopters", /\bthopters?\b/],
  // named-card decks ("a deck can have any number of cards named ~"): the card itself is the theme
  ...[["rat colony", "rat colony"], ["relentless rats", "relentless rats"], ["shadowborn apostles", "shadowborn apostle"],
    ["persistent petitioners", "persistent petitioners"], ["dragon's approach", "dragon's approach"],
    ["slime against humanity", "slime against humanity"], ["hare apparent", "hare apparent"], ["tempest hawk", "tempest hawk"],
    ["templar knights", "templar knight"]]
    .map(([tag, name]) => [tag, (type, text, card) => String((card && card.name) || "").toLowerCase() === name])
];
const THEME_TEXT_READER_TAGS = new Set(THEME_TEXT_READERS.map(([tag]) => tag));

function detectCardTags(card) {
  const tags = [];
  const text = getCardText(card);
  const type = getCardType(card);
  const combined = `${type} ${text}`;

  const own = getOwnScopeText(text);
  if (own.includes("graveyard")) tags.push("graveyard");
  if (own.includes("token")) {
    tags.push("tokens");
    tags.push("gowide");
  }
  if (type.includes("artifact")) tags.push("artifacts");
  if (type.includes("vehicle") || /\bcrew\s+\d/.test(text)) tags.push("vehicles");

  // Airbending/Waterbending/Earthbending/Firebending are real keyword
  // abilities (Avatar: The Last Airbender set), not just flavor text -- e.g.
  // Avatar Kyoshi, Earthbender: "earthbend 8, then untap that land." Scryfall
  // doesn't retain `keywords` through convertScryfallCard, so this reads the
  // oracle text the same way the keyword line itself would print it.
  for (const element of ["air", "water", "earth", "fire"]) {
    if (new RegExp(`\\b${element}bend(ing)?\\b`).test(text)) tags.push(`${element}bending`);
  }

  if (type.includes("enchantment")) tags.push("enchantments");
  // Fetching a land, basic or typed, also feeds landfall: "search your library for a basic land card" (Rampant Growth)
  // and "for a Forest card" (Wood Elves) missed the old literal "for a land", so Omnath's ramp read as off-plan.
  if (
    text.includes("landfall") ||
    /search your library for (?:a|an|up to (?:one|two|three|x)|two|x)? ?(?:basic |nonbasic |snow )?(?:land|forest|plains|island|swamp|mountain|desert|gate)/.test(text) ||
    /put (?:a|up to (?:one|two)) (?:basic )?land cards? from your hand onto the battlefield/.test(text)
  ) tags.push("lands");
  if (type.includes("instant") || type.includes("sorcery")) tags.push("spellslinger");
  if (own.includes("sacrifice")) tags.push("sacrifice");

  if (text.includes("+1/+1 counter") || text.includes("put a counter on") || text.includes("put counters on")) {
    tags.push("counters");
    tags.push("countersmatter");
  }

  if (own.includes("gain life") || own.includes("life total")) tags.push("lifegain");
  if (text.includes("return target creature card from your graveyard")) tags.push("reanimator");

  if (
    text.includes("each player draws") ||
    text.includes("each opponent draws") ||
    text.includes("target opponent draws") ||
    text.includes("an opponent draws")
  ) {
    tags.push("group hug");
    tags.push("opponent draw");
  }

  if (
    text.includes("draw a card") &&
    (type.includes("instant") || type.includes("sorcery")) &&
    card.cmc <= 2
  ) {
    tags.push("cantrips");
  }

  if (
    text.includes("each player discards") ||
    text.includes("then draws") ||
    text.includes("discard their hand")
  ) {
    tags.push("wheels");
  }

  if (
    text.includes("exile another target") ||
    text.includes("return it to the battlefield")
  ) {
    tags.push("blink");
  }

  // Themes below here exist in EDHREC's vocabulary but had no detector, so
  // focusing on them used to match nothing and left the deck unchanged.

  if (type.includes("saga")) tags.push("sagas");
  if (text.includes("cascade")) tags.push("cascade");
  if (text.includes("amass")) tags.push("amass");
  if (text.includes("mutate")) tags.push("mutate");
  if (text.includes("discover")) tags.push("discover");
  if (text.includes("affinity for")) tags.push("affinity");
  if (text.includes("populate")) tags.push("populate");
  if (text.includes("the ring tempts you")) tags.push("the ring tempts you");
  if (text.includes("additional combat phase")) tags.push("extra combats");
  if (text.includes("extra turn")) tags.push("extra turns");
  // The reminder text is the only reliable signal -- the bare word "storm"
  // shows up in plenty of unrelated ability and flavor text.
  if (text.includes("copy it for each spell cast before it this turn")) tags.push("storm");
  if (text.includes("venture into the dungeon")) tags.push("dungeon");
  if (/\bdredge\s+\d/.test(text)) tags.push("dredge");
  if (/\bdescend\s+\d/.test(text)) tags.push("descend");
  if (text.includes("explore")) tags.push("explore");

  if (String(card.manaCost || "").includes("{X}")) tags.push("x spells");

  // Creature stats (2026-11-25). Doran-style decks want creatures whose toughness is greater than their power, and the
  // theme had no reader, so its build could only find cards on EDHREC's own list. A creature's printed shape counts;
  // so does text that reads toughness or defender. Power matters reads text only: a big body alone is not a payoff.
  const raw = card.raw || {};
  const power = parseInt(raw.power, 10);
  const toughness = parseInt(raw.toughness, 10);
  const shapedForToughness = type.includes("creature") && Number.isFinite(power) && Number.isFinite(toughness) && toughness > power;
  if (/\bdefender\b/.test(text)) tags.push("defenders");
  // Glass cannon (Seth, 2026-12-18): toughness 1 and power 2 or more, a body that hits hard and dies to anything. Text that
  // asks for low stats ("power or toughness 1 or less can't be blocked", Tetsuko) wants these bodies, the opposite of
  // Toughness Matters (walls, Doran): that ask used to match the bare word "toughness" and pick a walls plan.
  const glassShape = type.includes("creature") && Number.isFinite(power) && Number.isFinite(toughness) && toughness === 1 && power >= 2;
  const lowStatAsk = /\b(?:power or toughness|toughness) [0-2] or less\b/;
  if (glassShape || lowStatAsk.test(text)) tags.push("glass cannon");
  const toughnessWords = text.replace(/\bpower and toughness\b/g, "").replace(new RegExp(lowStatAsk.source, "g"), "");
  if (shapedForToughness || /\bdefender\b/.test(text) || /\btoughness\b(?! (?:can't|cannot))/.test(toughnessWords)) {
    tags.push("toughness matters");
  }
  // A low-power ask ("with power or toughness 1 or less", "power 2 or less") wants small bodies, not big ones.
  const powerWords = text.replace(/\bwith power (?:or toughness )?\d+ or less\b/g, "");
  if (/\b(?:greatest|total) power\b|\bpower (?:\d+|x) or (?:greater|more)\b|\bequal to (?:its|that creature's|the sacrificed creature's|the) power\b|\bwith power\b/.test(powerWords)) {
    tags.push("power matters");
  }

  for (const [tag, reads] of THEME_TEXT_READERS) {
    if (typeof reads === "function" ? reads(type, text, card) : reads.test(combined)) tags.push(tag);
  }

  if (
    text.includes("damage to any target") ||
    text.includes("damage to target player") ||
    text.includes("damage to target opponent") ||
    text.includes("damage to each opponent") ||
    text.includes("damage to that player")
  ) {
    tags.push("burn");
  }

  if (text.includes("discards a card") || text.includes("discards two cards")) {
    tags.push("discard");
  }

  // "when/whenever ... enters" catches both "When ~ enters, ..." and
  // "Whenever a creature enters the battlefield under your control, ..." --
  // broad on purpose since the ETB theme is defined by having the trigger at
  // all, not by what it does once it fires.
  if (/\b(when|whenever)\b[^.]*\benters\b/.test(text)) tags.push("etb");

  if (
    text.includes("copy of a creature") ||
    text.includes("copy of target creature") ||
    text.includes("as a copy of") ||
    text.includes("becomes a copy")
  ) {
    tags.push("clones");
  }

  if (
    type.includes("equipment") ||
    type.includes("aura") ||
    text.includes("equipped creature") ||
    text.includes("enchanted creature") ||
    hasAttachmentSignal(card)
  ) {
    tags.push("voltron");
  }

  if (
    text.includes("can't be blocked") ||
    text.includes("cannot be blocked") ||
    text.includes("unblockable")
  ) {
    tags.push("unblockable");
  }

  if (text.includes("infect") || text.includes("toxic") || text.includes("poison counter")) {
    tags.push("infect");
  }

  if (text.includes("ninjutsu")) tags.push("ninjutsu");

  // Lockdown: an opposing permanent stays on the battlefield but stops working (Kasmina's Transmutation, Frozen in Ice,
  // Minimus Containment). A commander held this way never returns to the command zone, so it cannot simply be recast.
  // Effects that end "until end of turn" (Turn to Frog) are combat tricks, and a card that strips its own abilities when it
  // returns (Hellcat, Retched Wretch) has no "enchanted" or "target" subject, so neither counts.
  if (!/enchant creature you control/.test(text) && (
    /enchanted (?:creature|permanent|artifact)[^.]*\blos(?:es|e) all (?:other )?abilities/.test(text) ||
    /enchanted creature can't attack or block/.test(text) ||
    /enchanted (?:creature|permanent)[^.]*doesn't untap/.test(text) ||
    /creatures with [^.]*counters on them lose all abilities/.test(text) ||
    (/target (?:creature|permanent|nonland permanent)[^.]*\blos(?:es|e) all abilities/.test(text) &&
      !/loses all abilities[^.]*until end of turn|until end of turn, target[^.]*loses all abilities/.test(text)))
  ) {
    tags.push("lockdown");
  }

  // Taking someone else's permanent, whether it stays taken or not.
  if (
    text.includes("gain control of") ||
    text.includes("gains control of") ||
    text.includes("exile target creature an opponent controls") ||
    text.includes("you may cast it") ||
    text.includes("from an opponent's")
  ) {
    tags.push("theft");
  }

  if (
    text.includes("counter target spell") ||
    text.includes("counter that spell") ||
    text.includes("counter target activated")
  ) {
    tags.push("control");
  }

  if (
    text.includes("copy target instant") ||
    text.includes("copy target sorcery") ||
    text.includes("copy that spell") ||
    text.includes("when you cast your second spell")
  ) {
    tags.push("spell copy");
  }

  // Broader than "cantrips", which only counts cheap instants and sorceries.
  if (text.includes("draw a card") || text.includes("draw two cards") || text.includes("draw three cards")) {
    tags.push("card draw");
  }

  if (
    text.includes("spells cost") && text.includes("more to cast") ||
    text.includes("can't attack") ||
    text.includes("players can't") ||
    text.includes("each opponent can't")
  ) {
    tags.push("hatebears");
  }

  for (const tribalType of TRIBAL_TYPES) {
    const pattern = new RegExp(`\\b${tribalType}\\b`);
    if (pattern.test(combined)) tags.push(`${tribalType} tribal`);
  }

  return tags;
}

// Every literal tag detectCardTags can actually produce (tribal types are
// handled separately, via " tribal" suffix matching in getSupportedThemes).
// A theme whose aliases fall entirely outside this vocabulary can never be
// matched no matter what the collection holds -- getSupportedThemes uses
// this to tell "no detector for this theme" apart from "no support in this
// collection" rather than greying out an option it has no way to check.
const DETECTABLE_CARD_TAGS = new Set([
  "graveyard", "tokens", "gowide", "artifacts", "enchantments", "lands",
  "spellslinger", "sacrifice", "counters", "countersmatter", "lifegain",
  "reanimator", "group hug", "opponent draw", "cantrips", "wheels", "blink",
  "voltron", "unblockable", "infect", "ninjutsu", "theft", "control",
  "spell copy", "card draw", "hatebears", "vehicles",
  "airbending", "waterbending", "earthbending", "firebending",
  "sagas", "cascade", "amass", "mutate", "discover", "affinity", "populate",
  "the ring tempts you", "extra combats", "extra turns", "storm", "dungeon",
  "dredge", "descend", "explore", "x spells", "burn", "discard", "etb", "clones",
  "toughness matters", "defenders", "glass cannon", "power matters", "lockdown", ...THEME_TEXT_READER_TAGS
]);

// strategyProfile's wants* flags are an ambient signal: what this
// commander's decks look like on EDHREC even if the user picked no focus at
// all. Once the user picks an explicit focus, a *different* natural archetype
// must not keep competing for slots at full strength -- Charix, the Raging
// Isle's own top EDHREC archetype is Crabs (195 decks, ahead of Voltron's
// 154), so wantsTribal/tribalTypes=["crab"] fires regardless of a Voltron
// focus and crabs were outscoring the equipment/auras the focus asked for.
function strategyBonusAllowed(modePrefs, signals) {
  if (!modePrefs.themeFocus) return true;
  return focusHasSignal(modePrefs, ...signals);
}

function tribalBonusAllowed(modePrefs, tribe) {
  if (!modePrefs.themeFocus) return true;
  return (modePrefs.focusedTribalTypes || []).includes(tribe);
}

// Base lift for a chosen plan's signature card; doubles at 100% inclusion.
const PLAN_SIGNATURE_BONUS = 20;

function getThemeFocusAdjustment(card, tags, modePrefs) {
  if (!modePrefs.themeFocus) return 0;

  const focusAliases = new Set((modePrefs.themeFocusAliases || []).map((alias) => normalizeThemeName(alias)));
  const normalizedTags = tags.map((tag) => normalizeThemeName(tag));
  const matchedFocusedTag = normalizedTags.some((tag) => focusAliases.has(tag));
  let adjustment = matchedFocusedTag ? 18 : -5;

  if (focusHasSignal(modePrefs, "artifacts") && getCardType(card).includes("artifact")) adjustment += 8;
  if (focusHasSignal(modePrefs, "enchantments") && getCardType(card).includes("enchantment")) adjustment += 8;
  if (focusHasSignal(modePrefs, "spellslinger", "cantrips") && (getCardType(card).includes("instant") || getCardType(card).includes("sorcery"))) adjustment += 9;
  if (focusHasSignal(modePrefs, "tokens", "gowide") && (isTokenMaker(card) || isCreatureCard(card))) adjustment += 9;
  if (focusHasSignal(modePrefs, "sacrifice", "aristocrats") && isSacrificeCard(card)) adjustment += 8;
  if (focusHasSignal(modePrefs, "counters", "countersmatter") && normalizedTags.includes("counters")) adjustment += 8;
  if (focusHasSignal(modePrefs, "graveyard", "reanimator") && (normalizedTags.includes("graveyard") || normalizedTags.includes("reanimator"))) adjustment += 9;

  // A chosen plan knows its signature cards by name (EDHREC's theme pages), which
  // is sharper than the tag guesses above: a plan card the collection owns gets a
  // lift that grows with how often decks of the plan play it. Measured on 27
  // plans before this, a plan build held about the same signature cards as the
  // default build, because only tag matches steered it.
  const signatureRate = modePrefs.planSignature?.get(normalizeCardName(card.name));
  if (signatureRate !== undefined) adjustment += PLAN_SIGNATURE_BONUS + PLAN_SIGNATURE_BONUS * signatureRate;

  // No per-tribe addition here: scoreCard/scoreFallbackCard's own tribal loop
  // already adds 10-12 * tribalBias for a focused-tribe match (tribalBonusAllowed
  // gates it to fire only once that focus is active), so adding it again here
  // double-counted the same signal and skewed focused tribal builds toward far
  // more creatures than their type target.

  return adjustment;
}

function edhrecLabelMatchesTheme(label, modePrefs) {
  if (!modePrefs.themeFocus) return true;
  const normalizedLabel = normalizeThemeName(label);
  return (modePrefs.themeFocusAliases || []).some((alias) => normalizedLabel.includes(alias));
}

function getEdhrecReferenceBonus(edhrecCard, modePrefs) {
  if (!edhrecCard) return 0;
  const labels = Array.isArray(edhrecCard.labels) && edhrecCard.labels.length
    ? edhrecCard.labels
    : [edhrecCard.label || ""];
  const normalizedLabels = labels.map((label) => normalizeThemeName(label)).filter(Boolean);
  if (!normalizedLabels.length) return 0;

  let themeMatch = false;
  let averageDeckSection = false;

  for (const label of normalizedLabels) {
    if (!themeMatch && edhrecLabelMatchesTheme(label, modePrefs)) themeMatch = true;

    if (label.includes("average deck") || label.includes("average decks")) {
      averageDeckSection = true;
    }
  }

  let bonus = 0;
  if (modePrefs.themeFocus) {
    bonus += themeMatch ? 12 : -10;
    // When a theme is focused, don't boost non-matching cards even if they're
    // from the average deck section. This prevents cards like Cankerbloom (removal)
    // from being picked over focused theme matches like Elves.
    if (!themeMatch) return bonus;
  }
  if (averageDeckSection) bonus += 6;

  return bonus;
}

// What EDHREC adds on top of a card's own score (2026-11-25): how much more this commander's decks play it than
// other decks (synergy), how many of them play it at all (inclusion), and whether it sits in the average-deck list.
// buildDeckFromScoredPool scores EDHREC candidates as scoreFallbackCard + mode fit + theme fit + this, so both pools
// share one scale and EDHREC is evidence on top rather than a separate ranking (theme-fallback picks averaged 32-84
// against EDHREC's 19-38 on the 13 builds, so every cross-pool comparison favoured the collection).
function getEdhrecEvidenceScore(edhrecCard, modePrefs) {
  if (!edhrecCard) return 0;
  const inclusionRate = getEdhrecInclusionRate(edhrecCard);
  const popularity = inclusionRate === null ? 0 : inclusionRate * EDHREC_CARD_INCLUSION_WEIGHT;
  const synergy = Number(edhrecCard.synergy || 0) * EDHREC_CARD_SYNERGY_WEIGHT * (modePrefs?.synergyBias ?? 1);
  const labels = Array.isArray(edhrecCard.labels) && edhrecCard.labels.length ? edhrecCard.labels : [edhrecCard.label || ""];
  const averageDeck = labels.some((label) => /average decks?/.test(normalizeThemeName(label)));
  return synergy + popularity + (averageDeck ? 6 : 0);
}

function cardMatchesThemeFocus(card, modePrefs) {
  if (!modePrefs.themeFocus) return true;

  const tags = detectCardTags(card).map((tag) => normalizeThemeName(tag));
  const aliases = new Set((modePrefs.themeFocusAliases || []).map((alias) => normalizeThemeName(alias)));
  if (tags.some((tag) => aliases.has(tag))) return true;

  for (const tribe of modePrefs.focusedTribalTypes || []) {
    if (hasTribalType(card, tribe)) return true;
  }

  return false;
}

// Which of these themes could actually steer this collection. Mirrors the
// alias/tribal matching cardMatchesThemeFocus does, over the whole pool rather
// than one card, so the UI can mark a theme unavailable instead of offering a
// button that quietly rebuilds the same deck.
//
// Scores every theme in one pass: detectCardTags is the expensive part, and
// checking themes one at a time re-derived the tags for each of them.
function getSupportedThemes(themes, allOwnedCardData) {
  const list = Array.from(new Set((themes || []).filter(Boolean)));
  // No collection to judge against yet -- assume usable rather than grey
  // everything out.
  if (!allOwnedCardData) return new Set(list);

  const specs = list.map((theme) => ({
    theme,
    aliases: new Set(getThemeAliases(theme).map((alias) => normalizeThemeName(alias))),
    tribes: getCommanderTribalThemes([theme]).map((t) => t.replace(" tribal", ""))
  }));

  const supported = new Set();

  // A theme with no detector coverage can never match a card regardless of
  // what the collection holds -- that's a gap in detectCardTags, not
  // evidence the collection lacks support, so don't grey it out on a check
  // that was never capable of passing.
  for (const spec of specs) {
    const checkable = spec.tribes.length > 0 || Array.from(spec.aliases).some((alias) => DETECTABLE_CARD_TAGS.has(alias));
    if (!checkable) supported.add(spec.theme);
  }

  for (const card of allOwnedCardData.values()) {
    if (supported.size === specs.length) break;
    if (!card) continue;

    const tags = detectCardTags(card).map((tag) => normalizeThemeName(tag));

    for (const spec of specs) {
      if (supported.has(spec.theme)) continue;
      if (tags.some((tag) => spec.aliases.has(tag))) {
        supported.add(spec.theme);
        continue;
      }
      if (spec.tribes.some((tribe) => hasTribalType(card, tribe))) supported.add(spec.theme);
    }
  }

  return supported;
}

function classifyBackfillModeFit(card, modePrefs, isTribalDeck = false) {
  const themeMatch = cardMatchesThemeFocus(card, modePrefs);
  const role = detectRole(card, isTribalDeck);
  const supportRole = ["ramp", "draw", "removal", "wipe"].includes(role);

  const strict = themeMatch;
  const relaxed = supportRole;
  return {
    strict,
    relaxed,
    tier: strict ? 0 : relaxed ? 1 : 2
  };
}

// Score for a card's mana value. Cheapest is best (2026-11-26): 3-4 used to outscore 1-2, and builds ran 18
// three-drops where human decks run 11; a hand-built Greasefang with 8 of them swapped for owned 1-2 drops matched a
// YouTube deck's early plays in Forge (4.8 spells by turn 5 vs the build's 4.4) and got its commander out half a turn
// sooner.
function getCurveTerm(cmc) {
  if (cmc <= 2) return 5;
  if (cmc <= 3) return 4;
  if (cmc <= 4) return 3;
  if (cmc <= 6) return 1;
  return 0;
}

function scoreCard(card, edhrecCard, commanderThemes, strategyProfile, commanderColors, modePrefs) {
  // Both EDHREC terms used to contribute almost nothing. decks/1200 spanned a
  // third of a point for a commander with a few hundred decks and pinned at
  // the cap for one with tens of thousands, so it carried no ordering either
  // way; the rate fixes that the same way it did for lands. Synergy at x6 was
  // a +-2 nudge against a ~25 point theme term, which is far too quiet for the
  // one number that measures "played more with *this* commander than usual".
  const inclusionRate = getEdhrecInclusionRate(edhrecCard);
  const popularityScore = inclusionRate === null ? 0 : inclusionRate * EDHREC_CARD_INCLUSION_WEIGHT;
  const synergyScore = Number(edhrecCard.synergy || 0) * EDHREC_CARD_SYNERGY_WEIGHT;

  let roleBonus = 0;
  const role = detectRole(card, isActiveBuildTribal(strategyProfile, modePrefs));

  if (role === "ramp") roleBonus = 4;
  else if (role === "draw") roleBonus = 4;
  else if (role === "removal") roleBonus = 4;
  else if (role === "wipe") roleBonus = 3;

  // Curve First mode: cheap removal leaves mana free to develop the board or
  // hold up a second response in the same turn, so it outranks removal that
  // costs the whole turn -- see applyCurveFirstRoleTargets's linked spec.
  if (modePrefs.curveFirst && role === "removal" && card.cmc <= 2) roleBonus += 4;

  const curveBonus = getCurveTerm(card.cmc);

  const tags = detectCardTags(card);
  const themeSignals = buildThemeSignalSet(commanderThemes);
  let themeBonus = 0;

  for (const tag of tags) {
    if (themeSignals.has(normalizeThemeName(tag))) themeBonus += 5;
  }

  if (strategyProfile.wantsCreatures && isCreatureCard(card)) themeBonus += 5 * modePrefs.creatureBias;
  if (strategyProfile.wantsTokens && tokenMakerPaysOff(card, themeSignals) && strategyBonusAllowed(modePrefs, ["tokens", "gowide"])) themeBonus += 7 * modePrefs.synergyBias;
  if (strategyProfile.wantsSacrifice && isSacrificeCard(card) && strategyBonusAllowed(modePrefs, ["sacrifice", "aristocrats"])) themeBonus += 6 * modePrefs.synergyBias;
  if (strategyProfile.wantsGoWide && isCreatureCard(card) && strategyBonusAllowed(modePrefs, ["tokens", "gowide"])) themeBonus += 3 * modePrefs.creatureBias;

  if (strategyProfile.wantsTribal) {
    for (const tribe of strategyProfile.tribalTypes) {
      if (hasTribalType(card, tribe) && tribalBonusAllowed(modePrefs, tribe)) themeBonus += 10 * modePrefs.tribalBias;
    }
  }

  if (themeSignals.has("group hug") && tags.includes("opponent draw")) themeBonus += 4;
  if (themeSignals.has("counters") && tags.includes("counters")) themeBonus += 4;
  if (themeSignals.has("cantrips") && tags.includes("cantrips")) themeBonus += 3;
  themeBonus += getThemeFocusAdjustment(card, tags, modePrefs);
  // Commander-driven, so it sits outside the theme-focus gate: the engine a
  // commander needs does not depend on which plan the player picked.
  themeBonus += getEngineBonus(card, modePrefs.engineNeeds);
  themeBonus += getEdhrecReferenceBonus(edhrecCard, modePrefs);

  let penalty = 0;
  if (isLowPriorityMonoColorRock(card, commanderColors, strategyProfile)) penalty += 8;
  if (modePrefs.casualBias > 1 && isGameChanger(card.name)) penalty += 10 * modePrefs.casualBias;
  if (modePrefs.fewerStaplesBias > 1 && isGenericStaple(card)) penalty += 6 * modePrefs.fewerStaplesBias;

  return synergyScore * modePrefs.synergyBias + popularityScore + roleBonus + curveBonus + themeBonus - penalty;
}

function scoreFallbackCard(card, commanderThemes, strategyProfile, commanderColors, modePrefs) {
  let score = 5;

  const role = detectRole(card, isActiveBuildTribal(strategyProfile, modePrefs));
  if (role === "ramp") score += 4;
  else if (role === "draw") score += 4;
  else if (role === "removal") score += 4;
  else if (role === "wipe") score += 3;

  if (modePrefs.curveFirst && role === "removal" && card.cmc <= 2) score += 4;

  score += getCurveTerm(card.cmc);

  const tags = detectCardTags(card);
  const themeSignals = buildThemeSignalSet(commanderThemes);
  // This is the keyword-tag guess minimal mode exists to avoid: a card
  // earns this bonus for merely mentioning a theme word in its own text
  // (detectCardTags), with no check that it actually pays off the theme --
  // the mechanism behind weak picks like Human Torch, Johnny Storm riding a
  // "+1/+1 counters" mention into a counters-adjacent slot. Skipped here
  // rather than in buildThemeCandidateNames, since this loop runs whether or
  // not that function ever gets called.
  if (!modePrefs.minimalBuild) {
    for (const tag of tags) {
      if (themeSignals.has(normalizeThemeName(tag))) score += 4 * modePrefs.synergyBias;
    }
  }

  score += getThemeFocusAdjustment(card, tags, modePrefs);
  score += getEngineBonus(card, modePrefs.engineNeeds);

  if (strategyProfile.wantsCreatures && isCreatureCard(card)) score += 6 * modePrefs.creatureBias;
  if (strategyProfile.wantsTokens && tokenMakerPaysOff(card, themeSignals) && strategyBonusAllowed(modePrefs, ["tokens", "gowide"])) score += 8 * modePrefs.synergyBias;
  if (strategyProfile.wantsSacrifice && isSacrificeCard(card) && strategyBonusAllowed(modePrefs, ["sacrifice", "aristocrats"])) score += 7 * modePrefs.synergyBias;
  if (strategyProfile.wantsGoWide && isCreatureCard(card) && strategyBonusAllowed(modePrefs, ["tokens", "gowide"])) score += 3 * modePrefs.creatureBias;

  if (strategyProfile.wantsTribal) {
    for (const tribe of strategyProfile.tribalTypes) {
      if (hasTribalType(card, tribe) && tribalBonusAllowed(modePrefs, tribe)) score += 12 * modePrefs.tribalBias;
    }
  }

  if (isLowPriorityMonoColorRock(card, commanderColors, strategyProfile)) score -= 8;
  if (modePrefs.casualBias > 1 && isGameChanger(card.name)) score -= 10 * modePrefs.casualBias;
  if (modePrefs.fewerStaplesBias > 1 && isGenericStaple(card)) score -= 6 * modePrefs.fewerStaplesBias;

  return score;
}
