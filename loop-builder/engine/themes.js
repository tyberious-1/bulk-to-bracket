// themes.js: what a commander's own text talks about, and which cards make or use it. Shared by the builder (search bonus) and tools/audit_deck.js.
// A topic counts for a commander when its pattern is in the commander's text (reminder text removed). The card test says whether a deck card makes or uses the topic.
// Keyword topics (flying, deathtouch...) are left out: a commander's own keywords are not a theme.
(function (root) {
  const T = (c) => c.oracle_text.replace(/\([^)]*\)/g, "");
  const TOPICS = [
    ["tokens", /\b(?:creature )?tokens?\b/i, (x) => /create[^.]*creature tokens?|creature tokens? you control|token creatures?|\bpopulate\b|(?:another|other|each) (?:creature )?tokens?|for each (?:creature )?token|tokens? you control|if (?:one or more )?tokens? would be created|(?:twice|double) that many[^.]*tokens?/i.test(T(x))],
    ["+1/+1 counters", /\+1\/\+1 counter|\bcounter on\b/i, (x) => /\+1\/\+1 counter|proliferate|put a counter|bolster|adapt|evolve|outlast|support \d/i.test(T(x))],
    ["energy / other counters", /\b(?:charge|loyalty|-1\/-1|oil|time|stun|shield|poison|experience) counter|\benergy\b/i, (x) => /\b(?:charge|loyalty|-1\/-1|oil|time|stun|shield|poison|experience) counter|\benergy\b/i.test(T(x))],
    ["Food", /sacrifice[^.]*\bFood|\bFoods? (?:you control|tokens?)|create (?:a|an|two|three|x|that many) Foods?\b|for each Food|\bFood spell/, (x) => /\bFood\b/.test(T(x))],
    ["Treasure", /\bTreasure\b/, (x) => /\bTreasure\b/.test(T(x))],
    ["Clue", /\bClues?\b|investigate/i, (x) => /\bClue\b|investigate/i.test(T(x))],
    // named game terms (added 2026-12-23 from the sweep): a commander that names one wants cards that make or use it
    ["goad / forced attacks", /\bgoad|attacks each (?:combat|turn) if able/i, (x) => /\bgoad|attacks each (?:combat|turn) if able|must attack/i.test(T(x))],
    ["suspend / time counters", /\bsuspend|time counter|time travel/i, (x) => /\bsuspend|time counter|time travel|from exile with|exile[^.]*with \w+ time counters/i.test(T(x))],
    ["initiative / monarch", /\binitiative|\bmonarch/i, (x) => /\binitiative|\bmonarch/i.test(T(x))],
    ["dice", /\broll(?:s)? (?:a|one|two|\d+|x)? ?(?:d\d+|six-sided|dice|die)|\bd20\b|\bdice\b/i, (x) => /\broll(?:s)? |\bd20\b|\bdice?\b/i.test(T(x))],
    ["amass / Army", /\bamass\b|\bArmy\b|\bArmies\b/, (x) => /\bamass\b|\bArmy\b/.test(T(x))],
    ["connive / loot", /\bconnive|\bloot|discard (?:a|two|x|any number of) cards?, then draw/i, (x) => /\bconnive|\bloot|discards? (?:a|two|x|any number of) cards?[^.]*draw|draw (?:a|two|x) cards?[^.]*discard|rummage/i.test(T(x))],
    ["proliferate", /\bproliferate/i, (x) => /\bproliferate|put (?:a|an|one|two|three) [^.]*counters? on/i.test(T(x))],
    ["explore", /\bexplores?\b/i, (x) => /\bexplores?\b/i.test(T(x))],
    ["surveil / scry / mill", /\bsurveil|\bscry\b|\bmill(?:s)?\b|put the top [^.]*into your graveyard/i, (x) => /\bsurveil|\bscry\b|\bmill(?:s)?\b|put the top [^.]*into (?:your|their|a) graveyard/i.test(T(x))],
    ["poison / infect", /\bpoison|\binfect|\btoxic\b/i, (x) => /\bpoison|\binfect|\btoxic\b|proliferate/i.test(T(x))],
    ["the Ring", /\bthe Ring\b|Ring-bearer/i, (x) => /\bthe Ring\b|Ring-bearer/i.test(T(x))],
    ["flicker / blink", /exile (?:another )?(?:up to \w+ )?target (?:\w+ )?(?:creature|permanent|nonland permanent)[^.]*then return|\bblink\b|\bflicker\b|return (?:it|that card|them) to the battlefield under (?:its|their) owner's control/i, (x) => /exile (?:another )?(?:up to \w+ )?target [^.]*then return|\bblink\b|\bflicker\b|return[^.]*to the battlefield under (?:its|their) owner's control/i.test(T(x))],
    ["copy effects", /\bcopy\b|\bcopies\b/i, (x) => /\bcopy\b|\bcopies\b|\bpopulate\b/i.test(T(x))],
    ["extra turns", /extra turn|additional turn/i, (x) => /extra turn|additional turn/i.test(T(x))],
    ["cascade / free casts", /\bcascade|\bdiscover\b|without paying (?:its|their) mana cost/i, (x) => /\bcascade|\bdiscover\b|without paying (?:its|their) mana cost/i.test(T(x))],
    ["exile and play", /exile the top (?:card|\w+ cards) of your library[^.]*(?:play|cast)|you may (?:play|cast) [^.]*from exile|impulse/i, (x) => /exile the top (?:card|\w+ cards)[^.]*(?:play|cast)|you may (?:play|cast) [^.]*from exile/i.test(T(x))],
    ["untap effects", /\buntap\b/i, (x) => /\buntap (?:target|all|another|up to|each)|untaps? during each other|vigilance/i.test(T(x))],
    ["keyword grants", /(?:creatures?|\w+s?) (?:you control|your team controls) (?:have|gain|get)[^.]*\b(?:flying|first strike|double strike|deathtouch|trample|haste|menace|hexproof|indestructible|lifelink|vigilance|reach|ward)\b|(?:target|another|each) creature[^.]*gains?[^.]*\b(?:flying|first strike|double strike|deathtouch|trample|haste|menace|hexproof|indestructible|lifelink|vigilance|reach|ward)\b|gets? \+\d+\/\+\d+ and (?:gains?|has) (?:flying|first strike|double strike|deathtouch|trample|haste|menace|hexproof|indestructible|lifelink|vigilance|reach|ward)/i, (x) => /(?:creatures? you control|equipped creature|enchanted creature|target creature|each creature|other creatures?)[^.]*(?:have|has|gains?|get)[^.]*\b(?:flying|first strike|double strike|deathtouch|trample|haste|menace|hexproof|indestructible|lifelink|vigilance|reach|ward)\b/i.test(T(x))],
    ["life payments", /\bpay (?:\d+|x) life|lose[^.]* life for each/i, (x) => /\bpay (?:\d+|x) life|you lose \d+ life|lifelink|gain[^.]* life/i.test(T(x))],
    ["sacrifice", /whenever (?:you|a player|an opponent|another player|one or more players?) sacrifices?|sacrifices? (?:another|a|an|one|two|three|x|each|target|that) |sacrificed|you may sacrifice/i, (x) => /sacrifice/i.test(T(x))],
    ["dies / graveyard", /\bdies\b|graveyard|\bmill\b/i, (x) => /\bdies\b|graveyard|\bmill/i.test(T(x))],
    ["life gain/loss", /gain[^.]* life|(?:opponent|player|defending player)[^.]* loses?[^.]* life|\blifelink\b/i, (x) => /gains? (?:\d+|x|that much|an amount of|twice)[^.]* life|you gain life|lifelink|each opponent loses|target (?:player|opponent) loses|defending player loses|drain/i.test(T(x))],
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
    ["extra combat / attackers", /extra combat|additional combat|attack each|whenever (?:one or more |another |a )?(?:other )?(?:\w+ )?creatures? you control attacks?/i, (x) => /extra combat|additional combat|goad|whenever (?:one or more |another |a )?(?:other )?(?:\w+ )?creatures? you control attacks?|creatures you control (?:get|have|gain)[^.]* haste/i.test(T(x))],
  ];
  // topics the commander's text names -> [{ name, uses }]
  function themesOf(commanderCard) { const ct = T(commanderCard); return TOPICS.filter(([, re]) => re.test(ct)).map(([name, , uses]) => ({ name, uses })); }
  const api = { TOPICS, themesOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopThemes = api;
})(typeof window !== "undefined" ? window : globalThis);
