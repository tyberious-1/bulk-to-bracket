// Theme vocabulary and detection.
//
// EDHREC tag names, our own internal theme signals, and tribal names all
// describe the same ideas with different words. getThemeAliases is the
// translation layer; everything downstream compares normalized alias sets
// rather than raw strings.
//
// Depends on: cards.js, constants.js, csv.js, text.js

// Labels EDHREC uses for page sections rather than themes. Only consulted when
// a theme has to be guessed from the raw payload -- see extractEdhrecTagsFromData
// -- because several of these ("artifacts", "enchantments", "lands") are real
// themes too, and the only thing separating the two readings is where in the
// payload the string was found.
//
// Compared with spaces stripped. EDHREC sends these as slugs -- "topcards",
// "highsynergycards", "gamechangers" -- so the spaced spellings on this list
// never matched a single one of them, and every commander page contributed its
// own section names to the theme list.
const EDHREC_NON_THEME_LABELS = new Set([
  "creatures", "instants", "sorceries", "artifacts", "enchantments", "planeswalkers",
  "lands", "utilityartifacts", "utilitylands", "manaartifacts", "topcards",
  "highsynergycards", "newcards", "gamechangers", "similarcommanders", "budget",
  "expensive", "salt", "price", "bracket", "theme", "tribe"
].map((label) => label.replace(/\s+/g, "")));

// Could this string be the name of a theme at all? Shape only -- no opinion on
// whether EDHREC meant it as one.
function isPlausibleThemeName(tag) {
  const value = normalizeThemeName(tag);
  if (!value || value.length < 2 || value.length > 40) return false;
  if (/^[-+]?\d+$/.test(value)) return false;
  return /[a-z]/.test(value);
}

function isLikelyEdhrecTagCandidate(tag) {
  if (!isPlausibleThemeName(tag)) return false;

  // The payload is full of other commanders' names -- partner suggestions and
  // the "similar commanders" list -- and they read as themes to a walker that
  // only sees strings. None of EDHREC's 401 theme names contains a comma;
  // "Grazilaxx, Illithid Scholar" and its kind almost always do.
  if (normalizeThemeName(tag).includes(",")) return false;

  return !EDHREC_NON_THEME_LABELS.has(normalizeThemeName(tag).replace(/\s+/g, ""));
}

// Plural EDHREC tribal theme names mapped to the singular "X tribal" alias
// detectCardTags' tribal loop can actually produce. Module-level so the
// Theme/Tribal tab can enumerate every pickable tribal name without
// duplicating this table.
const TRIBAL_PLURAL_ALIASES = {
  allies: "ally tribal",
  bears: "bear tribal",
  elves: "elf tribal",
  zombies: "zombie tribal",
  dragons: "dragon tribal",
  vampires: "vampire tribal",
  humans: "human tribal",
  goblins: "goblin tribal",
  angels: "angel tribal",
  cats: "cat tribal",
  merfolk: "merfolk tribal",
  slivers: "sliver tribal",
  demons: "demon tribal",
  faeries: "faerie tribal",
  knights: "knight tribal",
  pirates: "pirate tribal",
  wizards: "wizard tribal",
  spirits: "spirit tribal",
  soldiers: "soldier tribal",
  hydras: "hydra tribal",
  ninjas: "ninja tribal",
  elementals: "elemental tribal",
  shapeshifters: "shapeshifter tribal",
  warriors: "warrior tribal",
  clerics: "cleric tribal",
  dogs: "dog tribal",
  snakes: "snake tribal",
  beasts: "beast tribal",
  wolves: "wolf tribal",
  giants: "giant tribal",
  oozes: "ooze tribal",
  wurms: "wurm tribal",
  frogs: "frog tribal",
  insects: "insect tribal",
  rogues: "rogue tribal",
  spiders: "spider tribal",
  squirrels: "squirrel tribal",
  mutants: "mutant tribal",
  gods: "god tribal",
  dwarves: "dwarf tribal",
  lizards: "lizard tribal",
  rabbits: "rabbit tribal",
  bats: "bat tribal",
  druids: "druid tribal",
  monks: "monk tribal",
  orcs: "orc tribal",
  devils: "devil tribal",
  robots: "robot tribal",
  crabs: "crab tribal",
  phoenixes: "phoenix tribal",
  praetors: "praetor tribal",
  plants: "plant tribal",
  turtles: "turtle tribal",
  archers: "archer tribal",
  illusions: "illusion tribal",
  unicorns: "unicorn tribal",
  monkeys: "monkey tribal",
  avatars: "avatar tribal",
  horses: "horse tribal",
  rebels: "rebel tribal",
  nightmares: "nightmare tribal",
  kithkin: "kithkin tribal",
  griffins: "griffin tribal",
  advisors: "advisor tribal",
  satyrs: "satyr tribal",
  shamans: "shaman tribal",
  foxes: "fox tribal",
  daleks: "dalek tribal",
  atogs: "atog tribal",
  birds: "bird tribal",
  dinosaurs: "dinosaur tribal",
  drakes: "drake tribal",
  rats: "rat tribal",
  samurai: "samurai tribal",
  treefolk: "treefolk tribal",
  warlocks: "warlock tribal"
};

// Every theme the app can read from card text on its own, whatever EDHREC lists for a commander. The theme pickers offer
// these after EDHREC's themes, so a plan nobody has posted (Charix as Lockdown) can still be built from the collection.
// Each name resolves through getThemeAliases to tags detectCardTags produces.
const APP_THEMES = [
  "+1/+1 counters", "artifacts", "aristocrats", "auras", "blink", "burn", "card draw", "clones", "colorless creatures", "control", "counterspells",
  "defenders", "discard", "enchantress", "equipment", "etb", "extra combats", "extra turns", "glass cannon", "go wide", "graveyard",
  "group hug", "hatebears", "infect", "lands matter", "lifegain", "lockdown", "mill", "ninjutsu", "power matters",
  "proliferate", "reanimator", "sacrifice", "sagas", "spell copy", "spellslinger", "theft", "tokens",
  "toughness matters", "unblockable", "vehicles", "voltron", "wheels", "x spells"
];

function getThemeAliases(theme) {
  const normalized = normalizeThemeName(theme);
  const aliases = new Set([normalized]);

  const directAliases = {
    "the ring": ["the ring tempts you"],
    "+1/+1 counters": ["counters", "countersmatter"],
    "counters matter": ["counters", "countersmatter"],
    "-1/-1 counters": ["counters"],
    "tokens": ["tokens", "gowide"],
    "sacrifice": ["sacrifice"],
    "aristocrats": ["sacrifice", "tokens", "gowide"],
    "lifegain": ["lifegain"],
    "artifacts": ["artifacts"],
    "enchantress": ["enchantments"],
    "lands matter": ["lands"],
    "landfall": ["lands"],
    "spellslinger": ["spellslinger", "cantrips"],
    "cantrips": ["cantrips", "spellslinger"],
    "wheels": ["wheels"],
    "group hug": ["group hug", "opponent draw"],
    "card draw": ["card draw", "cantrips"],
    "reanimator": ["reanimator", "graveyard"],
    "graveyard": ["graveyard", "reanimator"],
    "self mill": ["graveyard", "reanimator"],
    "mill": ["graveyard"],
    "blink": ["blink"],
    "voltron": ["voltron"],
    "equipment": ["voltron"],
    "auras": ["voltron"],
    "unblockable": ["unblockable"],
    "infect": ["infect"],
    "poison": ["infect"],
    "toxic": ["infect"],
    "ninjutsu": ["ninjutsu", "unblockable"],
    "theft": ["theft"],
    "steal": ["theft"],
    "control": ["control"],
    "spell copy": ["spell copy", "spellslinger"],
    "storm": ["spellslinger", "spell copy"],
    "stax": ["hatebears"],
    // Food, Treasure, Clues and Thopters read their own token words (scoring.js THEME_TEXT_READERS): "artifacts" and "tokens"
    // here made 22-24% of all cards read as Food (2026-12-05 audit)
    "treasure": ["treasure"],
    "food": ["food"],
    "clues": ["clues"],
    "populate": ["tokens", "gowide"],
    "proliferate": ["counters", "countersmatter"],
    "modified creatures": ["counters", "countersmatter", "voltron"],
    "sagas": ["enchantments"],
    "historic": ["artifacts"],
    "hatebears": ["hatebears"],
    "hydras": ["hydra tribal", "counters"],
    "artificers": ["artificer tribal", "artifacts"],
    "golems": ["golem tribal", "artifacts"],
    "thopters": ["thopter tribal", "thopters"],
    "constructs": ["construct tribal", "artifacts"],
    "x spells": ["x spells"],
    "colorless": ["colorless creatures"],
    "burn": ["burn"],
    "discard": ["discard"],
    "etb": ["etb"],
    "clones": ["clones"],
    "toughness matters": ["toughness matters"],
    "glass cannon": ["glass cannon"],
    "glass cannons": ["glass cannon"],
    "defenders": ["defenders", "toughness matters"],
    "power matters": ["power matters"],
    "power": ["power matters"],
    "go wide": ["gowide", "tokens"],
    "prison": ["hatebears"],
    "counterspells": ["counterspells", "control"],
    "lockdown": ["lockdown"]
  };

  // Keys are written the way EDHREC prints a theme ("+1/+1 counters"), but the lookup uses the normalized name, which
  // turns "/" into a space ("+1 +1 counters"). Normalize the keys too, or those themes never reach their aliases.
  const direct = directAliases[normalized]
    || Object.entries(directAliases).find(([key]) => normalizeThemeName(key) === normalized)?.[1];
  if (direct) {
    for (const alias of direct) aliases.add(alias);
  }

  if (TRIBAL_PLURAL_ALIASES[normalized]) aliases.add(TRIBAL_PLURAL_ALIASES[normalized]);
  if (normalized.endsWith(" tribal")) aliases.add(normalized);
  // A creature type the fixed tables lack (Minotaurs): EDHREC names it as a plural and the commander reader finds it, so the
  // tribal machinery must accept it. A theme with a direct alias keeps its own meaning ("clones" is a plan, not Clone cards).
  if (!direct && !TRIBAL_PLURAL_ALIASES[normalized]) {
    const type = creatureTypeFromThemeWord(normalized);
    if (type) aliases.add(`${type} tribal`);
  }
  return Array.from(aliases);
}

// The creature type a one-word theme names ("minotaurs" -> "minotaur"), from the reader's full type list, or "".
function creatureTypeFromThemeWord(word) {
  if (typeof centerTypeWord !== "function" || typeof CATALOG_CREATURE_TYPES === "undefined") return "";
  if (!/^[a-z'-]+$/.test(word)) return "";
  const type = centerTypeWord(word);
  return type && CATALOG_CREATURE_TYPES.has(type) ? type : "";
}

// A creature type in EDHREC's theme spelling ("elf" -> "elves"), the inverse of centerTypeWord's plural reading.
const CREATURE_TYPE_PLURALS = { elf: "elves", wolf: "wolves", dwarf: "dwarves", werewolf: "werewolves", thief: "thieves", mouse: "mice", fungus: "fungi", ox: "oxen", cyclops: "cyclopes" };
function pluralizeCreatureType(type) {
  const t = String(type || "").toLowerCase();
  if (CREATURE_TYPE_PLURALS[t]) return CREATURE_TYPE_PLURALS[t];
  if (/[^aeiou]y$/.test(t)) return t.slice(0, -1) + "ies";
  if (/(?:s|x|z|ch|sh)$/.test(t)) return t + "es";
  return t + "s";
}

function buildThemeSignalSet(themes) {
  const signals = new Set();
  for (const theme of themes || []) {
    for (const alias of getThemeAliases(theme)) {
      if (alias) signals.add(alias);
    }
  }
  return signals;
}

function commanderHasTheme(commanderThemes, signal) {
  return buildThemeSignalSet(commanderThemes).has(normalizeThemeName(signal));
}

function getCommanderTribalThemes(commanderThemes) {
  const tribal = [];
  const seen = new Set();
  for (const theme of commanderThemes || []) {
    for (const alias of getThemeAliases(theme)) {
      if (alias.endsWith(" tribal") && !seen.has(alias)) {
        seen.add(alias);
        tribal.push(alias);
      }
    }
  }
  return tribal;
}

function detectTribalThemes(cards) {
  const counts = {};
  for (const tribalType of TRIBAL_TYPES) counts[tribalType] = 0;

  for (const card of cards) {
    if (!card) continue;
    const combined = `${getCardType(card)} ${getCardText(card)}`;

    for (const tribalType of TRIBAL_TYPES) {
      const pattern = new RegExp(`\\b${tribalType}\\b`, "g");
      const matches = combined.match(pattern);
      if (matches) counts[tribalType] += matches.length;
    }
  }

  return Object.entries(counts)
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([tribe]) => `${tribe} tribal`);
}

// Themes for a commander EDHREC gave no tags for, read from the commander's own words and kept only when the collection owns
// enough to build on (2026-11-17). The reader's `type` (a creature type it names), `keyword` and `term` records name the thing
// the commander runs on; a card type (artifact tokens) and a thin term (+1/+1 counters) never become a theme because every deck
// has them. Order: types, then keywords, then terms; within a group, the better supported first. The first is what a build
// starts on, so a named creature type beats a keyword. Empty when nothing is readable or supported: the caller falls back.
const DERIVED_THEME_MAX = 5;
const DERIVED_THEME_MIN_OWNED = 5;

// Tags that only say the commander itself has a keyword, or that duplicate a broader tag (see deriveCommanderThemes).
// No "artifact": every deck has artifacts, so it is never a theme (fallback-themes test, Thorin).
const CENTER_CARD_TYPE_THEMES = { enchantment: "enchantments", instant: "spellslinger", sorcery: "spellslinger", saga: "sagas", shrine: "shrines", lesson: "lessons", vehicle: "vehicles", equipment: "voltron", aura: "voltron", legendary: "legends" };
const COMMANDER_SELF_KEYWORD_TAGS = new Set(["flying", "deathtouch", "haste", "flash", "defenders", "gowide", "countersmatter", "opponent draw", "legends"]);

// The themes a commander's own words name, in groups: creature types, keywords, terms, what it does with the board
// (plays), and last the theme tags read off its text (read). deriveCommanderThemes keeps those the collection supports;
// plan ranking (plans.js) puts plans that match them first.
function getCommanderThemeGroups(texts) {
  const types = [];
  const keywords = [];
  const terms = [];
  // Terms the center reader calls too thin to build on ("counters" in High Perfect Morcant's proliferate): not a theme
  // on their own, but plan ranking may still use them to choose between EDHREC's plans.
  const thinTerms = [];
  // What the commander does with the board (2026-11-25): a creature or token it pays for or feeds on is a Sacrifice
  // plan, a token trigger is Tokens, and an anthem over your creatures is Go Wide. Sarcophagus, Ship of the Dead
  // ("other creatures you control get +1/+0", "whenever a creature dies") read as nothing here, so its build fell
  // back to counting the pool and got "human tribal, artifact creature tribal".
  const plays = [];
  for (const rec of getCommanderCenter(texts)) {
    if (rec.kind === "type" && creatureTypeFromThemeWord(rec.type)) types.push(pluralizeCreatureType(rec.type));
    else if (rec.kind === "keyword" && rec.kw) keywords.push(rec.kw);
    else if (rec.kind === "term" && rec.term && !rec.thin) terms.push(rec.term);
    else if (rec.kind === "term" && rec.term) thinTerms.push(rec.term);
    else if (rec.kind === "exchange" && /^(?:creatures?|tokens?|permanents?|artifacts? or creatures?|creatures? or artifacts?)$/.test(String(rec.pays || ""))) plays.push("sacrifice");
    else if (rec.kind === "event" && rec.event === "token-created") plays.push("tokens");
    // A card type the commander names that is not a creature type ("artifact spells", "instant or sorcery").
    else if (rec.kind === "type" && CENTER_CARD_TYPE_THEMES[rec.type]) plays.push(CENTER_CARD_TYPE_THEMES[rec.type]);
    else if (rec.kind === "attach") plays.push("voltron");
    else if (rec.kind === "mechanic" && /^(?:earth|fire|water|air)bend/.test(String(rec.name || ""))) plays.push(String(rec.name).replace(/bend(?:ing)?$/, "bending"));
  }
  const lowered = texts.join("\n").toLowerCase();
  // "Tokens", not "Go Wide": the local matcher reads a theme by its words on cards, and no card says "go wide".
  if (/\b(?:other )?creatures you control get \+\d+\/\+\d+/.test(lowered)) plays.push("tokens");
  // Counter words the center reader calls thin (2026-11-26): "blights" puts a -1/-1 counter on a creature (High Perfect
  // Morcant, Auntie Ool) and "proliferate" grows counters already there. Both are EDHREC themes by name, so plan ranking can
  // match them instead of the broad "counters" (which also matched +1/+1 plans). Reminder text is dropped first: Morcant's
  // "(Choose any number of permanents...)" is not its own words.
  const ownWords = lowered.replace(/\([^)]*\)/g, "");
  if (/\bblights?\b|-1\/-1 counters?\b/.test(ownWords)) plays.push("minus 1 minus 1 counters");
  if (/\bproliferate\b/.test(ownWords)) plays.push("proliferate");
  if (namesColorlessCreatures(ownWords)) plays.unshift("colorless creatures");
  // Last resort, when the center reader found no plan: what the theme readers see in the commander's own words
  // (detectCardTags on its text alone, not its type line or stats). Measured 2026-11-25 over 700 owned commanders: 510
  // derived no theme, so a new card with no EDHREC themes (Sarcophagus) fell back to counting the pool. A keyword the
  // commander merely has (flying, haste) is not a plan for the 99.
  const read = [];
  for (const text of texts) {
    for (const tag of detectCardTags({ text, type: "", raw: {} })) {
      if (!COMMANDER_SELF_KEYWORD_TAGS.has(tag)) read.push(tag);
    }
  }
  return { types, keywords, terms, thinTerms, plays, read };
}

// The plan a player reads off the commander (Seth, 2026-12-08): what its ability CONSUMES (the fuel the 99 must supply) and
// what makes its PAYOUT big. Themes in plan order, fuel first, at most 3. Seth's picks won pods where the EDHREC default
// lost (Svella Stompy 7 vs 0 of 23, Geist 7 vs 1, Tatsunari 5 vs 2 of 24). The rules are by category:
//   fuel   "whenever you cast an enchantment / artifact / instant or sorcery spell" -> enchantress / artifacts / spellslinger
//   payout "cast ... without paying its mana cost" (no small mana-value cap): the bigger the card, the bigger the payout ->
//          stompy in green, big mana otherwise
//          its own protection (hexproof, shroud, indestructible, ward) + an attack or combat-damage trigger -> voltron
//          "can't be blocked" + a combat-damage-to-a-player trigger -> unblockable; +1/+1 counters from that trigger -> counters
//          "X is the number of creatures you control" -> tokens (go wide)
//   rider  a payoff that drains or gains life -> lifegain
// A token made for one combat (Geist's Angel) or a single named legendary token (Keimi) is the payout, not a plan, so tokens
// and tribes are not read from it. Reminder text is dropped first.
function readCommanderPlan(commanderTexts, commanderColors = []) {
  const own = (commanderTexts || []).filter(Boolean).join("\n").toLowerCase().replace(/\([^)]*\)/g, "");
  if (!own) return [];
  const fuel = [], payout = [], rider = [];
  for (const m of own.match(/whenever you cast an? ([a-z ]+?) spell/g) || []) {
    if (/enchantment/.test(m)) fuel.push("enchantress");
    else if (/artifact/.test(m)) fuel.push("artifacts");
    else if (/instant|sorcery|noncreature/.test(m)) fuel.push("spellslinger");
    // Historic is an artifact, a legendary or a Saga: the artifacts plan holds most of them (Jhoira, Teshar; 2026-12-24 Jhoira
    // defaulted to Burn + Card Draw + Tokens).
    else if (/historic/.test(m)) fuel.push("artifacts");
  }
  // A commander that copies or rewards spells aimed at one creature (Ivy; Pearl-Ear's Aura spells; Colleen Wing, Mockingbird)
  // runs on Auras and target pumps: the Auras plan holds both (Ivy's default was Spellslinger + Cantrips + Aggro, 2 Auras of 211 owned).
  if (/spell that targets (?:only )?(?:a |an )?(?:single )?(?:other )?creature|whenever you cast an? [a-z ]*spell that targets/.test(own)) fuel.push("auras");
  // "Whenever X and at least one other creature attack" (Sokka), "whenever you attack with three or more creatures" (Gallia):
  // the payoff needs a wide attack, so the go-wide plan.
  if (/whenever [^.]*and at least one other creature attack|whenever you attack with (?:two|three|four|five|six|x) or more creatures/.test(own)) payout.push("tokens");
  if (/whenever an? (?:nontoken )?enchantment (?:you control )?enters/.test(own)) fuel.push("enchantress");
  // A creature type the commander rewards is fuel too: an anthem ("other Dwarves you control get"), a trigger on it, a cost
  // cut. Only letting the type be cast (Hakoda: "cast Ally spells from the top") is not a reward: Seth 2026-12-10, Hakoda's
  // Ally plan only adds small bodies (pods: Ally 1/20, Blink 4/19) and Hakoda is best in the 99.
  for (const re of [/\b([a-z]+) spells you cast/g, /\bother ([a-z]+) you control/g,
    /\bwhenever (?:a|an|another) (?:nontoken )?([a-z]+) (?:you control )?(?:enters|dies|attacks)/g]) {
    for (const m of own.matchAll(re)) {
      const type = [m[1], m[1].replace(/ies$/, "y").replace(/ves$/, "f").replace(/s$/, "")].find((w) => CATALOG_CREATURE_TYPES.has(w));
      if (type) fuel.push(type + " tribal");
    }
  }
  // The free-cast ability (its whole line) must allow permanents: a free instant or sorcery (Codie, Velomachus, Kaho) is a spells plan.
  const freeCast = own.split("\n").find((s) => /without paying (?:its|their) mana costs?/.test(s));
  if (freeCast && !/instant|sorcery|mana value [0-3] or less/.test(freeCast)) {
    payout.push((commanderColors || []).map((c) => String(c).toUpperCase()).includes("G") ? "stompy" : "big mana");
  }
  // "Put a +1/+1 counter on each colorless creature you control" (Vannifar): the creatures are what the 99 must supply.
  if (namesColorlessCreatures(own)) fuel.push("colorless creatures");
  const attacks = /whenever [^.]*?\b(?:attacks|deals combat damage)/.test(own);
  if (attacks && /^(?:hexproof|shroud|indestructible|ward)\b/m.test(own)) payout.push("voltron");
  // A token kind the commander eats is its fuel (Greta: "Sacrifice a Food: put a +1/+1 counter", "Sacrifice a Food: draw").
  for (const m of own.matchAll(/\bsacrifice (?:an?|one or more|x|two|three) (food|clue|blood)\b/g)) fuel.push(m[1]);
  // One attacker made big (Squall: "attacks alone" gains double strike) is a voltron plan.
  if (/\battacks alone\b/.test(own)) payout.push("voltron");
  // A commander that pays out for Equipment and Auras on its creatures (Koll: "creature tokens you control that are enchanted
  // or equipped get +1/+1"; Bruenor, Reyav, Syr Armont) is fed by attachments: voltron. Pauper Commander pods 2026-12-11:
  // Koll Voltron suited up 2+ bodies by round 6 in 13 of 24 games, its Tokens default in 4 of 24.
  if (/\b(?:equipped or enchanted|enchanted or equipped|(?:equipped|enchanted) creatures? you control|whenever an? (?:equipped|enchanted) creature|for each (?:aura|equipment) attached)\b/.test(own)) fuel.push("voltron");
  const hits = /deals combat damage to (?:a player|an opponent)/.test(own);
  if (hits && /\bcan't be blocked\b/.test(own)) payout.push("unblockable");
  if (hits && /put (?:a|an|\w+) \+1\/\+1 counters? on/.test(own)) payout.push("counters");
  if (/x is the number of creatures you control/.test(own)) payout.push("tokens");
  if (/(?:loses? \d+ life and you gain|you gain \d+ life)/.test(own) && (fuel.length || payout.length)) rider.push("lifegain");
  return Array.from(new Set([...fuel, ...payout, ...rider])).slice(0, 3);
}

// Every theme the commander's own words name, normalized (getCommanderThemeGroups, flattened).
function getCommanderTextThemes(commanderTexts) {
  const texts = (commanderTexts || []).filter(Boolean);
  if (!texts.length) return [];
  const { types, keywords, terms, thinTerms, plays, read } = getCommanderThemeGroups(texts);
  return Array.from(new Set([...types, ...keywords, ...terms, ...thinTerms, ...plays, ...read].map(normalizeThemeName).filter(Boolean)));
}

// Words the text reader finds in almost any commander (a trigger, a draw, a token): they say how a card works, not what
// the 99 should be. Left out of getCommanderEngineThemes so they never decide a default plan (2026-12-24: Sokka read as
// "card draw", Inga as "etb", Klaw as "etb").
const GENERIC_TEXT_THEMES = new Set(["etb", "card draw", "tokens", "sacrifice", "graveyard", "counters", "attack triggers", "tap untap",
  "self damage", "group slug", "burn", "scry", "surveil", "topdeck", "lands", "exile", "bounce", "anthems", "power matters",
  "unblockable", "stun", "speed", "hatebears", "legends", "prowess", "extra upkeeps", "pingers", "saboteurs", "lifedrain",
  "self discard", "modal spells", "stax", "prison", "looting", "voltron", "deathtouch", "flying", "haste", "control", "combo",
  "aggro", "midrange", "ramp", "counterspells"]);

// The named engines in a commander's own words, reading order: what its text asks of the 99 (infect, clues, blink, lessons,
// firebending, spell copy ...). A creature type, a keyword the commander merely has and a generic word are not engines.
// Used to promote a plan when the EDHREC default names none of them (applyTextEngineRead in plans.js).
function getCommanderEngineThemes(commanderTexts) {
  const texts = (commanderTexts || []).filter(Boolean);
  if (!texts.length) return [];
  const { terms, thinTerms, plays, read } = getCommanderThemeGroups(texts);
  const out = [];
  for (const theme of [...plays, ...terms, ...thinTerms, ...read].map(normalizeThemeName)) {
    if (!theme || out.includes(theme) || GENERIC_TEXT_THEMES.has(theme) || /\btribal$/.test(theme)) continue;
    // A creature type or token type (thopters, elementals) is the typal reading's business, not an engine.
    if (theme.split(" ").length === 1 && [theme, theme.replace(/ies$/, "y").replace(/ves$/, "f").replace(/s$/, "")].some((w) => CATALOG_CREATURE_TYPES.has(w))) continue;
    out.push(theme);
  }
  return out;
}

function deriveCommanderThemes(commanderTexts, collectionData, allOwnedCardData, commanderColors) {
  const texts = (commanderTexts || []).filter(Boolean);
  if (!texts.length) return [];
  const { types, keywords, terms, plays, read } = getCommanderThemeGroups(texts);
  const out = [];
  const seen = new Set();
  // Support is counted by words on the cards and by theme tags: no card prints "voltron" or "spellslinger".
  let ownedTags = null;
  const supportFor = (theme) => {
    const names = findLocalThemeMatches(theme, collectionData, allOwnedCardData, commanderColors);
    if (!ownedTags) {
      ownedTags = [];
      for (const entry of getCollectionEntries(collectionData)) {
        const card = allOwnedCardData.get(entry.normalizedName);
        if (!card || getCardType(card).includes("land") || !legalForCommander(card.colors, commanderColors, card)) continue;
        ownedTags.push([entry.normalizedName, new Set(detectCardTags(card).map(normalizeThemeName))]);
      }
    }
    const aliases = getThemeAliases(theme).map(normalizeThemeName);
    for (const [name, tags] of ownedTags) if (aliases.some((alias) => tags.has(alias))) names.add(name);
    return names.size;
  };
  for (const group of [types, keywords, terms, plays, read]) {
    // The text reading is a last resort: only when the center reader's themes found no support.
    if (group === read && out.length) break;
    const supported = [];
    for (const theme of group) {
      if (seen.has(theme)) continue;
      seen.add(theme);
      const owned = supportFor(theme);
      if (owned >= DERIVED_THEME_MIN_OWNED) supported.push({ theme, owned });
    }
    supported.sort((a, b) => b.owned - a.owned);
    for (const s of supported) out.push(s.theme);
  }
  return out.slice(0, DERIVED_THEME_MAX);
}

async function detectCommanderThemes(edhrecCards, edhrecTags, collectionData, allOwnedCardData, commanderColors, commanderTexts) {
  // edhrecTags already carries extractEdhrecTagsFromData's own count-based
  // selection (see EDHREC_THEME_MAX_COUNT in edhrec.js) -- re-truncating to 5
  // here would throw away exactly the secondary themes that selection was
  // built to keep, "Power Matters" among them.
  const cleanedTags = Array.from(new Set((edhrecTags || []).map(normalizeThemeName).filter(Boolean)));
  if (cleanedTags.length) {
    return cleanedTags;
  }

  // No tags: read the commander before counting the pool. The pool count below mirrors whichever cards come first in the
  // collection, so two different commanders got the same themes (Shelob and Sethron: "human tribal, artifact creature tribal").
  const derived = deriveCommanderThemes(commanderTexts, collectionData, allOwnedCardData, commanderColors);
  if (derived.length) return derived;

  const themeCards = [];
  const topSynergy = [...edhrecCards]
    .sort((a, b) => b.synergy - a.synergy)
    .slice(0, 36);

  for (const entry of topSynergy) {
    const card = allOwnedCardData.get(normalizeCardName(entry.name));
    if (card) themeCards.push(card);
  }

  const ownedThemeCandidates = [];
  const collectionEntries = getCollectionEntries(collectionData);
  for (const entry of collectionEntries) {
    if (ownedThemeCandidates.length >= 80) break;

    const card = allOwnedCardData.get(entry.normalizedName);
    if (!card) continue;
    if (!legalForCommander(card.colors, commanderColors, card)) continue;

    if (
      getCardType(card).includes("creature") ||
      getCardText(card).includes("token") ||
      getCardText(card).includes("sacrifice") ||
      getCardText(card).includes("+1/+1 counter") ||
      getCardText(card).includes("draw") ||
      getCardText(card).includes("graveyard") ||
      getCardText(card).includes("whenever")
    ) {
      ownedThemeCandidates.push(card);
    }
  }

  const combinedCards = [...themeCards, ...ownedThemeCandidates];

  const themeCounts = {
    "group hug": 0,
    counters: 0,
    cantrips: 0,
    wheels: 0,
    "opponent draw": 0,
    graveyard: 0,
    tokens: 0,
    artifacts: 0,
    enchantments: 0,
    lands: 0,
    spellslinger: 0,
    sacrifice: 0,
    countersmatter: 0,
    lifegain: 0,
    reanimator: 0,
    blink: 0,
    gowide: 0,
    voltron: 0
  };

  for (const card of combinedCards) {
    const text = getCardText(card);
    const type = getCardType(card);

    if (text.includes("each player draws") || text.includes("each opponent draws")) {
      themeCounts["group hug"] += 3;
      themeCounts["opponent draw"] += 2;
    }

    if (
      text.includes("target opponent draws") ||
      text.includes("an opponent draws") ||
      text.includes("that player draws")
    ) {
      themeCounts["group hug"] += 2;
      themeCounts["opponent draw"] += 3;
    }

    if (
      text.includes("draw a card") &&
      (type.includes("instant") || type.includes("sorcery")) &&
      card.cmc <= 2
    ) {
      themeCounts.cantrips += 3;
      themeCounts.spellslinger += 1;
    }

    if (
      text.includes("each player discards") ||
      text.includes("then draws") ||
      text.includes("discard their hand") ||
      text.includes("wheel")
    ) {
      themeCounts.wheels += 3;
    }

    if (
      text.includes("+1/+1 counter") ||
      text.includes("put a counter on") ||
      text.includes("put counters on")
    ) {
      themeCounts.counters += 3;
      themeCounts.countersmatter += 2;
    }

    if (text.includes("proliferate") || text.includes("double the number of")) {
      themeCounts.counters += 2;
      themeCounts.countersmatter += 3;
    }

    if (text.includes("graveyard")) themeCounts.graveyard += 2;

    if (text.includes("create") && text.includes("token")) {
      themeCounts.tokens += 2;
      themeCounts.gowide += 2;
    }

    if (type.includes("artifact")) themeCounts.artifacts += 1;
    if (type.includes("enchantment")) themeCounts.enchantments += 1;
    if (text.includes("landfall") || text.includes("search your library for a land")) themeCounts.lands += 2;
    if (type.includes("instant") || type.includes("sorcery")) themeCounts.spellslinger += 1;
    if (text.includes("sacrifice")) themeCounts.sacrifice += 3;
    if (text.includes("gain life") || text.includes("life total")) themeCounts.lifegain += 2;

    if (text.includes("return target creature card from your graveyard") || text.includes("reanimate")) {
      themeCounts.reanimator += 3;
    }

    if (
      text.includes("exile another target") ||
      text.includes("return it to the battlefield") ||
      text.includes("blink")
    ) {
      themeCounts.blink += 3;
    }

    if (
      text.includes("equipped creature") ||
      text.includes("enchanted creature") ||
      text.includes("commander damage")
    ) {
      themeCounts.voltron += 2;
    }
  }

  const normalThemes = Object.entries(themeCounts)
    .sort((a, b) => b[1] - a[1])
    .filter(([, count]) => count > 1)
    .slice(0, 4)
    .map(([theme]) => theme);

  const tribalThemes = detectTribalThemes(combinedCards);
  return [...normalThemes, ...tribalThemes].slice(0, 12);
}

function getCommanderStrategyProfile(commanderName, commanderThemes, commanderColors) {
  const normalizedName = normalizeCardName(commanderName);
  const themeSignals = buildThemeSignalSet(commanderThemes);

  const profile = {
    wantsCreatures: false,
    wantsTokens: false,
    wantsSacrifice: false,
    wantsTribal: false,
    tribalTypes: [],
    wantsCantrips: false,
    wantsCounters: false,
    wantsGroupHug: false,
    wantsGoWide: false,
    monoColor: commanderColors.length === 1
  };

  if (themeSignals.has("tokens")) profile.wantsTokens = true;
  if (themeSignals.has("sacrifice")) profile.wantsSacrifice = true;
  if (themeSignals.has("gowide")) profile.wantsGoWide = true;
  if (themeSignals.has("cantrips") || themeSignals.has("spellslinger")) profile.wantsCantrips = true;
  if (themeSignals.has("counters") || themeSignals.has("countersmatter")) profile.wantsCounters = true;
  if (themeSignals.has("group hug") || themeSignals.has("opponent draw")) profile.wantsGroupHug = true;

  const tribalThemes = getCommanderTribalThemes(commanderThemes);
  if (tribalThemes.length) {
    profile.wantsTribal = true;
    profile.wantsCreatures = true;
    profile.tribalTypes = tribalThemes.map((t) => t.replace(" tribal", ""));
  }

  if (profile.wantsTokens || profile.wantsSacrifice || profile.wantsGoWide) {
    profile.wantsCreatures = true;
  }

  if (normalizedName.includes("ib halfheart")) {
    profile.wantsCreatures = true;
    profile.wantsTokens = true;
    profile.wantsSacrifice = true;
    profile.wantsTribal = true;
    profile.wantsGoWide = true;
    if (!profile.tribalTypes.includes("goblin")) profile.tribalTypes.push("goblin");
  }

  return profile;
}

// A plan focuses several themes at once ("auras~voltron"): the focus string
// joins them with PLAN_THEME_SEPARATOR, and each theme still feeds the same
// alias/tribal machinery a single focus uses.
const PLAN_THEME_SEPARATOR = "~";

function splitFocusThemes(themeFocus) {
  return String(themeFocus || "").split(PLAN_THEME_SEPARATOR).map((t) => t.trim()).filter(Boolean);
}

// True when any focused theme normalizes to one of `signals`. Reads
// focusedThemeSignals, falling back to the single focusedThemeSignal for
// callers that build a modePrefs by hand.
function focusHasSignal(modePrefs, ...signals) {
  const focused = modePrefs?.focusedThemeSignals || (modePrefs?.focusedThemeSignal ? [modePrefs.focusedThemeSignal] : []);
  return signals.some((signal) => focused.includes(signal));
}

function getModePreferences(mode, strategyProfile) {
  const modeParts = String(mode || "").split("|").map((part) => part.trim()).filter(Boolean);
  const themePart = modeParts.find((part) => part.startsWith("theme:"));

  const themeFocus = themePart ? themePart.slice(6) : "";
  const focusThemes = splitFocusThemes(themeFocus);
  const focusedThemeSignals = focusThemes.map((theme) => normalizeThemeName(theme));
  const focusedThemeSignal = focusedThemeSignals[0] || "";
  const focusedTribalThemes = getCommanderTribalThemes(focusThemes);
  const tribalFocus = focusedTribalThemes.length > 0;
  const focusedTribalTypes = focusedTribalThemes.map((theme) => theme.replace(" tribal", ""));
  const themeFocusAliases = Array.from(new Set(
    focusThemes.flatMap((theme) => getThemeAliases(theme)).map((alias) => normalizeThemeName(alias))
  ));
  const creatureFocusedTheme = focusedThemeSignals.some((signal) => ["tokens", "blink", "reanimator", "elves", "zombies", "goblins", "humans", "angels", "dragons", "bears"].includes(signal));

  return {
    mode,
    themeFocus,
    focusedThemeSignal,
    focusedThemeSignals,
    focusedTribalTypes,
    themeFocusAliases,
    minimalBuild: modeParts.includes("minimal"),
    curveFirst: modeParts.includes("curveFirst"),
    eventEngines: !modeParts.includes("noEvents"),
    synergyBias:
      themeFocus ? 1.45 : 1,
    creatureBias:
      tribalFocus || creatureFocusedTheme ? 1.3 :
      strategyProfile.wantsCreatures ? 1.1 : 1,
    casualBias: 1,
    manaBaseBias: 1,
    fewerStaplesBias: 1,
    tribalBias: tribalFocus ? 1.55 : 1
  };
}

// Theme candidates for the backfill.
//
// scoreFallbackCard's theme term reads detectCardTags, which knows a fixed
// vocabulary of about twenty tags. Most themes EDHREC actually names -- landfall,
// clues, elementals, toolbox -- are not among them, so every owned card scored
// the same zero for theme fit and the backfill filled Yisan's toolbox deck with
// Wary Okapi and Spined Karok. Two commanders sharing a color got the same
// generic bodies: Yisan and Lonis shared 10 of 31 backfilled cards.
//
// So match the theme EDHREC named, rather than a tag we happen to have a
// detector for. Every owned card's oracle text and subtypes are already cached,
// which covers any theme whose name appears on the cards that serve it.

// EDHREC theme names against Scryfall functional tag names.
//
// The two vocabularies describe the same ideas and agree on almost none of the
// spellings: EDHREC names a theme as a plural noun for the deck that plays it,
// Scryfall tags the card with a verb or a singular. Passing EDHREC's name
// straight through as `otag:<name>` therefore missed nearly everything --
// measured across 8 commanders, 24 of 26 lookups returned zero cards, including
// every one of reanimator, clones, tokens, artifacts, sacrifice and equipment.
// The landfall example in fetchScryfallThemeCardNames' comment happens to be
// one of the few names that lines up.
//
// Most of the gap closes mechanically, which getScryfallThemeTags does below:
// singularize, then try Scryfall's "synergy-" and "-matters" prefixes. Checked
// against Scryfall's full tag list, that ladder recovers 57 of the 58 themes
// that resolve to a usable tag at all. The table is for the irregulars it
// cannot reach -- where Scryfall names the action and EDHREC names the deck.
//
// Card counts below are Scryfall's, unfiltered by color, measured 2026-09-10.
const SCRYFALL_THEME_TAGS = {
  "reanimator": "reanimate",              // 1067; "reanimator" matches nothing
  "artifacts": "synergy-artifact",        // 1064; "artifact-matters" is 1 card
  "enchantress": "synergy-enchantment",   // 250
  "card draw": "draw-matters",            // 175; bare "draw" is every cantrip
  "storm": "storm-count-matters",         // 25
  "spell copy": "copy-spell",             // 195
  "lifedrain": "drain-life",              // 423
  "aristocrats": "sacrifice-outlet",      // 1488
  "infect": "poison-mechanics"            // 169; "synergy-infect" is 2 cards
};

// Themes that are a strategy rather than a mechanic -- combo, aggro, midrange,
// cEDH, voltron, stax, toolbox, good stuff, big mana, pillow fort -- have no
// Scryfall tag at all, by design on Scryfall's part. They fall through to the
// EDHREC theme-page fingerprint, which is the pass written for exactly them.
function singularizeThemeSlug(slug) {
  if (slug.endsWith("ies")) return `${slug.slice(0, -3)}y`;
  if (slug.endsWith("s") && !slug.endsWith("ss")) return slug.slice(0, -1);
  return slug;
}

// Tag names to try for this theme, best first. Callers stop at the first that
// returns cards.
function getScryfallThemeTags(theme) {
  const name = normalizeThemeName(theme);
  if (!name) return [];

  // A curated mapping is one we have already verified, so do not dilute it
  // with guesses that could match something broader.
  if (SCRYFALL_THEME_TAGS[name]) return [SCRYFALL_THEME_TAGS[name]];

  const slug = name.replace(/\s+/g, "-");
  const singular = singularizeThemeSlug(slug);

  return Array.from(new Set([
    slug,
    singular,
    `synergy-${singular}`,
    `${singular}-matters`
  ])).filter(Boolean);
}

// EDHREC names themes in the plural where cards read singular ("clues" against
// "sacrifice this Clue"), so try both.
function getThemeKeywords(theme) {
  const name = normalizeThemeName(theme);
  if (!name) return [];

  const keywords = [name];

  // Handle irregular plurals from EDHREC tribals before naive singularization
  const irregularSingulars = {
    allies: "ally",
    dwarves: "dwarf",
    elves: "elf",
    kithkin: "kithkin",
    merfolk: "merfolk",
    phoenixes: "phoenix",
    wolves: "wolf"
  };

  if (irregularSingulars[name]) {
    keywords.push(irregularSingulars[name]);
  } else if (name.endsWith("s")) {
    keywords.push(name.slice(0, -1));
  }

  return keywords;
}

// Whole words only. A plain substring test makes "ramp" match every trample
// creature, which handed Yisan's toolbox deck Yavimaya Wurm, Craw Giant and
// Elfhame Wurm as theme cards.
// A theme named for something Scryfall's catalogs know (a keyword, an ability word, a creature type) is matched by what the card
// is, not by the word in its text: "flying" read 1,325 owned cards by text and 913 have it, "haste" 383 against 142, while
// cycling (68 against 114), fight (16 against 51) and werewolves (3 against 32) were undercounted. "eggs" is an EDHREC theme
// for cheap artifacts but also a creature type, so it stays on the text pass.
const CATALOG_THEME_SKIP = new Set(["eggs"]);

function resolveCatalogTheme(theme) {
  if (typeof CATALOG_KEYWORDS === "undefined") return null;
  const name = normalizeThemeName(theme);
  if (CATALOG_THEME_SKIP.has(name)) return null;
  for (const form of [name, name.replace(/ies$/, "y"), name.replace(/ves$/, "f"), name.replace(/s$/, "")]) {
    if (CATALOG_KEYWORDS.has(form)) return { kind: "keyword", term: form };
    if (CATALOG_CREATURE_TYPES.has(form)) return { kind: "type", term: form };
  }
  return null;
}

// null when the card carries no Scryfall keywords (test fixtures, cards from an old cache): the caller falls back to the text pass.
function cardMatchesCatalogTheme(card, resolved) {
  if (resolved.kind === "type") return getCardSubtypes(card).includes(resolved.term);
  const raw = card.raw && Array.isArray(card.raw.keywords) ? card.raw.keywords : null;
  if (!raw) return null;
  if (raw.some((k) => String(k).toLowerCase() === resolved.term)) return true;
  // a granted keyword counts too: "gains flying", "creatures you control have deathtouch"
  return new RegExp(`\\b(?:has|have|gains?|gain) (?:[a-z+/\\d, ]+ and )?${resolved.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(getCardText(card));
}

function cardMatchesThemeText(card, theme) {
  // The word "colorless" is on mana rocks and not on most colorless creatures: read what the card is. Checked against
  // Scryfall's own color data (251 of 251 owned) and its synergy-colorless tag; see btb-gotchas.
  if (getThemeAliases(theme).includes("colorless creatures")) return getColorlessCreatureJobs(card).length > 0;
  const resolved = resolveCatalogTheme(theme);
  if (resolved) {
    const exact = cardMatchesCatalogTheme(card, resolved);
    if (exact !== null) return exact;
  }
  const keywords = getThemeKeywords(theme);
  if (!keywords.length) return false;

  const text = getCardText(card);
  const subtypes = getCardSubtypes(card);

  return keywords.some((keyword) => {
    if (subtypes.includes(keyword)) return true;
    const pattern = new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    return pattern.test(text);
  });
}

// Owned cards that read as serving this theme, by name.
function findLocalThemeMatches(theme, collectionData, allOwnedCardData, commanderColors) {
  const matches = new Set();

  for (const entry of getCollectionEntries(collectionData)) {
    const card = allOwnedCardData.get(entry.normalizedName);
    if (!card) continue;
    if (getCardType(card).includes("land")) continue;
    if (!legalForCommander(card.colors, commanderColors, card)) continue;
    if (cardMatchesThemeText(card, theme)) matches.add(entry.normalizedName);
  }

  return matches;
}

// Below this, a theme has told the backfill almost nothing and is worth a
// Scryfall lookup.
const THEME_LOCAL_MATCH_FLOOR = 8;

// Owned cards serving one theme, by name. Three passes, each only asked when
// the one before it came up short.
//
// Local text matching answers most themes for free. Where it does not -- either
// the theme is named differently on the cards that serve it, or it is a concept
// with no text at all -- Scryfall's functional tags are asked instead: they are
// curated rather than derived, so otag:landfall finds 174 Gruul cards where a
// text search for "landfall" finds 120.
async function findThemeCandidates(
  theme,
  collectionData,
  allOwnedCardData,
  commanderColors,
  themeCardLists,
  corpusCards
) {
  // Pass one: the theme's own name, against text we already hold.
  const matches = findLocalThemeMatches(theme, collectionData, allOwnedCardData, commanderColors);
  if (matches.size >= THEME_LOCAL_MATCH_FLOOR) return matches;

  // Pass two: Scryfall's curated functional tags.
  const tagged = await fetchScryfallThemeCardNames(theme, commanderColors);
  for (const name of tagged) {
    if (!hasOwnedCard(collectionData, name)) continue;

    const normalized = normalizeCardName(name);
    const card = allOwnedCardData.get(normalized)
      || allOwnedCardData.get(normalizeCardName(getPrimaryCardName(name)));
    if (!card) continue;
    if (getCardType(card).includes("land")) continue;
    if (!legalForCommander(card.colors, commanderColors, card)) continue;

    matches.add(normalized);
  }
  if (matches.size >= THEME_LOCAL_MATCH_FLOOR) return matches;

  // Pass three: what EDHREC's own theme page says the theme is. The only one
  // of the three that can describe a theme with no name in the rules text.
  const exemplarNames = themeCardLists?.[normalizeThemeName(theme)] || [];
  if (exemplarNames.length < 6) return addTagThemeMatches(theme, matches, collectionData, allOwnedCardData, commanderColors);

  const exemplarData = await fetchCardDataBatchWithProgress(
    exemplarNames.slice(0, THEME_EXEMPLAR_LIMIT),
    null
  );
  const phrases = deriveThemeFingerprint(Array.from(exemplarData.values()), corpusCards);
  for (const name of findFingerprintMatches(phrases, collectionData, allOwnedCardData, commanderColors)) {
    matches.add(name);
  }

  return addTagThemeMatches(theme, matches, collectionData, allOwnedCardData, commanderColors);
}

// Themes the app invented: no EDHREC page, no Scryfall tag, no name in the rules text. Only the app's own card reader can
// find their cards.
const APP_ONLY_THEMES = new Set(["lockdown"]);

// Pass four: the app's own card reader (detectCardTags), for an app-only theme (Lockdown, picked from the full theme
// list), where the first three passes find nothing and the focus would pull no cards. Limited to app-only themes on
// purpose: run for every short theme, it moved all 13 sample builds offline, where the harness has no Scryfall pass.
function addTagThemeMatches(theme, matches, collectionData, allOwnedCardData, commanderColors) {
  if (!APP_ONLY_THEMES.has(normalizeThemeName(theme))) return matches;
  const aliases = getThemeAliases(theme).filter((alias) => DETECTABLE_CARD_TAGS.has(alias));
  if (!aliases.length) return matches;
  for (const entry of getCollectionEntries(collectionData)) {
    const card = allOwnedCardData.get(entry.normalizedName);
    if (!card) continue;
    if (getCardType(card).includes("land")) continue;
    if (!legalForCommander(card.colors, commanderColors, card)) continue;
    if (detectCardTags(card).some((tag) => aliases.includes(tag))) matches.add(entry.normalizedName);
  }
  return matches;
}

// Every owned card that serves any of this commander's themes, mapped to how
// well it serves them: `rank` is the best-placed theme it matches and `hits` is
// how many it matches at all.
//
// A flat set of names told the backfill only whether a card was on-theme at
// all, which is not the question -- EDHREC orders themes by how many decks play
// them, so the first is what the deck is about and the fifth is a footnote, and
// a card serving three themes at once is more clearly on-plan than one clipping
// a single minor one. Two commanders sharing a color identity used to draw the
// same backfill because rank is the only signal that separates them.
async function buildThemeCandidateNames(
  commanderThemes,
  collectionData,
  allOwnedCardData,
  commanderColors,
  themeCardLists = {}
) {
  const candidates = new Map();
  const corpusCards = Array.from(allOwnedCardData.values());
  const themes = Array.isArray(commanderThemes) ? commanderThemes : [];

  for (let rank = 0; rank < themes.length; rank++) {
    const matches = await findThemeCandidates(
      themes[rank],
      collectionData,
      allOwnedCardData,
      commanderColors,
      themeCardLists,
      corpusCards
    );

    // Counted once per theme however many passes found it, so `hits` measures
    // themes served rather than passes run.
    for (const name of matches) {
      const existing = candidates.get(name);
      if (!existing) {
        candidates.set(name, { rank, hits: 1 });
        continue;
      }
      existing.hits += 1;
      if (rank < existing.rank) existing.rank = rank;
    }
  }

  return candidates;
}

// Theme fingerprints from EDHREC's own theme pages.
//
// Some themes describe an intent rather than a mechanic. "Toolbox", "combo",
// "birthing pod", "midrange" appear nowhere in card text and Scryfall has no
// functional tag for any of them, so neither earlier pass sees anything and the
// backfill goes back to picking whatever creature is cheapest -- Yisan's
// toolbox deck matched zero owned cards on 41 backfilled slots.
//
// EDHREC has already told us what those themes mean, though: the theme page
// lists the cards that define them. Read those cards and keep the phrases that
// are common among them and rare in the collection at large -- "search your
// library for a creature card" for a toolbox -- then match owned cards on those.

const THEME_EXEMPLAR_LIMIT = 60;
const THEME_FINGERPRINT_PHRASES = 12;

// A baseline drawn from the whole collection would mean 6,000 substring scans
// per candidate phrase. A slice is enough to tell "every third card says this"
// from "one in two hundred does".
const THEME_CORPUS_SAMPLE = 1200;

// How much more often a phrase must appear among the exemplars than in the
// collection before it counts as describing the theme rather than describing
// Magic. This is the filter that does the work: "when this creature enters"
// turns up in 11 of 60 toolbox exemplars but 166 of 1,200 owned cards, a lift
// of 1.3, while "your library for a" manages 4.2 on 7 exemplars.
const THEME_MIN_PHRASE_LIFT = 3;

// Support has to stay low for the same reason. A conceptual theme's cards agree
// on very little: a toolbox page is tutor targets, so only about one in eight
// carries the tutoring phrase that actually names the theme. Demanding 20%
// agreement threw that away and derived nothing at all.
const THEME_MIN_PHRASE_SUPPORT = 0.1;

// Ceiling on how many phrases get measured against the collection.
const THEME_PHRASE_SHORTLIST_LIMIT = 120;

// Reminder text is stripped: it restates rules the whole game shares and would
// hand back "you may cast this card from your graveyard" for every theme.
function getThemePhraseCandidates(text) {
  const cleaned = String(text || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  const words = cleaned.split(" ");
  const phrases = new Set();

  for (let size = 3; size <= 4; size++) {
    for (let start = 0; start + size <= words.length; start++) {
      phrases.add(words.slice(start, start + size).join(" "));
    }
  }

  return Array.from(phrases);
}

function deriveThemeFingerprint(exemplarCards, corpusCards) {
  const exemplars = (exemplarCards || []).filter(Boolean);
  if (exemplars.length < 6) return [];

  const exemplarHits = new Map();
  for (const card of exemplars) {
    for (const phrase of getThemePhraseCandidates(getCardText(card))) {
      exemplarHits.set(phrase, (exemplarHits.get(phrase) || 0) + 1);
    }
  }

  const minimumHits = Math.max(4, Math.ceil(exemplars.length * THEME_MIN_PHRASE_SUPPORT));
  let shortlist = [];
  for (const [phrase, hits] of exemplarHits) {
    if (hits >= minimumHits) shortlist.push(phrase);
  }
  if (!shortlist.length) return [];

  // Each survivor costs a scan of the corpus sample, so bound the list by the
  // phrases the exemplars agree on most rather than scoring all of them.
  shortlist.sort((a, b) => exemplarHits.get(b) - exemplarHits.get(a));
  shortlist = shortlist.slice(0, THEME_PHRASE_SHORTLIST_LIMIT);

  const sample = (corpusCards || []).slice(0, THEME_CORPUS_SAMPLE);
  const sampleSize = Math.max(sample.length, 1);
  const scored = [];

  for (const phrase of shortlist) {
    let corpusHits = 0;
    for (const card of sample) {
      if (getCardText(card).includes(phrase)) corpusHits += 1;
    }

    const exemplarShare = exemplarHits.get(phrase) / exemplars.length;
    // Floored so a phrase absent from the sample does not divide by zero.
    const corpusShare = Math.max(corpusHits, 1) / sampleSize;
    const lift = exemplarShare / corpusShare;

    if (lift >= THEME_MIN_PHRASE_LIFT) scored.push({ phrase, lift });
  }

  scored.sort((a, b) => b.lift - a.lift);
  return scored.slice(0, THEME_FINGERPRINT_PHRASES).map((entry) => entry.phrase);
}

function findFingerprintMatches(phrases, collectionData, allOwnedCardData, commanderColors) {
  const matches = new Set();
  if (!phrases.length) return matches;

  for (const entry of getCollectionEntries(collectionData)) {
    const card = allOwnedCardData.get(entry.normalizedName);
    if (!card) continue;
    if (getCardType(card).includes("land")) continue;
    if (!legalForCommander(card.colors, commanderColors, card)) continue;

    const text = getCardText(card);
    if (phrases.some((phrase) => text.includes(phrase))) matches.add(entry.normalizedName);
  }

  return matches;
}
