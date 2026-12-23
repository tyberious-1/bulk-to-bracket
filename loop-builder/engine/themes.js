// themes.js: what a commander's own text talks about, and which cards make or use it. Shared by the builder (search bonus) and tools/audit_deck.js.
// A topic counts for a commander when its pattern is in the commander's text (reminder text removed). The card test says whether a deck card makes or uses the topic.
// Keyword topics (flying, deathtouch...) are left out: a commander's own keywords are not a theme.
(function (root) {
  const T = (c) => c.oracle_text.replace(/\([^)]*\)/g, "");
  const TOPICS = [
    ["tokens", /\b(?:creature )?tokens?\b/i, (x) => /create[^.]*creature tokens?|creature tokens? you control|token creatures?|\bpopulate\b|(?:another|other|each) (?:creature )?tokens?|for each (?:creature )?token|tokens? you control|if (?:one or more )?tokens? would be created|(?:twice|double) that many[^.]*tokens?/i.test(T(x))],
    ["+1/+1 counters", /\+1\/\+1 counter|\bcounters? on\b|put (?:one or more )?counters?|twice that many|each kind of counter/i, (x) => /\+1\/\+1 counter|proliferate|put a counter|bolster|adapt|evolve|outlast|support \d/i.test(T(x))],
    ["energy / other counters", /\b(?:charge|loyalty|-1\/-1|oil|time|stun|shield|poison|experience) counter|\benergy\b/i, (x) => /\b(?:charge|loyalty|-1\/-1|oil|time|stun|shield|poison|experience) counter|\benergy\b/i.test(T(x))],
    ["Food", /sacrifice[^.]*\bFood|\bFoods? (?:you control|tokens?)|create (?:a|an|two|three|x|that many) Foods?\b|for each Food|\bFood spell/, (x) => /\bFood\b/.test(T(x))],
    ["Treasure", /\bTreasure\b/, (x) => /\bTreasure\b/.test(T(x))],
    ["Clue", /\bClues?\b|investigate/i, (x) => /\bClue\b|investigate/i.test(T(x))],
    // named game terms (added 2026-12-23 from the sweep): a commander that names one wants cards that make or use it
    ["spells aimed at one creature", /spell that targets only (?:a )?single|targets only (?:a )?single (?:other )?creature|whenever you cast a spell that targets|target(?:s|ing)? (?:a|one) creature you control/i, (x) => { const s = T(x), ty = x.type_line.split("//")[0];
      if (/\bAura\b/.test(ty)) return /Enchant (?:a )?creature(?! an opponent| you don't)/i.test(s) && !/can't attack|can't block|doesn't untap|tap enchanted|gain control|loses |gets -[\dX]|you control enchanted creature|attacks each combat|can't be blocked by|sacrifice enchanted|deals? damage to enchanted|enchanted creature is (?:a|an) |becomes a copy|exile enchanted|destroy enchanted/i.test(s);
      if (/gets? -[\dX]+\/|becomes a copy|-X\/-X|-\d+\/-\d+/i.test(s)) return false;
      if (/^(?:Instant|Sorcery)/.test(ty)) return /target creature you control/i.test(s) || /target creature (?:gets|gains|can't be blocked)|put (?:a|an|one|two|three|x) [^.]*counters? on target creature|target creature (?:you control )?(?:gets|gains) (?:hexproof|indestructible|protection)/i.test(s) && !/target creature (?:an opponent|you don't) control|gets -\d|destroy|exile/i.test(s);
      return false; }],
    ["morph / face-down", /\bmorph\b|\bmegamorph\b|\bdisguise\b|face[- ]down|\bmanifest|\bcloak(?:ed)?\b/i, (x) => /\bmorph\b|\bmegamorph\b|\bdisguise\b|face[- ]down|\bmanifest|\bcloak(?:ed)?\b/i.test(T(x))],
    // families found by reading the 89 commanders the reader could not read (2026-12-23)
    ["attack triggers & evasion", /whenever you attack|whenever [^.]{0,40}\battacks\b|can't block|can't be blocked|attacking creatures?|creatures? you control (?:can )?attack|attacks? a player/i, (x) => /whenever (?:you attack|(?:this creature|another creature|a creature|one or more creatures)[^.]{0,30}attacks?)|can't be blocked(?! except)|target creature can't block|creatures? (?:your opponents control )?can't block|extra combat|attacking creatures? (?:you control )?(?:get|gain|have)|creatures you control (?:get|gain|have)[^.]*(?:haste|menace|trample|flying)|must be blocked/i.test(T(x))],
    ["cheaper spells", /cost \{?\d\}? less|costs? \{?\d\}? less|as though (?:it|they) had flash|can't be countered/i, (x) => /costs? \{?\d\}? less to cast|as though (?:it|they) had flash|\baffinity\b|\bconvoke\b|\bdelve\b|\bimprovise\b|without paying (?:its|their) mana cost/i.test(T(x))],
    ["extra damage / pingers", /noncombat damage|damage (?:plus|that much plus)|double that damage|deals? (?:\d+|that much) damage to (?:each|target creature)|deals? damage to each/i, (x) => /noncombat damage|if a source you control would deal damage|double that damage|deals? \d+ damage to (?:each opponent|each creature|each other creature|any target|target creature or planeswalker)|deals? damage equal to its power|deals? \d+ damage divided/i.test(T(x))],
    ["bounce / tempo", /return (?:target|all|up to \w+ target|each)[^.]*to (?:its|their) owner's hands?/i, (x) => /return (?:target|all|up to \w+ target|each)[^.]*to (?:its|their) owner's hands?|\bbounce\b/i.test(T(x))],
    ["pillowfort", /can't attack you|attack you(?: or a planeswalker you control)? unless|unless (?:their|its) controller pays/i, (x) => /can't attack you|attack you(?: or a planeswalker you control)? unless|prevent all combat damage|unless (?:that player|its controller|their controller) pays \{/i.test(T(x))],
    ["protection & ward", /\bward\b|hexproof|can't be the target|protection from|cost \{?\d\}? more to cast|can't be countered/i, (x) => /(?:gains?|has|have|gets?) (?:hexproof|ward|indestructible|protection from|shroud)|\bward \{|can't be the target|spells? (?:your )?opponents cast that target|\bsacrifice[^.]*:[^.]*indestructible/i.test(T(x))],
    ["tutor / library look", /search (?:your|target player's) library|look at the top|reveal cards? from the top|top (?:card|\w+ cards) of your library/i, (x) => /search your library for (?!a (?:basic )?land|(?:a )?basic land)|look at the top (?:\w+ )?cards?|reveal the top|put (?:it|that card|one of them) (?:on top of|into your hand)/i.test(T(x))],
    ["bending / Lessons", /firebending|earthbend|airbend|waterbend|\bLessons?\b/, (x) => /firebending|earthbend|airbend|waterbend|\bLesson\b/.test(T(x) + " " + x.type_line)],
    ["extra mana / lands", /\badd (?:\{|an amount|one mana|X)|additional land|lands? onto the battlefield|reveal cards from the top[^.]*land/i, (x) => /\badd (?:\{|one mana|an amount|X)|additional land|lands? (?:cards? )?onto the battlefield|untap (?:target|all|up to \w+) lands?/i.test(T(x)) && !/\bLand\b/.test(x.type_line.split("//")[0])],
    ["pump / power", /doubles? (?:target creature's |its |[^.]{0,20})power|\+X\/\+|where X is/i, (x) => /gets? \+\d+\/\+\d+|doubles? [^.]*power|power (?:is|are) doubled|gets? \+X\/\+/i.test(T(x)) && (/^(?:Instant|Sorcery)/.test(x.type_line) || /\bAura\b/.test(x.type_line))],
    ["ninjutsu", /\bninjutsu/i, (x) => /\bninjutsu|\bcommander ninjutsu/i.test(T(x))],
    ["speed", /start your engines|max speed|\bspeed\b/i, (x) => /start your engines|max speed|\bspeed\b/i.test(T(x))],
    ["big body: gear, protection, pump", /^(?:(?:flash|flying|first strike|double strike|vigilance|trample|reach|haste|deathtouch|lifelink|menace|indestructible|hexproof|prowess|ward \{\d\}|rampage \d|flanking|storm|cascade|partner|choose a background|companion|this spell can't be countered)[\s,;.\/—-]*)*$/i, (x) => /\b(?:Equipment|Aura)\b/.test(x.type_line.split("//")[0]) && !/can't attack|can't block|enchanted creature gets -|doesn't untap|gain control/i.test(T(x)) || /(?:gains?|has) (?:hexproof|indestructible|protection from)|target creature (?:you control )?gets \+\d/i.test(T(x)) && /^(?:Instant|Sorcery|Enchantment)/.test(x.type_line)],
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
    ["Equipment", /\bEquipment\b|\bequipped\b|\bequip\b|reconfigure/i, (x) => /\bEquipment\b/.test(x.type_line) || /equip (?:abilities|costs?)|equip \{0\}|reconfigure|living weapon|attach (?:it|target equipment|an equipment|this|that) |equipment you control|equipped creature/i.test(T(x))],
    ["Auras", /\bAura\b|enchanted creature|enchant creature/i, (x) => /\bAura\b/.test(x.type_line) || /aura (?:spell|you control)|enchanted creature|bestow|attach (?:it|target aura|an aura)/i.test(T(x))],
    ["attach (both)", /\battach/i, (x) => /\b(?:Equipment|Aura)\b/.test(x.type_line) || /attach/i.test(T(x))],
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
  function themesOf(commanderCard) { const ct = T(commanderCard); return TOPICS.filter(([, re]) => re.test(ct)).map(([name, re, uses]) => ({ name, uses, hits: (ct.match(new RegExp(re.source, "gi")) || []).length })); }
  const api = { TOPICS, themesOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopThemes = api;
})(typeof window !== "undefined" ? window : globalThis);
