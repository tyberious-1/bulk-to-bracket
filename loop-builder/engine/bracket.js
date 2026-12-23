// bracket.js: Commander bracket estimate (Game Changers and the other named criteria) and the support lists (ramp, removal, wipes, counters, draw).
// Ported from the old builder's js/build/bracket.js (official Game Changers list, Commander update 2026-12-14). No collection data in here.
(function (root) {
  const norm = (n) => String(n || "").split(" // ")[0].toLowerCase().replace(/[’‘]/g, "'").trim();
  const GAME_CHANGERS = new Set(["ad nauseam","ancient tomb","aura shards","bolas's citadel","braids, cabal minion","chrome mox","crop rotation","cyclonic rift","demonic consultation","demonic tutor","displacer kitten","drannith magistrate","enlightened tutor","entomb","farewell","field of the dead","fierce guardianship","force of will","gaea's cradle","gamble","gemstone caverns","gifts ungiven","glacial chasm","grand arbiter augustin iv","grim monolith","griselbrand","humility","imperial seal","intuition","jeska's will","lion's eye diamond","mana drain","mana vault","mishra's workshop","mox amber","mox diamond","mox opal","mystical tutor","narset, parter of veils","natural order","necropotence","notion thief","opposition agent","orcish bowmasters","rhystic study","seedborn muse","serra's sanctum","smothering tithe","survival of the fittest","sylvan primordial","tainted pact","teferi's protection","tergrid, god of fright","thassa's oracle","the one ring","the tabernacle at pendrell vale","underworld breach","vampiric tutor","worldly tutor"]);
  const GC_FAST_MANA = new Set(["ancient tomb","chrome mox","gaea's cradle","gemstone caverns","grim monolith","lion's eye diamond","mana vault","mishra's workshop","mox amber","mox diamond","mox opal","serra's sanctum"]);
  const FAST_MANA = ["sol ring", "mana crypt", "chrome mox", "mox diamond", "jeweled lotus", "mana vault", "grim monolith", "lotus petal"];
  const TUTORS = ["demonic tutor", "vampiric tutor", "imperial seal", "worldly tutor", "enlightened tutor", "mystical tutor", "gamble", "diabolic intent", "eladamri's call", "green sun's zenith", "finale of devastation", "crop rotation"];
  const EXTRA_TURNS = ["time warp", "temporal manipulation", "capture of jingzhou", "nexus of fate", "time stretch", "expropriate"];
  const LAND_DENIAL = ["armageddon", "ravages of war", "ruination", "winter orb", "blood moon", "magus of the moon", "sunder"];
  const COMBO = ["thassa's oracle", "underworld breach", "ad nauseam", "protean hulk", "bolas's citadel", "dockside extortionist", "food chain"];
  const LABEL = { 1: "Bracket 1 - Exhibition", 2: "Bracket 2 - Battlecruiser", 3: "Bracket 3 - Clash", 4: "Bracket 4 - High-Power", 5: "Bracket 5 - Unlimited" };
  const TX = (c) => (c.oracle_text || "").replace(/\([^)]*\)/g, "");

  // Support roles, read from the card's own text.
  const ROLES = {
    ramp: (c) => !/\bLand\b/.test(c.type_line) && c.cmc <= 5 && (/\{T\}[^.]*: Add|Add (?:\{[WUBRGC]\}|one mana|two mana|an amount)|search your library for[^.]*\b(?:basic )?land\b|put (?:a|up to \w+) lands? cards? [^.]*onto the battlefield/i.test(TX(c))),
    removal: (c) => /(?:destroy|exile) (?:up to \w+ )?target (?:\w+ )?(?:creature|permanent|nonland|artifact|enchantment|planeswalker|tapped|attacking)|deals? \d+ damage to (?:target creature|any target|target (?:\w+ )?(?:creature|planeswalker))|target creature gets -\d+\/-\d+|-\d+\/-\d+ until|return target (?:\w+ )?(?:creature|permanent|nonland permanent) to its owner's hand|destroy target|exile target/i.test(TX(c)) && !/counter target (?:spell|activated)/i.test(TX(c)),
    wipes: (c) => /(?:destroy|exile) (?:all|each) (?:other )?(?:\w+ )?(?:creatures?|nonland permanents?|permanents?)|deals? \d+ damage to each (?:other )?creature|all creatures get -\d+\/-\d+|each creature gets -\d+\/-\d+/i.test(TX(c)),
    counters: (c) => /counter target (?:\w+ )?(?:spell|activated|triggered)|counter (?:target|that) spell|unless its controller pays/i.test(TX(c)),
    draw: (c) => /\bdraws? (?:a|an|two|three|four|x|that many|\d+) (?:additional )?cards?|you draw (?:a|two|three|x|that many) cards?|draw cards equal|then draw (?:a|two|three) cards?/i.test(TX(c)) && !/target (?:opponent|player) draws|each (?:other )?(?:player|opponent) draws/i.test(TX(c)),
  };
  const ROLE_NAME = { ramp: "Ramp", removal: "Removal", wipes: "Board wipes", counters: "Counterspells", draw: "Card draw" };

  function roleLists(cards) { const out = {}; for (const k of Object.keys(ROLES)) out[k] = cards.filter((c) => !/\bLand\b/.test((c.type_line || "").split("//")[0]) || k === "ramp" ? ROLES[k](c) : false).map((c) => c.name); return out; }

  // cards: every card in the deck (commanders included) as card objects with name, cmc, type_line, oracle_text.
  function estimate(cards, commanderNames, format) {
    const names = cards.map((c) => norm(c.name)), nonland = cards.filter((c) => !/\bLand\b/.test((c.type_line || "").split("//")[0]));
    const gcs = [...new Set(cards.filter((c) => GAME_CHANGERS.has(norm(c.name))).map((c) => c.name))].sort();
    const gcKeys = new Set(gcs.map(norm)), count = (list) => names.filter((n) => list.includes(n) && !gcKeys.has(n)).length;
    const fast = count(FAST_MANA), tut = count(TUTORS), xt = count(EXTRA_TURNS), mld = count(LAND_DENIAL), combo = count(COMBO), gc = gcs.length;
    const lists = roleLists(nonland), avg = nonland.length ? nonland.reduce((s, c) => s + (c.cmc || 0), 0) / nonland.length : 0;
    let bracket = 2; const gates = [], need = (m, why) => { if (bracket < m) bracket = m; gates.push(why); };
    const fastGc = gcs.filter((n) => GC_FAST_MANA.has(norm(n))).length;
    if (mld > 0) need(5, "mass land denial: " + mld);
    if (xt >= 2) need(4, "more than one extra turn: " + xt);
    if (combo >= 2) need(4, "two-card combo pieces: " + combo);
    if (gc > 6) need(5, "more than six Game Changers: " + gc); else if (fastGc > 3) need(5, "more than three fast-mana Game Changers: " + fastGc);
    else if (gc > 3) need(4, "more than three Game Changers: " + gc); else if (fastGc > 0) need(4, "fast-mana Game Changers: " + fastGc); else if (gc > 0) need(3, "Game Changers: " + gc);
    if (tut >= 3) need(3, "heavy tutoring: " + tut);
    if (fast + tut + xt + mld + combo + gc === 0 && avg > 3.2 && lists.removal.length + lists.wipes.length < 6) { bracket = 1; gates.push("no accelerants, tutors or combos, and a slow curve"); }
    const reasons = gates.length ? gates.slice() : ["no Game Changers, mass land denial, extra-turn chain or two-card combo"];
    if (fast) reasons.push("fast mana: " + fast); if (xt === 1) reasons.push("one extra-turn spell, which cannot chain"); if (combo === 1) reasons.push("one combo piece, no pair");
    reasons.push("average mana value of spells: " + avg.toFixed(2));
    return { bracket, label: LABEL[bracket], reasons, gameChangers: gcs, lists, roleName: ROLE_NAME, note: format === "pauper" ? "Pauper Commander is its own format: the bracket is only a rough guide here." : "" };
  }
  const api = { estimate, roleLists, ROLES, ROLE_NAME, GAME_CHANGERS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopBracket = api;
})(typeof window !== "undefined" ? window : globalThis);
