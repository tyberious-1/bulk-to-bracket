// Static configuration: external endpoints and Magic-domain lookup tables.

const SCRYFALL_NAMED = "https://api.scryfall.com/cards/named?exact=";
const SCRYFALL_AUTOCOMPLETE = "https://api.scryfall.com/cards/autocomplete?q=";
const SCRYFALL_COLLECTION = "https://api.scryfall.com/cards/collection";
const EDHREC_BASE = "https://json.edhrec.com/pages/commanders/";
const EDHREC_TAGS_BASE = "https://json.edhrec.com/pages/tags/";
const SCRYFALL_CARD_SEARCH = "https://scryfall.com/search?q=!";
const SCRYFALL_SEARCH_BASE = "https://scryfall.com/search?q=";
// Scryfall silently drops everything past roughly 1,020 characters of a search query
// (measured 2026-10-15), which hides the tail of a long card list without an error.
const SCRYFALL_QUERY_LIMIT = 1000;

const WUBRG_ORDER = ["W", "U", "B", "R", "G", "C"];

const BASIC_LANDS = [
  { name: "Plains", colorsProduced: ["W"] },
  { name: "Island", colorsProduced: ["U"] },
  { name: "Swamp", colorsProduced: ["B"] },
  { name: "Mountain", colorsProduced: ["R"] },
  { name: "Forest", colorsProduced: ["G"] },
  { name: "Wastes", colorsProduced: [] }
];

const COLOR_TO_BASIC = {
  W: "Plains",
  U: "Island",
  B: "Swamp",
  R: "Mountain",
  G: "Forest"
};

// getThemeAliases (themes.js) maps plural EDHREC tribal theme names (e.g.
// "Constructs", "Orcs") to singular entries here via its singularMap/
// directAliases tables -- a plural whose singular is missing from this list
// can never be detected no matter what the collection holds, the same class
// of bug DETECTABLE_CARD_TAGS guards against in scoring.js. Keep this list a
// superset of every singular those tables reference.
const TRIBAL_TYPES = [
  "advisor", "ally", "angel", "archer", "artifact creature", "artificer", "atog",
  "avatar", "bat", "bear", "beast", "bird", "cat", "cleric", "construct",
  "crab", "dalek", "demon", "devil", "dinosaur", "dog", "dragon", "drake",
  "druid", "dwarf", "elemental", "elf", "faerie", "fox", "frog", "giant",
  "god", "goblin", "golem", "griffin", "horse", "human", "hydra", "illusion",
  "insect", "kithkin", "knight", "lizard", "merfolk", "monk", "monkey",
  "mutant", "nightmare", "ninja", "ooze", "orc", "phoenix", "pirate", "plant",
  "praetor", "rabbit", "rat", "rebel", "robot", "rogue", "samurai", "satyr",
  "shaman", "shapeshifter", "sliver", "snake", "soldier", "spider", "spirit",
  "squirrel", "thopter", "treefolk", "turtle", "unicorn", "vampire",
  "warlock", "warrior", "wizard", "wolf", "wurm", "zombie"
];

// Official Game Changers list, Commander update of 2026-12-14 (59 cards: Griselbrand and Sylvan Primordial unbanned onto it;
// Entomb, Demonic Consultation, Tainted Pact, Displacer Kitten, Mana Drain, Mox Opal, Mox Amber, Gemstone Caverns added;
// Biorhythm, Coalition Victory, Consecrated Sphinx, Panoptic Mirror removed).
const GAME_CHANGERS = new Set([
  "ad nauseam",
  "ancient tomb",
  "aura shards",
  "bolas's citadel",
  "braids, cabal minion",
  "chrome mox",
  "crop rotation",
  "cyclonic rift",
  "demonic consultation",
  "demonic tutor",
  "displacer kitten",
  "drannith magistrate",
  "enlightened tutor",
  "entomb",
  "farewell",
  "field of the dead",
  "fierce guardianship",
  "force of will",
  "gaea's cradle",
  "gamble",
  "gemstone caverns",
  "gifts ungiven",
  "glacial chasm",
  "grand arbiter augustin iv",
  "grim monolith",
  "griselbrand",
  "humility",
  "imperial seal",
  "intuition",
  "jeska's will",
  "lion's eye diamond",
  "mana drain",
  "mana vault",
  "mishra's workshop",
  "mox amber",
  "mox diamond",
  "mox opal",
  "mystical tutor",
  "narset, parter of veils",
  "natural order",
  "necropotence",
  "notion thief",
  "opposition agent",
  "orcish bowmasters",
  "rhystic study",
  "seedborn muse",
  "serra's sanctum",
  "smothering tithe",
  "survival of the fittest",
  "sylvan primordial",
  "tainted pact",
  "teferi's protection",
  "tergrid, god of fright",
  "thassa's oracle",
  "the one ring",
  "the tabernacle at pendrell vale",
  "underworld breach",
  "vampiric tutor",
  "worldly tutor"
]);

// The "Permanent Fast Mana" Game Changers (same update): none at Bracket 3 (Clash), at most three at Bracket 4 (High-Power).
const GAME_CHANGER_FAST_MANA = new Set([
  "ancient tomb",
  "chrome mox",
  "gaea's cradle",
  "gemstone caverns",
  "grim monolith",
  "lion's eye diamond",
  "mana vault",
  "mishra's workshop",
  "mox amber",
  "mox diamond",
  "mox opal",
  "serra's sanctum"
]);

// EDHREC publishes its commander rankings as one page per color identity, and
// each page lists exactly the commanders of that identity -- so the page a
// commander appears on names its colors, with no per-commander lookup needed.
// Slugs are EDHREC's own; the four-color ones are the Guildpact Nephilim.
const EDHREC_COMMANDER_COLOR_PAGES = {
  "colorless": [],
  "mono-white": ["W"],
  "mono-blue": ["U"],
  "mono-black": ["B"],
  "mono-red": ["R"],
  "mono-green": ["G"],
  "azorius": ["W", "U"],
  "dimir": ["U", "B"],
  "rakdos": ["B", "R"],
  "gruul": ["R", "G"],
  "selesnya": ["G", "W"],
  "orzhov": ["W", "B"],
  "golgari": ["B", "G"],
  "simic": ["G", "U"],
  "izzet": ["U", "R"],
  "boros": ["R", "W"],
  "bant": ["G", "W", "U"],
  "esper": ["W", "U", "B"],
  "grixis": ["U", "B", "R"],
  "jund": ["B", "R", "G"],
  "naya": ["R", "G", "W"],
  "abzan": ["W", "B", "G"],
  "jeskai": ["U", "R", "W"],
  "mardu": ["R", "W", "B"],
  "sultai": ["B", "G", "U"],
  "temur": ["G", "U", "R"],
  "glint-eye": ["U", "B", "R", "G"],
  "dune-brood": ["B", "R", "G", "W"],
  "ink-treader": ["R", "G", "W", "U"],
  "witch-maw": ["G", "W", "U", "B"],
  "yore-tiller": ["W", "U", "B", "R"],
  "five-color": ["W", "U", "B", "R", "G"]
};
