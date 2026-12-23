// themes.js: what a commander's own text talks about, and which cards make or use it. Shared by the builder (search bonus) and tools/audit_deck.js.
// A topic counts for a commander when its pattern is in the commander's text (reminder text removed). The card test says whether a deck card makes or uses the topic.
// Keyword topics (flying, deathtouch...) are left out: a commander's own keywords are not a theme.
(function (root) {
  const T = (c) => c.oracle_text.replace(/\([^)]*\)/g, "");
  const TOPICS = [
    ["tokens", /\btokens?\b/i, (x) => /\btokens?\b/i.test(T(x))],
    ["+1/+1 counters", /\+1\/\+1 counter|\bcounter on\b/i, (x) => /\+1\/\+1 counter|proliferate|put a counter|bolster|adapt|evolve|outlast|support \d/i.test(T(x))],
    ["energy / other counters", /\b(?:charge|loyalty|-1\/-1|oil|time|stun|shield|poison|experience) counter|\benergy\b/i, (x) => /\b(?:charge|loyalty|-1\/-1|oil|time|stun|shield|poison|experience) counter|\benergy\b/i.test(T(x))],
    ["Food", /sacrifice[^.]*\bFood|\bFoods? (?:you control|tokens?)|create (?:a|an|two|three|x|that many) Foods?\b|for each Food|\bFood spell/, (x) => /\bFood\b/.test(T(x))],
    ["Treasure", /\bTreasure\b/, (x) => /\bTreasure\b/.test(T(x))],
    ["Clue", /\bClues?\b|investigate/i, (x) => /\bClue\b|investigate/i.test(T(x))],
    ["sacrifice", /whenever you sacrifice|sacrifice (?:another|a|an|one|two|three|x) |sacrificed|you may sacrifice/i, (x) => /sacrifice/i.test(T(x))],
    ["dies / graveyard", /\bdies\b|graveyard|\bmill\b/i, (x) => /\bdies\b|graveyard|\bmill/i.test(T(x))],
    ["life gain/loss", /gain[^.]* life|lose[^.]* life|\blifelink\b/i, (x) => /gain[^.]* life|lose[^.]* life|lifelink|drain/i.test(T(x))],
    ["draw", /\bdraws?\b/i, (x) => /\bdraws?\b/i.test(T(x))],
    ["discard", /\bdiscard/i, (x) => /discard/i.test(T(x))],
    ["equipment/aura", /\b(?:Equipment|Aura|equipped|enchanted|attach)/i, (x) => /Equipment|Aura/.test(x.type_line) || /equip|attach/i.test(T(x))],
    ["artifacts", /artifacts? you control|artifact spell|artifact card|artifacts? enters?|for each artifact|number of artifacts/i, (x) => /Artifact/.test(x.type_line) || /artifact/i.test(T(x))],
    ["enchantments", /enchantments? you control|enchantment spell|enchantment card|enchantments? enters?|\bconstellation\b|\bAuras? you control/i, (x) => /Enchantment/.test(x.type_line) || /enchantment/i.test(T(x))],
    ["instants/sorceries", /\binstants?\b|\bsorcer/i, (x) => /Instant|Sorcery/.test(x.type_line)],
    ["landfall / lands", /landfall|\bland (?:enters|you control)|\blands you control/i, (x) => /landfall|land enters|search your library for[^.]*land|additional land|put[^.]*land[^.]*onto the battlefield/i.test(T(x))],
    ["noncreature spells", /noncreature spell/i, (x) => !/Creature|Land/.test(x.type_line)],
    ["targets your creature", /spell that targets (?:a|one or more) creatures? you control|targets? (?:a )?creature you control/i, (x) => /Aura|Equipment/.test(x.type_line) || /target creature you control|until end of turn[^.]*\+\d\/\+\d|\+\d\/\+\d/i.test(T(x))],
    ["Vehicles / crew", /\bVehicles?\b|\bcrew\b|\bPilots?\b/i, (x) => /Vehicle/.test(x.type_line) || /\bcrew\b|\bVehicles?\b|\bPilots?\b/i.test(T(x)) || (/Creature/.test(x.type_line) && Number(x.power) >= 4)],
    ["Spacecraft / station", /\bSpacecraft\b|\bstation\b|\bwarp\b|\bvoid\b|\bsurveil/i, (x) => /Spacecraft/.test(x.type_line) || /\bstation\b|\bSpacecraft\b|\bwarp\b/i.test(T(x))],
    ["Mounts / saddle", /\bMounts?\b|\bsaddle/i, (x) => /Mount/.test(x.type_line) || /\bsaddle\b|\bMounts?\b/i.test(T(x))],
    ["venture / dungeon", /dungeon|venture/i, (x) => /dungeon|venture/i.test(T(x))],
    ["extra combat / attackers", /whenever [^.]* attacks|extra combat|attack each/i, (x) => /extra combat|whenever[^.]* attacks|haste|goad/i.test(T(x))],
  ];
  // topics the commander's text names -> [{ name, uses }]
  function themesOf(commanderCard) { const ct = T(commanderCard); return TOPICS.filter(([, re]) => re.test(ct)).map(([name, , uses]) => ({ name, uses })); }
  const api = { TOPICS, themesOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopThemes = api;
})(typeof window !== "undefined" ? window : globalThis);
